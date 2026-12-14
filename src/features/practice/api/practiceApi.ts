import { apiRequest } from '@/lib/api/client'
import { toQuery, type PagedList } from '@/lib/api/paging'
import type {
  AssignmentScope,
  AssignmentValues,
  MeasureStatistics,
  MemberProgress,
  ParticipationStatus,
  Passage,
  PracticeAssignment,
  PracticeKind,
  PracticeStatus,
  PracticeSubmission,
  ReviewResult,
  SubmissionScore,
} from '../types'

// Practice for the Choir Director: `/api/practice-assignments` and `/api/practice-submissions` (Harmonia-BE): the
// assignments given with their submissions, the review queue across assignments, and new assignments.

type ApiStatus = 'Submitted' | 'Passed' | 'NeedsRevision' | 'Overdue'

const statusByApi: Record<ApiStatus, PracticeStatus> = {
  Submitted: 'submitted',
  Passed: 'passed',
  NeedsRevision: 'needsRevision',
  Overdue: 'overdue',
}

const apiStatus = Object.fromEntries(Object.entries(statusByApi).map(([api, status]) => [status, api])) as Record<
  PracticeStatus,
  ApiStatus
>

type ApiScope = 'All' | 'SkillGroup' | 'Individual'

const apiScope: Record<AssignmentScope, ApiScope> = { all: 'All', skillGroup: 'SkillGroup', individual: 'Individual' }

const scopeByApi = Object.fromEntries(Object.entries(apiScope).map(([scope, api]) => [api, scope])) as Record<
  ApiScope,
  AssignmentScope
>

interface PracticeAssignmentDto {
  id: string
  eventId: string | null
  songId: string | null
  title: string
  instruction: string | null
  scope: ApiScope
  kind?: PracticeKind
  dueDate: string
  skillIds: string[]
  memberIds: string[]
  materialIds?: string[]
  fromMeasure?: number | null
  toMeasure?: number | null
  referenceMaterialId?: string | null
  referenceFileRevision?: number | null
}

interface PracticeFeedbackDto {
  id: string
  result: ApiStatus
  comment: string | null
  reviewerName: string | null
  reviewedAt: string
}

interface PracticeSubmissionDetailDto {
  id: string
  practiceAssignmentId: string
  assignmentTitle: string
  assignmentDueDate: string
  memberName: string
  attemptNo: number
  submittedAt: string
  status: ApiStatus
  durationSeconds: number | null
  audioUrl: string
  feedbacks: PracticeFeedbackDto[]
}

const toSubmission = (dto: PracticeSubmissionDetailDto): PracticeSubmission => ({
  id: dto.id,
  assignmentId: dto.practiceAssignmentId,
  assignmentTitle: dto.assignmentTitle,
  assignmentDueDate: dto.assignmentDueDate,
  memberName: dto.memberName,
  attemptNo: dto.attemptNo,
  submittedAt: dto.submittedAt,
  status: statusByApi[dto.status],
  durationSeconds: dto.durationSeconds,
  audioUrl: dto.audioUrl,
  feedbacks: dto.feedbacks.map((feedback) => ({ ...feedback, result: statusByApi[feedback.result] })),
})

export interface SubmissionPage {
  pageNumber: number
  pageSize: number
}

/**
 * Optional narrowing of the Choir Director's practice lists (BE 3df4043): one of their choirs (another → 404
 * CHOIR_NOT_FOUND), one skill, and a keyword (≤ 100 characters) on the title or the member's name.
 */
export interface PracticeFilters {
  songId?: string
  choirId?: string
  skillId?: string
  keyword?: string
}

const filterQuery = ({ songId, choirId, skillId, keyword }: PracticeFilters) => ({ songId, choirId, skillId, keyword: keyword?.trim() || undefined })

/** Assignments given, latest due date first; all of them, or narrowed by event, song (B69), choir, skill or keyword. */
export async function listAssignments(
  eventId: string | undefined,
  page: SubmissionPage,
  filters: PracticeFilters = {},
): Promise<PagedList<PracticeAssignment>> {
  const result = await apiRequest<PagedList<PracticeAssignmentDto>>(
    `/api/practice-assignments${toQuery({ eventId, ...filterQuery(filters), ...page })}`,
  )
  return {
    ...result,
    items: result.items.map((dto) => ({
      ...dto,
      eventId: dto.eventId ?? undefined,
      songId: dto.songId ?? undefined,
      instruction: dto.instruction ?? undefined,
      scope: scopeByApi[dto.scope],
    })),
  }
}

/** Submissions of one assignment, each member's newest attempt only (FE-42). */
export async function listAssignmentSubmissions(
  assignmentId: string,
  status: PracticeStatus | undefined,
  page: SubmissionPage,
  keyword?: string,
): Promise<PagedList<PracticeSubmission>> {
  const result = await apiRequest<PagedList<PracticeSubmissionDetailDto>>(
    `/api/practice-assignments/${assignmentId}/submissions${toQuery({ status: status && apiStatus[status], keyword: keyword?.trim() || undefined, ...page })}`,
  )
  return { ...result, items: result.items.map(toSubmission) }
}

