import type { ApiRoleName } from '@/lib/auth/session'
import type { SystemRole } from '@/shared/types/account'
import type { Gender } from '@/shared/utils/personName'
/**
 * A choir member as the Choir Director sees them when sending confirmation requests (FE-33) and taking
 * attendance (FE-45). `skills` are the member's approved skills (FE-02, FE-25) as display names, mapped from
 * `MemberProfileSummaryDto.approvedSkills`. Whether instrumentalists are listed here or separately is UNRESOLVED
 * (roles-permissions).
 */
export interface ChoirMember {
  id: string
  fullName: string
  skills: string[]
  /** Ids of the same approved skills, for comparing with a position as the backend does (`MemberSkills.SkillId`). */
  skillIds?: string[]
  /** The account's role now: a profile is kept after its account stops being a Choir Member (BE 9b1f587, B46). */
  roleName?: ApiRoleName
  /** Choirs the member belongs to now (MemberProfileSummaryDto.Choirs); one active choir at most since 2026-11-18. */
  choirs?: { id: string; name: string }[]
  /** Absent when not declared; a voice part with a gender takes that gender only (BE 136d692). */
  gender?: Gender
}

/** `MemberStatus` of Harmonia-BE. */
export type MemberStatus = 'active' | 'inactive' | 'left'

export const memberStatuses: MemberStatus[] = ['active', 'inactive', 'left']

export const memberStatusLabels: Record<MemberStatus, string> = {
  active: 'Đang sinh hoạt',
  inactive: 'Tạm nghỉ',
  left: 'Đã rời ca đoàn',
}

/**
 * A choir member record as the Choir Director manages it (FE-24): `MemberProfileSummaryDto` of
 * `GET /api/member-profiles`. Name and email belong to the account; the member or the Admin edits them.
 */
export interface MemberProfile {
  id: string
  /** Choirs the member belongs to now (MemberProfileSummaryDto.Choirs). */
  choirs?: { id: string; name: string }[]
  fullName: string
  email: string
  phone: string | null
  /** Tên thánh, kept on the account; null when not given. */
  saintName: string | null
  gender?: Gender | null
  /** `DateOnly`, YYYY-MM-DD. */
  dateOfBirth: string | null
  /** `DateOnly`, YYYY-MM-DD. */
  joinedDate: string
  status: MemberStatus
  /** Names of the approved skills. */
  skills: string[]
  /** The approved skills with their MemberSkill id, to revoke one (B63). */
  approvedSkills?: { id: string; name: string }[]
  /** Public URL of the member's own picture (BE 90af733); absent without one. */
  avatarUrl?: string
  /**
   * The account's current role (BE 9b1f587). A profile is kept, Inactive and out of every choir, when its member becomes
   * a Choir Director or Parish Priest; it stays for its history and can no longer be edited (409 MEMBER_NOT_ACTIVE).
   */
  role: SystemRole
}

/**
 * Body of PUT /api/member-profiles/{id} (UpdateMemberProfileRequestValidator): phone ≤ 20, saint name ≤ 50, dates not
 * after today, joined date required. Every field is replaced, so an empty phone, saint name or birth date clears it.
 */
export interface MemberProfileValues {
  phone?: string
  saintName?: string
  /** Left out, the backend keeps the stored one (MemberProfileService.cs:78). */
  gender?: Gender
  dateOfBirth?: string
  joinedDate: string
  status: MemberStatus
}

/** Query filters of GET /api/member-profiles; they combine with AND on the server. */
export interface MemberFilters {
  /** Matches the full name or the email. */
  search: string
  status?: MemberStatus
  /** Members with this skill approved. */
  skillId?: string
  /** Members in this choir now (BE cdfd99d); a Choir Director may pick only their own choirs. `NO_CHOIR`: in none. */
  choirId?: string
}

/** `MemberFilters.choirId` for members who belong to no choir (`hasChoir=false`, SearchMemberProfilesRequest.cs:23). */
export const NO_CHOIR = 'none'
