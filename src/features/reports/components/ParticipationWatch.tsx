import type { ReportFilters, ReportRow } from '../types'
import { cellCount, participationTotals } from '../directorReport'
import { MemberWatch } from './AttendanceWatch'
import { participationSeries } from './chartSeries'

const watchMarks = participationSeries.map(({ key, label, color }) => ({ key, label: label.toLowerCase(), color }))

const pending = (row: ReportRow) => cellCount(row, 'invitedCount') + cellCount(row, 'unsureCount')

/**
 * Participation "Cần quan tâm" of the Choir Director's reports, from `GET /api/reports/participation`: the members to
 * follow up. The period's answers are charted by `ReportHeadlines` above it.
 */
export function ParticipationWatch({ filters }: Readonly<{ filters: ReportFilters }>) {
  return (
    <MemberWatch
      kind="participation"
      filters={filters}
      title="Cần quan tâm — phản hồi tham gia"
      subtitle="chưa phản hồi, chưa chắc, báo vắng"
      marks={watchMarks}
      rank={(rows) =>
        rows
          .filter((row) => pending(row) + cellCount(row, 'declinedCount') > 0)
          .toSorted(
            (a, b) =>
              pending(b) - pending(a) ||
              cellCount(b, 'invitedCount') - cellCount(a, 'invitedCount') ||
              cellCount(b, 'declinedCount') - cellCount(a, 'declinedCount'),
          )
      }
      tail={(row) => {
        if (cellCount(row, 'invitedCount') > 0) return `${cellCount(row, 'invitedCount')} chưa phản hồi`
        if (cellCount(row, 'unsureCount') > 0) return `${cellCount(row, 'unsureCount')} chưa chắc`
        return `${cellCount(row, 'declinedCount')} báo vắng`
      }}
      empty={(rows) => {
        if (rows.length === 0) return 'Chưa có ca viên nào trong kỳ này.'
        if (participationTotals(rows).sent === 0) return 'Chưa có lời mời tham gia nào trong kỳ này.'
        return 'Mọi lời mời trong kỳ đều đã được xác nhận.'
      }}
      legend="Thanh: sẽ tham gia · chưa chắc · chưa phản hồi · báo vắng, cùng màu với biểu đồ."
      loadingLabel="Đang tải phản hồi tham gia"
      errorTitle="Không thể tải phản hồi tham gia"
    />
  )
}
