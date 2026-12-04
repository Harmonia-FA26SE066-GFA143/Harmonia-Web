import { Button, Flex, Typography } from 'antd'
import dayjs from 'dayjs'
import { generatePath, Link } from 'react-router'
import { paths } from '@/app/router/paths'
import { formatProgramDate, type LiturgicalProgram } from '@/features/liturgical-programs'
import { usePublicSettings } from '@/features/settings'
import { vietnamToday } from '@/lib/api/dates'
import { StaggerGroup } from '@/shared/motion'
import { Icon, PRACTICE_ROOM_ACTION, StatusTag } from '@/shared/ui'
import { colors, spacing, typography } from '@/styles/tokens'
import { formatRehearsalTime, rehearsalLabel } from '../rehearsalFormat'
import { canTakeAttendance, isRehearsalDay, isUpcoming, type Rehearsal } from '../types'
import { useRehearsalChoirNames } from '../hooks/useRehearsalChoirNames'
import { JointChip, PlannerOnly, RehearsalChoirs } from './JointRehearsal'

export interface RehearsalWeekProps {
  weekStart: string
  /** Which way the week was paged, so it slides in from that side; none on the first view. */
  direction?: 'next' | 'prev'
  rehearsals: Rehearsal[]
  /** Upcoming programs by id; those of this week also show as Mass cards in their day. */
  programs: Map<string, LiturgicalProgram>
  selectedId?: string
  onSelect: (rehearsal: Rehearsal) => void
}

const muted = { color: colors.textMuted, fontSize: typography.metadata.fontSize }
const capitalize = (text: string) => `${text.charAt(0).toUpperCase()}${text.slice(1)}`
const time = (rehearsal: Rehearsal) => `${dayjs(rehearsal.startAt).format('HH:mm')}–${dayjs(rehearsal.endAt).format('HH:mm')}`

/**
 * Where a session stands, read from its times: the BE has no rehearsal status (interpreted, 2026-11-01). Words and a
 * printed mark, never colour alone.
 */
export function SessionState({ rehearsal }: Readonly<{ rehearsal: Rehearsal }>) {
  if (!isUpcoming(rehearsal)) return <StatusTag>Đã qua</StatusTag>
  return <StatusTag>{isRehearsalDay(rehearsal) ? 'Hôm nay' : 'Sắp tới'}</StatusTag>
}

/**
 * The week as seven columns (artifact RehearsalsPage): a parchment head with the serif day number, today ivory with a
 * burgundy underline; rehearsals are rehearsal-cloth cards that pick the session shown below, and the Mass a week
 * prepares for is a liturgy card in its day.
 */
export function RehearsalWeek({ weekStart, direction, rehearsals, programs, selectedId, onSelect }: Readonly<RehearsalWeekProps>) {
  const start = dayjs(weekStart)
  const days = Array.from({ length: 7 }, (_, index) => start.add(index, 'day'))
  const today = vietnamToday()

  return (
    // Keyed by the week, so each new week mounts and slides in from the side it came.
    <ol key={weekStart} aria-label="Lịch tập theo tuần" className={['hm-week', direction && `hm-week-${direction}`].filter(Boolean).join(' ')}>
      {days.map((day) => {
        const key = day.format('YYYY-MM-DD')
        const isToday = key === today
        const items = rehearsals
          .filter((rehearsal) => dayjs(rehearsal.startAt).format('YYYY-MM-DD') === key)
          .toSorted((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt))
        const masses = [...programs.values()].filter((program) => program.date === key)
        return (
          <li key={key} className={`hm-week__day${isToday ? ' is-today' : ''}`} aria-label={`${capitalize(day.format('dddd'))} ${day.format('DD/MM')}${isToday ? ', hôm nay' : ''}`}>
            <div className="hm-week__head" aria-hidden>
              <span>{capitalize(day.format('dd'))}</span>
              <b>{day.format('DD')}</b>
            </div>
            <StaggerGroup as="div" staggerMs={32} triggerKey={weekStart} className="hm-week__items">
              {items.map((rehearsal) => (
                <WeekRehearsalCard
                  key={rehearsal.id}
                  rehearsal={rehearsal}
                  program={rehearsal.eventId ? programs.get(rehearsal.eventId) : undefined}
                  selected={rehearsal.id === selectedId}
                  onSelect={onSelect}
                />
              ))}
              {masses.map((program) => (
                <Link key={program.id} className="hm-week__card is-mass" to={generatePath(paths.director.programDetail, { programId: program.id })}>
                  <b>{program.time}</b>
                  <span>{program.eventName}</span>
                  <small>Thánh lễ</small>
                </Link>
              ))}
            </StaggerGroup>
          </li>
        )
      })}
    </ol>
  )
}

