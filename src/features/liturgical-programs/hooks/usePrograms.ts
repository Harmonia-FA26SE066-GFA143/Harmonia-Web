import { keepPreviousData, useQueries, useQuery } from '@tanstack/react-query'
import { useEffect } from 'react'
import { vietnamNow, vietnamToday } from '@/lib/api/dates'
import { getProgram, getSongCredits, listPrograms } from '../api/programsApi'
import type { EventPage } from '../api/eventsApi'
import { rememberedProgramId, rememberProgram } from '../pickedProgram'
import type { EventFilters, LiturgicalProgram } from '../types'

// Programs of the Choir Director pages. Song-list changes invalidate this key too, since rows show the list status.
const programsKey = ['liturgical-programs'] as const

/** One page of programs; the previous page stays visible while the next one loads. */
export function usePrograms(filters: EventFilters, page: EventPage) {
  return useQuery({
    queryKey: [...programsKey, 'list', filters, page],
    queryFn: () => listPrograms(filters, page),
    placeholderData: keepPreviousData,
  })
}

/**
 * Published programs from today on, earliest first, for the program pickers.
 * ponytail: first page of 100 only; page or search in the picker if a parish ever plans further ahead.
 */
export function useUpcomingPrograms() {
  const filters: EventFilters = { fromDate: vietnamToday(), status: 'published' }
  return useQuery({
    queryKey: [...programsKey, 'upcoming', filters],
    queryFn: async () => (await listPrograms(filters, { pageNumber: 1, pageSize: 100 })).items,
  })
}

/** The nearest published program still to come (date and hour after now), or undefined. */
export function useNextProgram() {
  const programs = useUpcomingPrograms()
  const now = vietnamNow()
  return (programs.data ?? [])
    .filter((program) => program.status === 'published' && `${program.date}T${program.time.slice(0, 5)}` > now)
    .toSorted((a, b) => `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`))[0]
}

/**
 * The program of a page with a program picker: the one named in the URL, read by id when it is not in the upcoming
 * list (already celebrated), and the next upcoming one only when the URL names none. Another program never takes the
 * place of the one asked for: `missing` says the backend has no published event with that id.
 */
export function usePickedProgram(requestedId: string | null) {
  const programs = useUpcomingPrograms()
  const listed = requestedId ? programs.data?.find((program) => program.id === requestedId) : undefined
  const lookedUp = Boolean(requestedId) && programs.data !== undefined && !listed
  // The key of useProgram, so the detail page and the picker pages share one answer.
  const lookup = useQuery({ queryKey: [...programsKey, requestedId], queryFn: () => getProgram(requestedId ?? ''), enabled: lookedUp })
  // Without one in the link, the Mass chosen on another page of the area, while it is still upcoming (owner 2026-12-19).
  const remembered = requestedId ? undefined : programs.data?.find((program) => program.id === rememberedProgramId())
  const program: LiturgicalProgram | undefined = requestedId ? (listed ?? lookup.data ?? undefined) : (remembered ?? programs.data?.[0])
  // A Mass named in the link is a choice: the other pages open on it too. The nearest one shown by default is not.
  const chosen = requestedId && program?.id === requestedId ? requestedId : undefined
  useEffect(() => {
    if (chosen) rememberProgram(chosen)
  }, [chosen])
  const upcoming = programs.data ?? []
  return {
    programs,
    lookup,
    program,
    /** The picker's programs: the upcoming ones, after the past one when that is the one shown. */
    options: program && lookedUp ? [program, ...upcoming] : upcoming,
    looking: lookedUp && lookup.isPending,
    missing: lookedUp && lookup.data === null,
  }
}

/** An empty id loads nothing (a caller with no program yet). */
export function useProgram(id: string) {
  return useQuery({ queryKey: [...programsKey, id], queryFn: () => getProgram(id), enabled: Boolean(id) })
}

/** Several programs by id (same cache as `useProgram`), e.g. past ones a list names but the upcoming pickers lack. */
export function useProgramsById(ids: readonly string[]) {
  return useQueries({
    queries: ids.map((id) => ({ queryKey: [...programsKey, id], queryFn: () => getProgram(id) })),
    combine: (results) => results.flatMap((result) => (result.data ? [result.data] : [])),
  })
}

/** Composer, lyricist and material count of a listed song; they rarely change while a list is read. */
export function useSongCredits(songId?: string) {
  return useQuery({
    queryKey: ['songs', 'credits', songId],
    queryFn: () => getSongCredits(songId ?? ''),
    enabled: Boolean(songId),
    staleTime: 5 * 60_000,
  })
}
