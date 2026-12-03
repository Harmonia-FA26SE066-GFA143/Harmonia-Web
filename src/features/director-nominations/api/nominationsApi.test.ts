import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api/errors'
import { nominationErrorMessage } from '../nominationErrors'
import {
  appointNomination,
  approveNomination,
  cancelNomination,
  createNomination,
  createTraining,
  deleteTraining,
  getEligibility,
  getNomination,
  listNominations,
  listTrainings,
  recordTrainingResult,
  rejectNomination,
  uploadCertificate,
  waiveTraining,
  withdrawNomination,
} from './nominationsApi'

const fetchMock = vi.fn<typeof fetch>()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  localStorage.clear()
})

afterEach(() => {
  vi.unstubAllGlobals()
  fetchMock.mockReset()
})

const statsDto = {
  firstJoinedDate: '2023-05-01',
  tenureMonths: 42,
  minTenureMonths: 24,
  meetsTenure: true,
  attendanceRecorded: 40,
  attendancePresent: 36,
  attendancePercent: 90,
  minAttendancePercent: 80,
  meetsAttendance: true,
  servedEventCount: 25,
  minServedEvents: 20,
  meetsServedEvents: true,
  hasConductingSkill: true,
  isConductingSkillRequired: true,
  meetsConductingSkill: true,
  meetsAll: true,
}

const nominationDto = {
  id: 'n1',
  memberId: 'm1',
  memberUserId: 'u2',
  memberFullName: 'An Nguyễn',
  nominatedById: 'u1',
  nominatedByFullName: 'Bình Trần',
  reason: 'Bắt nhịp tốt',
  proposedChoirId: 'c1',
  proposedChoirName: 'Ca đoàn Cecilia',
  status: 'Pending',
  reviewedById: null,
  reviewedAt: null,
  reviewNote: null,
  trainingWaiverReason: null,
  appointedChoirId: null,
  appointedChoirName: null,
  appointedAt: null,
  createdAt: '2026-11-08T08:00:00Z',
}

const detailDto = { ...nominationDto, stats: statsDto }

const trainingDto = {
  id: 't1',
  nominationId: 'n1',
  courseName: 'Khoá Ca trưởng 2026',
  organizer: 'Ban Thánh nhạc',
  startDate: '2026-11-15',
  endDate: '2026-12-15',
  result: 'InProgress',
  resultNote: null,
  resultRecordedAt: null,
  certificateFileName: null,
  certificateSizeBytes: null,
  certificateUrl: null,
  createdAt: '2026-11-10T08:00:00Z',
}

describe('director nominations endpoints', () => {
  it('lists nominations with optional status filter and paging', async () => {
    const page = { items: [nominationDto], pageNumber: 1, pageSize: 20, totalCount: 1, totalPages: 1 }
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(page), { status: 200 }))

    await expect(listNominations('Pending', 1, 20)).resolves.toEqual(page)
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/director-nominations\?status=Pending&pageNumber=1&pageSize=20$/)
  })

  it('lists nominations without status when omitted', async () => {
    const page = { items: [], pageNumber: 2, pageSize: 10, totalCount: 0, totalPages: 0 }
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(page), { status: 200 }))

    await expect(listNominations(undefined, 2, 10)).resolves.toEqual(page)
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/director-nominations\?pageNumber=2&pageSize=10$/)
  })

  it('gets a nomination detail by id and propagates 404', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(detailDto), { status: 200 }))
    await expect(getNomination('n1')).resolves.toEqual(detailDto)
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/director-nominations\/n1$/)

    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ code: 'DIRECTOR_NOMINATION_NOT_FOUND' }), { status: 404 }))
    await expect(getNomination('missing')).rejects.toMatchObject({ status: 404, code: 'DIRECTOR_NOMINATION_NOT_FOUND' })
  })

  it('gets member eligibility stats with memberId query param', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(statsDto), { status: 200 }))

    await expect(getEligibility('m1')).resolves.toEqual(statsDto)
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/director-nominations\/eligibility\?memberId=m1$/)
  })

  it('creates a nomination with POST /api/director-nominations', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(detailDto), { status: 200 }))

    await expect(createNomination({ memberId: 'm1', reason: 'Bắt nhịp tốt', proposedChoirId: 'c1' })).resolves.toEqual(detailDto)
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/director-nominations$/)
    expect(fetchMock.mock.calls[0][1]?.method).toBe('POST')
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      memberId: 'm1',
      reason: 'Bắt nhịp tốt',
      proposedChoirId: 'c1',
    })
  })

  it('withdraws and approves a nomination without request body', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({ ...detailDto, status: 'Cancelled' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ...detailDto, status: 'Approved' }), { status: 200 }))

    await expect(withdrawNomination('n1')).resolves.toMatchObject({ status: 'Cancelled' })
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/director-nominations\/n1\/withdraw$/)
    expect(fetchMock.mock.calls[0][1]?.method).toBe('POST')
    expect(fetchMock.mock.calls[0][1]?.body).toBeUndefined()

    await expect(approveNomination('n1')).resolves.toMatchObject({ status: 'Approved' })
    expect(fetchMock.mock.calls[1][0]).toMatch(/\/api\/director-nominations\/n1\/approve$/)
    expect(fetchMock.mock.calls[1][1]?.method).toBe('POST')
    expect(fetchMock.mock.calls[1][1]?.body).toBeUndefined()
  })

  it('rejects, cancels, waives training, and appoints with expected payloads', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({ ...detailDto, status: 'Rejected' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ...detailDto, status: 'Cancelled' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ...detailDto, status: 'Trained' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ...detailDto, status: 'Appointed' }), { status: 200 }))

    await rejectNomination('n1', 'Chưa đủ')
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/director-nominations\/n1\/reject$/)
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ note: 'Chưa đủ' })

    await cancelNomination('n1', 'Thay đổi kế hoạch')
    expect(fetchMock.mock.calls[1][0]).toMatch(/\/api\/director-nominations\/n1\/cancel$/)
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual({ note: 'Thay đổi kế hoạch' })

    await waiveTraining('n1', 'Đã có bằng')
    expect(fetchMock.mock.calls[2][0]).toMatch(/\/api\/director-nominations\/n1\/waive-training$/)
    expect(JSON.parse(String(fetchMock.mock.calls[2][1]?.body))).toEqual({ note: 'Đã có bằng' })

    // BE 116e177: no body; the choir is given afterwards on the choir.
    await appointNomination('n1')
    expect(fetchMock.mock.calls[3][0]).toMatch(/\/api\/director-nominations\/n1\/appoint$/)
    expect(fetchMock.mock.calls[3][1]?.body).toBeUndefined()
  })
})

