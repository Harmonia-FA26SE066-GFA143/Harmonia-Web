import { Alert, Button, Flex, Input } from 'antd'
import { useEffect, useRef, useState } from 'react'
import { spacing } from '@/styles/tokens'
import type { PasswordResetRequestValues } from '../types'
import { Form } from '@/shared/ui'

export interface ForgotPasswordFormProps {
  onSubmit: (values: PasswordResetRequestValues) => void
  submitting?: boolean
  failed?: boolean
  /** 429 RATE_LIMIT_EXCEEDED: more than 10 requests a minute from this address (BE 14dabd3). */
  rateLimited?: boolean
}

export function ForgotPasswordForm({ onSubmit, submitting = false, failed = false, rateLimited = false }: Readonly<ForgotPasswordFormProps>) {
  const [form] = Form.useForm<PasswordResetRequestValues>()
  const alertRef = useRef<HTMLDivElement>(null)
  const [emailHasValue, setEmailHasValue] = useState(false)

  useEffect(() => {
    if (failed) alertRef.current?.focus()
  }, [failed])

  return (
    <Flex vertical gap={spacing.md}>
      {failed && (
        <div ref={alertRef} tabIndex={-1} style={{ outline: 'none' }}>
          <Alert
            type="error"
            showIcon
            title="Không thể gửi yêu cầu"
            description={rateLimited ? 'Hệ thống nhận được nhiều yêu cầu liên tiếp. Xin vui lòng đợi khoảng một phút rồi thử lại.' : 'Kết nối tạm thời bị gián đoạn. Xin vui lòng thử lại sau giây lát.'}
            action={
              <Button size="small" onClick={() => form.submit()}>
                Thử lại
              </Button>
            }
          />
        </div>
      )}
      <Form<PasswordResetRequestValues>
        form={form}
        layout="vertical"
        requiredMark={false}
        onValuesChange={(_, values) => setEmailHasValue(Boolean(values.email?.trim()))}
        onFinish={(values) => !submitting && onSubmit(values)}
        noValidate
      >
        <Form.Item
          label="Email"
          name="email"
          validateTrigger={emailHasValue ? 'onBlur' : false}
          rules={[
            { required: true, message: 'Vui lòng nhập email.' },
            { type: 'email', message: 'Email không hợp lệ.' },
            { max: 254, message: 'Email tối đa 254 ký tự.' },
          ]}
        >
          <Input type="email" autoComplete="email" placeholder="ten@giaoxu.org" autoFocus />
        </Form.Item>
        <Button type="primary" htmlType="submit" block loading={submitting}>
          Gửi yêu cầu
        </Button>
      </Form>
    </Flex>
  )
}
