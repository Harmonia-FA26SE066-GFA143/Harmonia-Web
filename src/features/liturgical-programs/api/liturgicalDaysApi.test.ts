import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api/errors'
import { listLiturgicalDays, syncLiturgicalDays } from './liturgicalDaysApi'

const fetchMock = vi.fn<typeof fetch>()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  localStorage.clear()
})

afterEach(() => {
  vi.unstubAllGlobals()
  fetchMock.mockReset()
})

describe('listLiturgicalDays', () => {
  it('queries /api/liturgical-days with fromDate/toDate and maps Vietnamese fields from LiturgicalDayDto', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify([
          {
            date: '2026-12-25',
            celebrationName: 'Nativity of the Lord',
            rank: 'Solemnity',
            seasonName: 'Christmas',
            color: 'white',
            celebrationNameVi: 'Lễ Chúa Giáng Sinh',
            rankVi: 'Lễ trọng',
            seasonNameVi: 'Mùa Giáng Sinh',
          },
          {
            date: '2026-12-26',
            celebrationName: 'Saturday after Christmas',
            rank: null,
            seasonName: null,
            color: null,
            celebrationNameVi: 'Thứ Bảy sau Giáng Sinh',
            rankVi: null,
            seasonNameVi: null,
          },
        ]),
        { status: 200 },
      ),
    )

    const result = await listLiturgicalDays('2026-12-01', '2026-12-31')

    const url = new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost')
    expect(url.pathname).toBe('/api/liturgical-days')
    expect(Object.fromEntries(url.searchParams)).toEqual({ fromDate: '2026-12-01', toDate: '2026-12-31' })
    expect(result).toEqual([
      {
        date: '2026-12-25',
        celebrationName: 'Lễ Chúa Giáng Sinh',
        rank: 'Lễ trọng',
        rankKey: 'Solemnity',
        seasonKey: 'Christmas',
        seasonName: 'Mùa Giáng Sinh',
        color: 'white',
      },
      {
        date: '2026-12-26',
        celebrationName: 'Thứ Bảy sau Giáng Sinh',
        rank: undefined,
        rankKey: undefined,
        seasonKey: undefined,
        seasonName: undefined,
        color: undefined,
      },
    ])
  })
})

describe('syncLiturgicalDays', () => {
  it('posts SyncLiturgicalDaysRequest and returns SyncLiturgicalDaysResponse', async () => {
    const payload = {
      syncedCount: 365,
      affectedEvents: [
        {
          eventId: 'e1',
          title: 'Lễ Chúa Nhật',
          eventDate: '2027-03-14',
          time: '07:00:00',
          previousCelebrationName: 'Chúa Nhật IV Mùa Chay',
          celebrationName: 'Thánh Giuse',
        },
      ],
    }
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(payload), { status: 200 }))

    const result = await syncLiturgicalDays(2027)

    const [input, init] = fetchMock.mock.calls[0]
    expect(new URL(String(input), 'http://localhost').pathname).toBe('/api/liturgical-days/sync')
    expect(init?.method).toBe('POST')
    expect(JSON.parse(String(init?.body))).toEqual({ year: 2027 })
    expect(result).toEqual(payload)
  })

  it('throws ApiError when external calendar fails', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ code: 'EXTERNAL_CALENDAR_FAILED', message: 'Upstream down' }), { status: 502 }),
    )
    await expect(syncLiturgicalDays(2027)).rejects.toMatchObject({ status: 502, code: 'EXTERNAL_CALENDAR_FAILED' })
    expect(ApiError).toBeDefined()
  })
})
