import { Card, Flex, Select } from 'antd'
import { useState } from 'react'
import { AnimatedSwap } from '@/shared/motion'
import { useSongTitles } from '@/features/music-library'
import { EmptyState, ErrorState, SectionSkeleton, SELECT_POPUP_PROPS } from '@/shared/ui'
import { colors, spacing, typography } from '@/styles/tokens'
import '../practice-motion.css'
import { useDebouncedValue } from '@/shared/hooks/useDebouncedValue'
import type { PracticeFilters } from '../api/practiceApi'
import { useAllAssignments, useSubmissions } from '../hooks/usePractice'
import { PracticeFilterFields } from './PracticeFilterFields'
import { passageText, practiceStatusLabels, practiceStatuses, type PracticeStatus, type PracticeSubmission } from '../types'
import { ReviewPanel } from './ReviewPanel'
import { SubmissionTable, type SongLabel } from './SubmissionTable'

const pageSize = 20

export interface SubmissionListProps {
  /** Submissions of this assignment; absent for the review queue across every assignment. */
  assignmentId?: string
  defaultStatus: PracticeStatus | 'all'
  /** Stacks the queue over the review panel (e.g. inside a 720px detail drawer). */
  stacked?: boolean
}

/** Each member's newest attempt, filtered by status and paged on the server, reviewed in the review panel (FE-42). */
export function SubmissionList({ assignmentId, defaultStatus, stacked = false }: Readonly<SubmissionListProps>) {
  const [status, setStatus] = useState(defaultStatus)
  const [page, setPage] = useState(1)
  const [open, setOpen] = useState<{ id: string }>()
  // A new key per opening resets the form; closing keeps it, so the drawer closes with its transition.
  const [opening, setOpening] = useState(0)
  const openReview = (next: typeof open) => {
    setOpen(next)
    setOpening((count) => count + 1)
  }
  const [filters, setFilters] = useState<PracticeFilters>({})
  const keyword = useDebouncedValue(filters.keyword ?? '')
  const narrowed = Boolean(keyword.trim() || filters.choirId || filters.skillId)
  const submissions = useSubmissions(status === 'all' ? undefined : status, { pageNumber: page, pageSize }, assignmentId, {
    choirId: filters.choirId,
    skillId: filters.skillId,
    keyword,
  })
  const total = submissions.data?.totalCount ?? 0
  const items = submissions.data?.items ?? []
  // A submission carries its assignment only: the song and the passage come from the assignment (cached once).
  const assignments = useAllAssignments()
  const assignmentOf = (submission?: Pick<PracticeSubmission, 'assignmentId'>) =>
    submission ? assignments.data?.items.find((assignment) => assignment.id === submission.assignmentId) : undefined
  const songTitles = useSongTitles(items.flatMap((item) => assignmentOf(item)?.songId ?? []))
  const songOf = (submission: PracticeSubmission): SongLabel => {
    if (assignments.isPending) return { text: 'Đang tải bài hát…', known: false }
    const assignment = assignmentOf(submission)
    // Not among the director's assignments, or the list failed: the song cannot be told.
    if (!assignment) return { text: 'Không đọc được bài hát', known: false }
    if (!assignment.songId) return { text: 'Chưa gắn bài hát', known: false }
    const title = songTitles.get(assignment.songId)
    if (title === undefined) return { text: 'Đang tải bài hát…', known: false }
    if (title === null) return { text: 'Không đọc được tên bài hát', known: false }
    const passage = passageText(assignment)
    return { text: passage ? `${title} · ${passage}` : title, known: true }
  }
  // The panel shows the picked submission, else the first of the queue.
  const shown = open && items.some((item) => item.id === open.id) ? open : items[0] && { id: items[0].id }
  const shownItem = items.find((item) => item.id === shown?.id)
  const filterId = assignmentId ? `submissions-${assignmentId}` : 'submissions'
  // After a decision the next one in the queue is picked; the reloaded queue may no longer hold the one just decided.
  const pickNext = () => {
    const index = items.findIndex((item) => item.id === shown?.id)
    const next = items[index + 1]
    openReview(next ? { id: next.id } : undefined)
  }

  return (
    <Flex vertical gap={spacing.md}>
      <Flex gap={spacing.md} wrap align="flex-end">
        <Flex vertical gap={4} style={{ width: 200, maxWidth: '100%' }}>
          <label htmlFor={`${filterId}-status`} style={{ fontSize: typography.metadata.fontSize, color: colors.textMuted }}>
            Trạng thái
          </label>
          <Select<PracticeStatus | 'all'>
            {...SELECT_POPUP_PROPS}
            id={`${filterId}-status`}
            value={status}
            onChange={(value) => {
              setStatus(value)
              setPage(1)
            }}
            options={[
              ...practiceStatuses.map((value) => ({ value, label: practiceStatusLabels[value] })),
              { value: 'all', label: 'Tất cả' },
            ]}
          />
        </Flex>
        <PracticeFilterFields
        id={filterId}
        keywordLabel="Tên ca viên nộp"
        scoped={!assignmentId}
        value={filters}
        onChange={(next) => {
          setFilters(next)
          setPage(1)
        }}
        />
      </Flex>
      {submissions.isPending && <SectionSkeleton rows={6} label="Đang tải bản thu" />}
      {submissions.isError && (
        <ErrorState title="Không thể tải bản thu" error={submissions.error} hasData={submissions.data !== undefined} onRetry={() => submissions.refetch()} retrying={submissions.isFetching} />
      )}
      {submissions.data !== undefined && total === 0 && (
        <EmptyState
          title={narrowed ? 'Không có bản thu khớp bộ lọc' : status === 'submitted' ? 'Không có bản thu nào chờ nghe' : 'Không có bản thu nào'}
          description={narrowed ? 'Đổi tên, ca đoàn hoặc kỹ năng để xem bản thu khác.' : 'Ca viên gửi bản thu trên ứng dụng di động; bản thu mới sẽ xuất hiện tại đây.'}
        />
      )}
      {submissions.data !== undefined && total > 0 && (
        <div className={stacked ? 'hm-split hm-split--review is-stacked' : 'hm-split hm-split--review'}>
          <Card styles={{ body: { padding: 0 } }} className="hm-review-queue-card">
            <SubmissionTable
              songOf={songOf}
              selectedId={shown?.id}
              submissions={submissions.data.items}
              page={page}
              pageSize={pageSize}
              total={total}
              loading={submissions.isPlaceholderData}
              onPageChange={setPage}
              onOpen={(submission) => openReview({ id: submission.id })}
            />
          </Card>
          <AnimatedSwap swapKey={`${shown?.id ?? 'none'}:${opening}`} direction="up" className="hm-review-panel-slot">
            <ReviewPanel
              key={`${shown?.id ?? 'none'}:${opening}`}
              submissionId={shown?.id}
              assignment={assignmentOf(shownItem)}
              assignmentPending={assignments.isPending}
              song={shownItem && songOf(shownItem)}
              onDone={pickNext}
            />
          </AnimatedSwap>
        </div>
      )}
    </Flex>
  )
}
