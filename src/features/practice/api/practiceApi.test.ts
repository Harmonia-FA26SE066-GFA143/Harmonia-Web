import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api/errors'
import {
  commentSubmission,
  createAssignment,
  deleteAssignment,
  getSubmission,
  listAssignmentSubmissions,
  listAssignments,
  listPreparationProgress,
  listSubmissions,
  reviewSubmission,
  scoreSubmission,
  updateAssignment,
} from './practiceApi'

const fetchMock = vi.fn<typeof fetch>()
const reply = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status })

const submissionDto = (overrides: Record<string, unknown> = {}) => ({
  id: 'sub-1',
  practiceAssignmentId: 'as-1',
  assignmentTitle: 'Tập bè Tenor',
  assignmentDueDate: '2026-10-20T12:00:00Z',
  memberName: 'Giuse Vũ Đình Khôi',
  attemptNo: 2,
  submittedAt: '2026-10-10T02:00:00Z',
  status: 'Submitted',
  durationSeconds: 95,
  audioUrl: 'https://files.example/khoi.mp3',
  feedbacks: [
    {
      id: 'fb-1',
      result: 'NeedsRevision',
      comment: 'Cần giữ nhịp đều hơn.',
      reviewerName: 'Ca trưởng',
      reviewedAt: '2026-10-10T03:00:00Z',
    },
  ],
  ...overrides,
})

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  localStorage.clear()
})

afterEach(() => {
  vi.unstubAllGlobals()
  fetchMock.mockReset()
})

