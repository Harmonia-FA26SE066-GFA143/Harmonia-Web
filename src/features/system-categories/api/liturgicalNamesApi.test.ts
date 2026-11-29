import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api/errors'
import { deleteLiturgicalName, listLiturgicalNames, listUntranslatedNames, saveLiturgicalName } from './liturgicalNamesApi'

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

describe('listLiturgicalNames', () => {
  it('queries GET /api/liturgical-name-translations with trimmed keyword, kind, and paging', async () => {
    const page = {
      items: [{ id: 'tr1', kind: 'Celebration', englishName: 'Saint Cecilia', vietnameseName: 'Thánh Cêcilia' }],
      pageNumber: 1,
      pageSize: 20,
      totalCount: 1,
      totalPages: 1,
    }
    fetchMock.mockResolvedValueOnce(jsonResponse(page))

    const result = await listLiturgicalNames({ keyword: '  Cecilia  ', kind: 'Celebration' }, { pageNumber: 1, pageSize: 20 })

    const url = new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost')
    expect(url.pathname).toBe('/api/liturgical-name-translations')
    expect(Object.fromEntries(url.searchParams)).toEqual({
      keyword: 'Cecilia',
      kind: 'Celebration',
      pageNumber: '1',
      pageSize: '20',
    })
    expect(result).toEqual(page)
  })

  it('omits blank keyword from query string', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ items: [], pageNumber: 1, pageSize: 20, totalCount: 0, totalPages: 0 }))

    await listLiturgicalNames({ keyword: '   ' }, { pageNumber: 1, pageSize: 20 })

    const url = new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost')
    expect(Object.fromEntries(url.searchParams)).toEqual({ pageNumber: '1', pageSize: '20' })
  })
})

describe('listUntranslatedNames', () => {
  it('calls GET /api/liturgical-name-translations/missing', async () => {
    const missing = [{ kind: 'Rank', englishName: 'Solemnity' }]
    fetchMock.mockResolvedValueOnce(jsonResponse(missing))

    await expect(listUntranslatedNames()).resolves.toEqual(missing)
    expect(new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost').pathname).toBe('/api/liturgical-name-translations/missing')
  })
})

describe('saveLiturgicalName', () => {
  it('posts trimmed values on create and puts on update', async () => {
    const dto = { id: 'tr1', kind: 'Rank', englishName: 'Solemnity', vietnameseName: 'Lễ Trọng' }
    fetchMock.mockResolvedValueOnce(jsonResponse(dto))

    await saveLiturgicalName(undefined, { kind: 'Rank', englishName: ' Solemnity ', vietnameseName: ' Lễ Trọng ' })
    expect(fetchMock.mock.calls[0][1]?.method).toBe('POST')
    expect(new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost').pathname).toBe('/api/liturgical-name-translations')
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      kind: 'Rank',
      englishName: 'Solemnity',
      vietnameseName: 'Lễ Trọng',
    })

    fetchMock.mockResolvedValueOnce(jsonResponse(dto))
    await saveLiturgicalName('tr1', { kind: 'Rank', englishName: 'Solemnity', vietnameseName: 'Lễ Trọng' })
    expect(fetchMock.mock.calls[1][1]?.method).toBe('PUT')
    expect(new URL(String(fetchMock.mock.calls[1][0]), 'http://localhost').pathname).toBe('/api/liturgical-name-translations/tr1')
  })
})

describe('deleteLiturgicalName', () => {
  it('calls DELETE /api/liturgical-name-translations/{id} and handles 204 No Content', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }))

    await expect(deleteLiturgicalName('tr1')).resolves.toBeUndefined()
    expect(fetchMock.mock.calls[0][1]?.method).toBe('DELETE')
    expect(new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost').pathname).toBe('/api/liturgical-name-translations/tr1')
  })

  it('propagates LITURGICAL_NAME_TRANSLATION_NOT_FOUND on 404', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ code: 'LITURGICAL_NAME_TRANSLATION_NOT_FOUND', message: 'Missing' }, 404))

    await expect(deleteLiturgicalName('missing')).rejects.toMatchObject<Partial<ApiError>>({
      status: 404,
      code: 'LITURGICAL_NAME_TRANSLATION_NOT_FOUND',
    })
  })
})
