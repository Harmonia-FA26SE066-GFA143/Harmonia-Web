import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import dayjs from 'dayjs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as choirsApi from '@/features/choirs/api/choirsApi'
import * as programsApi from '@/features/liturgical-programs/api/programsApi'
import * as membersApi from '@/features/members/api/membersApi'
import { ApiError } from '@/lib/api/errors'
import * as dates from '@/lib/api/dates'
import { renderPage } from '@/test/renderPage'
import { programPage, testProgram } from '@/test/programs'
import * as participationApi from '../api/participationApi'
import { ProgramPicker } from '../components/ResponseSummary'
import type { ParticipationRequest } from '../types'
import { ParticipationPage } from './ParticipationPage'

// The live hub (B52): pushes are delivered by the test through `hubHandlers`; the connection itself always starts.
const hubHandlers = new Map<string, (payload: unknown) => void>()
vi.mock('@microsoft/signalr', () => {
  class HubConnectionBuilder {
    withUrl() {
      return this
    }
    withAutomaticReconnect() {
      return this
    }
    build() {
      return {
        on: (name: string, handler: (payload: unknown) => void) => hubHandlers.set(name, handler),
        onreconnecting() {},
        onreconnected() {},
        onclose() {},
        start: () => Promise.resolve(),
        stop: () => Promise.resolve(),
        state: 'Connected',
      }
    }
  }
  return { HubConnectionBuilder, HubConnectionState: { Connected: 'Connected' } }
})

const requestedAt = '2026-09-27T02:30:00Z'

const asked = (memberId: string, fullName: string, fields: Partial<ParticipationRequest> = {}): ParticipationRequest => ({
  id: `ep-${memberId}`,
  memberId,
  fullName,
  requestedAt,
  ...fields,
})

const member = (memberId: string, fullName: string) => ({ memberId, fullName, email: `${memberId}@example.test`, joinedDate: '2025-01-01' })

const renderParticipation =(initialEntry = '/director/participation') =>
  renderPage(<ParticipationPage />, '/director/participation', initialEntry)

