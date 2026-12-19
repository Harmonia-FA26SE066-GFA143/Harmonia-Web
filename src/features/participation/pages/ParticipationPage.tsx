import { Alert, App, Avatar, Button, Card, Flex, Input, Popconfirm, Segmented, Table, Typography, type TableColumnsType } from 'antd'
import type { HubLiveStatus } from '@/lib/api/notificationHub'
import dayjs from 'dayjs'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { PickedProgramFeedback, rememberProgram, usePickedProgram } from '@/features/liturgical-programs'
import { isPlanningDirector, LeadChoirNotice, NoChoirNotice, useEventChoirs } from '@/features/choirs'
import { useAllChoirMembers } from '@/features/members'
import { formatDateTime, parseUtc, vietnamNow, vietnamToday } from '@/lib/api/dates'
import { AnimatedSwap } from '@/shared/motion'
import {
  CANCEL_LABEL,
  EmptyCell,
  EmptyChoir,
  EmptyState,
  EmptyWeek,
  ErrorState,
  Icon,
  inVoicePart,
  NoFilterResults,
  PageHeader,
  SectionSkeleton,
  StatusTag,
  UnassignedVoiceCell,
  voiceParts,
  type StatusTagColor,
} from '@/shared/ui'
import { nameInitial } from '@/shared/utils/personName'
import { matchesSearch } from '@/shared/utils/search'
import { colors, spacing, typography } from '@/styles/tokens'
import { ProgramPicker, ResponseSummary } from '../components/ResponseSummary'
import { ResponsesByPart } from '../components/ResponsesByPart'
import { SendRequestDrawer } from '../components/SendRequestDrawer'
import {
  useConfirmAllParticipation,
  useParticipation,
  useParticipationLive,
  useRemindParticipation,
  useSendParticipationRequests,
} from '../hooks/useParticipation'
import { participationErrorMessage } from '../participationErrors'
import { participationResponseLabels, type ParticipationRequest, type ParticipationResponse } from '../types'

type ResponseFilter = 'all' | ParticipationResponse | 'none' | 'note'

const liveLabels: Record<HubLiveStatus, { text: string; className: string }> = {
  connecting: { text: 'Đang kết nối…', className: 'notes-live is-connecting' },
  connected: { text: 'Phản hồi cập nhật trực tiếp', className: 'notes-live is-live' },
  reconnecting: { text: 'Mất kết nối, đang thử lại', className: 'notes-live' },
}

const responseColors: Record<ParticipationResponse, StatusTagColor> = { confirmed: 'green', unsure: 'gold', declined: 'red' }

/** Whether a request shows under the chosen filter tab. */
function inFilter(request: ParticipationRequest, filter: ResponseFilter) {
  if (filter === 'all') return true
  if (filter === 'none') return !request.response
  if (filter === 'note') return Boolean(request.note)
  return request.response === filter
}

/** The member's voice parts in words, from their approved skills. */
const partsOf = (skills: readonly string[]) => voiceParts.filter(({ pattern }) => inVoicePart(skills, pattern)).map(({ name }) => name).join(', ')

