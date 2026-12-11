import { Button } from 'antd'
import type { ReactNode } from 'react'
import { Icon } from './icons'
import { NoResults } from './Illustrations'
import { StatePanel } from './StatePanel'

export interface NoFilterResultsProps {
  title?: ReactNode
  description?: ReactNode
  onClearFilters?: () => void
  /** Additional action, e.g. a create button, shown after "Xoá bộ lọc". */
  extra?: ReactNode
}

/** Data exists but the current search/filter matches nothing (distinct from EmptyState). */
export function NoFilterResults({
  title = 'Không tìm thấy kết quả phù hợp',
  description = 'Chưa có mục nào khớp với từ khoá hoặc điều kiện lọc đang chọn. Vui lòng đổi từ khoá hoặc xoá bộ lọc.',
  onClearFilters,
  extra,
}: Readonly<NoFilterResultsProps>) {
  const actions =
    onClearFilters || extra ? (
      <>
        {onClearFilters && (
          <Button icon={<Icon name="clear" />} onClick={onClearFilters}>
            Xoá bộ lọc
          </Button>
        )}
        {extra}
      </>
    ) : undefined

  return (
    <StatePanel role="status" icon={<NoResults />} title={title} description={description} actions={actions} />
  )
}
