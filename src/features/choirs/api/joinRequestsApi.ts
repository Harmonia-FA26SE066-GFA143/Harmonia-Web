import { apiRequest } from '@/lib/api/client'
import { toQuery, type PagedList } from '@/lib/api/paging'

// `/api/choir-join-requests` (Harmonia-BE ChoirJoinRequestsController, ChoirJoinRequestService). A member asks to join
// or move to a choir (answered by that choir's director or the Admin), or a director invites a member (answered by the
// member in the mobile app; the director may withdraw it). The list holds only the caller's choirs for a director.

export type JoinRequestStatus = 'Pending' | 'Approved' | 'Rejected' | 'Cancelled'

export interface JoinRequest {
  id: string
  memberId: string
  memberFullName: string
  /** Set on a transfer request: the choir the member is in now. */
  currentChoirName: string | null
  choirId: string
  choirName: string
  /** Sent by the choir's director; the member answers it. */
  isInvitation: boolean
  status: JoinRequestStatus
  message: string | null
  rejectReason: string | null
  reviewedAt: string | null
  createdAt: string
}

export interface JoinRequestFilters {
  status?: JoinRequestStatus
  isInvitation?: boolean
}

/** Newest first. */
export function listJoinRequests(filters: JoinRequestFilters, page: { pageNumber: number; pageSize: number }): Promise<PagedList<JoinRequest>> {
  return apiRequest<PagedList<JoinRequest>>(`/api/choir-join-requests${toQuery({ ...filters, ...page })}`)
}

/** Moves the member into the choir; their other pending requests close (ChoirJoinRequestService.ApproveAsync). */
export async function approveJoinRequest(id: string): Promise<void> {
  await apiRequest<unknown>(`/api/choir-join-requests/${id}/approve`, { method: 'POST' })
}

/** A member's request needs a reason (CHOIR_JOIN_REQUEST_REJECT_REASON_REQUIRED), ≤ 500 characters. */
export async function rejectJoinRequest(id: string, reason: string): Promise<void> {
  await apiRequest<unknown>(`/api/choir-join-requests/${id}/reject`, { method: 'POST', body: JSON.stringify({ reason }) })
}

/** Rows of a bulk answer the backend refused, each with its error code (`ChoirJoinRequestFailureDto`). */
export interface JoinRequestReviewResult {
  succeeded: number
  failed: { id: string; code: string }[]
}

// The backend takes at most 50 rows per call (Approve/RejectChoirJoinRequestsRequestValidator.cs), answered one by one
// in the order sent (ChoirJoinRequestService.cs:163-190); a longer list is sent in consecutive batches.
async function inBatches<T>(rows: T[], send: (batch: T[]) => Promise<{ succeeded: unknown[]; failed: { id: string; code: string }[] }>) {
  const result: JoinRequestReviewResult = { succeeded: 0, failed: [] }
  for (let start = 0; start < rows.length; start += 50) {
    const answer = await send(rows.slice(start, start + 50))
    result.succeeded += answer.succeeded.length
    result.failed.push(...answer.failed)
  }
  return result
}

/** Approves several members' requests (POST bulk-approve, ChoirJoinRequestsController.cs:37-42). */
export function approveJoinRequests(ids: string[]): Promise<JoinRequestReviewResult> {
  return inBatches(ids, (batch) =>
    apiRequest('/api/choir-join-requests/bulk-approve', { method: 'POST', body: JSON.stringify({ ids: batch }) }),
  )
}

/** Rejects several requests with the same reason, required per row, ≤ 500 (POST bulk-reject, :44-49). */
export function rejectJoinRequests(ids: string[], reason: string): Promise<JoinRequestReviewResult> {
  return inBatches(ids, (batch) =>
    apiRequest('/api/choir-join-requests/bulk-reject', { method: 'POST', body: JSON.stringify({ items: batch.map((id) => ({ id, reason })) }) }),
  )
}

/** Withdraws an invitation the choir sent (the creator cancels). */
export async function cancelJoinRequest(id: string): Promise<void> {
  await apiRequest<unknown>(`/api/choir-join-requests/${id}/cancel`, { method: 'POST' })
}
