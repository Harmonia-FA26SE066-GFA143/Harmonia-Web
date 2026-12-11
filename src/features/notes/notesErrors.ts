import { errorMessage } from '@/lib/api/errors'

/** Refusals of POST /api/director-notes and /messages (Harmonia-BE DirectorNoteService, validators). */
const messages: Record<string, string> = {
  DIRECTOR_NOTE_RECIPIENT_INVALID: 'Người nhận không còn hoạt động. Danh sách người nhận đã được tải lại.',
  DIRECTOR_NOTE_TARGET_REQUIRED: 'Vui lòng chọn ngày hoặc lễ cho ghi chú.',
  LITURGICAL_EVENT_NOT_FOUND: 'Lễ đã chọn không còn tồn tại. Vui lòng chọn lễ khác.',
}

export function noteErrorMessage(error: Error, fallback: string): string {
  return errorMessage(error, messages, fallback)
}
