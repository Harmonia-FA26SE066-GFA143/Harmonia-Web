import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { App, Button, Card, Flex, Input, Modal, Segmented, Select, Table, Typography, type TableColumnsType } from 'antd'
import dayjs from 'dayjs'
import { useState } from 'react'
import { pageFrom, useUrlParams } from '@/shared/hooks/useUrlParams'
import { parseUtc } from '@/lib/api/dates'
import { errorMessage } from '@/lib/api/errors'
import {
  ACTIONS_COLUMN_TITLE,
  CANCEL_LABEL,
  EmptyCell,
  EmptyChoir,
  EmptyState,
  ErrorState,
  FilterBar,
  Form,
  PageHeader,
  SectionSkeleton,
  SELECT_POPUP_PROPS,
  StatusTag,
  type StatusTagColor,
} from '@/shared/ui'
import { colors, spacing, typography } from '@/styles/tokens'
import {
  approveJoinRequest,
  cancelJoinRequest,
  listJoinRequests,
  rejectJoinRequest,
  type JoinRequest,
  type JoinRequestStatus,
} from '../api/joinRequestsApi'
import { joinRequestsKey } from '../hooks/useJoinRequests'

const pageSize = 20
const when = (value: string) => dayjs(parseUtc(value)).format('DD/MM/YYYY HH:mm')

const statusLabels: Record<JoinRequestStatus, { label: string; color: StatusTagColor }> = {
  Pending: { label: 'Đang chờ', color: 'gold' },
  Approved: { label: 'Đã vào ca đoàn', color: 'green' },
  Rejected: { label: 'Đã từ chối', color: 'red' },
  Cancelled: { label: 'Đã đóng', color: 'default' },
}

/** ChoirJoinRequestService refusals the director or Admin can act on (ErrorStatusMap: 404 / 409 / 400). */
const failure = (error: Error, fallback: string) =>
  errorMessage(
    error,
    {
      CHOIR_JOIN_REQUEST_NOT_FOUND: 'Yêu cầu không còn hoặc không thuộc ca đoàn bạn phụ trách. Danh sách đã được tải lại.',
      CHOIR_JOIN_REQUEST_NOT_PENDING: 'Yêu cầu đã được xử lý hoặc ca viên đã rút. Danh sách đã được tải lại.',
      CHOIR_JOIN_REQUEST_ALREADY_MEMBER: 'Ca viên đã ở trong ca đoàn này.',
      CHOIR_JOIN_REQUEST_REJECT_REASON_REQUIRED: 'Vui lòng nhập lý do từ chối.',
      CHOIR_INACTIVE: 'Ca đoàn đã ngừng hoạt động, không nhận thêm ca viên.',
      CHOIR_NOT_FOUND: 'Ca đoàn không còn tồn tại.',
    },
    fallback,
  )

type Kind = 'requests' | 'invitations'

/**
 * Choir Director and Admin (Pattern: List): members' requests to join or move to a choir, answered here, and the
 * invitations the choir sent, withdrawn here while the member has not answered (`/api/choir-join-requests`). A
 * director sees their own choirs only; the Admin looks after choirs with no director.
 */
