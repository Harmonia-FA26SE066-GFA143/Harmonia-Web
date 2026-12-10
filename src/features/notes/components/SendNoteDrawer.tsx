import { App, DatePicker, Flex, Input, Select } from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { useEventNames, useEvents } from '@/features/liturgical-programs'
import { vietnamToday } from '@/lib/api/dates'
import { dateOnlyFieldProps } from '@/shared/utils/dateField'
import { useNoteRecipients } from '../hooks/useNotes'
import type { DirectorNoteValues } from '../types'
import { CANCEL_LABEL, Form, FormDrawer, SELECT_POPUP_PROPS } from '@/shared/ui'
import { component, spacing } from '@/styles/tokens'

export interface SendNoteDrawerProps {
  open: boolean
  saving?: boolean
  defaultRecipientId?: string
  onSubmit: (values: DirectorNoteValues) => void
  onCancel: () => void
}

/** Rendered only while the drawer is open, so recipients and events load when they are needed. */
function NoteFields() {
  const recipients = useNoteRecipients()
  // Audit C-6: with a date chosen and no event yet, the events of that day (past ones too) are offered.
  // ponytail: otherwise the first 100 events from today; a later one is reached by choosing its date first.
  const noteDate: string | undefined = Form.useWatch('noteDate')
  const chosenEvent: string | undefined = Form.useWatch('eventId')
  const onDay = noteDate && !chosenEvent
  const events = useEvents(onDay ? { fromDate: noteDate, toDate: noteDate } : { fromDate: vietnamToday() }, { pageNumber: 1, pageSize: 100 })
  const { eventName } = useEventNames()
  const { message } = App.useApp()
  const form = Form.useFormInstance()
  // A day changed after an event was chosen: an event of another day is dropped, and the director told (audit #8).
  const dropEventOfAnotherDay = (day?: Dayjs | null) => {
    const event = events.data?.items.find(({ id }) => id === form.getFieldValue('eventId'))
    if (!day || !event || event.date === day.format('YYYY-MM-DD')) return
    form.setFieldValue('eventId', undefined)
    message.info('Đã bỏ chương trình đã chọn vì chương trình đó không thuộc ngày này.')
  }

  return (
    <>
      <Form.Item label="Gửi đến" name="toUserIds" rules={[{ required: true, message: 'Chọn ít nhất một Ca trưởng.' }]}>
        <Select
          {...SELECT_POPUP_PROPS}
          autoFocus
          mode="multiple"
          showSearch
          optionFilterProp="label"
          placeholder="Chọn Ca trưởng"
          loading={recipients.isPending}
          notFoundContent={recipients.isSuccess ? 'Chưa có Ca trưởng nào đang hoạt động.' : undefined}
          options={(recipients.data ?? []).map(({ id, fullName, email }) => ({ value: id, label: fullName || email }))}
        />
      </Form.Item>
      <Flex wrap gap={spacing.md}>
        <Form.Item label="Ngày" name="noteDate" {...dateOnlyFieldProps} style={{ flex: '0 0 188px' }}>
          <DatePicker getPopupContainer={SELECT_POPUP_PROPS.getPopupContainer} placement="bottomLeft" format="DD/MM/YYYY" placeholder="Chọn ngày" onChange={dropEventOfAnotherDay} style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item
          label="Chương trình phụng vụ"
          name="eventId"
          extra="Chọn ngày, chương trình hoặc cả hai."
          dependencies={['noteDate']}
          style={{ flex: '1 1 280px' }}
          rules={[
            ({ getFieldValue }) => ({
              validator: (_, value?: string) =>
                value || getFieldValue('noteDate')
                  ? Promise.resolve()
                  : Promise.reject(new Error('Chọn ngày hoặc chương trình cho ghi chú.')),
            }),
          ]}
        >
          <Select
            {...SELECT_POPUP_PROPS}
            allowClear
            showSearch
            optionFilterProp="label"
            placeholder={onDay ? 'Các chương trình của ngày đã chọn' : 'Các chương trình từ hôm nay'}
            loading={events.isPending}
            options={(events.data?.items ?? [])
              .filter((event) => event.status !== 'cancelled')
              .map((event) => {
                const startsAt = dayjs(`${event.date}T${event.time}`).format('DD/MM/YYYY HH:mm')
                return { value: event.id, label: `${eventName(event)} · ${startsAt}` }
              })}
          />
        </Form.Item>
      </Flex>
      <Form.Item
        label="Nội dung"
        name="content"
        rules={[
          { required: true, whitespace: true, message: 'Vui lòng nhập nội dung ghi chú.' },
          { max: 2000, message: 'Nội dung tối đa 2000 ký tự.' },
        ]}
      >
        <Input.TextArea rows={5} showCount maxLength={2000} placeholder="Nhập lưu ý hoặc yêu cầu gửi tới Ca trưởng…" />
      </Form.Item>
    </>
  )
}

/**
 * Parish Priest: a note or request to Choir Directors (FE-23; Harmonia-BE CreateDirectorNoteRequestValidator). Each
 * chosen Choir Director gets their own copy and a notification.
 */
export function SendNoteDrawer({ open, saving = false, defaultRecipientId, onSubmit, onCancel }: Readonly<SendNoteDrawerProps>) {
  const [form] = Form.useForm<DirectorNoteValues>()
  return (
    <FormDrawer
      isDirty={() => form.isFieldsTouched()}
      open={open}
      title="Gửi ghi chú cho Ca trưởng"
      okText="Gửi ghi chú"
      size={component.drawer.md}
      cancelText={CANCEL_LABEL}
      okButtonProps={{ htmlType: 'submit', loading: saving }}
      cancelButtonProps={{ disabled: saving }}
      onCancel={onCancel}
      destroyOnHidden
      drawerRender={(dom) => (
        <Form<DirectorNoteValues>
          form={form}
          layout="vertical"
          initialValues={defaultRecipientId ? { toUserIds: [defaultRecipientId] } : undefined}
          onFinish={(values) => onSubmit({ ...values, content: values.content.trim() })}
        >
          {dom}
        </Form>
      )}
    >
      <NoteFields />
    </FormDrawer>
  )
}
