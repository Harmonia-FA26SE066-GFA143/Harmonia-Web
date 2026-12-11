import { App, Button, Card, Flex, Typography } from 'antd'
import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { paths } from '@/app/router/paths'
import { getSession } from '@/lib/auth/session'
import { useDebouncedValue } from '@/shared/hooks/useDebouncedValue'
import { AnimatedSwap } from '@/shared/motion'
import { CANCEL_LABEL, EmptyChoir, EmptyState, ErrorState, Icon, NoFilterResults, PageHeader, SectionSkeleton } from '@/shared/ui'
import { colors, spacing, typography } from '@/styles/tokens'
import { accountErrorMessage, duplicateEmailMessage, isDuplicateEmail } from '../accountErrors'
import { emptyAccountFilters, hasActiveFilters, readAccountListState, writeAccountListState } from '../accountFilters'
import { AccountFilterBar } from '../components/AccountFilterBar'
import { AccountFormDrawer } from '../components/AccountFormDrawer'
import { AccountTable } from '../components/AccountTable'
import { useAccounts, useCreateAccount, useSetAccountActive, useUpdateAccount } from '../hooks/useAccounts'
import { accountName, type Account, type AccountFilters, type CreateAccountValues, type UpdateAccountValues } from '../types'

const pageSize = 20

/**
 * Admin: user accounts (FE-47) on `/api/users`. The Admin creates accounts with a role (the backend emails a
 * generated first password), edits email, name and phone, and deactivates or reactivates them (owner decision D1,
 * 2026-10-07: follow the BE). Roles are changed on the Roles page.
 */
