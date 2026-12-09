import { createClient } from '@/lib/supabase/server'
import { BUKKEN_CATEGORY_LABEL, ROOM_STATUS_LABEL, TAIOU_KBN_LABEL, TAIOU_STATUS_LABEL, TRADE_STATUS_LABEL } from '@/constants/kbn'

// 書類作成の入口で「どれの書類を作るか」を選ぶための一覧

export type PickItem = {
  id: string
  href: string
  title: string
  sub: string
  badge?: string
  badgeTone?: 'green' | 'amber' | 'slate' | 'rose'
  search: string            // 検索に使う文字(物件名・部屋番号・入居者名など)
}

// 賃貸の部屋(物件概要書・契約書用)
export async function getRoomPickItems(kind: 'room' | 'contract'): Promise<PickItem[]> {
  const supabase = await createClient()
  const [bukkens, rooms, statuses, tenancies] = await Promise.all([
    supabase.from('m200_rent_bukken').select('bukken_id, bukken_name, bukken_category, address').eq('mukou_kbn', 0),
    supabase.from('m210_rent_room').select('room_id, bukken_id, room_number, layout, rent').eq('mukou_kbn', 0),
    supabase.from('v_rent_room_status').select('room_id, room_status'),
    supabase.from('t250_rent_room_tenancy').select('room_id, tenant_name, move_in_date').is('move_out_date', null).eq('mukou_kbn', 0),
  ])
  const bMap = new Map((bukkens.data ?? []).map((b) => [String(b.bukken_id), b]))
  const sMap = new Map((statuses.data ?? []).map((s) => [String(s.room_id), s.room_status as number]))
  const tMap = new Map((tenancies.data ?? []).map((t) => [String(t.room_id), t]))

  return (rooms.data ?? [])
    .filter((r) => bMap.has(String(r.bukken_id)))
    .map((r) => {
      const b = bMap.get(String(r.bukken_id))!
      const t = tMap.get(String(r.room_id))
      const status = sMap.get(String(r.room_id)) ?? 1
      const isStore = b.bukken_category === 5
      const sub = [
        b.address,
        r.layout,
        r.rent != null ? `${Number(r.rent).toLocaleString()}円` : null,
        kind === 'contract' ? (t ? `入居者: ${t.tenant_name}` : '入居者なし(借主は空欄で作られます)') : (t ? `入居者: ${t.tenant_name}` : null),
        kind === 'contract' ? (isStore ? '店舗用' : '住居用') : null,
      ].filter(Boolean).join(' / ')
      return {
        id: String(r.room_id),
        href: kind === 'contract' ? `/documents/contract/${r.room_id}` : `/documents/room/${r.room_id}`,
        title: `${b.bukken_name} ${r.room_number}`,
        sub,
        badge: ROOM_STATUS_LABEL[status],
        badgeTone: status === 2 ? 'green' : status === 3 ? 'amber' : 'slate',
        search: [b.bukken_name, r.room_number, b.address, r.layout, t?.tenant_name, BUKKEN_CATEGORY_LABEL[b.bukken_category]].filter(Boolean).join(' '),
      } satisfies PickItem
    })
    .sort((a, b) => a.title.localeCompare(b.title, 'ja', { numeric: true }))
}

// 売買物件(物件概要書用)
export async function getSalePickItems(): Promise<PickItem[]> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('m300_sale_bukken')
    .select('bukken_id, bukken_name, bukken_category, address, price, trade_status')
    .eq('mukou_kbn', 0)
    .order('create_date', { ascending: false })
  return (data ?? []).map((b) => ({
    id: String(b.bukken_id),
    href: `/documents/sale/${b.bukken_id}`,
    title: b.bukken_name || b.address || '(名称未設定)',
    sub: [BUKKEN_CATEGORY_LABEL[b.bukken_category], b.address, b.price != null ? `${Number(b.price).toLocaleString()}円` : null].filter(Boolean).join(' / '),
    badge: b.trade_status != null ? TRADE_STATUS_LABEL[b.trade_status] : undefined,
    badgeTone: b.trade_status === 1 ? 'green' : 'slate',
    search: [b.bukken_name, b.address, BUKKEN_CATEGORY_LABEL[b.bukken_category]].filter(Boolean).join(' '),
  }))
}

