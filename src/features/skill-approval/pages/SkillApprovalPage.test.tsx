import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api/errors'
import { renderPage } from '@/test/renderPage'
import * as api from '../api/memberSkillsApi'
import type { PendingSkill } from '../types'
import { SkillApprovalPage } from './SkillApprovalPage'

const tenor: PendingSkill = {
  id: 's1',
  memberId: 'm1',
  memberName: 'Giuse Vũ Đình Khôi',
  skillName: 'Tenor',
  categoryName: 'Bè hát',
  declaredAt: '2026-11-10T02:00:00Z',
}

const page = (items: PendingSkill[]) => ({ items, pageNumber: 1, pageSize: 20, totalCount: items.length, totalPages: items.length ? 1 : 0 })
const renderApproval = () => renderPage(<SkillApprovalPage />, '/director/skills')

afterEach(() => vi.restoreAllMocks())

describe('SkillApprovalPage', () => {
  it('says when no declaration is waiting', async () => {
    vi.spyOn(api, 'listPendingSkills').mockResolvedValue(page([]))
    renderApproval()

    expect(await screen.findByRole('heading', { name: 'Không có kỹ năng nào chờ duyệt' })).toBeInTheDocument()
  })

  it('approves only after the confirmation', async () => {
    vi.spyOn(api, 'listPendingSkills').mockResolvedValue(page([tenor]))
    const approve = vi.spyOn(api, 'approveSkill').mockResolvedValue()
    renderApproval()

    fireEvent.click(await screen.findByRole('button', { name: 'Duyệt Nam cao của Giuse Vũ Đình Khôi' }))
    expect(approve).not.toHaveBeenCalled()
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Duyệt' }))

    await waitFor(() => expect(approve.mock.calls[0]?.[0]).toBe('s1'))
    expect(await screen.findByText('Đã duyệt Nam cao của Giuse Vũ Đình Khôi.')).toBeInTheDocument()
  })

  it('groups declarations by member and approves all of one member at once, saying which could not be approved', async () => {
    const bass = { ...tenor, id: 's2', skillName: 'Bass' }
    const anna = { ...tenor, id: 's3', memberId: 'm2', memberName: 'Anna Mai', skillName: 'Soprano' }
    vi.spyOn(api, 'listPendingSkills').mockResolvedValue(page([tenor, anna, bass]))
    const approveMany = vi.spyOn(api, 'approveSkills').mockResolvedValue({ approved: 1, failed: [{ id: 's2', code: 'MEMBER_SKILL_ALREADY_REVIEWED' }] })
    renderApproval()

    // The other member's group is separate and has no "all" button for a single declaration.
    expect(within(await screen.findByRole('region', { name: 'Anna Mai' })).queryByRole('button', { name: /Duyệt cả/ })).toBeNull()
    const khoi = screen.getByRole('region', { name: 'Giuse Vũ Đình Khôi' })
    expect(within(khoi).getAllByRole('row')).toHaveLength(3)
    fireEvent.click(within(khoi).getByRole('button', { name: 'Duyệt cả 2 kỹ năng của Giuse Vũ Đình Khôi' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Duyệt 2 kỹ năng' }))

    await waitFor(() => expect(approveMany).toHaveBeenCalledWith(['s1', 's2']))
    expect(await screen.findByText(/Đã duyệt 1 kỹ năng của Giuse Vũ Đình Khôi; 1 khai báo không duyệt được/)).toBeInTheDocument()
  })

  it('asks for the reason of a rejection and sends it trimmed', async () => {
    vi.spyOn(api, 'listPendingSkills').mockResolvedValue(page([tenor]))
    const reject = vi.spyOn(api, 'rejectSkill').mockResolvedValue()
    renderApproval()

    fireEvent.click(await screen.findByRole('button', { name: 'Từ chối Nam cao của Giuse Vũ Đình Khôi' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Từ chối' }))
    expect(await within(dialog).findByText('Vui lòng nhập lý do từ chối.')).toBeInTheDocument()
    expect(reject).not.toHaveBeenCalled()

    fireEvent.change(within(dialog).getByLabelText('Lý do từ chối'), { target: { value: '  Chưa đúng bè  ' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Từ chối' }))
    await waitFor(() => expect(reject.mock.calls[0]).toEqual(['s1', 'Chưa đúng bè']))
  })

  it('explains a declaration another Choir Director already decided', async () => {
    vi.spyOn(api, 'listPendingSkills').mockResolvedValue(page([tenor]))
    vi.spyOn(api, 'approveSkill').mockRejectedValue(new ApiError(409, { code: 'MEMBER_SKILL_ALREADY_REVIEWED' }))
    renderApproval()

    fireEvent.click(await screen.findByRole('button', { name: 'Duyệt Nam cao của Giuse Vũ Đình Khôi' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Duyệt' }))

    expect(await screen.findByText(/đã được Ca trưởng khác xử lý/)).toBeInTheDocument()
  })

  it('uses ACTIONS_COLUMN_TITLE and EmptyCell for missing evidence, with no level column (BE d497b1d)', async () => {
    vi.spyOn(api, 'listPendingSkills').mockResolvedValue(page([{ ...tenor, evidence: undefined }]))
    renderApproval()

    const table = await screen.findByRole('table')
    expect(within(table).getByRole('columnheader', { name: 'Thao tác' })).toBeInTheDocument()
    expect(within(table).queryByRole('columnheader', { name: 'Trình độ' })).toBeNull()
    expect(within(table).getByText('Không đính kèm')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Từ chối Nam cao của Giuse Vũ Đình Khôi' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByRole('button', { name: 'Hủy' })).toBeInTheDocument()
  })
})
