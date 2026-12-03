import { useEffect, useRef, type RefObject } from 'react'
import { isMotionCapable } from './env'

/**
 * Lightweight GPU-accelerated scroll parallax hook. Shifts `translate3d(0, y, 0)` smoothly
 * via a single passive RAF loop and cleans up listeners on unmount.
 */
export function useScrollParallax<T extends HTMLElement = HTMLDivElement>(
  speed = 0.12,
  maxPx = 36,
): RefObject<T | null> {
  const ref = useRef<T | null>(null)

  useEffect(() => {
    const el = ref.current
    if (!el || !isMotionCapable()) return

    let rafId = 0

    const update = () => {
      rafId = 0
      const target = ref.current
      if (!target) return
      const rect = target.getBoundingClientRect()
      const viewportCenter = (window.innerHeight || 900) / 2
      const elementCenter = rect.top + rect.height / 2
      const rawOffset = (viewportCenter - elementCenter) * speed
      const clamped = Math.max(-maxPx, Math.min(maxPx, rawOffset))
      target.style.transform = `translate3d(0, ${clamped.toFixed(2)}px, 0)`
    }

    const schedule = () => {
      if (rafId !== 0) return
      rafId = requestAnimationFrame(update)
    }

    update()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule, { passive: true })

    return () => {
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      if (rafId !== 0) cancelAnimationFrame(rafId)
      if (el) el.style.transform = ''
    }
  }, [maxPx, speed])

  return ref
}
