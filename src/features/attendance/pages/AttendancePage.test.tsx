import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import dayjs from 'dayjs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as programsApi from '@/features/liturgical-programs/api/programsApi'
import type { Rehearsal } from '@/features/rehearsals'
import * as rehearsalsApi from '@/features/rehearsals/api/rehearsalsApi'
import * as settingsApi from '@/features/settings/api/settingsApi'
import { vietnamToday } from '@/lib/api/dates'
import { ApiError } from '@/lib/api/errors'
import { renderPage } from '@/test/renderPage'
import { programPage } from '@/test/programs'
import * as attendanceApi from '../api/attendanceApi'
import type { AttendanceRecord } from '../types'
import { AttendancePage } from './AttendancePage'

const today = { startAt: dayjs().startOf('day').toISOString(), endAt: dayjs().endOf('day').toISOString() }

const at = (days: number, hour: number) => dayjs().add(days, 'day').hour(hour).minute(0).second(0).millisecond(0).toISOString()

// The backend lists the newest first; the rows here are written earliest first.
const sessions = (...rows: Rehearsal[]) => ({ items: rows.toReversed(), pageNumber: 1, pageSize: 100, totalCount: rows.length, totalPages: 1 })

const renderAttendance = (initialEntry = '/director/attendance') =>
  renderPage(<AttendancePage />, '/director/attendance', initialEntry)

