import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as choirsApi from '@/features/choirs/api/choirsApi'
import * as membersApi from '@/features/members/api/membersApi'
import { ApiError } from '@/lib/api/errors'
import { clearSession, setSession, type ApiRoleName } from '@/lib/auth/session'
import { renderPage } from '@/test/renderPage'
import * as api from './api/nominationsApi'
import { NominationsPage } from './pages/NominationsPage'
import { nominationActions, type NominationDetail, type NominationStatus } from './types'

const asRole = (roleName: ApiRoleName, id = 'u1') =>
  setSession({ accessToken: 't', accessTokenExpiresAt: '2099-01-01T00:00:00Z', refreshToken: 'r', user: { id, email: 'a@b.c', roleName } })

const detail = (status: NominationStatus, overrides: Partial<NominationDetail> = {}): NominationDetail => ({
  id: 'n1',
  memberId: 'm1',
  memberFullName: 'An Nguyễn',
  nominatedById: 'u9',
  nominatedByFullName: 'Bình Trần',
  reason: 'Bắt nhịp tốt',
  proposedChoirId: null,
  proposedChoirName: null,
  status,
  reviewedAt: null,
  reviewNote: null,
  trainingWaiverReason: null,
  appointedChoirName: null,
  appointedAt: null,
  createdAt: '2026-11-08T08:00:00Z',
  stats: {
    firstJoinedDate: '2023-05-01', tenureMonths: 42, minTenureMonths: 24, meetsTenure: true,
    attendanceRecorded: 40, attendancePresent: 20, attendancePercent: 50, minAttendancePercent: 80, meetsAttendance: false,
    servedEventCount: 31, minServedEvents: 20, meetsServedEvents: true,
    hasConductingSkill: true, isConductingSkillRequired: true, meetsConductingSkill: true, meetsAll: false,
  },
  ...overrides,
})

function withNomination(item: NominationDetail) {
  vi.spyOn(api, 'listNominations').mockResolvedValue({ items: [item], pageNumber: 1, pageSize: 20, totalCount: 1, totalPages: 1 })
  vi.spyOn(api, 'getNomination').mockResolvedValue(item)
  vi.spyOn(api, 'listTrainings').mockResolvedValue([])
}

const open = async () => {
  renderPage(<NominationsPage area="Khu" />, '/x')
  fireEvent.click(await screen.findByRole('button', { name: 'Xem đề cử An Nguyễn' }))
  await screen.findByText('Lịch sử quyết định')
}

beforeEach(() => asRole('ParishPriest'))
afterEach(() => {
  vi.restoreAllMocks()
  clearSession()
})

describe('nominationActions', () => {
  it.each<[NominationStatus, ApiRoleName, boolean, string[]]>([
    ['Pending', 'ChoirDirector', true, ['withdraw']],
    ['Pending', 'ChoirDirector', false, []],
    ['Pending', 'ParishPriest', false, ['approve', 'reject']],
    ['Pending', 'ParishPriest', true, ['withdraw', 'approve', 'reject']],
    ['Approved', 'ParishPriest', false, ['waive', 'cancel', 'startTraining']],
    ['Approved', 'Admin', false, []],
    ['InTraining', 'ParishPriest', false, ['cancel']],
    ['Trained', 'ParishPriest', false, ['cancel', 'startTraining']],
    ['Trained', 'Admin', false, ['appoint']],
    ['Appointed', 'Admin', false, []],
    ['Rejected', 'ParishPriest', true, []],
    ['Cancelled', 'ChoirDirector', true, []],
  ])('%s for %s (creator %s)', (status, role, creator, expected) => {
    expect(nominationActions(status, role, creator)).toEqual(expected)
  })
})

