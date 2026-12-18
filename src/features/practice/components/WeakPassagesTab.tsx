import { Alert, Button, Card, Flex, Segmented, Select, Table, Tooltip, Typography, type TableColumnsType } from 'antd'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { useScoreOutline, useSong, useSongMaterials, useSongs, type ScoreOutline, type SongMaterial } from '@/features/music-library'
import { useLookup, vocalSkillCategoryId } from '@/features/system-categories'
import { useDebouncedValue } from '@/shared/hooks/useDebouncedValue'
import { CardTitle, EmptyState, ErrorState, Icon, SectionSkeleton, SELECT_POPUP_PROPS, voicePartName } from '@/shared/ui'
import { colors, spacing, typography } from '@/styles/tokens'
import '../practice-motion.css'
import { useMeasureStatistics } from '../hooks/usePractice'
import { referenceAudioUrl, useReferencePlayer } from '../hooks/useReferencePlayer'
import { passageText, type MeasureStatistic, type MeasureStatistics } from '../types'
import { issuesText, measureText, percent, shareSteps, stepOf, weakPassages, type WeakPassage } from '../weakPassages'
import { NoteStrip } from './NoteStrip'

const labelStyle = { color: colors.textMuted, fontSize: typography.metadata.fontSize }

function Legend({ minimum, notes }: Readonly<{ minimum: number; notes: boolean }>) {
  const swatch = notes ? 'hm-strip__note' : 'hm-measure'
  return (
    <ul className="hm-measure-legend" aria-label="Chú giải: phần ca viên hát lệch">
      {shareSteps.map(({ key, text }) => (
        <li key={key}>
          <span className={`${swatch} is-${key}`} aria-hidden />
          {text}
        </li>
      ))}
      <li>
        <span className={`${swatch} is-unknown`} aria-hidden />
        Chưa đủ {minimum} ca viên
      </li>
    </ul>
  )
}

