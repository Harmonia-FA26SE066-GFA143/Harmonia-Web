import { fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as client from '@/lib/api/client'
import { ApiError } from '@/lib/api/errors'
import { renderPage } from '@/test/renderPage'
import * as reportsApi from '../api/reportsApi'
import { PriestReportsPage } from './PriestReportsPage'

afterEach(() => {
  vi.restoreAllMocks()
})

const empty = { items: [], pageNumber: 1, pageSize: 20, totalCount: 0, totalPages: 0 }

describe('PriestReportsPage', () => {
  it('offers the two reports the backend has for the Priest', async () => {
    vi.spyOn(reportsApi, 'getReport').mockRejectedValue(new ApiError(403, undefined))
    const { container } = renderPage(<PriestReportsPage />, '/priest/reports')

    // The segmented tabs of the other report pages; no export, which the backend refuses the Priest (403).
    expect(container.querySelector('.khop-seg-tabs')).not.toBeNull()
    expect(screen.queryByRole('button', { name: /Xuất báo cáo/ })).toBeNull()
    expect(screen.getByRole('tab', { name: 'Lịch sử phục vụ' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Sử dụng bài hát' })).toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: 'Tình trạng chuẩn bị' })).toBeNull()
    expect(await screen.findByRole('heading', { name: 'Không thể tải báo cáo' })).toBeInTheDocument()
  })

  it('shows the empty state when there is no data and no filter', async () => {
    vi.spyOn(reportsApi, 'getReport').mockResolvedValue(empty)
    renderPage(<PriestReportsPage />, '/priest/reports')

    expect(await screen.findByRole('heading', { name: 'Chưa có lịch sử phục vụ' })).toBeInTheDocument()
  })

  it('reads the service history of the backend and opens an event from it', async () => {
    const history = {
      ...empty,
      totalCount: 1,
      totalPages: 1,
      items: [
        {
          eventId: 'e1',
          eventDate: '2026-09-20',
          time: '08:00:00',
          title: 'Lễ Chúa Nhật XXV',
          liturgicalSeasonName: 'Mùa Thường Niên',
          locationName: 'Nhà thờ chính',
          songCount: 6,
          membersServed: 18,
          participationConfirmed: 20,
          participationDeclined: 2,
          rehearsalsHeld: 3,
          attendancePresent: 51,
        },
      ],
    }
    const columns = [
      { key: 'eventDate', title: 'Ngày' },
      { key: 'time', title: 'Giờ' },
      { key: 'title', title: 'Sự kiện' },
      { key: 'attendancePresent', title: 'Lượt có mặt' },
    ]
    // The season lookup goes through apiRequest too.
    const request = vi.spyOn(client, 'apiRequest').mockImplementation(async (path: string) => {
      if (path === '/api/reports/columns/ServiceHistory') return columns
      return path.startsWith('/api/reports/') ? history : []
    })
    renderPage(<PriestReportsPage />, '/priest/reports', '/priest/reports?month=2026-09&seasonId=s5')

    expect(await screen.findByText('Lễ Chúa Nhật XXV')).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Giờ' })).toBeInTheDocument()
    expect(screen.getByText('20/09/2026')).toBeInTheDocument()
    expect(screen.getByText('08:00')).toBeInTheDocument()
    expect(screen.getByText('51')).toBeInTheDocument()
    // Only the columns the backend lists are shown.
    expect(screen.queryByText('Nhà thờ chính')).toBeNull()
    await waitFor(() =>
      expect(request).toHaveBeenCalledWith(
        '/api/reports/service-history?liturgicalSeasonId=s5&fromDate=2026-09-01&toDate=2026-09-30&pageNumber=1&pageSize=20',
      ),
    )

    // The event is part of the button name, as every row has one.
    fireEvent.click(screen.getByRole('button', { name: 'Xem lễ Lễ Chúa Nhật XXV' }))
    expect(await screen.findByTestId('location')).toHaveTextContent('/priest/programs/e1')
  })

  it('restores the report and filters from the address and tells no results from no data', async () => {
    const getReport = vi.spyOn(reportsApi, 'getReport').mockResolvedValue(empty)
    renderPage(<PriestReportsPage />, '/priest/reports', '/priest/reports?kind=songUsage&seasonId=s5')

    expect(await screen.findByRole('tab', { name: 'Sử dụng bài hát', selected: true })).toBeInTheDocument()
    expect(getReport).toHaveBeenCalledWith('songUsage', { seasonId: 's5' }, { pageNumber: 1, pageSize: 20 })
    expect(await screen.findByRole('heading', { name: 'Không tìm thấy kết quả phù hợp' })).toBeInTheDocument()
  })

  it('counts only songs actually sung (timesUsed > 0) in the summary and top chart, ignoring unused library rows', async () => {
    vi.spyOn(reportsApi, 'getReport').mockImplementation(async (kind) => {
      if (kind === 'serviceHistory') {
        return {
          items: [{ id: 'e1', programId: 'e1', cells: { title: 'Lễ Mùa Vọng', membersServed: 12 } }],
          pageNumber: 1,
          pageSize: 100,
          totalCount: 1,
          totalPages: 1,
        }
      }
      return {
        items: [
          { id: 's1', cells: { title: 'Trời Cao Hãy Đổ Sương Xuống', composer: 'Kim Long', timesUsed: 3 } },
          { id: 's2', cells: { title: 'Mùa Đông Năm Ấy', composer: 'Hoài Đức', timesUsed: 1 } },
          { id: 's3', cells: { title: 'Kinh Hòa Bình', composer: 'Kim Long', timesUsed: 0 } },
          { id: 's4', cells: { title: 'Cao Cung Lên', composer: 'Nguyễn Khắc Xuyên', timesUsed: 0 } },
        ],
        pageNumber: 1,
        pageSize: 100,
        totalCount: 4,
        totalPages: 1,
      }
    })
    renderPage(<PriestReportsPage />, '/priest/reports', '/priest/reports?seasonId=s1')

    expect(await screen.findByText('2 bài hát')).toBeInTheDocument()
    expect(screen.queryByText('4 bài hát')).toBeNull()
    expect(screen.getByText('Trời Cao Hãy Đổ Sương Xuống: 3 lần')).toBeInTheDocument()
    expect(screen.getByText('Mùa Đông Năm Ấy: 1 lần')).toBeInTheDocument()
    expect(screen.queryByText(/Kinh Hòa Bình: 0 lần/)).toBeNull()
  })

  it('shows empty song summary and chart when every returned song has 0 uses in the filtered scope', async () => {
    vi.spyOn(reportsApi, 'getReport').mockImplementation(async (kind) => {
      if (kind === 'serviceHistory') return empty
      return {
        items: [{ id: 's3', cells: { title: 'Kinh Hòa Bình', timesUsed: 0 } }],
        pageNumber: 1,
        pageSize: 100,
        totalCount: 42,
        totalPages: 1,
      }
    })
    renderPage(<PriestReportsPage />, '/priest/reports', '/priest/reports?month=2026-01')

    expect(await screen.findByText('Chưa có bài hát nào được hát trong khoảng này.')).toBeInTheDocument()
    expect(screen.getByText('Chưa có bài hát nào được dùng trong khoảng này.')).toBeInTheDocument()
    expect(screen.queryByText('42 bài hát')).toBeNull()
  })
})
