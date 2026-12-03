import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import { isMotionCapable, MOTION_EASE, MOTION_MS } from './env'

export type SwapDirection = 'up' | 'left' | 'right' | 'scale'

export interface AnimatedSwapProps {
  children: ReactNode
  swapKey: string | number
  direction?: SwapDirection
  duration?: number
  className?: string
  style?: CSSProperties
}

function initialTransform(direction: SwapDirection): string {
  switch (direction) {
    case 'left':
      return 'translate3d(-16px, 0, 0)'
    case 'right':
      return 'translate3d(16px, 0, 0)'
    case 'scale':
      return 'scale(0.975)'
    case 'up':
    default:
      return 'translate3d(0, 10px, 0)'
  }
}

/**
 * Smooth WAAPI swap entrance whenever `swapKey` changes (tab panels, view toggles, quick-look items).
 */
export function AnimatedSwap({
  children,
  swapKey,
  direction = 'up',
  duration = MOTION_MS.base,
  className,
  style,
}: Readonly<AnimatedSwapProps>) {
  const ref = useRef<HTMLDivElement | null>(null)
  const prevKeyRef = useRef<string | number>(swapKey)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return

    if (prevKeyRef.current === swapKey) return
    prevKeyRef.current = swapKey

    if (!isMotionCapable()) return

    const anim = el.animate(
      [
        { opacity: 0.01, transform: initialTransform(direction) },
        { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' },
      ],
      {
        duration,
        easing: MOTION_EASE.outExpo,
        fill: 'backwards',
      },
    )

    return () => {
      anim.cancel()
    }
  }, [direction, duration, swapKey])

  return (
    <div ref={ref} className={className} style={style}>
      {children}
    </div>
  )
}
