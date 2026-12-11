import { errorMessage } from '@/lib/api/errors'

/** Refusals of POST /api/song-lists/{id}/review (Harmonia-BE SongListService.ReviewAsync). The data is reloaded. */
const messages: Record<string, string> = {
  SONG_LIST_NOT_SUBMITTED: 'Danh sách không còn chờ duyệt. Thông tin đã được tải lại.',
  SONG_LIST_NOT_FOUND: 'Danh sách không còn tồn tại. Thông tin đã được tải lại.',
  REVIEW_NOTES_REQUIRED: 'Vui lòng nhập nhận xét khi từ chối hoặc yêu cầu chỉnh sửa.',
  LITURGICAL_EVENT_NOT_FOUND: 'Lễ không còn tồn tại.',
  // BE 61b3aa6: no review once the event is cancelled or its Mass has begun.
  LITURGICAL_EVENT_CANCELLED: 'Lễ đã bị hủy nên không thể phê duyệt danh sách bài hát.',
  LITURGICAL_EVENT_ALREADY_PASSED: 'Thánh lễ đã bắt đầu nên không thể phê duyệt danh sách bài hát.',
}

export function reviewErrorMessage(error: Error, fallback: string): string {
  return errorMessage(error, messages, fallback)
}
