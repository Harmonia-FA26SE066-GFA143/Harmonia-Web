import dayjs from 'dayjs'
import type { LookupItem } from '@/features/system-categories/types'
import type { LiturgicalDay } from './types'

/** From this hour a Mass on the eve of a new season belongs to that season (LiturgicalSeasonResolver.VigilFrom). */
const vigilFromHour = 17

/** What the synced calendar suggests for a new Mass; each field is absent when nothing fits. */
export interface DaySuggestion {
  title?: string
  seasonId?: string
  massTypeId?: string
}

const sameName = (a: string, b: string) => a.trim().toLocaleLowerCase('vi') === b.trim().toLocaleLowerCase('vi')
const isSunday = (date: string) => dayjs(date).day() === 0
/** A Sunday of its own, not a feast that falls on one: "Chúa nhật III Mùa Vọng", or an untranslated "… Sunday …". */
const isSundayCelebration = (name: string) => /^chúa nhật\b/i.test(name.trim()) || /\bSunday\b/.test(name)

const rankTypes: Record<string, string> = {
  Solemnity: 'Lễ trọng',
  Feast: 'Lễ kính',
  'Obligatory Memorial': 'Lễ nhớ',
  'Optional Memorial': 'Lễ nhớ',
}

/** The Mass type a day calls for, by the names of the default catalog (SongCatalogs.json MassTypes). */
function massTypeName(day: LiturgicalDay, vigil: boolean) {
  if (vigil) return 'Lễ vọng'
  if (isSundayCelebration(day.celebrationName)) return 'Lễ Chúa nhật'
  if (day.rankKey && rankTypes[day.rankKey]) return rankTypes[day.rankKey]
  return isSunday(day.date) ? 'Lễ Chúa nhật' : 'Lễ ngày thường'
}

/**
 * Title, season and Mass type for a new Mass on `day`, at `time` (HH:mm) when chosen. The season follows the backend
 * (LiturgicalSeasonResolver): from 17:00 on the eve of a new season, that season. An evening Mass before a Sunday or a
 * solemnity is its vigil, so it takes that day's name and the Mass type "Lễ vọng". Catalog entries are matched by name
 * or calendar key; an entry the Admin renamed or switched off is simply not suggested.
 */
export function suggestFromDay({
  day,
  nextDay,
  time,
  seasons,
  massTypes,
}: Readonly<{ day?: LiturgicalDay; nextDay?: LiturgicalDay; time?: string; seasons: LookupItem[]; massTypes: LookupItem[] }>): DaySuggestion {
  if (!day) return {}
  const evening = time !== undefined && Number(time.slice(0, 2)) >= vigilFromHour
  const vigil = Boolean(evening && nextDay && (isSunday(nextDay.date) || nextDay.rankKey === 'Solemnity'))
  const of = vigil && nextDay ? nextDay : day
  const seasonKey = evening && nextDay?.seasonKey && nextDay.seasonKey !== day.seasonKey ? nextDay.seasonKey : day.seasonKey
  const typeName = massTypeName(of, vigil)
  return {
    title: of.celebrationName || undefined,
    seasonId: seasonKey ? seasons.find((season) => season.calendarKey === seasonKey)?.id : undefined,
    massTypeId: massTypes.find((type) => sameName(type.name, typeName))?.id,
  }
}
