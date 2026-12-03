import { describe, expect, it } from 'vitest'
import { notificationPath } from './notificationRoutes'

const base = { id: 'n1', title: 't', content: 'c', createdAt: '2026-11-25T00:00:00Z', isRead: false }

describe('notificationPath', () => {
  it('opens the page of what the notification is about, cancelled events and join requests included', () => {
    const event = { ...base, referenceType: 'LiturgicalEvent', referenceId: 'e1' }
    expect(notificationPath({ ...event, type: 'EventPublished' }, 'ChoirDirector')).toBe('/director/programs/e1')
    // B65: the Choir Director reads a cancelled event on its detail page too, with the reason.
    expect(notificationPath({ ...event, type: 'EventCancelled' }, 'ChoirDirector')).toBe('/director/programs/e1')
    expect(notificationPath({ ...base, type: 'ChoirChanged', referenceType: 'ChoirJoinRequest', referenceId: 'j1' }, 'ChoirDirector')).toBe('/director/choir-join-requests')
    // So does the Priest.
    expect(notificationPath({ ...event, type: 'EventCancelled' }, 'ParishPriest')).toBe('/priest/programs/e1')
  })
})
