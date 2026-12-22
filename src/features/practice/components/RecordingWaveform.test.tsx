import { act, cleanup as cleanupAll, fireEvent, render, screen } from '@testing-library/react'
import { createRef } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ScoreIssue } from '../types'
import { RecordingWaveform, type RecordingWaveformHandle } from './RecordingWaveform'

// A stand-in for wavesurfer (jsdom has no canvas nor audio decoding) that becomes ready when the test says so.
const fake = vi.hoisted(() => {
  const state = {
    created: [] as string[],
    handlers: {} as Record<string, (value?: number) => void>,
    media: undefined as unknown as HTMLAudioElement,
    setTime: vi.fn(),
    play: vi.fn(() => Promise.resolve()),
    pause: vi.fn(),
    regions: [] as { start: number; end: number }[],
  }
  return state
})

vi.mock('wavesurfer.js', () => ({
  default: {
    create: ({ url }: { url: string }) => {
      fake.created.push(url)
      fake.handlers = {}
      fake.media = document.createElement('audio')
      return {
        on: (event: string, handler: (value?: number) => void) => {
          fake.handlers[event] = handler
        },
        destroy: vi.fn(),
        setTime: fake.setTime,
        play: fake.play,
        pause: fake.pause,
        playPause: vi.fn(() => Promise.resolve()),
        getMediaElement: () => fake.media,
      }
    },
  },
}))
vi.mock('wavesurfer.js/dist/plugins/regions.esm.js', () => ({
  default: {
    create: () => ({
      clearRegions: () => fake.regions.splice(0),
      addRegion: ({ start, end }: { start: number; end: number }) => fake.regions.push({ start, end }),
    }),
  },
}))

const flat: ScoreIssue = { startSeconds: 12.4, endSeconds: 17.2, kind: 'Flat', amount: 0.5 }
const settle = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 0))))

beforeEach(() => {
  fake.created.splice(0)
  fake.regions.splice(0)
  fake.setTime.mockClear()
  fake.play.mockClear()
  fake.pause.mockClear()
})

afterEach(() => vi.restoreAllMocks())

