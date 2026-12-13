import { Button } from 'antd'
import { EmptyState, EmptyWeek, NoFilterResults } from '@/shared/ui'
import type { EventFilters } from '../types'

/**
 * An empty list under the filter bar. The list opens on "Sắp tới" by itself, so with only that range nobody filtered
 * wrongly: it says no Mass is coming and leads to every date. Any other filter keeps the shared "no results".
 */
export function NoEventResults({ filters, today, onShowAll }: Readonly<{ filters: EventFilters; today: string; onShowAll: () => void }>) {
  if (filters.status || filters.toDate || filters.fromDate !== today) return <NoFilterResults onClearFilters={onShowAll} />
  return (
    <EmptyState
      icon={<EmptyWeek />}
      title="Chưa có lễ nào sắp tới"
      description="Các lễ từ hôm nay trở đi sẽ xuất hiện tại đây."
      action={<Button onClick={onShowAll}>Xem tất cả lễ</Button>}
    />
  )
}
