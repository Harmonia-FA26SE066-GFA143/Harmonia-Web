import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Card, DatePicker, Flex, Segmented, Select, Table, Typography } from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { useState } from 'react'
import { formatDateTime } from '@/lib/api/dates'
import { CardTitle, EmptyCell, ErrorState, FilterBar, PageHeader, SectionSkeleton, SELECT_POPUP_PROPS, StatusTag } from '@/shared/ui'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { colors, outcomeColors, spacing, typography } from '@/styles/tokens'
import { getAiUsage, listAiUsageLogs, type AiFeature, type AiUsageLog, type AiUsageStat } from '../api/reportsApi'
import type { TrendPeriod } from '../types'
import { ChartTooltipBox } from '../components/ChartTooltip'
import { axisTick, gapStroke, gridStroke } from '../components/chartSeries'

const pageSize = 20
const day = (value: string) => dayjs(value).format('DD/MM/YYYY')
const number = (value: number) => value.toLocaleString('vi-VN')
const usd = (value: number | null) => (value === null ? <EmptyCell text="Chưa có giá" /> : `$${value.toLocaleString('en-US', { maximumFractionDigits: 4 })}`)

const aiFeatureLabels: Record<AiFeature, string> = {
  LyricsExtraction: 'Trích lời bài hát',
  PracticeScoreComment: 'Nhận xét bản thu',
}

const periodLabels: Record<TrendPeriod, string> = { week: 'Tuần', month: 'Tháng', year: 'Năm' }
const defaultRange = (): [Dayjs, Dayjs] => [dayjs().subtract(5, 'month').startOf('month'), dayjs()]

/**
 * Admin (Pattern: Analytics): how much the AI was used and what it would cost on the paid tier (BE 50466dd, d721092;
 * `GET /api/reports/ai-usage` and `/ai-usage-logs`): totals per period, then every call. Costs are estimates in USD.
 */
