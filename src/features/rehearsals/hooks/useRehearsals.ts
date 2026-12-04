import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import dayjs from 'dayjs'
import { vietnamToday } from '@/lib/api/dates'
import {
  createRecording,
  deleteRecording,
  deleteRehearsal,
  getDefaultSongs,
  getRehearsal,
  listRecordings,
  listRehearsals,
  saveRehearsal,
  type RehearsalPage,
} from '../api/rehearsalsApi'
import type { RecordingValues, Rehearsal, RehearsalFilters, RehearsalValues } from '../types'

const rehearsalsKey = ['rehearsals'] as const

/** One page of rehearsals; the previous page stays visible while the next one loads. */
export function useRehearsals(filters: RehearsalFilters, page: RehearsalPage) {
  return useQuery({
    queryKey: [...rehearsalsKey, 'list', filters, page],
    queryFn: () => listRehearsals(filters, page),
    placeholderData: keepPreviousData,
  })
}

/** One rehearsal, for a page opened by its link; no id: nothing is fetched. */
export function useRehearsal(id: string | undefined) {
  return useQuery({ queryKey: [...rehearsalsKey, 'detail', id], queryFn: () => getRehearsal(id ?? ''), enabled: Boolean(id) })
}

/**
 * The session as an already loaded schedule list holds it, or undefined. Reads the cache only, never fetches: the
 * detail endpoint (`MemberRehearsalDetailDto`) has no program or choir, the list (`RehearsalDto`) has both.
 */
export function useCachedRehearsal(id: string | undefined): Rehearsal | undefined {
  const queryClient = useQueryClient()
  if (!id) return undefined
  for (const [, data] of queryClient.getQueriesData<unknown>({ queryKey: rehearsalsKey })) {
    const list = Array.isArray(data) ? data : (data as { items?: unknown } | undefined)?.items
    if (!Array.isArray(list)) continue
    const found = (list as Rehearsal[]).find((item) => item.id === id)
    if (found) return found
  }
  return undefined
}

/** Loads every page for a bounded week; no rehearsal is silently omitted by the paging limit. */
export function useAllRehearsals(filters: RehearsalFilters) {
  return useQuery({
    queryKey: [...rehearsalsKey, 'all', filters],
    queryFn: async () => {
      const pageSize = 100
      const first = await listRehearsals(filters, { pageNumber: 1, pageSize })
      const items = [...first.items]
      for (let pageNumber = 2; pageNumber <= first.totalPages; pageNumber += 1) {
        const next = await listRehearsals(filters, { pageNumber, pageSize })
        items.push(...next.items)
      }
      return { items, totalCount: first.totalCount }
    },
  })
}

/**
 * Sessions from 30 days back to 60 days ahead, earliest first, for the attendance picker; with `eventId`, every session
 * of that program too, wherever it falls, so a session just planned for a later Mass is never missing from its link.
 * ponytail: one page of 100 per query; page it if a choir ever plans more in that window.
 */
export function useRecentRehearsals(eventId?: string) {
  const today = dayjs(vietnamToday())
  const filters: RehearsalFilters = {
    fromDate: today.subtract(30, 'day').format('YYYY-MM-DD'),
    toDate: today.add(60, 'day').format('YYYY-MM-DD'),
  }
  return useQuery({
    queryKey: [...rehearsalsKey, 'recent', filters, eventId ?? null],
    queryFn: async () => {
      const page = { pageNumber: 1, pageSize: 100 }
      const [recent, ofProgram] = await Promise.all([
        listRehearsals(filters, page),
        eventId ? listRehearsals({ eventId }, page) : undefined,
      ])
      const byId = new Map([...recent.items, ...(ofProgram?.items ?? [])].map((item) => [item.id, item]))
      return [...byId.values()].toSorted((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt))
    },
  })
}

/** Every attempt reloads the schedule: a refusal may mean the session changed or gained attendance. */
function useRehearsalMutation<TVariables, TData = void>(mutationFn: (variables: TVariables) => Promise<TData>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn,
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: rehearsalsKey })
      queryClient.invalidateQueries({ queryKey: ['liturgical-events', 'preparation'] })
      // Sessions held count in the progress tab (EventPreparationProgressDto.cs:13-19, audit G4).
      queryClient.invalidateQueries({ queryKey: ['practice', 'preparation-progress'] })
    },
  })
}

export const useSaveRehearsal = () =>
  useRehearsalMutation((input: { id?: string; values: RehearsalValues; previous?: Rehearsal }) => saveRehearsal(input))

export const useDeleteRehearsal = () => useRehearsalMutation((id: string) => deleteRehearsal(id))

/** Reads the suggested songs of an event on demand; nothing is saved. */
export const useDefaultSongs = () => useMutation({ mutationFn: (eventId: string) => getDefaultSongs(eventId) })

const recordingsKey = (rehearsalId: string) => [...rehearsalsKey, 'recordings', rehearsalId] as const

/** The takes of a rehearsal; no id (the demo room): nothing is fetched. */
export function useRecordings(rehearsalId: string | undefined) {
  return useQuery({
    queryKey: recordingsKey(rehearsalId ?? ''),
    queryFn: () => listRecordings(rehearsalId ?? ''),
    enabled: Boolean(rehearsalId),
  })
}

export function useCreateRecording(rehearsalId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (values: RecordingValues) => createRecording(rehearsalId, values),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: recordingsKey(rehearsalId) }),
  })
}

export function useDeleteRecording(rehearsalId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (recordingId: string) => deleteRecording(rehearsalId, recordingId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: recordingsKey(rehearsalId) }),
  })
}
