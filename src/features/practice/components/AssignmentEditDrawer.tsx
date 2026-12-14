import { Alert, App, Button, DatePicker, Input, Radio, Typography } from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { useReducer } from 'react'
import { useProgram } from '@/features/liturgical-programs'
import { useSongMaterials } from '@/features/music-library'
import { ApiError } from '@/lib/api/errors'
import { parseUtc } from '@/lib/api/dates'
import { CANCEL_LABEL, Form, FormDrawer, SELECT_POPUP_PROPS } from '@/shared/ui'
import { colors, component, spacing } from '@/styles/tokens'
import { useUpdateAssignment } from '../hooks/usePractice'
import { practiceErrorMessage } from '../practiceErrors'
import { practiceKindOptions, type PracticeAssignment, type PracticeKind } from '../types'
import { enteredPassage, passageScores, type PassageValues } from '../passage'
import { PassageFields } from './PassageFields'

interface Values extends PassageValues {
  title: string
  instruction?: string
  kind?: PracticeKind
  dueDate?: Dayjs
}

/**
 * Edits what an assignment keeps editable: title, instruction, kind and due date (UpdatePracticeAssignmentRequest.cs,
 * validator: title ≤ 200, instruction ≤ 1000, due date after now), and the passage while nobody has submitted (BE
 * bf904ac). Its audience and materials stay as given.
 */
