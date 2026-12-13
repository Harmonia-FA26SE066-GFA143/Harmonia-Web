import { Alert, App, Button, Checkbox, DatePicker, Flex, Input, Select, TimePicker, type RefSelectProps } from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { useEffect, useRef, useState, type Ref } from 'react'
import { choirNotServingMessage, isPlanningDirector, useChoirs, useEventChoirs } from '@/features/choirs'
import { formatProgramDate, type LiturgicalProgram } from '@/features/liturgical-programs'
import { useSongs } from '@/features/music-library'
import { useCatalogOptions } from '@/features/system-categories'
import { requestFailureMessage } from '@/lib/api/errors'
import { useDebouncedValue } from '@/shared/hooks/useDebouncedValue'
import { component, spacing } from '@/styles/tokens'
import { useAllRehearsals, useDefaultSongs } from '../hooks/useRehearsals'
import { formatRehearsalTime } from '../rehearsalFormat'
import { endsAfterMass, massStartsAt, type Rehearsal, type RehearsalValues } from '../types'
import { CANCEL_LABEL, CREATE_REHEARSAL_LABEL, Form, FormDrawer, Icon, SELECT_POPUP_PROPS } from '@/shared/ui'

const PICKER_POPUP_PROPS = { getPopupContainer: SELECT_POPUP_PROPS.getPopupContainer, placement: 'bottomLeft' as const }

export interface RehearsalFormDrawerProps {
  open: boolean
  /** Upcoming published programs a session can prepare. */
  programs: LiturgicalProgram[]
  /** Rehearsal being edited; absent when creating. */
  rehearsal?: Rehearsal
  /** Program preselected when creating. */
  defaultProgramId?: string
  saving?: boolean
  onSubmit: (values: RehearsalValues) => void
  onCancel: () => void
}

interface SongOption {
  value: string
  label: string
}

interface FormValues {
  choirId?: string
  eventId?: string
  isJoint?: boolean
  date: Dayjs
  time: [Dayjs, Dayjs]
  locationId?: string
  songs?: SongOption[]
  /** Note per chosen song, by song id. */
  songNotes?: Record<string, string | undefined>
  note?: string
}

const withTime = (date: Dayjs, time: Dayjs) => date.hour(time.hour()).minute(time.minute()).second(0).millisecond(0)

/** A new session belongs to the chosen choir; a joint one has none. */
const newSessionChoir = (values: FormValues) => (values.isJoint && values.eventId ? undefined : values.choirId)

/** Songs of the music library, searched on the server; the program's approved list can fill the field. */
function SongsField() {
  const { message, modal } = App.useApp()
  const form = Form.useFormInstance<FormValues>()
  const eventId: string | undefined = Form.useWatch('eventId', form)
  const chosen: SongOption[] | undefined = Form.useWatch('songs', form)
  const [search, setSearch] = useState('')
  const songs = useSongs({ search: useDebouncedValue(search) }, { pageNumber: 1, pageSize: 50 })
  const defaults = useDefaultSongs()
  const options = (songs.data?.items ?? []).map((song) => ({ value: song.id, label: song.title }))

  // Marked touched so closing the drawer asks before dropping them (form-input audit #3).
  const apply = (list: { songId: string; songTitle: string; note?: string }[]) =>
    form.setFields([
      { name: 'songs', value: list.map((song) => ({ value: song.songId, label: song.songTitle })), touched: true },
      { name: 'songNotes', value: Object.fromEntries(list.map((song) => [song.songId, song.note])), touched: true },
    ])

  const fillFromProgram = () =>
    eventId &&
    defaults.mutate(eventId, {
      onSuccess: (list) => {
        if (list.length === 0) return message.info('Lễ chưa có danh sách bài hát đã duyệt.')
        // Audit #4: the songs and notes already chosen are replaced only once the director agrees.
        if (!chosen?.length) return apply(list)
        modal.confirm({
          title: 'Thay các bài hát đã chọn?',
          content: `Danh sách sẽ thay bằng ${list.length} bài đã duyệt của lễ; ghi chú đã nhập cho từng bài cũng được thay.`,
          okText: 'Thay danh sách',
          cancelText: 'Giữ bài đã chọn',
          focusable: { autoFocusButton: 'cancel' },
          onOk: () => apply(list),
        })
      },
      onError: (error) => message.error(requestFailureMessage(error, 'Không thể lấy danh sách bài hát của lễ. Vui lòng thử lại.')),
    })

  return (
    <Form.Item style={{ marginBottom: spacing.md }}>
      <Flex vertical gap={spacing.sm}>
        {/* The helper has its own row above the field (G4-17): a button cannot sit inside the field's <label>. */}
        <Flex justify="space-between" align="center" wrap gap={spacing.sm}>
          <span id="rehearsal-songs-label" className="ctb-songs-field__label">
            Bài hát tập
          </span>
          <Button size="small" icon={<Icon name="program" />} disabled={!eventId} loading={defaults.isPending} onClick={fillFromProgram}>
            Lấy bài hát từ danh sách đã duyệt
          </Button>
        </Flex>
        <Form.Item name="songs" noStyle>
          <Select
            {...SELECT_POPUP_PROPS}
            mode="multiple"
            labelInValue
            allowClear
            showSearch
            filterOption={false}
            onSearch={setSearch}
            loading={songs.isFetching}
            aria-label="Bài hát tập"
            placeholder="Tìm bài hát trong kho"
            options={options}
          />
        </Form.Item>
        {/* Removing a song keeps its note in the form, but only the notes of chosen songs are sent.
            Each chosen song shows its title explicitly so typing a note never hides which song it belongs to. */}
        {chosen && chosen.length > 0 && (
          <div className="hm-song-notes">
            {chosen.map((song, index) => (
              <div key={song.value} className="hm-song-notes__item">
                <div className="hm-song-notes__head">
                  <span>{`${index + 1}. ${song.label}`}</span>
                </div>
                <Form.Item name={['songNotes', song.value]} noStyle>
                  <Input
                    maxLength={500}
                    aria-label={`Ghi chú cho bài ${song.label}`}
                    placeholder="Ghi chú phần cần tập (vd: bè nam vào chậm, hát 2 câu đầu)"
                  />
                </Form.Item>
              </div>
            ))}
          </div>
        )}
      </Flex>
    </Form.Item>
  )
}

