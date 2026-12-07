import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api/errors'
import { reviewErrorMessage } from '../songListReviewErrors'
import { getLatestSongList, listPendingSongLists, listSongListVersions, reviewSongList } from './songListReviewApi'

const fetchMock = vi.fn<typeof fetch>()

const dto = {
  id: 'sl-2',
  eventId: 'e1',
  version: 2,
  previousVersionId: 'sl-1',
  status: 'Submitted' as const,
  submittedAt: '2026-12-01T02:00:00Z',
  decidedAt: null,
  items: [
    { id: 'i2', songId: 's2', songTitle: 'Bài 2', slotName: 'Đáp ca', displayOrder: 2, note: null },
    { id: 'i1', songId: 's1', songTitle: 'Bài 1', slotName: 'Ca nhập lễ', displayOrder: 1, note: 'Toàn ca đoàn' },
  ],
  reviews: [{ id: 'r1', decision: 'Approve' as const, notes: null, reviewedAt: '2026-12-02T03:00:00Z' }],
}

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  localStorage.clear()
})

afterEach(() => {
  vi.unstubAllGlobals()
  fetchMock.mockReset()
})

describe('listPendingSongLists', () => {
  it('fetches /api/song-lists/pending and maps SongListDto[]', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify([{ ...dto, previousVersionId: null, items: [], reviews: [] }]), { status: 200 }),
    )

    const result = await listPendingSongLists()
    expect(new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost').pathname).toBe('/api/song-lists/pending')
    expect(result).toEqual([
      {
        id: 'sl-2',
        eventId: 'e1',
        version: 2,
        previousVersionId: undefined,
        status: 'submitted',
        submittedAt: '2026-12-01T02:00:00Z',
        decidedAt: undefined,
        items: [],
        reviews: [],
      },
    ])
  })
})

describe('getLatestSongList', () => {
  it('fetches /api/song-lists/event/{eventId}/latest, sorts items, and handles 404 as null', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(dto), { status: 200 }))
    const result = await getLatestSongList('e1')
    expect(new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost').pathname).toBe('/api/song-lists/event/e1/latest')
    expect(result).toEqual({
      id: 'sl-2',
      eventId: 'e1',
      version: 2,
      previousVersionId: 'sl-1',
      status: 'submitted',
      submittedAt: '2026-12-01T02:00:00Z',
      decidedAt: undefined,
      items: [
        { id: 'i1', songId: 's1', songTitle: 'Bài 1', slotName: 'Ca nhập lễ', displayOrder: 1, note: 'Toàn ca đoàn' },
        { id: 'i2', songId: 's2', songTitle: 'Bài 2', slotName: 'Đáp ca', displayOrder: 2, note: undefined },
      ],
      reviews: [{ id: 'r1', decision: 'approve', notes: undefined, reviewedAt: '2026-12-02T03:00:00Z' }],
    })

    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ code: 'SONG_LIST_NOT_FOUND' }), { status: 404 }))
    await expect(getLatestSongList('e2')).resolves.toBeNull()

    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ code: 'FORBIDDEN' }), { status: 403 }))
    await expect(getLatestSongList('e3')).rejects.toBeInstanceOf(ApiError)
  })
})

describe('listSongListVersions', () => {
  it('fetches /api/song-lists/event/{eventId}/versions and maps all versions', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify([
          dto,
          { ...dto, id: 'sl-1', version: 1, previousVersionId: null, status: 'NeedsRevision', decidedAt: '2026-11-30T01:00:00Z' },
        ]),
        { status: 200 },
      ),
    )

    const result = await listSongListVersions('e1')
    expect(new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost').pathname).toBe('/api/song-lists/event/e1/versions')
    expect(result.map((v) => [v.id, v.version, v.status, v.previousVersionId])).toEqual([
      ['sl-2', 2, 'submitted', 'sl-1'],
      ['sl-1', 1, 'needsRevision', undefined],
    ])
  })
})

describe('reviewSongList', () => {
  it.each([
    ['approve', 'Approve', undefined],
    ['requestRevision', 'RequestRevision', 'Đổi bài đáp ca'],
    ['reject', 'Reject', 'Không phù hợp mùa phụng vụ'],
  ] as const)('posts %s decision as %s to /api/song-lists/{id}/review', async (decision, apiValue, notes) => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(dto), { status: 200 }))

    await reviewSongList('sl-2', { decision, notes })

    const [input, init] = fetchMock.mock.calls[0]
    expect(new URL(String(input), 'http://localhost').pathname).toBe('/api/song-lists/sl-2/review')
    expect(init?.method).toBe('POST')
    expect(JSON.parse(String(init?.body))).toEqual({ decision: apiValue, ...(notes !== undefined ? { notes } : {}) })
  })
})

describe('reviewErrorMessage', () => {
  it('translates REVIEW_NOTES_REQUIRED and LITURGICAL_EVENT_NOT_FOUND from BE', () => {
    const notesRequired = new ApiError(400, {
      code: 'VALIDATION_FAILED',
      errors: { notes: ['REVIEW_NOTES_REQUIRED'] },
    })
    const eventMissing = new ApiError(404, { code: 'LITURGICAL_EVENT_NOT_FOUND' })

    expect(reviewErrorMessage(notesRequired, 'fallback')).not.toBe('fallback')
    expect(reviewErrorMessage(eventMissing, 'fallback')).not.toBe('fallback')
  })
})
