import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { StrictMode } from 'react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppProviders } from '@/app/providers'
import * as choirsApi from '@/features/choirs/api/choirsApi'
import * as programsApi from '@/features/liturgical-programs/api/programsApi'
import * as membersApi from '@/features/members/api/membersApi'
import * as songsApi from '@/features/music-library/api/songsApi'
import { instrumentSkillCategoryId, vocalSkillCategoryId } from '@/features/system-categories'
import * as categoriesApi from '@/features/system-categories/api/categoriesApi'
import { ApiError } from '@/lib/api/errors'
import { programPage } from '@/test/programs'
import * as practiceApi from '../api/practiceApi'
import type { PracticeSubmission } from '../types'
import { PracticePage } from './PracticePage'

import { AssignmentCreatePage } from './AssignmentCreatePage'

const renderPractice = (initialEntry = '/director/practice') => {
  const router = createMemoryRouter(
    [
      { path: '/director/practice', element: <PracticePage /> },
      { path: '/director/practice/new', element: <AssignmentCreatePage /> },
    ],
    { initialEntries: [initialEntry] },
  )
  return render(
    <StrictMode>
      <AppProviders>
        <RouterProvider router={router} />
      </AppProviders>
    </StrictMode>,
  )
}

const submission = (fields: Partial<PracticeSubmission> = {}): PracticeSubmission => ({
  id: 'sub-1',
  assignmentId: 'as-1',
  assignmentTitle: 'Tập bè Tenor',
  assignmentDueDate: '2026-10-20T12:00:00Z',
  memberName: 'Giuse Vũ Đình Khôi',
  attemptNo: 1,
  submittedAt: '2026-10-10T02:00:00Z',
  status: 'submitted',
  durationSeconds: 95,
  audioUrl: 'https://files.example/khoi.mp3',
  feedbacks: [],
  ...fields,
})

const page = (items: PracticeSubmission[]) => ({ items, pageNumber: 1, pageSize: 20, totalCount: items.length, totalPages: 1 })

beforeEach(() => {
  vi.spyOn(choirsApi, 'listChoirs').mockResolvedValue([])
  vi.spyOn(programsApi, 'listPrograms').mockResolvedValue(programPage())
  vi.spyOn(songsApi, 'listSongs').mockResolvedValue({ items: [], pageNumber: 1, pageSize: 100, totalCount: 0, totalPages: 0 })
  vi.spyOn(categoriesApi, 'listLookup').mockResolvedValue([
    { id: 'k-tenor', name: 'Tenor' },
    { id: 'k-bass', name: 'Bass' },
  ])
  vi.spyOn(membersApi, 'listAllChoirMembers').mockResolvedValue([])
  vi.spyOn(practiceApi, 'listAssignments').mockResolvedValue({ items: [], pageNumber: 1, pageSize: 100, totalCount: 0, totalPages: 0 })
})

