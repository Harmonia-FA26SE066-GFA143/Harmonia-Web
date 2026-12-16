import { Alert, Button, Checkbox, Flex, Modal, Pagination, Spin, Typography } from 'antd'
import { useRef, useState } from 'react'
import { formatDateTime } from '@/lib/api/dates'
import { EmptyCell, hasVoicePart, Icon, VoicePartIcon, voicePartName } from '@/shared/ui'
import { nameInitial } from '@/shared/utils/personName'
import { colors, spacing, typography } from '@/styles/tokens'
import type { PendingSkill, SkillEvidence } from '../types'

export interface PendingSkillTableProps {
  skills: PendingSkill[]
  /** Server-side paging of GET /api/member-skills/pending. */
  page: number
  pageSize: number
  total: number
  loading?: boolean
  /** Member whose declarations are being approved or rejected; their buttons are disabled meanwhile. */
  busyMemberId?: string
  onPageChange: (page: number) => void
  /** Approves the chosen declarations of one member (1 → PATCH approve; >1 → POST bulk-approve). */
  onApproveMember: (skills: PendingSkill[]) => void
  /** Rejects one or all declarations of one member with a reason. */
  onRejectSkills: (skills: PendingSkill[]) => void
}

const muted = { color: colors.textMuted }

/** One group per member profile, in the order of their oldest declaration (the backend lists oldest first). */
function groupPendingByMember(skills: PendingSkill[]) {
  const groups = new Map<string, PendingSkill[]>()
  for (const skill of skills) groups.set(skill.memberId, [...(groups.get(skill.memberId) ?? []), skill])
  return [...groups.values()]
}

/**
 * Person-first skill approval workspace: lists waiting choir members on the left and reviews one member's declared
 * skills together on the right so the Choir Director decides by person rather than row-by-row per skill.
 */
