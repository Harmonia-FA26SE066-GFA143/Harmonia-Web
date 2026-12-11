import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as eventsApi from '@/features/liturgical-programs/api/eventsApi'
import * as programsApi from '@/features/liturgical-programs/api/programsApi'
import * as songsApi from '@/features/music-library/api/songsApi'
import * as categoriesApi from '@/features/system-categories/api/categoriesApi'
import { renderPage } from '@/test/renderPage'
import * as reviewApi from '../api/songListReviewApi'
import { nameList, versionChanges, type SongList } from '../types'
import { SongListReviewPage } from './SongListReviewPage'

const submitted: SongList = {
  id: 'sl-2',
  eventId: 'e1',
  version: 2,
  status: 'submitted',
  submittedAt: '2026-10-09T02:00:00Z',
  items: [
    { id: 'i1', songId: 's1', songTitle: 'Con Bước Lên Bàn Thờ', slotName: 'Ca nhập lễ', displayOrder: 1, note: 'Toàn ca đoàn hát.' },
    { id: 'i2', songId: 's2', songTitle: 'Lễ Vật Tâm Tình', slotName: 'Ca dâng lễ', displayOrder: 2 },
  ],
  reviews: [],
}

const renderReview = () =>
  renderPage(<SongListReviewPage />, '/priest/programs/:programId/song-review', '/priest/programs/e1/song-review')

const confirmDialog = async (title: string) =>
  (await screen.findAllByText(title))[0].closest('.ant-modal') as HTMLElement

