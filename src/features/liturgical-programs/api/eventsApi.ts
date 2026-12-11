import { apiRequest, orNullOn404 } from '@/lib/api/client'
import { toQuery, type PagedList } from '@/lib/api/paging'
import type { EventChoirsValues } from '@/features/choirs'
import type { EventFilters, EventFormValues, EventStatus, LiturgicalEvent, PreparationStatus, SongListStatus } from '../types'

// `/api/liturgical-events` (Harmonia-BE LiturgicalEventsController), the Parish Priest side; the Choir Director reads
// the list too (programsApi). `eventDate` is a DateOnly (YYYY-MM-DD) and `time` a TimeOnly (HH:mm:ss): calendar
// values in Vietnam, never parsed with `new Date()`.

export interface EventPage {
  pageNumber: number
  pageSize: number
}

export type ApiEventStatus = 'Draft' | 'Published' | 'Cancelled'

export const statusByApi: Record<ApiEventStatus, EventStatus> = { Draft: 'draft', Published: 'published', Cancelled: 'cancelled' }

export const apiStatus = Object.fromEntries(Object.entries(statusByApi).map(([api, status]) => [status, api])) as Record<
  EventStatus,
  ApiEventStatus
>

interface LiturgicalEventDto {
  id: string
  eventDate: string
  time: string
  liturgicalSeasonId: string | null
  massTypeId: string | null
  ceremonyTypeId: string | null
  categoryId: string | null
  locationId: string
  locationName: string
  title: string | null
  specialRequirements: string | null
  status: ApiEventStatus
  /** B81: catalog names, also of entries switched off since. */
  liturgicalSeasonName?: string | null
  massTypeName?: string | null
  ceremonyTypeName?: string | null
  categoryName?: string | null
  publishedAt: string | null
  /** B65: set when cancelled; the reason is optional (≤ 500 characters). */
  cancelledAt?: string | null
  cancelReason?: string | null
  latestSongListStatus?: ApiSongListStatus | null
  songListDueDate?: string | null
  isSongListOverdue?: boolean
}

const toEvent = (dto: LiturgicalEventDto): LiturgicalEvent => ({
  id: dto.id,
  date: dto.eventDate,
  time: dto.time.slice(0, 5),
  title: dto.title ?? undefined,
  locationId: dto.locationId,
  locationName: dto.locationName,
  seasonId: dto.liturgicalSeasonId ?? undefined,
  massTypeId: dto.massTypeId ?? undefined,
  ceremonyTypeId: dto.ceremonyTypeId ?? undefined,
  categoryId: dto.categoryId ?? undefined,
  specialRequirements: dto.specialRequirements ?? undefined,
  status: statusByApi[dto.status],
  names: {
    season: dto.liturgicalSeasonName ?? undefined,
    massType: dto.massTypeName ?? undefined,
    ceremonyType: dto.ceremonyTypeName ?? undefined,
    category: dto.categoryName ?? undefined,
  },
  publishedAt: dto.publishedAt ?? undefined,
  cancelledAt: dto.cancelledAt ?? undefined,
  cancelReason: dto.cancelReason ?? undefined,
  songListStatus: dto.latestSongListStatus ? songListStatusByApi[dto.latestSongListStatus] : undefined,
  songListDueDate: dto.songListDueDate ?? undefined,
  isSongListOverdue: dto.isSongListOverdue ?? undefined,
})

const toBody = (values: EventFormValues) =>
  JSON.stringify({
    eventDate: values.date,
    time: `${values.time}:00`,
    locationId: values.locationId,
    liturgicalSeasonId: values.seasonId,
    massTypeId: values.massTypeId,
    ceremonyTypeId: values.ceremonyTypeId,
    categoryId: values.categoryId,
    title: values.title,
    specialRequirements: values.specialRequirements,
    // Create only (BE 678fc34): at least one choir and the lead among them. PUT ignores them; choirs change through
    // `/choirs`.
    choirIds: values.choirIds,
    leadChoirId: values.leadChoirId,
    isPublished: values.isPublished,
  })

/** Ordered by date then time on the server. */
export async function listEvents(filters: EventFilters, page: EventPage): Promise<PagedList<LiturgicalEvent>> {
  const result = await apiRequest<PagedList<LiturgicalEventDto>>(
    `/api/liturgical-events${toQuery({
      fromDate: filters.fromDate,
      toDate: filters.toDate,
      status: filters.status && apiStatus[filters.status],
      ...page,
    })}`,
  )
  return { ...result, items: result.items.map(toEvent) }
}

/** `null` for LITURGICAL_EVENT_NOT_FOUND (404), so the page can show its not-found state. */
export async function getEvent(id: string): Promise<LiturgicalEvent | null> {
  const dto = await orNullOn404(apiRequest<LiturgicalEventDto>(`/api/liturgical-events/${id}`))
  return dto && toEvent(dto)
}

