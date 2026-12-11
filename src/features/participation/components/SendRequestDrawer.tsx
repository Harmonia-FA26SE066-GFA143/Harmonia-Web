import { Checkbox, Flex, Input, Typography, type CheckboxRef } from 'antd'
import { useRef, useState } from 'react'
import { SkillTags, useAllChoirMembers } from '@/features/members'
import { CANCEL_LABEL, EmptyState, ErrorState, FormDrawer, Icon, SectionSkeleton } from '@/shared/ui'
import { matchesSearch } from '@/shared/utils/search'
import { colors, component, spacing } from '@/styles/tokens'

export interface SendRequestDrawerProps {
  open: boolean
  programId: string
  /** Members already asked for this program; the backend asks each member once. */
  excludedMemberIds: string[]
  sending?: boolean
  onSend: (memberIds: string[]) => void
  onCancel: () => void
}

/**
 * Choose who is asked to serve (FE-33). Only active members of the choirs serving the program can be asked; one id
 * outside them fails the whole request (MEMBER_NOT_FOUND / MEMBER_NOT_ACTIVE, EventParticipationService.cs:244-256).
 * The list is exactly those members, other directors' choirs included (`GET api/member-profiles?eventId=`, B53), so
 * the lead choir's director picks everyone by name.
 */
export function SendRequestDrawer({ open, programId, excludedMemberIds, sending = false, onSend, onCancel }: Readonly<SendRequestDrawerProps>) {
  const invitable = useAllChoirMembers(open, programId)

  // Track deselected members so everyone is selected by default, including members loaded later.
  const [deselected, setDeselected] = useState<string[]>([])
  const [search, setSearch] = useState('')
  const firstCheckboxRef = useRef<CheckboxRef>(null)

  const available = (invitable.data ?? []).filter((member) => !excludedMemberIds.includes(member.id))
  // The choir is named beside each member only when the program is served by several.
  const severalChoirs = new Set(available.flatMap((member) => (member.choirs ?? []).map((choir) => choir.id))).size > 1
  const visible = search.trim()
    ? available.filter(
        (member) =>
          matchesSearch(search, member.fullName) ||
          member.skills.some((skill) => matchesSearch(search, skill)) ||
          (member.choirs ?? []).some((choir) => matchesSearch(search, choir.name)),
      )
    : available
  const selected = available.filter((member) => !deselected.includes(member.id)).map((member) => member.id)

  const toggleAll = (checked: boolean) => setDeselected(checked ? [] : available.map((member) => member.id))
  const toggleVisible = (checkedIds: string[]) => {
    const visibleIds = new Set(visible.map((member) => member.id))
    const nextUncheckedVisible = visible.map((member) => member.id).filter((id) => !checkedIds.includes(id))
    setDeselected([...deselected.filter((id) => !visibleIds.has(id)), ...nextUncheckedVisible])
  }

  return (
    <FormDrawer
      open={open}
      title="Gửi yêu cầu xác nhận tham gia"
      okText={selected.length ? `Gửi cho ${selected.length} ca viên` : 'Gửi yêu cầu'}
      cancelText={CANCEL_LABEL}
      initialFocusRef={firstCheckboxRef}
      okButtonProps={{ disabled: !invitable.data || selected.length === 0, loading: sending }}
      cancelButtonProps={{ disabled: sending }}
      onOk={() => onSend(selected)}
      onCancel={onCancel}
      isDirty={() => deselected.length > 0}
      afterClose={() => {
        setDeselected([])
        setSearch('')
      }}
      size={component.drawer.md}
      destroyOnHidden
    >
      {invitable.isPending && <SectionSkeleton rows={5} label="Đang tải ca viên" />}
      {invitable.isError && (
        <ErrorState title="Không thể tải danh sách ca viên" error={invitable.error} hasData={false} onRetry={() => invitable.refetch()} retrying={invitable.isFetching} />
      )}
      {invitable.data && available.length === 0 && (
        <EmptyState title="Mọi ca viên đã được gửi yêu cầu" description="Tất cả ca viên đang sinh hoạt thuộc ca đoàn phục vụ lễ này đều đã được gửi yêu cầu." />
      )}
      {available.length > 0 && (
        <Flex vertical gap={spacing.sm}>
          {available.length >= 5 && (
            <Input
              allowClear
              prefix={<Icon name="search" />}
              value={search}
              aria-label="Tìm ca viên cần mời"
              placeholder={severalChoirs ? 'Tìm theo họ tên, kỹ năng hoặc ca đoàn…' : 'Tìm theo họ tên hoặc kỹ năng…'}
              onChange={(event) => setSearch(event.target.value)}
            />
          )}
          <Checkbox
            ref={firstCheckboxRef}
            checked={selected.length === available.length}
            indeterminate={selected.length > 0 && selected.length < available.length}
            onChange={(event) => toggleAll(event.target.checked)}
          >
            Chọn tất cả ({selected.length}/{available.length})
          </Checkbox>
          {visible.length === 0 ? (
            <Typography.Text style={{ color: colors.textMuted }}>Không có ca viên nào khớp từ khoá.</Typography.Text>
          ) : (
            <Checkbox.Group
              value={selected.filter((id) => visible.some((member) => member.id === id))}
              onChange={toggleVisible}
              className="hm-choice-list"
            >
              {visible.map((member) => (
                <Checkbox key={member.id} value={member.id} className="hm-choice-card">
                  <Flex wrap gap={spacing.sm} align="center">
                    <Typography.Text strong>{member.fullName}</Typography.Text>
                    {severalChoirs && member.choirs?.[0] && (
                      <Typography.Text style={{ color: colors.textMuted }}>{member.choirs[0].name}</Typography.Text>
                    )}
                    <SkillTags skills={member.skills} />
                  </Flex>
                </Checkbox>
              ))}
            </Checkbox.Group>
          )}
        </Flex>
      )}
    </FormDrawer>
  )
}
