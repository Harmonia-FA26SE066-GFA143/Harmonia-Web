import { App } from 'antd'
import { useEffect, useRef, useState } from 'react'
import { pageFrom, useUrlParams } from '@/shared/hooks/useUrlParams'
import { AnimatedSwap } from '@/shared/motion'
import { AllDone, CANCEL_LABEL, EmptyState, ErrorState, PageHeader, SectionSkeleton, voicePartName } from '@/shared/ui'
import { PendingSkillTable } from '../components/PendingSkillTable'
import { RejectSkillModal } from '../components/RejectSkillModal'
import { useApproveSkill, useApproveSkills, usePendingSkills, useRejectSkill, useRejectSkills } from '../hooks/usePendingSkills'
import { isStaleReview, reviewErrorMessage } from '../skillReviewErrors'
import type { PendingSkill } from '../types'

// The most bulk-approve takes (ApproveMemberSkillsRequestValidator.cs:11), so a member's group on screen is approved
// in one call, and fewer members straddle two pages.
const pageSize = 50

/** The next member's primary approve action, or the results area when none is left. */
function focusNextDeclaration(results: HTMLElement | null) {
  const next = results?.querySelector<HTMLElement>('[data-action="approve"]:not([disabled])')
  if (next) next.focus()
  else results?.focus()
}

/**
 * Choir Director: skills members declared in the mobile app, waiting for review (FE-25, `/api/member-skills`),
 * reviewed per member profile. Select a member on the left, check the passing skills to approve together, or reject
 * one or all declarations of that member with a reason. Decided declarations leave the list.
 */
