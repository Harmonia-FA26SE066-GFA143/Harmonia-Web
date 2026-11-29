import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { changeAccountRole, countAccounts, createAccount, listAccounts, setAccountActive, updateAccount } from './accountsApi'

const fetchMock = vi.fn<typeof fetch>()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  localStorage.clear()
})

afterEach(() => {
  vi.unstubAllGlobals()
  fetchMock.mockReset()
})

const userDto = {
  id: 'u1',
  email: 'an@giaoxu.org',
  fullName: 'Nguyễn Văn An',
  phone: '0901234567',
  saintName: 'Giuse',
  gender: 'Male',
  roleName: 'ChoirDirector',
  isActive: true,
  isPasswordChangeRequired: false,
}

describe('listAccounts & countAccounts', () => {
  it('lists accounts with mapped roleName and SearchUsersRequest query params', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ items: [userDto], pageNumber: 2, pageSize: 20, totalCount: 1, totalPages: 1 }), { status: 200 }),
    )

    await expect(listAccounts({ search: ' an@ ', role: 'director', isActive: true }, { pageNumber: 2, pageSize: 20 })).resolves.toEqual({
      items: [
        {
          id: 'u1',
          email: 'an@giaoxu.org',
          fullName: 'Nguyễn Văn An',
          phone: '0901234567',
          saintName: 'Giuse',
          gender: 'Male',
          role: 'director',
          isActive: true,
          isPasswordChangeRequired: false,
        },
      ],
      pageNumber: 2,
      pageSize: 20,
      totalCount: 1,
      totalPages: 1,
    })
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/users\?keyword=an%40&roleName=ChoirDirector&isActive=true&pageNumber=2&pageSize=20$/)
  })

  it('omits empty keyword and undefined filters', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ items: [], pageNumber: 1, pageSize: 20, totalCount: 0, totalPages: 0 }), { status: 200 }),
    )

    await listAccounts({ search: '   ' }, { pageNumber: 1, pageSize: 20 })
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/users\?pageNumber=1&pageSize=20$/)
  })

  it('counts accounts by role using pageSize=1', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ items: [userDto], pageNumber: 1, pageSize: 1, totalCount: 7, totalPages: 7 }), { status: 200 }),
    )

    await expect(countAccounts('priest')).resolves.toBe(7)
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/users\?roleName=ParishPriest&pageNumber=1&pageSize=1$/)
  })
})

describe('account mutations', () => {
  it('creates an account with POST /api/users and PascalCase roleName', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ ...userDto, roleName: 'ChoirMember', isPasswordChangeRequired: true }), { status: 200 }),
    )

    await expect(
      createAccount({ email: 'moi@giaoxu.org', fullName: 'An', gender: 'Male', role: 'member' }),
    ).resolves.toMatchObject({ role: 'member', isPasswordChangeRequired: true })
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/users$/)
    expect(fetchMock.mock.calls[0][1]?.method).toBe('POST')
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      email: 'moi@giaoxu.org',
      fullName: 'An',
      gender: 'Male',
      roleName: 'ChoirMember',
    })
  })

  it('updates an account with PUT /api/users/{id}', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(userDto), { status: 200 }))

    await expect(updateAccount('u1', { email: 'an@giaoxu.org', fullName: 'An', gender: 'Male' })).resolves.toMatchObject({
      id: 'u1',
      role: 'director',
    })
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/users\/u1$/)
    expect(fetchMock.mock.calls[0][1]?.method).toBe('PUT')
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      email: 'an@giaoxu.org',
      fullName: 'An',
      gender: 'Male',
    })
  })

  it('activates and deactivates an account with PATCH /api/users/{id}/activate|deactivate (204)', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))

    await expect(setAccountActive('u1', true)).resolves.toBeUndefined()
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/users\/u1\/activate$/)
    expect(fetchMock.mock.calls[0][1]?.method).toBe('PATCH')

    await expect(setAccountActive('u1', false)).resolves.toBeUndefined()
    expect(fetchMock.mock.calls[1][0]).toMatch(/\/api\/users\/u1\/deactivate$/)
    expect(fetchMock.mock.calls[1][1]?.method).toBe('PATCH')
  })

  it('changes role with PUT /api/users/{id}/role and PascalCase roleName', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ ...userDto, roleName: 'Admin' }), { status: 200 }))

    await expect(changeAccountRole('u1', 'admin')).resolves.toMatchObject({ role: 'admin' })
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/users\/u1\/role$/)
    expect(fetchMock.mock.calls[0][1]?.method).toBe('PUT')
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ roleName: 'Admin' })
  })
})
