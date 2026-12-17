import { Flex, Typography } from 'antd'
import { Bar, BarChart, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { CountUp } from '@/shared/motion'
import { ErrorState, SectionSkeleton } from '@/shared/ui'
import { colors, sections, spacing, typography } from '@/styles/tokens'
import { useReport } from '../hooks/useReports'
import { ChartTooltipBox } from './ChartTooltip'
import type { ReportFilters } from '../types'

const firstPage = { pageNumber: 1, pageSize: 100 }
const shownSongs = 6

/**
 * The opening of the Parish Priest's reports for the chosen month or season: the services held, in a figure and two
 * sentences (`GET /api/reports/service-history`), and the songs sung most (`GET /api/reports/song-usage`) as a bar chart.
 */
export function ServiceLede({ filters, scope }: Readonly<{ filters: ReportFilters; scope: string }>) {
  const services = useReport('serviceHistory', filters, firstPage)
  const songs = useReport('songUsage', filters, firstPage)

  if (services.isPending || songs.isPending) return <SectionSkeleton rows={3} label="Đang tải tổng quan báo cáo" />
  const failed = services.isError ? services : songs.isError ? songs : undefined
  if (failed) {
    return <ErrorState headingLevel={2} title="Không thể tải tổng quan báo cáo" error={failed.error} onRetry={() => failed.refetch()} retrying={failed.isFetching} />
  }

  if (!services.data || !songs.data) return null
  const held = services.data.items
  const average = held.length ? Math.round(held.reduce((sum, row) => sum + Number(row.cells.membersServed ?? 0), 0) / held.length) : 0
  const used = songs.data.items
    .map((row) => ({ id: row.id, title: String(row.cells.title), composer: row.cells.composer, times: Number(row.cells.timesUsed ?? 0) }))
    .filter((song) => song.times > 0)
    .toSorted((a, b) => b.times - a.times)
  const top = used.slice(0, shownSongs)
  // `GET /api/reports/song-usage` sorts by `timesUsed` descending and still lists unused library songs (`timesUsed = 0`).
  // Only when every row on the first page (100 rows) was used and more pages exist can the true count exceed `used.length`.
  const hasMoreUsedSongs = used.length > 0 && used.length === songs.data.items.length && songs.data.totalCount > songs.data.items.length

  return (
    <div className="priest-lede">
      <section className="hm-sheet-section priest-queue hm-paper" aria-label="Tổng quan phục vụ">
        <div className="priest-sheet__body" style={{ paddingTop: spacing.lg }}>
        <Typography.Text style={{ color: colors.textMuted, fontSize: typography.metadata.fontSize }}>{scope}</Typography.Text>
        <div style={{ fontFamily: typography.displayFontFamily, fontWeight: typography.displayNumeral.fontWeight, fontSize: typography.displayNumeral.fontSize, lineHeight: typography.displayNumeral.lineHeight, letterSpacing: typography.displayNumeral.letterSpacing, color: colors.textPrimary, fontVariantNumeric: 'lining-nums', marginTop: spacing.xs }}>
          <CountUp value={services.data.totalCount} />
        </div>
        <Typography.Text style={{ display: 'block', fontWeight: 500, color: colors.textPrimary }}>Thánh lễ và nghi thức đã phục vụ</Typography.Text>
        <Flex vertical gap={spacing.xs} style={{ marginTop: spacing.md, paddingTop: spacing.md, borderTop: `1px solid ${colors.border}` }}>
          <Typography.Text style={{ color: colors.textPrimary }}>
            {held.length ? (
              <>
                Trung bình <b>{average} ca viên</b> phục vụ mỗi lễ.
                {services.data.totalCount > held.length && (
                  <span style={{ color: colors.textMuted, fontSize: typography.metadata.fontSize }}>{` (tính trên ${held.length} lễ đầu trong kỳ)`}</span>
                )}
              </>
            ) : (
              'Chưa có lễ nào trong khoảng này.'
            )}
          </Typography.Text>
          <Typography.Text style={{ color: colors.textPrimary }}>
            {used.length > 0 ? (
              <>
                <b>{hasMoreUsedSongs ? `Ít nhất ${used.length}` : used.length} bài hát</b> khác nhau đã được hát.
              </>
            ) : (
              'Chưa có bài hát nào được hát trong khoảng này.'
            )}
          </Typography.Text>
        </Flex>
        </div>
      </section>
      <section className="hm-sheet-section" aria-labelledby="top-songs-heading">
        <header className="hm-sheet-section__head">
          <h2 id="top-songs-heading" className="hm-rubric">
            Bài hát được hát nhiều nhất
          </h2>
        </header>
        <div className="priest-sheet__body">
        {top.length === 0 ? (
          <Typography.Text style={{ color: colors.textMuted }}>Chưa có bài hát nào được dùng trong khoảng này.</Typography.Text>
        ) : (
          <figure style={{ margin: 0 }}>
            <div aria-hidden style={{ height: top.length * 40 + 8 }}>
              <ResponsiveContainer>
                <BarChart data={top} layout="vertical" margin={{ top: 0, right: 56, bottom: 0, left: 0 }} barCategoryGap={10}>
                  <XAxis type="number" hide domain={[0, 'dataMax']} />
                  <YAxis type="category" dataKey="title" width={220} tickLine={false} axisLine={false} tick={{ fontSize: 14, fill: colors.textPrimary }} tickFormatter={(title: string) => (title.length > 30 ? `${title.slice(0, 29)}…` : title)} />
                  <Tooltip
                    cursor={{ fill: colors.softSurface }}
                    content={({ active, payload }) => {
                      const song = active ? (payload?.[0]?.payload as (typeof top)[number] | undefined) : undefined
                      return song ? <ChartTooltipBox title={song.composer ? `${song.title} · ${song.composer}` : song.title} rows={[{ label: 'Số lần hát', value: String(song.times), color: sections.liturgy.cloth }]} /> : null
                    }}
                  />
                  <Bar dataKey="times" fill={sections.liturgy.cloth} radius={[0, 4, 4, 0]} maxBarSize={14}>
                    <LabelList dataKey="times" position="right" formatter={(value) => `${value} lần`} style={{ fontSize: 13, fill: colors.textMuted }} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <ol className="hm-visually-hidden">
              {top.map((song, index) => (
                <li key={`${song.id || song.title}-${index}`}>{`${song.title}: ${song.times} lần`}</li>
              ))}
            </ol>
          </figure>
        )}
        </div>
      </section>
    </div>
  )
}
