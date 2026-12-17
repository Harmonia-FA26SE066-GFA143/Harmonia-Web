import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, App, Avatar, Button, Card, Descriptions, Flex, Input, Modal, Table, Typography, type TableColumnsType } from 'antd'
import dayjs from 'dayjs'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { pageFrom, useUrlParams } from '@/shared/hooks/useUrlParams'
import { paths } from '@/app/router/paths'
import { parseUtc } from '@/lib/api/dates'
import { errorMessage } from '@/lib/api/errors'
import { useDebouncedValue } from '@/shared/hooks/useDebouncedValue'
import { genderLabel, nameInitial, personName } from '@/shared/utils/personName'
import {
  ACTIONS_COLUMN_TITLE,
  CANCEL_LABEL,
  CLOSE_LABEL,
  EmptyCell,
  EmptyChoir,
  EmptyState,
  ErrorState,
  FilterBar,
  Form,
  Icon,
  NoFilterResults,
  PageHeader,
  SectionSkeleton,
  StatusTag,
  ViewDrawer,
} from '@/shared/ui'
import { colors, component, spacing, typography } from '@/styles/tokens'
import { acceptRegistration, deleteRegistration, listRegistrations, type MemberRegistration } from '../api/memberRegistrationsApi'
import { registrationsKey } from '../hooks/useWaitingRegistrations'

const pageSize = 20
const key = registrationsKey
const when = (value: string) => dayjs(parseUtc(value)).format('DD/MM/YYYY HH:mm')

const failure = (error: Error, fallback: string) =>
  errorMessage(
    error,
    {
      MEMBER_REGISTRATION_NOT_FOUND: 'Yêu cầu không còn trong danh sách. Có thể đã được xử lý.',
      USER_EMAIL_ALREADY_EXISTS: 'Email này đã được cấp tài khoản trong hệ thống. Bạn có thể từ chối yêu cầu trùng lặp này.',
    },
    fallback,
  )

/**
 * Admin: requests to join the choir (UC-45). Every row is waiting: the backend has no status, a request leaves the list
 * when it is accepted or deleted. The list carries every field, so the detail reads from it (there is no detail endpoint).
 */
