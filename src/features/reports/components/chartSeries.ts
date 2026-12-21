import { colors, outcomeColors } from '@/styles/tokens'

export interface ChartSeries<K extends string = string> {
  key: K
  label: string
  color: string
}

// Labels in the owner's words (2026-12-10); the tables use them too for these keys, over GET /api/reports/columns titles.
export const attendanceSeries: ChartSeries<'presentCount' | 'lateCount' | 'excusedCount' | 'absentCount'>[] = [
  { key: 'presentCount', label: 'Có mặt', color: outcomeColors.good },
  { key: 'lateCount', label: 'Đi trễ', color: outcomeColors.late },
  { key: 'excusedCount', label: 'Vắng có phép', color: outcomeColors.excused },
  { key: 'absentCount', label: 'Vắng không phép', color: outcomeColors.missed },
]

export const practiceSeries: ChartSeries<'passedCount' | 'needsRevisionCount' | 'awaitingReviewCount' | 'notSubmittedCount'>[] = [
  { key: 'passedCount', label: 'Đạt yêu cầu', color: outcomeColors.good },
  { key: 'needsRevisionCount', label: 'Cần tập thêm', color: outcomeColors.late },
  { key: 'awaitingReviewCount', label: 'Chờ nhận xét', color: outcomeColors.excused },
  { key: 'notSubmittedCount', label: 'Chưa gửi', color: outcomeColors.missed },
]

// Words of `ParticipationStatus` as the practice progress tab names them; keys are the report's count cells.
export const participationSeries: ChartSeries<'confirmedCount' | 'unsureCount' | 'invitedCount' | 'declinedCount'>[] = [
  { key: 'confirmedCount', label: 'Sẽ tham gia', color: outcomeColors.good },
  { key: 'unsureCount', label: 'Chưa chắc', color: outcomeColors.late },
  { key: 'invitedCount', label: 'Chưa phản hồi', color: outcomeColors.excused },
  { key: 'declinedCount', label: 'Báo vắng', color: outcomeColors.missed },
]

/** Recessive axes and grid shared by the report charts. */
export const axisTick = { fontSize: 12, fill: colors.textMuted }
export const gridStroke = colors.border
/** 2px surface gap between adjacent fills. */
export const gapStroke = colors.surface
