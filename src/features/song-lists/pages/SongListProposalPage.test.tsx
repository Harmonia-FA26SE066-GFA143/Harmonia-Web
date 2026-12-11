import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as choirsApi from '@/features/choirs/api/choirsApi'
import * as programsApi from '@/features/liturgical-programs/api/programsApi'
import * as songsApi from '@/features/music-library/api/songsApi'
import * as categoriesApi from '@/features/system-categories/api/categoriesApi'
import { ApiError } from '@/lib/api/errors'
import { clearSession, setSession } from '@/lib/auth/session'
import { renderPage } from '@/test/renderPage'
import * as songListsApi from '../api/songListsApi'
import type { SongList, SongListItem } from '../types'
import { SongListProposalPage } from './SongListProposalPage'

const renderProposal = () =>
  renderPage(<SongListProposalPage />, '/director/programs/:programId/song-list', '/director/programs/p1/song-list')

const item = (id: string, songTitle: string, slotName = 'Ca nhập lễ'): SongListItem => ({
  id,
  songId: `song-${id}`,
  songTitle,
  slotId: `slot-${id}`,
  slotName,
  displayOrder: 1,
})

const songList = (fields: Partial<SongList>): SongList => ({
  id: 'l1',
  eventId: 'p1',
  version: 1,
  status: 'draft',
  items: [],
  reviews: [],
  ...fields,
})

const withList = (list: SongList | null) => vi.spyOn(songListsApi, 'getSongList').mockResolvedValue(list)

const withLibrary = () => {
  const song = (id: string, title: string) => ({ id, title, composer: null, lyricist: null, musicalKey: null, tempo: null, notes: null })
  vi.spyOn(songsApi, 'listSongs').mockResolvedValue({
    items: [song('song-1', 'Con Bước Lên Bàn Thờ'), song('song-2', 'Lễ Vật Tâm Tình')],
    pageNumber: 1,
    pageSize: 100,
    totalCount: 2,
    totalPages: 1,
  })
}

const addFromLibrary = async (title: string) => {
  fireEvent.click(screen.getAllByRole('button', { name: /Thêm bài hát từ kho/ })[0])
  const picker = await screen.findByRole('dialog')
  fireEvent.click(await within(picker).findByRole('checkbox', { name: new RegExp(title) }))
  fireEvent.click(within(picker).getByRole('button', { name: 'Thêm 1 bài hát' }))
}

