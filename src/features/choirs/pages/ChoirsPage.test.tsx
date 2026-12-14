import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as membersApi from '@/features/members/api/membersApi'
import * as accountsApi from '@/features/users/api/accountsApi'
import { ApiError } from '@/lib/api/errors'
import { renderPage } from '@/test/renderPage'
import { clearSession, setSession } from '@/lib/auth/session'
import * as api from '../api/choirsApi'
import * as joinRequestsApi from '../api/joinRequestsApi'
import { EventChoirsCard } from '../components/EventChoirsCard'
import type { Choir, ChoirMembership } from '../types'
import { AdminChoirsPage, DirectorChoirsPage } from './ChoirsPage'
import { DirectorJoinRequestsPage } from './JoinRequestsPage'

const choir = (overrides: Partial<Choir> = {}): Choir => ({
  id: 'c1',
  name: 'Ca đoàn Cecilia',
  description: 'Hát lễ Chúa nhật 8g00',
  isActive: true,
  directorId: 'd1',
  directorName: 'Giuse Trần Văn An',
  ...overrides,
})

const membership = (memberId: string, fullName: string): ChoirMembership => ({
  memberId,
  fullName,
  email: `${memberId}@giaoxu.org`,
  joinedDate: '2025-01-10',
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('ChoirsPage', () => {
  it('shows Director choir cards and real member count or Chưa có dữ liệu on error (G2-10, R2.6)', async () => {
    vi.spyOn(api, 'listChoirs').mockResolvedValue([
      choir({ id: 'c1', name: 'Ca đoàn Cecilia' }),
      choir({ id: 'c2', name: 'Ca đoàn Têrêsa' }),
    ])
    vi.spyOn(api, 'listMembersOfChoir').mockImplementation(async (id) => {
      if (id === 'c1') return [membership('m1', 'Maria Lan'), membership('m2', 'Giuse Bình')]
      throw new ApiError(404, { code: 'CHOIR_NOT_FOUND' })
    })

    renderPage(<DirectorChoirsPage />, '/director/choirs')

    expect(await screen.findByRole('heading', { name: 'Ca đoàn của tôi' })).toBeInTheDocument()
    const card1 = (await screen.findByText('Ca đoàn Cecilia')).closest('li') as HTMLElement
    const card2 = screen.getByText('Ca đoàn Têrêsa').closest('li') as HTMLElement
    await waitFor(() => expect(within(card1).getByText('2 ca viên')).toBeInTheDocument())
    await waitFor(() => expect(within(card2).getByText('Chưa có dữ liệu')).toBeInTheDocument())
    expect(within(card2).queryByText('0 ca viên')).toBeNull()
  })

  it('opens ChoirMembersDrawer as ViewDrawer with ACTIONS_COLUMN_TITLE and preserves adding members', async () => {
    vi.spyOn(api, 'listChoirs').mockResolvedValue([choir()])
    vi.spyOn(api, 'listMembersOfChoir').mockResolvedValue([membership('m1', 'Maria Lan')])
    vi.spyOn(membersApi, 'listAllChoirMembers').mockResolvedValue([
      { id: 'm1', fullName: 'Maria Lan', skills: [] },
      { id: 'm2', fullName: 'Phêrô Dũng', skills: [] },
    ])

    renderPage(<DirectorChoirsPage />, '/director/choirs')

    fireEvent.click(await screen.findByRole('button', { name: 'Ca viên của Ca đoàn Cecilia' }))
    const dialog = await screen.findByRole('dialog', { name: 'Ca viên của Ca đoàn Cecilia' })
    expect(within(dialog).getByRole('columnheader', { name: 'Thao tác' })).toBeInTheDocument()
    expect(within(dialog).getByText('Maria Lan')).toBeInTheDocument()

    const footer = document.querySelector('.ant-drawer-footer') as HTMLElement
    expect(within(footer).getByRole('button', { name: 'Đóng' })).toBeInTheDocument()

    fireEvent.click(within(dialog).getByRole('button', { name: 'Thêm ca viên' }))
    expect(within(dialog).getByText('Thêm ca viên vào Ca đoàn Cecilia')).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Hủy' })).toBeInTheDocument()
  })

  it('lets a Choir Director invite only members without a choir, and says it is an invitation (ChoirService.cs:210-219)', async () => {
    setSession({
      accessToken: 'a',
      accessTokenExpiresAt: '2099-01-01T00:00:00Z',
      refreshToken: 'r',
      user: { id: 'd1', email: 'd@giaoxu.org', roleName: 'ChoirDirector' },
    })
    vi.spyOn(api, 'listChoirs').mockResolvedValue([choir()])
    vi.spyOn(api, 'listMembersOfChoir').mockResolvedValue([membership('m1', 'Maria Lan')])
    vi.spyOn(membersApi, 'listAllChoirMembers').mockResolvedValue([
      { id: 'm2', fullName: 'Phêrô Dũng', skills: [], choirs: [] },
      { id: 'm3', fullName: 'Anna Hoa', skills: [], choirs: [{ id: 'c9', name: 'Ca đoàn Thiếu nhi' }] },
    ])
    const add = vi.spyOn(api, 'addChoirMembers').mockResolvedValue()

    renderPage(<DirectorChoirsPage />, '/director/choirs')
    fireEvent.click(await screen.findByRole('button', { name: 'Ca viên của Ca đoàn Cecilia' }))
    const dialog = await screen.findByRole('dialog', { name: 'Ca viên của Ca đoàn Cecilia' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Mời ca viên' }))
    expect(within(dialog).getByText('Mời ca viên vào Ca đoàn Cecilia')).toBeInTheDocument()

    fireEvent.mouseDown(within(dialog).getByRole('combobox', { name: 'Ca viên cần mời' }))
    expect(await screen.findByRole('option', { name: 'Phêrô Dũng' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'Anna Hoa' })).toBeNull()
    fireEvent.click((await screen.findAllByTitle('Phêrô Dũng')).find((node) => node.classList.contains('ant-select-item-option')) as HTMLElement)
    fireEvent.click(within(dialog).getByRole('button', { name: /^Gửi lời mời/ }))

    await waitFor(() => expect(add).toHaveBeenCalled())
    expect(await screen.findByText('Đã gửi lời mời tham gia Ca đoàn Cecilia (ca viên đã được mời trước đó sẽ không nhận lại thông báo). Ca viên sẽ vào ca đoàn sau khi chấp nhận lời mời.')).toBeInTheDocument()
    clearSession()
  })

  it('preserves AdminChoirsPage table, EmptyCell, ACTIONS_COLUMN_TITLE and form drawer', async () => {
    vi.spyOn(api, 'listChoirs').mockResolvedValue([choir({ directorId: undefined, directorName: undefined })])
    vi.spyOn(api, 'listMembersOfChoir').mockResolvedValue([])
    vi.spyOn(membersApi, 'listAllChoirMembers').mockResolvedValue([])
    vi.spyOn(accountsApi, 'listAccounts').mockResolvedValue({ items: [], pageNumber: 1, pageSize: 100, totalCount: 0, totalPages: 0 })

    renderPage(<AdminChoirsPage />, '/admin/choirs')

    const table = await screen.findByRole('table')
    expect(within(table).getByRole('columnheader', { name: 'Ca trưởng phụ trách' })).toBeInTheDocument()
    expect(within(table).getByRole('columnheader', { name: 'Thao tác' })).toBeInTheDocument()
    expect(within(table).getByText('Chưa có')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Thêm ca đoàn' }))
    const dialog = await screen.findByRole('dialog', { name: 'Thêm ca đoàn' })
    expect(within(dialog).getByLabelText('Mô tả')).toBeInTheDocument()
    expect(within(dialog).queryByText(/không bắt buộc/)).toBeNull()
  })

  it('shows one "Thêm ca đoàn" when the Admin has no choir, and none to a Director (SYS-06)', async () => {
    vi.spyOn(api, 'listChoirs').mockResolvedValue([])
    const all = vi.spyOn(membersApi, 'listAllChoirMembers').mockResolvedValue([])
    const { unmount } = renderPage(<AdminChoirsPage />, '/admin/choirs')

    expect(await screen.findByRole('heading', { name: 'Chưa có ca đoàn nào' })).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Thêm ca đoàn' })).toHaveLength(1)
    unmount()
    all.mockClear()

    renderPage(<DirectorChoirsPage />, '/director/choirs')
    expect(await screen.findByRole('heading', { name: 'Bạn chưa phụ trách ca đoàn nào' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Thêm ca đoàn' })).toBeNull()
    expect(all).not.toHaveBeenCalled()
  })

  it('never asks a Director with a choir for every member profile (Admin-only unplaced check)', async () => {
    vi.spyOn(api, 'listChoirs').mockResolvedValue([choir()])
    vi.spyOn(api, 'listMembersOfChoir').mockResolvedValue([membership('m1', 'Maria Lan')])
    const all = vi.spyOn(membersApi, 'listAllChoirMembers').mockResolvedValue([])
    renderPage(<DirectorChoirsPage />, '/director/choirs')

    // With a choir listed, the only caller (UnplacedMembersNotice) is reachable if the role gate breaks.
    const card = (await screen.findByText('Ca đoàn Cecilia')).closest('li') as HTMLElement
    await waitFor(() => expect(within(card).getByText('1 ca viên')).toBeInTheDocument())
    expect(screen.queryByText(/chưa thuộc ca đoàn nào/)).toBeNull()
    expect(all).not.toHaveBeenCalled()
  })

  it('lists unplaced members from every profile page and says so when the check fails (B54)', async () => {
    vi.spyOn(api, 'listChoirs').mockResolvedValue([choir()])
    vi.spyOn(api, 'listMembersOfChoir').mockResolvedValue([membership('m1', 'Maria Lan')])
    vi.spyOn(accountsApi, 'listAccounts').mockResolvedValue({ items: [], pageNumber: 1, pageSize: 100, totalCount: 0, totalPages: 0 })
    const all = vi.spyOn(membersApi, 'listAllChoirMembers').mockResolvedValue([
      { id: 'm1', fullName: 'Maria Lan', skills: [] },
      { id: 'm2', fullName: 'Phêrô Dũng', skills: [] },
    ])
    const { unmount } = renderPage(<AdminChoirsPage />, '/admin/choirs')

    expect(await screen.findByText('1 ca viên chưa thuộc ca đoàn nào')).toBeInTheDocument()
    expect(screen.getByText(/Phêrô Dũng/)).toBeInTheDocument()
    unmount()

    all.mockRejectedValue(new ApiError(403, undefined))
    renderPage(<AdminChoirsPage />, '/admin/choirs')
    expect(await screen.findByText('Không thể kiểm tra danh sách ca viên chưa thuộc ca đoàn.')).toBeInTheDocument()
  })

  it('preserves Parish Priest canEdit flow in EventChoirsCard', async () => {
    vi.spyOn(api, 'listEventChoirs').mockResolvedValue([
      { choirId: 'c1', name: 'Ca đoàn Cecilia', isActive: true, isLead: true, directorId: 'd1', directorName: 'Giuse An' },
    ])
    vi.spyOn(api, 'listChoirs').mockResolvedValue([choir()])

    renderPage(<EventChoirsCard eventId="e1" canEdit />, '/priest/programs/e1')

    const editBtn = await screen.findByRole('button', { name: 'Sửa ca đoàn phục vụ' })
    fireEvent.click(editBtn)
    expect(await screen.findByRole('button', { name: 'Hủy' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Lưu' })).toBeInTheDocument()
  })

  it('tells the Parish Priest when an added choir rehearses at the time of a joint session (BE 886a94d, B96)', async () => {
    const cecilia = { choirId: 'c1', name: 'Ca đoàn Cecilia', isActive: true, isLead: true, directorId: 'd1', directorName: 'Giuse An' }
    vi.spyOn(api, 'listEventChoirs').mockResolvedValue([cecilia])
    vi.spyOn(api, 'listChoirs').mockResolvedValue([choir(), choir({ id: 'c2', name: 'Ca đoàn Giuse' })])
    const local = (hour: number, minute = 0) => new Date(2026, 11, 18, hour, minute).toISOString()
    const update = vi.spyOn(api, 'updateEventChoirs').mockResolvedValue([
      cecilia,
      { choirId: 'c2', name: 'Ca đoàn Giuse', isActive: true, isLead: false, rehearsalConflicts: [{ jointStartTime: local(10, 15), startTime: local(10), endTime: local(11) }] },
    ])
    renderPage(<EventChoirsCard eventId="e1" canEdit />, '/priest/programs/e1')

    fireEvent.click(await screen.findByRole('button', { name: 'Sửa ca đoàn phục vụ' }))
    fireEvent.mouseDown(await screen.findByRole('combobox', { name: 'Ca đoàn phục vụ' }))
    fireEvent.click(await screen.findByTitle(/^Ca đoàn Giuse/))
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }))

    expect(await screen.findByText('Ca đoàn Giuse: buổi tập 10:00–11:00 ngày 18/12 trùng buổi tập chung lúc 10:15.')).toBeInTheDocument()
    expect(update).toHaveBeenCalledWith('e1', { choirIds: ['c1', 'c2'], leadChoirId: 'c1', reason: undefined })
  })
})

describe('JoinRequestsPage', () => {
  const request = (overrides: Partial<joinRequestsApi.JoinRequest> = {}): joinRequestsApi.JoinRequest => ({
    id: 'j1',
    memberId: 'm1',
    memberFullName: 'Anna Lê',
    currentChoirName: 'Ca đoàn Têrêsa',
    choirId: 'c1',
    choirName: 'Ca đoàn Cecilia',
    isInvitation: false,
    status: 'Pending',
    message: 'Con muốn hát bè nữ cao',
    rejectReason: null,
    reviewedAt: null,
    createdAt: '2026-12-01T02:00:00Z',
    ...overrides,
  })
  const pageOf = (items: joinRequestsApi.JoinRequest[]) => ({ items, pageNumber: 1, pageSize: 20, totalCount: items.length, totalPages: 1 })

  it('lists pending members’ requests, takes a member in, and asks a reason to refuse', async () => {
    const list = vi.spyOn(joinRequestsApi, 'listJoinRequests').mockResolvedValue(pageOf([request()]))
    const approve = vi.spyOn(joinRequestsApi, 'approveJoinRequest').mockResolvedValue()
    const reject = vi.spyOn(joinRequestsApi, 'rejectJoinRequest').mockResolvedValue()
    renderPage(<DirectorJoinRequestsPage />, '/director/choir-join-requests')

    expect(await screen.findByText('Đang ở Ca đoàn Têrêsa')).toBeInTheDocument()
    expect(list).toHaveBeenCalledWith({ status: 'Pending', isInvitation: false }, { pageNumber: 1, pageSize: 100 })

    fireEvent.click(screen.getByRole('button', { name: 'Nhận Anna Lê' }))
    const confirm = (await screen.findAllByText('Nhận Anna Lê vào Ca đoàn Cecilia?'))[0].closest('.ant-modal') as HTMLElement
    expect(within(confirm).getByText(/chuyển từ Ca đoàn Têrêsa sang Ca đoàn Cecilia/)).toBeInTheDocument()
    fireEvent.click(within(confirm).getByRole('button', { name: 'Nhận vào ca đoàn' }))
    await waitFor(() => expect(approve).toHaveBeenCalledWith('j1', expect.anything()))

    fireEvent.click(screen.getByRole('button', { name: 'Từ chối yêu cầu của Anna Lê' }))
    const modal = (await screen.findAllByText('Từ chối yêu cầu của Anna Lê?'))[0].closest('.ant-modal') as HTMLElement
    fireEvent.click(within(modal).getByRole('button', { name: 'Từ chối yêu cầu' }))
    expect(await within(modal).findByText('Vui lòng nhập lý do từ chối.')).toBeInTheDocument()
    fireEvent.change(within(modal).getByLabelText('Lý do từ chối'), { target: { value: ' Ca đoàn đã đủ bè ' } })
    fireEvent.click(within(modal).getByRole('button', { name: 'Từ chối yêu cầu' }))
    await waitFor(() => expect(reject).toHaveBeenCalledWith('j1', 'Ca đoàn đã đủ bè'))
  })

  it('withdraws an invitation the member has not answered', async () => {
    const list = vi.spyOn(joinRequestsApi, 'listJoinRequests').mockImplementation(async (filters) =>
      pageOf(filters.isInvitation ? [request({ id: 'j2', isInvitation: true, currentChoirName: null, message: null })] : []),
    )
    const cancel = vi.spyOn(joinRequestsApi, 'cancelJoinRequest').mockResolvedValue()
    renderPage(<DirectorJoinRequestsPage />, '/director/choir-join-requests')

    expect(await screen.findByText('Không có yêu cầu nào')).toBeInTheDocument()
    fireEvent.click(screen.getByText('Lời mời đã gửi'))
    await waitFor(() => expect(list).toHaveBeenCalledWith({ status: 'Pending', isInvitation: true }, { pageNumber: 1, pageSize: 100 }))
    fireEvent.click(await screen.findByRole('button', { name: 'Rút lời mời Anna Lê' }))
    const confirm = (await screen.findAllByText('Rút lời mời Anna Lê?'))[0].closest('.ant-modal') as HTMLElement
    fireEvent.click(within(confirm).getByRole('button', { name: 'Rút lời mời' }))
    await waitFor(() => expect(cancel).toHaveBeenCalledWith('j2', expect.anything()))
  })

  it('groups the requests by choir, each answered in its own table', async () => {
    const items = [request(), request({ id: 'j3', memberFullName: 'Giuse Khôi', choirId: 'c2', choirName: 'Ca đoàn Thánh Tâm' }), request({ id: 'j4', memberFullName: 'Maria Lan' })]
    vi.spyOn(joinRequestsApi, 'listJoinRequests').mockResolvedValue(pageOf(items))
    renderPage(<DirectorJoinRequestsPage />, '/director/choir-join-requests')

    const cecilia = await screen.findByRole('region', { name: 'Ca đoàn Cecilia' })
    expect(within(cecilia).getByText('2 yêu cầu')).toBeInTheDocument()
    expect(within(cecilia).getByRole('button', { name: 'Nhận Anna Lê' })).toBeInTheDocument()
    expect(within(cecilia).getByRole('button', { name: 'Nhận Maria Lan' })).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Ca đoàn Thánh Tâm' })).getByRole('button', { name: 'Nhận Giuse Khôi' })).toBeInTheDocument()
  })

  it('takes in all of one choir’s waiting requests at once and says which failed', async () => {
    const items = [request(), request({ id: 'j4', memberFullName: 'Maria Lan' }), request({ id: 'j3', memberFullName: 'Giuse Khôi', choirId: 'c2', choirName: 'Ca đoàn Thánh Tâm' })]
    vi.spyOn(joinRequestsApi, 'listJoinRequests').mockResolvedValue(pageOf(items))
    const approveAll = vi.spyOn(joinRequestsApi, 'approveJoinRequests').mockResolvedValue({ succeeded: 1, failed: [{ id: 'j4', code: 'CHOIR_JOIN_REQUEST_ALREADY_MEMBER' }] })
    renderPage(<DirectorJoinRequestsPage />, '/director/choir-join-requests')

    // A choir with a single request keeps only the row buttons.
    expect(within(await screen.findByRole('region', { name: 'Ca đoàn Thánh Tâm' })).queryByRole('button', { name: /tất cả/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Nhận tất cả 2 yêu cầu vào Ca đoàn Cecilia' }))
    const confirm = (await screen.findAllByText('Nhận cả 2 ca viên vào Ca đoàn Cecilia?'))[0].closest('.ant-modal') as HTMLElement
    fireEvent.click(within(confirm).getByRole('button', { name: 'Nhận 2 ca viên' }))

    await waitFor(() => expect(approveAll).toHaveBeenCalledWith(['j1', 'j4'], expect.anything()))
    expect(await screen.findByText(/Đã nhận 1 yêu cầu vào Ca đoàn Cecilia; 1 yêu cầu không xử lý được\. 1 yêu cầu: Ca viên đã ở trong ca đoàn này\./)).toBeInTheDocument()
  })

  it('refuses all of one choir’s waiting requests with one reason', async () => {
    vi.spyOn(joinRequestsApi, 'listJoinRequests').mockResolvedValue(pageOf([request(), request({ id: 'j4', memberFullName: 'Maria Lan' })]))
    const rejectAll = vi.spyOn(joinRequestsApi, 'rejectJoinRequests').mockResolvedValue({ succeeded: 2, failed: [] })
    renderPage(<DirectorJoinRequestsPage />, '/director/choir-join-requests')

    fireEvent.click(await screen.findByRole('button', { name: 'Từ chối tất cả 2 yêu cầu vào Ca đoàn Cecilia' }))
    const modal = (await screen.findAllByText('Từ chối cả 2 yêu cầu vào Ca đoàn Cecilia?'))[0].closest('.ant-modal') as HTMLElement
    fireEvent.change(within(modal).getByLabelText('Lý do từ chối'), { target: { value: ' Ca đoàn đã đủ người ' } })
    fireEvent.click(within(modal).getByRole('button', { name: 'Từ chối 2 yêu cầu' }))

    await waitFor(() => expect(rejectAll).toHaveBeenCalledWith(['j1', 'j4'], 'Ca đoàn đã đủ người'))
    expect(await screen.findByText('Đã từ chối 2 yêu cầu vào Ca đoàn Cecilia.')).toBeInTheDocument()
  })
})
