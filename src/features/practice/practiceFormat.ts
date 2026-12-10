import dayjs from 'dayjs'

export const formatDuration = (seconds: number | null) =>
  seconds === null ? '—' : `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`

/**
 * An upcoming event in a select: title, date and time, place. The time is parish wall clock (UTC+7), shown on the
 * user's clock like the due-date checks (owner decision 2026-12-04).
 */
export const formatEventOption = (event: { title: string | null; eventDate: string; time: string; locationName: string }) =>
  [event.title || 'Chương trình', dayjs(`${event.eventDate}T${event.time.slice(0, 5)}:00+07:00`).format('DD/MM/YYYY HH:mm'), event.locationName].join(' · ')
