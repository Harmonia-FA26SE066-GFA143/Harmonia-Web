import { Typography } from 'antd'
import { useEffect, useRef, type ReactNode } from 'react'
import { isMotionCapable, StaffGlowDivider, StaggerGroup } from '@/shared/motion'
import { SignInImage, type AuthScene } from './SignInImage'
import '../auth-motion.css'

export interface AuthCardProps {
  title: ReactNode
  description?: ReactNode
  /** Decorative icon above the title (e.g. on result screens). */
  icon?: ReactNode
  children?: ReactNode
  /** Secondary links below the form (e.g. "Quay lại đăng nhập"). */
  footer?: ReactNode
  /** Tighter spacing for a long form (join), so its submit button stays above a 768px fold. */
  compact?: boolean
  /** Architectural parish backdrop behind the window. */
  scene?: AuthScene
}

/**
 * Frame shared by the sign-in, password and join screens (artifact AuthPages, desktop web only): the landing hero's
 * window of light, opened to hold the form, over the parish church backdrop and the giant name. It covers the blank layout's
 * padding so the scene reaches the edges; a long form lengthens the window and the page scrolls.
 */
export function AuthCard({ title, description, icon, children, footer, compact = false, scene = 'vault' }: Readonly<AuthCardProps>) {
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = containerRef.current
    if (!el || !isMotionCapable()) return

    let rafId = 0
    const update = () => {
      rafId = 0
      const target = containerRef.current
      if (!target) return
      target.style.setProperty('--auth-scroll-y', `${Math.min(target.scrollTop, 320).toFixed(1)}px`)
    }

    const onScroll = () => {
      if (rafId !== 0) return
      rafId = requestAnimationFrame(update)
    }

    update()
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      el.removeEventListener('scroll', onScroll)
      if (rafId !== 0) cancelAnimationFrame(rafId)
      el.style.removeProperty('--auth-scroll-y')
    }
  }, [])

  return (
    <div ref={containerRef} className={compact ? 'hm-auth hm-auth--compact' : 'hm-auth'}>
      <SignInImage scene={scene} />
      <section className="hm-auth__window">
        <div className="hm-auth__body">
          <StaggerGroup as="div" className="hm-auth__body-stagger" staggerMs={45} delayMs={50}>
            {icon && (
              <span aria-hidden className="hm-auth__icon">
                {icon}
              </span>
            )}
            {!compact && !icon && <StaffGlowDivider tone="gold" className="hm-auth__divider" />}
            <Typography.Title level={1} className="hm-auth__title">
              {title}
            </Typography.Title>
            {description && <Typography.Paragraph className="hm-auth__lead">{description}</Typography.Paragraph>}
            {children && <div className="hm-auth__content">{children}</div>}
            {footer && <div className="hm-auth__foot">{footer}</div>}
          </StaggerGroup>
        </div>
      </section>
    </div>
  )
}
