import { ApiError } from '@/lib/api/errors'
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNotificationHub, type HubLiveStatus } from '@/lib/api/notificationHub'
import {
  listConversations,
  listRecipients,
  listThread,
  markConversationRead,
  sendMessage,
  sendNote,
} from '../api/notesApi'
import type { DirectorNoteValues } from '../types'

const notesKey = ['director-notes'] as const
const threadPageSize = 30

export function useConversations() {
  return useQuery({ queryKey: [...notesKey, 'conversations'], queryFn: listConversations })
}

export function useNoteRecipients() {
  return useQuery({ queryKey: [...notesKey, 'recipients'], queryFn: listRecipients })
}

/** Newest first, thirty at a time; the page reverses them and loads older ones on request. */
export function useThread(withUserId: string | undefined) {
  return useInfiniteQuery({
    queryKey: [...notesKey, 'thread', withUserId],
    queryFn: ({ pageParam }) => listThread(withUserId!, { pageNumber: pageParam, pageSize: threadPageSize }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.pageNumber < last.totalPages ? last.pageNumber + 1 : undefined),
    enabled: withUserId !== undefined,
  })
}

export function useSendMessage() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ toUserId, content }: { toUserId: string; content: string }) => sendMessage(toUserId, content),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: notesKey }),
    // A refusal usually means the other person was deactivated meanwhile.
    onError: () => queryClient.invalidateQueries({ queryKey: [...notesKey, 'recipients'] }),
  })
}

/** Parish Priest only. */
export function useSendNote() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (values: DirectorNoteValues) => sendNote(values),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: notesKey }),
    onError: () => queryClient.invalidateQueries({ queryKey: [...notesKey, 'recipients'] }),
  })
}

export function useMarkConversationRead() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (userId: string) => markConversationRead(userId),
    // A dropped connection should not leave the sender without "Đã xem" (audit G11); a refusal is not retried.
    retry: (failures, error) => failures < 2 && !(error instanceof ApiError && error.status < 500),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [...notesKey, 'conversations'] }),
  })
}

export type NotesLiveStatus = HubLiveStatus

/**
 * The chat page's live updates: a pushed message or read receipt only invalidates the cached lists, so the REST answers
 * stay the single source of truth and a missed push is repaired by the next refetch (shared hub, `useNotificationHub`).
 */
export function useDirectorNotesLive(): NotesLiveStatus {
  const queryClient = useQueryClient()
  const refresh = () => void queryClient.invalidateQueries({ queryKey: notesKey })
  return useNotificationHub({ ReceiveDirectorNoteAsync: refresh, ReceiveDirectorNotesReadAsync: refresh }, refresh)
}
