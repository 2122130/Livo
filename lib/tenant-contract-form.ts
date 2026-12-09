import { isIsoDate } from '@/lib/contract-period'

// 入居フォームから、連絡先と契約満了日を取り出す(空欄はnull)
export function readTenantContract(formData: FormData) {
  const str = (k: string) => {
    const v = formData.get(k)
    const s = typeof v === 'string' ? v.normalize('NFKC').trim() : ''
    return s === '' ? null : s
  }
  const end = str('contract_end_date')
  const start = str('move_in_date')
  if (end && !isIsoDate(end)) throw new Error('契約満了日の形が正しくありません')
  if (end && start && end <= start) throw new Error('契約満了日は入居日より後の日付にしてください')
  return {
    tenant_tel: str('tenant_tel'),
    tenant_email: str('tenant_email'),
    contract_end_date: end,
  }
}
