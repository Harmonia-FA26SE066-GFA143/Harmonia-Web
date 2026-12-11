import { App, Button, Flex, Input, Modal, Select, Typography } from 'antd'
import { useEffect } from 'react'
import { Form, SELECT_POPUP_PROPS } from '@/shared/ui'
import { colors, spacing } from '@/styles/tokens'
import { choirErrorMessage } from '../choirErrors'
import { useChoirs, useDirectorCandidates, useSetSubstituteDirector } from '../hooks/useChoirs'
import type { EventChoir } from '../types'

interface Fields {
  directorId?: string
  reason?: string
}

const startValues = (choir: EventChoir): Fields => ({
  directorId: choir.substituteDirectorId,
  reason: choir.substituteDirectorId ? choir.reason : undefined,
})

export interface SubstituteDirectorModalProps {
  eventId: string
  /** The serving choir being edited; the modal is closed without one. */
  choir?: EventChoir
  onClose: () => void
}

/**
 * Parish Priest: another Choir Director stands in for a serving choir's director at this event only, e.g. when the
 * director is suddenly absent (`PUT …/choirs/{choirId}/substitute-director`, BE ff72860). Both keep the director's
 * rights at this event. Candidates combine `GET /api/director-notes/recipients` (every active Choir Director, B48)
 * and `GET /api/choirs`.
 */
export function SubstituteDirectorModal({ eventId, choir, onClose }: Readonly<SubstituteDirectorModalProps>) {
  const { message } = App.useApp()
  const [form] = Form.useForm<Fields>()
  const parish = useChoirs(Boolean(choir))
  const recipients = useDirectorCandidates(Boolean(choir))
  const save = useSetSubstituteDirector(eventId)
  // The form store outlives the dialog and wins over `initialValues`, so every opening sets the opened choir's own
  // values explicitly (resetting alone would bring back the previous choir's initial values).
  useEffect(() => {
    if (!choir) return
    form.resetFields()
    form.setFieldsValue(startValues(choir))
  }, [choir, form])

  const directors = new Map<string, string>()
  for (const { directorId, directorName } of parish.data ?? []) {
    if (directorId && directorName && directorId !== choir?.directorId) directors.set(directorId, directorName)
  }
  for (const { id, fullName } of recipients.data ?? []) {
    if (id !== choir?.directorId) directors.set(id, fullName)
  }
  const options = [...directors].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label, 'vi'))

  const submit = (directorId: string | null, reason?: string) =>
    choir &&
    save.mutate(
      { choirId: choir.choirId, directorId, reason },
      {
        onSuccess: () => {
          message.success(directorId ? 'Đã đặt Ca trưởng thay thế.' : 'Đã gỡ Ca trưởng thay thế.')
          onClose()
        },
        onError: (error) => message.error(choirErrorMessage(error, 'Không thể lưu Ca trưởng thay thế. Vui lòng thử lại.')),
      },
    )

  return (
    <Modal
      open={Boolean(choir)}
      title={choir && `Ca trưởng thay thế · ${choir.name}`}
      destroyOnHidden
      onCancel={onClose}
      // A click beside the dialog never drops the typed reason; while saving it cannot close at all.
      mask={{ closable: false }}
      keyboard={!save.isPending}
      closable={!save.isPending}
      footer={
        <Flex justify="space-between" align="center" gap={spacing.sm} wrap>
          <div>
            {choir?.substituteDirectorId && (
              <Button danger disabled={save.isPending} onClick={() => submit(null)}>
                Gỡ Ca trưởng thay thế
              </Button>
            )}
          </div>
          <Flex gap={spacing.sm}>
            <Button onClick={onClose} disabled={save.isPending}>
              Hủy
            </Button>
            <Button type="primary" loading={save.isPending} onClick={() => form.submit()}>
              Lưu
            </Button>
          </Flex>
        </Flex>
      }
    >
      {choir && (
        <Form<Fields>
          form={form}
          layout="vertical"
          initialValues={startValues(choir)}
          onFinish={({ directorId, reason }) => directorId && submit(directorId, reason?.trim())}
        >
          <div className="hm-form-context">
            <Typography.Paragraph style={{ margin: 0, color: colors.textMuted }}>
              Chỉ áp dụng cho lễ này. Ca trưởng thay thế có quyền Ca trưởng của ca đoàn ở lễ này
              {choir.directorName ? `; ${choir.directorName} vẫn giữ quyền.` : '.'}
            </Typography.Paragraph>
          </div>
          <Form.Item label="Ca trưởng thay thế" name="directorId" rules={[{ required: true, message: 'Vui lòng chọn Ca trưởng thay thế.' }]}>
            <Select
              {...SELECT_POPUP_PROPS}
              showSearch
              optionFilterProp="label"
              placeholder="Chọn Ca trưởng"
              loading={parish.isPending}
              options={options}
              notFoundContent={parish.isError ? 'Không thể tải danh sách Ca trưởng.' : 'Không có Ca trưởng nào khác.'}
            />
          </Form.Item>
          <Form.Item
            label="Lý do"
            name="reason"
            rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập lý do.' }]}
            extra="Gửi kèm thông báo."
          >
            <Input.TextArea rows={2} maxLength={500} showCount placeholder="Ví dụ: Ca trưởng bận việc đột xuất" />
          </Form.Item>
        </Form>
      )}
    </Modal>
  )
}
