import { Button, Flex, Typography } from 'antd'
import dayjs from 'dayjs'
import type { ReactNode } from 'react'
import { generatePath, Link, useNavigate } from 'react-router'
import { paths } from '@/app/router/paths'
import { NoChoirNotice, usePendingJoinRequestCount } from '@/features/choirs'
import { formatProgramDate, useNextProgram, usePreparationStatus, useUpcomingPrograms, type LiturgicalProgram, type ProgramListItem } from '@/features/liturgical-programs'
import { useSubmissions } from '@/features/practice'
import { usePendingSkills } from '@/features/skill-approval'
import { useSongList } from '@/features/song-lists'
import { parseUtc } from '@/lib/api/dates'
import { CountUp, StaggerGroup } from '@/shared/motion'
import { AllDone, EmptyState, ErrorState, Icon, PageHeader, PRACTICE_AREA_LABEL, PROGRAM_NOUN, SectionSkeleton } from '@/shared/ui'
import { colors, spacing, typography } from '@/styles/tokens'
import '../dashboard-motion.css'
import { NextMassPanel, UpcomingStrip } from '../components/NextMass'
import { preparationSteps } from '../components/preparationSteps'
import { TodaySeason } from '../components/TodaySeason'
import { WeekRehearsals } from '../components/WeekRehearsals'

const taskLimit = 5
const programLimit = 4
const firstFive = { pageNumber: 1, pageSize: 5 }

const muted = { color: colors.textMuted, fontSize: typography.metadata.fontSize }
const rowStyle = (index: number) => ({
  padding: `${spacing.md}px ${spacing.lg}px`,
  borderTop: index > 0 ? `1px solid ${colors.border}` : undefined,
})
const detailPath = (program: LiturgicalProgram) => generatePath(paths.director.programDetail, { programId: program.id })

/** The Priest's note on the newest list, read only for the lists sent back. */
function PriestNote({ programId }: Readonly<{ programId: string }>) {
  const list = useSongList(programId)
  const notes = list.data?.reviews.at(-1)?.notes
  if (list.isPending) return <Typography.Text style={muted}>Đang tải nhận xét của Cha xứ…</Typography.Text>
  if (!notes) return <Typography.Text style={muted}>Cha xứ không để lại nhận xét.</Typography.Text>
  return <Typography.Text style={{ fontSize: 13 }}>Cha xứ: “{notes}”</Typography.Text>
}

/** The area a task belongs to, as a chip in its area's cloth (artifact DirectorDashboard). */
const areas = {
  program: { label: PROGRAM_NOUN, tone: 'liturgy' },
  practice: { label: PRACTICE_AREA_LABEL, tone: 'practice' },
  skill: { label: 'Kỹ năng', tone: 'attention' },
  members: { label: 'Ca viên', tone: 'attention' },
} as const

interface Task {
  key: string
  area: keyof typeof areas
  /** Starts with the verb. */
  text: ReactNode
  /** The celebration date the task serves. */
  when?: string
  /** When the song list should be sent (`songListDueDate`, B44); a reminder, sending later is accepted. */
  due?: { date: string; overdue: boolean }
  detail?: ReactNode
  action: ReactNode
}

/** The song-list task of one upcoming program, if its list waits on the Choir Director. */
function songListTask(program: ProgramListItem, open: () => void): Task | undefined {
  // Another choir leads it: its director plans the list (CHOIR_NOT_LEAD for anyone else).
  if (program.canLead === false) return undefined
  const status = program.songListStatus
  const wording = !status
    ? { verb: 'Soạn danh sách bài hát', button: 'Soạn danh sách', aria: 'Đề xuất' }
    : status === 'draft'
      ? { verb: 'Gửi duyệt danh sách bài hát', button: 'Mở bản nháp', aria: 'Cập nhật' }
      : status === 'needsRevision'
        ? { verb: 'Sửa danh sách bài hát', button: 'Sửa danh sách', aria: 'Cập nhật' }
        : status === 'rejected'
          ? { verb: 'Soạn lại danh sách bài hát', button: 'Soạn lại', aria: 'Cập nhật' }
          : undefined
  if (!wording) return undefined
  const sentBack = status === 'needsRevision' || status === 'rejected'
  return {
    key: program.id,
    area: 'program',
    text: (
      <>
        {wording.verb} cho{' '}
        <Link to={detailPath(program)} style={{ fontWeight: 600 }}>
          {program.eventName}
        </Link>
      </>
    ),
    when: formatProgramDate(program.date),
    due: { date: formatProgramDate(program.songListDueDate), overdue: program.isSongListOverdue },
    detail: sentBack ? (
      <PriestNote programId={program.id} />
    ) : (
      program.specialRequirements && <Typography.Text style={{ fontSize: 13 }}>Yêu cầu: {program.specialRequirements}</Typography.Text>
    ),
    action: (
      <Button
        type="link"
        style={{ paddingInline: 0, height: 'auto', lineHeight: 1.5, fontWeight: sentBack ? 600 : 500 }}
        aria-label={`${wording.aria} danh sách bài hát: ${program.eventName}`}
        onClick={open}
      >
        {wording.button} <Icon name="arrow-right" />
      </Button>
    ),
  }
}

