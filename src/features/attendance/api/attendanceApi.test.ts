import { describe, expect, it } from 'vitest'
import { ApiError } from '@/lib/api/errors'
import { jsonReply as reply, setupApiFetchMock } from '@/test/apiFetchMock'
import { getAttendance, saveAttendance } from './attendanceApi'

const fetchMock = setupApiFetchMock()

describe('attendanceApi', () => {
  it('loads attendance roster and maps PascalCase statuses and nullable isActive', async () => {
    fetchMock.mockResolvedValueOnce(
      reply(200, [
        { memberId: 'm1', fullName: 'Maria Nguyễn', status: 'Present', isActive: true },
        { memberId: 'm2', fullName: 'Simon Phan', status: 'Late', isActive: true },
        { memberId: 'm3', fullName: 'Anna Lê', status: 'Excused', isActive: true },
        { memberId: 'm4', fullName: 'Phêrô Trần', status: 'Absent', isActive: false },
        { memberId: 'm5', fullName: 'Têrêsa Võ', status: null },
      ]),
    )

    const result = await getAttendance('r1')
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/rehearsals\/r1\/attendances$/)
    expect(result).toEqual([
      { memberId: 'm1', fullName: 'Maria Nguyễn', value: 'present', isActive: true },
      { memberId: 'm2', fullName: 'Simon Phan', value: 'late', isActive: true },
      { memberId: 'm3', fullName: 'Anna Lê', value: 'excused', isActive: true },
      { memberId: 'm4', fullName: 'Phêrô Trần', value: 'absent', isActive: false },
      { memberId: 'm5', fullName: 'Têrêsa Võ', value: undefined, isActive: true },
    ])
  })

  it('saves attendance marks as PascalCase items with PUT and propagates 409 errors', async () => {
    fetchMock
      .mockResolvedValueOnce(reply(204))
      .mockResolvedValueOnce(reply(409, { code: 'REHEARSAL_NOT_STARTED' }))

    await saveAttendance('r1', { m1: 'present', m2: 'late', m3: 'excused', m4: 'absent' })
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/rehearsals\/r1\/attendances$/)
    expect(fetchMock.mock.calls[0][1]).toMatchObject({
      method: 'PUT',
      body: JSON.stringify({
        items: [
          { memberId: 'm1', status: 'Present' },
          { memberId: 'm2', status: 'Late' },
          { memberId: 'm3', status: 'Excused' },
          { memberId: 'm4', status: 'Absent' },
        ],
      }),
    })

    await expect(saveAttendance('r1', { m1: 'present' })).rejects.toBeInstanceOf(ApiError)
  })
})
