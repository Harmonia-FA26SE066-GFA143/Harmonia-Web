import { App, Button, Flex, Typography } from 'antd'
import dayjs from 'dayjs'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { useBackgroundTasks, type BackgroundTask } from '@/shared/tasks/BackgroundTasks'
import { Icon, NeumeSpinner, ViewDrawer } from '@/shared/ui'
import { colors, component, radius, spacing, typography } from '@/styles/tokens'

const statusText: Record<BackgroundTask['status'], string> = { running: 'Đang chạy', succeeded: 'Đã xong', failed: 'Không thành công' }

function StatusIcon({ status }: Readonly<{ status: BackgroundTask['status'] }>) {
  if (status === 'running') return <NeumeSpinner size={14} />
  if (status === 'succeeded') return <Icon name="check-circle" style={{ color: 'var(--hm-success)' }} />
  return <Icon name="close-circle" style={{ color: colors.error }} />
}

/**
 * The tasks of this tab in the running head: a turning neume and the number running, a list of the session's tasks, and
 * one notification when each finishes, wherever the Director is by then. It never moves the Director back by itself.
 */
export function TaskCenter() {
  const { tasks, retry, dismiss, markNotified } = useBackgroundTasks()
  const { notification } = App.useApp()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const running = tasks.filter((task) => task.status === 'running').length

  const openResult = (to: string, id?: string) => {
    if (id) notification.destroy(id)
    setOpen(false)
    navigate(to)
  }

  useEffect(() => {
    for (const task of tasks) {
      if (task.status === 'running' || task.notified) continue
      markNotified(task.id)
      const { action } = task.result ?? {}
      notification[task.status === 'succeeded' ? 'success' : 'error']({
        key: task.id,
        title: task.title,
        description: task.status === 'succeeded' ? task.result?.summary : task.error,
        duration: 8,
        actions:
          task.status === 'failed' ? (
            <Button
              size="small"
              onClick={() => {
                notification.destroy(task.id)
                retry(task.id)
              }}
            >
              Thử lại
            </Button>
          ) : (
            action && (
              <Button size="small" type="primary" onClick={() => openResult(action.to, task.id)}>
                {action.label}
              </Button>
            )
          ),
      })
    }
    // openResult only closes over stable setters and navigate.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [tasks, markNotified, notification, retry])

  if (tasks.length === 0 && !open) return null
  return (
    <>
      {tasks.length > 0 && (
        <Button
          className="hm-chrome-btn"
          type="text"
          aria-label={running ? `${running} tiến trình đang chạy. Mở danh sách tiến trình` : 'Mở danh sách tiến trình'}
          onClick={() => setOpen(true)}
          icon={running ? <NeumeSpinner size={16} /> : <Icon name="tasks" />}
        >
          {running > 0 && <span aria-hidden>{running}</span>}
        </Button>
      )}
      <ViewDrawer title="Tiến trình" open={open} onClose={() => setOpen(false)} size={component.drawer.sm}>
        <Typography.Paragraph type="secondary" style={{ marginTop: 0 }}>
          Tiến trình vẫn tiếp tục khi bạn chuyển sang trang khác. Tải lại trang hoặc đóng thẻ trình duyệt sẽ dừng công việc đang xử lý.
        </Typography.Paragraph>
        {tasks.length === 0 ? (
          <Typography.Text type="secondary">Không còn tiến trình nào trong phiên này.</Typography.Text>
        ) : (
          <Flex component="ul" vertical gap={spacing.sm} style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {tasks.map((task) => (
              <Flex
                component="li"
                key={task.id}
                vertical
                gap={spacing.xs}
                style={{ padding: spacing.md, border: `1px solid ${colors.border}`, borderRadius: radius.lg }}
              >
                <Flex align="center" gap={spacing.sm}>
                  <span aria-hidden style={{ display: 'inline-flex', color: colors.primary }}>
                    <StatusIcon status={task.status} />
                  </span>
                  <Typography.Text strong style={{ flex: 1, minWidth: 0 }}>
                    {task.title}
                  </Typography.Text>
                </Flex>
                <Typography.Text type="secondary" style={{ fontSize: typography.metadata.fontSize }}>
                  {statusText[task.status]} · bắt đầu {dayjs(task.startedAt).format('HH:mm')}
                </Typography.Text>
                {task.status === 'succeeded' && task.result && <Typography.Text>{task.result.summary}</Typography.Text>}
                {task.status === 'failed' && <Typography.Text type="danger">{task.error}</Typography.Text>}
                {task.status !== 'running' && (
                  <Flex gap={spacing.sm} wrap style={{ marginTop: spacing.xs }}>
                    {task.status === 'succeeded' && task.result?.action && (
                      <Button size="small" type="primary" onClick={() => openResult(task.result!.action!.to)}>
                        {task.result.action.label}
                      </Button>
                    )}
                    {task.status === 'failed' && (
                      <Button size="small" onClick={() => retry(task.id)}>
                        Thử lại
                      </Button>
                    )}
                    <Button size="small" type="text" onClick={() => dismiss(task.id)}>
                      Bỏ khỏi danh sách
                    </Button>
                  </Flex>
                )}
              </Flex>
            ))}
          </Flex>
        )}
      </ViewDrawer>
    </>
  )
}