export function AiUsagePage() {
  const [range, setRange] = useState<[Dayjs, Dayjs]>(defaultRange)
  const [groupBy, setGroupBy] = useState<TrendPeriod>('month')
  const [feature, setFeature] = useState<AiFeature>()
  const [page, setPage] = useState(1)
  const query = { fromDate: range[0].format('YYYY-MM-DD'), toDate: range[1].format('YYYY-MM-DD'), feature }
  const stats = useQuery({ queryKey: ['reports', 'ai-usage', query, groupBy], queryFn: () => getAiUsage({ ...query, groupBy }), placeholderData: keepPreviousData })
  const logs = useQuery({
    queryKey: ['reports', 'ai-usage-logs', query, page],
    queryFn: () => listAiUsageLogs(query, { pageNumber: page, pageSize }),
    placeholderData: keepPreviousData,
  })
  const filtered = Boolean(feature) || !range[0].isSame(defaultRange()[0], 'day') || !range[1].isSame(dayjs(), 'day')
  const muted = { color: colors.textMuted, fontSize: typography.metadata.fontSize }
  const totalCost = (stats.data ?? []).reduce((sum, row) => sum + row.estimatedCostUsd, 0)
  const totalCalls = (stats.data ?? []).reduce((sum, row) => sum + row.callCount, 0)

  return (
    <>
      <PageHeader
        title="Sử dụng AI"
        description="Số lần hệ thống gọi AI (trích lời bài hát, nhận xét bản thu) và chi phí ước tính nếu dùng gói trả phí."
        breadcrumb={[{ title: 'Quản trị hệ thống' }, { title: 'Sử dụng AI' }]}
      />
      <Flex vertical gap={spacing.lg}>
        <FilterBar
          hideResultCount
          hasActiveFilters={filtered}
          onReset={() => {
            setRange(defaultRange())
            setFeature(undefined)
            setPage(1)
          }}
        >
          <Flex vertical gap={4}>
            <label htmlFor="ai-usage-range" style={muted}>
              Khoảng ngày
            </label>
            <DatePicker.RangePicker
              {...SELECT_POPUP_PROPS}
              id="ai-usage-range"
              format="DD/MM/YYYY"
              allowClear={false}
              value={range}
              disabledDate={(date) => date.isAfter(dayjs(), 'day')}
              onChange={(value) => {
                if (value?.[0] && value[1]) {
                  setRange([value[0], value[1]])
                  setPage(1)
                }
              }}
            />
          </Flex>
          <Flex vertical gap={4} style={{ width: 220 }}>
            <label htmlFor="ai-usage-feature" style={muted}>
              Tính năng
            </label>
            <Select
              {...SELECT_POPUP_PROPS}
              id="ai-usage-feature"
              allowClear
              placeholder="Tất cả tính năng"
              value={feature}
              onChange={(value?: AiFeature) => {
                setFeature(value)
                setPage(1)
              }}
              options={(Object.keys(aiFeatureLabels) as AiFeature[]).map((value) => ({ value, label: aiFeatureLabels[value] }))}
            />
          </Flex>
        </FilterBar>

        <Card
          title={<CardTitle>Theo kỳ</CardTitle>}
          extra={
            <Segmented<TrendPeriod>
              aria-label="Gộp theo"
              size="small"
              value={groupBy}
              onChange={setGroupBy}
              options={(Object.keys(periodLabels) as TrendPeriod[]).map((value) => ({ value, label: periodLabels[value] }))}
            />
          }
          styles={{ body: { padding: stats.data?.length ? 0 : undefined } }}
        >
          {stats.isPending && <SectionSkeleton rows={4} label="Đang tải thống kê sử dụng AI" />}
          {stats.isError && (
            <ErrorState headingLevel={3} title="Không thể tải thống kê sử dụng AI" error={stats.error} hasData={stats.data !== undefined} onRetry={() => stats.refetch()} retrying={stats.isFetching} />
          )}
          {stats.data !== undefined && stats.data.length > 0 && (
            <figure style={{ margin: 0, padding: `${spacing.lg}px ${spacing.lg}px 0` }}>
              <div aria-hidden style={{ height: 220 }}>
                <ResponsiveContainer>
                  <BarChart data={stats.data.map((row) => ({ ...row, okCount: row.callCount - row.failedCount }))} margin={{ top: 8, right: 8, bottom: 0, left: -16 }} barCategoryGap="24%">
                    <CartesianGrid vertical={false} stroke={gridStroke} />
                    <XAxis dataKey="periodStart" tickLine={false} axisLine={{ stroke: gridStroke }} tick={axisTick} tickFormatter={(value: string) => dayjs(value).format(groupBy === 'year' ? 'YYYY' : groupBy === 'month' ? 'MM/YYYY' : 'DD/MM')} />
                    <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={axisTick} />
                    <Tooltip
                      cursor={{ fill: colors.softSurface }}
                      content={({ active, payload }) => {
                        const row = active ? (payload?.[0]?.payload as AiUsageStat | undefined) : undefined
                        return row ? (
                          <ChartTooltipBox
                            title={`${day(row.periodStart)} – ${day(row.periodEnd)}`}
                            rows={[
                              { label: 'Thành công', value: number(row.callCount - row.failedCount), color: outcomeColors.good },
                              { label: 'Lỗi', value: number(row.failedCount), color: outcomeColors.missed },
                            ]}
                          />
                        ) : null
                      }}
                    />
                    <Legend itemSorter={null} iconType="square" iconSize={10} wrapperStyle={{ fontSize: 13 }} formatter={(value) => <span style={{ color: colors.textPrimary }}>{value}</span>} />
                    <Bar dataKey="okCount" name="Thành công" stackId="calls" fill={outcomeColors.good} stroke={gapStroke} maxBarSize={44} />
                    <Bar dataKey="failedCount" name="Lỗi" stackId="calls" fill={outcomeColors.missed} stroke={gapStroke} maxBarSize={44} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <figcaption style={{ ...muted, paddingBottom: spacing.md }}>Số lần gọi AI theo kỳ; số liệu chi tiết ở bảng dưới.</figcaption>
            </figure>
          )}
          {stats.data !== undefined && (
            <Table<AiUsageStat>
              rowKey="periodStart"
              dataSource={stats.data}
              loading={stats.isPlaceholderData}
              pagination={false}
              scroll={{ x: 'max-content' }}
              summary={() => (
                <Table.Summary.Row>
                  <Table.Summary.Cell index={0}>
                    <Typography.Text strong>Cả khoảng</Typography.Text>
                  </Table.Summary.Cell>
                  <Table.Summary.Cell index={1} align="right">
                    <Typography.Text strong>{number(totalCalls)}</Typography.Text>
                  </Table.Summary.Cell>
                  <Table.Summary.Cell index={2} colSpan={3} />
                  <Table.Summary.Cell index={5} align="right">
                    <Typography.Text strong>{usd(totalCost)}</Typography.Text>
                  </Table.Summary.Cell>
                  <Table.Summary.Cell index={6} />
                </Table.Summary.Row>
              )}
              columns={[
                { key: 'period', title: 'Kỳ', render: (_, row) => <span style={{ whiteSpace: 'nowrap' }}>{`${day(row.periodStart)} – ${day(row.periodEnd)}`}</span> },
                { key: 'calls', title: 'Lần gọi', align: 'right', render: (_, row) => number(row.callCount) },
                { key: 'failed', title: 'Lỗi', align: 'right', render: (_, row) => (row.failedCount ? number(row.failedCount) : <EmptyCell text="0" />) },
                { key: 'in', title: 'Token vào', align: 'right', render: (_, row) => number(row.inputTokens) },
                { key: 'out', title: 'Token ra', align: 'right', render: (_, row) => number(row.outputTokens) },
                { key: 'cost', title: 'Chi phí ước tính', align: 'right', render: (_, row) => usd(row.estimatedCostUsd) },
                {
                  key: 'split',
                  title: 'Theo tính năng',
                  render: (_, row) =>
                    row.byFeature.length ? (
                      <span style={muted}>{row.byFeature.map((item) => `${aiFeatureLabels[item.feature] ?? item.feature}: ${number(item.callCount)}`).join(' · ')}</span>
                    ) : (
                      <EmptyCell text="Không gọi" />
                    ),
                },
              ]}
            />
          )}
        </Card>

        <Card title={<CardTitle>Từng lần gọi</CardTitle>} styles={{ body: { padding: logs.data?.totalCount ? 0 : undefined } }}>
          {logs.isPending && <SectionSkeleton rows={5} label="Đang tải các lần gọi AI" />}
          {logs.isError && (
            <ErrorState headingLevel={3} title="Không thể tải các lần gọi AI" error={logs.error} hasData={logs.data !== undefined} onRetry={() => logs.refetch()} retrying={logs.isFetching} />
          )}
          {logs.data !== undefined && logs.data.totalCount === 0 && <Typography.Text style={muted}>Không có lần gọi AI nào trong khoảng này.</Typography.Text>}
          {logs.data !== undefined && logs.data.totalCount > 0 && (
            <Table<AiUsageLog>
              rowKey="id"
              dataSource={logs.data.items}
              loading={logs.isPlaceholderData}
              scroll={{ x: 'max-content' }}
              pagination={{ current: page, pageSize, total: logs.data.totalCount, hideOnSinglePage: true, showSizeChanger: false, onChange: setPage }}
              columns={[
                { key: 'at', title: 'Thời điểm', render: (_, row) => <span style={{ whiteSpace: 'nowrap' }}>{formatDateTime(row.createdAt)}</span> },
                { key: 'feature', title: 'Tính năng', render: (_, row) => aiFeatureLabels[row.feature] ?? row.feature },
                { key: 'user', title: 'Người dùng', render: (_, row) => row.userFullName ?? <EmptyCell text="Hệ thống" /> },
                { key: 'model', title: 'Model', dataIndex: 'model' },
                { key: 'tokens', title: 'Token vào / ra', align: 'right', render: (_, row) => `${number(row.inputTokens)} / ${number(row.outputTokens)}` },
                { key: 'cost', title: 'Chi phí ước tính', align: 'right', render: (_, row) => usd(row.estimatedCostUsd) },
                {
                  key: 'result',
                  title: 'Kết quả',
                  render: (_, row) =>
                    row.isSuccess ? (
                      <StatusTag color="green">Thành công</StatusTag>
                    ) : (
                      <StatusTag color="red">{row.errorCode === 'AI_QUOTA_EXCEEDED' ? 'Hết lượt' : 'Lỗi'}</StatusTag>
                    ),
                },
              ]}
            />
          )}
        </Card>
      </Flex>
    </>
  )
}