export function AccountsPage() {
  const { message, modal } = App.useApp()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { filters, page } = useMemo(() => readAccountListState(searchParams), [searchParams])
  const search = useDebouncedValue(filters.search)
  const query = useMemo(() => ({ ...filters, search }), [filters, search])
  const accounts = useAccounts(query, { pageNumber: page, pageSize })
  const create = useCreateAccount()
  const update = useUpdateAccount()
  const setActive = useSetAccountActive()

  // `account` is set while editing; `open` without it means creating.
  const [form, setForm] = useState<{ open: boolean; account?: Account }>({ open: false })
  const [emailError, setEmailError] = useState<string>()
  const ownId = getSession()?.user.id

  const total = accounts.data?.totalCount ?? 0
  const filtered = hasActiveFilters(query)
  const changeFilters = (next: AccountFilters) => setSearchParams(writeAccountListState(next, 1), { replace: true })
  const setPage = (next: number) => setSearchParams(writeAccountListState(filters, next), { replace: true })
  const resetFilters = () => changeFilters(emptyAccountFilters)
  const closeForm = () => {
    setForm({ open: false })
    setEmailError(undefined)
  }

  const handleSubmit = (values: CreateAccountValues | UpdateAccountValues) => {
    if (create.isPending || update.isPending) return
    setEmailError(undefined)
    const callbacks = {
      onSuccess: (saved: Account) => {
        // The backend creates the account even when the email cannot be sent and now says so (B80, isFirstPasswordEmailSent).
        const joinNote = (values as CreateAccountValues).preferredChoirId ? ' Yêu cầu vào ca đoàn đã chọn đang chờ Ca trưởng duyệt.' : ''
        const created =
          saved.isFirstPasswordEmailSent === false
            ? `Đã tạo tài khoản, nhưng email mật khẩu ban đầu chưa gửi được. Hãy báo chủ tài khoản chọn “Quên mật khẩu?” ở trang đăng nhập để nhận mật khẩu.${joinNote}`
            : `Đã tạo tài khoản. Mật khẩu ban đầu đã được gửi qua email; nếu chưa nhận được, chủ tài khoản có thể chọn “Quên mật khẩu?” ở trang đăng nhập.${joinNote}`
        if (form.account) message.success('Đã lưu thay đổi.')
        else if (saved.isFirstPasswordEmailSent === false) message.warning({ duration: 10, content: created })
        else if ((values as CreateAccountValues).role !== 'director') message.success(created)
        else
          // A new Choir Director directs no choir yet and sees no program until one is theirs.
          message.success({
            duration: 8,
            content: (
              <>
                {created} Ca trưởng chưa phụ trách ca đoàn nào.{' '}
                <Button type="link" size="small" style={{ padding: 0 }} onClick={() => navigate(paths.admin.choirs)}>
                  Giao ca đoàn
                </Button>
              </>
            ),
          })
        closeForm()
      },
      onError: (error: Error) =>
        isDuplicateEmail(error)
          ? setEmailError(duplicateEmailMessage)
          : message.error(accountErrorMessage(error, 'Không thể lưu tài khoản. Vui lòng thử lại.')),
    }
    if (form.account) update.mutate({ id: form.account.id, values }, callbacks)
    else create.mutate(values as CreateAccountValues, callbacks)
  }

  const handleToggleActive = (account: Account) => {
    const active = !account.isActive
    // BE 48b3a5d (UserService.SetActiveAsync): a member's profile turns Inactive and they leave upcoming invitations and
    // rosters; reactivating the account leaves the profile Inactive until their Choir Director turns it back on.
    const member = account.role === 'member'
    modal.confirm({
      title: active ? `Kích hoạt lại tài khoản ${accountName(account)}?` : `Ngừng hoạt động tài khoản ${accountName(account)}?`,
      content: active
        ? `${accountName(account)} sẽ đăng nhập lại được.${member ? ' Hồ sơ ca viên vẫn ở trạng thái ngừng sinh hoạt cho tới khi Ca trưởng kích hoạt lại.' : ''}`
        : `${accountName(account)} sẽ bị đăng xuất ngay và không đăng nhập được cho tới khi được kích hoạt lại.${member ? ' Hồ sơ ca viên chuyển sang ngừng sinh hoạt và được gỡ khỏi xác nhận tham gia, phân công của các Thánh lễ sắp tới; Ca trưởng sẽ nhận được thông báo.' : ''}`,
      okText: active ? 'Kích hoạt' : 'Ngừng hoạt động',
      okButtonProps: { danger: !active },
      cancelText: CANCEL_LABEL,
      // Enter on the deactivation must not run it.
      focusable: { autoFocusButton: active ? 'ok' : 'cancel' },
      onOk: () =>
        setActive
          .mutateAsync({ id: account.id, active })
          .then(() => message.success(active ? 'Đã kích hoạt tài khoản.' : 'Đã ngừng hoạt động tài khoản.'))
          .catch((error: Error) =>
            message.error(accountErrorMessage(error, 'Không thể cập nhật trạng thái. Vui lòng thử lại.')),
          ),
    })
  }

  // The second action takes a fixed width, so "Sửa" stands in one column whichever action or note follows it.
  const renderActions = (account: Account) => (
    <div style={{ display: 'inline-grid', gridTemplateColumns: 'auto 152px', gap: spacing.sm, alignItems: 'center' }}>
      <Button onClick={() => setForm({ open: true, account })} aria-label={`Sửa ${accountName(account)}`}>
        Sửa
      </Button>
      {/* The backend refuses to deactivate the Admin's own account (USER_CANNOT_MODIFY_SELF); say so instead of a gap. */}
      {account.id === ownId && (
        <Typography.Text style={{ color: colors.textMuted, fontSize: typography.metadata.fontSize, textAlign: 'center' }}>
          Không thể tự ngừng
        </Typography.Text>
      )}
      {account.id !== ownId && (
        // A row of outlined red buttons shouted on every account; the destructive action stays red but quiet.
        <Button
          danger={account.isActive}
          type={account.isActive ? 'text' : 'default'}
          block
          onClick={() => handleToggleActive(account)}
          aria-label={`${account.isActive ? 'Ngừng hoạt động' : 'Kích hoạt'} ${accountName(account)}`}
        >
          {account.isActive ? 'Ngừng hoạt động' : 'Kích hoạt'}
        </Button>
      )}
    </div>
  )

  const createButton = (
    <Button type="primary" icon={<Icon name="member-add" />} onClick={() => setForm({ open: true })}>
      Tạo tài khoản
    </Button>
  )

  const totalLine = accounts.data && !filtered ? `${total} tài khoản. ` : ''

  return (
    <>
      <PageHeader
        title="Tài khoản"
        breadcrumb={[{ title: 'Quản trị hệ thống' }, { title: 'Tài khoản' }]}
        description={`${totalLine}Mật khẩu ban đầu được gửi qua email khi tạo tài khoản.`}
        // The empty state carries the only primary action (SYS-06).
        extra={accounts.data !== undefined && total === 0 && !filtered ? undefined : createButton}
      />

      {accounts.isPending && <SectionSkeleton rows={6} label="Đang tải danh sách tài khoản" />}
      {accounts.isError && (
        <ErrorState
          title="Không thể tải danh sách tài khoản"
          error={accounts.error} hasData={accounts.data !== undefined} onRetry={() => accounts.refetch()}
          retrying={accounts.isFetching}
        />
      )}
      {accounts.data !== undefined && total === 0 && !filtered && (
        <EmptyState
          icon={<EmptyChoir />} title="Chưa có tài khoản nào"
          description="Tài khoản bạn tạo sẽ xuất hiện tại đây."
          action={createButton}
        />
      )}
      {accounts.data !== undefined && (total > 0 || filtered) && (
        // The filters stand above the table card, not inside it (as on Nominations).
        <Flex vertical gap={spacing.lg}>
          <AccountFilterBar value={filters} onChange={changeFilters} onReset={resetFilters} resultCount={total} error={accounts.isError} />
          <Card styles={{ body: { padding: 0 } }}>
            <AnimatedSwap swapKey={`${page}:${filters.role ?? ''}:${filters.isActive ?? ''}:${query.search}`} direction="up">
              {total === 0 ? (
                <div style={{ padding: `0 ${spacing.md}px ${spacing.md}px` }}>
                  <NoFilterResults onClearFilters={resetFilters} />
                </div>
              ) : (
                <AccountTable
                  accounts={accounts.data.items}
                  page={page}
                  pageSize={pageSize}
                  total={total}
                  loading={accounts.isPlaceholderData}
                  onPageChange={setPage}
                  renderActions={renderActions}
                />
              )}
            </AnimatedSwap>
          </Card>
        </Flex>
      )}

      <AccountFormDrawer
        open={form.open}
        account={form.account}
        saving={create.isPending || update.isPending}
        emailError={emailError}
        onEmailChange={() => setEmailError(undefined)}
        onSubmit={handleSubmit}
        onCancel={closeForm}
      />
    </>
  )
}
