import { apiRequest, apiRequestAs } from '@/lib/api/client'
import { clearSession, getSession, setSession, type Session } from '@/lib/auth/session'
import { roleByApiName } from '@/shared/types/account'
import type {
  ChangePasswordValues,
  PasswordResetRequestValues,
  PasswordResetValues,
  SignInResult,
  SignInValues,
} from '../types'

export async function signIn(values: SignInValues): Promise<SignInResult> {
  return startSession(
    await apiRequest<Session>('/api/auth/login', { method: 'POST', body: JSON.stringify({ ...values, platform: 'Web' }) }),
  )
}

/**
 * Signs in with the ID token Google Identity Services returned. The backend creates no account: an email without one
 * answers AUTH_INVALID_CREDENTIALS, like a wrong password (AuthService.LoginWithGoogleAsync).
 */
export async function signInWithGoogle(idToken: string): Promise<SignInResult> {
  return startSession(
    await apiRequest<Session>('/api/auth/google', { method: 'POST', body: JSON.stringify({ idToken, platform: 'Web' }) }),
  )
}

async function startSession(session: Session): Promise<SignInResult> {
  // Choir Members use the mobile app and have no web workspace (RoleGuard): revoke the session they just got instead
  // of leaving a valid refresh token behind. It is never stored, so a session another tab holds in this browser stays.
  if (session.user.roleName === 'ChoirMember') await revokeUnstoredSession(session)
  else setSession(session)
  return {
    role: roleByApiName[session.user.roleName],
    mustChangePassword: Boolean(session.user.isPasswordChangeRequired),
  }
}

/**
 * Replaces the password of the signed-in user. The backend then revokes every session and clears
 * `isPasswordChangeRequired`, so the user signs in again with the new password.
 */
export async function changePassword(values: ChangePasswordValues): Promise<void> {
  await apiRequest<void>('/api/auth/change-password', { method: 'POST', body: JSON.stringify(values) })
  clearSession({ passwordChanged: true })
}

/** Always 204, whether or not the email has an account, so the screen cannot reveal which emails exist. */
export async function requestPasswordReset(values: PasswordResetRequestValues): Promise<void> {
  await apiRequest<void>('/api/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ ...values, platform: 'Web' }),
  })
}

/** Sets a new password with the token from the emailed link. The backend then signs out every device. */
export async function resetPassword(values: PasswordResetValues): Promise<void> {
  await apiRequest<void>('/api/auth/reset-password', { method: 'POST', body: JSON.stringify(values) })
  clearSession()
}

/**
 * Logs out a session that was never stored, with its own token (`apiRequest` would use the stored session's).
 * ponytail: a failed revoke leaves the member's refresh token valid until it expires, as in signOut.
 */
async function revokeUnstoredSession({ accessToken, refreshToken }: Session) {
  await apiRequestAs<void>(accessToken, '/api/auth/logout', { method: 'POST', body: JSON.stringify({ refreshToken }) }).catch(() => undefined)
}

/**
 * Revokes the refresh token on the server (`everywhere`: every refresh token of the account, POST
 * /api/auth/logout-all), then forgets the session on this device. The local session is cleared even when the server
 * call fails, so the user is never stuck signed in; the answer says whether the server revoke went through.
 */
export async function signOut(everywhere = false): Promise<{ revoked: boolean }> {
  let revoked = true
  try {
    if (everywhere) {
      await apiRequest<void>('/api/auth/logout-all', { method: 'POST' })
    } else if (getSession()?.refreshToken) {
      // Built per attempt: logout requires a valid access token, so an expired one is refreshed first and the
      // retry must revoke the rotated refresh token, not the one the refresh already revoked.
      await apiRequest<void>('/api/auth/logout', () => ({
        method: 'POST',
        body: JSON.stringify({ refreshToken: getSession()?.refreshToken }),
      }))
    }
  } catch {
    // A failed revoke leaves the refresh token valid on the server until it expires; the caller says so.
    revoked = false
  } finally {
    clearSession()
  }
  return { revoked }
}