// 対応履歴(対応報告書用)
export async function getInquiryPickItems(): Promise<PickItem[]> {
  const supabase = await createClient()
  const [list, rentals, sales, rooms] = await Promise.all([
    supabase.from('t500_taiou_rireki')
      .select('taiou_id, bukken_kbn, bukken_id, room_id, taiou_kbn, status_kbn, uketsuke_date, customer_name, title, content')
      .eq('mukou_kbn', 0).order('uketsuke_date', { ascending: false }),
    supabase.from('m200_rent_bukken').select('bukken_id, bukken_name').eq('mukou_kbn', 0),
    supabase.from('m300_sale_bukken').select('bukken_id, bukken_name, address').eq('mukou_kbn', 0),
    supabase.from('m210_rent_room').select('room_id, room_number').eq('mukou_kbn', 0),
  ])
  const rMap = new Map((rentals.data ?? []).map((b) => [String(b.bukken_id), b.bukken_name]))
  const sMap = new Map((sales.data ?? []).map((b) => [String(b.bukken_id), b.bukken_name || b.address || '']))
  const roomMap = new Map((rooms.data ?? []).map((r) => [String(r.room_id), r.room_number]))

  return (list.data ?? []).map((t) => {
    const bukken = t.bukken_kbn === 1 ? rMap.get(String(t.bukken_id)) : t.bukken_kbn === 2 ? sMap.get(String(t.bukken_id)) : '太陽光'
    const room = t.room_id ? roomMap.get(String(t.room_id)) : null
    const where = [bukken, room].filter(Boolean).join(' ')
    const title = t.title || String(t.content ?? '').slice(0, 30) || '(件名なし)'
    return {
      id: String(t.taiou_id),
      href: `/documents/inquiry/${t.taiou_id}`,
      title,
      sub: [t.uketsuke_date, TAIOU_KBN_LABEL[t.taiou_kbn], where, t.customer_name].filter(Boolean).join(' / '),
      badge: TAIOU_STATUS_LABEL[t.status_kbn],
      badgeTone: t.status_kbn === 1 ? 'rose' : t.status_kbn === 2 ? 'amber' : 'slate',
      search: [title, where, t.customer_name, t.uketsuke_date, TAIOU_KBN_LABEL[t.taiou_kbn]].filter(Boolean).join(' '),
    } satisfies PickItem
  })
}

// 書きかけ(保存済み)の契約書
export async function getContractDrafts(): Promise<PickItem[]> {
  const supabase = await createClient()
  const { data: drafts } = await supabase
    .from('t600_contract_draft')
    .select('room_id, tenancy_key, sheet_type, update_date, update_account')
    .order('update_date', { ascending: false })
    .limit(50)
  if (!drafts || drafts.length === 0) return []

  const roomIds = [...new Set(drafts.map((d) => d.room_id))]
  const tenancyIds = [...new Set(drafts.map((d) => d.tenancy_key).filter(Boolean))]
  const [rooms, tenancies] = await Promise.all([
    supabase.from('m210_rent_room').select('room_id, bukken_id, room_number').in('room_id', roomIds).eq('mukou_kbn', 0),
    tenancyIds.length
      ? supabase.from('t250_rent_room_tenancy').select('tenancy_id, tenant_name').in('tenancy_id', tenancyIds)
      : Promise.resolve({ data: [] as { tenancy_id: string; tenant_name: string }[] }),
  ])
  const bIds = [...new Set((rooms.data ?? []).map((r) => r.bukken_id))]
  const { data: bukkens } = bIds.length
    ? await supabase.from('m200_rent_bukken').select('bukken_id, bukken_name').in('bukken_id', bIds).eq('mukou_kbn', 0)
    : { data: [] as { bukken_id: string; bukken_name: string }[] }
  const roomMap = new Map((rooms.data ?? []).map((r) => [String(r.room_id), r]))
  const bMap = new Map((bukkens ?? []).map((b) => [String(b.bukken_id), b.bukken_name]))
  const tMap = new Map((tenancies.data ?? []).map((t) => [String(t.tenancy_id), t.tenant_name]))

  const fmt = (iso: string) => new Date(iso).toLocaleString('ja-JP', {
    timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit',
  })

  return drafts
    .filter((d) => roomMap.has(String(d.room_id)) && bMap.has(String(roomMap.get(String(d.room_id))!.bukken_id)))
    .map((d) => {
      const room = roomMap.get(String(d.room_id))!
      const tenant = d.tenancy_key ? tMap.get(String(d.tenancy_key)) : null
      const q = new URLSearchParams({ type: d.sheet_type })
      if (d.tenancy_key) q.set('tenancy', d.tenancy_key)
      return {
        id: `${d.room_id}-${d.tenancy_key}-${d.sheet_type}`,
        href: `/documents/contract/${d.room_id}?${q.toString()}`,
        title: `${bMap.get(String(room.bukken_id))} ${room.room_number}`,
        sub: [tenant ? `借主: ${tenant}` : '借主なし', `最終保存 ${fmt(d.update_date)}${d.update_account ? ` ${d.update_account}` : ''}`].join(' / '),
        badge: d.sheet_type === 'store' ? '店舗用' : '住居用',
        badgeTone: 'slate',
        search: [bMap.get(String(room.bukken_id)), room.room_number, tenant].filter(Boolean).join(' '),
      } satisfies PickItem
    })
}
