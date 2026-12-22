import { App, Button, DatePicker, Flex, Input, Select, TimePicker } from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { useEffect, useRef, type MutableRefObject } from 'react'
import { choirOptionLabel, useChoirs } from '@/features/choirs'
import { useCatalogOptions, useLookup, useMassSchedules, type CatalogOption, type MassSchedule } from '@/features/system-categories'
import { vietnamNow, vietnamToday } from '@/lib/api/dates'
import { colors, spacing, typography } from '@/styles/tokens'
import { suggestFromDay, type DaySuggestion } from '../daySuggestion'
import { useLiturgicalDays } from '../hooks/useLiturgicalDays'
import type { EventFormValues, LiturgicalEvent } from '../types'

const weekdays: MassSchedule['dayOfWeek'][] = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

/**
 * Creating: the Admin's weekly Mass times for the chosen day as one-click fills of time, place, Mass type and (when
 * empty) title (audit C-3). The Priest still sees and may change every field; nothing is saved by a click.
 */
function MassSchedulePicks({
  form,
  onDirty,
  suggested,
}: Readonly<{ form: ReturnType<typeof Form.useForm<FormFields>>[0]; onDirty?: () => void; suggested: MutableRefObject<DaySuggestion> }>) {
  const { modal } = App.useApp()
  const date: Dayjs | undefined = Form.useWatch('date', form)
  const schedules = useMassSchedules()
  const locations = useCatalogOptions('worshipLocations')
  const massTypes = useCatalogOptions('massTypes')
  if (!date) return null
  const day = weekdays[date.day()]
  const picks = (schedules.data ?? []).filter((schedule) => schedule.isActive && schedule.dayOfWeek === day)
  if (picks.length === 0) return null
  const label = (options: { value: unknown; label: unknown }[], id: string) => options.find((option) => option.value === id)?.label
  const apply = (schedule: MassSchedule) => {
    // A title the calendar suggested is not one the Priest typed: the weekly time's own title replaces it.
    const title = (form.getFieldValue('title') as string | undefined)?.trim()
    const typed = title && title !== suggested.current.title
    form.setFieldsValue({
      time: dayjs(schedule.time.slice(0, 5), 'HH:mm'),
      locationId: schedule.locationId,
      massTypeId: schedule.massTypeId,
      ...(typed || !schedule.title ? {} : { title: schedule.title }),
    })
    // setFieldsValue is not an edit to the form, so the page's leave warning is told here (form-input audit #3).
    onDirty?.()
    void form.validateFields(['time', 'massTypeId', 'ceremonyTypeId']).catch(() => undefined)
  }
  // Audit #4: a time, place or Mass type already chosen is replaced only once the Priest agrees.
  const fill = (schedule: MassSchedule) => {
    const time = form.getFieldValue('time') as Dayjs | undefined
    const differs =
      (time && time.format('HH:mm') !== schedule.time.slice(0, 5)) ||
      (form.getFieldValue('locationId') && form.getFieldValue('locationId') !== schedule.locationId) ||
      (form.getFieldValue('massTypeId') &&
        form.getFieldValue('massTypeId') !== suggested.current.massTypeId &&
        form.getFieldValue('massTypeId') !== schedule.massTypeId)
    if (!differs) return apply(schedule)
    modal.confirm({
      title: 'Thay giờ, nơi và loại Thánh lễ đã chọn?',
      content: 'Giờ, nơi cử hành và loại Thánh lễ sẽ được điền theo khung giờ lễ cố định vừa chọn.',
      okText: 'Thay theo giờ lễ',
      cancelText: 'Giữ lựa chọn',
      focusable: { autoFocusButton: 'cancel' },
      onOk: () => apply(schedule),
    })
  }
  return (
    <div className="hm-quick-picks" role="group" aria-label="Giờ lễ cố định của ngày đã chọn" style={{ marginTop: -spacing.sm, marginBottom: spacing.md }}>
      <span style={{ fontSize: typography.metadata.fontSize, color: colors.textMuted }}>Giờ lễ cố định trong tuần:</span>
      {picks.map((schedule) => (
        <Button key={schedule.id} size="small" onClick={() => fill(schedule)}>
          {[schedule.time.slice(0, 5), schedule.title ?? label(massTypes, schedule.massTypeId), label(locations, schedule.locationId)].filter(Boolean).join(' · ')}
        </Button>
      ))}
    </div>
  )
}
import { CANCEL_LABEL, Form, SELECT_POPUP_PROPS } from '@/shared/ui'

