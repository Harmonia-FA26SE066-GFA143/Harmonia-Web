import { apiRequest } from '@/lib/api/client'
import { toQuery, type PagedList } from '@/lib/api/paging'
import type { PendingSkill } from '../types'

// `/api/member-skills` (Harmonia-BE MemberSkillsController): the Choir Director reads the pending declarations,
// oldest first, with the evidence the member attached (BE 9b1f587), and approves or rejects each one. The member is
// notified of the decision.

export interface PendingSkillPage {
  pageNumber: number
  pageSize: number
}

interface MemberSkillDetailDto {
  id: string
  memberId: string
  memberFullName: string
  skillName: string
  categoryName: string
  declaredAt: string
  evidence: { type: 'Voice' | 'Clip'; fileName: string; url: string } | null
}

const toPendingSkill = ({ id, memberId, memberFullName, skillName, categoryName, declaredAt, evidence }: MemberSkillDetailDto): PendingSkill => ({
  id,
  memberId,
  memberName: memberFullName,
  skillName,
  categoryName,
  declaredAt,
  evidence: evidence ? { kind: evidence.type === 'Voice' ? 'voice' : 'clip', fileName: evidence.fileName, url: evidence.url } : undefined,
})

export async function listPendingSkills(page: PendingSkillPage): Promise<PagedList<PendingSkill>> {
  const result = await apiRequest<PagedList<MemberSkillDetailDto>>(`/api/member-skills/pending${toQuery({ ...page })}`)
  return { ...result, items: result.items.map(toPendingSkill) }
}

/** One refused row of `POST /api/member-skills/bulk-approve` (`MemberSkillReviewFailureDto`). */
export interface SkillReviewFailure {
  id: string
  code: string
}

/**
 * Approves several Pending declarations; each is reviewed on its own, so some may pass while others fail
 * (`ApproveMemberSkillsResponse`, MemberSkillService.ApproveManyAsync).
 */
export async function approveSkills(ids: string[]): Promise<{ approved: number; failed: SkillReviewFailure[] }> {
  const result = await apiRequest<{ approved: unknown[]; failed: SkillReviewFailure[] }>('/api/member-skills/bulk-approve', {
    method: 'POST',
    body: JSON.stringify({ ids }),
  })
  return { approved: result.approved.length, failed: result.failed }
}

/**
 * Records a skill the Choir Director heard themselves: saved as Approved at once and the member is notified
 * (`POST /api/member-skills/assign`, MemberSkillService.AssignAsync).
 */
export async function assignSkill(memberId: string, skillId: string): Promise<{ id: string; name: string }> {
  const dto = await apiRequest<{ id: string; skillName: string }>('/api/member-skills/assign', {
    method: 'POST',
    body: JSON.stringify({ memberId, skillId }),
  })
  return { id: dto.id, name: dto.skillName }
}

export async function approveSkill(id: string): Promise<void> {
  await apiRequest<unknown>(`/api/member-skills/${id}/approve`, { method: 'PATCH' })
}

/**
 * Takes back an approved skill (PATCH api/member-skills/{id}/revoke, MemberSkillsController.cs:93-98): the reason is
 * required (≤ 500), the member and the lead directors of affected events are notified (MemberSkillService.cs:182-207).
 */
export async function revokeSkill(id: string, reason: string): Promise<void> {
  await apiRequest<unknown>(`/api/member-skills/${id}/revoke`, { method: 'PATCH', body: JSON.stringify({ reason }) })
}

/** The reason is required and shown to the member (RejectMemberSkillRequestValidator: ≤ 500). */
export async function rejectSkill(id: string, reason: string): Promise<void> {
  await apiRequest<unknown>(`/api/member-skills/${id}/reject`, { method: 'PATCH', body: JSON.stringify({ reason }) })
}
