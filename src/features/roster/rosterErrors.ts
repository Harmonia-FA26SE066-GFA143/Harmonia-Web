import { errorMessage } from '@/lib/api/errors'

/** Refusals of `/api/service-rosters` and personnel requirements the Choir Director can act on (Harmonia-BE RosterService). */
const messages: Record<string, string> = {
  // D8: only the director of the lead choir plans a program served by several choirs.
  CHOIR_NOT_LEAD: 'Chỉ Ca trưởng của ca đoàn phụ trách lễ mới thực hiện được thao tác này.',
  ROSTER_ALREADY_FINALIZED: 'Phân công đã chốt, không thể thay đổi.',
  ROSTER_NOT_FINALIZED: 'Vui lòng chốt phân công trước khi gửi thông báo.',
  ROSTER_NOT_FOUND: 'Lễ chưa có phân công. Vui lòng tải lại trang.',
  ROSTER_SONG_LIST_NOT_APPROVED: 'Danh sách bài hát chưa được duyệt. Vui lòng thêm vị trí cho cả Thánh lễ để gợi ý trước phần đó.',
  ROSTER_NO_PERSONNEL_REQUIREMENT: 'Vui lòng thêm số người cần cho ít nhất một bài trước khi gợi ý.',
  // BE d1ca63e: also a member holding the skill for the whole service and for a song at once; BE 886a94d: or a second
  // voice part in one song.
  ROSTER_ASSIGNMENT_DUPLICATE:
    'Ca viên này đã giữ kỹ năng này (ở vị trí này, hoặc ở cả Thánh lễ và ở một bài cùng lúc), hoặc đã giữ bè khác trong cùng bài. Vui lòng gỡ vị trí kia trước.',
  ROSTER_ASSIGNMENT_MEMBER_NOT_CONFIRMED: 'Ca viên chưa trả lời Sẽ tham gia hoặc Chưa chắc cho lễ.',
  // BE c8ba80f (B40): another event the same day starts within Roster.EventOverlapMinutes (Admin setting).
  ROSTER_MEMBER_TIME_CONFLICT: 'Ca viên đã được phân công ở một lễ khác gần giờ này. Vui lòng chọn ca viên khác.',
  ROSTER_ASSIGNMENT_MEMBER_SKILL_NOT_APPROVED: 'Ca viên chưa được duyệt kỹ năng này trong mục Duyệt bè & kỹ năng.',
  ROSTER_ASSIGNMENT_NOT_FOUND: 'Vị trí phân công không còn tồn tại. Vui lòng tải lại trang.',
  MEMBER_NOT_ACTIVE: 'Ca viên không còn sinh hoạt.',
  MEMBER_NOT_FOUND: 'Ca viên không thuộc ca đoàn phục vụ lễ.',
  PERSONNEL_REQUIREMENT_NOT_FOUND: 'Vui lòng lưu số người cần của bài trước khi phân công.',
  PERSONNEL_REQUIREMENT_DUPLICATE: 'Mỗi kỹ năng chỉ được thêm một lần trong một bài.',
  PERSONNEL_REQUIRED_COUNT_INVALID: 'Số lượng mỗi kỹ năng phải từ 1 đến 50.',
  // BE d1ca63e: a skill with someone assigned cannot be taken off the song's requirements.
  PERSONNEL_REQUIREMENT_IN_USE: 'Kỹ năng này đang có ca viên được phân công. Vui lòng gỡ ca viên khỏi vị trí trước khi xoá số người cần.',
  SONG_LIST_NOT_LATEST_VERSION: 'Danh sách bài hát đã có phiên bản mới. Vui lòng tải lại trang.',
  // `/api/song-list-items/{id}/personnel-requirements` of a song the list no longer has.
  SONG_LIST_ITEM_NOT_FOUND: 'Bài này không còn trong danh sách bài hát. Vui lòng tải lại trang.',
  SKILL_INACTIVE: 'Kỹ năng đã chọn đã ngừng dùng.',
  // BE 2aaf868 / 782ba4c: instruments only for the whole service.
  PERSONNEL_REQUIREMENT_INSTRUMENT_WHOLE_SERVICE_ONLY: 'Nhạc cụ chỉ khai cho cả Thánh lễ, không khai theo từng bài.',
  ROSTER_ASSIGNMENT_INSTRUMENT_WHOLE_SERVICE_ONLY: 'Nhạc cụ chỉ xếp người ở phần Cả Thánh lễ.',
  // BE 886a94d: voice parts only per song, the other way round.
  PERSONNEL_REQUIREMENT_VOCAL_SONG_ONLY: 'Bè hát chỉ khai theo từng bài. Vui lòng bỏ bè hát khỏi phần Cả Thánh lễ rồi lưu lại.',
  ROSTER_ASSIGNMENT_VOCAL_SONG_ONLY: 'Bè hát chỉ xếp theo từng bài. Vui lòng gỡ ca viên khỏi bè ở phần Cả Thánh lễ trước.',
  // BE 136d692: a voice part with a gender takes members of that gender only.
  MEMBER_SKILL_GENDER_MISMATCH: 'Bè này dành cho giới khác với ca viên đã chọn.',
  MEMBER_SKILL_GENDER_REQUIRED: 'Ca viên chưa khai giới tính; bè này chỉ dành cho một giới.',
  SKILL_NOT_FOUND: 'Kỹ năng đã chọn không còn tồn tại.',
  LITURGICAL_EVENT_CANCELLED: 'Lễ đã bị hủy.',
  LITURGICAL_EVENT_ALREADY_PASSED: 'Lễ đã diễn ra, không thể thay đổi phân công.',
}

export function rosterErrorMessage(error: Error, fallback: string): string {
  return errorMessage(error, messages, fallback)
}
