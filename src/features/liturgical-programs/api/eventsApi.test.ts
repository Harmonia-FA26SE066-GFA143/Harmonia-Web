import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api/errors'
import { eventErrorMessage } from '../eventErrors'
import {
  cancelEvent,
  createEvent,
  generateEvents,
  getEvent,
  getPreparationStatus,
  listEvents,
  publishEvent,
  updateEvent,
} from './eventsApi'

const fetchMock = vi.fn<typeof fetch>()

const dto = {
  id: 'e1',
  eventDate: '2026-12-25',
  time: '08:30:00',
  liturgicalSeasonId: 'season-1',
  massTypeId: 'mass-1',
  ceremonyTypeId: null,
  categoryId: 'cat-1',
  locationId: 'loc-1',
  locationName: 'Nhà thờ chính',
  title: 'Lễ Giáng Sinh',
  specialRequirements: 'Hát thánh ca',
  status: 'Published' as const,
  publishedAt: '2026-12-01T02:00:00Z',
}

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  localStorage.clear()
})

afterEach(() => {
  vi.unstubAllGlobals()
  fetchMock.mockReset()
})

describe('listEvents', () => {
  it('queries /api/liturgical-events with PascalCase status, DateOnly filters, and paging', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          items: [
            {
              ...dto,
              latestSongListStatus: 'NeedsRevision',
              songListDueDate: '2026-12-18',
              isSongListOverdue: true,
            },
            {
              ...dto,
              id: 'e2',
              time: '18:00:00',
              liturgicalSeasonId: null,
              massTypeId: null,
              ceremonyTypeId: 'cer-1',
              categoryId: null,
              title: null,
              specialRequirements: null,
              status: 'Draft',
              publishedAt: null,
              latestSongListStatus: null,
              songListDueDate: '2026-12-18',
              isSongListOverdue: false,
            },
          ],
          pageNumber: 2,
          pageSize: 20,
          totalCount: 22,
          totalPages: 2,
        }),
        { status: 200 },
      ),
    )

    const result = await listEvents(
      { fromDate: '2026-12-01', toDate: '2026-12-31', status: 'published' },
      { pageNumber: 2, pageSize: 20 },
    )

    const url = new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost')
    expect(url.pathname).toBe('/api/liturgical-events')
    expect(Object.fromEntries(url.searchParams)).toEqual({
      fromDate: '2026-12-01',
      toDate: '2026-12-31',
      status: 'Published',
      pageNumber: '2',
      pageSize: '20',
    })
    expect(result.items).toEqual([
      {
        id: 'e1',
        date: '2026-12-25',
        time: '08:30',
        title: 'Lễ Giáng Sinh',
        locationId: 'loc-1',
        locationName: 'Nhà thờ chính',
        seasonId: 'season-1',
        massTypeId: 'mass-1',
        ceremonyTypeId: undefined,
        categoryId: 'cat-1',
        specialRequirements: 'Hát thánh ca',
        status: 'published',
        names: {},
        publishedAt: '2026-12-01T02:00:00Z',
        songListStatus: 'needsRevision',
        songListDueDate: '2026-12-18',
        isSongListOverdue: true,
      },
      {
        id: 'e2',
        date: '2026-12-25',
        time: '18:00',
        title: undefined,
        locationId: 'loc-1',
        locationName: 'Nhà thờ chính',
        seasonId: undefined,
        massTypeId: undefined,
        ceremonyTypeId: 'cer-1',
        categoryId: undefined,
        specialRequirements: undefined,
        status: 'draft',
        names: {},
        publishedAt: undefined,
        songListStatus: undefined,
        songListDueDate: '2026-12-18',
        isSongListOverdue: false,
      },
    ])
  })
})

describe('getEvent', () => {
  it('gets one event by id and maps DateOnly/TimeOnly/Status', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ ...dto, status: 'Cancelled' }), { status: 200 }))

    const result = await getEvent('e1')

    const url = new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost')
    expect(url.pathname).toBe('/api/liturgical-events/e1')
    expect(fetchMock.mock.calls[0][1]?.method).toBeUndefined()
    expect(result).toMatchObject({ id: 'e1', date: '2026-12-25', time: '08:30', status: 'cancelled' })
  })

  it('returns null on 404 LITURGICAL_EVENT_NOT_FOUND and rethrows other errors', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ code: 'LITURGICAL_EVENT_NOT_FOUND', message: 'Not found' }), { status: 404 }),
    )
    await expect(getEvent('missing')).resolves.toBeNull()

    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ code: 'FORBIDDEN' }), { status: 403 }))
    await expect(getEvent('e1')).rejects.toBeInstanceOf(ApiError)
  })
})

