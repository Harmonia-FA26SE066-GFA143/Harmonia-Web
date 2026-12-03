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

/** Withdraws an invitation the choir sent (the creator cancels). */
export async function cancelJoinRequest(id: string): Promise<void> {
  await apiRequest<unknown>(`/api/choir-join-requests/${id}/cancel`, { method: 'POST' })
}
