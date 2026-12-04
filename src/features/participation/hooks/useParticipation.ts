import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNotificationHub, type HubLiveStatus } from '@/lib/api/notificationHub'
import { confirmAllParticipation, getParticipation, remindParticipation, sendParticipationRequests } from '../api/participationApi'

const participationKey = (programId: string) => ['participation', programId] as const

/** FE-34 asks for "real time"; the latency is UNRESOLVED, so the page refetches on focus and on demand. */
export function useParticipation(programId?: string) {
  return useQuery({
    queryKey: participationKey(programId ?? ''),
    queryFn: () => getParticipation(programId ?? ''),
    enabled: Boolean(programId),
  })
}

/**
 * A member's answer arrives as it is given (B52: `ReceiveParticipationChangedAsync(ParticipationChangedDto)`, pushed to
 * the lead choir's directors, `EventParticipationService.cs:319-326`). The push names the event only, so the open
 * program's list, preparation and progress are read again; after a reconnect they are re-read in case a push was missed.
 */
export function useParticipationLive(programId: string | undefined): HubLiveStatus {
  const queryClient = useQueryClient()
  const reload = () => {
    if (!programId) return
    void queryClient.invalidateQueries({ queryKey: participationKey(programId) })
    void queryClient.invalidateQueries({ queryKey: ['liturgical-events', 'preparation', programId] })
    void queryClient.invalidateQueries({ queryKey: ['practice', 'preparation-progress'] })
  }
  return useNotificationHub(
    {
      ReceiveParticipationChangedAsync: (payload) => {
        if ((payload as { eventId?: string } | null)?.eventId === programId) reload()
      },
    },
    reload,
  )
}

/** Reloads the requests after every attempt: a refusal may mean someone was asked meanwhile. */
export function useSendParticipationRequests(programId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (memberIds?: string[]) => sendParticipationRequests(programId, memberIds),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: participationKey(programId) })
      queryClient.invalidateQueries({ queryKey: ['liturgical-events', 'preparation', programId] })
      // The progress tab shows each member's answer (EventPreparationProgressDto.cs:13-19, audit G4).
      queryClient.invalidateQueries({ queryKey: ['practice', 'preparation-progress'] })
    },
  })
}

/** Reminds the members still to answer; the list itself does not change. */
export function useRemindParticipation(programId: string) {
  return useMutation({ mutationFn: () => remindParticipation(programId) })
}

export function useConfirmAllParticipation(programId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => confirmAllParticipation(programId),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: participationKey(programId) })
      queryClient.invalidateQueries({ queryKey: ['liturgical-events', 'preparation', programId] })
      // The progress tab shows each member's answer (EventPreparationProgressDto.cs:13-19, audit G4).
      queryClient.invalidateQueries({ queryKey: ['practice', 'preparation-progress'] })
    },
  })
}
