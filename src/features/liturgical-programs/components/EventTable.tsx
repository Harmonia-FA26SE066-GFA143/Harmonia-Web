import { Button, Flex, Table, Typography, type TableColumnsType, type TablePaginationConfig } from 'antd'
import { ACTIONS_COLUMN_TITLE } from '@/shared/ui'
import { colors, typography } from '@/styles/tokens'
import { useEventNames } from '../hooks/useEventNames'
import { formatProgramDate, overdueText } from '../programFilters'
import type { LiturgicalEvent } from '../types'
import { EventStatusTag } from './EventStatusTag'
import { ProgramDateCell } from './ProgramDateCell'

export interface EventTableProps {
  events: LiturgicalEvent[]
  onOpen: (event: LiturgicalEvent) => void
  /** Server-side paging of GET /api/liturgical-events; omit to show all rows. */
  pagination?: TablePaginationConfig | false
  loading?: boolean
  /** Checkboxes on the rows `selectable` admits; omit for a table without selection. */
  selection?: { selectedIds: string[]; onChange: (ids: string[]) => void; selectable: (event: LiturgicalEvent) => boolean }
  /** The event shown in the preview beside the list; a row click picks it. */
  pickedId?: string
  onPick?: (event: LiturgicalEvent) => void
}

/** Liturgical events of the Priest with date, time, place and status. */
export function EventTable({ events, onOpen, pagination = false, loading, selection, pickedId, onPick }: Readonly<EventTableProps>) {
  const { name, eventName } = useEventNames()
  const columns: TableColumnsType<LiturgicalEvent> = [
    {
      key: 'when',
      title: 'Ngày giờ',
      width: 172,
      render: (_, event) => <ProgramDateCell date={event.date} label={`${formatProgramDate(event.date)} · ${event.time}`} />,
    },
    {
      key: 'name',
      title: 'Lễ',
      render: (_, event) => (
        <Flex vertical>
          <Typography.Text strong delete={event.status === 'cancelled'}>
            {eventName(event)}
          </Typography.Text>
          {name('season', event) && (
            <Typography.Text style={{ color: colors.textMuted, fontSize: typography.metadata.fontSize }}>
              {name('season', event)}
            </Typography.Text>
          )}
          {overdueText(event) && (
            <Typography.Text style={{ color: 'var(--hm-area-attention-ink)', fontSize: typography.metadata.fontSize, fontWeight: 500 }}>
              {overdueText(event)}
            </Typography.Text>
          )}
        </Flex>
      ),
    },
    { key: 'location', title: 'Nơi cử hành', width: 196, render: (_, event) => event.locationName },
    { key: 'status', title: 'Trạng thái', width: 116, render: (_, event) => <EventStatusTag status={event.status} /> },
    {
      key: 'actions',
      title: ACTIONS_COLUMN_TITLE,
      align: 'center',
      width: 88,
      render: (_, event) => (
        <Button
          onClick={(click) => {
            click.stopPropagation()
            onOpen(event)
          }}
          aria-label={`Xem chi tiết ${eventName(event)} ngày ${formatProgramDate(event.date)}`}>
          Xem
        </Button>
      ),
    },
  ]

  return (
    <Table<LiturgicalEvent>
      rowKey="id"
      className={onPick && 'hm-table-pick'}
      rowClassName={(event) => (event.id === pickedId ? 'is-picked' : '')}
      onRow={(event) => ({ onClick: () => onPick?.(event) })}
      columns={columns}
      dataSource={events}
      loading={loading}
      rowSelection={
        selection && {
          selectedRowKeys: selection.selectedIds,
          onChange: (keys) => selection.onChange(keys.map(String)),
          getCheckboxProps: (event) => ({ disabled: !selection.selectable(event), 'aria-label': `Chọn ${eventName(event)} ngày ${formatProgramDate(event.date)}` }),
        }
      }
      pagination={pagination}
      // Fits comfortably beside EventPreview at 1366px while letting long names wrap cleanly.
      scroll={{ x: 760 }}
    />
  )
}
