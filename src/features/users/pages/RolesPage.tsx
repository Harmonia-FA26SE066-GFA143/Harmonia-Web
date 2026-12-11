import { App, Button, Flex, Typography } from 'antd'
import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { paths } from '@/app/router/paths'
import { getSession } from '@/lib/auth/session'
import { useDebouncedValue } from '@/shared/hooks/useDebouncedValue'
import type { SystemRole } from '@/shared/types/account'
import { EmptyState, ErrorState, Icon, NoFilterResults, PageHeader, SectionSkeleton } from '@/shared/ui'
import { colors, spacing } from '@/styles/tokens'
import { accountErrorMessage } from '../accountErrors'
import { emptyAccountFilters, hasActiveFilters, readAccountListState, writeAccountListState } from '../accountFilters'
import { AccountFilterBar } from '../components/AccountFilterBar'
import { AccountTable } from '../components/AccountTable'
import { AssignRoleDrawer } from '../components/AssignRoleDrawer'
import { RoleSummary } from '../components/RoleSummary'
import { useAccounts, useChangeAccountRole, useRoleCounts } from '../hooks/useAccounts'
import { accountName, type Account, type AccountFilters } from '../types'

const pageSize = 20

/**
 * Admin: role assignment (FE-48) on `PUT /api/users/{id}/role`. Every account holds exactly one role. Fine-grained
 * permissions are not configurable (Report 1 does not define them; UNRESOLVED).
 */
export function RolesPage() {
  const navigate = useNavigate()
  const { message } = App.useApp()
  const [searchParams, setSearchParams] = useSearchParams()
  const { filters, page } = useMemo(() => readAccountListState(searchParams), [searchParams])
  const search = useDebouncedValue(filters.search)
  const query = useMemo(() => ({ ...filters, search }), [filters, search])
  const accounts = useAccounts(query, { pageNumber: page, pageSize })
  const counts = useRoleCounts()
  const changeRole = useChangeAccountRole()
  const [changing, setChanging] = useState<Account>()
  const ownId = getSession()?.user.id

  const total = accounts.data?.totalCount ?? 0
  const filtered = hasActiveFilters(query)
  const changeFilters = (next: AccountFilters) => setSearchParams(writeAccountListState(next, 1), { replace: true })
  const setPage = (next: number) => setSearchParams(writeAccountListState(filters, next), { replace: true })
  const resetFilters = () => changeFilters(emptyAccountFilters)

  const handleChangeRole = (role: SystemRole) => {
    if (!changing || changeRole.isPending) return
    changeRole.mutate(
      { id: changing.id, role },
      {
        onSuccess: () => {
          message.success(`Đã thay đổi vai trò của ${accountName(changing)}.`)
          setChanging(undefined)
        },
        onError: (error) => message.error(accountErrorMessage(error, 'Không thể thay đổi vai trò. Vui lòng thử lại.')),
      },
    )
  }

  return (
    <>
      <PageHeader
        title="Vai trò & Phân quyền"
        breadcrumb={[{ title: 'Quản trị hệ thống' }, { title: 'Vai trò & Phân quyền' }]}
        description="Mỗi tài khoản giữ đúng một vai trò. Quyền của từng vai trò do hệ thống quy định."
      />

      {accounts.isPending && <SectionSkeleton rows={6} label="Đang tải vai trò và tài khoản" />}
      {accounts.isError && (
        <ErrorState
          title="Không thể tải vai trò và tài khoản"
          error={accounts.error} hasData={accounts.data !== undefined} onRetry={() => accounts.refetch()}
          retrying={accounts.isFetching}
        />
      )}
      {accounts.data !== undefined && (
        <Flex vertical gap={spacing.lg}>
          <RoleSummary
            counts={counts}
            activeRole={filters.role}
            onSelectRole={(role) => changeFilters({ ...filters, role: filters.role === role ? undefined : role })}
          />
          {!(total === 0 && !filtered) && (
            <AccountFilterBar value={filters} onChange={changeFilters} onReset={resetFilters} resultCount={total} error={accounts.isError} />
          )}
          <section aria-labelledby="role-assignment-heading" className="hm-sheet-section">
            <header className="hm-sheet-section__head">
              <h2 id="role-assignment-heading" className="hm-rubric">
                Gán vai trò cho tài khoản
              </h2>
            </header>
            {total === 0 && !filtered ? (
              <EmptyState
                headingLevel={3}
                title="Chưa có tài khoản nào"
                description="Vui lòng tạo tài khoản ở trang Tài khoản trước."
                action={<Button onClick={() => navigate(paths.admin.accounts)}>Đến trang Tài khoản</Button>}
              />
            ) : total === 0 ? (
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
                // The backend refuses to change the Admin's own role (USER_CANNOT_MODIFY_SELF).
                renderActions={(account) =>
                  account.id === ownId ? (
                    <Typography.Text style={{ color: colors.textMuted }}>Không thể tự đổi vai trò</Typography.Text>
                  ) : (
                    <Button
                      icon={<Icon name="swap" />}
                      onClick={() => setChanging(account)}
                      aria-label={`Thay đổi vai trò của ${accountName(account)}`}
                    >
                      Thay đổi vai trò
                    </Button>
                  )
                }
              />
            )}
          </section>
        </Flex>
      )}

      <AssignRoleDrawer
        account={changing}
        saving={changeRole.isPending}
        onSubmit={handleChangeRole}
        onCancel={() => setChanging(undefined)}
      />
    </>
  )
}
