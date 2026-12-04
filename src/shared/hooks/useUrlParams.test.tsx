import { act, fireEvent, render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider, useNavigate } from 'react-router'
import { describe, expect, it } from 'vitest'
import { pageFrom, useUrlParams } from './useUrlParams'

function List() {
  const [{ status, page }, set] = useUrlParams({ status: 'All', page: '1' })
  const navigate = useNavigate()
  return (
    <>
      <p>{`${status} ${pageFrom(page)}`}</p>
      <button onClick={() => set({ status: 'Approved', page: '2' })}>filter</button>
      <button onClick={() => navigate('/other')}>leave</button>
    </>
  )
}

// Audit F-2: the nominations, registrations, join requests and skill approval pages keep their filters through this hook.
describe('useUrlParams', () => {
  it('keeps the filters when the user leaves the page and comes back, without adding a history entry', async () => {
    const router = createMemoryRouter(
      [
        { path: '/list', element: <List /> },
        { path: '/start', element: <p>start</p> },
        { path: '/other', element: <p>other</p> },
      ],
      { initialEntries: ['/start', '/list'], initialIndex: 1 },
    )
    render(<RouterProvider router={router} />)

    fireEvent.click(screen.getByRole('button', { name: 'filter' }))
    expect(screen.getByText('Approved 2')).toBeInTheDocument()
    expect(router.state.location.search).toBe('?status=Approved&page=2')

    fireEvent.click(screen.getByRole('button', { name: 'leave' }))
    await screen.findByText('other')
    await act(() => router.navigate(-1))
    expect(await screen.findByText('Approved 2')).toBeInTheDocument()

    // The filter replaced /list rather than pushing a new entry, so one more Back leaves the list.
    await act(() => router.navigate(-1))
    expect(router.state.location.pathname).toBe('/start')
  })

  it('reads a missing or broken page as the first page', () => {
    expect(pageFrom('')).toBe(1)
    expect(pageFrom('abc')).toBe(1)
    expect(pageFrom('-3')).toBe(1)
    expect(pageFrom('4')).toBe(4)
  })
})
