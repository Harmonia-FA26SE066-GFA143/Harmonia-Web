/**
 * Canonical Vietnamese Terminology Glossary (R4.2, `02-ux-architecture.md` §6).
 * One concept has one authoritative term across navigation, headings, buttons, drawers, tables, filters, and copy.
 * Tone marks follow the spelling already used across `src/`: "Xoá" (not "Xóa") and "Hủy" (not "Huỷ").
 */

export const MATERIAL_LABELS = {
  sheetMusic: 'Bản nhạc',
  lyrics: 'Lời bài hát',
  sampleAudio: 'Âm thanh mẫu',
  rehearsalMaterial: 'Tài liệu tập luyện',
  interactiveScore: 'Bản nhạc tương tác',
} as const

export const PROGRAM_NOUN = 'Lễ'
export const PROGRAM_NAV_LABEL = 'Lịch lễ'
export const MASS_NOUN = 'Thánh lễ'

export const CHOIR_NAV_LABEL = 'Quản lý ca đoàn'
export const CHOIR_MEMBER_LABEL = 'ca viên'
export const CHOIR_SWITCHER_PREFIX = 'Ca đoàn:'
export const CHOIR_ALL_LABEL = 'Tất cả ca đoàn'

export const CREATE_REHEARSAL_LABEL = 'Thêm buổi tập'
export const PRACTICE_ROOM_TITLE = 'Phòng luyện tập'
export const PRACTICE_ROOM_ACTION = 'Vào phòng tập'
export const PRACTICE_AREA_LABEL = 'Luyện tập'
export const CREATE_ASSIGNMENT_LABEL = 'Giao bài tập'
export const PRACTICE_REVIEW_TAB_LABEL = 'Chờ nghe'
export const PRACTICE_ASSIGNMENTS_TAB_LABEL = 'Bài tập đã giao'
export const PRACTICE_READINESS_TAB_LABEL = 'Tiến độ chuẩn bị'
export const PRACTICE_WEAK_PASSAGES_TAB_LABEL = 'Đoạn hay sai'

export const ATTENDANCE_LATE_LABEL = 'Đi trễ'
export const VIEW_MEMBER_ACTION = 'Xem hồ sơ'
export const VIEW_MEMBER_DRAWER_TITLE = 'Hồ sơ ca viên'
export const EDIT_MEMBER_ACTION = 'Chỉnh sửa hồ sơ'

export const UNASSIGNED_VOICE_LABEL = 'Chưa phân bè'
export const MISSING_FIELD_LABEL = 'Chưa cập nhật'
export const MISSING_FILE_LABEL = 'Chưa có'
export const UNKNOWN_METRIC_LABEL = 'Chưa có dữ liệu'

export const FILTER_ALL_PREFIX = 'Tất cả'
export const FILTER_RESET_LABEL = 'Xoá bộ lọc'
export const LOADING_COUNT_LABEL = 'Đang tải…'
export const ACTIONS_COLUMN_TITLE = 'Thao tác'
export const CANCEL_LABEL = 'Hủy'
export const CLOSE_LABEL = 'Đóng'

/** Result-count status text (R2.5): the count once known, an error line if the query failed, otherwise "Đang tải…". */
export function resultCountLabel(resultCount: number | undefined, noun: string, error = false): string {
  if (resultCount !== undefined) return `${resultCount} ${noun}`
  return error ? 'Không thể tải số liệu' : LOADING_COUNT_LABEL
}

/** Builds canonical "Tất cả [danh mục]" placeholder text for filter selects. */
export function filterAllPlaceholder(categoryNoun: string): string {
  return `${FILTER_ALL_PREFIX} ${categoryNoun}`
}

/** Builds a warm Vietnamese range summary for Ant Design Pagination `showTotal`. */
export function paginationTotal(noun = 'mục'): (total: number, range: [number, number]) => string {
  return (total, [start, end]) => `${start}–${end} / ${total} ${noun}`
}
