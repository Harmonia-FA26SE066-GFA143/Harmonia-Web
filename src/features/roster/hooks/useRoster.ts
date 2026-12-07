import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  addAssignment,
  finalizeRoster,
  reopenRoster,
  finalizeWholeService,
  getEventRequirements,
  getPersonnelRequirements,
  getRoster,
  getShortages,
  removeAssignment,
  replaceAssignment,
  saveEventRequirements,
  savePersonnelRequirements,
  sendRosterNotifications,
  suggestRoster,
  updateAssignmentNote,
  type NewAssignment,
} from '../api/rosterApi'
import type { PersonnelRequirement } from '../types'

// Everything of a program sits under one key, so any change reloads its roster, shortages and requirements.
const rosterKey = (programId: string) => ['roster', programId] as const

/** `null` while the program has no roster yet. */
export function useRoster(programId?: string) {
  return useQuery({
    queryKey: rosterKey(programId ?? ''),
    queryFn: () => getRoster(programId ?? ''),
    enabled: Boolean(programId),
  })
}

export function useShortages(programId?: string) {
  return useQuery({
    queryKey: [...rosterKey(programId ?? ''), 'shortages'],
    queryFn: () => getShortages(programId ?? ''),
    enabled: Boolean(programId),
  })
}

const requirementsQuery = (programId: string, songListItemId?: string) => ({
  queryKey: [...rosterKey(programId), 'requirements', songListItemId ?? 'whole-service'],
  queryFn: () => (songListItemId ? getPersonnelRequirements(songListItemId) : getEventRequirements(programId)),
})

/** Requirements of one song of the approved list, or of the whole service when no song is given. */
export function usePersonnelRequirements(programId: string, songListItemId?: string) {
  return useQuery(requirementsQuery(programId, songListItemId))
}

/** Requirements of several songs at once, sharing the cache of each song's StaffingCard. */
export function useSongRequirements(programId: string, songListItemIds: string[]) {
  return useQueries({ queries: songListItemIds.map((id) => requirementsQuery(programId, id)) })
}

function useRosterChange<TVariables, TResult>(programId: string, mutationFn: (variables: TVariables) => Promise<TResult>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn,
    // Also after a refusal: it usually means the roster changed elsewhere meanwhile.
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: rosterKey(programId) })
      queryClient.invalidateQueries({ queryKey: ['liturgical-events', 'preparation', programId] })
    },
  })
}

export const useSavePersonnelRequirements = (programId: string, songListItemId?: string) =>
  useRosterChange(programId, (rows: PersonnelRequirement[]) =>
    songListItemId ? savePersonnelRequirements(songListItemId, rows) : saveEventRequirements(programId, rows),
  )

export const useSuggestRoster = (programId: string) => useRosterChange(programId, () => suggestRoster(programId))

export const useAddAssignment = (programId: string) =>
  useRosterChange(programId, (values: Omit<NewAssignment, 'eventId'>) => addAssignment({ eventId: programId, ...values }))

export const useReplaceAssignment = (programId: string) =>
  useRosterChange(programId, ({ assignmentId, memberId }: { assignmentId: string; memberId: string }) =>
    replaceAssignment(assignmentId, memberId),
  )

export const useRemoveAssignment = (programId: string) =>
  useRosterChange(programId, (assignmentId: string) => removeAssignment(assignmentId))

export const useUpdateAssignmentNote = (programId: string) =>
  useRosterChange(programId, ({ assignmentId, note }: { assignmentId: string; note: string }) => updateAssignmentNote(assignmentId, note))

export const useFinalizeWholeService = (programId: string) =>
  useRosterChange(programId, (rosterId: string) => finalizeWholeService(rosterId))

export const useFinalizeRoster = (programId: string) =>
  useRosterChange(programId, (rosterId: string) => finalizeRoster(rosterId))

export const useReopenRoster = (programId: string) => useRosterChange(programId, (rosterId: string) => reopenRoster(rosterId))

/** The backend stamps `notifiedAt` on every line it announces (RosterService.cs:331), so the roster is read again. */
export const useSendRosterNotifications = (programId: string) =>
  useRosterChange(programId, ({ rosterId, memberIds }: { rosterId: string; memberIds: string[] }) =>
    sendRosterNotifications(rosterId, memberIds),
  )
