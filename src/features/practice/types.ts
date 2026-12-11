/**
 * Practice as Harmonia-BE models it (`PracticeAssignmentsController`, `PracticeSubmissionsController`; owner choice
 * 2026-10-10: follow the BE). `SubmissionStatus` of Harmonia-BE; Overdue is set by the backend.
 */
export type PracticeStatus = 'submitted' | 'passed' | 'needsRevision' | 'overdue'

export const practiceStatuses: PracticeStatus[] = ['submitted', 'needsRevision', 'passed', 'overdue']

export const practiceStatusLabels: Record<PracticeStatus, string> = {
  submitted: 'Chờ nghe',
  passed: 'Đạt yêu cầu',
  needsRevision: 'Cần tập thêm',
  overdue: 'Quá hạn gửi',
}

/** Manual review result (FE-43, LI-03, LI-05): never automatic. */
export type ReviewResult = 'passed' | 'needsRevision'

/** `PracticeAudioScoreResponse`: advisory, 0–100; `trackName` is the MIDI voice part the recording matched best. */
export interface SubmissionScore {
  score: number
  pitchScore: number
  rhythmScore: number
  /** Share of the reference melody the recording reached; not part of `score`. */
  coveragePercent: number
  trackName: string
  /** BE d721092: the worst stretches (≤ 5), in recording order; semitones for Flat/Sharp, % of tempo for Rushing/Dragging. */
  issues?: ScoreIssue[]
  /** BE d721092: 2–3 Vietnamese sentences the AI wrote from the numbers; null when the AI did not answer. */
  aiComment?: string | null
}

export interface ScoreIssue {
  startSeconds: number
  endSeconds: number
  kind: 'Flat' | 'Sharp' | 'Rushing' | 'Dragging'
  amount: number
}

/** `AssignmentScope` of Harmonia-BE: the whole choir, members with given skills, or chosen members. */
export type AssignmentScope = 'all' | 'skillGroup' | 'individual'

/** An assignment the Choir Director gave (`PracticeAssignmentDto`): targets come as ids. */
export interface PracticeAssignment {
  id: string
  eventId?: string
  /** The song to practise, when one was attached (`PracticeAssignmentDto.SongId`). */
  songId?: string
  title: string
  instruction?: string
  scope: AssignmentScope
  /** Backend `DateTime`; read it with `parseUtc`. */
  dueDate: string
  skillIds: string[]
  memberIds: string[]
}

/** Body of POST /api/practice-assignments (CreatePracticeAssignmentRequestValidator). */
export interface AssignmentValues {
  /** One of the director's choirs (D8); every scope stays inside it, and it must serve the event when one is chosen. */
  choirId: string
  title: string
  instruction?: string
  eventId?: string
  songId?: string
  /** In display order; each must belong to the song. */
  materialIds?: string[]
  /** UTC ISO-8601, not in the past. */
  dueDate: string
  scope: AssignmentScope
  /** Required for `skillGroup`. */
  skillIds?: string[]
  /** Member profile ids, required for `individual`. */
  memberIds?: string[]
}

/** One review of a submission (`PracticeFeedbackDto`), oldest first; the last one carries the current result. */
export interface PracticeFeedback {
  id: string
  result: PracticeStatus
  comment: string | null
  reviewerName: string | null
  /** Backend `DateTime`; read it with `parseUtc`. */
  reviewedAt: string
}

/** A member's recorded attempt (`PracticeSubmissionDetailDto`). */
export interface PracticeSubmission {
  id: string
  assignmentId: string
  assignmentTitle: string
  /** Backend `DateTime`; read it with `parseUtc`. */
  assignmentDueDate: string
  memberName: string
  attemptNo: number
  submittedAt: string
  status: PracticeStatus
  durationSeconds: number | null
  /** Short-lived signed URL: fetch the submission again right before playback. */
  audioUrl: string
  feedbacks: PracticeFeedback[]
}

/** `ParticipationStatus` of Harmonia-BE: Invited until the member answers; a member never asked has none. */
export type ParticipationStatus = 'invited' | 'confirmed' | 'declined' | 'unsure'

export const participationStatusLabels: Record<ParticipationStatus, string> = {
  invited: 'Chưa phản hồi',
  confirmed: 'Sẽ tham gia',
  declined: 'Báo vắng',
  unsure: 'Chưa chắc',
}

/** One active member's readiness for an event, as raw counts (`EventPreparationProgressDto`, FE-46). */
export interface MemberProgress {
  memberId: string
  fullName: string
  participationStatus?: ParticipationStatus
  /** Rehearsals of the event that have started, and those the member was recorded Present or Late at. */
  rehearsalsHeld: number
  rehearsalsAttended: number
  /** Assignments of the event the member receives; passed and overdue by the newest attempt. */
  assignmentsTotal: number
  assignmentsPassed: number
  assignmentsOverdue: number
}
