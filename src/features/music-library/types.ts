import { fileExtension } from '@/shared/utils/media'
import { MATERIAL_LABELS } from '@/shared/ui/glossary'

/**
 * Material kinds named in Report 1 FE-08 and FE-28, plus the interactive score (backend `MaterialType`, mapped in
 * songsApi; `InteractiveScore` since BE d550665, tbd-backlog B47).
 */
export type MaterialKind = 'sheetMusic' | 'lyrics' | 'sampleAudio' | 'rehearsalMaterial' | 'interactiveScore'

export const materialKinds: MaterialKind[] = ['sheetMusic', 'lyrics', 'sampleAudio', 'rehearsalMaterial', 'interactiveScore']

export const materialKindLabels: Record<MaterialKind, string> = {
  sheetMusic: 'Bản nhạc',
  lyrics: 'Lời bài hát',
  sampleAudio: MATERIAL_LABELS.sampleAudio,
  rehearsalMaterial: 'Tài liệu tập luyện',
  interactiveScore: 'Bản nhạc tương tác',
}

const documentExtensions = ['.pdf', '.png', '.jpg']
const audioExtensions = ['.mp3', '.m4a', '.wav']
// The backend renders MIDI into audio and note data: the practice room and the mobile app play that, the library offers the file.
const midiExtensions = ['.mid', '.midi']
// MusicXML, plain or zipped: the backend converts it to MIDI and renders its playback the same way (BE d550665).
const scoreExtensions = ['.musicxml', '.mxl']

/**
 * Accepted file extensions per kind (Harmonia-BE MusicMaterialService, BE d394db4, d550665); the backend checks them
 * again. Lyrics are a Word file or typed text; pdf/png/jpg lyrics uploaded earlier stay readable but cannot be uploaded.
 */
export const materialExtensions: Record<MaterialKind, string[]> = {
  sheetMusic: documentExtensions,
  lyrics: ['.docx'],
  sampleAudio: [...audioExtensions, ...midiExtensions],
  rehearsalMaterial: [...documentExtensions, ...audioExtensions, ...midiExtensions],
  interactiveScore: scoreExtensions,
}

/** 20 MiB, the backend limit (MusicMaterialService.MaxFileSizeBytes). */
export const maxMaterialBytes = 20 * 1024 * 1024

/** UploadMusicMaterialRequestValidator.MaxLyricsTextLength. */
export const maxLyricsTextLength = 20_000

export { fileExtension }

export const isMidiFile = (fileName: string | null) => fileName !== null && midiExtensions.includes(fileExtension(fileName))

export const isScoreFile = (fileName: string | null) => fileName !== null && scoreExtensions.includes(fileExtension(fileName))

/** A file the backend renders into playback with a chosen instrument (MIDI, or a MusicXML score). */
export const rendersPlayback = (fileName: string | null) => isMidiFile(fileName) || isScoreFile(fileName)

/** Audio the browser plays; a MIDI file is downloaded instead. */
export const isPlayableAudio = ({ fileName }: Pick<SongMaterial, 'fileName'>) =>
  fileName !== null && audioExtensions.includes(fileExtension(fileName))

/** `PlaybackInstrument` of Harmonia-BE: what the mobile app plays a MIDI file with. */
export type PlaybackInstrument = 'piano' | 'organ' | 'guitar' | 'stringEnsemble'

export const playbackInstrumentLabels: Record<PlaybackInstrument, string> = {
  piano: 'Piano',
  organ: 'Organ',
  guitar: 'Guitar',
  stringEnsemble: 'Dàn dây',
}

/** Fresh signed playback files rendered by the backend for one MIDI material. */
export interface MaterialPlayback {
  id: string
  songId: string
  title: string
  status: 'ready'
  schemaVersion: number
  durationSeconds: number
  instrument: PlaybackInstrument
  audioUrl: string
  notesUrl: string
  createdAt: string
}

export interface MidiPlaybackTrack {
  id: number
  name: string
}

export interface MidiPlaybackNote {
  pitch: number
  start: number
  duration: number
  velocity: number
  track: number
}

/** Schema v1 of the backend-generated notes.json; every time value is in seconds. */
export interface MidiPlaybackNotes {
  schemaVersion: 1
  timeUnit: 'seconds'
  durationSeconds: number
  notesEndSeconds: number
  minPitch: number
  maxPitch: number
  tracks: MidiPlaybackTrack[]
  notes: MidiPlaybackNote[]
}

