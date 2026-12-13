import { Button, Flex, Tooltip } from 'antd'
import { useState } from 'react'
import type { MouseEvent } from 'react'
import { generatePath, Link, useLocation, useNavigate } from 'react-router'
import { paths } from '@/app/router/paths'
import { AnimatedSwap, LiveWaveformEq } from '@/shared/motion'
import { CREATE_ASSIGNMENT_LABEL, Icon, MATERIAL_LABELS, type IconName } from '@/shared/ui'
import { useSongMaterials } from '../hooks/useSongs'
import { songListState } from '../songFilters'
import { isPlayableAudio, songParts, type MaterialKind, type Song, type SongMaterial } from '../types'
import { LearningProgressDrawer } from './LearningProgressDrawer'
import { materialKinds, songMeta, usageText } from '../songCard'
import { ScorePage } from './SongCardGrid'

const audioKinds = new Set<MaterialKind>(['sampleAudio', 'interactiveScore'])
const kindIcons: Record<MaterialKind, IconName> = {
  sheetMusic: 'sheet-music',
  lyrics: 'lyrics',
  sampleAudio: 'audio',
  rehearsalMaterial: 'folder-open',
  interactiveScore: 'play',
}

/** What the material's link does: upload one when there is none, else listen to audio or open the rest. */
function materialAction(kind: MaterialKind, count: number) {
  if (!count) return 'Tải lên'
  return audioKinds.has(kind) ? 'Nghe' : 'Mở'
}

/**
 * The picked song beside the grid (artifact SongLibraryPage, quick look): its score page, number and part, credits,
 * the sample audio when it has one, its materials by kind, how often it was sung, and the ways on.
 */
export function SongQuickLook({ song, number }: Readonly<{ song: Song; number: number }>) {
  const part = songParts(song)
  const { search } = useLocation()
  const navigate = useNavigate()
  // Real links (open in a new tab works), followed in the app on a plain click.
  const go = (to: string, state?: unknown) => (event: MouseEvent) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey) return
    event.preventDefault()
    navigate(to, { state })
  }
  const materials = useSongMaterials(song.id)
  const [progressOf, setProgressOf] = useState<SongMaterial>()
  const [playingUrl, setPlayingUrl] = useState<string>()
  const audio = materials.data?.find((material) => material.kind === 'sampleAudio' && material.url && isPlayableAudio(material))
  const isAudioPlaying = Boolean(audio?.url && playingUrl === audio.url)
  // Learning progress is per material; the sheet music is what a singer learns first.
  const learnable = materials.data?.find((material) => material.kind === 'sheetMusic') ?? materials.data?.[0]
  const detail = generatePath(paths.director.songDetail, { songId: song.id })
  const assign = `${paths.director.practiceNew}?songId=${song.id}`
  const credits = [song.composer && `Nhạc: ${song.composer}`, song.lyricist && song.lyricist !== song.composer && `Lời: ${song.lyricist}`]

  return (
    <aside className="song-peek" aria-label="Xem nhanh bài hát">
      <AnimatedSwap swapKey={song.id} direction="up" className="song-peek__in">
        <div className="song-peek__page" aria-hidden>
          <ScorePage
            key={song.id}
            url={song.sheetMusicThumbnailUrl}
            hasScore={(song.materialCounts?.sheetMusic ?? 0) > 0 || (song.materialCounts?.interactiveScore ?? 0) > 0}
            interactive={(song.materialCounts?.interactiveScore ?? 0) > 0}
            keySignature={song.musicalKey}
            className="song-peek__sheet"
          />
        </div>
        <div className="song-peek__body">
          <span className="song-card__meta">Mục {number}{part ? ` · ${part}` : ''}</span>
          <h2 className="song-peek__title">{song.title}</h2>
          <p className="song-card__meta" style={{ margin: 0 }}>
            {[...credits, song.musicalKey, song.tempo].filter(Boolean).join(' · ') || songMeta(song)}
          </p>
          {audio?.url && (
            // The signed URL renews when the materials are fetched again; no captions exist for a sample recording.
            <div className={`song-peek__audio-box${isAudioPlaying ? ' is-playing' : ''}`}>
              <div className="song-peek__audio-head">
                <LiveWaveformEq active={isAudioPlaying} bars={5} />
                <span>{isAudioPlaying ? 'Đang phát âm thanh mẫu' : 'Âm thanh mẫu'}</span>
              </div>
              <audio
                key={audio.url}
                className="song-peek__audio"
                controls
                preload="none"
                src={audio.url}
                aria-label={`Âm thanh mẫu: ${audio.title}`}
                onPlay={() => setPlayingUrl(audio.url ?? undefined)}
                onPause={() => setPlayingUrl(undefined)}
                onEnded={() => setPlayingUrl(undefined)}
              >
                <track kind="captions" />
              </audio>
            </div>
          )}
          <ul className="song-peek__files">
            {materialKinds.map((kind) => {
              const count = song.materialCounts?.[kind] ?? 0
              return (
                <li key={kind} className={count ? undefined : 'is-miss'}>
                  <span className="song-peek__file-icon" aria-hidden>
                    <Icon name={kindIcons[kind]} />
                  </span>
                  <span className="song-peek__file-label">
                    {MATERIAL_LABELS[kind]}
                    <small>{count ? `${count} tệp` : 'Chưa có'}</small>
                  </span>
                  <Link
                    className="song-peek__file-link"
                    to={`${detail}#materials-${kind}`}
                    state={songListState(search)}
                    aria-label={`${materialAction(kind, count)} ${MATERIAL_LABELS[kind].toLowerCase()} của ${song.title}`}
                  >
                    {materialAction(kind, count)}
                    <Icon name="arrow-right" size="xs" className="song-peek__file-arrow" />
                  </Link>
                </li>
              )
            })}
          </ul>
          <span className="song-card__meta">{usageText(song)}</span>
          <Flex gap={8} wrap>
            <Button type="primary" href={detail} onClick={go(detail, songListState(search))}>
              Mở chi tiết
            </Button>
            <Button href={assign} icon={<Icon name="assignment" />} onClick={go(assign)}>
              {CREATE_ASSIGNMENT_LABEL}
            </Button>
            <Tooltip
              title={learnable ? `Xem tiến độ học của “${learnable.title}”` : 'Bài hát chưa có tài liệu để theo dõi tiến độ'}
              trigger={['hover', 'focus']}
            >
              <Button type="link" style={{ paddingInline: 0 }} disabled={!learnable} onClick={() => setProgressOf(learnable)}>
                Tiến độ học
              </Button>
            </Tooltip>
          </Flex>
        </div>
      </AnimatedSwap>
      <LearningProgressDrawer material={progressOf} onClose={() => setProgressOf(undefined)} />
    </aside>
  )
}
