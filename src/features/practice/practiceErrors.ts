import { errorMessage } from '@/lib/api/errors'

/** Refusals of the practice endpoints the Choir Director can act on (Harmonia-BE PracticeAssignmentService, PracticeSubmissionService). */
const messages: Record<string, string> = {
  PRACTICE_SUBMISSION_NOT_FOUND: 'Bản thu không còn tồn tại. Vui lòng tải lại trang.',
  PRACTICE_SUBMISSION_SUPERSEDED: 'Ca viên đã gửi bản thu mới hơn; hãy nghe bản mới nhất.',
  PRACTICE_SUBMISSION_ALREADY_REVIEWED: 'Bản thu vừa được nhận xét. Thông tin đã được tải lại.',
  PRACTICE_SUBMISSION_ALREADY_PASSED: 'Bản thu đã đạt yêu cầu nên không thể nhận xét lại.',
  PRACTICE_SUBMISSION_NOT_REVIEWED: 'Bản thu chưa có kết quả; hãy chọn Đạt yêu cầu hoặc Cần tập thêm trước khi nhận xét thêm.',
  PRACTICE_SUBMISSION_CONFLICT: 'Bản thu vừa thay đổi. Thông tin đã được tải lại.',
  // Automatic scoring (BE 5dc9d03).
  PRACTICE_AUDIO_UNREADABLE: 'Không đánh giá tự động được: bản thu không đọc được hoặc có quá ít âm thanh.',
  PRACTICE_REFERENCE_MISSING: 'Không đánh giá tự động được: bài tập chưa gắn bản mẫu MIDI hoặc MusicXML.',
  // BE bf904ac: the passage of an assignment is tied to one revision of its MusicXML score.
  PRACTICE_REFERENCE_CHANGED: 'Không đánh giá tự động được: bản nhạc của đoạn tập đã được thay bằng bản khác. Hãy nghe trực tiếp để nhận xét.',
  PRACTICE_PASSAGE_INVALID: 'Không đánh giá tự động được: đoạn tập không còn khớp với bản nhạc. Hãy nghe trực tiếp để nhận xét.',
  // BE efb7e02: an assignment of kind Other has nothing the scorer can measure.
  PRACTICE_SCORING_NOT_APPLICABLE: 'Bài tập loại “Khác” không đánh giá tự động. Hãy nghe và nhận xét như bình thường.',
  EXTERNAL_STORAGE_FAILED: 'Không tải được tệp âm thanh hoặc bản mẫu để đánh giá tự động. Vui lòng thử lại.',
  PRACTICE_DUE_DATE_IN_PAST: 'Hạn gửi bản thu phải sau thời điểm hiện tại.',
  // BE 47a05a9: an assignment for an event is due before the Mass starts.
  PRACTICE_DUE_DATE_AFTER_EVENT: 'Hạn gửi bản thu phải trước giờ cử hành của lễ đã chọn.',
  // Edit and withdrawal (B59, PracticeAssignmentService.DeleteAsync): a member's recording is never thrown away.
  PRACTICE_ASSIGNMENT_HAS_SUBMISSIONS: 'Bài tập đã có ca viên gửi bản thu nên không gỡ được.',
  PRACTICE_ASSIGNMENT_NOT_FOUND: 'Bài tập không còn tồn tại. Danh sách đã được tải lại.',
  PRACTICE_TARGET_REQUIRED: 'Vui lòng chọn ít nhất một kỹ năng hoặc một ca viên.',
  // BE a3b6b30: the chosen skills and members match no active member of the choir.
  PRACTICE_ASSIGNMENT_NO_RECIPIENTS: 'Không có ca viên nào đang sinh hoạt khớp với kỹ năng hoặc ca viên đã chọn.',
  CHOIR_NOT_FOUND: 'Ca đoàn đã chọn không còn do bạn phụ trách. Vui lòng tải lại trang.',
  CHOIR_INACTIVE: 'Ca đoàn đã chọn đang ngừng hoạt động.',
  CHOIR_NOT_SERVING_EVENT: 'Ca đoàn đã chọn không phục vụ lễ này.',
  LITURGICAL_EVENT_NOT_FOUND: 'Lễ đã chọn không còn tồn tại.',
  LITURGICAL_EVENT_CANCELLED: 'Lễ đã chọn đã bị hủy.',
  SONG_NOT_FOUND: 'Bài hát đã chọn không còn tồn tại.',
  SONG_INACTIVE: 'Bài hát đã chọn đã bị xoá khỏi kho.',
  MATERIAL_NOT_FOUND: 'Tài liệu đã chọn không còn tồn tại hoặc không thuộc bài hát.',
  SKILL_NOT_FOUND: 'Có kỹ năng đã chọn không còn tồn tại.',
  SKILL_INACTIVE: 'Có kỹ năng đã chọn đã ngừng dùng.',
  MEMBER_NOT_FOUND: 'Có ca viên đã chọn không còn trong danh sách hoặc không thuộc ca đoàn. Vui lòng chọn lại.',
  MEMBER_NOT_ACTIVE: 'Có ca viên đã chọn không còn sinh hoạt.',
}

export function practiceErrorMessage(error: Error, fallback: string): string {
  return errorMessage(error, messages, fallback)
}
