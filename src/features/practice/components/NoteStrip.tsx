import { Tooltip } from 'antd'
import { memo, useEffect, useMemo, useRef } from 'react'
import type { ScoreNote, ScoreOutline } from '@/features/music-library'
import '../practice-motion.css'
import type { MeasureStatistic } from '../types'
import { measureText, stepOf, type WeakPassage } from '../weakPassages'

/** Rounding in the file must not draw a sliver of a note in the next measure. */
const tolerance = 0.01

interface Bar {
  /** Shares of the measure and of the part's range, 0–1; `top` 0 is the highest note. */
  left: number
  width: number
  top: number
}

function barsOf(notes: ScoreNote[], measures: ScoreOutline['measures']): Bar[][] {
  const pitches = notes.map(({ pitch }) => pitch)
  const highest = Math.max(...pitches)
  const range = highest - Math.min(...pitches)
  return measures.map(({ start, end }) =>
    notes
      .filter((note) => note.start < end - tolerance && note.start + note.duration > start + tolerance)
      .map((note) => {
        // A tied note sounds on over the bar line: each measure draws its own share.
        const from = Math.max(note.start, start)
        const to = Math.min(note.start + note.duration, end)
        return { left: (from - start) / (end - start), width: (to - from) / (end - start), top: range ? (highest - note.pitch) / range : 0.5 }
      }),
  )
}

interface MeasureCellProps {
  measure: number
  bars: Bar[]
  step: ReturnType<typeof stepOf>
  text: string
  weak: 'start' | 'middle' | 'end' | 'single' | undefined
  /** Share of the measure already played; undefined when nothing is being played. */
  played?: number
}

/** Memoized: while the score plays, only the measure under the playhead is drawn again on each frame. */
const MeasureCell = memo(function MeasureCell({ measure, bars, step, text, weak, played }: Readonly<MeasureCellProps>) {
  return (
    <Tooltip title={text}>
      <li className={`hm-strip__measure is-${step}${weak ? ` is-weak is-weak-${weak}` : ''}`} aria-label={text}>
        <span className="hm-strip__head" aria-hidden>
          {measure}
          {(weak === 'start' || weak === 'single') && <strong>Nên tập lại</strong>}
        </span>
        <span className="hm-strip__stage" aria-hidden>
          {bars.map(({ left, width, top }, index) => (
            <span
              key={index}
              className={`hm-strip__note is-${step}${played !== undefined && left >= played ? ' is-ahead' : ''}`}
              style={{ left: `${left * 100}%`, width: `calc(${width * 100}% - 2px)`, top: `calc((100% - var(--hm-strip-note)) * ${top})` }}
            />
          ))}
          {played !== undefined && played > 0 && played < 1 && <span className="hm-strip__playhead" style={{ left: `${played * 100}%` }} />}
        </span>
      </li>
    </Tooltip>
  )
})

export interface NoteStripProps {
  notes: ScoreNote[]
  measures: ScoreOutline['measures']
  statistics: MeasureStatistic[]
  passages: WeakPassage[]
  minimum: number
  /** Position in the score while it plays. */
  time?: number
  /** Brought into view when a passage starts. */
  focusMeasure?: number
}

/**
 * The notes of a voice part as bars, higher for a higher pitch, like a karaoke screen. The backend counts by measure, so
 * every note of a measure has that measure's colour: the colour says nothing about a single note.
 */
export function NoteStrip({ notes, measures, statistics, passages, minimum, time, focusMeasure }: Readonly<NoteStripProps>) {
  const list = useRef<HTMLOListElement>(null)
  const bars = useMemo(() => barsOf(notes, measures), [notes, measures])
  const byMeasure = new Map(statistics.map((item) => [item.measure, item]))

  useEffect(() => {
    if (focusMeasure === undefined) return
    const index = measures.findIndex(({ measure }) => measure === focusMeasure)
    list.current?.children[index]?.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
  }, [focusMeasure, measures])

  const edgeOf = (measure: number): MeasureCellProps['weak'] => {
    const passage = passages.find(({ fromMeasure, toMeasure }) => fromMeasure <= measure && measure <= toMeasure)
    if (!passage) return undefined
    if (passage.fromMeasure === passage.toMeasure) return 'single'
    if (measure === passage.fromMeasure) return 'start'
    return measure === passage.toMeasure ? 'end' : 'middle'
  }

  return (
    <ol ref={list} className="hm-strip" aria-label="Bản đồ ô nhịp">
      {measures.map(({ measure, start, end }, index) => {
        const item = byMeasure.get(measure)
        return (
          <MeasureCell
            key={measure}
            measure={measure}
            bars={bars[index]}
            step={stepOf(item)}
            text={measureText(measure, item, minimum)}
            weak={edgeOf(measure)}
            played={time === undefined ? undefined : Math.min(1, Math.max(0, (time - start) / (end - start)))}
          />
        )
      })}
    </ol>
  )
}
