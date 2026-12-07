import dayjs from 'dayjs'

/**
 * A backend `DateTime`. Values read back from the database can lack the `Z` suffix although they are UTC
 * (tbd-backlog B7), and the browser would read such a string as local time; it is read as UTC here.
 */
export function parseUtc(value: string): Date {
  // A date without a time (a DateOnly) has nothing to mark as UTC: `2026-12-07Z` would be an invalid date.
  return new Date(!value.includes('T') || /(Z|[+-]\d{2}:?\d{2})$/i.test(value) ? value : `${value}Z`)
}

/** Today in Vietnam (UTC+7, no daylight saving) as `YYYY-MM-DD`: the date the backend compares `DateOnly` values with (VietnamTime). */
export const vietnamToday = (now = Date.now()) => new Date(now + 7 * 3_600_000).toISOString().slice(0, 10)

/** Vietnam wall-clock time to the minute, `YYYY-MM-DDTHH:mm`: compares as text with an event's date and time. */
export const vietnamNow = (now = Date.now()) => new Date(now + 7 * 3_600_000).toISOString().slice(0, 16)

/** A backend `DateTime` in the browser's time, as `DD/MM/YYYY HH:mm`. */
export const formatDateTime = (value: string) => dayjs(parseUtc(value)).format('DD/MM/YYYY HH:mm')
