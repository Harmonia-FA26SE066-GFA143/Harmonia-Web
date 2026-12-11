import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  acceptRegistration,
  deleteRegistration,
  listPublicChoirs,
  listRegistrations,
  submitRegistration,
} from './memberRegistrationsApi'

const fetchMock = vi.fn<typeof fetch>()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  localStorage.clear()
})

afterEach(() => {
  vi.unstubAllGlobals()
  fetchMock.mockReset()
})

describe('memberRegistrationsApi', () => {
  it('lists public active choirs from GET /api/choirs/public', async () => {
    const choirs = [{ id: 'c1', name: 'Ca đoàn Cecilia', description: null }]
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(choirs), { status: 200 }))

    await expect(listPublicChoirs()).resolves.toEqual(choirs)
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/choirs\/public$/)
  })

  it('submits registration via POST /api/member-registrations (204)', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }))

    await expect(
      submitRegistration({
        fullName: 'An Nguyễn',
        email: 'an@giaoxu.org',
        gender: 'Female',
        preferredChoirId: 'c1',
      }),
    ).resolves.toBeUndefined()
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/member-registrations$/)
    expect(fetchMock.mock.calls[0][1]?.method).toBe('POST')
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      fullName: 'An Nguyễn',
      email: 'an@giaoxu.org',
      gender: 'Female',
      preferredChoirId: 'c1',
    })
  })

  it('lists registrations with trimmed keyword and paging params', async () => {
    const page = {
      items: [
        {
          id: 'r1',
          fullName: 'An Nguyễn',
          email: 'an@giaoxu.org',
          phone: null,
          saintName: null,
          gender: 'Female',
          note: null,
          preferredChoirId: 'c1',
          preferredChoirName: 'Ca đoàn Cecilia',
          createdAt: '2026-11-09T08:00:00Z',
          possibleDuplicates: [],
        },
      ],
      pageNumber: 1,
      pageSize: 20,
      totalCount: 1,
      totalPages: 1,
    }
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(page), { status: 200 }))

    await expect(listRegistrations('  An ', 1, 20)).resolves.toEqual(page)
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/member-registrations\?keyword=An&pageNumber=1&pageSize=20$/)
  })

  it('accepts a registration via POST /api/member-registrations/{id}/accept', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ id: 'u1', email: 'an@giaoxu.org', isFirstPasswordEmailSent: true }), { status: 200 }))

    await expect(acceptRegistration('r1')).resolves.toEqual({ emailSent: true })
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/member-registrations\/r1\/accept$/)
    expect(fetchMock.mock.calls[0][1]?.method).toBe('POST')

    // B80: the account is made even when the first-password email failed.
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ id: 'u2', isFirstPasswordEmailSent: false }), { status: 200 }))
    await expect(acceptRegistration('r2')).resolves.toEqual({ emailSent: false })
  })

  it('deletes a registration with trimmed reason via DELETE /api/member-registrations/{id} (204)', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }))

    await expect(deleteRegistration({ id: 'r1', reason: ' Đã đủ người ' })).resolves.toBeUndefined()
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/member-registrations\/r1$/)
    expect(fetchMock.mock.calls[0][1]?.method).toBe('DELETE')
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ reason: 'Đã đủ người' })
  })

  it('propagates 404 MEMBER_REGISTRATION_NOT_FOUND on accept', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ code: 'MEMBER_REGISTRATION_NOT_FOUND' }), { status: 404 }))

    await expect(acceptRegistration('missing')).rejects.toMatchObject({
      status: 404,
      code: 'MEMBER_REGISTRATION_NOT_FOUND',
    })
  })
})
