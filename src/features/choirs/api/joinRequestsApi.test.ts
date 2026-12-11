import { describe, expect, it } from 'vitest'
import { jsonReply as reply, setupApiFetchMock } from '@/test/apiFetchMock'
import { approveJoinRequests, rejectJoinRequests } from './joinRequestsApi'

const fetchMock = setupApiFetchMock()

describe('joinRequestsApi bulk answers', () => {
  it('sends more than 50 approvals in batches of 50 and adds up the answers', async () => {
    const ids = Array.from({ length: 51 }, (_, i) => `j${i}`)
    fetchMock
      .mockResolvedValueOnce(reply(200, { succeeded: ids.slice(0, 49).map((id) => ({ id })), failed: [{ id: 'j49', code: 'CHOIR_JOIN_REQUEST_NOT_PENDING' }] }))
      .mockResolvedValueOnce(reply(200, { succeeded: [{ id: 'j50' }], failed: [] }))

    expect(await approveJoinRequests(ids)).toEqual({ succeeded: 50, failed: [{ id: 'j49', code: 'CHOIR_JOIN_REQUEST_NOT_PENDING' }] })
    const bodies = fetchMock.mock.calls.map(([url, init]) => [new URL(String(url), 'http://localhost').pathname, JSON.parse(String(init?.body))])
    expect(bodies).toEqual([
      ['/api/choir-join-requests/bulk-approve', { ids: ids.slice(0, 50) }],
      ['/api/choir-join-requests/bulk-approve', { ids: ['j50'] }],
    ])
  })

  it('sends the same reason with every rejected request', async () => {
    fetchMock.mockResolvedValueOnce(reply(200, { succeeded: [{ id: 'j1' }, { id: 'j2' }], failed: [] }))

    expect(await rejectJoinRequests(['j1', 'j2'], 'Đã đủ người')).toEqual({ succeeded: 2, failed: [] })
    const [url, init] = fetchMock.mock.calls[0]
    expect(new URL(String(url), 'http://localhost').pathname).toBe('/api/choir-join-requests/bulk-reject')
    expect(JSON.parse(String(init?.body))).toEqual({ items: [{ id: 'j1', reason: 'Đã đủ người' }, { id: 'j2', reason: 'Đã đủ người' }] })
  })
})