/** One session in its day: the label read aloud names its choirs too, as the card shows them. */
function WeekRehearsalCard({
  rehearsal,
  program,
  selected,
  onSelect,
}: Readonly<{ rehearsal: Rehearsal; program?: LiturgicalProgram; selected: boolean; onSelect: (rehearsal: Rehearsal) => void }>) {
  const choirs = useRehearsalChoirNames(rehearsal)
  const choirText = choirs && choirs.length > 0 ? `${rehearsal.isJoint ? 'tập chung ' : ''}${choirs.join(', ')}` : undefined
  return (
    <button
      type="button"
      className={`hm-week__card is-rehearsal${isUpcoming(rehearsal) ? '' : ' is-past'}`}
      aria-pressed={selected}
      aria-label={[`Buổi tập ${rehearsalLabel(rehearsal)}`, program && `cho ${program.eventName}`, choirText].filter(Boolean).join(', ')}
      onClick={() => onSelect(rehearsal)}
    >
      <b>{time(rehearsal)}</b>
      <span>{program?.eventName ?? 'Buổi tập'}</span>
      <small className="hm-week__choirs">{choirText && `${rehearsal.isJoint ? 'Tập chung: ' : ''}${choirs!.join(', ')}`}</small>
      <small>{rehearsal.locationName ?? (rehearsal.songs.length > 0 ? `${rehearsal.songs.length} bài` : 'Chưa chọn bài')}</small>
    </button>
  )
}

export interface RehearsalDetailProps {
  rehearsal: Rehearsal
  program?: LiturgicalProgram
  onOpenRoom: (rehearsal: Rehearsal) => void
  onTakeAttendance: (rehearsal: Rehearsal) => void
  onEdit: (rehearsal: Rehearsal) => void
  onDelete: (rehearsal: Rehearsal) => void
}

