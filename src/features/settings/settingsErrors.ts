import { errorMessage } from '@/lib/api/errors'

/** Refusals of PUT /api/system-settings/{id} (Harmonia-BE SystemSettingService, SystemSetting.SetValue). */
const messages: Record<string, string> = {
  SETTING_NOT_FOUND: 'Thiết lập không còn tồn tại. Vui lòng tải lại trang.',
  SETTING_VALUE_TYPE_MISMATCH: 'Giá trị nhập vào chưa đúng định dạng của thiết lập này. Vui lòng kiểm tra lại.',
  SETTING_VALUE_OUT_OF_RANGE: 'Giá trị nằm ngoài khoảng cho phép. Vui lòng nhập giá trị hợp lệ.',
}

export function settingErrorMessage(error: Error, fallback: string): string {
  return errorMessage(error, messages, fallback)
}
