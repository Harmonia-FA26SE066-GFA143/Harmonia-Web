import { Alert, Card, Flex, Segmented, Select, Table, Tooltip, Typography, type TableColumnsType } from 'antd'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { useScoreOutline, useSong, useSongMaterials, useSongs } from '@/features/music-library'
import { useLookup, vocalSkillCategoryId } from '@/features/system-categories'
import { useDebouncedValue } from '@/shared/hooks/useDebouncedValue'
import { CardTitle, EmptyState, ErrorState, SectionSkeleton, SELECT_POPUP_PROPS, voicePartName } from '@/shared/ui'
import { colors, spacing, typography } from '@/styles/tokens'
import '../practice-motion.css'
import { useMeasureStatistics } from '../hooks/usePractice'
import { passageText, type MeasureStatistic } from '../types'

const labelStyle = { color: colors.textMuted, fontSize: typography.metadata.fontSize }

const issueLabels = { flat: 'hát thấp', sharp: 'hát cao', rushing: 'nhanh', dragging: 'chậm' } as const

/** From this share of the members on, a measure is worth rehearsing with the whole voice part. The Web's choice. */
const weakRate = 50

const percent = (rate: number) => `${Math.round(rate)}%`

/** One hue from pale to dark, always with the share in words on hover and in the table. */
const steps = [
  { key: 'none', text: 'Không ai lệch', holds: (rate: number) => rate === 0 },
  { key: 'few', text: 'Dưới 25%', holds: (rate: number) => rate < 25 },
  { key: 'some', text: '25–49%', holds: (rate: number) => rate < weakRate },
  { key: 'half', text: '50–74%', holds: (rate: number) => rate < 75 },
  { key: 'most', text: 'Từ 75%', holds: () => true },
] as const

const stepOf = (rate: number) => (steps.find(({ holds }) => holds(rate)) ?? steps[0]).key

const issuesText = (issues: MeasureStatistic['issues']) =>
  (Object.keys(issueLabels) as (keyof typeof issueLabels)[])
    .filter((kind) => issues[kind])
    .map((kind) => `${issueLabels[kind]} ${issues[kind]}`)
    .join(', ')

interface WeakPassage {
  fromMeasure: number
  toMeasure: number
  /** The worst measure of the passage. */
  rate: number
}

/** Neighbouring weak measures read as one passage, the worst first: that is what a rehearsal takes up. */
function weakPassages(measures: MeasureStatistic[]): WeakPassage[] {
  const passages: WeakPassage[] = []
  for (const { measure, errorRate } of measures.toSorted((a, b) => a.measure - b.measure)) {
    if (errorRate < weakRate) continue
    const last = passages.at(-1)
    if (last && last.toMeasure === measure - 1) {
      last.toMeasure = measure
      last.rate = Math.max(last.rate, errorRate)
    } else passages.push({ fromMeasure: measure, toMeasure: measure, rate: errorRate })
  }
  return passages.toSorted((a, b) => b.rate - a.rate || a.fromMeasure - b.fromMeasure)
}

function MeasureMap({ measures, measureCount, minimum }: Readonly<{ measures: MeasureStatistic[]; measureCount: number; minimum: number }>) {
  const byMeasure = new Map(measures.map((item) => [item.measure, item]))
  const count = Math.max(measureCount, ...measures.map(({ measure }) => measure))
  return (
    <>
      <ul className="hm-measure-legend" aria-label="Chú giải: phần ca viên hát lệch">
        {steps.map(({ key, text }) => (
          <li key={key}>
            <span className={`hm-measure is-${key}`} aria-hidden />
            {text}
          </li>
        ))}
        <li>
          <span className="hm-measure is-unknown" aria-hidden />
          Chưa đủ {minimum} ca viên
        </li>
      </ul>
      <ol className="hm-measure-map" aria-label="Bản đồ ô nhịp">
        {Array.from({ length: count }, (_, index) => index + 1).map((measure) => {
          const item = byMeasure.get(measure)
          const text = item
            ? `Ô nhịp ${measure}: ${item.affectedMemberCount}/${item.coveredMemberCount} ca viên lệch (${percent(item.errorRate)})${
                item.affectedMemberCount > 0 ? ` · ${issuesText(item.issues)}` : ''
              }`
            : `Ô nhịp ${measure}: chưa đủ ${minimum} ca viên hát`
          return (
            <Tooltip key={measure} title={text}>
              <li className={`hm-measure is-${item ? stepOf(item.errorRate) : 'unknown'}`} aria-label={text}>
                {measure}
              </li>
            </Tooltip>
          )
        })}
      </ol>
    </>
  )
}

