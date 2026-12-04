import dayjs from 'dayjs'
import { vietnamToday } from '@/lib/api/dates'

/**
 * A rehearsal or service-preparation session (`RehearsalDto` of Harmonia-BE, FE-26). It has no name and no status;
 * the program and the location are optional. This supersedes the required name, location and songs of the owner
 * decisions of 2026-09-29 and 2026-09-30 (owner decision 2026-10-07: follow the BE).
 */
export interface Rehearsal {
  id: string
  /** The choir holding it (D8); absent on sessions made before choirs had directors, and on a joint one. Set on creation only. */
  choirId?: string
  /** The liturgical program it prepares, if any. */
  eventId?: string
  /**
   * A joint rehearsal of every choir serving the program (BE 69c9d47, `CreateRehearsalRequest.IsJoint`): it has no choir,
   * needs a program, only the lead choir's director plans it, and its program cannot change (REHEARSAL_JOINT_EVENT_LOCKED).
   */
  isJoint?: boolean
  /** A worship location of the catalog. */
  locationId?: string
  locationName?: string
  /** Backend `DateTime`s; read them with `parseUtc`. */
  startAt: string
  endAt: string
  note?: string
  /** Songs to practise, in order. */
  songs: RehearsalSong[]
  /**
   * The caller may change it and record its attendance (RehearsalDto.cs `CanManage`): false on a joint rehearsal whose
   * program another choir leads. Absent on a session the Web built itself.
   */
  canManage?: boolean
}

export interface RehearsalSong {
  songId: string
  songTitle: string
  /** What to work on in this song (≤ 500, UpdateRehearsalSongRequestValidator). */
  note?: string
}

export type RehearsalValues = Omit<Rehearsal, 'id' | 'locationName'>

/** Filters of GET /api/rehearsals; the dates apply to the start, as YYYY-MM-DD. */
export interface RehearsalFilters {
  eventId?: string
  fromDate?: string
  toDate?: string
}

/** When the Mass of a program begins: its date and time are the parish wall clock (UTC+7), as `isSongListClosed` reads them. */
export const massStartsAt = (program: { date: string; time: string }) => Date.parse(`${program.date}T${program.time.slice(0, 5)}:00+07:00`)

/**
 * Owner decision in chat 2026-12-03: a session that prepares a Mass ends no later than the Mass begins (ending at its
 * start is fine). Harmonia-BE 48b3a5d does not check this (`RehearsalService.CheckEventAsync` only refuses a missing or
 * cancelled event), so the Web form is the only guard until the backend adds it.
 */
export const endsAfterMass = (endAt: string, program: { date: string; time: string }) => Date.parse(endAt) > massStartsAt(program)

/** Upcoming until the session has ended; the backend refuses to edit it afterwards (REHEARSAL_ALREADY_PASSED). */
export const isUpcoming = (rehearsal: Pick<Rehearsal, 'endAt'>, now = Date.now()) => Date.parse(rehearsal.endAt) >= now

export const isRehearsalDay = (rehearsal: Pick<Rehearsal, 'startAt'>, now = new Date()) =>
  new Date(rehearsal.startAt).toDateString() === now.toDateString()

/** The public settings that open and lock the attendance sheet (B49, `GET /api/system-settings/public`). */
export interface AttendanceSettings {
  attendanceStartCheck?: boolean
  attendanceOpensMinutesBefore?: number
  attendanceLockDaysAfter?: number
}

/**
 * When the attendance sheet takes records (RehearsalAttendanceService.cs:54-63, BE 2e6de91): from
 * `Rehearsal.AttendanceOpensMinutesBefore` before the start, until the end day plus `Rehearsal.AttendanceLockDaysAfter`
 * (parish dates). With the check switched off, or settings not read, neither applies and the server decides on save.
 */
export function attendanceWindow(rehearsal: Pick<Rehearsal, 'startAt' | 'endAt'>, settings?: AttendanceSettings, now = Date.now()) {
  if (!settings?.attendanceStartCheck) return { notOpen: false, locked: false, opensAt: undefined, lastDate: undefined }
  const opensAt = Date.parse(rehearsal.startAt) - (settings.attendanceOpensMinutesBefore ?? 0) * 60_000
  const lastDate = dayjs(vietnamToday(Date.parse(rehearsal.endAt))).add(settings.attendanceLockDaysAfter ?? 0, 'day').format('YYYY-MM-DD')
  return { notOpen: now < opensAt, locked: vietnamToday(now) > lastDate, opensAt, lastDate }
}

/**
 * The schedule's "Điểm danh" (record) or "Xem điểm danh" (read only) label. With the settings known it follows the
 * sheet's own window (audit G1); without them, the session is today or already held.
 */
export const canTakeAttendance = (rehearsal: Pick<Rehearsal, 'startAt' | 'endAt'>, settings?: AttendanceSettings, now = new Date()) => {
  if (settings?.attendanceStartCheck !== undefined) {
    const window = attendanceWindow(rehearsal, settings, now.getTime())
    return !window.notOpen && !window.locked
  }
  return isRehearsalDay(rehearsal, now) || Date.parse(rehearsal.startAt) <= now.getTime()
}

/** A take recorded in the practice room (`RehearsalRecordingDto`, BE 90af733, B43); members of the choir listen on mobile. */
export interface RehearsalRecording {
  id: string
  /** Absent for a take of the whole session. */
  songId?: string
  title?: string
  fileSizeBytes: number
  /** Reported by the recorder, display only. */
  durationSeconds?: number
  /** Short-lived signed URL: the list is read again instead of storing it. */
  audioUrl: string
  /** Backend `DateTime`; read it with `parseUtc`. */
  createdAt: string
}

export interface RecordingValues {
  file: File
  songId?: string
  title?: string
  durationSeconds?: number
}