interface FormFields {
  date?: Dayjs
  time?: Dayjs
  locationId?: string
  categoryId?: string
  title?: string
  seasonId?: string
  massTypeId?: string
  ceremonyTypeId?: string
  specialRequirements?: string
  choirIds?: string[]
  leadChoirId?: string
}

export interface EventFormProps {
  /** The event being edited; absent when creating one. */
  event?: LiturgicalEvent
  /** Preselected date (YYYY-MM-DD) when creating, e.g. from the calendar. */
  initialDate?: string
  saving?: boolean
  /** Required unless `hideActions`. */
  submitText?: string
  /** Create only: a second button that saves and publishes at once (BE 69c9d47). */
  publishText?: string
  onSubmit: (values: EventFormValues) => void
  /** Required unless `hideActions`. */
  onCancel?: () => void
  /** Called on the first edit, so the page can warn before leaving with unsaved input. */
  onDirty?: () => void
  /** `id` of the form, so buttons outside it (`form={formId}`) submit it. */
  formId?: string
  /** The page or drawer draws the buttons itself. */
  hideActions?: boolean
  /** Set by the outside "save and publish" button; the form keeps its own when omitted. */
  publishRef?: MutableRefObject<boolean>
}

const toFields = (event: LiturgicalEvent): FormFields => ({
  date: dayjs(event.date),
  time: dayjs(`${event.date}T${event.time}`),
  locationId: event.locationId,
  categoryId: event.categoryId,
  title: event.title,
  seasonId: event.seasonId,
  massTypeId: event.massTypeId,
  ceremonyTypeId: event.ceremonyTypeId,
  specialRequirements: event.specialRequirements,
})

const startOf = (date: Dayjs, time: Dayjs) => date.hour(time.hour()).minute(time.minute()).second(0)

/** On today (Vietnam wall clock), the hours and minutes already gone; any other day keeps every time. */
const pastTimes = (date?: Dayjs) => {
  const now = dayjs(vietnamNow())
  if (!date?.isSame(now, 'day')) return {}
  return {
    disabledHours: () => Array.from({ length: now.hour() }, (_, hour) => hour),
    disabledMinutes: (hour: number) => (hour === now.hour() ? Array.from({ length: now.minute() + 1 }, (_, minute) => minute) : []),
  }
}

// Only the Admin edits the catalogs; an empty list says where they are kept instead of antd's bare "no data".
const emptyCatalog = 'Chưa có mục nào. Quản trị viên thêm ở Danh mục phụng vụ.'

/**
 * Event fields with the backend's rules (Create/UpdateLiturgicalEventRequestValidator): date, time and place are
 * required, and a Mass type or a ceremony type. Shared by the create page and the edit dialog. Creating also needs
 * the serving choirs and the lead one (BE 678fc34); once created, they change on the event's choir card.
 */
