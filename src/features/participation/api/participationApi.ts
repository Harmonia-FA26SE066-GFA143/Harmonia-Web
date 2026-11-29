import { apiRequest } from '@/lib/api/client'
import { toQuery } from '@/lib/api/paging'
import type { ParticipationRequest, ParticipationResponse } from '../types'

// `/api/event-participations` (Harmonia-BE EventParticipationsController), the Choir Director's side: the requests
// of an event with their answers, and new requests. A member is asked once per event.

type ApiStatus = 'Invited' | 'Confirmed' | 'Declined' | 'Unsure'

const responseByApi: Record<ApiStatus, ParticipationResponse | undefined> = {
  Invited: undefined,
  Confirmed: 'confirmed',
  Declined: 'declined',
  Unsure: 'unsure',
}

interface EventParticipationDto {
  id: string
  memberId: string
  memberFullName: string
  status: ApiStatus
  requestedAt: string
  respondedAt: string | null
  note: string | null
  hasTimeConflict: boolean
}

/** Every request of the event, empty when none was sent. The counts of the answer are worked out by the page. */
export async function getParticipation(eventId: string): Promise<ParticipationRequest[]> {
  const summary = await apiRequest<{ items: EventParticipationDto[] }>(`/api/event-participations${toQuery({ eventId })}`)
  return summary.items.map((dto) => ({
    id: dto.id,
    memberId: dto.memberId,
    fullName: dto.memberFullName,
    requestedAt: dto.requestedAt,
    response: responseByApi[dto.status],
    respondedAt: dto.respondedAt ?? undefined,
    note: dto.note ?? undefined,
    hasTimeConflict: dto.hasTimeConflict,
  }))
}

/**
 * Confirms every unanswered request on the members' behalf; Declined and Unsure answers stay, and nobody is notified
 * (`POST …/confirm-all`, lead choir's director, BE ef2277f, meant for demos).
 */
export async function confirmAllParticipation(eventId: string): Promise<void> {
  await apiRequest<unknown>(`/api/event-participations/confirm-all${toQuery({ eventId })}`, { method: 'POST' })
}

/**
 * Reminds the members still to answer (`POST …/reminders?eventId=`, Parish Priest or the lead choir's director,
 * Harmonia-BE 69c9d47 `EventParticipationsController.cs:40-46`). Members reminded within
 * `Participation.ReminderCooldownHours` are skipped; when that is all of them, 409 `EVENT_PARTICIPATION_REMINDER_TOO_SOON`.
 */
export function remindParticipation(eventId: string): Promise<{ remindedCount: number; pendingCount: number }> {
  return apiRequest(`/api/event-participations/reminders${toQuery({ eventId })}`, { method: 'POST' })
}

/**
 * Asks the given members, none of whom may have been asked for this event (EVENT_PARTICIPATION_ALREADY_REQUESTED) and
 * all of whom belong to a choir serving it (MEMBER_NOT_FOUND). Without ids the backend asks every active member of the
 * serving choirs who has not been asked yet (EventParticipationService.ResolveInviteesAsync).
 */
export async function sendParticipationRequests(eventId: string, memberIds?: string[]): Promise<number> {
  // Empty array on BE (Count == 0) falls through to inviting everyone; an explicit empty selection must send nothing.
  if (memberIds?.length === 0) return 0
  // 200 with an empty list when there is nobody left to ask (EventParticipationService.cs:63-67): the count says so.
  const sent = await apiRequest<unknown[]>('/api/event-participations', { method: 'POST', body: JSON.stringify({ eventId, memberIds }) })
  return sent?.length ?? 0
}
