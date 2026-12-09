'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getMyAccount } from '@/features/auth/get-my-account'
import { renewEnd } from '@/lib/contract-period'

// 契約を更新した: 満了日を n年 先にずらす(変更履歴に残る)
export async function renewContract(tenancyId: string, years: number, _formData?: FormData) {
  const account = await getMyAccount()
  if (!account) redirect('/login')
  if (![1, 2, 3].includes(years)) throw new Error('更新の年数が正しくありません')

  const supabase = await createClient()
  const { data: t, error } = await supabase
    .from('t250_rent_room_tenancy')
    .select('tenancy_id, room_id, bukken_id, contract_end_date, move_out_date')
    .eq('tenancy_id', tenancyId)
    .eq('mukou_kbn', 0)
    .single()
  if (error || !t) throw new Error('入居の記録が見つかりません')
  if (t.move_out_date) throw new Error('すでに退去しています')
  if (!t.contract_end_date) throw new Error('契約満了日が登録されていません')

  const { error: upErr } = await supabase
    .from('t250_rent_room_tenancy')
    .update({ contract_end_date: renewEnd(t.contract_end_date, years), update_account: account.name })
    .eq('tenancy_id', tenancyId)
  if (upErr) throw upErr

  revalidatePath('/renewals')
  revalidatePath('/')
  revalidatePath(`/bukken/rental/${t.bukken_id}/rooms/${t.room_id}`)
}