/** A new event starts as a Draft that nobody else sees. */
export async function createEvent(values: EventFormValues): Promise<LiturgicalEvent> {
  return toEvent(await apiRequest<LiturgicalEventDto>('/api/liturgical-events', { method: 'POST', body: toBody(values) }))
}

/** Replaces every field; refused for a cancelled event (LITURGICAL_EVENT_CANCELLED). */
export async function updateEvent(id: string, values: EventFormValues): Promise<LiturgicalEvent> {
  return toEvent(
    await apiRequest<LiturgicalEventDto>(`/api/liturgical-events/${id}`, { method: 'PUT', body: toBody(values) }),
  )
}

/**
 * Draft → Published; the backend notifies Choir Directors and members. The answer is not used: it lacks the
 * location name (LiturgicalEventService.PublishAsync), so callers reload the event instead.
 */
export async function publishEvent(id: string): Promise<void> {
  await apiRequest<unknown>(`/api/liturgical-events/${id}/publish`, { method: 'PATCH' })
}

/** Refused once the date has passed (LITURGICAL_EVENT_ALREADY_PASSED); members are notified if it was published. */
/** `reason` (≤ 500 characters, B65) is kept on the event and added to the cancel notice; blank sends none. */
export async function cancelEvent(id: string, reason?: string): Promise<void> {
  await apiRequest<unknown>(`/api/liturgical-events/${id}/cancel`, {
    method: 'PATCH',
    body: JSON.stringify({ reason: reason?.trim() || undefined }),
  })
}

export type ApiSongListStatus = 'Draft' | 'Submitted' | 'Approved' | 'Rejected' | 'NeedsRevision'

export const songListStatusByApi: Record<ApiSongListStatus, SongListStatus> = {
  Draft: 'draft',
  Submitted: 'submitted',
  Approved: 'approved',
  Rejected: 'rejected',
  NeedsRevision: 'needsRevision',
}

interface EventPreparationStatusDto {
  songListStatus: ApiSongListStatus | null
  songListDueDate: string
  isSongListOverdue: boolean
  participationInvited: number
  participationConfirmed: number
  participationDeclined: number
  participationUnsure: number
  rosterStatus: 'Draft' | 'Suggested' | 'Finalized' | null
  rosterActiveAssignments: number
  rosterShortages: { songListItemId: string | null; songTitle: string | null; skillName: string; requiredCount: number; assignedCount: number }[]
  rehearsalsTotal: number
  rehearsalsHeld: number
  attendanceExpected: number
  attendancePresent: number
  practiceExpected: number
  practicePassed: number
  practiceOverdue: number
}

/** Counts across the choir for one event (EventPreparationService.GetStatusAsync). */
export async function getPreparationStatus(id: string): Promise<PreparationStatus> {
  const dto = await apiRequest<EventPreparationStatusDto>(`/api/liturgical-events/${id}/preparation-status`)
  return {
    songListStatus: dto.songListStatus ? songListStatusByApi[dto.songListStatus] : undefined,
    songListDueDate: dto.songListDueDate,
    isSongListOverdue: dto.isSongListOverdue,
    participation: {
      invited: dto.participationInvited,
      confirmed: dto.participationConfirmed,
      declined: dto.participationDeclined,
      unsure: dto.participationUnsure,
    },
    rosterFinalized: dto.rosterStatus ? dto.rosterStatus === 'Finalized' : undefined,
    rosterActiveAssignments: dto.rosterActiveAssignments,
    rosterShortages: dto.rosterShortages.map(({ songListItemId, songTitle, skillName, requiredCount, assignedCount }) => ({
      songListItemId: songListItemId ?? undefined,
      songTitle: songTitle ?? undefined,
      skillName,
      requiredCount,
      assignedCount,
    })),
    rehearsalsTotal: dto.rehearsalsTotal,
    rehearsalsHeld: dto.rehearsalsHeld,
    attendanceExpected: dto.attendanceExpected,
    attendancePresent: dto.attendancePresent,
    practiceExpected: dto.practiceExpected,
    practicePassed: dto.practicePassed,
    practiceOverdue: dto.practiceOverdue,
  }
}

/**
 * Creates a Draft for every active fixed Mass time on each day between the two dates (YYYY-MM-DD, inclusive; from
 * today, at most 62 days), skipping a day + time + location already taken (MassScheduleService.GenerateEventsAsync).
 * With `choirs`, every created draft gets those serving choirs and lead in the same request, all or nothing
 * (GenerateLiturgicalEventsRequest, B55); without them the drafts have no choir. Answers the events created, none
 * when there was nothing to create.
 */
export async function generateEvents(fromDate: string, toDate: string, choirs?: EventChoirsValues): Promise<LiturgicalEvent[]> {
  const created = await apiRequest<LiturgicalEventDto[]>('/api/liturgical-events/generation', {
    method: 'POST',
    body: JSON.stringify({
      fromDate,
      toDate,
      ...(choirs?.choirIds.length ? { choirIds: choirs.choirIds, leadChoirId: choirs.leadChoirId } : {}),
    }),
  })
  return created.map(toEvent)
}
