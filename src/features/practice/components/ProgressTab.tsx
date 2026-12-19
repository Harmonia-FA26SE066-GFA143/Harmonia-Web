import { Card, Checkbox, Flex, Input, Select, Table, Typography, type TableColumnsType } from 'antd'
import { useMemo, useState } from 'react'
import { rememberedProgramId, rememberProgram } from '@/features/liturgical-programs'
import { useSearchParams } from 'react-router'
import {
  EmptyCell,
  EmptyState,
  ErrorState,
  FilterBar,
  Icon,
  NoFilterResults,
  PROGRAM_NOUN,
  SectionSkeleton,
  SELECT_POPUP_PROPS,
  StatusTag,
  type StatusTagColor,
} from '@/shared/ui'
import { matchesSearch } from '@/shared/utils/search'
import { colors, spacing, typography } from '@/styles/tokens'
import '../practice-motion.css'
import { usePreparationProgress, useUpcomingEvents } from '../hooks/usePractice'
import { formatEventOption } from '../practiceFormat'
import { participationStatusLabels, type MemberProgress, type ParticipationStatus } from '../types'

const muted = { color: colors.textMuted }

// Preset tag colors; StatusTag darkens the text of the ones that are too pale to read.
const participationColors: Record<ParticipationStatus, StatusTagColor> = {
  invited: 'default',
  confirmed: 'green',
  declined: 'red',
  unsure: 'gold',
}

