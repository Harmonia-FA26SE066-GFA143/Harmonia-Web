import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api/errors'
import {
  getSlotRequirements,
  listCatalogItems,
  listLocations,
  listLookup,
  listMassSchedules,
  listSeasons,
  listSkills,
  listSlots,
  listSongThemes,
  saveCatalogItem,
  saveLocation,
  saveMassSchedule,
  saveSeason,
  saveSkill,
  saveSlot,
  saveSlotRequirements,
  saveSongTheme,
} from './categoriesApi'

const fetchMock = vi.fn<typeof fetch>()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  localStorage.clear()
})

afterEach(() => {
  vi.unstubAllGlobals()
  fetchMock.mockReset()
})

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

describe('listLookup', () => {
  it.each([
    ['seasons', '/api/lookups/liturgical-seasons'],
    ['massTypes', '/api/lookups/mass-types'],
    ['ceremonyTypes', '/api/lookups/ceremony-types'],
    ['eventCategories', '/api/lookups/event-categories'],
    ['skillCategories', '/api/lookups/skill-categories'],
    ['songThemes', '/api/lookups/song-themes'],
    ['liturgicalSlots', '/api/lookups/liturgical-slots'],
    ['skills', '/api/lookups/skills'],
    ['worshipLocations', '/api/lookups/worship-locations'],
  ] as const)('queries active entries for %s at %s without includeInactive', async (kind, pathname) => {
    fetchMock.mockResolvedValueOnce(jsonResponse([{ id: '1', name: 'Mục 1' }]))

    await expect(listLookup(kind)).resolves.toEqual([{ id: '1', name: 'Mục 1' }])
    const url = new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost')
    expect(url.pathname).toBe(pathname)
    expect(url.search).toBe('')
  })
})

describe('basic catalogs', () => {
  it.each([
    ['massTypes', '/api/lookups/mass-types'],
    ['ceremonyTypes', '/api/lookups/ceremony-types'],
    ['eventCategories', '/api/lookups/event-categories'],
    ['skillCategories', '/api/lookups/skill-categories'],
  ] as const)('listCatalogItems(%s) passes includeInactive=true', async (kind, pathname) => {
    fetchMock.mockResolvedValueOnce(jsonResponse([]))

    await listCatalogItems(kind)
    const url = new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost')
    expect(url.pathname).toBe(pathname)
    expect(Object.fromEntries(url.searchParams)).toEqual({ includeInactive: 'true' })
  })

  it('saveCatalogItem posts on create and puts on update with trimmed description or null', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ id: 'c1', name: 'Lễ trọng', description: null, isActive: true }))
    await saveCatalogItem('massTypes', undefined, { name: 'Lễ trọng', description: '   ', isActive: true })
    expect(fetchMock.mock.calls[0][1]?.method).toBe('POST')
    expect(new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost').pathname).toBe('/api/lookups/mass-types')
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ name: 'Lễ trọng', description: null, isActive: true })

    fetchMock.mockResolvedValueOnce(jsonResponse({ id: 'c1', name: 'Lễ trọng', description: 'Ghi chú', isActive: false }))
    await saveCatalogItem('massTypes', 'c1', { name: 'Lễ trọng', description: '  Ghi chú  ', isActive: false })
    expect(fetchMock.mock.calls[1][1]?.method).toBe('PUT')
    expect(new URL(String(fetchMock.mock.calls[1][0]), 'http://localhost').pathname).toBe('/api/lookups/mass-types/c1')
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual({ name: 'Lễ trọng', description: 'Ghi chú', isActive: false })
  })
})

describe('skills', () => {
  it('listSkills queries /api/lookups/skills?includeInactive=true', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse([]))
    await listSkills()
    const url = new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost')
    expect(url.pathname).toBe('/api/lookups/skills')
    expect(Object.fromEntries(url.searchParams)).toEqual({ includeInactive: 'true' })
  })

  it('saveSkill creates and updates with categoryId, gender, and trimmed description', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ id: 'sk1', categoryId: 'cat1', name: 'Soprano', description: null, gender: 'Female', isActive: true }))
    await saveSkill(undefined, { categoryId: 'cat1', name: 'Soprano', description: '', gender: 'Female', isActive: true })
    expect(fetchMock.mock.calls[0][1]?.method).toBe('POST')
    expect(new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost').pathname).toBe('/api/lookups/skills')
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      categoryId: 'cat1',
      name: 'Soprano',
      description: null,
      gender: 'Female',
      isActive: true,
    })

    fetchMock.mockResolvedValueOnce(jsonResponse({ id: 'sk1', categoryId: 'cat1', name: 'Soprano', description: 'Nữ cao', gender: null, isActive: true }))
    await saveSkill('sk1', { categoryId: 'cat1', name: 'Soprano', description: 'Nữ cao', gender: null, isActive: true })
    expect(fetchMock.mock.calls[1][1]?.method).toBe('PUT')
    expect(new URL(String(fetchMock.mock.calls[1][0]), 'http://localhost').pathname).toBe('/api/lookups/skills/sk1')
  })
})

