import type { Gender } from '@/shared/utils/personName'
import { Alert, App, Button, Flex, Segmented, Select, Tooltip, Typography } from 'antd'
import { useState, type CSSProperties, type ReactNode } from 'react'
import { formatDateTime } from '@/lib/api/dates'
import { CANCEL_LABEL, ErrorState, Icon, LeaveGuard, SectionSkeleton, SELECT_POPUP_PROPS, StatusTag, UNKNOWN_METRIC_LABEL, voicePartName } from '@/shared/ui'
import { colors, spacing, typography } from '@/styles/tokens'
import {
  useFinalizeRoster,
  useFinalizeWholeService,
  useReopenRoster,
  usePersonnelRequirements,
  useRoster,
  useSendRosterNotifications,
  useShortages,
  useSongRequirements,
  useSuggestRoster,
} from '../hooks/useRoster'
import { vocalSkillCategoryId } from '@/features/system-categories'
import { ApiError } from '@/lib/api/errors'
import { AnimatedSwap } from '@/shared/motion'
import { rosterErrorMessage } from '../rosterErrors'
import { rosterStatusLabels, type EligibleMember, type RosterAssignment } from '../types'
import { NotifyDrawer } from './NotifyDrawer'
import { StaffingCard, type RosterSong } from './StaffingCard'

export interface RosterPanelProps {
  programId: string
  /** The song list is approved: song positions open, and the whole roster can be finalized. */
  approved: boolean
  /** Songs of the approved list, in order; empty until it is approved. */
  songs: RosterSong[]
  /** Shown instead of the songs while the list is not approved. */
  songListNotice?: ReactNode
  eligible: EligibleMember[]
  skills: { id: string; name: string; categoryId?: string; gender?: Gender | null }[]
  /** The page head, given the roster actions and status tag. */
  head: (actions?: ReactNode, tags?: ReactNode) => ReactNode
  /** The Mass picker, first in the filter row. */
  picker: ReactNode
  /** Past day, cancelled program or non-lead director: nothing changes, not even finalizing or notifying. */
  readOnly?: boolean
  /** The Mass has begun: lines and requirements close (BE e86d351); finalizing and notifying stay open for the day. */
  editsClosed?: boolean
  /** Notices shown between the head and the roster. */
  children?: ReactNode
}

const statusColors = { draft: 'default', suggested: 'blue', finalized: 'green' } as const

/**
 * Each assigned member once, with where they serve, so the Director sees what each notice will say (audit C-8), and
 * whether every line of theirs was already announced (`notifiedAt`, BE 5c02ca9).
 */
const uniqueMembers = (lines: RosterAssignment[], songs: RosterSong[]) => {
  const titles = new Map(songs.map((song) => [song.id, song.title]))
  const byMember = new Map<string, { memberId: string; fullName: string; places: string[]; notified: boolean }>()
  for (const line of lines) {
    const entry = byMember.get(line.memberId) ?? { memberId: line.memberId, fullName: line.memberName, places: [], notified: true }
    entry.notified &&= Boolean(line.notifiedAt)
    const where = line.songListItemId ? titles.get(line.songListItemId) : 'cả Thánh lễ'
    entry.places.push(`${voicePartName(line.skillName)}${where ? ` · ${where}` : ''}`)
    byMember.set(line.memberId, entry)
  }
  return [...byMember.values()].map(({ places, ...member }) => ({ ...member, positions: [...new Set(places)].join('; ') }))
}

function formatFinalizeError(error: Error, lines: RosterAssignment[], songs: RosterSong[], fallback: string) {
  // B57: the line that is no longer valid comes as `details.assignmentId` (ErrorResponse.Details, RosterService.cs:182-183).
  const details = error instanceof ApiError ? (error.body as { details?: { assignmentId?: unknown } } | null)?.details : undefined
  const id = typeof details?.assignmentId === 'string' ? details.assignmentId : undefined
  const line = id ? lines.find((item) => item.id === id) : undefined
  const text = rosterErrorMessage(error, fallback)
  if (!line) return { content: text, duration: undefined }
  const song = line.songListItemId ? songs.find((item) => item.id === line.songListItemId)?.title : undefined
  // A whole-service line has no song; a song line whose song is no longer listed names the member and skill only.
  const place = line.songListItemId ? song : 'cả Thánh lễ'
  const where = [line.memberName, voicePartName(line.skillName), place].filter(Boolean).join(' · ')
  return { content: `${text} Vị trí cần sửa: ${where}.`, duration: 8 }
}

