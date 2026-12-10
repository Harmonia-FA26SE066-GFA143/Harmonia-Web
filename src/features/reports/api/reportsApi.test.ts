import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api/errors'
import { exportReport, getActivityTrend, getReport, getReportColumns, listExports } from './reportsApi'

const fetchMock = vi.fn<typeof fetch>()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  localStorage.clear()
})

afterEach(() => {
  vi.unstubAllGlobals()
  fetchMock.mockReset()
})

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const paged = (items: unknown[]) => ({ items, pageNumber: 1, pageSize: 20, totalCount: items.length, totalPages: 1 })

describe('getReport', () => {
  it('calls /api/reports/service-history with SearchReportsRequest query params and formats rows', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        paged([
          {
            eventId: 'e1',
            eventDate: '2026-11-15',
            time: '07:30:00',
            title: null,
            liturgicalSeasonName: null,
            locationName: 'Nhà thờ chính tòa',
            songCount: 4,
            membersServed: 18,
            participationConfirmed: 18,
            participationDeclined: 2,
            rehearsalsHeld: 2,
            attendancePresent: 32,
          },
        ]),
      ),
    )

    const result = await getReport('serviceHistory', { month: '2026-11', seasonId: 's1' }, { pageNumber: 1, pageSize: 20 })

    const url = new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost')
    expect(url.pathname).toBe('/api/reports/service-history')
    expect(Object.fromEntries(url.searchParams)).toEqual({
      liturgicalSeasonId: 's1',
      fromDate: '2026-11-01',
      toDate: '2026-11-30',
      pageNumber: '1',
      pageSize: '20',
    })
    expect(result.items[0]).toEqual({
      id: 'e1',
      programId: 'e1',
      cells: {
        eventDate: '15/11/2026',
        time: '07:30',
        title: 'Chương trình phụng vụ',
        liturgicalSeasonName: undefined,
        locationName: 'Nhà thờ chính tòa',
        songCount: 4,
        membersServed: 18,
        participationConfirmed: 18,
        participationDeclined: 2,
        rehearsalsHeld: 2,
        attendancePresent: 32,
      },
    })
  })

  it('calls /api/reports/song-usage and formats lastUsedDate', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(paged([{ songId: 'so1', title: 'Ca nhập lễ', composer: null, timesUsed: 3, lastUsedDate: '2026-11-08' }])),
    )

    const result = await getReport('songUsage', {}, { pageNumber: 1, pageSize: 20 })

    expect(new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost').pathname).toBe('/api/reports/song-usage')
    expect(result.items[0]).toEqual({
      id: 'so1',
      cells: { title: 'Ca nhập lễ', composer: undefined, timesUsed: 3, lastUsedDate: '08/11/2026' },
    })
  })

  it('calls /api/reports/user-activity and maps roleName, isActive, and lastLoginAt', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        paged([
          {
            userId: 'u1',
            fullName: '',
            email: 'director@giaoxu.org',
            roleName: 'ChoirDirector',
            isActive: false,
            lastLoginAt: null,
            passwordChangeCount: 1,
            passwordResetCount: 0,
            accountChangeCount: 2,
            actionCount: 14,
          },
        ]),
      ),
    )

    const result = await getReport('userActivity', {}, { pageNumber: 1, pageSize: 20 })

    expect(new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost').pathname).toBe('/api/reports/user-activity')
    expect(result.items[0]).toEqual({
      id: 'u1',
      cells: {
        fullName: undefined,
        email: 'director@giaoxu.org',
        roleName: 'Ca trưởng',
        isActive: 'Không',
        lastLoginAt: undefined,
        passwordChangeCount: 1,
        passwordResetCount: 0,
        accountChangeCount: 2,
        actionCount: 14,
      },
    })
  })

  it.each([
    ['rehearsalAttendance', '/api/reports/rehearsal-attendance', { memberId: 'm1', fullName: 'A', presentCount: 5, lateCount: 1, absentCount: 0, excusedCount: 1 }],
    ['participation', '/api/reports/participation', { memberId: 'm1', fullName: 'A', invitedCount: 1, confirmedCount: 4, declinedCount: 0, unsureCount: 1 }],
    ['assignmentCompletion', '/api/reports/assignment-completion', { memberId: 'm1', fullName: 'A', assignedCount: 4, passedCount: 2, needsRevisionCount: 1, awaitingReviewCount: 1, notSubmittedCount: 0 }],
  ] as const)('calls %s endpoint %s with choirId filter and maps memberId', async (kind, pathname, dto) => {
    fetchMock.mockResolvedValueOnce(jsonResponse(paged([dto])))

    const result = await getReport(kind, { fromDate: '2026-11-01', toDate: '2026-11-30', choirId: 'c1' }, { pageNumber: 1, pageSize: 50 })

    const url = new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost')
    expect(url.pathname).toBe(pathname)
    expect(Object.fromEntries(url.searchParams)).toEqual({
      fromDate: '2026-11-01',
      toDate: '2026-11-30',
      choirId: 'c1',
      pageNumber: '1',
      pageSize: '50',
    })
    const { memberId, ...cells } = dto
    expect(result.items[0]).toEqual({ id: memberId, cells })
  })
})

