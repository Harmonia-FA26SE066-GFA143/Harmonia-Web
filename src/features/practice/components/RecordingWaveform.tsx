import { Button } from 'antd'
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import type WaveSurfer from 'wavesurfer.js'
import type RegionsPlugin from 'wavesurfer.js/dist/plugins/regions.esm.js'
import { Icon } from '@/shared/ui'
import { clock } from '@/shared/utils/media'
import { colors } from '@/styles/tokens'
import { claimPlayback, onOtherPlayback, stretchKind } from '../practiceFormat'
import type { ScoreIssue } from '../types'

const stretchColor = { pitch: '--hm-outcome-missed', tempo: '--hm-outcome-late', other: '--hm-outcome-excused' } as const

/**
 * Longer recordings play without a wave: drawing one decodes the whole file in the browser (an hour of audio is over
 * a gigabyte), and the backend accepts up to 3600 s (CreatePracticeSubmissionRequestValidator).
 */
const maxWaveSeconds = 900

export interface RecordingWaveformHandle {
  /** Plays one stretch of the recording and stops at its end. */
  playStretch: (start: number, end: number) => void
}

export interface RecordingWaveformProps {
  /** Read once: the review refetches the submission (a new signed link each time), which must not restart playback. */
  url: string
  title: string
  stretches: ScoreIssue[]
  /** As reported by the app that recorded it; null when unknown. */
  durationSeconds: number | null
}

/**
 * The member's recording as a waveform (wavesurfer.js, loaded when the review opens), with the stretches the automatic
 * score found tinted on it. A long recording, or a file the browser cannot read, plays in the plain player; the
 * stretches still play from the list.
 */
export const RecordingWaveform = forwardRef<RecordingWaveformHandle, RecordingWaveformProps>(function RecordingWaveform(
  { url, title, stretches, durationSeconds },
  ref,
) {
  const [firstUrl] = useState(url)
  const container = useRef<HTMLDivElement>(null)
  const plain = useRef<HTMLAudioElement>(null)
  const player = useRef<WaveSurfer | null>(null)
  const regions = useRef<RegionsPlugin | null>(null)
  const stopAt = useRef(Infinity)
  /** A stretch asked for before the wave was ready, played once it is. */
  const pending = useRef<{ start: number; end: number }>(undefined)
  /** True while the plain player moves to a stretch: that seek is ours, not the user's. */
  const seekingToStretch = useRef(false)
  const tooLong = (durationSeconds ?? 0) > maxWaveSeconds
  // The backend answers an empty link when it cannot sign one (PracticeSubmissionDto.AudioUrl defaults to "").
  const missing = !firstUrl
  const [state, setState] = useState<'loading' | 'ready' | 'plain'>(tooLong || missing ? 'plain' : 'loading')
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)

  useEffect(() => {
    if (tooLong || missing) return
    let disposed = false
    const playStretchOn = (ws: WaveSurfer, start: number, end: number) => {
      stopAt.current = end
      ws.setTime(start)
      void ws.play()
    }
    void (async () => {
      try {
        const [{ default: WaveSurferLib }, { default: Regions }] = await Promise.all([
          import('wavesurfer.js'),
          import('wavesurfer.js/dist/plugins/regions.esm.js'),
        ])
        if (disposed || !container.current) return
        const plugin = Regions.create()
        const ws = WaveSurferLib.create({
          container: container.current,
          url: firstUrl,
          height: 56,
          waveColor: colors.controlBorder,
          progressColor: colors.primary,
          cursorColor: colors.primary,
          barWidth: 2,
          barGap: 2,
          barRadius: 2,
          normalize: true,
          plugins: [plugin],
        })
        player.current = ws
        regions.current = plugin
        ws.on('ready', (seconds) => {
          if (disposed) return
          setDuration(seconds)
          setState('ready')
          const stretch = pending.current
          pending.current = undefined
          if (stretch) playStretchOn(ws, stretch.start, stretch.end)
        })
        ws.on('error', () => {
          ws.destroy()
          if (player.current === ws) player.current = null
          if (!disposed) setState('plain')
        })
        // A click on the wave is the user's own seek: no stretch ends there any more.
        ws.on('interaction', () => {
          stopAt.current = Infinity
        })
        ws.on('play', () => {
          claimPlayback(ws.getMediaElement())
          if (!disposed) setPlaying(true)
        })
        ws.on('pause', () => !disposed && setPlaying(false))
        ws.on('finish', () => !disposed && setPlaying(false))
        ws.on('timeupdate', (seconds) => {
          if (disposed) return
          setTime(seconds)
          if (seconds >= stopAt.current) {
            stopAt.current = Infinity
            ws.pause()
          }
        })
      } catch {
        if (!disposed) setState('plain')
      }
    })()
    const stopListening = onOtherPlayback(
      () => player.current?.getMediaElement(),
      () => player.current?.pause(),
    )
    return () => {
      disposed = true
      stopListening()
      player.current?.destroy()
      player.current = null
      regions.current = null
    }
  }, [firstUrl, tooLong, missing])

  // Drawn again when a new score comes in.
  useEffect(() => {
    const plugin = regions.current
    if (state !== 'ready' || !plugin) return
    plugin.clearRegions()
    for (const issue of stretches) {
      plugin.addRegion({
        start: issue.startSeconds,
        end: issue.endSeconds,
        color: `color-mix(in srgb, var(${stretchColor[stretchKind(issue)]}) 28%, transparent)`,
        drag: false,
        resize: false,
      })
    }
  }, [state, stretches])

  useImperativeHandle(ref, () => ({
    playStretch: (start, end) => {
      const audio = plain.current
      if (state === 'plain' && audio) {
        stopAt.current = end
        seekingToStretch.current = true
        audio.currentTime = start
        void audio.play()
      } else if (state === 'ready' && player.current) {
        stopAt.current = end
        player.current.setTime(start)
        void player.current.play()
      } else {
        pending.current = { start, end }
      }
    },
  }))

  if (missing) return <span style={{ color: colors.textMuted }}>Không tải được tệp bản thu. Vui lòng mở lại sau.</span>

  if (state === 'plain') {
    return (
      <audio
        ref={plain}
        controls
        src={firstUrl}
        aria-label={`Bản thu của ${title}`}
        style={{ width: '100%' }}
        onPlay={(event) => claimPlayback(event.currentTarget)}
        onSeeked={() => {
          // The user moved the playhead: play on from there.
          if (!seekingToStretch.current) stopAt.current = Infinity
          seekingToStretch.current = false
        }}
        onTimeUpdate={(event) => {
          if (event.currentTarget.currentTime >= stopAt.current) {
            stopAt.current = Infinity
            event.currentTarget.pause()
          }
        }}
      />
    )
  }

  return (
    <div className="hm-recording__row">
      <Button
        type="primary"
        shape="circle"
        icon={<Icon name={playing ? 'pause' : 'play-solid'} />}
        loading={state === 'loading'}
        onClick={() => {
          stopAt.current = Infinity
          void player.current?.playPause()
        }}
        aria-label={`${playing ? 'Tạm dừng' : 'Phát'} bản thu của ${title}`}
      />
      {/* wavesurfer draws here; clicking the wave seeks, the button and the stretch list cover the keyboard. */}
      <div ref={container} className="hm-recording__wave" aria-hidden />
      <span className="hm-recording__time">{state === 'ready' ? `${clock(time)} / ${clock(duration)}` : '–:–'}</span>
    </div>
  )
})
