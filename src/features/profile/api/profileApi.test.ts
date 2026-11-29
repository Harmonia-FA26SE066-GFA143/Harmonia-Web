import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { deleteMyAvatar, getMyProfile, updateMyAvatar, updateMyProfile } from './profileApi'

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
  phone: null,
  saintName: 'Giuse',
  gender: 'Male',
  avatarUrl: null,
  roleName: 'ChoirDirector',
  isActive: true,
  isPasswordChangeRequired: false,
}

describe('getMyProfile', () => {
  it('fetches GET /api/auth/me and maps nullable fields and role', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(userDto), { status: 200 }))

    await expect(getMyProfile()).resolves.toEqual({
      email: 'an@giaoxu.org',
      fullName: 'Nguyễn Văn An',
      phone: undefined,
      saintName: 'Giuse',
      gender: 'Male',
      avatarUrl: undefined,
      role: 'director',
    })
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/auth\/me$/)
    expect(fetchMock.mock.calls[0][1]?.method).toBeUndefined()
  })
})

describe('updateMyProfile', () => {
  it('sends PUT /api/auth/me with trimmed values and clears blank strings', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ ...userDto, fullName: '', phone: '0901234567', saintName: null }), { status: 200 }),
    )

    await expect(
      updateMyProfile({ fullName: '   ', phone: ' 0901234567 ', saintName: '', gender: 'Male' }),
    ).resolves.toEqual({
      email: 'an@giaoxu.org',
      fullName: '',
      phone: '0901234567',
      saintName: undefined,
      gender: 'Male',
      avatarUrl: undefined,
      role: 'director',
    })
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/auth\/me$/)
    expect(fetchMock.mock.calls[0][1]?.method).toBe('PUT')
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      phone: '0901234567',
      gender: 'Male',
    })
  })
})

describe('updateMyAvatar', () => {
  it('uploads the file via FormData PUT /api/auth/me/avatar', async () => {
    const file = new File(['img'], 'avatar.png', { type: 'image/png' })
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ ...userDto, avatarUrl: 'https://cdn.example/a.png' }), { status: 200 }),
    )

    await expect(updateMyAvatar(file)).resolves.toMatchObject({ avatarUrl: 'https://cdn.example/a.png' })
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/auth\/me\/avatar$/)
    expect(fetchMock.mock.calls[0][1]?.method).toBe('PUT')
    const form = fetchMock.mock.calls[0][1]?.body as FormData
    expect(form).toBeInstanceOf(FormData)
    expect(form.get('file')).toBe(file)
  })
})

describe('deleteMyAvatar', () => {
  it('sends DELETE /api/auth/me/avatar and handles 204', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }))

    await expect(deleteMyAvatar()).resolves.toBeUndefined()
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/auth\/me\/avatar$/)
    expect(fetchMock.mock.calls[0][1]?.method).toBe('DELETE')
  })
})