/** The picked session under the week, in three columns: when and for which Mass; the songs and their notes; the note and the actions. */
export function RehearsalDetail({ rehearsal, program, onOpenRoom, onTakeAttendance, onEdit, onDelete }: Readonly<RehearsalDetailProps>) {
  const label = rehearsalLabel(rehearsal)
  const attendanceSettings = usePublicSettings().data
  return (
    <section className="hm-rehearsal-detail ctb-detail" aria-label={`Chi tiết buổi tập ${label}`}>
      <div>
        <p className="hm-rubric">Buổi tập đang chọn</p>
        <Flex align="center" gap={spacing.sm} wrap>
          <h3 className="ctb-detail__title">{program?.eventName ? `Tập cho ${program.eventName}` : 'Buổi tập'}</h3>
          <SessionState rehearsal={rehearsal} />
          <JointChip rehearsal={rehearsal} />
        </Flex>
        <ul className="ctb-facts">
          <li>
            <Icon name="calendar" />
            {formatRehearsalTime(rehearsal)}
          </li>
          <li>
            <Icon name="choir" />
            <span>
              {rehearsal.isJoint ? 'Các ca đoàn: ' : 'Ca đoàn: '}
              <RehearsalChoirs rehearsal={rehearsal} />
            </span>
          </li>
          {rehearsal.locationName && (
            <li>
              <Icon name="venue" />
              {rehearsal.locationName}
            </li>
          )}
          <li>
            <Icon name="program" />
            {rehearsal.eventId ? (
              <Link to={generatePath(paths.director.programDetail, { programId: rehearsal.eventId })}>
                Cho Thánh lễ: {program ? `${program.eventName} · ${formatProgramDate(program.date)}` : 'xem chương trình'}
              </Link>
            ) : (
              <Typography.Text style={muted}>Không gắn chương trình</Typography.Text>
            )}
          </li>
        </ul>
      </div>
      <div>
        <Flex justify="space-between" align="center" gap={spacing.sm} className="ctb-detail__head">
          <p className="hm-rubric">Bài tập · {rehearsal.songs.length}</p>
          {/* Only the empty list gets its own call to action; "Sửa" below opens the same drawer (owner 2026-11-24: no
              duplicate buttons). The backend refuses to edit a session that has ended (REHEARSAL_ALREADY_PASSED). */}
          {isUpcoming(rehearsal) && rehearsal.songs.length === 0 && (
            <PlannerOnly rehearsal={rehearsal}>
              <Button size="small" type="text" icon={<Icon name="add" />} onClick={() => onEdit(rehearsal)} aria-label={`Chọn bài tập cho buổi ${label}`}>
                Chọn bài tập
              </Button>
            </PlannerOnly>
          )}
        </Flex>
        {rehearsal.songs.length === 0 ? (
          <Typography.Text style={muted}>Chưa chọn bài tập.</Typography.Text>
        ) : (
          <ol className="ctb-songs">
            {rehearsal.songs.map((song, index) => (
              <li key={song.songId}>
                <span className="ctb-songs__index" aria-hidden>{index + 1}.</span>
                <div>
                  <Link className="ctb-songs__title" to={generatePath(paths.director.songDetail, { songId: song.songId })}>
                    {song.songTitle}
                  </Link>
                  {song.note && <span className="ctb-songs__note">{song.note}</span>}
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
      <div className="ctb-detail__note-col">
        <div>
          <Flex align="center" justify="space-between" gap={spacing.xs} className="ctb-detail__head">
            <p className="hm-rubric">Ghi chú</p>
            <PlannerOnly rehearsal={rehearsal}>
              <Flex align="center" gap={2}>
                {/* The backend refuses to edit a session that has ended (REHEARSAL_ALREADY_PASSED). */}
                {isUpcoming(rehearsal) && (
                  <Button size="small" type="text" icon={<Icon name="edit" />} onClick={() => onEdit(rehearsal)} aria-label={`Sửa buổi tập ${label}`}>
                    Sửa
                  </Button>
                )}
                <Button size="small" danger type="text" icon={<Icon name="delete" />} onClick={() => onDelete(rehearsal)} aria-label={`Xoá buổi tập ${label}`}>
                  Xoá
                </Button>
              </Flex>
            </PlannerOnly>
          </Flex>
          <Typography.Paragraph style={{ marginBottom: spacing.md, whiteSpace: 'pre-line' }}>
            {rehearsal.note ?? <Typography.Text style={muted}>Không có ghi chú.</Typography.Text>}
          </Typography.Paragraph>
        </div>
        <Flex wrap align="center" gap={spacing.sm} className="ctb-detail__actions">
          <Button type="primary" onClick={() => onOpenRoom(rehearsal)}>
            {PRACTICE_ROOM_ACTION}
          </Button>
          <PlannerOnly rehearsal={rehearsal}>
            <Button icon={<Icon name="check-square" />} onClick={() => onTakeAttendance(rehearsal)} aria-label={`${canTakeAttendance(rehearsal, attendanceSettings) ? 'Điểm danh' : 'Xem điểm danh'} buổi tập ${label}`}>
              {canTakeAttendance(rehearsal, attendanceSettings) ? 'Điểm danh' : 'Xem điểm danh'}
            </Button>
          </PlannerOnly>
        </Flex>
      </div>
    </section>
  )
}
