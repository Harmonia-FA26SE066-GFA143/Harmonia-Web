import { ApiError, errorMessage } from '@/lib/api/errors'

/**
 * The declaration is gone or another Choir Director decided it first (Harmonia-BE MemberSkillService, ErrorStatusMap:
 * 404 / 409). The list is reloaded, so the message says so.
 */
const staleMessages: Record<string, string> = {
  MEMBER_SKILL_NOT_FOUND: 'Khai báo này không còn tồn tại. Danh sách đã được tải lại.',
  MEMBER_SKILL_ALREADY_REVIEWED: 'Khai báo này đã được Ca trưởng khác xử lý. Danh sách đã được tải lại.',
  // BE 886a94d (B82): the member replaced the evidence while it was being reviewed.
  CONFLICT: 'Ca viên vừa thay minh chứng. Danh sách đã được tải lại, vui lòng xem minh chứng mới trước khi duyệt.',
}

export const isStaleReview = (error: Error) =>
  error instanceof ApiError && error.code !== undefined && error.code in staleMessages

export function reviewErrorMessage(error: Error, fallback: string): string {
  return errorMessage(error, staleMessages, fallback)
}
