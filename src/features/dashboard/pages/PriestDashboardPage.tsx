import { Button, Flex, Skeleton, Typography } from 'antd'
import dayjs from 'dayjs'
import type { CSSProperties, ReactNode } from 'react'
import { generatePath, Link, useNavigate } from 'react-router'
import { paths } from '@/app/router/paths'
import { usePendingNominationCount } from '@/features/director-nominations'
import { EventStatusTag, formatProgramDate, SongListStatusTag, useEvent, useEventNames, useEvents } from '@/features/liturgical-programs'
import { usePendingSongLists } from '@/features/song-list-review'
import { parseUtc, vietnamNow, vietnamToday } from '@/lib/api/dates'
import { CountUp, StaggerGroup } from '@/shared/motion'
import { AllDone, EmptyState, EmptyWeek, ErrorState, Icon, PageHeader, SectionSkeleton } from '@/shared/ui'
import { colors, sections } from '@/styles/tokens'
import '../dashboard-motion.css'
import { TodaySeason } from '../components/TodaySeason'

const upcomingLimit = 5
const order = (index: number) => ({ '--i': index }) as CSSProperties
const capitalize = (text: string) => `${text.charAt(0).toUpperCase()}${text.slice(1)}`

/** A submitted list, named after its event (the pending lists carry only the event id). */
function PendingSongList({
  eventId,
  version,
  submittedAt,
  primary,
}: Readonly<{ eventId: string; version: number; submittedAt?: string; primary?: boolean }>) {
  const navigate = useNavigate()
  const event = useEvent(eventId)
  const { eventName } = useEventNames()
  const label = event.data ? `${eventName(event.data)} · ${formatProgramDate(event.data.date)}` : 'Lễ'

  return (
    <>
      {event.isPending ? (
        // Keeps the title's place so the row does not jump when the event name arrives.
        <output aria-label="Đang tải tên lễ">
          <Skeleton.Input active size="small" />
        </output>
      ) : (
        <Typography.Text strong>{label}</Typography.Text>
      )}
      <span className="week-list__meta">
        Ca trưởng gửi phiên bản {version}
        {submittedAt && ` lúc ${dayjs(parseUtc(submittedAt)).format('HH:mm DD/MM/YYYY')}`}
      </span>
      {/* Every row has this button, so the event is part of its name; only the first takes the filled primary weight. */}
      <Button
        type={primary ? 'primary' : 'default'}
        style={{ marginTop: 4 }}
        aria-label={`Xem danh sách bài hát: ${label}`}
        onClick={() => navigate(generatePath(paths.priest.songListReview, { programId: eventId }))}
      >
        Xem danh sách bài hát
      </Button>
    </>
  )
}

/** A sheet opened by a rubric, as on the Choir Director's overview. */
function Section({
  id,
  title,
  extra,
  className = 'hm-sheet-section',
  children,
}: Readonly<{ id: string; title: string; extra?: ReactNode; className?: string; children: ReactNode }>) {
  return (
    <section aria-labelledby={id} className={className}>
      <header className="hm-sheet-section__head">
        <h2 id={id} className="hm-rubric">
          {title}
        </h2>
        {extra}
      </header>
      {children}
    </section>
  )
}

/**
 * Priest dashboard (Pattern 4, Dashboard / Overview; artifact PriestDashboard): today's season and the upcoming
 * liturgical events from `GET /api/liturgical-events` (FE-15) as a ruled list, beside what waits on the Priest: the
 * song lists Ca trưởng submitted, from `GET /api/song-lists/pending` (FE-17), on the reading surface. Each part loads
 * and fails on its own; reports (FE-22) are in the running head.
 */
