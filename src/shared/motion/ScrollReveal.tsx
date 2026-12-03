import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import { isMotionCapable, MOTION_EASE, MOTION_MS } from './env'

export type ScrollRevealVariant = 'rise' | 'fade-scale' | 'slide-left' | 'slide-right' | 'curtain'

export interface ScrollRevealProps {
  children: ReactNode
  as?: 'div' | 'section' | 'article' | 'header' | 'footer' | 'aside' | 'li'
  variant?: ScrollRevealVariant
  delayMs?: number
  className?: string
  style?: CSSProperties
  'aria-label'?: string
}

function getKeyframes(variant: ScrollRevealVariant): Keyframe[] {
  switch (variant) {
    case 'fade-scale':
      return [
        { opacity: 0.01, transform: 'scale(0.96)' },
        { opacity: 1, transform: 'scale(1)' },
      ]
    case 'slide-left':
      return [
        { opacity: 0.01, transform: 'translate3d(-20px, 0, 0)' },
        { opacity: 1, transform: 'translate3d(0, 0, 0)' },
      ]
    case 'slide-right':
      return [
        { opacity: 0.01, transform: 'translate3d(20px, 0, 0)' },
        { opacity: 1, transform: 'translate3d(0, 0, 0)' },
      ]
    case 'curtain':
      return [
        { opacity: 0.01, transform: 'translate3d(0, 14px, 0) scaleY(0.94)' },
        { opacity: 1, transform: 'translate3d(0, 0, 0) scaleY(1)' },
      ]
    case 'rise':
    default:
      return [
        { opacity: 0.01, transform: 'translate3d(0, 18px, 0)' },
        { opacity: 1, transform: 'translate3d(0, 0, 0)' },
      ]
  }
}

/**
 * Scroll-triggered entrance powered by IntersectionObserver + WAAPI.
 * Visible immediately in jsdom and never traps offscreen elements at `opacity: 0`.
 */
export function ScrollReveal({
  children,
  as: Tag = 'div',
  variant = 'rise',
  delayMs = 0,
  className,
  style,
  'aria-label': ariaLabel,
}: Readonly<ScrollRevealProps>) {
  const ref = useRef<HTMLElement | null>(null)
  const revealedRef = useRef(false)

  useEffect(() => {
    const el = ref.current
    if (!el || revealedRef.current || !isMotionCapable()) return

    let activeAnim: Animation | null = null
    let finished = false

    const runReveal = () => {
      if (revealedRef.current || activeAnim) return
      activeAnim = el.animate(getKeyframes(variant), {
        duration: MOTION_MS.reveal,
        delay: delayMs,
        easing: MOTION_EASE.outExpo,
        fill: 'backwards',
      })
      activeAnim.onfinish = () => {
        finished = true
        revealedRef.current = true
      }
    }

    const rect = el.getBoundingClientRect()
    const viewportHeight = window.innerHeight || 900
    if (rect.top < viewportHeight * 0.95 && rect.bottom > 0) {
      runReveal()
      return () => {
        if (!finished) activeAnim?.cancel()
      }
    }

    if (typeof IntersectionObserver === 'undefined') {
      runReveal()
      return () => {
        if (!finished) activeAnim?.cancel()
      }
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            observer.disconnect()
            runReveal()
            break
          }
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -24px 0px' },
    )

    observer.observe(el)

    return () => {
      observer.disconnect()
      if (!finished) activeAnim?.cancel()
    }
  }, [delayMs, variant])

  return (
    <Tag ref={ref as never} className={className} style={style} aria-label={ariaLabel}>
      {children}
    </Tag>
  )
}
