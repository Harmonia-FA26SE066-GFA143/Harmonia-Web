import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import {
  countUnreadNotifications,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../api/notificationsApi'

const notificationsKey = ['notifications'] as const
const pageSize = 10

/**
 * Unread count for the header badge. ponytail: polled every minute and on window focus instead of the backend's
 * SignalR hub (`/hubs/notifications`); the notes page already listens there (`useDirectorNotesLive`), so hoist that
 * connection into the shell when notices must appear at once.
 */
export function useUnreadNotificationCount() {
  const count = useQuery({
    queryKey: [...notificationsKey, 'unread-count'],
    queryFn: countUnreadNotifications,
    refetchInterval: 60_000,
  })
  useRefreshOnNewNotices(count.data)
  return count
}

/**
 * What another person's action may have changed for this account: an event cancelled or moved, a rehearsal changed, a
 * choir or a list decided. Only the queries on screen refetch; the rest are marked stale.
 */
const affectedByNotices = [
  ['liturgical-events'],
  ['liturgical-programs'],
  ['rehearsals'],
  ['participation'],
  ['roster'],
  ['practice'],
  ['choirs'],
  ['song-lists'],
  ['song-list-review'],
  ['director-nominations'],
  ['choir-join-requests'],
  ['skill-approval'],
] as const

/**
 * Audit G8: a new notification means someone else changed something this account sees (EventCancelled deletes its
 * future rehearsals, EventRescheduled resets the answers…), so the related data is read again at once instead of on
 * the next focus. The first count is the baseline, not news. ponytail: refreshes every related area on any new
 * notice; read the newest notices' types to narrow it if the refetches ever cost too much.
 */
function useRefreshOnNewNotices(unread: number | undefined) {
  const queryClient = useQueryClient()
  const last = useRef<number | undefined>(undefined)
  useEffect(() => {
    if (unread === undefined) return
    const previous = last.current
    last.current = unread
    // Any change, not only a rise: a notice read and a new one arriving in the same minute would cancel out, and the
    // mark-read mutations refetch the count at once, so every arrival still moves it.
    if (previous !== undefined && unread !== previous) {
      for (const queryKey of affectedByNotices) void queryClient.invalidateQueries({ queryKey: [...queryKey] })
    }
  }, [unread, queryClient])
}

/** Newest first, ten at a time; loaded while the list is open. */
export function useNotificationList(enabled: boolean) {
  return useInfiniteQuery({
    queryKey: [...notificationsKey, 'list'],
    queryFn: ({ pageParam }) => listNotifications(pageParam, pageSize),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.pageNumber < last.totalPages ? last.pageNumber + 1 : undefined),
    enabled,
  })
}

export function useMarkNotificationRead() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => markNotificationRead(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: notificationsKey }),
  })
}

export function useMarkAllNotificationsRead() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => markAllNotificationsRead(),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: notificationsKey }),
  })
}
