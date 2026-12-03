import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { isMotionCapable } from './env'

export interface CountUpProps {
  value: number
  duration?: number
  prefix?: string
  suffix?: string
  className?: string
  style?: CSSProperties
}

function outExpo(t: number): number {
  return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)
}

/**
 * Animates numeric figures smoothly with outExpo easing in real browsers while rendering
 * `String(value)` immediately in jsdom so tests read exact figures synchronously.
 */
export function CountUp({
  value,
  duration = 520,
  prefix = '',
  suffix = '',
  className,
  style,
}: Readonly<CountUpProps>) {
  const capable = isMotionCapable()
  const initial = capable && Number.isFinite(value) && value > 0 ? 0 : value
  const [display, setDisplay] = useState<number>(initial)
  const displayRef = useRef<number>(initial)

  useEffect(() => {
    if (!capable || !Number.isFinite(value) || typeof requestAnimationFrame === 'undefined') {
      displayRef.current = value
      return
    }

    const from = displayRef.current
    if (from === value) return

    let rafId = 0
    const start = performance.now()
    const total = Math.max(120, duration)

    const tick = (now: number) => {
      const elapsed = now - start
      const progress = Math.min(1, elapsed / total)
      const eased = outExpo(progress)
      const current = progress >= 1 ? value : Math.round(from + (value - from) * eased)
      displayRef.current = current
      setDisplay(current)

      if (progress < 1) {
        rafId = requestAnimationFrame(tick)
      }
    }

    rafId = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(rafId)
    }
  }, [capable, duration, value])

  const shown = capable && Number.isFinite(value) ? display : value

  return (
    <span className={className} style={style}>
      {prefix}
      {String(shown)}
      {suffix}
    </span>
  )
}
