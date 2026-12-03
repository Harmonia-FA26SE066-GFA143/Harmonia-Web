import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api/errors'
import { getProgram, getSongCredits, listPrograms } from './programsApi'

const fetchMock = vi.fn<typeof fetch>()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  localStorage.clear()
})

afterEach(() => {
  vi.unstubAllGlobals()
  fetchMock.mockReset()
})

describe('listPrograms', () => {
  it('queries /api/liturgical-events and maps LiturgicalEventListItemDto to ProgramListItem', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          items: [
            {
              id: 'e1',
              eventDate: '2026-12-25',
              time: '08:00:00',
              title: null,
              locationName: 'Nhà thờ chính',
              liturgicalSeasonName: 'Mùa Giáng Sinh',
              massTypeName: 'Lễ Trọng',
              ceremonyTypeName: null,
              specialRequirements: 'Chuẩn bị nến',
              status: 'Published',
              latestSongListStatus: 'Approved',
              songListDueDate: '2026-12-18',
              isSongListOverdue: false,
            },
            {
              id: 'e2',
              eventDate: '2026-12-26',
              time: '17:30:00',
              title: null,
              locationName: 'Nhà nguyện',
              liturgicalSeasonName: null,
              massTypeName: null,
              ceremonyTypeName: 'Nghi thức Chầu',
              specialRequirements: null,
              status: 'Cancelled',
              latestSongListStatus: null,
              songListDueDate: '2026-12-19',
              isSongListOverdue: false,
            },
          ],
          pageNumber: 1,
          pageSize: 20,
          totalCount: 2,
          totalPages: 1,
        }),
        { status: 200 },
      ),
    )

    const result = await listPrograms({ status: 'published', fromDate: '2026-12-01' }, { pageNumber: 1, pageSize: 20 })

    const url = new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost')
    expect(url.pathname).toBe('/api/liturgical-events')
    expect(Object.fromEntries(url.searchParams)).toEqual({
      fromDate: '2026-12-01',
      status: 'Published',
      pageNumber: '1',
      pageSize: '20',
    })
    expect(result.items).toEqual([
      {
        id: 'e1',
        eventName: 'Lễ Trọng',
        date: '2026-12-25',
        time: '08:00',
        locationName: 'Nhà thờ chính',
        status: 'published',
        seasonName: 'Mùa Giáng Sinh',
        massTypeName: 'Lễ Trọng',
        ceremonyTypeName: undefined,
        specialRequirements: 'Chuẩn bị nến',
        songListStatus: 'approved',
        songListDueDate: '2026-12-18',
        isSongListOverdue: false,
      },
      {
        id: 'e2',
        eventName: 'Nghi thức Chầu',
        date: '2026-12-26',
        time: '17:30',
        locationName: 'Nhà nguyện',
        status: 'cancelled',
        seasonName: undefined,
        massTypeName: undefined,
        ceremonyTypeName: 'Nghi thức Chầu',
        specialRequirements: undefined,
        songListStatus: undefined,
        songListDueDate: '2026-12-19',
        isSongListOverdue: false,
      },
    ])
  })
})

