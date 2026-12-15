import { Button, Flex, Table, Tooltip, Typography, type TableColumnsType, type TablePaginationConfig } from 'antd'
import { generatePath, Link } from 'react-router'
import { paths } from '@/app/router/paths'
import { formatProgramDate, type LiturgicalProgram } from '@/features/liturgical-programs'
import { usePublicSettings } from '@/features/settings'
import { ACTIONS_COLUMN_TITLE, EmptyCell, Icon, PRACTICE_ROOM_ACTION } from '@/shared/ui'
import { colors, typography } from '@/styles/tokens'
import { formatRehearsalTime, rehearsalLabel } from '../rehearsalFormat'
import { canTakeAttendance, isUpcoming, type Rehearsal } from '../types'
import { JointChip, PlannerOnly, RehearsalChoirs } from './JointRehearsal'
import { SessionState } from './RehearsalWeek'

export interface RehearsalTableProps {
  rehearsals: Rehearsal[]
  /** Programs by id: the upcoming ones plus the older ones its rows name; one not loaded (yet) shows as a link only. */
  programs: Map<string, LiturgicalProgram>
  pagination: TablePaginationConfig
  loading?: boolean
  onOpenRoom: (rehearsal: Rehearsal) => void
  onTakeAttendance: (rehearsal: Rehearsal) => void
  onEdit: (rehearsal: Rehearsal) => void
  onDelete: (rehearsal: Rehearsal) => void
}

const muted = { color: colors.textMuted, fontSize: typography.metadata.fontSize }
const none = <EmptyCell />

export function RehearsalTable({
  rehearsals,
  programs,
  pagination,
  loading,
  onOpenRoom,
  onTakeAttendance,
  onEdit,
  onDelete,
}: Readonly<RehearsalTableProps>) {
  const attendanceSettings = usePublicSettings().data
  const columns: TableColumnsType<Rehearsal> = [
    {
      key: 'time',
      title: 'Thời gian & địa điểm',
      width: 296,
      render: (_, rehearsal) => {
        const formatted = formatRehearsalTime(rehearsal)
        const [datePart, rangePart] = formatted.split(' · ')
        return (
          <Flex vertical gap={2} style={{ minWidth: 0 }}>
            <Flex align="center" gap={6} wrap>
              <Typography.Text strong>
                {rangePart ? (
                  <>
                    {datePart} · <span style={{ whiteSpace: 'nowrap' }}>{rangePart}</span>
                  </>
                ) : (
                  formatted
                )}
              </Typography.Text>
              <SessionState rehearsal={rehearsal} />
            </Flex>
            {rehearsal.isJoint && (
              <div>
                <JointChip rehearsal={rehearsal} />
              </div>
            )}
            {rehearsal.locationName && <Typography.Text style={muted}>{rehearsal.locationName}</Typography.Text>}
            {rehearsal.note && (
              <Typography.Text style={muted} ellipsis={{ tooltip: rehearsal.note }}>
                {rehearsal.note}
              </Typography.Text>
            )}
          </Flex>
        )
      },
    },
    {
      key: 'choirs',
      title: 'Ca đoàn',
      width: 172,
      render: (_, rehearsal) => <RehearsalChoirs rehearsal={rehearsal} />,
    },
    {
      key: 'program',
      title: 'Lễ',
      width: 218,
      render: (_, rehearsal) => {
        if (!rehearsal.eventId) return none
        const program = programs.get(rehearsal.eventId)
        const link = generatePath(paths.director.programDetail, { programId: rehearsal.eventId })
        return program ? (
          <Flex vertical gap={2}>
            <Link to={link}>{program.eventName}</Link>
            <Typography.Text style={muted}>{formatProgramDate(program.date)}</Typography.Text>
          </Flex>
        ) : (
          <Link to={link}>Xem lễ</Link>
        )
      },
    },
    {
      key: 'songs',
      title: 'Bài hát tập',
      // A list to scan: the count and the first two titles; the whole list (with notes) on hover or focus. The week
      // view's detail and the practice room show every song in full.
      render: (_, rehearsal) => {
        const { songs } = rehearsal
        if (songs.length === 0) return none
        const shown = songs.slice(0, 2).map((song) => song.songTitle).join(', ')
        const more = songs.length > 2 ? ` +${songs.length - 2}` : ''
        return (
          <Tooltip
            title={
              // Native numbering takes the tooltip's light text; the page's song-list classes are dark on it.
              <ol style={{ margin: 0, paddingInlineStart: 20 }}>
                {songs.map((song) => (
                  <li key={song.songId}>
                    {song.songTitle}
                    {song.note && ` · ${song.note}`}
                  </li>
                ))}
              </ol>
            }
          >
            <Typography.Text tabIndex={0} aria-label={`${songs.length} bài: ${songs.map((song) => song.songTitle).join(', ')}`}>
              <span style={{ fontWeight: 600 }}>{songs.length} bài</span> · {shown}
              {more && <span style={{ color: colors.textMuted }}>{more}</span>}
            </Typography.Text>
          </Tooltip>
        )
      },
    },
    {
      key: 'actions',
      title: ACTIONS_COLUMN_TITLE,
      align: 'center',
      width: 272,
      render: (_, rehearsal) => (
        <Flex vertical align="center" gap={2}>
          <Button
            type="link"
            style={{ paddingInline: 6 }}
            icon={<Icon name="play" />}
            onClick={() => onOpenRoom(rehearsal)}
            aria-label={`${PRACTICE_ROOM_ACTION} buổi tập ${rehearsalLabel(rehearsal)}`}
          >
            {PRACTICE_ROOM_ACTION}
          </Button>
          <PlannerOnly rehearsal={rehearsal}>
            <Flex justify="center" align="center" gap={4} wrap={false}>
              <Button
                type="link"
                style={{ paddingInline: 6 }}
                icon={<Icon name="check-square" />}
                onClick={() => onTakeAttendance(rehearsal)}
                aria-label={`${canTakeAttendance(rehearsal, attendanceSettings) ? 'Điểm danh' : 'Xem điểm danh'} buổi tập ${rehearsalLabel(rehearsal)}`}
              >
                {canTakeAttendance(rehearsal, attendanceSettings) ? 'Điểm danh' : 'Xem điểm danh'}
              </Button>
              {/* The backend refuses to edit a session that has ended (REHEARSAL_ALREADY_PASSED). */}
              {isUpcoming(rehearsal) && (
                <Tooltip title="Sửa buổi tập" trigger={['hover', 'focus']}>
                  <Button type="text" icon={<Icon name="edit" />} onClick={() => onEdit(rehearsal)} aria-label={`Sửa buổi tập ${rehearsalLabel(rehearsal)}`} />
                </Tooltip>
              )}
              <Tooltip title="Xoá buổi tập" trigger={['hover', 'focus']}>
                <Button
                  type="text"
                  danger
                  icon={<Icon name="delete" />}
                  onClick={() => onDelete(rehearsal)}
                  aria-label={`Xoá buổi tập ${rehearsalLabel(rehearsal)}`}
                />
              </Tooltip>
            </Flex>
          </PlannerOnly>
        </Flex>
      ),
    },
  ]

  return (
    <Table<Rehearsal>
      rowKey="id"
      className="hm-rehearsal-table"
      columns={columns}
      dataSource={rehearsals}
      loading={loading}
      pagination={pagination}
      tableLayout="fixed"
      scroll={{ x: 1080 }}
    />
  )
}