/** The choir of a new session; a joint one has none (it gathers every choir serving the program). */
function ChoirField({
  activeChoirs,
  loading,
  noChoir,
}: Readonly<{ activeChoirs: { id: string; name: string }[]; loading: boolean; noChoir: boolean }>) {
  const isJoint: boolean | undefined = Form.useWatch('isJoint')
  const eventId: string | undefined = Form.useWatch('eventId')
  const serving = useEventChoirs(eventId)
  if (isJoint && eventId) return null
  return (
    <Form.Item
      label="Ca đoàn"
      name="choirId"
      dependencies={['eventId']}
      rules={[
        { required: true, message: 'Vui lòng chọn ca đoàn.' },
        // CHOIR_NOT_SERVING_EVENT (ChoirScopeService.cs:53-56), told before saving.
        { validator: (_, value?: string) => {
          const problem = choirNotServingMessage(value, serving.data)
          return problem ? Promise.reject(new Error(problem)) : Promise.resolve()
        } },
      ]}
      extra={
        noChoir
          ? 'Bạn chưa phụ trách ca đoàn nào đang hoạt động. Quản trị viên phân công Ca trưởng cho ca đoàn.'
          : 'Danh sách điểm danh và thông báo chỉ gồm ca viên của ca đoàn này.'
      }
    >
      <Select
        {...SELECT_POPUP_PROPS}
        placeholder="Chọn ca đoàn"
        loading={loading}
        // A choir not serving the chosen program is named so and cannot be picked (audit #6).
        options={activeChoirs.map((choir) => {
          const notServing = Boolean(choirNotServingMessage(choir.id, serving.data))
          return { value: choir.id, label: notServing ? `${choir.name} (không phục vụ lễ này)` : choir.name, disabled: notServing }
        })}
      />
    </Form.Item>
  )
}

/**
 * A joint rehearsal of every choir serving the chosen program (BE 69c9d47): offered once a program is chosen; only the
 * lead choir's director may plan it (CHOIR_NOT_LEAD otherwise), so the others are not offered it.
 */
/**
 * The program of the session. When editing, the session keeps its choir, so a program that choir does not serve is
 * flagged here before saving (RehearsalService.UpdateAsync → CHOIR_NOT_SERVING_EVENT).
 */