describe('getProgram', () => {
  const memberEventDto = {
    id: 'e1',
    eventDate: '2026-12-25',
    time: '08:00:00',
    title: 'Lễ Giáng Sinh',
    locationName: 'Nhà thờ chính',
    liturgicalSeasonName: 'Mùa Giáng Sinh',
    massTypeName: 'Lễ Trọng',
    ceremonyTypeName: null,
    specialRequirements: null,
  }

  it('loads schedule event and latest song list in parallel, sorting songs by displayOrder', async () => {
    fetchMock.mockImplementation(async (input) => {
      const path = new URL(String(input), 'http://localhost').pathname
      if (path === '/api/schedule/events/e1') return new Response(JSON.stringify(memberEventDto), { status: 200 })
      if (path === '/api/song-lists/event/e1/latest') {
        return new Response(
          JSON.stringify({
            status: 'Submitted',
            items: [
              { id: 'i2', songId: 's2', songTitle: 'Bài 2', slotName: 'Đáp ca', displayOrder: 2, note: null },
              { id: 'i1', songId: 's1', songTitle: 'Bài 1', slotName: 'Ca nhập lễ', displayOrder: 1, note: 'Hát 2 bè' },
            ],
          }),
          { status: 200 },
        )
      }
      throw new Error(`Unexpected path: ${path}`)
    })

    const result = await getProgram('e1')
    expect(result).toEqual({
      id: 'e1',
      eventName: 'Lễ Giáng Sinh',
      date: '2026-12-25',
      time: '08:00',
      locationName: 'Nhà thờ chính',
      status: 'published',
      seasonName: 'Mùa Giáng Sinh',
      massTypeName: 'Lễ Trọng',
      ceremonyTypeName: undefined,
      specialRequirements: undefined,
      songListStatus: 'submitted',
      songs: [
        { id: 'i1', songId: 's1', title: 'Bài 1', liturgicalPart: 'Ca nhập lễ', note: 'Hát 2 bè' },
        { id: 'i2', songId: 's2', title: 'Bài 2', liturgicalPart: 'Đáp ca', note: undefined },
      ],
    })
  })

  it('returns empty songs when song list returns 404 SONG_LIST_NOT_FOUND', async () => {
    fetchMock.mockImplementation(async (input) => {
      const path = new URL(String(input), 'http://localhost').pathname
      if (path === '/api/schedule/events/e1') return new Response(JSON.stringify(memberEventDto), { status: 200 })
      if (path === '/api/song-lists/event/e1/latest') {
        return new Response(JSON.stringify({ code: 'SONG_LIST_NOT_FOUND' }), { status: 404 })
      }
      throw new Error(`Unexpected path: ${path}`)
    })

    const result = await getProgram('e1')
    expect(result?.songListStatus).toBeUndefined()
    expect(result?.songs).toEqual([])
  })

  it('reads a cancelled program, with its reason, from /api/liturgical-events (B65)', async () => {
    fetchMock.mockImplementation(async (input) => {
      const path = new URL(String(input), 'http://localhost').pathname
      if (path === '/api/liturgical-events/e1') {
        return new Response(
          JSON.stringify({ ...memberEventDto, liturgicalSeasonId: 's1', status: 'Cancelled', cancelReason: 'Mưa bão' }),
          { status: 200 },
        )
      }
      return new Response(JSON.stringify({ code: 'LITURGICAL_EVENT_NOT_FOUND' }), { status: 404 })
    })

    const result = await getProgram('e1')
    expect(result).toMatchObject({ id: 'e1', eventName: 'Lễ Giáng Sinh', status: 'cancelled', cancelReason: 'Mưa bão', songs: [] })
  })

  it('returns null when event returns 404 LITURGICAL_EVENT_NOT_FOUND and rethrows non-404 errors', async () => {
    fetchMock.mockImplementation(async (input) => {
      const path = new URL(String(input), 'http://localhost').pathname
      if (path === '/api/schedule/events/missing') {
        return new Response(JSON.stringify({ code: 'LITURGICAL_EVENT_NOT_FOUND' }), { status: 404 })
      }
      return new Response(JSON.stringify({ code: 'SONG_LIST_NOT_FOUND' }), { status: 404 })
    })
    await expect(getProgram('missing')).resolves.toBeNull()

    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ code: 'FORBIDDEN' }), { status: 403 }))
    await expect(getProgram('e1')).rejects.toBeInstanceOf(ApiError)
  })
})

describe('getSongCredits', () => {
  it('reads GET /api/songs/{id} and maps MaterialType PascalCase counts', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          id: 's1',
          title: 'Đêm Thánh Vô Cùng',
          composer: 'Franz Gruber',
          lyricist: null,
          materialCounts: {
            SheetMusic: 2,
            Lyrics: 1,
            SampleAudio: 1,
            RehearsalMaterial: 0,
            InteractiveScore: 1,
          },
        }),
        { status: 200 },
      ),
    )

    const result = await getSongCredits('s1')
    expect(new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost').pathname).toBe('/api/songs/s1')
    expect(result).toEqual({
      composer: 'Franz Gruber',
      lyricist: undefined,
      materials: 5,
      materialCounts: {
        sheetMusic: 2,
        lyrics: 1,
        sampleAudio: 1,
        rehearsalMaterial: 0,
        interactiveScore: 1,
      },
    })
  })
})
