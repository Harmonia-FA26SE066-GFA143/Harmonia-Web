import { Card, Typography } from 'antd'
import { Cell, Pie, PieChart, Tooltip } from 'recharts'
import { CardTitle, UNKNOWN_METRIC_LABEL } from '@/shared/ui'
import { colors } from '@/styles/tokens'
import { percent } from '../directorReport'
import { ChartTooltipBox } from './ChartTooltip'
import { gapStroke, type ChartSeries } from './chartSeries'

export interface BreakdownPart extends ChartSeries {
  value: number
}

const size = 168

/**
 * A period's counts as a donut with its headline rate in the middle, and a legend that carries every count and share
 * (identity never by color alone). The legend is the readable version of the chart for assistive tech.
 */
export function BreakdownChart({
  title,
  parts,
  rate,
  rateLabel,
  footnote,
  busy,
}: Readonly<{ title: string; parts: BreakdownPart[]; rate: string; rateLabel: string; footnote: string; busy: boolean }>) {
  const total = parts.reduce((sum, part) => sum + part.value, 0)
  const data = total ? parts.filter((part) => part.value > 0) : [{ key: 'none', label: 'Chưa có dữ liệu', color: colors.border, value: 1 }]

  return (
    <Card title={<CardTitle>{title}</CardTitle>} aria-busy={busy}>
      <div className="ctb-breakdown">
        <div className="ctb-breakdown__donut">
          <div aria-hidden>
          <PieChart width={size} height={size}>
            <Pie data={data} dataKey="value" nameKey="label" innerRadius={58} outerRadius={80} startAngle={90} endAngle={-270} stroke={gapStroke} strokeWidth={2}>
              {data.map((part) => (
                <Cell key={part.key} fill={part.color} />
              ))}
            </Pie>
            {total > 0 && (
              <Tooltip
                content={({ active, payload }) =>
                  active && payload?.[0] ? (
                    <ChartTooltipBox rows={[{ label: String(payload[0].name), value: `${payload[0].value} · ${percent(Number(payload[0].value), total)}`, color: payload[0].payload.color }]} />
                  ) : null
                }
              />
            )}
          </PieChart>
          </div>
          <div className="ctb-breakdown__center">
            <b className={rate === UNKNOWN_METRIC_LABEL ? 'is-unknown' : undefined}>{rate}</b>
            <small>{rateLabel}</small>
          </div>
        </div>
        <div className="ctb-breakdown__body">
          <ul className="ctb-breakdown__legend">
            {parts.map((part) => (
              <li key={part.key}>
                <span aria-hidden className="ctb-breakdown__swatch" style={{ background: part.color }} />
                <span>{part.label}</span>
                <b>{part.value}</b>
                <small>{percent(part.value, total)}</small>
              </li>
            ))}
          </ul>
          <Typography.Text style={{ color: colors.textMuted }}>{footnote}</Typography.Text>
        </div>
      </div>
    </Card>
  )
}