export function PendingSkillTable({
  skills,
  page,
  pageSize,
  total,
  loading,
  busyMemberId,
  onPageChange,
  onApproveMember,
  onRejectSkills,
}: Readonly<PendingSkillTableProps>) {
  const [selectedMemberId, setSelectedMemberId] = useState<string>()
  const [uncheckedByMember, setUncheckedByMember] = useState<Record<string, string[]>>({})
  const [clip, setClip] = useState<{ skill: PendingSkill; evidence: SkillEvidence }>()
  const [clipFailed, setClipFailed] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  const pauseOthers = (current: HTMLAudioElement) => {
    containerRef.current?.querySelectorAll('audio').forEach((node) => {
      if (node !== current && !node.paused) node.pause()
    })
  }

  const groups = groupPendingByMember(skills)
  const activeGroup = groups.find((group) => group[0].memberId === selectedMemberId) ?? groups[0]
  if (!activeGroup) return null

  const [{ memberId, memberName }] = activeGroup
  const isBusy = busyMemberId === memberId
  const anyBusy = busyMemberId !== undefined
  const uncheckedSet = new Set(uncheckedByMember[memberId] ?? [])
  const selectedSkills = activeGroup.filter((skill) => !uncheckedSet.has(skill.id))
  const allChecked = selectedSkills.length === activeGroup.length
  const someChecked = selectedSkills.length > 0 && !allChecked

  const toggleSkill = (skillId: string, checked: boolean) => {
    setUncheckedByMember((prev) => {
      const next = new Set(prev[memberId] ?? [])
      if (checked) next.delete(skillId)
      else next.add(skillId)
      return { ...prev, [memberId]: [...next] }
    })
  }

  const toggleAll = (checked: boolean) => {
    setUncheckedByMember((prev) => ({
      ...prev,
      [memberId]: checked ? [] : activeGroup.map((skill) => skill.id),
    }))
  }

  const approveLabel =
    activeGroup.length === 1
      ? 'Duyệt cho ca viên này'
      : allChecked
        ? `Duyệt cả ${activeGroup.length} kỹ năng`
        : `Duyệt ${selectedSkills.length}/${activeGroup.length} kỹ năng đã chọn`

  const approveAriaLabel =
    activeGroup.length === 1
      ? `Duyệt ${voicePartName(activeGroup[0].skillName)} của ${memberName}`
      : allChecked
        ? `Duyệt cả ${activeGroup.length} kỹ năng của ${memberName}`
        : `Duyệt ${selectedSkills.length} kỹ năng đã chọn của ${memberName}`

  return (
    <Spin spinning={Boolean(loading)}>
      <Flex vertical gap={spacing.md} ref={containerRef}>
        <div className="hm-skill-review">
          <nav aria-label="Danh sách ca viên chờ duyệt" className="hm-skill-members">
            <ul className="hm-skill-members__list">
              {groups.map((group) => {
                const [{ memberId: id, memberName: name, declaredAt }] = group
                const selected = id === memberId
                const hasEvidence = group.some((item) => Boolean(item.evidence))
                return (
                  <li key={id}>
                    <button
                      type="button"
                      className="hm-skill-member"
                      aria-pressed={selected}
                      onClick={() => setSelectedMemberId(id)}
                    >
                      <span className="hm-skill-member__avatar" aria-hidden>
                        {nameInitial(name)}
                      </span>
                      <span className="hm-skill-member__body">
                        <span className="hm-skill-member__top">
                          <span className="hm-skill-member__name">{name}</span>
                          <span className="hm-skill-member__count">{group.length} kỹ năng</span>
                        </span>
                        <span className="hm-skill-member__skills">
                          {group.map((item) => voicePartName(item.skillName)).join(', ')}
                        </span>
                        <span className="hm-skill-member__meta">
                          <span>{formatDateTime(declaredAt)}</span>
                          {hasEvidence && (
                            <span className="hm-skill-member__evidence">
                              <Icon name="audio" size="xs" /> Có minh chứng
                            </span>
                          )}
                        </span>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </nav>

          <section key={memberId} aria-labelledby={`pending-skills-${memberId}`} className="hm-sheet-section hm-skill-detail">
            <header className="hm-sheet-section__head hm-skill-detail__head">
              <Flex align="center" gap={spacing.sm} style={{ minWidth: 0 }}>
                <span className="hm-skill-member__avatar is-large" aria-hidden>
                  {nameInitial(memberName)}
                </span>
                <Flex vertical gap={2} style={{ minWidth: 0 }}>
                  <h2 id={`pending-skills-${memberId}`} className="hm-rubric" style={{ margin: 0 }}>
                    {memberName}
                  </h2>
                  <Typography.Text style={{ ...muted, fontSize: typography.metadata.fontSize }}>
                    {activeGroup.length} kỹ năng chờ duyệt
                  </Typography.Text>
                </Flex>
              </Flex>
              <Flex wrap align="center" gap={spacing.sm}>
                <Button
                  danger
                  disabled={anyBusy}
                  onClick={() => onRejectSkills(activeGroup)}
                  aria-label={
                    activeGroup.length === 1
                      ? `Từ chối ${voicePartName(activeGroup[0].skillName)} của ${memberName}`
                      : `Từ chối cả ${activeGroup.length} kỹ năng của ${memberName}`
                  }
                >
                  {activeGroup.length === 1 ? 'Từ chối' : `Từ chối cả ${activeGroup.length} kỹ năng`}
                </Button>
                <Button
                  type="primary"
                  data-action="approve"
                  loading={isBusy}
                  disabled={anyBusy || selectedSkills.length === 0}
                  onClick={() => onApproveMember(selectedSkills)}
                  aria-label={approveAriaLabel}
                >
                  {approveLabel}
                </Button>
              </Flex>
            </header>

            {activeGroup.length > 1 && (
              <div className="hm-skill-detail__selectbar">
                <Checkbox checked={allChecked} indeterminate={someChecked} disabled={anyBusy} onChange={(event) => toggleAll(event.target.checked)}>
                  Chọn tất cả ({selectedSkills.length}/{activeGroup.length})
                </Checkbox>
                <Typography.Text style={{ ...muted, fontSize: typography.metadata.fontSize }}>
                  Bỏ chọn kỹ năng chưa đạt nếu chỉ muốn duyệt một phần cho ca viên này.
                </Typography.Text>
              </div>
            )}

            <ul className="hm-skill-list" aria-label={`Kỹ năng chờ duyệt của ${memberName}`}>
              {activeGroup.map((skill) => {
                const { evidence } = skill
                const checked = !uncheckedSet.has(skill.id)
                const skillLabel = voicePartName(skill.skillName)
                return (
                  <li key={skill.id} className={`hm-skill-item${activeGroup.length > 1 && !checked ? ' is-unchecked' : ''}`}>
                    <div className="hm-skill-item__main">
                      {activeGroup.length > 1 && (
                        <Checkbox
                          checked={checked}
                          disabled={anyBusy}
                          onChange={(event) => toggleSkill(skill.id, event.target.checked)}
                          aria-label={`Chọn ${skillLabel} của ${memberName}`}
                        />
                      )}
                      <Flex vertical gap={2} style={{ minWidth: 0, flex: 1 }}>
                        <Typography.Text strong>
                          {hasVoicePart([skill.skillName]) && <VoicePartIcon name={skill.skillName} />}{' '}
                          {skillLabel}
                        </Typography.Text>
                        <Typography.Text style={{ ...muted, fontSize: typography.metadata.fontSize }}>
                          {skill.categoryName} · Khai báo lúc {formatDateTime(skill.declaredAt)}
                        </Typography.Text>
                      </Flex>
                      {activeGroup.length > 1 && (
                        <Button
                          size="small"
                          danger
                          disabled={anyBusy}
                          onClick={() => onRejectSkills([skill])}
                          aria-label={`Từ chối ${skillLabel} của ${memberName}`}
                        >
                          Từ chối riêng
                        </Button>
                      )}
                    </div>

                    <div className="hm-skill-item__evidence">
                      <span className="hm-skill-item__evidence-label">Minh chứng</span>
                      {!evidence ? (
                        <EmptyCell text="Không đính kèm" />
                      ) : evidence.kind === 'voice' ? (
                        <audio
                          controls
                          preload="none"
                          src={evidence.url}
                          onPlay={(event) => pauseOthers(event.currentTarget)}
                          aria-label={`Nghe minh chứng ${skillLabel} của ${memberName}`}
                          style={{ height: 36, width: 280, maxWidth: '100%' }}
                        >
                          <track kind="captions" />
                        </audio>
                      ) : (
                        <Button
                          icon={<Icon name="play" />}
                          onClick={() => {
                            setClipFailed(false)
                            setClip({ skill, evidence })
                          }}
                          aria-label={`Xem video minh chứng ${skillLabel} của ${memberName}`}
                        >
                          Xem video
                        </Button>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          </section>
        </div>

        {/* ponytail: a member's declarations can straddle two pages (oldest first); 50 per page keeps that rare. */}
        <Pagination align="end" current={page} pageSize={pageSize} total={total} hideOnSinglePage showSizeChanger={false} onChange={onPageChange} />

        {/* The signed link expires; the list is read again on focus, which renews it. */}
        <Modal
          open={Boolean(clip)}
          title={clip ? `${voicePartName(clip.skill.skillName)} · ${clip.skill.memberName}` : undefined}
          footer={null}
          width={720}
          destroyOnHidden
          onCancel={() => {
            setClip(undefined)
            setClipFailed(false)
          }}
        >
          {clip && (
            <Flex vertical gap={spacing.sm}>
              <video
                controls
                src={clip.evidence.url}
                onError={() => setClipFailed(true)}
                aria-label={`Video minh chứng: ${clip.evidence.fileName}`}
                style={{ width: '100%', borderRadius: 8 }}
              >
                <track kind="captions" />
              </video>
              {clipFailed && (
                <Alert
                  type="warning"
                  showIcon
                  title="Không phát được video minh chứng."
                  description="Phiên xem minh chứng có thể đã hết hạn. Vui lòng đóng cửa sổ này và tải lại trang để mở lại."
                />
              )}
            </Flex>
          )}
        </Modal>
      </Flex>
    </Spin>
  )
}