const pickStatus = async (container: HTMLElement | typeof screen, label: string) => {
  fireEvent.mouseDown(within(container as HTMLElement).getByRole('combobox', { name: 'Trạng thái' }))
  fireEvent.click(await screen.findByTitle(label))
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('PracticePage', () => {
  it('shows a recoverable error when the review queue cannot be loaded', async () => {
    vi.spyOn(practiceApi, 'listSubmissions').mockRejectedValue(new ApiError(403, undefined))
    renderPractice()

    expect(await screen.findByRole('heading', { name: 'Không thể tải bản thu' })).toBeInTheDocument()
  })

  it('lists the submissions waiting for review and filters by status', async () => {
    const list = vi.spyOn(practiceApi, 'listSubmissions').mockResolvedValue(page([submission()]))
    renderPractice()

    expect(await screen.findByText('Giuse Vũ Đình Khôi')).toBeInTheDocument()
    expect(list).toHaveBeenCalledWith('submitted', { pageNumber: 1, pageSize: 20 }, { choirId: undefined, skillId: undefined, keyword: '' })

    await pickStatus(document.body, 'Cần tập thêm')
    await waitFor(() => expect(list).toHaveBeenCalledWith('needsRevision', { pageNumber: 1, pageSize: 20 }, { choirId: undefined, skillId: undefined, keyword: '' }))
  })

  it('names the song and the passage of each recording, and plays the stretches the score found', async () => {
    // Over 15 minutes: the plain player comes at once, as jsdom can draw no wave.
    vi.spyOn(practiceApi, 'listSubmissions').mockResolvedValue(page([submission({ audioUrl: 'https://files.example/old.mp3', durationSeconds: 1000 })]))
    const fresh = vi.spyOn(practiceApi, 'getSubmission').mockResolvedValue(submission({ audioUrl: 'https://files.example/fresh.mp3', durationSeconds: 1000 }))
    vi.mocked(practiceApi.listAssignments).mockResolvedValue({
      items: [{ id: 'as-1', songId: 's1', title: 'Tập bè Tenor', scope: 'all', dueDate: '2026-10-20T12:00:00Z', skillIds: [], memberIds: [], materialIds: ['m1'], fromMeasure: 9, toMeasure: 16 }],
      pageNumber: 1, pageSize: 100, totalCount: 1, totalPages: 1,
    })
    vi.spyOn(songsApi, 'getSong').mockResolvedValue({ id: 's1', title: 'Trời Cao' } as never)
    vi.spyOn(songsApi, 'listMaterials').mockResolvedValue([
      { id: 'm1', kind: 'rehearsalMaterial', title: 'tenor.mid', fileName: 'tenor.mid', fileSizeBytes: 1, fileRevision: 1, targetSkillId: null, targetSkillName: null, url: 'https://files.example/tenor.mid', lyricsText: null, createdAt: '2026-10-01T00:00:00Z' },
    ] as never)
    vi.spyOn(practiceApi, 'scoreSubmission').mockResolvedValue({
      score: 82, pitchScore: 85, rhythmScore: 75, coveragePercent: 90, trackName: 'Tenor',
      issues: [{ startSeconds: 12.4, endSeconds: 17.2, kind: 'Flat', amount: 0.5 }],
    })
    renderPractice()

    // Beside the member in the queue and at the head of the review: what was practised.
    const panel = within(await screen.findByRole('complementary', { name: 'Nghe và nhận xét bản thu của Giuse Vũ Đình Khôi' }))
    expect(await panel.findByText(/Trời Cao · Ô nhịp 9–16/)).toBeInTheDocument()
    expect(screen.getAllByText(/Trời Cao · Ô nhịp 9–16/)).toHaveLength(2)
    expect(fresh).toHaveBeenCalledWith('sub-1')
    // A MIDI reference has no measures to cut the passage from: the whole song plays.
    expect(await panel.findByText('Bản mẫu · tenor.mid · cả bài')).toBeInTheDocument()

    // The plain player: a stretch still plays from its start.
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
    fireEvent.click(panel.getByRole('button', { name: 'Đánh giá tự động' }))
    const stretch = await panel.findByRole('button', { name: '00:12–00:18: thấp 0,5 nửa cung' })
    const audio = await waitFor(() => {
      const element = document.querySelector<HTMLAudioElement>('audio[aria-label="Bản thu của Giuse Vũ Đình Khôi"]')
      expect(element).not.toBeNull()
      return element as HTMLAudioElement
    })
    expect(audio.src).toBe('https://files.example/fresh.mp3')
    fireEvent.click(stretch)
    expect(audio.currentTime).toBe(12.4)
    expect(play).toHaveBeenCalled()
  })

  it('opens one clear review action and records an "Đạt" decision', async () => {
    vi.spyOn(practiceApi, 'listSubmissions').mockResolvedValue(page([submission()]))
    vi.spyOn(practiceApi, 'getSubmission').mockResolvedValue(submission())
    const review = vi.spyOn(practiceApi, 'reviewSubmission').mockResolvedValue()
    renderPractice()

    fireEvent.click(await screen.findByRole('button', { name: 'Nghe và nhận xét bản thu của Giuse Vũ Đình Khôi' }))
    const panel = await screen.findByRole('complementary', { name: 'Nghe và nhận xét bản thu của Giuse Vũ Đình Khôi' })
    fireEvent.click(await within(panel).findByRole('button', { name: 'Đạt yêu cầu' }))
    await waitFor(() => expect(review).toHaveBeenCalledWith('sub-1', { result: 'passed' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Đã nhận xét: Đạt yêu cầu')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('requires a comment for "Cần chỉnh sửa" and records the review', async () => {
    vi.spyOn(practiceApi, 'listSubmissions').mockResolvedValue(page([submission()]))
    vi.spyOn(practiceApi, 'getSubmission').mockResolvedValue(submission())
    const review = vi.spyOn(practiceApi, 'reviewSubmission').mockResolvedValue()
    renderPractice()

    fireEvent.click(await screen.findByRole('button', { name: 'Nghe và nhận xét bản thu của Giuse Vũ Đình Khôi' }))
    const dialog = await screen.findByRole('complementary', { name: /^Nghe và nhận xét bản thu của / })
    expect(await within(dialog).findByLabelText('Bản thu của Giuse Vũ Đình Khôi')).toBeInTheDocument()
    // "Cần chỉnh sửa" without a comment is refused in place.
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cần tập thêm' }))
    expect(await within(dialog).findByText('Vui lòng nhập nhận xét khi cần tập thêm.')).toBeInTheDocument()
    expect(review).not.toHaveBeenCalled()

    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Nhận xét' }), { target: { value: ' Giữ nhịp ổn định hơn. ' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cần tập thêm' }))
    await waitFor(() =>
      expect(review).toHaveBeenCalledWith('sub-1', { result: 'needsRevision', comment: 'Giữ nhịp ổn định hơn.' }),
    )
  })

  it('plays the assignment\'s reference, its passage only, picked as the backend picks it', async () => {
    vi.spyOn(practiceApi, 'listSubmissions').mockResolvedValue(page([submission()]))
    vi.spyOn(practiceApi, 'getSubmission').mockResolvedValue(submission())
    vi.mocked(practiceApi.listAssignments).mockResolvedValue({
      items: [{ id: 'as-1', songId: 's1', title: 'Tập bè Tenor', scope: 'all', dueDate: '2026-10-20T12:00:00Z', skillIds: [], memberIds: [], materialIds: ['pdf', 'x1'], fromMeasure: 2, toMeasure: 3 }],
      pageNumber: 1, pageSize: 100, totalCount: 1, totalPages: 1,
    })
    vi.spyOn(songsApi, 'getSong').mockResolvedValue({ id: 's1', title: 'Trời Cao' } as never)
    const material = (id: string, kind: 'sheetMusic' | 'interactiveScore', fileName: string) => ({ id, kind, title: fileName, fileName, fileSizeBytes: 1, fileRevision: 2, targetSkillId: null, targetSkillName: null, url: 'https://files.example/' + fileName, lyricsText: null, createdAt: '2026-10-01T00:00:00Z' })
    vi.spyOn(songsApi, 'listMaterials').mockResolvedValue([material('pdf', 'sheetMusic', 'a.pdf'), material('x1', 'interactiveScore', 'a.mxl')])
    vi.spyOn(songsApi, 'getScoreOutline').mockResolvedValue({
      revision: 2, measureCount: 3, parts: [], notes: [],
      measures: [{ measure: 1, start: 0, end: 4 }, { measure: 2, start: 4, end: 8 }, { measure: 3, start: 8, end: 12 }],
    })
    const links = vi.spyOn(songsApi, 'getInteractiveScore').mockResolvedValue({ revision: 2, audioUrl: 'https://files.example/a.wav' } as never)
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
    renderPractice()

    const panel = within(await screen.findByRole('complementary', { name: 'Nghe và nhận xét bản thu của Giuse Vũ Đình Khôi' }))
    expect(await panel.findByText('Bản mẫu · a.mxl · Ô nhịp 2–3')).toBeInTheDocument()
    fireEvent.click(await panel.findByRole('button', { name: 'Phát bản mẫu Ô nhịp 2–3' }))
    await waitFor(() => expect(links).toHaveBeenCalledWith('x1'))
    const audio = await waitFor(() => {
      const element = document.querySelector<HTMLAudioElement>('audio[src="https://files.example/a.wav"]')
      expect(element).not.toBeNull()
      return element as HTMLAudioElement
    })
    expect(audio.currentTime).toBe(4)
  })

  const assignmentPage = (items: object[]) => ({ items, pageNumber: 1, pageSize: 100, totalCount: items.length, totalPages: 1 }) as never
  const asg = (fields: object) => ({ id: 'as-1', title: 'Tập bè Tenor', scope: 'all', dueDate: '2026-10-20T12:00:00Z', skillIds: [], memberIds: [], ...fields })
  const material = (id: string, kind: 'sheetMusic' | 'interactiveScore' | 'sampleAudio', fileName: string, fileRevision = 2) => ({ id, kind, title: fileName, fileName, fileSizeBytes: 1, fileRevision, targetSkillId: null, targetSkillName: null, url: 'https://files.example/' + fileName, lyricsText: null, createdAt: '2026-10-01T00:00:00Z' })
  const openPanel = async () => within(await screen.findByRole('complementary', { name: 'Nghe và nhận xét bản thu của Giuse Vũ Đình Khôi' }))

  it('says what is not known of the song: none attached, the song unreadable, the assignment unknown', async () => {
    vi.spyOn(practiceApi, 'listSubmissions').mockResolvedValue(page([
      submission(),
      submission({ id: 'sub-2', assignmentId: 'as-2', memberName: 'Anna Mai' }),
      submission({ id: 'sub-3', assignmentId: 'gone', memberName: 'Phêrô Tâm' }),
    ]))
    vi.spyOn(practiceApi, 'getSubmission').mockResolvedValue(submission())
    vi.mocked(practiceApi.listAssignments).mockResolvedValue(assignmentPage([asg({}), asg({ id: 'as-2', songId: 's9' })]))
    // A 4xx is not retried, so the answer comes at once.
    vi.spyOn(songsApi, 'getSong').mockRejectedValue(new ApiError(403, undefined))
    renderPractice()

    const panel = await openPanel()
    expect(await panel.findByText('Chưa gắn bài hát')).toBeInTheDocument()
    expect(panel.getByText('Bài tập không gắn bài hát nên không có bản mẫu để so.')).toBeInTheDocument()
    expect(await screen.findByText('Không đọc được tên bài hát')).toBeInTheDocument()
    expect(screen.getByText('Không đọc được bài hát')).toBeInTheDocument()
  })

  it('says the song is loading rather than missing while the assignments load', async () => {
    vi.spyOn(practiceApi, 'listSubmissions').mockResolvedValue(page([submission()]))
    vi.spyOn(practiceApi, 'getSubmission').mockResolvedValue(submission())
    vi.mocked(practiceApi.listAssignments).mockReturnValue(new Promise(() => undefined))
    renderPractice()
    const panel = await openPanel()
    expect(await panel.findAllByText('Đang tải bài hát…')).not.toHaveLength(0)
    expect(panel.getByText('Đang tìm bản mẫu…')).toBeInTheDocument()
    expect(screen.queryByText('Chưa gắn bài hát')).toBeNull()
  })

  it('plays the whole reference when the score was replaced after the passage was chosen', async () => {
    vi.spyOn(practiceApi, 'listSubmissions').mockResolvedValue(page([submission()]))
    vi.spyOn(practiceApi, 'getSubmission').mockResolvedValue(submission())
    vi.mocked(practiceApi.listAssignments).mockResolvedValue(assignmentPage([asg({ songId: 's1', materialIds: ['x1'], fromMeasure: 2, toMeasure: 3, referenceMaterialId: 'x1', referenceFileRevision: 1 })]))
    vi.spyOn(songsApi, 'getSong').mockResolvedValue({ id: 's1', title: 'Trời Cao' } as never)
    vi.spyOn(songsApi, 'listMaterials').mockResolvedValue([material('x1', 'interactiveScore', 'a.mxl', 2)])
    const outline = vi.spyOn(songsApi, 'getScoreOutline')
    vi.spyOn(songsApi, 'getInteractiveScore').mockResolvedValue({ revision: 2, audioUrl: 'https://files.example/a.wav' } as never)
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
    renderPractice()

    const panel = await openPanel()
    expect(await panel.findByText('Bản mẫu · a.mxl · cả bài (bản nhạc đã được thay sau khi chọn đoạn tập)')).toBeInTheDocument()
    fireEvent.click(panel.getByRole('button', { name: 'Phát bản mẫu' }))
    const audio = await waitFor(() => {
      const element = document.querySelector<HTMLAudioElement>('audio[src="https://files.example/a.wav"]')
      expect(element).not.toBeNull()
      return element as HTMLAudioElement
    })
    expect(audio.currentTime).toBe(0)
    expect(outline).not.toHaveBeenCalled()
  })

  it('plays the whole reference, and says so, when the measures of the passage cannot be read', async () => {
    vi.spyOn(practiceApi, 'listSubmissions').mockResolvedValue(page([submission()]))
    vi.spyOn(practiceApi, 'getSubmission').mockResolvedValue(submission())
    vi.mocked(practiceApi.listAssignments).mockResolvedValue(assignmentPage([asg({ songId: 's1', materialIds: ['x1'], fromMeasure: 40, toMeasure: 42 })]))
    vi.spyOn(songsApi, 'getSong').mockResolvedValue({ id: 's1', title: 'Trời Cao' } as never)
    vi.spyOn(songsApi, 'listMaterials').mockResolvedValue([material('x1', 'interactiveScore', 'a.mxl')])
    vi.spyOn(songsApi, 'getScoreOutline').mockResolvedValue({ revision: 2, measureCount: 1, parts: [], notes: [], measures: [{ measure: 1, start: 0, end: 4 }] })
    renderPractice()

    const panel = await openPanel()
    expect(await panel.findByText('Bản mẫu · a.mxl · cả bài (không đọc được ô nhịp 40–42)')).toBeInTheDocument()
    expect(panel.getByRole('button', { name: 'Phát bản mẫu' })).toBeInTheDocument()
  })

  it('takes the reference the assignment names, a MIDI file played from its rendered audio', async () => {
    vi.spyOn(practiceApi, 'listSubmissions').mockResolvedValue(page([submission()]))
    vi.spyOn(practiceApi, 'getSubmission').mockResolvedValue(submission())
    vi.mocked(practiceApi.listAssignments).mockResolvedValue(assignmentPage([asg({ songId: 's1', materialIds: ['m1', 'm2'], referenceMaterialId: 'm2' })]))
    vi.spyOn(songsApi, 'getSong').mockResolvedValue({ id: 's1', title: 'Trời Cao' } as never)
    vi.spyOn(songsApi, 'listMaterials').mockResolvedValue([material('m1', 'sampleAudio', 'alto.mid'), material('m2', 'sampleAudio', 'tenor.mid')])
    const playback = vi.spyOn(songsApi, 'getPlaybackAudioUrl').mockResolvedValue('https://files.example/tenor.wav')
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
    renderPractice()

    const panel = await openPanel()
    expect(await panel.findByText('Bản mẫu · tenor.mid · cả bài')).toBeInTheDocument()
    fireEvent.click(panel.getByRole('button', { name: 'Phát bản mẫu' }))
    await waitFor(() => expect(playback).toHaveBeenCalledWith('m2'))
  })

  it('says when the assignment has no MIDI or MusicXML to compare with, an audio file being no reference', async () => {
    vi.spyOn(practiceApi, 'listSubmissions').mockResolvedValue(page([submission()]))
    vi.spyOn(practiceApi, 'getSubmission').mockResolvedValue(submission())
    vi.mocked(practiceApi.listAssignments).mockResolvedValue(assignmentPage([asg({ songId: 's1', materialIds: ['a1'] })]))
    vi.spyOn(songsApi, 'getSong').mockResolvedValue({ id: 's1', title: 'Trời Cao' } as never)
    vi.spyOn(songsApi, 'listMaterials').mockResolvedValue([material('a1', 'sampleAudio', 'mau.mp3')])
    const score = vi.spyOn(practiceApi, 'scoreSubmission')
    renderPractice()
    const panel = await openPanel()
    expect(await panel.findByText('Bài tập chưa có bản MIDI hoặc MusicXML làm bản mẫu.')).toBeInTheDocument()
    // The backend would refuse (PRACTICE_REFERENCE_MISSING): no invitation to try, and a button that cannot.
    expect(panel.getByRole('button', { name: 'Đánh giá tự động' })).toBeDisabled()
    expect(panel.getByText('Gắn bản MIDI hoặc MusicXML vào bài tập để đánh giá tự động.')).toBeInTheDocument()
    expect(panel.queryByText('Bấm Đánh giá tự động để tô các đoạn lệch lên bản thu.')).not.toBeInTheDocument()
    expect(score).not.toHaveBeenCalled()
  })

  it('scores a submission automatically on request, for reference only', async () => {
    vi.spyOn(practiceApi, 'listSubmissions').mockResolvedValue(page([submission()]))
    vi.spyOn(practiceApi, 'getSubmission').mockResolvedValue(submission())
    const score = vi
      .spyOn(practiceApi, 'scoreSubmission')
      .mockResolvedValue({
        score: 82,
        pitchScore: 85,
        rhythmScore: 75,
        coveragePercent: 90,
        trackName: 'Tenor',
        issues: [{ startSeconds: 12.4, endSeconds: 17.2, kind: 'Flat', amount: 0.5 }],
        aiComment: 'Câu đầu hơi thấp, nên tập lại đoạn 0:12.',
      })
    renderPractice()

    fireEvent.click(await screen.findByRole('button', { name: 'Nghe và nhận xét bản thu của Giuse Vũ Đình Khôi' }))
    const dialog = await screen.findByRole('complementary', { name: /^Nghe và nhận xét bản thu của / })
    // Nothing is scored until asked: the server analyses the audio each time.
    expect(score).not.toHaveBeenCalled()
    fireEvent.click(await within(dialog).findByRole('button', { name: 'Đánh giá tự động' }))

    await waitFor(() => expect(score).toHaveBeenCalledWith('sub-1'))
    expect(await within(dialog).findByText('82/100')).toBeInTheDocument()
    const tiles = [...dialog.querySelectorAll('.hm-score-tile')].map((tile) => tile.textContent)
    expect(tiles.slice(1)).toEqual(['Cao độ85', 'Nhịp75', 'Hát được90%'])
    expect(within(dialog).getByText('Chấm theo bè Tenor')).toBeInTheDocument()
    // BE d721092: the worst stretches and the AI's advice.
    expect(within(dialog).getByRole('button', { name: '00:12–00:18: thấp 0,5 nửa cung' })).toBeInTheDocument()
    expect(within(dialog).getByText('Nhận xét của AI:')).toBeInTheDocument()
    expect(within(dialog).getByText(/Câu đầu hơi thấp, nên tập lại đoạn 0:12\./)).toBeInTheDocument()
    expect(within(dialog).queryByText(/chỉ khớp/)).toBeNull()
    expect(within(dialog).queryByText(/không có nhận xét AI/)).toBeNull()
    expect(within(dialog).getByRole('button', { name: 'Đánh giá lại' })).toBeInTheDocument()
  })

  it('does not present the score of a recording matching little of the reference as a result', async () => {
    vi.spyOn(practiceApi, 'listSubmissions').mockResolvedValue(page([submission()]))
    vi.spyOn(practiceApi, 'getSubmission').mockResolvedValue(submission())
    // A 6-second recording: since BE 886a94d the total is weighted by the coverage.
    const answer = { score: 2, pitchScore: 40, rhythmScore: 11, coveragePercent: 6, trackName: 'P1', isTrackVoicePartUnknown: true, matchedTrackName: null, aiComment: null, aiCommentError: 'AI_QUOTA_EXCEEDED' }
    vi.spyOn(practiceApi, 'scoreSubmission')
      .mockResolvedValueOnce(answer)
      .mockResolvedValueOnce({ ...answer, score: 31, coveragePercent: 30, trackName: 'Tenor', isTrackVoicePartUnknown: false, matchedTrackName: 'P2', aiCommentError: 'EXTERNAL_AI_FAILED' })
    renderPractice()

    fireEvent.click(await screen.findByRole('button', { name: 'Nghe và nhận xét bản thu của Giuse Vũ Đình Khôi' }))
    const dialog = within(await screen.findByRole('complementary', { name: /^Nghe và nhận xét bản thu của / }))
    fireEvent.click(await dialog.findByRole('button', { name: 'Đánh giá tự động' }))

    expect(await dialog.findByText(/^Bản thu chỉ khớp 6% phần được chấm nên điểm thấp\./)).toBeInTheDocument()
    // Shown in grey under "Điểm tham khảo", never counted up as a result.
    expect(dialog.getByText('Điểm tham khảo').closest('.hm-score-tile')).toHaveTextContent('Điểm tham khảo2/100')
    expect(dialog.getByText('Chưa xác định được bè trong bản nhạc, nên điểm có thể không theo đúng bè của ca viên.')).toBeInTheDocument()
    expect(dialog.queryByText(/bè P1/)).toBeNull()
    expect(dialog.getByText('Lần này không có nhận xét AI: đã hết lượt dùng AI.')).toBeInTheDocument()

    fireEvent.click(dialog.getByRole('button', { name: 'Đánh giá lại' }))
    expect(await dialog.findByText('31/100')).toBeInTheDocument()
    expect(dialog.queryByText(/chỉ khớp/)).toBeNull()
    expect(dialog.queryByText(/Chưa xác định được bè/)).toBeNull()
    expect(dialog.getByText('Lần này không có nhận xét AI: AI đang gián đoạn, vui lòng thử lại sau.')).toBeInTheDocument()
    expect(dialog.getByText('Có vẻ ca viên đang hát theo bè khác, không phải bè Tenor.')).toBeInTheDocument()
  })

  it('scores an instrument by its chords and names a key shift as a warning, not a stretch (BE efb7e02)', async () => {
    vi.spyOn(practiceApi, 'listSubmissions').mockResolvedValue(page([submission()]))
    vi.spyOn(practiceApi, 'getSubmission').mockResolvedValue(submission())
    vi.spyOn(practiceApi, 'scoreSubmission').mockResolvedValue({
      score: 76,
      pitchScore: null,
      chordScore: 80,
      rhythmScore: 70,
      coveragePercent: 95,
      trackName: null,
      recordingKind: 'Instrument',
      issues: [
        { startSeconds: 0, endSeconds: 92.4, kind: 'KeyShift', amount: -2 },
        { startSeconds: 20, endSeconds: 25, kind: 'WrongChord', amount: 40 },
        { startSeconds: 30, endSeconds: 33.2, kind: 'Stopped', amount: 3.2 },
      ],
    })
    renderPractice()

    fireEvent.click(await screen.findByRole('button', { name: 'Nghe và nhận xét bản thu của Giuse Vũ Đình Khôi' }))
    const dialog = within(await screen.findByRole('complementary', { name: /^Nghe và nhận xét bản thu của / }))
    fireEvent.click(await dialog.findByRole('button', { name: 'Đánh giá tự động' }))

    expect(await dialog.findByText('Hợp âm')).toBeInTheDocument()
    expect(dialog.getByText('Chơi được').closest('.hm-score-tile')).toHaveTextContent('Chơi được95%')
    expect(dialog.queryByText(/null/)).toBeNull()
    expect(dialog.getByText('Cả bản thu thấp hơn bản mẫu 2 nửa cung. Điểm không bị trừ vì lệch tông.')).toBeInTheDocument()
    expect(dialog.getAllByRole('listitem').map((item) => item.textContent)).toEqual(
      expect.arrayContaining(['00:20–00:25: sai 40% hợp âm', '00:30–00:34: dừng 3,2 giây']),
    )
    expect(dialog.queryByText(/^00:00–/)).toBeNull()
  })

  it('warns when the member sings another part, and says an "Khác" assignment is not scored (BE 2e36915)', async () => {
    vi.spyOn(practiceApi, 'listSubmissions').mockResolvedValue(page([submission()]))
    vi.spyOn(practiceApi, 'getSubmission').mockResolvedValue(submission())
    vi.spyOn(practiceApi, 'scoreSubmission')
      .mockResolvedValueOnce({
        score: 41,
        pitchScore: 35,
        rhythmScore: 55,
        coveragePercent: 90,
        trackName: 'Tenor',
        recordingKind: 'Vocal',
        matchedTrackName: 'Bass',
        issues: [{ startSeconds: 0, endSeconds: 60, kind: 'WrongPart', amount: 30 }],
      })
      .mockRejectedValueOnce(new ApiError(422, { code: 'PRACTICE_SCORING_NOT_APPLICABLE' }))
    renderPractice()

    fireEvent.click(await screen.findByRole('button', { name: 'Nghe và nhận xét bản thu của Giuse Vũ Đình Khôi' }))
    const dialog = within(await screen.findByRole('complementary', { name: /^Nghe và nhận xét bản thu của / }))
    fireEvent.click(await dialog.findByRole('button', { name: 'Đánh giá tự động' }))
    expect(await dialog.findByText('Có vẻ ca viên đang hát theo bè Bass, không phải bè Tenor.')).toBeInTheDocument()
    expect(dialog.queryByRole('list', { name: 'Đoạn lệch so với bản mẫu' })).toBeNull()

    fireEvent.click(await dialog.findByRole('button', { name: 'Đánh giá lại' }))
    expect(await dialog.findByText('Bài tập loại “Khác” không đánh giá tự động. Hãy nghe và nhận xét như bình thường.')).toBeInTheDocument()
  })

  it('explains why a recording cannot be scored, and scores again on request', async () => {
    vi.spyOn(practiceApi, 'listSubmissions').mockResolvedValue(page([submission()]))
    vi.spyOn(practiceApi, 'getSubmission').mockResolvedValue(submission())
    const score = vi
      .spyOn(practiceApi, 'scoreSubmission')
      .mockRejectedValueOnce(new ApiError(422, { code: 'PRACTICE_AUDIO_UNREADABLE' }))
      .mockRejectedValueOnce(new ApiError(422, { code: 'PRACTICE_REFERENCE_MISSING' }))
      .mockResolvedValueOnce({ score: 64, pitchScore: 60, rhythmScore: 73, coveragePercent: 70, trackName: 'Bass' })
    renderPractice()

    fireEvent.click(await screen.findByRole('button', { name: 'Nghe và nhận xét bản thu của Giuse Vũ Đình Khôi' }))
    const dialog = await screen.findByRole('complementary', { name: /^Nghe và nhận xét bản thu của / })
    const scoreButton = await within(dialog).findByRole('button', { name: 'Đánh giá tự động' })

    fireEvent.click(scoreButton)
    expect(
      await within(dialog).findByText('Không đánh giá tự động được: bản thu không đọc được hoặc có quá ít âm thanh.'),
    ).toBeInTheDocument()

    await waitFor(() => expect(scoreButton).toBeEnabled())
    fireEvent.click(scoreButton)
    expect(await within(dialog).findByText('Không đánh giá tự động được: bài tập chưa gắn bản mẫu MIDI hoặc MusicXML.')).toBeInTheDocument()
    expect(within(dialog).queryByText(/bản thu không đọc được/)).toBeNull()

    await waitFor(() => expect(scoreButton).toBeEnabled())
    fireEvent.click(scoreButton)
    expect(await within(dialog).findByText('64/100')).toBeInTheDocument()
    expect(within(dialog).queryByText(/Không đánh giá tự động được/)).toBeNull()
    expect(score).toHaveBeenCalledTimes(3)
  })

  it('does not carry a score over to another submission', async () => {
    const other = submission({ id: 'sub-2', memberName: 'Anna Đặng Thị Mai' })
    vi.spyOn(practiceApi, 'listSubmissions').mockResolvedValue(page([submission(), other]))
    vi.spyOn(practiceApi, 'getSubmission').mockImplementation(async (id) => (id === 'sub-2' ? other : submission()))
    vi.spyOn(practiceApi, 'scoreSubmission').mockResolvedValue({
      score: 82,
      pitchScore: 85,
      rhythmScore: 75,
      coveragePercent: 90,
      trackName: 'Tenor',
    })
    renderPractice()

    fireEvent.click(await screen.findByRole('button', { name: 'Nghe và nhận xét bản thu của Giuse Vũ Đình Khôi' }))
    let dialog = await screen.findByRole('complementary', { name: /^Nghe và nhận xét bản thu của / })
    fireEvent.click(await within(dialog).findByRole('button', { name: 'Đánh giá tự động' }))
    expect(await within(dialog).findByText('82/100')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Nghe và nhận xét bản thu của Anna Đặng Thị Mai' }))
    dialog = await screen.findByRole('complementary', { name: /^Nghe và nhận xét bản thu của / })
    expect(await within(dialog).findByLabelText('Bản thu của Anna Đặng Thị Mai')).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Đánh giá tự động' })).toBeInTheDocument()
    expect(within(dialog).queryByText(/\/100$/)).toBeNull()
  })

  it('shows the first submission beside the queue, and after a decision moves on to the next', async () => {
    const other = submission({ id: 'sub-2', memberName: 'Anna Đặng Thị Mai' })
    vi.spyOn(practiceApi, 'listSubmissions').mockResolvedValue(page([submission(), other]))
    vi.spyOn(practiceApi, 'getSubmission').mockImplementation(async (id) => (id === 'sub-2' ? other : submission()))
    const review = vi.spyOn(practiceApi, 'reviewSubmission').mockResolvedValue()
    renderPractice()

    const panel = await screen.findByRole('complementary', { name: 'Nghe và nhận xét bản thu của Giuse Vũ Đình Khôi' })
    fireEvent.click(await within(panel).findByRole('button', { name: 'Đạt yêu cầu' }))
    await waitFor(() => expect(review).toHaveBeenCalledWith('sub-1', { result: 'passed', comment: undefined }))
    // The decision shows in place, then the next one is picked.
    expect(await screen.findByRole('status')).toHaveTextContent('Đã nhận xét: Đạt yêu cầu')
    expect(await screen.findByRole('complementary', { name: 'Nghe và nhận xét bản thu của Anna Đặng Thị Mai' }, { timeout: 3000 })).toBeInTheDocument()
  })

  it('marks the open row, switches by the name, and keeps the decision in the fixed footer', async () => {
    const other = submission({ id: 'sub-2', memberName: 'Anna Đặng Thị Mai' })
    vi.spyOn(practiceApi, 'listSubmissions').mockResolvedValue(page([submission(), other]))
    vi.spyOn(practiceApi, 'getSubmission').mockImplementation(async (id) => (id === 'sub-2' ? other : submission()))
    renderPractice()

    await screen.findByRole('complementary', { name: 'Nghe và nhận xét bản thu của Giuse Vũ Đình Khôi' })
    const open = screen.getByRole('button', { name: 'Nghe và nhận xét bản thu của Giuse Vũ Đình Khôi' })
    expect(open).toHaveAttribute('aria-current', 'true')
    expect(screen.getByRole('button', { name: 'Nghe và nhận xét bản thu của Anna Đặng Thị Mai' })).not.toHaveAttribute('aria-current')
    // The decision buttons sit in the panel's fixed footer, outside the scrolling body.
    const panel = screen.getByRole('complementary', { name: 'Nghe và nhận xét bản thu của Giuse Vũ Đình Khôi' })
    expect(within(panel).getByRole('button', { name: 'Đạt yêu cầu' }).closest('.hm-review-panel__foot')).not.toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Nghe và nhận xét bản thu của Anna Đặng Thị Mai' }))
    expect(await screen.findByRole('complementary', { name: 'Nghe và nhận xét bản thu của Anna Đặng Thị Mai' })).toBeInTheDocument()
  })

  it('lays the assignment form out as a workbench with the summary and send button beside it', async () => {
    vi.spyOn(practiceApi, 'listSubmissions').mockResolvedValue(page([]))
    renderPractice('/director/practice/new')

    const send = await screen.findByRole('button', { name: /Giao bài tập/ })
    const summary = screen.getByRole('region', { name: 'Kiểm tra trước khi giao' }).closest('.hm-assign-summary')
    expect(summary).not.toBeNull()
    expect(summary).toContainElement(send)
    expect(summary?.parentElement).toHaveClass('hm-split', 'hm-split--assign')
    expect(screen.queryByText(/không bắt buộc/)).toBeNull()
    // Nothing chosen yet: muted words, not a bare dash.
    expect(within(summary as HTMLElement).getAllByText('Chưa chọn').length).toBeGreaterThan(0)
    expect(within(summary as HTMLElement).queryByText('—')).toBeNull()
  })

  it('does not send the moment mark alone as the comment when "Đạt" is chosen instead', async () => {
    vi.spyOn(practiceApi, 'listSubmissions').mockResolvedValue(page([submission()]))
    vi.spyOn(practiceApi, 'getSubmission').mockResolvedValue(submission())
    const review = vi.spyOn(practiceApi, 'reviewSubmission').mockResolvedValue()
    renderPractice()

    fireEvent.click(await screen.findByRole('button', { name: 'Nghe và nhận xét bản thu của Giuse Vũ Đình Khôi' }))
    const dialog = await screen.findByRole('complementary', { name: /^Nghe và nhận xét bản thu của / })
    // What the row fills in when the recording was paused at 0:12.
    fireEvent.change(await within(dialog).findByRole('textbox', { name: 'Nhận xét' }), { target: { value: '[0:12] ' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Đạt yêu cầu' }))

    await waitFor(() => expect(review).toHaveBeenCalledWith('sub-1', { result: 'passed', comment: undefined }))
  })

  it('adds a comment to a reviewed submission without changing its result', async () => {
    const reviewed = submission({
      status: 'needsRevision',
      feedbacks: [
        { id: 'f1', result: 'needsRevision', comment: 'Lên cao hơn ở điệp khúc.', reviewerName: 'Ca trưởng', reviewedAt: '2026-10-10T03:00:00Z' },
      ],
    })
    vi.spyOn(practiceApi, 'listSubmissions').mockResolvedValue(page([reviewed]))
    vi.spyOn(practiceApi, 'getSubmission').mockResolvedValue(reviewed)
    const comment = vi.spyOn(practiceApi, 'commentSubmission').mockResolvedValue()
    renderPractice()

    fireEvent.click(await screen.findByRole('button', { name: 'Xem nhận xét bản thu của Giuse Vũ Đình Khôi' }))
    const dialog = await screen.findByRole('complementary', { name: /^Nghe và nhận xét bản thu của / })
    expect(await within(dialog).findByText('Lên cao hơn ở điệp khúc.')).toBeInTheDocument()
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Nhận xét' }), { target: { value: 'Nghe thêm bản mẫu.' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Gửi nhận xét' }))

    await waitFor(() => expect(comment).toHaveBeenCalledWith('sub-1', { comment: 'Nghe thêm bản mẫu.', result: undefined }))
  })

  // The two form tests below find fields by label instead of `getByRole`/`findByRole` with a name: the role query works out
  // the accessible name of every candidate through jsdom's getComputedStyle against Ant Design's injected rules (over 100 ms
  // a call, repeated at every `findByRole` poll), which made them the slowest of the file under load (3 s against 1.5 s).
  // The role a query would also prove is read straight off the element found by label (a tag, a type or an attribute), once
  // per kind of control, so a control that stopped being a radio, check box, combobox or text box still fails here.
  it('asks for the choir and the skills of a skill-group assignment before giving it', async () => {
    vi.spyOn(choirsApi, 'listChoirs').mockResolvedValue([
      { id: 'c1', name: 'Ca đoàn Cecilia', isActive: true },
      { id: 'c2', name: 'Ca đoàn Giuse', isActive: true },
    ])
    vi.spyOn(practiceApi, 'listSubmissions').mockResolvedValue(page([]))
    const create = vi.spyOn(practiceApi, 'createAssignment')
    renderPractice()

    fireEvent.click(await screen.findByRole('button', { name: /Giao bài tập/ }))
    const title = await screen.findByLabelText('Tiêu đề')
    expect(title.matches('input:not([type]), input[type="text"], textarea')).toBe(true)
    fireEvent.change(title, { target: { value: 'Tập bè Tenor' } })
    const bySkill = screen.getByLabelText('Theo kỹ năng')
    expect(bySkill).toHaveAttribute('type', 'radio')
    fireEvent.click(bySkill)
    expect(await screen.findByLabelText('Kỹ năng')).toHaveAttribute('role', 'combobox')
    fireEvent.click(screen.getByRole('button', { name: /Giao bài tập/ }))

    expect(await screen.findByText('Vui lòng chọn ca đoàn.')).toBeInTheDocument()
    expect(await screen.findByText('Vui lòng chọn hạn gửi bản thu.')).toBeInTheDocument()
    expect(await screen.findByText('Vui lòng chọn ít nhất một kỹ năng.')).toBeInTheDocument()
    expect(create).not.toHaveBeenCalled()
  })

  it('attaches several materials of the song to the assignment', async () => {
    const material = (id: string, kind: 'sheetMusic' | 'sampleAudio', title: string, fileName: string) => ({
      id, kind, title, fileName, fileSizeBytes: 1, fileRevision: 1, targetSkillId: null, targetSkillName: null, url: `https://files.example/${fileName}`, lyricsText: null, createdAt: '2026-10-01T00:00:00Z',
    })
    vi.spyOn(choirsApi, 'listChoirs').mockResolvedValue([{ id: 'c1', name: 'Ca đoàn Cecilia', isActive: true }])
    vi.spyOn(songsApi, 'listSongs').mockResolvedValue({
      items: [{ id: 's1', title: 'Con Bước Lên Bàn Thờ' }] as never,
      pageNumber: 1,
      pageSize: 100,
      totalCount: 1,
      totalPages: 1,
    })
    vi.spyOn(songsApi, 'listMaterials').mockResolvedValue([
      material('m1', 'sheetMusic', 'Bản nhạc', 'con-buoc.pdf'),
      material('m2', 'sampleAudio', 'Âm thanh mẫu', 'con-buoc.mp3'),
    ])
    vi.spyOn(practiceApi, 'listSubmissions').mockResolvedValue(page([]))
    const create = vi.spyOn(practiceApi, 'createAssignment').mockResolvedValue()
    renderPractice()

    fireEvent.click(await screen.findByRole('button', { name: /Giao bài tập/ }))
    const choir = await screen.findByLabelText('Ca đoàn')
    expect(choir).toHaveAttribute('role', 'combobox')
    expect(await screen.findByTitle('Ca đoàn Cecilia')).toBeInTheDocument()
    // Reset keeps a default that arrived after Ant Design Form read its initialValues.
    fireEvent.click(screen.getByRole('button', { name: 'Xoá nội dung' }))
    expect(screen.getByTitle('Ca đoàn Cecilia')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Tiêu đề'), { target: { value: 'Tập bài nhập lễ' } })
    const song = screen.getByLabelText('Bài hát')
    expect(song).toHaveAttribute('role', 'combobox')
    fireEvent.mouseDown(song)
    fireEvent.click(await screen.findByTitle('Con Bước Lên Bàn Thờ'))
    const sheet = await screen.findByLabelText(/^Bản nhạc/)
    expect(sheet).toHaveAttribute('type', 'checkbox')
    fireEvent.click(sheet)
    const audio = screen.getByLabelText(/^Âm thanh mẫu/)
    expect(audio).toHaveAttribute('type', 'checkbox')
    fireEvent.click(audio)
    // BE efb7e02: the kind decides the automatic scoring; "Không chỉ định" unless the Director says.
    expect(screen.getByRole('radio', { name: 'Không chỉ định' })).toBeChecked()
    fireEvent.click(screen.getByRole('radio', { name: 'Nhạc cụ' }))
    const due = screen.getByPlaceholderText('Chọn ngày giờ')
    fireEvent.mouseDown(due)
    fireEvent.change(due, { target: { value: '20/12/2030 18:00' } })
    fireEvent.keyDown(due, { key: 'Enter' })
    fireEvent.click(screen.getByRole('button', { name: /Giao bài tập/ }))

    await waitFor(() => expect(create).toHaveBeenCalled())
    expect(create.mock.calls[0][0]).toMatchObject({ choirId: 'c1', songId: 's1', materialIds: ['m1', 'm2'], kind: 'Instrument' })
  })

  it('offers MIDI and MusicXML materials as downloads, not as a tab to open', async () => {
    const material = (id: string, kind: 'sheetMusic' | 'interactiveScore' | 'rehearsalMaterial', title: string, fileName: string) => ({
      id, kind, title, fileName, fileSizeBytes: 1, fileRevision: 1, targetSkillId: null, targetSkillName: null, url: `https://files.example/${fileName}`, lyricsText: null, createdAt: '2026-10-01T00:00:00Z',
    })
    vi.spyOn(choirsApi, 'listChoirs').mockResolvedValue([{ id: 'c1', name: 'Ca đoàn Cecilia', isActive: true }])
    vi.spyOn(songsApi, 'listSongs').mockResolvedValue({
      items: [{ id: 's1', title: 'Con Bước Lên Bàn Thờ' }] as never,
      pageNumber: 1,
      pageSize: 100,
      totalCount: 1,
      totalPages: 1,
    })
    vi.spyOn(songsApi, 'listMaterials').mockResolvedValue([
      material('m1', 'sheetMusic', 'Bản nhạc', 'con-buoc.pdf'),
      material('m2', 'interactiveScore', 'Bản tương tác', 'con-buoc.mxl'),
      material('m3', 'rehearsalMaterial', 'Nốt tập', 'tap.mid'),
    ])
    vi.spyOn(practiceApi, 'listSubmissions').mockResolvedValue(page([]))
    renderPractice()

    fireEvent.click(await screen.findByRole('button', { name: /Giao bài tập/ }))
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Bài hát' }))
    fireEvent.click(await screen.findByTitle('Con Bước Lên Bàn Thờ'))

    for (const title of ['Bản tương tác', 'Nốt tập']) {
      const download = await screen.findByRole('link', { name: `Tải xuống ${title}` })
      expect(download).not.toHaveAttribute('target')
    }
    expect(screen.getByRole('link', { name: 'Mở Bản nhạc (thẻ mới)' })).toHaveAttribute('target', '_blank')
  })

  it('searches the song library on the server, so a song beyond the first page can be given', async () => {
    const listSongs = vi.mocked(songsApi.listSongs)
    vi.spyOn(practiceApi, 'listSubmissions').mockResolvedValue(page([]))
    renderPractice()

    fireEvent.click(await screen.findByRole('button', { name: /Giao bài tập/ }))
    fireEvent.change(screen.getByRole('combobox', { name: 'Bài hát' }), { target: { value: 'Xin Vâng' } })

    await waitFor(() => expect(listSongs).toHaveBeenCalledWith({ search: 'Xin Vâng' }, { pageNumber: 1, pageSize: 50 }))
  })

  it('shows the readiness of each member for the chosen upcoming event', async () => {
    vi.spyOn(practiceApi, 'listSubmissions').mockResolvedValue(page([]))
    vi.mocked(programsApi.listPrograms).mockResolvedValue(
      programPage({ id: 'ev-1', date: '2026-10-18', time: '08:00:00', eventName: 'Lễ Chúa Nhật', locationName: 'Nhà thờ chính' }),
    )
    const progress = vi.spyOn(practiceApi, 'listPreparationProgress').mockResolvedValue([
      {
        memberId: 'm1',
        fullName: 'Maria Trần Thị Lan',
        participationStatus: 'confirmed',
        rehearsalsHeld: 3,
        rehearsalsAttended: 2,
        assignmentsTotal: 0,
        assignmentsPassed: 0,
        assignmentsOverdue: 0,
      },
    ])
    renderPractice()

    fireEvent.click(screen.getByRole('tab', { name: 'Tiến độ chuẩn bị' }))

    // Auto-selects the nearest upcoming program instead of showing an empty prompt.
    expect(await screen.findByText('Maria Trần Thị Lan')).toBeInTheDocument()
    expect(progress).toHaveBeenCalledWith('ev-1')
    expect(screen.getByText('Sẽ tham gia')).toBeInTheDocument()
    expect(screen.getByText('2/3')).toBeInTheDocument()
    // No assignment given: an explicit muted label instead of a bare dash, and 0/0 is not counted as "all passed".
    expect(screen.getByText('Chưa giao')).toBeInTheDocument()
    const chips = screen.getByRole('status', { name: 'Tóm tắt tiến độ chuẩn bị' })
    expect(chips).toHaveTextContent('Đã xác nhận: 1/1 đã mời')
    expect(chips).toHaveTextContent('Chưa giao bài tập')
    expect(chips).toHaveTextContent('Quá hạn: 0 ca viên')
  })

  it('counts readiness chips only over members invited or given assignments', async () => {
    vi.spyOn(practiceApi, 'listSubmissions').mockResolvedValue(page([]))
    vi.mocked(programsApi.listPrograms).mockResolvedValue(
      programPage({ id: 'ev-1', date: '2026-10-18', time: '08:00:00', eventName: 'Lễ Chúa Nhật', locationName: 'Nhà thờ chính' }),
    )
    const row = { rehearsalsHeld: 0, rehearsalsAttended: 0, assignmentsOverdue: 0 }
    vi.spyOn(practiceApi, 'listPreparationProgress').mockResolvedValue([
      { ...row, memberId: 'm1', fullName: 'A', participationStatus: 'confirmed', assignmentsTotal: 2, assignmentsPassed: 2 },
      { ...row, memberId: 'm2', fullName: 'B', participationStatus: 'invited', assignmentsTotal: 2, assignmentsPassed: 1, assignmentsOverdue: 1 },
      { ...row, memberId: 'm3', fullName: 'C', assignmentsTotal: 0, assignmentsPassed: 0 },
    ])
    renderPractice('/director/practice?programId=ev-1')

    const chips = await screen.findByRole('status', { name: 'Tóm tắt tiến độ chuẩn bị' })
    expect(chips).toHaveTextContent('Đã xác nhận: 1/2 đã mời')
    expect(chips).toHaveTextContent('Đạt đủ bài tập: 1/2 được giao')
    expect(chips).toHaveTextContent('Quá hạn: 1 ca viên')
    // The Lễ filter already names the program: no separate banner, and the header leads back to it.
    expect(screen.queryByRole('region', { name: 'Lễ đang chọn' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Về chi tiết lễ' })).toBeInTheDocument()
  })

  it('lists the assignments given and opens the submissions of one', async () => {
    vi.spyOn(practiceApi, 'listSubmissions').mockResolvedValue(page([]))
    vi.mocked(programsApi.listPrograms).mockResolvedValue(
      programPage({ id: 'e1', date: '2026-10-25', time: '08:00:00', eventName: 'Lễ Bổn mạng', locationName: 'Nhà thờ' }),
    )
    const assignments = vi.spyOn(practiceApi, 'listAssignments').mockResolvedValue({
      items: [
        { id: 'as-1', eventId: 'e1', songId: 's1', fromMeasure: 9, toMeasure: 16, title: 'Tập bè Tenor', scope: 'skillGroup', dueDate: '2026-10-20T12:00:00Z', skillIds: ['k-tenor'], memberIds: [] },
        { id: 'as-2', eventId: 'old', title: 'Ôn Thánh Vịnh', scope: 'all', dueDate: '2026-09-20T12:00:00Z', skillIds: [], memberIds: [] },
      ],
      pageNumber: 1,
      pageSize: 20,
      totalCount: 2,
      totalPages: 1,
    })
    const submissions = vi.spyOn(practiceApi, 'listAssignmentSubmissions').mockResolvedValue(page([submission()]))
    vi.spyOn(songsApi, 'getSong').mockResolvedValue({ id: 's1', title: 'Trời Cao' } as never)
    renderPractice()

    fireEvent.click(await screen.findByRole('tab', { name: 'Bài tập đã giao' }))
    expect(await screen.findByText('Tập bè Tenor')).toBeInTheDocument()
    // The song and the passage of each assignment; one without a song says so.
    expect(await screen.findByText('Trời Cao')).toBeInTheDocument()
    expect(screen.getByText('Ô nhịp 9–16')).toBeInTheDocument()
    expect(screen.getByText('Không gắn bài hát')).toBeInTheDocument()
    expect(assignments).toHaveBeenCalledWith(undefined, { pageNumber: 1, pageSize: 20 }, { songId: undefined, choirId: undefined, skillId: undefined, keyword: '' })
    expect(screen.getByText('1 kỹ năng')).toBeInTheDocument()
    expect(await screen.findByText(/Lễ Bổn mạng · 25\/10\/2026/)).toBeInTheDocument()
    expect(screen.getByText('Lễ đã qua')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Xem chi tiết Tập bè Tenor' }))
    // ViewDrawer with the edit and withdraw actions of BE B59 (PUT / DELETE api/practice-assignments/{id}).
    const drawer = await screen.findByRole('dialog', { name: 'Chi tiết bài tập' })
    expect(within(drawer).getAllByRole('button', { name: 'Đóng' }).length).toBeGreaterThan(0)
    expect(within(drawer).getByRole('button', { name: 'Sửa' })).toBeInTheDocument()
    expect(within(drawer).getByRole('button', { name: 'Gỡ bài tập' })).toBeInTheDocument()
    expect(await screen.findByText('Giuse Vũ Đình Khôi')).toBeInTheDocument()
    expect(submissions).toHaveBeenCalledWith('as-1', undefined, { pageNumber: 1, pageSize: 20 }, '')
    await pickStatus(drawer, 'Chờ nghe')
    await waitFor(() => expect(submissions).toHaveBeenCalledWith('as-1', 'submitted', { pageNumber: 1, pageSize: 20 }, ''))
  })

  it('withdraws an assignment from its detail, and explains why one with submissions stays (B59)', async () => {
    const assignment = { id: 'as-9', title: 'Tập Bánh Hằng Sống', scope: 'all' as const, dueDate: '2099-12-04T10:00:00Z', skillIds: [], memberIds: [] }
    vi.spyOn(practiceApi, 'listAssignments').mockResolvedValue({ items: [assignment], pageNumber: 1, pageSize: 20, totalCount: 1, totalPages: 1 })
    vi.spyOn(practiceApi, 'listAssignmentSubmissions').mockResolvedValue({ items: [], pageNumber: 1, pageSize: 20, totalCount: 0, totalPages: 0 })
    const remove = vi
      .spyOn(practiceApi, 'deleteAssignment')
      .mockRejectedValueOnce(new ApiError(409, { code: 'PRACTICE_ASSIGNMENT_HAS_SUBMISSIONS' }))
      .mockResolvedValueOnce()
    renderPractice('/director/practice?tab=assignments')

    fireEvent.click(await screen.findByRole('button', { name: 'Xem chi tiết Tập Bánh Hằng Sống' }))
    const withdraw = async () => {
      fireEvent.click(await screen.findByRole('button', { name: 'Gỡ bài tập' }))
      const dialog = (await screen.findAllByText('Gỡ bài tập “Tập Bánh Hằng Sống”?'))[0].closest('.ant-modal') as HTMLElement
      fireEvent.click(within(dialog).getByRole('button', { name: 'Gỡ bài tập' }))
    }
    await withdraw()
    expect(await screen.findByText('Bài tập đã có ca viên gửi bản thu nên không gỡ được.')).toBeInTheDocument()
    await withdraw()
    await waitFor(() => expect(remove).toHaveBeenCalledTimes(2))
    expect(await screen.findByText('Đã gỡ bài tập.')).toBeInTheDocument()
    expect(remove).toHaveBeenLastCalledWith('as-9')
  })

  it('matches choir members by voice-part skill even when the select shows the Vietnamese label', async () => {
    vi.spyOn(choirsApi, 'listChoirs').mockResolvedValue([{ id: 'c1', name: 'Ca đoàn Cecilia', isActive: true }])
    vi.spyOn(choirsApi, 'listMembersOfChoir').mockResolvedValue([
      { memberId: 'm1', fullName: 'Giuse Vũ Đình Khôi', email: 'khoi@giaoxu.org', joinedDate: '2025-01-01' },
    ])
    vi.spyOn(membersApi, 'listAllChoirMembers').mockResolvedValue([
      { id: 'm1', fullName: 'Giuse Vũ Đình Khôi', skills: ['Tenor'] },
    ])
    vi.spyOn(practiceApi, 'listSubmissions').mockResolvedValue(page([]))
    const create = vi.spyOn(practiceApi, 'createAssignment').mockResolvedValue()
    renderPractice('/director/practice/new')

    fireEvent.change(await screen.findByLabelText('Tiêu đề'), { target: { value: 'Tập bè Nam cao' } })
    fireEvent.click(screen.getByLabelText('Theo kỹ năng'))
    const skillSelect = await screen.findByLabelText('Kỹ năng')
    fireEvent.mouseDown(skillSelect)
    fireEvent.click(await screen.findByTitle('Nam cao'))
    const due = screen.getByPlaceholderText('Chọn ngày giờ')
    fireEvent.mouseDown(due)
    fireEvent.change(due, { target: { value: '20/12/2030 18:00' } })
    fireEvent.keyDown(due, { key: 'Enter' })

    expect(await screen.findByText('1 ca viên có kỹ năng Nam cao')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Giao bài cho 1 ca viên/ }))

    await waitFor(() => expect(create).toHaveBeenCalled())
    expect(create.mock.calls[0][0]).toMatchObject({ choirId: 'c1', scope: 'skillGroup', skillIds: ['k-tenor'] })
  })

  it('neither offers nor counts a member who no longer serves (MEMBER_NOT_FOUND for the whole request, audit C-1)', async () => {
    vi.spyOn(choirsApi, 'listChoirs').mockResolvedValue([{ id: 'c1', name: 'Ca đoàn Cecilia', isActive: true }])
    vi.spyOn(choirsApi, 'listMembersOfChoir').mockResolvedValue([
      { memberId: 'm1', fullName: 'Giuse Vũ Đình Khôi', email: 'khoi@giaoxu.org', joinedDate: '2025-01-01', status: 'Active' },
      { memberId: 'm2', fullName: 'Phêrô Lê Văn Nghỉ', email: 'nghi@giaoxu.org', joinedDate: '2024-01-01', status: 'Inactive' },
    ])
    vi.spyOn(practiceApi, 'listSubmissions').mockResolvedValue(page([]))
    renderPractice('/director/practice/new')

    // The whole choir is one member, not two.
    expect(await screen.findByText('1 ca viên (cả ca đoàn)')).toBeInTheDocument()
    fireEvent.click(screen.getByLabelText('Từng ca viên'))
    fireEvent.mouseDown(await screen.findByLabelText('Ca viên'))
    expect(await screen.findByTitle('Giuse Vũ Đình Khôi')).toBeInTheDocument()
    expect(screen.queryByTitle('Phêrô Lê Văn Nghỉ')).toBeNull()
  })

  it('asks before leaving the assignment page with choices made, and keeps them on Ở lại (audit F-3)', async () => {
    vi.spyOn(practiceApi, 'listSubmissions').mockResolvedValue(page([]))
    renderPractice('/director/practice/new')

    fireEvent.change(await screen.findByLabelText('Tiêu đề'), { target: { value: 'Tập bè Bass' } })
    fireEvent.click(screen.getByRole('button', { name: 'Hủy' }))
    expect(await screen.findByText('Rời khỏi trang giao bài?')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Ở lại' }))
    expect(screen.getByLabelText('Tiêu đề')).toHaveValue('Tập bè Bass')
  })

  it('parses assignment dueDate without Z as UTC when opening the edit drawer', async () => {
    const assignment = {
      id: 'as-utc',
      title: 'Bài tập UTC',
      scope: 'all' as const,
      kind: 'Vocal' as const,
      dueDate: '2099-12-01T10:00:00',
      skillIds: [],
      memberIds: [],
    }
    vi.spyOn(practiceApi, 'listSubmissions').mockResolvedValue(page([]))
    vi.spyOn(practiceApi, 'listAssignments').mockResolvedValue({ items: [assignment], pageNumber: 1, pageSize: 20, totalCount: 1, totalPages: 1 })
    vi.spyOn(practiceApi, 'listAssignmentSubmissions').mockResolvedValue(page([]))
    const update = vi.spyOn(practiceApi, 'updateAssignment').mockResolvedValue()
    renderPractice('/director/practice?tab=assignments')

    fireEvent.click(await screen.findByRole('button', { name: 'Xem chi tiết Bài tập UTC' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Sửa' }))
    expect(await screen.findByRole('radio', { name: 'Giọng hát' })).toBeChecked()
    fireEvent.click(screen.getByRole('radio', { name: 'Khác' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Lưu thay đổi' }))

    await waitFor(() =>
      expect(update).toHaveBeenCalledWith('as-utc', {
        kind: 'Other',
        title: 'Bài tập UTC',
        instruction: undefined,
        dueDate: '2099-12-01T10:00:00.000Z',
      }),
    )
  })

  describe('passage of a MusicXML score (BE bf904ac, B91)', () => {
    const score = { id: 'x1', kind: 'interactiveScore' as const, title: 'Bản MusicXML', fileName: 'a.mxl', fileSizeBytes: 1, fileRevision: 2, targetSkillId: null, targetSkillName: null, url: 'https://files.example/a.mxl', lyricsText: null, createdAt: '2026-10-01T00:00:00Z' }
    const assignment = {
      id: 'as-p', songId: 's1', title: 'Tập điệp khúc', scope: 'all' as const, kind: 'Vocal' as const, dueDate: '2099-12-01T10:00:00Z',
      skillIds: [], memberIds: [], materialIds: ['x1'], fromMeasure: 5, toMeasure: 12, referenceMaterialId: 'x1', referenceFileRevision: 2,
    }
    const saved = { title: 'Tập điệp khúc', instruction: undefined, kind: 'Vocal', dueDate: '2099-12-01T10:00:00.000Z' }

    beforeEach(() => {
      vi.spyOn(songsApi, 'listMaterials').mockResolvedValue([score])
      vi.spyOn(songsApi, 'getScoreOutline').mockResolvedValue({ revision: 2, measureCount: 40, parts: [], measures: [], notes: [] })
      vi.spyOn(practiceApi, 'listSubmissions').mockResolvedValue(page([]))
      vi.spyOn(practiceApi, 'listAssignmentSubmissions').mockResolvedValue(page([]))
    })

    const openEdit = async (fields: object = {}) => {
      vi.spyOn(practiceApi, 'listAssignments').mockResolvedValue({ items: [{ ...assignment, ...fields }], pageNumber: 1, pageSize: 20, totalCount: 1, totalPages: 1 })
      const update = vi.spyOn(practiceApi, 'updateAssignment').mockResolvedValue()
      renderPractice('/director/practice?tab=assignments')
      fireEvent.click(await screen.findByRole('button', { name: 'Xem chi tiết Tập điệp khúc' }))
      fireEvent.click(await screen.findByRole('button', { name: 'Sửa' }))
      const from = await screen.findByLabelText('Đoạn tập từ ô nhịp')
      await screen.findByText(/^Bản nhạc có 40 ô nhịp/)
      return { update, from, to: screen.getByLabelText('Đến ô nhịp'), save: () => fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' })) }
    }

    it('gives an assignment on a passage, once a score is attached', async () => {
      vi.spyOn(choirsApi, 'listChoirs').mockResolvedValue([{ id: 'c1', name: 'Ca đoàn Cecilia', isActive: true }])
      vi.spyOn(songsApi, 'getSong').mockResolvedValue({ id: 's1', title: 'Con Bước Lên Bàn Thờ' } as never)
      const create = vi.spyOn(practiceApi, 'createAssignment').mockResolvedValue()
      renderPractice('/director/practice/new?songId=s1')

      expect(await screen.findByTitle('Ca đoàn Cecilia')).toBeInTheDocument()
      const attach = await screen.findByLabelText(/^Bản MusicXML/)
      expect(screen.queryByLabelText('Đoạn tập từ ô nhịp')).toBeNull()
      fireEvent.click(attach)
      fireEvent.change(await screen.findByLabelText('Đoạn tập từ ô nhịp'), { target: { value: '8' } })
      fireEvent.change(screen.getByLabelText('Tiêu đề'), { target: { value: 'Tập điệp khúc' } })
      const due = screen.getByPlaceholderText('Chọn ngày giờ')
      fireEvent.mouseDown(due)
      fireEvent.change(due, { target: { value: '20/12/2030 18:00' } })
      fireEvent.keyDown(due, { key: 'Enter' })
      fireEvent.click(screen.getByRole('button', { name: /Giao bài tập/ }))
      expect(await screen.findByText('Vui lòng nhập ô nhịp kết thúc.')).toBeInTheDocument()
      expect(create).not.toHaveBeenCalled()

      fireEvent.change(screen.getByLabelText('Đến ô nhịp'), { target: { value: '16' } })
      expect(await screen.findByText('Ô nhịp 8–16')).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: /Giao bài tập/ }))
      await waitFor(() => expect(create).toHaveBeenCalled())
      expect(create.mock.calls[0][0]).toMatchObject({ materialIds: ['x1'], fromMeasure: 8, toMeasure: 16, referenceMaterialId: 'x1' })
    })

    it('does not send an unchanged passage, which the backend refuses once someone submitted', async () => {
      const { update, save } = await openEdit()
      expect(screen.getByText(/· Ô nhịp 5–12$/)).toBeInTheDocument()
      save()
      await waitFor(() => expect(update).toHaveBeenCalledWith('as-p', saved))
    })

    it('sends a changed passage, and asks for the whole song when both ends are emptied', async () => {
      const { update, from, to, save } = await openEdit()
      fireEvent.change(to, { target: { value: '20' } })
      save()
      await waitFor(() => expect(update).toHaveBeenCalledWith('as-p', { ...saved, fromMeasure: 5, toMeasure: 20, referenceMaterialId: 'x1' }))
      update.mockClear()
      cleanup()

      const again = await openEdit()
      expect(from).not.toBeInTheDocument()
      fireEvent.change(again.from, { target: { value: '' } })
      fireEvent.change(again.to, { target: { value: '' } })
      again.save()
      await waitFor(() => expect(again.update).toHaveBeenCalledWith('as-p', { ...saved, clearPassage: true }))
    })

    it('edits a second assignment with its own values, not those of the one edited before', async () => {
      const other = { ...assignment, id: 'as-q', title: 'Tập Thánh vịnh', fromMeasure: null, toMeasure: null, referenceMaterialId: null, referenceFileRevision: null }
      vi.spyOn(practiceApi, 'listAssignments').mockResolvedValue({ items: [assignment, other], pageNumber: 1, pageSize: 20, totalCount: 2, totalPages: 1 })
      const update = vi.spyOn(practiceApi, 'updateAssignment').mockResolvedValue()
      renderPractice('/director/practice?tab=assignments')
      for (const title of ['Tập điệp khúc', 'Tập Thánh vịnh']) {
        fireEvent.click(await screen.findByRole('button', { name: `Xem chi tiết ${title}` }))
        fireEvent.click(await screen.findByRole('button', { name: 'Sửa' }))
        expect(await screen.findByLabelText('Tiêu đề')).toHaveValue(title)
        await screen.findByText(/^Bản nhạc có 40 ô nhịp/)
        fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      }
      expect(update.mock.calls).toEqual([['as-p', saved], ['as-q', { ...saved, title: 'Tập Thánh vịnh' }]])
    })

    it('sends the passage again when the score file was replaced since', async () => {
      const { update, save } = await openEdit({ referenceFileRevision: 1 })
      expect(screen.getByText(/^Bản nhạc đã được thay sau khi chọn đoạn tập/)).toBeInTheDocument()
      save()
      await waitFor(() => expect(update).toHaveBeenCalledWith('as-p', { ...saved, fromMeasure: 5, toMeasure: 12, referenceMaterialId: 'x1' }))
    })
  })

  describe('map of weak passages (BE ee471be, B95)', () => {
    const stat = (measure: number, affected: number, issues = {}) => ({ measure, coveredMemberCount: 4, affectedMemberCount: affected, errorRate: affected * 25, issues })

    beforeEach(() => {
      vi.spyOn(practiceApi, 'listSubmissions').mockResolvedValue(page([]))
      vi.spyOn(songsApi, 'getSong').mockResolvedValue({ id: 's1', title: 'Con Bước Lên Bàn Thờ' } as never)
      vi.spyOn(songsApi, 'listMaterials').mockResolvedValue([{ id: 'x1', kind: 'interactiveScore' as const, title: 'Bản MusicXML', fileName: 'a.mxl', fileSizeBytes: 1, fileRevision: 2, targetSkillId: null, targetSkillName: null, url: 'https://files.example/a.mxl', lyricsText: null, createdAt: '2026-10-01T00:00:00Z' }])
      vi.spyOn(songsApi, 'getScoreOutline').mockResolvedValue({ revision: 2, measureCount: 8, parts: [], measures: [], notes: [] })
      vi.spyOn(categoriesApi, 'listLookup').mockResolvedValue([
        { id: 'k-alto', name: 'Nữ trầm', categoryId: vocalSkillCategoryId },
        { id: 'k-organ', name: 'Đàn organ', categoryId: instrumentSkillCategoryId },
      ])
    })

    const openMap = async () => {
      renderPractice('/director/practice?tab=weak&songId=s1')
      expect(await screen.findByRole('heading', { name: 'Chọn một bè' })).toBeInTheDocument()
      fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Bè' }))
      expect(screen.queryByTitle('Đàn organ')).toBeNull()
      fireEvent.click(await screen.findByTitle('Nữ trầm'))
    }

    it('joins neighbouring weak measures into passages, the worst first, and marks those without enough members', async () => {
      const read = vi.spyOn(practiceApi, 'getMeasureStatistics').mockResolvedValue({
        skillName: 'Nữ trầm', fileRevision: 2, minimumMemberCount: 3,
        measures: [stat(1, 0), stat(2, 2, { flat: 2 }), stat(3, 2, { flat: 1, rushing: 1 }), stat(4, 1, { sharp: 1 }), stat(6, 3, { dragging: 3 })],
      })
      await openMap()

      expect(await screen.findByText('Ô nhịp 6')).toBeInTheDocument()
      expect(read).toHaveBeenCalledWith({ songId: 's1', materialId: 'x1', fileRevision: 2, skillId: 'k-alto' })
      const passages = screen.getByText('Ô nhịp 6').closest('ol') as HTMLElement
      expect(within(passages).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
        'Ô nhịp 675% ca viên hát lệch', 'Ô nhịp 2–3Ô nặng nhất: 50% ca viên hát lệch',
      ])
      const map = await screen.findByRole('list', { name: 'Bản đồ ô nhịp' })
      await waitFor(() => expect(within(map).getAllByRole('listitem')).toHaveLength(8))
      expect(within(map).getByLabelText('Ô nhịp 3: 2/4 ca viên lệch (50%) · hát thấp 1, nhanh 1')).toHaveClass('is-half')
      expect(within(map).getByLabelText('Ô nhịp 1: 0/4 ca viên lệch (0%)')).toHaveClass('is-none')
      // Nobody strays and not enough members are not the same thing.
      expect(within(map).getByLabelText('Ô nhịp 5: chưa đủ 3 ca viên hát')).toHaveClass('is-unknown')

      fireEvent.click(screen.getByRole('radio', { name: 'Bảng' }))
      expect(await screen.findByText('3/4 (75%)')).toBeInTheDocument()
    })

    it('draws the notes of the voice part only, frames the weak passage and plays the score over it', async () => {
      vi.mocked(songsApi.listMaterials).mockResolvedValue([{ id: 'x1', kind: 'interactiveScore' as const, title: 'Bản MusicXML', fileName: 'a.mxl', fileSizeBytes: 1, fileRevision: 2, targetSkillId: null, targetSkillName: null, url: 'https://files.example/a.mxl', lyricsText: null, createdAt: '2026-10-01T00:00:00Z', trackVoiceParts: [{ partId: 'P2', skillId: 'k-alto' }] }])
      vi.mocked(songsApi.getScoreOutline).mockResolvedValue({
        revision: 2, measureCount: 3, parts: [{ id: 'P1', name: 'Soprano' }, { id: 'P2', name: 'Alto' }],
        measures: [{ measure: 1, start: 0, end: 4 }, { measure: 2, start: 4, end: 8 }, { measure: 3, start: 8, end: 12 }],
        notes: [
          { partId: 'P1', pitch: 72, start: 0, duration: 4 },
          { partId: 'P2', pitch: 60, start: 0, duration: 2 },
          // Tied over the bar line: drawn in both measures.
          { partId: 'P2', pitch: 64, start: 2, duration: 4 },
        ],
      })
      vi.spyOn(practiceApi, 'getMeasureStatistics').mockResolvedValue({
        skillName: 'Nữ trầm', fileRevision: 2, minimumMemberCount: 3, measures: [stat(1, 0), stat(2, 3, { flat: 3 })],
      })
      const links = vi.spyOn(songsApi, 'getInteractiveScore').mockResolvedValue({ revision: 2, audioUrl: 'https://files.example/a.wav' } as never)
      const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
      await openMap()

      const map = await screen.findByRole('list', { name: 'Bản đồ ô nhịp' })
      const notesOf = (name: RegExp) => [...within(map).getByLabelText(name).querySelectorAll<HTMLElement>('.hm-strip__note')]
      await waitFor(() => expect(notesOf(/^Ô nhịp 1:/)).toHaveLength(2))
      expect(notesOf(/^Ô nhịp 1:/).map(({ style }) => style.left)).toEqual(['0%', '50%'])
      expect(notesOf(/^Ô nhịp 2:/)).toHaveLength(1)
      expect(notesOf(/^Ô nhịp 2:/)[0]).toHaveClass('is-most')
      expect(within(map).getByLabelText(/^Ô nhịp 2:/)).toHaveClass('is-weak-single')
      expect(within(map).getByLabelText(/^Ô nhịp 3: chưa đủ/)).not.toHaveClass('is-weak')

      fireEvent.click(screen.getByRole('button', { name: 'Nghe mẫu Ô nhịp 2' }))
      await waitFor(() => expect(play).toHaveBeenCalled())
      expect(links).toHaveBeenCalledWith('x1')
      const audio = document.querySelector('audio') as HTMLAudioElement
      expect(audio.src).toBe('https://files.example/a.wav')
      expect(audio.currentTime).toBe(4)

      // Asked to play is not playing yet: the button waits for the sound.
      fireEvent.play(audio)
      expect(screen.queryByRole('button', { name: 'Tạm dừng Ô nhịp 2' })).toBeNull()
      fireEvent.playing(audio)
      expect(screen.getByRole('button', { name: 'Tạm dừng Ô nhịp 2' })).toBeInTheDocument()

      // The passage ends at its last measure, not at the end of the song.
      const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined)
      vi.spyOn(audio, 'paused', 'get').mockReturnValue(false)
      audio.currentTime = 6
      fireEvent.timeUpdate(audio)
      expect(pause).not.toHaveBeenCalled()
      expect(notesOf(/^Ô nhịp 2:/)[0]).not.toHaveClass('is-ahead')
      audio.currentTime = 8
      fireEvent.timeUpdate(audio)
      expect(pause).toHaveBeenCalled()
    })

    it('does not play the audio of a score replaced meanwhile', async () => {
      vi.mocked(songsApi.listMaterials).mockResolvedValue([{ id: 'x1', kind: 'interactiveScore' as const, title: 'Bản MusicXML', fileName: 'a.mxl', fileSizeBytes: 1, fileRevision: 2, targetSkillId: null, targetSkillName: null, url: 'https://files.example/a.mxl', lyricsText: null, createdAt: '2026-10-01T00:00:00Z', trackVoiceParts: [{ partId: 'P1', skillId: 'k-alto' }] }])
      vi.mocked(songsApi.getScoreOutline).mockResolvedValue({
        revision: 2, measureCount: 1, parts: [{ id: 'P1', name: 'Alto' }], measures: [{ measure: 1, start: 0, end: 4 }], notes: [{ partId: 'P1', pitch: 60, start: 0, duration: 4 }],
      })
      vi.spyOn(practiceApi, 'getMeasureStatistics').mockResolvedValue({ skillName: 'Nữ trầm', fileRevision: 2, minimumMemberCount: 3, measures: [stat(1, 0)] })
      vi.spyOn(songsApi, 'getInteractiveScore').mockResolvedValue({ revision: 3, audioUrl: 'https://files.example/new.wav' } as never)
      const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
      await openMap()
      fireEvent.click(await screen.findByRole('button', { name: 'Nghe mẫu' }))
      expect(await screen.findByText('Không thể phát bản nhạc mẫu. Vui lòng thử lại.')).toBeInTheDocument()
      expect(play).not.toHaveBeenCalled()
    })

    it('says what is missing when no measure has enough members', async () => {
      vi.spyOn(practiceApi, 'getMeasureStatistics').mockResolvedValue({ skillName: 'Nữ trầm', fileRevision: 2, minimumMemberCount: 3, measures: [] })
      await openMap()
      expect(await screen.findByRole('heading', { name: 'Chưa đủ dữ liệu cho bè này' })).toBeInTheDocument()
      expect(screen.getByText(/^Cần ít nhất 3 ca viên cùng bè/)).toBeInTheDocument()
    })
  })
})

describe('PracticePage review, second round', () => {
  const assignmentPage = (items: object[], pageNumber = 1, totalPages = 1, pageSize = 100) => ({ items, pageNumber, pageSize, totalCount: items.length, totalPages }) as never
  const asg = (fields: object) => ({ id: 'as-1', title: 'Tập bè Tenor', scope: 'all', dueDate: '2026-10-20T12:00:00Z', skillIds: [], memberIds: [], ...fields })
  const scoreMaterial = { id: 'x1', kind: 'interactiveScore' as const, title: 'a.mxl', fileName: 'a.mxl', fileSizeBytes: 1, fileRevision: 2, targetSkillId: null, targetSkillName: null, url: 'https://files.example/a.mxl', lyricsText: null, createdAt: '2026-10-01T00:00:00Z' }
  const panelOf = async (name: string) => within(await screen.findByRole('complementary', { name: `Nghe và nhận xét bản thu của ${name}` }))
  const audioWithSource = (src: string) =>
    waitFor(() => {
      const element = document.querySelector<HTMLAudioElement>(`audio[src="${src}"]`)
      expect(element).not.toBeNull()
      return element as HTMLAudioElement
    })

  it('reads every page of the assignments and asks for a song once however many recordings use it', async () => {
    vi.spyOn(practiceApi, 'listSubmissions').mockResolvedValue(page([
      submission({ assignmentId: 'as-150' }),
      submission({ id: 'sub-2', assignmentId: 'as-150', memberName: 'Anna Mai' }),
    ]))
    vi.spyOn(practiceApi, 'getSubmission').mockResolvedValue(submission({ assignmentId: 'as-150' }))
    vi.mocked(practiceApi.listAssignments).mockImplementation(async (_event, page) =>
      page.pageNumber === 1 ? assignmentPage([asg({})], 1, 2) : assignmentPage([asg({ id: 'as-150', songId: 's1' })], 2, 2),
    )
    const getSong = vi.spyOn(songsApi, 'getSong').mockResolvedValue({ id: 's1', title: 'Trời Cao' } as never)
    renderPractice()

    expect(await screen.findAllByText('Trời Cao')).toHaveLength(3)
    expect(getSong).toHaveBeenCalledTimes(1)
  })

  it('names a reviewed recording "Xem nhận xét", the name being a real button the keyboard reaches', async () => {
    const reviewed = submission({ status: 'passed', feedbacks: [{ id: 'f1', result: 'passed', comment: 'Tốt', reviewerName: 'An', reviewedAt: '2026-10-11T02:00:00Z' }] })
    vi.spyOn(practiceApi, 'listSubmissions').mockResolvedValue(page([reviewed]))
    vi.spyOn(practiceApi, 'getSubmission').mockResolvedValue(reviewed)
    renderPractice()
    const open = await screen.findByRole('button', { name: 'Xem nhận xét bản thu của Giuse Vũ Đình Khôi' })
    expect(open.tagName).toBe('BUTTON')
    expect(open).toHaveTextContent('Giuse Vũ Đình Khôi')
  })

  it('asks for every status with "Tất cả" and starts again from page 1', async () => {
    const list = vi.spyOn(practiceApi, 'listSubmissions').mockResolvedValue({ ...page([submission()]), totalCount: 45, totalPages: 3 })
    vi.spyOn(practiceApi, 'getSubmission').mockResolvedValue(submission())
    renderPractice()
    await screen.findByRole('complementary', { name: /Giuse Vũ Đình Khôi/ })
    fireEvent.click(document.querySelector('.hm-review-queue .ant-pagination-next') as HTMLElement)
    await waitFor(() => expect(list).toHaveBeenLastCalledWith('submitted', { pageNumber: 2, pageSize: 20 }, expect.anything()))
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Trạng thái' }))
    fireEvent.click(await screen.findByTitle('Tất cả'))
    await waitFor(() => expect(list).toHaveBeenLastCalledWith(undefined, { pageNumber: 1, pageSize: 20 }, expect.anything()))
  })

  it('shows the error of a recording that cannot be read, with no player', async () => {
    vi.spyOn(practiceApi, 'listSubmissions').mockResolvedValue(page([submission()]))
    vi.spyOn(practiceApi, 'getSubmission').mockRejectedValue(new ApiError(404, undefined))
    renderPractice()
    const panel = await panelOf('Giuse Vũ Đình Khôi').catch(() => within(screen.getByRole('complementary', { name: 'Nghe và nhận xét' })))
    expect(await panel.findByRole('heading', { name: 'Không thể tải bản thu' })).toBeInTheDocument()
    expect(document.querySelector('.hm-recording')).toBeNull()
  })

  it('says the length is unknown when the app did not report it', async () => {
    vi.spyOn(practiceApi, 'listSubmissions').mockResolvedValue(page([submission({ durationSeconds: null })]))
    vi.spyOn(practiceApi, 'getSubmission').mockResolvedValue(submission({ durationSeconds: null }))
    renderPractice()
    expect(await (await panelOf('Giuse Vũ Đình Khôi')).findByText('Bản thu · —')).toBeInTheDocument()
  })

  it('says when the reference cannot be played, and lets it be tried again', async () => {
    vi.spyOn(practiceApi, 'listSubmissions').mockResolvedValue(page([submission()]))
    vi.spyOn(practiceApi, 'getSubmission').mockResolvedValue(submission())
    vi.mocked(practiceApi.listAssignments).mockResolvedValue(assignmentPage([asg({ songId: 's1', materialIds: ['x1'] })]))
    vi.spyOn(songsApi, 'getSong').mockResolvedValue({ id: 's1', title: 'Trời Cao' } as never)
    vi.spyOn(songsApi, 'listMaterials').mockResolvedValue([scoreMaterial])
    const links = vi.spyOn(songsApi, 'getInteractiveScore').mockRejectedValueOnce(new ApiError(503, undefined)).mockResolvedValue({ revision: 2, audioUrl: 'https://files.example/a.wav' } as never)
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
    renderPractice()

    const panel = await panelOf('Giuse Vũ Đình Khôi')
    fireEvent.click(await panel.findByRole('button', { name: 'Phát bản mẫu' }))
    expect(await screen.findByText('Không thể phát bản nhạc mẫu. Vui lòng thử lại.')).toBeInTheDocument()
    fireEvent.click(panel.getByRole('button', { name: 'Phát bản mẫu' }))
    await audioWithSource('https://files.example/a.wav')
    expect(links).toHaveBeenCalledTimes(2)
  })

  it('stops the reference at the end of the passage', async () => {
    vi.spyOn(practiceApi, 'listSubmissions').mockResolvedValue(page([submission()]))
    vi.spyOn(practiceApi, 'getSubmission').mockResolvedValue(submission())
    vi.mocked(practiceApi.listAssignments).mockResolvedValue(assignmentPage([asg({ songId: 's1', materialIds: ['x1'], fromMeasure: 2, toMeasure: 2 })]))
    vi.spyOn(songsApi, 'getSong').mockResolvedValue({ id: 's1', title: 'Trời Cao' } as never)
    vi.spyOn(songsApi, 'listMaterials').mockResolvedValue([scoreMaterial])
    vi.spyOn(songsApi, 'getScoreOutline').mockResolvedValue({ revision: 2, measureCount: 3, parts: [], notes: [], measures: [{ measure: 1, start: 0, end: 4 }, { measure: 2, start: 4, end: 8 }, { measure: 3, start: 8, end: 12 }] })
    vi.spyOn(songsApi, 'getInteractiveScore').mockResolvedValue({ revision: 2, audioUrl: 'https://files.example/a.wav' } as never)
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
    const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined)
    renderPractice()

    const panel = await panelOf('Giuse Vũ Đình Khôi')
    const play = await panel.findByRole('button', { name: 'Phát bản mẫu Ô nhịp 2' })
    // The button waits for the times of the measures.
    await waitFor(() => expect(play).not.toHaveClass('ant-btn-loading'))
    fireEvent.click(play)
    const audio = await audioWithSource('https://files.example/a.wav')
    expect(audio.currentTime).toBe(4)
    vi.spyOn(audio, 'paused', 'get').mockReturnValue(false)
    pause.mockClear()
    audio.currentTime = 7
    fireEvent.timeUpdate(audio)
    expect(pause.mock.contexts).not.toContain(audio)
    audio.currentTime = 8
    fireEvent.timeUpdate(audio)
    expect(pause.mock.contexts).toContain(audio)
  })

  it('treats 29% of the reference as too little, and lists no stretch for a wrong part or a key shift', async () => {
    vi.spyOn(practiceApi, 'listSubmissions').mockResolvedValue(page([submission()]))
    vi.spyOn(practiceApi, 'getSubmission').mockResolvedValue(submission())
    vi.spyOn(practiceApi, 'scoreSubmission').mockResolvedValue({
      score: 20, pitchScore: 60, rhythmScore: 50, coveragePercent: 29, trackName: 'Tenor', matchedTrackName: 'Bass',
      issues: [
        { startSeconds: 0, endSeconds: 90, kind: 'WrongPart', amount: 20 },
        { startSeconds: 0, endSeconds: 90, kind: 'KeyShift', amount: 1 },
        { startSeconds: 5, endSeconds: 9, kind: 'Stopped', amount: 4 },
      ],
    })
    renderPractice()
    const panel = await panelOf('Giuse Vũ Đình Khôi')
    fireEvent.click(await panel.findByRole('button', { name: 'Đánh giá tự động' }))
    expect(await panel.findByText(/^Bản thu chỉ khớp 29%/)).toBeInTheDocument()
    expect(panel.getByText('Điểm tham khảo')).toBeInTheDocument()
    expect(panel.getAllByRole('button', { name: /^\d\d:\d\d–/ }).map((button) => button.textContent)).toEqual(['00:05–00:09: dừng 4 giây'])
  })

  it('starts the next recording without the stretches of the one before', async () => {
    const other = submission({ id: 'sub-2', memberName: 'Anna Mai' })
    vi.spyOn(practiceApi, 'listSubmissions').mockResolvedValue(page([submission(), other]))
    vi.spyOn(practiceApi, 'getSubmission').mockImplementation(async (id) => (id === 'sub-2' ? other : submission()))
    vi.spyOn(practiceApi, 'scoreSubmission').mockResolvedValue({ score: 80, pitchScore: 80, rhythmScore: 80, coveragePercent: 90, trackName: 'Tenor', issues: [{ startSeconds: 3, endSeconds: 6, kind: 'Flat', amount: 1 }] })
    renderPractice()
    const first = await panelOf('Giuse Vũ Đình Khôi')
    fireEvent.click(await first.findByRole('button', { name: 'Đánh giá tự động' }))
    expect(await first.findByRole('button', { name: '00:03–00:06: thấp 1 nửa cung' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Nghe và nhận xét bản thu của Anna Mai' }))
    const second = await panelOf('Anna Mai')
    expect(second.queryByRole('button', { name: /^00:03–/ })).toBeNull()
    expect(second.getByText('Bấm Đánh giá tự động để tô các đoạn lệch lên bản thu.')).toBeInTheDocument()
  })

  it('says in the assignments list when a song cannot be read, and while it loads', async () => {
    vi.spyOn(practiceApi, 'listSubmissions').mockResolvedValue(page([]))
    vi.mocked(practiceApi.listAssignments).mockResolvedValue(assignmentPage([asg({ songId: 'gone' }), asg({ id: 'as-2', title: 'Ôn Kinh Hoà Bình', songId: 'slow' })], 1, 1, 20))
    vi.spyOn(songsApi, 'getSong').mockImplementation((id) => (id === 'gone' ? Promise.resolve(null) : new Promise(() => undefined)))
    renderPractice()
    fireEvent.click(await screen.findByRole('tab', { name: 'Bài tập đã giao' }))
    expect(await screen.findByText('Không đọc được tên bài hát')).toBeInTheDocument()
    expect(screen.getByText('Đang tải…')).toBeInTheDocument()
    expect(screen.getAllByText('Cả bài')).toHaveLength(2)
  })
})

describe('PracticePage review, third round', () => {
  const assignmentPage = (items: object[]) => ({ items, pageNumber: 1, pageSize: 100, totalCount: items.length, totalPages: 1 }) as never
  const asg = (fields: object) => ({ id: 'as-1', title: 'Tập bè Tenor', scope: 'all', dueDate: '2026-10-20T12:00:00Z', skillIds: [], memberIds: [], ...fields })
  const material = (id: string, kind: 'sheetMusic' | 'interactiveScore' | 'sampleAudio' | 'rehearsalMaterial', fileName: string) => ({ id, kind, title: fileName, fileName, fileSizeBytes: 1, fileRevision: 2, targetSkillId: null, targetSkillName: null, url: 'https://files.example/' + fileName, lyricsText: null, createdAt: '2026-10-01T00:00:00Z' })
  const panelOf = async (name: string) => within(await screen.findByRole('complementary', { name: `Nghe và nhận xét bản thu của ${name}` }))
  const scored = (issues: object[]) => ({ score: 80, pitchScore: 80, rhythmScore: 80, coveragePercent: 90, trackName: 'Tenor', issues }) as never
  const openOne = () => {
    vi.spyOn(practiceApi, 'listSubmissions').mockResolvedValue(page([submission()]))
    vi.spyOn(practiceApi, 'getSubmission').mockResolvedValue(submission())
  }

  it('clears the stretches of a score when scoring again fails, and says why', async () => {
    openOne()
    vi.spyOn(practiceApi, 'scoreSubmission')
      .mockResolvedValueOnce(scored([{ startSeconds: 3, endSeconds: 6, kind: 'Flat', amount: 1 }]))
      .mockRejectedValueOnce(new ApiError(409, { code: 'PRACTICE_REFERENCE_CHANGED' }))
    renderPractice()
    const panel = await panelOf('Giuse Vũ Đình Khôi')
    fireEvent.click(await panel.findByRole('button', { name: 'Đánh giá tự động' }))
    expect(await panel.findByRole('button', { name: '00:03–00:06: thấp 1 nửa cung' })).toBeInTheDocument()
    fireEvent.click(panel.getByRole('button', { name: 'Đánh giá lại' }))
    await waitFor(() => expect(panel.queryByRole('button', { name: /^00:03–/ })).toBeNull())
    expect(panel.queryByText('80/100')).toBeNull()
    expect(await panel.findByText(/./, { selector: '.ant-typography-danger' })).toBeInTheDocument()
  })

  it('scores once however quickly the button is pressed twice', async () => {
    openOne()
    let answer: (value: never) => void = () => undefined
    const score = vi.spyOn(practiceApi, 'scoreSubmission').mockReturnValue(new Promise((resolve) => (answer = resolve)))
    renderPractice()
    const panel = await panelOf('Giuse Vũ Đình Khôi')
    const button = await panel.findByRole('button', { name: 'Đánh giá tự động' })
    fireEvent.click(button)
    await waitFor(() => expect(button).toHaveClass('ant-btn-loading'))
    fireEvent.click(button)
    expect(score).toHaveBeenCalledTimes(1)
    answer(scored([]))
    expect(await panel.findByText('Không có đoạn nào lệch rõ so với bản mẫu.')).toBeInTheDocument()
  })

  it('plays a stretch without sending the review form it sits in', async () => {
    openOne()
    vi.spyOn(practiceApi, 'scoreSubmission').mockResolvedValue(scored([{ startSeconds: 3, endSeconds: 6, kind: 'Flat', amount: 1 }]))
    const review = vi.spyOn(practiceApi, 'reviewSubmission').mockResolvedValue()
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
    renderPractice()
    const panel = await panelOf('Giuse Vũ Đình Khôi')
    fireEvent.click(await panel.findByRole('button', { name: 'Đánh giá tự động' }))
    const stretch = await panel.findByRole('button', { name: '00:03–00:06: thấp 1 nửa cung' })
    expect(stretch).toHaveAttribute('type', 'button')
    fireEvent.click(stretch)
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(review).not.toHaveBeenCalled()
    expect(panel.queryByText('Vui lòng chọn kết quả.')).toBeNull()
  })

  it('shows two stretches that start at the same second, without a key clash', async () => {
    openOne()
    const errors = vi.spyOn(console, 'error')
    vi.spyOn(practiceApi, 'scoreSubmission').mockResolvedValue(scored([
      { startSeconds: 3, endSeconds: 6, kind: 'Flat', amount: 1 },
      { startSeconds: 3, endSeconds: 6, kind: 'Flat', amount: 1.5 },
    ]))
    renderPractice()
    const panel = await panelOf('Giuse Vũ Đình Khôi')
    fireEvent.click(await panel.findByRole('button', { name: 'Đánh giá tự động' }))
    expect(await panel.findAllByRole('button', { name: /^00:03–00:06/ })).toHaveLength(2)
    expect(errors.mock.calls.some((call) => String(call[0]).includes('same key'))).toBe(false)
  })

  it('rounds a stretch outward to whole seconds across the minute', async () => {
    openOne()
    vi.spyOn(practiceApi, 'scoreSubmission').mockResolvedValue(scored([{ startSeconds: 59.6, endSeconds: 60.2, kind: 'Rushing', amount: 21.6 }]))
    renderPractice()
    const panel = await panelOf('Giuse Vũ Đình Khôi')
    fireEvent.click(await panel.findByRole('button', { name: 'Đánh giá tự động' }))
    expect(await panel.findByRole('button', { name: '00:59–01:01: nhanh 22%' })).toBeInTheDocument()
  })

  it('removes the previous recording and reference players when the next one opens', async () => {
    const other = submission({ id: 'sub-2', memberName: 'Anna Mai', audioUrl: 'https://files.example/anna.mp3' })
    vi.spyOn(practiceApi, 'listSubmissions').mockResolvedValue(page([submission(), other]))
    vi.spyOn(practiceApi, 'getSubmission').mockImplementation(async (id) => (id === 'sub-2' ? other : submission()))
    renderPractice()
    await panelOf('Giuse Vũ Đình Khôi')
    const first = screen.getByRole('complementary', { name: 'Nghe và nhận xét bản thu của Giuse Vũ Đình Khôi' })
    await within(first).findByText('Bản thu · 01:35')
    fireEvent.click(screen.getByRole('button', { name: 'Nghe và nhận xét bản thu của Anna Mai' }))
    await panelOf('Anna Mai')
    // The first review, its wave or plain player and its reference, is gone with it: nothing of it can keep playing.
    await waitFor(() => expect(first.isConnected).toBe(false))
    expect(document.querySelectorAll('.hm-review-panel')).toHaveLength(1)
    expect(document.querySelector('audio[src="https://files.example/khoi.mp3"]')).toBeNull()
  })

  it('finds no reference among materials of another song, nor one the assignment names but does not attach', async () => {
    openOne()
    vi.mocked(practiceApi.listAssignments).mockResolvedValue(assignmentPage([asg({ songId: 's1', materialIds: ['other-song-score'], referenceMaterialId: 'x1' })]))
    vi.spyOn(songsApi, 'getSong').mockResolvedValue({ id: 's1', title: 'Trời Cao' } as never)
    vi.spyOn(songsApi, 'listMaterials').mockResolvedValue([material('x1', 'interactiveScore', 'a.mxl')])
    renderPractice()
    const panel = await panelOf('Giuse Vũ Đình Khôi')
    expect(await panel.findByText('Bài tập chưa có bản MIDI hoặc MusicXML làm bản mẫu.')).toBeInTheDocument()
  })

  it('takes a MIDI rehearsal material as the reference, ".midi" included, the first attached when none is named', async () => {
    openOne()
    vi.mocked(practiceApi.listAssignments).mockResolvedValue(assignmentPage([asg({ songId: 's1', materialIds: ['pdf', 'r1', 'r2'] })]))
    vi.spyOn(songsApi, 'getSong').mockResolvedValue({ id: 's1', title: 'Trời Cao' } as never)
    vi.spyOn(songsApi, 'listMaterials').mockResolvedValue([material('r2', 'sampleAudio', 'b.mid'), material('pdf', 'sheetMusic', 'a.pdf'), material('r1', 'rehearsalMaterial', 'a.MIDI')])
    renderPractice()
    const panel = await panelOf('Giuse Vũ Đình Khôi')
    expect(await panel.findByText('Bản mẫu · a.MIDI · cả bài')).toBeInTheDocument()
  })

  it('shows the kind of an assignment in the list, but not "Không chỉ định"', async () => {
    vi.spyOn(practiceApi, 'listSubmissions').mockResolvedValue(page([]))
    vi.mocked(practiceApi.listAssignments).mockResolvedValue({ ...(assignmentPage([asg({ kind: 'Other' }), asg({ id: 'as-2', title: 'Ôn bài', kind: 'Any' })]) as object), pageSize: 20 } as never)
    renderPractice()
    fireEvent.click(await screen.findByRole('tab', { name: 'Bài tập đã giao' }))
    expect(await screen.findByText('Khác')).toBeInTheDocument()
    expect(screen.queryByText('Không chỉ định')).toBeNull()
  })

  it('opens the review inside an assignment\'s details, with the song of that assignment', async () => {
    vi.spyOn(practiceApi, 'listSubmissions').mockResolvedValue(page([]))
    vi.mocked(practiceApi.listAssignments).mockResolvedValue({ ...(assignmentPage([asg({ songId: 's1', fromMeasure: 5, toMeasure: 8 })]) as object), pageSize: 20 } as never)
    vi.spyOn(songsApi, 'getSong').mockResolvedValue({ id: 's1', title: 'Trời Cao' } as never)
    vi.spyOn(practiceApi, 'listAssignmentSubmissions').mockResolvedValue(page([submission()]))
    vi.spyOn(practiceApi, 'getSubmission').mockResolvedValue(submission())
    renderPractice()
    fireEvent.click(await screen.findByRole('tab', { name: 'Bài tập đã giao' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Xem chi tiết Tập bè Tenor' }))
    const drawer = within(await screen.findByRole('dialog', { name: 'Chi tiết bài tập' }))
    const panel = within(await drawer.findByRole('complementary', { name: 'Nghe và nhận xét bản thu của Giuse Vũ Đình Khôi' }))
    expect(await panel.findByText(/Trời Cao · Ô nhịp 5–8/)).toBeInTheDocument()
    expect(document.querySelector('.hm-split--review.is-stacked')).not.toBeNull()
  })
})

describe('the Mass chosen on another page of the area (owner 2026-12-19)', () => {
  beforeEach(() => {
    vi.spyOn(practiceApi, 'listSubmissions').mockResolvedValue(page([]))
    vi.mocked(programsApi.listPrograms).mockResolvedValue(programPage(
      { id: 'e1', date: '2099-10-25', eventName: 'Lễ Bổn mạng' },
      { id: 'e2', date: '2099-11-01', eventName: 'Lễ Các Thánh' },
    ))
  })

  it('still opens on the review queue, and narrows the assignments to that Mass', async () => {
    sessionStorage.setItem('harmonia.draft.picked-program', 'e2')
    renderPractice()
    expect(await screen.findByRole('tab', { name: /Chờ nghe/, selected: true })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: 'Bài tập đã giao' }))
    await waitFor(() => expect(practiceApi.listAssignments).toHaveBeenCalledWith('e2', { pageNumber: 1, pageSize: 20 }, expect.anything()))
  })

  it('shows the readiness of that Mass', async () => {
    sessionStorage.setItem('harmonia.draft.picked-program', 'e2')
    const progress = vi.spyOn(practiceApi, 'listPreparationProgress').mockResolvedValue([])
    renderPractice()
    fireEvent.click(await screen.findByRole('tab', { name: 'Tiến độ chuẩn bị' }))
    await waitFor(() => expect(progress).toHaveBeenCalledWith('e2'))
  })

  it('takes the nearest Mass for readiness when the one remembered is past', async () => {
    sessionStorage.setItem('harmonia.draft.picked-program', 'old')
    const progress = vi.spyOn(practiceApi, 'listPreparationProgress').mockResolvedValue([])
    renderPractice()
    fireEvent.click(await screen.findByRole('tab', { name: 'Tiến độ chuẩn bị' }))
    await waitFor(() => expect(progress).toHaveBeenCalledWith('e1'))
  })
})
