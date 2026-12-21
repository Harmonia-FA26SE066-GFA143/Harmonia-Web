import { Alert, Button, Flex } from 'antd'
import dayjs from 'dayjs'
import { useMemo } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { paths } from '@/app/router/paths'
import { rememberedProgramId, rememberProgram, useProgram, useUpcomingPrograms } from '@/features/liturgical-programs'
import { attendanceWindow, isRehearsalDay, useCachedRehearsal, useRecentRehearsals, useRehearsal, type Rehearsal } from '@/features/rehearsals'
import { usePublicSettings } from '@/features/settings'
import { ApiError } from '@/lib/api/errors'
import { AnimatedSwap } from '@/shared/motion'
import { EmptyState, EmptyWeek, ErrorState, Icon, PageHeader, SectionSkeleton } from '@/shared/ui'
import { spacing } from '@/styles/tokens'
import '../attendance-motion.css'
import { AttendanceSheet } from '../components/AttendanceSheet'
import { SessionPicker, SessionSummary } from '../components/SessionPicker'
import { useAttendance } from '../hooks/useAttendance'

const breadcrumb = [{ title: 'Ca trưởng' }, { title: 'Điểm danh' }]

const hasNotStarted = (rehearsal: Rehearsal) => Date.parse(rehearsal.startAt) > Date.now()


/** Today's session, otherwise the latest one that has started, otherwise the next one. */
function defaultSession(rehearsals: Rehearsal[]): Rehearsal | undefined {
  const now = Date.now()
  const started = rehearsals.filter((rehearsal) => Date.parse(rehearsal.startAt) <= now)
  return rehearsals.find((rehearsal) => isRehearsalDay(rehearsal)) ?? started.at(-1) ?? rehearsals[0]
}

/**
 * Choir Director: attendance of one rehearsal session (FE-45) on `/api/rehearsals/{id}/attendances`, with the four
 * Harmonia-BE `AttendanceStatus` values. The picker offers sessions from 30 days back to 60 days ahead, plus every session of a linked program;
 * `?rehearsalId=` selects the session (link from the rehearsal schedule).
 */
