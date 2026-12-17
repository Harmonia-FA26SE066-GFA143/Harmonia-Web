import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NO_CHOIR } from '../types'
import { listAllChoirMembers, searchMembers, updateMember } from './membersApi'

const fetchMock = vi.fn<typeof fetch>()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  localStorage.clear()
})

afterEach(() => {
  vi.unstubAllGlobals()
  fetchMock.mockReset()
})

describe('listAllChoirMembers (one page)', () => {
  it('asks for active members only and keeps the names and ids of their approved skills', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          items: [
            {
              id: 'mp1',
              fullName: 'Maria Nguyễn Thu Hướng',
              email: 'huong@giaoxu.org',
              status: 'Active',
              approvedSkills: [{ skillId: 'sk1', skillName: 'Organ', categoryId: 'c1', categoryName: 'Instrument' }],
            },
          ],
          pageNumber: 1,
          pageSize: 100,
          totalCount: 1,
          totalPages: 1,
        }),
        { status: 200 },
      ),
    )

    await expect(listAllChoirMembers()).resolves.toEqual([{ id: 'mp1', choirs: [], fullName: 'Maria Nguyễn Thu Hướng', skills: ['Organ'], skillIds: ['sk1'] }])
    const url = new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost')
    expect(url.pathname).toBe('/api/member-profiles')
    expect(Object.fromEntries(url.searchParams)).toEqual({ status: 'Active', pageNumber: '1', pageSize: '100' })
  })
})

describe('listAllChoirMembers', () => {
  it('reads every page of active members instead of stopping at 100 (G2-03, B54)', async () => {
    const page = (pageNumber: number, ids: string[]) =>
      new Response(
        JSON.stringify({
          items: ids.map((id) => ({ id, fullName: id, email: `${id}@x.org`, status: 'Active', approvedSkills: [{ skillId: 's', skillName: 'Alto' }] })),
          pageNumber,
          pageSize: 100,
          totalCount: 201,
          totalPages: 3,
        }),
        { status: 200 },
      )
    fetchMock.mockImplementation(async (input) => {
      const pageNumber = Number(new URL(String(input), 'http://localhost').searchParams.get('pageNumber'))
      return page(pageNumber, [`p${pageNumber}a`, `p${pageNumber}b`])
    })

    const members = await listAllChoirMembers()
    expect(members.map((member) => member.id)).toEqual(['p1a', 'p1b', 'p2a', 'p2b', 'p3a', 'p3b'])
    expect(fetchMock).toHaveBeenCalledTimes(3)
    for (const [input] of fetchMock.mock.calls) {
      expect(new URL(String(input), 'http://localhost').searchParams.get('status')).toBe('Active')
    }
  })
})

describe('searchMembers', () => {
  it('keeps the account role, so a profile kept after a role change reads as history (BE 9b1f587)', async () => {
    const dto = {
      id: 'mp2',
      fullName: 'Giuse Trần Văn Bình',
      email: 'binh@giaoxu.org',
      phone: null,
      dateOfBirth: null,
      joinedDate: '2020-01-01',
      status: 'Inactive',
      avatarUrl: null,
      roleName: 'ChoirDirector',
      approvedSkills: [],
    }
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ items: [dto], pageNumber: 1, pageSize: 20, totalCount: 1, totalPages: 1 }), { status: 200 }),
    )

    const page = await searchMembers({ search: '' }, { pageNumber: 1, pageSize: 20 })
    expect(page.items[0]).toMatchObject({ id: 'mp2', status: 'inactive', role: 'director' })
  })

  it('sends keyword, PascalCase status, skillId and page query params and maps choirs and approvedSkills', async () => {
    const dto = {
      id: 'mp3',
      choirs: [{ id: 'c1', name: 'Ca đoàn Cecilia' }],
      fullName: 'Maria Lan',
      email: 'lan@giaoxu.org',
      phone: '0901234567',
      saintName: 'Maria',
      gender: 'Female',
      dateOfBirth: '1998-05-12',
      joinedDate: '2022-01-15',
      status: 'Left',
      avatarUrl: 'https://files.example/lan.jpg',
      roleName: 'ChoirMember',
      approvedSkills: [{ id: 'ms-1', skillId: 'sk-1', skillName: 'Soprano' }],
    }
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ items: [dto], pageNumber: 2, pageSize: 20, totalCount: 21, totalPages: 2 }), { status: 200 }),
    )

    const page = await searchMembers({ search: '  lan ', status: 'left', skillId: 'sk-1' }, { pageNumber: 2, pageSize: 20 })
    const url = new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost')
    expect(url.pathname).toBe('/api/member-profiles')
    expect(Object.fromEntries(url.searchParams)).toEqual({
      keyword: 'lan',
      status: 'Left',
      skillId: 'sk-1',
      pageNumber: '2',
      pageSize: '20',
    })
    expect(page.items[0]).toEqual({
      id: 'mp3',
      choirs: [{ id: 'c1', name: 'Ca đoàn Cecilia' }],
      approvedSkills: [{ id: 'ms-1', name: 'Soprano' }],
      fullName: 'Maria Lan',
      email: 'lan@giaoxu.org',
      phone: '0901234567',
      saintName: 'Maria',
      gender: 'Female',
      dateOfBirth: '1998-05-12',
      joinedDate: '2022-01-15',
      status: 'left',
      skills: ['Soprano'],
      avatarUrl: 'https://files.example/lan.jpg',
      role: 'member',
    })
  })
})

describe('updateMember', () => {
  it('sends PUT /api/member-profiles/{id} with PascalCase status and editable fields', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ id: 'mp1' }), { status: 200 }))
    const values = {
      phone: '0909000111',
      saintName: 'Giuse',
      gender: 'Male' as const,
      dateOfBirth: '1995-04-20',
      joinedDate: '2023-09-01',
      status: 'inactive' as const,
    }

    await updateMember('mp1', values)
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/member-profiles\/mp1$/)
    expect(fetchMock.mock.calls[0][1]).toMatchObject({
      method: 'PUT',
      body: JSON.stringify({ ...values, status: 'Inactive' }),
    })
  })

  it('narrows to one choir (BE cdfd99d)', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ items: [], pageNumber: 1, pageSize: 20, totalCount: 0, totalPages: 0 }), { status: 200 }))
    await searchMembers({ search: '', choirId: 'c1' }, { pageNumber: 1, pageSize: 20 })
    expect(new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost').searchParams.get('choirId')).toBe('c1')
  })

  it('asks for the members in no choir with hasChoir=false', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ items: [], pageNumber: 1, pageSize: 20, totalCount: 0, totalPages: 0 }), { status: 200 }))
    await searchMembers({ search: '', choirId: NO_CHOIR }, { pageNumber: 1, pageSize: 20 })
    const params = new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost').searchParams
    expect([params.get('hasChoir'), params.get('choirId')]).toEqual(['false', null])
  })
})
