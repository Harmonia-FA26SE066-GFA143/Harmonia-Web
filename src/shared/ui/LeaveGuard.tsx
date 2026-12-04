import { Modal } from 'antd'
import type { ReactNode } from 'react'
import { useBeforeUnload, useBlocker } from 'react-router'

export interface LeaveGuardProps {
  /** True while there is typed input that leaving the page would drop. */
  when: boolean
  title: ReactNode
  children: ReactNode
}

/**
 * Asks before leaving the page (another route, reload or closing the tab) while `when` holds (form-input audit #14).
 * Same dialog as the assignment, attendance and song-list pages.
 */
export function LeaveGuard({ when, title, children }: Readonly<LeaveGuardProps>) {
  const blocker = useBlocker(({ currentLocation, nextLocation }) => when && currentLocation.pathname !== nextLocation.pathname)
  useBeforeUnload((event) => {
    if (when) event.preventDefault()
  })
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
