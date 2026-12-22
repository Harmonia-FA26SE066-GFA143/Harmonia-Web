import { describe, expect, it } from 'vitest'
import { suggestFromDay } from './daySuggestion'
import type { LiturgicalDay } from './types'

const seasons = [
  { id: 'advent', name: 'Mùa Vọng', calendarKey: 'Advent' },
  { id: 'christmas', name: 'Mùa Giáng Sinh', calendarKey: 'Christmas' },
  { id: 'dated', name: 'Mùa riêng', calendarKey: null },
]
const massTypes = ['Lễ Chúa nhật', 'Lễ ngày thường', 'Lễ trọng', 'Lễ kính', 'Lễ nhớ', 'Lễ vọng'].map((name, index) => ({ id: `t${index}`, name }))
const typeOf = (name: string) => massTypes.find((type) => type.name === name)?.id

const day = (date: string, celebrationName: string, seasonKey: string, rankKey?: string): LiturgicalDay => ({ date, celebrationName, seasonKey, rankKey })

describe('suggestFromDay', () => {
  it('fills a feast on a Sunday from its rank, its name and its season (27/12/2026, Holy Family)', () => {
    const holyFamily = day('2026-12-27', 'Thánh Gia Thất Chúa Giêsu, Đức Maria và Thánh Giuse', 'Christmas', 'Feast')
    expect(suggestFromDay({ day: holyFamily, seasons, massTypes })).toEqual({
      title: 'Thánh Gia Thất Chúa Giêsu, Đức Maria và Thánh Giuse',
      seasonId: 'christmas',
      massTypeId: typeOf('Lễ kính'),
    })
  })

  it('takes a Sunday of its own as "Lễ Chúa nhật", whatever its rank, and a plain weekday as "Lễ ngày thường"', () => {
    expect(suggestFromDay({ day: day('2026-12-13', 'Chúa nhật III Mùa Vọng (Gaudete)', 'Advent', 'Solemnity'), seasons, massTypes }).massTypeId).toBe(typeOf('Lễ Chúa nhật'))
    expect(suggestFromDay({ day: day('2026-12-13', 'Third Sunday of Advent', 'Advent', 'Solemnity'), seasons, massTypes }).massTypeId).toBe(typeOf('Lễ Chúa nhật'))
    expect(suggestFromDay({ day: day('2026-12-15', 'Thứ Ba tuần III Mùa Vọng', 'Advent'), seasons, massTypes }).massTypeId).toBe(typeOf('Lễ ngày thường'))
    expect(suggestFromDay({ day: day('2026-12-14', 'Thánh Gioan Thánh Giá', 'Advent', 'Obligatory Memorial'), seasons, massTypes }).massTypeId).toBe(typeOf('Lễ nhớ'))
  })

  it('makes an evening Mass before a solemnity its vigil, in the season of the next day, as the backend does', () => {
    const eve = day('2026-12-24', 'Thứ Năm tuần IV Mùa Vọng', 'Advent')
    const christmas = day('2026-12-25', 'Chúa Giáng Sinh', 'Christmas', 'Solemnity')
    expect(suggestFromDay({ day: eve, nextDay: christmas, time: '21:00', seasons, massTypes })).toEqual({
      title: 'Chúa Giáng Sinh',
      seasonId: 'christmas',
      massTypeId: typeOf('Lễ vọng'),
    })
    // In the morning it is still the weekday of Advent.
    expect(suggestFromDay({ day: eve, nextDay: christmas, time: '06:00', seasons, massTypes })).toEqual({
      title: 'Thứ Năm tuần IV Mùa Vọng',
      seasonId: 'advent',
      massTypeId: typeOf('Lễ ngày thường'),
    })
  })

  it('suggests nothing it cannot match, and nothing for a day not synced', () => {
    const renamed = massTypes.filter((type) => type.name !== 'Lễ kính')
    expect(suggestFromDay({ day: day('2026-12-27', 'Thánh Gia Thất', 'Lent', 'Feast'), seasons, massTypes: renamed })).toEqual({
      title: 'Thánh Gia Thất',
      seasonId: undefined,
      massTypeId: undefined,
    })
    expect(suggestFromDay({ day: undefined, seasons, massTypes })).toEqual({})
  })
})
