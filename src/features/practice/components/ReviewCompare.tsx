import { Button, Flex, Typography } from 'antd'
import { useRef } from 'react'
import { isMidiFile, useScoreOutline, useSongMaterials, type SongMaterial } from '@/features/music-library'
import { Icon } from '@/shared/ui'
import { clock } from '@/shared/utils/media'
import { colors, typography } from '@/styles/tokens'
import { referenceAudioUrl, useReferencePlayer } from '../hooks/useReferencePlayer'
import { formatDuration, stretchKind } from '../practiceFormat'
import { passageText, type PracticeAssignment, type ScoreIssue } from '../types'
import { RecordingWaveform, type RecordingWaveformHandle } from './RecordingWaveform'

const muted = { color: colors.textMuted, fontSize: typography.metadata.fontSize }

/** A material the backend can score against: it rendered note data (a MIDI file or a MusicXML score). */
const isReference = (material: SongMaterial) => material.kind === 'interactiveScore' || isMidiFile(material.fileName)

/** The reference as the backend picks it (PracticeAssignmentRepository.GetScoringReferenceAsync): the chosen one, else the first attached that can be. */
function pickReference(assignment: PracticeAssignment, materials: SongMaterial[]) {
  const attached = (assignment.materialIds ?? []).flatMap((id) => materials.filter((material) => material.id === id))
  return attached.find((material) => isReference(material) && (!assignment.referenceMaterialId || material.id === assignment.referenceMaterialId))
}

function ReferencePlayer({ material, assignment }: Readonly<{ material: SongMaterial; assignment: PracticeAssignment }>) {
  const isScore = material.kind === 'interactiveScore'
  // A passage is counted in the measures of the score it was chosen on; a score replaced since has other measures.
  const replaced = assignment.referenceFileRevision != null && assignment.referenceFileRevision !== material.fileRevision
  const passage = isScore && !replaced ? passageText(assignment) : undefined
  const outline = useScoreOutline(passage ? material : undefined)
  const outlineOfScore = outline.data?.revision === material.fileRevision ? outline.data : undefined
  const from = outlineOfScore?.measures.find(({ measure }) => measure === assignment.fromMeasure)
  const to = outlineOfScore?.measures.find(({ measure }) => measure === assignment.toMeasure)
  const stretch = from && to && from.start < to.end ? { measure: from.measure, start: from.start, end: to.end } : undefined
  // Without the times of the passage the whole song plays, and the label says so.
  const timesPending = Boolean(passage) && outline.isPending
  const wholeSong = !passage || (!timesPending && !stretch)
  const player = useReferencePlayer(() => referenceAudioUrl(material, isScore ? material.fileRevision : undefined))
  const playing = player.state === 'playing'
  let label = passage && !wholeSong ? ` · ${passage}` : ' · cả bài'
  if (replaced) label = ' · cả bài (bản nhạc đã được thay sau khi chọn đoạn tập)'
  else if (passage && wholeSong && !timesPending) label = ` · cả bài (không đọc được ${passage.toLowerCase()})`
  return (
    <div className="hm-recording">
      <Typography.Text style={muted}>
        Bản mẫu · {material.title}
        {label}
      </Typography.Text>
      <div className="hm-recording__row">
        <Button
          shape="circle"
          icon={<Icon name={playing ? 'pause' : 'play-solid'} />}
          loading={player.state === 'loading' || timesPending}
          onClick={() => {
            if (playing) player.pause()
            else if (player.state === 'paused') void player.resume()
            else void player.start(wholeSong ? undefined : stretch)
          }}
          aria-label={`${playing ? 'Tạm dừng' : 'Phát'} bản mẫu${passage && !wholeSong ? ` ${passage}` : ''}`}
        />
        <Typography.Text style={muted}>
          {player.time === undefined ? 'Nghe để so với bản thu' : clock(Math.max(0, player.time - (wholeSong ? 0 : (stretch?.start ?? 0))))}
        </Typography.Text>
      </div>
      <audio {...player.audioProps} />
    </div>
  )
}

/** The reference of the assignment, or why there is none to compare with. */
function ReferenceSection({ assignment, assignmentPending }: Readonly<{ assignment?: PracticeAssignment; assignmentPending: boolean }>) {
  const materials = useSongMaterials(assignment?.songId ?? '')
  const material = assignment && materials.data && pickReference(assignment, materials.data)
  if (assignmentPending) return <Typography.Text style={muted}>Đang tìm bản mẫu…</Typography.Text>
  if (!assignment) return <Typography.Text style={muted}>Không đọc được bài tập nên chưa có bản mẫu để so.</Typography.Text>
  if (!assignment.songId) return <Typography.Text style={muted}>Bài tập không gắn bài hát nên không có bản mẫu để so.</Typography.Text>
  if (materials.isPending) return <Typography.Text style={muted}>Đang tìm bản mẫu…</Typography.Text>
  if (materials.isError) return <Typography.Text style={muted}>Không tải được tư liệu của bài hát nên chưa có bản mẫu để so.</Typography.Text>
  if (!material) return <Typography.Text style={muted}>Bài tập chưa có bản MIDI hoặc MusicXML làm bản mẫu.</Typography.Text>
  return <ReferencePlayer material={material} assignment={assignment} />
}


export interface ReviewCompareProps {
  audioUrl: string
  memberName: string
  durationSeconds: number | null
  /** Stretches of the latest automatic score, in recording time; none before scoring. */
  stretches: ScoreIssue[]
  scored: boolean
  describe: (issue: ScoreIssue) => string
  assignment?: PracticeAssignment
  /** The assignments are still loading: no "no reference" yet. */
  assignmentPending: boolean
}

/**
 * The recording beside the reference. They are not drawn on one timeline: the backend does not say which second of the
 * recording matches which of the reference, so each plays on its own.
 */
export function ReviewCompare({ audioUrl, memberName, durationSeconds, stretches, scored, describe, assignment, assignmentPending }: Readonly<ReviewCompareProps>) {
  const wave = useRef<RecordingWaveformHandle>(null)
  return (
    <Flex vertical gap={12} className="hm-review-panel__audio">
      <div className="hm-recording">
        <Typography.Text style={muted}>Bản thu · {formatDuration(durationSeconds)}</Typography.Text>
        <RecordingWaveform ref={wave} url={audioUrl} title={memberName} stretches={stretches} durationSeconds={durationSeconds} />
        {stretches.length > 0 && (
          <ul className="hm-stretches" aria-label="Đoạn lệch so với bản mẫu">
            {/* Two stretches may share a start and a kind: the index keeps them apart, the list never reorders. */}
            {stretches.map((issue, index) => (
              <li key={`${index}-${issue.startSeconds}-${issue.kind}`}>
                <button type="button" className={`hm-stretch is-${stretchKind(issue)}`} onClick={() => wave.current?.playStretch(issue.startSeconds, issue.endSeconds)}>
                  <span className="hm-stretch__swatch" aria-hidden />
                  {describe(issue)}
                </button>
              </li>
            ))}
          </ul>
        )}
        {!scored && <Typography.Text style={muted}>Bấm Đánh giá tự động để tô các đoạn lệch lên bản thu.</Typography.Text>}
        {scored && stretches.length === 0 && <Typography.Text style={muted}>Không có đoạn nào lệch rõ so với bản mẫu.</Typography.Text>}
      </div>
      <ReferenceSection assignment={assignment} assignmentPending={assignmentPending} />
    </Flex>
  )
}
