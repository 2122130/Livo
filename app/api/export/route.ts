import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getMyAccount } from '@/features/auth/get-my-account'
import { getCustomFields } from '@/features/queries/custom-fields'
import { getMyOrgName } from '@/features/queries/org'
import { ROLE } from '@/constants/kbn'
import { buildExport, type ExportData } from '@/lib/export/build-export'
import { todayJst } from '@/lib/contract-period'

export const maxDuration = 60

const DETAIL_TABLES = ['m301_sale_bukken_mansion', 'm302_sale_bukken_apartment', 'm303_sale_bukken_house', 'm304_sale_bukken_land']

// 自社の全データをExcelで書き出す(管理者のみ)
export async function GET() {
  const account = await getMyAccount()
  if (!account) return NextResponse.json({ error: 'ログインしてください' }, { status: 401 })
  if (account.role !== ROLE.ADMIN && account.role !== ROLE.SYSTEM) {
    return NextResponse.json({ error: '管理者だけが書き出せます' }, { status: 403 })
  }

  const supabase = await createClient()
  // 1000件ずつ全部取る(自社のデータだけが見える)。activeOnly=削除済みを除く
  async function all<T>(table: string, select: string, activeOnly = false): Promise<T[]> {
    const out: T[] = []
    for (let from = 0; ; from += 1000) {
      const base = supabase.from(table).select(select)
      const { data, error } = await (activeOnly ? base.eq('mukou_kbn', 0) : base).range(from, from + 999)
      if (error) throw error
      out.push(...((data ?? []) as unknown as T[]))
      if (!data || data.length < 1000) break
    }
    return out
  }
  const active = true

  try {
    const [rentalBukken, rooms, tenancies, salesBase, inqRaw, accounts, roomFields, rentalFields, saleFields, orgName, ...details] = await Promise.all([
      all<ExportData['rentalBukken'][number]>('m200_rent_bukken', 'bukken_id, bukken_name, bukken_category, management_type, address, custom_fields', active),
      all<ExportData['rooms'][number]>('m210_rent_room', 'room_id, bukken_id, room_number, layout, rent, other_fee, parking_number, guarantee_company, custom_fields', active),
      all<ExportData['tenancies'][number]>('t250_rent_room_tenancy', 'tenancy_id, room_id, tenant_name, move_in_date, move_out_date, bikou, tenant_tel, tenant_email, contract_end_date', active),
      all<Omit<ExportData['sales'][number], 'detail'>>('m300_sale_bukken', 'bukken_id, bukken_name, bukken_category, trade_status, management_type, price, transaction_type, address, custom_fields', active),
      all<{ bukken_kbn: number; bukken_id: string | null; room_id: string | null; taiou_kbn: number; status_kbn: number; uketsuke_date: string; customer_name: string | null; customer_tel: string | null; title: string | null; content: string; bikou: string | null; uketsuke_account_id: string; tantou_account_id: string | null }>(
        't500_taiou_rireki', 'bukken_kbn, bukken_id, room_id, taiou_kbn, status_kbn, uketsuke_date, customer_name, customer_tel, title, content, bikou, uketsuke_account_id, tantou_account_id', active),
      all<{ account_id: string; name: string }>('m110_account', 'account_id, name'),
      getCustomFields('room'), getCustomFields('rental'), getCustomFields('sale'), getMyOrgName(),
      ...DETAIL_TABLES.map((t) => all<Record<string, unknown> & { bukken_id: string }>(t, '*')),
    ])

    const detailMap = new Map<string, Record<string, unknown>>()
    for (const list of details as (Record<string, unknown> & { bukken_id: string })[][]) {
      for (const row of list) detailMap.set(String(row.bukken_id), row)
    }
    const sales = salesBase.map((s) => ({ ...s, detail: detailMap.get(String(s.bukken_id)) ?? {} }))

    const rentName = new Map(rentalBukken.map((b) => [String(b.bukken_id), b.bukken_name]))
    const saleName = new Map(salesBase.map((b) => [String(b.bukken_id), b.bukken_name || b.address || '']))
    const roomNo = new Map(rooms.map((r) => [String(r.room_id), r.room_number]))
    const accName = new Map(accounts.map((a) => [String(a.account_id), a.name]))
    const inquiries = inqRaw
      .sort((a, b) => b.uketsuke_date.localeCompare(a.uketsuke_date))
      .map((q) => ({
        ...q,
        bukken_name: q.bukken_kbn === 1 ? (rentName.get(String(q.bukken_id)) ?? '') : q.bukken_kbn === 2 ? (saleName.get(String(q.bukken_id)) ?? '') : '',
        room_number: q.room_id ? (roomNo.get(String(q.room_id)) ?? null) : null,
        uketsuke_name: accName.get(String(q.uketsuke_account_id)) ?? '',
        tantou_name: q.tantou_account_id ? (accName.get(String(q.tantou_account_id)) ?? '') : null,
      }))

    const body = await buildExport({
      orgName, rentalBukken, rooms, tenancies, sales, inquiries,
      roomFields, rentalFields, saleFields,
    })
    const day = todayJst().replace(/-/g, '')
    return new NextResponse(body as unknown as BodyInit, {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="livo_export_${day}.xlsx"; filename*=UTF-8''${encodeURIComponent(`Livo_全データ_${day}.xlsx`)}`,
        'Cache-Control': 'no-store',
      },
    })
  } catch (e) {
    console.error('export failed', e)
    return NextResponse.json({ error: '書き出しに失敗しました。時間をおいて再度お試しください。' }, { status: 500 })
  }
}
