import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import dayjs from 'dayjs'
import { useEffect, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as choirsApi from '@/features/choirs/api/choirsApi'
import * as programsApi from '@/features/liturgical-programs/api/programsApi'
import type { MaterialPlaybackBundle, SongMaterial } from '@/features/music-library'
import * as songsApi from '@/features/music-library/api/songsApi'
import * as categoriesApi from '@/features/system-categories/api/categoriesApi'
import * as apiClient from '@/lib/api/client'
import { vietnamToday } from '@/lib/api/dates'
import { ApiError } from '@/lib/api/errors'
import { renderPage } from '@/test/renderPage'
import { programPage } from '@/test/programs'
import * as rehearsalsApi from '../api/rehearsalsApi'
import { attendanceWindow, canTakeAttendance, endsAfterMass, massStartsAt, type Rehearsal } from '../types'
import { RehearsalPracticeRoomPage } from './RehearsalPracticeRoomPage'
import { RehearsalsPage } from './RehearsalsPage'

vi.mock('react-pdf', () => ({
  pdfjs: { GlobalWorkerOptions: {} },
  Document: ({ children, onLoadSuccess }: { children: ReactNode; onLoadSuccess?: (value: { numPages: number }) => void }) => {
    useEffect(() => onLoadSuccess?.({ numPages: 3 }), [onLoadSuccess])
    return <div data-testid="pdf-document">{children}</div>
  },
  Page: ({ pageNumber, scale }: { pageNumber: number; scale: number }) => (
    <div aria-label={`Đã vẽ trang PDF ${pageNumber}`} data-scale={scale} />
  ),
}))

// The PDF test names its elements by aria-label, alt text and heading tag instead of `getByRole`/`findByRole` with a name: the
// role query works out the accessible name of every candidate through jsdom's getComputedStyle against Ant Design's injected
// rules (tens to over a hundred ms per call, and `findByRole` repeats it at every poll), and eleven of them took that test past
// 5 s when several test files ran at once. The same elements are still addressed by the name the user would hear, and the
// role a query would also prove is read straight off the element (tag, attribute: microseconds) once per kind below.
const findHeading = (name: string) => screen.findByText(name, { selector: 'h1,h2,h3,h4,h5,h6' })

const at = (days: number, hour: number) => dayjs().add(days, 'day').hour(hour).minute(0).second(0).millisecond(0).toISOString()

// Newest first, as the backend lists them.
const rehearsals: Rehearsal[] = [
  { id: 'r3', eventId: 'p1', startAt: at(5, 18), endAt: at(5, 20), locationName: 'Nhà thờ', note: 'Chuẩn bị phục vụ', songs: [] },
  {
    id: 'r2',
    eventId: 'p2',
    locationId: 'loc-2',
    locationName: 'Phòng tập nhà xứ',
    startAt: at(2, 19),
    endAt: at(2, 21),
    songs: [{ songId: 's1', songTitle: 'Con Bước Lên Bàn Thờ' }],
  },
  { id: 'r1', eventId: 'old', startAt: at(-3, 19), endAt: at(-3, 21), note: 'Tập toàn ca đoàn', songs: [] },
]

const page = (items: Rehearsal[]) => ({ items, pageNumber: 1, pageSize: 20, totalCount: items.length, totalPages: 1 })

const renderRehearsals = (initialEntry = '/director/rehearsals?view=list') =>
  renderPage(<RehearsalsPage />, '/director/rehearsals', initialEntry.includes('?view=') ? initialEntry : `${initialEntry}${initialEntry.includes('?') ? '&' : '?'}view=list`)

beforeEach(() => {
  vi.spyOn(choirsApi, 'listChoirs').mockResolvedValue([])
  vi.spyOn(programsApi, 'listPrograms').mockResolvedValue(
    programPage(
      // After the sessions that prepare them: a session ends before its Mass (owner 2026-12-03).
      { id: 'p1', eventName: 'Lễ Chúa Nhật', date: dayjs().add(6, 'day').format('YYYY-MM-DD') },
      { id: 'p2', eventName: 'Lễ Bổn mạng', date: dayjs().add(3, 'day').format('YYYY-MM-DD') },
    ),
  )
  vi.spyOn(categoriesApi, 'listLookup').mockResolvedValue([
    { id: 'loc-1', name: 'Nhà thờ' },
    { id: 'loc-2', name: 'Phòng tập nhà xứ' },
  ])
  vi.spyOn(songsApi, 'listSongs').mockResolvedValue({ items: [], pageNumber: 1, pageSize: 50, totalCount: 0, totalPages: 0 })
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('RehearsalsPage', () => {
  it('shows a recoverable error when the schedule cannot be loaded', async () => {
    vi.spyOn(rehearsalsApi, 'listRehearsals').mockRejectedValue(new ApiError(403, undefined))
    renderRehearsals()

    expect(await screen.findByRole('heading', { name: 'Không thể tải lịch tập' })).toBeInTheDocument()
  })

  it('shows the empty state with a create action', async () => {
    vi.spyOn(rehearsalsApi, 'listRehearsals').mockResolvedValue(page([]))
    renderRehearsals()

    expect(await screen.findByRole('heading', { name: 'Chưa có buổi tập nào' })).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /Thêm buổi tập/ }).length).toBeGreaterThan(0)
  })

  it('keeps the empty week visible and creates no repeated day empty states', async () => {
    vi.spyOn(rehearsalsApi, 'listRehearsals').mockResolvedValue(page([]))
    renderRehearsals('/director/rehearsals?view=week')

    expect(await screen.findByText('Tuần này chưa có buổi tập nào.')).toBeInTheDocument()
    const week = screen.getByRole('list', { name: 'Lịch tập theo tuần' })
    expect(within(week).getAllByRole('listitem')).toHaveLength(7)
    // An empty day stays an empty column: no repeated empty sentence, and no session detail below.
    expect(screen.queryAllByLabelText('Không có buổi tập')).toHaveLength(0)
    expect(screen.queryByRole('region', { name: /^Chi tiết buổi tập/ })).toBeNull()
    // One action under the sentence besides the header's.
    expect(screen.getAllByRole('button', { name: /Thêm buổi tập/ })).toHaveLength(2)
    expect(screen.queryByText('Không tìm thấy buổi tập phù hợp.')).toBeNull()
  })

  it('lays the week out as seven columns, sessions of a day by start time, and shows the picked one below', async () => {
    // The page reads today on the Vietnam clock; CI runs in UTC, still in last week from 00:00 to 07:00 on a Vietnam Monday.
    const today = dayjs(vietnamToday())
    const monday = today.subtract((today.day() + 6) % 7, 'day')
    const inWeek = (day: number, hour: number) => monday.add(day, 'day').hour(hour).toISOString()
    vi.spyOn(rehearsalsApi, 'listRehearsals').mockResolvedValue(
      page([
        { id: 'w1', eventId: 'p2', locationName: 'Phòng tập nhà xứ', startAt: inWeek(2, 18), endAt: inWeek(2, 20), songs: [{ songId: 's1', songTitle: 'Con Bước Lên Bàn Thờ', note: 'Bè nam vào chậm' }] },
        { id: 'w2', startAt: inWeek(2, 8), endAt: inWeek(2, 9), songs: [] },
      ]),
    )
    renderRehearsals('/director/rehearsals?view=week')

    const week = await screen.findByRole('list', { name: 'Lịch tập theo tuần' })
    expect(within(week).getAllByRole('listitem')).toHaveLength(7)
    const early = within(week).getByText('08:00–09:00')
    const late = within(week).getByText('18:00–20:00')
    expect(early.compareDocumentPosition(late) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

    fireEvent.click(await within(week).findByRole('button', { name: /, cho Lễ Bổn mạng$/ }))
    let detail = screen.getByRole('region', { name: /^Chi tiết buổi tập/ })
    expect(within(detail).getByText('Phòng tập nhà xứ')).toBeInTheDocument()
    expect(within(detail).getByText('Con Bước Lên Bàn Thờ')).toBeInTheDocument()
    // Numbered song rows lead to the song in the library.
    expect(within(detail).getByRole('link', { name: 'Con Bước Lên Bàn Thờ' })).toHaveAttribute('href', '/director/library/s1')
    expect(within(detail).getByText('1.')).toBeInTheDocument()
    expect(within(detail).getByText('Bè nam vào chậm')).toBeInTheDocument()
    // The session has songs: they are changed through "Sửa" (only before it ends, REHEARSAL_ALREADY_PASSED); the
    // separate "Chọn bài tập" call to action is for an empty list only.
    expect(within(detail).queryByRole('button', { name: /^Chọn bài hát tập cho buổi/ })).toBeNull()
    expect(within(detail).queryAllByRole('button', { name: /^Sửa buổi tập/ })).toHaveLength(Date.parse(inWeek(2, 20)) > Date.now() ? 1 : 0)
    expect(within(detail).getByRole('link', { name: /Lễ Bổn mạng/ })).toBeInTheDocument()
    // States are words read from the times; the BE has none.
    expect(within(detail).getAllByText(/^(Sắp tới|Hôm nay|Đã qua)$/)).toHaveLength(1)
    expect(within(detail).getByRole('button', { name: /^Xoá buổi tập/ })).toBeInTheDocument()
    expect(within(detail).getByRole('button', { name: 'Vào phòng tập' })).toBeInTheDocument()

    fireEvent.click(early.closest('button')!)
    detail = screen.getByRole('region', { name: /^Chi tiết buổi tập/ })
    expect(within(detail).getByText('Không gắn lễ')).toBeInTheDocument()
    expect(within(detail).getByText('Chưa chọn bài hát tập.')).toBeInTheDocument()
    expect(screen.queryByText('Tuần này chưa có buổi tập nào.')).toBeNull()
  })

  it('filters by the program of the link on the server and names known programs', async () => {
    const list = vi.spyOn(rehearsalsApi, 'listRehearsals').mockResolvedValue(page(rehearsals))
    renderRehearsals('/director/rehearsals?programId=p1')

    expect(await screen.findByText('Chuẩn bị phục vụ')).toBeInTheDocument()
    expect(list).toHaveBeenCalledWith({ eventId: 'p1' }, { pageNumber: 1, pageSize: 20 })
    expect(await screen.findByRole('link', { name: 'Lễ Bổn mạng' })).toBeInTheDocument()
    // Beside the filter, a link to the filtered program; in the table, a program not loaded is a plain link.
    const programLinks = screen.getAllByRole('link', { name: 'Xem lễ' })
    expect(programLinks.map((link) => link.getAttribute('href'))).toContain('/director/programs/p1')
    expect(programLinks).toHaveLength(2)
    // FilterBar: one reset button, active while a filter is on, and the result count.
    expect(screen.getByRole('button', { name: 'Xoá bộ lọc' })).toBeEnabled()
    expect(screen.getByText('3 buổi tập')).toBeInTheDocument()
    // A session without songs says so in words, not a bare dash.
    expect(screen.getAllByText('Chưa cập nhật').length).toBeGreaterThan(0)
    expect(screen.queryByText('—')).toBeNull()
  })

  it('keeps the reset button disabled with no filter', async () => {
    vi.spyOn(rehearsalsApi, 'listRehearsals').mockResolvedValue(page(rehearsals))
    renderRehearsals()

    await screen.findByText('Chuẩn bị phục vụ')
    expect(screen.getByRole('button', { name: 'Xoá bộ lọc' })).toBeDisabled()
    expect(screen.queryByText('Đặt lại bộ lọc')).toBeNull()
  })

  it('edits an upcoming session only, and saves it with its time and location', async () => {
    vi.spyOn(rehearsalsApi, 'listRehearsals').mockResolvedValue(page(rehearsals))
    const save = vi.spyOn(rehearsalsApi, 'saveRehearsal').mockResolvedValue([])
    renderRehearsals()

    await screen.findByText('Chuẩn bị phục vụ')
    expect(screen.queryAllByRole('button', { name: /^Sửa buổi tập/ })).toHaveLength(2)
    fireEvent.click(screen.getAllByRole('button', { name: /^Sửa buổi tập/ })[1])
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu thay đổi' }))

    await waitFor(() =>
      expect(save).toHaveBeenCalledWith({
        id: 'r2',
        values: {
          eventId: 'p2',
          locationId: 'loc-2',
          startAt: rehearsals[1].startAt,
          endAt: rehearsals[1].endAt,
          songs: [{ songId: 's1', songTitle: 'Con Bước Lên Bàn Thờ' }],
          note: undefined,
        },
        previous: rehearsals[1],
      }),
    )
  })

  it.each([
    ['REHEARSAL_TIME_CONFLICT', 'Địa điểm đã có buổi tập khác trùng giờ.'],
    ['REHEARSAL_CHOIR_TIME_CONFLICT', 'Ca đoàn đã có buổi tập khác vào giờ này, kể cả buổi tập chung. Vui lòng chọn giờ khác.'],
  ])('keeps the form open and names the clash at that time (%s)', async (code, text) => {
    vi.spyOn(rehearsalsApi, 'listRehearsals').mockResolvedValue(page(rehearsals))
    vi.spyOn(rehearsalsApi, 'saveRehearsal').mockRejectedValue(new ApiError(409, { code }))
    renderRehearsals()

    await screen.findByText('Chuẩn bị phục vụ')
    fireEvent.click(screen.getAllByRole('button', { name: /^Sửa buổi tập/ })[1])
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu thay đổi' }))

    expect(await screen.findByText(text)).toBeInTheDocument()
    expect(screen.getByRole('dialog')).toBe(dialog)
  })

  it('names the choir and session that clash when the backend does (BE 886a94d, B97)', async () => {
    vi.spyOn(rehearsalsApi, 'listRehearsals').mockResolvedValue(page(rehearsals))
    const details = { choirName: 'Ca đoàn Giuse', startTime: at(2, 19), endTime: at(2, 21) }
    vi.spyOn(rehearsalsApi, 'saveRehearsal').mockRejectedValue(new ApiError(409, { code: 'REHEARSAL_CHOIR_TIME_CONFLICT', details }))
    renderRehearsals()

    await screen.findByText('Chuẩn bị phục vụ')
    fireEvent.click(screen.getAllByRole('button', { name: /^Sửa buổi tập/ })[1])
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Lưu thay đổi' }))
    expect(await screen.findByText(/^Ca đoàn Giuse đã có buổi tập .* 19:00–21:00\. Vui lòng chọn giờ khác\.$/)).toBeInTheDocument()
  })

  it('sends the details of an edited session only when they changed, since each such save notifies the choir', async () => {
    const request = vi.spyOn(apiClient, 'apiRequest').mockResolvedValue(undefined)
    const { id, ...values } = rehearsals[1]

    await rehearsalsApi.saveRehearsal({ id, values, previous: rehearsals[1] })
    expect(request.mock.calls.map(([path]) => path)).toEqual(['/api/rehearsals/r2/songs'])

    request.mockClear()
    await rehearsalsApi.saveRehearsal({ id, values: { ...values, note: 'Tập thêm bè Bass' }, previous: rehearsals[1] })
    expect(request.mock.calls.map(([path]) => path)).toEqual(['/api/rehearsals/r2', '/api/rehearsals/r2/songs'])
  })

  it('does not move an upcoming session into the past when editing (audit A-2; BE checks only on create)', async () => {
    vi.spyOn(rehearsalsApi, 'listRehearsals').mockResolvedValue(page(rehearsals))
    const save = vi.spyOn(rehearsalsApi, 'saveRehearsal').mockResolvedValue([])
    renderRehearsals()

    await screen.findByText('Chuẩn bị phục vụ')
    fireEvent.click(screen.getAllByRole('button', { name: /^Sửa buổi tập/ })[1])
    const dialog = await screen.findByRole('dialog')
    // Today, from midnight: already begun whenever the test runs.
    const date = within(dialog).getByPlaceholderText('Chọn ngày')
    fireEvent.mouseDown(date)
    fireEvent.change(date, { target: { value: dayjs().format('DD/MM/YYYY') } })
    fireEvent.keyDown(date, { key: 'Enter' })
    for (const [placeholder, value] of [['Bắt đầu', '00:00'], ['Kết thúc', '00:30']]) {
      const input = within(dialog).getByPlaceholderText(placeholder)
      fireEvent.mouseDown(input)
      fireEvent.change(input, { target: { value } })
      fireEvent.keyDown(input, { key: 'Enter' })
    }
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu thay đổi' }))

    expect(await within(dialog).findByText('Giờ bắt đầu phải sau thời điểm hiện tại.')).toBeInTheDocument()
    expect(save).not.toHaveBeenCalled()
  })

  it('refuses to save a session that ends after the Mass it prepares (owner 2026-12-03)', async () => {
    vi.spyOn(rehearsalsApi, 'listRehearsals').mockResolvedValue(page(rehearsals))
    const save = vi.spyOn(rehearsalsApi, 'saveRehearsal').mockResolvedValue([])
    renderRehearsals()

    await screen.findByText('Chuẩn bị phục vụ')
    // r2 prepares p2, whose Mass is in 3 days at 08:00 parish time.
    fireEvent.click(screen.getAllByRole('button', { name: /^Sửa buổi tập/ })[1])
    const dialog = await screen.findByRole('dialog')
    // p2's Mass, 08:00 parish time, on the test machine's clock (CI runs in UTC).
    const massAt = dayjs(massStartsAt({ date: dayjs().add(3, 'day').format('YYYY-MM-DD'), time: '08:00' }))
    const mass = massAt.format('HH:mm [ngày] DD/MM/YYYY')
    const type = (placeholder: string, value: string) => {
      const input = within(dialog).getByPlaceholderText(placeholder)
      fireEvent.mouseDown(input)
      fireEvent.change(input, { target: { value } })
      fireEvent.keyDown(input, { key: 'Enter' })
    }
    // Days after the Mass cannot be picked (form-input audit #7); on the Mass day, a session running past it is refused.
    type('Chọn ngày', massAt.format('DD/MM/YYYY'))
    type('Bắt đầu', massAt.subtract(30, 'minute').format('HH:mm'))
    type('Kết thúc', massAt.add(30, 'minute').format('HH:mm'))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu thay đổi' }))

    expect(await within(dialog).findByText(`Buổi tập phải kết thúc trước Thánh lễ (${mass}).`)).toBeInTheDocument()
    expect(save).not.toHaveBeenCalled()
  })

  it('opens and locks attendance as the public settings say, for the sheet and the schedule label (audit G1)', () => {
    // 19:00–21:00 parish time on 10/12/2026.
    const session = { startAt: '2026-12-10T12:00:00Z', endAt: '2026-12-10T14:00:00Z' }
    const settings = { attendanceStartCheck: true, attendanceOpensMinutesBefore: 15, attendanceLockDaysAfter: 1 }
    const at = (iso: string) => Date.parse(iso)
    expect(attendanceWindow(session, settings, at('2026-12-10T11:44:00Z'))).toMatchObject({ notOpen: true, locked: false })
    expect(attendanceWindow(session, settings, at('2026-12-10T11:45:00Z'))).toMatchObject({ notOpen: false, locked: false })
    // Still open through the end day plus one parish day, locked the day after.
    expect(attendanceWindow(session, settings, at('2026-12-11T16:59:00Z')).locked).toBe(false)
    expect(attendanceWindow(session, settings, at('2026-12-11T17:00:00Z')).locked).toBe(true)
    expect(canTakeAttendance(session, settings, new Date('2026-12-12T09:00:00Z'))).toBe(false)
    // Check switched off: the server decides, the sheet takes records.
    expect(attendanceWindow(session, { attendanceStartCheck: false }, at('2026-12-01T00:00:00Z'))).toMatchObject({ notOpen: false, locked: false })
  })

  it('reads the Mass time of a program in parish time and lets a session end exactly when the Mass begins', () => {
    const mass = { date: '2026-12-13', time: '08:00' }
    expect(massStartsAt(mass)).toBe(Date.parse('2026-12-13T01:00:00Z'))
    expect(massStartsAt({ ...mass, time: '08:00:00' })).toBe(massStartsAt(mass))
    expect(endsAfterMass('2026-12-13T01:00:00.000Z', mass)).toBe(false)
    expect(endsAfterMass('2026-12-13T01:05:00.000Z', mass)).toBe(true)
    expect(endsAfterMass('2026-12-12T13:00:00.000Z', mass)).toBe(false)
  })

  it('says the details were saved when only the songs failed, so a retry sends the songs alone (audit G10)', async () => {
    const request = vi
      .spyOn(apiClient, 'apiRequest')
      .mockResolvedValueOnce({ memberConflicts: [] })
      .mockRejectedValueOnce(new ApiError(409, { code: 'REHEARSAL_SONG_DUPLICATE' }))
    const { id, ...values } = rehearsals[1]
    const changed = { ...values, note: 'Tập thêm bè Bass' }

    const failure = await rehearsalsApi.saveRehearsal({ id, values: changed, previous: rehearsals[1] }).catch((error: unknown) => error)
    expect(failure).toBeInstanceOf(rehearsalsApi.RehearsalSongsNotSavedError)
    expect((failure as rehearsalsApi.RehearsalSongsNotSavedError).cause).toBeInstanceOf(ApiError)

    // The page records the saved details as the baseline; the retry does not notify the members again.
    request.mockReset().mockResolvedValue(undefined)
    await rehearsalsApi.saveRehearsal({ id, values: changed, previous: { ...rehearsals[1], note: 'Tập thêm bè Bass' } })
    expect(request.mock.calls.map(([path]) => path)).toEqual(['/api/rehearsals/r2/songs'])
  })

  it('fills the songs from the approved list of the chosen program', async () => {
    vi.spyOn(rehearsalsApi, 'listRehearsals').mockResolvedValue(page(rehearsals))
    const defaults = vi
      .spyOn(rehearsalsApi, 'getDefaultSongs')
      .mockResolvedValue([{ songId: 's9', songTitle: 'Hiệp Lễ Tạ Ơn' }])
    renderRehearsals('/director/rehearsals?programId=p1')

    fireEvent.click(await screen.findByRole('button', { name: /Thêm buổi tập/ }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: /Lấy bài hát từ danh sách đã duyệt/ }))

    expect(await within(dialog).findByText('Hiệp Lễ Tạ Ơn')).toBeInTheDocument()
    expect(defaults).toHaveBeenCalledWith('p1')
  })

  describe('clash with another session of the choir', () => {
    const cecilia = { id: 'c1', name: 'Ca đoàn Cecilia', isActive: true }
    const busy: Rehearsal = { id: 'b1', choirId: 'c1', startAt: at(2, 19), endAt: at(2, 21), locationName: 'Nhà thờ', songs: [], canManage: true }
    const type = (dialog: HTMLElement, placeholder: string, value: string) => {
      const input = within(dialog).getByPlaceholderText(placeholder)
      fireEvent.mouseDown(input)
      fireEvent.change(input, { target: { value } })
      fireEvent.keyDown(input, { key: 'Enter' })
    }
    const pickTime = (dialog: HTMLElement, from: string, to: string) => {
      type(dialog, 'Bắt đầu', from)
      type(dialog, 'Kết thúc', to)
    }
    const openNew = async (from: string, to: string) => {
      renderRehearsals()
      fireEvent.click(await screen.findByRole('button', { name: /Thêm buổi tập/ }))
      const dialog = await screen.findByRole('dialog')
      type(dialog, 'Chọn ngày', dayjs().add(2, 'day').format('DD/MM/YYYY'))
      pickTime(dialog, from, to)
      return dialog
    }

    it('warns as soon as the time overlaps', async () => {
      vi.spyOn(choirsApi, 'listChoirs').mockResolvedValue([cecilia])
      vi.spyOn(rehearsalsApi, 'listRehearsals').mockResolvedValue(page([busy]))
      const dialog = await openNew('20:00', '22:00')

      expect(await within(dialog).findByText(/^Ca đoàn Cecilia đã có buổi tập .*19:00–21:00 \(Nhà thờ\)\./)).toBeInTheDocument()
    })

    it('lets a session start as the other ends', async () => {
      vi.spyOn(choirsApi, 'listChoirs').mockResolvedValue([cecilia])
      const list = vi.spyOn(rehearsalsApi, 'listRehearsals').mockResolvedValue(page([busy]))
      const dialog = await openNew('21:00', '22:00')
      await waitFor(() => expect(list).toHaveBeenCalledWith(expect.objectContaining({ fromDate: dayjs().add(1, 'day').format('YYYY-MM-DD') }), expect.anything()))
      await act(async () => void (await Promise.all(list.mock.results.map(({ value }) => value))))
      expect(within(dialog).queryByText(/đã có buổi tập/)).toBeNull()
    })

    it('counts a joint session only when the choir serves its program', async () => {
      vi.spyOn(choirsApi, 'listChoirs').mockResolvedValue([cecilia])
      vi.spyOn(rehearsalsApi, 'listRehearsals').mockResolvedValue(page([{ ...busy, choirId: undefined, isJoint: true, eventId: 'p1' }]))
      const serving = vi.spyOn(choirsApi, 'listEventChoirs').mockResolvedValue([{ choirId: 'c1', name: 'Ca đoàn Cecilia', isActive: true, isLead: true }])
      const dialog = await openNew('20:00', '22:00')
      expect(await within(dialog).findByText(/^Ca đoàn đã có buổi tập chung .*19:00–21:00 \(Nhà thờ\)\./)).toBeInTheDocument()
      expect(serving).toHaveBeenCalledWith('p1')
    })

    it('checks every joint session at that time, not only the first (RehearsalRepository.GetChoirConflictsAsync)', async () => {
      vi.spyOn(choirsApi, 'listChoirs').mockResolvedValue([cecilia])
      vi.spyOn(rehearsalsApi, 'listRehearsals').mockResolvedValue(
        page([
          { ...busy, id: 'b1', choirId: undefined, isJoint: true, eventId: 'p9' },
          { ...busy, id: 'b2', choirId: undefined, isJoint: true, eventId: 'p1' },
        ]),
      )
      vi.spyOn(choirsApi, 'listEventChoirs').mockImplementation(async (eventId) =>
        eventId === 'p1' ? [{ choirId: 'c1', name: 'Ca đoàn Cecilia', isActive: true, isLead: true }] : [{ choirId: 'c2', name: 'Ca đoàn Phaolô', isActive: true, isLead: true }],
      )
      const dialog = await openNew('20:00', '22:00')
      expect(await within(dialog).findByText(/^Ca đoàn đã có buổi tập chung .*19:00–21:00 \(Nhà thờ\)\./)).toBeInTheDocument()
    })

    it('says nothing about another choir or a joint session of other choirs', async () => {
      vi.spyOn(choirsApi, 'listChoirs').mockResolvedValue([cecilia])
      const list = vi.spyOn(rehearsalsApi, 'listRehearsals').mockResolvedValue(
        page([{ ...busy, choirId: 'c2' }, { ...busy, id: 'b2', choirId: undefined, isJoint: true, eventId: 'p1' }]),
      )
      const serving = vi.spyOn(choirsApi, 'listEventChoirs').mockResolvedValue([{ choirId: 'c2', name: 'Ca đoàn Phaolô', isActive: true, isLead: true }])
      const dialog = await openNew('20:00', '22:00')
      const day = dayjs().add(2, 'day')
      await waitFor(() =>
        expect(list).toHaveBeenCalledWith(
          { fromDate: day.subtract(1, 'day').format('YYYY-MM-DD'), toDate: day.add(1, 'day').format('YYYY-MM-DD') },
          expect.anything(),
        ),
      )
      await waitFor(() => expect(serving).toHaveBeenCalledWith('p1'))
      expect(within(dialog).queryByText(/đã có buổi tập/)).toBeNull()
    })

    it('does not count the session being edited against itself', async () => {
      vi.spyOn(choirsApi, 'listChoirs').mockResolvedValue([cecilia])
      vi.spyOn(rehearsalsApi, 'listRehearsals').mockResolvedValue(page([busy, { ...busy, id: 'b2', startAt: at(2, 14), endAt: at(2, 16) }]))
      renderRehearsals()
      fireEvent.click((await screen.findAllByRole('button', { name: /^Sửa buổi tập/ }))[0])
      const dialog = await screen.findByRole('dialog')
      pickTime(dialog, '15:00', '20:00')
      // Overlaps its own saved time and the other session: only the other one is named.
      expect(await within(dialog).findByText(/đã có buổi tập .*14:00–16:00/)).toBeInTheDocument()
      expect(within(dialog).queryByText(/đã có buổi tập .*19:00–21:00/)).toBeNull()
    })
  })

  it('requires the choir, date and time only', async () => {
    vi.spyOn(choirsApi, 'listChoirs').mockResolvedValue([
      { id: 'c1', name: 'Ca đoàn Cecilia', isActive: true },
      { id: 'c2', name: 'Ca đoàn Giuse', isActive: true },
    ])
    vi.spyOn(rehearsalsApi, 'listRehearsals').mockResolvedValue(page(rehearsals))
    const save = vi.spyOn(rehearsalsApi, 'saveRehearsal')
    renderRehearsals()

    fireEvent.click(await screen.findByRole('button', { name: /Thêm buổi tập/ }))
    const dialog = await screen.findByRole('dialog')
    // Optional fields carry no "(không bắt buộc)" suffix (G4-17); the keyboard starts in the program field, now first.
    expect(within(dialog).queryByText(/không bắt buộc/)).toBeNull()
    await waitFor(() => expect(within(dialog).getAllByRole('combobox')[0]).toHaveFocus())
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lên lịch buổi tập' }))

    // D8: a new session belongs to one of the director's choirs; with two choirs none is preselected.
    expect(await within(dialog).findByText('Vui lòng chọn ca đoàn.')).toBeInTheDocument()
    expect(await within(dialog).findByText('Vui lòng chọn ngày tập.')).toBeInTheDocument()
    expect(await within(dialog).findByText('Vui lòng chọn giờ bắt đầu và kết thúc.')).toBeInTheDocument()
    expect(within(dialog).queryByText(/Vui lòng (nhập|chọn) (địa điểm|lễ)/)).toBeNull()
    expect(save).not.toHaveBeenCalled()

    // A new session cannot start in the past (REHEARSAL_START_IN_PAST, BE ac4a7bb): earlier days are not offered.
    const dateInput = within(dialog).getByPlaceholderText('Chọn ngày')
    fireEvent.mouseDown(dateInput)
    fireEvent.click(dateInput)
    const today = await waitFor(() => document.querySelector('.ant-picker-cell-today') as HTMLElement)
    expect(today).not.toBeNull()
    expect(today).not.toHaveClass('ant-picker-cell-disabled')
    // The cell before today, unless today opens the month.
    if (dayjs().date() > 1) expect(today.previousElementSibling ?? today.parentElement?.previousElementSibling?.lastElementChild).toHaveClass('ant-picker-cell-disabled')
  })

  it('marks a joint rehearsal and leaves its attendance, edit and delete to the lead choir director', async () => {
    vi.spyOn(rehearsalsApi, 'listRehearsals').mockResolvedValue(page([{ ...rehearsals[0], isJoint: true }, rehearsals[1]]))
    vi.spyOn(choirsApi, 'listEventChoirs').mockResolvedValue([{ choirId: 'c9', name: 'Ca đoàn Cecilia', isActive: true, isLead: true, directorId: 'someone-else', substituteDirectorId: 'another' }])
    renderRehearsals()

    expect(await screen.findByText('Buổi tập chung')).toBeInTheDocument()
    // Which choirs rehearse together: every choir serving the program (owner 2026-11-24).
    expect((await screen.findAllByText(/Ca đoàn Cecilia/)).length).toBeGreaterThan(0)
    // Both sessions are upcoming; only the director's own keeps its actions (the backend answers CHOIR_NOT_LEAD for the other).
    await waitFor(() => expect(screen.queryAllByRole('button', { name: /^Sửa buổi tập/ })).toHaveLength(1))
    expect(screen.queryAllByRole('button', { name: /^Xoá buổi tập/ })).toHaveLength(1)
    expect(screen.getAllByRole('button', { name: /điểm danh buổi tập/i })).toHaveLength(1)
  })

  it('explains why a session with attendance cannot be deleted', async () => {
    vi.spyOn(rehearsalsApi, 'listRehearsals').mockResolvedValue(page(rehearsals))
    vi.spyOn(rehearsalsApi, 'deleteRehearsal').mockRejectedValue(new ApiError(409, { code: 'REHEARSAL_HAS_ATTENDANCE' }))
    renderRehearsals()

    await screen.findByText('Tập toàn ca đoàn')
    const buttons = screen.getAllByRole('button', { name: /^Xoá buổi tập/ })
    fireEvent.click(buttons[buttons.length - 1])
    // Ant Design renders a confirm title twice; the first one sits in the visible dialog.
    const confirm = (await screen.findAllByText(/^Xoá buổi tập .+?$/))[0].closest('.ant-modal') as HTMLElement
    fireEvent.click(within(confirm).getByRole('button', { name: 'Xoá buổi tập' }))

    expect(await screen.findByText('Buổi tập đã có điểm danh nên không thể xoá.')).toBeInTheDocument()
  })
})