function ProgramField({
  rehearsal,
  options,
  selectRef,
}: Readonly<{ rehearsal?: Rehearsal; options: { value: string; label: string }[]; selectRef: Ref<RefSelectProps> }>) {
  const eventId: string | undefined = Form.useWatch('eventId')
  const serving = useEventChoirs(rehearsal?.choirId ? eventId : undefined)
  return (
    <Form.Item
      label="Lễ"
      name="eventId"
      rules={[
        { validator: () => {
          const problem = choirNotServingMessage(rehearsal?.choirId, serving.data)
          return problem ? Promise.reject(new Error(problem.replace('Ca đoàn này', 'Ca đoàn của buổi tập'))) : Promise.resolve()
        } },
      ]}
      // BE 69c9d47: a joint rehearsal keeps its program (REHEARSAL_JOINT_EVENT_LOCKED).
      extra={rehearsal?.isJoint ? 'Buổi tập chung gắn với lễ này, không đổi được.' : 'Buổi tập phải kết thúc trước giờ lễ. Để trống nếu buổi tập ôn chung không gắn một Thánh lễ cụ thể.'}
    >
      <Select {...SELECT_POPUP_PROPS} ref={selectRef} allowClear={!rehearsal?.isJoint} disabled={rehearsal?.isJoint} showSearch optionFilterProp="label" placeholder="Chọn lễ" options={options} />
    </Form.Item>
  )
}

function JointField() {
  const eventId: string | undefined = Form.useWatch('eventId')
  return eventId ? <JointOption eventId={eventId} /> : null
}

function JointOption({ eventId }: Readonly<{ eventId: string }>) {
  const choirs = useEventChoirs(eventId)
  if (choirs.data && !isPlanningDirector(choirs.data)) return null
  return (
    <Form.Item name="isJoint" valuePropName="checked" preserve={false} extra="Mọi ca đoàn phục vụ lễ cùng tập; chỉ Ca trưởng của ca đoàn phụ trách mới lên lịch được.">
      <Checkbox>Buổi tập chung các ca đoàn phục vụ lễ</Checkbox>
    </Form.Item>
  )
}

/**
 * Another session of the same choir at the chosen time, said before saving (owner 2026-12-13). The backend decides:
 * it refuses such a save (REHEARSAL_CHOIR_TIME_CONFLICT, RehearsalRepository.HasChoirConflictAsync), also for a choir
 * of a joint session whose own sessions this director cannot see, so this only warns and never blocks.
 */
function ClashNotice({ rehearsal }: Readonly<{ rehearsal?: Rehearsal }>) {
  const date: Dayjs | null | undefined = Form.useWatch('date')
  const time: [Dayjs, Dayjs] | null | undefined = Form.useWatch('time')
  const eventId: string | undefined = Form.useWatch('eventId')
  const pickedChoirId: string | undefined = Form.useWatch('choirId')
  const pickedJoint: boolean | undefined = Form.useWatch('isJoint')
  const isJoint = rehearsal ? rehearsal.isJoint : Boolean(pickedJoint && eventId)
  const ownChoirId = rehearsal ? rehearsal.choirId : pickedChoirId

  const start = date && time && withTime(date, time[0])
  const end = date && time && withTime(date, time[1])
  // The backend checks an edit only when its time changes.
  const unchanged = rehearsal && start?.isSame(dayjs(rehearsal.startAt)) && end?.isSame(dayjs(rehearsal.endAt))
  // A day each side: the filter takes parish dates, the form the user's clock.
  const around = useAllRehearsals(
    { fromDate: date?.subtract(1, 'day').format('YYYY-MM-DD'), toDate: date?.add(1, 'day').format('YYYY-MM-DD') },
    Boolean(start && end),
  )
  const overlapping =
    start && end && !unchanged
      ? (around.data?.items ?? []).filter((item) => item.id !== rehearsal?.id && start.isBefore(item.endAt) && end.isAfter(item.startAt))
      : []
  // ponytail: only the first joint session at that time is looked at; check each if two can ever overlap again.
  const joint = overlapping.find((item) => item.isJoint)
  const choirs = useChoirs()
  const gathered = useEventChoirs(isJoint ? eventId : undefined)
  const jointServing = useEventChoirs(joint?.eventId)
  const choirIds = isJoint ? (gathered.data ?? []).map((choir) => choir.choirId) : [ownChoirId]

  const own = overlapping.find((item) => item.choirId && choirIds.includes(item.choirId))
  const jointClashes = jointServing.data?.some((choir) => choirIds.includes(choir.choirId))
  const clash = own ?? (jointClashes ? joint : undefined)
  if (!clash) return null
  const choirName = choirs.data?.find((choir) => choir.id === clash.choirId)?.name ?? 'Ca đoàn'
  return (
    <Alert
      type="warning"
      showIcon
      style={{ marginBottom: spacing.md }}
      title={`${choirName} đã có buổi tập ${clash.isJoint ? 'chung ' : ''}${formatRehearsalTime(clash)}${clash.locationName ? ` (${clash.locationName})` : ''}. Vui lòng chọn giờ khác để lưu được.`}
    />
  )
}

