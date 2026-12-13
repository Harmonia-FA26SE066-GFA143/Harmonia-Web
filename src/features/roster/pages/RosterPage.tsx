import { Alert, Button, Flex, Select } from 'antd'
import { useMemo, type ReactNode } from 'react'
import { generatePath, Link, useNavigate, useSearchParams } from 'react-router'
import { paths } from '@/app/router/paths'
import { formatProgramDate, PickedProgramFeedback, SongListStatusTag, usePickedProgram } from '@/features/liturgical-programs'
import { isPlanningDirector, LeadChoirNotice, NoChoirNotice, useEventChoirs } from '@/features/choirs'
import { useAllChoirMembers } from '@/features/members'
import { useParticipation } from '@/features/participation'
import { usePreparationProgress } from '@/features/practice'
import { useSongList } from '@/features/song-lists'
import { useLookup } from '@/features/system-categories'
import { vietnamNow, vietnamToday } from '@/lib/api/dates'
import { EmptyState, ErrorState, MissingPosition, PageHeader, SectionSkeleton, SELECT_POPUP_PROPS } from '@/shared/ui'
import { spacing } from '@/styles/tokens'
import { RosterPanel } from '../components/RosterPanel'

/**
 * Choir Director: staffing requirements and service roster of a program (FE-35–FE-40), as Harmonia-BE builds them
 * (see types.ts). Whole-service roles are staffed at any time; song positions wait for the approved song list
 * (ROSTER_SONG_LIST_NOT_APPROVED), which the page explains in their place.
 * `?programId=` selects the program (link from the program detail), a past one included; without it the next upcoming
 * program. A program the backend does not know is said so, never replaced by another one.
 * The backend lists only the programs served by the director's choirs (LiturgicalEventService, choir scope).
 */