const columns: TableColumnsType<MeasureStatistic> = [
  { key: 'measure', title: 'Ô nhịp', dataIndex: 'measure', width: 100, sorter: (a, b) => a.measure - b.measure },
  {
    key: 'rate',
    title: 'Ca viên hát lệch',
    width: 200,
    sorter: (a, b) => a.errorRate - b.errorRate,
    render: (_, item) => `${item.affectedMemberCount}/${item.coveredMemberCount} (${percent(item.errorRate)})`,
  },
  { key: 'issues', title: 'Lệch thế nào', render: (_, item) => issuesText(item.issues) || 'Không có' },
]

/**
 * Where a voice part goes wrong in a song (BE ee471be, B95), to choose what to rehearse. Counts only, never a name: the
 * newest recording of each member that the Choir Director had scored automatically, on the current MusicXML score.
 */
export function WeakPassagesTab() {
  const [params, setParams] = useSearchParams()
  const songId = params.get('songId') ?? undefined
  const [search, setSearch] = useState('')
  const [scoreId, setScoreId] = useState<string>()
  const [skillId, setSkillId] = useState<string>()
  const [view, setView] = useState<'map' | 'table'>('map')
  const songs = useSongs({ search: useDebouncedValue(search) }, { pageNumber: 1, pageSize: 50 })
  const picked = useSong(songId ?? '', Boolean(songId))
  const materials = useSongMaterials(songId ?? '')
  const skills = useLookup('skills')

  const listed = (songs.data?.items ?? []).map((song) => ({ value: song.id, label: song.title }))
  const songOptions =
    picked.data && !listed.some(({ value }) => value === songId) ? [{ value: picked.data.id, label: picked.data.title }, ...listed] : listed
  const parts = (skills.data ?? []).filter((skill) => skill.categoryId === vocalSkillCategoryId)
  const scores = (materials.data ?? []).filter((material) => material.kind === 'interactiveScore')
  const score = scores.find(({ id }) => id === scoreId) ?? scores[0]
  const outline = useScoreOutline(songId ? score : undefined)
  const statistics = useMeasureStatistics(
    songId && score && skillId ? { songId, materialId: score.id, fileRevision: score.fileRevision, skillId } : undefined,
  )
  const measures = statistics.data?.measures ?? []
  const weak = weakPassages(measures)

  const chooseSong = (value?: string) => {
    setSearch('')
    setScoreId(undefined)
    const next = new URLSearchParams(params)
    if (value) next.set('songId', value)
    else next.delete('songId')
    setParams(next, { replace: true })
  }

  return (
    <Flex vertical gap={spacing.md}>
      <Flex wrap gap={spacing.md}>
        <Flex vertical gap={4} style={{ width: 360, maxWidth: '100%' }}>
          <label htmlFor="weak-song" style={labelStyle}>Bài hát</label>
          <Select
            {...SELECT_POPUP_PROPS}
            id="weak-song"
            allowClear
            showSearch={{ filterOption: false, onSearch: setSearch }}
            placeholder="Gõ tên bài để tìm trong kho"
            value={songId}
            onChange={chooseSong}
            loading={songs.isFetching}
            options={songOptions}
          />
        </Flex>
        <Flex vertical gap={4} style={{ width: 220, maxWidth: '100%' }}>
          <label htmlFor="weak-part" style={labelStyle}>Bè</label>
          <Select
            {...SELECT_POPUP_PROPS}
            id="weak-part"
            placeholder="Chọn bè"
            value={skillId}
            onChange={setSkillId}
            loading={skills.isPending}
            options={parts.map(({ id, name }) => ({ value: id, label: voicePartName(name) }))}
          />
        </Flex>
        {scores.length > 1 && (
          <Flex vertical gap={4} style={{ width: 300, maxWidth: '100%' }}>
            <label htmlFor="weak-score" style={labelStyle}>Bản nhạc</label>
            <Select
              {...SELECT_POPUP_PROPS}
              id="weak-score"
              value={score?.id}
              onChange={setScoreId}
              options={scores.map(({ id, title }) => ({ value: id, label: title }))}
            />
          </Flex>
        )}
      </Flex>

      {skills.isError && <ErrorState title="Không thể tải danh sách bè" error={skills.error} onRetry={() => skills.refetch()} retrying={skills.isFetching} />}
      {!songId && (
        <EmptyState title="Chọn bài hát và bè" description="Bản đồ cho biết cả bè hay hát lệch ở ô nhịp nào, để chọn đoạn cần tập lại." />
      )}
      {songId && materials.isPending && <SectionSkeleton rows={3} label="Đang tải bản nhạc của bài" />}
      {songId && materials.isError && (
        <ErrorState title="Không thể tải bản nhạc của bài" error={materials.error} onRetry={() => materials.refetch()} retrying={materials.isFetching} />
      )}
      {songId && materials.data !== undefined && !score && (
        <EmptyState title="Bài hát chưa có bản nhạc MusicXML" description="Bản đồ đếm theo ô nhịp nên cần bản nhạc MusicXML. Vui lòng tải lên trong Kho bài hát." />
      )}
      {score && !skillId && <EmptyState title="Chọn một bè" description="Mỗi bè được đếm riêng." />}
      {score && skillId && statistics.isPending && <SectionSkeleton rows={5} label="Đang tải bản đồ đoạn hay sai" />}
      {statistics.isError && (
        <ErrorState title="Không thể tải bản đồ đoạn hay sai" error={statistics.error} onRetry={() => statistics.refetch()} retrying={statistics.isFetching} />
      )}
      {statistics.data !== undefined && measures.length === 0 && (
        <EmptyState
          title="Chưa đủ dữ liệu cho bè này"
          description={`Cần ít nhất ${statistics.data.minimumMemberCount} ca viên cùng bè có bản thu đã được bấm Đánh giá tự động trên bản nhạc này. Nếu đã đủ, vui lòng kiểm tra phần Gán bè của bản nhạc trong Kho bài hát.`}
        />
      )}
      {statistics.data !== undefined && measures.length > 0 && (
        <>
          <Card title={<CardTitle>Đoạn nên tập lại</CardTitle>}>
            {weak.length > 0 ? (
              <ol className="hm-weak-passages">
                {weak.slice(0, 5).map((passage) => (
                  <li key={passage.fromMeasure}>
                    <Typography.Text strong>{passageText(passage)}</Typography.Text>
                    <Typography.Text style={{ color: colors.textMuted }}>
                      {passage.fromMeasure === passage.toMeasure ? '' : 'Ô nặng nhất: '}
                      {percent(passage.rate)} ca viên hát lệch
                    </Typography.Text>
                  </li>
                ))}
              </ol>
            ) : (
              <Typography.Text>Không có ô nhịp nào từ nửa số ca viên trở lên hát lệch.</Typography.Text>
            )}
            {weak.length > 5 && <Typography.Text style={labelStyle}>Còn {weak.length - 5} đoạn khác, xem trên bản đồ.</Typography.Text>}
          </Card>
          <Card
            title={<CardTitle>{`Từng ô nhịp · ${voicePartName(statistics.data.skillName)}`}</CardTitle>}
            extra={
              <Segmented<'map' | 'table'>
                aria-label="Cách xem"
                value={view}
                onChange={setView}
                options={[
                  { value: 'map', label: 'Bản đồ' },
                  { value: 'table', label: 'Bảng' },
                ]}
              />
            }
          >
            {outline.isError && view === 'map' && (
              <Alert type="info" showIcon style={{ marginBottom: spacing.md }} title="Không đọc được số ô nhịp của bản nhạc; bản đồ dừng ở ô cuối có số liệu." />
            )}
            {view === 'map' ? (
              <MeasureMap measures={measures} measureCount={outline.data?.measureCount ?? 0} minimum={statistics.data.minimumMemberCount} />
            ) : (
              <Table<MeasureStatistic> rowKey="measure" size="small" columns={columns} dataSource={measures} pagination={{ pageSize: 20, hideOnSinglePage: true, showSizeChanger: false }} />
            )}
            <Typography.Paragraph style={{ ...labelStyle, margin: `${spacing.md}px 0 0` }}>
              Tính trên bản thu mới nhất đã đánh giá tự động của mỗi ca viên. Ô nhịp đếm từ ô đầu tiên của bản nhạc. Số liệu chỉ để tham khảo khi chọn đoạn tập.
            </Typography.Paragraph>
          </Card>
        </>
      )}
    </Flex>
  )
}
