import { errorMessage } from '@/lib/api/errors'

/** Refusals of the practice endpoints the Choir Director can act on (Harmonia-BE PracticeAssignmentService, PracticeSubmissionService). */
const messages: Record<string, string> = {
  PRACTICE_SUBMISSION_NOT_FOUND: 'Bản thu không còn tồn tại. Vui lòng tải lại trang.',
  PRACTICE_SUBMISSION_SUPERSEDED: 'Ca viên đã nộp bản thu mới hơn; hãy chấm bản mới nhất.',
  PRACTICE_SUBMISSION_ALREADY_REVIEWED: 'Bản thu vừa được chấm. Thông tin đã được tải lại.',
  PRACTICE_SUBMISSION_ALREADY_PASSED: 'Bài đã đạt, không chấm lại được.',
  PRACTICE_SUBMISSION_NOT_REVIEWED: 'Bản thu chưa được chấm; hãy chấm trước khi nhận xét thêm.',
  PRACTICE_SUBMISSION_CONFLICT: 'Bản thu vừa thay đổi. Thông tin đã được tải lại.',
  // Automatic scoring (BE 5dc9d03).
  PRACTICE_AUDIO_UNREADABLE: 'Không chấm tự động được: bản thu không đọc được hoặc có quá ít tiếng hát.',
  PRACTICE_REFERENCE_MISSING: 'Không chấm tự động được: bài tập chưa gắn bản mẫu MIDI.',
  EXTERNAL_STORAGE_FAILED: 'Không tải được tệp âm thanh hoặc bản mẫu để chấm tự động. Vui lòng thử lại.',
  PRACTICE_DUE_DATE_IN_PAST: 'Hạn nộp phải sau thời điểm hiện tại.',
  // BE 47a05a9: an assignment for an event is due before the Mass starts.
  PRACTICE_DUE_DATE_AFTER_EVENT: 'Hạn nộp phải trước giờ cử hành của chương trình phụng vụ đã chọn.',
  // Edit and withdrawal (B59, PracticeAssignmentService.DeleteAsync): a member's recording is never thrown away.
  PRACTICE_ASSIGNMENT_HAS_SUBMISSIONS: 'Bài tập đã có ca viên nộp bài nên không thu hồi được.',
  PRACTICE_ASSIGNMENT_NOT_FOUND: 'Bài tập không còn tồn tại. Danh sách đã được tải lại.',
  PRACTICE_TARGET_REQUIRED: 'Chọn ít nhất một kỹ năng hoặc một ca viên.',
  // BE a3b6b30: the chosen skills and members match no active member of the choir.
  PRACTICE_ASSIGNMENT_NO_RECIPIENTS: 'Không có ca viên nào đang sinh hoạt khớp với kỹ năng hoặc ca viên đã chọn.',
  CHOIR_NOT_FOUND: 'Ca đoàn đã chọn không còn do bạn phụ trách. Vui lòng tải lại trang.',
  CHOIR_INACTIVE: 'Ca đoàn đã chọn đang ngừng hoạt động.',
  CHOIR_NOT_SERVING_EVENT: 'Ca đoàn đã chọn không phục vụ chương trình này.',
  LITURGICAL_EVENT_NOT_FOUND: 'Chương trình đã chọn không còn tồn tại.',
  LITURGICAL_EVENT_CANCELLED: 'Chương trình đã chọn đã bị hủy.',
  SONG_NOT_FOUND: 'Bài hát đã chọn không còn tồn tại.',
  SONG_INACTIVE: 'Bài hát đã chọn đã bị xoá khỏi kho.',
  MATERIAL_NOT_FOUND: 'Tài liệu đã chọn không còn tồn tại hoặc không thuộc bài hát.',
  SKILL_NOT_FOUND: 'Có kỹ năng đã chọn không còn tồn tại.',
  SKILL_INACTIVE: 'Có kỹ năng đã chọn đã ngừng dùng.',
  MEMBER_NOT_FOUND: 'Có ca viên đã chọn không còn tồn tại hoặc không thuộc ca đoàn.',
  MEMBER_NOT_ACTIVE: 'Có ca viên đã chọn không còn sinh hoạt.',
}

export function practiceErrorMessage(error: Error, fallback: string): string {
  return errorMessage(error, messages, fallback)
}