describe('director trainings endpoints', () => {
  it('lists, creates, records result, uploads certificate FormData, and deletes a training', async () => {
    const file = new File(['pdf-bytes'], 'cert.pdf', { type: 'application/pdf' })
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify([trainingDto]), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(trainingDto), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ...trainingDto, result: 'Passed' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ...trainingDto, certificateFileName: 'cert.pdf' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))

    await expect(listTrainings('n1')).resolves.toEqual([trainingDto])
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/director-nominations\/n1\/trainings$/)

    await expect(
      createTraining('n1', { courseName: 'Khoá Ca trưởng 2026', organizer: 'Ban Thánh nhạc', startDate: '2026-11-15', endDate: '2026-12-15' }),
    ).resolves.toEqual(trainingDto)
    expect(fetchMock.mock.calls[1][0]).toMatch(/\/api\/director-nominations\/n1\/trainings$/)
    expect(fetchMock.mock.calls[1][1]?.method).toBe('POST')
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual({
      courseName: 'Khoá Ca trưởng 2026',
      organizer: 'Ban Thánh nhạc',
      startDate: '2026-11-15',
      endDate: '2026-12-15',
    })

    await expect(recordTrainingResult('n1', 't1', { result: 'Passed', note: 'Tốt' })).resolves.toMatchObject({ result: 'Passed' })
    expect(fetchMock.mock.calls[2][0]).toMatch(/\/api\/director-nominations\/n1\/trainings\/t1\/result$/)
    expect(fetchMock.mock.calls[2][1]?.method).toBe('PUT')
    expect(JSON.parse(String(fetchMock.mock.calls[2][1]?.body))).toEqual({ result: 'Passed', note: 'Tốt' })

    await expect(uploadCertificate('n1', 't1', file)).resolves.toMatchObject({ certificateFileName: 'cert.pdf' })
    expect(fetchMock.mock.calls[3][0]).toMatch(/\/api\/director-nominations\/n1\/trainings\/t1\/certificate$/)
    expect(fetchMock.mock.calls[3][1]?.method).toBe('PUT')
    const form = fetchMock.mock.calls[3][1]?.body as FormData
    expect(form).toBeInstanceOf(FormData)
    expect(form.get('file')).toBe(file)

    await expect(deleteTraining('n1', 't1')).resolves.toBeUndefined()
    expect(fetchMock.mock.calls[4][0]).toMatch(/\/api\/director-nominations\/n1\/trainings\/t1$/)
    expect(fetchMock.mock.calls[4][1]?.method).toBe('DELETE')
  })
})

describe('nominationErrorMessage', () => {
  it('explains CHOIR_DIRECTOR_INVALID when appointing an inactive nominee account', () => {
    const error = new ApiError(400, { code: 'CHOIR_DIRECTOR_INVALID' })
    expect(nominationErrorMessage(error, 'fallback')).not.toBe('fallback')
  })
})
