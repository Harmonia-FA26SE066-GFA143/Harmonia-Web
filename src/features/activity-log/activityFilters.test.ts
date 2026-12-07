import { describe, expect, it } from 'vitest'
import { readActivityState } from './activityFilters'

describe('readActivityState', () => {
  it('ignores URL values that only match inherited object keys', () => {
    const { filters } = readActivityState(new URLSearchParams('period=constructor&entityType=toString&action=__proto__'))
    expect(filters).toMatchObject({ period: undefined, entityType: undefined, action: undefined })
  })

  it('keeps a known period', () => {
    expect(readActivityState(new URLSearchParams('period=last7Days')).filters.period).toBe('last7Days')
  })
})