export interface MaterialPlaybackBundle {
  playback: MaterialPlayback
  notes: MidiPlaybackNotes
}

/** `InteractiveScoreDto`: signed links and hashes of one revision of a score. Use at once; never store the links. */
export interface InteractiveScore {
  id: string
  revision: number
  scoreFormat: 'musicxml' | 'mxl'
  fileName: string
  scoreUrl: string
  scoreSha256: string
  audioUrl: string
  audioSha256: string
  notesUrl: string
  /** Null for a score saved before hashes were kept. */
  notesSha256: string | null
  durationSeconds: number
}

export interface TimedLyricLine {
  order: number
  text: string
  startSeconds: number
  endSeconds: number
}

/** `TimedLyricsDto`: the timing of a Lyrics material against one audio material. Not the note-by-note lyrics of a MusicXML score. */
export interface TimedLyrics {
  lyricsMaterialId: string
  audioMaterialId: string
  audioRevision: number
  lines: TimedLyricLine[]
}

/** Only these kinds can hold a timing (Harmonia-BE MusicMaterialService.UpdateTimedLyricsAsync, else 409 MATERIAL_NOT_AUDIO). */
export const supportsTimedLyrics = ({ kind, url }: Pick<SongMaterial, 'kind' | 'url'>) =>
  url !== null && (kind === 'sampleAudio' || kind === 'interactiveScore')

/** A song of the choir's music library (FE-27), as `SongDto` of GET /api/songs. Missing texts arrive as null. */
export interface Song {
  id: string
  title: string
  composer: string | null
  lyricist: string | null
  musicalKey: string | null
  tempo: string | null
  notes: string | null
  /** Active materials per kind (0 when none); absent on a song the Web just saved. */
  materialCounts?: Record<MaterialKind, number>
  /** Has a season, Mass type, ceremony type, theme or liturgical slot. */
  isClassified?: boolean
  /** Parts of the Mass the song is classified under, in slot order (B88, BE 9ff9c16); absent from an older backend. */
  liturgicalSlots?: NamedRef[]
  /** Past published programs whose approved list has the song, as the song-usage report counts them. */
  timesUsed?: number
  /** Non-expiring preview of page 1 of the song's sheet music; null when it has none. */
  sheetMusicThumbnailUrl?: string | null
  /** YYYY-MM-DD of the latest of those programs. */
  lastUsedDate?: string
}

/** "Nhập lễ, Hiệp lễ": the parts a song is classified under; undefined when none. */
export const songParts = (song: Song) => song.liturgicalSlots?.map((slot) => slot.name).join(', ') || undefined

/** Body of POST /api/songs and PUT /api/songs/{id}. PUT replaces every field, so the form always sends all of them. */
export interface SongValues {
  title: string
  composer?: string
  lyricist?: string
  musicalKey?: string
  tempo?: string
  notes?: string
}

/** A lookup entry a song is classified under (season, Mass type, ceremony type, theme, liturgical slot). */
export interface NamedRef {
  id: string
  name: string
}

export interface SkillRequirement {
  skillId: string
  skillName: string
  isMandatory: boolean
  /** People needed, 1–50 (BE d1ca63e); 1 when the song does not say. */
  requiredCount: number
}

/** GET /api/songs/{id}/classification: the FE-29 dimensions, each with any number of values. */
export interface SongClassification {
  liturgicalSeasons: NamedRef[]
  massTypes: NamedRef[]
  ceremonyTypes: NamedRef[]
  songThemes: NamedRef[]
  /** Where in the Mass the song fits (Nhập lễ, Đáp ca…); the song suggestions match on it. */
  liturgicalSlots: NamedRef[]
  vocalRequirements: SkillRequirement[]
  instrumentRequirements: SkillRequirement[]
}

export interface SkillRequirementValue {
  skillId: string
  isMandatory: boolean
  requiredCount: number
}

