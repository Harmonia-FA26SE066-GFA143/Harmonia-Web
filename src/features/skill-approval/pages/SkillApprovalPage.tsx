import { App } from 'antd'
import { useEffect, useRef, useState } from 'react'
import { pageFrom, useUrlParams } from '@/shared/hooks/useUrlParams'
import { AnimatedSwap } from '@/shared/motion'
import { AllDone, CANCEL_LABEL, EmptyState, ErrorState, PageHeader, SectionSkeleton, voicePartName } from '@/shared/ui'
import { PendingSkillTable } from '../components/PendingSkillTable'
import { RejectSkillModal } from '../components/RejectSkillModal'
import { useApproveSkill, useApproveSkills, usePendingSkills, useRejectSkill } from '../hooks/usePendingSkills'
import { isStaleReview, reviewErrorMessage } from '../skillReviewErrors'
import type { PendingSkill } from '../types'

// The most bulk-approve takes (ApproveMemberSkillsRequestValidator.cs:11), so a member's group on screen is approved
// in one call, and fewer members straddle two pages.
const pageSize = 50

/** The next declaration to decide, or the results area when none is left. */
function focusNextDeclaration(results: HTMLElement | null) {
  const next = results?.querySelector<HTMLElement>('[data-action="approve"]:not([disabled])')
  if (next) next.focus()
  else results?.focus()
}

/**
 * Choir Director: skills members declared in the mobile app, waiting for review (FE-25, `/api/member-skills`),
 * grouped by member profile. Each one is approved or rejected with a reason, or all of a member's at once; the
 * backend notifies the member. Decided declarations leave the list: the backend offers no history to the Director.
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
  const [rejecting, setRejecting] = useState<PendingSkill>()
  const results = useRef<HTMLElement>(null)
  const decided = useRef(false)
  const [decisions, setDecisions] = useState(0)

  const total = pending.data?.totalCount ?? 0
  // Deciding the only row of a later page would leave it empty: show the page before.
  const afterDecision = () => {
    if (page > 1 && pending.data?.items.length === 1) setPage(page - 1)
  }

  // The decided row is gone, so the focus would drop to the page: it goes to the next declaration once the list has
  // changed, and again after the dialog has closed (Ant Design gives the focus back to the row's button then).
  useEffect(() => {
    if (decisions > 0) focusNextDeclaration(results.current)
  }, [decisions])
  const focusAfterDialog = () => {
    if (!decided.current) return
    decided.current = false
    focusNextDeclaration(results.current)
  }

  const handleApprove = (skill: PendingSkill) => {
    modal.confirm({
      title: 'Duyệt kỹ năng?',
      content: `${skill.memberName} sẽ được ghi nhận ${voicePartName(skill.skillName)} để dùng trong phân công. Nếu cần, bạn vẫn có thể thu hồi sau trong hồ sơ ca viên.`,
      okText: 'Duyệt',
      cancelText: CANCEL_LABEL,
      afterClose: focusAfterDialog,
      onOk: () =>
        approve
          .mutateAsync(skill.id)
          .then(() => {
            message.success(`Đã duyệt ${voicePartName(skill.skillName)} của ${skill.memberName}.`)
            decided.current = true
            setDecisions((count) => count + 1)
            afterDecision()
          })
          .catch((error: Error) => message.error(reviewErrorMessage(error, 'Không thể duyệt kỹ năng. Vui lòng thử lại.'))),
    })
  }

  // All of one member's declarations on this page; each is reviewed on its own (ApproveMemberSkillsResponse), so
  // some may pass while others fail.
  const handleApproveMember = (group: PendingSkill[]) => {
    const [{ memberName }] = group
    modal.confirm({
      title: `Duyệt cả ${group.length} kỹ năng của ${memberName}?`,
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
            if (page > 1 && pending.data?.items.length === group.length) setPage(page - 1)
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
    if (!rejecting || reject.isPending) return
    reject.mutate(
      { id: rejecting.id, reason },
      {
        onSuccess: () => {
          message.success(`Đã từ chối ${voicePartName(rejecting.skillName)} của ${rejecting.memberName}.`)
          decided.current = true
          setDecisions((count) => count + 1)
          setRejecting(undefined)
          afterDecision()
        },
        onError: (error) => {
          message.error(reviewErrorMessage(error, 'Không thể từ chối kỹ năng. Vui lòng thử lại.'))
          // Nothing left to reject; otherwise the modal stays open with the reason entered.
          if (isStaleReview(error)) setRejecting(undefined)
        },
      },
    )
  }

  return (
    <>
      <PageHeader
        title="Duyệt bè & kỹ năng"
        description="Ca viên khai báo kỹ năng trên ứng dụng; kỹ năng chờ duyệt được gom theo từng ca viên. Duyệt từng kỹ năng, hoặc cả các kỹ năng của một ca viên; từ chối thì kèm lý do. Ca viên sẽ nhận được thông báo."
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
            {/* The queue's size as a waiting band; it leaves with the last declaration (artifact SkillApprovalPage). */}
            <p className="ct-waiting hm-attention-once" aria-live="polite">
              <b>{total}</b> kỹ năng chờ duyệt
            </p>
            <AnimatedSwap swapKey={page} direction="up">
              <PendingSkillTable
                skills={pending.data.items}
                page={page}
                pageSize={pageSize}
                total={total}
                loading={pending.isPlaceholderData}
                busyId={approve.isPending ? approve.variables : undefined}
                onPageChange={setPage}
                onApprove={handleApprove}
                onReject={setRejecting}
                busyMemberId={approveMany.isPending ? pending.data.items.find((skill) => skill.id === approveMany.variables?.[0])?.memberId : undefined}
                onApproveMember={handleApproveMember}
              />
            </AnimatedSwap>
          </>
        )}
      </section>

      <RejectSkillModal
        skill={rejecting}
        saving={reject.isPending}
        onSubmit={handleReject}
        onCancel={() => setRejecting(undefined)}
        afterClose={focusAfterDialog}
      />
    </>
  )
}
