import { motion } from '@/styles/tokens'

export const MOTION_EASE = {
  outExpo: motion.ease,
  springGentle: motion.springGentle,
  springSnappy: motion.springSnappy,
  inOut: motion.easeInOut,
  exit: motion.easeIn,
} as const

export const MOTION_MS = {
  instant: motion.instant,
  fast: motion.fast,
  base: motion.base,
  panel: motion.panel,
  reveal: motion.reveal,
  story: motion.entrance,
} as const

export function isJsdomEnv(): boolean {
  return typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)
}

/**
 * True in real browsers with Web Animations API support; false in SSR or jsdom tests so
 * automated tests read settled DOM state immediately without timing flakiness.
 */
export function isMotionCapable(): boolean {
  if (typeof window === 'undefined' || typeof Element === 'undefined') return false
  if (isJsdomEnv()) return false
  return typeof Element.prototype.animate === 'function'
}
