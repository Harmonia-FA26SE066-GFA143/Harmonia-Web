/**
 * A choir of the parish (`ChoirDto`, D7, D8). The Admin creates choirs and gives each one director; a Choir Director
 * sees and manages the members of their own choirs only.
 */
export interface Choir {
  id: string
  name: string
  description?: string
  /** A switched-off choir keeps its members and events but takes no new ones. */
  isActive: boolean
  /** `User` id of the Choir Director in charge; absent while the Admin has not chosen one. */
  directorId?: string
  directorName?: string
  /** Members currently in the choir (ChoirDto.cs `MemberCount`). */
  memberCount?: number
}

/** Body of POST and PUT /api/choirs (Admin): name required and unique (≤ 100), description ≤ 500. */
export interface ChoirValues {
  name: string
  description?: string
  isActive: boolean
  directorId?: string
}

/** A choir serving an event (`LiturgicalEventChoirDto`); the lead choir plans the event (D8). */
export interface EventChoir {
  choirId: string
  name: string
  isActive: boolean
  isLead: boolean
  directorId?: string
  directorName?: string
  /** Choir Director standing in for `directorId` at this event only (BE ff72860); both keep the rights. */
  substituteDirectorId?: string
  substituteDirectorName?: string
  /** Why the Parish Priest last changed this choir's place or substitute on the event. */
  reason?: string
  /**
   * Only on the answer that added the choir (BE 886a94d, B96): its sessions overlapping a joint one of the event. The
   * choir is added all the same.
   */
  rehearsalConflicts?: { jointStartTime: string; startTime: string; endTime: string }[]
}

/** Body of PUT /api/liturgical-events/{id}/choirs. */
export interface EventChoirsValues {
  choirIds: string[]
  leadChoirId?: string
  reason?: string
}

/** An active member of a choir (`ChoirMemberDto`). */
export interface ChoirMembership {
  /** Member profile id. */
  memberId: string
  fullName: string
  email: string
  /** Calendar date in Vietnam, YYYY-MM-DD. */
  joinedDate: string
  /**
   * The profile's status (`ChoirMemberDto.Status`, BE 3531e0e, B67): an Inactive member keeps the membership but cannot
   * be invited, rostered or nominated (409 MEMBER_NOT_ACTIVE). Absent on an older backend.
   */
  status?: 'Active' | 'Inactive' | 'Left'
}

/** A member who can be invited, rostered or nominated; an older backend without `status` listed active ones only. */
/**
 * Why a choir cannot hold a session or assignment for a program, mirroring Harmonia-BE 48b3a5d
 * `ChoirScopeService.CheckChoirForNewRecordAsync` (CHOIR_NOT_SERVING_EVENT): a program with serving choirs accepts only
 * those; one with none accepts any. `undefined` when it fits or the serving choirs are not known yet.
 */
export function choirNotServingMessage(choirId: string | undefined, serving: Pick<EventChoir, 'choirId' | 'name'>[] | undefined) {
  if (!choirId || !serving || serving.length === 0 || serving.some((choir) => choir.choirId === choirId)) return undefined
  return `Ca đoàn này không phục vụ lễ đã chọn. Vui lòng chọn ${serving.map((choir) => choir.name).join(', ')} hoặc bỏ chọn lễ.`
}

export const isActiveChoirMember = (member: Pick<ChoirMembership, 'status'>) => (member.status ?? 'Active') === 'Active'
