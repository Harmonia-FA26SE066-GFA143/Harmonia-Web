import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import dayjs from 'dayjs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as client from '@/lib/api/client'
import { ApiError } from '@/lib/api/errors'
import { vietnamToday } from '@/lib/api/dates'
import { renderPage } from '@/test/renderPage'
import * as eventsApi from '../api/eventsApi'
import * as daysApi from '../api/liturgicalDaysApi'
import { ProgramCalendarPage } from './ProgramCalendarPage'

const empty = { items: [], pageNumber: 1, pageSize: 100, totalCount: 0, totalPages: 0 }

beforeEach(() => {
  vi.spyOn(daysApi, 'listLiturgicalDays').mockResolvedValue([])
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('ProgramCalendarPage', () => {
  const openToday = (container: HTMLElement) => {
    // Today on the Vietnam clock, as the page reads it; antd marks the machine's today, a day behind on a UTC runner at night.
    const cell = container.querySelector(`.ant-picker-cell[title="${vietnamToday()}"]`) as HTMLElement
    expect(cell).not.toBeNull()
    fireEvent.click(cell)
  }

  it('shows a recoverable error when the events cannot be loaded', async () => {
    vi.spyOn(eventsApi, 'listEvents').mockRejectedValue(new ApiError(403, undefined))
    renderPage(<ProgramCalendarPage />, '/priest/calendar')

    expect(await screen.findByRole('heading', { name: 'Không thể tải lịch phụng vụ' })).toBeInTheDocument()
  })

  it("loads the current month and lists the selected day's events, today by default", async () => {
    const list = vi.spyOn(eventsApi, 'listEvents').mockResolvedValue({
      ...empty,
      totalCount: 1,
      totalPages: 1,
      items: [
        {
          id: 'e1',
          date: vietnamToday(),
          time: '18:00',
          title: 'Thánh lễ hôm nay',
          locationId: 'loc-1',
          locationName: 'Nhà thờ chính',
          status: 'published',
        },
      ],
    })
    const { container } = renderPage(<ProgramCalendarPage />, '/priest/calendar')

    await screen.findByRole('group', { name: 'Lịch lễ' })
    openToday(container)
    expect(await screen.findByRole('button', { name: 'Xem chi tiết Thánh lễ hôm nay lúc 18:00' })).toBeInTheDocument()
    // In the day panel beside the month (the key under the grid names the status too).
    expect(within(container.querySelector('aside.hm-preview') as HTMLElement).getByText('Đã công bố')).toBeInTheDocument()
    await waitFor(() =>
      expect(list).toHaveBeenCalledWith(
        { fromDate: dayjs(vietnamToday()).startOf('month').format('YYYY-MM-DD'), toDate: dayjs(vietnamToday()).endOf('month').format('YYYY-MM-DD') },
        { pageNumber: 1, pageSize: 100 },
      ),
    )
  })

  it('names the status icon of a draft and a cancelled event in the day cell', async () => {
    const today = vietnamToday()
    const base = { date: today, locationId: 'loc-1', locationName: 'Nhà thờ chính' }
    vi.spyOn(eventsApi, 'listEvents').mockResolvedValue({
      ...empty,
      totalCount: 2,
      totalPages: 1,
      items: [
        { ...base, id: 'e1', time: '06:00', title: 'Lễ sáng', status: 'draft' },
        { ...base, id: 'e2', time: '18:00', title: 'Lễ chiều', status: 'cancelled' },
      ],
    })
    const { container } = renderPage(<ProgramCalendarPage />, '/priest/calendar')

    // The status does not rest on colour: each icon in the cell carries its name; the key's icons stay decoration.
    await waitFor(() => {
      const iconTexts = [...container.querySelectorAll('.hm-icon')].map((el) => el.textContent)
      expect(iconTexts).toContain('Bản nháp')
      expect(iconTexts).toContain('Đã hủy')
    })
  })

  it('creates an event for the selected day', async () => {
    vi.spyOn(eventsApi, 'listEvents').mockResolvedValue(empty)
    const { container } = renderPage(<ProgramCalendarPage />, '/priest/calendar')

    expect(await screen.findByText('Chưa có lễ nào trong tháng này.')).toBeInTheDocument()
    openToday(container)
    fireEvent.click(screen.getByRole('button', { name: /Thêm lễ cho ngày này/ }))
    expect(await screen.findByTestId('location')).toHaveTextContent('/priest/programs/new')
  })

  it('loads the liturgical days of the month once and describes the selected date in Vietnamese', async () => {
    vi.spyOn(eventsApi, 'listEvents').mockResolvedValue(empty)
    vi.mocked(daysApi.listLiturgicalDays).mockRestore()
    const today = dayjs(vietnamToday())
    // The English names are codes; the Vietnamese ones come from the backend.
    const request = vi.spyOn(client, 'apiRequest').mockImplementation(async (path: string) =>
      path.startsWith('/api/liturgical-days')
        ? [
            {
              date: today.format('YYYY-MM-DD'),
              celebrationName: '29th Sunday of Ordinary Time',
              rank: 'Solemnity',
              seasonName: 'OrdinaryTime',
              celebrationNameVi: 'Chúa nhật XXIX Thường niên',
              rankVi: 'Lễ trọng',
              seasonNameVi: 'Mùa Thường Niên',
            },
          ]
        : [],
    )
    const { container } = renderPage(<ProgramCalendarPage />, '/priest/calendar')

    await screen.findByRole('group', { name: 'Lịch lễ' })
    openToday(container)

    // Named in its calendar cell on wide screens and in the day panel.
    expect((await screen.findAllByText('Chúa nhật XXIX Thường niên')).length).toBeGreaterThan(0)
    const dayRequests = request.mock.calls.filter(([path]) => path.startsWith('/api/liturgical-days'))
    expect(dayRequests).toEqual([
      [`/api/liturgical-days?fromDate=${today.startOf('month').format('YYYY-MM-DD')}&toDate=${today.endOf('month').format('YYYY-MM-DD')}`],
    ])
    expect(screen.getByText('Lễ trọng')).toBeInTheDocument()
    // The season chip of the day panel, and the one opening the season in its cell.
    expect(screen.getAllByText('Mùa Thường Niên')).toHaveLength(2)
  })

  it('syncs the year on view after asking, since the backend overwrites it', async () => {
    vi.spyOn(eventsApi, 'listEvents').mockResolvedValue(empty)
    const sync = vi.spyOn(daysApi, 'syncLiturgicalDays').mockResolvedValue({
      syncedCount: 365,
      affectedEvents: [
        { eventId: 'e1', title: 'Lễ Chúa Nhật', eventDate: '2027-03-14', time: '07:00:00', previousCelebrationName: 'Chúa Nhật IV Mùa Chay', celebrationName: 'Thánh Giuse' },
      ],
    })
    renderPage(<ProgramCalendarPage />, '/priest/calendar', '/priest/calendar?date=2027-03-10')

    expect(await screen.findByText(/Vui lòng đồng bộ lịch phụng vụ của năm để hiển thị/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Thao tác khác' }))
    fireEvent.click(await screen.findByRole('button', { name: /Đồng bộ lịch phụng vụ 2027/ }))
    // Ant Design renders a confirm title twice; the first one sits in the visible dialog.
    const dialog = (await screen.findAllByText('Đồng bộ lịch phụng vụ năm 2027?'))[0].closest('.ant-modal') as HTMLElement
    expect(within(dialog).getByText(/cập nhật lại thông tin các ngày phụng vụ của năm này/)).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Đồng bộ' }))

    await waitFor(() => expect(sync).toHaveBeenCalledWith(2027))
    expect(await screen.findByText('Đã đồng bộ 365 ngày phụng vụ năm 2027.')).toBeInTheDocument()
    // Upcoming events on a day whose celebration changed are listed for the priest.
    expect((await screen.findAllByText('1 lễ sắp tới có thay đổi tên ngày phụng vụ'))[0]).toBeInTheDocument()
    expect(screen.getByText(/Chúa Nhật IV Mùa Chay → Thánh Giuse/)).toBeInTheDocument()
  })

  it('explains when the external calendar cannot be reached', async () => {
    vi.spyOn(eventsApi, 'listEvents').mockResolvedValue(empty)
    vi.spyOn(daysApi, 'syncLiturgicalDays').mockRejectedValue(new ApiError(502, { code: 'EXTERNAL_CALENDAR_FAILED' }))
    renderPage(<ProgramCalendarPage />, '/priest/calendar')

    fireEvent.click(await screen.findByRole('button', { name: 'Thao tác khác' }))
    fireEvent.click(await screen.findByRole('button', { name: /Đồng bộ lịch phụng vụ/ }))
    const dialog = (await screen.findAllByText(/Đồng bộ lịch phụng vụ năm \d{4}\?/))[0].closest('.ant-modal') as HTMLElement
    fireEvent.click(within(dialog).getByRole('button', { name: 'Đồng bộ' }))

    expect(await screen.findByText('Không lấy được lịch phụng vụ từ nguồn lịch trực tuyến. Vui lòng thử lại sau.')).toBeInTheDocument()
  })
})
