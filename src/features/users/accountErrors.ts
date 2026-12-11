import { ApiError, errorMessage } from '@/lib/api/errors'

/** `/api/users` refusals the Admin can act on (Harmonia-BE UserService, ErrorStatusMap: 404 / 409). */
const messages: Record<string, string> = {
  USER_NOT_FOUND: 'Tài khoản không còn tồn tại. Vui lòng tải lại trang.',
  USER_CANNOT_MODIFY_SELF: 'Bạn không thể đổi vai trò hoặc ngừng hoạt động tài khoản của chính mình.',
  USER_LAST_ADMIN: 'Hệ thống cần ít nhất một Quản trị viên đang hoạt động.',
  // UserService.DeactivateAsync / ChangeRoleAsync: a Choir Director who still directs a choir keeps the account as it is.
  USER_STILL_DIRECTING: 'Ca trưởng này còn phụ trách ca đoàn. Vui lòng giao ca đoàn cho Ca trưởng khác ở trang Ca đoàn trước.',
  USER_ALREADY_ACTIVE: 'Tài khoản đã đang hoạt động.',
  USER_ALREADY_INACTIVE: 'Tài khoản đã ngừng hoạt động.',
  // UserService.CreateAsync with a wished choir (UserService.cs:62-68): the choir chosen is gone or switched off.
  CHOIR_NOT_FOUND: 'Ca đoàn mong muốn không còn tồn tại. Vui lòng chọn ca đoàn khác.',
  CHOIR_INACTIVE: 'Ca đoàn mong muốn đã ngừng hoạt động. Vui lòng chọn ca đoàn khác.',
}

/** 409 USER_EMAIL_ALREADY_EXISTS on create and update; shown under the email field. */
export const isDuplicateEmail = (error: Error) => error instanceof ApiError && error.code === 'USER_EMAIL_ALREADY_EXISTS'

export const duplicateEmailMessage = 'Email này đã được dùng cho tài khoản khác.'

export function accountErrorMessage(error: Error, fallback: string): string {
  return errorMessage(error, messages, fallback)
}
