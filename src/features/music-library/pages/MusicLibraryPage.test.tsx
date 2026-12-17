import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as client from '@/lib/api/client'
import { ApiError } from '@/lib/api/errors'
import type { PagedList } from '@/lib/api/paging'
import { renderPage } from '@/test/renderPage'
import * as songsApi from '../api/songsApi'
import type { Song } from '../types'
import { MusicLibraryPage } from './MusicLibraryPage'

const song = (id: string, title: string, composer: string | null = null): Song => ({
  id,
  title,
  composer,
  lyricist: null,
  musicalKey: null,
  tempo: null,
  notes: null,
})

const page = (items: Song[]): PagedList<Song> => ({
  items,
  pageNumber: 1,
  pageSize: 20,
  totalCount: items.length,
  totalPages: items.length ? 1 : 0,
})

const songs = [song('s1', 'Con Bước Lên Bàn Thờ', 'Lm. Kim Long'), song('s2', 'Xin Vâng')]

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
})

describe('MusicLibraryPage', () => {
  // These cases read the contents-page view; the score-page cards (the default) have their own case below.
  beforeEach(() => localStorage.setItem('harmonia:music-library:view', 'index'))

  it('shows a recoverable error when the library cannot be loaded', async () => {
    vi.spyOn(songsApi, 'listSongs').mockRejectedValue(new ApiError(403, undefined))
    renderPage(<MusicLibraryPage />, '/director/library')

    expect(await screen.findByRole('heading', { name: 'Không thể tải kho bài hát' })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Tìm bài hát' })).toBeInTheDocument()
    expect(screen.queryByText('0 bài hát')).not.toBeInTheDocument()
    // The count line says the count could not be read, never a stuck "Đang tải…" (R2.5).
    expect(await screen.findByText('Không thể tải số liệu')).toBeInTheDocument()
    expect(screen.queryByText('Đang tải…')).not.toBeInTheDocument()
  })

  it('says the count is loading, not zero songs, while the library loads', async () => {
    vi.spyOn(songsApi, 'listSongs').mockReturnValue(new Promise(() => {}))
    renderPage(<MusicLibraryPage />, '/director/library')

    expect(await screen.findByText('Đang tải…')).toBeInTheDocument()
    expect(screen.queryByText('0 bài hát')).not.toBeInTheDocument()
    expect(screen.queryByText('Không thể tải số liệu')).not.toBeInTheDocument()
  })

  it('shows the empty state with an add action', async () => {
    vi.spyOn(songsApi, 'listSongs').mockResolvedValue(page([]))
    renderPage(<MusicLibraryPage />, '/director/library')

    expect(await screen.findByRole('heading', { name: 'Chưa có bài hát nào' })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Tìm bài hát' })).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /Thêm bài hát/ }).length).toBeGreaterThan(0)
  })

  it('lists one page of songs with their composer and the total count', async () => {
    vi.spyOn(songsApi, 'listSongs').mockResolvedValue(page(songs))
    renderPage(<MusicLibraryPage />, '/director/library')

    // The index stands beside the quick look now, which names the selected song too.
    expect((await screen.findAllByText('Con Bước Lên Bàn Thờ'))[0]).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Con Bước Lên Bàn Thờ' }).closest('li')).toHaveTextContent('Lm. Kim Long')
    expect(screen.getByText('2 bài hát')).toBeInTheDocument()
  })

  it('searches on the server and distinguishes no results', async () => {
    const list = vi.spyOn(songsApi, 'listSongs').mockImplementation(async (filters) =>
      page(filters.search ? [] : songs),
    )
    renderPage(<MusicLibraryPage />, '/director/library')

    fireEvent.change(await screen.findByRole('textbox', { name: 'Tìm bài hát' }), { target: { value: 'không có' } })
    expect(await screen.findByRole('heading', { name: 'Không tìm thấy kết quả phù hợp' })).toBeInTheDocument()
    expect(list).toHaveBeenLastCalledWith(
      expect.objectContaining({ search: 'không có' }),
      expect.objectContaining({ pageNumber: 1, pageSize: 24 }),
    )
    // The filter bar and the no-results state share FILTER_RESET_LABEL (G3-17); either clears everything.
    const resets = screen.getAllByRole('button', { name: 'Xoá bộ lọc' })
    expect(resets).toHaveLength(2)
    fireEvent.click(resets[0])
    // The index stands beside the quick look now, which names the selected song too.
    expect((await screen.findAllByText('Con Bước Lên Bàn Thờ'))[0]).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Tìm bài hát' })).toHaveValue('')
  })

  it('keeps Vietnamese IME composition intact and searches only after the character is committed', async () => {
    const list = vi.spyOn(songsApi, 'listSongs').mockResolvedValue(page(songs))
    renderPage(<MusicLibraryPage />, '/director/library')

    const input = await screen.findByRole('textbox', { name: 'Tìm bài hát' })
    fireEvent.compositionStart(input)
    fireEvent.change(input, { target: { value: 'Thuong' } })

    await new Promise((resolve) => setTimeout(resolve, 350))
    expect(list).not.toHaveBeenCalledWith(expect.objectContaining({ search: 'Thuong' }), expect.anything())
    expect(input).toHaveValue('Thuong')

    fireEvent.compositionEnd(input, { target: { value: 'Thương' } })
    await waitFor(() =>
      expect(list).toHaveBeenLastCalledWith(
        expect.objectContaining({ search: 'Thương' }),
        expect.objectContaining({ pageNumber: 1, pageSize: 24 }),
      ),
    )
  })

  it('finds songs not classified yet or missing a material, and shows how each song is used', async () => {
    const request = vi.spyOn(client, 'apiRequest').mockImplementation(async (path) => {
      if (typeof path === 'string' && path.startsWith('/api/songs')) {
        return {
          ...page([]),
          totalCount: 1,
          totalPages: 1,
          items: [
            {
              ...song('s3', 'Kinh Hoà Bình'),
              materialCounts: { SheetMusic: 1, Lyrics: 0, SampleAudio: 0, RehearsalMaterial: 0 },
              isClassified: false,
              timesUsed: 3,
              lastUsedDate: '2026-10-18',
            },
          ],
        } as never
      }
      return [] as never
    })
    renderPage(<MusicLibraryPage />, '/director/library', '/director/library?classified=no&missingMaterial=sampleAudio')

    expect((await screen.findAllByText('Kinh Hoà Bình'))[0]).toBeInTheDocument()
    expect(screen.getByText('Chưa phân loại', { selector: '.ant-tag' })).toBeInTheDocument()
    // Materials in words, as the "Thiếu tài liệu" filter names them.
    const index = within(screen.getByRole('region', { name: 'Mục lục bài hát' }))
    expect(index.getByText('Bản nhạc')).toBeInTheDocument()
    expect(index.getByText('Chưa có âm thanh mẫu')).toBeInTheDocument()
    expect(index.getByText('Chưa có lời bài hát')).toBeInTheDocument()
    expect(request).toHaveBeenCalledWith('/api/songs?isClassified=false&missingMaterialType=SampleAudio&pageNumber=1&pageSize=24')

  })

  it('restores the filters and the page from the address, as after Back from a song', async () => {
    const list = vi.spyOn(songsApi, 'listSongs').mockResolvedValue({ ...page(songs), totalCount: 45, totalPages: 3, pageNumber: 2 })
    renderPage(<MusicLibraryPage />, '/director/library', '/director/library?search=xin&seasonId=a1&slotId=s2&page=2')

    expect(await screen.findByText('Xin Vâng')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Tìm bài hát' })).toHaveValue('xin')
    expect(list).toHaveBeenLastCalledWith(
      expect.objectContaining({ search: 'xin', seasonId: 'a1', slotId: 's2' }),
      expect.objectContaining({ pageNumber: 2, pageSize: 24 }),
    )
  })

  it('shows the active filters as chips that remove them, with the filter panel shut', async () => {
    const list = vi.spyOn(songsApi, 'listSongs').mockResolvedValue(page(songs))
    renderPage(<MusicLibraryPage />, '/director/library', '/director/library?classified=no')

    expect(await screen.findByRole('button', { name: /Bộ lọc khác \(1\)$/ })).toHaveAttribute('aria-expanded', 'false')
    for (const name of ['Mùa phụng vụ', 'Phần phụng vụ', 'Chủ đề']) {
      expect(screen.getByRole('combobox', { name })).toBeVisible()
    }
    expect(screen.queryByRole('combobox', { name: 'Phân loại' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Bộ lọc khác \(1\)$/ }))
    expect(screen.getByRole('combobox', { name: 'Phân loại' })).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: /Bộ lọc khác \(1\)$/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Bỏ lọc Phân loại: Chưa phân loại' }))

    expect(list).toHaveBeenCalledWith(expect.objectContaining({ classified: 'no' }), expect.anything())
    await waitFor(() => expect(list.mock.lastCall?.[0].classified).toBeUndefined())
    // The removed chip's focus lands on the filter button, not the page start.
    expect(screen.getByRole('button', { name: /Bộ lọc khác$/ })).toHaveFocus()
  })

  it('links each title to its song page', async () => {
    vi.spyOn(songsApi, 'listSongs').mockResolvedValue(page(songs))
    renderPage(<MusicLibraryPage />, '/director/library')

    expect(await screen.findByRole('link', { name: 'Con Bước Lên Bàn Thờ' })).toHaveAttribute('href', '/director/library/s1')
  })

  it('adds a song with only the title required and opens it', async () => {
    vi.spyOn(songsApi, 'listSongs').mockResolvedValue(page(songs))
    const create = vi.spyOn(songsApi, 'createSong').mockResolvedValue(song('new', 'Hãy Trở Về', 'Thái Nguyên'))
    renderPage(<MusicLibraryPage />, '/director/library')

    fireEvent.click(await screen.findByRole('button', { name: /Thêm bài hát/ }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu bài hát' }))
    expect(await within(dialog).findByText('Vui lòng nhập tên bài hát.')).toBeInTheDocument()

    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Tên bài hát' }), { target: { value: ' Hãy Trở Về ' } })
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Nhạc sĩ' }), { target: { value: 'Thái Nguyên ' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu bài hát' }))

    await waitFor(() => expect(create).toHaveBeenCalledWith(expect.objectContaining({ title: 'Hãy Trở Về', composer: 'Thái Nguyên' })))
    expect(await screen.findByTestId('location')).toHaveTextContent('/director/library/new')
  })

  it('explains a duplicate title under the field and keeps the form open', async () => {
    vi.spyOn(songsApi, 'listSongs').mockResolvedValue(page(songs))
    vi.spyOn(songsApi, 'createSong').mockRejectedValue(new ApiError(409, { code: 'SONG_TITLE_DUPLICATE' }))
    renderPage(<MusicLibraryPage />, '/director/library')

    fireEvent.click(await screen.findByRole('button', { name: /Thêm bài hát/ }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Tên bài hát' }), { target: { value: 'Xin Vâng' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu bài hát' }))

    expect(await within(dialog).findByText(/^Kho bài hát đã có bài trùng tên và nhạc sĩ\./)).toBeInTheDocument()
    expect(within(dialog).getByRole('textbox', { name: 'Tên bài hát' })).toHaveValue('Xin Vâng')

    // Audit E-7: once the title or composer changes, the refusal no longer describes the form.
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Nhạc sĩ' }), { target: { value: 'Hải Linh' } })
    await waitFor(() => expect(within(dialog).queryByText(/^Kho bài hát đã có bài trùng tên và nhạc sĩ\./)).toBeNull())
  })

  it('asks before discarding typed input on Hủy, and keeps it on Tiếp tục nhập (audit F-4)', async () => {
    vi.spyOn(songsApi, 'listSongs').mockResolvedValue(page(songs))
    renderPage(<MusicLibraryPage />, '/director/library')

    fireEvent.click(await screen.findByRole('button', { name: /Thêm bài hát/ }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Tên bài hát' }), { target: { value: 'Hãy Trở Về' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Hủy' }))

    // The confirm repeats its title for screen readers, so it is found twice.
    expect(await screen.findAllByText('Bỏ các thông tin vừa nhập?')).not.toHaveLength(0)
    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục nhập' }))
    expect(within(dialog).getByRole('textbox', { name: 'Tên bài hát' })).toHaveValue('Hãy Trở Về')
  })

  it('shows library songs with a similar title while typing, accents ignored (audit E-6)', async () => {
    vi.spyOn(songsApi, 'listSongs').mockResolvedValue(page(songs))
    renderPage(<MusicLibraryPage />, '/director/library')

    fireEvent.click(await screen.findByRole('button', { name: /Thêm bài hát/ }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Tên bài hát' }), { target: { value: 'con buoc' } })

    expect(await within(dialog).findByText('Kho đã có bài tên gần giống. Kiểm tra để không nhập trùng:')).toBeInTheDocument()
    expect(within(dialog).getByRole('link', { name: 'Con Bước Lên Bàn Thờ' })).toHaveAttribute('href', '/director/library/s1')
    expect(within(dialog).queryByRole('link', { name: 'Xin Vâng' })).toBeNull()
  })

  it('switches between the score cards and the contents list, and remembers the choice', async () => {
    vi.spyOn(songsApi, 'listSongs').mockResolvedValue(page(songs))
    renderPage(<MusicLibraryPage />, '/director/library')

    expect(await screen.findByRole('region', { name: 'Mục lục bài hát' })).toBeInTheDocument()
    fireEvent.click(screen.getByText('Thẻ'))
    expect(await screen.findByRole('complementary', { name: 'Xem nhanh bài hát' })).toBeInTheDocument()
    expect(localStorage.getItem('harmonia:music-library:view')).toBe('grid')
    expect(screen.queryByText('Bảng')).toBeNull()
  })

  it('handles edge cases: long title, missing author, and without audio in index view', async () => {
    const longTitleSong: Song = {
      ...song('s-long', 'Bài Ca Tạ Ơn Thiên Chúa Đấng Tối Cao Ngự Trị Trên Các Tầng Trời và Ban Muôn Hồng Ân'),
      composer: null,
      lyricist: null,
      musicalKey: 'C',
      tempo: '4/4',
      materialCounts: { sheetMusic: 1, lyrics: 1, sampleAudio: 0, rehearsalMaterial: 0, interactiveScore: 0 },
    }
    vi.spyOn(songsApi, 'listSongs').mockResolvedValue(page([longTitleSong]))
    renderPage(<MusicLibraryPage />, '/director/library')

    expect((await screen.findAllByText('Bài Ca Tạ Ơn Thiên Chúa Đấng Tối Cao Ngự Trị Trên Các Tầng Trời và Ban Muôn Hồng Ân'))[0]).toBeInTheDocument()
    expect(screen.getByText('Chưa ghi tác giả · Giọng C · Nhịp 4/4')).toBeInTheDocument()
    const index = screen.getByRole('region', { name: 'Mục lục bài hát' })
    expect(within(index).getByText('Bản nhạc')).toBeInTheDocument()
    expect(within(index).getByText('Lời bài hát')).toBeInTheDocument()
    expect(within(index).getByText('Chưa có âm thanh mẫu')).toBeInTheDocument()
  })

  it('shows the score-page cards by default and the picked song in the quick look', async () => {
    localStorage.clear()
    const withMaterials: Song = {
      ...song('s1', 'Con Bước Lên Bàn Thờ', 'Lm. Kim Long'),
      timesUsed: 3,
      lastUsedDate: '2026-11-08',
      liturgicalSlots: [{ id: 'sl1', name: 'Ca nhập lễ' }, { id: 'sl2', name: 'Ca hiệp lễ' }],
      materialCounts: { sheetMusic: 1, lyrics: 0, sampleAudio: 2, rehearsalMaterial: 0, interactiveScore: 0 },
    }
    vi.spyOn(songsApi, 'listSongs').mockResolvedValue(page([withMaterials, song('s2', 'Xin Vâng')]))
    vi.spyOn(songsApi, 'listMaterials').mockResolvedValue([])
    renderPage(<MusicLibraryPage />, '/director/library')

    const card = await screen.findByRole('button', { name: /Con Bước Lên Bàn Thờ/ })
    expect(card).toHaveTextContent('Dùng 3 lần · gần nhất 08/11/2026')
    expect(card).toHaveTextContent('Chưa có Lời')
    // B88 (BE 9ff9c16): the parts come with the song, without a filter or the next Mass.
    expect(card).toHaveTextContent('Ca nhập lễ, Ca hiệp lễ')
    const peek = screen.getByRole('complementary', { name: 'Xem nhanh bài hát' })
    expect(within(peek).getByText(/· Ca nhập lễ, Ca hiệp lễ$/)).toBeInTheDocument()
    expect(within(peek).getByRole('heading', { name: 'Con Bước Lên Bàn Thờ' })).toBeInTheDocument()
    expect(within(peek).getByText('2 tệp')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Xin Vâng/ }))
    expect(screen.getByRole('button', { name: /Xin Vâng/ })).toHaveAttribute('aria-pressed', 'true')
    expect(within(peek).getByRole('heading', { name: 'Xin Vâng' })).toBeInTheDocument()
    // One filter console only (owner 2026-11-24, Codex review): no second rail of the same filters.
    expect(screen.queryByRole('navigation', { name: 'Lọc nhanh' })).toBeNull()
  })

  it('shows score-card skeletons, not the empty state, while the grid loads (G3-02)', async () => {
    localStorage.clear()
    vi.spyOn(songsApi, 'listSongs').mockReturnValue(new Promise(() => {}))
    renderPage(<MusicLibraryPage />, '/director/library')

    const skeleton = await screen.findByLabelText('Đang tải kho bài hát')
    expect(skeleton).toHaveAttribute('aria-busy', 'true')
    expect(screen.queryByRole('heading', { name: 'Chưa có bài hát nào' })).not.toBeInTheDocument()
  })

  it('names all five material kinds on the card and in the quick look, and assigns practice directly (G3-15)', async () => {
    localStorage.clear()
    const withRehearsal: Song = {
      ...song('s1', 'Con Bước Lên Bàn Thờ'),
      materialCounts: { sheetMusic: 1, lyrics: 1, sampleAudio: 0, rehearsalMaterial: 2, interactiveScore: 0 },
    }
    vi.spyOn(songsApi, 'listSongs').mockResolvedValue(page([withRehearsal]))
    vi.spyOn(songsApi, 'listMaterials').mockResolvedValue([])
    renderPage(<MusicLibraryPage />, '/director/library')

    const card = await screen.findByRole('button', { name: /Con Bước Lên Bàn Thờ/ })
    const peek = screen.getByRole('complementary', { name: 'Xem nhanh bài hát' })
    for (const label of ['Bản nhạc', 'Lời bài hát', 'Âm thanh mẫu', 'Tài liệu tập luyện', 'Bản nhạc tương tác']) {
      expect(card).toHaveTextContent(label)
      expect(within(peek).getByText(label)).toBeInTheDocument()
    }
    expect(within(peek).getByText('2 tệp')).toBeInTheDocument()
    expect(within(peek).getByRole('link', { name: /Giao bài tập/ })).toHaveAttribute('href', '/director/practice/new?songId=s1')
  })

  it('shows the ruled manuscript fallback while a score thumbnail loads or fails, avoiding a blank white frame', async () => {
    localStorage.clear()
    const withThumb: Song = {
      ...song('s-thumb', 'Mừng Các Thánh'),
      sheetMusicThumbnailUrl: 'https://cdn.example.test/score-21.png',
      materialCounts: { sheetMusic: 1, lyrics: 0, sampleAudio: 0, rehearsalMaterial: 0, interactiveScore: 0 },
    }
    vi.spyOn(songsApi, 'listSongs').mockResolvedValue(page([withThumb]))
    vi.spyOn(songsApi, 'listMaterials').mockResolvedValue([])
    renderPage(<MusicLibraryPage />, '/director/library')

    const card = await screen.findByRole('button', { name: /Mừng Các Thánh/ })
    expect(card).toHaveTextContent('Tổng phổ')
    const img = card.querySelector('img') as HTMLImageElement
    expect(img).toHaveAttribute('src', 'https://cdn.example.test/score-21.png')

    fireEvent.error(img)
    expect(card.querySelector('img')).toBeNull()
    expect(card).toHaveTextContent('Tổng phổ')
  })

  it('shows inline required validation when submitting the Add Song drawer empty', async () => {
    vi.spyOn(songsApi, 'listSongs').mockResolvedValue(page(songs))
    const create = vi.spyOn(songsApi, 'createSong')
    renderPage(<MusicLibraryPage />, '/director/library')

    fireEvent.click(await screen.findByRole('button', { name: /Thêm bài hát/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Thêm bài hát' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu bài hát' }))

    expect(await within(dialog).findByText('Vui lòng nhập tên bài hát.')).toBeInTheDocument()
    expect(create).not.toHaveBeenCalled()
  })
})
