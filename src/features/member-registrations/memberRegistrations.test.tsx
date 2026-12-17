import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api/errors'
import { renderPage } from '@/test/renderPage'
import * as api from './api/memberRegistrationsApi'
import { JoinChoirPage } from './pages/JoinChoirPage'
import { MemberRegistrationsPage } from './pages/MemberRegistrationsPage'

afterEach(() => vi.restoreAllMocks())

const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(new RegExp(label)), { target: { value } })
const send = () => fireEvent.click(screen.getByRole('button', { name: 'Gửi yêu cầu tham gia' }))

describe('JoinChoirPage', () => {
  it('says what is missing and sends nothing', async () => {
    const submit = vi.spyOn(api, 'submitRegistration')
    renderPage(<JoinChoirPage />, '/join')
    send()

    expect(await screen.findByText('Vui lòng nhập họ tên.')).toBeInTheDocument()
    expect(screen.getByText('Vui lòng nhập email.')).toBeInTheDocument()
    expect(submit).not.toHaveBeenCalled()
  })

  it('sends the trimmed request and says it is not an account', async () => {
    const submit = vi.spyOn(api, 'submitRegistration').mockResolvedValue(undefined)
    renderPage(<JoinChoirPage />, '/join')
    fill('Tên thánh', ' Giuse ')
    fill('Họ tên', '  An Nguyễn ')
    fill('Email', 'an@giaoxu.org')
    fireEvent.click(screen.getByRole('radio', { name: 'Nữ' }))
    send()

    expect(await screen.findByText(/khi yêu cầu được chấp nhận, mật khẩu đăng nhập ban đầu sẽ được gửi qua email của bạn/)).toBeInTheDocument()
    expect(submit.mock.calls[0][0]).toEqual({ gender: 'Female', fullName: 'An Nguyễn', saintName: 'Giuse', email: 'an@giaoxu.org', phone: undefined, note: undefined })
  })

  it('sends the choir the visitor wishes to join, chosen from the public list (CreateMemberRegistrationRequest.PreferredChoirId)', async () => {
    vi.spyOn(api, 'listPublicChoirs').mockResolvedValue([{ id: 'c1', name: 'Ca đoàn Cecilia', description: null }])
    const submit = vi.spyOn(api, 'submitRegistration').mockResolvedValue(undefined)
    renderPage(<JoinChoirPage />, '/join')
    fill('Họ tên', 'An Nguyễn')
    fill('Email', 'an@giaoxu.org')
    fireEvent.click(screen.getByRole('radio', { name: 'Nữ' }))
    fireEvent.mouseDown(await screen.findByLabelText('Ca đoàn mong muốn'))
    fireEvent.click((await screen.findAllByTitle('Ca đoàn Cecilia')).find((node) => node.classList.contains('ant-select-item-option')) as HTMLElement)
    send()

    await waitFor(() => expect(submit).toHaveBeenCalled())
    expect(submit.mock.calls[0][0]).toMatchObject({ fullName: 'An Nguyễn', preferredChoirId: 'c1' })
  })

  it('keeps the form and explains the rate limit', async () => {
    vi.spyOn(api, 'submitRegistration').mockRejectedValue(new ApiError(429, { code: 'RATE_LIMIT_EXCEEDED' }))
    renderPage(<JoinChoirPage />, '/join')
    fill('Họ tên', 'An')
    fill('Email', 'an@giaoxu.org')
    fireEvent.click(screen.getByRole('radio', { name: 'Nữ' }))
    send()

    expect(await screen.findByText(/thử lại sau 10 phút/)).toBeInTheDocument()
    expect(screen.getByLabelText(/Họ tên/)).toHaveValue('An')
  })

  it('points an email that already has an account to sign-in (BE 13ebe79)', async () => {
    vi.spyOn(api, 'submitRegistration').mockRejectedValue(new ApiError(409, { code: 'USER_EMAIL_ALREADY_EXISTS' }))
    renderPage(<JoinChoirPage />, '/join')
    fill('Họ tên', 'An')
    fill('Email', 'an@giaoxu.org')
    fireEvent.click(screen.getByRole('radio', { name: 'Nữ' }))
    send()

    expect(await screen.findByText(/Email này đã có tài khoản/)).toBeInTheDocument()
  })

  it('names the refused fields by their label on the form, not by the backend’s field names', async () => {
    vi.spyOn(api, 'submitRegistration').mockRejectedValue(
      new ApiError(400, { code: 'VALIDATION_FAILED', errors: { Email: ['x'], FullName: ['x'], Gender: ['x'] } }),
    )
    renderPage(<JoinChoirPage />, '/join')
    fill('Họ tên', 'An')
    fill('Email', 'an@giaoxu.org')
    fireEvent.click(screen.getByRole('radio', { name: 'Nữ' }))
    send()

    expect(await screen.findByText('Mục cần kiểm tra lại: Email, Họ tên, Giới tính.')).toBeInTheDocument()
  })

  it('disables native browser tooltips and rejects invalid phone formats', async () => {
    const submit = vi.spyOn(api, 'submitRegistration').mockResolvedValue(undefined)
    renderPage(<JoinChoirPage />, '/join')
    expect(document.querySelector('form')).toHaveAttribute('novalidate')

    fill('Họ tên', 'An Nguyễn')
    fill('Email', 'an@giaoxu.org')
    fill('Số điện thoại', 'not-a-phone-abc!@#')
    fireEvent.click(screen.getByRole('radio', { name: 'Nữ' }))
    send()

    expect(await screen.findByText('Vui lòng nhập số điện thoại hợp lệ (ví dụ: 0901 234 567).')).toBeInTheDocument()
    expect(submit).not.toHaveBeenCalled()

    fill('Số điện thoại', '+84 901 234 567')
    send()
    await waitFor(() => expect(submit).toHaveBeenCalled())
    expect(submit.mock.calls[0][0]).toMatchObject({ phone: '+84 901 234 567' })
  })
})

