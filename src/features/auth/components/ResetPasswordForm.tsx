import { Alert, Button, Flex, Input } from 'antd'
import { useEffect, useRef, useState } from 'react'
import { spacing } from '@/styles/tokens'
import type { NewPasswordFormValues } from '../types'
import { Form } from '@/shared/ui'

/** Backend rule for a new password (Harmonia-BE PasswordRuleExtensions.StrongPassword). */
export const passwordRuleMessage = 'Mật khẩu cần ít nhất 8 ký tự, gồm cả chữ và số.'

function isStrongPassword(value: string) {
  return value.length >= 8 && /\p{L}/u.test(value) && /\d/.test(value)
}

export interface ResetPasswordFormProps {
  onSubmit: (values: NewPasswordFormValues) => void
  submitting?: boolean
  /** The request failed for a reason the form cannot point at (connection, server). */
  failed?: boolean
  /** 429 RATE_LIMIT_EXCEEDED on reset-password (BE 14dabd3). */
  rateLimited?: boolean
  /** The backend rejected the new password. */
  passwordError?: string
  /** Change form: also asks for the current password. */
  askCurrentPassword?: boolean
  /** The backend rejected the current password. */
  currentPasswordError?: string
  submitText?: string
}

/** New password with confirmation, for the reset link and for changing the password while signed in. */
export function ResetPasswordForm({
  onSubmit,
  submitting = false,
  failed = false,
  rateLimited = false,
  passwordError,
  askCurrentPassword = false,
  currentPasswordError,
  submitText = 'Đặt lại mật khẩu',
}: Readonly<ResetPasswordFormProps>) {
  const [form] = Form.useForm<NewPasswordFormValues>()
  const alertRef = useRef<HTMLDivElement>(null)
  const [dismissedCurrent, setDismissedCurrent] = useState<string>()
  const [dismissedPassword, setDismissedPassword] = useState<string>()

  useEffect(() => {
    if (failed) alertRef.current?.focus()
  }, [failed])

  const shownCurrentError = currentPasswordError && currentPasswordError !== dismissedCurrent ? currentPasswordError : undefined
  const shownPasswordError = passwordError && passwordError !== dismissedPassword ? passwordError : undefined

  return (
    <Flex vertical gap={spacing.md}>
      {failed && (
        <div ref={alertRef} tabIndex={-1} style={{ outline: 'none' }}>
          <Alert
            type="error"
            showIcon
            title={askCurrentPassword ? 'Không thể đổi mật khẩu' : 'Không thể đặt lại mật khẩu'}
            description={rateLimited ? 'Hệ thống nhận được nhiều yêu cầu liên tiếp. Xin vui lòng đợi khoảng một phút rồi thử lại.' : 'Kết nối tạm thời bị gián đoạn. Xin vui lòng thử lại sau giây lát.'}
            action={
              <Button size="small" onClick={() => form.submit()}>
                Thử lại
              </Button>
            }
          />
        </div>
      )}
      <Form<NewPasswordFormValues>
        form={form}
        layout="vertical"
        requiredMark={false}
        onValuesChange={(changed) => {
          if ('currentPassword' in changed && currentPasswordError) setDismissedCurrent(currentPasswordError)
          if ('newPassword' in changed && passwordError) setDismissedPassword(passwordError)
        }}
        onFinish={(values) => {
          if (submitting) return
          setDismissedCurrent(undefined)
          setDismissedPassword(undefined)
          onSubmit(values)
        }}
      >
        {askCurrentPassword && (
          <Form.Item
            label="Mật khẩu hiện tại"
            name="currentPassword"
            validateStatus={shownCurrentError ? 'error' : undefined}
            help={shownCurrentError}
            rules={[{ required: true, message: 'Vui lòng nhập mật khẩu hiện tại.' }]}
          >
            <Input.Password autoComplete="current-password" autoFocus />
          </Form.Item>
        )}
        <Form.Item
          label="Mật khẩu mới"
          name="newPassword"
          extra="Ít nhất 8 ký tự, gồm cả chữ và số."
          validateStatus={shownPasswordError ? 'error' : undefined}
          help={shownPasswordError}
          rules={[
            { required: true, message: 'Vui lòng nhập mật khẩu mới.' },
            {
              validator: (_, value?: string) =>
                !value || isStrongPassword(value) ? Promise.resolve() : Promise.reject(new Error(passwordRuleMessage)),
            },
          ]}
        >
          <Input.Password autoComplete="new-password" autoFocus={!askCurrentPassword} placeholder="Nhập mật khẩu mới" />
        </Form.Item>
        <Form.Item
          label="Xác nhận mật khẩu"
          name="confirmPassword"
          dependencies={['newPassword']}
          rules={[
            { required: true, message: 'Vui lòng nhập lại mật khẩu mới.' },
            ({ getFieldValue }) => ({
              validator: (_, value?: string) =>
                !value || value === getFieldValue('newPassword')
                  ? Promise.resolve()
                  : Promise.reject(new Error('Mật khẩu xác nhận không khớp.')),
            }),
          ]}
        >
          <Input.Password autoComplete="new-password" placeholder="Nhập lại mật khẩu mới" />
        </Form.Item>
        <Button type="primary" htmlType="submit" block loading={submitting} style={{ marginTop: spacing.xs }}>
          {submitText}
        </Button>
      </Form>
    </Flex>
  )
}
