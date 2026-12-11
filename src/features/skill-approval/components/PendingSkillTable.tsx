import { Alert, Button, Flex, Modal, Pagination, Table, Typography, type TableColumnsType } from 'antd'
import { useRef, useState } from 'react'
import { formatDateTime } from '@/lib/api/dates'
import { ACTIONS_COLUMN_TITLE, EmptyCell, hasVoicePart, Icon, VoicePartIcon, voicePartName } from '@/shared/ui'
import { colors, spacing, typography } from '@/styles/tokens'
import type { PendingSkill, SkillEvidence } from '../types'

export interface PendingSkillTableProps {
  skills: PendingSkill[]
  /** Server-side paging of GET /api/member-skills/pending. */
  page: number
  pageSize: number
  total: number
  loading?: boolean
  /** Id of the declaration being decided; its buttons are disabled meanwhile. */
  busyId?: string
  /** Member whose declarations are being approved together; their buttons are disabled meanwhile. */
  busyMemberId?: string
  onPageChange: (page: number) => void
  onApprove: (skill: PendingSkill) => void
  onReject: (skill: PendingSkill) => void
  /** Approves every declaration of one member on this page (POST /api/member-skills/bulk-approve). */
  onApproveMember: (skills: PendingSkill[]) => void
}

const muted = { color: colors.textMuted }

/** One group per member profile, in the order of their oldest declaration (the backend lists oldest first). */
function byMember(skills: PendingSkill[]) {
  const groups = new Map<string, PendingSkill[]>()
  for (const skill of skills) groups.set(skill.memberId, [...(groups.get(skill.memberId) ?? []), skill])
  return [...groups.values()]
}

export function PendingSkillTable({
  skills,
  page,
  pageSize,
  total,
  loading,
  busyId,
  busyMemberId,
  onPageChange,
  onApprove,
  onReject,
  onApproveMember,
}: Readonly<PendingSkillTableProps>) {
  const [clip, setClip] = useState<{ skill: PendingSkill; evidence: SkillEvidence }>()
  const [clipFailed, setClipFailed] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const pauseOthers = (current: HTMLAudioElement) => {
    containerRef.current?.querySelectorAll('audio').forEach((node) => {
      if (node !== current && !node.paused) node.pause()
    })
  }
  const busy = (skill: PendingSkill) => busyId === skill.id || busyMemberId === skill.memberId
  const columns: TableColumnsType<PendingSkill> = [
    {
      key: 'skill',
      title: 'Kỹ năng',
      width: 240,
      render: (_, skill) => (
        <Flex vertical gap={2}>
          <Typography.Text>
            {hasVoicePart([skill.skillName]) && <VoicePartIcon name={skill.skillName} />}{' '}
            {voicePartName(skill.skillName)}
          </Typography.Text>
          <Typography.Text style={{ ...muted, fontSize: typography.metadata.fontSize }}>{skill.categoryName}</Typography.Text>
        </Flex>
      ),
    },
    {
      key: 'evidence',
      title: 'Minh chứng',
      render: (_, skill) => {
        const { evidence } = skill
        if (!evidence) return <EmptyCell text="Không đính kèm" />
        return evidence.kind === 'voice' ? (
          <audio
            controls
            preload="none"
            src={evidence.url}
            onPlay={(event) => pauseOthers(event.currentTarget)}
            aria-label={`Nghe minh chứng ${voicePartName(skill.skillName)} của ${skill.memberName}`}
            style={{ height: 36, width: 240 }}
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
            aria-label={`Xem video minh chứng ${voicePartName(skill.skillName)} của ${skill.memberName}`}
          >
            Xem video
          </Button>
        )
      },
    },
    {
      key: 'declaredAt',
      title: 'Ngày khai báo',
      width: 180,
      dataIndex: 'declaredAt',
      render: (declaredAt: string) => <Typography.Text>{formatDateTime(declaredAt)}</Typography.Text>,
    },
    {
      key: 'actions',
      title: ACTIONS_COLUMN_TITLE,
      align: 'center',
      width: 196,
      render: (_, skill) => (
        <Flex gap={spacing.sm} justify="center">
          <Button
            type="primary"
            data-action="approve"
            disabled={busy(skill)}
            onClick={() => onApprove(skill)}
            aria-label={`Duyệt ${voicePartName(skill.skillName)} của ${skill.memberName}`}
          >
            Duyệt
          </Button>
          <Button
            danger
            disabled={busy(skill)}
            onClick={() => onReject(skill)}
            aria-label={`Từ chối ${voicePartName(skill.skillName)} của ${skill.memberName}`}
          >
            Từ chối
          </Button>
        </Flex>
      ),
    },
  ]

  return (
    <Flex vertical gap={spacing.md} ref={containerRef}>
      {byMember(skills).map((group) => {
        const [{ memberId, memberName }] = group
        return (
          <section key={memberId} aria-labelledby={`pending-skills-${memberId}`} className="hm-sheet-section">
            <header className="hm-sheet-section__head">
              <h2 id={`pending-skills-${memberId}`} className="hm-rubric">
                {memberName}
              </h2>
              <Flex align="center" gap={spacing.sm}>
                <Typography.Text style={muted}>{group.length} kỹ năng chờ duyệt</Typography.Text>
                {group.length > 1 && (
                  <Button
                    loading={busyMemberId === memberId}
                    disabled={busyMemberId !== undefined && busyMemberId !== memberId}
                    onClick={() => onApproveMember(group)}
                    aria-label={`Duyệt cả ${group.length} kỹ năng của ${memberName}`}
                  >
                    Duyệt cả {group.length} kỹ năng
                  </Button>
                )}
              </Flex>
            </header>
            <Table<PendingSkill> rowKey="id" columns={columns} dataSource={group} loading={loading} pagination={false} scroll={{ x: 'max-content' }} />
          </section>
        )
      })}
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
  )
}