const row: api.MemberRegistration = { id: 'r1', fullName: 'An Nguyễn', email: 'an@giaoxu.org', phone: null, saintName: null, note: 'Ca đoàn Cecilia', createdAt: '2026-11-09T08:00:00Z' }
const page = (items: api.MemberRegistration[]) => ({ items, pageNumber: 1, pageSize: 20, totalCount: items.length, totalPages: 1 })

describe('MemberRegistrationsPage', () => {
  it('shows the empty state', async () => {
    vi.spyOn(api, 'listRegistrations').mockResolvedValue(page([]))
    renderPage(<MemberRegistrationsPage />, '/admin/member-registrations')
    expect(await screen.findByText('Chưa có yêu cầu nào')).toBeInTheDocument()
  })

  it('asks before accepting, then reports the account', async () => {
    vi.spyOn(api, 'listRegistrations').mockResolvedValue(page([row]))
    const accept = vi.spyOn(api, 'acceptRegistration').mockResolvedValue({ emailSent: true })
    renderPage(<MemberRegistrationsPage />, '/admin/member-registrations')

    fireEvent.click(await screen.findByRole('button', { name: 'Chấp nhận yêu cầu của An Nguyễn' }))
    expect(accept).not.toHaveBeenCalled()
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Tạo tài khoản' }))

    await waitFor(() => expect(accept.mock.calls[0][0]).toBe('r1'))
    expect(await screen.findByText(/Đã tạo tài khoản Ca viên cho An Nguyễn/)).toBeInTheDocument()
  })

  it('explains an email that already has an account', async () => {
    vi.spyOn(api, 'listRegistrations').mockResolvedValue(page([row]))
    vi.spyOn(api, 'acceptRegistration').mockRejectedValue(new ApiError(409, { code: 'USER_EMAIL_ALREADY_EXISTS' }))
    renderPage(<MemberRegistrationsPage />, '/admin/member-registrations')

    fireEvent.click(await screen.findByRole('button', { name: 'Chấp nhận yêu cầu của An Nguyễn' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Tạo tài khoản' }))
    expect(await screen.findByText(/Email này đã được cấp tài khoản trong hệ thống/)).toBeInTheDocument()
  })

  it('turns a request down only with a reason, which is sent with it', async () => {
    vi.spyOn(api, 'listRegistrations').mockResolvedValue(page([row]))
    const remove = vi.spyOn(api, 'deleteRegistration').mockResolvedValue(undefined)
    renderPage(<MemberRegistrationsPage />, '/admin/member-registrations')

    fireEvent.click(await screen.findByRole('button', { name: 'Từ chối yêu cầu của An Nguyễn' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Từ chối yêu cầu' }))
    expect(await within(dialog).findByText('Vui lòng nhập lý do từ chối.')).toBeInTheDocument()
    expect(remove).not.toHaveBeenCalled()

    fireEvent.change(within(dialog).getByLabelText('Lý do từ chối'), { target: { value: 'Ca đoàn đã đủ người' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Từ chối yêu cầu' }))
    await waitFor(() => expect(remove.mock.calls[0][0]).toEqual({ id: 'r1', reason: 'Ca đoàn đã đủ người' }))
  })

  it('names the possible duplicates of a request', async () => {
    vi.spyOn(api, 'listRegistrations').mockResolvedValue(
      page([{ ...row, possibleDuplicates: [{ kind: 'User', id: 'u1', fullName: 'An Nguyễn', email: 'an@x.vn', matchedOn: 'Phone' }] }]),
    )
    renderPage(<MemberRegistrationsPage />, '/admin/member-registrations')

    expect(await screen.findByText('Có thể trùng 1 tài khoản hoặc yêu cầu')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Xem yêu cầu của An Nguyễn' }))
    expect(await screen.findByText(/Tài khoản: An Nguyễn \(an@x\.vn\), trùng số điện thoại/)).toBeInTheDocument()
  })

  it('searches in the shared FilterBar and shows missing fields as muted text', async () => {
    vi.spyOn(api, 'listRegistrations').mockResolvedValue(page([{ ...row, note: null }]))
    renderPage(<MemberRegistrationsPage />, '/admin/member-registrations')

    expect(await screen.findByText('1 yêu cầu')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Xoá bộ lọc' })).toBeDisabled()
    expect(document.querySelector('.ant-card .hm-filter-bar')).toBeNull()
    expect(screen.getByRole('columnheader', { name: 'Thao tác' })).toBeInTheDocument()
    expect(screen.getByText('Chưa có')).toBeInTheDocument()
    expect(screen.getByText('Không có')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Tìm theo họ tên hoặc email'), { target: { value: 'An' } })
    expect(screen.getByRole('button', { name: 'Xoá bộ lọc' })).toBeEnabled()
  })

  it('opens the request with Đóng, Từ chối, Chấp nhận in that order', async () => {
    vi.spyOn(api, 'listRegistrations').mockResolvedValue(page([row]))
    renderPage(<MemberRegistrationsPage />, '/admin/member-registrations')

    fireEvent.click(await screen.findByRole('button', { name: 'Xem yêu cầu của An Nguyễn' }))
    await screen.findByRole('dialog', { name: 'Yêu cầu của An Nguyễn' })
    const footer = document.querySelector('.ant-drawer-footer') as HTMLElement
    expect(within(footer).getAllByRole('button').map((button) => button.textContent)).toEqual(['Đóng', 'Từ chối', 'Chấp nhận'])
  })

  it('resets the reject reason cleanly when reopening the reject modal without triggering disconnected-form warnings', async () => {
    vi.spyOn(api, 'listRegistrations').mockResolvedValue(page([row]))
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    renderPage(<MemberRegistrationsPage />, '/admin/member-registrations')

    fireEvent.click(await screen.findByRole('button', { name: 'Từ chối yêu cầu của An Nguyễn' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('Lý do từ chối'), { target: { value: 'Lý do nháp' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Hủy' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    fireEvent.click(screen.getByRole('button', { name: 'Từ chối yêu cầu của An Nguyễn' }))
    const reopened = await screen.findByRole('dialog')
    expect(within(reopened).getByLabelText('Lý do từ chối')).toHaveValue('')
    expect(
      errorSpy.mock.calls.some((args) => args.some((arg) => typeof arg === 'string' && arg.includes('useForm is not connected'))),
    ).toBe(false)
  })
})
