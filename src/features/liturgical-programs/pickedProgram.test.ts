import { afterEach, describe, expect, it, vi } from 'vitest'
import { clearSession } from '@/lib/auth/session'
import { rememberedProgramId, rememberProgram } from './pickedProgram'

afterEach(() => vi.restoreAllMocks())

describe('remembered Mass', () => {
  it('keeps the Mass chosen, forgets it on "every Mass", and goes with sign-out', () => {
    expect(rememberedProgramId()).toBeUndefined()
    rememberProgram('p1')
    expect(rememberedProgramId()).toBe('p1')
    rememberProgram(undefined)
    expect(rememberedProgramId()).toBeUndefined()
    rememberProgram('p2')
    clearSession()
    expect(rememberedProgramId()).toBeUndefined()
  })

  it('works without storage, the pages then open on their own default', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    expect(() => rememberProgram('p1')).not.toThrow()
    expect(rememberedProgramId()).toBeUndefined()
  })
})
