import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import dayjs from 'dayjs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as choirsApi from '@/features/choirs/api/choirsApi'
import * as programsApi from '@/features/liturgical-programs/api/programsApi'
import * as membersApi from '@/features/members/api/membersApi'
import * as participationApi from '@/features/participation/api/participationApi'
import * as practiceApi from '@/features/practice/api/practiceApi'
import * as songListsApi from '@/features/song-lists/api/songListsApi'
import * as categoriesApi from '@/features/system-categories/api/categoriesApi'
import { instrumentSkillCategoryId, vocalSkillCategoryId } from '@/features/system-categories'
import { ApiError } from '@/lib/api/errors'
import { vietnamToday } from '@/lib/api/dates'
import { renderPage } from '@/test/renderPage'
import { programPage } from '@/test/programs'
import * as rosterApi from '../api/rosterApi'
import type { PersonnelRequirement, RosterShortage, ServiceRoster } from '../types'
import { RosterPage } from './RosterPage'

const renderRoster = () => renderPage(<RosterPage />, '/director/roster', '/director/roster?programId=p1')
/** One scope at a time: switch from the whole service to the songs (the first song of the approved list). */
async function showSongs() {
  const songs = await screen.findByRole('radio', { name: 'Theo bài hát' })
  await waitFor(() => expect(songs).toBeEnabled())
  fireEvent.click(songs)
}

const roster: ServiceRoster = {
  id: 'r1',
  status: 'draft',
  assignments: [
    {
      id: 'a1',
      memberId: 'm1',
      memberName: 'Giuse Vũ Đình Khôi',
      skillId: 'k-tenor',
      skillName: 'Tenor',
      songListItemId: 'i1',
      source: 'manual',
    },
  ],
}

const tenorShort = {
  songListItemId: 'i1',
  songTitle: 'Con Bước Lên Bàn Thờ',
  skillId: 'k-tenor',
  skillName: 'Tenor',
  requiredCount: 2,
  assignedCount: 1,
}

const withApprovedList = () =>
  vi.spyOn(songListsApi, 'getSongList').mockResolvedValue({
    id: 'l1',
    eventId: 'p1',
    version: 1,
    status: 'approved',
    items: [
      { id: 'i1', songId: 's1', songTitle: 'Con Bước Lên Bàn Thờ', slotId: 'k1', slotName: 'Ca nhập lễ', displayOrder: 1 },
    ],
    reviews: [],
  })

const withRoster = (value: ServiceRoster | null, shortages: RosterShortage[] = [tenorShort], wholeService: PersonnelRequirement[] = []) => {
  withApprovedList()
  vi.spyOn(rosterApi, 'getRoster').mockResolvedValue(value)
  vi.spyOn(rosterApi, 'getShortages').mockResolvedValue(shortages)
  vi.spyOn(rosterApi, 'getPersonnelRequirements').mockResolvedValue([{ skillId: 'k-tenor', skillName: 'Tenor', requiredCount: 2 }])
  vi.spyOn(rosterApi, 'getEventRequirements').mockResolvedValue(wholeService)
}

const organ: PersonnelRequirement = { skillId: 'k-organ', skillName: 'Organ', requiredCount: 1 }

// Ant Design renders a confirm title twice; the first one sits in the visible dialog.
const confirmDialog = async (title: string) => (await screen.findAllByText(title))[0].closest('.ant-modal') as HTMLElement