describe('createEvent', () => {
  it('posts CreateLiturgicalEventRequest with TimeOnly HH:mm:00, choirs, and isPublished', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(dto), { status: 200 }))

    const result = await createEvent({
      date: '2026-12-25',
      time: '08:30',
      locationId: 'loc-1',
      seasonId: 'season-1',
      massTypeId: 'mass-1',
      categoryId: 'cat-1',
      title: 'Lễ Giáng Sinh',
      specialRequirements: 'Hát thánh ca',
      choirIds: ['c1', 'c2'],
      leadChoirId: 'c1',
      isPublished: true,
    })

    const [input, init] = fetchMock.mock.calls[0]
    expect(new URL(String(input), 'http://localhost').pathname).toBe('/api/liturgical-events')
    expect(init?.method).toBe('POST')
    expect(JSON.parse(String(init?.body))).toEqual({
      eventDate: '2026-12-25',
      time: '08:30:00',
      locationId: 'loc-1',
      liturgicalSeasonId: 'season-1',
      massTypeId: 'mass-1',
      categoryId: 'cat-1',
      title: 'Lễ Giáng Sinh',
      specialRequirements: 'Hát thánh ca',
      choirIds: ['c1', 'c2'],
      leadChoirId: 'c1',
      isPublished: true,
    })
    expect(result.id).toBe('e1')
  })
})

describe('updateEvent', () => {
  it('puts UpdateLiturgicalEventRequest to /api/liturgical-events/{id}', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(dto), { status: 200 }))

    const result = await updateEvent('e1', {
      date: '2026-12-25',
      time: '08:30',
      locationId: 'loc-1',
      ceremonyTypeId: 'cer-1',
      title: 'Nghi thức',
    })

    const [input, init] = fetchMock.mock.calls[0]
    expect(new URL(String(input), 'http://localhost').pathname).toBe('/api/liturgical-events/e1')
    expect(init?.method).toBe('PUT')
    expect(JSON.parse(String(init?.body))).toEqual({
      eventDate: '2026-12-25',
      time: '08:30:00',
      locationId: 'loc-1',
      ceremonyTypeId: 'cer-1',
      title: 'Nghi thức',
    })
    expect(result.id).toBe('e1')
  })
})

describe('publishEvent & cancelEvent', () => {
  it('patches /publish and /cancel', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(dto), { status: 200 }))
    await publishEvent('e1')
    expect(new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost').pathname).toBe('/api/liturgical-events/e1/publish')
    expect(fetchMock.mock.calls[0][1]?.method).toBe('PATCH')

    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ ...dto, status: 'Cancelled' }), { status: 200 }))
    await cancelEvent('e1', '  Mưa bão ')
    expect(new URL(String(fetchMock.mock.calls[1][0]), 'http://localhost').pathname).toBe('/api/liturgical-events/e1/cancel')
    expect(fetchMock.mock.calls[1][1]?.method).toBe('PATCH')
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual({ reason: 'Mưa bão' })

    // B65: a blank reason sends none.
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ ...dto, status: 'Cancelled' }), { status: 200 }))
    await cancelEvent('e1', '   ')
    expect(JSON.parse(String(fetchMock.mock.calls[2][1]?.body))).toEqual({})
  })
})

