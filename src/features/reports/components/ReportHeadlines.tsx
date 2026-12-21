import { ErrorState, SectionSkeleton } from '@/shared/ui'
import { cellCount, memberScope, participationTotals, percent } from '../directorReport'
import { useActivityTrend, useReport } from '../hooks/useReports'
import type { ActivityTrendPoint, ActivityTrendQuery, DirectorReportKind } from '../types'
import { BreakdownChart } from './BreakdownChart'
import { attendanceSeries, participationSeries, practiceSeries } from './chartSeries'

type Counts = Omit<ActivityTrendPoint, 'periodStart' | 'periodEnd' | 'attendanceRate' | 'completionRate'>

/** The period's points added up; the rates are recomputed from the sums. */
function total(points: ActivityTrendPoint[]): Counts {
  const keys: (keyof Counts)[] = [
    'rehearsalsRecorded', 'presentCount', 'lateCount', 'absentCount', 'excusedCount',
    'assignmentsDue', 'assignedCount', 'passedCount', 'needsRevisionCount', 'awaitingReviewCount', 'notSubmittedCount',
  ]
  return Object.fromEntries(keys.map((key) => [key, points.reduce((sum, point) => sum + point[key], 0)])) as Counts
}

/**
 * The open report's period as one breakdown chart with its headline rate. Attendance and practice add up
 * `GET /api/reports/activity-trend` over the period; participation, which that endpoint does not carry, adds up the
 * rows of `GET /api/reports/participation` (first 100 members, said when there are more).
 */
export function ReportHeadlines({ kind, query }: Readonly<{ kind: DirectorReportKind; query: ActivityTrendQuery }>) {
  const isParticipation = kind === 'participation'
  const trend = useActivityTrend(query, !isParticipation)
  const participation = useReport(
    'participation',
    { fromDate: query.fromDate, toDate: query.toDate, choirId: query.choirId },
    { pageNumber: 1, pageSize: 100 },
    isParticipation,
  )
  const source = isParticipation ? participation : trend
  if (source.isPending) return <SectionSkeleton rows={2} label="Đang tải số liệu của kỳ" />
  if (source.isError) {
    return <ErrorState headingLevel={2} title="Không thể tải số liệu của kỳ" error={source.error} onRetry={() => source.refetch()} retrying={source.isFetching} />
  }

  if (isParticipation) {
    if (!participation.data) return null
    const { items, totalCount } = participation.data
    const sum = participationTotals(items)
    return (
      <BreakdownChart
        title="Phân bố phản hồi trong kỳ"
        busy={participation.isFetching}
        parts={participationSeries.map((series) => ({ ...series, value: items.reduce((acc, row) => acc + cellCount(row, series.key), 0) }))}
        rate={percent(sum.confirmed, sum.sent)}
        rateLabel="Tỉ lệ xác nhận"
        footnote={
          // The rows are every active member, invited or not: say how many of them were asked.
          totalCount > items.length
            ? `${sum.sent} lượt mời đã gửi, ${memberScope(items.length, totalCount)}.`
            : `${sum.sent} lượt mời đã gửi cho ${items.filter((row) => participationTotals([row]).sent > 0).length}/${totalCount} ca viên.`
        }
      />
    )
  }
  if (!trend.data) return null
  const sum = total(trend.data)
  if (kind === 'rehearsalAttendance') {
    const marked = sum.presentCount + sum.lateCount + sum.absentCount + sum.excusedCount
    return (
      <BreakdownChart
        title="Phân bố điểm danh trong kỳ"
        busy={trend.isFetching}
        parts={attendanceSeries.map((series) => ({ ...series, value: sum[series.key] }))}
        rate={percent(sum.presentCount + sum.lateCount, marked)}
        rateLabel="Tỉ lệ có mặt"
        footnote={`${sum.rehearsalsRecorded} buổi tập đã ghi nhận · ${marked} lượt điểm danh. Có mặt gồm cả đi trễ.`}
      />
    )
  }
  return (
    <BreakdownChart
      title="Phân bố bài tập trong kỳ"
      busy={trend.isFetching}
      parts={practiceSeries.map((series) => ({ ...series, value: sum[series.key] }))}
      rate={percent(sum.passedCount, sum.assignedCount)}
      rateLabel="Tỉ lệ hoàn thành"
      footnote={`${sum.assignmentsDue} bài tập đến hạn · ${sum.assignedCount} lượt giao. Hoàn thành là đạt yêu cầu trên lượt giao.`}
    />
  )
}
