import { Input, Modal, Typography } from 'antd'
import type { PendingSkill } from '../types'
import { CANCEL_LABEL, Form, voicePartName } from '@/shared/ui'

export interface RejectSkillModalProps {
  /** The declaration being rejected, or the approved skill being revoked; the modal is closed without one. */
  skill?: Pick<PendingSkill, 'memberName' | 'skillName'>
  /** Multiple declarations of the same member being rejected together with one reason. */
  skills?: Pick<PendingSkill, 'memberName' | 'skillName'>[]
  /** Revoke an approved skill instead of rejecting a declaration (same reason rules, RevokeMemberSkillRequestValidator). */
  revoke?: boolean
  saving?: boolean
  onSubmit: (reason: string) => void
  onCancel: () => void
  /** Called once the modal has closed, after Ant Design has given the focus back. */
  afterClose?: () => void
}

/** Asks for the reason the member will see (Harmonia-BE RejectMemberSkillRequestValidator: required, ≤ 500). */
export function RejectSkillModal({ skill, skills, revoke = false, saving = false, onSubmit, onCancel, afterClose }: Readonly<RejectSkillModalProps>) {
  const targets = skills && skills.length > 0 ? skills : skill ? [skill] : []
  const multiple = !revoke && targets.length > 1
  const first = targets[0]
  const verb = revoke ? 'thu hồi' : 'từ chối'
  return (
    <Modal
      open={targets.length > 0}
      title={revoke ? 'Thu hồi kỹ năng' : multiple ? 'Từ chối kỹ năng của ca viên' : 'Từ chối kỹ năng'}
      okText={revoke ? 'Thu hồi' : multiple ? `Từ chối cả ${targets.length} kỹ năng` : 'Từ chối'}
      cancelText={CANCEL_LABEL}
      okButtonProps={{ htmlType: 'submit', danger: true, loading: saving }}
      cancelButtonProps={{ disabled: saving }}
      onCancel={onCancel}
      afterClose={afterClose}
      // A click beside the dialog never drops the typed reason; while saving it cannot close at all.
      mask={{ closable: false }}
      keyboard={!saving}
      closable={!saving}
      destroyOnHidden
      modalRender={(dom) => (
        <Form<{ reason: string }>
          layout="vertical"
          onFinish={({ reason }) => onSubmit(reason.trim())}
        >
          {dom}
        </Form>
      )}
    >
      {first && (
        <Typography.Paragraph>
          {multiple ? (
            <>
              {first.memberName} khai báo {targets.length} kỹ năng:{' '}
              <Typography.Text strong>{targets.map((item) => voicePartName(item.skillName)).join(', ')}</Typography.Text>. Ca viên sẽ nhận được lý do bạn nhập.
            </>
          ) : (
            <>
              {revoke ? `${first.memberName} đang có kỹ năng ` : `${first.memberName} khai báo kỹ năng `}
              <Typography.Text strong>{voicePartName(first.skillName)}</Typography.Text>. Ca viên sẽ nhận được lý do bạn nhập.
              {revoke && ' Từ nay, kỹ năng này sẽ không còn được dùng để phân công phục vụ.'}
            </>
          )}
        </Typography.Paragraph>
      )}
      <Form.Item
        label={`Lý do ${verb}`}
        name="reason"
        rules={[
          { required: true, whitespace: true, message: `Vui lòng nhập lý do ${verb}.` },
          { max: 500, message: 'Lý do tối đa 500 ký tự.' },
        ]}
      >
        <Input.TextArea
          rows={4}
          showCount
          maxLength={500}
          autoFocus
          placeholder={
            revoke
              ? 'Ví dụ: Ca viên tạm chuyển bè, cần đánh giá lại trước khi phân công.'
              : 'Ví dụ: Cần luyện thêm cao độ và nhịp trước khi duyệt bè này.'
          }
        />
      </Form.Item>
    </Modal>
  )
}
