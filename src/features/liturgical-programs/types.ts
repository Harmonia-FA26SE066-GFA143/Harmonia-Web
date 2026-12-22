/**
 * Song-list status: `SongListStatus` of Harmonia-BE (Draft, Submitted, Approved, Rejected, NeedsRevision), which
 * replaces the conceptual labels of song-approval.md. Transitions stay as decided on 2026-09-28 until song lists
 * have a controller. Declared once here so the Choir Director pages (Phase 5) reuse the same wording.
 */
export type SongListStatus = 'draft' | 'submitted' | 'approved' | 'rejected' | 'needsRevision'

export const songListStatusLabels: Record<SongListStatus, string> = {
  draft: 'Bản nháp',
  submitted: 'Chờ duyệt',
  approved: 'Đã duyệt',
  rejected: 'Bị từ chối',
  needsRevision: 'Yêu cầu chỉnh sửa',
}

/**
 * The Choir Director can edit the song list except while it waits for review and after approval
 * (owner decision 2026-09-28, song-approval.md DECIDED).
 */
export function canEditSongList(status?: SongListStatus): boolean {
  return status !== 'submitted' && status !== 'approved'
}

/**
 * The song list is closed once the event is cancelled or its Mass has begun (Harmonia-BE SongListService.cs:422-429,
 * BE 61b3aa6: LITURGICAL_EVENT_CANCELLED / LITURGICAL_EVENT_ALREADY_PASSED). Date and time are parish wall clock.
 */
export function isSongListClosed(program: Pick<LiturgicalProgram, 'date' | 'time' | 'status'>, now = Date.now()): boolean {
  const parishNow = new Date(now + 7 * 3_600_000).toISOString().slice(0, 16)
  return program.status === 'cancelled' || `${program.date}T${program.time.slice(0, 5)}` <= parishNow
}

/**
 * A program as the Choir Director pages use it: a row of `GET /api/liturgical-events` (`LiturgicalEventListItemDto`,
 * never a draft for the Choir Director) or the event of `GET /api/schedule/events/{id}`. Catalog entries come as
 * names; the Priest pages use `LiturgicalEvent` (below).
 */
export interface LiturgicalProgram {
  id: string
  /** Title, else the Mass or ceremony type, which the backend requires one of. */
  eventName: string
  /** Celebration date as YYYY-MM-DD. */
  date: string
  /** Local time, HH:mm. */
  time: string
  locationName: string
  status: EventStatus
  seasonName?: string
  massTypeName?: string
  ceremonyTypeName?: string
  specialRequirements?: string
  /** Newest song-list version; absent until the Choir Director proposes one. */
  songListStatus?: SongListStatus
  /** B65: the Parish Priest's reason, on a cancelled program only. */
  cancelReason?: string
}

/**
 * A row of `GET /api/liturgical-events` (`LiturgicalEventListItemDto`). The published-event detail
 * (`GET /api/schedule/events/{id}`, `MemberEventDetailDto`) has no song-list due date, so only list rows carry it.
 */
export interface ProgramListItem extends LiturgicalProgram {
  /** YYYY-MM-DD: the celebration date minus the `SongList.LeadDays` setting (BE 90af733, B44). A reminder, not enforced. */
  songListDueDate: string
  /**
   * True when `songListDueDate` has passed, the event is today or later and not cancelled, and the newest list is not
   * Approved; a Submitted list still counts as late (`LiturgicalEvent.IsSongListOverdue`, Harmonia-BE LiturgicalEvent.cs:45-48).
   */
  isSongListOverdue: boolean
  /**
   * The caller directs (or substitutes for) the lead choir, so the song list and roster are theirs to plan (BE 48b3a5d,
   * LiturgicalEventListItemDto.CanLead). Absent from an older backend: then treat the program as the caller's.
   */
  canLead?: boolean
}

export interface ProgramSong {
  id: string
  songId?: string
  /** Liturgical slot (Ca nhập lễ, Đáp ca…). */
  liturgicalPart?: string
  title: string
  /** The Choir Director's note on this song. */
  note?: string
}

