import { Button } from 'antd'
import { useNavigate } from 'react-router'
import { LockedDoor } from '@/shared/ui'
import { StatusPage } from './StatusPage'

/** Shown when a signed-in role opens another role's workspace; its own workspace is one click away. */
export function ForbiddenPage({ homePath, inShell = false }: Readonly<{ homePath: string; inShell?: boolean }>) {
  const navigate = useNavigate()
  return (
    <StatusPage
      inShell={inShell}
      tabTitle="Không có quyền truy cập"
      picture={<LockedDoor width={240} />}
      code="Lỗi 403"
      title="Không có quyền truy cập"
      description="Trang này dành cho vai trò phụ trách khác trong giáo xứ. Xin vui lòng quay về trang làm việc của mình."
      actions={
        <Button type="primary" onClick={() => navigate(homePath)}>
          Về trang của tôi
        </Button>
      }
    />
  )
}