beforeEach(() => {
  vi.spyOn(programsApi, 'listPrograms').mockResolvedValue(programPage(
    { id: 'p1', eventName: 'Thánh lễ Hôn Phối', date: dayjs().add(5, 'day').format('YYYY-MM-DD'), songListStatus: 'approved' },
  ))
  vi.spyOn(categoriesApi, 'listLookup').mockResolvedValue([
    { id: 'k-tenor', name: 'Tenor' },
    { id: 'k-bass', name: 'Bass' },
    { id: 'k-organ', name: 'Organ', categoryId: instrumentSkillCategoryId },
  ])
  const asked = (memberId: string, fullName: string, response?: 'confirmed' | 'declined' | 'unsure') => ({
    id: `ep-${memberId}`,
    memberId,
    fullName,
    requestedAt: '2026-09-27T02:30:00Z',
    response,
  })
  vi.spyOn(participationApi, 'getParticipation').mockResolvedValue([
    asked('m1', 'Giuse Vũ Đình Khôi', 'confirmed'),
    asked('m2', 'Giuse Nguyễn Hoàng Long', 'confirmed'),
    asked('m3', 'Vinhsơn Nguyễn Văn Hưng', 'declined'),
    asked('m4', 'Simon Phan Văn Đức', 'confirmed'),
    asked('m5', 'Phêrô Lê Minh Tâm', 'unsure'),
  ])
  vi.spyOn(membersApi, 'listAllChoirMembers').mockResolvedValue([
    { id: 'm1', fullName: 'Giuse Vũ Đình Khôi', skills: ['Tenor'], skillIds: ['k-tenor'] },
    { id: 'm2', fullName: 'Giuse Nguyễn Hoàng Long', skills: ['Tenor'], skillIds: ['k-tenor'] },
    { id: 'm3', fullName: 'Vinhsơn Nguyễn Văn Hưng', skills: ['Tenor'], skillIds: ['k-tenor'] },
    { id: 'm4', fullName: 'Simon Phan Văn Đức', skills: ['Bass', 'Organ'], skillIds: ['k-bass', 'k-organ'] },
    { id: 'm5', fullName: 'Phêrô Lê Minh Tâm', skills: ['Tenor'], skillIds: ['k-tenor'] },
  ])
  vi.spyOn(practiceApi, 'listPreparationProgress').mockResolvedValue([])
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('RosterPage', () => {
  it('staffs the whole service before the song list is approved, while the songs wait for it', async () => {
    vi.spyOn(songListsApi, 'getSongList').mockResolvedValue({ id: 'l1', eventId: 'p1', version: 1, status: 'submitted', items: [], reviews: [] })
    vi.spyOn(rosterApi, 'getRoster').mockResolvedValue(null)
    vi.spyOn(rosterApi, 'getShortages').mockResolvedValue([
      { songListItemId: null, songTitle: null, skillId: 'k-organ', skillName: 'Organ', requiredCount: 1, assignedCount: 0 },
    ])
    vi.spyOn(rosterApi, 'getEventRequirements').mockResolvedValue([organ])
    const add = vi.spyOn(rosterApi, 'addAssignment').mockResolvedValue()
    renderRoster()

    expect(await screen.findByRole('heading', { name: 'Chưa có danh sách bài hát đã duyệt' })).toBeInTheDocument()
    expect(screen.getByText('1 vị trí còn thiếu')).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Theo bài hát' })).toBeDisabled()
    // The whole roster is finalized only once the list is approved.
    expect(screen.getByRole('button', { name: /Chốt phân công/ })).toBeDisabled()

    fireEvent.mouseDown(await screen.findByRole('combobox', { name: 'Thêm ca viên cho Organ (cả Thánh lễ)' }))
    fireEvent.click(await screen.findByTitle('Simon Phan Văn Đức'))
    await waitFor(() =>
      expect(add).toHaveBeenCalledWith({ eventId: 'p1', songListItemId: undefined, skillId: 'k-organ', memberId: 'm4' }),
    )
  })

  it('counts the whole-service people for a song and staffs instruments for the whole Mass only', async () => {
    const organist = {
      id: 'a2',
      memberId: 'm4',
      memberName: 'Simon Phan Văn Đức',
      skillId: 'k-organ',
      skillName: 'Organ',
      songListItemId: null,
      note: 'Đàn chính',
      source: 'manual' as const,
    }
    withRoster({ ...roster, assignments: [...roster.assignments, organist] }, [tenorShort], [organ])
    vi.spyOn(rosterApi, 'getPersonnelRequirements').mockResolvedValue([
      { skillId: 'k-tenor', skillName: 'Tenor', requiredCount: 2 },
      { skillId: 'k-organ', skillName: 'Organ', requiredCount: 1 },
    ])
    renderRoster()

    // The note shows next to the member; the song's organ is covered by the whole-service organist.
    expect(await screen.findByRole('button', { name: /Simon Phan Văn Đức · Đàn chính/ })).toBeInTheDocument()
    await showSongs()
    expect(await screen.findByText('Đủ (cả Thánh lễ)')).toBeInTheDocument()
    // Named on the song too (owner 2026-12-17), counted, and changed only in the whole-service part.
    expect(screen.getByText('Simon Phan Văn Đức · cả Thánh lễ')).toBeInTheDocument()
    expect(screen.getByLabelText('Đã có 1 trên 1 người')).toBeInTheDocument()
    // BE 075a8e0: an instrument may also be staffed on a song.
    expect(screen.getByRole('combobox', { name: 'Thêm ca viên cho Organ' })).toBeInTheDocument()
  })

  it('finalizes the whole service early, keeps its lines editable and announces the members not told yet (BE e86d351)', async () => {
    const organist = {
      id: 'a2',
      memberId: 'm4',
      memberName: 'Simon Phan Văn Đức',
      skillId: 'k-organ',
      skillName: 'Organ',
      songListItemId: null,
      source: 'manual' as const,
    }
    withRoster({ ...roster, assignments: [...roster.assignments, organist] }, [tenorShort], [organ])
    const finalize = vi.spyOn(rosterApi, 'finalizeWholeService').mockResolvedValue()
    const { unmount } = renderRoster()

    fireEvent.click(await screen.findByRole('button', { name: /Chốt phần Cả Thánh lễ/ }))
    const confirm = await confirmDialog('Chốt phần Cả Thánh lễ?')
    fireEvent.click(within(confirm).getByRole('button', { name: 'Chốt phần Cả Thánh lễ' }))
    await waitFor(() => expect(finalize).toHaveBeenCalledWith('r1'))
    unmount()

    withRoster({ ...roster, wholeServiceFinalizedAt: '2026-10-27T03:00:00Z', assignments: [...roster.assignments, organist] }, [tenorShort], [organ])
    const notify = vi.spyOn(rosterApi, 'sendRosterNotifications').mockResolvedValue()
    renderRoster()

    expect(await screen.findByText(/Đã chốt phần Cả Thánh lễ lúc/)).toBeInTheDocument()
    expect(screen.getByText('1 ca viên chưa được báo vị trí phục vụ.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Simon Phan Văn Đức, Organ/ }))
    expect(await screen.findByRole('menuitem', { name: 'Gỡ khỏi vị trí' })).toBeInTheDocument()

    // Before the full finalization only the whole-service members are announced.
    fireEvent.click(screen.getByRole('button', { name: /Gửi thông báo phân công/ }))
    const dialog = (await screen.findAllByRole('dialog')).at(-1) as HTMLElement
    fireEvent.click(within(dialog).getByRole('button', { name: 'Gửi cho 1 ca viên' }))
    await waitFor(() => expect(notify).toHaveBeenCalledWith('r1', ['m4']))
  })
  it('replaces a member in place, with no dialog, among members who accepted', async () => {
    withRoster(roster)
    const replace = vi.spyOn(rosterApi, 'replaceAssignment').mockResolvedValue()
    renderRoster()
    await showSongs()

    fireEvent.click(await screen.findByRole('button', { name: /Giuse Vũ Đình Khôi, Tenor/ }))
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Thay ca viên' }))
    expect(await screen.findByRole('combobox', { name: 'Thay Giuse Vũ Đình Khôi (Tenor) bằng' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByRole('option', { name: /Vinhsơn Nguyễn Văn Hưng/ })).toBeNull()

    fireEvent.click(await screen.findByTitle('Giuse Nguyễn Hoàng Long'))
    await waitFor(() => expect(replace).toHaveBeenCalledWith('a1', 'm2'))
  })

  it('writes a role note for a member', async () => {
    withRoster(roster)
    const note = vi.spyOn(rosterApi, 'updateAssignmentNote').mockResolvedValue()
    renderRoster()
    await showSongs()

    fireEvent.click(await screen.findByRole('button', { name: /Giuse Vũ Đình Khôi, Tenor/ }))
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Ghi chú vị trí' }))
    const input = await screen.findByRole('textbox', { name: 'Ghi chú vị trí' })
    // FormDrawer initialFocusRef puts the keyboard in the note field.
    await waitFor(() => expect(input).toHaveFocus())
    fireEvent.change(input, { target: { value: 'Người dẫn truyện' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu ghi chú' }))

    await waitFor(() => expect(note).toHaveBeenCalledWith('a1', 'Người dẫn truyện'))
  })

  it('shows a recoverable error when the roster cannot be loaded', async () => {
    withApprovedList()
    vi.spyOn(rosterApi, 'getRoster').mockRejectedValue(new ApiError(403, undefined))
    vi.spyOn(rosterApi, 'getShortages').mockResolvedValue([])
    vi.spyOn(rosterApi, 'getEventRequirements').mockResolvedValue([])
    renderRoster()

    expect(await screen.findByRole('heading', { name: 'Không thể tải phân công' })).toBeInTheDocument()
  })

  it('shows the backend shortages and adds only members who accepted, Unsure included, holding the skill', async () => {
    withRoster(roster)
    const add = vi.spyOn(rosterApi, 'addAssignment').mockResolvedValue()
    renderRoster()

    expect(await screen.findByText('1 vị trí còn thiếu')).toBeInTheDocument()
    await showSongs()
    // The song picker counts each song's shortages.
    expect(await screen.findByText(/Con Bước Lên Bàn Thờ · thiếu 1/)).toBeInTheDocument()
    // The empty position is a dashed slot in words, holding the picker.
    expect(await screen.findByText('Thiếu 1')).toBeInTheDocument()
    fireEvent.mouseDown(await screen.findByRole('combobox', { name: 'Thêm ca viên cho Tenor' }))
    expect(await screen.findByRole('option', { name: /^Giuse Nguyễn Hoàng Long/ })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: /^Phêrô Lê Minh Tâm · Chưa chắc/ })).toBeInTheDocument()
    // Already on the position, or declined.
    expect(screen.queryByRole('option', { name: /Giuse Vũ Đình Khôi/ })).toBeNull()
    expect(screen.queryByRole('option', { name: /Vinhsơn Nguyễn Văn Hưng/ })).toBeNull()
    // Members of every serving choir, by event (BE cdfd99d scopes a Choir Director's own list).
    expect(membersApi.listAllChoirMembers).toHaveBeenCalledWith('p1')
    // Without the skill approved: offered, marked (BE 08e9a40 accepts it and warns with hasApprovedSkill).
    expect(screen.getByTitle('Simon Phan Văn Đức · chưa duyệt kỹ năng này')).toBeInTheDocument()

    fireEvent.click(await screen.findByTitle('Giuse Nguyễn Hoàng Long'))
    await waitFor(() =>
      expect(add).toHaveBeenCalledWith({ eventId: 'p1', songListItemId: 'i1', skillId: 'k-tenor', memberId: 'm2' }),
    )
  })

  it('saves the requirements of a song as a set', async () => {
    withRoster(null)
    const save = vi.spyOn(rosterApi, 'savePersonnelRequirements').mockResolvedValue()
    renderRoster()
    await showSongs()

    fireEvent.mouseDown(await screen.findByRole('combobox', { name: 'Kỹ năng cần thêm cho Con Bước Lên Bàn Thờ' }))
    // BE 075a8e0: an instrument may be declared on a song too.
    expect(await screen.findByTitle('Bass')).toBeInTheDocument()
    expect(screen.getByTitle('Organ')).toBeInTheDocument()
    fireEvent.click(screen.getByTitle('Bass'))
    fireEvent.click(screen.getByRole('button', { name: /Thêm yêu cầu/ }))
    // A new position takes members only once saved.
    expect(screen.getByText('Lưu yêu cầu trước khi phân công.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Lưu yêu cầu/ }))

    await waitFor(() =>
      expect(save).toHaveBeenCalledWith('i1', [
        { skillId: 'k-tenor', skillName: 'Tenor', requiredCount: 2 },
        { skillId: 'k-bass', skillName: 'Bass', requiredCount: 1 },
      ]),
    )
  })

  it('lists only members of the gender of a voice part (BE 136d692, owner 2026-12-17)', async () => {
    vi.spyOn(categoriesApi, 'listLookup').mockResolvedValue([{ id: 'k-tenor', name: 'Tenor', gender: 'Male' }])
    vi.spyOn(membersApi, 'listAllChoirMembers').mockResolvedValue([
      { id: 'm2', fullName: 'Giuse Nguyễn Hoàng Long', skills: ['Tenor'], skillIds: ['k-tenor'], gender: 'Male' },
      { id: 'm5', fullName: 'Maria Lê Minh Tâm', skills: ['Tenor'], skillIds: ['k-tenor'], gender: 'Female' },
      { id: 'm4', fullName: 'Simon Phan Văn Đức', skills: ['Tenor'], skillIds: ['k-tenor'] },
    ])
    vi.spyOn(participationApi, 'getParticipation').mockResolvedValue(
      ['m2', 'm5', 'm4'].map((memberId) => ({ id: `ep-${memberId}`, memberId, fullName: memberId, requestedAt: '2026-09-27T02:30:00Z', response: 'confirmed' as const })),
    )
    withRoster(roster)
    renderRoster()
    await showSongs()

    fireEvent.mouseDown(await screen.findByRole('combobox', { name: 'Thêm ca viên cho Tenor' }))
    expect(await screen.findByTitle('m2')).toBeInTheDocument()
    // Another gender, or none given: the backend refuses them, so they are not listed.
    expect(screen.queryByTitle(/^m5/)).toBeNull()
    expect(screen.queryByTitle(/^m4/)).toBeNull()
  })

  describe('voice parts and instruments in both scopes (BE 075a8e0)', () => {
    beforeEach(() => {
      vi.spyOn(categoriesApi, 'listLookup').mockResolvedValue([
        { id: 'k-tenor', name: 'Tenor', categoryId: vocalSkillCategoryId },
        { id: 'k-bass', name: 'Bass', categoryId: vocalSkillCategoryId },
        { id: 'k-organ', name: 'Organ', categoryId: instrumentSkillCategoryId },
      ])
    })

    it('offers a voice part for the whole Mass and staffs it like any position', async () => {
      const line = { ...roster.assignments[0], id: 'a7', songListItemId: null }
      withRoster({ ...roster, assignments: [line] }, [], [{ skillId: 'k-tenor', skillName: 'Tenor', requiredCount: 1 }])
      renderRoster()

      expect(await screen.findByText('Đủ người')).toBeInTheDocument()
      expect(screen.getByRole('combobox', { name: 'Thêm ca viên cho Tenor (cả Thánh lễ)' })).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: /Giuse Vũ Đình Khôi, Tenor/ }))
      expect(await screen.findByRole('menuitem', { name: 'Thay ca viên' })).toBeInTheDocument()
      fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })

      fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Kỹ năng cần thêm cho cả Thánh lễ' }))
      expect(await screen.findByTitle('Bass')).toBeInTheDocument()
      expect(screen.getByTitle('Organ')).toBeInTheDocument()
    })

    it('keeps one voice part and one instrument per member where lines overlap; singing while playing is a warning', async () => {
      withRoster({
        ...roster,
        assignments: [
          { ...roster.assignments[0], id: 'a7', memberId: 'm2', memberName: 'Giuse Nguyễn Hoàng Long', skillId: 'k-bass', skillName: 'Bass' },
          { ...roster.assignments[0], hasRoleConflict: true },
          { ...roster.assignments[0], id: 'a8', memberId: 'm4', memberName: 'Simon Phan Văn Đức', skillId: 'k-organ', skillName: 'Organ', songListItemId: null },
        ],
      })
      renderRoster()
      await showSongs()
      // Flagged by the backend when a member sings while playing; a warning in words, the line stays.
      expect(await screen.findByRole('button', { name: /Giuse Vũ Đình Khôi \(vừa đàn vừa hát\), Tenor/ })).toBeInTheDocument()

      fireEvent.mouseDown(await screen.findByRole('combobox', { name: 'Thêm ca viên cho Tenor' }))
      const taken = await screen.findByTitle('Giuse Nguyễn Hoàng Long (đã hát bè khác cùng lúc)')
      expect(taken.closest('.ant-select-item-option')).toHaveClass('ant-select-item-option-disabled')
      // The whole-service organist overlaps this song: may sing too, with a warning.
      expect(screen.getByTitle('Simon Phan Văn Đức · chưa duyệt kỹ năng này · sẽ vừa đàn vừa hát').closest('.ant-select-item-option')).not.toHaveClass('ant-select-item-option-disabled')
    })

    it('names the line that stops a suggestion', async () => {
      const line = { ...roster.assignments[0], id: 'a7', songListItemId: null }
      withRoster({ ...roster, assignments: [line] }, [], [])
      vi.spyOn(rosterApi, 'suggestRoster').mockRejectedValue(new ApiError(409, { code: 'ROSTER_ASSIGNMENT_VOCAL_CONFLICT', details: { assignmentId: 'a7' } }))
      renderRoster()
      fireEvent.click(await screen.findByRole('button', { name: /Gợi ý phân công/ }))
      expect(await screen.findByText(/^Ca viên này đã hát bè khác.*Vị trí cần sửa: Giuse Vũ Đình Khôi · Nam cao · cả Thánh lễ\.$/)).toBeInTheDocument()
    })
  })

  it('compares approved skills by id, as two skills may share a name (RosterAssignmentProfile.cs:15)', async () => {
    vi.spyOn(membersApi, 'listAllChoirMembers').mockResolvedValue([
      { id: 'm2', fullName: 'Giuse Nguyễn Hoàng Long', skills: ['Tenor'], skillIds: ['k-tenor-old'] },
    ])
    withRoster(roster)
    renderRoster()
    await showSongs()
    fireEvent.mouseDown(await screen.findByRole('combobox', { name: 'Thêm ca viên cho Tenor' }))
    expect(await screen.findByTitle('Giuse Nguyễn Hoàng Long · chưa duyệt kỹ năng này')).toBeInTheDocument()
  })

  it('counts a member once on a song when two whole-service voice parts of theirs overlap from before the rule', async () => {
    vi.spyOn(categoriesApi, 'listLookup').mockResolvedValue([
      { id: 'k-tenor', name: 'Tenor', categoryId: vocalSkillCategoryId },
      { id: 'k-bass', name: 'Bass', categoryId: vocalSkillCategoryId },
    ])
    const whole = { ...roster.assignments[0], memberId: 'm4', memberName: 'Simon Phan Văn Đức', songListItemId: null }
    withRoster({ ...roster, assignments: [...roster.assignments, { ...whole, id: 'w1', skillId: 'k-bass', skillName: 'Bass' }, { ...whole, id: 'w2' }] })
    renderRoster()
    await showSongs()
    // Bass comes first by name, so the Tenor line from before does not fill the song, as the backend counts it.
    expect(await screen.findByLabelText('Đã có 1 trên 2 người')).toBeInTheDocument()
    expect(screen.queryByText('Simon Phan Văn Đức · cả Thánh lễ')).toBeNull()
  })

  describe('candidate order', () => {
    const choir = (choirId: string) => ({ choirId, name: choirId, isActive: true, isLead: choirId === 'c1' })
    const progress = (memberId: string, rehearsalsAttended: number, assignmentsOverdue = 0) => ({
      memberId, fullName: memberId, rehearsalsHeld: 3, rehearsalsAttended, assignmentsTotal: 2, assignmentsPassed: 0, assignmentsOverdue,
    })
    /** Listed worst first, so the order on screen can only come from the ranking. */
    const people = ['busy', 'unskilled', 'unsure', 'serving', 'absent', 'overdue', 'best']

    const openCandidates = async () => {
      fireEvent.mouseDown(await screen.findByRole('combobox', { name: 'Thêm ca viên cho Tenor' }))
      await screen.findByTitle('best')
      return [...document.querySelectorAll('.ant-select-item-option')].map((option) => option.getAttribute('title'))
    }

    beforeEach(() => {
      vi.spyOn(membersApi, 'listAllChoirMembers').mockResolvedValue(
        people.map((id) => ({ id, fullName: id, skills: id === 'unskilled' ? [] : ['Tenor'], skillIds: id === 'unskilled' ? [] : ['k-tenor'] })),
      )
      vi.spyOn(participationApi, 'getParticipation').mockResolvedValue(
        people.map((memberId) => ({
          id: `ep-${memberId}`,
          memberId,
          fullName: memberId,
          requestedAt: '2026-09-27T02:30:00Z',
          response: memberId === 'unsure' ? ('unsure' as const) : ('confirmed' as const),
          hasTimeConflict: memberId === 'busy',
        })),
      )
      vi.spyOn(practiceApi, 'listPreparationProgress').mockResolvedValue(
        people.map((id) => progress(id, id === 'absent' ? 1 : 3, id === 'overdue' ? 1 : 0)),
      )
      // "serving" holds a line elsewhere in this Mass.
      withRoster({ ...roster, assignments: [{ ...roster.assignments[0], id: 'a9', memberId: 'serving', memberName: 'serving', skillId: 'k-bass', skillName: 'Bass', songListItemId: 'i2' }] })
    })

    it('puts the best fit first and says why', async () => {
      vi.spyOn(choirsApi, 'listEventChoirs').mockResolvedValue([choir('c1')])
      renderRoster()
      await showSongs()

      await waitFor(async () =>
        expect(await openCandidates()).toEqual([
          'best', 'overdue', 'absent', 'serving', 'unsure', 'unskilled · chưa duyệt kỹ năng này', 'busy (trùng giờ lễ khác)',
        ]),
      )
      expect(screen.getByText('Chưa giữ vị trí nào · Đi tập 3/3 · 1 bài luyện quá hạn')).toBeInTheDocument()
      expect(screen.getByText('Đang giữ 1 lượt bài · Đi tập 3/3')).toBeInTheDocument()
      expect(screen.getByText('Chưa chắc · Chưa giữ vị trí nào · Đi tập 3/3')).toBeInTheDocument()
    })

    it('counts a whole-service line as every approved song, as the backend balances the load (BE 075a8e0)', async () => {
      vi.spyOn(choirsApi, 'listEventChoirs').mockResolvedValue([choir('c1')])
      withRoster({ ...roster, assignments: [{ ...roster.assignments[0], id: 'a9', memberId: 'serving', memberName: 'serving', skillId: 'k-bass', skillName: 'Bass', songListItemId: null }] })
      vi.spyOn(songListsApi, 'getSongList').mockResolvedValue({
        id: 'l1', eventId: 'p1', version: 1, status: 'approved', reviews: [],
        items: [
          { id: 'i1', songId: 's1', songTitle: 'Con Bước Lên Bàn Thờ', slotId: 'k1', slotName: 'Ca nhập lễ', displayOrder: 1 },
          { id: 'i2', songId: 's2', songTitle: 'Xin Vâng', slotId: 'k2', slotName: 'Hiệp lễ', displayOrder: 2 },
        ],
      })
      renderRoster()
      await showSongs()

      const listed = await openCandidates()
      expect(listed).toContain('serving')
      expect(screen.getByText('Đang giữ 2 lượt bài · Đi tập 3/3')).toBeInTheDocument()
    })

    it('compares the share of their own rehearsals, also when several choirs serve (BE 3d32604, B98)', async () => {
      vi.spyOn(choirsApi, 'listEventChoirs').mockResolvedValue([choir('c1'), choir('c2')])
      // "absent" joined late and came to the one session held since: ahead of 2 sessions out of 3. "overdue" has no
      // figures: no absence either, so it ranks with full attendance rather than last.
      vi.spyOn(practiceApi, 'listPreparationProgress').mockResolvedValue([
        { ...progress('absent', 1), rehearsalsHeld: 1 },
        progress('best', 2),
      ])
      renderRoster()
      await showSongs()

      await waitFor(async () => expect((await openCandidates()).slice(0, 3)).toEqual(['absent', 'overdue', 'best']))
      expect(screen.getByText('Chưa giữ vị trí nào · Đi tập 1/1')).toBeInTheDocument()
    })

    it('still offers the members when their preparation cannot be read', async () => {
      vi.spyOn(choirsApi, 'listEventChoirs').mockResolvedValue([choir('c1')])
      vi.spyOn(practiceApi, 'listPreparationProgress').mockRejectedValue(new ApiError(500, 'INTERNAL_ERROR'))
      renderRoster()
      await showSongs()

      expect((await openCandidates()).at(-1)).toBe('busy (trùng giờ lễ khác)')
    })
  })

  it('asks before replacing earlier suggestions', async () => {
    withRoster({ ...roster, status: 'suggested', assignments: [{ ...roster.assignments[0], source: 'suggested' }] })
    const suggest = vi.spyOn(rosterApi, 'suggestRoster').mockResolvedValue({ roster })
    renderRoster()

    fireEvent.click(await screen.findByRole('button', { name: /Gợi ý (phân công|lại)/ }))
    const confirm = await confirmDialog('Gợi ý lại phân công?')
    fireEvent.click(within(confirm).getByRole('button', { name: 'Gợi ý lại' }))

    await waitFor(() => expect(suggest).toHaveBeenCalledWith('p1'))
    expect(await screen.findByText('Đã gợi ý phân công.')).toBeInTheDocument()
  })

  it('finalizes with shortages; the backend announces, so no second notice call (O4, BE 5c02ca9)', async () => {
    withRoster(roster)
    const finalize = vi.spyOn(rosterApi, 'finalizeRoster').mockResolvedValue()
    const notify = vi.spyOn(rosterApi, 'sendRosterNotifications').mockResolvedValue()
    renderRoster()

    expect(await screen.findByRole('button', { name: /Gửi thông báo phân công/ })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: /Chốt phân công/ }))
    const confirm = await confirmDialog('Chốt phân công và gửi thông báo?')
    expect(within(confirm).getByText(/Còn 1 vị trí thiếu người/)).toBeInTheDocument()
    fireEvent.click(within(confirm).getByRole('button', { name: 'Chốt và gửi thông báo' }))

    await waitFor(() => expect(finalize).toHaveBeenCalledWith('r1'))
    expect(await screen.findByText('Đã chốt phân công và gửi thông báo cho ca viên.')).toBeInTheDocument()
    expect(notify).not.toHaveBeenCalled()
  })
  it('names the line that blocks the finalization from details.assignmentId (B57)', async () => {
    withRoster(roster)
    vi.spyOn(rosterApi, 'finalizeRoster').mockRejectedValue(
      new ApiError(409, { code: 'MEMBER_NOT_ACTIVE', message: 'no id here', details: { assignmentId: 'a1' } }),
    )
    renderRoster()

    fireEvent.click(await screen.findByRole('button', { name: /Chốt phân công/ }))
    fireEvent.click(within(await confirmDialog('Chốt phân công và gửi thông báo?')).getByRole('button', { name: 'Chốt và gửi thông báo' }))

    expect(await screen.findByText(/Vị trí cần sửa: Giuse Vũ Đình Khôi · Nam cao/)).toBeInTheDocument()
  })

  it('closes changes when the Mass has begun but still finalizes for the rest of the day (BE e86d351)', async () => {
    vi.mocked(programsApi.listPrograms).mockResolvedValue(programPage(
      { id: 'p1', eventName: 'Thánh lễ Hôn Phối', date: vietnamToday(), time: '00:00', songListStatus: 'approved' },
    ))
    withRoster(roster)
    renderRoster()

    expect(await screen.findByText('Thánh lễ đã bắt đầu: không sửa phân công được nữa.')).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: /Gợi ý (phân công|lại)/ })).toBeDisabled()
    expect(screen.getByRole('button', { name: /Chốt phân công/ })).toBeEnabled()
    await showSongs()
    expect(await screen.findByText('Thiếu 1')).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Thêm ca viên cho Tenor' })).toBeNull()
  })
  it('reopens a finalized roster after confirmation (B58)', async () => {
    withRoster({ ...roster, status: 'finalized' })
    const reopen = vi.spyOn(rosterApi, 'reopenRoster').mockResolvedValue()
    renderRoster()

    fireEvent.click(await screen.findByRole('button', { name: /Mở lại phân công/ }))
    fireEvent.click(within(await confirmDialog('Mở lại phân công?')).getByRole('button', { name: 'Mở lại' }))

    await waitFor(() => expect(reopen).toHaveBeenCalledWith('r1'))
  })

  it('keeps a finalized roster editable before the Mass and offers the notice to those not told yet (BE e86d351, O3)', async () => {
    withRoster({ ...roster, status: 'finalized', assignments: [{ ...roster.assignments[0], notifiedAt: '2026-12-04T02:00:00Z' }] })
    const notify = vi.spyOn(rosterApi, 'sendRosterNotifications').mockResolvedValue()
    renderRoster()

    expect(await screen.findByText('Phân công đã chốt.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Gợi ý (phân công|lại)/ })).toBeDisabled()
    await showSongs()
    expect(await screen.findByRole('combobox', { name: 'Thêm ca viên cho Tenor' })).toBeInTheDocument()
    expect(screen.queryByText(/chưa được báo vị trí phục vụ/)).toBeNull()

    // Already told: not selected by default, and can be ticked to send again.
    fireEvent.click(screen.getByRole('button', { name: /Gửi thông báo phân công/ }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('Đã được thông báo')).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Gửi thông báo' })).toBeDisabled()
    fireEvent.click(within(dialog).getByRole('checkbox', { name: /Giuse Vũ Đình Khôi/ }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Gửi cho 1 ca viên' }))

    await waitFor(() => expect(notify).toHaveBeenCalledWith('r1', ['m1']))
  })
  it('says no position is declared instead of claiming everyone is staffed (G4-10)', async () => {
    withRoster(null, [], [])
    vi.mocked(rosterApi.getPersonnelRequirements).mockResolvedValue([])
    renderRoster()

    expect(await screen.findByText('Chưa thêm vị trí cần phân công')).toBeInTheDocument()
    expect(screen.queryByText('Đủ người cho mọi vị trí cần phân công')).toBeNull()
  })

  it('says everyone is staffed only when positions are declared and none is short', async () => {
    withRoster(null, [], [organ])
    renderRoster()

    expect(await screen.findByText('Đủ người cho mọi vị trí cần phân công')).toBeInTheDocument()
  })

  it('opens the add-member list inside its card, not loose in the page (G4-16)', async () => {
    withRoster(roster)
    renderRoster()
    await showSongs()

    fireEvent.mouseDown(await screen.findByRole('combobox', { name: 'Thêm ca viên cho Tenor' }))
    expect((await screen.findByTitle('Giuse Nguyễn Hoàng Long')).closest('.ant-card')).not.toBeNull()
  })

  it('never shows another program in place of the one in the link', async () => {
    vi.spyOn(programsApi, 'getProgram').mockResolvedValue(null)
    const getRoster = vi.spyOn(rosterApi, 'getRoster')
    renderPage(<RosterPage />, '/director/roster', '/director/roster?programId=gone')

    expect(await screen.findByRole('heading', { name: 'Không tìm thấy lễ' })).toBeInTheDocument()
    expect(getRoster).not.toHaveBeenCalled()
  })

  it('labels an over-staffed position (e.g. 2/1) as Dư 1 người instead of Đủ người', async () => {
    const twoOrganists = [
      { id: 'a1', memberId: 'm4', memberName: 'Simon Phan Văn Đức', skillId: 'k-organ', skillName: 'Organ', songListItemId: null, source: 'manual' as const },
      { id: 'a2', memberId: 'm2', memberName: 'Giuse Nguyễn Hoàng Long', skillId: 'k-organ', skillName: 'Organ', songListItemId: null, source: 'manual' as const },
    ]
    withRoster({ ...roster, assignments: twoOrganists }, [], [organ])
    renderRoster()

    expect(await screen.findByText('2/1')).toBeInTheDocument()
    expect(screen.getByText('Dư 1 người')).toBeInTheDocument()
    expect(screen.queryByText('Đủ người')).toBeNull()
    expect(screen.getByText('Thêm người (đã dư 1)')).toBeInTheDocument()
  })

  it('shows the whole-service vs per-song assignment breakdown and opens the staffed song when switching to Theo bài hát', async () => {
    vi.spyOn(songListsApi, 'getSongList').mockResolvedValue({
      id: 'l1',
      eventId: 'p1',
      version: 1,
      status: 'approved',
      items: [
        { id: 'i-empty', songId: 's0', songTitle: 'Khúc Ca Lên Đền', slotId: 'k0', slotName: 'Nhập lễ', displayOrder: 1 },
        { id: 'i-psalm', songId: 's1', songTitle: 'Thánh Vịnh 95', slotId: 'k1', slotName: 'Đáp ca', displayOrder: 2 },
      ],
      reviews: [],
    })
    vi.spyOn(rosterApi, 'getRoster').mockResolvedValue({
      id: 'r1',
      status: 'finalized',
      assignments: [
        { id: 'a1', memberId: 'm4', memberName: 'Simon Phan Văn Đức', skillId: 'k-organ', skillName: 'Organ', songListItemId: null, source: 'manual' },
        { id: 'a2', memberId: 'm2', memberName: 'Giuse Nguyễn Hoàng Long', skillId: 'k-tenor', skillName: 'Tenor', songListItemId: null, source: 'manual' },
        { id: 'a3', memberId: 'm1', memberName: 'Giuse Vũ Đình Khôi', skillId: 'k-tenor', skillName: 'Tenor', songListItemId: 'i-psalm', source: 'manual' },
      ],
    })
    vi.spyOn(rosterApi, 'getShortages').mockResolvedValue([])
    vi.spyOn(rosterApi, 'getEventRequirements').mockResolvedValue([organ])
    vi.spyOn(rosterApi, 'getPersonnelRequirements').mockImplementation(async (songListItemId) =>
      songListItemId === 'i-psalm' ? [{ skillId: 'k-tenor', skillName: 'Tenor', requiredCount: 1 }] : [],
    )
    renderRoster()

    expect(await screen.findByText('Đã xếp 3 lượt (2 cả lễ · 1 theo bài)')).toBeInTheDocument()
    await showSongs()
    expect(await screen.findByText('Đáp ca · Thánh Vịnh 95 · 1 lượt')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Giuse Vũ Đình Khôi, Tenor/ })).toBeInTheDocument()
  })

  it('asks for confirmation naming existing assignments when adding a member already assigned elsewhere in the Mass', async () => {
    const organist = {
      id: 'a2',
      memberId: 'm4',
      memberName: 'Simon Phan Văn Đức',
      skillId: 'k-organ',
      skillName: 'Organ',
      songListItemId: null,
      note: 'Đàn chính',
      source: 'manual' as const,
    }
    withRoster({ ...roster, assignments: [...roster.assignments, organist] }, [tenorShort], [organ])
    const add = vi.spyOn(rosterApi, 'addAssignment').mockResolvedValue()
    renderRoster()
    await showSongs()

    fireEvent.mouseDown(await screen.findByRole('combobox', { name: 'Thêm ca viên cho Tenor' }))
    fireEvent.click(await screen.findByTitle('Simon Phan Văn Đức · chưa duyệt kỹ năng này'))

    const confirm = await confirmDialog('Xác nhận thay đổi phân công?')
    expect(within(confirm).getByText('Organ · Cả Thánh lễ (Đàn chính)')).toBeInTheDocument()
    expect(add).not.toHaveBeenCalled()

    // Cancelling keeps the roster unchanged.
    fireEvent.click(within(confirm).getByRole('button', { name: 'Hủy' }))
    await waitFor(() => expect(screen.queryByText('Xác nhận thay đổi phân công?')).toBeNull())
    expect(add).not.toHaveBeenCalled()

    // Confirming adds the new assignment while keeping existing ones per backend contract.
    fireEvent.mouseDown(await screen.findByRole('combobox', { name: 'Thêm ca viên cho Tenor' }))
    fireEvent.click(await screen.findByTitle('Simon Phan Văn Đức · chưa duyệt kỹ năng này'))
    const confirmAgain = await confirmDialog('Xác nhận thay đổi phân công?')
    fireEvent.click(within(confirmAgain).getByRole('button', { name: 'Xác nhận phân công' }))

    await waitFor(() =>
      expect(add).toHaveBeenCalledWith({ eventId: 'p1', songListItemId: 'i1', skillId: 'k-tenor', memberId: 'm4' }),
    )
  })

  it('lists previous song assignments when adding a member assigned to another song in the same Mass', async () => {
    vi.spyOn(songListsApi, 'getSongList').mockResolvedValue({
      id: 'l1',
      eventId: 'p1',
      version: 1,
      status: 'approved',
      items: [
        { id: 'i1', songId: 's1', songTitle: 'Con Bước Lên Bàn Thờ', slotId: 'k1', slotName: 'Ca nhập lễ', displayOrder: 1 },
        { id: 'i2', songId: 's2', songTitle: 'Thánh Vịnh 95', slotId: 'k2', slotName: 'Đáp ca', displayOrder: 2 },
      ],
      reviews: [],
    })
    vi.spyOn(rosterApi, 'getRoster').mockResolvedValue(roster)
    vi.spyOn(rosterApi, 'getShortages').mockResolvedValue([
      { songListItemId: 'i2', songTitle: 'Thánh Vịnh 95', skillId: 'k-tenor', skillName: 'Tenor', requiredCount: 1, assignedCount: 0 },
    ])
    vi.spyOn(rosterApi, 'getEventRequirements').mockResolvedValue([])
    vi.spyOn(rosterApi, 'getPersonnelRequirements').mockResolvedValue([{ skillId: 'k-tenor', skillName: 'Tenor', requiredCount: 1 }])
    const add = vi.spyOn(rosterApi, 'addAssignment').mockResolvedValue()
    renderRoster()
    await showSongs()

    // Auto-selects song i2 because it has a shortage; m1 already sings Tenor in i1.
    fireEvent.mouseDown(await screen.findByRole('combobox', { name: 'Thêm ca viên cho Tenor' }))
    fireEvent.click(await screen.findByTitle('Giuse Vũ Đình Khôi'))

    const confirm = await confirmDialog('Xác nhận thay đổi phân công?')
    expect(within(confirm).getByText('Nam cao · Ca nhập lễ — “Con Bước Lên Bàn Thờ”')).toBeInTheDocument()
    fireEvent.click(within(confirm).getByRole('button', { name: 'Xác nhận phân công' }))

    await waitFor(() =>
      expect(add).toHaveBeenCalledWith({ eventId: 'p1', songListItemId: 'i2', skillId: 'k-tenor', memberId: 'm1' }),
    )
  })

  it('asks for confirmation naming existing assignments when replacing with a member already assigned elsewhere', async () => {
    const organist = {
      id: 'a2',
      memberId: 'm4',
      memberName: 'Simon Phan Văn Đức',
      skillId: 'k-organ',
      skillName: 'Organ',
      songListItemId: null,
      source: 'manual' as const,
    }
    withRoster({ ...roster, assignments: [...roster.assignments, organist] }, [tenorShort], [organ])
    const replace = vi.spyOn(rosterApi, 'replaceAssignment').mockResolvedValue()
    renderRoster()
    await showSongs()

    fireEvent.click(await screen.findByRole('button', { name: /Giuse Vũ Đình Khôi, Tenor/ }))
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Thay ca viên' }))
    fireEvent.click(await screen.findByTitle('Simon Phan Văn Đức · chưa duyệt kỹ năng này'))

    const confirm = await confirmDialog('Xác nhận thay đổi phân công?')
    expect(within(confirm).getByText('Organ · Cả Thánh lễ')).toBeInTheDocument()
    expect(replace).not.toHaveBeenCalled()

    fireEvent.click(within(confirm).getByRole('button', { name: 'Xác nhận thay' }))
    await waitFor(() => expect(replace).toHaveBeenCalledWith('a1', 'm4'))
  })
})

describe('the Mass chosen on another page of the area (owner 2026-12-19)', () => {
  const later = { id: 'p2', eventName: 'Lễ Bổn mạng', date: dayjs().add(9, 'day').format('YYYY-MM-DD'), songListStatus: 'approved' as const }
  const nearest = { id: 'p1', eventName: 'Thánh lễ Hôn Phối', date: dayjs().add(5, 'day').format('YYYY-MM-DD'), songListStatus: 'approved' as const }
  beforeEach(() => {
    vi.mocked(programsApi.listPrograms).mockResolvedValue(programPage(nearest, later))
    withRoster(roster)
  })
  const shown = async () => (await screen.findByRole('combobox', { name: 'Thánh lễ' })).closest('.ant-select')?.textContent

  it('opens on it without a Mass in the link', async () => {
    sessionStorage.setItem('harmonia.draft.picked-program', 'p2')
    renderPage(<RosterPage />, '/director/roster')
    await waitFor(async () => expect(await shown()).toContain('Lễ Bổn mạng'))
  })

  it('opens on the nearest Mass when the one remembered is no longer upcoming', async () => {
    sessionStorage.setItem('harmonia.draft.picked-program', 'gone')
    renderPage(<RosterPage />, '/director/roster')
    await waitFor(async () => expect(await shown()).toContain('Thánh lễ Hôn Phối'))
    // A default is no choice: nothing is remembered for the other pages.
    expect(sessionStorage.getItem('harmonia.draft.picked-program')).toBe('gone')
  })

  it('remembers the Mass of the link, not the nearest one shown by default', async () => {
    renderPage(<RosterPage />, '/director/roster')
    await waitFor(async () => expect(await shown()).toContain('Thánh lễ Hôn Phối'))
    expect(sessionStorage.getItem('harmonia.draft.picked-program')).toBeNull()
    cleanup()
    renderPage(<RosterPage />, '/director/roster', '/director/roster?programId=p2')
    await waitFor(() => expect(sessionStorage.getItem('harmonia.draft.picked-program')).toBe('p2'))
  })
})