/** Skills are not part of a request; they come from the member profiles. */
const columnsFor = (skillsOf: Map<string, string[]>): TableColumnsType<ParticipationRequest> => [
  {
    key: 'name',
    title: 'Ca viên',
    render: (_, request) => (
      <Flex align="center" gap={spacing.md}>
        <Avatar aria-hidden style={{ background: colors.softSurface, color: colors.textMuted, fontWeight: 600, flexShrink: 0 }}>
          {nameInitial(request.fullName)}
        </Avatar>
        <Flex vertical align="start" gap={2}>
          <Typography.Text strong>{request.fullName}</Typography.Text>
          {request.hasTimeConflict && (
            // A warning only: assigning them in the roster would be refused (ROSTER_MEMBER_TIME_CONFLICT).
            <StatusTag color="gold" style={{ marginInlineEnd: 0 }}>
              Trùng giờ lễ khác
            </StatusTag>
          )}
        </Flex>
      </Flex>
    ),
  },
  {
    key: 'part',
    title: 'Bè',
    render: (_, request) => partsOf(skillsOf.get(request.memberId) ?? []) || <UnassignedVoiceCell />,
  },
  {
    key: 'response',
    title: 'Phản hồi',
    render: (_, request) =>
      request.response ? (
        <StatusTag color={responseColors[request.response]} style={{ marginInlineEnd: 0 }}>
          {participationResponseLabels[request.response]}
        </StatusTag>
      ) : (
        <StatusTag mark="draft" style={{ marginInlineEnd: 0 }}>
          Chưa phản hồi
        </StatusTag>
      ),
  },
  {
    key: 'respondedAt',
    title: 'Thời điểm',
    render: (_, request) =>
      request.respondedAt ? <Typography.Text>{formatDateTime(request.respondedAt)}</Typography.Text> : <EmptyCell />,
  },
  {
    key: 'note',
    title: 'Ghi chú',
    render: (_, request) => request.note ?? <EmptyCell />,
  },
]

/**
 * Choir Director: send participation confirmation requests for a liturgical program and follow the responses
 * (FE-06, FE-33–FE-34) on `/api/event-participations`. The Director picks the recipients; each member is asked once
 * per program, so a later send only reaches members not asked yet. This supersedes resending to non-responders
 * (decision 2026-09-29; owner decision 2026-10-07: follow the BE).
 * `?programId=` selects the program (link from the program detail), a past one included, read only; without it the
 * next upcoming program. A program the backend does not know is said so, never replaced by another one.
 * Answers arrive live (FE-34, B52, `useParticipationLive`); the list also refreshes on focus and with the refresh button.
 */
