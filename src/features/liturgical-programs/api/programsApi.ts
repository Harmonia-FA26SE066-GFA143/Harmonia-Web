import { apiRequest, orNullOn404 } from '@/lib/api/client'
import { toQuery, type PagedList } from '@/lib/api/paging'
import type { EventFilters, LiturgicalProgram, LiturgicalProgramDetail, ProgramListItem, SongCredits } from '../types'
import {
  apiStatus,
  songListStatusByApi,
  statusByApi,
  type ApiEventStatus,
  type ApiSongListStatus,
  type EventPage,
} from './eventsApi'

// The Choir Director's programs: `GET /api/liturgical-events` lists every event but drafts (Harmonia-BE
// LiturgicalEventsController.SearchAsync), `GET /api/schedule/events/{id}` reads a published one, and
// `GET /api/song-lists/event/{eventId}/latest` its newest song list, drafts included.

interface ProgramFields {
  id: string
  eventDate: string
  time: string
  title: string | null
  locationName: string
  liturgicalSeasonName: string | null
  massTypeName: string | null
  ceremonyTypeName: string | null
  specialRequirements: string | null
}

interface EventListItemDto extends ProgramFields {
  status: ApiEventStatus
  latestSongListStatus: ApiSongListStatus | null
  songListDueDate: string
  isSongListOverdue: boolean
  canLead?: boolean
}

interface SongListDto {
  status: ApiSongListStatus
  items: { id: string; songId: string; songTitle: string; slotName: string; displayOrder: number; note: string | null }[]
}

const toProgram = (dto: ProgramFields, status: ApiEventStatus, songListStatus: ApiSongListStatus | null): LiturgicalProgram => ({
  id: dto.id,
    eventName: dto.title || dto.massTypeName || dto.ceremonyTypeName || 'Lễ',
  date: dto.eventDate,
  time: dto.time.slice(0, 5),
  locationName: dto.locationName,
  status: statusByApi[status],
  seasonName: dto.liturgicalSeasonName ?? undefined,
  massTypeName: dto.massTypeName ?? undefined,
  ceremonyTypeName: dto.ceremonyTypeName ?? undefined,
  specialRequirements: dto.specialRequirements ?? undefined,
  songListStatus: songListStatus ? songListStatusByApi[songListStatus] : undefined,
})

/** Ordered by date then time on the server. */
export async function listPrograms(filters: EventFilters, page: EventPage): Promise<PagedList<ProgramListItem>> {
  const result = await apiRequest<PagedList<EventListItemDto>>(
    `/api/liturgical-events${toQuery({
      fromDate: filters.fromDate,
      toDate: filters.toDate,
      status: filters.status && apiStatus[filters.status],
      ...page,
    })}`,
  )
  return {
    ...result,
    items: result.items.map((dto) => ({
      ...toProgram(dto, dto.status, dto.latestSongListStatus),
      songListDueDate: dto.songListDueDate,
      isSongListOverdue: dto.isSongListOverdue,
      canLead: dto.canLead,
    })),
  }
}

/** `LiturgicalEventDto` fields a cancelled program shows, with its catalog names (B81). */
interface CancelledEventDto {
  liturgicalSeasonName?: string | null
  massTypeName?: string | null
  ceremonyTypeName?: string | null
  id: string
  eventDate: string
  time: string
  title: string | null
  locationName: string
  specialRequirements: string | null
  status: ApiEventStatus
  cancelReason?: string | null
}

/**
 * `null` when the event does not exist, is a draft or is outside the caller's choirs. `schedule/events` answers
 * published events only, so a cancelled one is read from `GET /api/liturgical-events/{id}` (B65: the Choir Director
 * reads the Published and Cancelled events of their choirs there).
 */
export async function getProgram(id: string): Promise<LiturgicalProgramDetail | null> {
  const [published, songList] = await Promise.all([
    orNullOn404(apiRequest<ProgramFields>(`/api/schedule/events/${id}`)),
    orNullOn404(apiRequest<SongListDto>(`/api/song-lists/event/${id}/latest`)),
  ])
  const cancelled = published ? null : await orNullOn404(apiRequest<CancelledEventDto>(`/api/liturgical-events/${id}`))
  const event: ProgramFields | null =
    published ??
    (cancelled?.status === 'Cancelled'
      ? {
          ...cancelled,
          liturgicalSeasonName: cancelled.liturgicalSeasonName ?? null,
          massTypeName: cancelled.massTypeName ?? null,
          ceremonyTypeName: cancelled.ceremonyTypeName ?? null,
        }
      : null)
  if (!event) return null
  return {
    ...toProgram(event, published ? 'Published' : 'Cancelled', songList?.status ?? null),
    cancelReason: cancelled?.cancelReason ?? undefined,
    // The backend does not order the items.
    songs: (songList?.items ?? [])
      .toSorted((a, b) => a.displayOrder - b.displayOrder)
      .map(({ id: itemId, songId, songTitle, slotName, note }) => ({ id: itemId, songId, title: songTitle, liturgicalPart: slotName, note: note ?? undefined })),
  }
}

interface SongCreditsDto {
  composer: string | null
  lyricist: string | null
  materialCounts: Record<string, number>
  /** Past published programs whose approved list had the song (SongDto.cs:28-31). */
  timesUsed?: number
  lastUsedDate?: string | null
}

/**
 * Composer, lyricist and attached material count of one song (`GET /api/songs/{id}`, every role), for the program's
 * reading list. ponytail: a call per listed song; the song-list item carries only the title (SongListItemDto).
 */
export async function getSongCredits(songId: string): Promise<SongCredits> {
  const dto = await apiRequest<SongCreditsDto>(`/api/songs/${songId}`)
  // Keys are the MaterialType names (Harmonia-BE SongDto.cs:22, MaterialType.cs).
  const count = (kind: string) => dto.materialCounts[kind] ?? 0
  return {
    composer: dto.composer ?? undefined,
    lyricist: dto.lyricist ?? undefined,
    timesUsed: dto.timesUsed,
    lastUsedDate: dto.lastUsedDate ?? undefined,
    materials: Object.values(dto.materialCounts).reduce((total, value) => total + value, 0),
    materialCounts: {
      sheetMusic: count('SheetMusic'),
      lyrics: count('Lyrics'),
      sampleAudio: count('SampleAudio'),
      rehearsalMaterial: count('RehearsalMaterial'),
      interactiveScore: count('InteractiveScore'),
    },
  }
}
