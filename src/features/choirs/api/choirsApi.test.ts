import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api/errors'
import { choirErrorMessage } from '../choirErrors'
import { choirNotServingMessage } from '../types'
import {
  addChoirMembers,
  listChoirs,
  listDirectorCandidates,
  listEventChoirs,
  listMembersOfChoir,
  removeChoirMember,
  saveChoir,
  setSubstituteDirector,
  updateEventChoirs,
} from './choirsApi'

const fetchMock = vi.fn<typeof fetch>()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  localStorage.clear()
})

afterEach(() => {
  vi.unstubAllGlobals()
  fetchMock.mockReset()
})

describe('listChoirs', () => {
  it('gets all choirs and maps nullable fields and directorFullName', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify([
          {
            id: 'c1',
            name: 'Ca đoàn Cecilia',
            description: null,
            isActive: true,
            directorId: null,
            directorFullName: null,
            memberCount: 12,
          },
          {
            id: 'c2',
            name: 'Ca đoàn Têrêsa',
            description: 'Hát lễ thiếu nhi',
            isActive: false,
            directorId: 'd1',
            directorFullName: 'Giuse An',
            memberCount: 8,
          },
        ]),
        { status: 200 },
      ),
    )

    await expect(listChoirs()).resolves.toEqual([
      {
        id: 'c1',
        name: 'Ca đoàn Cecilia',
        description: undefined,
        isActive: true,
        directorId: undefined,
        directorName: undefined,
        memberCount: 12,
      },
      {
        id: 'c2',
        name: 'Ca đoàn Têrêsa',
        description: 'Hát lễ thiếu nhi',
        isActive: false,
        directorId: 'd1',
        directorName: 'Giuse An',
        memberCount: 8,
      },
    ])
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/choirs$/)
    expect(fetchMock.mock.calls[0][1]?.method).toBeUndefined()
  })
})

describe('saveChoir', () => {
  it('creates a choir with POST /api/choirs matching CreateChoirRequest (no isActive)', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          id: 'c1',
          name: 'Ca đoàn Cecilia',
          description: 'Hát lễ sáng',
          isActive: true,
          directorId: null,
          directorFullName: null,
          memberCount: 0,
        }),
        { status: 200 },
      ),
    )

    await expect(
      saveChoir({ values: { name: ' Ca đoàn Cecilia ', description: ' Hát lễ sáng ', isActive: true } }),
    ).resolves.toEqual({
      id: 'c1',
      name: 'Ca đoàn Cecilia',
      description: 'Hát lễ sáng',
      isActive: true,
      directorId: undefined,
      directorName: undefined,
      memberCount: 0,
    })
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/choirs$/)
    expect(fetchMock.mock.calls[0][1]?.method).toBe('POST')
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      name: 'Ca đoàn Cecilia',
      description: 'Hát lễ sáng',
      directorId: null,
    })
  })

  it('updates a choir with PUT /api/choirs/{id} matching UpdateChoirRequest', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          id: 'c1',
          name: 'Ca đoàn Cecilia',
          description: null,
          isActive: false,
          directorId: 'd1',
          directorFullName: 'Giuse An',
          memberCount: 5,
        }),
        { status: 200 },
      ),
    )

    await expect(
      saveChoir({ id: 'c1', values: { name: 'Ca đoàn Cecilia', description: '   ', isActive: false, directorId: 'd1' } }),
    ).resolves.toMatchObject({ id: 'c1', isActive: false, directorId: 'd1', directorName: 'Giuse An' })
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/choirs\/c1$/)
    expect(fetchMock.mock.calls[0][1]?.method).toBe('PUT')
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      name: 'Ca đoàn Cecilia',
      isActive: false,
      directorId: 'd1',
    })
  })
})

describe('choir members endpoints', () => {
  it('lists active members of a choir', async () => {
    const members = [{ memberId: 'm1', userId: 'u1', fullName: 'Maria Lan', email: 'lan@giaoxu.org', joinedDate: '2025-01-10' }]
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(members), { status: 200 }))

    await expect(listMembersOfChoir('c1')).resolves.toEqual(members)
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/choirs\/c1\/members$/)
  })

  it('propagates 404 CHOIR_NOT_FOUND when listing members of an unknown choir', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ code: 'CHOIR_NOT_FOUND' }), { status: 404 }))

    await expect(listMembersOfChoir('missing')).rejects.toMatchObject({ status: 404, code: 'CHOIR_NOT_FOUND' })
  })

  it('adds or invites members with POST /api/choirs/{id}/members (204)', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }))

    await expect(addChoirMembers('c1', ['m1', 'm2'])).resolves.toBeUndefined()
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/choirs\/c1\/members$/)
    expect(fetchMock.mock.calls[0][1]?.method).toBe('POST')
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ memberIds: ['m1', 'm2'] })
  })

  it('removes a member with DELETE /api/choirs/{id}/members/{memberId} (204)', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }))

    await expect(removeChoirMember('c1', 'm1')).resolves.toBeUndefined()
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/choirs\/c1\/members\/m1$/)
    expect(fetchMock.mock.calls[0][1]?.method).toBe('DELETE')
  })
})

