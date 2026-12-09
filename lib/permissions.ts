import { ROLE } from '@/constants/kbn'

// 消してよいデータか: 自社のデータか、システム管理者(全組織を扱う)なら可
export function canModify(
  account: { org_id: unknown; role: string },
  target: { org_id: unknown } | null | undefined,
): boolean {
  if (!target) return false
  if (account.role === ROLE.SYSTEM) return true
  return String(target.org_id) === String(account.org_id)
}
