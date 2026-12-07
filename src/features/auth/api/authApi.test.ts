import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getSession, isPasswordChangeCompleted, setSession, type Session } from '@/lib/auth/session'
import { changePassword, requestPasswordReset, resetPassword, signIn, signInWithGoogle, signOut } from './authApi'

const session: Session = {
  accessToken: 'access-1',
  accessTokenExpiresAt: '2026-10-03T10:00:00Z',
  refreshToken: 'refresh-1',
  user: { id: 'u1', email: 'an@giaoxu.org', roleName: 'ParishPriest' },
}

const fetchMock = vi.fn<typeof fetch>()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  localStorage.clear()
})

afterEach(() => {
  vi.unstubAllGlobals()
  fetchMock.mockReset()
})

describe('signInWithGoogle', () => {
  it('sends the Google ID token from the web and keeps the session', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ ...session, user: { ...session.user, isPasswordChangeRequired: true } }), { status: 200 }))

    await expect(signInWithGoogle('google-id-token')).resolves.toEqual({ role: 'priest', mustChangePassword: true })
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/auth\/google$/)
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ idToken: 'google-id-token', platform: 'Web' })
    expect(getSession()?.accessToken).toBe('access-1')
  })
})

describe('signIn', () => {
  it('signs in from the web, keeps the session and maps the role', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(session), { status: 200 }))

    await expect(signIn({ email: 'an@giaoxu.org', password: 'Secret123' })).resolves.toEqual({ role: 'priest', mustChangePassword: false })
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/auth\/login$/)
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      email: 'an@giaoxu.org',
      password: 'Secret123',
      platform: 'Web',
    })
    expect(getSession()).toEqual(session)
  })

  it('revokes and forgets the session of a Choir Member, who has no web workspace', async () => {
    const memberSession: Session = { ...session, user: { ...session.user, roleName: 'ChoirMember' } }
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify(memberSession), { status: 200 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))

    await expect(signIn({ email: 'an@giaoxu.org', password: 'Secret123' })).resolves.toEqual({ role: 'member', mustChangePassword: false })
    expect(fetchMock.mock.calls[1][0]).toMatch(/\/api\/auth\/logout$/)
    expect(fetchMock.mock.calls[1][1]?.body).toBe(JSON.stringify({ refreshToken: 'refresh-1' }))
    expect(getSession()).toBeUndefined()
  })

  it('keeps the session another tab holds when a Choir Member signs in on the same browser', async () => {
    const directorSession: Session = { ...session, accessToken: 'director-access', refreshToken: 'director-refresh' }
    setSession(directorSession)
    const memberSession: Session = { ...session, user: { ...session.user, roleName: 'ChoirMember' } }
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify(memberSession), { status: 200 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))

    await signIn({ email: 'an@giaoxu.org', password: 'Secret123' })
    expect(new Headers(fetchMock.mock.calls[1][1]?.headers).get('Authorization')).toBe(`Bearer ${memberSession.accessToken}`)
    expect(getSession()).toEqual(directorSession)
  })
})

describe('password reset', () => {
  it('asks for a web reset link', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }))

    await requestPasswordReset({ email: 'an@giaoxu.org' })
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/auth\/forgot-password$/)
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ email: 'an@giaoxu.org', platform: 'Web' })
  })

  it('sets the new password and forgets the session the backend just ended', async () => {
    setSession(session)
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }))

    await resetPassword({ token: 'link-token', newPassword: 'Matkhau123' })
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/auth\/reset-password$/)
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ token: 'link-token', newPassword: 'Matkhau123' })
    expect(getSession()).toBeUndefined()
  })
})

describe('signOut', () => {
  it('revokes the refresh token and forgets the session', async () => {
    setSession(session)
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }))

    await signOut()
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/auth\/logout$/)
    expect(fetchMock.mock.calls[0][1]?.body).toBe(JSON.stringify({ refreshToken: 'refresh-1' }))
    expect(getSession()).toBeUndefined()
  })

  it('revokes the rotated refresh token when the access token had expired', async () => {
    setSession(session)
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({ code: 'AUTH_TOKEN_EXPIRED' }), { status: 401 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ...session, accessToken: 'access-2', refreshToken: 'refresh-2' }), { status: 200 }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }))

    await signOut()
    expect(fetchMock.mock.calls[1][0]).toMatch(/\/api\/auth\/refresh$/)
    expect(fetchMock.mock.calls[2][1]?.body).toBe(JSON.stringify({ refreshToken: 'refresh-2' }))
    expect(getSession()).toBeUndefined()
  })

  it('forgets the session even when the server cannot be reached', async () => {
    setSession(session)
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))

    await expect(signOut()).resolves.toEqual({ revoked: false })
    expect(getSession()).toBeUndefined()
  })

  it('revokes every device with POST /api/auth/logout-all when everywhere is true', async () => {
    setSession(session)
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }))

    await signOut(true)
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/auth\/logout-all$/)
    expect(fetchMock.mock.calls[0][1]?.method).toBe('POST')
    expect(fetchMock.mock.calls[0][1]?.body).toBeUndefined()
    expect(getSession()).toBeUndefined()
  })
})

describe('changePassword', () => {
  it('posts current and new password and clears the session with passwordChanged flag', async () => {
    setSession(session)
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }))

    await changePassword({ currentPassword: 'OldPass123', newPassword: 'NewPass123' })
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/auth\/change-password$/)
    expect(fetchMock.mock.calls[0][1]?.method).toBe('POST')
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      currentPassword: 'OldPass123',
      newPassword: 'NewPass123',
    })
    expect(getSession()).toBeUndefined()
    expect(isPasswordChangeCompleted()).toBe(true)
  })
})