export function PriestDashboardPage() {
  const navigate = useNavigate()
  // The date filter keeps all of today and the cancelled Masses; neither a Mass already begun nor a cancelled one is
  // still to come. ponytail: read from one page of 50; a parish with 45 cancelled in a row would show fewer rows.
  const upcoming = useEvents({ fromDate: vietnamToday() }, { pageNumber: 1, pageSize: 50 })
  const now = vietnamNow()
  const next = (upcoming.data?.items ?? [])
    .filter((event) => event.status !== 'cancelled' && `${event.date}T${event.time}` > now)
    .slice(0, upcomingLimit)
  const pending = usePendingSongLists()
  const pendingNominations = usePendingNominationCount()
  const { name, eventName } = useEventNames()
  const lists = pending.data ?? []

  const createButton = (
    <Button type="primary" icon={<Icon name="add" />} onClick={() => navigate(paths.priest.programCreate)}>
      Thêm lễ
    </Button>
  )

  return (
    <div className="director-dashboard-page">
      <PageHeader title="Tổng quan" breadcrumb={[{ title: 'Cha xứ' }, { title: 'Tổng quan' }]}
        // SYS-06: with no events the empty state keeps the only create button.
        extra={upcoming.data !== undefined && next.length === 0 ? undefined : createButton}
      />
      <div className="dash-grid">
        <StaggerGroup as="div" className="dash-main" staggerMs={55}>
          <TodaySeason />
          <Section
            id="upcoming-heading"
            title="Lễ sắp tới"
            extra={
              <Flex align="center" gap={12}>
                {upcoming.data && upcoming.data.totalCount > 0 && (
                  <span className="week-list__meta">
                    <CountUp value={upcoming.data.totalCount} suffix=" lễ" />
                  </span>
                )}
                <Link to={paths.priest.programs} className="hm-sheet-section__link">
                  Tất cả lễ
                </Link>
              </Flex>
            }
          >
            {upcoming.isPending && <SectionSkeleton rows={upcomingLimit} label="Đang tải lễ sắp tới" />}
            {upcoming.isError && (
              <ErrorState headingLevel={3} title="Không thể tải lễ sắp tới" error={upcoming.error} hasData={upcoming.data !== undefined} onRetry={() => upcoming.refetch()} retrying={upcoming.isFetching} />
            )}
            {upcoming.data !== undefined && next.length === 0 && (
              <EmptyState
                headingLevel={3}
                icon={<EmptyWeek />} title="Chưa có lễ sắp tới"
                description="Tạo và công bố lễ để Ca trưởng bắt đầu chuẩn bị."
                action={createButton}
              />
            )}
            {next.length > 0 && (
              <StaggerGroup as="ul" className="week-list priest-events" staggerMs={45} triggerKey={next.length}>
                {next.map((event, index) => {
                  const title = eventName(event)
                  const date = dayjs(event.date)
                  return (
                    <li key={event.id} style={order(index)}>
                      <span className="hm-date">
                        <b>{date.format('DD')}</b>
                        <span>{capitalize(date.format('dd'))}</span>
                      </span>
                      <span style={{ minWidth: 0 }}>
                        <span className="week-list__time">{title}</span>
                        <span className="week-list__meta">
                          {[event.time, event.locationName, name('season', event)].filter(Boolean).join(' · ')}
                        </span>
                        {event.isSongListOverdue && (
                          <span className="week-list__meta" style={{ color: sections.attention.ink, fontWeight: 500 }}>
                            {event.songListStatus === 'submitted' ? 'Danh sách bài hát chờ duyệt đã quá hạn' : 'Chưa có danh sách bài hát được duyệt (đã quá hạn)'}
                          </span>
                        )}
                      </span>
                      <Flex align="center" gap={6} wrap justify="flex-end">
                        <EventStatusTag status={event.status} />
                        {event.status === 'published' && event.songListStatus && <SongListStatusTag status={event.songListStatus} />}
                      </Flex>
                      <Button
                        onClick={() => navigate(generatePath(paths.priest.programDetail, { programId: event.id }))}
                        aria-label={`Xem chi tiết ${title} ngày ${formatProgramDate(event.date)}`}
                      >
                        Xem
                      </Button>
                    </li>
                  )
                })}
              </StaggerGroup>
            )}
          </Section>
        </StaggerGroup>

        <aside className="dash-aside dash-main" aria-label="Việc chờ Cha xứ">
          <Section
            id="to-review-heading"
            title="Cần Cha xứ xem xét"
            className="hm-sheet-section priest-queue hm-paper"
            // Waiting on the Priest: the count breathes once and leaves at zero.
            extra={
              lists.length > 0 && (
                <span className="hm-tab__count" aria-label={`${lists.length} danh sách chờ xem xét`}>
                  <CountUp value={lists.length} />
                </span>
              )
            }
          >
            {pending.isPending && <SectionSkeleton rows={2} label="Đang tải danh sách bài hát chờ xem xét" />}
            {pending.isError && (
              <ErrorState
                headingLevel={3}
                title="Không thể tải danh sách bài hát chờ xem xét"
                error={pending.error} hasData={pending.data !== undefined} onRetry={() => pending.refetch()}
                retrying={pending.isFetching}
              />
            )}
            {pending.data !== undefined && lists.length === 0 && (
              <EmptyState
                headingLevel={3}
                icon={<AllDone />} title="Không có danh sách bài hát nào chờ xem xét"
                description="Hiện không còn mục nào đang chờ Cha xứ xem xét. Khi Ca trưởng gửi danh sách bài hát, danh sách sẽ xuất hiện tại đây."
              />
            )}
            {lists.length > 0 && (
              <StaggerGroup as="ul" className="priest-queue__list" staggerMs={50} triggerKey={lists.length}>
                {lists.map((list, index) => (
                  <li key={list.id} style={order(index)}>
                    <PendingSongList
                      eventId={list.eventId}
                      version={list.version}
                      submittedAt={list.submittedAt}
                      primary={index === 0}
                    />
                  </li>
                ))}
              </StaggerGroup>
            )}
            {lists.length > 0 && (
              <p className="priest-queue__note">Duyệt, yêu cầu sửa hoặc từ chối ở trang danh sách. Ca trưởng nhận thông báo.</p>
            )}
          </Section>
          {pendingNominations !== undefined && pendingNominations > 0 && (
            <Section
              id="pending-nominations-heading"
              title="Đề cử Ca trưởng chờ duyệt"
              className="hm-sheet-section priest-queue hm-paper"
              extra={
                <span className="hm-tab__count" aria-label={`${pendingNominations} đề cử chờ duyệt`}>
                  <CountUp value={pendingNominations} />
                </span>
              }
            >
              <div className="priest-sheet__body">
                <Typography.Paragraph style={{ margin: '0 0 12px', color: colors.textBody }}>
                  Có {pendingNominations} đề cử Ca trưởng đang chờ Cha xứ xem xét và quyết định.
                </Typography.Paragraph>
                <Button onClick={() => navigate(paths.priest.nominations)}>Xem đề cử Ca trưởng</Button>
              </div>
            </Section>
          )}
        </aside>
      </div>
    </div>
  )
}
