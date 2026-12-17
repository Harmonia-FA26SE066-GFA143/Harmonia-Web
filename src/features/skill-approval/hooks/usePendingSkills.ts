import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { approveSkill, approveSkills, assignSkill, listPendingSkills, rejectSkill, revokeSkill, type PendingSkillPage } from '../api/memberSkillsApi'

const pendingKey = ['skill-approval', 'pending'] as const

/** One page of pending declarations; the previous page stays visible while the next one loads. */
export function usePendingSkills(page: PendingSkillPage) {
  return useQuery({
    queryKey: [...pendingKey, page],
    queryFn: () => listPendingSkills(page),
    placeholderData: keepPreviousData,
  })
}

/**
 * Reloads the pending list after every attempt: a decision removes the row, and a refusal usually means another
 * Choir Director already decided it. Approved skills also change the member lists of other pages.
 */
function useReview<TVariables, TData = void>(mutationFn: (variables: TVariables) => Promise<TData>, alsoReload: readonly (readonly string[])[] = []) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn,
    onSettled: () =>
      Promise.all(
        [pendingKey, ['choir-members'], ['member-profiles'], ...alsoReload].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      ),
  })
}

export const useApproveSkill = () => useReview((id: string) => approveSkill(id))

export const useRejectSkill = () => useReview(({ id, reason }: { id: string; reason: string }) => rejectSkill(id, reason))

/** Rejects several declarations of one member with the same reason; each is decided on its own. */
export const useRejectSkills = () =>
  useReview(async ({ ids, reason }: { ids: string[]; reason: string }) => {
    const outcomes = await Promise.allSettled(ids.map((id) => rejectSkill(id, reason)))
    const rejected = outcomes.filter((outcome) => outcome.status === 'fulfilled').length
    const failed = outcomes.length - rejected
    return { rejected, failed }
  })

/**
 * Revoking also removes the member's lines for that skill on upcoming rosters and reopens a finalized one
 * (MemberSkillService.cs:341-352), so the roster and preparation screens reload too.
 */
export const useRevokeSkill = () =>
  useReview(({ id, reason }: { id: string; reason: string }) => revokeSkill(id, reason), [
    ['roster'],
    ['liturgical-events', 'preparation'],
    ['practice', 'preparation-progress'],
  ])

export const useApproveSkills = () => useReview((ids: string[]) => approveSkills(ids))

export const useAssignSkill = () => useReview(({ memberId, skillId }: { memberId: string; skillId: string }) => assignSkill(memberId, skillId))
