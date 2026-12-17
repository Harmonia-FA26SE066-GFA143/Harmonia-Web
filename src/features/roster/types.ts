import type { Gender } from '@/shared/utils/personName'
/**
 * Service roster of a program (FE-35–FE-40) as Harmonia-BE models it (`ServiceRostersController`,
 * `SongListItemsController`, owner decision 2026-10-07: follow the BE). Three tiers since BE d1ca63e: choral singing
 * is not assigned (participation only); whole-service roles (organ, conductor) are set on the event and staffed once,
 * even before the song list is approved; solo and psalm roles are set per song of the approved list. This supersedes
 * roster.md (2026-10-01) on two points: lines are added, replaced and removed one at a time, and finalizing with
 * shortages needs no reason.
 */

/** `RosterStatus` of Harmonia-BE: a manual line starts a Draft, a suggestion makes it Suggested, finalizing locks it. */
export type RosterStatus = 'draft' | 'suggested' | 'finalized'

export const rosterStatusLabels: Record<RosterStatus, string> = {
  draft: 'Bản nháp',
  suggested: 'Bản gợi ý',
  finalized: 'Đã chốt',
}

/**
 * People needed for one song of the approved list (`SongPersonnelRequirementDto`, FE-35), or for the whole service
 * (`EventPersonnelRequirementDto`). A song needing no more of a skill than the whole service has is covered.
 */
export interface PersonnelRequirement {
  skillId: string
  skillName: string
  /** 1–50 (UpdateSongPersonnelRequirementsRequestValidator). */
  requiredCount: number
}

/** One row of `PUT …/personnel-requirements` (song or event); one row per skill. */
export type PersonnelRequirementValue = Pick<PersonnelRequirement, 'skillId' | 'requiredCount'>

export const maxRequiredCount = 50

/** An active line of the roster (`RosterAssignmentDto`); replaced lines are history and are not returned. */
export interface RosterAssignment {
  id: string
  memberId: string
  memberName: string
  skillId: string
  skillName: string
  /** null: a whole-service line (organ, conductor), for every song. */
  songListItemId: string | null
  /** Fallback song title from the backend DTO when the song is not in the current list. */
  songTitle?: string
  /** The role, e.g. "Người dẫn truyện" in the Passion; ≤ 200 characters. */
  note?: string
  /** Suggested by the backend (FE-36) or added by the Choir Director (FE-38). */
  source: 'suggested' | 'manual'
  /** The member's choir has a rehearsal at the time of the event (BE 69c9d47); the line stays, the Director is warned. */
  hasRehearsalConflict?: boolean
  /** The member sings and plays at the same time (BE 075a8e0); the line stays, the Director is warned. */
  hasRoleConflict?: boolean
  /** False when the Director picked a member without this skill approved (BE 08e9a40); a warning, the line stays. */
  hasApprovedSkill?: boolean
  /** When the member was last told about this line (UTC); absent = not told yet, or an older backend. */
  notifiedAt?: string
}

/**
 * A position not fully staffed, computed by the backend (`RosterShortageDto`, FE-37). Song and title are null for a
 * whole-service position; for a song, `requiredCount` is what it needs beyond the whole-service people.
 */
export interface RosterShortage {
  songListItemId: string | null
  songTitle: string | null
  skillId: string
  skillName: string
  requiredCount: number
  assignedCount: number
}

/** `ServiceRosterDto`; an event has none until its first suggestion or manual line. */
export interface ServiceRoster {
  id: string
  status: RosterStatus
  /** When the whole-service lines were finalized early: they can still change hands, and be announced already. */
  wholeServiceFinalizedAt?: string
  assignments: RosterAssignment[]
}

/**
 * A member offered for a line: answered Confirmed or Unsure for the program (the backend checks the answer again).
 * Members with the skill approved come first; the others may still be picked since BE 08e9a40 (Suggested lines are
 * checked at finalization). ponytail: skills are matched by name, as `listAllChoirMembers` keeps names only; keep skill
 * ids there if two skills ever share a name.
 */
export interface EligibleMember {
  memberId: string
  fullName: string
  /** Approved skills, by id: two skills may share a name (BE `RosterAssignmentProfile.cs:15` compares ids). */
  skillIds: string[]
  /** From the member's profile; a voice part with a gender takes that gender only (MEMBER_SKILL_GENDER_*, BE 136d692). */
  gender?: Gender
  /** Serves another event starting near this one; the backend refuses the line (ROSTER_MEMBER_TIME_CONFLICT). */
  hasTimeConflict?: boolean
  /** Answered Unsure ("Chưa chắc"); otherwise Confirmed. */
  unsure?: boolean
  /** Sessions of this Mass held so far for the member's choirs, and attended (BE 886a94d); absent when unknown. */
  rehearsals?: { held: number; attended: number }
  /** Practice assignments of this Mass past their due date. */
  overduePractice?: number
}