beforeEach(() => {
  vi.spyOn(categoriesApi, 'listLookup').mockResolvedValue([])
  vi.spyOn(programsApi, 'getSongCredits').mockResolvedValue({ composer: 'Kim Long', materials: 2 })
  vi.spyOn(eventsApi, 'getPreparationStatus').mockResolvedValue({
    songListDueDate: '2099-01-01',
    isSongListOverdue: false,
    participation: { invited: 0, confirmed: 0, declined: 0, unsure: 0 },
    rosterActiveAssignments: 0,
    rosterShortages: [],
    rehearsalsTotal: 0,
    rehearsalsHeld: 0,
    attendanceExpected: 0,
    attendancePresent: 0,
    practiceExpected: 0,
    practicePassed: 0,
    practiceOverdue: 0,
  })
  vi.spyOn(eventsApi, 'getEvent').mockResolvedValue({
    id: 'e1',
    date: '2099-10-18',
    time: '08:00',
    title: 'Lễ Chúa Nhật XXIX',
    locationId: 'loc-1',
    locationName: 'Nhà thờ chính',
    status: 'published',
  })
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('versionChanges (audit E-9)', () => {
  const row = (songId: string, songTitle: string, slotName: string) => ({ songId, songTitle, slotName })

  it('names added, removed and moved songs, by song and slot', () => {
    const before = [row('a', 'Xin Vâng', 'Nhập lễ'), row('b', 'Kinh Hòa Bình', 'Hiệp lễ'), row('c', 'Lạy Chúa', 'Đáp ca')]
    const after = [row('a', 'Xin Vâng', 'Nhập lễ'), row('b', 'Kinh Hòa Bình', 'Kết lễ'), row('d', 'Ngày Chúa đến', 'Đáp ca')]
    expect(versionChanges(before, after)).toEqual({
      added: ['Ngày Chúa đến'],
      removed: ['Lạy Chúa'],
      moved: ['Kinh Hòa Bình (Hiệp lễ → Kết lễ)'],
      unchanged: false,
    })
  })

  it('calls a reordered list with the same songs and slots unchanged', () => {
    const items = [row('a', 'Xin Vâng', 'Nhập lễ'), row('b', 'Kinh Hòa Bình', 'Hiệp lễ')]
    expect(versionChanges(items, [...items].reverse()).unchanged).toBe(true)
  })

  it('shortens a long list of names', () => {
    expect(nameList(['1', '2', '3', '4', '5', '6', '7'])).toBe('1, 2, 3, 4, 5 và 2 bài khác')
  })
})

describe('SongListReviewPage', () => {
  it('explains when the event has no list yet', async () => {
    const latest = vi.spyOn(reviewApi, 'getLatestSongList').mockResolvedValue(null)
    renderReview()

    expect(await screen.findByRole('heading', { name: 'Chưa có danh sách bài hát' })).toBeInTheDocument()
    expect(latest).toHaveBeenCalledWith('e1')
  })

  it("opens a song's materials read-only, so the Priest can judge it before deciding", async () => {
    vi.spyOn(reviewApi, 'getLatestSongList').mockResolvedValue(submitted)
    const materials = vi.spyOn(songsApi, 'listMaterials').mockResolvedValue([
      {
        id: 'm1',
        kind: 'lyrics',
        title: 'Lời bài hát bản in',
        fileName: 'loi.pdf',
        fileSizeBytes: 2048, fileRevision: 1,
        targetSkillId: null,
        targetSkillName: null,
        url: 'https://files.example/loi.pdf',
        lyricsText: null,
        createdAt: '2026-10-01T02:00:00Z',
      },
    ])
    renderReview()

    fireEvent.click(await screen.findByRole('button', { name: 'Xem bản nhạc và tài liệu của Lễ Vật Tâm Tình' }))

    const drawer = await screen.findByRole('dialog', { name: 'Lễ Vật Tâm Tình' })
    expect(await within(drawer).findByText('Lời bài hát bản in')).toBeInTheDocument()
    expect(within(drawer).getByRole('link', { name: /Xem\/Tải xuống Lời bài hát bản in/ })).toHaveAttribute('href', 'https://files.example/loi.pdf')
    expect(within(drawer).queryByRole('button', { name: /Tải lên|Xoá|Sửa|Tiến độ học/ })).toBeNull()
    expect(materials).toHaveBeenCalledWith('s2')
    // A ViewDrawer: its footer closes it.
    fireEvent.click(within(drawer.querySelector('.ant-drawer-footer') as HTMLElement).getByRole('button', { name: 'Đóng' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Lễ Vật Tâm Tình' })).toBeNull())
  })

  it('requires a note to request a revision of the whole list, then stays on the page', async () => {
    vi.spyOn(reviewApi, 'getLatestSongList').mockResolvedValue(submitted)
    const review = vi.spyOn(reviewApi, 'reviewSongList').mockResolvedValue()
    renderReview()

    expect(await screen.findByText('Toàn ca đoàn hát.')).toBeInTheDocument()
    expect(screen.getByText(/Phiên bản 2/)).toBeInTheDocument()
    // Who wrote each song comes from the song itself (SongDto).
    await waitFor(() => expect(screen.getAllByText('Nhạc: Kim Long · 2 tài liệu đính kèm')).toHaveLength(2))
    fireEvent.click(screen.getByRole('button', { name: 'Yêu cầu sửa' }))
    expect(await screen.findByText('Vui lòng nhập nội dung cần chỉnh sửa.')).toBeInTheDocument()
    expect(review).not.toHaveBeenCalled()

    fireEvent.change(screen.getByRole('textbox', { name: 'Nhận xét gửi Ca trưởng' }), { target: { value: ' Đổi bài Ca dâng lễ. ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Yêu cầu sửa' }))
    const dialog = await confirmDialog('Yêu cầu Ca trưởng sửa danh sách?')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Gửi yêu cầu sửa' }))

    await waitFor(() => expect(review).toHaveBeenCalledWith('sl-2', { decision: 'requestRevision', notes: 'Đổi bài Ca dâng lễ.' }))
    expect(await screen.findByText('Đã gửi yêu cầu sửa cho Ca trưởng.')).toBeInTheDocument()
    // Still on the review page: the program heading stays, no navigation happened.
    expect(screen.queryByTestId('location')).toBeNull()
    expect(screen.getByRole('heading', { level: 1, name: 'Lễ Chúa Nhật XXIX' })).toBeInTheDocument()
  })

  it('offers no decision on a submitted list of a cancelled event (BE 61b3aa6)', async () => {
    vi.spyOn(reviewApi, 'getLatestSongList').mockResolvedValue(submitted)
    vi.spyOn(eventsApi, 'getEvent').mockResolvedValue({
      id: 'e1',
      date: '2099-10-18',
      time: '08:00',
      title: 'Lễ Chúa Nhật XXIX',
      locationId: 'loc-1',
      locationName: 'Nhà thờ chính',
      status: 'cancelled',
    })
    renderReview()

    expect(await screen.findByText('Lễ đã bị hủy')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Duyệt' })).toBeNull()
  })

  it('approves without a note', async () => {
    vi.spyOn(reviewApi, 'getLatestSongList').mockResolvedValue(submitted)
    const review = vi.spyOn(reviewApi, 'reviewSongList').mockResolvedValue()
    renderReview()

    // The written list is complete while the Priest's review remains independently pending.
    expect(await screen.findByText(/Đã hoàn tất/)).toHaveTextContent('1/6')
    expect(screen.getByText('Đang chờ duyệt')).toBeInTheDocument()
    // G3-07: the aside is narrow, so the preparation items stack in one column.
    expect(screen.getByRole('list', { name: 'Tình trạng các mục chuẩn bị' }).style.gridTemplateColumns).toBe('repeat(1, minmax(0, 1fr))')
    fireEvent.click(screen.getByRole('button', { name: 'Duyệt' }))
    const dialog = await confirmDialog('Duyệt danh sách bài hát?')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Duyệt' }))

    await waitFor(() => expect(review).toHaveBeenCalledWith('sl-2', { decision: 'approve', notes: undefined }))
  })

  it('shows the approved list read-only, with its history', async () => {
    vi.spyOn(reviewApi, 'getLatestSongList').mockResolvedValue({
      ...submitted,
      status: 'approved',
      decidedAt: '2026-10-10T02:00:00Z',
      reviews: [{ id: 'r1', decision: 'approve', notes: 'Hợp chủ đề.', reviewedAt: '2026-10-10T02:00:00Z' }],
    })
    renderReview()

    expect((await screen.findAllByText('Đã duyệt')).length).toBeGreaterThan(0)
    expect(screen.getByText('“Hợp chủ đề.”')).toBeInTheDocument()
    expect(screen.getByText('Lễ Vật Tâm Tình')).toBeInTheDocument()
    expect(await screen.findByText(/Đã hoàn tất/)).toHaveTextContent('2/6')
    expect(screen.queryByRole('button', { name: 'Duyệt' })).toBeNull()
  })

  it('shows a list sent back for revision read-only, with the note', async () => {
    vi.spyOn(reviewApi, 'getLatestSongList').mockResolvedValue({
      ...submitted,
      status: 'needsRevision',
      decidedAt: '2026-10-10T02:00:00Z',
      reviews: [{ id: 'r1', decision: 'requestRevision', notes: 'Đổi bài Ca dâng lễ.', reviewedAt: '2026-10-10T02:00:00Z' }],
    })
    renderReview()

    expect((await screen.findAllByText('Đã yêu cầu chỉnh sửa')).length).toBeGreaterThan(0)
    expect(screen.getByText('“Đổi bài Ca dâng lễ.”')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Yêu cầu sửa' })).toBeNull()
  })

  it('shows the decisions on every earlier version, read in one call (BE 90af733)', async () => {
    vi.spyOn(reviewApi, 'getLatestSongList').mockResolvedValue({ ...submitted, previousVersionId: 'sl-1' })
    const earlierVersion = {
      ...submitted,
      id: 'sl-1',
      version: 1,
      status: 'needsRevision' as const,
      reviews: [{ id: 'r1', decision: 'requestRevision' as const, notes: 'Đổi bài Ca dâng lễ.', reviewedAt: '2026-10-08T02:00:00Z' }],
    }
    const versions = vi
      .spyOn(reviewApi, 'listSongListVersions')
      .mockResolvedValue([{ ...submitted, previousVersionId: 'sl-1' }, earlierVersion])
    renderReview()

    const current = await screen.findByRole('region', { name: 'Phiên bản 2' })
    expect(within(current).getByText('Chưa có quyết định nào cho phiên bản này.')).toBeInTheDocument()
    const earlier = await screen.findByRole('region', { name: 'Phiên bản 1' })
    expect(within(earlier).getByText('Đã yêu cầu chỉnh sửa')).toBeInTheDocument()
    expect(within(earlier).getByText('“Đổi bài Ca dâng lễ.”')).toBeInTheDocument()
    // The current version is listed once, above the history; every earlier one comes from a single call.
    expect(screen.getAllByRole('region', { name: 'Phiên bản 2' })).toHaveLength(1)
    expect(versions).toHaveBeenCalledTimes(1)
    expect(versions).toHaveBeenCalledWith(submitted.eventId)
  })
})