beforeEach(() => {
  vi.spyOn(programsApi, 'listPrograms').mockResolvedValue(programPage({ id: 'p1', eventName: 'Lễ Chúa Nhật', date: '2026-10-04' }))
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('AttendancePage', () => {
  it('shows a recoverable error when the sessions cannot be loaded', async () => {
    vi.spyOn(rehearsalsApi, 'listRehearsals').mockRejectedValue(new ApiError(403, undefined))
    renderAttendance()

    expect(await screen.findByRole('heading', { name: 'Không thể tải buổi tập' })).toBeInTheDocument()
  })

  it('points to the schedule when there is no session', async () => {
    vi.spyOn(rehearsalsApi, 'listRehearsals').mockResolvedValue(sessions())
    renderAttendance()

    expect(await screen.findByRole('heading', { name: 'Chưa có buổi tập để điểm danh' })).toBeInTheDocument()
  })

  it('opens a session just planned for a later Mass from its link, even outside the recent window', async () => {
    const later = { id: 'r9', eventId: 'p1', startAt: at(90, 19), endAt: at(90, 21), locationName: 'Nhà thờ', songs: [] }
    const list = vi.spyOn(rehearsalsApi, 'listRehearsals').mockImplementation(async (filters) =>
      filters.eventId === 'p1' ? sessions(later) : sessions(),
    )
    const get = vi.spyOn(attendanceApi, 'getAttendance').mockResolvedValue([])
    renderAttendance('/director/attendance?rehearsalId=r9&programId=p1')

    await waitFor(() => expect(get).toHaveBeenCalledWith('r9'))
    expect(list).toHaveBeenCalledWith({ eventId: 'p1' }, { pageNumber: 1, pageSize: 100 })
    expect(screen.queryByRole('heading', { name: 'Chưa có buổi tập để điểm danh' })).toBeNull()
  })

  it('marks members and saves only the changes', async () => {
    vi.spyOn(rehearsalsApi, 'listRehearsals').mockResolvedValue(sessions(
      { id: 'r0', eventId: 'p1', startAt: at(-1, 19), endAt: at(-1, 21), locationName: 'Nhà thờ', songs: [] },
      { id: 'r1', eventId: 'p1', ...today, locationName: 'Nhà thờ', songs: [] },
      { id: 'r2', eventId: 'p1', startAt: at(3, 19), endAt: at(3, 21), locationName: 'Nhà thờ', songs: [] },
    ))
    const get = vi.spyOn(attendanceApi, 'getAttendance').mockResolvedValue([
      { memberId: 'm1', fullName: 'Maria Nguyễn Thu Hướng', isActive: true, value: 'present' },
      { memberId: 'm2', fullName: 'Simon Phan Văn Đức', isActive: true },
      { memberId: 'm3', fullName: 'Anna Đặng Thị Mai', isActive: true },
    ])
    const save = vi.spyOn(attendanceApi, 'saveAttendance').mockResolvedValue()
    renderAttendance()

    // Today's session is chosen by default.
    const simon = await screen.findByRole('radiogroup', { name: 'Điểm danh Simon Phan Văn Đức' })
    expect(get).toHaveBeenCalledWith('r1')
    expect(screen.getByRole('button', { name: 'Lưu điểm danh' })).toBeDisabled()

    fireEvent.click(within(simon).getByText('Vắng'))
    fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Điểm danh Anna Đặng Thị Mai' })).getByText('Có mặt'))
    expect(screen.getByText('2 thay đổi chưa lưu')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Lưu điểm danh' }))

    await waitFor(() => expect(save).toHaveBeenCalledWith('r1', { m2: 'absent', m3: 'present' }))
  })

  it('keeps unsaved marks through a reload of the list, and shows saved ones as saved', async () => {
    vi.spyOn(rehearsalsApi, 'listRehearsals').mockResolvedValue(sessions(
      { id: 'r1', eventId: 'p1', ...today, locationName: 'Nhà thờ', songs: [] },
    ))
    // A backend that remembers what is saved.
    let stored: AttendanceRecord[] = [
      { memberId: 'm1', fullName: 'Maria Nguyễn Thu Hướng', isActive: true, value: 'present' },
      { memberId: 'm2', fullName: 'Simon Phan Văn Đức', isActive: true },
    ]
    const get = vi.spyOn(attendanceApi, 'getAttendance').mockImplementation(async () => stored.map((record) => ({ ...record })))
    const save = vi.spyOn(attendanceApi, 'saveAttendance').mockImplementation(async (_, values) => {
      stored = stored.map((record) => (values[record.memberId] ? { ...record, value: values[record.memberId] } : record))
    })
    renderAttendance('/director/attendance?rehearsalId=r1')

    const simon = await screen.findByRole('radiogroup', { name: 'Điểm danh Simon Phan Văn Đức' })
    fireEvent.click(within(simon).getByText('Vắng'))
    expect(screen.getByText('1 thay đổi chưa lưu')).toBeInTheDocument()

    // Coming back to the window reloads the list; the mark is not lost.
    const calls = get.mock.calls.length
    window.dispatchEvent(new Event('visibilitychange'))
    await waitFor(() => expect(get.mock.calls.length).toBeGreaterThan(calls))
    expect(screen.getByText('1 thay đổi chưa lưu')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Lưu điểm danh' }))
    await waitFor(() => expect(save).toHaveBeenCalledWith('r1', { m2: 'absent' }))
    // The button answers in its own place.
    expect(await screen.findByRole('button', { name: 'Đã lưu' })).toBeDisabled()
    expect(within(screen.getByRole('radiogroup', { name: 'Điểm danh Simon Phan Văn Đức' })).getByRole('radio', { name: 'Vắng' })).toBeChecked()
  })

  it('marks everyone present at once, except a member no longer active, whose line is read-only (BE 463279d)', async () => {
    vi.spyOn(rehearsalsApi, 'listRehearsals').mockResolvedValue(sessions(
      { id: 'r1', eventId: 'p1', ...today, locationName: 'Nhà thờ', songs: [] },
    ))
    vi.spyOn(attendanceApi, 'getAttendance').mockResolvedValue([
      { memberId: 'm1', fullName: 'Maria Nguyễn Thu Hướng', isActive: true, value: 'absent' },
      { memberId: 'm2', fullName: 'Simon Phan Văn Đức', isActive: true },
      { memberId: 'm3', fullName: 'Phêrô Lê Văn Nam', value: 'absent', isActive: false },
    ])
    renderAttendance('/director/attendance?rehearsalId=r1')

    fireEvent.click(await screen.findByRole('button', { name: /Đánh dấu tất cả có mặt/ }))
    // Saving the inactive member would refuse the whole sheet (MEMBER_NOT_ACTIVE).
    expect(screen.getByText('2 thay đổi chưa lưu')).toBeInTheDocument()
    expect(screen.getByText('Đã ngừng sinh hoạt · không chỉnh sửa')).toBeInTheDocument()
    expect(within(screen.getByRole('radiogroup', { name: 'Điểm danh Phêrô Lê Văn Nam' })).getByRole('radio', { name: 'Có mặt' })).toBeDisabled()
    // Glossary terms: "Đi trễ" in the counts and the mark's title; a member without a voice-part skill is "Chưa phân bè".
    expect(within(screen.getByLabelText(/^Điểm danh: /)).getByText('Đi trễ')).toBeInTheDocument()
    expect(screen.getAllByText('Chưa phân bè')).toHaveLength(3)
  })

  it('corrects a past session while the lock window is open (Rehearsal.AttendanceLockDaysAfter, BE 2e6de91)', async () => {
    vi.spyOn(settingsApi, 'getPublicSettings').mockResolvedValue({ attendanceStartCheck: true, attendanceOpensMinutesBefore: 0, attendanceLockDaysAfter: 3 })
    vi.spyOn(rehearsalsApi, 'listRehearsals').mockResolvedValue(sessions(
      { id: 'r0', eventId: 'p1', startAt: at(-1, 19), endAt: at(-1, 21), locationName: 'Nhà thờ', songs: [] },
    ))
    vi.spyOn(attendanceApi, 'getAttendance').mockResolvedValue([{ memberId: 'm1', fullName: 'Maria Nguyễn Thu Hướng', isActive: true, value: 'present' }])
    const save = vi.spyOn(attendanceApi, 'saveAttendance').mockResolvedValue()
    renderAttendance('/director/attendance?rehearsalId=r0')

    const maria = await screen.findByRole('radiogroup', { name: 'Điểm danh Maria Nguyễn Thu Hướng' })
    fireEvent.click(within(maria).getByText('Đi trễ'))
    expect(screen.getByText('1 thay đổi chưa lưu')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Lưu điểm danh' }))

    await waitFor(() => expect(save).toHaveBeenCalledWith('r0', { m1: 'late' }))
  })

  it('locks the sheet once the session day is over, as the server refuses it (REHEARSAL_ATTENDANCE_LOCKED, BE 2e6de91)', async () => {
    const endAt = at(-2, 21)
    vi.spyOn(settingsApi, 'getPublicSettings').mockResolvedValue({ attendanceStartCheck: true, attendanceOpensMinutesBefore: 0, attendanceLockDaysAfter: 0 })
    vi.spyOn(rehearsalsApi, 'listRehearsals').mockResolvedValue(sessions(
      { id: 'r0', eventId: 'p1', startAt: at(-2, 19), endAt, locationName: 'Nhà thờ', songs: [] },
    ))
    vi.spyOn(attendanceApi, 'getAttendance').mockResolvedValue([{ memberId: 'm1', fullName: 'Maria Nguyễn Thu Hướng', isActive: true, value: 'present' }])
    renderAttendance('/director/attendance?rehearsalId=r0')

    expect(await screen.findByText(`Đã khoá điểm danh từ sau ngày ${dayjs(vietnamToday(Date.parse(endAt))).format('DD/MM/YYYY')}.`)).toBeInTheDocument()
    const maria = within(screen.getByRole('radiogroup', { name: 'Điểm danh Maria Nguyễn Thu Hướng' }))
    expect(maria.getByRole('radio', { name: 'Đi trễ' })).toBeDisabled()
  })

  it('locks the sheet until attendance opens, as the public settings say (B49, BE 14dabd3)', async () => {
    vi.spyOn(settingsApi, 'getPublicSettings').mockResolvedValue({ attendanceStartCheck: true, attendanceOpensMinutesBefore: 30 })
    vi.spyOn(rehearsalsApi, 'listRehearsals').mockResolvedValue(sessions(
      { id: 'r0', eventId: 'p1', startAt: at(7, 19), endAt: at(7, 21), locationName: 'Nhà thờ', songs: [] },
    ))
    vi.spyOn(attendanceApi, 'getAttendance').mockResolvedValue([{ memberId: 'm1', fullName: 'Maria Nguyễn Thu Hướng', isActive: true }])
    renderAttendance('/director/attendance?rehearsalId=r0')

    expect(await screen.findByText(`Điểm danh mở lúc ${dayjs(at(7, 19)).subtract(30, 'minute').format('HH:mm DD/MM/YYYY')}.`)).toBeInTheDocument()
    const group = within(screen.getByRole('radiogroup', { name: 'Điểm danh Maria Nguyễn Thu Hướng' }))
    expect(group.getByRole('radio', { name: 'Có mặt' })).toBeDisabled()
    expect(screen.getByRole('button', { name: /Đánh dấu tất cả có mặt/ })).toBeDisabled()
    expect(screen.queryByText(/Giờ mở điểm danh do Quản trị viên đặt/)).toBeNull()
  })

  it('keeps the sheet open before the start and keeps the marks when the server refuses', async () => {
    vi.spyOn(rehearsalsApi, 'listRehearsals').mockResolvedValue(sessions(
      { id: 'r0', eventId: 'p1', startAt: at(7, 19), endAt: at(7, 21), locationName: 'Nhà thờ', songs: [] },
    ))
    vi.spyOn(attendanceApi, 'getAttendance').mockResolvedValue([
      { memberId: 'm1', fullName: 'Maria Nguyễn Thu Hướng', isActive: true, value: 'present' },
    ])
    renderAttendance('/director/attendance?rehearsalId=r0')

    expect(await screen.findByText(/Giờ mở điểm danh do Quản trị viên đặt/)).toBeInTheDocument()
    const save = vi.spyOn(attendanceApi, 'saveAttendance').mockRejectedValue(new ApiError(409, { code: 'REHEARSAL_NOT_STARTED' }))
    const group = within(screen.getByRole('radiogroup', { name: 'Điểm danh Maria Nguyễn Thu Hướng' }))
    fireEvent.click(group.getByRole('radio', { name: 'Vắng' }))
    fireEvent.click(screen.getByRole('button', { name: 'Lưu điểm danh' }))

    expect(await screen.findByText(/Chưa tới giờ mở điểm danh/)).toBeInTheDocument()
    expect(save).toHaveBeenCalled()
    expect(screen.getByText(/1 thay đổi chưa lưu/)).toBeInTheDocument()
  })

  it('drops unsaved edits for a member who becomes inactive after a refetch so saving active members succeeds', async () => {
    vi.spyOn(rehearsalsApi, 'listRehearsals').mockResolvedValue(sessions(
      { id: 'r1', eventId: 'p1', ...today, locationName: 'Nhà thờ', songs: [] },
    ))
    let records: AttendanceRecord[] = [
      { memberId: 'm1', fullName: 'Maria Nguyễn Thu Hướng', isActive: true },
      { memberId: 'm2', fullName: 'Simon Phan Văn Đức', isActive: true },
    ]
    const get = vi.spyOn(attendanceApi, 'getAttendance').mockImplementation(async () => records.map((r) => ({ ...r })))
    const save = vi.spyOn(attendanceApi, 'saveAttendance').mockResolvedValue()
    renderAttendance('/director/attendance?rehearsalId=r1')

    fireEvent.click(within(await screen.findByRole('radiogroup', { name: 'Điểm danh Maria Nguyễn Thu Hướng' })).getByText('Có mặt'))
    fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Điểm danh Simon Phan Văn Đức' })).getByText('Vắng'))
    expect(screen.getByText('2 thay đổi chưa lưu')).toBeInTheDocument()

    // Before saving, m2 goes inactive on the backend and the sheet reloads.
    records = [
      { memberId: 'm1', fullName: 'Maria Nguyễn Thu Hướng', isActive: true },
      { memberId: 'm2', fullName: 'Simon Phan Văn Đức', isActive: false },
    ]
    const calls = get.mock.calls.length
    window.dispatchEvent(new Event('visibilitychange'))
    await waitFor(() => expect(get.mock.calls.length).toBeGreaterThan(calls))

    expect(await screen.findByText('1 thay đổi chưa lưu')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Lưu điểm danh' }))
    await waitFor(() => expect(save).toHaveBeenCalledWith('r1', { m1: 'present' }))
  })
})

describe('the Mass chosen on another page of the area (owner 2026-12-19)', () => {
  it('opens a session of it, and a session of no Mass in the link keeps the choice', async () => {
    sessionStorage.setItem('harmonia.draft.picked-program', 'p1')
    const ofMass = { id: 'r1', eventId: 'p1', startAt: at(1, 19), endAt: at(1, 21), locationName: 'Nhà thờ', songs: [] }
    const list = vi.spyOn(rehearsalsApi, 'listRehearsals').mockImplementation(async (filters) => (filters.eventId === 'p1' ? sessions(ofMass) : sessions()))
    const get = vi.spyOn(attendanceApi, 'getAttendance').mockResolvedValue([])
    renderAttendance()
    await waitFor(() => expect(get).toHaveBeenCalledWith('r1'))
    expect(list).toHaveBeenCalledWith({ eventId: 'p1' }, { pageNumber: 1, pageSize: 100 })
    expect(sessionStorage.getItem('harmonia.draft.picked-program')).toBe('p1')
  })

  it('takes the Mass of a session in the link over the one remembered', async () => {
    sessionStorage.setItem('harmonia.draft.picked-program', 'p9')
    const list = vi.spyOn(rehearsalsApi, 'listRehearsals').mockResolvedValue(sessions({ id: 'r1', eventId: 'p1', startAt: at(1, 19), endAt: at(1, 21), locationName: 'Nhà thờ', songs: [] }))
    vi.spyOn(attendanceApi, 'getAttendance').mockResolvedValue([])
    renderAttendance('/director/attendance?rehearsalId=r1')
    await waitFor(() => expect(list).toHaveBeenCalled())
    expect(list.mock.calls.every(([filters]) => (filters as { eventId?: string }).eventId !== 'p9')).toBe(true)
  })

  it('names the Mass chosen, not the one of the session shown, when the chosen Mass has no session', async () => {
    vi.spyOn(programsApi, 'listPrograms').mockResolvedValue(
      programPage({ id: 'p1', eventName: 'Lễ Chúa Nhật', date: '2026-10-04' }, { id: 'p2', eventName: 'Lễ Giáng Sinh', date: '2026-10-11' }),
    )
    sessionStorage.setItem('harmonia.draft.picked-program', 'p2')
    const ofOther = { id: 'r1', eventId: 'p1', startAt: at(-1, 19), endAt: at(-1, 21), locationName: 'Nhà thờ', songs: [] }
    vi.spyOn(rehearsalsApi, 'listRehearsals').mockImplementation(async (filters) => (filters.eventId === 'p2' ? sessions() : sessions(ofOther)))
    vi.spyOn(attendanceApi, 'getAttendance').mockResolvedValue([])
    renderAttendance()

    expect(await screen.findByText('Lễ “Lễ Giáng Sinh” chưa có buổi tập nào trong lịch điểm danh gần đây.')).toBeInTheDocument()
    expect(screen.getByText(/Đang mở buổi tập gần nhất của lễ khác/)).toBeInTheDocument()
    expect(screen.queryByText(/Lễ “Lễ Chúa Nhật” chưa có buổi tập/)).not.toBeInTheDocument()
  })
})
