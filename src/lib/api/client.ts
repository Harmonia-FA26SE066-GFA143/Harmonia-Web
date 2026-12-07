import { env } from '@/config/env'
import { clearSession, getSession, setSession, type Session } from '@/lib/auth/session'
import { parseUtc } from './dates'
import { ApiError } from './errors'

/** `null` when the backend answers 404 (a record the page shows as not found); any other error is passed on. */
export const orNullOn404 = <T>(request: Promise<T>): Promise<T | null> =>
  request.catch((error: unknown) => {
    if (error instanceof ApiError && error.status === 404) return null
    throw error
  })

/**
 * Thin fetch wrapper. Feature `api/` modules call this; UI components never call fetch directly.
 * Sends the stored access token and, when the backend reports it expired, refreshes the session once and
 * retries (Harmonia-BE JwtAuthenticationExtensions: 401 AUTH_TOKEN_EXPIRED → POST /api/auth/refresh).
 * Pass `init` as a function when the request itself carries session data: it is rebuilt for the retry, after
 * the refresh token has rotated.
 */
export async function apiRequest<T>(path: string, init: RequestInit | (() => RequestInit) = {}): Promise<T> {
  return (await request(path, init, false)) as T
}

/**
 * A request authorized with a token that is not the stored session's (a session that is never stored, e.g. a Choir
 * Member's on the web). No refresh and no sign-out: those belong to the stored session.
 */
export async function apiRequestAs<T>(accessToken: string, path: string, init: RequestInit = {}): Promise<T> {
  const { response, body } = await send(path, { ...init, headers: { ...init.headers, Authorization: `Bearer ${accessToken}` } })
  if (!response.ok) throw new ApiError(response.status, body)
  return body as T
}

/** A file answer, e.g. a report export: the same session handling as apiRequest, the body kept as a Blob. */
export async function apiDownload(path: string): Promise<Blob> {
  return (await request(path, {}, true)) as Blob
}

async function request(path: string, init: RequestInit | (() => RequestInit), asBlob: boolean): Promise<unknown> {
  const build = typeof init === 'function' ? init : () => init
  let { response, body } = await send(path, build(), asBlob)

  if (response.status === 401) {
    let code = new ApiError(401, body).code
    if (code === 'AUTH_TOKEN_EXPIRED' && (await refreshSessionOnce())) {
      ;({ response, body } = await send(path, build(), asBlob))
      // The retry can still be refused (the account was deactivated, or another tab rotated the token meanwhile).
      code = response.status === 401 ? new ApiError(401, body).code : undefined
    }
    // The refresh was rejected, or there is no valid token at all: start over at sign-in.
    if (code === 'AUTH_TOKEN_EXPIRED' || code === 'AUTH_TOKEN_INVALID') endSession()
  }

  if (response.status === 403 && new ApiError(403, body).code === 'AUTH_PASSWORD_CHANGE_REQUIRED') {
    // The first password must be replaced before anything else works (Harmonia-BE PasswordChangeRequiredFilter).
    // RoleGuard sends such a user there already; this covers sessions stored before the flag existed.
    location.assign('/change-password')
  }

  if (!response.ok) throw new ApiError(response.status, body)
  return body
}

async function send(path: string, init: RequestInit, asBlob = false) {
  const accessToken = getSession()?.accessToken
  const response = await fetch(`${env.apiBaseUrl}${path}`, {
    ...init,
    headers: {
      // FormData needs the browser to set multipart/form-data with its boundary.
      ...(!(init.body instanceof FormData) && { 'Content-Type': 'application/json' }),
      ...(accessToken && { Authorization: `Bearer ${accessToken}` }),
      ...init.headers,
    },
  })
  // A failed download still answers with the JSON error body.
  return { response, body: asBlob && response.ok ? await response.blob() : await readBody(response) }
}

async function readBody(response: Response) {
  const text = await response.text()
  return text ? safeJson(text) : undefined
}

/**
 * The access token for a connection that does not go through `apiRequest` (the SignalR hub): refreshed first when
 * it has expired, so a reconnect after the token's lifetime still signs in. Empty without a session; a refresh that
 * cannot reach the server hands out the old token and the connection retries on its own schedule. A refresh the
 * backend rejects ends the session like any other request would.
 */
export async function freshAccessToken(): Promise<string> {
  const session = getSession()
  if (session && parseUtc(session.accessTokenExpiresAt).getTime() <= Date.now()) await renewRefusedToken()
  return getSession()?.accessToken ?? ''
}

/**
 * For a connection the backend refused with 401 although the token looked valid (revoked, signing key rotated, a
 * browser clock behind the server): refreshes, and ends the session when the refresh is rejected. An unreachable
 * server keeps the session.
 */
export async function renewRefusedToken(): Promise<void> {
  const rejected = await refreshSessionOnce().then(
    (ok) => !ok,
    () => false,
  )
  if (rejected) endSession()
}

/** Clears the session and opens sign-in; the full reload also drops cached data of the previous session. */
function endSession() {
  clearSession()
  // `next` brings the user back to this page after signing in again (LoginPage checks it belongs to their role).
  location.assign(`/login?reason=session-ended&next=${encodeURIComponent(location.pathname + location.search)}`)
}

let refreshing: Promise<boolean> | undefined

/** Requests that expire together share one refresh: the token rotates, so a second call would be rejected. */
function refreshSessionOnce(): Promise<boolean> {
  refreshing ??= refreshSession().finally(() => {
    refreshing = undefined
  })
  return refreshing
}

/**
 * Refresh answers that end the session (Harmonia-BE ErrorStatusMap): 400 VALIDATION_FAILED,
 * 401 AUTH_REFRESH_TOKEN_NOT_FOUND / _REVOKED / _EXPIRED, 403 AUTH_ACCOUNT_INACTIVE.
 */
const sessionEndingStatuses = new Set([400, 401, 403])

/**
 * True when a usable session is stored afterwards. Resolves false only when the backend rejects the refresh
 * token; a server or network failure rejects instead, so the user keeps the session and sees an error.
 */
async function refreshSession(): Promise<boolean> {
  const refreshToken = getSession()?.refreshToken
  if (!refreshToken) return false
  // Plain fetch: going through apiRequest could recurse into another refresh.
  const response = await fetch(`${env.apiBaseUrl}/api/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken }),
  })
  if (response.ok) {
    setSession((await response.json()) as Session)
    return true
  }
  if (!sessionEndingStatuses.has(response.status)) throw new ApiError(response.status, await readBody(response))
  // Another tab may have refreshed first: rotation revoked the token sent here, but its new session is stored.
  // ponytail: if this answer arrives before the other tab stores its session, the user is still signed out;
  // serializing refreshes across tabs with navigator.locks would close that window.
  const current = getSession()?.refreshToken
  return current !== undefined && current !== refreshToken
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}
