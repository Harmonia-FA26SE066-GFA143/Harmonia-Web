import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import { createElement, type ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api/errors'
import { jsonResponse, setupApiFetchMock } from '@/test/apiFetchMock'
import {
  countUnreadNotifications,
  getSongListEventId,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from './notificationsApi'
import { useNotificationList, useUnreadNotificationCount } from '../hooks/useNotifications'

// The hub is not reachable in a test; a push is delivered by calling the handler the hook registered.
const hub = vi.hoisted(() => ({ handlers: {} as Record<string, (payload: unknown) => void> }))
vi.mock('@/lib/api/notificationHub', () => ({
  useNotificationHub: (handlers: typeof hub.handlers) => {
    hub.handlers = handlers
    return 'connected'
  },
}))

const fetchMock = setupApiFetchMock()

describe('listNotifications', () => {
  it('queries GET /api/notifications with pageNumber and pageSize', async () => {
    const page = {
      items: [
        {
          id: 'notif-1',
          type: 'SongListSubmitted',
          title: 'Danh sách bài hát chờ duyệt',
          content: 'Ca đoàn vừa gửi danh sách.',
          referenceType: 'SongList',
          referenceId: 'sl-1',
          createdAt: '2026-11-29T08:00:00Z',
          isRead: false,
          readAt: null,
        },
      ],
      pageNumber: 1,
      pageSize: 10,
      totalCount: 1,
      totalPages: 1,
    }
    fetchMock.mockResolvedValueOnce(jsonResponse(page))

    const result = await listNotifications(1, 10)

    const url = new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost')
    expect(url.pathname).toBe('/api/notifications')
    expect(Object.fromEntries(url.searchParams)).toEqual({ pageNumber: '1', pageSize: '10' })
    expect(result).toEqual(page)
  })
})

describe('getSongListEventId', () => {
  it('calls GET /api/song-lists/{id} and returns eventId', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ id: 'sl-1', eventId: 'ev-1', version: 2 }))

    await expect(getSongListEventId('sl-1')).resolves.toBe('ev-1')
    expect(new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost').pathname).toBe('/api/song-lists/sl-1')
  })
})

describe('countUnreadNotifications', () => {
  it('calls GET /api/notifications/unread-count and returns the integer count', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(7))

    await expect(countUnreadNotifications()).resolves.toBe(7)
    expect(new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost').pathname).toBe('/api/notifications/unread-count')
  })
})

describe('markNotificationRead', () => {
  it('calls PUT /api/notifications/{id}/read and handles 204 No Content', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }))

    await expect(markNotificationRead('notif-1')).resolves.toBeUndefined()
    const [input, init] = fetchMock.mock.calls[0]
    expect(new URL(String(input), 'http://localhost').pathname).toBe('/api/notifications/notif-1/read')
    expect(init?.method).toBe('PUT')
  })

  it('propagates 404 NOTIFICATION_NOT_FOUND', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ code: 'NOTIFICATION_NOT_FOUND', message: 'Not found' }, 404))

    await expect(markNotificationRead('missing')).rejects.toMatchObject<Partial<ApiError>>({
      status: 404,
      code: 'NOTIFICATION_NOT_FOUND',
    })
  })
})

describe('markAllNotificationsRead', () => {
  it('calls PUT /api/notifications/read-all and handles 204 No Content', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }))

    await expect(markAllNotificationsRead()).resolves.toBeUndefined()
    const [input, init] = fetchMock.mock.calls[0]
    expect(new URL(String(input), 'http://localhost').pathname).toBe('/api/notifications/read-all')
    expect(init?.method).toBe('PUT')
  })
})

describe('useUnreadNotificationCount (audit G8)', () => {
  it('reloads the related data when the unread count rises, not on the first count', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
    fetchMock.mockResolvedValueOnce(jsonResponse(1)).mockResolvedValueOnce(jsonResponse(2))
    const wrapper = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client: queryClient }, children)
    const { result } = renderHook(() => useUnreadNotificationCount(), { wrapper })

    await waitFor(() => expect(result.current.data).toBe(1))
    expect(invalidate).not.toHaveBeenCalledWith({ queryKey: ['rehearsals'] })

    await result.current.refetch()
    await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: ['rehearsals'] }))
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['liturgical-events'] })
  })

  it('shows a pushed notice in the count and in a list loaded before it, without waiting for the poll (ST-F11-001)', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    let ids = ['n1']
    fetchMock.mockImplementation(async (input) =>
      jsonResponse(
        String(input).includes('unread-count')
          ? ids.length
          : { items: ids.map((id) => ({ id, title: id, content: '', createdAt: '2026-12-14T07:00:00Z', isRead: false })), pageNumber: 1, pageSize: 10, totalCount: ids.length, totalPages: 1 },
      ),
    )
    const wrapper = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client: queryClient }, children)
    const { result } = renderHook(() => ({ count: useUnreadNotificationCount(), list: useNotificationList(true) }), { wrapper })
    const listed = () => result.current.list.data?.pages.flatMap((page) => page.items.map((item) => item.id))
    await waitFor(() => expect(listed()).toEqual(['n1']))

    ids = ['n2', 'n1']
    act(() => hub.handlers.ReceiveNotificationAsync({}))
    await waitFor(() => expect(listed()).toEqual(['n2', 'n1']))
    await waitFor(() => expect(result.current.count.data).toBe(2))
  })
})
