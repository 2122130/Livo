import { describe, it, expect } from 'vitest'
import { canModify } from '@/lib/permissions'

describe('削除してよいか', () => {
  it('自社のデータは消せる', () => expect(canModify({ org_id: 'A', role: 'member' }, { org_id: 'A' })).toBe(true))
  it('他社のデータは消せない', () => expect(canModify({ org_id: 'A', role: 'admin' }, { org_id: 'B' })).toBe(false))
  it('システム管理者は他社のデータも消せる', () => expect(canModify({ org_id: 'SYS', role: 'system' }, { org_id: 'B' })).toBe(true))
  it('見つからないものは消せない', () => expect(canModify({ org_id: 'A', role: 'system' }, null)).toBe(false))
  it('数字と文字のIDも同じものとして比べる', () => expect(canModify({ org_id: 1, role: 'member' }, { org_id: '1' })).toBe(true))
})
