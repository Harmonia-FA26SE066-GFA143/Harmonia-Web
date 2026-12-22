import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import dayjs from 'dayjs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as choirsApi from '@/features/choirs/api/choirsApi'
import * as categoriesApi from '@/features/system-categories/api/categoriesApi'
import { ApiError } from '@/lib/api/errors'
import { renderPage } from '@/test/renderPage'
import * as eventsApi from '../api/eventsApi'
import * as liturgicalDaysApi from '../api/liturgicalDaysApi'
import type { LiturgicalEvent } from '../types'
import { CreateProgramPage } from './CreateProgramPage'

// A day ahead of the clock: the form, like the backend, refuses a date already passed (LITURGICAL_EVENT_ALREADY_PASSED).
const future = dayjs().add(30, 'day').format('YYYY-MM-DD')

const route = '/priest/programs/new'

// These four tests fill the real form: a TimePicker and up to three Ant Design selects, each of which renders its popup in
// jsdom with React in development mode inside StrictMode. That is CPU work, not waiting (about 1.2–1.6 s alone, measured
// per step, no timer or request in it), so with several test files sharing the processor it grows past the 5 s default
// (3.7 s with four runs at once, 5.8 s before the label queries below). Their own limit, not a global one; nothing is
// relaxed in what they check.
const FILL_FORM_TIMEOUT_MS = 15_000

const created: LiturgicalEvent = {
  id: 'new-1',
  date: future,
  time: '18:30',
  locationId: 'loc-1',
  locationName: 'Nhà thờ chính',
  massTypeId: 'mass-1',
  status: 'draft',
}

beforeEach(() => {
  vi.spyOn(categoriesApi, 'listLookup').mockImplementation(async (kind) =>
    kind === 'worshipLocations'
      ? [{ id: 'loc-1', name: 'Nhà thờ chính' }]
      : kind === 'massTypes'
        ? [{ id: 'mass-1', name: 'Thánh lễ Chúa Nhật' }]
        : kind === 'seasons'
          ? [{ id: 's-ot', name: 'Mùa Thường Niên' }]
          : [],
  )
  vi.spyOn(categoriesApi, 'listMassSchedules').mockResolvedValue([])
  // No year synced unless a test says so: nothing is suggested.
  vi.spyOn(liturgicalDaysApi, 'listLiturgicalDays').mockResolvedValue([])
  vi.spyOn(choirsApi, 'listChoirs').mockResolvedValue([
    { id: 'choir-1', name: 'Ca đoàn Cecilia', isActive: true, directorId: 'u1' },
    { id: 'choir-off', name: 'Ca đoàn cũ', isActive: false },
  ])
})

afterEach(() => {
  vi.restoreAllMocks()
})

// Fields are found by their label, not `getByRole('combobox', { name })`: the role query works out the accessible name of
// every candidate through jsdom's getComputedStyle against Ant Design's injected rules, 130–180 ms per call here (the
// label query takes 2–4 ms), which is what pushed these tests past 5 s when several test files ran at once. Each label
// is still the field's own (`<label for>` must point at the input), so a field that lost its label fails here too. What a
// role query would also prove, that the element is a combobox or a text box, is read straight off the element it found
// (an attribute or a tag: microseconds), so a field that stopped being one fails here as well.
const TEXT_BOX = 'input:not([type]), input[type="text"], textarea'
function field(label: string, role: 'combobox' | 'textbox' = 'textbox') {
  const element = screen.getByLabelText(label)
  if (role === 'combobox') expect(element).toHaveAttribute('role', 'combobox')
  else expect(element.matches(TEXT_BOX)).toBe(true)
  return element
}

async function choose(label: string, option: string) {
  fireEvent.mouseDown(field(label, 'combobox'))
  fireEvent.click(await screen.findByTitle(option))
}

function enterTime(value: string) {
  const input = screen.getByPlaceholderText('Chọn giờ')
  fireEvent.mouseDown(input)
  fireEvent.change(input, { target: { value } })
  fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' })
}

