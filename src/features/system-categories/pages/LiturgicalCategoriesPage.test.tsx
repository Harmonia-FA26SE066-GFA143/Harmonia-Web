import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as client from '@/lib/api/client'
import { ApiError } from '@/lib/api/errors'
import { renderPage } from '@/test/renderPage'
import * as categoriesApi from '../api/categoriesApi'
import * as namesApi from '../api/liturgicalNamesApi'
import type { LiturgicalSeason } from '../types'
import { LiturgicalCategoriesPage } from './LiturgicalCategoriesPage'

const advent: LiturgicalSeason = {
  id: 's1',
  name: 'Mùa Vọng',
  calendarKey: null,
  startDate: '2026-11-29',
  endDate: '2026-12-24',
  colorHex: '#6B3FA0',
  isActive: true,
}

afterEach(() => {
  vi.restoreAllMocks()
})

function enterDate(placeholderIndex: number, value: string) {
  const input = screen.getAllByPlaceholderText('Chọn ngày')[placeholderIndex]
  fireEvent.mouseDown(input)
  fireEvent.change(input, { target: { value } })
  fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' })
}

describe('LiturgicalCategoriesPage', () => {
  it('offers the FE-50 catalogs, the three the backend added and the fixed Mass times as tabs', async () => {
    vi.spyOn(categoriesApi, 'listSeasons').mockRejectedValue(new ApiError(403, undefined))
    renderPage(<LiturgicalCategoriesPage />, '/admin/liturgical-categories')

    for (const name of [
      'Mùa phụng vụ',
      'Loại Thánh lễ',
      'Loại nghi thức',
      'Danh mục lễ',
      'Chủ đề bài hát',
      'Phần phụng vụ',
      'Nơi cử hành',
      'Giờ lễ cố định',
      'Tên phụng vụ',
    ]) {
      expect(screen.getByRole('tab', { name })).toBeInTheDocument()
    }
    expect(await screen.findByRole('heading', { name: 'Không thể tải danh mục mùa phụng vụ' })).toBeInTheDocument()
  })

  it('shows season dates and colour, and loads the catalog of the selected tab', async () => {
    vi.spyOn(categoriesApi, 'listSeasons').mockResolvedValue([advent])
    const list = vi
      .spyOn(categoriesApi, 'listCatalogItems')
      .mockResolvedValue([{ id: 'm1', name: 'Lễ Chúa Nhật', description: null, isActive: true }])
    renderPage(<LiturgicalCategoriesPage />, '/admin/liturgical-categories')

    expect(await screen.findByText('Mùa Vọng')).toBeInTheDocument()
    expect(screen.getByText('29/11/2026 – 24/12/2026')).toBeInTheDocument()
    expect(screen.getByText('#6B3FA0')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('tab', { name: 'Loại Thánh lễ' }))
    expect(await screen.findByText('Lễ Chúa Nhật')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Thêm loại Thánh lễ/ })).toBeInTheDocument()
    await waitFor(() => expect(list).toHaveBeenCalledWith('massTypes'))
  })

  it('requires the end of a season to come after its start', async () => {
    vi.spyOn(categoriesApi, 'listSeasons').mockResolvedValue([advent])
    const save = vi.spyOn(categoriesApi, 'saveSeason')
    renderPage(<LiturgicalCategoriesPage />, '/admin/liturgical-categories')

    fireEvent.click(await screen.findByRole('button', { name: /Thêm mùa phụng vụ/ }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Tên mùa phụng vụ' }), { target: { value: 'Mùa Giáng Sinh' } })
    enterDate(0, '10/01/2027')
    enterDate(1, '25/12/2026')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Thêm' }))

    expect(await within(dialog).findByText('Ngày kết thúc phải sau ngày bắt đầu.')).toBeInTheDocument()
    expect(save).not.toHaveBeenCalled()
  })

  it('adds a season with its dates and reports an overlap from the backend', async () => {
    vi.spyOn(categoriesApi, 'listSeasons').mockResolvedValue([advent])
    const save = vi
      .spyOn(categoriesApi, 'saveSeason')
      .mockRejectedValue(new ApiError(409, { code: 'LITURGICAL_SEASON_DATE_OVERLAP' }))
    renderPage(<LiturgicalCategoriesPage />, '/admin/liturgical-categories')

    fireEvent.click(await screen.findByRole('button', { name: /Thêm mùa phụng vụ/ }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Tên mùa phụng vụ' }), { target: { value: 'Mùa Giáng Sinh' } })
    enterDate(0, '20/12/2026')
    enterDate(1, '10/01/2027')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Thêm' }))

    await waitFor(() =>
      expect(save).toHaveBeenCalledWith(undefined, {
        name: 'Mùa Giáng Sinh',
        startDate: '2026-12-20',
        endDate: '2027-01-10',
        isActive: true,
      }),
    )
    expect(await screen.findByText('Khoảng ngày này trùng với một mùa phụng vụ khác đang dùng.')).toBeInTheDocument()
    expect(within(dialog).getByRole('textbox', { name: 'Tên mùa phụng vụ' })).toHaveValue('Mùa Giáng Sinh')
  })

  it('reads a season tied to the calendar without dates and saves one with no dates (BE a395ce0)', async () => {
    vi.spyOn(categoriesApi, 'listSeasons').mockResolvedValue([{ ...advent, id: 's2', name: 'Mùa Chay', calendarKey: 'Lent', startDate: null, endDate: null }])
    const save = vi.spyOn(categoriesApi, 'saveSeason').mockRejectedValue(new ApiError(409, { code: 'LITURGICAL_SEASON_CALENDAR_KEY_DUPLICATE' }))
    renderPage(<LiturgicalCategoriesPage />, '/admin/liturgical-categories')

    expect(await screen.findByText('Theo lịch: Mùa Chay (hằng năm)')).toBeInTheDocument()
    expect(screen.queryByText(/Invalid Date/)).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: /Thêm mùa phụng vụ/ }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Tên mùa phụng vụ' }), { target: { value: 'Mùa Chay 2' } })
    fireEvent.mouseDown(within(dialog).getByRole('combobox', { name: 'Theo mùa của lịch phụng vụ' }))
    fireEvent.click(await screen.findByTitle('Mùa Chay'))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Thêm' }))

    await waitFor(() => expect(save).toHaveBeenCalledWith(undefined, { name: 'Mùa Chay 2', calendarKey: 'Lent', isActive: true }))
    expect(await screen.findByText('Đã có một mùa phụng vụ đang dùng gắn với mùa này của lịch phụng vụ.')).toBeInTheDocument()
  })

  it('adds a liturgical slot with its default order', async () => {
    vi.spyOn(categoriesApi, 'listSeasons').mockResolvedValue([])
    vi.spyOn(categoriesApi, 'listSlots').mockResolvedValue([{ id: 'sl1', name: 'Ca nhập lễ', defaultOrder: 1, isActive: true }])
    const save = vi
      .spyOn(categoriesApi, 'saveSlot')
      .mockResolvedValue({ id: 'sl2', name: 'Đáp ca', defaultOrder: 2, isActive: true })
    renderPage(<LiturgicalCategoriesPage />, '/admin/liturgical-categories')

    fireEvent.click(screen.getByRole('tab', { name: 'Phần phụng vụ' }))
    expect(await screen.findByText('Ca nhập lễ')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Thêm phần phụng vụ/ }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Tên phần phụng vụ' }), { target: { value: ' Đáp ca ' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Thêm' }))
    expect(await within(dialog).findByText('Vui lòng nhập thứ tự mặc định.')).toBeInTheDocument()

    fireEvent.change(within(dialog).getByRole('spinbutton', { name: 'Thứ tự mặc định' }), { target: { value: '2' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Thêm' }))
    await waitFor(() => expect(save).toHaveBeenCalledWith(undefined, { name: 'Đáp ca', defaultOrder: 2, isActive: true }))
  })

  it('sets the people a liturgical slot always needs, one row per skill', async () => {
    vi.spyOn(categoriesApi, 'listSeasons').mockResolvedValue([])
    vi.spyOn(categoriesApi, 'listSlots').mockResolvedValue([{ id: 'sl2', name: 'Đáp ca', defaultOrder: 2, isActive: true }])
    vi.spyOn(categoriesApi, 'getSlotRequirements').mockResolvedValue([{ skillId: 'k1', skillName: 'Xướng đáp ca', requiredCount: 1 }])
    vi.spyOn(categoriesApi, 'listLookup').mockResolvedValue([
      { id: 'k1', name: 'Xướng đáp ca' },
      { id: 'k2', name: 'Đàn organ' },
    ])
    const save = vi.spyOn(categoriesApi, 'saveSlotRequirements').mockResolvedValue([])
    renderPage(<LiturgicalCategoriesPage />, '/admin/liturgical-categories', '/admin/liturgical-categories?tab=liturgicalSlots')

    expect(await screen.findByText('Xướng đáp ca ×1')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Sửa vị trí cần cho Đáp ca' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: /Thêm kỹ năng/ }))
    fireEvent.mouseDown(within(dialog).getByRole('combobox', { name: 'Kỹ năng 2' }))
    fireEvent.click(await screen.findByTitle('Đàn organ'))
    fireEvent.change(within(dialog).getByRole('spinbutton', { name: 'Số người 2' }), { target: { value: '2' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }))

    await waitFor(() =>
      expect(save).toHaveBeenCalledWith('sl2', [
        { skillId: 'k1', requiredCount: 1 },
        { skillId: 'k2', requiredCount: 2 },
      ]),
    )
    expect(await screen.findByText('Đã lưu vị trí cần cho Đáp ca.')).toBeInTheDocument()
  })

  it('places a song theme under another, never under one of its own sub-themes, and explains a refusal', async () => {
    vi.spyOn(categoriesApi, 'listSeasons').mockResolvedValue([])
    vi.spyOn(categoriesApi, 'listSongThemes').mockResolvedValue([
      { id: 't1', name: 'Kính Chúa', description: null, isActive: true, parentId: null },
      { id: 't2', name: 'Thánh Thể', description: null, isActive: true, parentId: 't1' },
      { id: 't3', name: 'Đức Maria', description: null, isActive: true, parentId: null },
    ])
    const save = vi.spyOn(categoriesApi, 'saveSongTheme').mockResolvedValue({
      id: 't1',
      name: 'Kính Chúa',
      description: null,
      isActive: true,
      parentId: 't3',
    })
    renderPage(<LiturgicalCategoriesPage />, '/admin/liturgical-categories', '/admin/liturgical-categories?tab=songThemes')

    // A sub-theme shows where it sits.
    const subTheme = (await screen.findByText('Thánh Thể')).closest('tr') as HTMLElement
    expect(within(subTheme).getByText('Kính Chúa')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Chỉnh sửa Kính Chúa' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.mouseDown(within(dialog).getByRole('combobox', { name: 'Chủ đề cha' }))
    const subThemeNode = (await screen.findAllByTitle('Thánh Thể')).find((node) => node.closest('.ant-select-tree-treenode'))
    expect(subThemeNode?.closest('.ant-select-tree-treenode')).toHaveClass('ant-select-tree-treenode-disabled')
    fireEvent.click((await screen.findAllByTitle('Đức Maria')).find((node) => node.closest('.ant-select-tree-treenode')) as HTMLElement)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu thay đổi' }))
    await waitFor(() => expect(save).toHaveBeenCalledWith('t1', expect.objectContaining({ name: 'Kính Chúa', parentId: 't3' })))

    save.mockRejectedValue(new ApiError(409, { code: 'SONG_THEME_HAS_ACTIVE_CHILDREN' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Chỉnh sửa Kính Chúa' }))
    const again = await screen.findByRole('dialog')
    fireEvent.click(within(again).getByRole('switch', { name: 'Đang sử dụng' }))
    fireEvent.click(within(again).getByRole('button', { name: 'Lưu thay đổi' }))
    expect(await screen.findByText('Chủ đề này còn chủ đề con đang dùng. Vui lòng ngừng dùng các chủ đề con trước.')).toBeInTheDocument()
  })

  it('lists the fixed Mass times with their catalog names and switches one off', async () => {
    vi.spyOn(categoriesApi, 'listSeasons').mockResolvedValue([])
    vi.spyOn(categoriesApi, 'listCatalogItems').mockResolvedValue([{ id: 'm1', name: 'Lễ Chúa Nhật', description: null, isActive: true }])
    vi.spyOn(categoriesApi, 'listLocations').mockResolvedValue([{ id: 'loc-1', name: 'Nhà thờ chính', address: null, isActive: true }])
    const schedule = { id: 'ms1', dayOfWeek: 'Sunday' as const, time: '05:00', massTypeId: 'm1', locationId: 'loc-1', title: 'Lễ sáng sớm', isActive: true }
    vi.spyOn(categoriesApi, 'listMassSchedules').mockResolvedValue([schedule])
    const request = vi.spyOn(client, 'apiRequest').mockResolvedValue({ ...schedule, time: '05:00:00', isActive: false })
    renderPage(<LiturgicalCategoriesPage />, '/admin/liturgical-categories')

    fireEvent.click(screen.getByRole('tab', { name: 'Giờ lễ cố định' }))
    expect(await screen.findByText('Lễ sáng sớm')).toBeInTheDocument()
    expect(screen.getByText('Chúa Nhật')).toBeInTheDocument()
    expect(await screen.findByText('Nhà thờ chính')).toBeInTheDocument()
    expect(screen.getByText('Lễ Chúa Nhật')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Chỉnh sửa giờ lễ Chúa Nhật 05:00' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('switch', { name: 'Đang sử dụng' }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu thay đổi' }))

    await waitFor(() =>
      expect(request).toHaveBeenCalledWith('/api/mass-schedules/ms1', {
        method: 'PUT',
        body: JSON.stringify({
          dayOfWeek: 'Sunday',
          time: '05:00:00',
          massTypeId: 'm1',
          locationId: 'loc-1',
          title: 'Lễ sáng sớm',
          isActive: false,
        }),
      }),
    )
    expect(await screen.findByText('Đã lưu thay đổi.')).toBeInTheDocument()
  })

  it('shows "Không có" for a Mass time without a title and labels the title field without "(không bắt buộc)"', async () => {
    vi.spyOn(categoriesApi, 'listSeasons').mockResolvedValue([])
    vi.spyOn(categoriesApi, 'listCatalogItems').mockResolvedValue([{ id: 'm1', name: 'Lễ Chúa Nhật', description: null, isActive: true }])
    vi.spyOn(categoriesApi, 'listLocations').mockResolvedValue([{ id: 'loc-1', name: 'Nhà thờ chính', address: null, isActive: true }])
    vi.spyOn(categoriesApi, 'listMassSchedules').mockResolvedValue([
      { id: 'ms1', dayOfWeek: 'Sunday', time: '05:00', massTypeId: 'm1', locationId: 'loc-gone', title: null, isActive: true },
    ])
    renderPage(<LiturgicalCategoriesPage />, '/admin/liturgical-categories', '/admin/liturgical-categories?tab=massSchedules')

    const row = (await screen.findByText('Chúa Nhật')).closest('tr') as HTMLElement
    expect(within(row).getByText('Không có')).toBeInTheDocument()
    // The locations loaded but this one is not among them: missing, not loading.
    await waitFor(() => expect(within(row).getByText('Chưa cập nhật')).toBeInTheDocument())
    expect(within(row).queryByText('—')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: /Thêm giờ lễ cố định/ }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByRole('textbox', { name: 'Tiêu đề' })).toBeInTheDocument()
    expect(within(dialog).queryByText(/không bắt buộc/)).toBeNull()
  })

  it('says a Mass time lookup failed and blocks saving until it is retried', async () => {
    vi.spyOn(categoriesApi, 'listSeasons').mockResolvedValue([])
    vi.spyOn(categoriesApi, 'listCatalogItems').mockResolvedValue([{ id: 'm1', name: 'Lễ Chúa Nhật', description: null, isActive: true }])
    const locations = vi.spyOn(categoriesApi, 'listLocations').mockRejectedValue(new ApiError(403, undefined))
    vi.spyOn(categoriesApi, 'listMassSchedules').mockResolvedValue([
      { id: 'ms1', dayOfWeek: 'Sunday', time: '05:00', massTypeId: 'm1', locationId: 'loc-1', title: 'Lễ sáng sớm', isActive: true },
    ])
    renderPage(<LiturgicalCategoriesPage />, '/admin/liturgical-categories', '/admin/liturgical-categories?tab=massSchedules')

    const row = (await screen.findByText('Lễ sáng sớm')).closest('tr') as HTMLElement
    await waitFor(() => expect(within(row).getByText('Chưa tải được')).toBeInTheDocument())

    fireEvent.click(screen.getByRole('button', { name: 'Chỉnh sửa giờ lễ Chúa Nhật 05:00' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('Không tải được danh sách loại Thánh lễ hoặc nơi cử hành.')).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Lưu thay đổi' })).toBeDisabled()

    const calls = locations.mock.calls.length
    fireEvent.click(within(dialog).getByRole('button', { name: /Thử lại/ }))
    await waitFor(() => expect(locations.mock.calls.length).toBeGreaterThan(calls))
  })

  it('shows "Chưa chọn" for a season without a colour', async () => {
    vi.spyOn(categoriesApi, 'listSeasons').mockResolvedValue([{ ...advent, colorHex: null }])
    renderPage(<LiturgicalCategoriesPage />, '/admin/liturgical-categories')

    const row = (await screen.findByText('Mùa Vọng')).closest('tr') as HTMLElement
    expect(within(row).getByText('Chưa chọn')).toBeInTheDocument()
    expect(within(row).queryByText('—')).toBeNull()
  })

  it('translates a name the calendar still shows in English and deletes a translation after asking', async () => {
    vi.spyOn(categoriesApi, 'listSeasons').mockResolvedValue([])
    vi.spyOn(namesApi, 'listUntranslatedNames').mockResolvedValue([{ kind: 'Celebration', englishName: 'Saint Newly Canonized' }])
    const list = vi.spyOn(namesApi, 'listLiturgicalNames').mockResolvedValue({
      items: [{ id: 't1', kind: 'Celebration', englishName: 'Christ the King', vietnameseName: 'Đức Giêsu Kitô, Vua Vũ Trụ' }],
      pageNumber: 1,
      pageSize: 20,
      totalCount: 1,
      totalPages: 1,
    })
    const save = vi
      .spyOn(namesApi, 'saveLiturgicalName')
      .mockResolvedValue({ id: 't2', kind: 'Celebration', englishName: 'Saint Newly Canonized', vietnameseName: 'Thánh Tân Phong' })
    const remove = vi.spyOn(namesApi, 'deleteLiturgicalName').mockResolvedValue()
    renderPage(<LiturgicalCategoriesPage />, '/admin/liturgical-categories')

    fireEvent.click(screen.getByRole('tab', { name: 'Tên phụng vụ' }))
    expect(await screen.findByText('Đức Giêsu Kitô, Vua Vũ Trụ')).toBeInTheDocument()
    expect(list).toHaveBeenCalledWith({ keyword: '', kind: undefined }, { pageNumber: 1, pageSize: 20 })

    fireEvent.click(await screen.findByRole('button', { name: 'Dịch Saint Newly Canonized' }))
    const dialog = await screen.findByRole('dialog')
    // The English name of the calendar is kept exactly as it comes.
    expect(within(dialog).getByRole('textbox', { name: 'Tên tiếng Anh' })).toBeDisabled()
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Tên tiếng Việt' }), { target: { value: 'Thánh Tân Phong' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Thêm' }))
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith(undefined, { kind: 'Celebration', englishName: 'Saint Newly Canonized', vietnameseName: 'Thánh Tân Phong' }),
    )

    fireEvent.click(screen.getByRole('button', { name: 'Xoá bản dịch Christ the King' }))
    const confirm = (await screen.findAllByText(/Xoá bản dịch/))[0].closest('.ant-modal') as HTMLElement
    fireEvent.click(within(confirm).getByRole('button', { name: 'Xoá bản dịch' }))
    await waitFor(() => expect(remove).toHaveBeenCalledWith('t1'))
  })
})