beforeEach(() => {
  // The fixture Mass (27/09/2026 08:00) is still ahead: the list closes once it begins (BE 61b3aa6).
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-09-20T08:00:00+07:00'))
  vi.spyOn(programsApi, 'getProgram').mockResolvedValue({
    id: 'p1',
    eventName: 'Lễ Chúa Nhật XXVI',
    date: '2026-09-27',
    time: '08:00',
    locationName: 'Nhà thờ',
    status: 'published',
    songs: [],
  })
  vi.spyOn(categoriesApi, 'listLookup').mockResolvedValue([
    { id: 'slot-1', name: 'Ca nhập lễ' },
    { id: 'slot-3', name: 'Ca dâng lễ' },
  ])
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('SongListProposalPage', () => {
  it('shows a recoverable error when the list cannot be loaded', async () => {
    vi.spyOn(songListsApi, 'getSongList').mockRejectedValue(new ApiError(403, undefined))
    renderProposal()

    expect(await screen.findByRole('heading', { name: 'Không thể tải danh sách bài hát' })).toBeInTheDocument()
  })

  it('shows the picker count as loading, then as unreadable when the library fails, never as zero songs', async () => {
    withList(null)
    let fail: (error: unknown) => void = () => {}
    vi.spyOn(songsApi, 'listSongs').mockReturnValue(new Promise((_, reject) => (fail = reject)))
    renderProposal()

    fireEvent.click((await screen.findAllByRole('button', { name: /Thêm bài hát từ kho/ }))[0])
    const picker = await screen.findByRole('dialog')
    expect(await within(picker).findByText('Đang tải…')).toBeInTheDocument()
    expect(within(picker).queryByText('0 bài hát')).not.toBeInTheDocument()

    // 403 is not retried (providers.tsx), so the error state shows at once.
    fail(new ApiError(403, undefined))
    expect(await within(picker).findByText('Không thể tải số liệu')).toBeInTheDocument()
    expect(within(picker).queryByText('Đang tải…')).not.toBeInTheDocument()
  })

  it("opens on the whole library and filters by the event's season and Mass type only when asked (G3-14)", async () => {
    withList(null)
    withLibrary()
    vi.spyOn(programsApi, 'getProgram').mockResolvedValue({
      id: 'p1',
      eventName: 'Lễ Chúa Nhật XXVI',
      date: '2026-09-27',
      time: '08:00',
      locationName: 'Nhà thờ',
      status: 'published',
      seasonName: 'Mùa Thường niên',
      massTypeName: 'Chúa nhật',
      songs: [],
    })
    vi.spyOn(categoriesApi, 'listLookup').mockImplementation(async (kind) => {
      if (kind === 'seasons') return [{ id: 'season-ot', name: 'Mùa Thường niên' }]
      if (kind === 'massTypes') return [{ id: 'mass-sunday', name: 'Chúa nhật' }]
      return []
    })
    const list = vi.mocked(songsApi.listSongs)
    renderProposal()

    fireEvent.click((await screen.findAllByRole('button', { name: /Thêm bài hát từ kho/ }))[0])
    const picker = await screen.findByRole('dialog')
    // Unclassified songs stay visible: the picker opens unfiltered, with the songs listed at once.
    expect(await within(picker).findByRole('checkbox', { name: /Lễ Vật Tâm Tình/ })).toBeInTheDocument()
    expect(list).toHaveBeenLastCalledWith({ search: '' }, expect.anything())

    fireEvent.click(await within(picker).findByRole('button', { name: /Áp dụng gợi ý theo mùa & loại lễ/ }))
    await waitFor(() =>
      expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ seasonId: 'season-ot', massTypeId: 'mass-sunday' }), expect.anything()),
    )
    expect(within(picker).getByText('Đang lọc theo mùa phụng vụ và loại lễ của lễ này.')).toBeInTheDocument()

    // The picker keeps the compact filter panel; only the full library exposes its primary filters.
    expect(within(picker).queryByRole('combobox', { name: 'Mùa phụng vụ' })).not.toBeInTheDocument()
    fireEvent.click(within(picker).getByRole('button', { name: /Bộ lọc \(2\)$/ }))
    expect(within(picker).getByRole('combobox', { name: 'Mùa phụng vụ' })).toBeVisible()
    expect(within(picker).getByRole('combobox', { name: 'Chủ đề' })).toBeVisible()

    fireEvent.click(within(picker).getByRole('button', { name: 'Xoá bộ lọc' }))
    await waitFor(() => expect(list).toHaveBeenLastCalledWith({ search: '' }, expect.anything()))
    expect(await within(picker).findByRole('button', { name: /Áp dụng gợi ý theo mùa & loại lễ/ })).toBeInTheDocument()
  })

  it('shows one quiet status before any proposal, and drawers named like their openers at the 720px tier (G3-06, SYS-07)', async () => {
    withList(null)
    vi.spyOn(songListsApi, 'listSongSuggestions').mockResolvedValue({ items: [], pageNumber: 1, pageSize: 50, totalCount: 0, totalPages: 0 })
    renderProposal()

    const aside = await screen.findByRole('complementary', { name: 'Tình trạng và gửi duyệt' })
    expect(within(aside).getByText('Chưa có đề xuất danh sách bài hát')).toBeInTheDocument()
    expect(aside.querySelectorAll('.hm-rubric')).toHaveLength(1)

    fireEvent.click(screen.getAllByRole('button', { name: /Gợi ý bài theo phần/ })[0])
    const drawer = await screen.findByRole('dialog')
    expect(within(drawer).getByText('Gợi ý bài theo phần', { selector: '.ant-drawer-title' })).toBeInTheDocument()
    expect(drawer.closest('.ant-drawer-content-wrapper')).toHaveStyle({ width: '720px' })
  })

  it('reads an empty part or note as "Chưa cập nhật" and never asks for an optional note in brackets', async () => {
    withList(songList({ status: 'submitted', items: [{ ...item('1', 'Con Bước Lên Bàn Thờ'), slotName: '' }] }))
    renderProposal()

    await screen.findByText('Con Bước Lên Bàn Thờ')
    expect(screen.getAllByText('Chưa cập nhật')).toHaveLength(2)
    expect(screen.queryByPlaceholderText(/không bắt buộc/)).toBeNull()
  })

  it('composes a first list from the library, saves it and submits it', async () => {
    withList(null)
    withLibrary()
    const save = vi.spyOn(songListsApi, 'saveSongList').mockResolvedValue(songList({ id: 'l-new' }))
    const submit = vi.spyOn(songListsApi, 'submitSongList').mockResolvedValue()
    renderProposal()

    expect(await screen.findByRole('heading', { name: 'Chưa có bài hát nào trong đề xuất' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Gửi duyệt/ })).toBeDisabled()

    await addFromLibrary('Lễ Vật Tâm Tình')
    fireEvent.mouseDown(await screen.findByRole('combobox', { name: 'Phần phụng vụ của Lễ Vật Tâm Tình' }))
    fireEvent.click(await screen.findByTitle('Ca dâng lễ'))
    fireEvent.click(screen.getByRole('button', { name: /Gửi duyệt/ }))
    // Ant Design gives every modal title the same id in tests, so the dialog is found by its visible title.
    const confirm = (await screen.findByText('Gửi danh sách bài hát để duyệt?')).closest('[role="dialog"]') as HTMLElement
    fireEvent.click(within(confirm).getByRole('button', { name: 'Gửi duyệt' }))

    await waitFor(() => expect(submit).toHaveBeenCalledWith('l-new'))
    expect(save).toHaveBeenCalledWith('p1', null, [{ songId: 'song-2', slotId: 'slot-3', note: undefined }])
  })

  it('adds suggested songs to the first part with no song, showing why they fit and when they were last sung', async () => {
    withList(songList({ items: [item('1', 'Con Bước Lên Bàn Thờ')] }))
    const suggest = vi.spyOn(songListsApi, 'listSongSuggestions').mockResolvedValue({
      items: [
        {
          songId: 'song-2',
          title: 'Lễ Vật Tâm Tình',
          composer: 'Lm. Thái Nguyên',
          score: 5,
          matchesSlot: true,
          matchesEventType: false,
          matchesSeason: true,
          timesUsed: 3,
          lastUsedDate: '2026-09-27',
        },
        { songId: 'song-4', title: 'Dâng Lễ', score: 3, matchesSlot: true, matchesEventType: false, matchesSeason: false, timesUsed: 0 },
      ],
      pageNumber: 1,
      pageSize: 50,
      totalCount: 2,
      totalPages: 1,
    })
    const save = vi.spyOn(songListsApi, 'saveSongList').mockResolvedValue(songList({}))
    renderProposal()

    fireEvent.click(await screen.findByRole('button', { name: /Gợi ý bài theo phần/ }))
    const dialog = await screen.findByRole('dialog')
    // Ca nhập lễ already has a song, so the next part is proposed first.
    await waitFor(() => expect(suggest).toHaveBeenCalledWith('p1', 'slot-3', { pageNumber: 1, pageSize: 50 }))
    expect(await within(dialog).findByText('· Đã hát 3 lần, gần nhất 27/09/2026')).toBeInTheDocument()
    expect(within(dialog).getByText('· Chưa hát lần nào')).toBeInTheDocument()
    expect(within(dialog).getAllByText('Đúng phần phụng vụ')).toHaveLength(2)
    expect(within(dialog).getByText('Đúng mùa')).toBeInTheDocument()

    fireEvent.click(within(dialog).getByRole('checkbox', { name: /Lễ Vật Tâm Tình/ }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Thêm 1 bài vào Ca dâng lễ' }))
    expect(await screen.findByText(/số người cần của từng bài được điền sẵn/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Lưu nháp/ }))

    await waitFor(() =>
      expect(save).toHaveBeenCalledWith('p1', expect.objectContaining({ id: 'l1' }), [
        { songId: 'song-1', slotId: 'slot-1', note: undefined },
        { songId: 'song-2', slotId: 'slot-3', note: undefined },
      ]),
    )
  })

  it('adds a liturgical slot of its own and uses it for the song', async () => {
    withList(null)
    withLibrary()
    const saveSlot = vi
      .spyOn(categoriesApi, 'saveSlot')
      .mockResolvedValue({ id: 'slot-new', name: 'Ca nguyện Đức Mẹ', defaultOrder: 1, isActive: true })
    const save = vi.spyOn(songListsApi, 'saveSongList').mockResolvedValue(songList({ id: 'l-new' }))
    renderProposal()

    await screen.findByRole('heading', { name: 'Chưa có bài hát nào trong đề xuất' })
    await addFromLibrary('Lễ Vật Tâm Tình')
    fireEvent.mouseDown(await screen.findByRole('combobox', { name: 'Phần phụng vụ của Lễ Vật Tâm Tình' }))
    fireEvent.change(await screen.findByRole('textbox', { name: 'Tên phần phụng vụ mới' }), { target: { value: ' Ca nguyện Đức Mẹ ' } })
    fireEvent.click(screen.getByRole('button', { name: /Thêm$/ }))

    await waitFor(() =>
      expect(saveSlot).toHaveBeenCalledWith(undefined, { name: 'Ca nguyện Đức Mẹ', defaultOrder: 1, isActive: true }),
    )
    fireEvent.click(screen.getByRole('button', { name: /Lưu nháp/ }))
    await waitFor(() => expect(save).toHaveBeenCalledWith('p1', null, [{ songId: 'song-2', slotId: 'slot-new', note: undefined }]))
  })

  it('lets several songs share a liturgical slot', async () => {
    const draft = songList({ items: [item('1', 'Con Bước Lên Bàn Thờ', 'Ca dâng lễ')].map((entry) => ({ ...entry, slotId: 'slot-3' })) })
    withList(draft)
    withLibrary()
    const save = vi.spyOn(songListsApi, 'saveSongList').mockResolvedValue(draft)
    renderProposal()

    await screen.findByText('Con Bước Lên Bàn Thờ')
    await addFromLibrary('Lễ Vật Tâm Tình')
    fireEvent.mouseDown(await screen.findByRole('combobox', { name: 'Phần phụng vụ của Lễ Vật Tâm Tình' }))
    const option = (await screen.findAllByTitle('Ca dâng lễ')).find((node) => node.classList.contains('ant-select-item-option'))
    expect(option).not.toHaveClass('ant-select-item-option-disabled')
    fireEvent.click(option as HTMLElement)
    fireEvent.click(screen.getByRole('button', { name: /Lưu nháp/ }))

    await waitFor(() =>
      expect(save).toHaveBeenCalledWith('p1', draft, [
        { songId: 'song-1', slotId: 'slot-3', note: undefined },
        { songId: 'song-2', slotId: 'slot-3', note: undefined },
      ]),
    )
  })

  it('names a song placed twice in the same slot and does not save (SONG_LIST_SLOT_DUPLICATE, audit E-3)', async () => {
    const twice = { ...item('1', 'Con Bước Lên Bàn Thờ', 'Ca dâng lễ'), slotId: 'slot-3' }
    withList(songList({ items: [twice, { ...twice, id: '2' }] }))
    withLibrary()
    const save = vi.spyOn(songListsApi, 'saveSongList')
    renderProposal()

    const problem = '“Con Bước Lên Bàn Thờ” đã có trong phần Ca dâng lễ. Bỏ dòng trùng hoặc chọn phần khác.'
    expect(await screen.findByText(problem)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Gửi duyệt/ }))
    expect(await screen.findAllByText(problem)).toHaveLength(2)
    expect(save).not.toHaveBeenCalled()
  })

  it('asks for a liturgical slot on every song before saving', async () => {
    withList(null)
    withLibrary()
    const save = vi.spyOn(songListsApi, 'saveSongList')
    renderProposal()

    await screen.findByRole('heading', { name: 'Chưa có bài hát nào trong đề xuất' })
    await addFromLibrary('Lễ Vật Tâm Tình')
    fireEvent.click(await screen.findByRole('button', { name: /Lưu nháp/ }))

    expect(await screen.findByText('Vui lòng chọn phần phụng vụ cho mọi bài hát trước khi lưu.')).toBeInTheDocument()
    expect(save).not.toHaveBeenCalled()
  })

  it('saves the items of the current draft and explains a refusal', async () => {
    const draft = songList({ items: [item('1', 'Con Bước Lên Bàn Thờ')] })
    withList(draft)
    const save = vi
      .spyOn(songListsApi, 'saveSongList')
      .mockRejectedValue(new ApiError(400, { code: 'VALIDATION_FAILED', errors: { Items: ['SONG_LIST_SLOT_DUPLICATE'] } }))
    renderProposal()

    fireEvent.change(await screen.findByRole('textbox', { name: 'Ghi chú cho Con Bước Lên Bàn Thờ' }), {
      target: { value: 'Hát 2 lần' },
    })
    fireEvent.click(screen.getByRole('button', { name: /Lưu nháp/ }))

    expect(await screen.findByText('Một bài hát chỉ được chọn một lần trong cùng một phần phụng vụ.')).toBeInTheDocument()
    expect(save).toHaveBeenCalledWith('p1', draft, [{ songId: 'song-1', slotId: 'slot-1', note: 'Hát 2 lần' }])
  })

  it('is read-only while waiting for review', async () => {
    withList(songList({ status: 'submitted', items: [item('1', 'Con Bước Lên Bàn Thờ')] }))
    renderProposal()

    expect(await screen.findByText(/Đang chờ Cha xứ xem xét/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Gửi duyệt/ })).toBeNull()
    expect(screen.queryByRole('combobox', { name: /Phần phụng vụ/ })).toBeNull()
  })

  it('is read-only after approval', async () => {
    withList(songList({ status: 'approved', items: [item('1', 'Con Bước Lên Bàn Thờ')] }))
    renderProposal()

    expect(await screen.findByText(/đã được phê duyệt/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Gửi duyệt/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Thêm bài hát từ kho/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /khỏi danh sách/ })).toBeNull()
  })

  it('is read-only for a director whose choir does not lead the program (D8, SongListService.cs:84,158,209)', async () => {
    withList(songList({ status: 'draft', items: [item('1', 'Con Bước Lên Bàn Thờ')] }))
    vi.spyOn(choirsApi, 'listEventChoirs').mockResolvedValue([
      { choirId: 'c1', name: 'Ca đoàn Cecilia', isActive: true, isLead: true, directorId: 'someone-else' },
      { choirId: 'c2', name: 'Ca đoàn Giuse', isActive: true, isLead: false, directorId: 'u1' },
    ])
    setSession({ accessToken: 't', accessTokenExpiresAt: '2099-01-01T00:00:00Z', refreshToken: 'r', user: { id: 'u1', email: 'a@b.c', roleName: 'ChoirDirector' } })
    renderProposal()

    expect(await screen.findByText('Ca đoàn Cecilia phụ trách lễ này')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Gửi duyệt/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Thêm bài hát từ kho/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /khỏi danh sách/ })).toBeNull()
    clearSession()
  })

  it('is read-only once the Mass has begun, whatever the list status (BE 61b3aa6)', async () => {
    vi.setSystemTime(new Date('2026-09-27T08:00:00+07:00'))
    withList(songList({ status: 'needsRevision', items: [item('1', 'Con Bước Lên Bàn Thờ')] }))
    renderProposal()

    expect(await screen.findByText('Thánh lễ đã bắt đầu')).toBeInTheDocument()
    expect(screen.getByText('Con Bước Lên Bàn Thờ')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Gửi duyệt/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Thêm bài hát từ kho/ })).toBeNull()
  })

  it('shows the Priest notes and allows a new version after a revision request', async () => {
    withList(
      songList({
        status: 'needsRevision',
        reviews: [{ decision: 'requestRevision', notes: 'Đổi bài dâng lễ.', reviewedAt: '2026-09-25T02:00:00Z' }],
        items: [item('1', 'Con Bước Lên Bàn Thờ'), item('2', 'Hãy Trở Về', 'Ca dâng lễ')],
      }),
    )
    renderProposal()

    expect(await screen.findByText(/Đổi bài dâng lễ/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Gửi duyệt/ })).toBeEnabled()
    fireEvent.click(screen.getByRole('button', { name: 'Bỏ Hãy Trở Về khỏi danh sách' }))
    expect(screen.queryByText('Hãy Trở Về')).toBeNull()
  })

  it('asks before leaving with unsaved changes', async () => {
    withList(songList({ status: 'rejected', items: [item('1', 'Con Bước Lên Bàn Thờ')] }))
    renderProposal()

    fireEvent.click(await screen.findByRole('button', { name: 'Bỏ Con Bước Lên Bàn Thờ khỏi danh sách' }))
    fireEvent.click(screen.getByRole('button', { name: /Về chi tiết lễ/ }))
    expect(await screen.findByRole('dialog', { name: 'Rời khỏi trang đề xuất?' })).toBeInTheDocument()
  })

  it('caps each song note at 500 characters to match SongListItemConfiguration', async () => {
    withList(songList({ status: 'draft', items: [item('1', 'Con Bước Lên Bàn Thờ')] }))
    renderProposal()

    const noteInput = await screen.findByRole('textbox', { name: 'Ghi chú cho Con Bước Lên Bàn Thờ' })
    expect(noteInput).toHaveAttribute('maxLength', '500')
  })
})