function TaskList({ tasks, overflow }: Readonly<{ tasks: Task[]; overflow: number }>) {
  return (
    <StaggerGroup as="ul" staggerMs={42} triggerKey={tasks.map((t) => t.key).join(',')} style={{ margin: 0, padding: 0, listStyle: 'none' }}>
      {tasks.map((task, index) => (
        <li key={task.key} style={rowStyle(index)} className="dash-task">
          <span className={`hm-chip dash-chip--${areas[task.area].tone}`}>{areas[task.area].label}</span>
          <Flex vertical gap={spacing.xs} style={{ minWidth: 0 }}>
              <Typography.Text>{task.text}</Typography.Text>
              {(task.due || task.when) && (
                <Typography.Text style={muted}>
                  {task.due && (
                    <Typography.Text strong={task.due.overdue} style={{ color: task.due.overdue ? colors.primary : 'inherit' }}>
                      {task.due.overdue ? 'Quá hạn gửi' : 'Hạn gửi'} {task.due.date}
                    </Typography.Text>
                  )}
                  {task.due && task.when && ' · '}
                  {task.when && `Lễ cử hành ${task.when}`}
                </Typography.Text>
              )}
              {task.detail}
          </Flex>
          <div style={{ flexShrink: 0 }}>{task.action}</div>
        </li>
      ))}
      {overflow > 0 && (
        <li style={rowStyle(tasks.length)} className="dash-task">
          <Link to={paths.director.programs} style={{ fontWeight: 500 }}>
            và {overflow} việc khác <Icon name="arrow-right" />
          </Link>
        </li>
      )}
    </StaggerGroup>
  )
}

/** The oldest recordings waiting for a grade, graded on the practice page. */
function PendingSubmissions({ submissions }: Readonly<{ submissions: ReturnType<typeof useSubmissions> }>) {
  if (submissions.isPending) return <SectionSkeleton rows={3} label="Đang tải bài tập chờ nghe" />
  if (submissions.isError) {
    return <ErrorState headingLevel={3} title="Không thể tải bài tập chờ nghe" error={submissions.error} hasData={false} onRetry={() => submissions.refetch()} retrying={submissions.isFetching} />
  }
  const items = submissions.data.items
  return (
    <>
      {items.length === 0 ? (
        <Typography.Paragraph className="hm-sheet-section__empty">Không có bản thu nào chờ nghe.</Typography.Paragraph>
      ) : (
        <StaggerGroup as="ul" staggerMs={38} triggerKey={items.length} style={{ margin: 0, padding: 0, listStyle: 'none' }}>
          {items.map((item, index) => (
            <li key={item.id} style={rowStyle(index)} className="dash-submission-row">
              <Flex align="center" justify="space-between" gap={spacing.md}>
                <Flex vertical style={{ minWidth: 0 }}>
                  <Typography.Text style={{ fontWeight: 600 }}>{item.memberName}</Typography.Text>
                  <Typography.Text style={muted}>
                    {item.assignmentTitle} · lần {item.attemptNo} · gửi {dayjs(parseUtc(item.submittedAt)).format('HH:mm DD/MM')}
                  </Typography.Text>
                </Flex>
                <Link to={paths.director.practice} aria-label={`Nghe bản thu của ${item.memberName}`} style={{ fontWeight: 500, flexShrink: 0, whiteSpace: 'nowrap' }}>
                  Nghe và nhận xét
                </Link>
              </Flex>
            </li>
          ))}
        </StaggerGroup>
      )}
    </>
  )
}

