import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api/errors'
import { confirmAllParticipation, getParticipation, remindParticipation, sendParticipationRequests } from './participationApi'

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

describe('participationApi', () => {
  it('loads participation rows of an event and maps PascalCase statuses and nullable fields', async () => {
    fetchMock.mockResolvedValueOnce(
      reply(200, {
        eventId: 'e1',
        totalCount: 4,
        invitedCount: 1,
        confirmedCount: 1,
        declinedCount: 1,
        unsureCount: 1,
        items: [
          {
            id: 'ep1',
            memberId: 'm1',
            memberFullName: 'Maria Nguyễn',
            status: 'Invited',
            requestedAt: '2026-10-01T02:00:00Z',
            respondedAt: null,
            note: null,
            hasTimeConflict: false,
          },
          {
            id: 'ep2',
            memberId: 'm2',
            memberFullName: 'Simon Phan',
            status: 'Confirmed',
            requestedAt: '2026-10-01T02:00:00Z',
            respondedAt: '2026-10-01T04:00:00Z',
            note: 'Sẽ có mặt',
            hasTimeConflict: true,
          },
          {
            id: 'ep3',
            memberId: 'm3',
            memberFullName: 'Anna Lê',
            status: 'Declined',
            requestedAt: '2026-10-01T02:00:00Z',
            respondedAt: '2026-10-01T05:00:00Z',
            note: null,
            hasTimeConflict: false,
          },
          {
            id: 'ep4',
            memberId: 'm4',
            memberFullName: 'Phêrô Trần',
            status: 'Unsure',
            requestedAt: '2026-10-01T02:00:00Z',
            respondedAt: '2026-10-01T06:00:00Z',
            note: 'Có thể trễ',
            hasTimeConflict: false,
          },
        ],
      }),
    )

    const result = await getParticipation('e1')
    const url = new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost')
    expect(url.pathname).toBe('/api/event-participations')
    expect(Object.fromEntries(url.searchParams)).toEqual({ eventId: 'e1' })
    expect(result).toEqual([
      {
        id: 'ep1',
        memberId: 'm1',
        fullName: 'Maria Nguyễn',
        requestedAt: '2026-10-01T02:00:00Z',
        response: undefined,
        respondedAt: undefined,
        note: undefined,
        hasTimeConflict: false,
      },
      {
        id: 'ep2',
        memberId: 'm2',
        fullName: 'Simon Phan',
        requestedAt: '2026-10-01T02:00:00Z',
        response: 'confirmed',
        respondedAt: '2026-10-01T04:00:00Z',
        note: 'Sẽ có mặt',
        hasTimeConflict: true,
      },
      {
        id: 'ep3',
        memberId: 'm3',
        fullName: 'Anna Lê',
        requestedAt: '2026-10-01T02:00:00Z',
        response: 'declined',
        respondedAt: '2026-10-01T05:00:00Z',
        note: undefined,
        hasTimeConflict: false,
      },
      {
        id: 'ep4',
        memberId: 'm4',
        fullName: 'Phêrô Trần',
        requestedAt: '2026-10-01T02:00:00Z',
        response: 'unsure',
        respondedAt: '2026-10-01T06:00:00Z',
        note: 'Có thể trễ',
        hasTimeConflict: false,
      },
    ])
  })

  it('propagates 404/403 errors from getParticipation', async () => {
    fetchMock.mockResolvedValueOnce(reply(404, { code: 'LITURGICAL_EVENT_NOT_FOUND' }))
    await expect(getParticipation('missing')).rejects.toMatchObject({ status: 404, code: 'LITURGICAL_EVENT_NOT_FOUND' })
  })

  it('posts confirm-all for an event', async () => {
    fetchMock.mockResolvedValueOnce(reply(200, { eventId: 'e1', items: [] }))

    await confirmAllParticipation('e1')
    const url = new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost')
    expect(url.pathname).toBe('/api/event-participations/confirm-all')
    expect(Object.fromEntries(url.searchParams)).toEqual({ eventId: 'e1' })
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: 'POST' })
  })

  it('posts reminders for pending members and returns counts', async () => {
    fetchMock.mockResolvedValueOnce(reply(200, { remindedCount: 2, pendingCount: 3 }))

    await expect(remindParticipation('e1')).resolves.toEqual({ remindedCount: 2, pendingCount: 3 })
    const url = new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost')
    expect(url.pathname).toBe('/api/event-participations/reminders')
    expect(Object.fromEntries(url.searchParams)).toEqual({ eventId: 'e1' })
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: 'POST' })

    fetchMock.mockResolvedValueOnce(reply(409, { code: 'EVENT_PARTICIPATION_REMINDER_TOO_SOON' }))
    await expect(remindParticipation('e1')).rejects.toBeInstanceOf(ApiError)
  })

  it('sends participation requests for selected members or all members when omitted', async () => {
    fetchMock
      .mockResolvedValueOnce(reply(200, [{ id: 'ep1' }, { id: 'ep2' }]))
      .mockResolvedValueOnce(reply(200, []))

    await expect(sendParticipationRequests('e1', ['m1', 'm2'])).resolves.toBe(2)
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/event-participations$/)
    expect(fetchMock.mock.calls[0][1]).toMatchObject({
      method: 'POST',
      body: JSON.stringify({ eventId: 'e1', memberIds: ['m1', 'm2'] }),
    })

    await expect(sendParticipationRequests('e1')).resolves.toBe(0)
    expect(fetchMock.mock.calls[1][1]).toMatchObject({
      method: 'POST',
      body: JSON.stringify({ eventId: 'e1' }),
    })
  })

  it('does not invite the whole choir when given an empty memberIds array (BE treats [] like null)', async () => {
    await expect(sendParticipationRequests('e1', [])).resolves.toBe(0)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
