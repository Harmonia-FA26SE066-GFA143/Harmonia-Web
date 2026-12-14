import { apiRequest } from '@/lib/api/client'
import type { Choir, ChoirMembership, ChoirValues, EventChoir, EventChoirsValues } from '../types'

// `/api/choirs` and `/api/liturgical-events/{id}/choirs` (Harmonia-BE ChoirsController, LiturgicalEventsController,
// D7, D8). The Admin creates and edits choirs; a Choir Director lists only their own. Members: Admin and Choir Director.
// The Parish Priest sets the choirs serving an event and the lead one. Choirs come back ordered by name.

interface ChoirDto {
  id: string
  name: string
  description: string | null
  isActive: boolean
  directorId: string | null
  directorFullName: string | null
  memberCount?: number
}

const toChoir = ({ id, name, description, isActive, directorId, directorFullName, memberCount }: ChoirDto): Choir => ({
  id,
  name,
  description: description ?? undefined,
  isActive,
  directorId: directorId ?? undefined,
  directorName: directorFullName ?? undefined,
  memberCount,
})

// POST uses CreateChoirRequest (without isActive); PUT replaces every field (a missing director is sent as null).
const toBody = (id: string | undefined, { name, description, isActive, directorId }: ChoirValues) =>
  JSON.stringify({
    name: name.trim(),
    description: description?.trim() || undefined,
    ...(id ? { isActive } : {}),
    directorId: directorId ?? null,
  })

/** Every choir, switched-off ones included. */
export async function listChoirs(): Promise<Choir[]> {
  return (await apiRequest<ChoirDto[]>('/api/choirs')).map(toChoir)
}

/** Admin: creates a choir (always active), or updates one when `id` is given. */
export async function saveChoir({ id, values }: { id?: string; values: ChoirValues }): Promise<Choir> {
  return toChoir(
    await apiRequest<ChoirDto>(id ? `/api/choirs/${id}` : '/api/choirs', { method: id ? 'PUT' : 'POST', body: toBody(id, values) }),
  )
}

/** The choir's current members, by name. */
export function listMembersOfChoir(choirId: string): Promise<ChoirMembership[]> {
  return apiRequest<ChoirMembership[]>(`/api/choirs/${choirId}/members`)
}

/** Adds active members; members already in the choir are skipped and members who left rejoin. */
export async function addChoirMembers(choirId: string, memberIds: string[]): Promise<void> {
  await apiRequest<unknown>(`/api/choirs/${choirId}/members`, { method: 'POST', body: JSON.stringify({ memberIds }) })
}

/** The member leaves the choir; the membership is kept as history. */
export async function removeChoirMember(choirId: string, memberId: string): Promise<void> {
  await apiRequest<unknown>(`/api/choirs/${choirId}/members/${memberId}`, { method: 'DELETE' })
}

interface EventChoirDto {
  choirId: string
  name: string
  isActive: boolean
  isLead: boolean
  directorId: string | null
  directorFullName: string | null
  substituteDirectorId: string | null
  substituteDirectorFullName: string | null
  reason: string | null
  rehearsalConflicts?: { jointStartTime: string; startTime: string; endTime: string }[]
}

const toEventChoir = ({
  directorId,
  directorFullName,
  substituteDirectorId,
  substituteDirectorFullName,
  reason,
  ...rest
}: EventChoirDto): EventChoir => ({
  ...rest,
  directorId: directorId ?? undefined,
  directorName: directorFullName ?? undefined,
  substituteDirectorId: substituteDirectorId ?? undefined,
  substituteDirectorName: substituteDirectorFullName ?? undefined,
  reason: reason ?? undefined,
})

/** The lead choir first, then by name (Parish Priest, Choir Director). */
export async function listEventChoirs(eventId: string): Promise<EventChoir[]> {
  return (await apiRequest<EventChoirDto[]>(`/api/liturgical-events/${eventId}/choirs`)).map(toEventChoir)
}

/**
 * Parish Priest: replaces the choirs serving the event, at least one, with the lead among them (BE 678fc34:
 * LITURGICAL_EVENT_CHOIR_REQUIRED, CHOIR_LEAD_INVALID). Removing a choir from a published event needs a reason ≤ 500
 * (CHOIR_CHANGE_REASON_REQUIRED, BE ff72860); its members then lose their invitation and roster rows.
 */
export async function updateEventChoirs(eventId: string, value: EventChoirsValues): Promise<EventChoir[]> {
  const body = JSON.stringify(value)
  return (await apiRequest<EventChoirDto[]>(`/api/liturgical-events/${eventId}/choirs`, { method: 'PUT', body })).map(toEventChoir)
}

/**
 * Parish Priest: another active Choir Director stands in for a serving choir's director at this event only; a reason
 * is required when setting one, and `directorId: null` hands it back (BE ff72860).
 */
export async function setSubstituteDirector(
  eventId: string,
  choirId: string,
  value: { directorId: string | null; reason?: string },
): Promise<EventChoir[]> {
  return (
    await apiRequest<EventChoirDto[]>(`/api/liturgical-events/${eventId}/choirs/${choirId}/substitute-director`, {
      method: 'PUT',
      body: JSON.stringify(value),
    })
  ).map(toEventChoir)
}

/** Parish Priest: every active Choir Director, including one not assigned to a choir (`GET /api/director-notes/recipients`, B48). */
export async function listDirectorCandidates(): Promise<{ id: string; fullName: string }[]> {
  const users = await apiRequest<{ id: string; fullName: string }[]>('/api/director-notes/recipients')
  return users.map(({ id, fullName }) => ({ id, fullName }))
}