/** A sheet opened by a rubric (artifact ws-card): the title on the left, a link or a count on the right. */
function Section({ id, title, extra, children }: Readonly<{ id: string; title: string; extra?: ReactNode; children: ReactNode }>) {
  return (
    <section aria-labelledby={id} className="hm-sheet-section">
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
 * Choir Director dashboard (Pattern 4, Dashboard / Overview): the upcoming programs as a ruled list with the nearest
 * open on what it still lacks, beside a column with the season of today, what waits on the Director (at most five
 * tasks, each starting with its verb, with its deadline and its button; more fold into "và N việc khác") and the
 * recordings waiting for a grade. Each part loads and fails on its own; every action leads to the page where it is done.
 */
export function DirectorDashboardPage() {
  const navigate = useNavigate()
  const programs = useUpcomingPrograms()
  const skills = usePendingSkills({ pageNumber: 1, pageSize: 1 })
  const submissions = useSubmissions('submitted', firstFive)

  const upcoming = programs.data ?? []
  const songListTasks: Task[] = upcoming.flatMap((program) => {
    const task = songListTask(program, () => navigate(generatePath(paths.director.songListProposal, { programId: program.id })))
    return task ? [task] : []
  })
  const tasks: Task[] = []
  const skillCount = skills.data?.totalCount ?? 0
  const submissionCount = submissions.data?.totalCount ?? 0
  if (skills.isError || skillCount > 0) {
    tasks.push({
      key: 'skills',
      area: 'skill',
      text: skills.isError ? <Typography.Text type="danger">Không thể tải số kỹ năng chờ duyệt.</Typography.Text> : `Duyệt ${skillCount} bè và kỹ năng ca viên khai báo`,
      action: <Link to={paths.director.skillApproval} aria-label="Duyệt bè & kỹ năng" style={{ fontWeight: 500 }}>Duyệt <Icon name="arrow-right" /></Link>,
    })
  }
  if (submissions.isError || submissionCount > 0) {
    tasks.push({
      key: 'submissions',
      area: 'practice',
      text: submissions.isError ? <Typography.Text type="danger">Không thể tải số bản thu chờ nghe.</Typography.Text> : `Nghe ${submissionCount} bản thu bài tập`,
      action: <Link to={paths.director.practice} style={{ fontWeight: 500 }}>Nghe và nhận xét <Icon name="arrow-right" /></Link>,
    })
  }
  // The same count as the navigation badge, so the two never disagree.
  const joinRequestCount = usePendingJoinRequestCount() ?? 0
  if (joinRequestCount > 0) {
    tasks.push({
      key: 'join-requests',
      area: 'members',
      text: `Trả lời ${joinRequestCount} yêu cầu vào ca đoàn`,
      action: <Link to={paths.director.joinRequests} style={{ fontWeight: 500 }}>Xem yêu cầu <Icon name="arrow-right" /></Link>,
    })
  }
  // Skills, recordings and requests first: what folds into "và N việc khác" is then song lists, which that link leads to.
  tasks.push(...songListTasks)
  const countsLoaded = !skills.isPending && !submissions.isPending

  // The same next Mass as the running head: one whose hour has passed today is no longer next.
  const next = useNextProgram()
  const later = next ? upcoming.filter((program) => `${program.date}T${program.time}` > `${next.date}T${next.time}`) : []
  const waiting = tasks.length
  // The next Mass's open items (same query as its panel): "nothing waiting" is only said when none is left (P1, critique
  // 2026-12-15: the list said "đã xử lý hết" beside "Chưa mời", "Thiếu 1 Đàn piano", "Chưa có buổi tập").
  const nextPrep = usePreparationStatus(next?.id ?? '')
  const openSteps = next && nextPrep.data
    ? preparationSteps({ program: next, status: nextPrep.data, failed: false }).filter((step) => step.state !== 'done').length
    : 0
  // Only with the next Mass's items read (or no next Mass) is "nothing left" known.
  const allDone = openSteps === 0 && (!next || nextPrep.data !== undefined)

  return (
    <div className="director-dashboard-page">
      <PageHeader title="Tổng quan" breadcrumb={[{ title: 'Ca trưởng' }, { title: 'Tổng quan' }]} />
      <NoChoirNotice />
      <div className="dash-grid">
        <StaggerGroup as="div" className="dash-main" staggerMs={55}>
          <TodaySeason />
          <div className="dash-pair">
            <Section id="todo-heading" title="Cần bạn xử lý" extra={countsLoaded && waiting > 0 && <span className="hm-tab__count"><CountUp value={waiting} /></span>}>
              {programs.isPending && <SectionSkeleton rows={3} label="Đang tải việc cần xử lý" />}
              {programs.isError && waiting === 0 && (
                <ErrorState
                  headingLevel={3}
                  title="Không thể tải danh sách công việc"
                  error={programs.error}
                  hasData={false}
                  onRetry={() => programs.refetch()}
                  retrying={programs.isFetching}
                />
              )}
              {programs.data !== undefined && countsLoaded && waiting === 0 && !allDone && (
                <Typography.Paragraph role="status" style={{ padding: `${spacing.md}px ${spacing.lg}px`, margin: 0 }}>
                  Không có việc nào chờ duyệt hay chờ nghe.
                  {openSteps > 0 && ` Thánh lễ kế tiếp còn ${openSteps} mục chưa xong, xem khung bên phải.`}
                </Typography.Paragraph>
              )}
              {programs.data !== undefined && countsLoaded && waiting === 0 && allDone && (
                <Flex vertical align="center" gap={spacing.sm} role="status" style={{ padding: spacing.lg }}>
                  <AllDone width={140} />
                  <Typography.Text>Bạn đã xử lý hết. Không còn việc nào đang chờ.</Typography.Text>
                </Flex>
              )}
              {!programs.isPending && waiting > 0 && <TaskList tasks={tasks.slice(0, taskLimit)} overflow={Math.max(0, waiting - taskLimit)} />}
            </Section>
            <WeekRehearsals />
          </div>
          <Section
            id="upcoming-heading"
            title="Lễ sắp tới"
            extra={
              <Link to={paths.director.programs} className="hm-sheet-section__link">
                Tất cả lễ <Icon name="arrow-right" />
              </Link>
            }
          >
            {programs.isPending && <SectionSkeleton rows={2} label="Đang tải lễ sắp tới" />}
            {programs.isError && (
              <ErrorState headingLevel={3} title="Không thể tải lễ sắp tới" error={programs.error} hasData={false} onRetry={() => programs.refetch()} retrying={programs.isFetching} />
            )}
            {programs.data !== undefined && later.length === 0 && (
              <Typography.Paragraph className="hm-sheet-section__empty">
                {next ? 'Chưa có lễ nào sau Thánh lễ kế tiếp.' : 'Chưa có lễ sắp tới. Các Thánh lễ do Cha xứ công bố sẽ xuất hiện tại đây.'}
              </Typography.Paragraph>
            )}
            {later.length > 0 && <UpcomingStrip programs={later.slice(0, programLimit)} />}
          </Section>
          <Section id="practice-heading" title="Bài tập chờ nghe" extra={submissionCount > 5 && <Typography.Text style={muted}>5 trong {submissionCount} bản thu</Typography.Text>}>
            <PendingSubmissions submissions={submissions} />
          </Section>
        </StaggerGroup>
        <aside className="dash-aside" aria-label="Thánh lễ kế tiếp">
          {programs.isPending && <SectionSkeleton rows={5} label="Đang tải Thánh lễ kế tiếp" />}
          {programs.isError && !next && (
            <section className="hm-sheet-section">
              <ErrorState headingLevel={3} title="Không thể tải Thánh lễ kế tiếp" error={programs.error} hasData={false} onRetry={() => programs.refetch()} retrying={programs.isFetching} />
            </section>
          )}
          {next && <NextMassPanel program={next} reviewCount={submissions.data?.totalCount} />}
          {programs.data !== undefined && !next && (
            // Only the Parish Priest creates and publishes programs (LiturgicalEventsController.cs:38-39), so the
            // Director's way forward is to read the programs or prepare songs, never to create one.
            <section className="hm-sheet-section">
              <EmptyState
                title="Chưa có Thánh lễ nào được công bố sắp tới"
                description={`Khi Cha xứ công bố ${PROGRAM_NOUN.toLowerCase()}, Thánh lễ gần nhất và tình hình chuẩn bị sẽ hiện ở đây.`}
                action={
                  <Flex gap={spacing.sm} wrap justify="center">
                    <Button type="primary" href={paths.director.programs} onClick={(event) => { event.preventDefault(); navigate(paths.director.programs) }}>
                      Xem lịch lễ
                    </Button>
                    <Button href={paths.director.library} onClick={(event) => { event.preventDefault(); navigate(paths.director.library) }}>
                      Mở kho bài hát
                    </Button>
                  </Flex>
                }
              />
            </section>
          )}
        </aside>
      </div>
    </div>
  )
}
