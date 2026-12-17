import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { env } from '@/config/env'
import { ApiError } from '@/lib/api/errors'
import { renderPage } from '@/test/renderPage'
import * as authApi from '../api/authApi'
import { LoginPage } from './LoginPage'

function submitCredentials() {
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'an@giaoxu.org' } })
  fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value: 'bi-mat' } })
  fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }))
}

afterEach(() => {
  vi.restoreAllMocks()
  delete window.google
  Object.assign(env, { googleClientId: '' })
})

/** Google Identity Services stand-in: keeps the callback and draws a plain button. */
function fakeGoogle() {
  let callback: (response: { credential?: string }) => void = () => {}
  const initialize = vi.fn((config: { client_id: string; callback: typeof callback }) => {
    callback = config.callback
  })
  const renderButton = vi.fn((parent: HTMLElement) => {
    parent.innerHTML = '<button type="button">Đăng nhập bằng Google</button>'
  })
  window.google = { accounts: { id: { initialize, renderButton } } }
  return { initialize, renderButton, signInAs: (credential: string) => act(() => callback({ credential })) }
}

describe('LoginPage', () => {
  it('returns to the page in ?next= when it belongs to the signed-in role', async () => {
    vi.spyOn(authApi, 'signIn').mockResolvedValue({ role: 'director', mustChangePassword: false })
    renderPage(<LoginPage />, '/login', '/login?reason=session-ended&next=%2Fdirector%2Frehearsals%3Fweek%3D2')

    submitCredentials()
    expect(await screen.findByTestId('location')).toHaveTextContent('/director/rehearsals')
  })

  it('ignores a ?next= outside the role workspace', async () => {
    vi.spyOn(authApi, 'signIn').mockResolvedValue({ role: 'director', mustChangePassword: false })
    renderPage(<LoginPage />, '/login', '/login?next=%2Fadmin%2Faccounts')

    submitCredentials()
    expect(await screen.findByTestId('location')).toHaveTextContent(/^\/director$/)
  })

  it('opens the workspace of the signed-in role', async () => {
    vi.spyOn(authApi, 'signIn').mockResolvedValue({ role: 'director', mustChangePassword: false })
    renderPage(<LoginPage />, '/login')

    submitCredentials()
    expect(await screen.findByTestId('location')).toHaveTextContent('/director')
  })

  it('sends an account with the emailed first password to change it', async () => {
    vi.spyOn(authApi, 'signIn').mockResolvedValue({ role: 'director', mustChangePassword: true })
    renderPage(<LoginPage />, '/login')

    submitCredentials()
    expect(await screen.findByTestId('location')).toHaveTextContent('/change-password')
  })

  it('points a Choir Member to the mobile app', async () => {
    vi.spyOn(authApi, 'signIn').mockResolvedValue({ role: 'member', mustChangePassword: false })
    renderPage(<LoginPage />, '/login')

    submitCredentials()
    expect(await screen.findByText('Tài khoản Ca viên sử dụng ứng dụng di động Harmonia')).toBeInTheDocument()
  })

  it.each([
    [new ApiError(401, { code: 'AUTH_INVALID_CREDENTIALS' }), 'Email hoặc mật khẩu chưa chính xác'],
    [new ApiError(403, { code: 'AUTH_ACCOUNT_INACTIVE' }), 'Tài khoản hiện đang ngừng hoạt động'],
    // BE 14dabd3: more than 10 attempts a minute from one address.
    [new ApiError(429, { code: 'RATE_LIMIT_EXCEEDED' }), 'Tạm thời giới hạn đăng nhập'],
    [new ApiError(500, { code: 'INTERNAL_ERROR' }), 'Không thể đăng nhập lúc này'],
    [new TypeError('Failed to fetch'), 'Không thể đăng nhập lúc này'],
  ])('explains %s', async (error, text) => {
    vi.spyOn(authApi, 'signIn').mockRejectedValue(error)
    renderPage(<LoginPage />, '/login')

    submitCredentials()
    expect(await screen.findByText(text)).toBeInTheDocument()
  })

  it('covers the form with the rose while signing in, then names the workspace it opens', async () => {
    let answer!: (result: { role: 'director'; mustChangePassword: boolean }) => void
    vi.spyOn(authApi, 'signIn').mockReturnValue(new Promise((resolve) => (answer = resolve)))
    renderPage(<LoginPage />, '/login')

    submitCredentials()
    expect(await screen.findByText('Đang xác thực tài khoản…')).toBeInTheDocument()
    // Inert under the rose: the form is out of reach, so it cannot be sent twice.
    expect(screen.getByRole('button', { name: 'Đăng nhập' }).closest('[inert]')).toHaveAttribute('aria-busy', 'true')

    act(() => answer({ role: 'director', mustChangePassword: false }))
    expect(await screen.findByTestId('location')).toHaveTextContent('/director')
  })

  it('lifts the rose on a refusal and moves the focus to the message', async () => {
    vi.spyOn(authApi, 'signIn').mockRejectedValue(new ApiError(401, { code: 'AUTH_INVALID_CREDENTIALS' }))
    renderPage(<LoginPage />, '/login')

    submitCredentials()
    const message = await screen.findByText('Email hoặc mật khẩu chưa chính xác')
    expect(screen.queryByText('Đang xác thực tài khoản…')).toBeNull()
    await waitFor(() => expect(message.closest('[tabindex="-1"]')).toHaveFocus())
  })

  it('hides the Google button while no client id is configured', () => {
    renderPage(<LoginPage />, '/login')

    expect(screen.queryByText('hoặc')).toBeNull()
  })

  it('signs in with the Google token and opens the workspace', async () => {
    Object.assign(env, { googleClientId: 'web-client-id' })
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 360 } as DOMRect)
    const google = fakeGoogle()
    const signIn = vi.spyOn(authApi, 'signInWithGoogle').mockResolvedValue({ role: 'admin', mustChangePassword: false })
    renderPage(<LoginPage />, '/login')

    expect(await screen.findByRole('button', { name: 'Đăng nhập bằng Google' })).toBeInTheDocument()
    expect(google.initialize).toHaveBeenCalledWith(expect.objectContaining({ client_id: 'web-client-id' }))
    expect(google.renderButton).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ width: 360 }))
    google.signInAs('google-id-token')

    await waitFor(() => expect(signIn).toHaveBeenCalledWith('google-id-token', expect.anything()))
    expect(await screen.findByTestId('location')).toHaveTextContent('/admin')
  })

  it('explains a Google account that has no Harmonia account', async () => {
    Object.assign(env, { googleClientId: 'web-client-id' })
    const google = fakeGoogle()
    vi.spyOn(authApi, 'signInWithGoogle').mockRejectedValue(new ApiError(401, { code: 'AUTH_INVALID_CREDENTIALS' }))
    renderPage(<LoginPage />, '/login')

    await screen.findByRole('button', { name: 'Đăng nhập bằng Google' })
    google.signInAs('google-id-token')

    expect(await screen.findByText('Tài khoản Google này chưa được cấp quyền vào Harmonia')).toBeInTheDocument()
  })

  it('redraws the Google button once per width change, capped at 400 and left out under 200', async () => {
    Object.assign(env, { googleClientId: 'web-client-id' })
    let width = 360
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => ({ width }) as DOMRect)
    let resize = () => {}
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          resize = callback
        }
        observe() {}
        disconnect() {}
      },
    )
    const google = fakeGoogle()
    renderPage(<LoginPage />, '/login')

    expect(await screen.findByRole('button', { name: 'Đăng nhập bằng Google' })).toBeInTheDocument()
    expect(google.renderButton).toHaveBeenLastCalledWith(expect.anything(), expect.objectContaining({ width: 360 }))

    width = 414
    act(() => resize())
    expect(google.renderButton).toHaveBeenLastCalledWith(expect.anything(), expect.objectContaining({ width: 400 }))
    act(() => resize())
    expect(google.renderButton).toHaveBeenCalledTimes(2)
    expect(screen.getAllByRole('button', { name: 'Đăng nhập bằng Google' })).toHaveLength(1)

    width = 180
    act(() => resize())
    expect(google.renderButton).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole('button', { name: 'Đăng nhập bằng Google' })).toBeNull()
    vi.unstubAllGlobals()
  })

  it('keeps GSI initialized once across remounts and delivers credentials to the latest page', async () => {
    Object.assign(env, { googleClientId: 'web-client-id' })
    const google = fakeGoogle()
    const signIn = vi.spyOn(authApi, 'signInWithGoogle').mockResolvedValue({ role: 'director', mustChangePassword: false })

    const first = renderPage(<LoginPage />, '/login')
    expect(await screen.findByRole('button', { name: 'Đăng nhập bằng Google' })).toBeInTheDocument()
    expect(google.initialize).toHaveBeenCalledTimes(1)
    first.unmount()

    renderPage(<LoginPage />, '/login')
    expect(await screen.findByRole('button', { name: 'Đăng nhập bằng Google' })).toBeInTheDocument()
    expect(google.initialize).toHaveBeenCalledTimes(1)
    expect(google.renderButton).toHaveBeenCalledTimes(2)

    google.signInAs('remount-token')
    await waitFor(() => expect(signIn).toHaveBeenCalledWith('remount-token', expect.anything()))
    expect(await screen.findByTestId('location')).toHaveTextContent('/director')
  })
})
