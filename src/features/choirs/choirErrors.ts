import { errorMessage } from '@/lib/api/errors'

/** Refusals of `/api/choirs` and `/api/liturgical-events/{id}/choirs` (Harmonia-BE ChoirService). */
const messages: Record<string, string> = {
  CHOIR_NOT_FOUND: 'Ca đoàn không còn tồn tại. Danh sách đã được tải lại.',
  CHOIR_DIRECTOR_INVALID: 'Người được chọn không còn là Ca trưởng đang hoạt động. Vui lòng chọn lại.',
  CHOIR_LEAD_INVALID: 'Vui lòng chọn ca đoàn phụ trách trong số các ca đoàn phục vụ.',
  CHOIR_NAME_ALREADY_EXISTS: 'Đã có ca đoàn trùng tên. Vui lòng đặt tên khác.',
  CHOIR_MEMBER_INVALID: 'Có ca viên không còn sinh hoạt. Danh sách đã được tải lại.',
  MEMBER_ALREADY_IN_CHOIR: 'Có ca viên đã thuộc ca đoàn khác. Mỗi ca viên chỉ sinh hoạt trong một ca đoàn tại một thời điểm.',
  CHOIR_INACTIVE: 'Ca đoàn đã ngừng hoạt động nên không nhận thêm ca viên hay lễ.',
  CHOIR_MEMBERSHIP_NOT_FOUND: 'Ca viên đã không còn trong ca đoàn. Danh sách đã được tải lại.',
  LITURGICAL_EVENT_NOT_FOUND: 'Lễ không còn tồn tại.',
  LITURGICAL_EVENT_CANCELLED: 'Lễ đã bị hủy.',
  LITURGICAL_EVENT_ALREADY_PASSED: 'Lễ đã qua nên không thể thay đổi ca đoàn phục vụ.',
  LITURGICAL_EVENT_CHOIR_REQUIRED: 'Lễ cần ít nhất một ca đoàn phục vụ. Vui lòng chọn ca đoàn trước khi lưu.',
  CHOIR_CHANGE_REASON_REQUIRED: 'Vui lòng nhập lý do thay đổi.',
  CHOIR_NOT_SERVING_EVENT: 'Ca đoàn không còn phục vụ lễ này. Danh sách đã được tải lại.',
  CHOIR_JOIN_REQUEST_ALREADY_PENDING: 'Có ca viên đã gửi yêu cầu xin vào ca đoàn này. Hãy duyệt yêu cầu của họ thay vì gửi lời mời.',
}

/** The message of the error code, or of the first field error code (400 VALIDATION_FAILED), else `fallback`. */
export function choirErrorMessage(error: Error, fallback: string): string {
  return errorMessage(error, messages, fallback)
}