describe('CreateProgramPage', () => {
  it('requires date, time, place, a Mass or ceremony type and a serving choir', async () => {
    const create = vi.spyOn(eventsApi, 'createEvent')
    // With two active choirs nothing is chosen for the Priest.
    vi.mocked(choirsApi.listChoirs).mockResolvedValue([
      { id: 'choir-1', name: 'Ca đoàn Cecilia', isActive: true, directorId: 'u1' },
      { id: 'choir-2', name: 'Ca đoàn Têrêsa', isActive: true, directorId: 'u1' },
    ])
    renderPage(<CreateProgramPage />, route)

    fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }))

    expect(await screen.findByText('Vui lòng chọn ngày cử hành.')).toBeInTheDocument()
    expect(screen.getByText('Vui lòng chọn giờ.')).toBeInTheDocument()
    expect(screen.getByText('Vui lòng chọn nơi cử hành.')).toBeInTheDocument()
    expect(screen.getByText('Vui lòng chọn loại Thánh lễ hoặc loại nghi thức.')).toBeInTheDocument()
    expect(screen.getByText('Vui lòng chọn ít nhất một ca đoàn phục vụ.')).toBeInTheDocument()
    expect(create).not.toHaveBeenCalled()
  }, FILL_FORM_TIMEOUT_MS)

  it('creates a draft with the date preselected from the calendar and opens it', async () => {
    const create = vi.spyOn(eventsApi, 'createEvent').mockResolvedValue(created)
    renderPage(<CreateProgramPage />, route, `${route}?date=${future}`)

    expect(screen.getByDisplayValue(dayjs(future).format('DD/MM/YYYY'))).toBeInTheDocument()
    enterTime('18:30')
    await choose('Nơi cử hành', 'Nhà thờ chính')
    await choose('Loại Thánh lễ', 'Thánh lễ Chúa Nhật')
    // A switched-off choir cannot serve a new event; the only active choir is already chosen, as serving and lead.
    fireEvent.mouseDown(field('Ca đoàn phục vụ', 'combobox'))
    expect(screen.queryByTitle('Ca đoàn cũ')).toBeNull()
    expect(await screen.findAllByTitle('Ca đoàn Cecilia')).not.toHaveLength(0)
    fireEvent.change(field('Tiêu đề'), { target: { value: '  Lễ Bổn mạng ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }))

    await waitFor(() =>
      expect(create.mock.calls[0]?.[0]).toEqual({
        date: future,
        time: '18:30',
        locationId: 'loc-1',
        massTypeId: 'mass-1',
        ceremonyTypeId: undefined,
        seasonId: undefined,
        categoryId: undefined,
        title: 'Lễ Bổn mạng',
        specialRequirements: undefined,
        choirIds: ['choir-1'],
        leadChoirId: 'choir-1',
        isPublished: false,
      }),
    )
    expect(await screen.findByTestId('location')).toHaveTextContent('/priest/programs/new-1')
  }, FILL_FORM_TIMEOUT_MS)

  it('fills title, season and Mass type from the synced calendar of the day, and keeps what the Priest typed', async () => {
    vi.mocked(categoriesApi.listLookup).mockImplementation(async (kind) =>
      kind === 'worshipLocations'
        ? [{ id: 'loc-1', name: 'Nhà thờ chính' }]
        : kind === 'massTypes'
          ? [{ id: 'mass-1', name: 'Lễ Chúa nhật' }, { id: 'mass-feast', name: 'Lễ kính' }]
          : kind === 'seasons'
            ? [{ id: 's-advent', name: 'Mùa Vọng', calendarKey: 'Advent' }, { id: 's-christmas', name: 'Mùa Giáng Sinh', calendarKey: 'Christmas' }]
            : [],
    )
    vi.mocked(liturgicalDaysApi.listLiturgicalDays).mockResolvedValue([
      { date: future, celebrationName: 'Thánh Gia Thất', rank: 'Lễ kính', rankKey: 'Feast', seasonKey: 'Christmas', seasonName: 'Mùa Giáng Sinh' },
    ])
    const create = vi.spyOn(eventsApi, 'createEvent').mockResolvedValue(created)
    renderPage(<CreateProgramPage />, route, `${route}?date=${future}`)

    await waitFor(() => expect(field('Tiêu đề')).toHaveValue('Thánh Gia Thất'))
    expect(screen.getByTitle('Mùa Giáng Sinh')).toBeInTheDocument()
    expect(screen.getByTitle('Lễ kính')).toBeInTheDocument()
    // A title of the Priest's own is not replaced when the time changes the suggestion.
    fireEvent.change(field('Tiêu đề'), { target: { value: 'Lễ Bổn mạng gia đình' } })
    enterTime('08:00')
    await choose('Nơi cử hành', 'Nhà thờ chính')
    fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }))

    await waitFor(() =>
      expect(create.mock.calls[0]?.[0]).toMatchObject({ title: 'Lễ Bổn mạng gia đình', seasonId: 's-christmas', massTypeId: 'mass-feast' }),
    )
  }, FILL_FORM_TIMEOUT_MS)

  it('tells which season the backend filled in when none was chosen', async () => {
    vi.spyOn(eventsApi, 'createEvent').mockResolvedValue({ ...created, seasonId: 's-ot' })
    renderPage(<CreateProgramPage />, route, `${route}?date=${future}`)

    expect(screen.getByText(/hoặc theo khoảng ngày của danh mục mùa/)).toBeInTheDocument()
    enterTime('18:30')
    await choose('Nơi cử hành', 'Nhà thờ chính')
    await choose('Loại Thánh lễ', 'Thánh lễ Chúa Nhật')
    fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }))

    expect(await screen.findByText('Đã tạo bản nháp lễ, mùa phụng vụ được điền là Mùa Thường Niên.')).toBeInTheDocument()
  }, FILL_FORM_TIMEOUT_MS)

  it('saves a draft when the form is submitted after a refused "Tạo và công bố"', async () => {
    const create = vi.spyOn(eventsApi, 'createEvent').mockResolvedValue(created)
    renderPage(<CreateProgramPage />, route, `${route}?date=${future}`)

    // The publish click fails validation, so it must not leave the form in publish mode.
    fireEvent.click(screen.getByRole('button', { name: 'Tạo và công bố' }))
    expect(await screen.findByText('Vui lòng chọn giờ.')).toBeInTheDocument()
    enterTime('18:30')
    await choose('Nơi cử hành', 'Nhà thờ chính')
    await choose('Loại Thánh lễ', 'Thánh lễ Chúa Nhật')
    // Enter in a field submits the form without either button's click.
    const form = document.getElementById('priest-create-event-form')
    expect(form).not.toBeNull()
    fireEvent.submit(form as HTMLFormElement)

    await waitFor(() => expect(create.mock.calls[0]?.[0]).toMatchObject({ isPublished: false }))
  }, FILL_FORM_TIMEOUT_MS)

  it('fills time, place, Mass type and title from a weekly Mass time of the chosen day (audit C-3)', async () => {
    const weekday = (['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const)[dayjs(future).day()]
    vi.spyOn(categoriesApi, 'listMassSchedules').mockResolvedValue([
      { id: 'ms-1', dayOfWeek: weekday, time: '07:00', massTypeId: 'mass-1', locationId: 'loc-1', title: 'Lễ sáng', isActive: true },
      { id: 'ms-off', dayOfWeek: weekday, time: '05:00', massTypeId: 'mass-1', locationId: 'loc-1', title: 'Lễ đã ngưng', isActive: false },
    ])
    const create = vi.spyOn(eventsApi, 'createEvent').mockResolvedValue(created)
    renderPage(<CreateProgramPage />, route, `${route}?date=${future}`)

    fireEvent.click(await screen.findByRole('button', { name: '07:00 · Lễ sáng · Nhà thờ chính' }))
    expect(screen.queryByRole('button', { name: /Lễ đã ngưng/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }))

    await waitFor(() =>
      expect(create.mock.calls[0]?.[0]).toMatchObject({ time: '07:00', locationId: 'loc-1', massTypeId: 'mass-1', title: 'Lễ sáng' }),
    )
  }, FILL_FORM_TIMEOUT_MS)

  it('says to choose a season here when publishing finds none (audit B-1)', async () => {
    vi.spyOn(eventsApi, 'createEvent').mockRejectedValue(new ApiError(400, { code: 'LITURGICAL_EVENT_SEASON_REQUIRED' }))
    renderPage(<CreateProgramPage />, route, `${route}?date=${future}`)

    enterTime('18:30')
    await choose('Nơi cử hành', 'Nhà thờ chính')
    await choose('Loại Thánh lễ', 'Thánh lễ Chúa Nhật')
    fireEvent.click(screen.getByRole('button', { name: 'Tạo và công bố' }))

    expect(
      await screen.findByText('Không tìm được mùa phụng vụ theo lịch cho ngày này. Vui lòng chọn mùa phụng vụ rồi bấm “Tạo và công bố” lại.'),
    ).toBeInTheDocument()
  }, FILL_FORM_TIMEOUT_MS)

  it('explains a taken slot and keeps the entered values', async () => {
    vi.spyOn(eventsApi, 'createEvent').mockRejectedValue(new ApiError(409, { code: 'LITURGICAL_EVENT_SLOT_TAKEN' }))
    renderPage(<CreateProgramPage />, route, `${route}?date=${future}`)

    enterTime('18:30')
    await choose('Nơi cử hành', 'Nhà thờ chính')
    await choose('Loại Thánh lễ', 'Thánh lễ Chúa Nhật')
    fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }))

    expect(await screen.findByText('Đã có lễ khác trùng ngày, giờ và nơi cử hành. Vui lòng chọn thời gian hoặc nơi cử hành khác.')).toBeInTheDocument()
    expect(screen.getByDisplayValue(dayjs(future).format('DD/MM/YYYY'))).toBeInTheDocument()
  }, FILL_FORM_TIMEOUT_MS)

  it('asks before leaving with unsaved input', async () => {
    renderPage(<CreateProgramPage />, route)

    fireEvent.change(field('Tiêu đề'), { target: { value: 'Lễ Bổn mạng' } })
    fireEvent.click(screen.getByRole('button', { name: 'Hủy' }))

    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('Rời khỏi trang thêm lễ?')).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ở lại' }))
    await waitFor(() => expect(screen.queryByTestId('location')).toBeNull())
    expect(field('Tiêu đề')).toHaveValue('Lễ Bổn mạng')

    fireEvent.click(screen.getByRole('button', { name: 'Hủy' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Rời khỏi trang' }))
    expect(await screen.findByTestId('location')).toHaveTextContent('/priest/programs')
  })

  it('leaves without asking when nothing was entered', async () => {
    renderPage(<CreateProgramPage />, route)

    fireEvent.click(screen.getByRole('button', { name: 'Hủy' }))
    expect(await screen.findByTestId('location')).toHaveTextContent('/priest/programs')
  })
})