export function JoinRequestsPage({ area }: Readonly<{ area: string }>) {
  const { message, modal } = App.useApp()
  const queryClient = useQueryClient()
  // Kept in the URL (audit F-2): Back and a notification link return to the same tab, filter and page. Waiting
  // requests are the default; "all" stands for the cleared status filter.
  const [query, setQuery] = useUrlParams({ kind: 'requests', status: 'Pending', page: '1' })
  const kind: Kind = query.kind === 'invitations' ? 'invitations' : 'requests'
  const status = Object.hasOwn(statusLabels, query.status) ? (query.status as JoinRequestStatus) : query.status === 'all' ? undefined : 'Pending'
  const page = pageFrom(query.page)
  const setPage = (next: number) => setQuery({ page: String(next) })
  const [rejecting, setRejecting] = useState<JoinRequest>()
  const [rejectForm] = Form.useForm<{ reason: string }>()
  const requests = useQuery({
    queryKey: [...joinRequestsKey, kind, status, page],
    queryFn: () => listJoinRequests({ status, isInvitation: kind === 'invitations' }, { pageNumber: page, pageSize }),
    placeholderData: keepPreviousData,
  })
  const settled = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: joinRequestsKey }),
      queryClient.invalidateQueries({ queryKey: ['choir-members'] }),
      queryClient.invalidateQueries({ queryKey: ['member-profiles'] }),
      queryClient.invalidateQueries({ queryKey: ['choirs'] }),
      // An approved transfer leaves the old choir's upcoming events (ChoirService.MoveMemberAsync:349-351, StageLeaveAsync).
      queryClient.invalidateQueries({ queryKey: ['participation'] }),
      queryClient.invalidateQueries({ queryKey: ['roster'] }),
      queryClient.invalidateQueries({ queryKey: ['liturgical-events', 'preparation'] }),
      queryClient.invalidateQueries({ queryKey: ['practice', 'preparation-progress'] }),
    ])
  const approve = useMutation({ mutationFn: approveJoinRequest, onSettled: settled })
  const reject = useMutation({ mutationFn: ({ id, reason }: { id: string; reason: string }) => rejectJoinRequest(id, reason), onSettled: settled })
  const withdraw = useMutation({ mutationFn: cancelJoinRequest, onSettled: settled })
  const total = requests.data?.totalCount ?? 0
  const leavePageIfEmptied = () => {
    if (requests.data?.items.length === 1 && page > 1) setPage(page - 1)
  }

  const handleApprove = (item: JoinRequest) =>
    modal.confirm({
      title: `Nhận ${item.memberFullName} vào ${item.choirName}?`,
      content: item.currentChoirName
        ? `Ca viên sẽ chuyển từ ${item.currentChoirName} sang ${item.choirName} và nhận thông báo. Các yêu cầu khác của ca viên được đóng lại.`
        : `Ca viên sẽ vào ${item.choirName} và nhận thông báo. Các yêu cầu khác của ca viên được đóng lại.`,
      okText: 'Nhận vào ca đoàn',
      cancelText: CANCEL_LABEL,
      onOk: () =>
        approve
          .mutateAsync(item.id)
          .then(() => {
            leavePageIfEmptied()
            message.success(`Đã nhận ${item.memberFullName} vào ${item.choirName}.`)
          })
          .catch((error: Error) => message.error(failure(error, 'Không thể duyệt yêu cầu. Vui lòng thử lại.'))),
    })

  const handleWithdraw = (item: JoinRequest) =>
    modal.confirm({
      title: `Rút lời mời ${item.memberFullName}?`,
      content: `Ca viên sẽ không còn thấy lời mời vào ${item.choirName}.`,
      okText: 'Rút lời mời',
      okButtonProps: { danger: true },
      cancelText: CANCEL_LABEL,
      focusable: { autoFocusButton: 'cancel' },
      onOk: () =>
        withdraw
          .mutateAsync(item.id)
          .then(() => {
            leavePageIfEmptied()
            message.success('Đã rút lời mời.')
          })
          .catch((error: Error) => message.error(failure(error, 'Không thể rút lời mời. Vui lòng thử lại.'))),
    })

  const submitReject = ({ reason }: { reason: string }) => {
    if (!rejecting || reject.isPending) return
    const item = rejecting
    reject
      .mutateAsync({ id: item.id, reason: reason.trim() })
      .then(() => {
        leavePageIfEmptied()
        message.success(`Đã từ chối yêu cầu của ${item.memberFullName}. Ca viên nhận được lý do.`)
        setRejecting(undefined)
      })
      .catch((error: Error) => message.error(failure(error, 'Không thể từ chối yêu cầu. Vui lòng thử lại.')))
  }

  const muted = { color: colors.textMuted, fontSize: typography.metadata.fontSize }
  const columns: TableColumnsType<JoinRequest> = [
    { key: 'member', title: 'Ca viên', render: (_, item) => <Typography.Text strong>{item.memberFullName}</Typography.Text> },
    {
      key: 'choir',
      title: kind === 'requests' ? 'Xin vào' : 'Mời vào',
      render: (_, item) => (
        <Flex vertical gap={2}>
          <span>{item.choirName}</span>
          {item.currentChoirName && <span style={muted}>Đang ở {item.currentChoirName}</span>}
        </Flex>
      ),
    },
    {
      key: 'message',
      title: 'Lời nhắn',
      ellipsis: { showTitle: true },
      render: (_, item) => item.message ?? <EmptyCell text="Không có" />,
    },
    { key: 'at', title: 'Gửi lúc', render: (_, item) => <span style={{ whiteSpace: 'nowrap' }}>{when(item.createdAt)}</span> },
    {
      key: 'status',
      title: 'Trạng thái',
      render: (_, item) => (
        <Flex vertical gap={2} align="flex-start">
          <StatusTag color={statusLabels[item.status].color} style={{ marginInlineEnd: 0 }}>
            {statusLabels[item.status].label}
          </StatusTag>
          {item.rejectReason && <span style={muted}>Lý do: {item.rejectReason}</span>}
        </Flex>
      ),
    },
    {
      key: 'actions',
      title: ACTIONS_COLUMN_TITLE,
      align: 'center',
      render: (_, item) => {
        if (item.status !== 'Pending') return <EmptyCell text="Đã xử lý" />
        if (item.isInvitation) {
          return (
            <Button danger onClick={() => handleWithdraw(item)} aria-label={`Rút lời mời ${item.memberFullName}`}>
              Rút lời mời
            </Button>
          )
        }
        return (
          <Flex justify="center" gap={spacing.xs}>
            <Button type="primary" onClick={() => handleApprove(item)} aria-label={`Nhận ${item.memberFullName}`}>
              Nhận vào ca đoàn
            </Button>
            <Button
              type="text"
              danger
              onClick={() => {
                rejectForm.resetFields()
                setRejecting(item)
              }}
              aria-label={`Từ chối yêu cầu của ${item.memberFullName}`}
            >
              Từ chối
            </Button>
          </Flex>
        )
      },
    },
  ]

  return (
    <>
      <PageHeader
        title="Yêu cầu vào ca đoàn"
        description="Ca viên xin vào hoặc chuyển ca đoàn trên ứng dụng; lời mời bạn gửi ở trang Ca đoàn chờ ca viên trả lời."
        breadcrumb={[{ title: area }, { title: 'Yêu cầu vào ca đoàn' }]}
      />
      <Flex vertical gap={spacing.lg}>
        <FilterBar
          resultCount={requests.isError ? undefined : requests.data && total}
          error={requests.isError}
          resultNoun={kind === 'requests' ? 'yêu cầu' : 'lời mời'}
          hasActiveFilters={status !== 'Pending'}
          onReset={() => setQuery({ status: undefined, page: undefined })}
        >
          <Segmented<Kind>
            aria-label="Loại"
            value={kind}
            onChange={(value) => setQuery({ kind: value, page: undefined })}
            options={[
              { label: 'Yêu cầu của ca viên', value: 'requests' },
              { label: 'Lời mời đã gửi', value: 'invitations' },
            ]}
          />
          <Flex vertical gap={4} style={{ width: 220 }}>
            <label htmlFor="join-request-status" style={{ fontSize: typography.metadata.fontSize, color: colors.textMuted }}>
              Trạng thái
            </label>
            <Select
              {...SELECT_POPUP_PROPS}
              id="join-request-status"
              allowClear
              placeholder="Tất cả trạng thái"
              value={status}
              onChange={(value?: JoinRequestStatus) => setQuery({ status: value ?? 'all', page: undefined })}
              options={(Object.keys(statusLabels) as JoinRequestStatus[]).map((value) => ({ value, label: statusLabels[value].label }))}
            />
          </Flex>
        </FilterBar>
        {requests.isPending && <SectionSkeleton rows={5} label="Đang tải yêu cầu vào ca đoàn" />}
        {requests.isError && (
          <ErrorState title="Không thể tải yêu cầu vào ca đoàn" error={requests.error} hasData={requests.data !== undefined} onRetry={() => requests.refetch()} retrying={requests.isFetching} />
        )}
        {requests.data !== undefined && total === 0 && (
          <EmptyState
            icon={<EmptyChoir />}
            title={kind === 'requests' ? 'Không có yêu cầu nào' : 'Không có lời mời nào'}
            description={
              kind === 'requests'
                ? 'Khi ca viên xin vào hoặc chuyển sang ca đoàn của bạn trên ứng dụng, yêu cầu sẽ xuất hiện tại đây.'
                : 'Mời ca viên ở trang Ca đoàn; lời mời đang chờ trả lời sẽ xuất hiện tại đây.'
            }
          />
        )}
        {requests.data !== undefined && total > 0 && (
          <Card styles={{ body: { padding: 0 } }}>
            <Table<JoinRequest>
              rowKey="id"
              columns={columns}
              dataSource={requests.data.items}
              loading={requests.isPlaceholderData}
              pagination={{ current: page, pageSize, total, hideOnSinglePage: true, showSizeChanger: false, onChange: setPage }}
              scroll={{ x: 'max-content' }}
            />
          </Card>
        )}
      </Flex>

      <Modal
        open={Boolean(rejecting)}
        title={rejecting ? `Từ chối yêu cầu của ${rejecting.memberFullName}?` : 'Từ chối yêu cầu'}
        okText="Từ chối yêu cầu"
        okButtonProps={{ danger: true, loading: reject.isPending }}
        cancelText={CANCEL_LABEL}
        // A click beside the dialog never drops the typed reason; while sending it cannot close at all.
        cancelButtonProps={{ disabled: reject.isPending }}
        mask={{ closable: false }}
        keyboard={!reject.isPending}
        closable={!reject.isPending}
        onOk={() => rejectForm.submit()}
        onCancel={() => setRejecting(undefined)}
        destroyOnHidden
      >
        <Typography.Paragraph style={{ color: colors.textMuted }}>Ca viên sẽ nhận được thông báo kèm lý do.</Typography.Paragraph>
        <Form form={rejectForm} layout="vertical" onFinish={submitReject}>
          <Form.Item
            name="reason"
            label="Lý do từ chối"
            rules={[
              { required: true, whitespace: true, message: 'Vui lòng nhập lý do từ chối.' },
              { max: 500, message: 'Vui lòng nhập tối đa 500 ký tự.' },
            ]}
          >
            <Input.TextArea rows={3} showCount maxLength={500} />
          </Form.Item>
        </Form>
      </Modal>
    </>
  )
}

export const DirectorJoinRequestsPage = () => <JoinRequestsPage area="Ca trưởng" />
export const AdminJoinRequestsPage = () => <JoinRequestsPage area="Quản trị hệ thống" />

