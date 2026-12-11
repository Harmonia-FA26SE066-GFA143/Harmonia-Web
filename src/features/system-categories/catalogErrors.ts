import { ApiError, errorMessage } from '@/lib/api/errors'

const codeOf = (error: Error) => (error instanceof ApiError ? error.code : undefined)

/** 409 on POST / PUT /api/lookups/*: the name is taken, switched-off entries included (Harmonia-BE LookupService). */
const nameConflicts: Record<string, string> = {
  LOOKUP_NAME_DUPLICATE: 'Tên này đã có trong danh mục, kể cả mục đã ngừng dùng.',
  SKILL_NAME_DUPLICATE: 'Nhóm kỹ năng này đã có kỹ năng cùng tên, kể cả kỹ năng đã ngừng dùng.',
}

/** Shown under the name field, or `undefined` when the error is about something else. */
export const nameConflictMessage = (error: Error): string | undefined => nameConflicts[codeOf(error) ?? '']

/** Other refusals the Admin can act on (ErrorStatusMap: 400 / 404 / 409; LookupService.SaveSkillCategoryAsync, SaveSkillAsync). */
const messages: Record<string, string> = {
  LOOKUP_NOT_FOUND: 'Mục này không còn tồn tại. Vui lòng tải lại trang.',
  SKILL_NOT_FOUND: 'Kỹ năng này không còn tồn tại. Vui lòng tải lại trang.',
  SKILL_CATEGORY_NOT_FOUND: 'Nhóm kỹ năng đã chọn không còn tồn tại. Vui lòng tải lại trang.',
  // BE a395ce0: one active season per calendar season.
  LITURGICAL_SEASON_CALENDAR_KEY_DUPLICATE: 'Đã có một mùa phụng vụ đang dùng gắn với mùa này của lịch phụng vụ.',
  LITURGICAL_SEASON_CALENDAR_KEY_INVALID: 'Mùa của lịch phụng vụ không hợp lệ. Vui lòng chọn lại.',
  LITURGICAL_SEASON_DATE_OVERLAP: 'Khoảng ngày này trùng với một mùa phụng vụ khác đang dùng.',
  // A seeded skill category, a skill someone is assigned to at an upcoming event, or a season whose new dates leave out an upcoming event (LookupService.cs:121, 151, 370).
  LOOKUP_IN_USE:
    'Mục này đang được dùng ở lễ sắp tới nên chưa thể thay đổi hoặc ngừng dùng. Nhóm kỹ năng mặc định chỉ đổi được tên và mô tả; nếu kỹ năng đang có ca viên được phân công hoặc mùa phụng vụ có lễ nằm ngoài khoảng ngày mới, vui lòng cập nhật lễ trước.',
  LOOKUP_INACTIVE: 'Nhóm kỹ năng đã chọn đã ngừng dùng.',
  SKILL_IN_USE: 'Kỹ năng đang được bài hát dùng nên không chuyển được giữa nhóm Nhạc cụ và nhóm khác.',
  // Song themes (LookupService.SaveSongThemeAsync, BE d1ca63e).
  SONG_THEME_PARENT_INVALID:
    'Không đặt được dưới chủ đề cha này. Vui lòng không chọn chính chủ đề đang sửa hoặc chủ đề con của nó, và không đặt chủ đề đang dùng dưới chủ đề đã ngừng dùng.',
  SONG_THEME_HAS_ACTIVE_CHILDREN: 'Chủ đề này còn chủ đề con đang dùng. Vui lòng ngừng dùng các chủ đề con trước.',
  // People a liturgical slot needs (LookupService.UpdateLiturgicalSlotRequirementsAsync).
  SKILL_INACTIVE: 'Kỹ năng đã chọn đã ngừng dùng. Vui lòng chọn kỹ năng khác.',
  PERSONNEL_REQUIREMENT_DUPLICATE: 'Mỗi kỹ năng chỉ được thêm một lần.',
  // SaveLiturgicalSeasonRequestValidator: the end date is after the start date, not the same day.
  LITURGICAL_SEASON_DATE_INVALID: 'Ngày kết thúc mùa phụng vụ phải sau ngày bắt đầu.',
  PERSONNEL_REQUIRED_COUNT_INVALID: 'Số người cần từ 1 đến 50.',
}

export function catalogErrorMessage(error: Error, fallback: string): string {
  return errorMessage(error, messages, fallback)
}
