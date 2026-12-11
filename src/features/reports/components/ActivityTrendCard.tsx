import { Card, Segmented, Spin, Typography } from 'antd'
import dayjs from 'dayjs'
import { useState } from 'react'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { CardTitle, ErrorState, SectionSkeleton } from '@/shared/ui'
import type { CSSProperties } from 'react'
import { colors, spacing } from '@/styles/tokens'
import { useActivityTrend } from '../hooks/useReports'
import type { ActivityTrendPoint, ActivityTrendQuery, TrendPeriod } from '../types'
import { ChartTooltipBox } from './ChartTooltip'
import { attendanceSeries, axisTick, gapStroke, gridStroke, practiceSeries, type ChartSeries } from './chartSeries'

type View = 'attendance' | 'practice'

/** One column: a short label under it, the period's rate under that, and a long name for tooltips and screen readers. */
interface Bucket {
  label: string
  title: string
  note?: string
}

const percent = (rate?: number) => (rate === undefined ? undefined : `${Math.round(rate * 100)}%`)

/** Short label under a column and its long name, e.g. "T10" / "Tháng 10/2026". */
function bucketOf(point: ActivityTrendPoint, groupBy: TrendPeriod, view: View): Bucket {
  const start = dayjs(point.periodStart)
  const end = dayjs(point.periodEnd)
  const value = percent(view === 'attendance' ? point.attendanceRate : point.completionRate)
  const rate = value && `${view === 'attendance' ? 'chuyên cần' : 'hoàn thành'} ${value}`
  const names: Record<TrendPeriod, Bucket> = {
    week: { label: start.format('DD/MM'), title: `Tuần ${start.format('DD/MM')} – ${end.format('DD/MM/YYYY')}` },
    month: { label: `T${start.month() + 1}`, title: `Tháng ${start.format('MM/YYYY')}` },
    year: { label: start.format('YYYY'), title: `Năm ${start.format('YYYY')}` },
  }
  const bucket = names[groupBy]
  return rate ? { ...bucket, title: `${bucket.title} · ${rate}`, note: value } : bucket
}

/** The column's counts in words, e.g. "3 có mặt, 1 đi trễ". */
const describe = (point: ActivityTrendPoint, series: ChartSeries<keyof ActivityTrendPoint & string>[]) =>
  series.filter(({ key }) => point[key]).map(({ key, label }) => `${point[key]} ${label.toLowerCase()}`).join(', ') || 'không có dữ liệu'

/** Period label with its rate on a second line. */
function PeriodTick({ x, y, payload, buckets }: Readonly<{ x?: number; y?: number; payload?: { index: number }; buckets: Bucket[] }>) {
  const bucket = payload ? buckets[payload.index] : undefined
  if (!bucket) return null
  return (
    <text x={x} y={y} textAnchor="middle" fontSize={12} fill={colors.textMuted}>
      <tspan x={x} dy={12}>{bucket.label}</tspan>
      {bucket.note && <tspan x={x} dy={16}>{bucket.note}</tspan>}
    </text>
  )
}

/**
 * Attendance and practice completion per period, from `GET /api/reports/activity-trend` (Admin, Choir Director): one
 * column per week, month or year, stacked by result. Rehearsals count in the period they start, assignments in the
 * period they are due.
 */
export function ActivityTrendCard({
  query,
  title,
  style,
  view: lockedView,
  compact = false,
}: Readonly<{
  query: ActivityTrendQuery
  title: string
  style?: CSSProperties
  /** Locks the chart to one view and hides the toggle (Director: the page tab decides); omitted, the toggle shows. */
  view?: View
  compact?: boolean
}>) {
  const [ownView, setOwnView] = useState<View>('attendance')
  const view = lockedView ?? ownView
  const trend = useActivityTrend(query)
  const points = trend.data ?? []
  const series: ChartSeries<keyof ActivityTrendPoint & string>[] = view === 'attendance' ? attendanceSeries : practiceSeries
  const empty = points.every((point) => series.every(({ key }) => point[key] === 0))
  const buckets = points.map((point) => bucketOf(point, query.groupBy, view))

  return (
    <Card
      title={<CardTitle>{title}</CardTitle>}
      extra={
        lockedView === undefined && (
          <Segmented<View>
            aria-label="Số liệu của biểu đồ"
            value={view}
            onChange={setOwnView}
            options={[
              { value: 'attendance', label: 'Điểm danh' },
              { value: 'practice', label: 'Bài tập' },
            ]}
          />
        )
      }
      style={{ marginBottom: spacing.lg, ...style }}
      aria-busy={trend.isFetching}
    >
      {trend.isPending && <SectionSkeleton rows={4} label="Đang tải biểu đồ" />}
      {trend.isError && (
        <ErrorState headingLevel={3} title="Không thể tải biểu đồ" error={trend.error} hasData={trend.data !== undefined} onRetry={() => trend.refetch()} retrying={trend.isFetching} />
      )}
      {trend.data && (
        <Spin spinning={trend.isPlaceholderData}>
          {empty ? (
            <Typography.Text style={{ color: colors.textMuted }}>
              {view === 'attendance' ? 'Chưa có lượt điểm danh nào trong khoảng này.' : 'Chưa có bài tập nào đến hạn trong khoảng này.'}
            </Typography.Text>
          ) : (
            <figure style={{ margin: 0 }}>
              <div aria-hidden style={{ height: compact ? 220 : 260 }}>
                <ResponsiveContainer>
                  <BarChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: -16 }} barCategoryGap="24%">
                    <CartesianGrid vertical={false} stroke={gridStroke} />
                    <XAxis dataKey="periodStart" interval={0} height={buckets.some((b) => b.note) ? 40 : 24} tickLine={false} axisLine={{ stroke: gridStroke }} tick={<PeriodTick buckets={buckets} />} />
                    <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={axisTick} />
                    <Tooltip
                      cursor={{ fill: colors.softSurface }}
                      content={({ active, label }) => {
                        const index = points.findIndex((point) => point.periodStart === label)
                        if (!active || index < 0) return null
                        return (
                          <ChartTooltipBox
                            title={buckets[index].title}
                            rows={series.map(({ key, label: name, color }) => ({ label: name, value: String(points[index][key]), color }))}
                          />
                        )
                      }}
                    />
                    <Legend itemSorter={null} iconType="square" iconSize={10} wrapperStyle={{ fontSize: 13 }} formatter={(value) => <span style={{ color: colors.textPrimary }}>{value}</span>} />
                    {series.map(({ key, label, color }) => (
                      <Bar key={key} dataKey={key} name={label} stackId="counts" fill={color} stroke={gapStroke} strokeWidth={1} maxBarSize={44} />
                    ))}
                  </BarChart>
                </ResponsiveContainer>
              </div>
              {/* The chart in words for screen readers, one line per column. */}
              <ul className="hm-visually-hidden">
                {points.map((point, index) => (
                  <li key={point.periodStart}>{`${buckets[index].title}: ${describe(point, series)}`}</li>
                ))}
              </ul>
              <Typography.Text style={{ color: colors.textMuted }}>
                {view === 'attendance'
                  ? 'Buổi tập tính vào kỳ có giờ bắt đầu; chuyên cần là có mặt và đi trễ trên tổng lượt điểm danh.'
                  : 'Bài tập tính vào kỳ có hạn gửi, theo lần gửi mới nhất của từng ca viên.'}
              </Typography.Text>
            </figure>
          )}
        </Spin>
      )}
    </Card>
  )
}
