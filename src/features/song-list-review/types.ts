import type { SongListStatus } from '@/features/liturgical-programs'

/**
 * The Priest's decision on a submitted list (`ReviewDecision` of Harmonia-BE): one decision for the whole list with
 * one note. This supersedes the per-song review of song-approval.md (2026-09-28) and the per-song comments and
 * rejection-reason list of 2026-10-01 (owner decision 2026-10-07: follow the BE).
 */
export type ReviewDecision = 'approve' | 'requestRevision' | 'reject'

export const reviewDecisionLabels: Record<ReviewDecision, string> = {
  approve: 'Đã duyệt',
  requestRevision: 'Đã yêu cầu chỉnh sửa',
  reject: 'Đã từ chối',
}

/** Body of POST /api/song-lists/{id}/review: notes required unless approving, ≤ 1000. */
export interface ReviewValues {
  decision: ReviewDecision
  notes?: string
}

/** One song of a list (`SongListItemDto`). */
/**
 * What a resubmitted version changed against the one before, by song and liturgical slot, so the Parish Priest sees which
 * songs moved without comparing the two lists by eye (audit E-9). A song kept in the same slot is unchanged.
 */
export function versionChanges(previous: Pick<SongListItem, 'songId' | 'songTitle' | 'slotName'>[], next: typeof previous) {
  const pair = (item: (typeof previous)[number]) => `${item.songId}|${item.slotName}`
  const before = new Set(previous.map(pair))
  const after = new Set(next.map(pair))
  const prevSongs = new Map(previous.map((item) => [item.songId, item]))
  const nextSongs = new Set(next.map((item) => item.songId))
  const moved = next.filter((item) => !before.has(pair(item)) && prevSongs.has(item.songId))
  return {
    added: next.filter((item) => !prevSongs.has(item.songId)).map((item) => item.songTitle),
    removed: previous.filter((item) => !nextSongs.has(item.songId)).map((item) => item.songTitle),
    moved: moved.map((item) => `${item.songTitle} (${prevSongs.get(item.songId)?.slotName} → ${item.slotName})`),
    unchanged: next.every((item) => before.has(pair(item))) && previous.every((item) => after.has(pair(item))),
  }
}

/** At most five names, then how many more. */
export const nameList = (names: string[]) =>
  names.length > 5 ? `${names.slice(0, 5).join(', ')} và ${names.length - 5} bài khác` : names.join(', ')

export interface SongListItem {
  id: string
  songId: string
  songTitle: string
  /** Liturgical slot (Ca nhập lễ, Đáp ca…). */
  slotName: string
  displayOrder: number
  /** The Choir Director's note on this song. */
  note?: string
}

export interface SongListReview {
  id: string
  decision: ReviewDecision
  notes?: string
  /** Backend `DateTime`; read it with `parseUtc`. */
  reviewedAt: string
}

/** One version of an event's song list (`SongListDto`); a new version follows a rejection or a revision request. */
export interface SongList {
  id: string
  eventId: string
  version: number
  /** Who proposed it (B79); absent when the backend does not say or the account has no name. */
  proposedByName?: string
  /** The version this one replaced; absent on the first. */
  previousVersionId?: string
  status: SongListStatus
  /** Backend `DateTime`s; read them with `parseUtc`. */
  submittedAt?: string
  decidedAt?: string
  /** In display order. */
  items: SongListItem[]
  reviews: SongListReview[]
}