export function AttendancePage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const rehearsalId = searchParams.get('rehearsalId')
  // The Mass of the link, else the one chosen on another page of the area (owner 2026-12-19); a session in the link wins.
  const programId = searchParams.get('programId') ?? (rehearsalId ? null : (rememberedProgramId() ?? null))
  const rehearsals = useRecentRehearsals(programId ?? undefined)
  const programs = useUpcomingPrograms()
  const sessions = useMemo(() => rehearsals.data ?? [], [rehearsals.data])

  const listed = rehearsalId ? sessions.find((rehearsal) => rehearsal.id === rehearsalId) : undefined
  // A session named in the link but outside the loaded window (older than 30 days, no program) is read by id; another
  // session never takes its place, or marks would be saved on the wrong one.
  const lookup = useRehearsal(rehearsalId && rehearsals.isSuccess && !listed ? rehearsalId : undefined)
  const lookingUp = Boolean(rehearsalId) && rehearsals.isSuccess && !listed && lookup.isPending
  // Only a 404 means the session is gone or not the director's; any other failure is retried.
  const notFound = Boolean(rehearsalId) && !listed && lookup.error instanceof ApiError && lookup.error.status === 404
  const lookupFailed = Boolean(rehearsalId) && !listed && lookup.isError && !notFound
  // The detail endpoint has no program (MemberRehearsalDetailDto); a schedule list already loaded may have it.
  const cachedLookup = useCachedRehearsal(lookup.data ? rehearsalId ?? undefined : undefined)
  const looked = lookup.data && { ...lookup.data, eventId: lookup.data.eventId ?? cachedLookup?.eventId }
  const programUnknown = Boolean(looked && !listed && !looked.eventId)
  const selected = rehearsalId
    ? (listed ?? looked)
    : ((programId ? sessions.find((rehearsal) => rehearsal.eventId === programId) : undefined) ?? defaultSession(sessions))
  const pickerSessions = selected && !listed && rehearsalId ? [selected, ...sessions] : sessions

  const attendance = useAttendance(selected?.id)
  const targetEventId = selected?.eventId ?? programId ?? undefined
  const upcomingMatch = programs.data?.find((item) => item.id === targetEventId)
  // Past rehearsals are outside `useUpcomingPrograms`: load the event directly so the header never claims "Không gắn chương trình".
  const pastProgram = useProgram(targetEventId && programs.isSuccess && !upcomingMatch ? targetEventId : '')
  const program = upcomingMatch ?? pastProgram.data ?? undefined
  // The Mass that was asked for, which the session shown may not belong to: the warning below names this one.
  const chosenUpcoming = programs.data?.find((item) => item.id === programId)
  const chosenPast = useProgram(programId && programId !== targetEventId && programs.isSuccess && !chosenUpcoming ? programId : '')
  const chosenProgram = programId === program?.id ? program : (chosenUpcoming ?? chosenPast.data ?? undefined)
  // B49, done in BE 14dabd3: the two settings that open attendance are public to signed-in users. While they are not
  // read (or an older backend leaves them out) the sheet is not locked and the server decides on save
  // (409 REHEARSAL_NOT_STARTED, RehearsalAttendanceService.cs:54-59).
  const settings = usePublicSettings().data
  const beforeStart = selected ? hasNotStarted(selected) : false
  const { opensAt, notOpen, lastDate, locked } = selected ? attendanceWindow(selected, settings) : attendanceWindow({ startAt: '', endAt: '' })
  const settingsKnown = settings?.attendanceStartCheck !== undefined

  const pick = (nextId: string) => {
    // The session's Mass becomes the one the other pages open on; a session of no Mass leaves the choice as it was.
    const eventId = pickerSessions.find((rehearsal) => rehearsal.id === nextId)?.eventId
    if (eventId) rememberProgram(eventId)
    const next = new URLSearchParams(searchParams)
    next.set('rehearsalId', nextId)
    setSearchParams(next)
  }
  const showSheet = attendance.data !== undefined && attendance.data.length > 0

  const scheduleButton = (
    <Button icon={<Icon name="calendar" />} onClick={() => navigate(paths.director.rehearsals)}>
      Đến Lịch tập
    </Button>
  )

  return (
    <>
      <PageHeader
        title="Điểm danh"
        breadcrumb={breadcrumb}
        description={
          selected ? (
            <SessionSummary
              session={selected}
              program={program && selected.eventId === program.id ? program : undefined}
              programUnknown={programUnknown}
            />
          ) : undefined
        }
      />
      {programId && !sessions.some((r) => r.eventId === programId) && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: spacing.md }}
          title={
            chosenProgram
              ? `Lễ “${chosenProgram.eventName}” chưa có buổi tập nào trong lịch điểm danh gần đây.`
              : 'Lễ này chưa có buổi tập nào trong lịch điểm danh gần đây.'
          }
          description={`${selected ? 'Đang mở buổi tập gần nhất của lễ khác. ' : ''}Tạo buổi tập cho lễ trong Lịch tập rồi quay lại đây để điểm danh.`}
          action={
            <Button
              size="small"
              onClick={() => navigate(`${paths.director.rehearsals}?programId=${programId}`)}
            >
              Đến Lịch tập
            </Button>
          }
        />
      )}
      {rehearsals.isPending && <SectionSkeleton rows={6} label="Đang tải buổi tập" />}
      {rehearsals.isError && (
        <ErrorState title="Không thể tải buổi tập" error={rehearsals.error} hasData={rehearsals.data !== undefined} onRetry={() => rehearsals.refetch()} retrying={rehearsals.isFetching} />
      )}
      {lookingUp && <SectionSkeleton rows={6} label="Đang tải buổi tập" />}
      {notFound && (
        <EmptyState
          icon={<EmptyWeek />}
          title="Không tìm thấy buổi tập"
          description="Buổi tập trong đường dẫn không còn hoặc không thuộc ca đoàn của bạn."
          action={<Button onClick={() => setSearchParams({})}>Xem các buổi tập gần đây</Button>}
        />
      )}
      {lookupFailed && (
        <ErrorState title="Không thể tải buổi tập" error={lookup.error} hasData={false} onRetry={() => lookup.refetch()} retrying={lookup.isFetching} />
      )}
      {rehearsals.data !== undefined && !selected && !rehearsalId && (
        <EmptyState
          icon={<EmptyWeek />} title="Chưa có buổi tập để điểm danh"
          description="Tạo buổi tập trong Lịch tập, sau đó quay lại đây để điểm danh."
          action={scheduleButton}
        />
      )}
      {selected && (
        <Flex vertical gap={spacing.lg}>
          {/* Keep the session picker stably mounted above the sheet so switching sessions never drops keyboard focus. */}
          <div className="ctb-filters">
            <SessionPicker session={selected} sessions={pickerSessions} onPick={pick} />
          </div>
          <AnimatedSwap swapKey={selected.id} direction="up">
            <Flex vertical gap={spacing.lg}>
              {attendance.isPending && <SectionSkeleton rows={8} label="Đang tải danh sách điểm danh" />}
              {/* The session is listed for every director of a serving choir; its sheet is the lead director's. */}
              {attendance.isError && attendance.error instanceof ApiError && attendance.error.code === 'CHOIR_NOT_LEAD' && (
                <Alert type="info" showIcon title="Buổi tập chung do Ca trưởng của ca đoàn phụ trách lễ điểm danh" description="Chọn một buổi tập khác của ca đoàn bạn ở ô phía trên." />
              )}
              {attendance.isError && !(attendance.error instanceof ApiError && attendance.error.code === 'CHOIR_NOT_LEAD') && (
                <ErrorState
                  title="Không thể tải danh sách điểm danh"
                  error={attendance.error} hasData={attendance.data !== undefined} onRetry={() => attendance.refetch()}
                  retrying={attendance.isFetching}
                />
              )}
              {attendance.data !== undefined && attendance.data.length === 0 && (
                <EmptyState title="Chưa có ca viên trong danh sách điểm danh" />
              )}
              {attendance.data !== undefined && notOpen && (
                <Alert
                  type="info"
                  showIcon
                  title={`Điểm danh mở lúc ${dayjs(opensAt).format('HH:mm DD/MM/YYYY')}.`}
                  description="Trước giờ này chỉ xem được danh sách, chưa lưu điểm danh được."
                />
              )}
              {attendance.data !== undefined && locked && (
                <Alert
                  type="info"
                  showIcon
                  title={`Đã khoá điểm danh từ sau ngày ${dayjs(lastDate).format('DD/MM/YYYY')}.`}
                  description="Buổi tập này chỉ còn xem được danh sách điểm danh."
                />
              )}
              {attendance.data !== undefined && beforeStart && !settingsKnown && (
                <Alert
                  type="info"
                  showIcon
                  title={`Buổi tập bắt đầu lúc ${dayjs(selected.startAt).format('HH:mm DD/MM/YYYY')}.`}
                  description="Giờ mở điểm danh do Quản trị viên đặt. Nếu chưa tới giờ, điểm danh chưa lưu được; các ô đã đánh dấu vẫn giữ trên trang."
                />
              )}
              {showSheet && (
                // One sheet per session: its unsaved marks stay through a reload of the records.
                <AttendanceSheet
                  key={selected.id}
                  rehearsalId={selected.id}
                  eventId={selected.eventId}
                  records={attendance.data}
                  readOnly={notOpen || locked}
                />
              )}
            </Flex>
          </AnimatedSwap>
        </Flex>
      )}
    </>
  )
}
