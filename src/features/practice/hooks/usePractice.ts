import { useMemo } from 'react'
import { useUpcomingPrograms } from '@/features/liturgical-programs'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  commentSubmission,
  createAssignment,
  deleteAssignment,
  updateAssignment,
  type AssignmentEdit,
  getSubmission,
  listAssignments,
  listAssignmentSubmissions,
  listPreparationProgress,
  listSubmissions,
  reviewSubmission,
  scoreSubmission,
  type UpcomingEvent,
  type SubmissionPage,
} from '../api/practiceApi'
import type { AssignmentValues, PracticeStatus, ReviewResult } from '../types'

const practiceKey = ['practice'] as const

/**
 * One page of submissions: the review queue across assignments, or those of `assignmentId`. The previous page stays
 * visible while the next one loads; reviews reload it with the rest of the practice data.
 */
export function useSubmissions(status: PracticeStatus | undefined, page: SubmissionPage, assignmentId?: string) {
  return useQuery({
    queryKey: [...practiceKey, 'submissions', assignmentId, status, page],
    queryFn: () => (assignmentId ? listAssignmentSubmissions(assignmentId, status, page) : listSubmissions(status, page)),
    placeholderData: keepPreviousData,
  })
}

/** One page of the assignments given, all or those of one event and/or one song. */
export function useAssignments(eventId: string | undefined, page: SubmissionPage, songId?: string) {
  return useQuery({
    queryKey: [...practiceKey, 'assignments', eventId, page, songId],
    queryFn: () => listAssignments(eventId, page, songId),
    placeholderData: keepPreviousData,
  })
}

/** Loads every page of the assignments given, all or those of one event; none is silently omitted by the paging limit. */
export function useAllAssignments(eventId?: string) {
  return useQuery({
    queryKey: [...practiceKey, 'assignments', 'all', eventId],
    queryFn: async () => {
      const pageSize = 100
      const first = await listAssignments(eventId, { pageNumber: 1, pageSize })
      const rest = await Promise.all(
        Array.from({ length: Math.max(0, first.totalPages - 1) }, (_, index) =>
          listAssignments(eventId, { pageNumber: index + 2, pageSize }),
        ),
      )
      const items = [...first.items, ...rest.flatMap((page) => page.items)]
      return { items, totalCount: first.totalCount }
    },
  })
}

/** Fetched when the review opens: the signed audio URL of the list may have expired. */
export function useSubmission(id?: string) {
  return useQuery({
    queryKey: [...practiceKey, 'submission', id],
    queryFn: () => getSubmission(id ?? ''),
    enabled: Boolean(id),
    staleTime: 0,
  })
}

/** Reads a submission now, for a fresh signed audio URL right before playback (the URL expires). */
export function useFetchSubmission() {
  const queryClient = useQueryClient()
  return (id: string) => queryClient.fetchQuery({ queryKey: [...practiceKey, 'submission', id], queryFn: () => getSubmission(id), staleTime: 0 })
}

/** Reloads the queue and the open submission after every attempt: a refusal usually means it changed meanwhile. */
function usePracticeChange<TVariables>(mutationFn: (variables: TVariables) => Promise<void>) {
  const queryClient = useQueryClient()
  return useMutation({ mutationFn, onSettled: () => queryClient.invalidateQueries({ queryKey: practiceKey }) })
}

/**
 * "Đạt" from a row of the queue (brief §12.9): the row shows its ✓ for `holdMs` before the queue reloads and the row
 * leaves it; a refusal reloads at once.
 */
export function usePassSubmission(holdMs = 900) {
  const queryClient = useQueryClient()
  const reload = () => queryClient.invalidateQueries({ queryKey: practiceKey })
  return useMutation({
    mutationFn: (id: string) => reviewSubmission(id, { result: 'passed' }),
    onSuccess: () => {
      setTimeout(reload, holdMs)
    },
    onError: reload,
  })
}

export const useReviewSubmission = () =>
  usePracticeChange(({ id, result, comment }: { id: string; result: ReviewResult; comment?: string }) =>
    reviewSubmission(id, { result, comment }),
  )

/** Nothing is stored, so nothing is reloaded. */
export const useScoreSubmission = () => useMutation({ mutationFn: (id: string) => scoreSubmission(id) })

export const useCommentSubmission = () =>
  usePracticeChange(({ id, comment, result }: { id: string; comment: string; result?: ReviewResult }) =>
    commentSubmission(id, { comment, result }),
  )

/** An edited or withdrawn assignment refreshes "Bài đã giao" and the preparation counts, like a new one. */
function useAssignmentMutation<TVariables>(mutationFn: (variables: TVariables) => Promise<void>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn,
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: [...practiceKey, 'assignments'] })
      queryClient.invalidateQueries({ queryKey: [...practiceKey, 'preparation-progress'] })
      queryClient.invalidateQueries({ queryKey: ['liturgical-events', 'preparation'] })
    },
  })
}

export const useUpdateAssignment = () =>
  useAssignmentMutation(({ id, values }: { id: string; values: AssignmentEdit }) => updateAssignment(id, values))

export const useDeleteAssignment = () => useAssignmentMutation((id: string) => deleteAssignment(id))

/** A new assignment shows under "Bài đã giao". */
export function useCreateAssignment() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (values: AssignmentValues) => createAssignment(values),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [...practiceKey, 'assignments'] })
      queryClient.invalidateQueries({ queryKey: [...practiceKey, 'preparation-progress'] })
      queryClient.invalidateQueries({ queryKey: ['liturgical-events', 'preparation'] })
    },
  })
}

/**
 * The upcoming published events an assignment can belong to: the list every other director page reads, limited by
 * the backend to the choirs the director directs. `GET /api/schedule/events` answers the whole parish, and an
 * assignment for an event the choir does not serve is refused (CHOIR_NOT_SERVING_EVENT).
 */
export function useUpcomingEvents() {
  const programs = useUpcomingPrograms()
  const data = useMemo(
    () => programs.data?.map((program): UpcomingEvent => ({ id: program.id, eventDate: program.date, time: program.time, title: program.eventName, locationName: program.locationName })),
    [programs.data],
  )
  return { ...programs, data }
}

export function usePreparationProgress(eventId?: string) {
  return useQuery({
    queryKey: [...practiceKey, 'preparation-progress', eventId],
    queryFn: () => listPreparationProgress(eventId ?? ''),
    enabled: Boolean(eventId),
  })
}