/** Review queue across every assignment, oldest first; each member's newest attempt only (FE-42). */
export async function listSubmissions(
  status: PracticeStatus | undefined,
  page: SubmissionPage,
  filters: Omit<PracticeFilters, 'songId'> = {},
): Promise<PagedList<PracticeSubmission>> {
  const result = await apiRequest<PagedList<PracticeSubmissionDetailDto>>(
    `/api/practice-submissions${toQuery({ status: status && apiStatus[status], ...filterQuery(filters), ...page })}`,
  )
  return { ...result, items: result.items.map(toSubmission) }
}

/** One submission with a fresh signed audio URL and every review so far. */
export async function getSubmission(id: string): Promise<PracticeSubmission> {
  return toSubmission(await apiRequest<PracticeSubmissionDetailDto>(`/api/practice-submissions/${id}`))
}

/** First review of a submission (FE-43): a comment is required for NeedsRevision. */
export async function reviewSubmission(id: string, review: { result: ReviewResult; comment?: string }): Promise<void> {
  await apiRequest<unknown>(`/api/practice-submissions/${id}/feedback`, {
    method: 'POST',
    body: JSON.stringify({ result: apiStatus[review.result], comment: review.comment }),
  })
}

/**
 * Advisory automatic score of a submission against the assignment's MIDI reference, 0–100, pitch weighing 70% and
 * rhythm 30%, weighted by the part sung (`POST …/{id}/score`). The score is not stored; the measures where the singer
 * strays are, for the statistics above (BE ee471be).
 */
export function scoreSubmission(id: string): Promise<SubmissionScore> {
  return apiRequest<SubmissionScore>(`/api/practice-submissions/${id}/score`, { method: 'POST' })
}

/** A later comment on a reviewed submission (FE-44); `result` changes it, on the member's newest attempt only. */
export async function commentSubmission(id: string, values: { comment: string; result?: ReviewResult }): Promise<void> {
  await apiRequest<unknown>(`/api/practice-submissions/${id}/comments`, {
    method: 'POST',
    body: JSON.stringify({ comment: values.comment, result: values.result && apiStatus[values.result] }),
  })
}

/** Fields an assignment keeps editable (UpdatePracticeAssignmentRequest.cs): its audience and materials are fixed. */
export interface AssignmentEdit extends Partial<Passage> {
  title: string
  instruction?: string
  /** ISO time, after now (PRACTICE_DUE_DATE_IN_PAST). */
  dueDate: string
  /** Left out keeps the current kind (BE efb7e02). */
  kind?: PracticeKind
  /** Back to the whole song; without it and without a passage, the current one stays. Refused once someone submitted. */
  clearPassage?: boolean
}

/** Changes title, instruction, due date or kind (PUT api/practice-assignments/{id}, BE B59). */
export async function updateAssignment(id: string, values: AssignmentEdit): Promise<void> {
  await apiRequest<unknown>(`/api/practice-assignments/${id}`, { method: 'PUT', body: JSON.stringify(values) })
}

/** Withdraws an assignment nobody has submitted to (409 PRACTICE_ASSIGNMENT_HAS_SUBMISSIONS otherwise, B59). */
export async function deleteAssignment(id: string): Promise<void> {
  await apiRequest<unknown>(`/api/practice-assignments/${id}`, { method: 'DELETE' })
}

/** Gives an assignment (FE-41); the backend notifies its members. */
export async function createAssignment(values: AssignmentValues): Promise<void> {
  await apiRequest<unknown>('/api/practice-assignments', {
    method: 'POST',
    body: JSON.stringify({ ...values, scope: apiScope[values.scope] }),
  })
}

/**
 * Where the members of a voice part stray in a song, over every assignment of the director's choirs on that revision of
 * the score (BE ee471be): each member's newest recording the director had scored automatically.
 */
export function getMeasureStatistics(query: { songId: string; materialId: string; fileRevision: number; skillId: string }): Promise<MeasureStatistics> {
  return apiRequest<MeasureStatistics>(`/api/practice-submissions/measure-statistics${toQuery(query)}`)
}

/** An upcoming published event the Choir Director can attach an assignment to. */
export interface UpcomingEvent {
  id: string
  eventDate: string
  time: string
  title: string | null
  locationName: string
}

type ApiParticipationStatus = 'Invited' | 'Confirmed' | 'Declined' | 'Unsure'

const participationByApi: Record<ApiParticipationStatus, ParticipationStatus> = {
  Invited: 'invited',
  Confirmed: 'confirmed',
  Declined: 'declined',
  Unsure: 'unsure',
}

interface EventPreparationProgressDto extends Omit<MemberProgress, 'participationStatus'> {
  participationStatus: ApiParticipationStatus | null
}

/** Every active member, by name (`GET /api/liturgical-events/{id}/preparation-progress`, Choir Director only). */
export async function listPreparationProgress(eventId: string): Promise<MemberProgress[]> {
  const rows = await apiRequest<EventPreparationProgressDto[]>(`/api/liturgical-events/${eventId}/preparation-progress`)
  return rows.map(({ participationStatus, ...row }) => ({
    memberId: row.memberId,
    fullName: row.fullName,
    participationStatus: participationStatus ? participationByApi[participationStatus] : undefined,
    rehearsalsHeld: row.rehearsalsHeld,
    rehearsalsAttended: row.rehearsalsAttended,
    assignmentsTotal: row.assignmentsTotal,
    assignmentsPassed: row.assignmentsPassed,
    assignmentsOverdue: row.assignmentsOverdue,
  }))
}
