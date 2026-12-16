/** "Giuse Nguyễn Văn An": the saint name (tên thánh, BE afbf4c3) goes before the full name when there is one. */
export const personName = (fullName: string, saintName?: string | null) => [saintName?.trim(), fullName].filter(Boolean).join(' ')

/** The avatar letter: the first letter of the given name, which a Vietnamese full name ends with. */
export const nameInitial = (fullName: string) => fullName.trim().split(/\s+/).at(-1)?.charAt(0).toUpperCase() ?? '?'

/** Rule shared by every form that edits a saint name: optional, ≤ 50 (Harmonia-BE *Validator, `SaintName.MaximumLength(50)`). */
export const saintNameRules = [{ max: 50, message: 'Tên thánh tối đa 50 ký tự.' }]

const phonePattern = /^\+?[\d\s().-]+$/

/** Rule shared by forms that edit an optional phone number: ≤ 20 chars (BE validator) and 8–15 digits with phone punctuation. */
export const phoneRules = [
  { max: 20, message: 'Số điện thoại tối đa 20 ký tự.' },
  {
    validator: (_: unknown, value?: string) => {
      const trimmed = value?.trim()
      if (!trimmed || trimmed.length > 20) return Promise.resolve()
      const digits = trimmed.replace(/\D/g, '')
      if (!phonePattern.test(trimmed) || digits.length < 8 || digits.length > 15) {
        return Promise.reject(new Error('Vui lòng nhập số điện thoại hợp lệ (ví dụ: 0901 234 567).'))
      }
      return Promise.resolve()
    },
  },
]

/** `Gender` of Harmonia-BE (BE d743688), sent by name. Required when a registration or an account is created. */
export type Gender = 'Male' | 'Female'

export const genderOptions: { value: Gender; label: string }[] = [
  { value: 'Male', label: 'Nam' },
  { value: 'Female', label: 'Nữ' },
]

export const genderLabel = (gender?: Gender | null) => genderOptions.find((option) => option.value === gender)?.label