function resolveStaffingStatus(params: {
  reqsPending: boolean
  reqsError: boolean
  declaredCount: number
  linesLength: number
  shortCount: number
  songsWithoutReqs: number
}): { text: string; style?: CSSProperties } {
  const { reqsPending, reqsError, declaredCount, linesLength, shortCount, songsWithoutReqs } = params
  if (shortCount > 0) {
    return {
      text: `${shortCount} vị trí còn thiếu`,
      style: { color: 'var(--hm-area-attention-ink)', fontWeight: 600 },
    }
  }
  if (reqsPending) return { text: 'Đang kiểm tra yêu cầu…', style: { color: colors.textMuted } }
  if (reqsError) return { text: UNKNOWN_METRIC_LABEL, style: { color: colors.textMuted } }
  if (declaredCount === 0 && linesLength === 0) return { text: 'Chưa thêm vị trí cần phân công', style: { color: colors.textMuted } }
  // Choral singing needs no line (BE d1ca63e), so a song without positions is valid; say it rather than "all staffed".
  if (songsWithoutReqs > 0) return { text: `Đủ người ở các vị trí đã thêm · ${songsWithoutReqs} bài chưa thêm số người cần` }
  return { text: 'Đủ người cho mọi vị trí cần phân công' }
}

/**
 * The roster of one program (FE-35–FE-40), in Harmonia-BE's three tiers (BE d1ca63e): choral singing needs no line,
 * whole-service roles are staffed once (and may be finalized and announced early), song roles per song of the approved
 * list. Suggestion (FE-36), shortages computed by the backend (FE-37), manual lines (FE-38), finalization that locks
 * everything (FE-39) and the assignment notification (FE-40).
 */
