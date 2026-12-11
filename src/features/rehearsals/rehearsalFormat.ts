import dayjs from 'dayjs'
import type { Rehearsal } from './types'

const liturgicalWeekdays = ['Chúa Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'] as const

/** "Thứ Sáu, 18/09/2026 · 19:30–21:00" */
export function formatRehearsalTime({ startAt, endAt }: Pick<Rehearsal, 'startAt' | 'endAt'>): string {
  const start = dayjs(startAt)
  const weekday = liturgicalWeekdays[start.day()]
  return `${weekday}, ${start.format('DD/MM/YYYY')} · ${start.format('HH:mm')}–${dayjs(endAt).format('HH:mm')}`
}

/** Short label for pickers, as a session has no name: "18/09 19:30 · Phòng tập nhà xứ", with "Buổi tập chung" for a joint one. */
export const rehearsalLabel = ({ startAt, locationName, isJoint }: Pick<Rehearsal, 'startAt' | 'locationName' | 'isJoint'>) =>
  [dayjs(startAt).format('DD/MM HH:mm'), locationName, isJoint && 'Buổi tập chung'].filter(Boolean).join(' · ')
