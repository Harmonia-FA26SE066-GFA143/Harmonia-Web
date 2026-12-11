import { errorMessage } from '@/lib/api/errors'

/** Refusals of GET /api/reports/* (Harmonia-BE SearchReportsRequestValidator, ReportExportService). */
const messages: Record<string, string> = {
  REPORT_NO_DATA: 'Không có dữ liệu nào để xuất theo phạm vi đã chọn.',
  REPORT_DATE_RANGE_INVALID: 'Khoảng thời gian chưa hợp lệ. Vui lòng kiểm tra lại ngày bắt đầu và ngày kết thúc.',
  REPORT_DATE_RANGE_TOO_LARGE: 'Khoảng thời gian quá dài. Vui lòng chọn khoảng ngắn hơn.',
  REPORT_TYPE_NOT_SUPPORTED: 'Loại báo cáo này không xuất được.',
  // A Choir Director's `choirId` of another choir (404 since BE 48b3a5d; export used to answer 500).
  CHOIR_NOT_FOUND: 'Ca đoàn đã chọn không còn do bạn phụ trách. Vui lòng tải lại trang.',
}

export function reportErrorMessage(error: Error, fallback: string): string {
  return errorMessage(error, messages, fallback)
}
