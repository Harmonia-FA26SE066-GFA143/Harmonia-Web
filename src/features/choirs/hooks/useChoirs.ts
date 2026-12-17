import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  addChoirMembers,
  listChoirs,
  listDirectorCandidates,
  listEventChoirs,
  listMembersOfChoir,
  removeChoirMember,
  saveChoir,
  setSubstituteDirector,
  updateEventChoirs,
} from '../api/choirsApi'
import type { ChoirValues, EventChoirsValues } from '../types'

const choirsKey = ['choirs'] as const

/** Admin and Parish Priest: every choir; Choir Director: the choirs they direct. */
export function useChoirs(enabled = true) {
  return useQuery({ queryKey: [...choirsKey, 'list'], queryFn: listChoirs, enabled })
}

export function useDirectorCandidates(enabled = true) {
  return useQuery({ queryKey: ['director-notes', 'recipients'], queryFn: listDirectorCandidates, enabled })
}

export function useMembersOfChoir(choirId?: string) {
  return useQuery({
    queryKey: [...choirsKey, 'members', choirId],
    queryFn: () => listMembersOfChoir(choirId ?? ''),
    enabled: Boolean(choirId),
  })
}

/** The members of several choirs as one list, each member once; `data` waits for every choir. */
export function useMembersOfChoirs(choirIds: string[]) {
  return useQueries({
    queries: choirIds.map((choirId) => ({ queryKey: [...choirsKey, 'members', choirId], queryFn: () => listMembersOfChoir(choirId) })),
    combine: (results) => ({
      data: results.every((result) => result.data !== undefined)
        ? [...new Map(results.flatMap((result) => result.data ?? []).map((member) => [member.memberId, member])).values()]
        : undefined,
      isError: results.some((result) => result.isError),
      isFetching: results.some((result) => result.isFetching),
      refetch: () => results.forEach((result) => result.isError && result.refetch()),
    }),
  })
}

/** Idle without an event id. */
export function useEventChoirs(eventId: string | undefined) {
  return useQuery(eventChoirsQuery(eventId))
}

const eventChoirsQuery = (eventId: string | undefined) => ({
  queryKey: [...choirsKey, 'event', eventId],
  queryFn: () => listEventChoirs(eventId!),
  enabled: Boolean(eventId),
})

/** The choirs of several events, in the order given; shares the cache of `useEventChoirs`. */
export function useEventChoirsOf(eventIds: (string | undefined)[]) {
  return useQueries({ queries: eventIds.map(eventChoirsQuery), combine: (results) => results.map((result) => result.data) })
}

/**
 * Every attempt reloads the choirs: a refusal usually means someone else changed them meanwhile. A member leaving a
 * choir also leaves its upcoming events (ChoirService.cs:738-770: participation and roster lines dropped, a finalized
 * roster reopened), so the screens that show those reload too (audit G2).
 */
function useChoirMutation<TVariables, TResult>(mutationFn: (variables: TVariables) => Promise<TResult>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn,
    onSettled: () =>
      Promise.all(
        // Join requests too: placing a member closes their pending requests and inviting creates rows (ChoirService.cs:232,
        // InviteAsync), both shown on the requests page and in the menu's waiting count.
        [choirsKey, ['choir-members'], ['member-profiles'], ['choir-join-requests'], ['participation'], ['roster'], ['liturgical-events', 'preparation'], ['practice', 'preparation-progress']].map(
          (queryKey) => queryClient.invalidateQueries({ queryKey }),
        ),
      ),
  })
}

export const useSaveChoir = () => useChoirMutation((input: { id?: string; values: ChoirValues }) => saveChoir(input))

export const useAddChoirMembers = (choirId: string) =>
  useChoirMutation((memberIds: string[]) => addChoirMembers(choirId, memberIds))

export const useRemoveChoirMember = (choirId: string) =>
  useChoirMutation((memberId: string) => removeChoirMember(choirId, memberId))

export const useUpdateEventChoirs = (eventId: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (value: EventChoirsValues) => updateEventChoirs(eventId, value),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: choirsKey })
      queryClient.invalidateQueries({ queryKey: ['liturgical-events', 'preparation', eventId] })
      // A choir taken off the event takes its members' invitations and roster rows with it.
      queryClient.invalidateQueries({ queryKey: ['participation', eventId] })
      queryClient.invalidateQueries({ queryKey: ['roster', eventId] })
      queryClient.invalidateQueries({ queryKey: ['practice', 'preparation-progress'] })
    },
  })
}

export const useSetSubstituteDirector = (eventId: string) =>
  useChoirMutation(({ choirId, ...value }: { choirId: string; directorId: string | null; reason?: string }) =>
    setSubstituteDirector(eventId, choirId, value),
  )
