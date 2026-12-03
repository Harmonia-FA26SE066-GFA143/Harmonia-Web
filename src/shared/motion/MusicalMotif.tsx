import type { CSSProperties } from 'react'

export interface StaffGlowDividerProps {
  tone?: 'gold' | 'burgundy' | 'light'
  className?: string
}

/**
 * Decorative 5-line liturgical chant staff with a central rose punctum and travelling gilt sheen.
 */
export function StaffGlowDivider({ tone = 'gold', className = '' }: Readonly<StaffGlowDividerProps>) {
  return (
    <div
      aria-hidden="true"
      className={`hm-staff-glow-divider hm-staff-glow-divider--${tone} ${className}`.trim()}
    >
      <span className="hm-staff-glow-divider__lines" />
      <span className="hm-staff-glow-divider__punctum" />
      <span className="hm-staff-glow-divider__lines" />
    </div>
  )
}

export interface LiveWaveformEqProps {
  active?: boolean
  bars?: number
  className?: string
}

/**
 * Animated liturgical equalizer bars for active audio/practice indicators.
 */
export function LiveWaveformEq({ active = true, bars = 5, className = '' }: Readonly<LiveWaveformEqProps>) {
  const count = Math.max(3, Math.min(12, bars))

  return (
    <span
      aria-hidden="true"
      className={`hm-waveform-eq ${active ? 'is-active' : 'is-idle'} ${className}`.trim()}
    >
      {Array.from({ length: count }, (_, index) => (
        <span
          key={index}
          className="hm-waveform-eq__bar"
          style={{ '--hm-eq-i': index } as CSSProperties}
        />
      ))}
    </span>
  )
}