describe('getReportColumns', () => {
  it('calls GET /api/reports/columns/{ReportType} with PascalCase enum name', async () => {
    const columns = [{ key: 'fullName', title: 'Họ tên' }]
    fetchMock.mockResolvedValueOnce(jsonResponse(columns))

    await expect(getReportColumns('rehearsalAttendance')).resolves.toEqual(columns)
    expect(new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost').pathname).toBe('/api/reports/columns/RehearsalAttendance')
  })
})

describe('exportReport', () => {
  it('downloads a Blob from GET /api/reports/export with PascalCase type and format', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response('col1,col2\n', { status: 200, headers: { 'Content-Type': 'text/csv' } }),
    )

    const result = await exportReport({
      kind: 'assignmentCompletion',
      format: 'xlsx',
      filters: { month: '2026-11', seasonId: 's1', choirId: 'c1' },
    })

    const url = new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost')
    expect(url.pathname).toBe('/api/reports/export')
    expect(Object.fromEntries(url.searchParams)).toEqual({
      liturgicalSeasonId: 's1',
      fromDate: '2026-11-01',
      toDate: '2026-11-30',
      choirId: 'c1',
      type: 'AssignmentCompletion',
      format: 'Xlsx',
    })
    expect(result).toBeInstanceOf(Blob)
    await expect(result.text()).resolves.toBe('col1,col2\n')
  })

  it('throws ApiError with REPORT_NO_DATA when export returns 404 JSON', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ code: 'REPORT_NO_DATA', message: 'No rows' }, 404))

    await expect(exportReport({ kind: 'userActivity', format: 'pdf', filters: {} })).rejects.toMatchObject<Partial<ApiError>>({
      status: 404,
      code: 'REPORT_NO_DATA',
    })
  })
})

describe('listExports', () => {
  it('calls GET /api/reports/exports and maps PascalCase ReportType & ReportFormat to lowercase', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        paged([
          {
            id: 'ex1',
            reportType: 'ServiceHistory',
            format: 'Pdf',
            eventId: null,
            liturgicalSeasonId: null,
            fromDate: '2026-11-01',
            toDate: '2026-11-30',
            exportedBy: 'u1',
            exportedByName: 'Admin',
            exportedAt: '2026-11-29T05:00:00Z',
            downloadUrl: 'https://files.example/report.pdf',
          },
        ]),
      ),
    )

    const result = await listExports({ pageNumber: 2, pageSize: 10 })

    const url = new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost')
    expect(url.pathname).toBe('/api/reports/exports')
    expect(Object.fromEntries(url.searchParams)).toEqual({ pageNumber: '2', pageSize: '10' })
    expect(result.items[0]).toEqual({
      id: 'ex1',
      kind: 'serviceHistory',
      format: 'pdf',
      seasonId: undefined,
      fromDate: '2026-11-01',
      toDate: '2026-11-30',
      exportedByName: 'Admin',
      exportedAt: '2026-11-29T05:00:00Z',
      downloadUrl: 'https://files.example/report.pdf',
    })
  })
})

describe('getActivityTrend', () => {
  it('calls GET /api/reports/activity-trend with PascalCase groupBy and converts null rates to undefined', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse([
        {
          periodStart: '2026-11-02',
          periodEnd: '2026-11-08',
          rehearsalsRecorded: 0,
          presentCount: 0,
          lateCount: 0,
          absentCount: 0,
          excusedCount: 0,
          attendanceRate: null,
          assignmentsDue: 1,
          assignedCount: 10,
          passedCount: 8,
          needsRevisionCount: 1,
          awaitingReviewCount: 1,
          notSubmittedCount: 0,
          completionRate: 0.8,
        },
      ]),
    )

    const points = await getActivityTrend({ groupBy: 'week', fromDate: '2026-11-01', toDate: '2026-11-30', choirId: 'c1' })

    const url = new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost')
    expect(url.pathname).toBe('/api/reports/activity-trend')
    expect(Object.fromEntries(url.searchParams)).toEqual({
      groupBy: 'Week',
      fromDate: '2026-11-01',
      toDate: '2026-11-30',
      choirId: 'c1',
    })
    expect(points[0].attendanceRate).toBeUndefined()
    expect(points[0].completionRate).toBe(0.8)
  })
})
