/**
 * Error thrown for non-2xx API responses. Body format (Harmonia-BE `ErrorResponse`):
 * `{ code, message }`, plus `errors: { <field>: [<CODE>] }` for 400 VALIDATION_FAILED. A 403 from the
 * authorization layer and a routing 404 can have no body.
 * The UI shows feedback by `code` and never displays the backend `message`.
 */
export class ApiError extends Error {
  readonly status: number
  readonly body: unknown
  readonly code?: string
  readonly errors?: Record<string, string[]>

  constructor(status: number, body: unknown) {
    super(`Request failed with status ${status}`)
    this.name = 'ApiError'
    this.status = status
    this.body = body
    if (body && typeof body === 'object') {
      const { code, errors } = body as { code?: unknown; errors?: Record<string, string[]> }
      if (typeof code === 'string') this.code = code
      this.errors = errors
    }
  }
}

/** The feature's message for the error's backend `code`, or `fallback`. */
export function requestFailureMessage(error: Error, fallback: string): string {
  if (error instanceof TypeError || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return 'Không có kết nối mạng. Vui lòng kiểm tra kết nối rồi thử lại.'
  }
  if (error instanceof ApiError && error.status >= 500) {
    return 'Hệ thống đang tạm gián đoạn. Vui lòng thử lại sau ít phút.'
  }
  // Harmonia-BE ErrorStatusMap.cs:20,24 (48b3a5d): Forbidden → 403, RateLimitExceeded → 429. Features map their own
  // 403 codes first; this explains the rest instead of a bare "could not save".
  if (error instanceof ApiError && error.status === 403) {
    return 'Tài khoản hiện tại chưa được phân quyền cho thao tác này. Nếu cần hỗ trợ, vui lòng liên hệ Quản trị viên giáo xứ.'
  }
  if (error instanceof ApiError && error.status === 429) {
    return 'Thao tác được gửi liên tiếp quá nhanh. Vui lòng đợi một lát rồi thử lại.'
  }
  return fallback
}

/**
 * Every code a refusal carries: its own, then the field codes. A validator failure answers
 * `400 { code: "VALIDATION_FAILED", errors: { field: [codes] } }` (Harmonia-BE ValidationFilter), so the code that
 * says what is wrong is in `errors`, not at the top.
 */
export const errorCodes = (error: Error): string[] =>
  error instanceof ApiError ? [error.code, ...Object.values(error.errors ?? {}).flat()].filter((code): code is string => Boolean(code)) : []

/** The feature's message for a known backend code; otherwise a network/server-aware fallback. */
export const errorMessage = (error: Error, messages: Record<string, string>, fallback: string): string =>
  errorCodes(error)
    .map((code) => messages[code])
    .find(Boolean) ?? requestFailureMessage(error, fallback)
