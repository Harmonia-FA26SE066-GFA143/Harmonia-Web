import { afterEach, beforeEach, vi } from 'vitest'

/** Builds a JSON `Response` (or an empty-body `Response` when `body` is omitted). */
export const jsonReply = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
  })

/** Convenience wrapper matching `(body, status = 200)` call order. */
export const jsonResponse = (body: unknown, status = 200) => jsonReply(status, body)

/** Installs a fresh `fetch` mock and clears `localStorage` around every test in the file. */
export function setupApiFetchMock() {
  const fetchMock = vi.fn<typeof fetch>()

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock)
    localStorage.clear()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    fetchMock.mockReset()
  })

  return fetchMock
}
