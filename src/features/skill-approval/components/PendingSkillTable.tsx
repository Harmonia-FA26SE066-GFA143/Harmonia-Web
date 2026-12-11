import { Alert, Button, Flex, Modal, Table, Typography, type TableColumnsType } from 'antd'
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
  onPageChange: (page: number) => void
  onApprove: (skill: PendingSkill) => void
  onReject: (skill: PendingSkill) => void
  /** Ids ticked for a bulk approval (B: POST /api/member-skills/bulk-approve). */
  selectedIds?: string[]
  onSelect?: (ids: string[]) => void
}

const muted = { color: colors.textMuted }

export function PendingSkillTable({
  skills,
  page,
  pageSize,
  total,
  loading,
  busyId,
  onPageChange,
  onApprove,
  onReject,
  selectedIds,
  onSelect,
}: Readonly<PendingSkillTableProps>) {
  const [clip, setClip] = useState<{ skill: PendingSkill; evidence: SkillEvidence }>()
  const [clipFailed, setClipFailed] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const pauseOthers = (current: HTMLAudioElement) => {
    containerRef.current?.querySelectorAll('audio').forEach((node) => {
      if (node !== current && !node.paused) node.pause()
    })
  }
  const columns: TableColumnsType<PendingSkill> = [
    {
      key: 'member',
      title: 'Ca viên',
      dataIndex: 'memberName',
      render: (memberName: string) => <Typography.Text strong>{memberName}</Typography.Text>,
    },
    {
      key: 'skill',
      title: 'Kỹ năng',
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
      dataIndex: 'declaredAt',
      render: (declaredAt: string) => (
        <Typography.Text>
          {formatDateTime(declaredAt)}
        </Typography.Text>
      ),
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
            disabled={busyId === skill.id}
            onClick={() => onApprove(skill)}
            aria-label={`Duyệt ${voicePartName(skill.skillName)} của ${skill.memberName}`}
          >
            Duyệt
          </Button>
          <Button
            danger
            disabled={busyId === skill.id}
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
    <div ref={containerRef}>
      <Table<PendingSkill>
        rowKey="id"
        columns={columns}
        dataSource={skills}
        loading={loading}
        rowSelection={
          onSelect
            ? {
                selectedRowKeys: selectedIds,
                onChange: (keys) => onSelect(keys.map(String)),
                getCheckboxProps: (skill) => ({ 'aria-label': `Chọn ${voicePartName(skill.skillName)} của ${skill.memberName}` }),
              }
            : undefined
        }
        pagination={{ current: page, pageSize, total, hideOnSinglePage: true, showSizeChanger: false, onChange: onPageChange }}
        scroll={{ x: 'max-content' }}
      />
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
    </div>
  )
}
