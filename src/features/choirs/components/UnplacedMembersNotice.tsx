import { Alert, Typography } from 'antd'
import { useAllChoirMembers } from '@/features/members'
import { spacing } from '@/styles/tokens'
import { useMembersOfChoirs } from '../hooks/useChoirs'
import type { Choir } from '../types'

const named = 8

/**
 * Admin: the active Choir Members who are in no choir. A new account, created by the Admin or from a join request,
 * starts in none, and only members of a serving choir can be asked to serve or given practice (ChoirScopeService).
 * The member profile carries no choir (tbd-backlog B54), so the list is worked out here from every choir's members.
 * ponytail: reads every page of active profiles plus one request per choir; the BE filter of B54 would replace both.
 */
export function UnplacedMembersNotice({ choirs }: Readonly<{ choirs: Choir[] }>) {
  const profiles = useAllChoirMembers()
  const placed = useMembersOfChoirs(choirs.map((choir) => choir.id))
  // A failed read must not look like "everyone is placed".
  if (profiles.isError || placed.isError)
    return <Alert type="warning" showIcon style={{ marginBottom: spacing.md }} title="Không thể kiểm tra danh sách ca viên chưa thuộc ca đoàn." />
  if (!profiles.data || !placed.data) return null

  const inAChoir = new Set(placed.data.map((member) => member.memberId))
  // A profile kept after its account became Choir Director or Parish Priest is not waiting for a choir.
  const unplaced = profiles.data.filter((member) => !inAChoir.has(member.id) && (member.roleName ?? 'ChoirMember') === 'ChoirMember')
  if (unplaced.length === 0) return null

  const names = unplaced.slice(0, named).map((member) => member.fullName).join(', ')
  const more = unplaced.length - named
  return (
    <Alert
      type="warning"
      showIcon
      style={{ marginBottom: spacing.md }}
      title={`${unplaced.length} ca viên chưa thuộc ca đoàn nào`}
      description={
        <>
          <Typography.Text>
            {names}
            {more > 0 && ` và ${more} người khác`}.
          </Typography.Text>{' '}
          Ca viên chưa thuộc ca đoàn sẽ chưa nhận được lời mời phục vụ và bài tập luyện tập. Hãy chọn “Ca viên” ở ca đoàn phù hợp để thêm ca viên vào.
        </>
      }
    />
  )
}