describe('songThemes', () => {
  it('listSongThemes queries /api/lookups/song-themes?includeInactive=true', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse([]))
    await listSongThemes()
    const url = new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost')
    expect(url.pathname).toBe('/api/lookups/song-themes')
    expect(Object.fromEntries(url.searchParams)).toEqual({ includeInactive: 'true' })
  })

  it('saveSongTheme sends parentId as null when omitted and updates via PUT', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ id: 't1', name: 'Mùa Chay', description: null, parentId: null, isActive: true }))
    await saveSongTheme(undefined, { name: 'Mùa Chay', description: null, parentId: null, isActive: true })
    expect(fetchMock.mock.calls[0][1]?.method).toBe('POST')
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      name: 'Mùa Chay',
      description: null,
      parentId: null,
      isActive: true,
    })

    fetchMock.mockResolvedValueOnce(jsonResponse({ id: 't2', name: 'Thống hối', description: null, parentId: 't1', isActive: true }))
    await saveSongTheme('t2', { name: 'Thống hối', description: null, parentId: 't1', isActive: true })
    expect(fetchMock.mock.calls[1][1]?.method).toBe('PUT')
    expect(new URL(String(fetchMock.mock.calls[1][0]), 'http://localhost').pathname).toBe('/api/lookups/song-themes/t2')
  })
})

describe('seasons', () => {
  it('listSeasons queries /api/lookups/liturgical-seasons?includeInactive=true', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse([]))
    await listSeasons()
    const url = new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost')
    expect(url.pathname).toBe('/api/lookups/liturgical-seasons')
    expect(Object.fromEntries(url.searchParams)).toEqual({ includeInactive: 'true' })
  })

  it('saveSeason posts and puts SaveLiturgicalSeasonRequest', async () => {
    const payload = { name: 'Mùa Vọng', calendarKey: 'Advent' as const, startDate: null, endDate: null, colorHex: '#6A1B9A', isActive: true }
    fetchMock.mockResolvedValueOnce(jsonResponse({ id: 's1', ...payload }))
    await saveSeason(undefined, payload)
    expect(fetchMock.mock.calls[0][1]?.method).toBe('POST')
    expect(new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost').pathname).toBe('/api/lookups/liturgical-seasons')
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual(payload)

    fetchMock.mockResolvedValueOnce(jsonResponse({ id: 's1', ...payload }))
    await saveSeason('s1', payload)
    expect(fetchMock.mock.calls[1][1]?.method).toBe('PUT')
    expect(new URL(String(fetchMock.mock.calls[1][0]), 'http://localhost').pathname).toBe('/api/lookups/liturgical-seasons/s1')
  })
})

describe('slots and requirements', () => {
  it('listSlots and saveSlot call /api/lookups/liturgical-slots', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse([]))
    await listSlots()
    expect(new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost').pathname).toBe('/api/lookups/liturgical-slots')

    fetchMock.mockResolvedValueOnce(jsonResponse({ id: 'sl1', name: 'Nhập lễ', defaultOrder: 1, isActive: true }))
    await saveSlot(undefined, { name: 'Nhập lễ', defaultOrder: 1, isActive: true })
    expect(fetchMock.mock.calls[1][1]?.method).toBe('POST')

    fetchMock.mockResolvedValueOnce(jsonResponse({ id: 'sl1', name: 'Nhập lễ', defaultOrder: 2, isActive: true }))
    await saveSlot('sl1', { name: 'Nhập lễ', defaultOrder: 2, isActive: true })
    expect(fetchMock.mock.calls[2][1]?.method).toBe('PUT')
    expect(new URL(String(fetchMock.mock.calls[2][0]), 'http://localhost').pathname).toBe('/api/lookups/liturgical-slots/sl1')
  })

  it('getSlotRequirements and saveSlotRequirements call /api/lookups/liturgical-slots/{id}/requirements', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse([{ skillId: 'sk1', skillName: 'Lĩnh xướng', requiredCount: 1 }]))
    await expect(getSlotRequirements('sl1')).resolves.toEqual([{ skillId: 'sk1', skillName: 'Lĩnh xướng', requiredCount: 1 }])
    expect(new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost').pathname).toBe('/api/lookups/liturgical-slots/sl1/requirements')

    fetchMock.mockResolvedValueOnce(jsonResponse([{ skillId: 'sk1', skillName: 'Lĩnh xướng', requiredCount: 2 }]))
    await saveSlotRequirements('sl1', [{ skillId: 'sk1', requiredCount: 2 }])
    expect(fetchMock.mock.calls[1][1]?.method).toBe('PUT')
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual({ requirements: [{ skillId: 'sk1', requiredCount: 2 }] })
  })
})