export function RosterPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { programs, lookup, program, options: allPrograms, looking, missing } = usePickedProgram(searchParams.get('programId'))
  const programId = program?.id ?? ''
  const today = vietnamToday()
  // BE e86d351/5c02ca9: changes close when the Mass begins; finalizing and notifying stay open until the day ends.
  const isPast = Boolean(program && program.date < today)
  const started = Boolean(program && `${program.date}T${program.time.slice(0, 5)}` <= vietnamNow())
  const eventChoirs = useEventChoirs(programId || undefined)
  const isLead = eventChoirs.data ? isPlanningDirector(eventChoirs.data) : true
  const readOnly = isPast || program?.status === 'cancelled' || !isLead
  const songList = useSongList(programId, { enabled: Boolean(programId) })
  const approved = songList.data?.status === 'approved'
  // Whole-service roles are staffed before the song list is approved, so the answers are read for every program.
  const participation = useParticipation(programId || undefined)
  const skills = useLookup('skills')
  // Every page of active members: a parish with more than 100 must still find each one's skills (flow audit 4.1).
  // By event: since BE cdfd99d a Choir Director's list holds their own choirs only, `eventId` keeps every serving choir.
  const members = useAllChoirMembers(true, programId || undefined)
  // Only orders the candidates and says why: the page neither waits for it nor fails with it.
  const progress = usePreparationProgress(programId || undefined)
  // The backend counts the sessions of every serving choir for every member (EventPreparationService.cs:94), so with
  // several choirs a member would look absent from sessions that were never theirs: attendance is left out then.
  const comparableRehearsals = eventChoirs.data !== undefined && eventChoirs.data.length <= 1
  // Members who answered Confirmed or Unsure can be assigned (ServiceRosterRepository); skills from their profiles.
  const eligible = useMemo(() => {
    const progressOf = new Map((progress.data ?? []).map((row) => [row.memberId, row]))
    const skillsOf = new Map((members.data ?? []).map((member) => [member.id, member.skills]))
    const genderOf = new Map((members.data ?? []).map((member) => [member.id, member.gender]))
    return (participation.data ?? [])
      .filter((request) => request.response === 'confirmed' || request.response === 'unsure')
      .map(({ memberId, fullName, hasTimeConflict, response }) => {
        const row = progressOf.get(memberId)
        return {
          memberId,
          fullName,
          hasTimeConflict,
          skills: skillsOf.get(memberId) ?? [],
          gender: genderOf.get(memberId),
          unsure: response === 'unsure',
          rehearsals: row && comparableRehearsals ? { held: row.rehearsalsHeld, attended: row.rehearsalsAttended } : undefined,
          overduePractice: row?.assignmentsOverdue,
        }
      })
  }, [participation.data, members.data, progress.data, comparableRehearsals])

  const loading = songList.isPending || participation.isPending || skills.isPending || members.isPending
  const failed = [songList, participation, skills, members].find((query) => query.isError)
  const lastNotes = songList.data?.reviews.at(-1)?.notes
  const picker = (current: NonNullable<typeof program>) => (
    <>
      <Select
        {...SELECT_POPUP_PROPS}
        aria-label="Thánh lễ"
        showSearch
        optionFilterProp="label"
        value={current.id}
        onChange={(id: string) => setSearchParams({ programId: id })}
        options={allPrograms.map((item) => ({
          value: item.id,
          label: `${item.eventName} · ${formatProgramDate(item.date)}${item.date < today ? ' (đã qua)' : ''}`,
        }))}
        style={{ width: 360, maxWidth: '100%' }}
      />
      <SongListStatusTag status={current.songListStatus} />
      <Link to={generatePath(paths.director.programDetail, { programId: current.id })}>Xem lễ</Link>
    </>
  )
  const revise = songList.data?.status === 'needsRevision' || songList.data?.status === 'rejected'

  const head = (actions?: ReactNode, tags?: ReactNode) => (
    <PageHeader
      title="Phân công"
      breadcrumb={[{ title: 'Ca trưởng' }, { title: 'Phân công' }]}
      description="Bè đồng ca không cần phân công, chỉ cần xác nhận tham gia."
      tags={tags}
      extra={actions}
    />
  )
  const panelShown = Boolean(program) && !failed && !loading

  return (
    <>
      {!panelShown && head()}
      <PickedProgramFeedback
        programs={programs}
        lookup={lookup}
        looking={looking}
        missing={missing}
        onShowUpcoming={() => setSearchParams({})}
      />
      {programs.data !== undefined && !program && !searchParams.get('programId') && (
        <>
          <NoChoirNotice />
          <EmptyState title="Chưa có lễ" />
        </>
      )}
      {program && !panelShown && (
        <Flex vertical gap={spacing.lg}>
          <div className="ctb-filters">{picker(program)}</div>
          <LeadChoirNotice eventId={program.id} />
          {/* The backend refuses every roster change once the day has passed (LITURGICAL_EVENT_ALREADY_PASSED). */}
          {isPast && <Alert type="info" showIcon title="Lễ đã qua: không thay đổi phân công được nữa." />}
          {failed && (
            <ErrorState
              title="Không thể tải dữ liệu phân công"
              onRetry={() => [songList, participation, skills, members].forEach((query) => query.isError && query.refetch())}
            />
          )}
          {!failed && loading && <SectionSkeleton rows={8} label="Đang tải phân công" />}
        </Flex>
      )}
      {program && panelShown && (
            <RosterPanel
              head={head}
              picker={picker(program)}
              // A program change starts from that program's saved requirements.
              key={program.id}
              programId={program.id}
              approved={approved}
              readOnly={readOnly}
              editsClosed={started}
              songs={approved ? (songList.data?.items ?? []).map(({ id, songTitle, slotName }) => ({ id, title: songTitle, liturgicalPart: slotName })) : []}
              eligible={eligible}
              skills={(skills.data ?? []).map(({ id, name, categoryId, gender }) => ({ id, name, categoryId, gender }))}
              songListNotice={
                <EmptyState
                  icon={<MissingPosition />} title="Chưa có danh sách bài hát đã duyệt"
                  description={
                    songList.data?.status === 'needsRevision'
                      ? `Cha xứ yêu cầu chỉnh sửa danh sách bài hát${lastNotes ? `: “${lastNotes}”` : ''}. Vui lòng cập nhật và gửi duyệt lại trước khi phân công theo bài.`
                      : songList.data?.status === 'rejected'
                        ? `Danh sách bài hát đã bị từ chối${lastNotes ? `: “${lastNotes}”` : ''}. Vui lòng biên soạn lại danh sách trước khi phân công theo bài.`
                        : songList.data?.status === 'submitted'
                          ? 'Danh sách bài hát đang chờ Cha xứ phê duyệt. Phân công theo bài sẽ mở sau khi được duyệt.'
                          : 'Phân công theo bài được thực hiện sau khi danh sách bài hát được duyệt.'
                  }
                  action={
                    <Button
                      type={revise ? 'primary' : 'default'}
                      onClick={() => navigate(generatePath(paths.director.songListProposal, { programId: program.id }))}
                    >
                      {revise ? 'Cập nhật danh sách bài hát' : 'Mở danh sách bài hát'}
                    </Button>
                  }
                />
              }
            >
              <LeadChoirNotice eventId={program.id} />
              {/* LITURGICAL_EVENT_ALREADY_PASSED: changes close at the Mass, finalizing and notices at the end of its day. */}
              {isPast && <Alert type="info" showIcon title="Lễ đã qua: không thay đổi phân công được nữa." />}
              {!isPast && started && (
                <Alert
                  type="info"
                  showIcon
                  title="Thánh lễ đã bắt đầu: không sửa phân công được nữa."
                  description="Vẫn chốt phân công và gửi thông báo được tới hết ngày lễ."
                />
              )}
              {participation.data?.length === 0 && (
                <Alert
                  type="info"
                  showIcon
                  title="Chưa gửi yêu cầu xác nhận tham gia"
                  description={
                    <>
                      Chỉ phân công được ca viên trả lời Sẽ tham gia hoặc Chưa chắc.{' '}
                      <Link to={`${paths.director.participation}?programId=${program.id}`}>Gửi yêu cầu xác nhận</Link>
                    </>
                  }
                />
              )}
            </RosterPanel>
      )}
    </>
  )
}
