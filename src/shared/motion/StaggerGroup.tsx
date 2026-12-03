import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import { isMotionCapable, MOTION_EASE, MOTION_MS } from './env'

export interface StaggerGroupProps {
  children: ReactNode
  as?: 'div' | 'ul' | 'ol' | 'section'
  staggerMs?: number
  delayMs?: number
  triggerKey?: unknown
  className?: string
  style?: CSSProperties
  'aria-label'?: string
}

/**
 * WAAPI-driven staggered entrance for direct children. Never leaves elements stuck at opacity: 0
 * because animations only run in capable browsers and use backwards fill with natural resting opacity: 1.
 */
export function StaggerGroup({
  children,
  as: Tag = 'div',
  staggerMs = 38,
  delayMs = 0,
  triggerKey,
  className,
  style,
  'aria-label': ariaLabel,
}: Readonly<StaggerGroupProps>) {
  const ref = useRef<HTMLElement | null>(null)

  useLayoutEffect(() => {
    const container = ref.current
    if (!container || !isMotionCapable()) return

    const items = Array.from(container.children).filter((el): el is HTMLElement => el instanceof HTMLElement)
    const animations: Animation[] = []

    items.forEach((item, index) => {
      const itemDelay = delayMs + Math.min(index, 14) * staggerMs
      const anim = item.animate(
        [
          { opacity: 0.01, transform: 'translate3d(0, 12px, 0) scale(0.985)' },
          { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' },
        ],
        {
          duration: MOTION_MS.base,
          delay: itemDelay,
          easing: MOTION_EASE.outExpo,
          fill: 'backwards',
        },
      )
      animations.push(anim)
    })

    return () => {
      animations.forEach((anim) => anim.cancel())
    }
  }, [delayMs, staggerMs, triggerKey])

  return (
    <Tag
      ref={ref as never}
      className={className}
      style={style}
      aria-label={ariaLabel}
    >
      {children}
    </Tag>
  )
}