/**
 * Create or edit a rehearsal (FE-26) as Harmonia-BE takes it: a new one belongs to one of the director's choirs (D8,
 * required, fixed afterwards); date and time required; program, worship location, songs and note (≤ 500) optional.
 * Editing saves the details, then the songs.
 */
export function RehearsalFormDrawer({
  open,
  programs,
  rehearsal,
  defaultProgramId,
  saving = false,
  onSubmit,
  onCancel,
}: Readonly<RehearsalFormDrawerProps>) {
  const [form] = Form.useForm<FormValues>()
  const locations = useCatalogOptions('worshipLocations')
  const choirs = useChoirs()
  const activeChoirs = (choirs.data ?? []).filter((choir) => choir.isActive)
  // `initialValues` is read once: a single choir that loads after the drawer opened is filled in here.
  const onlyChoirId = activeChoirs.length === 1 ? activeChoirs[0].id : undefined
  useEffect(() => {
    if (open && !rehearsal && onlyChoirId && !form.getFieldValue('choirId')) form.setFieldValue('choirId', onlyChoirId)
  }, [open, rehearsal, onlyChoirId, form])
  // The first field on open: the program.
  const programRef = useRef<RefSelectProps>(null)
  const eventId: string | undefined = Form.useWatch('eventId', form)
  // A session for a Mass ends before it (owner 2026-12-03), so days after the Mass cannot be picked (audit #7).
  const massDay = (() => {
    const program = programs.find(({ id }) => id === eventId)
    return program ? dayjs(massStartsAt(program)) : undefined
  })()
  // A session keeps a location switched off since, and a program no longer upcoming; both stay selectable.
  const locationOptions =
    rehearsal?.locationId && !locations.some((option) => option.value === rehearsal.locationId)
      ? [...locations, { value: rehearsal.locationId, label: rehearsal.locationName ?? '' }]
      : locations
  const programOptions = programs.map((program) => ({
    value: program.id,
    label: `${program.eventName} · ${formatProgramDate(program.date)}`,
  }))
  if (rehearsal?.eventId && !programs.some((program) => program.id === rehearsal.eventId)) {
    programOptions.push({ value: rehearsal.eventId, label: 'Lễ đã chọn trước đây' })
  }

  return (
    <FormDrawer
      isDirty={() => form.isFieldsTouched()}
      open={open}
      title={rehearsal ? 'Sửa buổi tập' : CREATE_REHEARSAL_LABEL}
      okText={rehearsal ? 'Lưu thay đổi' : 'Lên lịch buổi tập'}
      cancelText={CANCEL_LABEL}
      okButtonProps={{ htmlType: 'submit', loading: saving }}
      cancelButtonProps={{ disabled: saving }}
      onCancel={onCancel}
      initialFocusRef={programRef}
      size={component.drawer.md}
      destroyOnHidden
      drawerRender={(dom) => (
        <Form<FormValues>
          form={form}
          layout="vertical"
          initialValues={{
            choirId: activeChoirs.length === 1 ? activeChoirs[0].id : undefined,
            eventId: rehearsal ? rehearsal.eventId : defaultProgramId,
            date: rehearsal ? dayjs(rehearsal.startAt) : undefined,
            time: rehearsal ? [dayjs(rehearsal.startAt), dayjs(rehearsal.endAt)] : undefined,
            locationId: rehearsal?.locationId,
            songs: rehearsal?.songs.map((song) => ({ value: song.songId, label: song.songTitle })),
            songNotes: Object.fromEntries((rehearsal?.songs ?? []).map((song) => [song.songId, song.note])),
            note: rehearsal?.note,
          }}
          onFinish={(values) =>
            onSubmit({
              choirId: rehearsal ? rehearsal.choirId : newSessionChoir(values),
              isJoint: rehearsal ? rehearsal.isJoint : Boolean(values.isJoint && values.eventId),
              eventId: values.eventId,
              locationId: values.locationId,
              startAt: withTime(values.date, values.time[0]).toISOString(),
              endAt: withTime(values.date, values.time[1]).toISOString(),
              songs: (values.songs ?? []).map((song) => ({
                songId: song.value,
                songTitle: song.label,
                note: values.songNotes?.[song.value]?.trim() || undefined,
              })),
              note: values.note?.trim() || undefined,
            })
          }
        >
          {dom}
        </Form>
      )}
    >
      <section className="hm-form-section">
        <p className="hm-rubric">Ngữ cảnh buổi tập</p>
        {/* The program comes first: it limits the choirs and offers the joint session (form-input audit #6). */}
        <ProgramField rehearsal={rehearsal} options={programOptions} selectRef={programRef} />
        {!rehearsal && <JointField />}
        {!rehearsal && (
          <ChoirField activeChoirs={activeChoirs} loading={choirs.isPending} noChoir={choirs.isSuccess && activeChoirs.length === 0} />
        )}
      </section>
      <section className="hm-form-section">
        <p className="hm-rubric">Thời gian và địa điểm</p>
        <Flex wrap gap={spacing.md}>
          <Form.Item
            label="Ngày tập"
            name="date"
            dependencies={['eventId']}
            rules={[
              { required: true, message: 'Vui lòng chọn ngày tập.' },
              // A program chosen after the day: the day is the field to change, so it carries the error.
              {
                validator: (_, day?: Dayjs) =>
                  !day || !massDay || !day.isAfter(massDay, 'day')
                    ? Promise.resolve()
                    : Promise.reject(new Error(`Ngày tập phải trước hoặc trong ngày lễ (${massDay.format('DD/MM/YYYY')}).`)),
              },
            ]}
            style={{ flex: '1 1 180px' }}
          >
            <DatePicker
              {...PICKER_POPUP_PROPS}
              format="DD/MM/YYYY"
              placeholder="Chọn ngày"
              // No past start (REHEARSAL_START_IN_PAST, BE ac4a7bb, create only). Editing keeps a session's own day so
              // one under way can still be saved; BE 48b3a5d does not check an edit, so the Web does (audit A-2).
              disabledDate={(day) =>
                (day.isBefore(dayjs(), 'day') && !(rehearsal && day.isSame(dayjs(rehearsal.startAt), 'day'))) ||
                Boolean(massDay && day.isAfter(massDay, 'day'))
              }
              style={{ width: '100%' }}
            />
          </Form.Item>
          <Form.Item
            label="Thời gian"
            name="time"
            dependencies={['date', 'eventId']}
            rules={[
              { required: true, message: 'Vui lòng chọn giờ bắt đầu và kết thúc.' },
              {
                validator: (_, value?: [Dayjs, Dayjs]) =>
                  !value || value[1].isAfter(value[0])
                    ? Promise.resolve()
                    : Promise.reject(new Error('Giờ kết thúc phải sau giờ bắt đầu.')),
              },
              ({ getFieldValue }) => ({
                validator: (_, value?: [Dayjs, Dayjs]) => {
                  const date: Dayjs | undefined = getFieldValue('date')
                  const start = value && date && withTime(date, value[0])
                  // An edit may keep the saved start of a session under way, never move it to another past time.
                  return !start || start.isAfter(dayjs()) || (rehearsal && start.isSame(dayjs(rehearsal.startAt), 'minute'))
                    ? Promise.resolve()
                    : Promise.reject(new Error('Giờ bắt đầu phải sau thời điểm hiện tại.'))
                },
              }),
              // Owner 2026-12-03: a session for a Mass ends by the time the Mass begins. A program no longer in the
              // upcoming list (an older session being edited) has no date here and is not checked.
              ({ getFieldValue }) => ({
                validator: (_, value?: [Dayjs, Dayjs]) => {
                  const date: Dayjs | undefined = getFieldValue('date')
                  const program = programs.find(({ id }) => id === getFieldValue('eventId'))
                  return !value || !date || !program || !endsAfterMass(withTime(date, value[1]).toISOString(), program)
                    ? Promise.resolve()
                    : Promise.reject(
                        // Audit A-6: the Mass instant (parish time) shown on the same clock as the times typed above.
                        new Error(`Buổi tập phải kết thúc trước Thánh lễ (${dayjs(massStartsAt(program)).format('HH:mm [ngày] DD/MM/YYYY')}).`),
                      )
                },
              }),
            ]}
            style={{ flex: '1 1 220px' }}
          >
            <TimePicker.RangePicker {...PICKER_POPUP_PROPS} format="HH:mm" minuteStep={5} placeholder={['Bắt đầu', 'Kết thúc']} style={{ width: '100%' }} />
          </Form.Item>
        </Flex>
        <ClashNotice rehearsal={rehearsal} />
        <Form.Item label="Địa điểm" name="locationId">
          <Select {...SELECT_POPUP_PROPS} allowClear showSearch optionFilterProp="label" placeholder="Chọn nơi tập" options={locationOptions} />
        </Form.Item>
      </section>
      <section className="hm-form-section">
        <p className="hm-rubric">Nội dung tập</p>
        <SongsField />
        <Form.Item label="Ghi chú buổi tập" name="note" style={{ marginBottom: 0 }}>
          <Input.TextArea rows={3} maxLength={500} showCount placeholder="Nội dung chính hoặc dặn dò chung cho ca viên" />
        </Form.Item>
      </section>
    </FormDrawer>
  )
}
