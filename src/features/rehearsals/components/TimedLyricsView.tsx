import { Button, Flex, Typography } from 'antd'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { timedLinePhase, useTimedLyrics, type SongMaterial } from '@/features/music-library'
import { isMotionCapable, MOTION_EASE, MOTION_MS } from '@/shared/motion'
import { spacing, typography } from '@/styles/tokens'
import type { PlaybackClock } from '../score/clock/usePlaybackClock'
import '../rehearsals-motion.css'

/**
 * Lyrics timed line by line against the audio being played (`/api/music-materials/{id}/timed-lyrics`). A different
 * source from the note-by-note lyrics inside a MusicXML score, which `useLyricSync` lights on the sheet.
 * `untimed` is what shows when this audio has no timing.
 */
export function TimedLyricsView({
  material,
  clock,
  onStale,
  untimed = null,
}: Readonly<{
  material: SongMaterial
  clock: Pick<PlaybackClock, 'getTime' | 'subscribe'>
  /** The timing belongs to a newer file than the material list knows: the list should be read again. */
  onStale?: () => void
  untimed?: ReactNode
}>) {
  const timing = useTimedLyrics(material.id, material.fileRevision)
  const stale = timing.data != null && timing.data.audioRevision !== material.fileRevision
  const lines = timing.data && !stale ? timing.data.lines : undefined
  const { getTime, subscribe } = clock
  const [phase, setPhase] = useState(0)
  const currentLineRef = useRef<HTMLParagraphElement | null>(null)
  const lastSoundingRef = useRef<string | undefined>(undefined)

  useEffect(() => {
    if (stale) onStale?.()
  }, [stale, onStale])

  useEffect(() => {
    if (!lines) return
    const update = (seconds: number) => setPhase(timedLinePhase(lines, seconds))
    update(getTime())
    return subscribe(update)
  }, [getTime, lines, subscribe])

  const index = Math.floor(phase / 2)
  const sounding = lines && phase >= 0 && phase % 2 === 1 ? lines[index] : undefined
  // Before the first line nothing is next; while a line sounds the one after it is, between lines the coming one.
  const nextIndex = sounding ? index + 1 : index
  const nextLine = lines && phase >= 0 ? lines[nextIndex] : undefined
  const soundingText = sounding?.text

  useEffect(() => {
    const el = currentLineRef.current
    if (!el || soundingText === lastSoundingRef.current) return
    lastSoundingRef.current = soundingText
    if (!soundingText || !isMotionCapable()) return
    const anim = el.animate(
      [
        { opacity: 0.35, transform: 'translate3d(0, 6px, 0)' },
        { opacity: 1, transform: 'translate3d(0, 0, 0)' },
      ],
      { duration: MOTION_MS.base, easing: MOTION_EASE.outExpo, fill: 'backwards' },
    )
    return () => anim.cancel()
  }, [soundingText])

  if (timing.isPending) return <Typography.Text type="secondary" style={{ display: 'block', marginTop: spacing.md }}>Đang tải lời theo thời gian…</Typography.Text>
  if (timing.isError) {
    return (
      <Flex align="center" gap={spacing.sm} style={{ marginTop: spacing.md }}>
        <Typography.Text type="secondary">Không tải được lời theo thời gian.</Typography.Text>
        <Button size="small" loading={timing.isFetching} onClick={() => timing.refetch()}>Thử lại</Button>
      </Flex>
    )
  }
  if (stale) return <Typography.Text type="secondary" style={{ display: 'block', marginTop: spacing.md }}>Đang cập nhật lời theo bản âm thanh mới…</Typography.Text>
  if (!lines) return untimed

  return (
    <section aria-label="Lời theo mốc thời gian của âm thanh" className="hm-timed-lyrics">
      <Typography.Text type="secondary" style={{ fontSize: typography.metadata.fontSize, color: 'inherit', opacity: 0.72 }}>
        Lời theo mốc thời gian
      </Typography.Text>
      <p
        ref={currentLineRef}
        aria-live="off"
        className={sounding ? 'hm-timed-lyrics__current is-sounding' : 'hm-timed-lyrics__current'}
        style={{ fontFamily: typography.displayFontFamily, ...typography.pageTitle }}
      >
        {sounding?.text}
      </p>
      <p className="hm-timed-lyrics__next">{nextLine?.text}</p>
    </section>
  )
}
