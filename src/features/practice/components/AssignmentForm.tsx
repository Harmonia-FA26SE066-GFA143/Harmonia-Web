import { App, Button, Card, DatePicker, Flex, Input, Modal, Radio, Select, Typography, type SelectProps } from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { useEffect, useRef, useState } from 'react'
import { useBeforeUnload, useBlocker, useSearchParams } from 'react-router'
import { choirNotServingMessage, isActiveChoirMember, useChoirs, useEventChoirs, useMembersOfChoir } from '@/features/choirs'
import { useAllChoirMembers } from '@/features/members'
import { useSong, useSongMaterials, useSongs } from '@/features/music-library'
import { useSongList } from '@/features/song-lists'
import { vietnamNow } from '@/lib/api/dates'
import { useDebouncedValue } from '@/shared/hooks/useDebouncedValue'
import { matchesSearch } from '@/shared/utils/search'
import { useCatalogOptions } from '@/features/system-categories'
import { colors, spacing } from '@/styles/tokens'
import { useCreateAssignment, useUpcomingEvents } from '../hooks/usePractice'
import { practiceErrorMessage } from '../practiceErrors'
import { formatEventOption } from '../practiceFormat'
import { MaterialPicker } from './MaterialPicker'
import { enteredPassage, passageScores, type PassageValues } from '../passage'
import { PassageFields } from './PassageFields'
import { passageText, practiceKindLabels, practiceKindOptions, type AssignmentScope, type AssignmentValues } from '../types'
import { CANCEL_LABEL, CREATE_ASSIGNMENT_LABEL, EmptyCell, Form, Icon, PROGRAM_NOUN, SELECT_POPUP_PROPS, voicePartName } from '@/shared/ui'

interface FormValues extends Omit<AssignmentValues, 'dueDate' | keyof PassageValues>, PassageValues {
  dueDate?: Dayjs
}

export interface AssignmentFormProps {
  onCancel: () => void
  onCreated: (title: string) => void
}

const muted = { color: colors.textMuted }

const scopeOptions: { value: AssignmentScope; label: string }[] = [
  { value: 'all', label: 'Cả ca đoàn' },
  { value: 'skillGroup', label: 'Theo kỹ năng' },
  { value: 'individual', label: 'Từng ca viên' },
]

/**
 * How many will be notified, when it can be known: the choir's members, the ones picked, or the choir's members
 * holding one of the chosen skills (the backend matches them; `withSkill` is the same count worked out here).
 */
function recipientCount(scope: AssignmentScope | undefined, choirSize?: number, picked?: string[], withSkill?: number) {
  if (scope === 'all') return choirSize
  if (scope === 'individual') return picked?.length
  return withSkill
}

/** The recipients in words, for the summary. */
function recipientText(scope: AssignmentScope | undefined, count: number | undefined, skillNames: string[]) {
  if (scope === 'skillGroup') {
    if (skillNames.length === 0) return 'Chưa chọn kỹ năng'
    const who = count === undefined ? 'Ca viên' : `${count} ca viên`
    return `${who} có kỹ năng ${skillNames.join(', ')}`
  }
  if (count === undefined) return <EmptyCell text="Chưa chọn" />
  return scope === 'all' ? `${count} ca viên (cả ca đoàn)` : `${count} ca viên`
}

/** The due date, with the days left while it is ahead. */
function dueSummary(dueDate?: Dayjs) {
  if (!dueDate) return <EmptyCell text="Chưa chọn" />
  const when = dueDate.format('HH:mm DD/MM/YYYY')
  const daysLeft = Math.ceil(dueDate.diff(dayjs(), 'day', true))
  return daysLeft >= 0 ? `${when} · còn ${daysLeft} ngày` : when
}

/** The send button names its effect when the number is known. */
const submitLabel = (count?: number) => (count ? `Giao bài cho ${count} ca viên` : CREATE_ASSIGNMENT_LABEL)

/**
 * Gives a practice assignment (FE-41; `CreatePracticeAssignmentRequestValidator`) to one of the director's choirs (D8,
 * required): event, song and materials (several since BE 718696c) are optional, the due date is in the future, and the members are the whole
 * choir, its members with chosen skills or chosen members of it. The backend notifies them; the assignment then
 * appears under "Bài đã giao".
 */