describe('getPreparationStatus', () => {
  it('maps EventPreparationStatusDto counts, rosterStatus, and nullable shortages', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          eventId: 'e1',
          title: 'Lễ Giáng Sinh',
          eventDate: '2026-12-25',
          eventStatus: 'Published',
          songListStatus: 'Approved',
          songListDueDate: '2026-12-18',
          isSongListOverdue: false,
          participationInvited: 3,
          participationConfirmed: 5,
          participationDeclined: 1,
          participationUnsure: 2,
          rosterStatus: 'Finalized',
          rosterActiveAssignments: 7,
          rosterShortages: [
            { songListItemId: null, songTitle: null, skillId: 'sk1', skillName: 'Organ', requiredCount: 1, assignedCount: 0 },
            { songListItemId: 'i1', songTitle: 'Đêm Thánh Vô Cùng', skillId: 'sk2', skillName: 'Tenor', requiredCount: 2, assignedCount: 1 },
          ],
          rehearsalsTotal: 4,
          rehearsalsHeld: 2,
          attendanceExpected: 16,
          attendancePresent: 14,
          practiceExpected: 8,
          practicePassed: 6,
          practiceOverdue: 1,
        }),
        { status: 200 },
      ),
    )

    const result = await getPreparationStatus('e1')

    expect(new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost').pathname).toBe(
      '/api/liturgical-events/e1/preparation-status',
    )
    expect(result).toEqual({
      songListStatus: 'approved',
      songListDueDate: '2026-12-18',
      isSongListOverdue: false,
      participation: { invited: 3, confirmed: 5, declined: 1, unsure: 2 },
      rosterFinalized: true,
      rosterActiveAssignments: 7,
      rosterShortages: [
        { songListItemId: undefined, songTitle: undefined, skillName: 'Organ', requiredCount: 1, assignedCount: 0 },
        { songListItemId: 'i1', songTitle: 'Đêm Thánh Vô Cùng', skillName: 'Tenor', requiredCount: 2, assignedCount: 1 },
      ],
      rehearsalsTotal: 4,
      rehearsalsHeld: 2,
      attendanceExpected: 16,
      attendancePresent: 14,
      practiceExpected: 8,
      practicePassed: 6,
      practiceOverdue: 1,
    })
  })

  it('keeps rosterFinalized undefined when rosterStatus is null and songListStatus undefined when null', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          songListStatus: null,
          songListDueDate: '2026-12-18',
          isSongListOverdue: true,
          participationInvited: 0,
          participationConfirmed: 0,
          participationDeclined: 0,
          participationUnsure: 0,
          rosterStatus: null,
          rosterActiveAssignments: 0,
          rosterShortages: [],
          rehearsalsTotal: 0,
          rehearsalsHeld: 0,
          attendanceExpected: 0,
          attendancePresent: 0,
          practiceExpected: 0,
          practicePassed: 0,
          practiceOverdue: 0,
        }),
        { status: 200 },
      ),
    )

    const result = await getPreparationStatus('e1')
    expect(result.songListStatus).toBeUndefined()
    expect(result.rosterFinalized).toBeUndefined()
    expect(result.isSongListOverdue).toBe(true)
  })
})

describe('generateEvents', () => {
  it('posts GenerateLiturgicalEventsRequest with choirs when provided and omits them when empty', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify([{ ...dto, status: 'Draft' }]), { status: 200 }))
    const withChoirs = await generateEvents('2026-12-01', '2026-12-28', { choirIds: ['c1'], leadChoirId: 'c1' })

    const [input1, init1] = fetchMock.mock.calls[0]
    expect(new URL(String(input1), 'http://localhost').pathname).toBe('/api/liturgical-events/generation')
    expect(init1?.method).toBe('POST')
    expect(JSON.parse(String(init1?.body))).toEqual({
      fromDate: '2026-12-01',
      toDate: '2026-12-28',
      choirIds: ['c1'],
      leadChoirId: 'c1',
    })
    expect(withChoirs).toHaveLength(1)

    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify([]), { status: 200 }))
    const withoutChoirs = await generateEvents('2026-12-01', '2026-12-28', { choirIds: [] })
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual({
      fromDate: '2026-12-01',
      toDate: '2026-12-28',
    })
    expect(withoutChoirs).toEqual([])
  })
})

describe('eventErrorMessage', () => {
  it('translates REPORT_DATE_RANGE_INVALID from SearchLiturgicalEventsRequestValidator', () => {
    const err = new ApiError(400, {
      code: 'VALIDATION_FAILED',
      errors: { ToDate: ['REPORT_DATE_RANGE_INVALID'] },
    })
    expect(eventErrorMessage(err, 'fallback')).not.toBe('fallback')
  })
})
