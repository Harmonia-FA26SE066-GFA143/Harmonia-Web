import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api/errors'
import {
  createRecording,
  deleteRecording,
  deleteRehearsal,
  getDefaultSongs,
  getRehearsal,
  listRecordings,
  listRehearsals,
  saveRehearsal,
} from './rehearsalsApi'

const fetchMock = vi.fn<typeof fetch>()
const reply = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status })

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  localStorage.clear()
})

afterEach(() => {
  vi.unstubAllGlobals()
  fetchMock.mockReset()
})

describe('rehearsalsApi', () => {
  it('lists rehearsals with query filters and paging, sorts songs by displayOrder, and normalizes UTC timestamps', async () => {
    fetchMock.mockResolvedValueOnce(
      reply(200, {
        items: [
          {
            id: 'r1',
            choirId: 'c1',
            isJoint: false,
            eventId: 'e1',
            locationId: 'loc-1',
            locationName: 'Nhà thờ',
            startTime: '2026-10-01T12:00:00',
            endTime: '2026-10-01T14:00:00Z',
            note: null,
            canManage: true,
            songs: [
              { songId: 's2', songTitle: 'Bài 2', displayOrder: 2, note: null },
              { songId: 's1', songTitle: 'Bài 1', displayOrder: 1, note: 'Điệp khúc' },
            ],
          },
        ],
        pageNumber: 1,
        pageSize: 20,
        totalCount: 1,
        totalPages: 1,
      }),
    )

    const result = await listRehearsals(
      { eventId: 'e1', fromDate: '2026-10-01', toDate: '2026-10-07' },
      { pageNumber: 1, pageSize: 20 },
    )
    const url = new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost')
    expect(url.pathname).toBe('/api/rehearsals')
    expect(Object.fromEntries(url.searchParams)).toEqual({
      eventId: 'e1',
      fromDate: '2026-10-01',
      toDate: '2026-10-07',
      pageNumber: '1',
      pageSize: '20',
    })
    expect(result.items[0]).toEqual({
      id: 'r1',
      choirId: 'c1',
      eventId: 'e1',
      isJoint: false,
      locationId: 'loc-1',
      locationName: 'Nhà thờ',
      startAt: '2026-10-01T12:00:00.000Z',
      endAt: '2026-10-01T14:00:00.000Z',
      note: undefined,
      canManage: true,
      songs: [
        { songId: 's1', songTitle: 'Bài 1', note: 'Điệp khúc' },
        { songId: 's2', songTitle: 'Bài 2', note: undefined },
      ],
    })
  })

  it('creates a single-choir or joint rehearsal and returns memberConflicts', async () => {
    const conflicts = [{ memberId: 'm1', fullName: 'Simon', eventId: 'e2', eventDate: '2026-10-02', time: '19:00:00' }]
    fetchMock
      .mockResolvedValueOnce(reply(200, { id: 'r1', memberConflicts: conflicts }))
      .mockResolvedValueOnce(reply(200, { id: 'r2', memberConflicts: [] }))

    const single = await saveRehearsal({
      values: {
        choirId: 'c1',
        isJoint: false,
        eventId: 'e1',
        locationId: 'loc-1',
        startAt: '2026-10-02T12:00:00.000Z',
        endAt: '2026-10-02T14:00:00.000Z',
        note: 'Tập kỹ',
        songs: [{ songId: 's1', songTitle: 'Bài 1', note: 'Câu 1' }],
      },
    })
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/rehearsals$/)
    expect(fetchMock.mock.calls[0][1]).toMatchObject({
      method: 'POST',
      body: JSON.stringify({
        eventId: 'e1',
        locationId: 'loc-1',
        startTime: '2026-10-02T12:00:00.000Z',
        endTime: '2026-10-02T14:00:00.000Z',
        note: 'Tập kỹ',
        choirId: 'c1',
        isJoint: false,
        songs: [{ songId: 's1', note: 'Câu 1' }],
      }),
    })
    expect(single).toEqual(conflicts)

    await saveRehearsal({
      values: {
        choirId: 'c1',
        isJoint: true,
        eventId: 'e1',
        startAt: '2026-10-02T12:00:00.000Z',
        endAt: '2026-10-02T14:00:00.000Z',
        songs: [],
      },
    })
    expect(fetchMock.mock.calls[1][1]).toMatchObject({
      method: 'POST',
      body: JSON.stringify({
        eventId: 'e1',
        startTime: '2026-10-02T12:00:00.000Z',
        endTime: '2026-10-02T14:00:00.000Z',
        choirId: null,
        isJoint: true,
        songs: [],
      }),
    })
  })

  it('updates details only when changed and always replaces songs via PUT /songs', async () => {
    const previous = {
      id: 'r1',
      choirId: 'c1',
      eventId: 'e1',
      locationId: 'loc-1',
      startAt: '2026-10-02T12:00:00.000Z',
      endAt: '2026-10-02T14:00:00.000Z',
      songs: [],
    }
    fetchMock
      .mockResolvedValueOnce(reply(200, []))
      .mockResolvedValueOnce(reply(200, { id: 'r1', memberConflicts: [{ memberId: 'm1', fullName: 'A', eventId: 'e2', eventDate: '2026-10-02', time: '19:00' }] }))
      .mockResolvedValueOnce(reply(200, []))

    await expect(
      saveRehearsal({
        id: 'r1',
        previous,
        values: { ...previous, songs: [{ songId: 's1', songTitle: 'S1' }] },
      }),
    ).resolves.toEqual([])
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/rehearsals\/r1\/songs$/)
    expect(fetchMock.mock.calls[0][1]).toMatchObject({
      method: 'PUT',
      body: JSON.stringify({ items: [{ songId: 's1' }] }),
    })

    const conflicts = await saveRehearsal({
      id: 'r1',
      previous,
      values: { ...previous, note: 'Đổi ghi chú', songs: [{ songId: 's1', songTitle: 'S1' }] },
    })
    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(String(fetchMock.mock.calls[1][0])).toMatch(/\/api\/rehearsals\/r1$/)
    expect(fetchMock.mock.calls[1][1]).toMatchObject({ method: 'PUT' })
    expect(String(fetchMock.mock.calls[2][0])).toMatch(/\/api\/rehearsals\/r1\/songs$/)
    expect(conflicts).toHaveLength(1)
  })

  it('deletes a rehearsal (204) and handles errors', async () => {
    fetchMock
      .mockResolvedValueOnce(reply(204))
      .mockResolvedValueOnce(reply(409, { code: 'REHEARSAL_HAS_ATTENDANCE' }))

    await deleteRehearsal('r1')
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/rehearsals\/r1$/)
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: 'DELETE' })

    await expect(deleteRehearsal('r1')).rejects.toBeInstanceOf(ApiError)
  })

  it('reads rehearsal detail from /api/schedule/rehearsals/{id} and default songs from /api/rehearsals/default-songs', async () => {
    fetchMock
      .mockResolvedValueOnce(
        reply(200, {
          id: 'r1',
          startTime: '2026-10-02T12:00:00Z',
          endTime: '2026-10-02T14:00:00Z',
          locationName: 'Nhà thờ',
          note: null,
          isJoint: true,
          songs: [{ songId: 's1', songTitle: 'S1', displayOrder: 1, note: null }],
        }),
      )
      .mockResolvedValueOnce(reply(200, [{ songId: 's2', songTitle: 'S2', displayOrder: 1, note: 'Lưu ý' }]))

    const detail = await getRehearsal('r1')
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/schedule\/rehearsals\/r1$/)
    expect(detail).toMatchObject({
      id: 'r1',
      isJoint: true,
      locationName: 'Nhà thờ',
      startAt: '2026-10-02T12:00:00.000Z',
      songs: [{ songId: 's1', songTitle: 'S1', note: undefined }],
    })

    const defaults = await getDefaultSongs('ev-1')
    const url = new URL(String(fetchMock.mock.calls[1][0]), 'http://localhost')
    expect(url.pathname).toBe('/api/rehearsals/default-songs')
    expect(Object.fromEntries(url.searchParams)).toEqual({ eventId: 'ev-1' })
    expect(defaults).toEqual([{ songId: 's2', songTitle: 'S2', note: 'Lưu ý' }])
  })

  it('lists, uploads (multipart FormData), and deletes rehearsal recordings', async () => {
    fetchMock
      .mockResolvedValueOnce(
        reply(200, [
          {
            id: 'rec1',
            songId: null,
            title: null,
            fileSizeBytes: 2048,
            durationSeconds: null,
            audioUrl: 'https://files.example/rec1.webm',
            createdAt: '2026-10-02T13:00:00Z',
          },
        ]),
      )
      .mockResolvedValueOnce(reply(200, { id: 'rec2' }))
      .mockResolvedValueOnce(reply(204))

    await expect(listRecordings('r1')).resolves.toEqual([
      {
        id: 'rec1',
        songId: undefined,
        title: undefined,
        fileSizeBytes: 2048,
        durationSeconds: undefined,
        audioUrl: 'https://files.example/rec1.webm',
        createdAt: '2026-10-02T13:00:00Z',
      },
    ])
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/rehearsals\/r1\/recordings$/)

    const file = new File(['audio'], 'take.webm', { type: 'audio/webm' })
    await createRecording('r1', { file, songId: 's1', title: 'Điệp khúc', durationSeconds: 12.7 })
    expect(String(fetchMock.mock.calls[1][0])).toMatch(/\/api\/rehearsals\/r1\/recordings$/)
    expect(fetchMock.mock.calls[1][1]?.method).toBe('POST')
    const body = fetchMock.mock.calls[1][1]?.body as FormData
    expect(body.get('file')).toBeInstanceOf(File)
    expect(Object.fromEntries([...body.entries()].filter(([key]) => key !== 'file'))).toEqual({
      songId: 's1',
      title: 'Điệp khúc',
      durationSeconds: '13',
    })

    await deleteRecording('r1', 'rec1')
    expect(String(fetchMock.mock.calls[2][0])).toMatch(/\/api\/rehearsals\/r1\/recordings\/rec1$/)
    expect(fetchMock.mock.calls[2][1]).toMatchObject({ method: 'DELETE' })
  })
})