describe('event choirs endpoints', () => {
  const dto = {
    choirId: 'c1',
    name: 'Ca đoàn Cecilia',
    isActive: true,
    isLead: true,
    directorId: 'd1',
    directorFullName: 'Giuse An',
    substituteDirectorId: null,
    substituteDirectorFullName: null,
    reason: null,
  }

  it('lists serving choirs of an event and maps DTO fields', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify([dto]), { status: 200 }))

    await expect(listEventChoirs('e1')).resolves.toEqual([
      {
        choirId: 'c1',
        name: 'Ca đoàn Cecilia',
        isActive: true,
        isLead: true,
        directorId: 'd1',
        directorName: 'Giuse An',
        substituteDirectorId: undefined,
        substituteDirectorName: undefined,
        reason: undefined,
      },
    ])
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/liturgical-events\/e1\/choirs$/)
  })

  it('updates serving choirs with PUT /api/liturgical-events/{id}/choirs', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify([{ ...dto, reason: 'Đổi ca đoàn' }]), { status: 200 }))

    await expect(updateEventChoirs('e1', { choirIds: ['c1'], leadChoirId: 'c1', reason: 'Đổi ca đoàn' })).resolves.toMatchObject([
      { choirId: 'c1', isLead: true, reason: 'Đổi ca đoàn' },
    ])
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/liturgical-events\/e1\/choirs$/)
    expect(fetchMock.mock.calls[0][1]?.method).toBe('PUT')
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      choirIds: ['c1'],
      leadChoirId: 'c1',
      reason: 'Đổi ca đoàn',
    })
  })

  it('sets or clears substitute director with PUT /api/liturgical-events/{id}/choirs/{choirId}/substitute-director', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify([{ ...dto, substituteDirectorId: 'd2', substituteDirectorFullName: 'Phêrô Bình', reason: 'Bận' }]),
        { status: 200 },
      ),
    )

    await expect(setSubstituteDirector('e1', 'c1', { directorId: 'd2', reason: 'Bận' })).resolves.toMatchObject([
      { choirId: 'c1', substituteDirectorId: 'd2', substituteDirectorName: 'Phêrô Bình', reason: 'Bận' },
    ])
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/liturgical-events\/e1\/choirs\/c1\/substitute-director$/)
    expect(fetchMock.mock.calls[0][1]?.method).toBe('PUT')
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ directorId: 'd2', reason: 'Bận' })
  })

  it('lists director candidates from GET /api/director-notes/recipients', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify([{ id: 'd2', email: 'd2@giaoxu.org', fullName: 'Phêrô Bình', roleName: 'ChoirDirector', isPasswordChangeRequired: false }]),
        { status: 200 },
      ),
    )

    await expect(listDirectorCandidates()).resolves.toEqual([{ id: 'd2', fullName: 'Phêrô Bình' }])
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/director-notes\/recipients$/)
  })
})

describe('choirErrorMessage', () => {
  it('explains CHOIR_JOIN_REQUEST_ALREADY_PENDING returned when inviting a member who already requested to join', () => {
    const error = new ApiError(409, { code: 'CHOIR_JOIN_REQUEST_ALREADY_PENDING' })
    expect(choirErrorMessage(error, 'fallback')).not.toBe('fallback')
  })
})

describe('choirNotServingMessage (CHOIR_NOT_SERVING_EVENT, audit C-2)', () => {
  const serving = [
    { choirId: 'c1', name: 'Ca đoàn Cecilia' },
    { choirId: 'c2', name: 'Ca đoàn Giuse' },
  ]

  it('accepts a serving choir, no choir yet, unknown serving choirs, and a program with none', () => {
    expect(choirNotServingMessage('c1', serving)).toBeUndefined()
    expect(choirNotServingMessage(undefined, serving)).toBeUndefined()
    expect(choirNotServingMessage('c9', undefined)).toBeUndefined()
    // ChoirScopeService.cs:53-56: a program no choir serves yet accepts any.
    expect(choirNotServingMessage('c9', [])).toBeUndefined()
  })

  it('names the serving choirs when the chosen one is not among them', () => {
    expect(choirNotServingMessage('c9', serving)).toBe(
      'Ca đoàn này không phục vụ chương trình đã chọn. Chọn Ca đoàn Cecilia, Ca đoàn Giuse, hoặc bỏ chương trình.',
    )
  })
})
