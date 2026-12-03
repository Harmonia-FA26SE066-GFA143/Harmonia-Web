import { useQuery } from '@tanstack/react-query'
import { listJoinRequests } from '../api/joinRequestsApi'

export const joinRequestsKey = ['choir-join-requests'] as const

/** Pending members' requests, for the navigation badge (a one-row page, as the other counts). */
export function usePendingJoinRequestCount() {
  return useQuery({
    queryKey: [...joinRequestsKey, 'count'],
    queryFn: () => listJoinRequests({ status: 'Pending', isInvitation: false }, { pageNumber: 1, pageSize: 1 }),
    retry: false,
  }).data?.totalCount
}
