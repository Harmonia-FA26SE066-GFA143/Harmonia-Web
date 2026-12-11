import { Alert } from 'antd'
import { useSyncExternalStore } from 'react'
import { Icon } from './icons'

function subscribe(onChange: () => void) {
  window.addEventListener('online', onChange)
  window.addEventListener('offline', onChange)
  return () => {
    window.removeEventListener('online', onChange)
    window.removeEventListener('offline', onChange)
  }
}

function getSnapshot() {
  return navigator.onLine
}

/** Persistent connection status for authenticated pages; queries retry when the browser reports reconnection. */
export function OfflineNotice() {
  const online = useSyncExternalStore(subscribe, getSnapshot, () => true)
  if (online) return null

  return (
    <Alert
      type="warning"
      showIcon
      icon={<Icon name="offline" />}
      role="status"
      title="Đang mất kết nối mạng"
      description="Một số nội dung có thể chưa hiển thị đầy đủ. Trang sẽ tự động cập nhật ngay khi có kết nối mạng trở lại."
      style={{ marginBottom: 16 }}
    />
  )
}