/** Who wrote a song and how many materials it has (`SongDto`), for a program's reading list. */
export interface SongCredits {
  composer?: string
  lyricist?: string
  materials: number
  /** Past published programs that sang it, and the latest date (YYYY-MM-DD); absent from an older backend. */
  timesUsed?: number
  lastUsedDate?: string
  /** Files per kind (`SongDto.MaterialCounts`), for the Director's per-part readiness; absent in older callers' data. */
  materialCounts?: Record<'sheetMusic' | 'lyrics' | 'sampleAudio' | 'rehearsalMaterial' | 'interactiveScore', number>
}

export interface LiturgicalProgramDetail extends LiturgicalProgram {
  /** Songs of the newest song-list version, in order. */
  songs: ProgramSong[]
}

/** `EventStatus` of Harmonia-BE (decision D3, 2026-10-07): Draft → Published, either may become Cancelled. */
export type EventStatus = 'draft' | 'published' | 'cancelled'

export const eventStatusLabels: Record<EventStatus, string> = {
  draft: 'Bản nháp',
  published: 'Đã công bố',
  cancelled: 'Đã hủy',
}

/**
 * A liturgical event as the Priest manages it: `LiturgicalEventDto` of `/api/liturgical-events` (Harmonia-BE).
 * Catalog entries arrive as ids; their names come from the lookups.
 */
export interface LiturgicalEvent {
  id: string
  /** Calendar date in Vietnam, YYYY-MM-DD. */
  date: string
  /** Local time, HH:mm. */
  time: string
  title?: string
  locationId: string
  locationName: string
  seasonId?: string
  massTypeId?: string
  ceremonyTypeId?: string
  categoryId?: string
  /** B81: the catalog names the event carries, also for an entry switched off since (absent from the lookups). */
  names?: { season?: string; massType?: string; ceremonyType?: string; category?: string }
  specialRequirements?: string
  status: EventStatus
  /** UTC timestamp; read with `parseUtc`. */
  publishedAt?: string
  /** B65: when and why the Parish Priest cancelled it; the reason is optional. */
  cancelledAt?: string
  cancelReason?: string
  /** Latest song-list status when returned by list rows (`GET /api/liturgical-events`). */
  songListStatus?: SongListStatus
  /** YYYY-MM-DD reminder due date for the song list, when returned by list rows. */
  songListDueDate?: string
  /** True when the song-list due date passed without an Approved list. */
  isSongListOverdue?: boolean
}

/**
 * Body of POST and PUT /api/liturgical-events (Create/UpdateLiturgicalEventRequestValidator): date, time and
 * location required, a Mass type or a ceremony type required, title ≤ 200, special requirements ≤ 1000.
 */
export interface EventFormValues {
  date: string
  time: string
  locationId: string
  seasonId?: string
  massTypeId?: string
  ceremonyTypeId?: string
  categoryId?: string
  title?: string
  specialRequirements?: string
  /** Create only: the serving choirs (at least one) and the lead one among them (BE 678fc34). */
  choirIds?: string[]
  leadChoirId?: string
  /** Create only (BE 69c9d47, `CreateLiturgicalEventRequest.IsPublished`): publish at once instead of saving a draft. */
  isPublished?: boolean
}

/** Query filters of GET /api/liturgical-events; they combine with AND on the server. */
export interface EventFilters {
  status?: EventStatus
  /** YYYY-MM-DD, inclusive. */
  fromDate?: string
  toDate?: string
}

/** A position still short of people (`RosterShortageDto`); no song for a whole-service role (BE d1ca63e). */
export interface StaffingShortage {
  /** The song-list item short of people (`RosterShortageDto.SongListItemId`); absent for a whole-service role. */
  songListItemId?: string
  songTitle?: string
  skillName: string
  requiredCount: number
  assignedCount: number
}

/**
 * How ready the choir is for an event, as raw counts (`EventPreparationStatusDto`, FE-21). This supersedes the
 * seven-step preparation sequence of liturgical-program.md (owner decision 2026-10-07: follow the BE).
 */
