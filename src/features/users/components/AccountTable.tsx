import { Avatar, Flex, Table, Typography, type TableColumnsType } from 'antd'
import type { ReactNode } from 'react'
import { roleLabels } from '@/shared/types/account'
import { ACTIONS_COLUMN_TITLE, EmptyCell } from '@/shared/ui'
import { colors, spacing, typography } from '@/styles/tokens'
import type { Account } from '../types'
import { nameInitial, personName } from '@/shared/utils/personName'
import { AccountStatusTag } from './AccountStatusTag'

export interface AccountTableProps {
  accounts: Account[]
  /** Server-side paging of GET /api/users. */
  page: number
  pageSize: number
  total: number
  loading?: boolean
  onPageChange: (page: number) => void
  renderActions: (account: Account) => ReactNode
}

const muted = { color: colors.textMuted, fontSize: typography.metadata.fontSize }

export function AccountTable({ accounts, page, pageSize, total, loading, onPageChange, renderActions }: Readonly<AccountTableProps>) {
  const columns: TableColumnsType<Account> = [
    {
      key: 'account',
      title: 'Tài khoản',
      render: (_, account) => (
        <Flex align="center" gap={12}>
          {/* Neutral: burgundy belongs to the brand and the liturgy, not to account data. */}
          <Avatar aria-hidden style={{ flexShrink: 0, background: colors.softSurface, color: colors.textBody, fontWeight: 600 }}>
            {nameInitial(account.fullName ?? '')}
          </Avatar>
          <Flex vertical gap={2}>
          {account.fullName ? (
            <Typography.Text strong>{personName(account.fullName, account.saintName)}</Typography.Text>
          ) : (
            <EmptyCell text="Chưa có họ tên" />
          )}
          <Typography.Text style={muted}>{account.email}</Typography.Text>
          {account.phone && <Typography.Text style={muted}>{account.phone}</Typography.Text>}
          </Flex>
        </Flex>
      ),
    },
    {
      key: 'role',
      title: 'Vai trò',
      render: (_, account) => roleLabels[account.role],
    },
    {
      key: 'status',
      title: 'Trạng thái',
      render: (_, account) => (
        <Flex vertical align="flex-start" gap={spacing.xs}>
          <AccountStatusTag isActive={account.isActive} />
          {account.isPasswordChangeRequired && (
            <Typography.Text style={muted}>Chưa đổi mật khẩu lần đầu</Typography.Text>
          )}
        </Flex>
      ),
    },
    {
      key: 'actions',
      title: ACTIONS_COLUMN_TITLE,
      align: 'center',
      width: 268,
      render: (_, account) => <Flex justify="center">{renderActions(account)}</Flex>,
    },
  ]

  return (
    <Table<Account>
      rowKey="id"
      columns={columns}
      dataSource={accounts}
      loading={loading}
      pagination={{ current: page, pageSize, total, hideOnSinglePage: true, showSizeChanger: false, onChange: onPageChange }}
      scroll={{ x: 'max-content' }}
    />
  )
}
