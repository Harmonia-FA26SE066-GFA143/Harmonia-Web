import { Button, Flex, Table, Typography, type TableColumnsType } from 'antd'
import { formatDateTime } from '@/lib/api/dates'
import { Icon } from '@/shared/ui'
import { colors, spacing, typography } from '@/styles/tokens'
import type { PracticeSubmission } from '../types'
import { PracticeStatusTag } from './PracticeStatusTag'

/** What a member practised, "Trời Cao · Ô nhịp 9–16", or why it is not known (`known` false, shown muted). */
export interface SongLabel {
  text: string
  known: boolean
}

export interface SubmissionTableProps {
  submissions: PracticeSubmission[]
  /** From the submission's assignment: the backend gives no song on a submission. */
  songOf: (submission: PracticeSubmission) => SongLabel
  /** The row shown in the review panel beside the list. */
  selectedId?: string
  /** Server-side paging of GET /api/practice-submissions. */
  page: number
  pageSize: number
  total: number
  loading?: boolean
  onPageChange: (page: number) => void
  onOpen: (submission: PracticeSubmission) => void
}

const muted = { color: colors.textMuted, fontSize: typography.metadata.fontSize }

/**
 * The review queue: each member's newest attempt across every assignment (FE-42), as a narrow list beside the review
 * panel. Each row names the member, the song and the passage; it is listened to in the panel, not in the row.
 */
export function SubmissionTable({ submissions, songOf, page, pageSize, total, loading, onPageChange, onOpen, selectedId }: Readonly<SubmissionTableProps>) {
  const columns: TableColumnsType<PracticeSubmission> = [
    {
      key: 'submission',
      title: 'Bản thu',
      render: (_, submission) => {
        const open = submission.id === selectedId
        const song = songOf(submission)
        return (
          <Flex vertical gap={2} style={{ minWidth: 0 }}>
            <Flex justify="space-between" align="center" gap={spacing.sm}>
              {/* The name opens the review: the row is clickable too, the button gives the keyboard a way in. */}
              <Button
                type="link"
                className="hm-review-queue__open"
                onClick={() => onOpen(submission)}
                aria-current={open ? 'true' : undefined}
                aria-label={`${submission.feedbacks.length > 0 ? 'Xem nhận xét' : 'Nghe và nhận xét'} bản thu của ${submission.memberName}`}
              >
                {submission.memberName}
              </Button>
              <PracticeStatusTag status={submission.status} />
            </Flex>
            <Typography.Text className="hm-review-queue__song" style={song.known ? undefined : muted} ellipsis={{ tooltip: song.text }}>
              <Icon name="song" /> {song.text}
            </Typography.Text>
            <Typography.Text style={muted} ellipsis>
              {submission.assignmentTitle} · lần {submission.attemptNo} · gửi {formatDateTime(submission.submittedAt)}
            </Typography.Text>
          </Flex>
        )
      },
    },
  ]

  return (
    <Table<PracticeSubmission>
      rowKey="id"
      columns={columns}
      dataSource={submissions}
      loading={loading}
      pagination={{ current: page, pageSize, total, hideOnSinglePage: true, showSizeChanger: false, simple: true, onChange: onPageChange }}
      tableLayout="fixed"
      rowClassName={(submission) => (submission.id === selectedId ? 'is-picked' : '')}
      onRow={(submission) => ({
        onClick: (event) => {
          if ((event.target as Element | null)?.closest('button, a')) return
          onOpen(submission)
        },
      })}
      className="hm-table-pick hm-review-queue"
    />
  )
}