describe('NominationsPage', () => {
  it('offers the Parish Priest the decision, and warns about the record without blocking', async () => {
    withNomination(detail('Pending'))
    await open()

    expect(screen.getByRole('button', { name: 'Duyệt' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Từ chối' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Rút đề cử' })).toBeNull()
    expect(screen.getByText(/50% \(20\/40 buổi\), cần 80%/)).toHaveTextContent('Chưa đạt')
  })

  it('appoints without choosing a choir, which the Admin gives afterwards (BE 116e177)', async () => {
    asRole('Admin')
    withNomination(detail('Trained', { proposedChoirId: 'c1', proposedChoirName: 'Ca đoàn Cecilia' }))
    const appoint = vi.spyOn(api, 'appointNomination').mockResolvedValue(detail('Appointed', { appointedAt: '2026-12-03T02:00:00Z' }))
    await open()

    fireEvent.click(screen.getByRole('button', { name: 'Bổ nhiệm' }))
    const dialog = (await screen.findByText('Bổ nhiệm An Nguyễn')).closest('.ant-modal') as HTMLElement
    expect(within(dialog).queryByRole('combobox')).toBeNull()
    expect(within(dialog).queryByText(/Ca đoàn Cecilia/)).toBeNull()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Bổ nhiệm' }))

    await waitFor(() => expect(appoint).toHaveBeenCalledWith('n1'))
  })

  it('records "Đạt" only once the member has uploaded the certificate (BE 20f6307)', async () => {
    withNomination(detail('InTraining'))
    vi.spyOn(api, 'listTrainings').mockResolvedValue([
      { id: 't1', courseName: 'Khoá Ca trưởng 2026', organizer: null, startDate: '2026-11-15', endDate: null, result: 'InProgress', resultNote: null, certificateFileName: null, certificateUrl: null },
    ])
    await open()

    expect(await screen.findByText('Chờ ca viên nộp chứng chỉ trên ứng dụng.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Tải chứng chỉ lên/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Ghi kết quả' }))
    expect(await screen.findByRole('radio', { name: 'Đạt' })).toBeDisabled()
    expect(screen.getByRole('radio', { name: 'Không đạt' })).toBeEnabled()
  })

  it('requires a reason to reject and shows it in the call', async () => {
    withNomination(detail('Pending'))
    const reject = vi.spyOn(api, 'rejectNomination').mockResolvedValue(detail('Rejected'))
    await open()

    fireEvent.click(screen.getByRole('button', { name: 'Từ chối' }))
    const note = await screen.findByLabelText('Lý do từ chối')
    fireEvent.click(screen.getByRole('button', { name: 'Từ chối đề cử' }))
    expect(await screen.findByText('Vui lòng nhập lý do.')).toBeInTheDocument()
    expect(reject).not.toHaveBeenCalled()

    fireEvent.change(note, { target: { value: ' Chưa đủ thâm niên ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Từ chối đề cử' }))
    await waitFor(() => expect(reject).toHaveBeenCalledWith('n1', 'Chưa đủ thâm niên'))
  })

  it('explains a status that changed meanwhile', async () => {
    withNomination(detail('Pending'))
    vi.spyOn(api, 'approveNomination').mockRejectedValue(new ApiError(409, { code: 'DIRECTOR_NOMINATION_INVALID_STATUS' }))
    await open()

    fireEvent.click(screen.getByRole('button', { name: 'Duyệt' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Duyệt đề cử' }))
    expect(await screen.findByText(/vừa đổi trạng thái/)).toBeInTheDocument()
  })

  it('shows a Choir Director only the withdrawal of their own pending nomination', async () => {
    asRole('ChoirDirector', 'u9')
    withNomination(detail('Pending'))
    await open()

    expect(screen.getByRole('button', { name: 'Rút đề cử' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Duyệt' })).toBeNull()
  })

  it('keeps the decisions in the history', async () => {
    withNomination(detail('Rejected', { reviewedAt: '2026-11-09T08:00:00Z', reviewNote: 'Chưa đủ thâm niên' }))
    await open()

    expect(screen.getByText(/Cha xứ từ chối. Lý do: Chưa đủ thâm niên/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Duyệt' })).toBeNull()
  })

  it('lets a Choir Director nominate after seeing the record, and explains an open nomination', async () => {
    asRole('ChoirDirector', 'u9')
    vi.spyOn(api, 'listNominations').mockResolvedValue({ items: [], pageNumber: 1, pageSize: 20, totalCount: 0, totalPages: 0 })
    // A Choir Director loads every member of their own choirs directly instead of parish page 1.
    vi.spyOn(choirsApi, 'listChoirs').mockResolvedValue([{ id: 'c1', name: 'Ca đoàn Cecilia', isActive: true }])
    const ownMembers = vi.spyOn(choirsApi, 'listMembersOfChoir').mockResolvedValue([
      { memberId: 'm1', fullName: 'An Nguyễn', email: 'an@giaoxu.org', joinedDate: '2024-01-01' },
    ])
    vi.spyOn(api, 'getEligibility').mockResolvedValue(detail('Pending').stats)
    const create = vi.spyOn(api, 'createNomination').mockRejectedValue(new ApiError(409, { code: 'DIRECTOR_NOMINATION_ALREADY_OPEN' }))
    renderPage(<NominationsPage area="Khu" />, '/x')

    fireEvent.click((await screen.findAllByRole('button', { name: /Đề cử Ca trưởng/ }))[0])
    const drawer = within(await screen.findByRole('dialog'))
    fireEvent.click(drawer.getByRole('button', { name: 'Gửi đề cử' }))
    expect(await drawer.findByText('Vui lòng chọn ca viên.')).toBeInTheDocument()
    expect(create).not.toHaveBeenCalled()

    await waitFor(() => expect(ownMembers).toHaveBeenCalledWith('c1'))
    fireEvent.mouseDown(drawer.getByLabelText(/Ca viên/))
    const offered = await screen.findByTitle('An Nguyễn')
    fireEvent.click(offered)
    expect(await drawer.findByText(/Ca viên chưa đáp ứng đủ các tiêu chí tham khảo/)).toBeInTheDocument()

    fireEvent.change(drawer.getByLabelText(/Lý do đề cử/), { target: { value: 'Bắt nhịp tốt' } })
    fireEvent.click(drawer.getByRole('button', { name: 'Gửi đề cử' }))
    await waitFor(() => expect(create.mock.calls[0][0]).toMatchObject({ memberId: 'm1', reason: 'Bắt nhịp tốt' }))
    expect(await drawer.findByText(/đang có một đề cử chưa kết thúc/)).toBeInTheDocument()
  }, 30_000)
  it('warns before sending when the chosen member already has an open nomination (audit D-2)', async () => {
    asRole('ChoirDirector', 'u9')
    // The director's own open nomination of m1, in training.
    vi.spyOn(api, 'listNominations').mockImplementation(async (status) => {
      const items = status === 'InTraining' ? [detail('InTraining')] : []
      return { items, pageNumber: 1, pageSize: 100, totalCount: items.length, totalPages: 1 }
    })
    vi.spyOn(choirsApi, 'listChoirs').mockResolvedValue([{ id: 'c1', name: 'Ca đoàn Cecilia', isActive: true }])
    vi.spyOn(choirsApi, 'listMembersOfChoir').mockResolvedValue([
      { memberId: 'm1', fullName: 'An Nguyễn', email: 'an@giaoxu.org', joinedDate: '2024-01-01' },
    ])
    vi.spyOn(api, 'getEligibility').mockResolvedValue(detail('Pending').stats)
    const create = vi.spyOn(api, 'createNomination')
    renderPage(<NominationsPage area="Khu" />, '/x')

    fireEvent.click((await screen.findAllByRole('button', { name: /Đề cử Ca trưởng/ }))[0])
    const drawer = within(await screen.findByRole('dialog'))
    fireEvent.mouseDown(drawer.getByLabelText(/Ca viên/))
    fireEvent.click(await screen.findByTitle('An Nguyễn'))

    expect(await drawer.findByText('An Nguyễn đang có một đề cử chưa kết thúc (Đang tập huấn).')).toBeInTheDocument()
    expect(drawer.getByRole('button', { name: 'Gửi đề cử' })).toBeDisabled()
    expect(create).not.toHaveBeenCalled()
  }, 30_000)

  it('warns about an open nomination the director cannot see, from hasOpenNomination (B75)', async () => {
    asRole('ChoirDirector', 'u9')
    vi.spyOn(api, 'listNominations').mockResolvedValue({ items: [], pageNumber: 1, pageSize: 100, totalCount: 0, totalPages: 0 })
    vi.spyOn(choirsApi, 'listChoirs').mockResolvedValue([{ id: 'c1', name: 'Ca đoàn Cecilia', isActive: true }])
    vi.spyOn(choirsApi, 'listMembersOfChoir').mockResolvedValue([
      { memberId: 'm1', fullName: 'An Nguyễn', email: 'an@giaoxu.org', joinedDate: '2024-01-01' },
    ])
    vi.spyOn(api, 'getEligibility').mockResolvedValue({ ...detail('Pending').stats, hasOpenNomination: true })
    renderPage(<NominationsPage area="Khu" />, '/x')

    fireEvent.click((await screen.findAllByRole('button', { name: /Đề cử Ca trưởng/ }))[0])
    const drawer = within(await screen.findByRole('dialog'))
    fireEvent.mouseDown(drawer.getByLabelText(/Ca viên/))
    fireEvent.click(await screen.findByTitle('An Nguyễn'))

    expect(await drawer.findByText('Ca viên này đang có một đề cử chưa kết thúc.')).toBeInTheDocument()
    expect(drawer.getByRole('button', { name: 'Gửi đề cử' })).toBeDisabled()
  }, 30_000)

  it('filters by status in the shared FilterBar and names the actions column', async () => {
    withNomination(detail('Pending'))
    renderPage(<NominationsPage area="Khu" />, '/x')

    expect(await screen.findByRole('columnheader', { name: 'Thao tác' })).toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: 'Ca đoàn đề xuất' })).toBeNull()
    expect(screen.getByRole('status')).toHaveTextContent('1 đề cử')
    expect(screen.getByRole('button', { name: 'Xoá bộ lọc' })).toBeDisabled()
  })

  it('reads the status filter and page from the URL, so Back returns to them (audit F-2)', async () => {
    withNomination(detail('Pending'))
    renderPage(<NominationsPage area="Khu" />, '/x', '/x?status=Approved&page=2')

    await waitFor(() => expect(api.listNominations).toHaveBeenCalledWith('Approved', 2, expect.any(Number)))
    expect(await screen.findByRole('button', { name: 'Xoá bộ lọc' })).toBeEnabled()
  })

  it('starts a new nomination from a rejected one, with its member and the last reason (audit D-5)', async () => {
    withNomination(detail('Rejected', { reviewNote: 'Chưa đủ chuyên cần' }))
    vi.spyOn(membersApi, 'searchMembers').mockResolvedValue({ items: [], pageNumber: 1, pageSize: 20, totalCount: 0, totalPages: 0 })
    vi.spyOn(choirsApi, 'listChoirs').mockResolvedValue([])
    vi.spyOn(api, 'getEligibility').mockResolvedValue(detail('Pending').stats)
    await open()

    fireEvent.click(screen.getByRole('button', { name: 'Đề cử lại' }))

    expect(await screen.findByText('Lần đề cử trước chưa được Cha xứ chấp thuận')).toBeInTheDocument()
    expect(screen.getByText(/^Lý do: Chưa đủ chuyên cần\./)).toBeInTheDocument()
    await waitFor(() => expect(api.getEligibility).toHaveBeenCalledWith('m1'))
  }, 30_000)

  it('opens the nomination named in the URL, as a notification link does (audit F-1)', async () => {
    withNomination(detail('Pending'))
    renderPage(<NominationsPage area="Khu" />, '/x', '/x?nomination=n1')

    expect(await screen.findByText('Lịch sử quyết định')).toBeInTheDocument()
    expect(api.getNomination).toHaveBeenCalledWith('n1')
  })

  it('ignores an unknown status in the URL instead of sending it to the server', async () => {
    withNomination(detail('Pending'))
    renderPage(<NominationsPage area="Khu" />, '/x', '/x?status=constructor')

    await waitFor(() => expect(api.listNominations).toHaveBeenCalledWith(undefined, 1, expect.any(Number)))
  })

  it('closes the detail from the footer, next to the actions or alone (ViewDrawer)', async () => {
    withNomination(detail('Pending'))
    await open()
    const footerButtons = within(screen.getByRole('dialog')).getAllByRole('button', { name: 'Đóng' })
    expect(footerButtons.length).toBeGreaterThan(0)
    expect(screen.getByRole('button', { name: 'Duyệt' })).toBeInTheDocument()
  })

  it('shows Admin only the default close button when no action is open', async () => {
    asRole('Admin')
    withNomination(detail('Approved'))
    await open()
    const footer = document.querySelector('.ant-drawer-footer') as HTMLElement
    expect(within(footer).getByRole('button', { name: 'Đóng' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Bổ nhiệm' })).toBeNull()
  })

  it('lets the Parish Priest search the whole parish to nominate', async () => {
    vi.spyOn(api, 'listNominations').mockResolvedValue({ items: [], pageNumber: 1, pageSize: 20, totalCount: 0, totalPages: 0 })
    const search = vi.spyOn(membersApi, 'searchMembers').mockResolvedValue({ items: [], pageNumber: 1, pageSize: 20, totalCount: 0, totalPages: 0 })
    vi.spyOn(choirsApi, 'listChoirs').mockResolvedValue([])
    renderPage(<NominationsPage area="Khu" />, '/x')

    fireEvent.click((await screen.findAllByRole('button', { name: /Đề cử Ca trưởng/ }))[0])
    await waitFor(() => expect(search).toHaveBeenCalledWith({ search: '', status: 'active' }, { pageNumber: 1, pageSize: 20 }))
    expect(screen.queryByText(/chưa cấp danh sách ca viên/)).toBeNull()
  })
})
