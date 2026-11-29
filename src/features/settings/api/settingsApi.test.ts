import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api/errors'
import { getPublicSettings, listSettings, updateSetting } from './settingsApi'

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

describe('listSettings', () => {
  it('calls GET /api/system-settings and maps PascalCase SettingDataType and nullable fields', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse([
        {
          id: 'st1',
          key: 'Parish.Name',
          value: 'Giáo xứ Thánh Tâm',
          dataType: 'String',
          displayName: 'Tên giáo xứ',
          group: 'Thông tin chung',
          order: 0,
          description: null,
          isPublic: true,
          minValue: null,
          maxValue: null,
        },
        {
          id: 'st2',
          key: 'Roster.RecentServiceDays',
          value: '60',
          dataType: 'Int',
          displayName: 'Số ngày tính là phục vụ gần đây',
          group: 'Phân công',
          order: 4,
          description: 'Gợi ý phân công',
          isPublic: false,
          minValue: 1,
          maxValue: 365,
        },
      ]),
    )

    const items = await listSettings()

    expect(new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost').pathname).toBe('/api/system-settings')
    expect(items).toEqual([
      {
        id: 'st1',
        key: 'Parish.Name',
        value: 'Giáo xứ Thánh Tâm',
        dataType: 'string',
        displayName: 'Tên giáo xứ',
        group: 'Thông tin chung',
        order: 0,
        description: undefined,
        isPublic: true,
        minValue: undefined,
        maxValue: undefined,
      },
      {
        id: 'st2',
        key: 'Roster.RecentServiceDays',
        value: '60',
        dataType: 'int',
        displayName: 'Số ngày tính là phục vụ gần đây',
        group: 'Phân công',
        order: 4,
        description: 'Gợi ý phân công',
        isPublic: false,
        minValue: 1,
        maxValue: 365,
      },
    ])
  })
})

describe('updateSetting', () => {
  it('sends PUT /api/system-settings/{id} with { value }', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ id: 'st2', value: '30' }))

    await updateSetting('st2', '30')

    const [input, init] = fetchMock.mock.calls[0]
    expect(new URL(String(input), 'http://localhost').pathname).toBe('/api/system-settings/st2')
    expect(init?.method).toBe('PUT')
    expect(JSON.parse(String(init?.body))).toEqual({ value: '30' })
  })

  it('propagates SETTING_VALUE_OUT_OF_RANGE on 400', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ code: 'SETTING_VALUE_OUT_OF_RANGE', message: 'Out of range' }, 400))

    await expect(updateSetting('st2', '999')).rejects.toMatchObject<Partial<ApiError>>({
      status: 400,
      code: 'SETTING_VALUE_OUT_OF_RANGE',
    })
  })
})

describe('getPublicSettings', () => {
  it('calls GET /api/system-settings/public and parses public keys including attendance settings', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse([
        { key: 'Parish.Name', value: ' Giáo xứ Đức Mẹ ' },
        { key: 'Choir.Name', value: 'Ca đoàn Cecilia' },
        { key: 'System.Announcement', value: '   ' },
        { key: 'Contact.Email', value: 'lienhe@giaoxu.org' },
        { key: 'Rehearsal.AttendanceStartCheckEnabled', value: 'false' },
        { key: 'Rehearsal.AttendanceOpensMinutesBefore', value: '15' },
      ]),
    )

    const result = await getPublicSettings()

    expect(new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost').pathname).toBe('/api/system-settings/public')
    expect(result).toEqual({
      parishName: 'Giáo xứ Đức Mẹ',
      choirName: 'Ca đoàn Cecilia',
      announcement: undefined,
      contactEmail: 'lienhe@giaoxu.org',
      attendanceStartCheck: false,
      attendanceOpensMinutesBefore: 15,
    })
  })

  it('leaves attendance settings undefined when unauthenticated response omits them', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse([{ key: 'Parish.Name', value: 'Giáo xứ A' }]))

    const result = await getPublicSettings()

    expect(result).toEqual({
      parishName: 'Giáo xứ A',
      choirName: undefined,
      announcement: undefined,
      contactEmail: undefined,
      attendanceStartCheck: undefined,
      attendanceOpensMinutesBefore: undefined,
    })
  })
})
