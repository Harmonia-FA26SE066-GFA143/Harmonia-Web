import { errorMessage } from '@/lib/api/errors'

/**
 * `/api/liturgical-events` refusals (Harmonia-BE LiturgicalEventService, LookupService.CheckEventCatalogsAsync). Since BE
 * 2100688 publishing checks the event again, so a catalog switched off after the last save also stops it.
 */
const messages: Record<string, string> = {
  LITURGICAL_EVENT_NOT_FOUND: 'Chương trình không còn tồn tại. Vui lòng tải lại trang.',
  LITURGICAL_EVENT_SLOT_TAKEN: 'Đã có chương trình khác cùng ngày, giờ và nơi cử hành.',
  LITURGICAL_EVENT_ALREADY_PUBLISHED: 'Chương trình đã được công bố.',
  LITURGICAL_EVENT_CANCELLED: 'Chương trình đã bị hủy, không thể thay đổi.',
  // BE 5c02ca9 (B72): moving a Mass earlier is refused while a linked rehearsal ends after the new time.
  REHEARSAL_AFTER_EVENT: 'Còn buổi tập của chương trình kết thúc sau giờ lễ mới. Ca trưởng cần dời các buổi tập đó trước, rồi đổi giờ lễ.',
  LITURGICAL_EVENT_ALREADY_PASSED: 'Ngày giờ cử hành đã qua: không tạo, sửa hay công bố được chương trình này.',
  LITURGICAL_EVENT_DATE_OUTSIDE_LITURGICAL_SEASON: 'Ngày cử hành không nằm trong mùa phụng vụ đã chọn.',
  // Publishing rechecks the event and answers these two directly, not inside VALIDATION_FAILED.
  LITURGICAL_EVENT_TYPE_REQUIRED: 'Chọn loại lễ hoặc loại nghi thức cho chương trình (bấm Sửa chương trình) rồi công bố lại.',
  // Publishing, and since BE 48b3a5d an edit that clears the season of a published event.
  LITURGICAL_EVENT_SEASON_REQUIRED: 'Chương trình cần có mùa phụng vụ: chọn mùa trong Sửa chương trình rồi thử lại.',
  // BE 678fc34: a generated draft has no choir yet; publishing needs a lead choir.
  LITURGICAL_EVENT_CHOIR_REQUIRED: 'Chọn ca đoàn phục vụ và ca đoàn phụ trách (thẻ Ca đoàn phục vụ) rồi công bố lại.',
  CHOIR_LEAD_INVALID: 'Chọn ca đoàn phụ trách trong số các ca đoàn phục vụ.',
  CHOIR_NOT_FOUND: 'Có ca đoàn đã chọn không còn tồn tại. Vui lòng tải lại trang.',
  CHOIR_INACTIVE: 'Có ca đoàn đã chọn đã ngừng hoạt động. Vui lòng chọn ca đoàn khác.',
  LOOKUP_INACTIVE: 'Có mục đã chọn (mùa, loại lễ, danh mục hoặc nơi cử hành) đã ngừng dùng. Vui lòng chọn mục khác.',
  LITURGICAL_EVENT_GENERATION_RANGE_INVALID: 'Khoảng ngày phải bắt đầu từ hôm nay và dài tối đa 62 ngày.',
  LOOKUP_NOT_FOUND: 'Có mục đã chọn không còn tồn tại. Vui lòng tải lại trang.',
  REPORT_DATE_RANGE_INVALID: 'Ngày bắt đầu không được sau ngày kết thúc.',
  // Rescheduling a published event rechecks every assigned member's schedule (LiturgicalEventService.cs:174-178).
  ROSTER_MEMBER_TIME_CONFLICT:
    'Có ca viên đã được phân công ở chương trình này bị trùng giờ hoặc thiếu thời gian di chuyển với chương trình khác tại thời điểm hoặc nơi cử hành mới.',
}

export function eventErrorMessage(error: Error, fallback: string): string {
  return errorMessage(error, messages, fallback)
}
