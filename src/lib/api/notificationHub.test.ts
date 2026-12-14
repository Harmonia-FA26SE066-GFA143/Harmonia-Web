import { renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useNotificationHub } from './notificationHub'

const { start, stop, on, renewRefusedToken } = vi.hoisted(() => ({
  start: vi.fn<() => Promise<void>>(),
  stop: vi.fn(async () => undefined),
  on: vi.fn<(name: string, handler: (payload: unknown) => void) => void>(),
  renewRefusedToken: vi.fn(async () => undefined),
}))

vi.mock('./client', () => ({ freshAccessToken: async () => 'token', renewRefusedToken }))

vi.mock('@microsoft/signalr', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@microsoft/signalr')>()
  class HubConnectionBuilder {
    withUrl() {
      return this
    }
    withAutomaticReconnect() {
      return this
    }
    build() {
      return { on, onreconnecting() {}, onreconnected() {}, onclose() {}, start, stop, state: 'Disconnected' }
    }
  }
  return { ...actual, HubConnectionBuilder }
})

/** SignalR's own HttpError, wrapped as HttpConnection wraps a failed negotiate, so a change in its wording fails here. */
const negotiateFailure = async (status: number) => {
  const { HttpError } = await import('@microsoft/signalr')
  return new Error(`Failed to complete negotiation with the server: ${new HttpError('Unauthorized', status)}`)
}

afterEach(() => {
  start.mockReset()
  stop.mockClear()
  on.mockClear()
  renewRefusedToken.mockClear()
})

describe('useNotificationHub', () => {
  it('renews the token when the hub refuses it with 401', async () => {
    start.mockRejectedValueOnce(await negotiateFailure(401)).mockReturnValue(new Promise(() => {}))
    const { unmount } = renderHook(() => useNotificationHub({}))

    await waitFor(() => expect(renewRefusedToken).toHaveBeenCalledTimes(1))
    unmount()
  })

  it('leaves the token alone when the hub fails for another reason', async () => {
    start.mockRejectedValueOnce(await negotiateFailure(500)).mockReturnValue(new Promise(() => {}))
    const { result, unmount } = renderHook(() => useNotificationHub({}))

    await waitFor(() => expect(result.current).toBe('reconnecting'))
    expect(renewRefusedToken).not.toHaveBeenCalled()
    unmount()
  })

  it('shares one connection between callers and closes it with the last one', () => {
    start.mockReturnValue(new Promise(() => {}))
    const [bell, page] = [vi.fn(), vi.fn()]
    const first = renderHook(() => useNotificationHub({ Notice: bell }))
    const second = renderHook(() => useNotificationHub({ Notice: page, Note: page }))

    expect(start).toHaveBeenCalledTimes(1)
    expect(on.mock.calls.map(([name]) => name)).toEqual(['Notice', 'Note'])
    on.mock.calls[0][1]('x')
    expect(bell).toHaveBeenCalledWith('x')
    expect(page).toHaveBeenCalledWith('x')

    second.unmount()
    expect(stop).not.toHaveBeenCalled()
    first.unmount()
    expect(stop).toHaveBeenCalledTimes(1)
  })
})