export interface PreparationStatus {
  /** Newest song-list version; absent when none was proposed. */
  songListStatus?: SongListStatus
  /** YYYY-MM-DD: celebration date minus `SongList.LeadDays` (`EventPreparationStatusDto.SongListDueDate`, BE 90af733). */
  songListDueDate: string
  /** Same rule as `ProgramListItem.isSongListOverdue` (`EventPreparationStatusDto.IsSongListOverdue`): only an Approved list clears it. */
  isSongListOverdue: boolean
  participation: { invited: number; confirmed: number; declined: number; unsure: number }
  /** Absent while the event has no roster. */
  rosterFinalized?: boolean
  rosterActiveAssignments: number
  /** Empty when every position is staffed, or while there is nothing to staff yet (BE 90af733, B39). */
  rosterShortages: StaffingShortage[]
  rehearsalsTotal: number
  /** Rehearsals that have already started. */
  rehearsalsHeld: number
  /** Rehearsals held × active members, and the Present or Late records among them. */
  attendanceExpected: number
  attendancePresent: number
  /** Event assignments each active member receives, summed over members. */
  practiceExpected: number
  practicePassed: number
  practiceOverdue: number
}

/**
 * The liturgical day of a date (`LiturgicalDayDto`), synced from the Liturgical Calendar API. Every name is the
 * backend's Vietnamese one (`…Vi`), e.g. "Chúa nhật XXIX Thường niên"; a name nobody translated yet stays in English.
 */
export interface LiturgicalDay {
  date: string
  celebrationName: string
  /** E.g. "Lễ trọng"; absent on a weekday. */
  rank?: string
  /** The calendar's rank code, kept in English: Solemnity, Feast, Obligatory Memorial or Optional Memorial. */
  rankKey?: string
  /** The calendar's season code, kept in English: Advent, Christmas, Lent, Easter or OrdinaryTime. */
  seasonKey?: string
  /** E.g. "Mùa Thường Niên". */
  seasonName?: string
  /** Liturgical colour of the day: white, red, green, purple, rose or black; absent until the year is synced again. */
  color?: string
}

/**
 * What moving a published Mass sets off (audit A-4, LiturgicalEventService.cs:196-247, BE 48b3a5d): a new date resets
 * every answer to "invited" and reopens a finalized roster; any move notifies directors and members. Linked rehearsals
 * stay where they are, and the Priest cannot read their times, so an earlier Mass only warns that some may now end
 * after it (owner 2026-12-03: a rehearsal ends before its Mass; the Choir Director moves them).
 */
export function rescheduleConsequences(event: LiturgicalEvent, values: EventFormValues, status?: PreparationStatus): string[] {
  const dateChanged = values.date !== event.date
  const moved = dateChanged || values.time.slice(0, 5) !== event.time.slice(0, 5) || values.locationId !== event.locationId
  if (event.status !== 'published' || !moved) return []
  const lines: string[] = []
  const answered = status ? status.participation.confirmed + status.participation.declined + status.participation.unsure : 0
  if (dateChanged && answered > 0) lines.push(`${answered} phản hồi tham gia sẽ trở về “Chưa phản hồi” để ca viên xác nhận lại.`)
  if (dateChanged && status?.rosterFinalized) lines.push('Bảng phân công đã chốt sẽ mở lại thành bản nháp.')
  const upcoming = status ? status.rehearsalsTotal - status.rehearsalsHeld : 0
  const earlier = `${values.date}T${values.time.slice(0, 5)}` < `${event.date}T${event.time.slice(0, 5)}`
  if (earlier && upcoming > 0)
    lines.push(
      `Có ${upcoming} buổi tập sắp tới. Nếu có buổi kết thúc sau giờ lễ mới, chưa thể lưu giờ lễ mới cho tới khi Ca trưởng dời buổi tập đó.`,
    )
  lines.push('Ca trưởng và ca viên sẽ nhận thông báo đổi thời gian hoặc địa điểm.')
  return lines
}
