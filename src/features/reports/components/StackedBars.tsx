import { Flex, Tooltip, Typography } from 'antd'
import type { CSSProperties } from 'react'
import { colors, radius, spacing } from '@/styles/tokens'
import '../reports-motion.css'

/** One column: a short label under it and a long name for screen readers and tooltips. */
export interface Bucket {
  label: string
  title: string
  /** A short figure under the label, e.g. the rate of the period. */
  note?: string
}

export interface BarSeries<K extends string> {
  key: K
  label: string
  color: string
}

/**
 * Column chart of counts stacked by series, one column per bucket. Each column names its counts for screen readers;
 * the legend repeats the colors in words. `compact` (Director) is a little shorter so the band fits beside its watch card.
 */
export function StackedBars<K extends string>({
  buckets,
  values,
  series,
  compact = false,
}: Readonly<{ buckets: Bucket[]; values: Record<K, number>[]; series: BarSeries<K>[]; compact?: boolean }>) {
  const chartHeight = compact ? 136 : 160
  const totals = values.map((counts) => series.reduce((sum, { key }) => sum + counts[key], 0))
  const max = Math.max(1, ...totals)

  return (
    <Flex vertical gap={spacing.md}>
      <Flex align="flex-end" gap={spacing.xs} style={{ height: chartHeight + 76, overflowX: 'auto', overflowY: 'hidden', paddingTop: spacing.sm }}>
        {buckets.map((bucket, index) => {
          const counts = values[index]
          const total = totals[index]
          const description = total
            ? series.filter(({ key }) => counts[key]).map(({ key, label }) => `${counts[key]} ${label.toLowerCase()}`).join(', ')
            : 'không có dữ liệu'
          return (
            <Flex key={bucket.title} vertical align="center" justify="flex-end" style={{ flex: '1 0 28px', height: '100%' }}>
              <Typography.Text style={{ fontSize: 12, fontWeight: 600, color: colors.textPrimary }}>
                {total || ''}
              </Typography.Text>
              <div style={{ width: '100%', display: 'flex', justifyContent: 'center', alignItems: 'flex-end', borderBottom: `1px solid ${colors.border}` }}>
                <Tooltip title={`${bucket.title}: ${description}`} trigger={['hover', 'focus']}>
                  <div
                    role="img"
                    tabIndex={0}
                    aria-label={`${bucket.title}: ${description}`}
                    className="mg-rise hm-stacked-bar"
                    style={{
                      '--i': index,
                      width: '100%',
                      maxWidth: 44,
                      height: Math.max(total ? 4 : 2, (total / max) * chartHeight),
                      display: 'flex',
                      flexDirection: 'column-reverse',
                      borderRadius: `${radius.sm}px ${radius.sm}px 0 0`,
                      overflow: 'hidden',
                      background: total ? undefined : colors.border,
                    } as CSSProperties}
                  >
                    {series.map(({ key, color }) =>
                      counts[key] ? <div key={key} style={{ flex: counts[key], background: color }} /> : null,
                    )}
                  </div>
                </Tooltip>
              </div>
              <Typography.Text aria-hidden style={{ fontSize: 12, color: colors.textMuted, marginTop: spacing.sm, whiteSpace: 'nowrap' }}>
                {bucket.label}
              </Typography.Text>
              <Typography.Text aria-hidden style={{ fontSize: 12, color: colors.textMuted, minHeight: 18 }}>
                {bucket.note}
              </Typography.Text>
            </Flex>
          )
        })}
      </Flex>
      <Flex wrap gap={spacing.sm} component="ul" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {series.map(({ key, label, color }) => (
          <Flex component="li" key={key} align="center" gap={spacing.sm} className="hm-stacked-legend-item" style={{ fontSize: 13 }}>
            <span aria-hidden style={{ width: 10, height: 10, borderRadius: 3, background: color }} />
            {label}
          </Flex>
        ))}
      </Flex>
    </Flex>
  )
}
