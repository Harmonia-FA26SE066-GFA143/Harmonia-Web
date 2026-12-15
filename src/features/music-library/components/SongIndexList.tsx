import { Flex, Pagination, Spin } from 'antd'
import { useState, type ReactNode } from 'react'
import { generatePath, Link, useLocation } from 'react-router'
import { paths } from '@/app/router/paths'
import { StaggerGroup } from '@/shared/motion'
import { Icon, paginationTotal, StatusTag } from '@/shared/ui'
import { colors, spacing, typography } from '@/styles/tokens'
import { songListState } from '../songFilters'
import { materialKindLabels, songParts, type MaterialKind, type Song } from '../types'

export interface SongIndexListProps {
  songs: Song[]
  /** Server-side paging of GET /api/songs. */
  page: number
  pageSize: number
  total: number
  loading?: boolean
  onPageChange: (page: number) => void
  /** The song in the quick look; a click selects (as the card grid), a double click or a modified click opens it. */
  selectedId?: string
  onSelect?: (song: Song) => void
}

// Rehearsal material stays in the table's count; the index names what a singer looks for first.
const shownMaterials: { kind: MaterialKind; icon: ReactNode }[] = [
  { kind: 'sheetMusic', icon: <Icon name="sheet-music" /> },
  { kind: 'lyrics', icon: <Icon name="lyrics" /> },
  { kind: 'sampleAudio', icon: <Icon name="audio" /> },
]

/** A material in words, as the "Thiếu tài liệu" filter names it; a missing one is muted, never struck through. */
function MaterialMark({ kind, icon, available }: Readonly<{ kind: MaterialKind; icon: ReactNode; available: boolean }>) {
  const label = materialKindLabels[kind]
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: spacing.xs,
        fontSize: typography.metadata.fontSize,
        color: available ? colors.textBody : colors.textMuted,
      }}
    >
      <span aria-hidden style={{ display: 'inline-flex', color: available ? colors.primary : colors.textMuted }}>
        {icon}
      </span>
      {available ? label : `Chưa có ${label.toLowerCase()}`}
    </span>
  )
}

/** Page 1 of the sheet, to know a song by sight; a blank page mark when there is none or it fails. The title names the song. */
function SongThumbnail({ url }: Readonly<{ url?: string | null }>) {
  const [failed, setFailed] = useState(false)
  return (
    <span aria-hidden className="song-index__thumb">
      {url && !failed ? <img src={url} alt="" loading="lazy" onError={() => setFailed(true)} /> : <Icon name="sheet-music" />}
    </span>
  )
}

/**
 * The music library as the contents page of a hymnal: ruled lines, the number and title in the display serif, credits
 * under the title with the parts of the Mass the song is for, and which materials it has (SongDto counts). The title's
 * link covers the whole line. SongDto carries no season, so the index does not show one.
 */
export function SongIndexList({
  songs,
  page,
  pageSize,
  total,
  loading,
  onPageChange,
  selectedId,
  onSelect,
}: Readonly<SongIndexListProps>) {
  const { search } = useLocation()

  const listKey = `${page}-${songs.map((song) => song.id).join(',')}`

  return (
    <div role="region" aria-label="Mục lục bài hát">
      <Spin spinning={loading}>
        <StaggerGroup as="ul" className="song-index" staggerMs={28} triggerKey={listKey}>
          {songs.map((song, index) => {
            const credits = [song.composer, song.lyricist && song.lyricist !== song.composer && song.lyricist].filter(Boolean)
            const details = [
              songParts(song),
              credits.length > 0 ? credits.join(' / ') : 'Chưa ghi tác giả',
              song.musicalKey && `Giọng ${song.musicalKey}`,
              song.tempo && `Nhịp ${song.tempo}`,
              song.timesUsed !== undefined && song.timesUsed > 0 && `Đã dùng ${song.timesUsed} lần`,
            ].filter(Boolean)

            return (
              <li
                key={song.id}
                data-row-key={song.id}
                className={`song-index__row${song.id === selectedId ? ' is-selected' : ''}`}
                aria-current={song.id === selectedId || undefined}
              >
                <span aria-hidden className="song-index__number">
                  {(page - 1) * pageSize + index + 1}
                </span>
                <SongThumbnail url={song.sheetMusicThumbnailUrl} />
                <div style={{ minWidth: 0 }}>
                  <Flex align="center" gap={spacing.sm} wrap>
                    <Link
                      to={generatePath(paths.director.songDetail, { songId: song.id })}
                      state={songListState(search)}
                      className="song-index__title"
                      // Same as the card grid: a mouse click shows the quick look, a double click opens the song. The
                      // keyboard (Enter, `detail` 0) and a modified click keep the link's own behaviour.
                      onClick={(event) => {
                        if (!onSelect || event.detail === 0 || event.detail > 1 || event.metaKey || event.ctrlKey || event.shiftKey) return
                        event.preventDefault()
                        onSelect(song)
                      }}
                    >
                      {song.title}
                    </Link>
                    {song.isClassified === false && (
                      <StatusTag color="gold">
                        Chưa phân loại
                      </StatusTag>
                    )}
                  </Flex>
                  <div className="song-index__details">{details.join(' · ')}</div>
                </div>
                {song.materialCounts ? (
                  <div className="song-index__materials">
                    {shownMaterials.map(({ kind, icon }) => (
                      <MaterialMark key={kind} kind={kind} icon={icon} available={(song.materialCounts?.[kind] ?? 0) > 0} />
                    ))}
                  </div>
                ) : (
                  <span />
                )}
                <Icon name="arrow-right" className="song-index__arrow" />
              </li>
            )
          })}
        </StaggerGroup>

        <Flex justify="end" style={{ padding: spacing.md }}>
          <Pagination
            current={page}
            pageSize={pageSize}
            total={total}
            hideOnSinglePage
            showSizeChanger={false}
            showTotal={paginationTotal('bài hát')}
            onChange={onPageChange}
          />
        </Flex>
      </Spin>
    </div>
  )
}
