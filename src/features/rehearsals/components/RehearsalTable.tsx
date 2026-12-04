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
  /** Upcoming programs by id; an older program is shown as a link only. */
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
      title: 'Chương trình phụng vụ',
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
          <Link to={link}>Xem chương trình</Link>
        )
      },
    },
    {
      key: 'songs',
      title: 'Bài hát tập',
      render: (_, rehearsal) =>
        rehearsal.songs.length === 0 ? (
          none
        ) : (
          <ol className="ctb-songs ctb-songs--compact">
            {rehearsal.songs.map((song, index) => (
              <li key={song.songId}>
                <span className="ctb-songs__index" aria-hidden>{index + 1}.</span>
                <span>
                  <Link to={generatePath(paths.director.songDetail, { songId: song.songId })}>{song.songTitle}</Link>
                  {song.note && <Typography.Text style={{ color: colors.textMuted }}> · {song.note}</Typography.Text>}
                </span>
              </li>
            ))}
          </ol>
        ),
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