describe('RehearsalPracticeRoomPage', () => {
  const renderRoom = (initialEntry: Parameters<typeof renderPage>[2] = '/director/rehearsals/r2') =>
    renderPage(<RehearsalPracticeRoomPage />, '/director/rehearsals/:rehearsalId', initialEntry)
  const emmanuelMidiMaterial = {
    id: 'emmanuel-midi',
    kind: 'rehearsalMaterial',
    title: 'Emmanuel – organ',
    fileName: 'emmanuel.mid',
    fileSizeBytes: 12000, fileRevision: 1,
    targetSkillId: null,
    targetSkillName: null,
    url: 'https://files.example/emmanuel.mid',
    lyricsText: null,
    createdAt: '2026-11-05T12:00:00Z',
  } satisfies SongMaterial
  const emmanuelScoreMaterial = {
    id: 'emmanuel-score',
    kind: 'sheetMusic',
    title: 'Emmanuel – tổng phổ',
    fileName: 'emmanuel.pdf',
    fileSizeBytes: 24000, fileRevision: 1,
    targetSkillId: null,
    targetSkillName: null,
    url: 'https://files.example/emmanuel.pdf',
    lyricsText: null,
    createdAt: '2026-11-05T12:00:00Z',
  } satisfies SongMaterial
  const emmanuelPlayback = {
    playback: {
      id: 'emmanuel-midi',
      songId: 'emmanuel',
      title: 'Emmanuel – organ',
      status: 'ready',
      schemaVersion: 1,
      durationSeconds: 8,
      instrument: 'organ',
      audioUrl: 'https://files.example/emmanuel.wav',
      notesUrl: 'https://files.example/emmanuel-notes.json',
      createdAt: '2026-11-05T12:00:00Z',
    },
    notes: {
      schemaVersion: 1,
      timeUnit: 'seconds',
      durationSeconds: 8,
      notesEndSeconds: 7,
      minPitch: 60,
      maxPitch: 67,
      tracks: [{ id: 0, name: 'Organ' }],
      notes: [
        { pitch: 60, start: 0, duration: 1, velocity: 90, track: 0 },
        { pitch: 64, start: 1, duration: 1, velocity: 90, track: 0 },
        { pitch: 67, start: 2, duration: 2, velocity: 100, track: 0 },
      ],
    },
  } satisfies MaterialPlaybackBundle

  const prepareEmmanuelPlayback = (materials: SongMaterial[] = [emmanuelMidiMaterial]) => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    vi.spyOn(rehearsalsApi, 'getRehearsal').mockResolvedValue({
      ...rehearsals[1],
      songs: [{ songId: 'emmanuel', songTitle: 'Emmanuel' }],
    })
    vi.spyOn(rehearsalsApi, 'listRecordings').mockResolvedValue([])
    vi.spyOn(songsApi, 'listMaterials').mockResolvedValue(materials)
    return vi.spyOn(songsApi, 'getMaterialPlayback').mockResolvedValue(emmanuelPlayback)
  }

  it('says a session has no songs yet instead of failing (the backend allows a rehearsal without songs)', async () => {
    vi.spyOn(rehearsalsApi, 'getRehearsal').mockResolvedValue({ ...rehearsals[1], songs: [] })
    renderRoom()

    expect(await screen.findByRole('heading', { name: 'Buổi tập chưa có bài hát' })).toBeInTheDocument()
  })

  it('offers a retry when the session cannot be loaded, and says "not found" only for 404', async () => {
    // Not 404 (403 is not retried by the query client, so the error shows at once; 500 behaves the same after retries).
    const get = vi.spyOn(rehearsalsApi, 'getRehearsal').mockRejectedValue(new ApiError(403, undefined))
    const { unmount } = renderRoom()

    expect(await screen.findByRole('heading', { name: 'Không thể tải buổi tập' })).toBeInTheDocument()
    expect(screen.queryByText('Không tìm thấy buổi tập')).toBeNull()
    unmount()

    get.mockRejectedValue(new ApiError(404, { code: 'REHEARSAL_NOT_FOUND' }))
    renderRoom('/director/rehearsals/r404')
    expect(await screen.findByText('Không tìm thấy buổi tập')).toBeInTheDocument()
  })

  it('reads a session opened from the schedule again, so its router state (kept across reloads) is not shown stale', async () => {
    vi.spyOn(songsApi, 'listMaterials').mockResolvedValue([])
    vi.spyOn(rehearsalsApi, 'listRecordings').mockResolvedValue([])
    const get = vi.spyOn(rehearsalsApi, 'getRehearsal').mockResolvedValue({
      ...rehearsals[1],
      songs: [{ songId: 's2', songTitle: 'Lễ Vật Tâm Tình' }],
    })
    renderRoom({
      pathname: '/director/rehearsals/r2',
      state: { rehearsal: { ...rehearsals[1], songs: [{ songId: 's1', songTitle: 'Con Bước Lên Bàn Thờ' }] } },
    })

    expect(await screen.findByRole('heading', { name: 'Lễ Vật Tâm Tình', level: 1 })).toBeInTheDocument()
    expect(screen.queryByText('Con Bước Lên Bàn Thờ')).toBeNull()
    expect(get).toHaveBeenCalledWith('r2')
  })

  it('keeps a take whose upload failed, to save again without singing it again', async () => {
    // jsdom has neither a microphone nor a recorder: one chunk arrives when the take is stopped.
    class FakeRecorder {
      state = 'inactive'
      mimeType = 'audio/webm'
      ondataavailable: ((event: { data: Blob }) => void) | null = null
      onstop: (() => void) | null = null
      start() {
        this.state = 'recording'
      }
      stop() {
        this.state = 'inactive'
        this.ondataavailable?.({ data: new Blob(['take']) })
        this.onstop?.()
      }
    }
    vi.stubGlobal('MediaRecorder', FakeRecorder)
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: async () => ({ getTracks: () => [] }) } })
    vi.spyOn(rehearsalsApi, 'getRehearsal').mockResolvedValue({ ...rehearsals[1], songs: [{ songId: 's1', songTitle: 'Con Bước Lên Bàn Thờ' }] })
    vi.spyOn(songsApi, 'listMaterials').mockResolvedValue([])
    vi.spyOn(rehearsalsApi, 'listRecordings').mockResolvedValue([])
    const create = vi.spyOn(rehearsalsApi, 'createRecording').mockRejectedValueOnce(new ApiError(500, undefined)).mockResolvedValueOnce()
    try {
      renderPage(<RehearsalPracticeRoomPage />, '/director/rehearsals/:rehearsalId', '/director/rehearsals/r2')

      fireEvent.click(await screen.findByRole('button', { name: 'Thu âm' }))
      const drawer = await screen.findByRole('dialog')
      fireEvent.click(await within(drawer).findByRole('button', { name: /Thu âm$/ }))
      fireEvent.click(await within(drawer).findByRole('button', { name: /Dừng và lưu/ }))
      expect(await screen.findByText(/Bản thu “Con Bước Lên Bàn Thờ” .* chưa lưu được\./)).toBeInTheDocument()
      // No second take over the one still waiting.
      expect(within(drawer).getByRole('button', { name: /Thu âm$/ })).toBeDisabled()

      fireEvent.click(screen.getByRole('button', { name: 'Lưu lại' }))
      await waitFor(() => expect(create).toHaveBeenCalledTimes(2))
      expect(create.mock.calls[1][1].file).toBe(create.mock.calls[0][1].file)
      await waitFor(() => expect(screen.queryByText(/chưa lưu được/)).toBeNull())
    } finally {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(navigator, 'mediaDevices')
    }
  })

  it('loads a rehearsal opened by its link and lists, plays and deletes the takes of the chosen song (B43)', async () => {
    vi.spyOn(rehearsalsApi, 'getRehearsal').mockResolvedValue({ ...rehearsals[1], songs: [{ songId: 's1', songTitle: 'Con Bước Lên Bàn Thờ', note: 'Điệp khúc 2' }] })
    vi.spyOn(songsApi, 'listMaterials').mockResolvedValue([])
    vi.spyOn(rehearsalsApi, 'listRecordings').mockResolvedValue([
      { id: 'rec-1', songId: 's1', fileSizeBytes: 1000, durationSeconds: 75, audioUrl: 'https://files.example/rec-1.webm', createdAt: '2026-10-31T12:00:00Z' },
      { id: 'rec-2', songId: 'other', fileSizeBytes: 1000, audioUrl: 'https://files.example/rec-2.webm', createdAt: '2026-10-31T12:05:00Z' },
    ])
    const remove = vi.spyOn(rehearsalsApi, 'deleteRecording').mockResolvedValue()
    renderPage(<RehearsalPracticeRoomPage />, '/director/rehearsals/:rehearsalId', '/director/rehearsals/r2')

    expect(await screen.findByText('Cần tập: Điệp khúc 2')).toBeInTheDocument()
    // Only the takes of the selected song; jsdom has no microphone, so recording says why it is off.
    fireEvent.click(screen.getByRole('button', { name: 'Thu âm' }))
    const drawer = await screen.findByRole('dialog')
    expect(await screen.findByLabelText('Nghe bản thu 1 của Con Bước Lên Bàn Thờ')).toBeInTheDocument()
    expect(screen.queryByLabelText(/bản thu 2/)).toBeNull()
    expect(within(drawer).getByRole('button', { name: /Thu âm$/ })).toBeDisabled()

    fireEvent.click(screen.getByRole('button', { name: 'Xoá bản thu 1 của Con Bước Lên Bàn Thờ' }))
    const confirm = (await screen.findAllByText('Xoá bản thu 1 của “Con Bước Lên Bàn Thờ”?'))[0].closest('.ant-modal') as HTMLElement
    fireEvent.click(within(confirm).getByRole('button', { name: 'Xoá bản thu' }))
    await waitFor(() => expect(remove).toHaveBeenCalledWith('r2', 'rec-1'))
  })

  it('shows the synchronized MIDI score for Emmanuel instead of the lyrics and plain audio player', async () => {
    const getPlayback = prepareEmmanuelPlayback()

    renderRoom()

    expect(await screen.findByRole('heading', { name: 'Emmanuel', level: 1 })).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Bản nốt đồng bộ' })).toBeInTheDocument()
    expect(screen.getByText('3 nốt · 1 kênh')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Phát Emmanuel' })).toBeInTheDocument()
    expect(screen.queryByText('Bài hát chưa có lời dạng văn bản')).toBeNull()
    expect(getPlayback).toHaveBeenCalledWith('emmanuel-midi')
  })

  it('uses the choir-wide MIDI when the selected voice part has no dedicated MIDI', async () => {
    const getPlayback = prepareEmmanuelPlayback([
      emmanuelMidiMaterial,
      {
        id: 'emmanuel-soprano-audio',
        kind: 'sampleAudio',
        title: 'Emmanuel – Soprano',
        fileName: 'emmanuel-soprano.mp3',
        fileSizeBytes: 9000, fileRevision: 1,
        targetSkillId: 'soprano',
        targetSkillName: 'Soprano',
        url: 'https://files.example/emmanuel-soprano.mp3',
        lyricsText: null,
        createdAt: '2026-11-05T12:00:00Z',
      },
    ])

    renderRoom()

    expect(await screen.findByRole('heading', { name: 'Bản nốt đồng bộ' })).toBeInTheDocument()
    fireEvent.click(screen.getByText('Nữ cao'))
    expect(await screen.findByRole('heading', { name: 'Bản nốt đồng bộ' })).toBeInTheDocument()
    expect(getPlayback).toHaveBeenLastCalledWith('emmanuel-midi')
    expect(screen.queryByLabelText('Nghe Emmanuel, bè Soprano')).toBeNull()
  })

  it('shows the PDF score one page at a time and switches to the score of the selected voice part', async () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(800)
    const sopranoScore = {
      id: 'emmanuel-soprano-score',
      kind: 'sheetMusic',
      title: 'Emmanuel – Soprano',
      fileName: 'emmanuel-soprano.jpg',
      fileSizeBytes: 18000, fileRevision: 1,
      targetSkillId: 'soprano',
      targetSkillName: 'Soprano',
      url: 'https://files.example/emmanuel-soprano.jpg',
      lyricsText: null,
      createdAt: '2026-11-05T12:00:00Z',
    } satisfies SongMaterial
    const materials = [
      emmanuelMidiMaterial,
      emmanuelScoreMaterial,
      sopranoScore,
    ]
    prepareEmmanuelPlayback(materials)
    let resolveRefresh!: (materials: SongMaterial[]) => void
    const refreshedMaterials = new Promise<SongMaterial[]>((resolve) => { resolveRefresh = resolve })
    vi.mocked(songsApi.listMaterials).mockResolvedValueOnce(materials).mockReturnValueOnce(refreshedMaterials)

    renderRoom()

    const documents = await screen.findByRole('button', { name: 'Bản nhạc' })
    await waitFor(() => expect(documents).toBeEnabled())
    fireEvent.click(documents)
    expect(await findHeading('Bản nhạc')).toBeInTheDocument()
    expect(screen.getByText(/Mở\/Tải xuống/).closest('a')).toHaveAttribute('href', 'https://files.example/emmanuel.pdf')
    expect(await screen.findByText('Trang 1 / 3')).toBeInTheDocument()
    const next = screen.getByLabelText('Trang bản nhạc sau')
    expect(next.tagName).toBe('BUTTON')
    fireEvent.click(next)
    expect(await screen.findByLabelText('Đã vẽ trang PDF 2')).toBeInTheDocument()
    const zoomIn = screen.getByLabelText('Phóng to bản nhạc')
    expect(zoomIn.tagName).toBe('BUTTON')
    fireEvent.click(zoomIn)
    expect(screen.getByText('125%')).toBeInTheDocument()

    fireEvent.click(screen.getByText('Nữ cao'))
    expect(await screen.findByAltText('Bản nhạc Emmanuel – Soprano')).toHaveAttribute(
      'src',
      'https://files.example/emmanuel-soprano.jpg',
    )
    expect(screen.getByLabelText('Phát Emmanuel').tagName).toBe('BUTTON')

    const sheetImage = screen.getByAltText('Bản nhạc Emmanuel – Soprano')
    expect(sheetImage.tagName).toBe('IMG')
    fireEvent.error(sheetImage)
    expect(await findHeading('Không thể mở bản nhạc')).toBeInTheDocument()
    fireEvent.click(screen.getByText(/Thử lại/).closest('button')!)
    expect(await findHeading('Không thể mở bản nhạc')).toBeInTheDocument()

    await act(async () => resolveRefresh([
      emmanuelMidiMaterial,
      emmanuelScoreMaterial,
      { ...sopranoScore, url: 'https://files.example/emmanuel-soprano-refreshed.jpg' },
    ]))
    expect(await screen.findByAltText('Bản nhạc Emmanuel – Soprano')).toHaveAttribute(
      'src',
      'https://files.example/emmanuel-soprano-refreshed.jpg',
    )
  })
})

describe('the Mass chosen on another page of the area (owner 2026-12-19)', () => {
  it('filters by it without a Mass in the link, and forgets it when the filter is cleared', async () => {
    sessionStorage.setItem('harmonia.draft.picked-program', 'p1')
    const list = vi.spyOn(rehearsalsApi, 'listRehearsals').mockResolvedValue(page(rehearsals))
    renderRehearsals()
    await waitFor(() => expect(list).toHaveBeenCalledWith({ eventId: 'p1' }, { pageNumber: 1, pageSize: 20 }))
    fireEvent.click(await screen.findByRole('button', { name: 'Xoá bộ lọc' }))
    await waitFor(() => expect(sessionStorage.getItem('harmonia.draft.picked-program')).toBeNull())
  })
})
