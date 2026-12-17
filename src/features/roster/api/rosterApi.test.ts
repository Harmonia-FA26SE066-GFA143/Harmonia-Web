import { describe, expect, it } from 'vitest'
import { ApiError } from '@/lib/api/errors'
import { jsonReply as reply, setupApiFetchMock } from '@/test/apiFetchMock'
import {
  addAssignment,
  finalizeRoster,
  finalizeWholeService,
  getEventRequirements,
  getPersonnelRequirements,
  getRoster,
  getShortages,
  removeAssignment,
  replaceAssignment,
  saveEventRequirements,
  savePersonnelRequirements,
  sendRosterNotifications,
  suggestRoster,
  updateAssignmentNote,
} from './rosterApi'

const fetchMock = setupApiFetchMock()

describe('rosterApi', () => {
  it('reads and replaces per-song personnel requirements', async () => {
    fetchMock
      .mockResolvedValueOnce(
        reply(200, [{ skillId: 'k1', skillName: 'Tenor', skillCategoryId: 'c1', requiredCount: 2 }]),
      )
      .mockResolvedValueOnce(reply(200, []))

    await expect(getPersonnelRequirements('item-1')).resolves.toEqual([
      { skillId: 'k1', skillName: 'Tenor', requiredCount: 2 },
    ])
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/song-list-items\/item-1\/personnel-requirements$/)

    await savePersonnelRequirements('item-1', [{ skillId: 'k1', skillName: 'Tenor', requiredCount: 3 }])
    expect(String(fetchMock.mock.calls[1][0])).toMatch(/\/api\/song-list-items\/item-1\/personnel-requirements$/)
    expect(fetchMock.mock.calls[1][1]).toMatchObject({
      method: 'PUT',
      body: JSON.stringify({ requirements: [{ skillId: 'k1', requiredCount: 3 }] }),
    })
  })

  it('reads and replaces whole-service personnel requirements', async () => {
    fetchMock
      .mockResolvedValueOnce(
        reply(200, [{ skillId: 'k2', skillName: 'Organ', skillCategoryId: 'c2', requiredCount: 1 }]),
      )
      .mockResolvedValueOnce(reply(200, []))

    await expect(getEventRequirements('ev-1')).resolves.toEqual([
      { skillId: 'k2', skillName: 'Organ', requiredCount: 1 },
    ])
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/liturgical-events\/ev-1\/personnel-requirements$/)

    await saveEventRequirements('ev-1', [{ skillId: 'k2', skillName: 'Organ', requiredCount: 2 }])
    expect(String(fetchMock.mock.calls[1][0])).toMatch(/\/api\/liturgical-events\/ev-1\/personnel-requirements$/)
    expect(fetchMock.mock.calls[1][1]).toMatchObject({
      method: 'PUT',
      body: JSON.stringify({ requirements: [{ skillId: 'k2', requiredCount: 2 }] }),
    })
  })

  it('loads the roster, maps PascalCase status/source, returns null only on ROSTER_NOT_FOUND, and rethrows other 404/403', async () => {
    fetchMock
      .mockResolvedValueOnce(
        reply(200, {
          id: 'r1',
          eventId: 'ev-1',
          status: 'Suggested',
          wholeServiceFinalizedAt: null,
          assignments: [
            {
              id: 'a1',
              memberId: 'm1',
              memberName: 'Simon Phan',
              skillId: 'k2',
              skillName: 'Organ',
              songListItemId: null,
              songTitle: null,
              note: null,
              source: 'Suggested',
              hasRehearsalConflict: true,
              hasRoleConflict: true,
              hasApprovedSkill: false,
            },
            {
              id: 'a2',
              memberId: 'm2',
              memberName: 'Anna Lê',
              skillId: 'k1',
              skillName: 'Soprano',
              songListItemId: 'item-1',
              songTitle: 'Xin Vâng',
              note: 'Lĩnh xướng',
              source: 'Manual',
            },
          ],
          shortages: [],
        }),
      )
      .mockResolvedValueOnce(reply(404, { code: 'ROSTER_NOT_FOUND' }))
      .mockResolvedValueOnce(reply(404, { code: 'LITURGICAL_EVENT_NOT_FOUND' }))

    const roster = await getRoster('ev-1')
    const url = new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost')
    expect(url.pathname).toBe('/api/service-rosters')
    expect(Object.fromEntries(url.searchParams)).toEqual({ eventId: 'ev-1' })
    expect(roster).toEqual({
      id: 'r1',
      status: 'suggested',
      wholeServiceFinalizedAt: undefined,
      assignments: [
        {
          id: 'a1',
          memberId: 'm1',
          memberName: 'Simon Phan',
          skillId: 'k2',
          skillName: 'Organ',
          songListItemId: null,
          songTitle: undefined,
          note: undefined,
          source: 'suggested',
          hasRehearsalConflict: true,
          hasRoleConflict: true,
          hasApprovedSkill: false,
        },
        {
          id: 'a2',
          memberId: 'm2',
          memberName: 'Anna Lê',
          skillId: 'k1',
          skillName: 'Soprano',
          songListItemId: 'item-1',
          songTitle: 'Xin Vâng',
          note: 'Lĩnh xướng',
          source: 'manual',
          hasRehearsalConflict: false,
          hasRoleConflict: false,
          hasApprovedSkill: true,
        },
      ],
    })

    await expect(getRoster('ev-empty')).resolves.toBeNull()
    await expect(getRoster('ev-gone')).rejects.toMatchObject({ status: 404, code: 'LITURGICAL_EVENT_NOT_FOUND' })
  })

  it('loads shortages for an event', async () => {
    const shortages = [
      { songListItemId: null, songTitle: null, skillId: 'k2', skillName: 'Organ', requiredCount: 1, assignedCount: 0 },
    ]
    fetchMock.mockResolvedValueOnce(reply(200, shortages))

    await expect(getShortages('ev-1')).resolves.toEqual(shortages)
    const url = new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost')
    expect(url.pathname).toBe('/api/service-rosters/shortages')
    expect(Object.fromEntries(url.searchParams)).toEqual({ eventId: 'ev-1' })
  })

  it('posts roster suggestion and maps response', async () => {
    fetchMock.mockResolvedValueOnce(
      reply(200, {
        rosterId: 'r1',
        eventId: 'ev-1',
        status: 'Suggested',
        assignments: [
          {
            id: 'a1',
            memberId: 'm1',
            memberName: 'Simon Phan',
            skillId: 'k2',
            skillName: 'Organ',
            songListItemId: null,
            songTitle: null,
            note: null,
            source: 'Suggested',
          },
        ],
        shortages: [],
      }),
    )

    const result = await suggestRoster('ev-1')
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/service-rosters\/suggestions$/)
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: 'POST', body: JSON.stringify({ eventId: 'ev-1' }) })
    expect(result).toEqual({
      roster: {
        id: 'r1',
        status: 'suggested',
        wholeServiceFinalizedAt: undefined,
        assignments: [
          {
            id: 'a1',
            memberId: 'm1',
            memberName: 'Simon Phan',
            skillId: 'k2',
            skillName: 'Organ',
            songListItemId: null,
            note: undefined,
            source: 'suggested',
            hasRehearsalConflict: false,
          hasRoleConflict: false,
          hasApprovedSkill: true,
          },
        ],
      },
    })
  })

  it('adds, replaces, removes and updates notes on roster assignments', async () => {
    fetchMock
      .mockResolvedValueOnce(reply(200, { id: 'a1' }))
      .mockResolvedValueOnce(reply(200, { id: 'a2' }))
      .mockResolvedValueOnce(reply(204))
      .mockResolvedValueOnce(reply(200, { id: 'a2' }))
      .mockResolvedValueOnce(reply(200, { id: 'a2' }))

    await addAssignment({ eventId: 'ev-1', songListItemId: 'item-1', skillId: 'k1', memberId: 'm1' })
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/service-rosters\/assignments$/)
    expect(fetchMock.mock.calls[0][1]).toMatchObject({
      method: 'POST',
      body: JSON.stringify({ eventId: 'ev-1', songListItemId: 'item-1', skillId: 'k1', memberId: 'm1' }),
    })

    await replaceAssignment('a1', 'm2')
    expect(String(fetchMock.mock.calls[1][0])).toMatch(/\/api\/service-rosters\/assignments\/a1\/replacement$/)
    expect(fetchMock.mock.calls[1][1]).toMatchObject({ method: 'POST', body: JSON.stringify({ memberId: 'm2' }) })

    await removeAssignment('a1')
    expect(String(fetchMock.mock.calls[2][0])).toMatch(/\/api\/service-rosters\/assignments\/a1$/)
    expect(fetchMock.mock.calls[2][1]).toMatchObject({ method: 'DELETE' })

    await updateAssignmentNote('a2', '  Người dẫn truyện  ')
    expect(String(fetchMock.mock.calls[3][0])).toMatch(/\/api\/service-rosters\/assignments\/a2\/note$/)
    expect(fetchMock.mock.calls[3][1]).toMatchObject({
      method: 'PUT',
      body: JSON.stringify({ note: 'Người dẫn truyện' }),
    })

    await updateAssignmentNote('a2', '   ')
    expect(fetchMock.mock.calls[4][1]).toMatchObject({
      method: 'PUT',
      body: JSON.stringify({ note: null }),
    })
  })

  it('finalizes whole service, finalizes full roster, and sends notifications (204)', async () => {
    fetchMock
      .mockResolvedValueOnce(reply(200, { id: 'r1', status: 'Draft' }))
      .mockResolvedValueOnce(reply(200, { id: 'r1', status: 'Finalized' }))
      .mockResolvedValueOnce(reply(204))
      .mockResolvedValueOnce(reply(409, { code: 'ROSTER_NOT_FINALIZED' }))

    await finalizeWholeService('r1')
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/service-rosters\/r1\/whole-service-finalization$/)
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: 'POST' })

    await finalizeRoster('r1')
    expect(String(fetchMock.mock.calls[1][0])).toMatch(/\/api\/service-rosters\/r1\/finalization$/)
    expect(fetchMock.mock.calls[1][1]).toMatchObject({ method: 'POST' })

    await sendRosterNotifications('r1', ['m1', 'm2'])
    expect(String(fetchMock.mock.calls[2][0])).toMatch(/\/api\/service-rosters\/r1\/notifications$/)
    expect(fetchMock.mock.calls[2][1]).toMatchObject({
      method: 'POST',
      body: JSON.stringify({ memberIds: ['m1', 'm2'] }),
    })

    await expect(sendRosterNotifications('r1', ['m1'])).rejects.toBeInstanceOf(ApiError)
  })
})