/** Body of PUT /api/songs/{id}/classification: the full desired set; anything left out is removed from the song. */
export interface SongClassificationValues {
  liturgicalSeasonIds: string[]
  massTypeIds: string[]
  ceremonyTypeIds: string[]
  songThemeIds: string[]
  liturgicalSlotIds: string[]
  vocalRequirements: SkillRequirementValue[]
  instrumentRequirements: SkillRequirementValue[]
}

/** A material of a song, as `MusicMaterialDto` of GET /api/music-materials. */
export interface SongMaterial {
  id: string
  kind: MaterialKind
  title: string
  /** Original name, for display only; null for typed lyrics. */
  fileName: string | null
  fileSizeBytes: number | null
  /** 1 on upload, +1 on every file replacement; `TimedLyrics.audioRevision` is compared with it. */
  fileRevision: number
  targetSkillId: string | null
  targetSkillName: string | null
  /** Short-lived signed URL: never stored, the list is fetched again instead. Null for typed lyrics. */
  url: string | null
  /** Lyrics typed as text; null for every material with a file. */
  lyricsText: string | null
  /** Backend `DateTime`; read it with `parseUtc`. */
  createdAt: string
  /** MusicXML scores: the voice part given to each part of the current file (BE bf904ac); absent from an older backend. */
  trackVoiceParts?: TrackVoicePart[]
}

/** `ScoreTrackVoicePartDto`: a `<part>` of the MusicXML file and the Vocal skill it is. */
export interface TrackVoicePart {
  partId: string
  skillId: string
}

/** A note of a score on the timeline of its playback; a tied note is one note. Times are in seconds. */
export interface ScoreNote {
  partId: string
  /** MIDI number. */
  pitch: number
  start: number
  duration: number
}

/** What the Web reads of a score's notes.json v2; a score saved before v2 has no part, no measure and no note. */
export interface ScoreOutline {
  revision: number
  parts: { id: string; name: string }[]
  /** Written measures, counted from 1 as the backend does (ScoreTimelineReader.cs), whatever number is printed. */
  measureCount: number
  measures: { measure: number; start: number; end: number }[]
  notes: ScoreNote[]
}

/** Form fields of the multipart upload; the song comes from the page. Lyrics send a file or the text, never both. */
export interface UploadMaterialValues {
  kind: MaterialKind
  title: string
  targetSkillId?: string
  file?: File
  lyricsText?: string
  /** MIDI files only; the backend renders with piano when it is left out. */
  instrument?: PlaybackInstrument
}

/** Search and classification filters of GET /api/songs; they combine with AND on the server. */
export interface SongFilters {
  /** Matches title, composer and lyricist. */
  search: string
  seasonId?: string
  massTypeId?: string
  ceremonyTypeId?: string
  /** Also finds the songs of its sub-themes. */
  themeId?: string
  slotId?: string
  /** Matches a vocal or an instrument requirement. */
  skillId?: string
  /** 'no': songs with no season, Mass type, ceremony type, theme or slot yet. */
  classified?: 'yes' | 'no'
  /** Songs with no active material of this kind. */
  missingMaterial?: MaterialKind
}

/** Body of PUT /api/music-materials/{id}: the file and the kind stay as uploaded. */
export interface MaterialValues {
  title: string
  /** Absent: the material is for the whole choir. */
  targetSkillId?: string
  /** Required for typed lyrics, which have no file to replace; absent for every other material. */
  lyricsText?: string
  /** Left out keeps the mapping, an empty list clears it; sent with the `fileRevision` it was built from. */
  trackVoiceParts?: TrackVoicePart[]
  fileRevision?: number
}

/** `LearningStatus` of Harmonia-BE; the wording follows the mobile app. NotStarted: the member never marked it. */
export type LearningStatus = 'notStarted' | 'needsPractice' | 'learned'

export const learningStatuses: LearningStatus[] = ['notStarted', 'needsPractice', 'learned']

export const learningStatusLabels: Record<LearningStatus, string> = {
  notStarted: 'Chưa học',
  needsPractice: 'Cần tập thêm',
  learned: 'Đã thuộc',
}

/**
 * One member expected to learn a material (FE-09), as `MaterialLearningProgressDetailDto`: every active member, or
 * only those with the target skill approved.
 */
export interface LearningProgress {
  memberId: string
  fullName: string
  status: LearningStatus
  /** Backend `DateTime`, absent while NotStarted; read it with `parseUtc`. */
  updatedAt: string | null
}
