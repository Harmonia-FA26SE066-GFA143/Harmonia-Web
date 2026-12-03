import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigation } from 'react-router'
import { isMotionCapable, MOTION_EASE, MOTION_MS } from '@/shared/motion'
import { RoseSpinner } from '@/shared/ui'

/** A page still loading after this shows the rose; a faster one never flashes it. */
const SLOW_PAGE_MS = 300

/**
 * The page content of the shell, the only part that moves when the page changes: the running head, bell and account
 * stay still. The old page dims while the next is fetched; the new page enters with layered translation, subtle
 * scale, and opacity (never trapped at opacity: 0).
 */
export function RouteStage({ children }: Readonly<{ children: ReactNode }>) {
  const { pathname } = useLocation()
  const navigation = useNavigation()
  const stage = useRef<HTMLDivElement>(null)
  const first = useRef(true)
  const [slow, setSlow] = useState(false)

  useLayoutEffect(() => {
    const opening = first.current
    first.current = false
    if (!isMotionCapable() || !stage.current) return
    const entrance = stage.current.animate(
      [
        {
          opacity: 0.01,
          transform: opening ? 'translate3d(0, 14px, 0) scale(0.992)' : 'translate3d(0, 10px, 0) scale(0.994)',
        },
        {
          opacity: 1,
          transform: 'translate3d(0, 0, 0) scale(1)',
        },
      ],
      {
        duration: opening ? MOTION_MS.reveal : MOTION_MS.base,
        easing: MOTION_EASE.outExpo,
        fill: 'backwards',
      },
    )
    // A quick second navigation starts from rest instead of stacking on the unfinished rise.
    return () => entrance.cancel()
  }, [pathname])

  // A lazily loaded page (its code chunk) may take a while on a slow network: say so only past SLOW_PAGE_MS.
  const loading = navigation.state === 'loading'
  // Only a move to another page dims the old one; a new ?tab= or filter on the same page does not.
  const leaving = loading && navigation.location?.pathname !== pathname
  useEffect(() => {
    if (!loading) return
    const timer = setTimeout(() => setSlow(true), SLOW_PAGE_MS)
    return () => {
      clearTimeout(timer)
      setSlow(false)
    }
  }, [loading])

  return (
    <div style={{ position: 'relative' }} aria-busy={slow || undefined}>
      {loading && <div className="hm-route-progress" aria-hidden="true" />}
      <div ref={stage} className={leaving ? 'hm-stage hm-route-leaving' : 'hm-stage'}>
        {children}
      </div>
      {slow && (
        <div className="hm-route-wait">
          <RoseSpinner label="Đang mở trang…" />
        </div>
      )}
    </div>
  )
}
