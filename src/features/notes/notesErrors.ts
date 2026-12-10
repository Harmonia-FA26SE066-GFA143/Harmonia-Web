import { errorMessage } from '@/lib/api/errors'

/** Refusals of POST /api/director-notes and /messages (Harmonia-BE DirectorNoteService, validators). */
const messages: Record<string, string> = {
  DIRECTOR_NOTE_RECIPIENT_INVALID: 'Người nhận không còn hoạt động. Danh sách người nhận đã được tải lại.',
  DIRECTOR_NOTE_TARGET_REQUIRED: 'Chọn ngày hoặc chương trình cho ghi chú.',
  LITURGICAL_EVENT_NOT_FOUND: 'Chương trình đã chọn không còn tồn tại.',
}

export function noteErrorMessage(error: Error, fallback: string): string {
  return errorMessage(error, messages, fallback)
}
