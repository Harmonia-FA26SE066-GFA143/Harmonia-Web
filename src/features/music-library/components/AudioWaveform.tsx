import { Button, Typography } from 'antd'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type WaveSurfer from 'wavesurfer.js'
import { LiveWaveformEq } from '@/shared/motion'
import { Icon } from '@/shared/ui'
import { clock } from '@/shared/utils/media'
import { colors } from '@/styles/tokens'

/** Flat bars shown until the file is loaded, so the row keeps its height and reads as audio. */
function IdleBars({ loading }: Readonly<{ loading: boolean }>) {
  return (
    <div aria-hidden className={`hm-waveform-idle${loading ? ' is-loading' : ''}`}>
      {Array.from({ length: 64 }, (_, index) => (
        <span
          key={index}
          className="hm-waveform-idle__bar"
          style={{
            height: 6 + Math.abs(Math.sin(index * 0.7)) * 18,
            '--hm-bar-i': index,
          } as CSSProperties}
        />
      ))}
    </div>
  )
}

/**
 * Audio player with a waveform (wavesurfer.js, loaded on first play). Nothing is downloaded until the user presses
 * play: a song can carry several 20 MB files. The URL is read once per material; the signed URL renews on refetch and
 * must not restart playback. If the file cannot be decoded, the browser's own player takes over.
 */
export function AudioWaveform({ url, title }: Readonly<{ url: string; title: string }>) {
  const container = useRef<HTMLDivElement>(null)
  const player = useRef<WaveSurfer | null>(null)
  const mounted = useRef(true)
  const latestUrl = useRef(url)
  useEffect(() => {
    latestUrl.current = url
  }, [url])
  const [state, setState] = useState<'idle' | 'loading' | 'ready' | 'failed'>('idle')
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      player.current?.destroy()
      player.current = null
    }
  }, [])

  const start = async () => {
    setState('loading')
    try {
      const { default: WaveSurferLib } = await import('wavesurfer.js')
      if (!mounted.current || !container.current) return
      const ws = WaveSurferLib.create({
        container: container.current,
        url: latestUrl.current,
        height: 40,
        waveColor: colors.controlBorder,
        progressColor: colors.primary,
        cursorWidth: 0,
        barWidth: 2,
        barGap: 2,
        barRadius: 2,
        normalize: true,
      })
      player.current = ws
      ws.on('ready', (seconds) => {
        if (!mounted.current) return
        setDuration(seconds)
        setState('ready')
        void ws.play()
      })
      ws.on('error', () => {
        // The plain <audio> fallback takes over: release this player with its media element and decoded data.
        ws.destroy()
        if (player.current === ws) player.current = null
        if (mounted.current) setState('failed')
      })
      ws.on('play', () => {
        if (mounted.current) setPlaying(true)
      })
      ws.on('pause', () => {
        if (mounted.current) setPlaying(false)
      })
      ws.on('finish', () => {
        if (mounted.current) setPlaying(false)
      })
      ws.on('timeupdate', (nextTime) => {
        if (mounted.current) setTime(nextTime)
      })
    } catch {
      if (mounted.current) setState('failed')
    }
  }

  if (state === 'failed') {
    return <audio controls src={url} aria-label={`Nghe ${title}`} style={{ width: '100%', height: 40 }} />
  }

  const toggle = () => (player.current ? void player.current.playPause() : void start())

  return (
    <div className={`hm-waveform-player is-${state}${playing ? ' is-playing' : ''}`}>
      <span className={`hm-waveform-player__play-wrap${playing ? ' is-playing' : ''}`}>
        <Button
          type="primary"
          shape="circle"
          icon={playing ? <Icon name="pause" /> : <Icon name="play-solid" />}
          loading={state === 'loading'}
          onClick={toggle}
          aria-label={`${playing ? 'Tạm dừng' : 'Phát'} ${title}`}
        />
      </span>
      <div className="hm-waveform-player__track">
        {state !== 'ready' && <IdleBars loading={state === 'loading'} />}
        {/* wavesurfer draws here; clicking the wave seeks, the button covers keyboard use. */}
        <div
          ref={container}
          aria-hidden
          className={`hm-waveform-player__canvas${state === 'ready' ? ' is-ready' : ''}`}
          style={
            state === 'idle'
              ? { display: 'none' }
              : state === 'loading'
                ? { display: 'block', position: 'absolute', inset: 0, opacity: 0, pointerEvents: 'none' }
                : { display: 'block', position: 'relative', opacity: 1 }
          }
        />
      </div>
      <div className="hm-waveform-player__meta">
        {state === 'ready' && (
          <span className={`hm-waveform-player__live${playing ? ' is-playing' : ''}`}>
            <LiveWaveformEq active={playing} bars={4} />
            <span>{playing ? 'Đang phát' : 'Sẵn sàng'}</span>
          </span>
        )}
        <Typography.Text style={{ color: colors.textMuted, fontSize: 12.5, flexShrink: 0 }}>
          {state === 'ready' ? `${clock(time)} / ${clock(duration)}` : '–:–'}
        </Typography.Text>
      </div>
    </div>
  )
}