function ProgressMeter({
  part,
  whole,
  emptyLabel,
  tone,
}: Readonly<{ part: number; whole: number; emptyLabel: string; tone: 'rehearsal' | 'practice' }>) {
  if (whole === 0) return <EmptyCell text={emptyLabel} />
  const pct = Math.min(100, Math.max(0, Math.round((part / whole) * 100)))
  return (
    <div className="hm-progress-meter">
      <div className="hm-progress-meter__row">
        <span className="hm-progress-meter__ratio">{`${part}/${whole}`}</span>
        <span className="hm-progress-meter__pct">{pct}%</span>
      </div>
      <div className="hm-progress-meter__track" aria-hidden="true">
        <div className={`hm-progress-meter__fill is-${tone}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

const columns: TableColumnsType<MemberProgress> = [
  {
    key: 'member',
    title: 'Ca viên',
    dataIndex: 'fullName',
    sorter: (a, b) => a.fullName.localeCompare(b.fullName, 'vi'),
    render: (fullName: string) => <Typography.Text strong>{fullName || 'Chưa có họ tên'}</Typography.Text>,
  },
  {
    key: 'participation',
    title: 'Xác nhận tham gia',
    dataIndex: 'participationStatus',
    render: (status?: ParticipationStatus) =>
      status ? (
        <StatusTag color={participationColors[status]} style={{ marginInlineEnd: 0 }}>
          {participationStatusLabels[status]}
        </StatusTag>
      ) : (
        <Typography.Text style={muted}>Chưa mời</Typography.Text>
      ),
  },
  {
    key: 'rehearsals',
    title: 'Buổi tập đã dự',
    render: (_, row) => <ProgressMeter part={row.rehearsalsAttended} whole={row.rehearsalsHeld} emptyLabel="Chưa có buổi tập" tone="rehearsal" />,
  },
  {
    key: 'passed',
    title: 'Bài tập đạt',
    render: (_, row) => <ProgressMeter part={row.assignmentsPassed} whole={row.assignmentsTotal} emptyLabel="Chưa giao" tone="practice" />,
  },
  {
    key: 'overdue',
    title: 'Quá hạn',
    dataIndex: 'assignmentsOverdue',
    sorter: (a, b) => a.assignmentsOverdue - b.assignmentsOverdue,
    render: (overdue: number) =>
      overdue > 0 ? (
        <Typography.Text type="danger" strong>
          {overdue}
        </Typography.Text>
      ) : (
        <span>0</span>
      ),
  },
]

/**
 * Three summary chips (`EventPreparationProgressDto`): a member never invited has no participation status, and one
 * with no assignment (`assignmentsTotal` 0) is not counted as having passed them all.
 */
function ProgressChips({ rows }: Readonly<{ rows: MemberProgress[] }>) {
  const invited = rows.filter((row) => row.participationStatus != null)
  const confirmed = invited.filter((row) => row.participationStatus === 'confirmed').length
  const assigned = rows.filter((row) => row.assignmentsTotal > 0)
  const allPassed = assigned.filter((row) => row.assignmentsPassed === row.assignmentsTotal).length
  const overdue = rows.filter((row) => row.assignmentsOverdue > 0).length
  return (
    <output className="hm-progress-chips" aria-label="Tóm tắt tiến độ chuẩn bị">
      <span>
        {invited.length > 0 ? (
          <>
            Đã xác nhận: {confirmed}/{invited.length} đã mời
          </>
        ) : (
          'Chưa gửi lời mời tham gia'
        )}
      </span>
      <span>
        {assigned.length > 0 ? (
          <>
            Đạt đủ bài tập: {allPassed}/{assigned.length} được giao
          </>
        ) : (
          'Chưa giao bài tập'
        )}
      </span>
      <span className={overdue > 0 ? 'is-warning' : undefined}>
        Quá hạn: {overdue} ca viên
      </span>
    </output>
  )
}

/**
 * Choir Director: each active member's readiness for an upcoming event (FE-46,
 * `GET /api/liturgical-events/{id}/preparation-progress`): participation answer, rehearsals attended out of those
 * held, assignments passed and overdue. Events are the upcoming published ones of the director's choirs.
 * Preselects event from `?programId=` or `?eventId=`, or the nearest upcoming event when unset.
 */
export function ProgressTab() {
  const [params, setParams] = useSearchParams()
  const urlEventId = params.get('programId') ?? params.get('eventId') ?? undefined
  const events = useUpcomingEvents()
  const [userSelectedId, setUserSelectedId] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [onlyOverdue, setOnlyOverdue] = useState(false)
  // The link, else the Mass chosen on another page of the area while it is upcoming (owner 2026-12-19), else the nearest.
  const remembered = events.data?.find((event) => event.id === rememberedProgramId())?.id
  const eventId = userSelectedId !== null ? (userSelectedId || undefined) : (urlEventId ?? remembered ?? events.data?.[0]?.id)
  const progress = usePreparationProgress(eventId)

  const handleSelectEvent = (id?: string) => {
    rememberProgram(id)
    setUserSelectedId(id ?? '')
    const next = new URLSearchParams(params)
    if (id) {
      next.set('programId', id)
      next.delete('eventId')
    } else {
      next.delete('programId')
      next.delete('eventId')
    }
    setParams(next, { replace: true })
  }

  const rows = progress.data ?? []
  const filteredRows = useMemo(
    () => (progress.data ?? []).filter((row) => (!onlyOverdue || row.assignmentsOverdue > 0) && matchesSearch(search, row.fullName)),
    [progress.data, onlyOverdue, search],
  )
  const hasFilters = Boolean(search.trim()) || onlyOverdue

  return (
    <Flex vertical gap={spacing.md}>
      <Flex wrap align="end" justify="space-between" gap={spacing.md}>
        <Flex vertical gap={4} style={{ flex: '1 1 320px', maxWidth: 480 }}>
          <label htmlFor="progress-event" style={{ fontSize: typography.metadata.fontSize, color: colors.textMuted }}>
            {PROGRAM_NOUN}
          </label>
          <Select
            {...SELECT_POPUP_PROPS}
            id="progress-event"
            showSearch
            optionFilterProp="label"
            placeholder="Chọn lễ sắp tới"
            loading={events.isPending}
            value={eventId}
            onChange={handleSelectEvent}
            options={(events.data ?? []).map((event) => ({ value: event.id, label: formatEventOption(event) }))}
          />
        </Flex>
        {eventId && progress.data !== undefined && rows.length > 0 && <ProgressChips rows={rows} />}
      </Flex>
      {events.isError && (
        <ErrorState title="Không thể tải danh sách lễ" error={events.error} hasData={events.data !== undefined} onRetry={() => events.refetch()} retrying={events.isFetching} />
      )}
      {events.data !== undefined && events.data.length === 0 && (
        <EmptyState title="Không có lễ sắp tới" description="Tiến độ chuẩn bị được xem theo lễ đã công bố." />
      )}
      {events.data !== undefined && events.data.length > 0 && !eventId && (
        <EmptyState title="Chọn một lễ" description="Chọn lễ để xem tiến độ chuẩn bị của từng ca viên." />
      )}
      {eventId && progress.isPending && <SectionSkeleton rows={6} label="Đang tải tiến độ" />}
      {progress.isError && (
        <ErrorState title="Không thể tải tiến độ" error={progress.error} hasData={progress.data !== undefined} onRetry={() => progress.refetch()} retrying={progress.isFetching} />
      )}
      {progress.data !== undefined && rows.length === 0 && (
        <EmptyState title="Chưa có ca viên đang sinh hoạt" description="Tiến độ hiện theo từng ca viên đang sinh hoạt." />
      )}
      {progress.data !== undefined && rows.length > 0 && (
        <>
          <FilterBar
            resultCount={filteredRows.length}
            resultNoun="ca viên"
            hasActiveFilters={hasFilters}
            onReset={() => {
              setSearch('')
              setOnlyOverdue(false)
            }}
          >
            <Flex vertical gap={4} style={{ flex: '1 1 220px', maxWidth: 320 }}>
              <label htmlFor="progress-search" style={{ fontSize: typography.metadata.fontSize, color: colors.textMuted }}>
                Tìm ca viên
              </label>
              <Input
                id="progress-search"
                allowClear
                prefix={<Icon name="search" />}
                placeholder="Nhập họ tên ca viên…"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </Flex>
            <Checkbox checked={onlyOverdue} onChange={(event) => setOnlyOverdue(event.target.checked)} style={{ paddingBottom: 8 }}>
              Có bài quá hạn
            </Checkbox>
          </FilterBar>
          <Card styles={{ body: { padding: 0 } }} className="hm-progress-table-card">
            {filteredRows.length === 0 ? (
              <div style={{ padding: spacing.md }}>
                <NoFilterResults
                  onClearFilters={() => {
                    setSearch('')
                    setOnlyOverdue(false)
                  }}
                />
              </div>
            ) : (
              <Table<MemberProgress>
                rowKey="memberId"
                columns={columns}
                dataSource={filteredRows}
                pagination={false}
                scroll={{ x: 'max-content' }}
              />
            )}
          </Card>
        </>
      )}
    </Flex>
  )
}
