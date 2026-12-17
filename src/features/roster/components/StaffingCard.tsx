import type { Gender } from '@/shared/utils/personName'
import { App, Button, Card, Dropdown, Flex, Input, InputNumber, Select, Tag, Typography, type InputRef, type TableColumnsType } from 'antd'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  ACTIONS_COLUMN_TITLE,
  CANCEL_LABEL,
  CardTitle,
  ErrorState,
  Form,
  FormDrawer,
  Icon,
  SaveButton,
  SectionSkeleton,
  SELECT_POPUP_PROPS,
  StatusTag,
  useJustSaved,
  voicePartName,
} from '@/shared/ui'
import { colors, component, radius, spacing, typography } from '@/styles/tokens'
import {
  useAddAssignment,
  usePersonnelRequirements,
  useRemoveAssignment,
  useReplaceAssignment,
  useSavePersonnelRequirements,
  useUpdateAssignmentNote,
} from '../hooks/useRoster'
import { instrumentSkillCategoryId, vocalSkillCategoryId } from '@/features/system-categories'
import { rosterErrorMessage } from '../rosterErrors'
import {
  maxRequiredCount,
  type EligibleMember,
  type PersonnelRequirement,
  type RosterAssignment,
  type RosterShortage,
} from '../types'

/** A song of the approved list; `id` is the song list item id the backend keys requirements and lines by. */
export interface RosterSong {
  id: string
  title: string
  liturgicalPart?: string
}

export interface StaffingCardProps {
  programId: string
  /** A song of the approved list; absent for the whole service (organ, conductor…), staffed once for every song. */
  song?: RosterSong
  /** Active lines of this song, or of the whole service. */
  assignments: RosterAssignment[]
  /**
   * Active lines of the other tier. A whole-service line overlaps every song (BE 075a8e0, RosterAssignmentPolicy.cs):
   * the same skill there is ROSTER_ASSIGNMENT_DUPLICATE, another voice part or instrument a VOCAL / INSTRUMENT conflict.
   */
  otherLines: RosterAssignment[]
  /** All active lines in this Mass, used to list where a member already serves before confirming another assignment. */
  allAssignments: RosterAssignment[]
  /** Approved songs of this Mass, used to name song assignments in confirmation dialogs. */
  songs: RosterSong[]
  /** Shortages of this song or of the whole service, computed by the backend. */
  shortages: RosterShortage[]
  eligible: EligibleMember[]
  /** Each member's load in the whole Mass: one per song line, one per approved song for a whole-service line. */
  lineCounts: Map<string, number>
  skills: { id: string; name: string; categoryId?: string; gender?: Gender | null }[]
  /** Changes are closed (the Mass has begun, or the program is past, cancelled or another choir's): read-only. */
  locked: boolean
  /** Reports whether requirement edits have unsaved changes. */
  onDirtyChange?: (dirty: boolean) => void
}

const muted = { color: colors.textMuted }

/** One member in a position's list: `title` is the name (what typing searches), `label` adds the reasons. */
interface Candidate {
  value: string
  title: string
  label: string
  reasons: string
  disabled: boolean
}

const renderCandidate = ({ data }: { data: Candidate }) => (
  <Flex vertical>
    <span style={{ whiteSpace: 'normal' }}>{data.title}</span>
    {data.reasons && (
      <Typography.Text style={{ ...muted, fontSize: typography.metadata.fontSize, whiteSpace: 'normal' }}>{data.reasons}</Typography.Text>
    )}
  </Flex>
)

function describeSong(song: RosterSong): string {
  return song.liturgicalPart ? `${song.liturgicalPart} — “${song.title}”` : `“${song.title}”`
}

function describeAssignment(line: RosterAssignment, songs: RosterSong[]): string {
  const matched = line.songListItemId ? songs.find((item) => item.id === line.songListItemId) : undefined
  const where = line.songListItemId === null
    ? 'Cả Thánh lễ'
    : matched
      ? describeSong(matched)
      : line.songTitle
        ? `“${line.songTitle}”`
        : 'Bài hát khác'
  const roleNote = line.note ? ` (${line.note})` : ''
  return `${voicePartName(line.skillName)} · ${where}${roleNote}`
}

/**
 * Personnel requirements of one song (FE-35), or the whole-service roles (BE d1ca63e), with the members on each
 * position (FE-38). Requirements are edited as a set and saved together (PUT replaces them); lines are added,
 * replaced, noted and removed one at a time. A position takes members only once its requirement is saved
 * (PERSONNEL_REQUIREMENT_NOT_FOUND otherwise).
 */
