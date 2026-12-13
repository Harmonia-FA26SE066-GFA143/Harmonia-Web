import { Button, Typography } from 'antd'
import dayjs from 'dayjs'
import { generatePath, Link, useNavigate } from 'react-router'
import { paths } from '@/app/router/paths'
import { RehearsalChoirs, useAllRehearsals } from '@/features/rehearsals'
import { parseUtc, vietnamToday } from '@/lib/api/dates'
import { StaffGlowDivider, StaggerGroup } from '@/shared/motion'
import { ErrorState, Icon, PRACTICE_ROOM_ACTION, SectionSkeleton } from '@/shared/ui'
import '../dashboard-motion.css'

const capitalize = (text: string) => `${text.charAt(0).toUpperCase()}${text.slice(1)}`

/**
 * This week's rehearsals, Monday to Sunday (artifact DirectorDashboard): the day in the display serif, the hour and the
 * place; today's session stands on the rehearsal tint with the way into its practice room. Days already over come last,
 * so late in the week the list still opens on today.
 */
export function WeekRehearsals() {
  const navigate = useNavigate()
  const today = dayjs(vietnamToday())
  const monday = today.subtract((today.day() + 6) % 7, 'day')
  const isPast = (startAt: string) => dayjs(parseUtc(startAt)).isBefore(today, 'day')
  const rehearsals = useAllRehearsals({ fromDate: monday.format('YYYY-MM-DD'), toDate: monday.add(6, 'day').format('YYYY-MM-DD') })

  return (
    <section className="hm-sheet-section" aria-labelledby="week-heading">
      <header className="hm-sheet-section__head">
        <h2 id="week-heading" className="hm-rubric">
          Buổi tập tuần này
        </h2>
        <Link to={paths.director.rehearsals} className="hm-sheet-section__link">
          Lịch tập <Icon name="arrow-right" />
        </Link>
      </header>
      {rehearsals.isPending && <SectionSkeleton rows={3} label="Đang tải buổi tập tuần này" />}
      {rehearsals.isError && (
        <ErrorState headingLevel={3} title="Không thể tải buổi tập" error={rehearsals.error} hasData={false} onRetry={() => rehearsals.refetch()} retrying={rehearsals.isFetching} />
      )}
      {rehearsals.data?.items.length === 0 && <Typography.Paragraph className="hm-sheet-section__empty">Tuần này chưa có buổi tập nào.</Typography.Paragraph>}
      {rehearsals.data && rehearsals.data.items.length > 0 && (
        <>
          <StaffGlowDivider tone="burgundy" className="week-rehearsals__divider" />
          <StaggerGroup as="ul" className="week-list" staggerMs={45} triggerKey={rehearsals.data.items.length}>
            {rehearsals.data.items.toSorted((a, b) => Number(isPast(a.startAt)) - Number(isPast(b.startAt)) || a.startAt.localeCompare(b.startAt)).map((rehearsal) => {
              const start = dayjs(parseUtc(rehearsal.startAt))
              const isToday = start.isSame(today, 'day')
              const room = generatePath(paths.director.rehearsalDetail, { rehearsalId: rehearsal.id })
              const songs = rehearsal.songs.map((song) => song.songTitle).join(', ')
              return (
                <li key={rehearsal.id} className={isToday ? 'is-today dash-today-callout' : isPast(rehearsal.startAt) ? 'is-past' : undefined}>
                  <span className="hm-date" aria-hidden>
                    <b>{start.format('DD')}</b>
                    <span>{capitalize(start.format('dd'))}</span>
                  </span>
                  <span style={{ minWidth: 0 }}>
                    <Link to={room} className="week-list__time">
                      {isToday && (
                        <span className="dash-today-badge">
                          <span className="dash-today-dot" aria-hidden="true" />
                          <span>Hôm nay</span>
                        </span>
                      )}
                      {!isToday && capitalize(start.format('dddd'))} · {start.format('HH:mm')}–{dayjs(parseUtc(rehearsal.endAt)).format('HH:mm')}
                      {isPast(rehearsal.startAt) && ' · Đã qua'}
                    </Link>
                    <span className="week-list__meta week-list__choirs">
                      {rehearsal.isJoint && 'Tập chung: '}
                      <RehearsalChoirs rehearsal={rehearsal} />
                    </span>
                    <span className="week-list__meta">{[rehearsal.locationName, songs].filter(Boolean).join(' · ') || 'Chưa chọn địa điểm và bài hát tập'}</span>
                  </span>
                  {isToday && (
                    <Button type="primary" size="small" href={room} onClick={(event) => { event.preventDefault(); navigate(room) }}>
                      {PRACTICE_ROOM_ACTION}
                    </Button>
                  )}
                </li>
              )
            })}
          </StaggerGroup>
        </>
      )}
    </section>
  )
}
