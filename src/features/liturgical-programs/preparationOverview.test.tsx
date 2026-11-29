import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as dates from '@/lib/api/dates'
import * as programsApi from './api/programsApi'
import { useNextProgram } from './hooks/usePrograms'
import { preparationItems } from './preparationOverview'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('preparationItems', () => {
  it('computes days until celebration against Vietnam today (VietnamTime.Today)', () => {
    vi.spyOn(dates, 'vietnamToday').mockReturnValue('2099-12-05')

    const items = preparationItems({ date: '2099-12-05', viewer: 'director' })
    expect(items.find((item) => item.label === 'Cử hành')).toEqual({
      label: 'Cử hành',
      value: 'Hôm nay',
      state: 'todo',
    })
  })
})

describe('useNextProgram', () => {
  it('picks the next published program using Vietnam wall-clock time (vietnamNow)', async () => {
    vi.spyOn(dates, 'vietnamToday').mockReturnValue('2099-12-05')
    vi.spyOn(dates, 'vietnamNow').mockReturnValue('2099-12-05T10:00')
    vi.spyOn(programsApi, 'listPrograms').mockResolvedValue({
      items: [
        {
          id: 'morning',
          eventName: 'Lễ sáng',
          date: '2099-12-05',
          time: '09:00',
          locationName: 'Nhà thờ',
          status: 'published',
          songListDueDate: '2099-11-28',
          isSongListOverdue: false,
        },
        {
          id: 'evening',
          eventName: 'Lễ tối',
          date: '2099-12-05',
          time: '18:00',
          locationName: 'Nhà thờ',
          status: 'published',
          songListDueDate: '2099-11-28',
          isSongListOverdue: false,
        },
      ],
      pageNumber: 1,
      pageSize: 100,
      totalCount: 2,
      totalPages: 1,
    })

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    )

    const { result } = renderHook(() => useNextProgram(), { wrapper })
    await waitFor(() => expect(result.current?.id).toBe('evening'))
  })
})
