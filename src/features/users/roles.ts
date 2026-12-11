import type { SystemRole } from '@/shared/types/account'

/** Assignable system roles in Report 1 FE-48 order. Instrumentalist is not a role (UNRESOLVED), so it is absent. */
export const assignableRoles: SystemRole[] = ['priest', 'director', 'member', 'admin']

/** One-line summaries of each role's responsibilities, from docs/business/actors.md (Report 1). */
export const roleDescriptions: Record<SystemRole, string> = {
  priest: 'Lên lịch lễ, duyệt danh sách bài hát, theo dõi chuẩn bị và báo cáo.',
  director: 'Quản lý ca viên, duyệt bè và kỹ năng, xếp lịch tập, quản lý kho bài hát, đề xuất danh sách bài hát, phân công và luyện tập.',
  member: 'Khai báo bè và kỹ năng, xác nhận tham gia lễ, xem danh sách bài hát đã duyệt, luyện tập và gửi bản thu.',
  admin: 'Quản lý tài khoản, gán vai trò, quản lý ca đoàn và danh mục, cấu hình chung, xem báo cáo và lịch sử hoạt động.',
}
