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

/** `PracticeKind` of Harmonia-BE (efb7e02): what an assignment asks for, which decides how recordings are scored. */
export type PracticeKind = 'Any' | 'Vocal' | 'Instrument' | 'Other'

export const practiceKindLabels: Record<PracticeKind, string> = {
  Any: 'Không chỉ định',
  Vocal: 'Giọng hát',
  Instrument: 'Nhạc cụ',
  Other: 'Khác',
}

export const practiceKindOptions = (Object.keys(practiceKindLabels) as PracticeKind[]).map((value) => ({ value, label: practiceKindLabels[value] }))

/**
 * `PracticeAudioScoreResponse`: advisory, 0–100. A sung recording weighs pitch 70% and rhythm 30%; an instrument one
 * (`recordingKind`) chords 60% and rhythm 40%, with no pitch score or track (BE efb7e02).
 */
export interface SubmissionScore {
  score: number
  /** Null for an instrument recording. */
  pitchScore: number | null
  rhythmScore: number
  /** Share of the reference the recording matched; `score` is weighted by it since BE 886a94d. */
  coveragePercent: number
  /** The MIDI voice part scored: the member's own when a track is named after it, else the best match. */
  trackName: string | null
  /** Absent from an older backend, which scored singing only. */
  recordingKind?: 'Vocal' | 'Instrument'
  /** Share of chords played right; null for a sung recording. */
  chordScore?: number | null
  /** The part the member seems to sing instead of their own (BE 2e36915); null when they hold it. */
  matchedTrackName?: string | null
  /** The worst stretches (≤ 5), in recording order; see `ScoreIssue.amount` for the units. */
  issues?: ScoreIssue[]
  /** BE d721092: 2–3 Vietnamese sentences the AI wrote from the numbers; null when the AI did not answer. */
  aiComment?: string | null
  /** Why there is no comment, e.g. AI_QUOTA_EXCEEDED, EXTERNAL_AI_FAILED (BE 886a94d). */
  aiCommentError?: string | null
  /** The scored track names no voice part, so it may not be the member's own (BE bf904ac). */
  isTrackVoicePartUnknown?: boolean
}

export interface ScoreIssue {
  startSeconds: number
  endSeconds: number
  kind: 'Flat' | 'Sharp' | 'Rushing' | 'Dragging' | 'WrongChord' | 'Stopped' | 'KeyShift' | 'WrongPart'
  /**
   * Semitones for Flat/Sharp and KeyShift (signed, positive = higher), % of tempo for Rushing/Dragging, % of chords
   * wrong for WrongChord, seconds for Stopped, points above the own part for WrongPart (PracticeScoreIssue.cs).
   */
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
  /** Absent from an older backend. */
  kind?: PracticeKind
  /** Backend `DateTime`; read it with `parseUtc`. */
  dueDate: string
  skillIds: string[]
  memberIds: string[]
  /** Attached materials, in order. */
  materialIds?: string[]
  /** The passage to practise (BE bf904ac); null or absent for the whole song. */
  fromMeasure?: number | null
  toMeasure?: number | null
  referenceMaterialId?: string | null
  /** The revision of the score the passage was chosen on; a replaced file can no longer be scored. */
  referenceFileRevision?: number | null
}

/** Measures counted from 1 in written order, both ends included, on one attached MusicXML score. */
export interface Passage {
  fromMeasure: number
  toMeasure: number
  referenceMaterialId: string
}

export const passageText = ({ fromMeasure, toMeasure }: { fromMeasure?: number | null; toMeasure?: number | null }) => {
  if (!fromMeasure || !toMeasure) return undefined
  return fromMeasure === toMeasure ? `Ô nhịp ${fromMeasure}` : `Ô nhịp ${fromMeasure}–${toMeasure}`
}

/** `PracticeMeasureStatisticsDto` (BE ee471be): how many members of a voice part stray at each measure. No names. */
export interface MeasureStatistics {
  skillName: string
  fileRevision: number
  /** Measures sung by fewer members are left out. */
  minimumMemberCount: number
  measures: MeasureStatistic[]
}

export interface MeasureStatistic {
  measure: number
  coveredMemberCount: number
  affectedMemberCount: number
  /** 0–100. */
  errorRate: number
  issues: Partial<Record<'flat' | 'sharp' | 'rushing' | 'dragging', number>>
}

/** Body of POST /api/practice-assignments (CreatePracticeAssignmentRequestValidator). */
export interface AssignmentValues extends Partial<Passage> {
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
  /** How recordings are scored automatically; Any when left out. */
  kind?: PracticeKind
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
