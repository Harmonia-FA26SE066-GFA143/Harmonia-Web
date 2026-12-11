import type { AdminReportKind, DirectorReportKind, PriestReportKind } from './types'

export interface ReportDefinition {
  label: string
  description: string
  emptyTitle: string
}

/**
 * Wording of each report page. The table columns and their titles come from the backend (`GET /api/reports/columns`,
 * the same as the exported file); every value is the backend's own count.
 */
export const reportDefinitions: Record<AdminReportKind, ReportDefinition> = {
  serviceHistory: {
    label: 'Lịch sử phục vụ',
    description: 'Các lễ đã diễn ra và kết quả chuẩn bị của ca đoàn cho từng lễ.',
    emptyTitle: 'Chưa có lịch sử phục vụ',
  },
  songUsage: {
    label: 'Sử dụng bài hát',
    description: 'Số Thánh lễ đã diễn ra có bài hát nằm trong danh sách bài hát đã duyệt.',
    emptyTitle: 'Chưa có dữ liệu sử dụng bài hát',
  },
  userActivity: {
    label: 'Hoạt động người dùng',
    description: 'Lần đăng nhập gần nhất và số lần đổi mật khẩu, cập nhật tài khoản của từng người dùng trong kỳ đang xem.',
    emptyTitle: 'Chưa có dữ liệu hoạt động',
  },
  rehearsalAttendance: {
    label: 'Điểm danh',
    description: 'Kết quả điểm danh của từng ca viên đang sinh hoạt qua các buổi tập trong kỳ đang xem.',
    emptyTitle: 'Chưa có dữ liệu điểm danh',
  },
  participation: {
    label: 'Xác nhận tham gia',
    description: 'Phản hồi của từng ca viên đang sinh hoạt trước các lời mời phục vụ lễ.',
    emptyTitle: 'Chưa có dữ liệu xác nhận tham gia',
  },
  assignmentCompletion: {
    label: 'Hoàn thành bài tập',
    description: 'Kết quả bài tập đến hạn trong kỳ đang xem của từng ca viên, tính theo bản thu mới nhất.',
    emptyTitle: 'Chưa có dữ liệu bài tập',
  },
}

/** Date and time columns, shown in the numeric font like the counts. */
export const dateColumnKeys = new Set(['eventDate', 'time', 'lastUsedDate', 'lastLoginAt'])

export const priestReportKinds: PriestReportKind[] = ['serviceHistory', 'songUsage']

/** The four FE-52 reports first; the Admin may also read and export the Priest's two (ReportsController). */
export const adminReportKinds: AdminReportKind[] = [
  'userActivity',
  'rehearsalAttendance',
  'participation',
  'assignmentCompletion',
  'serviceHistory',
  'songUsage',
]

/** The three per-member reports the Choir Director reads and exports (ReportsController, BE 446f429). */
export const directorReportKinds: DirectorReportKind[] = ['rehearsalAttendance', 'participation', 'assignmentCompletion']