/** Plain squares, for a score whose notes cannot be drawn: saved before notes.json v2, or no part given to the voice part. */
function MeasureMap({ measures, measureCount, minimum }: Readonly<{ measures: MeasureStatistic[]; measureCount: number; minimum: number }>) {
  const byMeasure = new Map(measures.map((item) => [item.measure, item]))
  const count = Math.max(measureCount, ...measures.map(({ measure }) => measure))
  return (
    <ol className="hm-measure-map" aria-label="Bản đồ ô nhịp">
      {Array.from({ length: count }, (_, index) => index + 1).map((measure) => {
        const item = byMeasure.get(measure)
        const text = measureText(measure, item, minimum)
        return (
          <Tooltip key={measure} title={text}>
            <li className={`hm-measure is-${stepOf(item)}`} aria-label={text}>
              {measure}
            </li>
          </Tooltip>
        )
      })}
    </ol>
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

type View = 'map' | 'table'

interface WeakPassagesResultProps {
  score: SongMaterial
  skillId: string
  statistics: MeasureStatistics
  outline?: ScoreOutline
  outlineFailed: boolean
  view: View
  onView: (view: View) => void
}

function WeakPassagesResult({ score, skillId, statistics, outline, outlineFailed, view, onView }: Readonly<WeakPassagesResultProps>) {
  const { measures, minimumMemberCount: minimum } = statistics
  const player = useReferencePlayer(() => referenceAudioUrl(score, score.fileRevision))
  const weak = useMemo(() => weakPassages(measures), [measures])
  const notes = useMemo(() => {
    const partIds = (score.trackVoiceParts ?? []).filter((part) => part.skillId === skillId).map(({ partId }) => partId)
    // Counts and notes must be of the same file.
    return outline?.revision === score.fileRevision ? outline.notes.filter(({ partId }) => partIds.includes(partId)) : []
  }, [outline, score, skillId])
  const times = outline?.measures ?? []
  const playable = notes.length > 0

  const playPassage = ({ fromMeasure, toMeasure }: WeakPassage) => {
    const from = times.find(({ measure }) => measure === fromMeasure)
    const to = times.find(({ measure }) => measure === toMeasure)
    if (!from || !to) return
    onView('map')
    void player.start({ measure: fromMeasure, start: from.start, end: to.end })
  }

  return (
    <>
      <Card title={<CardTitle>Đoạn nên tập lại</CardTitle>}>
        {weak.length > 0 ? (
          <ol className="hm-weak-passages">
            {weak.slice(0, 5).map((passage) => {
              const playing = player.state === 'playing' && player.passage === passage.fromMeasure
              return (
                <li key={passage.fromMeasure}>
                  <Typography.Text strong>{passageText(passage)}</Typography.Text>
                  <Typography.Text style={{ color: colors.textMuted }}>
                    {passage.fromMeasure === passage.toMeasure ? '' : 'Ô nặng nhất: '}
                    {percent(passage.rate)} ca viên hát lệch
                  </Typography.Text>
                  {playable && (
                    <Button
                      type="link"
                      icon={<Icon name={playing ? 'pause-circle' : 'play'} />}
                      loading={player.state === 'loading' && player.passage === passage.fromMeasure}
                      onClick={() => (playing ? player.pause() : playPassage(passage))}
                      aria-label={`${playing ? 'Tạm dừng' : 'Nghe mẫu'} ${passageText(passage)}`}
                    >
                      {playing ? 'Tạm dừng' : 'Nghe đoạn này'}
                    </Button>
                  )}
                </li>
              )
            })}
          </ol>
        ) : (
          <Typography.Text>Không có ô nhịp nào từ nửa số ca viên trở lên hát lệch.</Typography.Text>
        )}
        {weak.length > 5 && <Typography.Text style={labelStyle}>Còn {weak.length - 5} đoạn khác, xem trên bản đồ.</Typography.Text>}
      </Card>
      <Card
        title={<CardTitle>{`Từng ô nhịp · ${voicePartName(statistics.skillName)}`}</CardTitle>}
        extra={
          <Flex gap={spacing.sm} align="center">
            {playable && (
              <Button
                icon={<Icon name={player.state === 'playing' ? 'pause-circle' : 'play'} />}
                loading={player.state === 'loading'}
                onClick={() => {
                  if (player.state === 'playing') player.pause()
                  else void (player.state === 'paused' ? player.resume() : player.start())
                }}
              >
                {player.state === 'playing' ? 'Tạm dừng' : player.state === 'paused' ? 'Nghe tiếp' : 'Nghe mẫu'}
              </Button>
            )}
            <Segmented<View>
              aria-label="Cách xem"
              value={view}
              onChange={onView}
              options={[
                { value: 'map', label: 'Bản đồ' },
                { value: 'table', label: 'Bảng' },
              ]}
            />
          </Flex>
        }
      >
        <audio {...player.audioProps} />
        {outlineFailed && view === 'map' && (
          <Alert type="info" showIcon style={{ marginBottom: spacing.md }} title="Không đọc được số ô nhịp của bản nhạc; bản đồ dừng ở ô cuối có số liệu." />
        )}
        {view === 'map' && <Legend minimum={minimum} notes={playable} />}
        {view === 'map' && playable && (
          <NoteStrip
            notes={notes}
            measures={times}
            statistics={measures}
            passages={weak}
            minimum={minimum}
            time={player.time}
            focusMeasure={player.passage}
          />
        )}
        {view === 'map' && !playable && <MeasureMap measures={measures} measureCount={outline?.measureCount ?? 0} minimum={minimum} />}
        {view === 'table' && (
          <Table<MeasureStatistic> rowKey="measure" size="small" columns={columns} dataSource={measures} pagination={{ pageSize: 20, hideOnSinglePage: true, showSizeChanger: false }} />
        )}
        <Typography.Paragraph style={{ ...labelStyle, margin: `${spacing.md}px 0 0` }}>
          {playable && view === 'map' && 'Nốt cao nằm trên, nốt thấp nằm dưới. Màu tính chung cho cả ô nhịp, không phải từng nốt. Nghe mẫu phát đủ các bè của bản nhạc. '}
          Tính trên bản thu mới nhất đã đánh giá tự động của mỗi ca viên. Ô nhịp đếm từ ô đầu tiên của bản nhạc. Số liệu chỉ để tham khảo khi chọn đoạn tập.
        </Typography.Paragraph>
      </Card>
    </>
  )
}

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
  const [view, setView] = useState<View>('map')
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
      {score && skillId && statistics.data !== undefined && measures.length > 0 && (
        <WeakPassagesResult
          key={`${score.id}-${skillId}`}
          score={score}
          skillId={skillId}
          statistics={statistics.data}
          outline={outline.data}
          outlineFailed={outline.isError}
          view={view}
          onView={setView}
        />
      )}
    </Flex>
  )
}
