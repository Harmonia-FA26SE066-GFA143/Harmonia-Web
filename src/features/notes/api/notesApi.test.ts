import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api/errors'
import { listConversations, listRecipients, listThread, markConversationRead, sendMessage, sendNote } from './notesApi'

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

const noteDto = {
  id: 'n1',
  noteDate: null,
  eventId: null,
  eventTitle: null,
  fromUserId: 'u1',
  fromUserName: 'Cha Giuse',
  toUserId: 'u2',
  toUserName: 'Anh Phêrô',
  content: 'Xin lưu ý giờ lễ',
  sentAt: '2026-11-29T02:00:00Z',
  readAt: null,
}

describe('listThread', () => {
  it('queries GET /api/director-notes with withUserId and paging and maps nullable fields to undefined', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        items: [
          noteDto,
          {
            ...noteDto,
            id: 'n2',
            noteDate: '2026-11-30',
            eventId: 'e1',
            eventTitle: 'Lễ Chúa Nhật',
            readAt: '2026-11-29T03:00:00Z',
          },
        ],
        pageNumber: 2,
        pageSize: 30,
        totalCount: 32,
        totalPages: 2,
      }),
    )

    const result = await listThread('u1', { pageNumber: 2, pageSize: 30 })

    const url = new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost')
    expect(url.pathname).toBe('/api/director-notes')
    expect(Object.fromEntries(url.searchParams)).toEqual({ withUserId: 'u1', pageNumber: '2', pageSize: '30' })
    expect(fetchMock.mock.calls[0][1]?.method).toBeUndefined()
    expect(result.items[0]).toEqual({
      id: 'n1',
      noteDate: undefined,
      eventId: undefined,
      eventTitle: undefined,
      fromUserId: 'u1',
      fromUserName: 'Cha Giuse',
      toUserId: 'u2',
      toUserName: 'Anh Phêrô',
      content: 'Xin lưu ý giờ lễ',
      sentAt: '2026-11-29T02:00:00Z',
      readAt: undefined,
    })
    expect(result.items[1]).toMatchObject({
      id: 'n2',
      noteDate: '2026-11-30',
      eventId: 'e1',
      eventTitle: 'Lễ Chúa Nhật',
      readAt: '2026-11-29T03:00:00Z',
    })
  })
})

describe('listConversations', () => {
  it('calls GET /api/director-notes/conversations and maps lastNote', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse([
        {
          userId: 'u1',
          fullName: 'Cha Giuse',
          lastNote: noteDto,
          unreadCount: 3,
        },
      ]),
    )

    const conversations = await listConversations()

    const url = new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost')
    expect(url.pathname).toBe('/api/director-notes/conversations')
    expect(conversations).toEqual([
      {
        userId: 'u1',
        fullName: 'Cha Giuse',
        unreadCount: 3,
        lastNote: {
          id: 'n1',
          noteDate: undefined,
          eventId: undefined,
          eventTitle: undefined,
          fromUserId: 'u1',
          fromUserName: 'Cha Giuse',
          toUserId: 'u2',
          toUserName: 'Anh Phêrô',
          content: 'Xin lưu ý giờ lễ',
          sentAt: '2026-11-29T02:00:00Z',
          readAt: undefined,
        },
      },
    ])
  })
})

describe('listRecipients', () => {
  it('calls GET /api/director-notes/recipients and keeps id, fullName, email from UserSummaryDto', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse([
        {
          id: 'u2',
          fullName: 'Anh Phêrô',
          email: 'phero@giaoxu.org',
          roleName: 'ChoirDirector',
          isPasswordChangeRequired: false,
        },
      ]),
    )

    await expect(listRecipients()).resolves.toEqual([{ id: 'u2', fullName: 'Anh Phêrô', email: 'phero@giaoxu.org' }])
    const url = new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost')
    expect(url.pathname).toBe('/api/director-notes/recipients')
  })
})

describe('sendMessage', () => {
  it('posts { toUserId, content } to /api/director-notes/messages and maps the returned note', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ ...noteDto, fromUserId: 'u2', toUserId: 'u1' }))

    const result = await sendMessage('u1', 'Dạ con đã rõ.')

    const [input, init] = fetchMock.mock.calls[0]
    expect(new URL(String(input), 'http://localhost').pathname).toBe('/api/director-notes/messages')
    expect(init?.method).toBe('POST')
    expect(JSON.parse(String(init?.body))).toEqual({ toUserId: 'u1', content: 'Dạ con đã rõ.' })
    expect(result.id).toBe('n1')
  })

  it('surfaces DIRECTOR_NOTE_RECIPIENT_INVALID on 400', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ code: 'DIRECTOR_NOTE_RECIPIENT_INVALID', message: 'Invalid' }, 400))

    await expect(sendMessage('u9', 'Test')).rejects.toMatchObject<Partial<ApiError>>({
      status: 400,
      code: 'DIRECTOR_NOTE_RECIPIENT_INVALID',
    })
  })
})

describe('sendNote', () => {
  it('posts CreateDirectorNoteRequest to /api/director-notes', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse([noteDto]))

    await sendNote({ toUserIds: ['u2', 'u3'], noteDate: '2026-12-06', eventId: 'e1', content: 'Chuẩn bị bài nhập lễ' })

    const [input, init] = fetchMock.mock.calls[0]
    expect(new URL(String(input), 'http://localhost').pathname).toBe('/api/director-notes')
    expect(init?.method).toBe('POST')
    expect(JSON.parse(String(init?.body))).toEqual({
      toUserIds: ['u2', 'u3'],
      noteDate: '2026-12-06',
      eventId: 'e1',
      content: 'Chuẩn bị bài nhập lễ',
    })
  })
})

describe('markConversationRead', () => {
  it('sends PUT /api/director-notes/conversations/{userId}/read and accepts 204 No Content', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }))

    await expect(markConversationRead('u1')).resolves.toBeUndefined()

    const [input, init] = fetchMock.mock.calls[0]
    expect(new URL(String(input), 'http://localhost').pathname).toBe('/api/director-notes/conversations/u1/read')
    expect(init?.method).toBe('PUT')
  })
})