export function AssignmentForm({ onCancel, onCreated }: Readonly<AssignmentFormProps>) {
  const { message } = App.useApp()
  const [params] = useSearchParams()
  const urlProgramId = params.get('programId') ?? params.get('eventId') ?? undefined
  const [form] = Form.useForm<FormValues>()
  const scope = Form.useWatch('scope', form)
  const kind = Form.useWatch('kind', form) ?? 'Any'
  const songId = Form.useWatch('songId', form)
  const choirId = Form.useWatch('choirId', form)
  const create = useCreateAssignment()
  const events = useUpcomingEvents()
  // The library is searched on the server, like the rehearsal form: a page of titles never holds a whole library.
  const [songSearch, setSongSearch] = useState('')
  const songs = useSongs({ search: useDebouncedValue(songSearch) }, { pageNumber: 1, pageSize: 50 })
  const urlSongId = params.get('songId') ?? undefined
  // A song chosen earlier or named in the link may not be on the searched page; its title is kept apart.
  const linkedSong = useSong(urlSongId ?? '', Boolean(urlSongId))
  const [pickedSong, setPickedSong] = useState<{ value: string; label: string }>()
  const materials = useSongMaterials(songId ?? '')
  const skills = useCatalogOptions('skills')
  const choirs = useChoirs()
  const activeChoirs = (choirs.data ?? []).filter((choir) => choir.isActive)
  // The only choir the director leads; with several, the director picks one. The form reads `initialValues` once, usually
  // before the choirs have loaded, so the field is filled when they arrive, unless the director already chose.
  const defaultChoirId = activeChoirs.length === 1 ? activeChoirs[0].id : undefined
  useEffect(() => {
    if (defaultChoirId && !form.getFieldValue('choirId')) form.setFieldValue('choirId', defaultChoirId)
  }, [defaultChoirId, form])
  const members = useMembersOfChoir(choirId)
  // Only active members receive an assignment (PracticeAssignmentService.cs:59-60); naming another refuses the whole
  // request with MEMBER_NOT_FOUND (:110-114), so they are neither offered nor counted.
  const activeMembers = members.data?.filter(isActiveChoirMember)
  const eventId = Form.useWatch('eventId', form)
  const servingChoirs = useEventChoirs(eventId)
  const dueDate = Form.useWatch('dueDate', form)
  const materialIds = Form.useWatch('materialIds', form)
  const scores = passageScores(materials.data, materialIds)
  const fromMeasure = Form.useWatch('fromMeasure', form)
  const toMeasure = Form.useWatch('toMeasure', form)
  const skillIds = Form.useWatch('skillIds', form)
  const memberIds = Form.useWatch('memberIds', form)
  const skillNames = (skills ?? []).filter((skill) => skillIds?.includes(String(skill.value))).map((skill) => skill.label)
  // Every active profile (all pages), so the skill count holds beyond 100 members (B54).
  const profiles = useAllChoirMembers()
  const skillsOf = new Map((profiles.data ?? []).map((member) => [member.id, member.skills]))
  const withSkill =
    activeMembers && profiles.data && skillNames.length > 0
      ? activeMembers.filter((member) => skillsOf.get(member.memberId)?.some((name) => skillNames.includes(voicePartName(name)))).length
      : undefined
  const recipients = recipientCount(scope, activeMembers?.length, memberIds, withSkill)
  const choirName = activeChoirs.find((choir) => choir.id === choirId)?.name
  // The songs of the chosen event's list come first: they are what the choir prepares for it.
  const eventSongList = useSongList(eventId ?? '', { enabled: Boolean(eventId) })
  const eventSongs = [...new Map((eventSongList.data?.items ?? []).map((item) => [item.songId, { value: item.songId, label: item.songTitle }])).values()]
  const librarySongs = (songs.data?.items ?? []).map((song) => ({ value: song.id, label: song.title }))
  const chosenSong =
    [pickedSong, ...eventSongs, ...librarySongs].find((option) => option?.value === songId) ??
    (linkedSong.data && linkedSong.data.id === songId ? { value: linkedSong.data.id, label: linkedSong.data.title } : undefined)
  const inEvent = new Set(eventSongs.map((option) => option.value))
  const shownEventSongs = eventSongs.filter((option) => matchesSearch(songSearch, option.label))
  const otherSongs = [
    ...(chosenSong && !inEvent.has(chosenSong.value) && !librarySongs.some((option) => option.value === chosenSong.value) ? [chosenSong] : []),
    ...librarySongs.filter((option) => !inEvent.has(option.value)),
  ]
  const songOptions: SelectProps['options'] = shownEventSongs.length > 0 ? [{ label: 'Trong danh sách của lễ', options: shownEventSongs }, { label: 'Kho bài hát', options: otherSongs }] : otherSongs
  const songTitle = chosenSong?.label
  const event = events.data?.find((item) => item.id === eventId)
  // The event's date and time are parish wall clock (UTC+7); read as that instant, then shown on the user's clock like
  // the due date picker (audit A-6).
  const eventStart = event ? dayjs(`${event.eventDate}T${event.time.slice(0, 5)}:00+07:00`) : undefined
  const beforeEventPreset = eventStart?.subtract(1, 'day').hour(21).minute(0).second(0).millisecond(0)
  const canSuggestBeforeEvent = Boolean(beforeEventPreset && beforeEventPreset.isAfter(dayjs()))
  const at21 = (days: number) => dayjs().add(days, 'day').hour(21).minute(0).second(0).millisecond(0)
  const dayPresets = [
    { label: 'Tối mai · 21:00', target: at21(1) },
    { label: '+3 ngày · 21:00', target: at21(3) },
    { label: '+7 ngày · 21:00', target: at21(7) },
  ]

  const applyDuePreset = (target: Dayjs) => {
    form.setFieldValue('dueDate', target)
    form.setFields([{ name: 'dueDate', errors: [] }])
    // setFieldValue is not an edit to the form, so the leave warning is told here (form-input audit A3).
    setDirty(true)
  }

  // A whole page of choices: leaving it with some made asks first, as the song-list proposal does. `saved` lets the
  // navigation after a successful create through before the cleared `dirty` has re-rendered.
  const [dirty, setDirty] = useState(false)
  const saved = useRef(false)
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) => dirty && !saved.current && currentLocation.pathname !== nextLocation.pathname,
  )
  useBeforeUnload((event) => {
    if (dirty && !saved.current) event.preventDefault()
  })

  const resetForm = () => {
    setDirty(false)
    form.resetFields()
    // `initialValues` may have been read before the choir query completed, so restore the asynchronous default too.
    if (defaultChoirId) form.setFieldValue('choirId', defaultChoirId)
  }

  const handleFinish = ({ dueDate, fromMeasure, toMeasure, referenceMaterialId, ...values }: FormValues) => {
    if (!dueDate || create.isPending) return
    // The backend would save it and notify nobody, and an assignment cannot be withdrawn afterwards.
    if (recipients === 0) {
      message.warning(
        values.scope === 'all'
          ? 'Ca đoàn này chưa có ca viên nào, nên chưa giao bài được.'
          : 'Chưa có ca viên nào trong ca đoàn có kỹ năng đã chọn. Vui lòng chọn kỹ năng khác hoặc giao cho từng ca viên.',
      )
      return
    }
    create.mutate(
      {
        ...values,
        ...enteredPassage({ fromMeasure, toMeasure, referenceMaterialId }, scores),
        title: values.title.trim(),
        instruction: values.instruction?.trim() || undefined,
        skillIds: values.scope === 'skillGroup' ? values.skillIds : undefined,
        memberIds: values.scope === 'individual' ? values.memberIds : undefined,
        dueDate: dueDate.toISOString(),
      },
      {
        onSuccess: () => {
          message.success('Đã giao bài tập. Ca viên sẽ nhận được thông báo.')
          saved.current = true
          setDirty(false)
          onCreated(values.title.trim())
        },
        onError: (error) => message.error(practiceErrorMessage(error, 'Không thể giao bài tập. Vui lòng thử lại.')),
      },
    )
  }

  return (
    <Form<FormValues>
      form={form}
      layout="vertical"
      initialValues={{ scope: 'all', kind: 'Any', eventId: urlProgramId, songId: params.get('songId') ?? undefined, choirId: defaultChoirId }}
      onFinish={handleFinish}
      onValuesChange={() => setDirty(true)}
    >
      <Modal
        open={blocker.state === 'blocked'}
        title="Rời khỏi trang giao bài?"
        okText="Rời khỏi trang"
        cancelText="Ở lại"
        okButtonProps={{ danger: true }}
        onOk={() => blocker.proceed?.()}
        onCancel={() => blocker.reset?.()}
      >
        Các lựa chọn chưa giao sẽ mất.
      </Modal>
      <div className="hm-split hm-split--assign">
        <Card>
          <section className="hm-form-section">
            <p className="hm-rubric">1. Lễ và ca đoàn</p>
            {/* The program comes first: it limits which choirs may take the assignment (form-input audit #6). */}
            <div className="hm-form-row-2">
            <Form.Item
              label={PROGRAM_NOUN}
              name="eventId"
              // Audit G12: a failed load is said, with a retry, instead of an empty list that reads as "no programs".
              extra={
                events.isError ? (
                  <span>
                    Không tải được danh sách lễ.{' '}
                    <Button type="link" size="small" style={{ padding: 0 }} loading={events.isFetching} onClick={() => events.refetch()}>
                      Thử lại
                    </Button>
                  </span>
                ) : (
                  'Các lễ sắp tới đã công bố.'
                )
              }
            >
              <Select
                {...SELECT_POPUP_PROPS}
                allowClear
                showSearch
                optionFilterProp="label"
                placeholder="Không gắn với lễ"
                loading={events.isPending}
                status={events.isError ? 'error' : undefined}
                // A program already celebrated today leaves no valid due date (after now, before its Mass).
                options={(events.data ?? [])
                  .filter((item) => item.id === eventId || `${item.eventDate}T${item.time.slice(0, 5)}` > vietnamNow())
                  .map((item) => ({
                    value: item.id,
                    label: formatEventOption(item),
                  }))}
              />
            </Form.Item>
            <Form.Item
              label="Ca đoàn"
              name="choirId"
              dependencies={['eventId']}
              rules={[
                { required: true, message: 'Vui lòng chọn ca đoàn.' },
                { validator: (_, value?: string) => {
                  const problem = choirNotServingMessage(value, servingChoirs.data)
                  return problem ? Promise.reject(new Error(problem)) : Promise.resolve()
                } },
              ]}
              extra={
                choirs.isSuccess && activeChoirs.length === 0
                  ? 'Bạn chưa phụ trách ca đoàn nào đang hoạt động. Quản trị viên phân công Ca trưởng cho ca đoàn.'
                  : 'Bài tập chỉ giao cho ca viên của ca đoàn này; nếu gắn lễ, ca đoàn phải phục vụ lễ đó.'
              }
            >
              <Select
                {...SELECT_POPUP_PROPS}
                placeholder="Chọn ca đoàn"
                loading={choirs.isPending}
                onChange={() => {
                  // Members belong to one choir; the ones picked are dropped, and the director is told (audit #5).
                  if (form.getFieldValue('memberIds')?.length) message.info('Đã bỏ các ca viên đã chọn vì đổi ca đoàn.')
                  form.setFieldValue('memberIds', undefined)
                }}
                // A choir not serving the chosen program is named so and cannot be picked (audit #6).
                options={activeChoirs.map((choir) => {
                  const notServing = Boolean(choirNotServingMessage(choir.id, servingChoirs.data))
                  return { value: choir.id, label: notServing ? `${choir.name} (không phục vụ lễ này)` : choir.name, disabled: notServing }
                })}
              />
            </Form.Item>
            </div>
          </section>
          <section className="hm-form-section">
            <p className="hm-rubric">2. Nội dung luyện tập</p>
            <div className="hm-form-row-2">
              <Form.Item
                label="Tiêu đề"
                name="title"
                rules={[
                  { required: true, whitespace: true, message: 'Vui lòng nhập tiêu đề.' },
                  { max: 200, message: 'Tiêu đề tối đa 200 ký tự.' },
                ]}
              >
                <Input placeholder="Ví dụ: Tập bè Tenor bài Con Bước Lên Bàn Thờ" />
              </Form.Item>
              <Form.Item label="Bài hát" name="songId">
                <Select
                  {...SELECT_POPUP_PROPS}
                  allowClear
                  showSearch
                  filterOption={false}
                  onSearch={setSongSearch}
                  placeholder="Gõ tên bài để tìm trong kho"
                  loading={songs.isFetching}
                  onChange={(value?: string) => {
                    const nextSong = value ? [...eventSongs, ...librarySongs].find((option) => option.value === value) : undefined
                    setPickedSong(nextSong)
                    setSongSearch('')
                    // Materials belong to one song; the ones picked are dropped, and the director is told (audit A4).
                    if (form.getFieldValue('materialIds')?.length) message.info('Đã bỏ các tài liệu đã chọn vì đổi bài hát.')
                    form.setFieldValue('materialIds', undefined)
                  }}
                  options={songOptions}
                />
              </Form.Item>
            </div>
            {songId && materials.isPending && <Typography.Paragraph style={muted}>Đang tải tài liệu của bài…</Typography.Paragraph>}
            {songId && materials.isError && <Typography.Paragraph type="danger">Không thể tải tài liệu của bài hát.</Typography.Paragraph>}
            {songId && materials.data?.length === 0 && (
              <Typography.Paragraph style={muted}>Bài hát chưa có bản nhạc hay âm thanh mẫu; bạn có thể tải lên trong Kho bài hát.</Typography.Paragraph>
            )}
            {songId && !!materials.data?.length && (
              <Form.Item
                label="Tài liệu gửi kèm"
                name="materialIds"
                extra="Chọn một hoặc nhiều tài liệu, ví dụ bản nhạc và âm thanh mẫu. Bản nhạc và âm thanh của bài dành cho cả ca đoàn hoặc cho kỹ năng của ca viên vẫn hiện trong mục tài liệu trên ứng dụng của ca viên."
              >
                <MaterialPicker materials={materials.data} />
              </Form.Item>
            )}
            <PassageFields scores={scores} />
            <Form.Item label="Hướng dẫn" name="instruction" rules={[{ max: 1000, message: 'Tối đa 1000 ký tự.' }]}>
              <Input.TextArea rows={3} showCount maxLength={1000} placeholder="Ví dụ: Nghe kỹ đoạn chuyển giọng ở câu 2 và giữ đều nhịp." />
            </Form.Item>
            <Form.Item label="Loại bài tập" name="kind" extra="Quyết định cách đánh giá tự động bản thu. “Không chỉ định” dựa theo kỹ năng của ca viên; “Khác” (đọc Thánh vịnh, bắt nhịp…) không đánh giá tự động.">
              <Radio.Group optionType="button" buttonStyle="solid" options={practiceKindOptions} />
            </Form.Item>
          </section>
          <section className="hm-form-section">
            <p className="hm-rubric">3. Người nhận</p>
            <Form.Item label="Giao cho" name="scope">
              <Radio.Group optionType="button" buttonStyle="solid" options={scopeOptions} />
            </Form.Item>
            {scope === 'skillGroup' && (
              <Form.Item label="Kỹ năng" name="skillIds" rules={[{ required: true, message: 'Vui lòng chọn ít nhất một kỹ năng.' }]}>
                <Select {...SELECT_POPUP_PROPS} mode="multiple" showSearch optionFilterProp="label" placeholder="Chọn kỹ năng" options={skills} />
              </Form.Item>
            )}
            {scope === 'individual' && (
              <Form.Item label="Ca viên" name="memberIds" rules={[{ required: true, message: 'Vui lòng chọn ít nhất một ca viên.' }]}>
                <Select
                  {...SELECT_POPUP_PROPS}
                  mode="multiple"
                  showSearch
                  optionFilterProp="label"
                  placeholder={choirId ? 'Chọn ca viên của ca đoàn' : 'Chọn ca đoàn trước'}
                  disabled={!choirId}
                  loading={Boolean(choirId) && members.isPending}
                  options={(activeMembers ?? []).map((member) => ({ value: member.memberId, label: member.fullName }))}
                />
              </Form.Item>
            )}
          </section>
          <section className="hm-form-section">
            <p className="hm-rubric">4. Hạn gửi bản thu</p>
            <Form.Item
              label="Hạn gửi bản thu"
              name="dueDate"
              style={{ marginBottom: spacing.xs }}
              dependencies={['eventId']}
              rules={[
                { required: true, message: 'Vui lòng chọn hạn gửi bản thu.' },
                {
                  validator: (_, value?: Dayjs) =>
                    !value || value.isAfter(dayjs()) ? Promise.resolve() : Promise.reject(new Error('Hạn gửi bản thu phải sau thời điểm hiện tại.')),
                },
                {
                  // BE 47a05a9: refused with PRACTICE_DUE_DATE_AFTER_EVENT (PracticeAssignmentService.cs:359-361).
                  validator: (_, value?: Dayjs) =>
                    !value || !eventStart || !value.isAfter(eventStart)
                      ? Promise.resolve()
                      : Promise.reject(new Error(`Hạn gửi bản thu phải trước giờ cử hành của lễ đã chọn (${eventStart.format('HH:mm DD/MM/YYYY')}).`)),
                },
              ]}
            >
              <DatePicker
                getPopupContainer={SELECT_POPUP_PROPS.getPopupContainer}
                placement="bottomLeft"
                showTime={{ format: 'HH:mm', minuteStep: 5 }}
                format="DD/MM/YYYY HH:mm"
                placeholder="Chọn ngày giờ"
                // Days after the chosen program's Mass cannot be picked (PRACTICE_DUE_DATE_AFTER_EVENT, audit #7).
                disabledDate={(date) => date.isBefore(dayjs(), 'day') || Boolean(eventStart && date.isAfter(eventStart, 'day'))}
                style={{ width: '100%', maxWidth: 260 }}
              />
            </Form.Item>
            <div className="hm-quick-picks">
              <Typography.Text style={{ ...muted, fontSize: 12 }}>Chọn nhanh:</Typography.Text>
              {/* A preset past the program's Mass would only fill an error, so it is not offered (audit #7). */}
              {dayPresets
                .filter(({ target }) => !eventStart || !target.isAfter(eventStart))
                .map(({ label, target }) => (
                  <Button key={label} size="small" onClick={() => applyDuePreset(target)}>
                    {label}
                  </Button>
                ))}
              {canSuggestBeforeEvent && beforeEventPreset && (
                <Button size="small" onClick={() => applyDuePreset(beforeEventPreset)}>
                  Trước lễ 1 ngày · 21:00
                </Button>
              )}
            </div>
          </section>
        </Card>
        <Card className="hm-assign-summary">
          <section aria-label="Kiểm tra trước khi giao">
            <p className="hm-rubric">5. Kiểm tra và giao</p>
            <dl className="hm-facts hm-assignment-review">
              <dt>Ca đoàn</dt>
              <dd>{choirName ?? 'Chưa chọn'}</dd>
              <dt>Người nhận</dt>
              <dd>{recipientText(scope, recipients, skillNames)}</dd>
              <dt>Bài hát</dt>
              <dd>{songTitle ?? 'Không gắn bài hát'}</dd>
              <dt>Loại bài tập</dt>
              <dd>{practiceKindLabels[kind]}</dd>
              <dt>Tài liệu</dt>
              <dd>{materialIds?.length ? `${materialIds.length} tài liệu gửi kèm` : 'Không gửi kèm'}</dd>
              {scores.length > 0 && (
                <>
                  <dt>Đoạn tập</dt>
                  <dd>{passageText({ fromMeasure, toMeasure }) ?? 'Cả bài'}</dd>
                </>
              )}
              <dt>Hạn gửi bản thu</dt>
              <dd>{dueSummary(dueDate)}</dd>
              <dt>Lễ</dt>
              <dd>{event ? formatEventOption(event) : 'Không gắn lễ'}</dd>
            </dl>
            <Typography.Paragraph style={{ ...muted, marginTop: spacing.md }}>
              Ca viên nhận được thông báo ngay sau khi bài được giao.
            </Typography.Paragraph>
          </section>
          <Flex vertical gap={spacing.sm}>
            <Button type="primary" block htmlType="submit" icon={<Icon name="send" />} loading={create.isPending}>
              {submitLabel(recipients)}
            </Button>
            <Flex gap={spacing.sm}>
              <Button block onClick={resetForm} disabled={create.isPending}>
                Xoá nội dung
              </Button>
              <Button block onClick={onCancel} disabled={create.isPending}>
                {CANCEL_LABEL}
              </Button>
            </Flex>
          </Flex>
        </Card>
      </div>
    </Form>
  )
}