describe('locations', () => {
  it('listLocations and saveLocation trim address to null when blank', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse([]))
    await listLocations()
    expect(new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost').pathname).toBe('/api/lookups/worship-locations')

    fetchMock.mockResolvedValueOnce(jsonResponse({ id: 'loc1', name: 'Nhà thờ', address: null, isActive: true }))
    await saveLocation(undefined, { name: 'Nhà thờ', address: '   ', isActive: true })
    expect(fetchMock.mock.calls[1][1]?.method).toBe('POST')
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual({ name: 'Nhà thờ', address: null, isActive: true })

    fetchMock.mockResolvedValueOnce(jsonResponse({ id: 'loc1', name: 'Nhà thờ', address: '123 Đường A', isActive: false }))
    await saveLocation('loc1', { name: 'Nhà thờ', address: '  123 Đường A ', isActive: false })
    expect(fetchMock.mock.calls[2][1]?.method).toBe('PUT')
    expect(new URL(String(fetchMock.mock.calls[2][0]), 'http://localhost').pathname).toBe('/api/lookups/worship-locations/loc1')
  })
})

describe('mass schedules', () => {
  it('listMassSchedules calls GET /api/mass-schedules and trims TimeOnly seconds', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse([
        { id: 'ms1', dayOfWeek: 'Sunday', time: '07:30:00', massTypeId: 'mt1', locationId: 'loc1', title: 'Lễ thiếu nhi', isActive: true },
      ]),
    )

    await expect(listMassSchedules()).resolves.toEqual([
      { id: 'ms1', dayOfWeek: 'Sunday', time: '07:30', massTypeId: 'mt1', locationId: 'loc1', title: 'Lễ thiếu nhi', isActive: true },
    ])
    expect(new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost').pathname).toBe('/api/mass-schedules')
  })

  it('saveMassSchedule omits isActive on POST and includes isActive on PUT with HH:mm:00', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ id: 'ms1', dayOfWeek: 'Sunday', time: '05:30:00', massTypeId: 'mt1', locationId: 'loc1', title: null, isActive: true }),
    )
    const created = await saveMassSchedule(undefined, {
      dayOfWeek: 'Sunday',
      time: '05:30',
      massTypeId: 'mt1',
      locationId: 'loc1',
      title: '   ',
      isActive: true,
    })
    expect(fetchMock.mock.calls[0][1]?.method).toBe('POST')
    expect(new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost').pathname).toBe('/api/mass-schedules')
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      dayOfWeek: 'Sunday',
      time: '05:30:00',
      massTypeId: 'mt1',
      locationId: 'loc1',
      title: null,
    })
    expect(created.time).toBe('05:30')

    fetchMock.mockResolvedValueOnce(
      jsonResponse({ id: 'ms1', dayOfWeek: 'Sunday', time: '06:00:00', massTypeId: 'mt1', locationId: 'loc1', title: 'Lễ sớm', isActive: false }),
    )
    await saveMassSchedule('ms1', {
      dayOfWeek: 'Sunday',
      time: '06:00',
      massTypeId: 'mt1',
      locationId: 'loc1',
      title: ' Lễ sớm ',
      isActive: false,
    })
    expect(fetchMock.mock.calls[1][1]?.method).toBe('PUT')
    expect(new URL(String(fetchMock.mock.calls[1][0]), 'http://localhost').pathname).toBe('/api/mass-schedules/ms1')
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual({
      dayOfWeek: 'Sunday',
      time: '06:00:00',
      massTypeId: 'mt1',
      locationId: 'loc1',
      title: 'Lễ sớm',
      isActive: false,
    })
  })

  it('propagates MASS_SCHEDULE_SLOT_TAKEN on 409', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ code: 'MASS_SCHEDULE_SLOT_TAKEN', message: 'Conflict' }, 409))

    await expect(
      saveMassSchedule(undefined, { dayOfWeek: 'Sunday', time: '07:00', massTypeId: 'mt1', locationId: 'loc1', title: null, isActive: true }),
    ).rejects.toMatchObject<Partial<ApiError>>({ status: 409, code: 'MASS_SCHEDULE_SLOT_TAKEN' })
  })
})