describe('RecordingWaveform', () => {
  it('draws the stretches once the wave is ready, and plays one only to its end', async () => {
    const ref = createRef<RecordingWaveformHandle>()
    render(<RecordingWaveform ref={ref} url="https://files.example/a.mp3" label="bản thu của An" stretches={[flat]} durationSeconds={95} />)
    await settle()
    expect(fake.created).toEqual(['https://files.example/a.mp3'])
    act(() => fake.handlers.ready(95))
    expect(fake.regions).toEqual([{ start: 12.4, end: 17.2 }])

    act(() => ref.current?.playStretch(12.4, 17.2))
    expect(fake.setTime).toHaveBeenCalledWith(12.4)
    expect(fake.play).toHaveBeenCalledTimes(1)
    act(() => fake.handlers.timeupdate(15))
    expect(fake.pause).not.toHaveBeenCalled()
    act(() => fake.handlers.timeupdate(17.3))
    expect(fake.pause).toHaveBeenCalledTimes(1)
  })

  it('plays a stretch asked for before the wave is ready, once it is', async () => {
    const ref = createRef<RecordingWaveformHandle>()
    render(<RecordingWaveform ref={ref} url="https://files.example/a.mp3" label="bản thu của An" stretches={[flat]} durationSeconds={95} />)
    await settle()
    act(() => ref.current?.playStretch(12.4, 17.2))
    expect(fake.play).not.toHaveBeenCalled()
    act(() => fake.handlers.ready(95))
    expect(fake.setTime).toHaveBeenCalledWith(12.4)
    expect(fake.play).toHaveBeenCalledTimes(1)
  })

  it('lets the user seek past the end of a stretch without stopping there', async () => {
    const ref = createRef<RecordingWaveformHandle>()
    render(<RecordingWaveform ref={ref} url="https://files.example/a.mp3" label="bản thu của An" stretches={[flat]} durationSeconds={95} />)
    await settle()
    act(() => fake.handlers.ready(95))
    act(() => ref.current?.playStretch(12.4, 17.2))
    act(() => fake.handlers.interaction())
    act(() => fake.handlers.timeupdate(20))
    expect(fake.pause).not.toHaveBeenCalled()
  })

  it('keeps the first signed link when the submission is read again, so playback is not restarted', async () => {
    const { rerender } = render(<RecordingWaveform url="https://files.example/a.mp3?sig=1" label="bản thu của An" stretches={[]} durationSeconds={95} />)
    await settle()
    rerender(<RecordingWaveform url="https://files.example/a.mp3?sig=2" label="bản thu của An" stretches={[]} durationSeconds={95} />)
    await settle()
    expect(fake.created).toEqual(['https://files.example/a.mp3?sig=1'])
  })

  it('stops when another player of the page starts', async () => {
    render(<RecordingWaveform url="https://files.example/a.mp3" label="bản thu của An" stretches={[]} durationSeconds={95} />)
    await settle()
    act(() => fake.handlers.ready(95))
    const other = document.createElement('audio')
    document.body.append(other)
    const { claimPlayback } = await import('../practiceFormat')
    act(() => claimPlayback(other))
    expect(fake.pause).toHaveBeenCalledTimes(1)
    other.remove()
  })

  it('pauses every other audio of the page when one starts', async () => {
    const { claimPlayback } = await import('../practiceFormat')
    const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined)
    const [first, second] = [document.createElement('audio'), document.createElement('audio')]
    document.body.append(first, second)
    claimPlayback(first)
    expect(pause).toHaveBeenCalledTimes(1)
    expect(pause.mock.contexts[0]).toBe(second)
    first.remove()
    second.remove()
  })

  it('plays a long recording in the plain player without decoding it, and its stretches still play', async () => {
    const ref = createRef<RecordingWaveformHandle>()
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
    const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined)
    render(<RecordingWaveform ref={ref} url="https://files.example/long.m4a" label="bản thu của An" stretches={[flat]} durationSeconds={1800} />)
    await settle()
    expect(fake.created).toEqual([])
    const audio = screen.getByLabelText('Bản thu của An') as HTMLAudioElement
    expect(audio.src).toBe('https://files.example/long.m4a')

    act(() => ref.current?.playStretch(12.4, 17.2))
    expect(audio.currentTime).toBe(12.4)
    expect(play).toHaveBeenCalled()
    // Our own seek to the stretch keeps its end; the time passing it stops the player.
    fireEvent.seeked(audio)
    vi.spyOn(audio, 'currentTime', 'get').mockReturnValue(17.3)
    fireEvent.timeUpdate(audio)
    expect(pause).toHaveBeenCalledTimes(1)
  })

  it('plays on in the plain player when the user moves the playhead during a stretch', async () => {
    const ref = createRef<RecordingWaveformHandle>()
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
    const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined)
    render(<RecordingWaveform ref={ref} url="https://files.example/long.m4a" label="bản thu của An" stretches={[flat]} durationSeconds={1800} />)
    const audio = screen.getByLabelText('Bản thu của An') as HTMLAudioElement
    act(() => ref.current?.playStretch(12.4, 17.2))
    fireEvent.seeked(audio)
    fireEvent.seeked(audio)
    vi.spyOn(audio, 'currentTime', 'get').mockReturnValue(40)
    fireEvent.timeUpdate(audio)
    expect(pause).not.toHaveBeenCalled()
  })

  it('falls back to the plain player when the file cannot be read', async () => {
    render(<RecordingWaveform url="https://files.example/bad.m4a" label="bản thu của An" stretches={[]} durationSeconds={95} />)
    await settle()
    act(() => fake.handlers.error())
    expect(screen.getByLabelText('Bản thu của An')).toHaveAttribute('src', 'https://files.example/bad.m4a')
  })
})

