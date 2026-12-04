import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, App, Input, Select, Skeleton, Typography, type RefSelectProps } from 'antd'
import { useEffect, useMemo, useRef, useState } from 'react'
import { isActiveChoirMember, useChoirs, useMembersOfChoirs } from '@/features/choirs'
import { searchMembers } from '@/features/members'
import { getSession } from '@/lib/auth/session'
import { useDebouncedValue } from '@/shared/hooks/useDebouncedValue'
import { CANCEL_LABEL, Form, FormDrawer, SELECT_POPUP_PROPS } from '@/shared/ui'
import { matchesSearch } from '@/shared/utils/search'
import { component, spacing, typography } from '@/styles/tokens'
import { createNomination, getEligibility, listNominations } from '../api/nominationsApi'
import { nominationErrorMessage } from '../nominationErrors'
import { openNominationStatuses, statusLabels, type Nomination } from '../types'
import { NominationStatsList } from './NominationStatsList'

/**
 * The open nominations this account may see (a Choir Director: their own only), to warn before a second one is refused
 * with DIRECTOR_NOMINATION_ALREADY_OPEN. ponytail: first 100 per status; a parish never has that many open at once.
 */
const listOpenNominations = async () =>
  (await Promise.all(openNominationStatuses.map((status) => listNominations(status, 1, 100)))).flatMap((page) => page.items)

interface Values {
  memberId: string
  reason: string
  proposedChoirId?: string
}

/**
 * Choir Director (every member of their own choirs) or Parish Priest (server search across the whole parish, BE e18e49b)
 * nominates a member. The record is shown before sending, as a warning only.
 */
