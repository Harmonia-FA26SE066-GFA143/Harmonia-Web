import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as choirsApi from '@/features/choirs/api/choirsApi'
import * as participationApi from '@/features/participation/api/participationApi'
import * as categoriesApi from '@/features/system-categories/api/categoriesApi'
import { ApiError } from '@/lib/api/errors'
import { renderPage } from '@/test/renderPage'
import * as eventsApi from '../api/eventsApi'
import { rescheduleConsequences, type EventFormValues, type LiturgicalEvent, type PreparationStatus } from '../types'
import { PriestProgramDetailPage } from './PriestProgramDetailPage'

const draft: LiturgicalEvent = {
  id: 'e1',
  date: '2099-09-27',
  time: '07:00',
  title: 'Lễ Chúa Nhật XXVI',
  locationId: 'loc-1',
  locationName: 'Nhà thờ chính',
  seasonId: 'season-5',
  massTypeId: 'mass-1',
  specialRequirements: 'Ưu tiên bài hát theo chủ đề Lời Chúa.',
  status: 'draft',
}

const preparation: PreparationStatus = {
  songListStatus: 'approved',
  songListDueDate: '2099-01-01',
  isSongListOverdue: false,
  participation: { invited: 2, confirmed: 5, declined: 1, unsure: 0 },
  rosterFinalized: false,
  rosterActiveAssignments: 4,
  rosterShortages: [{ songTitle: 'Con Bước Lên Bàn Thờ', skillName: 'Tenor', requiredCount: 2, assignedCount: 1 }],
  rehearsalsTotal: 3,
  rehearsalsHeld: 2,
  attendanceExpected: 16,
  attendancePresent: 12,
  practiceExpected: 8,
  practicePassed: 6,
  practiceOverdue: 1,
}

// The page reads :programId, so it is rendered under the parameterised route.
const renderDetail = () => renderPage(<PriestProgramDetailPage />, '/priest/programs/:programId', '/priest/programs/e1')

const confirmDialog = async (title: string | RegExp) =>
  (await screen.findAllByText(title))[0].closest('.ant-modal') as HTMLElement

const eventPage = (items: LiturgicalEvent[]) => ({ items, pageNumber: 1, pageSize: 100, totalCount: items.length, totalPages: 1 })

