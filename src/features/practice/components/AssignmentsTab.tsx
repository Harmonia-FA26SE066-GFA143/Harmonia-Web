import { Alert, App, Button, Card, Flex, Select, Table, Typography, type TableColumnsType } from 'antd'
import { useMemo, useState } from 'react'
import { rememberedProgramId, rememberProgram } from '@/features/liturgical-programs'
import { useLocation, useSearchParams } from 'react-router'
import { useAllChoirMembers } from '@/features/members'
import { useSong, useSongs, useSongTitles } from '@/features/music-library'
import { useDebouncedValue } from '@/shared/hooks/useDebouncedValue'
import { useLookup } from '@/features/system-categories'
import {
  EmptyCell,
  EmptyState,
  ErrorState,
  filterAllPlaceholder,
  Icon,
  NoFilterResults,
  PROGRAM_NOUN,
  SectionSkeleton,
  SELECT_POPUP_PROPS,
  ViewDrawer,
  voicePartName,
} from '@/shared/ui'
import { colors, component, spacing, typography } from '@/styles/tokens'
import '../practice-motion.css'
import { useAssignments, useDeleteAssignment, useUpcomingEvents } from '../hooks/usePractice'
import { practiceErrorMessage } from '../practiceErrors'
import { AssignmentEditDrawer } from './AssignmentEditDrawer'
import { formatDateTime, parseUtc } from '@/lib/api/dates'
import { formatEventOption } from '../practiceFormat'
import { passageText, practiceKindLabels, type PracticeAssignment } from '../types'
import { SubmissionList } from './SubmissionList'
import { PracticeFilterFields } from './PracticeFilterFields'
import type { PracticeFilters } from '../api/practiceApi'

const pageSize = 20
const muted = { color: colors.textMuted, fontSize: typography.metadata.fontSize }

const targetText = ({ scope, skillIds, memberIds }: PracticeAssignment) =>
  ({ all: 'Cả ca đoàn', skillGroup: `${skillIds.length} kỹ năng`, individual: `${memberIds.length} ca viên` })[scope]

/** The submissions of one assignment, reviewed stacked inside the detail drawer so the table is never crushed. */
function AssignmentSubmissions({ assignment }: Readonly<{ assignment: PracticeAssignment }>) {
  const skills = useLookup('skills')
  const members = useAllChoirMembers(assignment.scope === 'individual')
  const skillNames = useMemo(() => {
    if (assignment.scope !== 'skillGroup') return []
    const byId = new Map((skills.data ?? []).map((item) => [item.id, voicePartName(item.name)]))
    return assignment.skillIds.map((id) => byId.get(id)).filter((name): name is string => Boolean(name))
  }, [assignment.scope, assignment.skillIds, skills.data])
  const memberNames = useMemo(() => {
    if (assignment.scope !== 'individual') return []
    const byId = new Map((members.data ?? []).map((item) => [item.id, item.fullName]))
    return assignment.memberIds.map((id) => byId.get(id)).filter((name): name is string => Boolean(name))
  }, [assignment.scope, assignment.memberIds, members.data])

  const detailTarget =
    skillNames.length > 0
      ? skillNames.join(', ')
      : memberNames.length > 0
        ? memberNames.join(', ')
        : targetText(assignment)

  return (
    <Flex vertical gap={spacing.md}>
      <div className="hm-form-context" style={{ marginBottom: 0 }}>
        <Flex vertical gap={spacing.xs}>
          <Typography.Text strong>{assignment.title}</Typography.Text>
          <Typography.Text style={muted}>Hạn gửi bản thu {formatDateTime(assignment.dueDate)} · Giao cho: {detailTarget}{assignment.kind && assignment.kind !== 'Any' && ` · Loại: ${practiceKindLabels[assignment.kind]}`}{passageText(assignment) && ` · ${passageText(assignment)}`}</Typography.Text>
          {assignment.instruction && (
            <Typography.Paragraph style={{ margin: `${spacing.xs}px 0 0`, whiteSpace: 'pre-line' }}>
              {assignment.instruction}
            </Typography.Paragraph>
          )}
        </Flex>
      </div>
      <SubmissionList stacked assignmentId={assignment.id} defaultStatus="all" />
    </Flex>
  )
}