export function NominationFormDrawer({
  open,
  from,
  onClose,
}: Readonly<{
  open: boolean
  /** Audit D-5: the refused or cancelled nomination this one starts again from. */
  from?: Pick<Nomination, 'memberId' | 'memberFullName' | 'proposedChoirId' | 'status' | 'reviewNote'>
  onClose: () => void
}>) {
  const { message } = App.useApp()
  const queryClient = useQueryClient()
  const [form] = Form.useForm<Values>()
  const [problem, setProblem] = useState<string>()
  const memberField = useRef<RefSelectProps>(null)
  const isPriest = getSession()?.user.roleName === 'ParishPriest'
  const [keyword, setKeyword] = useState('')
  const search = useDebouncedValue(keyword)
  // The chosen member keeps its name in the field while the next search shows other people.
  const [picked, setChosen] = useState<{ value: string; label: string }>()
  // Starting again from an ended nomination names its member until another is picked.
  const chosen = picked ?? (from && { value: from.memberId, label: from.memberFullName })
  const choirs = useChoirs(open)
  const ownChoirIds = useMemo(() => (choirs.data ?? []).map((choir) => choir.id), [choirs.data])
  // Parish Priest searches across the whole parish on the server; Choir Director loads every member of their own choirs
  // so no member is hidden past the parish's first 20 rows.
  const parishMembers = useQuery({
    queryKey: ['director-nominations', 'members', search],
    queryFn: () => searchMembers({ search, status: 'active' }, { pageNumber: 1, pageSize: 20 }),
    enabled: open && isPriest,
  })
  const ownChoirMembers = useMembersOfChoirs(open && !isPriest ? ownChoirIds : [])
  const membersLoading = isPriest ? parishMembers.isFetching && open : (choirs.isFetching || ownChoirMembers.isFetching) && open
  const membersError = isPriest ? parishMembers.isError : choirs.isError || ownChoirMembers.isError
  const memberOptions = (() => {
    const list = isPriest
      ? (parishMembers.data?.items ?? []).map((member) => ({ value: member.id, label: member.fullName }))
      : [...new Map((ownChoirMembers.data ?? []).map((member) => [member.memberId, member])).values()]
          .filter((member) => isActiveChoirMember(member) && matchesSearch(keyword, member.fullName, member.email))
          .map((member) => ({ value: member.memberId, label: member.fullName }))
    if (chosen && !list.some((option) => option.value === chosen.value)) return [chosen, ...list]
    return list
  })()
  const memberId = Form.useWatch('memberId', form)
  const eligibility = useQuery({
    queryKey: ['director-nominations', 'eligibility', memberId],
    queryFn: () => getEligibility(memberId),
    enabled: Boolean(memberId),
    retry: false,
  })
  const create = useMutation({ mutationFn: createNomination })
  // Starting again from an ended nomination: its member and proposed choir are filled in; the reason is written anew.
  useEffect(() => {
    if (!open || !from) return
    form.setFieldsValue({ memberId: from.memberId, proposedChoirId: from.proposedChoirId ?? undefined })
  }, [open, from, form])
  // Audit D-2: a member with an open nomination is refused (DIRECTOR_NOMINATION_ALREADY_OPEN); say so on choosing them.
  const openNominations = useQuery({ queryKey: ['director-nominations', 'open'], queryFn: listOpenNominations, enabled: open })
  const alreadyOpen = memberId ? openNominations.data?.find((item) => item.memberId === memberId) : undefined
  // B75: the eligibility answer also knows nominations this account cannot list (another director's).
  const openElsewhere = !alreadyOpen && eligibility.data?.hasOpenNomination === true

  const submit = (values: Values) => {
    if (create.isPending) return
    setProblem(undefined)
    create.mutate(
      { ...values, reason: values.reason.trim() },
      {
        onSuccess: () => {
          message.success(isPriest ? 'Đã tạo đề cử. Bạn có thể duyệt ngay trong danh sách.' : 'Đã gửi đề cử. Cha xứ sẽ nhận được thông báo.')
          void queryClient.invalidateQueries({ queryKey: ['director-nominations'] })
          onClose()
        },
        onError: (error) => setProblem(nominationErrorMessage(error, 'Không thể gửi đề cử. Vui lòng thử lại.')),
      },
    )
  }

  return (
    <FormDrawer
      isDirty={() => form.isFieldsTouched()}
      open={open}
      title="Đề cử Ca trưởng"
      size={component.drawer.sm}
      okText="Gửi đề cử"
      cancelText={CANCEL_LABEL}
      initialFocusRef={memberField}
      okButtonProps={{ loading: create.isPending, disabled: Boolean(alreadyOpen) || openElsewhere }}
      onOk={() => form.submit()}
      onCancel={onClose}
      afterClose={() => {
        form.resetFields()
        setKeyword('')
        setChosen(undefined)
        setProblem(undefined)
      }}
      forceRender
    >
      <Form<Values> form={form} layout="vertical" requiredMark onFinish={submit} scrollToFirstError>
        <Form.Item name="memberId" label="Ca viên" rules={[{ required: true, message: 'Vui lòng chọn ca viên.' }]}>
          <Select
            {...SELECT_POPUP_PROPS}
            ref={memberField}
            showSearch={{ filterOption: false, onSearch: setKeyword }}
            placeholder={isPriest ? 'Tìm ca viên trong giáo xứ theo họ tên hoặc email' : 'Tìm ca viên trong ca đoàn của bạn'}
            loading={membersLoading}
            options={memberOptions}
            onChange={(value: string, option) => setChosen(option && !Array.isArray(option) ? { value, label: String(option.label) } : undefined)}
            notFoundContent={membersError ? 'Không tải được danh sách ca viên' : 'Không có ca viên phù hợp'}
          />
        </Form.Item>
        {from?.reviewNote && (
          <Alert
            type="info"
            showIcon
            style={{ marginBottom: spacing.md }}
            title={from.status === 'Rejected' ? 'Lần đề cử trước bị Cha xứ từ chối' : 'Lần đề cử trước đã bị hủy'}
            description={`Lý do: ${from.reviewNote}. Hãy nêu điều đã thay đổi trong lý do đề cử lần này.`}
          />
        )}
        {alreadyOpen && (
          <Alert
            type="warning"
            showIcon
            style={{ marginBottom: spacing.md }}
            title={`${alreadyOpen.memberFullName} đang có một đề cử chưa kết thúc (${statusLabels[alreadyOpen.status]}).`}
            description={`Do ${alreadyOpen.nominatedByFullName} tạo. Mỗi ca viên chỉ có một đề cử chưa kết thúc; xem đề cử đó trong danh sách.`}
          />
        )}
        {openElsewhere && (
          <Alert
            type="warning"
            showIcon
            style={{ marginBottom: spacing.md }}
            title="Ca viên này đang có một đề cử chưa kết thúc."
            description="Đề cử đó do người khác tạo. Mỗi ca viên chỉ có một đề cử chưa kết thúc; Cha xứ xem và xử lý đề cử đó."
          />
        )}
        {memberId && (
          <section aria-label="Thành tích của ca viên" style={{ marginBottom: spacing.lg }}>
            <Typography.Title level={3} style={{ fontSize: typography.cardHeading.fontSize, marginTop: 0 }}>Thành tích</Typography.Title>
            {eligibility.isPending && <Skeleton active paragraph={{ rows: 3 }} title={false} />}
            {eligibility.isError && <Alert type="error" showIcon title={nominationErrorMessage(eligibility.error, 'Không tải được thành tích của ca viên.')} />}
            {eligibility.data && (
              <>
                <NominationStatsList stats={eligibility.data} />
                {!eligibility.data.meetsAll && (
                  <Alert type="warning" showIcon title="Ca viên chưa đạt đủ ngưỡng. Bạn vẫn có thể đề cử, Cha xứ sẽ cân nhắc." style={{ marginTop: spacing.sm }} />
                )}
              </>
            )}
          </section>
        )}
        <Form.Item
          name="reason"
          label="Lý do đề cử"
          // Audit D-4: the record above is measured; the reason adds what the system cannot see.
          extra="Nêu điều hệ thống không đo được: kinh nghiệm chỉ huy, khả năng nhạc lý, tinh thần phục vụ, uy tín trong ca đoàn." rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập lý do đề cử.' }, { max: 1000, message: 'Vui lòng nhập tối đa 1000 ký tự.' }]}>
          <Input.TextArea rows={4} showCount maxLength={1000} />
        </Form.Item>
        <Form.Item name="proposedChoirId" label="Ca đoàn đề xuất" extra="Chỉ để tham khảo. Sau khi bổ nhiệm, Admin chọn Ca trưởng cho ca đoàn ở trang Ca đoàn.">
          <Select {...SELECT_POPUP_PROPS} allowClear placeholder="Chọn ca đoàn" loading={choirs.isPending && open} options={choirs.data?.map((choir) => ({ value: choir.id, label: choir.name }))} />
        </Form.Item>
        {problem && <Alert type="error" showIcon title={problem} />}
      </Form>
    </FormDrawer>
  )
}
