import type { CSSProperties, ReactNode } from 'react'
import { CountUp } from '@/shared/motion'
import { UNKNOWN_METRIC_LABEL } from './glossary'

export interface SummaryCell {
  label: string
  /** Undefined shows `unknownLabel` ("Chưa có dữ liệu" by default per R2.6), never `0`. */
  value?: number
  /** Optional cell-level override for unavailable value copy. */
  unknownLabel?: string
  /** A count of things waiting on the viewer: above zero the cell turns ochre and offers this action. */
  waiting?: ReactNode
  /** Quiet link or action shown even when the cell is not in waiting state (e.g. jump to filtered table). */
  action?: ReactNode
  /** Optional click handler to use this cell as a quick filter. */
  onClick?: () => void
  /** Active filter state when `onClick` is provided. */
  active?: boolean
}

/**
 * Counts in one sheet split into equal columns by 1px rules: a label over a serif figure, no icons (artifact
 * SummaryStrip). A waiting cell turns `area-attention` above zero and returns to plain at zero, so the colour is never
 * the only sign: the action words say it too. Distinguishes `0` (verified count) from `undefined` (unknown:
 * `"Chưa có dữ liệu"` per R2.6).
 */
export function SummaryStrip({
  cells,
  label,
  unknownLabel = UNKNOWN_METRIC_LABEL,
  compact,
}: Readonly<{
  cells: SummaryCell[]
  label: string
  unknownLabel?: string
  /** One quiet line of label–figure pairs instead of a ruled card: a breakdown that sits under a main strip. */
  compact?: boolean
}>) {
  return (
    // The column count goes through a variable, so global.css can fold the strip to two columns and one on narrow screens.
    <dl className={compact ? 'hm-summary hm-summary--compact' : 'hm-summary'} aria-label={label} style={{ '--hm-summary-cols': cells.length } as CSSProperties}>
      {cells.map((cell) => {
        const hasValue = cell.value !== undefined && Number.isFinite(cell.value)
        const waiting = cell.waiting !== undefined && hasValue && (cell.value as number) > 0
        const figure = hasValue ? cell.value : (cell.unknownLabel ?? unknownLabel)
        const cellClass = [
          'hm-summary__cell',
          waiting && 'is-waiting',
          cell.onClick && 'is-interactive',
          cell.active && 'is-active',
        ]
          .filter(Boolean)
          .join(' ')
        return (
          <div key={cell.label} className={cellClass}>
            <dt>
              {cell.onClick ? (
                <button
                  type="button"
                  className="hm-summary__trigger"
                  aria-pressed={cell.active}
                  onClick={cell.onClick}
                >
                  {cell.label}
                </button>
              ) : (
                cell.label
              )}
            </dt>
            <dd>
              <span className={hasValue ? 'hm-summary__figure' : 'hm-summary__figure is-unknown'}>
                {hasValue ? <CountUp value={cell.value as number} /> : figure}
              </span>
              {waiting ? (
                <span className="hm-summary__action">{cell.waiting}</span>
              ) : (
                cell.action && <span className="hm-summary__action">{cell.action}</span>
              )}
            </dd>
          </div>
        )
      })}
    </dl>
  )
}
