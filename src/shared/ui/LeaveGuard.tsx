import { Modal } from 'antd'
import type { ReactNode } from 'react'
import { useBeforeUnload, useBlocker } from 'react-router'

export interface LeaveGuardProps {
  /** True while there is typed input that leaving the page would drop. */
  when: boolean
  title: ReactNode
  children: ReactNode
  /** Also ask when only the query string changes, e.g. another program chosen on the same page. */
  includeSearch?: boolean
}

/**
 * Asks before leaving the page (another route, reload or closing the tab) while `when` holds (form-input audit #14).
 * Same dialog as the assignment, attendance and song-list pages. Mounted only while `when` holds: a router keeps one
 * blocker at a time, so idle guards on the same page never compete.
 */
export function LeaveGuard({ when, ...props }: Readonly<LeaveGuardProps>) {
  return when ? <ActiveLeaveGuard {...props} /> : null
}

function ActiveLeaveGuard({ title, children, includeSearch = false }: Readonly<Omit<LeaveGuardProps, 'when'>>) {
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      currentLocation.pathname !== nextLocation.pathname || (includeSearch && currentLocation.search !== nextLocation.search),
  )
  useBeforeUnload((event) => event.preventDefault())
  return (
    <Modal
      open={blocker.state === 'blocked'}
      title={title}
      okText="Rời khỏi trang"
      cancelText="Ở lại"
      okButtonProps={{ danger: true }}
      onOk={() => blocker.proceed?.()}
      onCancel={() => blocker.reset?.()}
    >
      {children}
    </Modal>
  )
}
