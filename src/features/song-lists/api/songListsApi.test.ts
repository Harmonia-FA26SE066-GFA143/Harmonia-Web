import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api/errors'
import { getSongList, listSongSuggestions, saveSongList, submitSongList } from './songListsApi'

const fetchMock = vi.fn<typeof fetch>()

const songListDto = {
  id: 'sl-1',
  eventId: 'e1',
  version: 2,
  status: 'NeedsRevision' as const,
  submittedAt: '2026-12-01T02:00:00Z',
  decidedAt: '2026-12-02T03:00:00Z',
  items: [
    { id: 'i2', songId: 's2', songTitle: 'Bài 2', slotId: 'slot-2', slotName: 'Đáp ca', displayOrder: 2, note: null },
    { id: 'i1', songId: 's1', songTitle: 'Bài 1', slotId: 'slot-1', slotName: 'Ca nhập lễ', displayOrder: 1, note: 'Hát nhẹ' },
  ],
  reviews: [{ decision: 'RequestRevision' as const, notes: 'Đổi bài đáp ca', reviewedAt: '2026-12-02T03:00:00Z' }],
}

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  localStorage.clear()
})

afterEach(() => {
  vi.unstubAllGlobals()
  fetchMock.mockReset()
})

describe('getSongList', () => {
  it('fetches latest song list, sorts items by displayOrder, and maps enums', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(songListDto), { status: 200 }))

    const result = await getSongList('e1')
    expect(new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost').pathname).toBe('/api/song-lists/event/e1/latest')
    expect(result).toEqual({
      id: 'sl-1',
      eventId: 'e1',
      version: 2,
      status: 'needsRevision',
      submittedAt: '2026-12-01T02:00:00Z',
      decidedAt: '2026-12-02T03:00:00Z',
      items: [
        { id: 'i1', songId: 's1', songTitle: 'Bài 1', slotId: 'slot-1', slotName: 'Ca nhập lễ', displayOrder: 1, note: 'Hát nhẹ' },
        { id: 'i2', songId: 's2', songTitle: 'Bài 2', slotId: 'slot-2', slotName: 'Đáp ca', displayOrder: 2, note: undefined },
      ],
      reviews: [{ decision: 'requestRevision', notes: 'Đổi bài đáp ca', reviewedAt: '2026-12-02T03:00:00Z' }],
    })
  })

  it('returns null on 404 SONG_LIST_NOT_FOUND and throws other errors', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ code: 'SONG_LIST_NOT_FOUND' }), { status: 404 }))
    await expect(getSongList('e1')).resolves.toBeNull()

    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ code: 'FORBIDDEN' }), { status: 403 }))
    await expect(getSongList('e1')).rejects.toBeInstanceOf(ApiError)
  })
})

describe('saveSongList', () => {
  const inputs = [
    { songId: 's1', slotId: 'slot-1', note: '  Hát 2 bè  ' },
    { songId: 's2', slotId: 'slot-2', note: '   ' },
  ]

  it('uses POST /api/song-lists when there is no list or the newest was rejected/needsRevision', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ ...songListDto, status: 'Draft', reviews: [] }), { status: 200 }))
    await saveSongList('e1', null, inputs)

    const [input1, init1] = fetchMock.mock.calls[0]
    expect(new URL(String(input1), 'http://localhost').pathname).toBe('/api/song-lists')
    expect(init1?.method).toBe('POST')
    expect(JSON.parse(String(init1?.body))).toEqual({
      eventId: 'e1',
      items: [
        { songId: 's1', slotId: 'slot-1', displayOrder: 1, note: 'Hát 2 bè' },
        { songId: 's2', slotId: 'slot-2', displayOrder: 2 },
      ],
    })

    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ ...songListDto, status: 'Draft', reviews: [] }), { status: 200 }))
    await saveSongList('e1', { id: 'sl-1', eventId: 'e1', version: 1, status: 'needsRevision', items: [], reviews: [] }, inputs)
    expect(new URL(String(fetchMock.mock.calls[1][0]), 'http://localhost').pathname).toBe('/api/song-lists')
    expect(fetchMock.mock.calls[1][1]?.method).toBe('POST')
  })

  it('uses PUT /api/song-lists/{id}/items when the current list is a Draft', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ ...songListDto, status: 'Draft', reviews: [] }), { status: 200 }))
    await saveSongList('e1', { id: 'sl-draft', eventId: 'e1', version: 1, status: 'draft', items: [], reviews: [] }, inputs)

    const [input, init] = fetchMock.mock.calls[0]
    expect(new URL(String(input), 'http://localhost').pathname).toBe('/api/song-lists/sl-draft/items')
    expect(init?.method).toBe('PUT')
    expect(JSON.parse(String(init?.body))).toEqual({
      items: [
        { songId: 's1', slotId: 'slot-1', displayOrder: 1, note: 'Hát 2 bè' },
        { songId: 's2', slotId: 'slot-2', displayOrder: 2 },
      ],
    })
  })
})

describe('submitSongList', () => {
  it('posts /api/song-lists/{id}/submit', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ ...songListDto, status: 'Submitted' }), { status: 200 }))

    await submitSongList('sl-1')

    const [input, init] = fetchMock.mock.calls[0]
    expect(new URL(String(input), 'http://localhost').pathname).toBe('/api/song-lists/sl-1/submit')
    expect(init?.method).toBe('POST')
  })
})

describe('listSongSuggestions', () => {
  it('queries /api/liturgical-events/{eventId}/song-suggestions with optional slotId and paging', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          items: [
            {
              songId: 's1',
              title: 'Ca Nhập Lễ',
              composer: null,
              score: 5,
              matchesSlot: true,
              matchesEventType: true,
              matchesSeason: false,
              timesUsed: 0,
              lastUsedDate: null,
            },
            {
              songId: 's2',
              title: 'Bài 2',
              composer: 'Kim Long',
              score: 7,
              matchesSlot: true,
              matchesEventType: true,
              matchesSeason: true,
              timesUsed: 3,
              lastUsedDate: '2026-10-01',
            },
          ],
          pageNumber: 1,
          pageSize: 50,
          totalCount: 2,
          totalPages: 1,
        }),
        { status: 200 },
      ),
    )

    const result = await listSongSuggestions('e1', 'slot-1', { pageNumber: 1, pageSize: 50 })

    const url = new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost')
    expect(url.pathname).toBe('/api/liturgical-events/e1/song-suggestions')
    expect(Object.fromEntries(url.searchParams)).toEqual({ slotId: 'slot-1', pageNumber: '1', pageSize: '50' })
    expect(result.items).toEqual([
      {
        songId: 's1',
        title: 'Ca Nhập Lễ',
        composer: undefined,
        score: 5,
        matchesSlot: true,
        matchesEventType: true,
        matchesSeason: false,
        timesUsed: 0,
        lastUsedDate: undefined,
      },
      {
        songId: 's2',
        title: 'Bài 2',
        composer: 'Kim Long',
        score: 7,
        matchesSlot: true,
        matchesEventType: true,
        matchesSeason: true,
        timesUsed: 3,
        lastUsedDate: '2026-10-01',
      },
    ])
  })
})
