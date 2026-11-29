import { describe, expect, it } from 'vitest'
import { ApiError } from '@/lib/api/errors'
import { jsonResponse, setupApiFetchMock } from '@/test/apiFetchMock'
import { listActivityLog } from './activityLogApi'

const fetchMock = setupApiFetchMock()

describe('listActivityLog', () => {
  it('queries GET /api/audit-logs with SearchAuditLogsRequest params and maps AuditLogDto', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        items: [
          {
            id: 'log-1',
            createdAt: '2026-11-29T04:00:00Z',
            userId: 'u1',
            userFullName: 'Admin',
            userEmail: 'admin@giaoxu.org',
            action: 'Updated',
            entityType: 'SystemSetting',
            entityId: 'st1',
            oldValue: '{"Value":"60"}',
            newValue: '{"Value":"30"}',
            ipAddress: '127.0.0.1',
          },
          {
            id: 'log-2',
            createdAt: '2026-11-29T03:00:00Z',
            userId: null,
            userFullName: null,
            userEmail: null,
            action: 'PasswordChanged',
            entityType: 'User',
            entityId: null,
            oldValue: null,
            newValue: null,
            ipAddress: null,
          },
        ],
        pageNumber: 1,
        pageSize: 20,
        totalCount: 2,
        totalPages: 1,
      }),
    )

    const result = await listActivityLog(
      { userId: 'u1', entityType: 'SystemSetting', action: 'Updated', fromDate: '2026-11-01', toDate: '2026-11-29' },
      { pageNumber: 1, pageSize: 20 },
    )

    const url = new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost')
    expect(url.pathname).toBe('/api/audit-logs')
    expect(Object.fromEntries(url.searchParams)).toEqual({
      userId: 'u1',
      entityType: 'SystemSetting',
      action: 'Updated',
      fromDate: '2026-11-01',
      toDate: '2026-11-29',
      pageNumber: '1',
      pageSize: '20',
    })
    expect(result.items[0]).toEqual({
      id: 'log-1',
      createdAt: '2026-11-29T04:00:00Z',
      user: { id: 'u1', fullName: 'Admin', email: 'admin@giaoxu.org' },
      action: 'Updated',
      entityType: 'SystemSetting',
      entityId: 'st1',
      oldValue: '{"Value":"60"}',
      newValue: '{"Value":"30"}',
      ipAddress: '127.0.0.1',
    })
    expect(result.items[1]).toEqual({
      id: 'log-2',
      createdAt: '2026-11-29T03:00:00Z',
      user: undefined,
      action: 'PasswordChanged',
      entityType: 'User',
      entityId: undefined,
      oldValue: undefined,
      newValue: undefined,
      ipAddress: undefined,
    })
  })

  it('propagates REPORT_DATE_RANGE_INVALID on 400', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ code: 'VALIDATION_FAILED', errors: { ToDate: ['REPORT_DATE_RANGE_INVALID'] } }, 400),
    )

    await expect(listActivityLog({ fromDate: '2026-11-30', toDate: '2026-11-01' }, { pageNumber: 1, pageSize: 20 })).rejects.toMatchObject<
      Partial<ApiError>
    >({
      status: 400,
      code: 'VALIDATION_FAILED',
      errors: { ToDate: ['REPORT_DATE_RANGE_INVALID'] },
    })
  })
})