export function StaffingCard({
  programId,
  song,
  assignments,
  otherLines,
  allAssignments,
  songs,
  shortages,
  eligible,
  lineCounts,
  skills,
  locked,
  onDirtyChange,
}: Readonly<StaffingCardProps>) {
  const { message, modal } = App.useApp()
  const requirements = usePersonnelRequirements(programId, song?.id)
  const save = useSavePersonnelRequirements(programId, song?.id)
  const add = useAddAssignment(programId)
  const replace = useReplaceAssignment(programId)
  const remove = useRemoveAssignment(programId)
  const updateNote = useUpdateAssignmentNote(programId)
  const [draft, setDraft] = useState<PersonnelRequirement[]>()
  const [justSaved, markSaved] = useJustSaved()
  const [newSkillId, setNewSkillId] = useState<string>()
  const [replacing, setReplacing] = useState<RosterAssignment>()
  // Member buttons by skill and member, so focus can return to the person now holding the position.
  const chips = useRef(new Map<string, HTMLElement>())
  const [noting, setNoting] = useState<RosterAssignment>()
  const [note, setNote] = useState('')
  const noteInputRef = useRef<InputRef>(null)

  const place = song ? `“${song.title}”` : 'cả Thánh lễ'
  // BE e86d351: a finalized roster (whole or whole-service only) is still edited until the Mass begins.
  const editable = !locked
  const saved = requirements.data ?? []
  const rows = draft ?? saved
  const orphanLines = requirements.isSuccess
    ? assignments.filter((line) => !rows.some((row) => row.skillId === line.skillId))
    : []
  const dirty = draft !== undefined && JSON.stringify(draft) !== JSON.stringify(saved)
  useEffect(() => {
    onDirtyChange?.(dirty)
    return () => onDirtyChange?.(false)
  }, [dirty, onDirtyChange])
  // BE 075a8e0: voice parts and instruments both go per song or for the whole service.
  const categoryOf = (skillId: string) => skills.find((skill) => skill.id === skillId)?.categoryId
  /** Singing and playing are the musical roles: one of each kind per member where two lines overlap. */
  const kindOf = (skillId: string) =>
    ({ [vocalSkillCategoryId]: 'vocal', [instrumentSkillCategoryId]: 'instrument' } as const)[categoryOf(skillId) ?? '']
  const freeSkills = skills.filter((skill) => !rows.some((row) => row.skillId === skill.id))
  const change = (next: PersonnelRequirement[]) => setDraft(next)
  const failed = (fallback: string) => (error: Error) => message.error(rosterErrorMessage(error, fallback))

  const linesOf = (skillId: string) => assignments.filter((line) => line.skillId === skillId)
  const linesHeld = (member: EligibleMember) => lineCounts.get(member.memberId) ?? 0
  const reasonsFor = (member: EligibleMember) =>
    [
      member.unsure && 'Chưa chắc',
      linesHeld(member) ? `Đang giữ ${linesHeld(member)} lượt bài` : 'Chưa giữ vị trí nào',
      member.rehearsals && member.rehearsals.held > 0 && `Đi tập ${member.rehearsals.attended}/${member.rehearsals.held}`,
      member.overduePractice && `${member.overduePractice} bài luyện quá hạn`,
    ]
      .filter(Boolean)
      .join(' · ')
  /**
   * The share, as members of other choirs or who joined later have other sessions to come to (BE 886a94d, B98). No session
   * held yet, or no figures, is no absence: such a member ranks with full attendance, not below one who came to 1 of 3.
   */
  const attendance = ({ rehearsals }: EligibleMember) => (rehearsals?.held ? rehearsals.attended / rehearsals.held : 1)
  /** Best fit first; each criterion only breaks the ties of the ones before it, then the list keeps its order. */
  const byFit = (skillId: string) => (a: EligibleMember, b: EligibleMember) =>
    Number(b.skillIds.includes(skillId)) - Number(a.skillIds.includes(skillId)) ||
    Number(a.unsure ?? false) - Number(b.unsure ?? false) ||
    linesHeld(a) - linesHeld(b) ||
    attendance(b) - attendance(a) ||
    (a.overduePractice ?? 0) - (b.overduePractice ?? 0)
  // Members who answered Confirmed or Unsure, not on this position yet, best fit first (owner 2026-12-13). Since BE
  // 08e9a40 a member without it may be picked too, marked so (hasApprovedSkill = false on the line). Those holding it
  // in the other tier are listed last and disabled, so the Director sees why they cannot be picked.
  // A voice part with a gender lists members of that gender only (owner 2026-12-17); the backend refuses the others
  // (MEMBER_SKILL_GENDER_MISMATCH / _REQUIRED, RosterService.cs:599-600).
  const candidates = (row: Pick<PersonnelRequirement, 'skillId' | 'skillName'>): Candidate[] => {
    const skillGender = skills.find((skill) => skill.id === row.skillId)?.gender
    return eligible
      // On a song, members already named above for the whole service are not offered again.
      .filter((member) => ![...linesOf(row.skillId), ...wholeServiceLinesOf(row.skillId)].some((line) => line.memberId === member.memberId))
      .filter((member) => !skillGender || member.gender === skillGender)
      .toSorted(byFit(row.skillId))
      .map((member) => {
        const elsewhere = otherLines.some((line) => line.skillId === row.skillId && line.memberId === member.memberId)
        // Lines of this card and of the other tier all overlap this position (BE 075a8e0, RosterAssignmentPolicy.Conflict).
        const kind = kindOf(row.skillId)
        const overlapping = [...assignments, ...otherLines].filter((line) => line.memberId === member.memberId && line.skillId !== row.skillId)
        const otherPart = kind && overlapping.some((line) => kindOf(line.skillId) === kind)
        // Singing while playing may be picked by hand; the backend then marks both lines (hasRoleConflict).
        const bothRoles = kind && overlapping.some((line) => kindOf(line.skillId) && kindOf(line.skillId) !== kind)
        let why: string | undefined
        if (member.hasTimeConflict) why = 'trùng giờ lễ khác'
        else if (elsewhere) why = 'đang giữ ở bài hát, cần gỡ trước'
        else if (otherPart) why = kind === 'vocal' ? 'đã hát bè khác cùng lúc' : 'đã chơi nhạc cụ khác cùng lúc'
        const unskilled = `${member.skillIds.includes(row.skillId) ? '' : ' · chưa duyệt kỹ năng này'}${bothRoles ? ' · sẽ vừa đàn vừa hát' : ''}`
        const title = why ? `${member.fullName} (${why})` : `${member.fullName}${unskilled}`
        const reasons = why ? '' : reasonsFor(member)
        return { value: member.memberId, title, label: reasons ? `${title} · ${reasons}` : title, reasons, disabled: Boolean(why) }
      })
      .toSorted((a, b) => Number(a.disabled) - Number(b.disabled))
  }

  const handleSave = () =>
    save.mutate(rows, {
      onSuccess: () => {
        setDraft(undefined)
        markSaved()
        message.success(song ? `Đã lưu số người cần của “${song.title}”.` : 'Đã lưu vị trí cho cả Thánh lễ.')
      },
      onError: failed('Không thể lưu số người cần. Vui lòng thử lại.'),
    })

  const handleRemove = (line: RosterAssignment) =>
    modal.confirm({
      title: `Gỡ ${line.memberName} khỏi ${line.skillName}?`,
      // BE e86d351: a member already told about the line is told it changed ("Thay đổi phân công phục vụ").
      content: `${line.memberName} sẽ không còn phục vụ ${line.skillName} cho ${place}.${line.notifiedAt ? ' Ca viên này đã được báo vị trí, nên sẽ nhận thông báo thay đổi.' : ''}`,
      okText: 'Gỡ khỏi vị trí',
      okButtonProps: { danger: true },
      cancelText: CANCEL_LABEL,
      // Enter on a destructive dialog must not run it.
      focusable: { autoFocusButton: 'cancel' },
      onOk: () =>
        remove
          .mutateAsync(line.id)
          .then(() => message.success(`Đã gỡ ${line.memberName}.`))
          .catch(failed('Không thể gỡ ca viên. Vui lòng thử lại.')),
    })

  const chipKey = (skillId: string, memberId: string) => `${skillId}:${memberId}`
  /** Ends the in-place replacement; with `focusMemberId` the keyboard focus goes back to that member's button. */
  const endReplace = (skillId: string, focusMemberId?: string) => {
    setReplacing(undefined)
    if (focusMemberId) requestAnimationFrame(() => chips.current.get(chipKey(skillId, focusMemberId))?.focus())
  }

  const targetLabel = (skillName: string) => `${voicePartName(skillName)} (${song ? describeSong(song) : 'Cả Thánh lễ'})`

  const confirmExistingAssignments = (params: {
    memberName: string
    existing: RosterAssignment[]
    summary: ReactNode
    okText: string
    onConfirm: () => Promise<void>
    onCancel?: () => void
  }) => {
    modal.confirm({
      title: 'Xác nhận thay đổi phân công?',
      content: (
        <Flex vertical gap={spacing.xs}>
          <Typography.Text>
            <Typography.Text strong>{params.memberName}</Typography.Text> hiện đã được phân công cho:
          </Typography.Text>
          <ul style={{ margin: 0, paddingInlineStart: 20 }}>
            {params.existing.map((item) => (
              <li key={item.id}>{describeAssignment(item, songs)}</li>
            ))}
          </ul>
          <Typography.Text style={muted}>{params.summary}</Typography.Text>
        </Flex>
      ),
      okText: params.okText,
      cancelText: CANCEL_LABEL,
      focusable: { autoFocusButton: 'cancel' },
      onOk: params.onConfirm,
      onCancel: params.onCancel,
    })
  }

  const handleAdd = (row: Pick<PersonnelRequirement, 'skillId' | 'skillName'>, memberId: string) => {
    if (add.isPending) return
    const executeAdd = () =>
      add
        .mutateAsync({ songListItemId: song?.id, skillId: row.skillId, memberId })
        .catch((error: Error) => {
          failed('Không thể phân công ca viên. Vui lòng thử lại.')(error)
        })
    const existing = allAssignments.filter((item) => item.memberId === memberId)
    if (existing.length === 0) {
      void executeAdd()
      return
    }
    const memberName = eligible.find((member) => member.memberId === memberId)?.fullName ?? existing[0].memberName
    confirmExistingAssignments({
      memberName,
      existing,
      summary: (
        <>
          Nếu xác nhận, ca viên sẽ được phân công thêm vào <Typography.Text strong>{targetLabel(row.skillName)}</Typography.Text> và vẫn giữ các phần đã phân công trên.
        </>
      ),
      okText: 'Xác nhận phân công',
      onConfirm: executeAdd,
    })
  }

  const handleReplace = (line: RosterAssignment, memberId: string) => {
    if (replace.isPending) return
    const executeReplace = () =>
      replace
        .mutateAsync({ assignmentId: line.id, memberId })
        .then(() => {
          const kept = line.note ? `; ca viên mới giữ ghi chú vị trí “${line.note}”` : ''
          // BE e86d351: the member who lost a line they were told about is told it changed; the new one still needs a notice.
          message.success(`Đã thay ca viên${kept}.${line.notifiedAt ? ` ${line.memberName} sẽ nhận thông báo thay đổi; nhớ gửi thông báo cho ca viên mới.` : ''}`)
          endReplace(line.skillId, memberId)
        })
        .catch((error: Error) => {
          failed('Không thể thay ca viên. Vui lòng thử lại.')(error)
          endReplace(line.skillId, line.memberId)
        })
    const existing = allAssignments.filter((item) => item.memberId === memberId && item.id !== line.id)
    if (existing.length === 0) {
      void executeReplace()
      return
    }
    setReplacing(undefined)
    const memberName = eligible.find((member) => member.memberId === memberId)?.fullName ?? existing[0].memberName
    confirmExistingAssignments({
      memberName,
      existing,
      summary: (
        <>
          Nếu xác nhận, <Typography.Text strong>{memberName}</Typography.Text> sẽ thay <Typography.Text strong>{line.memberName}</Typography.Text> ở{' '}
          <Typography.Text strong>{targetLabel(line.skillName)}</Typography.Text> và vẫn giữ các phần đã phân công trên.
        </>
      ),
      okText: 'Xác nhận thay',
      onConfirm: executeReplace,
      onCancel: () => endReplace(line.skillId, line.memberId),
    })
  }

  const handleNote = () => {
    if (!noting || updateNote.isPending) return
    updateNote.mutate(
      { assignmentId: noting.id, note },
      {
        onSuccess: () => {
          message.success(note.trim() ? 'Đã lưu ghi chú vị trí.' : 'Đã xoá ghi chú vị trí.')
          setNoting(undefined)
        },
        onError: failed('Không thể lưu ghi chú. Vui lòng thử lại.'),
      },
    )
  }

  // Song cards: the members staffed for the whole service serve this song too (owner 2026-12-17: show them by name).
  // As the backend counts them (RosterService.CountedAssignments): a member's overlapping lines once, in skill-name
  // order, so a second voice part or instrument kept from before the rule does not fill this song.
  const countedWholeService = (() => {
    const kept: RosterAssignment[] = []
    for (const line of otherLines.toSorted((a, b) => (a.skillName < b.skillName ? -1 : a.skillName > b.skillName ? 1 : 0))) {
      const overlaps = kept.some(
        (other) => other.memberId === line.memberId && (other.skillId === line.skillId || (kindOf(other.skillId) !== undefined && kindOf(other.skillId) === kindOf(line.skillId))),
      )
      if (!overlaps) kept.push(line)
    }
    return kept
  })()
  const wholeServiceLinesOf = (skillId: string) => (song ? countedWholeService.filter((line) => line.skillId === skillId) : [])
  const coveredByWholeService = (row: PersonnelRequirement) => wholeServiceLinesOf(row.skillId).length
  const excessOf = (row: PersonnelRequirement) => {
    const assigned = linesOf(row.skillId).length
    if (assigned === 0) return 0
    return Math.max(0, assigned + coveredByWholeService(row) - row.requiredCount)
  }

  const columns: TableColumnsType<PersonnelRequirement> = [
    {
      key: 'skill',
      title: 'Kỹ năng',
      width: 150,
      render: (_, row) => {
        const assigned = linesOf(row.skillId).length + coveredByWholeService(row)
        const isShort = assigned < row.requiredCount
        const over = excessOf(row)
        const countClass = `hm-roster-count${isShort ? ' is-short' : over > 0 ? ' is-over' : ''}`
        return (
          <Flex vertical>
            <Flex align="baseline" justify="space-between" gap={spacing.sm}>
              <p className="hm-rubric" style={{ margin: 0 }}>{voicePartName(row.skillName)}</p>
              <span
                className={countClass}
                aria-label={`Đã có ${assigned} trên ${row.requiredCount} người${over > 0 ? ` (dư ${over} người)` : ''}`}
              >
                {assigned}/{row.requiredCount}
              </span>
            </Flex>
          </Flex>
        )
      },
    },
    {
      key: 'count',
      title: 'Số người',
      width: 110,
      render: (_, row) =>
        editable ? (
          <Flex align="center" gap={spacing.xs}>
            <Typography.Text style={{ ...muted, fontSize: typography.metadata.fontSize }}>Số người</Typography.Text>
            <InputNumber
              min={1}
              max={maxRequiredCount}
              precision={0}
              value={row.requiredCount}
              aria-label={`Số người ${row.skillName}`}
              onChange={(value) =>
                value && change(rows.map((item) => (item.skillId === row.skillId ? { ...item, requiredCount: value } : item)))
              }
              style={{ width: 80 }}
            />
          </Flex>
        ) : (
          <Typography.Text style={{ ...muted, fontSize: typography.metadata.fontSize }}>Cần {row.requiredCount} người</Typography.Text>
        ),
    },
    {
      key: 'members',
      title: 'Ca viên được phân công',
      render: (_, row) => {
        const isSaved = saved.some((item) => item.skillId === row.skillId)
        const options = candidates(row)
        const shortage = isSaved ? shortages.find((item) => item.skillId === row.skillId) : undefined
        const missing = shortage ? shortage.requiredCount - shortage.assignedCount : 0
        // A song asking more than the whole service has only needs the extra people.
        const gap = missing > 0 && (coveredByWholeService(row) > 0 ? `Cần thêm ${missing}` : `Thiếu ${missing}`)
        const covered = isSaved && !shortage
        const over = excessOf(row)
        return (
          <Flex vertical gap={spacing.xs} align="stretch" style={{ minWidth: 0, width: '100%' }}>
            {wholeServiceLinesOf(row.skillId).map((line) => (
              <Tag
                key={line.id}
                title={`${line.memberName} đã được xếp ${voicePartName(line.skillName)} cho cả Thánh lễ. Đổi người ở phần Cả Thánh lễ.`}
                style={{ marginInlineEnd: 0, alignSelf: 'flex-start', maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis' }}
              >
                {line.memberName} · cả Thánh lễ
              </Tag>
            ))}
            {linesOf(row.skillId).map((line) => {
              const label = line.note ? `${line.memberName} · ${line.note}` : line.memberName
              // 69c9d47: the member's choir rehearses at this time. A warning in words, never a block.
              const rehearsing = `${line.hasRehearsalConflict ? ' (trùng buổi tập)' : ''}${line.hasApprovedSkill === false ? ' (chưa duyệt kỹ năng)' : ''}${line.hasRoleConflict ? ' (vừa đàn vừa hát)' : ''}`
              if (locked) {
                return (
                  <Tag key={line.id} style={{ marginInlineEnd: 0, alignSelf: 'flex-start', maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {label}
                    {rehearsing}
                  </Tag>
                )
              }
              const inReplace = replacing?.id === line.id
              // The member button and the replacement select share one box (stacked in a grid cell), so choosing
              // "Thay người" swaps them in place and the neighbouring members do not move.
              return (
                <span key={line.id} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', width: '100%', minWidth: 0 }}>
                  <Dropdown
                    trigger={['click']}
                    getPopupContainer={SELECT_POPUP_PROPS.getPopupContainer}
                    menu={{
                      items: [
                        { key: 'replace', label: 'Thay ca viên' },
                        { key: 'note', label: line.note ? 'Sửa ghi chú vị trí' : 'Ghi chú vị trí' },
                        { key: 'remove', label: 'Gỡ khỏi vị trí', danger: true },
                      ],
                      onClick: ({ key }) => {
                        if (key === 'remove') handleRemove(line)
                        else if (key === 'note') {
                          setNote(line.note ?? '')
                          setNoting(line)
                        } else setReplacing(line)
                      },
                    }}
                  >
                    <Button
                      ref={(node) => {
                        const key = chipKey(line.skillId, line.memberId)
                        if (node) chips.current.set(key, node)
                        else chips.current.delete(key)
                      }}
                      title={`${label}${line.source === 'suggested' ? ' · gợi ý' : ''}${rehearsing}`}
                      aria-label={`${label}${rehearsing}, ${row.skillName}: thay, ghi chú hoặc gỡ`}
                      // No transition: antd's `transition: all` would keep it hidden in the frame where Escape focuses it.
                      style={{
                        gridArea: '1 / 1',
                        visibility: inReplace ? 'hidden' : undefined,
                        transition: 'none',
                        width: '100%',
                        minWidth: 0,
                        maxWidth: '100%',
                        overflow: 'hidden',
                        paddingInline: 10,
                        justifyContent: 'space-between',
                      }}
                    >
                      <span style={{ minWidth: 0, flex: '1 1 auto', textAlign: 'left', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {label}
                        {line.source === 'suggested' && <Typography.Text style={muted}> · gợi ý</Typography.Text>}
                        {line.hasRehearsalConflict && (
                          <Typography.Text style={{ color: 'var(--hm-area-attention-ink)', fontWeight: 600 }}> · trùng buổi tập</Typography.Text>
                        )}
                        {line.hasApprovedSkill === false && (
                          <Typography.Text style={{ color: 'var(--hm-area-attention-ink)', fontWeight: 600 }}> · chưa duyệt kỹ năng</Typography.Text>
                        )}
                        {line.hasRoleConflict && (
                          <Typography.Text style={{ color: 'var(--hm-area-attention-ink)', fontWeight: 600 }}> · vừa đàn vừa hát</Typography.Text>
                        )}
                      </span>
                      <Icon name="chevron-down" className="hm-dropdown-chevron" />
                    </Button>
                  </Dropdown>
                  {inReplace && (
                    <Select
                      {...SELECT_POPUP_PROPS}
                      autoFocus
                      defaultOpen
                      showSearch
                      optionFilterProp="title"
                      optionRender={renderCandidate}
                      aria-label={`Thay ${line.memberName} (${row.skillName}) bằng`}
                      placeholder={`Thay ${line.memberName}`}
                      loading={replace.isPending}
                      disabled={replace.isPending}
                      popupMatchSelectWidth={400}
                      notFoundContent="Chưa có ca viên phù hợp đã phản hồi Sẽ tham gia hoặc Chưa chắc"
                      options={candidates(line)}
                      onChange={(memberId: string) => handleReplace(line, memberId)}
                      onKeyDown={(event) => {
                        if (event.key === 'Escape') endReplace(line.skillId, line.memberId)
                      }}
                      // Leaving the field cancels; the focus stays where the user moved it.
                      onBlur={() => !replace.isPending && endReplace(line.skillId)}
                      // Width 0: the longer placeholder does not widen the shared cell, so the members after it stay put;
                      // the select then fills the member button's width.
                      style={{ gridArea: '1 / 1', width: 0, minWidth: '100%' }}
                    />
                  )}
                </span>
              )
            })}
            {/* The empty position is the thing to act on (brief §12.7): a dashed slot in words, never red. */}
            {(gap || (editable && isSaved)) && (() => {
              const addPlaceholder = !options.some((option) => !option.disabled)
                ? 'Không còn ca viên phù hợp'
                : over > 0
                  ? `Thêm người (đã dư ${over})`
                  : covered
                    ? 'Thêm người (đã đủ)'
                    : 'Chọn ca viên'
              return (
                <span
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'stretch',
                    width: '100%',
                    minWidth: 0,
                    gap: spacing.xs,
                    padding: gap ? `${spacing.xs}px ${spacing.sm}px ${spacing.sm}px` : 0,
                    border: gap ? `1px dashed ${colors.textMuted}` : undefined,
                    borderRadius: radius.md,
                  }}
                >
                  {gap && <Typography.Text style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{gap}</Typography.Text>}
                  {editable && isSaved && (
                    <span title={addPlaceholder} style={{ width: '100%', minWidth: 0 }}>
                      <Select
                        {...SELECT_POPUP_PROPS}
                        showSearch
                        optionFilterProp="title"
                        optionRender={renderCandidate}
                        popupMatchSelectWidth={400}
                        value={null}
                        aria-label={song ? `Thêm ca viên cho ${row.skillName}` : `Thêm ca viên cho ${row.skillName} (cả Thánh lễ)`}
                        // A covered position may still take extra people; say so, or the empty field reads as a missing one.
                        placeholder={addPlaceholder}
                        notFoundContent="Chưa có ca viên phù hợp đã phản hồi Sẽ tham gia hoặc Chưa chắc"
                        options={options}
                        onChange={(memberId: string) => handleAdd(row, memberId)}
                        style={{ width: '100%', minWidth: 0 }}
                      />
                    </span>
                  )}
                </span>
              )
            })()}
            {covered && (
              <StatusTag color={over > 0 ? 'gold' : 'green'} style={{ marginInlineEnd: 0, alignSelf: 'flex-start' }}>
                {over > 0 ? `Dư ${over} người` : coveredByWholeService(row) >= row.requiredCount ? 'Đủ (cả Thánh lễ)' : 'Đủ người'}
              </StatusTag>
            )}
            {editable && !isSaved && <Typography.Text style={muted}>Lưu yêu cầu trước khi phân công.</Typography.Text>}
          </Flex>
        )
      },
    },
    ...(editable
      ? [
          {
            key: 'remove',
            title: ACTIONS_COLUMN_TITLE,
            width: 56,
            align: 'center' as const,
            render: (_: unknown, row: PersonnelRequirement) => (
              <Button
                type="text"
                danger
                icon={<Icon name="delete" />}
                onClick={() => change(rows.filter((item) => item.skillId !== row.skillId))}
                aria-label={`Bỏ yêu cầu ${row.skillName}`}
              />
            ),
          },
        ]
      : []),
  ]

  return (
    <Card
      styles={{ title: { whiteSpace: 'normal', alignItems: 'baseline' } }}
      title={
        <Flex vertical>
          <CardTitle>{song ? song.title : 'Cả Thánh lễ'}</CardTitle>
          <Typography.Text style={{ ...muted, fontWeight: 400 }}>
            {song ? song.liturgicalPart : 'Nhạc công, bắt nhịp… phục vụ suốt Thánh lễ: một người giữ cho mọi bài, thêm được trước khi danh sách bài hát được duyệt.'}
          </Typography.Text>
        </Flex>
      }
      extra={
        // The button stays a moment after saving to answer "Đã lưu" in its own place.
        (dirty || justSaved) && (
          <Flex gap={spacing.xs}>
            {dirty && (
              <Button onClick={() => setDraft(undefined)} disabled={save.isPending}>
                {CANCEL_LABEL}
              </Button>
            )}
            <SaveButton
              saved={justSaved && !dirty}
              type="primary"
              icon={justSaved && !dirty ? undefined : <Icon name="save" />}
              onClick={handleSave}
              loading={save.isPending}
              disabled={!dirty}
            >
              Lưu yêu cầu
            </SaveButton>
          </Flex>
        )
      }
    >
      {requirements.isPending && <SectionSkeleton rows={2} label={`Đang tải số người cần của ${place}`} />}
      {requirements.isError && (
        <ErrorState
          headingLevel={3}
          title="Không thể tải số người cần"
          error={requirements.error}
          onRetry={() => requirements.refetch()}
          retrying={requirements.isFetching}
        />
      )}
      {requirements.isSuccess && (
        <Flex vertical gap={spacing.md}>
          {rows.length > 0 ? (
            <div className="hm-roster-cols">
              {rows.map((row, index) => (
                <section key={row.skillId} className="hm-roster-col" aria-label={row.skillName}>
                  {columns.map((column) => (
                    <div key={String(column.key)} className={`hm-roster-col__${String(column.key)}`}>
                      {(column as { render: (value: unknown, row: PersonnelRequirement, index: number) => ReactNode }).render(undefined, row, index)}
                    </div>
                  ))}
                </section>
              ))}
            </div>
          ) : (
            <Typography.Text style={muted}>{song ? 'Chưa thêm số người cần.' : 'Chưa thêm vị trí nào cho cả Thánh lễ.'}</Typography.Text>
          )}
          {orphanLines.length > 0 && (
            <Flex vertical gap={spacing.xs} role="region" aria-label="Phân công chưa có yêu cầu số người">
              <Typography.Text style={{ ...muted, fontSize: typography.metadata.fontSize }}>
                Lượt đã phân công chưa khai yêu cầu số người:
              </Typography.Text>
              <Flex wrap gap={spacing.xs}>
                {orphanLines.map((line) => (
                  <Tag
                    key={line.id}
                    closable={!locked}
                    onClose={(event) => {
                      event.preventDefault()
                      handleRemove(line)
                    }}
                  >
                    {line.memberName} · {voicePartName(line.skillName)}
                  </Tag>
                ))}
              </Flex>
            </Flex>
          )}
          {editable && (
            <Flex wrap gap={spacing.sm}>
              <Select
                {...SELECT_POPUP_PROPS}
                allowClear
                showSearch
                optionFilterProp="label"
                aria-label={`Kỹ năng cần thêm cho ${song ? song.title : 'cả Thánh lễ'}`}
                placeholder="Chọn kỹ năng"
                value={newSkillId}
                onChange={setNewSkillId}
                options={freeSkills.map((skill) => ({ value: skill.id, label: skill.name }))}
                style={{ flex: '1 1 200px', maxWidth: 260, minWidth: 0 }}
              />
              <Button
                icon={<Icon name="add" />}
                disabled={!newSkillId}
                onClick={() => {
                  const skill = skills.find((item) => item.id === newSkillId)
                  if (skill) change([...rows, { skillId: skill.id, skillName: skill.name, requiredCount: 1 }])
                  setNewSkillId(undefined)
                }}
              >
                {song ? 'Thêm yêu cầu' : 'Thêm vị trí'}
              </Button>
            </Flex>
          )}
        </Flex>
      )}
      <FormDrawer
        open={Boolean(noting)}
        title="Ghi chú vị trí"
        okText="Lưu ghi chú"
        size={component.drawer.sm}
        initialFocusRef={noteInputRef}
        okButtonProps={{ loading: updateNote.isPending }}
        cancelButtonProps={{ disabled: updateNote.isPending }}
        onOk={handleNote}
        onCancel={() => setNoting(undefined)}
        isDirty={() => note !== (noting?.note ?? '')}
        destroyOnHidden
      >
        {noting && (
          <Form layout="vertical" onFinish={handleNote}>
            <div className="hm-form-context">
              <Typography.Text>
                {noting.memberName} · {voicePartName(noting.skillName)} · {place}
              </Typography.Text>
            </div>
            <Form.Item label="Ghi chú vị trí" extra="Để trống để xoá ghi chú. Ca viên thấy ghi chú này trong thông báo phân công." style={{ marginBottom: 0 }}>
              <Input
                ref={noteInputRef}
                value={note}
                maxLength={200}
                showCount
                aria-label="Ghi chú vị trí"
                placeholder="Ví dụ: Người dẫn truyện, Bè 1"
                onChange={(event) => setNote(event.target.value)}
              />
            </Form.Item>
          </Form>
        )}
      </FormDrawer>
    </Card>
  )
}