beforeEach(() => {
  // The header's "Lễ trước / Lễ sau" read the events around the date.
  vi.spyOn(eventsApi, 'listEvents').mockResolvedValue(eventPage([]))
  vi.spyOn(choirsApi, 'listEventChoirs').mockResolvedValue([])
  vi.spyOn(choirsApi, 'listChoirs').mockResolvedValue([])
  vi.spyOn(choirsApi, 'listDirectorCandidates').mockResolvedValue([])
  vi.spyOn(eventsApi, 'getPreparationStatus').mockResolvedValue(preparation)
  vi.spyOn(categoriesApi, 'listLookup').mockImplementation(async (kind) =>
    kind === 'seasons'
      ? [{ id: 'season-5', name: 'Mùa Thường Niên' }]
      : kind === 'massTypes'
        ? [{ id: 'mass-1', name: 'Thánh lễ Chúa Nhật' }]
        : kind === 'worshipLocations'
          ? [{ id: 'loc-1', name: 'Nhà thờ chính' }]
          : [],
  )
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('rescheduleConsequences (audit A-4)', () => {
  const published: LiturgicalEvent = { ...draft, status: 'published' }
  const values = (fields: Partial<EventFormValues> = {}): EventFormValues => ({
    date: published.date, time: published.time, locationId: published.locationId, ...fields,
  })

  it('asks nothing for a draft, or a published Mass kept at its time and place', () => {
    expect(rescheduleConsequences(draft, values({ date: '2099-09-20' }), preparation)).toEqual([])
    expect(rescheduleConsequences(published, values({ title: 'Lễ khác' }), preparation)).toEqual([])
  })

  it('names the reset answers, the reopened roster and the rehearsals an earlier Mass may now precede', () => {
    expect(rescheduleConsequences(published, values({ date: '2099-09-20' }), { ...preparation, rosterFinalized: true })).toEqual([
      '6 phản hồi tham gia sẽ trở về “Đã mời”: ca viên phải xác nhận lại.',
      'Bảng phân công đã chốt sẽ mở lại thành bản nháp.',
      'Có 1 buổi tập sắp tới. Nếu buổi nào kết thúc sau giờ lễ mới, thay đổi sẽ bị từ chối cho tới khi Ca trưởng dời buổi tập đó.',
      'Ca trưởng và ca viên sẽ nhận thông báo đổi thời gian hoặc địa điểm.',
    ])
  })

  it('keeps the answers when only the time or place changes, and says nothing of rehearsals for a later Mass', () => {
    expect(rescheduleConsequences(published, values({ time: '09:00' }), preparation)).toEqual([
      'Ca trưởng và ca viên sẽ nhận thông báo đổi thời gian hoặc địa điểm.',
    ])
  })
})

describe('PriestProgramDetailPage', () => {
  it('shows a recoverable error when the event cannot be loaded', async () => {
    vi.spyOn(eventsApi, 'getEvent').mockRejectedValue(new ApiError(403, undefined))
    renderDetail()

    expect(await screen.findByRole('heading', { name: 'Không thể tải chương trình' })).toBeInTheDocument()
  })

  it('still finds both neighbours when more than a page of programs comes before this one', async () => {
    vi.spyOn(eventsApi, 'getEvent').mockResolvedValue(draft)
    // A parish whose generated Masses fill a whole page before the date: the program itself is not on that page.
    const busy = Array.from({ length: 100 }, (_, index) => ({ ...draft, id: `m${index}`, date: '2099-09-26', title: `Lễ ${index}` }))
    const previous = { ...draft, id: 'e0', date: '2099-09-26', title: 'Lễ Chiều Thứ Bảy' }
    const next = { ...draft, id: 'e2', date: '2099-09-28', title: 'Lễ Thứ Hai' }
    vi.spyOn(eventsApi, 'listEvents').mockImplementation(async ({ fromDate, toDate }) => {
      if (toDate === draft.date) return eventPage([previous, draft]) // the days before, ending with this program
      if (fromDate === draft.date) return eventPage([draft, next]) // the days after, starting with it
      return eventPage(busy)
    })
    renderDetail()

    expect(await screen.findByRole('button', { name: 'Lễ trước: Lễ Chiều Thứ Bảy · 26/09/2099' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Lễ sau: Lễ Thứ Hai · 28/09/2099' })).toBeEnabled()
  })

  it('moves to the program before or after from the header, in date order', async () => {
    const get = vi.spyOn(eventsApi, 'getEvent').mockResolvedValue(draft)
    vi.spyOn(eventsApi, 'listEvents').mockResolvedValue(
      eventPage([
        { ...draft, id: 'e0', date: '2099-09-20', title: 'Lễ Chúa Nhật XXV' },
        draft,
        { ...draft, id: 'e2', date: '2099-10-04', title: 'Lễ Chúa Nhật XXVII' },
      ]),
    )
    renderDetail()

    expect(await screen.findByRole('button', { name: 'Lễ trước: Lễ Chúa Nhật XXV · 20/09/2099' })).toBeEnabled()
    fireEvent.click(await screen.findByRole('button', { name: 'Lễ sau: Lễ Chúa Nhật XXVII · 04/10/2099' }))
    // Same route, next program: the page reads the new id.
    await waitFor(() => expect(get).toHaveBeenCalledWith('e2'))
  })

  it('shows the not-found state for an unknown event', async () => {
    vi.spyOn(eventsApi, 'getEvent').mockResolvedValue(null)
    renderDetail()

    expect(await screen.findByRole('heading', { name: 'Không tìm thấy chương trình phụng vụ' })).toBeInTheDocument()
  })

  it('shows every field of a draft with its catalog names', async () => {
    const get = vi.spyOn(eventsApi, 'getEvent').mockResolvedValue(draft)
    renderDetail()

    expect(await screen.findByRole('heading', { level: 1, name: 'Lễ Chúa Nhật XXVI' })).toBeInTheDocument()
    expect(get).toHaveBeenCalledWith('e1')
    expect(screen.getByText('Bản nháp')).toBeInTheDocument()
    expect(await screen.findByText('Mùa Thường Niên')).toBeInTheDocument()
    // Type and special requirements share the quiet line under the title.
    expect(screen.getByText(/Thánh lễ Chúa Nhật .*Yêu cầu đặc biệt: Ưu tiên bài hát theo chủ đề Lời Chúa./)).toBeInTheDocument()
  })

  it('publishes a draft after confirmation, then invites the members of its choirs', async () => {
    vi.spyOn(eventsApi, 'getEvent').mockResolvedValue(draft)
    const publish = vi.spyOn(eventsApi, 'publishEvent').mockResolvedValue()
    const invite = vi.spyOn(participationApi, 'sendParticipationRequests').mockResolvedValue(3)
    renderDetail()

    fireEvent.click(await screen.findByRole('button', { name: 'Công bố' }))
    fireEvent.click(within(await confirmDialog('Công bố chương trình?')).getByRole('button', { name: 'Công bố' }))

    await waitFor(() => expect(publish.mock.calls[0]?.[0]).toBe('e1'))
    expect(await screen.findByText('Đã công bố chương trình và mời ca viên xác nhận tham gia.')).toBeInTheDocument()
    expect(invite.mock.calls).toEqual([['e1']])
  })

  it('says nobody was invited when the serving choirs have no member to ask', async () => {
    vi.spyOn(eventsApi, 'getEvent').mockResolvedValue(draft)
    vi.spyOn(eventsApi, 'publishEvent').mockResolvedValue()
    vi.spyOn(participationApi, 'sendParticipationRequests').mockResolvedValue(0)
    renderDetail()

    fireEvent.click(await screen.findByRole('button', { name: 'Công bố' }))
    fireEvent.click(within(await confirmDialog('Công bố chương trình?')).getByRole('button', { name: 'Công bố' }))

    expect(await screen.findByText(/Đã công bố chương trình, nhưng chưa mời được ai/)).toBeInTheDocument()
    expect(screen.queryByText('Đã công bố chương trình và mời ca viên xác nhận tham gia.')).toBeNull()
  })

  it('keeps the publish and offers to send the invitations again when they fail', async () => {
    vi.spyOn(eventsApi, 'getEvent').mockResolvedValue(draft)
    vi.spyOn(eventsApi, 'publishEvent').mockResolvedValue()
    const invite = vi.spyOn(participationApi, 'sendParticipationRequests').mockRejectedValueOnce(new ApiError(500, undefined)).mockResolvedValue(3)
    renderDetail()

    fireEvent.click(await screen.findByRole('button', { name: 'Công bố' }))
    fireEvent.click(within(await confirmDialog('Công bố chương trình?')).getByRole('button', { name: 'Công bố' }))

    expect(await screen.findByText(/Đã công bố chương trình, nhưng chưa gửi được lời mời/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Gửi lại' }))
    expect(await screen.findByText('Đã gửi lời mời xác nhận tham gia cho ca viên.')).toBeInTheDocument()
    expect(invite).toHaveBeenCalledTimes(2)
  })

  it('warns that a draft needs a season and explains a refused publish', async () => {
    vi.spyOn(eventsApi, 'getEvent').mockResolvedValue({ ...draft, seasonId: undefined })
    vi.spyOn(eventsApi, 'publishEvent').mockRejectedValue(new ApiError(400, { code: 'LITURGICAL_EVENT_SEASON_REQUIRED' }))
    renderDetail()

    expect(await screen.findByText('Chưa chọn mùa phụng vụ')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Công bố' }))
    fireEvent.click(within(await confirmDialog('Công bố chương trình?')).getByRole('button', { name: 'Công bố' }))

    expect(await screen.findByText('Chương trình cần có mùa phụng vụ: chọn mùa trong Sửa chương trình rồi thử lại.')).toBeInTheDocument()
  })

  it('explains why a past draft cannot be published and offers to correct its date', async () => {
    vi.spyOn(eventsApi, 'getEvent').mockResolvedValue({ ...draft, date: '2020-01-05' })
    renderDetail()

    expect(await screen.findByRole('heading', { level: 1, name: 'Lễ Chúa Nhật XXVI' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Công bố' })).toBeDisabled()
    expect(screen.getByText('Chương trình đã qua')).toBeInTheDocument()
    expect(screen.getByText(/không thể công bố vì ngày tổ chức là 05\/01\/2020/)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Sửa ngày tổ chức' }))
    expect(await screen.findByRole('dialog', { name: 'Sửa chương trình' })).toBeInTheDocument()
  })

  it('chooses the lead choir among the choirs serving the event', async () => {
    vi.spyOn(eventsApi, 'getEvent').mockResolvedValue(draft)
    vi.spyOn(choirsApi, 'listEventChoirs').mockResolvedValue([
      { choirId: 'c1', name: 'Ca đoàn Cecilia', isActive: true, isLead: false, directorId: 'u1' },
      { choirId: 'c2', name: 'Ca đoàn Giuse', isActive: true, isLead: false, directorId: 'u1' },
    ])
    const update = vi.spyOn(choirsApi, 'updateEventChoirs').mockResolvedValue([])
    renderDetail()

    expect(await screen.findByText(/Chưa chọn ca đoàn phụ trách/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Sửa ca đoàn phục vụ/ }))
    // Saving needs a lead while choirs serve the event.
    expect(screen.getByRole('button', { name: 'Lưu' })).toBeDisabled()
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Ca đoàn phụ trách' }))
    fireEvent.click((await screen.findAllByTitle('Ca đoàn Giuse')).find((node) => node.classList.contains('ant-select-item-option')) as HTMLElement)
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }))

    await waitFor(() => expect(update).toHaveBeenCalledWith('e1', { choirIds: ['c1', 'c2'], leadChoirId: 'c2' }))
  })

  it('adds an active choir of the parish to an event that has none, as its lead', async () => {
    vi.spyOn(eventsApi, 'getEvent').mockResolvedValue(draft)
    vi.spyOn(choirsApi, 'listChoirs').mockResolvedValue([
      { id: 'c1', name: 'Ca đoàn Cecilia', isActive: true, directorId: 'u1' },
      { id: 'c2', name: 'Ca đoàn Giuse', isActive: false },
    ])
    const update = vi.spyOn(choirsApi, 'updateEventChoirs').mockResolvedValue([])
    renderDetail()

    expect(await screen.findByText('Chưa có ca đoàn phục vụ.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Sửa ca đoàn phục vụ/ }))
    // At least one choir serves (BE 678fc34): nothing chosen yet, nothing to save.
    expect(screen.getByText('Chương trình cần ít nhất một ca đoàn phục vụ.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Lưu' })).toBeDisabled()
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Ca đoàn phục vụ' }))
    fireEvent.click(await screen.findByTitle('Ca đoàn Cecilia'))
    // An inactive choir cannot be added (CHOIR_INACTIVE).
    expect(screen.queryByTitle('Ca đoàn Giuse')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }))

    await waitFor(() => expect(update).toHaveBeenCalledWith('e1', { choirIds: ['c1'], leadChoirId: 'c1' }))
  })

  it('warns that nobody can plan while the lead choir has neither director nor substitute', async () => {
    vi.spyOn(eventsApi, 'getEvent').mockResolvedValue(draft)
    vi.spyOn(choirsApi, 'listEventChoirs').mockResolvedValue([
      { choirId: 'c1', name: 'Ca đoàn Cecilia', isActive: true, isLead: true },
      { choirId: 'c2', name: 'Ca đoàn Giuse', isActive: true, isLead: false, directorId: 'u2', directorName: 'Chị Maria' },
    ])
    renderDetail()

    expect(await screen.findByText('Ca đoàn phụ trách chưa có ca trưởng')).toBeInTheDocument()
    expect(screen.getByText(/Ca đoàn Cecilia · Phụ trách \(chưa có ca trưởng\)/)).toBeInTheDocument()
    expect(screen.getByText(/Ca đoàn Giuse \(Chị Maria\)/)).toBeInTheDocument()
  })

  it('asks why a choir leaves a published event', async () => {
    vi.spyOn(eventsApi, 'getEvent').mockResolvedValue({ ...draft, status: 'published', publishedAt: '2026-09-20T02:00:00Z' })
    vi.spyOn(choirsApi, 'listEventChoirs').mockResolvedValue([
      { choirId: 'c1', name: 'Ca đoàn Cecilia', isActive: true, isLead: true, directorId: 'u1' },
      { choirId: 'c2', name: 'Ca đoàn Giuse', isActive: true, isLead: false, directorId: 'u2' },
    ])
    const update = vi.spyOn(choirsApi, 'updateEventChoirs').mockResolvedValue([])
    renderDetail()

    fireEvent.click(await screen.findByRole('button', { name: /Sửa ca đoàn phục vụ/ }))
    const giuse = screen.getAllByTitle('Ca đoàn Giuse').find((node) => node.classList.contains('ant-select-selection-item'))
    fireEvent.click(within(giuse as HTMLElement).getByRole('img', { hidden: true }))
    // CHOIR_CHANGE_REASON_REQUIRED: no reason, no save.
    const reason = await screen.findByRole('textbox', { name: 'Lý do gỡ ca đoàn' })
    expect(screen.getByRole('button', { name: 'Lưu' })).toBeDisabled()
    fireEvent.change(reason, { target: { value: ' Ca đoàn Giuse đi hành hương. ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }))

    await waitFor(() =>
      expect(update).toHaveBeenCalledWith('e1', { choirIds: ['c1'], leadChoirId: 'c1', reason: 'Ca đoàn Giuse đi hành hương.' }),
    )
  })

  it('sets a substitute director for one event, with a reason', async () => {
    vi.spyOn(eventsApi, 'getEvent').mockResolvedValue(draft)
    vi.spyOn(choirsApi, 'listEventChoirs').mockResolvedValue([
      { choirId: 'c1', name: 'Ca đoàn Cecilia', isActive: true, isLead: true, directorId: 'u1', directorName: 'Anh Phêrô' },
    ])
    vi.spyOn(choirsApi, 'listChoirs').mockResolvedValue([
      { id: 'c1', name: 'Ca đoàn Cecilia', isActive: true, directorId: 'u1', directorName: 'Anh Phêrô' },
      { id: 'c2', name: 'Ca đoàn Giuse', isActive: true, directorId: 'u2', directorName: 'Chị Maria' },
    ])
    const substitute = vi.spyOn(choirsApi, 'setSubstituteDirector').mockResolvedValue([])
    renderDetail()

    fireEvent.click(await screen.findByRole('button', { name: 'Ca trưởng thay thế cho Ca đoàn Cecilia' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.mouseDown(within(dialog).getByRole('combobox', { name: 'Ca trưởng thay thế' }))
    // The choir's own director already holds the rights (CHOIR_DIRECTOR_INVALID).
    expect(screen.queryByTitle('Anh Phêrô')).toBeNull()
    fireEvent.click(await screen.findByTitle('Chị Maria'))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }))
    expect(await within(dialog).findByText('Vui lòng nhập lý do.')).toBeInTheDocument()
    expect(substitute).not.toHaveBeenCalled()
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Lý do' }), { target: { value: 'Anh Phêrô bận đột xuất.' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }))

    await waitFor(() =>
      expect(substitute).toHaveBeenCalledWith('e1', 'c1', { directorId: 'u2', reason: 'Anh Phêrô bận đột xuất.' }),
    )
  })

  it('opens the substitute dialog clean for each choir, dropping what was typed and cancelled', async () => {
    vi.spyOn(eventsApi, 'getEvent').mockResolvedValue(draft)
    vi.spyOn(choirsApi, 'listEventChoirs').mockResolvedValue([
      { choirId: 'c1', name: 'Ca đoàn Cecilia', isActive: true, isLead: true, directorId: 'u1', directorName: 'Anh Phêrô' },
      {
        choirId: 'c2',
        name: 'Ca đoàn Giuse',
        isActive: true,
        isLead: false,
        directorId: 'u2',
        directorName: 'Chị Maria',
        substituteDirectorId: 'u1',
        substituteDirectorName: 'Anh Phêrô',
        reason: 'Chị Maria đi vắng.',
      },
    ])
    vi.spyOn(choirsApi, 'listChoirs').mockResolvedValue([
      { id: 'c1', name: 'Ca đoàn Cecilia', isActive: true, directorId: 'u1', directorName: 'Anh Phêrô' },
      { id: 'c2', name: 'Ca đoàn Giuse', isActive: true, directorId: 'u2', directorName: 'Chị Maria' },
      { id: 'c3', name: 'Ca đoàn Têrêsa', isActive: true, directorId: 'u3', directorName: 'Anh Giacôbê' },
    ])
    renderDetail()

    const open = async (choir: string) => {
      fireEvent.click(await screen.findByRole('button', { name: `Ca trưởng thay thế cho ${choir}` }))
      return screen.findByRole('dialog', { name: `Ca trưởng thay thế · ${choir}` })
    }
    const closed = (choir: string) =>
      waitFor(() => expect(screen.queryByRole('dialog', { name: `Ca trưởng thay thế · ${choir}` })).toBeNull())
    // The select's visible text: the chosen director's name, or the placeholder.
    const picked = (dialog: HTMLElement) => dialog.querySelector('.ant-select')?.textContent ?? ''

    let dialog = await open('Ca đoàn Cecilia')
    fireEvent.mouseDown(within(dialog).getByRole('combobox', { name: 'Ca trưởng thay thế' }))
    fireEvent.click(await screen.findByTitle('Anh Giacôbê'))
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Lý do' }), { target: { value: 'Gõ rồi hủy.' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Hủy' }))
    await closed('Ca đoàn Cecilia')

    // Reopened: back to the choir's own state, nothing typed before.
    dialog = await open('Ca đoàn Cecilia')
    expect(within(dialog).getByRole('textbox', { name: 'Lý do' })).toHaveValue('')
    expect(picked(dialog)).toBe('Chọn ca trưởng')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Hủy' }))
    await closed('Ca đoàn Cecilia')

    // Another choir: its own substitute and reason.
    dialog = await open('Ca đoàn Giuse')
    expect(within(dialog).getByRole('textbox', { name: 'Lý do' })).toHaveValue('Chị Maria đi vắng.')
    expect(picked(dialog)).toBe('Anh Phêrô')
    // And the clear button still works from there.
    const substitute = vi.spyOn(choirsApi, 'setSubstituteDirector').mockResolvedValue([])
    fireEvent.click(within(dialog).getByRole('button', { name: 'Gỡ người thay' }))
    await waitFor(() => expect(substitute).toHaveBeenCalledWith('e1', 'c2', { directorId: null, reason: undefined }))
  })

  it('cancels a published event, warning that members are notified', async () => {
    vi.spyOn(eventsApi, 'getEvent').mockResolvedValue({ ...draft, status: 'published', publishedAt: '2026-09-20T02:00:00Z' })
    const cancel = vi.spyOn(eventsApi, 'cancelEvent').mockResolvedValue()
    renderDetail()

    expect(await screen.findByText('Đã công bố')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Công bố' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Hủy chương trình/ }))
    const dialog = await confirmDialog(/^Hủy chương trình “.+”?$/)
    expect(within(dialog).getByText(/sẽ nhận thông báo hủy/)).toBeInTheDocument()
    fireEvent.change(within(dialog).getByLabelText('Lý do hủy'), { target: { value: 'Mưa bão' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Hủy chương trình' }))

    await waitFor(() => expect(cancel).toHaveBeenCalledWith('e1', 'Mưa bão'))
  })

  it('shows when and why a cancelled event was cancelled (B65)', async () => {
    vi.spyOn(eventsApi, 'getEvent').mockResolvedValue({ ...draft, status: 'cancelled', cancelledAt: '2026-09-21T02:00:00Z', cancelReason: 'Mưa bão' })
    renderDetail()

    expect(await screen.findByText(/^Chương trình đã hủy lúc/)).toBeInTheDocument()
    expect(screen.getByText('Lý do: Mưa bão')).toBeInTheDocument()
  })

  it('shows how ready the choir is for a published event only', async () => {
    const get = vi.spyOn(eventsApi, 'getEvent').mockResolvedValue({ ...draft, status: 'published' })
    const { unmount } = renderDetail()

    expect(await screen.findByText('5 xác nhận · 1 từ chối · 0 chưa chắc chắn · 2 chưa phản hồi')).toBeInTheDocument()
    expect(eventsApi.getPreparationStatus).toHaveBeenCalledWith('e1')
    expect(screen.getByRole('button', { name: 'Xem danh sách' })).toBeInTheDocument()
    expect(screen.getByText('Đang phân công · 4 lượt phân công')).toBeInTheDocument()
    expect(screen.getByText('Thiếu Nam cao cho Con Bước Lên Bàn Thờ: 1/2 người')).toBeInTheDocument()
    expect(screen.getByText((_, element) => element?.textContent === '2/3 buổi đã diễn ra')).toBeInTheDocument()
    // G3-07: the aside is narrow, so the preparation items stack in one column.
    expect(screen.getByRole('list', { name: 'Tình trạng các mục chuẩn bị' }).style.gridTemplateColumns).toBe('repeat(1, minmax(0, 1fr))')
    unmount()

    get.mockResolvedValue(draft)
    renderDetail()
    expect(await screen.findByText('Lễ Chúa Nhật XXVI', { selector: 'h1' })).toBeInTheDocument()
    expect(screen.queryByText('Tình hình chuẩn bị')).toBeNull()
  })

  it('shows the members’ participation replies read-only, loaded only when opened (B61)', async () => {
    vi.spyOn(eventsApi, 'getEvent').mockResolvedValue({ ...draft, status: 'published' })
    const replies = vi.spyOn(participationApi, 'getParticipation').mockResolvedValue([
      { id: 'p1', memberId: 'm1', fullName: 'Maria Lan', requestedAt: '2099-09-01T00:00:00Z', response: 'confirmed', respondedAt: '2099-09-02T01:00:00Z', note: 'Hát bè Alto', hasTimeConflict: true },
      { id: 'p2', memberId: 'm2', fullName: 'Giuse Minh', requestedAt: '2099-09-01T00:00:00Z' },
    ])
    renderDetail()

    const open = await screen.findByRole('button', { name: 'Xem danh sách phản hồi tham gia' })
    expect(replies).not.toHaveBeenCalled()
    fireEvent.click(open)

    const drawer = await screen.findByRole('dialog', { name: 'Danh sách phản hồi tham gia' })
    expect(await within(drawer).findByText('Maria Lan')).toBeInTheDocument()
    expect(replies).toHaveBeenCalledWith('e1')
    expect(within(drawer).getByText('Trùng lịch')).toBeInTheDocument()
    expect(within(drawer).getByText('Hát bè Alto')).toBeInTheDocument()
    expect(within(drawer).getByText('Không có')).toBeInTheDocument()
    expect(within(drawer).getAllByText('Chưa phản hồi').length).toBeGreaterThan(0)
    // Read only: the Choir Director's actions are not offered to the Priest.
    expect(within(drawer).getAllByRole('button').map((button) => button.textContent?.trim()).filter(Boolean)).toEqual(['Đóng'])
  })

  it('offers no action on a cancelled event and no cancel on a past one', async () => {
    const get = vi.spyOn(eventsApi, 'getEvent').mockResolvedValue({ ...draft, status: 'cancelled' })
    const { unmount } = renderDetail()

    expect(await screen.findByText('Đã hủy')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Sửa/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Hủy chương trình/ })).toBeNull()
    unmount()

    get.mockResolvedValue({ ...draft, date: '2020-01-05' })
    const second = renderDetail()
    expect(await screen.findByRole('button', { name: /Sửa chương trình$/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Hủy chương trình/ })).toBeNull()
    second.unmount()

    // A celebrated Mass is history (BE 48b3a5d: 409 LITURGICAL_EVENT_ALREADY_PASSED); only a past draft may be moved.
    get.mockResolvedValue({ ...draft, date: '2020-01-05', status: 'published' })
    renderDetail()
    expect(await screen.findByText('Đã công bố')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Sửa chương trình/ })).toBeNull()
  })

  it('edits the event in a dialog with its current values', async () => {
    vi.spyOn(eventsApi, 'getEvent').mockResolvedValue(draft)
    const update = vi.spyOn(eventsApi, 'updateEvent').mockResolvedValue({ ...draft, title: 'Lễ Bổn mạng' })
    renderDetail()

    fireEvent.click(await screen.findByRole('button', { name: /Sửa chương trình/ }))
    const dialog = await screen.findByRole('dialog')
    const title = within(dialog).getByRole('textbox', { name: 'Tiêu đề' })
    expect(title).toHaveValue('Lễ Chúa Nhật XXVI')
    fireEvent.change(title, { target: { value: 'Lễ Bổn mạng' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu thay đổi' }))

    await waitFor(() =>
      expect(update).toHaveBeenCalledWith('e1', {
        date: '2099-09-27',
        time: '07:00',
        locationId: 'loc-1',
        seasonId: 'season-5',
        massTypeId: 'mass-1',
        ceremonyTypeId: undefined,
        categoryId: undefined,
        title: 'Lễ Bổn mạng',
        specialRequirements: 'Ưu tiên bài hát theo chủ đề Lời Chúa.',
      }),
    )
  })
})