export function AssignmentEditDrawer({ assignment, onClose }: Readonly<{ assignment?: PracticeAssignment; onClose: () => void }>) {
  const { message } = App.useApp()
  const [form] = Form.useForm<Values>()
  const update = useUpdateAssignment()
  // A moved due date must stay before the program's Mass (PRACTICE_DUE_DATE_AFTER_EVENT, PracticeAssignmentService.cs:162-167,
  // checked only when the date changes); the quick extensions could pass it (audit B-4). Parish wall clock, UTC+7.
  const program = useProgram(assignment?.eventId ?? '').data
  const massStart = program ? dayjs(`${program.date}T${program.time.slice(0, 5)}:00+07:00`) : undefined
  const scores = passageScores(useSongMaterials(assignment?.songId ?? '').data, assignment?.materialIds)
  // The file was replaced since the passage was chosen: recordings cannot be scored until the passage is saved again.
  const replaced = scores.some(
    (score) => score.id === assignment?.referenceMaterialId && score.fileRevision !== assignment.referenceFileRevision,
  )
  const savedDue = assignment ? dayjs(parseUtc(assignment.dueDate)) : undefined
  // Re-renders the drawer after a write by code, so its leave guard reads the touched field (FormDrawer `isDirty`).
  const [, rerender] = useReducer((count: number) => count + 1, 0)
  // Marked touched so closing the drawer, or leaving the page, asks before dropping it (form-input audit A2).
  const extend = (target: Dayjs) => {
    form.setFields([{ name: 'dueDate', value: target, touched: true }])
    rerender()
    void form.validateFields(['dueDate']).catch(() => undefined)
  }
  const at21 = (days: number) => dayjs().add(days, 'day').hour(21).minute(0).second(0).millisecond(0)
  // An extension past the program's Mass would only fill an error, so it is not offered (audit A1).
  const extensions = [
    { label: 'Tối mai · 21:00', target: at21(1) },
    { label: '+3 ngày · 21:00', target: at21(3) },
    { label: '+7 ngày · 21:00', target: at21(7) },
  ].filter(({ target }) => !massStart || !target.isAfter(massStart))

  /** Only a passage that changed is sent: the backend refuses any once a member has submitted. */
  const passageChange = (values: PassageValues) => {
    // Without the fields on screen (no score, or still loading) there is nothing to change.
    if (!assignment || !Object.hasOwn(values, 'fromMeasure')) return {}
    const passage = enteredPassage(values, scores)
    if (!passage) return assignment.fromMeasure ? { clearPassage: true } : {}
    const same =
      passage.fromMeasure === assignment.fromMeasure &&
      passage.toMeasure === assignment.toMeasure &&
      passage.referenceMaterialId === assignment.referenceMaterialId
    return same && !replaced ? {} : passage
  }

  const submit = ({ title, instruction, kind, dueDate, ...passage }: Values) => {
    if (!assignment || !dueDate || update.isPending) return
    update.mutate(
      { id: assignment.id, values: { title: title.trim(), instruction: instruction?.trim() || undefined, kind, dueDate: dueDate.toISOString(), ...passageChange(passage) } },
      {
        onSuccess: () => {
          message.success('Đã lưu bài tập.')
          onClose()
        },
        // The drawer stays open so the entered values are not lost.
        onError: (error) =>
          message.error(
            error instanceof ApiError && error.code === 'PRACTICE_ASSIGNMENT_HAS_SUBMISSIONS'
              ? 'Bài tập đã có ca viên gửi bản thu nên không đổi đoạn tập được. Để đoạn tập như cũ thì các phần khác vẫn lưu được.'
              : practiceErrorMessage(error, 'Không thể lưu bài tập. Vui lòng thử lại.'),
          ),
      },
    )
  }

  return (
    <FormDrawer
      open={Boolean(assignment)}
      title="Sửa bài tập"
      size={component.drawer.sm}
      okText="Lưu thay đổi"
      cancelText={CANCEL_LABEL}
      okButtonProps={{ loading: update.isPending }}
      onOk={() => form.submit()}
      onCancel={onClose}
      isDirty={() => form.isFieldsTouched()}
      destroyOnHidden
    >
      {assignment && (
        <Form<Values>
          form={form}
          layout="vertical"
          requiredMark
          onFinish={submit}
          initialValues={{ title: assignment.title, instruction: assignment.instruction, kind: assignment.kind, dueDate: dayjs(parseUtc(assignment.dueDate)), fromMeasure: assignment.fromMeasure, toMeasure: assignment.toMeasure, referenceMaterialId: assignment.referenceMaterialId ?? undefined }}
        >
          <Form.Item label="Tiêu đề" name="title" rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập tiêu đề.' }, { max: 200, message: 'Tối đa 200 ký tự.' }]}>
            <Input />
          </Form.Item>
          <Form.Item label="Hướng dẫn" name="instruction" rules={[{ max: 1000, message: 'Tối đa 1000 ký tự.' }]}>
            <Input.TextArea rows={3} showCount maxLength={1000} placeholder="Hướng dẫn luyện tập cho ca viên" />
          </Form.Item>
          {replaced && (
            <Alert
              type="warning"
              showIcon
              style={{ marginBottom: spacing.md }}
              title="Bản nhạc đã được thay sau khi chọn đoạn tập, nên bản thu chưa chấm tự động được."
              description="Vui lòng kiểm tra lại ô nhịp rồi lưu để dùng bản nhạc mới."
            />
          )}
          <PassageFields scores={scores} />
          <Form.Item label="Loại bài tập" name="kind" extra="Quyết định cách đánh giá tự động bản thu. “Không chỉ định” dựa theo kỹ năng của ca viên; “Khác” (đọc Thánh vịnh, bắt nhịp…) không đánh giá tự động.">
            <Radio.Group optionType="button" buttonStyle="solid" options={practiceKindOptions} />
          </Form.Item>
          <Form.Item
            label="Hạn gửi bản thu"
            name="dueDate"
            extra="Ca viên nhận bài và tài liệu gửi kèm vẫn giữ nguyên như lúc giao."
            style={{ marginBottom: spacing.xs }}
            rules={[
              { required: true, message: 'Vui lòng chọn hạn gửi bản thu.' },
              {
                // BE 5c02ca9 (B77): checked only when the date moves, so an overdue assignment can still be retitled.
                validator: (_, value?: Dayjs) =>
                  !value || value.isAfter(dayjs()) || (savedDue && value.isSame(savedDue, 'minute'))
                    ? Promise.resolve()
                    : Promise.reject(new Error('Hạn gửi bản thu phải sau thời điểm hiện tại.')),
              },
              {
                validator: (_, value?: Dayjs) =>
                  !value || !massStart || (savedDue && value.isSame(savedDue, 'minute')) || !value.isAfter(massStart)
                    ? Promise.resolve()
                    : Promise.reject(new Error(`Hạn gửi bản thu phải trước giờ cử hành của lễ (${massStart.format('HH:mm DD/MM/YYYY')}).`)),
              },
            ]}
          >
            <DatePicker
              getPopupContainer={SELECT_POPUP_PROPS.getPopupContainer}
              placement="bottomLeft"
              showTime={{ format: 'HH:mm', minuteStep: 5 }}
              format="DD/MM/YYYY HH:mm"
              placeholder="Chọn ngày giờ"
              // Days after the program's Mass cannot be picked; the saved day stays (audit A1).
              disabledDate={(date) =>
                date.isBefore(dayjs(), 'day') ||
                Boolean(massStart && date.isAfter(massStart, 'day') && !(savedDue && date.isSame(savedDue, 'day')))
              }
              style={{ width: '100%' }}
            />
          </Form.Item>
          <div className="hm-quick-picks">
            <Typography.Text style={{ color: colors.textMuted, fontSize: 12 }}>Gia hạn nhanh:</Typography.Text>
            {extensions.map(({ label, target }) => (
              <Button key={label} size="small" onClick={() => extend(target)}>
                {label}
              </Button>
            ))}
          </div>
        </Form>
      )}
    </FormDrawer>
  )
}
