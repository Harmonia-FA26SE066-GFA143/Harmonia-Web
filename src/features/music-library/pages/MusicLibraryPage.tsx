import { App, Button } from 'antd'
import { useMemo, useState } from 'react'
import { flushSync } from 'react-dom'
import { generatePath, useLocation, useNavigate, useSearchParams } from 'react-router'
import { paths } from '@/app/router/paths'
import { requestFailureMessage } from '@/lib/api/errors'
import { useDebouncedValue } from '@/shared/hooks/useDebouncedValue'
import { AnimatedSwap } from '@/shared/motion'
import { CardGridSkeleton, EmptySongbook, EmptyState, ErrorState, Icon, NoFilterResults, PageHeader, SectionSkeleton } from '@/shared/ui'
import { useNextProgram } from '@/features/liturgical-programs'
import { useSongList } from '@/features/song-lists'
import { useCatalogOptions } from '@/features/system-categories'
import { NextMassSongs } from '../components/NextMassSongs'
import { SongCardGrid } from '../components/SongCardGrid'
import { SongFilterBar } from '../components/SongFilterBar'
import { SongFormDrawer } from '../components/SongFormDrawer'
import { SongIndexList } from '../components/SongIndexList'
import { SongQuickLook } from '../components/SongQuickLook'
import { ViewSwitcher } from '../components/ViewSwitcher'
import { getStoredViewMode, setStoredViewMode, type ViewMode } from '../components/viewStorage'
import { useSaveSong, useSongs } from '../hooks/useSongs'
import { duplicateTitleMessage, isDuplicateTitle } from '../songErrors'
import { emptySongFilters, hasActiveSongFilters, readSongListState, songListState, writeSongListState } from '../songFilters'
import type { Song, SongFilters, SongValues } from '../types'
import '../music-library-motion.css'

// Divisible by 2, 3 and 4: the card grid ends on a full row at every width.
const pageSize = 24