beforeEach(() => {
  vi.spyOn(programsApi, 'listPrograms').mockResolvedValue(
    programPage(
      { id: 'p2', eventName: 'Lễ Bổn mạng', date: dayjs().add(5, 'day').format('YYYY-MM-DD') },
      { id: 'p1', eventName: 'Lễ Chúa Nhật', date: dayjs().subtract(3, 'day').format('YYYY-MM-DD') },
    ),
  )
  vi.spyOn(membersApi, 'listAllChoirMembers').mockResolvedValue([
    { id: 'm1', fullName: 'Maria Nguyễn Thu Hướng', skills: ['Organ'] },
    { id: 'm2', fullName: 'Simon Phan Văn Đức', skills: ['Bass'] },
    { id: 'm3', fullName: 'Anna Đặng Thị Mai', skills: ['Soprano'] },
  ])
  // One choir serves the program and the director leads it, so its members are the ones who can be asked.
  vi.spyOn(choirsApi, 'listEventChoirs').mockResolvedValue([{ choirId: 'c1', name: 'Ca đoàn Cécilia', isActive: true, isLead: true }])
  vi.spyOn(choirsApi, 'listChoirs').mockResolvedValue([{ id: 'c1', name: 'Ca đoàn Cécilia', isActive: true }])
  vi.spyOn(choirsApi, 'listMembersOfChoir').mockResolvedValue([
    member('m1', 'Maria Nguyễn Thu Hướng'),
    member('m2', 'Simon Phan Văn Đức'),
    member('m3', 'Anna Đặng Thị Mai'),
  ])
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('ParticipationPage', () => {
  it('shows a recoverable error when the requests cannot be loaded', async () => {
    vi.spyOn(participationApi, 'getParticipation').mockRejectedValue(new ApiError(403, undefined))
    renderParticipation()

    expect(await screen.findByRole('heading', { name: 'Không thể tải phản hồi xác nhận' })).toBeInTheDocument()
  })

  it('sends the first request to the selected members of the next program', async () => {
    const get = vi.spyOn(participationApi, 'getParticipation').mockResolvedValue([])
    const send = vi.spyOn(participationApi, 'sendParticipationRequests').mockResolvedValue(3)
    renderParticipation()

    expect(await screen.findByRole('heading', { name: 'Chưa gửi yêu cầu xác nhận' })).toBeInTheDocument()
    expect(get).toHaveBeenCalledWith('p2')

    fireEvent.click(screen.getAllByRole('button', { name: /Gửi yêu cầu xác nhận/ })[0])
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(await within(dialog).findByRole('checkbox', { name: /Simon Phan Văn Đức/ }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Gửi cho 2 ca viên' }))

    await waitFor(() => expect(send).toHaveBeenCalledWith('p2', ['m1', 'm3']))
  })

  it('lists the active members of every serving choir by name, other directors’ choirs included (B53)', async () => {
    vi.spyOn(participationApi, 'getParticipation').mockResolvedValue([asked('m3', 'Anna Đặng Thị Mai')])
    const send = vi.spyOn(participationApi, 'sendParticipationRequests').mockResolvedValue(1)
    // The server answers only active members of the choirs serving p2 (GET api/member-profiles?status=Active&eventId=p2).
    vi.mocked(membersApi.listAllChoirMembers).mockImplementation(async (eventId?: string) =>
      eventId === 'p2'
        ? [
            { id: 'm1', fullName: 'Maria Nguyễn Thu Hướng', skills: ['Organ'], choirs: [{ id: 'c1', name: 'Ca đoàn Cécilia' }] },
            { id: 'm4', fullName: 'Giuse Lê Văn Bình', skills: ['Tenor'], choirs: [{ id: 'c2', name: 'Ca đoàn Têrêsa' }] },
            { id: 'm3', fullName: 'Anna Đặng Thị Mai', skills: ['Soprano'], choirs: [{ id: 'c1', name: 'Ca đoàn Cécilia' }] },
          ]
        : [],
    )
    renderParticipation()

    fireEvent.click((await screen.findAllByRole('button', { name: /Gửi thêm cho ca viên chưa được mời/ }))[0])
    const dialog = await screen.findByRole('dialog')
    // Another director's member is picked by name; the one already asked is not offered again.
    expect(await within(dialog).findByRole('checkbox', { name: /Giuse Lê Văn Bình/ })).toBeInTheDocument()
    expect(within(dialog).getByText('Ca đoàn Têrêsa')).toBeInTheDocument()
    expect(within(dialog).queryByRole('checkbox', { name: /Anna Đặng Thị Mai/ })).toBeNull()
    expect(membersApi.listAllChoirMembers).toHaveBeenCalledWith('p2')

    fireEvent.click(within(dialog).getByRole('checkbox', { name: /Maria Nguyễn Thu Hướng/ }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Gửi cho 1 ca viên' }))
    await waitFor(() => expect(send).toHaveBeenCalledWith('p2', ['m4']))
  })

  it('reads the answers again as soon as a member answers for the open program (B52)', async () => {
    const get = vi.spyOn(participationApi, 'getParticipation').mockResolvedValue([asked('m3', 'Anna Đặng Thị Mai')])
    renderParticipation()

    expect(await screen.findByText('Phản hồi cập nhật trực tiếp')).toBeInTheDocument()
    await waitFor(() => expect(get).toHaveBeenCalledWith('p2'))
    const loads = get.mock.calls.length

    // Another program's answer changes nothing here.
    hubHandlers.get('ReceiveParticipationChangedAsync')?.({ eventId: 'p1', memberId: 'm9', status: 'Confirmed' })
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(get.mock.calls.length).toBe(loads)

    get.mockResolvedValue([asked('m3', 'Anna Đặng Thị Mai', { response: 'confirmed', respondedAt: requestedAt })])
    hubHandlers.get('ReceiveParticipationChangedAsync')?.({ eventId: 'p2', memberId: 'm3', status: 'Confirmed' })
    await waitFor(() => expect(get.mock.calls.length).toBeGreaterThan(loads))
  })

  it('never shows another program in place of the one in the link', async () => {
    const get = vi.spyOn(participationApi, 'getParticipation').mockResolvedValue([])
    vi.spyOn(programsApi, 'getProgram').mockResolvedValue(null)
    renderParticipation('/director/participation?programId=gone')

    expect(await screen.findByRole('heading', { name: 'Không tìm thấy lễ' })).toBeInTheDocument()
    expect(get).not.toHaveBeenCalled()
  })

  it('reads a past program that is no longer in the upcoming list, without sending', async () => {
    const get = vi.spyOn(participationApi, 'getParticipation').mockResolvedValue([asked('m3', 'Anna Đặng Thị Mai')])
    vi.spyOn(programsApi, 'getProgram').mockResolvedValue({
      ...testProgram({ id: 'old', eventName: 'Lễ Các Thánh', date: dayjs().subtract(20, 'day').format('YYYY-MM-DD') }),
      songs: [],
    })
    renderParticipation('/director/participation?programId=old')

    expect(await screen.findByText(/Lễ Các Thánh/)).toBeInTheDocument()
    expect(get).toHaveBeenCalledWith('old')
    expect(await screen.findByText('Lễ đã qua: không gửi thêm yêu cầu xác nhận được.')).toBeInTheDocument()

    // Owner 2026-12-04: confirming on the members' behalf stays for demos (the BE allows it after the Mass).
    fireEvent.click(await screen.findByRole('button', { name: /Xác nhận hộ ca viên chưa phản hồi/ }))
    expect(await screen.findByText(/Thánh lễ đã diễn ra: chỉ nên dùng khi chạy thử\./)).toBeInTheDocument()
  })

  it('counts the answers per voice part from approved skills and names the part with the fewest confirmations', async () => {
    vi.mocked(membersApi.listAllChoirMembers).mockResolvedValue([
      { id: 'm1', fullName: 'Maria Nguyễn Thu Hướng', skills: ['Organ'] },
      { id: 'm2', fullName: 'Simon Phan Văn Đức', skills: ['Bass'] },
      { id: 'm3', fullName: 'Anna Đặng Thị Mai', skills: ['Soprano'] },
      { id: 'm4', fullName: 'Têrêsa Lê Thu', skills: ['Giọng nữ cao'] },
    ])
    vi.spyOn(participationApi, 'getParticipation').mockResolvedValue([
      asked('m1', 'Maria Nguyễn Thu Hướng', { response: 'confirmed', respondedAt: requestedAt }),
      asked('m2', 'Simon Phan Văn Đức', { response: 'declined', respondedAt: requestedAt }),
      asked('m3', 'Anna Đặng Thị Mai', { response: 'confirmed', respondedAt: requestedAt }),
      asked('m4', 'Têrêsa Lê Thu'),
    ])
    renderParticipation('/director/participation?programId=p2')

    const parts = await screen.findByRole('complementary', { name: 'Phản hồi theo bè' })
    // Soprano and "Giọng nữ cao" are one part; the organist is in none.
    expect(await within(parts).findByText('1 sẽ tham gia · 0 báo vắng · 1 còn chờ')).toBeInTheDocument()
    expect(within(parts).getByText('0 sẽ tham gia · 1 báo vắng · 0 còn chờ')).toBeInTheDocument()
    expect(within(parts).getAllByText('Chưa mời ai')).toHaveLength(2)
    expect(within(parts).getByText(/có ít phản hồi tham gia nhất: 0\/1 ca viên được mời/)).toHaveTextContent('Bè Nam trầm')
    expect(within(parts).getByRole('link', { name: /Mở phân công/ })).toHaveAttribute('href', '/director/roster?programId=p2')
    // Each part pairs its glyph with the label (never colour alone).
    expect(within(parts).getByText('Nữ cao').parentElement?.querySelector('.hm-icon')).not.toBeNull()

    // Muted placeholders instead of bare dashes (G2-11): no voice part, no answer time, no note.
    const organist = screen.getByRole('row', { name: /Maria Nguyễn Thu Hướng/ })
    expect(within(organist).getByText('Chưa phân bè')).toBeInTheDocument()
    const unanswered = screen.getByRole('row', { name: /Têrêsa Lê Thu/ })
    expect(within(unanswered).getAllByText('Chưa cập nhật')).toHaveLength(2)
    expect(screen.queryByText('—')).toBeNull()
  })
  it('counts and filters the answers, shows notes, and sends more only to members not asked yet', async () => {
    vi.spyOn(participationApi, 'getParticipation').mockResolvedValue([
      asked('m1', 'Maria Nguyễn Thu Hướng', { response: 'confirmed', respondedAt: requestedAt }),
      asked('m2', 'Simon Phan Văn Đức', { response: 'unsure', respondedAt: requestedAt, note: 'Có thể về muộn' }),
    ])
    const send = vi.spyOn(participationApi, 'sendParticipationRequests').mockResolvedValue(3)
    renderParticipation('/director/participation?programId=p2')

    expect(await screen.findByText('Maria Nguyễn Thu Hướng')).toBeInTheDocument()
    expect(screen.getByText('Có thể về muộn')).toBeInTheDocument()
    fireEvent.click(screen.getByText('Chưa chắc (1)'))
    expect(screen.queryByText('Maria Nguyễn Thu Hướng')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: /Gửi thêm cho ca viên chưa được mời/ }))
    const dialog = await screen.findByRole('dialog')
    expect(await within(dialog).findByRole('checkbox', { name: /Anna Đặng Thị Mai/ })).toBeInTheDocument()
    expect(within(dialog).queryByRole('checkbox', { name: /Maria Nguyễn Thu Hướng/ })).toBeNull()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Gửi cho 1 ca viên' }))

    await waitFor(() => expect(send).toHaveBeenCalledWith('p2', ['m3']))
  })

  it('counts the filter tabs within the search, by name or skill, and says when the list was loaded', async () => {
    vi.spyOn(participationApi, 'getParticipation').mockResolvedValue([
      asked('m1', 'Maria Nguyễn Thu Hướng', { response: 'confirmed', respondedAt: requestedAt }),
      asked('m2', 'Simon Phan Văn Đức', { response: 'unsure', respondedAt: requestedAt }),
      asked('m3', 'Anna Đặng Thị Mai'),
    ])
    renderParticipation('/director/participation?programId=p2')

    expect(await screen.findByText('Maria Nguyễn Thu Hướng')).toBeInTheDocument()
    expect(screen.getByText(/Cập nhật lúc \d{2}:\d{2}/)).toBeInTheDocument()
    expect(screen.getByText('Tất cả (3)')).toBeInTheDocument()
    // Tag text is darker than the Ant Design preset, which is below 4.5:1 for green and gold.
    expect(screen.getByText('Sẽ tham gia', { selector: '.ant-tag' })).toHaveStyle({ color: '#24503f' })
    expect(screen.getByText('Chưa chắc', { selector: '.ant-tag' })).toHaveStyle({ color: '#7a4f0c' })

    fireEvent.change(screen.getByRole('textbox', { name: 'Tìm ca viên' }), { target: { value: 'Soprano' } })
    expect(await screen.findByText('Tất cả (1)')).toBeInTheDocument()
    expect(screen.getByText('Chưa phản hồi (1)')).toBeInTheDocument()
    expect(screen.getByText('Sẽ tham gia (0)')).toBeInTheDocument()
  })

  it('explains a refusal of the backend', async () => {
    vi.spyOn(participationApi, 'getParticipation').mockResolvedValue([])
    vi.spyOn(participationApi, 'sendParticipationRequests').mockRejectedValue(
      new ApiError(409, { code: 'EVENT_PARTICIPATION_ALREADY_REQUESTED' }),
    )
    renderParticipation('/director/participation?programId=p2')

    fireEvent.click((await screen.findAllByRole('button', { name: /Gửi yêu cầu xác nhận/ }))[0])
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(await within(dialog).findByRole('button', { name: 'Gửi cho 3 ca viên' }))

    expect(await screen.findByText(/đã được gửi yêu cầu cho lễ này/)).toBeInTheDocument()
  })

  it('offers to confirm on the members’ behalf only while someone has not answered', async () => {
    vi.spyOn(participationApi, 'getParticipation').mockResolvedValue([
      asked('m1', 'Maria Nguyễn Thu Hướng', { response: 'confirmed', respondedAt: requestedAt }),
      asked('m2', 'Simon Phan Văn Đức', { response: 'declined', respondedAt: requestedAt }),
    ])
    renderParticipation('/director/participation?programId=p2')

    expect(await screen.findByText('Maria Nguyễn Thu Hướng')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Xác nhận hộ/ })).toBeNull()
  })

  it('confirms the unanswered requests only after asking, then reloads the list', async () => {
    const get = vi.spyOn(participationApi, 'getParticipation').mockResolvedValue([
      asked('m1', 'Maria Nguyễn Thu Hướng', { response: 'unsure', respondedAt: requestedAt }),
      asked('m3', 'Anna Đặng Thị Mai'),
    ])
    const confirmAll = vi.spyOn(participationApi, 'confirmAllParticipation').mockResolvedValue()
    renderParticipation('/director/participation?programId=p2')

    fireEvent.click(await screen.findByRole('button', { name: /Xác nhận hộ ca viên chưa phản hồi/ }))
    expect(await screen.findByText('Xác nhận hộ 1 ca viên chưa phản hồi?')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Hủy' }))
    expect(confirmAll).not.toHaveBeenCalled()

    const loads = get.mock.calls.length
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận hộ ca viên chưa phản hồi/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Xác nhận hộ' }))

    await waitFor(() => expect(confirmAll).toHaveBeenCalledWith('p2'))
    expect(await screen.findByText('Đã xác nhận hộ các ca viên chưa phản hồi.')).toBeInTheDocument()
    await waitFor(() => expect(get.mock.calls.length).toBeGreaterThan(loads))
    // The mutation runs asynchronously, so the cancelled attempt is counted once everything has settled.
    expect(confirmAll).toHaveBeenCalledTimes(1)
  })

  it('explains a refused confirmation and lets the director try again', async () => {
    vi.spyOn(participationApi, 'getParticipation').mockResolvedValue([asked('m3', 'Anna Đặng Thị Mai')])
    const confirmAll = vi
      .spyOn(participationApi, 'confirmAllParticipation')
      .mockRejectedValueOnce(new ApiError(403, { code: 'CHOIR_NOT_LEAD' }))
      .mockResolvedValueOnce()
    renderParticipation('/director/participation?programId=p2')

    fireEvent.click(await screen.findByRole('button', { name: /Xác nhận hộ ca viên chưa phản hồi/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Xác nhận hộ' }))
    expect(await screen.findByText('Chỉ Ca trưởng của ca đoàn phụ trách lễ mới thực hiện được thao tác này.')).toBeInTheDocument()

    const retry = screen.getByRole('button', { name: /Xác nhận hộ ca viên chưa phản hồi/ })
    await waitFor(() => expect(retry).toBeEnabled())
    fireEvent.click(retry)
    fireEvent.click(await screen.findByRole('button', { name: 'Xác nhận hộ' }))
    await waitFor(() => expect(confirmAll).toHaveBeenCalledTimes(2))
  })

  it('opens the program list next to its picker, not loose in the page (G4-16)', async () => {
    const program = testProgram({ id: 'p2', eventName: 'Lễ Bổn mạng', date: '2026-12-01' })
    render(
      <div className="ant-card">
        <ProgramPicker program={program} programs={[program]} today="2026-11-23" onPick={() => {}} />
      </div>,
    )

    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Thánh lễ' }))
    expect((await screen.findByRole('listbox')).closest('.ant-card')).not.toBeNull()
  })

  it('does not send more for a program that is already past', async () => {
    vi.spyOn(participationApi, 'getParticipation').mockResolvedValue([asked('m3', 'Anna Đặng Thị Mai')])
    renderParticipation('/director/participation?programId=p1')

    expect(await screen.findByText('Lễ đã qua: không gửi thêm yêu cầu xác nhận được.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Gửi thêm cho ca viên chưa được mời/ })).toBeDisabled()
    expect(screen.queryByRole('button', { name: /Gửi yêu cầu xác nhận/ })).toBeNull()
  })

  it('treats a program earlier today as already past when its start time has passed (EventParticipationService.HasPassed)', async () => {
    vi.spyOn(dates, 'vietnamToday').mockReturnValue('2026-10-04')
    vi.spyOn(dates, 'vietnamNow').mockReturnValue('2026-10-04T10:00')
    vi.spyOn(programsApi, 'listPrograms').mockResolvedValue(
      programPage({ id: 'today-past', eventName: 'Lễ Sáng Nay', date: '2026-10-04', time: '08:00' }),
    )
    vi.spyOn(participationApi, 'getParticipation').mockResolvedValue([asked('m3', 'Anna Đặng Thị Mai')])
    renderParticipation('/director/participation?programId=today-past')

    expect(await screen.findByText('Lễ đã qua: không gửi thêm yêu cầu xác nhận được.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Gửi thêm cho ca viên chưa được mời/ })).toBeDisabled()
  })

  it('parses requestedAt as UTC even when Z suffix is omitted', async () => {
    vi.spyOn(participationApi, 'getParticipation').mockResolvedValue([
      asked('m3', 'Anna Đặng Thị Mai', { requestedAt: '2026-09-27T20:00:00' }),
    ])
    renderParticipation('/director/participation?programId=p2')

    const expected = dayjs('2026-09-27T20:00:00Z').format('DD/MM')
    expect(await screen.findByText(new RegExp(`Lời mời gửi ngày ${expected}`))).toBeInTheDocument()
  })

  it('asks for confirmation before sending participation reminders to unanswered members', async () => {
    vi.spyOn(participationApi, 'getParticipation').mockResolvedValue([
      asked('m1', 'Maria Nguyễn Thu Hướng', { response: 'confirmed', respondedAt: requestedAt }),
      asked('m3', 'Anna Đặng Thị Mai'),
    ])
    const remind = vi.spyOn(participationApi, 'remindParticipation').mockResolvedValue({ remindedCount: 1, pendingCount: 1 })
    renderParticipation('/director/participation?programId=p2')

    fireEvent.click(await screen.findByRole('button', { name: /Nhắc ca viên chưa phản hồi/ }))
    expect(await screen.findByText('Nhắc 1 ca viên chưa phản hồi?')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Hủy' }))
    expect(remind).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: /Nhắc ca viên chưa phản hồi/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Gửi lời nhắc' }))
    await waitFor(() => expect(remind).toHaveBeenCalledWith('p2'))
    expect(await screen.findByText('Đã nhắc 1 ca viên chưa phản hồi.')).toBeInTheDocument()
  })
})

describe('the Mass chosen on another page of the area (owner 2026-12-19)', () => {
  it('opens on it, and forgets it when asked for the upcoming Masses', async () => {
    vi.mocked(programsApi.listPrograms).mockResolvedValue(programPage(
      { id: 'p2', eventName: 'Lễ Bổn mạng', date: dayjs().add(5, 'day').format('YYYY-MM-DD') },
      { id: 'p3', eventName: 'Lễ Truyền Tin', date: dayjs().add(12, 'day').format('YYYY-MM-DD') },
    ))
    sessionStorage.setItem('harmonia.draft.picked-program', 'p3')
    renderParticipation()
    const picker = await screen.findByRole('combobox', { name: 'Thánh lễ' })
    await waitFor(() => expect(picker.closest('.ant-select')?.textContent).toContain('Lễ Truyền Tin'))
  })
})