export function MemberRegistrationsPage() {
  const { message, modal } = App.useApp()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  // Kept in the URL, so Back from the choirs page returns to the same search and page (audit F-2).
  const [query, setQuery] = useUrlParams({ q: '', page: '1' })
  const search = query.q
  const page = pageFrom(query.page)
  const setPage = (next: number) => setQuery({ page: String(next) })
  const setSearch = (next: string) => setQuery({ q: next, page: undefined })
  const [viewing, setViewing] = useState<MemberRegistration>()
  const [rejecting, setRejecting] = useState<MemberRegistration>()
  const [rejectForm] = Form.useForm<{ reason: string }>()
  const keyword = useDebouncedValue(search)
  const registrations = useQuery({
    queryKey: [...key, keyword, page],
    queryFn: () => listRegistrations(keyword, page, pageSize),
    placeholderData: keepPreviousData,
  })
  const refresh = () => queryClient.invalidateQueries({ queryKey: key })
  const accept = useMutation({
    mutationFn: acceptRegistration,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['choir-members'] })
      queryClient.invalidateQueries({ queryKey: ['member-profiles'] })
      queryClient.invalidateQueries({ queryKey: ['users', 'accounts'] })
    },
    onSettled: refresh,
  })
  const remove = useMutation({ mutationFn: deleteRegistration, onSettled: refresh })
  const total = registrations.data?.totalCount ?? 0
  // The handled request was the last row of a later page: step back instead of landing on an empty page.
  const leavePageIfEmptied = () => {
    if (registrations.data?.items.length === 1 && page > 1) setPage(page - 1)
  }

  const handleAccept = (item: MemberRegistration) =>
    modal.confirm({
      title: `Chấp nhận yêu cầu của ${item.fullName}?`,
      content: `Hệ thống sẽ tạo tài khoản Ca viên và gửi mật khẩu đầu tiên tới ${item.email}. Yêu cầu sẽ rời danh sách.`,
      okText: 'Tạo tài khoản',
      cancelText: CANCEL_LABEL,
      onOk: () =>
        accept
          .mutateAsync(item.id)
          .then(({ emailSent }) => {
            leavePageIfEmptied()
            // The new member is in no choir yet, and only members of a choir are asked to serve: lead on to that step.
            // B80: the account exists even when the first-password email failed; then the Admin tells the member.
            message[emailSent ? 'success' : 'warning']({
              duration: emailSent ? 8 : 12,
              content: (
                <>
                  {emailSent
                    ? `Đã tạo tài khoản Ca viên cho ${item.fullName}. Mật khẩu ban đầu đã được gửi qua email; nếu chưa nhận được, Ca viên có thể chọn “Quên mật khẩu?” tại trang đăng nhập.`
                    : `Đã tạo tài khoản Ca viên cho ${item.fullName}, nhưng email mật khẩu ban đầu chưa gửi được. Hãy báo ${item.email} chọn “Quên mật khẩu?” tại trang đăng nhập.`}{' '}
                  Hiện Ca viên chưa thuộc ca đoàn nào.{' '}
                  <Button type="link" size="small" style={{ padding: 0 }} onClick={() => navigate(paths.admin.choirs)}>
                    Xếp vào ca đoàn
                  </Button>
                </>
              ),
            })
            setViewing(undefined)
          })
          .catch((error: Error) => message.error(failure(error, 'Không thể chấp nhận yêu cầu. Vui lòng thử lại.'))),
    })

  const handleDelete = (item: MemberRegistration) => {
    setRejecting(item)
  }

  const submitReject = ({ reason }: { reason: string }) => {
    if (!rejecting) return
    const item = rejecting
    remove
      .mutateAsync({ id: item.id, reason })
      .then(() => {
        leavePageIfEmptied()
        message.success(`Đã từ chối yêu cầu. Lý do được gửi tới ${item.email}.`)
        setRejecting(undefined)
        setViewing(undefined)
      })
      .catch((error: Error) => message.error(failure(error, 'Không thể từ chối yêu cầu. Vui lòng thử lại.')))
  }

  const columns: TableColumnsType<MemberRegistration> = [
    {
      key: 'person',
      title: 'Người đăng ký',
      width: 260,
      render: (_, item) => (
        <Flex align="center" gap={12}>
          <Avatar aria-hidden style={{ flexShrink: 0, background: colors.softSurface, color: colors.textBody, fontWeight: 600 }}>
            {nameInitial(item.fullName)}
          </Avatar>
          <Flex vertical align="flex-start" gap={2} style={{ minWidth: 0 }}>
            <Typography.Text strong>{personName(item.fullName, item.saintName)}</Typography.Text>
            <Typography.Text style={{ color: colors.textMuted, fontSize: typography.metadata.fontSize }}>{item.email}</Typography.Text>
            {item.possibleDuplicates?.length ? (
              <StatusTag color="gold" style={{ marginTop: spacing.xs, whiteSpace: 'normal' }}>
                Có thể trùng {item.possibleDuplicates.length} {item.possibleDuplicates.some((d) => d.kind === 'User') ? 'tài khoản hoặc yêu cầu' : 'yêu cầu'}
              </StatusTag>
            ) : null}
          </Flex>
        </Flex>
      ),
    },
    {
      key: 'phone',
      title: 'Điện thoại',
      width: 124,
      render: (_, item) =>
        item.phone ? <span style={{ whiteSpace: 'nowrap' }}>{item.phone}</span> : <EmptyCell text="Chưa có" />,
    },
    {
      key: 'preferredChoir',
      title: 'Ca đoàn mong muốn',
      width: 156,
      render: (_, item) => item.preferredChoirName ?? <EmptyCell text="Chưa chọn" />,
    },
    { key: 'note', title: 'Lời nhắn', ellipsis: { showTitle: true }, render: (_, item) => item.note ?? <EmptyCell text="Không có" /> },
    {
      key: 'createdAt',
      title: 'Gửi lúc',
      width: 148,
      render: (_, item) => <span style={{ whiteSpace: 'nowrap' }}>{when(item.createdAt)}</span>,
    },
    {
      key: 'actions',
      title: ACTIONS_COLUMN_TITLE,
      align: 'center',
      width: 264,
      fixed: 'right',
      render: (_, item) => {
        const hasDuplicates = Boolean(item.possibleDuplicates?.length)
        return (
          <Flex justify="center" gap={4}>
            <Button onClick={() => setViewing(item)} aria-label={`Xem yêu cầu của ${item.fullName}`}>Xem</Button>
            <Button
              type={hasDuplicates ? 'default' : 'primary'}
              onClick={() => handleAccept(item)}
              aria-label={`Chấp nhận yêu cầu của ${item.fullName}`}
            >
              Chấp nhận
            </Button>
            <Button type="text" danger onClick={() => handleDelete(item)} aria-label={`Từ chối yêu cầu của ${item.fullName}`}>Từ chối</Button>
          </Flex>
        )
      },
    },
  ]

  return (
    <>
      <PageHeader
        title="Đăng ký gia nhập"
        description={
          registrations.data && !keyword
            ? `${total} yêu cầu đăng ký tham gia ca đoàn đang chờ xét duyệt.`
            : 'Yêu cầu đăng ký tham gia ca đoàn đang chờ xét duyệt.'
        }
        breadcrumb={[{ title: 'Quản trị hệ thống' }, { title: 'Đăng ký gia nhập' }]}
      />
      {registrations.isPending && <SectionSkeleton rows={6} label="Đang tải danh sách yêu cầu" />}
      {registrations.isError && (
        <ErrorState title="Không thể tải danh sách yêu cầu" error={registrations.error} hasData={registrations.data !== undefined} onRetry={() => registrations.refetch()} retrying={registrations.isFetching} />
      )}
      {registrations.data !== undefined && total === 0 && !keyword && (
        <EmptyState icon={<EmptyChoir />} title="Chưa có yêu cầu nào" description="Các yêu cầu đăng ký tham gia ca đoàn sẽ xuất hiện tại đây." />
      )}
      {registrations.data !== undefined && (total > 0 || keyword) && (
        // The search stands above the table card, not inside it (as on Nominations).
        <Flex vertical gap={spacing.lg}>
          <FilterBar
            resultCount={registrations.isError ? undefined : total}
            error={registrations.isError}
            resultNoun="yêu cầu"
            hasActiveFilters={Boolean(search.trim())}
            onReset={() => setSearch('')}
          >
            <Flex vertical gap={4} style={{ flex: '1 1 260px', maxWidth: 360 }}>
              <label htmlFor="registration-search" style={{ fontSize: typography.metadata.fontSize, color: colors.textMuted }}>Tìm theo họ tên hoặc email</label>
              <Input
                id="registration-search"
                allowClear
                prefix={<Icon name="search" />}
                placeholder="Nhập họ tên hoặc email…"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </Flex>
          </FilterBar>
          <Card styles={{ body: { padding: 0 } }}>
          {total === 0 ? (
            <div style={{ padding: `0 ${spacing.md}px ${spacing.md}px` }}><NoFilterResults onClearFilters={() => setSearch('')} /></div>
          ) : (
            <Table<MemberRegistration>
              rowKey="id"
              columns={columns}
              dataSource={registrations.data.items}
              loading={registrations.isPlaceholderData}
              pagination={{ current: page, pageSize, total, hideOnSinglePage: true, showSizeChanger: false, onChange: setPage }}
              scroll={{ x: 1100 }}
            />
          )}
          </Card>
        </Flex>
      )}

      <ViewDrawer
        open={Boolean(viewing)}
        title={viewing ? `Yêu cầu của ${viewing.fullName}` : 'Yêu cầu'}
        size={component.drawer.sm}
        onClose={() => setViewing(undefined)}
        destroyOnHidden
        footer={
          viewing ? (
            <Flex justify="flex-end" gap={spacing.sm}>
              <Button onClick={() => setViewing(undefined)}>{CLOSE_LABEL}</Button>
              <Button danger onClick={() => handleDelete(viewing)}>Từ chối</Button>
              <Button type="primary" onClick={() => handleAccept(viewing)}>Chấp nhận</Button>
            </Flex>
          ) : null
        }
      >
        {viewing && (
          <Descriptions
            className="hm-key-value"
            column={1}
            items={[
              { key: 'status', label: 'Trạng thái', children: <StatusTag color="gold">Đang chờ xử lý</StatusTag> },
              { key: 'saint', label: 'Tên thánh', children: viewing.saintName ?? <EmptyCell text="Chưa có" /> },
              { key: 'name', label: 'Họ tên', children: viewing.fullName },
              { key: 'gender', label: 'Giới tính', children: genderLabel(viewing.gender) ?? <EmptyCell text="Chưa có" /> },
              { key: 'email', label: 'Email', children: viewing.email },
              { key: 'phone', label: 'Điện thoại', children: viewing.phone ?? <EmptyCell text="Chưa có" /> },
              { key: 'choir', label: 'Ca đoàn mong muốn', children: viewing.preferredChoirName ?? <EmptyCell text="Chưa chọn" /> },
              { key: 'note', label: 'Lời nhắn', children: viewing.note ? <span style={{ whiteSpace: 'pre-line' }}>{viewing.note}</span> : <EmptyCell text="Không có" /> },
              { key: 'at', label: 'Gửi lúc', children: when(viewing.createdAt) },
            ]}
          />
        )}
        {viewing?.possibleDuplicates?.length ? (
          <Alert
            type="warning"
            showIcon
            style={{ marginTop: spacing.lg }}
            title="Có thể trùng với tài khoản hoặc yêu cầu đã có"
            description={
              <ul style={{ margin: 0, paddingInlineStart: spacing.lg }}>
                {viewing.possibleDuplicates.map((d) => (
                  <li key={`${d.kind}-${d.id}`}>
                    {d.kind === 'User' ? 'Tài khoản' : 'Yêu cầu khác'}: {d.fullName} ({d.email}), trùng {d.matchedOn === 'Phone' ? 'số điện thoại' : 'họ tên và tên thánh'}
                  </li>
                ))}
              </ul>
            }
          />
        ) : null}
      </ViewDrawer>

      <Modal
        open={Boolean(rejecting)}
        title={rejecting ? `Từ chối yêu cầu của ${rejecting.fullName}?` : 'Từ chối yêu cầu'}
        okText="Từ chối yêu cầu"
        okButtonProps={{ danger: true, loading: remove.isPending }}
        cancelText={CANCEL_LABEL}
        // A click beside the dialog never drops the typed reason; while sending it cannot close at all.
        cancelButtonProps={{ disabled: remove.isPending }}
        mask={{ closable: false }}
        keyboard={!remove.isPending}
        closable={!remove.isPending}
        onOk={() => rejectForm.submit()}
        onCancel={() => setRejecting(undefined)}
        destroyOnHidden
      >
        <Typography.Paragraph style={{ color: colors.textMuted }}>
          Yêu cầu sẽ rời danh sách và không tạo tài khoản nào. Lý do được gửi qua email tới {rejecting?.email}.
        </Typography.Paragraph>
        <Form form={rejectForm} layout="vertical" onFinish={submitReject} clearOnDestroy>
          <Form.Item
            name="reason"
            label="Lý do từ chối"
            rules={[
              { required: true, whitespace: true, message: 'Vui lòng nhập lý do từ chối.' },
              { max: 500, message: 'Vui lòng nhập tối đa 500 ký tự.' },
            ]}
            style={{ marginBottom: 28 }}
          >
            <Input.TextArea rows={3} showCount maxLength={500} placeholder="Nhập lý do gửi tới người đăng ký…" />
          </Form.Item>
        </Form>
      </Modal>
    </>
  )
}
