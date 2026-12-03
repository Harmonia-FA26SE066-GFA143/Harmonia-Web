import { useLayoutEffect, useRef, type RefObject } from 'react'
import { isMotionCapable, MOTION_EASE, MOTION_MS } from './env'

export interface UseFlipListOptions {
  duration?: number
  maxItems?: number
}

interface ItemPosition {
  left: number
  top: number
}

function getFlipKey(el: HTMLElement): string | null {
  return el.getAttribute('data-flip-key') ?? el.getAttribute('data-row-key')
}

function collectItems(container: HTMLElement): HTMLElement[] {
  const direct = Array.from(container.children).filter(
    (el): el is HTMLElement => el instanceof HTMLElement && getFlipKey(el) !== null,
  )
  if (direct.length > 0) return direct
  return Array.from(container.querySelectorAll<HTMLElement>('[data-flip-key], [data-row-key]'))
}

function measurePositions(container: HTMLElement): Map<string, ItemPosition> {
  const items = collectItems(container)
  const containerRect = container.getBoundingClientRect()
  const positions = new Map<string, ItemPosition>()

  for (const item of items) {
    const key = getFlipKey(item)
    if (!key) continue
    const rect = item.getBoundingClientRect()
    positions.set(key, {
      left: rect.left - containerRect.left,
      top: rect.top - containerRect.top,
    })
  }
  return positions
}

/**
 * Native FLIP layout transition hook keyed by `data-flip-key` or `data-row-key`.
 * Caps animated items at `maxItems` (default 36) to maintain 60fps on large lists,
 * and re-snapshots coordinates on container resize so column-width changes stay accurate.
 */
export function useFlipList<T extends HTMLElement = HTMLUListElement>(
  layoutKey: unknown,
  options?: UseFlipListOptions,
): RefObject<T | null> {
  const ref = useRef<T | null>(null)
  const prevPositionsRef = useRef<Map<string, ItemPosition>>(new Map())
  const prevLayoutKeyRef = useRef<unknown>(layoutKey)
  const animationsRef = useRef<Animation[]>([])

  const duration = options?.duration ?? MOTION_MS.base
  const maxItems = options?.maxItems ?? 36

  useLayoutEffect(() => {
    const container = ref.current
    if (!container) return

    animationsRef.current.forEach((anim) => anim.cancel())
    animationsRef.current = []

    const items = collectItems(container)
    const nextPositions = measurePositions(container)

    const prevPositions = prevPositionsRef.current
    const layoutChanged = !Object.is(prevLayoutKeyRef.current, layoutKey)
    prevLayoutKeyRef.current = layoutKey

    if (layoutChanged && isMotionCapable() && prevPositions.size > 0 && items.length <= maxItems) {
      const nextAnimations: Animation[] = []

      for (const item of items) {
        const key = getFlipKey(item)
        if (!key) continue
        const nextPos = nextPositions.get(key)
        if (!nextPos) continue
        const prevPos = prevPositions.get(key)

        if (!prevPos) {
          const anim = item.animate(
            [
              { opacity: 0.01, transform: 'scale(0.97)' },
              { opacity: 1, transform: 'scale(1)' },
            ],
            {
              duration,
              easing: MOTION_EASE.outExpo,
              fill: 'backwards',
            },
          )
          nextAnimations.push(anim)
          continue
        }

        const dx = prevPos.left - nextPos.left
        const dy = prevPos.top - nextPos.top
        if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
          const anim = item.animate(
            [
              { transform: `translate3d(${dx}px, ${dy}px, 0)` },
              { transform: 'translate3d(0, 0, 0)' },
            ],
            {
              duration,
              easing: MOTION_EASE.outExpo,
            },
          )
          nextAnimations.push(anim)
        }
      }

      animationsRef.current = nextAnimations
    }

    prevPositionsRef.current = nextPositions

    const observer =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            if (ref.current) prevPositionsRef.current = measurePositions(ref.current)
          })
        : null
    observer?.observe(container)

    return () => {
      observer?.disconnect()
      animationsRef.current.forEach((anim) => anim.cancel())
      animationsRef.current = []
    }
  }, [duration, layoutKey, maxItems])

  return ref
}
