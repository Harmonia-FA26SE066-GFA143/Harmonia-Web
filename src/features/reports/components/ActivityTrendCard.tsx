import { Card, Flex, Segmented, Spin, Typography } from 'antd'
import dayjs from 'dayjs'
import { useState } from 'react'
import { CardTitle, ErrorState, SectionSkeleton } from '@/shared/ui'
import type { CSSProperties } from 'react'
import { colors, outcomeColors, spacing } from '@/styles/tokens'
import { useActivityTrend } from '../hooks/useReports'
import type { ActivityTrendPoint, ActivityTrendQuery, TrendPeriod } from '../types'
import { StackedBars, type BarSeries, type Bucket } from './StackedBars'

type View = 'attendance' | 'practice'

// Labels are the backend's column titles of the same counts (GET /api/reports/columns), as in the tables below.
const attendanceSeries: BarSeries<'presentCount' | 'lateCount' | 'excusedCount' | 'absentCount'>[] = [
  { key: 'presentCount', label: 'Có mặt', color: outcomeColors.good },
  { key: 'lateCount', label: 'Đi trễ', color: outcomeColors.late },
  { key: 'excusedCount', label: 'Vắng có phép', color: outcomeColors.excused },
  { key: 'absentCount', label: 'Vắng không phép', color: outcomeColors.missed },
]

const practiceSeries: BarSeries<'passedCount' | 'needsRevisionCount' | 'awaitingReviewCount' | 'notSubmittedCount'>[] = [
  { key: 'passedCount', label: 'Đạt yêu cầu', color: outcomeColors.good },
  { key: 'needsRevisionCount', label: 'Cần tập thêm', color: outcomeColors.late },
  { key: 'awaitingReviewCount', label: 'Chờ nhận xét', color: outcomeColors.excused },
  { key: 'notSubmittedCount', label: 'Chưa gửi', color: outcomeColors.missed },
]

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
  const series = view === 'attendance' ? attendanceSeries : practiceSeries
  const empty = points.every((point) => series.every(({ key }) => point[key] === 0))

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
            <Flex vertical gap={spacing.sm}>
              <StackedBars
                buckets={points.map((point) => bucketOf(point, query.groupBy, view))}
                values={points}
                series={series}
                compact={compact}
              />
              <Typography.Text style={{ color: colors.textMuted }}>
                {view === 'attendance'
                  ? 'Buổi tập tính vào kỳ có giờ bắt đầu; chuyên cần là có mặt và đi trễ trên tổng lượt điểm danh.'
                  : 'Bài tập tính vào kỳ có hạn gửi, theo lần gửi mới nhất của từng ca viên.'}
              </Typography.Text>
            </Flex>
          )}
        </Spin>
      )}
    </Card>
  )
}
