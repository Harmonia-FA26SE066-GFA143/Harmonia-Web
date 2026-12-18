import dayjs from 'dayjs'

export const formatDuration = (seconds: number | null) =>
  seconds === null ? '—' : `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`

/**
 * An upcoming event in a select: title, date and time, place. The time is parish wall clock (UTC+7), shown on the
 * user's clock like the due-date checks (owner decision 2026-12-04).
 */
export const formatEventOption = (event: { title: string | null; eventDate: string; time: string; locationName: string }) =>
  [event.title || 'Lễ', dayjs(`${event.eventDate}T${event.time.slice(0, 5)}:00+07:00`).format('DD/MM/YYYY HH:mm'), event.locationName].join(' · ')

/** Pitch, tempo or the rest: each kind has one colour, always beside its words in the list under the wave. */
export const stretchKind = ({ kind }: { kind: string }) =>
  kind === 'Flat' || kind === 'Sharp' ? 'pitch' : kind === 'Rushing' || kind === 'Dragging' ? 'tempo' : 'other'

/** Sent on the window when one player starts, so the other players of the page stop. */
const playbackEvent = 'harmonia:playback'

/**
 * One recording at a time: pauses every other `<audio>` of the page and tells the players that keep their media out of
 * the page (wavesurfer) to stop.
 */
export function claimPlayback(source: HTMLMediaElement) {
  document.querySelectorAll('audio').forEach((other) => other !== source && other.pause())
  window.dispatchEvent(new CustomEvent(playbackEvent, { detail: source }))
}

/** Calls `stop` when a player other than `own()` starts. */
export function onOtherPlayback(own: () => HTMLMediaElement | null | undefined, stop: () => void) {
  const listener = (event: Event) => {
    if ((event as CustomEvent<HTMLMediaElement>).detail !== own()) stop()
  }
  window.addEventListener(playbackEvent, listener)
  return () => window.removeEventListener(playbackEvent, listener)
}