export function ParticipationPage() {
  const { message } = App.useApp()
  const [searchParams, setSearchParams] = useSearchParams()
  const { programs, lookup, program, options: allPrograms, looking, missing } = usePickedProgram(searchParams.get('programId'))
  const today = vietnamToday()
  const now = vietnamNow()
  // No request for a program that is already past (EventParticipationService.HasPassed: EventDate+Time <= VietnamTime.Now),
  // cancelled, or served by a non-lead director (D8).
  const isPast = program !== undefined && `${program.date}T${program.time.slice(0, 5)}` <= now
  const eventChoirs = useEventChoirs(program?.id)
  // Not lead while the choirs load, so a non-lead director never sees write buttons that would answer CHOIR_NOT_LEAD; if
  // they fail to load, the backend decides.
  const isLead = eventChoirs.isPending ? false : eventChoirs.data ? isPlanningDirector(eventChoirs.data) : true
  // Only a published program takes requests (LITURGICAL_EVENT_NOT_PUBLISHED, EventParticipationService.cs:51); a link may
  // still open a draft or a cancelled one (audit B-5).
  const canWrite = !isPast && program?.status === 'published' && isLead
  // Owner 2026-12-04: "Xác nhận hộ" stays after the Mass, for demos on past events; the BE allows it on purpose
  // (EventParticipationService.cs:158-159) and refuses only a cancelled event or a non-lead director.
  const canConfirmAll = program?.status === 'published' && isLead
  const participation = useParticipation(program?.id)
  const live = useParticipationLive(program?.id)
  const send = useSendParticipationRequests(program?.id ?? '')
  const confirmAll = useConfirmAllParticipation(program?.id ?? '')
  const remind = useRemindParticipation(program?.id ?? '')
  const [picking, setPicking] = useState(false)
  const [filter, setFilter] = useState<ResponseFilter>('all')
  const [search, setSearch] = useState('')
  // Another program starts unfiltered: a filter kept from the last one could make its list look empty.
  const [filteredProgramId, setFilteredProgramId] = useState(program?.id)
  if (program?.id !== filteredProgramId) {
    setFilteredProgramId(program?.id)
    setFilter('all')
    setSearch('')
  }
  // By event: a Choir Director's own list holds their choirs only since BE cdfd99d; the event keeps every serving choir.
  const members = useAllChoirMembers(true, program?.id)
  const skillsOf = useMemo(() => new Map((members.data ?? []).map((member) => [member.id, member.skills])), [members.data])
  const columns = useMemo(() => columnsFor(skillsOf), [skillsOf])

  const requests = useMemo(() => participation.data ?? [], [participation.data])
  const countResponses = (list: ParticipationRequest[]) => {
    const count = (response?: ParticipationResponse) => list.filter((request) => request.response === response).length
    return { sent: list.length, confirmed: count('confirmed'), unsure: count('unsure'), declined: count('declined'), none: count(), note: list.filter((request) => request.note).length }
  }
  // The summary counts every request; the filter tabs count the ones that match the search, like the list below them.
  const counts = useMemo(() => countResponses(requests), [requests])
  const searched = useMemo(
    () => requests.filter((request) => matchesSearch(search, request.fullName, ...(skillsOf.get(request.memberId) ?? []))),
    [requests, search, skillsOf],
  )
  const tabCounts = useMemo(() => countResponses(searched), [searched])
  // The first send; later sends only reach members not asked yet.
  const firstRequest = requests.reduce<string | undefined>(
    (first, request) => (!first || parseUtc(request.requestedAt).getTime() < parseUtc(first).getTime() ? request.requestedAt : first),
    undefined,
  )
  const invitedOn = firstRequest ? dayjs(parseUtc(firstRequest)).format('DD/MM') : undefined
  const visible = searched.filter((request) => inFilter(request, filter))

  const handleSend = (memberIds?: string[]) =>
    send.mutate(memberIds, {
      onSuccess: () => {
        message.success(memberIds ? `Đã gửi yêu cầu xác nhận cho ${memberIds.length} ca viên.` : 'Đã gửi yêu cầu xác nhận cho các ca viên chưa được mời.')
        setPicking(false)
      },
      onError: (error) => message.error(participationErrorMessage(error, 'Không thể gửi yêu cầu. Vui lòng thử lại.')),
    })

  const handleRemind = () =>
    remind.mutate(undefined, {
      onSuccess: ({ remindedCount, pendingCount }) =>
        message.success(
          remindedCount === pendingCount
            ? `Đã nhắc ${remindedCount} ca viên chưa phản hồi.`
            : `Đã nhắc ${remindedCount} trong ${pendingCount} ca viên chưa phản hồi; những người còn lại vừa được nhắc gần đây.`,
        ),
      onError: (error) => message.error(participationErrorMessage(error, 'Không thể gửi lời nhắc. Vui lòng thử lại.')),
    })

  const handleConfirmAll = () =>
    confirmAll.mutate(undefined, {
      onSuccess: () => message.success('Đã xác nhận hộ các ca viên chưa phản hồi.'),
      onError: (error) => message.error(participationErrorMessage(error, 'Không thể xác nhận hộ. Vui lòng thử lại.')),
    })

  const sendButton = (
    <Button type="primary" icon={<Icon name="send" />} onClick={() => setPicking(true)} disabled={participation.data === undefined}>
      Gửi yêu cầu xác nhận
    </Button>
  )

  return (
    <>
      <PageHeader
        title="Xác nhận tham gia"
        breadcrumb={[{ title: 'Ca trưởng' }, { title: 'Xác nhận tham gia' }]}
        description="Gửi lời mời xác nhận phục vụ, theo dõi phản hồi theo bè và nhắc ca viên chưa trả lời."
      />
      <PickedProgramFeedback
        programs={programs}
        lookup={lookup}
        looking={looking}
        missing={missing}
        onShowUpcoming={() => {
          rememberProgram(undefined)
          setSearchParams({})
        }}
      />
      {programs.data !== undefined && !program && !searchParams.get('programId') && (
        <>
          <NoChoirNotice />
          <EmptyState icon={<EmptyWeek />} title="Chưa có lễ" description="Yêu cầu xác nhận tham gia được gửi theo từng lễ." />
        </>
      )}
      {program && (
        <Flex vertical gap={spacing.lg}>
          <div className="ctb-filters">
            <ProgramPicker program={program} programs={allPrograms} today={today} onPick={(programId) => setSearchParams({ programId })} />
            {requests.length > 0 && (
              <Segmented<ResponseFilter>
                aria-label="Lọc phản hồi"
                value={filter}
                onChange={setFilter}
                style={{ maxWidth: '100%', overflowX: 'auto' }}
                options={[
                  { value: 'all', label: `Tất cả (${tabCounts.sent})` },
                  { value: 'none', label: `Chưa phản hồi (${tabCounts.none})` },
                  { value: 'note', label: `Có ghi chú (${tabCounts.note})` },
                  { value: 'confirmed', label: `${participationResponseLabels.confirmed} (${tabCounts.confirmed})` },
                  { value: 'unsure', label: `${participationResponseLabels.unsure} (${tabCounts.unsure})` },
                  { value: 'declined', label: `${participationResponseLabels.declined} (${tabCounts.declined})` },
                ]}
              />
            )}
            {invitedOn && (
              <span className="ctb-filters__end">
                Lời mời gửi ngày {invitedOn} · {requests.length} ca viên
              </span>
            )}
          </div>
          <LeadChoirNotice eventId={program.id} />
          {participation.data !== undefined && requests.length > 0 && (
            <ResponseSummary
              counts={counts}
              activeFilter={filter}
              onSelectFilter={(next) => setFilter((current) => (current === next ? 'all' : next))}
            />
          )}
          {isPast && requests.length > 0 && (
            <Alert type="info" showIcon title="Lễ đã qua: không gửi thêm yêu cầu xác nhận được." />
          )}
          {participation.isPending && <SectionSkeleton rows={8} label="Đang tải phản hồi" />}
          {participation.isError && (
            <ErrorState
              title="Không thể tải phản hồi xác nhận"
              error={participation.error} hasData={participation.data !== undefined} onRetry={() => participation.refetch()}
              retrying={participation.isFetching}
            />
          )}
          {participation.data !== undefined && requests.length === 0 && (
            <EmptyState
              icon={<EmptyChoir />}
              title="Chưa gửi yêu cầu xác nhận"
              // Says why there is no send button, from the same conditions as `canWrite`.
              description={
                program.status === 'cancelled'
                  ? 'Lễ đã bị hủy nên không gửi được yêu cầu xác nhận.'
                  : program.status !== 'published'
                    ? 'Lễ chưa được công bố nên chưa gửi được yêu cầu xác nhận.'
                    : isPast
                      ? 'Lễ đã qua nên không gửi được yêu cầu xác nhận.'
                      : eventChoirs.data && !isLead
                        ? 'Chỉ Ca trưởng của ca đoàn phụ trách lễ mới gửi được yêu cầu xác nhận.'
                        : 'Chọn ca viên để gửi yêu cầu xác nhận tham gia phục vụ lễ này.'
              }
              action={canWrite ? sendButton : undefined}
            />
          )}
          {participation.data !== undefined && requests.length > 0 && (
            <div className="hm-split">
              <Card styles={{ body: { padding: 0 } }}>
                <Flex vertical gap={12} style={{ padding: spacing.lg, borderBottom: `1px solid ${colors.border}` }}>
                  <Flex wrap gap={spacing.sm} align="end" justify="space-between">
                    <Flex vertical gap={4} style={{ flex: '1 1 240px', maxWidth: 360 }}>
                      <label htmlFor="participation-search" style={{ fontSize: typography.metadata.fontSize, color: colors.textMuted }}>
                        Tìm ca viên
                      </label>
                      <Input
                        id="participation-search"
                        allowClear
                        prefix={<Icon name="search" />}
                        placeholder="Họ tên, bè hoặc nhạc cụ…"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                      />
                    </Flex>
                    <Flex wrap gap={spacing.sm} align="center">
                      {/* The list reloads when the window is focused again or on request, so say how old it is. */}
                      {/* The state in words; the dot only echoes it (same marker as the chat page). */}
                      <output className={liveLabels[live].className}>{liveLabels[live].text}</output>
                      <Typography.Text style={{ color: colors.textMuted, fontSize: typography.metadata.fontSize }}>
                        Cập nhật lúc {dayjs(participation.dataUpdatedAt).format('HH:mm')}
                      </Typography.Text>
                      <Button
                        icon={<Icon name="refresh" />}
                        onClick={() => participation.refetch()}
                        loading={participation.isFetching && !send.isPending}
                      >
                        Làm mới
                      </Button>
                    </Flex>
                  </Flex>
                  <Flex wrap gap={spacing.sm} align="center">
                    <Button icon={<Icon name="send" />} onClick={() => setPicking(true)} disabled={!canWrite || send.isPending}>
                      Gửi thêm cho ca viên chưa được mời
                    </Button>
                    {counts.none > 0 && canWrite && (
                      <Popconfirm
                        title={`Nhắc ${counts.none} ca viên chưa phản hồi?`}
                        description="Hệ thống gửi thông báo nhắc xác nhận tham gia cho các ca viên chưa trả lời (bỏ qua người vừa được nhắc gần đây)."
                        okText="Gửi lời nhắc"
                        cancelText={CANCEL_LABEL}
                        onConfirm={handleRemind}
                      >
                        <Button icon={<Icon name="notification" />} loading={remind.isPending}>
                          Nhắc ca viên chưa phản hồi
                        </Button>
                      </Popconfirm>
                    )}
                    {counts.none > 0 && canConfirmAll && (
                      <Popconfirm
                        title={`Xác nhận hộ ${counts.none} ca viên chưa phản hồi?`}
                        description={
                          isPast
                            ? 'Thánh lễ đã diễn ra: chỉ nên dùng khi chạy thử. Phản hồi Báo vắng và Chưa chắc được giữ nguyên. Ca viên không nhận thông báo.'
                            : 'Phản hồi Báo vắng và Chưa chắc được giữ nguyên. Ca viên không nhận thông báo.'
                        }
                        okText="Xác nhận hộ"
                        cancelText={CANCEL_LABEL}
                        onConfirm={handleConfirmAll}
                      >
                        <Button icon={<Icon name="check" />} loading={confirmAll.isPending}>
                          Xác nhận hộ ca viên chưa phản hồi
                        </Button>
                      </Popconfirm>
                    )}
                  </Flex>
                </Flex>
                <AnimatedSwap swapKey={filter} direction="up">
                  {visible.length === 0 ? (
                    <div style={{ padding: `0 ${spacing.md}px ${spacing.md}px` }}>
                      <NoFilterResults
                        onClearFilters={() => {
                          setFilter('all')
                          setSearch('')
                        }}
                      />
                    </div>
                  ) : (
                    <Table<ParticipationRequest>
                      rowKey="memberId"
                      columns={columns}
                      dataSource={visible}
                      pagination={false}
                      scroll={{ x: 720 }}
                    />
                  )}
                </AnimatedSwap>
              </Card>
              <ResponsesByPart requests={requests} skillsOf={skillsOf} programId={program.id} />
            </div>
          )}
        </Flex>
      )}
      {program && (
        <SendRequestDrawer
          open={picking}
          programId={program.id}
          excludedMemberIds={requests.map((request) => request.memberId)}
          sending={send.isPending}
          onSend={handleSend}
          onCancel={() => setPicking(false)}
        />
      )}
    </>
  )
}