export function EventForm({
  event,
  initialDate,
  saving = false,
  submitText,
  publishText,
  onSubmit,
  onCancel,
  onDirty,
  formId,
  hideActions = false,
  publishRef,
}: Readonly<EventFormProps>) {
  const [form] = Form.useForm<FormFields>()
  // Publishing needs a season, so an edit of a published event may not take it away (400 LITURGICAL_EVENT_SEASON_REQUIRED,
  // BE 48b3a5d); events published before that rule may stay without one.
  const keepSeason = event?.status === 'published' && Boolean(event.seasonId)
  // Which button submitted: the plain save or "save and publish". Read once validation passes, then reset (also on a
  // failed validation), so a later Enter in a field never publishes.
  const ownPublishRef = useRef(false)
  const publishing = publishRef ?? ownPublishRef
  const chosenChoirIds = Form.useWatch('choirIds', form) ?? []
  const choirs = useChoirs(!event)
  const choirOptions = (choirs.data ?? []).filter((choir) => choir.isActive).map((choir) => ({ value: choir.id, label: choirOptionLabel(choir) }))
  // An event may keep an entry switched off since. The lookups list active entries only (and only the Admin may read the
  // others, LookupsController.cs:19), so it is kept under its name when the event carries it, else as switched off,
  // never as a bare id (form-input review F1).
  const keep = (options: CatalogOption[], id?: string, name?: string): CatalogOption[] =>
    id && !options.some((option) => option.value === id) ? [...options, { value: id, label: name ? `${name} (ngừng dùng)` : 'Mục đã ngừng dùng' }] : options
  const locations = keep(useCatalogOptions('worshipLocations'), event?.locationId, event?.locationName)
  const categories = keep(useCatalogOptions('eventCategories'), event?.categoryId)
  const seasons = keep(useCatalogOptions('seasons'), event?.seasonId)
  const massTypes = keep(useCatalogOptions('massTypes'), event?.massTypeId)
  const ceremonyTypes = keep(useCatalogOptions('ceremonyTypes'), event?.ceremonyTypeId)

  const handleFinish = (values: FormFields) => {
    const isPublished = publishing.current
    publishing.current = false
    if (saving) return
    onSubmit({
      date: values.date?.format('YYYY-MM-DD') ?? '',
      time: values.time?.format('HH:mm') ?? '',
      locationId: values.locationId ?? '',
      categoryId: values.categoryId,
      title: values.title?.trim() || undefined,
      seasonId: values.seasonId,
      massTypeId: values.massTypeId,
      ceremonyTypeId: values.ceremonyTypeId,
      specialRequirements: values.specialRequirements?.trim() || undefined,
      ...(event ? {} : { choirIds: values.choirIds, leadChoirId: values.leadChoirId, isPublished }),
    })
  }

  // A parish with one active choir has nothing to choose: it serves and leads, and the Priest may still change it.
  const onlyChoirId = !event && choirOptions.length === 1 ? choirOptions[0].value : undefined
  useEffect(() => {
    if (onlyChoirId && !form.isFieldTouched('choirIds')) form.setFieldsValue({ choirIds: [onlyChoirId], leadChoirId: onlyChoirId })
  }, [onlyChoirId, form])

  // Creating: title, season and Mass type from the synced liturgical calendar for the chosen day and time. A field is
  // filled only while empty or still holding the last suggestion, so nothing the Priest chose is replaced.
  const suggested = useRef<DaySuggestion>({})
  const date: Dayjs | undefined = Form.useWatch('date', form)
  const time: Dayjs | undefined = Form.useWatch('time', form)
  const dateKey = date?.format('YYYY-MM-DD')
  const days = useLiturgicalDays(dateKey ?? '', date?.add(1, 'day').format('YYYY-MM-DD') ?? '', !event && Boolean(dateKey))
  const seasonItems = useLookup('seasons').data
  const massTypeItems = useLookup('massTypes').data
  const timeKey = time?.format('HH:mm')
  useEffect(() => {
    if (event || !dateKey || !days.data || !seasonItems || !massTypeItems) return
    const next = suggestFromDay({
      day: days.data.get(dateKey),
      nextDay: days.data.get(dayjs(dateKey).add(1, 'day').format('YYYY-MM-DD')),
      time: timeKey,
      seasons: seasonItems,
      massTypes: massTypeItems,
    })
    const update: Partial<FormFields> = {}
    for (const field of ['title', 'seasonId', 'massTypeId'] as const) {
      const current = form.getFieldValue(field) as string | undefined
      if (!current || current === suggested.current[field]) update[field] = next[field]
    }
    suggested.current = next
    form.setFieldsValue(update)
  }, [event, dateKey, timeKey, days.data, seasonItems, massTypeItems, form])

  // Keeps the lead among the chosen choirs, and picks the only one when a single choir serves.
  const chooseChoirs = (choirIds: string[]) => {
    const lead = form.getFieldValue('leadChoirId') as string | undefined
    form.setFieldValue('leadChoirId', lead && choirIds.includes(lead) ? lead : choirIds.length === 1 ? choirIds[0] : undefined)
  }

  return (
    <Form<FormFields>
      id={formId}
      form={form}
      layout="vertical"
      initialValues={event ? toFields(event) : { date: initialDate ? dayjs(initialDate) : undefined }}
      onValuesChange={onDirty}
      onFinish={handleFinish}
      onFinishFailed={() => {
        publishing.current = false
      }}
      style={{ maxWidth: 720 }}
    >
      {/* Grouped under rubrics (artifact PriestCreateProgram). */}
      <section className="hm-form-section">
        <h2 className="hm-rubric">Thời gian và nơi cử hành</h2>
        <Flex wrap gap={spacing.md}>
          <Form.Item
            label="Ngày cử hành"
            name="date"
            rules={[{ required: true, message: 'Vui lòng chọn ngày cử hành.' }]}
            style={{ flex: '1 1 200px' }}
          >
            <DatePicker {...SELECT_POPUP_PROPS} format="DD/MM/YYYY" placeholder="Chọn ngày" disabledDate={(day) => day.isBefore(dayjs(vietnamToday()), 'day')} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item
            label="Giờ"
            name="time"
            dependencies={['date']}
            rules={[
              { required: true, message: 'Vui lòng chọn giờ.' },
              // BE refuses a date and time already passed (LiturgicalEventService.cs:77, 169-170, 332 at 5c02ca9: LITURGICAL_EVENT_ALREADY_PASSED).
              ({ getFieldValue }) => ({
                validator: (_, time?: Dayjs) => {
                  const date = getFieldValue('date') as Dayjs | undefined
                  return !date || !time || startOf(date, time).isAfter(dayjs(vietnamNow()))
                    ? Promise.resolve()
                    : Promise.reject(new Error('Ngày giờ cử hành đã qua. Vui lòng chọn thời điểm sắp tới.'))
                },
              }),
            ]}
            style={{ flex: '1 1 140px' }}
          >
            <TimePicker {...SELECT_POPUP_PROPS} format="HH:mm" minuteStep={5} placeholder="Chọn giờ" disabledTime={() => pastTimes(form.getFieldValue('date'))} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item
            label="Nơi cử hành"
            name="locationId"
            rules={[{ required: true, message: 'Vui lòng chọn nơi cử hành.' }]}
            style={{ flex: '2 1 240px' }}
          >
            <Select {...SELECT_POPUP_PROPS} placeholder="Chọn nơi cử hành" options={locations} notFoundContent={emptyCatalog} />
          </Form.Item>
        </Flex>
        {!event && <MassSchedulePicks form={form} onDirty={onDirty} suggested={suggested} />}
      </section>
      <section className="hm-form-section">
        <h2 className="hm-rubric">Phụng vụ</h2>
        <div className="hm-form-row-2">
          <Form.Item
            label="Loại Thánh lễ"
            name="massTypeId"
            dependencies={['ceremonyTypeId']}
            // Audit C-5: the either-or rule is said before the first save, not only as an error.
            extra="Chọn loại Thánh lễ hoặc loại nghi thức (ít nhất một)."
            rules={[
              ({ getFieldValue }) => ({
                validator: (_, value?: string) =>
                  value || getFieldValue('ceremonyTypeId')
                    ? Promise.resolve()
                    : Promise.reject(new Error('Vui lòng chọn loại Thánh lễ hoặc loại nghi thức.')),
              }),
            ]}
          >
            <Select {...SELECT_POPUP_PROPS} allowClear placeholder="Chọn loại Thánh lễ" options={massTypes} notFoundContent={emptyCatalog} />
          </Form.Item>
          <Form.Item label="Loại nghi thức" name="ceremonyTypeId">
            <Select {...SELECT_POPUP_PROPS} allowClear placeholder="Chọn loại nghi thức" options={ceremonyTypes} notFoundContent={emptyCatalog} />
          </Form.Item>
        </div>
        <div className="hm-form-row-2">
          <Form.Item
            label="Mùa phụng vụ"
            name="seasonId"
            rules={keepSeason ? [{ required: true, message: 'Lễ đã công bố phải giữ mùa phụng vụ.' }] : undefined}
            extra={
              event
                ? undefined
                : 'Để trống thì hệ thống ưu tiên điền mùa từ lịch phụng vụ đã đồng bộ (gồm lễ vọng), hoặc theo khoảng ngày của danh mục mùa.'
            }
          >
            <Select {...SELECT_POPUP_PROPS} allowClear={!keepSeason} placeholder="Chọn mùa phụng vụ" options={seasons} notFoundContent={emptyCatalog} />
          </Form.Item>
          <Form.Item label="Loại lễ" name="categoryId">
            <Select {...SELECT_POPUP_PROPS} allowClear placeholder="Chọn loại lễ" options={categories} notFoundContent={emptyCatalog} />
          </Form.Item>
        </div>
        <Form.Item
          label="Tiêu đề"
          name="title"
          rules={[{ max: 200, message: 'Tiêu đề tối đa 200 ký tự.' }]}
        >
          <Input placeholder="Ví dụ: Thánh lễ Chúa Nhật tuần XXVI Thường Niên" />
        </Form.Item>
      </section>
      {!event && (
        <section className="hm-form-section">
          <h2 className="hm-rubric">Ca đoàn phục vụ</h2>
          <div className="hm-form-row-2">
            <Form.Item
              label="Ca đoàn phục vụ"
              name="choirIds"
              rules={[{ required: true, type: 'array', min: 1, message: 'Vui lòng chọn ít nhất một ca đoàn phục vụ.' }]}
              extra={choirs.isError ? 'Không thể tải danh sách ca đoàn. Vui lòng tải lại trang.' : undefined}
            >
              <Select
                {...SELECT_POPUP_PROPS}
                mode="multiple"
                optionFilterProp="label"
                placeholder="Chọn ca đoàn"
                loading={choirs.isPending}
                options={choirOptions}
                notFoundContent="Chưa có ca đoàn đang hoạt động. Quản trị viên thêm ở trang Ca đoàn."
                onChange={chooseChoirs}
              />
            </Form.Item>
            <Form.Item
              label="Ca đoàn phụ trách"
              name="leadChoirId"
              rules={[{ required: true, message: 'Vui lòng chọn ca đoàn phụ trách.' }]}
              extra="Ca trưởng của ca đoàn này đề xuất danh sách bài hát, mời xác nhận tham gia và phân công phục vụ."
            >
              <Select
                {...SELECT_POPUP_PROPS}
                placeholder="Chọn ca đoàn phụ trách"
                disabled={chosenChoirIds.length === 0}
                options={choirOptions.filter(({ value }) => chosenChoirIds.includes(value))}
              />
            </Form.Item>
          </div>
        </section>
      )}
      <section className="hm-form-section">
        <h2 className="hm-rubric">Ghi chú</h2>
        <Form.Item
          label="Yêu cầu đặc biệt"
          name="specialRequirements"
          rules={[{ max: 1000, message: 'Tối đa 1000 ký tự.' }]}
        >
          <Input.TextArea rows={4} showCount maxLength={1000} />
        </Form.Item>
      </section>
      {!hideActions && (
      <Flex justify="flex-end" gap={spacing.sm}>
        <Button onClick={onCancel}>{CANCEL_LABEL}</Button>
        {publishText && !event ? (
          <>
            <Button htmlType="submit" loading={saving} onClick={() => (publishing.current = false)}>
              {submitText}
            </Button>
            <Button type="primary" htmlType="submit" loading={saving} onClick={() => (publishing.current = true)}>
              {publishText}
            </Button>
          </>
        ) : (
          <Button type="primary" htmlType="submit" loading={saving}>
            {submitText}
          </Button>
        )}
      </Flex>
      )}
    </Form>
  )
}