describe('practiceApi', () => {
  it('lists practice assignments with optional eventId and maps PascalCase scope and nullables', async () => {
    fetchMock.mockResolvedValueOnce(
      reply(200, {
        items: [
          {
            id: 'as-1',
            eventId: null,
            songId: 's1',
            title: 'Tập nhập lễ',
            instruction: null,
            scope: 'SkillGroup',
            dueDate: '2026-10-20T12:00:00Z',
            skillIds: ['sk1'],
            memberIds: [],
          },
        ],
        pageNumber: 1,
        pageSize: 20,
        totalCount: 1,
        totalPages: 1,
      }),
    )

    const result = await listAssignments('ev-1', { pageNumber: 1, pageSize: 20 })
    const url = new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost')
    expect(url.pathname).toBe('/api/practice-assignments')
    expect(Object.fromEntries(url.searchParams)).toEqual({ eventId: 'ev-1', pageNumber: '1', pageSize: '20' })
    expect(result.items[0]).toMatchObject({
      id: 'as-1',
      eventId: undefined,
      songId: 's1',
      instruction: undefined,
      scope: 'skillGroup',
      skillIds: ['sk1'],
      memberIds: [],
    })

    // B69 and BE 3df4043: narrowed by song, choir, skill and a trimmed keyword.
    fetchMock.mockResolvedValueOnce(reply(200, { items: [], pageNumber: 1, pageSize: 20, totalCount: 0, totalPages: 0 }))
    await listAssignments(undefined, { pageNumber: 1, pageSize: 20 }, { songId: 's1', choirId: 'c1', skillId: 'k1', keyword: ' Anna ' })
    const songUrl = new URL(String(fetchMock.mock.calls[1][0]), 'http://localhost')
    expect(Object.fromEntries(songUrl.searchParams)).toEqual({ songId: 's1', choirId: 'c1', skillId: 'k1', keyword: 'Anna', pageNumber: '1', pageSize: '20' })
  })

  it('lists submissions of one assignment with PascalCase status query and maps nested feedbacks', async () => {
    fetchMock.mockResolvedValueOnce(
      reply(200, {
        items: [submissionDto({ status: 'NeedsRevision' })],
        pageNumber: 2,
        pageSize: 10,
        totalCount: 11,
        totalPages: 2,
      }),
    )

    const result = await listAssignmentSubmissions('as-1', 'needsRevision', { pageNumber: 2, pageSize: 10 })
    const url = new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost')
    expect(url.pathname).toBe('/api/practice-assignments/as-1/submissions')
    expect(Object.fromEntries(url.searchParams)).toEqual({ status: 'NeedsRevision', pageNumber: '2', pageSize: '10' })
    expect(result.items[0]).toMatchObject({
      id: 'sub-1',
      assignmentId: 'as-1',
      status: 'needsRevision',
      feedbacks: [{ id: 'fb-1', result: 'needsRevision', comment: 'Cần giữ nhịp đều hơn.' }],
    })
  })

  it('lists submissions across assignments with optional status filter', async () => {
    fetchMock.mockResolvedValueOnce(
      reply(200, {
        items: [submissionDto({ status: 'Passed' })],
        pageNumber: 1,
        pageSize: 20,
        totalCount: 1,
        totalPages: 1,
      }),
    )

    const result = await listSubmissions('passed', { pageNumber: 1, pageSize: 20 })
    const url = new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost')
    expect(url.pathname).toBe('/api/practice-submissions')
    expect(Object.fromEntries(url.searchParams)).toEqual({ status: 'Passed', pageNumber: '1', pageSize: '20' })
    expect(result.items[0].status).toBe('passed')

    // BE 3df4043: the review queue narrows by choir, skill and the submitter's name; a blank keyword is left out.
    fetchMock.mockResolvedValueOnce(reply(200, { items: [], pageNumber: 1, pageSize: 20, totalCount: 0, totalPages: 0 }))
    await listSubmissions(undefined, { pageNumber: 1, pageSize: 20 }, { choirId: 'c1', skillId: 'k1', keyword: '  ' })
    expect(Object.fromEntries(new URL(String(fetchMock.mock.calls[1][0]), 'http://localhost').searchParams)).toEqual({
      choirId: 'c1',
      skillId: 'k1',
      pageNumber: '1',
      pageSize: '20',
    })
  })

  it('gets a single submission with a fresh signed URL and maps status', async () => {
    fetchMock.mockResolvedValueOnce(reply(200, submissionDto({ status: 'Overdue' })))

    const sub = await getSubmission('sub-1')
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/practice-submissions\/sub-1$/)
    expect(sub.status).toBe('overdue')
  })

  it('posts a first review to /feedback with PascalCase result', async () => {
    fetchMock.mockResolvedValueOnce(reply(200, submissionDto({ status: 'NeedsRevision' })))

    await reviewSubmission('sub-1', { result: 'needsRevision', comment: 'Giữ nhịp đều hơn' })
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/practice-submissions\/sub-1\/feedback$/)
    expect(fetchMock.mock.calls[0][1]).toMatchObject({
      method: 'POST',
      body: JSON.stringify({ result: 'NeedsRevision', comment: 'Giữ nhịp đều hơn' }),
    })
  })

  it('requests advisory automatic scoring on POST /api/practice-submissions/{id}/score', async () => {
    const score = { score: 85, pitchScore: 88, rhythmScore: 78, coveragePercent: 92, trackName: 'Tenor' }
    fetchMock.mockResolvedValueOnce(reply(200, score))

    await expect(scoreSubmission('sub-1')).resolves.toEqual(score)
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/practice-submissions\/sub-1\/score$/)
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: 'POST' })
  })

  it('posts a follow-up comment and optional result change to /comments', async () => {
    fetchMock.mockResolvedValueOnce(reply(200, submissionDto({ status: 'Passed' })))

    await commentSubmission('sub-1', { comment: 'Đã cải thiện tốt', result: 'passed' })
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/practice-submissions\/sub-1\/comments$/)
    expect(fetchMock.mock.calls[0][1]).toMatchObject({
      method: 'POST',
      body: JSON.stringify({ comment: 'Đã cải thiện tốt', result: 'Passed' }),
    })
  })

  it('updates an assignment with PUT /api/practice-assignments/{id}', async () => {
    fetchMock.mockResolvedValueOnce(reply(200, {}))
    const edit = { title: 'Bài mới', instruction: 'Hát chậm', dueDate: '2026-11-01T14:00:00.000Z' }

    await updateAssignment('as-1', edit)
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/practice-assignments\/as-1$/)
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: 'PUT', body: JSON.stringify(edit) })
  })

  it('deletes an assignment with DELETE /api/practice-assignments/{id} (204) and surfaces 409', async () => {
    fetchMock.mockResolvedValueOnce(reply(204))
    await deleteAssignment('as-1')
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/practice-assignments\/as-1$/)
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: 'DELETE' })

    fetchMock.mockResolvedValueOnce(reply(409, { code: 'PRACTICE_ASSIGNMENT_HAS_SUBMISSIONS' }))
    await expect(deleteAssignment('as-1')).rejects.toBeInstanceOf(ApiError)
  })

  it('creates an assignment with PascalCase scope on POST /api/practice-assignments', async () => {
    fetchMock.mockResolvedValueOnce(reply(200, { id: 'as-new' }))
    const values = {
      choirId: 'c1',
      eventId: 'ev-1',
      songId: 's1',
      materialIds: ['m1', 'm2'],
      title: 'Tập bè Soprano',
      instruction: 'Chú ý cao độ',
      dueDate: '2026-11-01T14:00:00.000Z',
      scope: 'individual' as const,
      memberIds: ['mp1'],
    }

    await createAssignment(values)
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/practice-assignments$/)
    expect(fetchMock.mock.calls[0][1]).toMatchObject({
      method: 'POST',
      body: JSON.stringify({ ...values, scope: 'Individual' }),
    })
  })

  it('lists event preparation progress and maps ParticipationStatus or null', async () => {
    fetchMock.mockResolvedValueOnce(
      reply(200, [
        {
          memberId: 'mp1',
          fullName: 'Maria Lan',
          participationStatus: 'Confirmed',
          rehearsalsHeld: 3,
          rehearsalsAttended: 2,
          assignmentsTotal: 4,
          assignmentsPassed: 3,
          assignmentsOverdue: 0,
        },
        {
          memberId: 'mp2',
          fullName: 'Giuse Bình',
          participationStatus: null,
          rehearsalsHeld: 3,
          rehearsalsAttended: 0,
          assignmentsTotal: 4,
          assignmentsPassed: 0,
          assignmentsOverdue: 1,
        },
      ]),
    )

    await expect(listPreparationProgress('ev-1')).resolves.toEqual([
      {
        memberId: 'mp1',
        fullName: 'Maria Lan',
        participationStatus: 'confirmed',
        rehearsalsHeld: 3,
        rehearsalsAttended: 2,
        assignmentsTotal: 4,
        assignmentsPassed: 3,
        assignmentsOverdue: 0,
      },
      {
        memberId: 'mp2',
        fullName: 'Giuse Bình',
        participationStatus: undefined,
        rehearsalsHeld: 3,
        rehearsalsAttended: 0,
        assignmentsTotal: 4,
        assignmentsPassed: 0,
        assignmentsOverdue: 1,
      },
    ])
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/liturgical-events\/ev-1\/preparation-progress$/)
  })
})