export function RosterPanel({ programId, approved, songs, songListNotice, eligible, skills, head, picker, readOnly = false, editsClosed = false, children }: Readonly<RosterPanelProps>) {
  const { message, modal } = App.useApp()
  const roster = useRoster(programId)
  const shortages = useShortages(programId)
  const wholeService = usePersonnelRequirements(programId)
  // Same queries as each song's StaffingCard (shared cache): needed to tell "nothing declared" from "all staffed" (G4-10).
  const songRequirements = useSongRequirements(programId, approved ? songs.map((song) => song.id) : [])
  const suggest = useSuggestRoster(programId)
  const finalize = useFinalizeRoster(programId)
  const finalizeWholeService = useFinalizeWholeService(programId)
  const reopen = useReopenRoster(programId)
  const notify = useSendRosterNotifications(programId)
  const [notifying, setNotifying] = useState(false)
  // One scope at a time: the whole service, or one song of the approved list.
  const [songId, setSongId] = useState<string>()
  const [cardDirty, setCardDirty] = useState(false)

  const switchSong = (nextSongId: string | undefined) => {
    if (nextSongId === songId) return
    if (!cardDirty) {
      setSongId(nextSongId)
      return
    }
    modal.confirm({
      title: 'Bỏ thay đổi số người cần chưa lưu?',
      content: 'Số người cần bạn vừa chỉnh sửa sẽ mất nếu chuyển sang phần khác.',
      okText: 'Bỏ thay đổi',
      okButtonProps: { danger: true },
      cancelText: 'Ở lại',
      focusable: { autoFocusButton: 'cancel' },
      onOk: () => {
        setCardDirty(false)
        setSongId(nextSongId)
      },
    })
  }

  if (roster.isPending || shortages.isPending || roster.isError || shortages.isError) {
    return (
      <>
        {head()}
        <Flex vertical gap={spacing.lg}>
          <div className="ctb-filters">{picker}</div>
          {children}
          {roster.isPending || shortages.isPending ? (
            <SectionSkeleton rows={8} label="Đang tải phân công" />
          ) : (
            <ErrorState title="Không thể tải phân công" onRetry={() => [roster, shortages].forEach((query) => query.isError && query.refetch())} />
          )}
        </Flex>
      </>
    )
  }

  const current = roster.data
  const pickedSong = approved ? songs.find((song) => song.id === songId) : undefined
  const scope = pickedSong ? 'song' : 'service'
  const locked = current?.status === 'finalized'
  // Lines and requirements: open until the Mass begins, finalized or not (BE e86d351).
  const editLocked = readOnly || editsClosed
  const wholeServiceLocked = Boolean(current?.wholeServiceFinalizedAt)
  const lines = current?.assignments ?? []
  const wholeServiceLines = lines.filter((line) => line.songListItemId === null)
  const songLines = lines.filter((line) => line.songListItemId !== null)
  const knownSongIds = new Set(songs.map((song) => song.id))
  const unlinkedSongLines = approved ? songLines.filter((line) => line.songListItemId && !knownSongIds.has(line.songListItemId)) : []
  const defaultSongId =
    songs.find((song) => shortages.data.some((item) => item.songListItemId === song.id))?.id ??
    songs.find((song) => songLines.some((line) => line.songListItemId === song.id))?.id ??
    songs.find((_, index) => (songRequirements[index]?.data?.length ?? 0) > 0)?.id ??
    songs[0]?.id
  const assignmentSummary = (() => {
    if (lines.length === 0) return undefined
    if (wholeServiceLines.length > 0 && songLines.length > 0) {
      return `Đã xếp ${lines.length} lượt (${wholeServiceLines.length} cả lễ · ${songLines.length} theo bài)`
    }
    return `Đã xếp ${lines.length} lượt (${songLines.length > 0 ? 'theo bài' : 'cả lễ'})`
  })()
  const lineCounts = new Map<string, number>()
  for (const line of lines) lineCounts.set(line.memberId, (lineCounts.get(line.memberId) ?? 0) + 1)
  // BE 886a94d: voice parts are staffed per song. One kept for the whole Mass from before covers no song and stops the
  // suggestion and the finalization until it is taken off.
  const isVoicePart = (skillId: string) => skills.find((skill) => skill.id === skillId)?.categoryId === vocalSkillCategoryId
  const wholeServiceRoles = (wholeService.data ?? []).filter((row) => !isVoicePart(row.skillId))
  const misplacedVoiceLines = wholeServiceLines.filter((line) => isVoicePart(line.skillId))
  const misplacedVoiceParts = wholeServiceRoles.length < (wholeService.data?.length ?? 0) || misplacedVoiceLines.length > 0
  const wholeServiceCounts = new Map(wholeServiceRoles.map((row) => [row.skillId, row.requiredCount]))
  // Before the full finalization only the whole-service lines may be announced.
  const announceable = uniqueMembers(locked ? lines : wholeServiceLines, songs)
  const unnotified = announceable.filter((member) => !member.notified)
  const failed = (fallback: string) => (error: Error) => message.error(rosterErrorMessage(error, fallback))
  // The backend stops at the first line that is no longer valid and names it (B57). Say who and where.
  const finalizeFailed = (fallback: string) => (error: Error) => {
    const formatted = formatFinalizeError(error, lines, songs, fallback)
    if (formatted.duration) message.error({ duration: formatted.duration, content: formatted.content })
    else message.error(formatted.content)
  }

  const runSuggestion = () =>
    suggest.mutate(undefined, {
      onSuccess: () => message.success('Đã gợi ý phân công.'),
      onError: finalizeFailed('Không thể gợi ý phân công. Vui lòng thử lại.'),
    })
  const handleSuggest = () =>
    lines.some((line) => line.source === 'suggested')
      ? modal.confirm({
          title: 'Gợi ý lại phân công?',
          content: 'Các dòng gợi ý trước sẽ được thay bằng gợi ý mới; các dòng bạn tự thêm và các dòng nhạc công đã chốt được giữ nguyên.',
          okText: 'Gợi ý lại',
          cancelText: CANCEL_LABEL,
          onOk: runSuggestion,
        })
      : runSuggestion()

  const handleFinalize = () => {
    if (!current) return
    const short = shortages.data.length
    const shortNote = short ? `Còn ${short} vị trí thiếu người. ` : ''
    // Finalizing announces only the lines not told yet (BE 5c02ca9, RosterService.cs:192).
    const people = uniqueMembers(lines, songs).filter((member) => !member.notified).length
    modal.confirm({
      title: 'Chốt phân công và gửi thông báo?',
      content: `${shortNote}Sau khi chốt vẫn sửa được phân công tới trước giờ lễ. ${
        people ? `Hệ thống gửi thông báo phân công ngay cho ${people} ca viên chưa được báo (người đã được báo trước đó không nhận lại).` : ''
      }`,
      okText: 'Chốt và gửi thông báo',
      cancelText: CANCEL_LABEL,
      onOk: () =>
        finalize
          .mutateAsync(current.id)
          .then(
            // BE 5c02ca9 (O4): finalizing announces every line not told yet itself (RosterService.cs:192). A notice that
            // could not go out shows as "chưa được báo" below, with the send button.
            () => message.success(people ? 'Đã chốt phân công và gửi thông báo cho ca viên.' : 'Đã chốt phân công.'),
            finalizeFailed('Không thể chốt phân công. Vui lòng thử lại.'),
          ),
    })
  }

  const handleFinalizeWholeService = () => {
    if (!current) return
    const short = shortages.data.filter((item) => item.songListItemId === null).length
    modal.confirm({
      title: 'Chốt nhạc công?',
      content: `${short ? `Cả Thánh lễ còn ${short} vị trí thiếu người. ` : ''}Sau khi chốt, bạn gửi được thông báo cho nhạc công ngay, trước khi danh sách bài được duyệt. Vị trí cho cả Thánh lễ vẫn sửa được tới trước giờ lễ; gợi ý lại không đổi các vị trí đã chốt.`,
      okText: 'Chốt nhạc công',
      cancelText: CANCEL_LABEL,
      onOk: () =>
        finalizeWholeService
          .mutateAsync(current.id)
          .then(() => message.success('Đã chốt nhạc công.'))
          .catch(finalizeFailed('Không thể chốt nhạc công. Vui lòng thử lại.')),
    })
  }

  const handleReopen = () => {
    if (!current) return
    modal.confirm({
      title: 'Mở lại phân công?',
      content:
        'Phân công trở về bản nháp để bạn sửa số người cần và người phục vụ. Ca viên đã được thông báo sẽ nhận thông báo phân công đang được điều chỉnh; khi chốt lại, chỉ ca viên mới được xếp nhận thông báo.',
      okText: 'Mở lại',
      cancelText: CANCEL_LABEL,
      focusable: { autoFocusButton: 'cancel' },
      onOk: () =>
        reopen
          .mutateAsync(current.id)
          .then(() => message.success('Đã mở lại phân công.'))
          .catch(failed('Không thể mở lại phân công. Vui lòng thử lại.')),
    })
  }

  const handleNotify = (memberIds: string[]) => {
    if (!current) return
    notify.mutate(
      { rosterId: current.id, memberIds },
      {
        onSuccess: () => {
          message.success(`Đã gửi thông báo phân công cho ${memberIds.length} ca viên.`)
          setNotifying(false)
        },
        onError: failed('Không thể gửi thông báo. Vui lòng thử lại.'),
      },
    )
  }

  const reqsPending = wholeService.isPending || songRequirements.some((query) => query.isPending)
  const reqsError = wholeService.isError || songRequirements.some((query) => query.isError)
  const declaredCount = (wholeService.data?.length ?? 0) + songRequirements.reduce((sum, query) => sum + (query.data?.length ?? 0), 0)
  // Never claim "all staffed" while requirements load, failed, or none were declared (G4-10, R2.6).
  const { text: staffingStatus, style: staffingStatusStyle } = resolveStaffingStatus({
    reqsPending,
    reqsError,
    declaredCount,
    linesLength: lines.length,
    shortCount: shortages.data.length,
    songsWithoutReqs: songRequirements.filter((query) => query.data?.length === 0).length,
  })

  const hasSuggestion = lines.some((line) => line.source === 'suggested')
  const statusTag = current ? (
    <StatusTag color={statusColors[current.status]} style={{ marginInlineEnd: 0 }}>
      {rosterStatusLabels[current.status]}
    </StatusTag>
  ) : (
    <StatusTag mark="draft" style={{ marginInlineEnd: 0 }}>
      Chưa có phân công
    </StatusTag>
  )
  const actions = (
    <>
      <Button icon={<Icon name="liturgy-tip" />} onClick={handleSuggest} disabled={editLocked || locked} loading={suggest.isPending}>
        {hasSuggestion ? 'Gợi ý lại' : 'Gợi ý phân công'}
      </Button>
      {wholeServiceRoles.length > 0 && (
        <Button
          icon={<Icon name="practice" />}
          onClick={handleFinalizeWholeService}
          disabled={!current || readOnly || locked || wholeServiceLocked || wholeServiceLines.length === 0}
        >
          Chốt nhạc công
        </Button>
      )}
      <Tooltip
        title={locked || wholeServiceLocked ? undefined : 'Chốt phân công (hoặc chốt nhạc công) trước khi gửi thông báo.'}
        trigger={['hover', 'focus']}
      >
        <Button
          icon={<Icon name="notification" />}
          onClick={() => setNotifying(true)}
          disabled={readOnly || !(locked || wholeServiceLocked) || announceable.length === 0}
        >
          Gửi thông báo phân công
        </Button>
      </Tooltip>
      {(locked || wholeServiceLocked) && !editLocked && (
        <Button icon={<Icon name="edit" />} onClick={handleReopen} loading={reopen.isPending}>
          Mở lại phân công
        </Button>
      )}
      <Tooltip
        title={approved ? undefined : 'Chốt phân công được sau khi danh sách bài hát được duyệt.'}
        trigger={['hover', 'focus']}
      >
        <Button type="primary" icon={<Icon name="lock" />} onClick={handleFinalize} disabled={!current || readOnly || locked || !approved}>
          Chốt phân công
        </Button>
      </Tooltip>
    </>
  )

  return (
    <>
    {/* Another program chosen above or another page: the unsaved staffing is asked about first (form-input audit B1). */}
    <LeaveGuard when={cardDirty} title="Bỏ thay đổi số người cần chưa lưu?" includeSearch>
      Số người cần bạn vừa chỉnh sửa sẽ mất nếu rời khỏi lễ này.
    </LeaveGuard>
    {head(actions, statusTag)}
    <Flex vertical gap={spacing.lg}>
      <div className="ctb-filters">
        {picker}
        <Segmented
          aria-label="Phạm vi phân công"
          value={scope}
          onChange={(value) => switchSong(value === 'service' ? undefined : (songId ?? defaultSongId))}
          options={[
            { label: 'Cả Thánh lễ', value: 'service' },
            { label: 'Theo bài hát', value: 'song', disabled: !approved || songs.length === 0 },
          ]}
        />
        {scope === 'song' && (
          <Select
            {...SELECT_POPUP_PROPS}
            aria-label="Bài hát"
            value={songId}
            onChange={switchSong}
            options={songs.map((song, index) => {
              const short = shortages.data.filter((item) => item.songListItemId === song.id).length
              const assigned = songLines.filter((line) => line.songListItemId === song.id).length
              // songRequirements follows `songs` (approved, as here). No positions is valid (choral singing needs none).
              const none = assigned === 0 && songRequirements[index]?.data?.length === 0 && 'chưa có vị trí'
              return {
                value: song.id,
                label: [song.liturgicalPart, song.title, short && `thiếu ${short}`, assigned > 0 && `${assigned} lượt`, none].filter(Boolean).join(' · '),
              }
            })}
            style={{ minWidth: 360 }}
          />
        )}
        <Flex align="center" gap={spacing.sm} wrap className="ctb-filters__end">
          {assignmentSummary && (
            <Typography.Text style={{ color: colors.textPrimary, fontSize: typography.metadata.fontSize, fontWeight: 500 }}>
              {assignmentSummary}
            </Typography.Text>
          )}
          {assignmentSummary && <span aria-hidden>·</span>}
          <span style={staffingStatusStyle}>{staffingStatus}</span>
        </Flex>
      </div>
      {shortages.data.length > 0 && (
        <Flex wrap align="center" gap={spacing.xs} role="region" aria-label="Các vị trí còn thiếu">
          <Typography.Text style={{ color: 'var(--hm-area-attention-ink)', fontSize: typography.metadata.fontSize, fontWeight: 600 }}>
            Đi nhanh tới vị trí thiếu:
          </Typography.Text>
          {shortages.data.map((shortage) => {
            const targetSong = shortage.songListItemId ? songs.find((s) => s.id === shortage.songListItemId) : undefined
            const canJump = shortage.songListItemId === null || Boolean(targetSong)
            const missing = shortage.requiredCount - shortage.assignedCount
            const active = shortage.songListItemId === null ? scope === 'service' : pickedSong?.id === shortage.songListItemId
            return (
              <Button
                key={`${shortage.songListItemId ?? 'service'}:${shortage.skillId}`}
                size="small"
                type={active ? 'primary' : 'default'}
                ghost={active}
                disabled={!canJump}
                onClick={() => switchSong(shortage.songListItemId ?? undefined)}
              >
                {shortage.songListItemId === null ? 'Cả Thánh lễ' : (shortage.songTitle ?? targetSong?.title ?? 'Bài hát')} · {voicePartName(shortage.skillName)} (-{missing})
              </Button>
            )
          })}
        </Flex>
      )}
      {children}
      {misplacedVoiceParts && !editLocked && (
        <Alert
          type="warning"
          showIcon
          title="Bè hát nay xếp theo từng bài, không giữ cho cả Thánh lễ."
          description={`Ở phần Cả Thánh lễ, hãy gỡ ca viên khỏi bè hát, bỏ yêu cầu đó rồi lưu; sau đó khai bè ở từng bài.${
            misplacedVoiceLines.length > 0 ? ' Chưa gỡ ca viên thì chưa chốt phân công được.' : ''
          }`}
        />
      )}
      {locked && (
        <Alert
          type="success"
          showIcon
          title="Phân công đã chốt."
          description={
            editLocked
              ? undefined
              : 'Vẫn thêm, thay, gỡ ca viên và sửa số người cần được tới trước giờ lễ. Ca viên được xếp sau khi chốt cần được gửi thông báo.'
          }
        />
      )}
      {(locked || wholeServiceLocked) && !readOnly && unnotified.length > 0 && (
        <Alert
          type="warning"
          showIcon
          title={`${unnotified.length} ca viên chưa được báo vị trí phục vụ.`}
          action={
            <Button size="small" onClick={() => setNotifying(true)}>
              Gửi thông báo
            </Button>
          }
        />
      )}
      {!locked && wholeServiceLocked && current?.wholeServiceFinalizedAt && (
        <Alert
          type="info"
          showIcon
          title={`Đã chốt nhạc công lúc ${formatDateTime(current.wholeServiceFinalizedAt)}.`}
          description="Gửi thông báo được cho nhạc công ngay. Vị trí cho cả Thánh lễ và phần theo bài vẫn sửa được tới trước giờ lễ."
        />
      )}
      <AnimatedSwap swapKey={`${scope}:${pickedSong?.id ?? 'service'}`} direction="up">
        {scope === 'service' ? (
          <StaffingCard
            programId={programId}
            assignments={wholeServiceLines}
            otherLines={songLines}
            allAssignments={lines}
            songs={songs}
            shortages={shortages.data.filter((item) => item.songListItemId === null)}
            eligible={eligible}
            lineCounts={lineCounts}
            skills={skills}
            locked={editLocked}
            onDirtyChange={setCardDirty}
          />
        ) : (
          pickedSong && (
            <StaffingCard
              key={pickedSong.id}
              programId={programId}
              song={pickedSong}
              assignments={songLines.filter((line) => line.songListItemId === pickedSong.id)}
              otherLines={wholeServiceLines}
              allAssignments={lines}
              songs={songs}
              shortages={shortages.data.filter((item) => item.songListItemId === pickedSong.id)}
              wholeServiceCounts={wholeServiceCounts}
              eligible={eligible}
              lineCounts={lineCounts}
              skills={skills}
              locked={editLocked}
              onDirtyChange={setCardDirty}
            />
          )
        )}
      </AnimatedSwap>
      {unlinkedSongLines.length > 0 && (
        <Alert
          type="warning"
          showIcon
          title={`Có ${unlinkedSongLines.length} lượt phân công không còn gắn với bài hát nào trong danh sách đã duyệt.`}
          description={unlinkedSongLines.map((line) => `${line.memberName} (${voicePartName(line.skillName)})`).join(', ')}
        />
      )}
      {!approved && songListNotice}
      <NotifyDrawer
        open={notifying}
        members={announceable}
        sending={notify.isPending}
        onSend={handleNotify}
        onCancel={() => setNotifying(false)}
      />
    </Flex>
    </>
  )
}
