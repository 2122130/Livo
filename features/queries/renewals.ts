import { createClient } from '@/lib/supabase/server'
import { addDays, daysUntil, todayJst, RENEWAL_NOTICE_DAYS } from '@/lib/contract-period'

export type RenewalRow = {
  tenancy_id: string
  room_id: string
  bukken_id: string
  bukken_name: string
  room_number: string
  tenant_name: string
  tenant_tel: string | null
  move_in_date: string
  contract_end_date: string
  days_left: number
}

// 入居中で、契約満了が90日以内(過ぎているものも含む)の部屋
export async function getUpcomingRenewals(): Promise<RenewalRow[]> {
  const supabase = await createClient()
  const today = todayJst()
  const { data: list, error } = await supabase
    .from('t250_rent_room_tenancy')
    .select('tenancy_id, room_id, bukken_id, tenant_name, tenant_tel, move_in_date, contract_end_date')
    .is('move_out_date', null)
    .eq('mukou_kbn', 0)
    .not('contract_end_date', 'is', null)
    .lte('contract_end_date', addDays(today, RENEWAL_NOTICE_DAYS))
    .order('contract_end_date')
  if (error) throw error
  if (!list || list.length === 0) return []

  const roomIds = [...new Set(list.map((t) => String(t.room_id)))]
  const { data: rooms } = await supabase
    .from('m210_rent_room').select('room_id, bukken_id, room_number').in('room_id', roomIds).eq('mukou_kbn', 0)
  const bukkenIds = [...new Set((rooms ?? []).map((r) => String(r.bukken_id)))]
  const { data: bukkens } = bukkenIds.length
    ? await supabase.from('m200_rent_bukken').select('bukken_id, bukken_name').in('bukken_id', bukkenIds).eq('mukou_kbn', 0)
    : { data: [] as { bukken_id: string; bukken_name: string }[] }
  const roomMap = new Map((rooms ?? []).map((r) => [String(r.room_id), r]))
  const bMap = new Map((bukkens ?? []).map((b) => [String(b.bukken_id), b.bukken_name]))

  return list
    .filter((t) => roomMap.has(String(t.room_id)) && bMap.has(String(roomMap.get(String(t.room_id))!.bukken_id)))
    .map((t) => {
      const room = roomMap.get(String(t.room_id))!
      return {
        tenancy_id: String(t.tenancy_id),
        room_id: String(t.room_id),
        bukken_id: String(room.bukken_id),
        bukken_name: bMap.get(String(room.bukken_id))!,
        room_number: room.room_number,
        tenant_name: t.tenant_name,
        tenant_tel: t.tenant_tel,
        move_in_date: t.move_in_date,
        contract_end_date: t.contract_end_date as string,
        days_left: daysUntil(t.contract_end_date as string, today),
      }
    })
}

// メインメニュー用の件数
export async function countUpcomingRenewals(): Promise<{ total: number; overdue: number }> {
  try {
    const rows = await getUpcomingRenewals()
    return { total: rows.length, overdue: rows.filter((r) => r.days_left < 0).length }
  } catch {
    // 列がまだ無い(SQL未実行)などのときも、メインメニューは表示できるようにする
    return { total: 0, overdue: 0 }
  }
}