describe('RecordingWaveform, second round', () => {
  const sharp: ScoreIssue = { startSeconds: 50, endSeconds: 55, kind: 'Sharp', amount: 0.4 }

  it('draws a wave up to 900 s and none above, the limit itself included in the wave', async () => {
    render(<RecordingWaveform url="https://files.example/at.mp3" label="bản thu của An" stretches={[]} durationSeconds={900} />)
    await settle()
    expect(fake.created).toEqual(['https://files.example/at.mp3'])
    cleanupAll()
    fake.created.splice(0)
    render(<RecordingWaveform url="https://files.example/over.mp3" label="bản thu của Bình" stretches={[]} durationSeconds={901} />)
    await settle()
    expect(fake.created).toEqual([])
    expect(screen.getByLabelText('Bản thu của Bình')).toBeInTheDocument()
  })

  it('draws a wave when the length is unknown', async () => {
    render(<RecordingWaveform url="https://files.example/u.mp3" label="bản thu của An" stretches={[]} durationSeconds={null} />)
    await settle()
    expect(fake.created).toEqual(['https://files.example/u.mp3'])
  })

  it('replaces the tinted stretches when the recording is scored again', async () => {
    const { rerender } = render(<RecordingWaveform url="https://files.example/a.mp3" label="bản thu của An" stretches={[flat]} durationSeconds={95} />)
    await settle()
    act(() => fake.handlers.ready(95))
    rerender(<RecordingWaveform url="https://files.example/a.mp3" label="bản thu của An" stretches={[sharp]} durationSeconds={95} />)
    expect(fake.regions).toEqual([{ start: 50, end: 55 }])
    rerender(<RecordingWaveform url="https://files.example/a.mp3" label="bản thu của An" stretches={[]} durationSeconds={95} />)
    expect(fake.regions).toEqual([])
  })

  it('plays the whole recording from the main button, with no stretch end left over', async () => {
    const ref = createRef<RecordingWaveformHandle>()
    render(<RecordingWaveform ref={ref} url="https://files.example/a.mp3" label="bản thu của An" stretches={[flat]} durationSeconds={95} />)
    await settle()
    act(() => fake.handlers.ready(95))
    act(() => ref.current?.playStretch(12.4, 17.2))
    fireEvent.click(screen.getByRole('button', { name: 'Phát bản thu của An' }))
    act(() => fake.handlers.timeupdate(30))
    expect(fake.pause).not.toHaveBeenCalled()
  })

  it('takes the later of two stretches asked for while loading', async () => {
    const ref = createRef<RecordingWaveformHandle>()
    render(<RecordingWaveform ref={ref} url="https://files.example/a.mp3" label="bản thu của An" stretches={[flat, sharp]} durationSeconds={95} />)
    await settle()
    act(() => ref.current?.playStretch(12.4, 17.2))
    act(() => ref.current?.playStretch(50, 55))
    act(() => fake.handlers.ready(95))
    expect(fake.setTime).toHaveBeenCalledTimes(1)
    expect(fake.setTime).toHaveBeenCalledWith(50)
  })

  it('shows the playing state and the time on the button and the clock', async () => {
    render(<RecordingWaveform url="https://files.example/a.mp3" label="bản thu của An" stretches={[]} durationSeconds={95} />)
    await settle()
    expect(screen.getByText('–:–')).toBeInTheDocument()
    act(() => fake.handlers.ready(95))
    act(() => fake.handlers.play())
    expect(screen.getByRole('button', { name: 'Tạm dừng bản thu của An' })).toBeInTheDocument()
    act(() => fake.handlers.timeupdate(65))
    expect(screen.getByText('1:05 / 1:35')).toBeInTheDocument()
    act(() => fake.handlers.finish())
    expect(screen.getByRole('button', { name: 'Phát bản thu của An' })).toBeInTheDocument()
  })

  it('claims the page when its own audio starts, pausing the others', async () => {
    const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined)
    const other = document.createElement('audio')
    document.body.append(other)
    render(<RecordingWaveform url="https://files.example/a.mp3" label="bản thu của An" stretches={[]} durationSeconds={95} />)
    await settle()
    act(() => fake.handlers.ready(95))
    act(() => fake.handlers.play())
    expect(pause.mock.contexts).toContain(other)
    // Its own start does not stop it.
    expect(fake.pause).not.toHaveBeenCalled()
    other.remove()
  })

  it('stops listening to the page once it is gone', async () => {
    const { unmount } = render(<RecordingWaveform url="https://files.example/a.mp3" label="bản thu của An" stretches={[]} durationSeconds={95} />)
    await settle()
    act(() => fake.handlers.ready(95))
    unmount()
    const { claimPlayback } = await import('../practiceFormat')
    claimPlayback(document.createElement('audio'))
    expect(fake.pause).not.toHaveBeenCalled()
  })

  it('says the file is missing instead of loading forever when the link is empty', async () => {
    const ref = createRef<RecordingWaveformHandle>()
    render(<RecordingWaveform ref={ref} url="" label="bản thu của An" stretches={[flat]} durationSeconds={95} />)
    await settle()
    expect(fake.created).toEqual([])
    expect(screen.getByText('Không tải được tệp bản thu. Vui lòng mở lại sau.')).toBeInTheDocument()
    expect(() => act(() => ref.current?.playStretch(12.4, 17.2))).not.toThrow()
  })

  it('ignores a wave that finishes loading after the review was closed', async () => {
    const { unmount } = render(<RecordingWaveform url="https://files.example/a.mp3" label="bản thu của An" stretches={[flat]} durationSeconds={95} />)
    await settle()
    unmount()
    expect(() => act(() => fake.handlers.ready(95))).not.toThrow()
    expect(fake.regions).toEqual([])
  })

  it('loads the reference only when it is first played, then plays and shades its passage', async () => {
    const loadUrl = vi.fn(() => Promise.resolve('https://files.example/ref.wav'))
    render(<RecordingWaveform loadUrl={loadUrl} label="bản mẫu Ô nhịp 2–3" passage={{ start: 4, end: 12 }} durationSeconds={null} />)
    await settle()
    // Nothing is fetched or drawn while nobody plays it.
    expect(loadUrl).not.toHaveBeenCalled()
    expect(fake.created).toEqual([])

    fireEvent.click(screen.getByRole('button', { name: 'Phát bản mẫu Ô nhịp 2–3' }))
    await settle()
    expect(fake.created).toEqual(['https://files.example/ref.wav'])
    act(() => fake.handlers.ready(30))
    expect(fake.regions).toEqual([{ start: 4, end: 12 }])
    expect(fake.setTime).toHaveBeenCalledWith(4)
    expect(fake.play).toHaveBeenCalledTimes(1)
    act(() => fake.handlers.timeupdate(12.1))
    expect(fake.pause).toHaveBeenCalledTimes(1)

    // Played again from its end: the passage starts over.
    fake.setTime.mockClear()
    fireEvent.click(screen.getByRole('button', { name: 'Phát bản mẫu Ô nhịp 2–3' }))
    expect(fake.setTime).toHaveBeenCalledWith(4)
    expect(loadUrl).toHaveBeenCalledTimes(1)
  })

  it('says when the reference link cannot be had, and tries again on the next play', async () => {
    const loadUrl = vi.fn().mockRejectedValueOnce(new Error('503')).mockResolvedValue('https://files.example/ref.wav')
    const onLoadError = vi.fn()
    render(<RecordingWaveform loadUrl={loadUrl} onLoadError={onLoadError} label="bản mẫu" durationSeconds={null} />)
    fireEvent.click(screen.getByRole('button', { name: 'Phát bản mẫu' }))
    await settle()
    expect(onLoadError).toHaveBeenCalledTimes(1)
    expect(fake.created).toEqual([])

    fireEvent.click(screen.getByRole('button', { name: 'Phát bản mẫu' }))
    await settle()
    expect(fake.created).toEqual(['https://files.example/ref.wav'])
    act(() => fake.handlers.ready(30))
    expect(fake.setTime).toHaveBeenCalledWith(0)
    expect(fake.play).toHaveBeenCalledTimes(1)
  })
})