/** Assignments the Choir Director gave (FE-41, B21), latest due date first, with their submissions. */
export function AssignmentsTab() {
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const createdTitle = (location.state as { createdTitle?: string } | null)?.createdTitle
  const urlEventId = params.get('programId') ?? params.get('eventId') ?? undefined
  // The Mass of the link, else the one chosen on another page of the area (owner 2026-12-19).
  const [eventId, setEventId] = useState<string | undefined>(urlEventId ?? rememberedProgramId())
  const [seenUrlEventId, setSeenUrlEventId] = useState(urlEventId)
  if (urlEventId !== seenUrlEventId) {
    setSeenUrlEventId(urlEventId)
    setEventId(urlEventId)
  }
  const [page, setPage] = useState(1)
  const [open, setOpen] = useState<PracticeAssignment>()
  const [editing, setEditing] = useState<PracticeAssignment>()
  const { message, modal } = App.useApp()
  const remove = useDeleteAssignment()

  // B69: `songId` narrows the list to one song, kept in the link like the program.
  const songId = params.get('songId') ?? undefined
  const [songSearch, setSongSearch] = useState('')
  const songs = useSongs({ search: useDebouncedValue(songSearch) }, { pageNumber: 1, pageSize: 50 })
  const pickedSong = useSong(songId ?? '', Boolean(songId))
  const songOptions = [
    ...(pickedSong.data && !songs.data?.items.some((song) => song.id === songId) ? [{ value: pickedSong.data.id, label: pickedSong.data.title }] : []),
    ...(songs.data?.items ?? []).map((song) => ({ value: song.id, label: song.title })),
  ]
  const changeSongId = (value?: string) => {
    setPage(1)
    setSongSearch('')
    const next = new URLSearchParams(params)
    if (value) next.set('songId', value)
    else next.delete('songId')
    setParams(next, { replace: true })
  }

  const changeEventId = (value?: string) => {
    rememberProgram(value)
    setEventId(value)
    setPage(1)
    const next = new URLSearchParams(params)
    if (value) {
      next.set('programId', value)
      next.delete('eventId')
    } else {
      next.delete('programId')
      next.delete('eventId')
    }
    setParams(next, { replace: true })
  }

  // Withdrawn only while nobody has submitted (PRACTICE_ASSIGNMENT_HAS_SUBMISSIONS): a recording is never lost.
  const confirmDelete = (assignment: PracticeAssignment) =>
    modal.confirm({
      title: `Gỡ bài tập “${assignment.title}”?`,
      content: 'Ca viên sẽ không còn thấy bài tập này. Bài tập đã có người gửi bản thu thì không gỡ được.',
      okText: 'Gỡ bài tập',
      okButtonProps: { danger: true },
      cancelText: 'Giữ lại',
      // Enter on a destructive dialog must not run it.
      focusable: { autoFocusButton: 'cancel' },
      onOk: () =>
        remove.mutateAsync(assignment.id).then(
          () => {
            message.success('Đã gỡ bài tập.')
            setOpen(undefined)
          },
          (error: Error) => {
            message.error(practiceErrorMessage(error, 'Không thể gỡ bài tập. Vui lòng thử lại.'))
          },
        ),
    })
  const [more, setMore] = useState<PracticeFilters>({})
  const keyword = useDebouncedValue(more.keyword ?? '')
  const assignments = useAssignments(eventId, { pageNumber: page, pageSize }, { songId, choirId: more.choirId, skillId: more.skillId, keyword })
  const events = useUpcomingEvents()
  const eventsById = useMemo(() => new Map((events.data ?? []).map((event) => [event.id, event])), [events.data])
  const total = assignments.data?.totalCount ?? 0
  const songTitles = useSongTitles((assignments.data?.items ?? []).flatMap((assignment) => assignment.songId ?? []))

  const columns: TableColumnsType<PracticeAssignment> = [
    {
      key: 'title',
      title: 'Bài tập',
      render: (_, assignment) => (
        <Flex vertical gap={2}>
          <Typography.Text strong>{assignment.title}</Typography.Text>
          {assignment.kind && assignment.kind !== 'Any' && <Typography.Text style={muted}>{practiceKindLabels[assignment.kind]}</Typography.Text>}
          {assignment.instruction && (
            <Typography.Text style={muted} ellipsis={{ tooltip: assignment.instruction }}>
              {assignment.instruction}
            </Typography.Text>
          )}
        </Flex>
      ),
    },
    {
      key: 'song',
      title: 'Bài hát',
      width: 220,
      render: (_, assignment) => {
        if (!assignment.songId) return <EmptyCell text="Không gắn bài hát" />
        return (
          <Flex vertical gap={2}>
            {songTitles.get(assignment.songId) === null ? (
              <Typography.Text style={muted}>Không đọc được tên bài hát</Typography.Text>
            ) : (
              <Typography.Text ellipsis={{ tooltip: true }}>{songTitles.get(assignment.songId) ?? 'Đang tải…'}</Typography.Text>
            )}
            <Typography.Text style={muted}>{passageText(assignment) ?? 'Cả bài'}</Typography.Text>
          </Flex>
        )
      },
    },
    {
      key: 'due',
      title: 'Hạn gửi',
      width: 168,
      render: (_, assignment) => (
        <Flex vertical align="start" gap={2}>
          <Typography.Text style={{ whiteSpace: 'nowrap' }}>{formatDateTime(assignment.dueDate)}</Typography.Text>
          {/* The deadline itself, in words; not a struck tag (struck means cancelled, DESIGN.md). Who sent late is per
              member (Tiến độ chuẩn bị, Chờ nghe). */}
          {parseUtc(assignment.dueDate).getTime() < Date.now() && <Typography.Text style={muted}>Đã hết hạn</Typography.Text>}
        </Flex>
      ),
    },
    { key: 'target', title: 'Giao cho', width: 160, render: (_, assignment) => targetText(assignment) },
    {
      key: 'event',
      title: 'Lễ',
      width: 230,
      render: (_, assignment) => {
        if (!assignment.eventId) return <EmptyCell text="Không gắn lễ" />
        const event = eventsById.get(assignment.eventId)
        // Only upcoming events are listed, so an assignment of a past event shows without its name.
        return event ? formatEventOption(event) : <Typography.Text style={{ color: colors.textMuted }}>Lễ đã qua</Typography.Text>
      },
    },
    {
      key: 'actions',
      title: 'Thao tác',
      align: 'center',
      width: 152,
      render: (_, assignment) => (
        <Button onClick={() => setOpen(assignment)} aria-label={`Xem chi tiết ${assignment.title}`}>
          Xem chi tiết
        </Button>
      ),
    },
  ]

  return (
    <Flex vertical gap={spacing.md}>
      {createdTitle && (
        <Alert
          type="success"
          showIcon
          title={`Đã giao bài tập “${createdTitle}”`}
          description="Bài tập mới được làm nổi bật trong danh sách; ca viên đã nhận được thông báo."
        />
      )}
      <Flex gap={spacing.md} wrap>
        <Flex vertical gap={4} style={{ width: 420, maxWidth: '100%' }}>
          <label htmlFor="assignment-filter-event" style={muted}>
            {PROGRAM_NOUN}
          </label>
          <Select
            {...SELECT_POPUP_PROPS}
            id="assignment-filter-event"
            allowClear
            showSearch
            optionFilterProp="label"
            placeholder={filterAllPlaceholder('lễ')}
            value={eventId}
            onChange={changeEventId}
            loading={events.isPending}
            options={(events.data ?? []).map((event) => ({ value: event.id, label: formatEventOption(event) }))}
          />
        </Flex>
        <Flex vertical gap={4} style={{ width: 320, maxWidth: '100%' }}>
          <label htmlFor="assignment-filter-song" style={muted}>
            Bài hát
          </label>
          <Select
            {...SELECT_POPUP_PROPS}
            id="assignment-filter-song"
            allowClear
            showSearch={{ filterOption: false, onSearch: setSongSearch }}
            placeholder={filterAllPlaceholder('bài hát')}
            value={songId}
            onChange={changeSongId}
            loading={songs.isFetching}
            options={songOptions}
          />
        </Flex>
      </Flex>
      <PracticeFilterFields
        id="assignment-filter"
        keywordLabel="Tiêu đề hoặc tên ca viên được giao"
        value={more}
        onChange={(next) => {
          setMore(next)
          setPage(1)
        }}
      />
      {assignments.isPending && <SectionSkeleton rows={6} label="Đang tải bài đã giao" />}
      {assignments.isError && (
        <ErrorState title="Không thể tải bài đã giao" error={assignments.error} hasData={assignments.data !== undefined} onRetry={() => assignments.refetch()} retrying={assignments.isFetching} />
      )}
      {assignments.data !== undefined && total === 0 &&
        (eventId || songId || keyword.trim() || more.choirId || more.skillId ? (
          <NoFilterResults
            onClearFilters={() => {
              const next = new URLSearchParams(params)
              for (const key of ['programId', 'eventId', 'songId']) next.delete(key)
              rememberProgram(undefined)
              setEventId(undefined)
              setMore({})
              setPage(1)
              setParams(next, { replace: true })
            }}
          />
        ) : (
          <EmptyState title="Chưa giao bài tập nào" description="Dùng nút “Giao bài tập”; bài đã giao sẽ xuất hiện tại đây." />
        ))}
      {assignments.data !== undefined && total > 0 && (
        <Card styles={{ body: { padding: 0 } }} className="hm-assignments-table-card">
          <Table<PracticeAssignment>
            rowKey="id"
            columns={columns}
            dataSource={assignments.data.items}
            loading={assignments.isPlaceholderData}
            pagination={{ current: page, pageSize, total, hideOnSinglePage: true, showSizeChanger: false, onChange: setPage }}
            // Fixed: an instruction is one unwrapped line, and an auto column grew to thousands of pixels to fit it.
            tableLayout="fixed"
            scroll={{ x: 1120 }}
            rowClassName={(assignment) => (createdTitle && assignment.title === createdTitle ? 'is-picked' : '')}
          />
        </Card>
      )}
      {/* Edit and withdraw since BE B59 (PUT / DELETE api/practice-assignments/{id}). */}
      <ViewDrawer
        open={Boolean(open)}
        title="Chi tiết bài tập"
        size={component.drawer.lg}
        onClose={() => setOpen(undefined)}
        destroyOnHidden
        extra={
          open && (
            <Flex gap={spacing.sm}>
              <Button icon={<Icon name="edit" />} onClick={() => setEditing(open)}>
                Sửa
              </Button>
              <Button danger icon={<Icon name="delete" />} onClick={() => confirmDelete(open)}>
                Gỡ bài tập
              </Button>
            </Flex>
          )
        }
      >
        {open && <AssignmentSubmissions assignment={open} />}
      </ViewDrawer>
      <AssignmentEditDrawer
        assignment={editing}
        onClose={() => {
          setEditing(undefined)
          setOpen(undefined)
        }}
      />
    </Flex>
  )
}
