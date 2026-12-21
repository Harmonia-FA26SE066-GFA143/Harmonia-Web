import { useMemo } from 'react'
import { useUpcomingPrograms } from '@/features/liturgical-programs'
import { keepPreviousData, useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  commentSubmission,
  createAssignment,
  deleteAssignment,
  updateAssignment,
  type AssignmentEdit,
  getMeasureStatistics,
  getSubmission,
  listAssignments,
  listAssignmentSubmissions,
  listPreparationProgress,
  listSubmissions,
  reviewSubmission,
  scoreSubmission,
  type UpcomingEvent,
  type PracticeFilters,
  type SubmissionPage,
} from '../api/practiceApi'
import type { AssignmentValues, PracticeStatus, ReviewResult } from '../types'

const practiceKey = ['practice'] as const

/**
 * One page of submissions: the review queue across assignments, or those of `assignmentId`. The previous page stays
 * visible while the next one loads; reviews reload it with the rest of the practice data.
 */
export function useSubmissions(
  status: PracticeStatus | undefined,
  page: SubmissionPage,
  assignmentId?: string,
  filters: Omit<PracticeFilters, 'songId'> = {},
) {
  return useQuery({
    queryKey: [...practiceKey, 'submissions', assignmentId, status, page, filters],
    queryFn: () =>
      assignmentId ? listAssignmentSubmissions(assignmentId, status, page, filters.keyword) : listSubmissions(status, page, filters),
    placeholderData: keepPreviousData,
  })
}

/** One page of the assignments given, all or those of one event and/or one song. */
export function useAssignments(eventId: string | undefined, page: SubmissionPage, filters: PracticeFilters = {}) {
  return useQuery({
    queryKey: [...practiceKey, 'assignments', eventId, page, filters],
    queryFn: () => listAssignments(eventId, page, filters),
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

/**
 * Recordings waiting for a grade on the assignments of one Mass: the backend lists the queue without its Mass, so each
 * assignment of the Mass is counted (each member's newest attempt, as in the queue). Undefined until every count is in.
 */
export function usePendingSubmissionCount(eventId: string) {
  const assignments = useAllAssignments(eventId)
  const page = { pageNumber: 1, pageSize: 1 }
  return useQueries({
    queries: (assignments.data?.items ?? []).map(({ id }) => ({
      // The key of `useSubmissions` for the same page, so a review reloads it with the rest.
      queryKey: [...practiceKey, 'submissions', id, 'submitted', page, {}],
      queryFn: () => listAssignmentSubmissions(id, 'submitted', page),
    })),
    combine: (results) =>
      assignments.data && results.every((result) => result.isSuccess)
        ? results.reduce((sum, result) => sum + (result.data?.totalCount ?? 0), 0)
        : undefined,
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

/** Reloads the queue and the open submission after every attempt: a refusal usually means it changed meanwhile. */
function usePracticeChange<TVariables>(mutationFn: (variables: TVariables) => Promise<void>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn,
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: practiceKey })
      // A passed submission counts in the program's preparation (EventPreparationService.cs:60-62, audit G3).
      queryClient.invalidateQueries({ queryKey: ['liturgical-events', 'preparation'] })
    },
  })
}

export const useReviewSubmission = () =>
  usePracticeChange(({ id, result, comment }: { id: string; result: ReviewResult; comment?: string }) =>
    reviewSubmission(id, { result, comment }),
  )

const measureStatisticsKey = [...practiceKey, 'measure-statistics'] as const

/** The score is not stored, but the measures it found are (BE ee471be), so the map of weak passages is reloaded. */
export function useScoreSubmission() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => scoreSubmission(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: measureStatisticsKey }),
  })
}

/** Waits until the song, the score and the voice part are all chosen. */
export function useMeasureStatistics(query?: Parameters<typeof getMeasureStatistics>[0]) {
  return useQuery({
    queryKey: [...measureStatisticsKey, query],
    queryFn: () => getMeasureStatistics(query!),
    enabled: Boolean(query),
  })
}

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

