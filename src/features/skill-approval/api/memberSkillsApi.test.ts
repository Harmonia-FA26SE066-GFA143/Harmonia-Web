import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api/errors'
import { approveSkill, listPendingSkills, rejectSkill, revokeSkill } from './memberSkillsApi'

const fetchMock = vi.fn<typeof fetch>()
const reply = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status })

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  localStorage.clear()
})

afterEach(() => {
  vi.unstubAllGlobals()
  fetchMock.mockReset()
})

describe('memberSkillsApi', () => {
  it('lists pending skills and maps Voice, Clip and null evidence', async () => {
    fetchMock.mockResolvedValueOnce(
      reply(200, {
        items: [
          {
            id: 'ms1',
            memberFullName: 'Giuse Vũ Đình Khôi',
            skillName: 'Tenor',
            categoryName: 'Bè hát',
            declaredAt: '2026-11-10T02:00:00Z',
            evidence: { type: 'Voice', fileName: 'tenor.m4a', url: 'https://files.example/tenor.m4a' },
          },
          {
            id: 'ms2',
            memberFullName: 'Maria Lan',
            skillName: 'Organ',
            categoryName: 'Nhạc cụ',
            declaredAt: '2026-11-11T02:00:00Z',
            evidence: { type: 'Clip', fileName: 'organ.mp4', url: 'https://files.example/organ.mp4' },
          },
          {
            id: 'ms3',
            memberFullName: 'Anna Mai',
            skillName: 'Soprano',
            categoryName: 'Bè hát',
            declaredAt: '2026-11-12T02:00:00Z',
            evidence: null,
          },
        ],
        pageNumber: 2,
        pageSize: 20,
        totalCount: 23,
        totalPages: 2,
      }),
    )

    const result = await listPendingSkills({ pageNumber: 2, pageSize: 20 })
    const url = new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost')
    expect(url.pathname).toBe('/api/member-skills/pending')
    expect(Object.fromEntries(url.searchParams)).toEqual({ pageNumber: '2', pageSize: '20' })
    expect(result.items).toEqual([
      {
        id: 'ms1',
        memberName: 'Giuse Vũ Đình Khôi',
        skillName: 'Tenor',
        categoryName: 'Bè hát',
        declaredAt: '2026-11-10T02:00:00Z',
        evidence: { kind: 'voice', fileName: 'tenor.m4a', url: 'https://files.example/tenor.m4a' },
      },
      {
        id: 'ms2',
        memberName: 'Maria Lan',
        skillName: 'Organ',
        categoryName: 'Nhạc cụ',
        declaredAt: '2026-11-11T02:00:00Z',
        evidence: { kind: 'clip', fileName: 'organ.mp4', url: 'https://files.example/organ.mp4' },
      },
      {
        id: 'ms3',
        memberName: 'Anna Mai',
        skillName: 'Soprano',
        categoryName: 'Bè hát',
        declaredAt: '2026-11-12T02:00:00Z',
        evidence: undefined,
      },
    ])
  })

  it('approves a pending skill via PATCH /api/member-skills/{id}/approve and surfaces 409', async () => {
    fetchMock.mockResolvedValueOnce(reply(200, { id: 'ms1' }))
    await approveSkill('ms1')
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/member-skills\/ms1\/approve$/)
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: 'PATCH' })

    fetchMock.mockResolvedValueOnce(reply(409, { code: 'MEMBER_SKILL_ALREADY_REVIEWED' }))
    await expect(approveSkill('ms1')).rejects.toBeInstanceOf(ApiError)
  })

  it('rejects a pending skill via PATCH /api/member-skills/{id}/reject with reason', async () => {
    fetchMock.mockResolvedValueOnce(reply(200, { id: 'ms1' }))

    await rejectSkill('ms1', 'Chưa đúng bè')
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/member-skills\/ms1\/reject$/)
    expect(fetchMock.mock.calls[0][1]).toMatchObject({
      method: 'PATCH',
      body: JSON.stringify({ reason: 'Chưa đúng bè' }),
    })
  })

  it('revokes an approved skill via PATCH /api/member-skills/{id}/revoke with reason', async () => {
    fetchMock.mockResolvedValueOnce(reply(200, { id: 'ms1' }))

    await revokeSkill('ms1', 'Tạm chuyển bè')
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/member-skills\/ms1\/revoke$/)
    expect(fetchMock.mock.calls[0][1]).toMatchObject({
      method: 'PATCH',
      body: JSON.stringify({ reason: 'Tạm chuyển bè' }),
    })
  })
})