/** Choir Director: the choir's music library with FE-29 classification filters and song creation (FE-27–FE-29). */
export function MusicLibraryPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { message } = App.useApp()
  const [searchParams, setSearchParams] = useSearchParams()
  const { filters, page } = useMemo(() => readSongListState(searchParams), [searchParams])
  const search = useDebouncedValue(filters.search)
  const query = useMemo(() => ({ ...filters, search }), [filters, search])
  const songs = useSongs(query, { pageNumber: page, pageSize })
  const save = useSaveSong()
  const [adding, setAdding] = useState(false)
  const [titleError, setTitleError] = useState<string>()
  const [viewMode, setViewMode] = useState<ViewMode>(getStoredViewMode)
  const changeView = (next: ViewMode) => {
    setViewMode(next)
    setStoredViewMode(next)
  }
  const total = songs.data?.totalCount ?? 0
  const selectedId = searchParams.get('song') ?? undefined
  const items = songs.data?.items ?? []
  // The picked card, else the first one of the page.
  const selectedIndex = Math.max(0, items.findIndex((song) => song.id === selectedId))
  const selected = items[selectedIndex] as Song | undefined
  const showPeek = viewMode === 'grid' && total > 0
  const nextProgram = useNextProgram()
  const nextList = useSongList(nextProgram?.id ?? '', { enabled: Boolean(nextProgram) })
  const slotName = useCatalogOptions('liturgicalSlots').find((option) => option.value === filters.slotId)?.label
  const nextParts = new Map((nextList.data?.items ?? []).map((item) => [item.songId, item.slotName]))
  // SongDto has no Mass part: only the slot filter or the next Mass's list can name one.
  const partOf = (song: Song) => (slotName ? String(slotName) : nextParts.get(song.id))
  const filtered = hasActiveSongFilters(query)
  // `replace`: typing in the search box must not fill the history; Back leaves the list instead.
  const changeFilters = (next: SongFilters) => setSearchParams(writeSongListState(next, 1), { replace: true })
  const setPage = (next: number) => setSearchParams(writeSongListState(filters, next), { replace: true })
  const selectSong = (song: Song) => {
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current)
        next.set('song', song.id)
        return next
      },
      { replace: true },
    )
  }
  const animationKey = writeSongListState(filters, page).toString()
  const resetFilters = () => changeFilters(emptySongFilters)
  const openSong = (songId: string) =>
    navigate(generatePath(paths.director.songDetail, { songId }), { state: songListState(location.search) })
  const closeForm = () => {
    setAdding(false)
    setTitleError(undefined)
  }

  const handleAdd = (values: SongValues) => {
    if (save.isPending) return
    setTitleError(undefined)
    save.mutate(
      { values },
      {
        onSuccess: (song) => {
          message.success('Đã thêm bài hát.')
          // Closed first, synchronously: the open drawer's leave guard would otherwise stop the move to the new song.
          flushSync(closeForm)
          openSong(song.id)
        },
        onError: (error) =>
          isDuplicateTitle(error)
            ? setTitleError(duplicateTitleMessage)
            : message.error(requestFailureMessage(error, 'Không thể lưu bài hát. Vui lòng thử lại.')),
      },
    )
  }

  const addButton = (
    <Button type="primary" icon={<Icon name="add" />} onClick={() => setAdding(true)}>
      Thêm bài hát
    </Button>
  )

  return (
    <>
      <PageHeader
        title="Kho bài hát"
        description="Tìm bài hát theo mùa phụng vụ, phần lễ và chủ đề; mở bản nhạc, lời bài hát và tài liệu tập luyện."
        breadcrumb={[{ title: 'Ca trưởng' }, { title: 'Kho bài hát' }]}
        extra={
          <>
            <ViewSwitcher view={viewMode} onChange={changeView} />
            {addButton}
          </>
        }
      />
      <SongFilterBar
        libraryLayout
        value={filters}
        onChange={changeFilters}
        onReset={resetFilters}
        resultCount={songs.data?.totalCount}
        error={songs.isError}
      />
      <div className={`song-layout${showPeek ? ' has-peek' : ''}`}>
        <div className="song-layout__main">
          {nextProgram && !filtered && <NextMassSongs program={nextProgram} list={nextList.data} />}
          {/* The loading shape of the chosen view (G3-02). */}
          {songs.isPending &&
            (viewMode === 'grid' ? <CardGridSkeleton cards={6} label="Đang tải kho bài hát" /> : <SectionSkeleton rows={8} label="Đang tải kho bài hát" />)}
          {songs.isError && (
            <ErrorState title="Không thể tải kho bài hát" error={songs.error} hasData={songs.data !== undefined} onRetry={() => songs.refetch()} retrying={songs.isFetching} />
          )}
          {songs.data !== undefined && total === 0 && !filtered && (
            <EmptyState icon={<EmptySongbook />} title="Chưa có bài hát nào" description="Thêm bài hát đầu tiên để bắt đầu xây dựng kho bài hát của ca đoàn." action={addButton} />
          )}
          {songs.data !== undefined && total === 0 && filtered && <NoFilterResults onClearFilters={resetFilters} />}
          {songs.data !== undefined && total > 0 && (
            <AnimatedSwap swapKey={viewMode} direction="up">
              {viewMode === 'grid' ? (
                <SongCardGrid
                  songs={songs.data.items}
                  page={page}
                  pageSize={pageSize}
                  total={total}
                  loading={songs.isPlaceholderData}
                  selectedId={selected?.id}
                  partOf={partOf}
                  animationKey={animationKey}
                  onSelect={selectSong}
                  onOpen={(song) => openSong(song.id)}
                  onPageChange={setPage}
                />
              ) : (
                <div className="song-layout__sheet">
                  <SongIndexList songs={songs.data.items} page={page} pageSize={pageSize} total={total} loading={songs.isPlaceholderData} onPageChange={setPage} />
                </div>
              )}
            </AnimatedSwap>
          )}
        </div>
        {showPeek && selected && <SongQuickLook song={selected} number={(page - 1) * pageSize + selectedIndex + 1} part={partOf(selected)} />}
      </div>
      <SongFormDrawer
        open={adding}
        saving={save.isPending}
        titleError={titleError}
        onEdited={() => setTitleError(undefined)}
        onSubmit={handleAdd}
        onCancel={closeForm}
      />
    </>
  )
}