export function SkillApprovalPage() {
  const { message, modal } = App.useApp()
  // The page is kept in the URL (audit F-2), so Back and reload return to it.
  const [query, setQuery] = useUrlParams({ page: '1' })
  const page = pageFrom(query.page)
  const pending = usePendingSkills({ pageNumber: page, pageSize })
  const approve = useApproveSkill()
  const approveMany = useApproveSkills()
  const setPage = (next: number) => setQuery({ page: String(next) })
  const reject = useRejectSkill()
  const rejectMany = useRejectSkills()
  const [rejecting, setRejecting] = useState<PendingSkill[]>([])
  const results = useRef<HTMLElement>(null)
  const decided = useRef(false)
  const [decisions, setDecisions] = useState(0)

  const total = pending.data?.totalCount ?? 0
  const memberCount = pending.data ? new Set(pending.data.items.map((item) => item.memberId)).size : 0

  // Deciding every row on a later page would leave it empty: show the page before.
  const afterDecision = (decidedCount = 1) => {
    if (page > 1 && pending.data && pending.data.items.length <= decidedCount) setPage(page - 1)
  }

  // The decided row is gone, so the focus would drop to the page: it goes to the next member once the list has
  // changed, and again after the dialog has closed (Ant Design gives the focus back to the button then).
  useEffect(() => {
    if (decisions > 0) focusNextDeclaration(results.current)
  }, [decisions])
  const focusAfterDialog = () => {
    if (!decided.current) return
    decided.current = false
    focusNextDeclaration(results.current)
  }

  // Approves 1 or multiple selected skills for one member: 1 skill uses PATCH approve, >1 uses POST bulk-approve.
  const handleApproveMember = (group: PendingSkill[]) => {
    if (group.length === 0) return
    const [{ memberName }] = group
    if (group.length === 1) {
      const [skill] = group
      modal.confirm({
        title: `Duyệt kỹ năng của ${memberName}?`,
        content: `${memberName} sẽ được ghi nhận ${voicePartName(skill.skillName)} để dùng trong phân công. Nếu cần, bạn vẫn có thể thu hồi sau trong hồ sơ ca viên.`,
        okText: 'Duyệt',
        cancelText: CANCEL_LABEL,
        afterClose: focusAfterDialog,
        onOk: () =>
          approve
            .mutateAsync(skill.id)
            .then(() => {
              message.success(`Đã duyệt ${voicePartName(skill.skillName)} của ${memberName}.`)
              decided.current = true
              setDecisions((count) => count + 1)
              afterDecision(1)
            })
            .catch((error: Error) => message.error(reviewErrorMessage(error, 'Không thể duyệt kỹ năng. Vui lòng thử lại.'))),
      })
      return
    }
    modal.confirm({
      title: `Duyệt ${group.length} kỹ năng của ${memberName}?`,
      content: `${group.map((skill) => voicePartName(skill.skillName)).join(', ')} sẽ được ghi nhận để dùng trong phân công; ca viên nhận được thông báo. Nếu cần, bạn vẫn thu hồi được trong hồ sơ ca viên.`,
      okText: `Duyệt ${group.length} kỹ năng`,
      cancelText: CANCEL_LABEL,
      afterClose: focusAfterDialog,
      onOk: () =>
        approveMany
          .mutateAsync(group.map((skill) => skill.id))
          .then(({ approved, failed }) => {
            decided.current = true
            setDecisions((count) => count + 1)
            afterDecision(group.length)
            if (failed.length === 0) message.success(`Đã duyệt ${approved} kỹ năng của ${memberName}.`)
            else
              message.warning(
                `Đã duyệt ${approved} kỹ năng của ${memberName}; ${failed.length} khai báo không duyệt được (đã được xử lý trước, ca viên vừa thay minh chứng hoặc không còn sinh hoạt). Danh sách đã được tải lại.`,
              )
          })
          .catch((error: Error) => message.error(reviewErrorMessage(error, `Không thể duyệt các kỹ năng của ${memberName}. Vui lòng thử lại.`))),
    })
  }

  const handleReject = (reason: string) => {
    if (rejecting.length === 0 || reject.isPending || rejectMany.isPending) return
    if (rejecting.length === 1) {
      const [target] = rejecting
      reject.mutate(
        { id: target.id, reason },
        {
          onSuccess: () => {
            message.success(`Đã từ chối ${voicePartName(target.skillName)} của ${target.memberName}.`)
            decided.current = true
            setDecisions((count) => count + 1)
            setRejecting([])
            afterDecision(1)
          },
          onError: (error) => {
            message.error(reviewErrorMessage(error, 'Không thể từ chối kỹ năng. Vui lòng thử lại.'))
            // Nothing left to reject; otherwise the modal stays open with the reason entered.
            if (isStaleReview(error)) setRejecting([])
          },
        },
      )
      return
    }
    const [{ memberName }] = rejecting
    rejectMany.mutate(
      { ids: rejecting.map((skill) => skill.id), reason },
      {
        onSuccess: ({ rejected, failed }) => {
          decided.current = true
          setDecisions((count) => count + 1)
          setRejecting([])
          afterDecision(rejecting.length)
          if (failed === 0) message.success(`Đã từ chối ${rejected} kỹ năng của ${memberName}.`)
          else
            message.warning(
              `Đã từ chối ${rejected} kỹ năng của ${memberName}; ${failed} khai báo không từ chối được (có thể đã được xử lý trước). Danh sách đã được tải lại.`,
            )
        },
        onError: (error) => message.error(reviewErrorMessage(error, `Không thể từ chối các kỹ năng của ${memberName}. Vui lòng thử lại.`)),
      },
    )
  }

  const busySkillId = approve.isPending
    ? approve.variables
    : approveMany.isPending
      ? approveMany.variables?.[0]
      : reject.isPending
        ? reject.variables?.id
        : rejectMany.isPending
          ? rejectMany.variables?.ids[0]
          : undefined
  const busyMemberId = busySkillId ? pending.data?.items.find((skill) => skill.id === busySkillId)?.memberId : undefined

  return (
    <>
      <PageHeader
        title="Duyệt bè & kỹ năng"
        description="Xem và duyệt kỹ năng theo từng ca viên. Chọn ca viên bên trái để nghe minh chứng, đánh dấu các kỹ năng đạt để duyệt một lần hoặc từ chối kèm lý do. Ca viên sẽ nhận được thông báo."
        breadcrumb={[{ title: 'Ca trưởng' }, { title: 'Duyệt bè & kỹ năng' }]}
      />

      <section ref={results} tabIndex={-1} aria-label="Kỹ năng chờ duyệt" style={{ outline: 'none' }}>
        {pending.isPending && <SectionSkeleton rows={5} label="Đang tải kỹ năng chờ duyệt" />}
        {pending.isError && (
          <ErrorState
            title="Không thể tải kỹ năng chờ duyệt"
            error={pending.error} hasData={pending.data !== undefined} onRetry={() => pending.refetch()}
            retrying={pending.isFetching}
          />
        )}
        {pending.data !== undefined && total === 0 && (
          <EmptyState
            icon={<AllDone />} title="Không có kỹ năng nào chờ duyệt"
            description="Khi ca viên khai báo kỹ năng trên ứng dụng, khai báo sẽ xuất hiện tại đây."
          />
        )}
        {pending.data !== undefined && total > 0 && (
          <>
            {/* The queue's size as a waiting band; person-first count with skill total beside it. */}
            <p className="ct-waiting hm-attention-once" aria-live="polite">
              <b>{memberCount}</b> ca viên chờ duyệt <span className="hm-waiting-sub">· {total} kỹ năng khai báo</span>
            </p>
            <AnimatedSwap swapKey={page} direction="up">
              <PendingSkillTable
                skills={pending.data.items}
                page={page}
                pageSize={pageSize}
                total={total}
                loading={pending.isPlaceholderData}
                busyMemberId={busyMemberId}
                onPageChange={setPage}
                onApproveMember={handleApproveMember}
                onRejectSkills={setRejecting}
              />
            </AnimatedSwap>
          </>
        )}
      </section>

      <RejectSkillModal
        skills={rejecting}
        saving={reject.isPending || rejectMany.isPending}
        onSubmit={handleReject}
        onCancel={() => setRejecting([])}
        afterClose={focusAfterDialog}
      />
    </>
  )
}
