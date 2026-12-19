import { App } from 'antd'
import { useEffect, useRef, useState } from 'react'
import { getInteractiveScore, getPlaybackAudioUrl, isMidiFile, type SongMaterial } from '@/features/music-library'
import { claimPlayback } from '../practiceFormat'

/** The rendered audio of a score or MIDI file. A score of another revision than `revision` is refused. */
export async function referenceAudioUrl(material: Pick<SongMaterial, 'id' | 'kind' | 'fileName'>, revision?: number) {
  if (material.kind !== 'interactiveScore' && isMidiFile(material.fileName)) return getPlaybackAudioUrl(material.id)
  const score = await getInteractiveScore(material.id)
  // The notes on screen are of one revision: the audio of another would run beside them.
  if (revision !== undefined && score.revision !== revision) throw new Error('The score was replaced')
  return score.audioUrl
}

/**
 * Plays reference audio, whole or one passage, and gives its position for a playhead. The signed link expires, so
 * `loadUrl` is called on the first play. Put `audioProps` on an `<audio>`: leaving the page then stops it.
 */
export function useReferencePlayer(loadUrl: () => Promise<string>) {
  const { message } = App.useApp()
  const audio = useRef<HTMLAudioElement>(null)
  const stopAt = useRef(Infinity)
  /** `loading` lasts until sound comes out: the file is a WAV of several megabytes. */
  const [state, setState] = useState<'idle' | 'loading' | 'playing' | 'paused'>('idle')
  /** Seconds in the score; undefined when nothing is being played. */
  const [time, setTime] = useState<number>()
  /** First measure of the passage being played; undefined for the whole score. */
  const [passage, setPassage] = useState<number>()

  const sync = () => {
    const element = audio.current
    if (!element || element.paused) return
    if (element.currentTime >= stopAt.current) element.pause()
    else setTime(element.currentTime)
  }

  useEffect(() => {
    if (state !== 'playing') return
    let frame = requestAnimationFrame(function tick() {
      sync()
      frame = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(frame)
  }, [state])

  const fail = () => {
    audio.current?.removeAttribute('src')
    setState('idle')
    setTime(undefined)
    message.error('Không thể phát bản nhạc mẫu. Vui lòng thử lại.')
  }

  const start = async (stretch?: { measure: number; start: number; end: number }) => {
    const element = audio.current
    if (!element) return
    const hasLink = element.hasAttribute('src')
    if (!hasLink && state === 'loading') return
    setPassage(stretch?.measure)
    if (!hasLink) {
      setState('loading')
      try {
        element.src = await loadUrl()
      } catch {
        return fail()
      }
      if (!audio.current) return
    }
    stopAt.current = stretch?.end ?? Infinity
    element.currentTime = stretch?.start ?? 0
    await resume()
  }

  const resume = async () => {
    const element = audio.current
    if (!element) return
    claimPlayback(element)
    try {
      await element.play()
    } catch (cause) {
      // Paused or moved before it began: nothing failed.
      if (!(cause instanceof DOMException && cause.name === 'AbortError')) fail()
    }
  }

  return {
    state,
    time,
    passage,
    start,
    resume,
    pause: () => audio.current?.pause(),
    audioProps: {
      ref: audio,
      preload: 'none',
      onPlay: () => setState('loading'),
      onWaiting: () => setState('loading'),
      onPlaying: () => setState('playing'),
      onPause: () => {
        const element = audio.current
        const over = !element || element.ended || element.currentTime >= stopAt.current
        setState(over ? 'idle' : 'paused')
        if (over) setTime(undefined)
      },
      // Frames stop in a hidden tab; this still ends a passage there.
      onTimeUpdate: sync,
    } as const,
  }
}
