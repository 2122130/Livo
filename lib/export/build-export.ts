import ExcelJS from 'exceljs'
import { TEMPLATE_COLUMNS } from '@/lib/import/rental-sheet'
import { SALE_TEMPLATE_COLUMNS } from '@/lib/import/sale-sheet'
import {
  BUKKEN_CATEGORY_LABEL, MANAGEMENT_TYPE_LABEL, TRADE_STATUS_LABEL, TRANSACTION_TYPE_LABEL,
  LAND_STATUS_LABEL, TAIOU_KBN_LABEL, TAIOU_STATUS_LABEL, BUKKEN_KBN_LABEL,
} from '@/constants/kbn'
import type { CustomField, CustomValues } from '@/lib/custom-fields'

// Livoの全データを1つのExcelにまとめる。
// 「賃貸」「売買」シートは取り込みのひな形と同じ列なので、そのまま取り込み直せる。

type Bukken = { bukken_id: string; bukken_name: string; bukken_category: number; management_type: number; address: string | null; custom_fields: CustomValues | null }
type Room = { room_id: string; bukken_id: string; room_number: string; layout: string | null; rent: number | null; other_fee: number | null; parking_number: string | null; guarantee_company: string | null; custom_fields: CustomValues | null }
type Tenancy = { tenancy_id: string; room_id: string; tenant_name: string; move_in_date: string; move_out_date: string | null; bikou: string | null; tenant_tel: string | null; tenant_email: string | null; contract_end_date: string | null }
type Sale = { bukken_id: string; bukken_name: string | null; bukken_category: number; trade_status: number | null; management_type: number; price: number | null; transaction_type: number | null; address: string | null; custom_fields: CustomValues | null; detail: Record<string, unknown> }
type Inquiry = { uketsuke_date: string; taiou_kbn: number; status_kbn: number; bukken_kbn: number; bukken_name: string; room_number: string | null; customer_name: string | null; customer_tel: string | null; title: string | null; content: string; uketsuke_name: string; tantou_name: string | null; bikou: string | null }

export type ExportData = {
  orgName: string | null
  rentalBukken: Bukken[]
  rooms: Room[]
  tenancies: Tenancy[]
  sales: Sale[]
  inquiries: Inquiry[]
  roomFields: CustomField[]
  rentalFields: CustomField[]
  saleFields: CustomField[]
}

const isoToDate = (s: string | null | undefined): Date | null => {
  if (!s) return null
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s)
  return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : null
}

function sheet(wb: ExcelJS.Workbook, name: string, headers: { label: string; width?: number; date?: boolean; money?: boolean }[], rows: unknown[][]) {
  const ws = wb.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] })
  ws.columns = headers.map((h) => ({ header: h.label, width: h.width ?? 14 }))
  ws.getRow(1).font = { bold: true }
  ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } }
  for (const r of rows) ws.addRow(r)
  headers.forEach((h, i) => {
    if (h.date) ws.getColumn(i + 1).numFmt = 'yyyy/m/d'
    if (h.money) ws.getColumn(i + 1).numFmt = '#,##0'
  })
  if (rows.length > 0) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: headers.length } }
  return ws
}

export async function buildExport(d: ExportData): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook()
  wb.creator = 'Livo'

  // ---- 賃貸(1行=1部屋、今の入居者) ----
  const bMap = new Map(d.rentalBukken.map((b) => [b.bukken_id, b]))
  const current = new Map(d.tenancies.filter((t) => !t.move_out_date).map((t) => [t.room_id, t]))
  const rentalHeaders = [
    ...TEMPLATE_COLUMNS.map((c) => ({
      label: c.label,
      width: c.key === 'bukken_name' || c.key === 'address' ? 28 : 14,
      date: c.key === 'move_in_date' || c.key === 'contract_end_date',
      money: c.key === 'rent' || c.key === 'other_fee',
    })),
    ...d.rentalFields.map((f) => ({ label: f.label, date: f.field_type === 'date' })),
    ...d.roomFields.map((f) => ({ label: f.label, date: f.field_type === 'date' })),
  ]
  const rentalRows = d.rooms
    .filter((r) => bMap.has(r.bukken_id))
    .sort((a, b) => {
      const ba = bMap.get(a.bukken_id)!.bukken_name, bb = bMap.get(b.bukken_id)!.bukken_name
      return ba === bb ? a.room_number.localeCompare(b.room_number, 'ja', { numeric: true }) : ba.localeCompare(bb, 'ja')
    })
    .map((r) => {
      const b = bMap.get(r.bukken_id)!
      const t = current.get(r.room_id)
      const v: Record<string, unknown> = {
        bukken_name: b.bukken_name,
        bukken_category: BUKKEN_CATEGORY_LABEL[b.bukken_category] ?? null,
        management_type: MANAGEMENT_TYPE_LABEL[b.management_type] ?? null,
        address: b.address,
        room_number: r.room_number,
        layout: r.layout,
        rent: r.rent,
        other_fee: r.other_fee,
        parking_number: r.parking_number,
        guarantee_company: r.guarantee_company,
        tenant_name: t?.tenant_name ?? null,
        move_in_date: isoToDate(t?.move_in_date),
        tenancy_bikou: t?.bikou ?? null,
        tenant_tel: t?.tenant_tel ?? null,
        tenant_email: t?.tenant_email ?? null,
        contract_end_date: isoToDate(t?.contract_end_date),
      }
      const cf = (f: CustomField, vals: CustomValues | null) => {
        const x = vals?.[f.field_id]
        return f.field_type === 'date' ? isoToDate(typeof x === 'string' ? x : null) : (x ?? null)
      }
      return [
        ...TEMPLATE_COLUMNS.map((c) => v[c.key] ?? null),
        ...d.rentalFields.map((f) => cf(f, b.custom_fields)),
        ...d.roomFields.map((f) => cf(f, r.custom_fields)),
      ]
    })
  const wsR = sheet(wb, '賃貸', rentalHeaders, rentalRows)
  wsR.getColumn(TEMPLATE_COLUMNS.findIndex((c) => c.key === 'room_number') + 1).numFmt = '@'

  // ---- 入居の履歴(退去した人も含む) ----
  const roomMap = new Map(d.rooms.map((r) => [r.room_id, r]))
  sheet(wb, '入居の履歴', [
    { label: '物件名', width: 28 }, { label: '部屋番号' }, { label: '入居者名', width: 18 }, { label: '電話番号', width: 16 },
    { label: 'メール', width: 24 }, { label: '入居日', date: true }, { label: '退去日', date: true }, { label: '契約満了日', date: true },
    { label: '入居の備考', width: 30 },
  ], d.tenancies
    .filter((t) => roomMap.has(t.room_id) && bMap.has(roomMap.get(t.room_id)!.bukken_id))
    .sort((a, b) => b.move_in_date.localeCompare(a.move_in_date))
    .map((t) => {
      const r = roomMap.get(t.room_id)!
      return [bMap.get(r.bukken_id)!.bukken_name, r.room_number, t.tenant_name, t.tenant_tel, t.tenant_email,
        isoToDate(t.move_in_date), isoToDate(t.move_out_date), isoToDate(t.contract_end_date), t.bikou]
    }))

  // ---- 売買 ----
  const saleHeaders = [
    ...SALE_TEMPLATE_COLUMNS.map((c) => ({ label: c.label, width: c.key === 'bukken_name' || c.key === 'address' ? 28 : 13, money: c.key === 'price' })),
    ...d.saleFields.map((f) => ({ label: f.label, date: f.field_type === 'date' })),
  ]
  sheet(wb, '売買', saleHeaders, d.sales.map((s) => {
    const v: Record<string, unknown> = {
      bukken_name: s.bukken_name,
      bukken_category: BUKKEN_CATEGORY_LABEL[s.bukken_category] ?? null,
      trade_status: s.trade_status != null ? TRADE_STATUS_LABEL[s.trade_status] : null,
      management_type: MANAGEMENT_TYPE_LABEL[s.management_type] ?? null,
      price: s.price,
      transaction_type: s.transaction_type != null ? TRANSACTION_TYPE_LABEL[s.transaction_type] : null,
      address: s.address,
      floor_plan: s.detail.floor_plan ?? null,
      exclusive_area: s.detail.exclusive_area ?? null,
      yield_rate: s.detail.yield_rate ?? null,
      total_floor_area: s.detail.total_floor_area ?? null,
      land_area: s.detail.land_area ?? null,
      current_status: s.detail.current_status != null ? LAND_STATUS_LABEL[s.detail.current_status as number] : null,
    }
    return [
      ...SALE_TEMPLATE_COLUMNS.map((c) => v[c.key] ?? null),
      ...d.saleFields.map((f) => {
        const x = s.custom_fields?.[f.field_id]
        return f.field_type === 'date' ? isoToDate(typeof x === 'string' ? x : null) : (x ?? null)
      }),
    ]
  }))

  // ---- 対応履歴 ----
  sheet(wb, '対応履歴', [
    { label: '受付日', date: true }, { label: '対応区分' }, { label: '進捗' }, { label: '物件区分' }, { label: '物件名', width: 24 },
    { label: '部屋' }, { label: '相談者名', width: 16 }, { label: '電話番号', width: 16 }, { label: '件名', width: 24 },
    { label: '対応内容', width: 50 }, { label: '受付者' }, { label: '担当者' }, { label: '備考', width: 30 },
  ], d.inquiries.map((q) => [
    isoToDate(q.uketsuke_date), TAIOU_KBN_LABEL[q.taiou_kbn], TAIOU_STATUS_LABEL[q.status_kbn], BUKKEN_KBN_LABEL[q.bukken_kbn],
    q.bukken_name, q.room_number, q.customer_name, q.customer_tel, q.title, q.content, q.uketsuke_name, q.tantou_name, q.bikou,
  ]))

  // ---- 説明 ----
  const info = wb.addWorksheet('この書き出しについて')
  info.columns = [{ width: 90 }]
  const now = new Date().toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' })
  for (const line of [
    `Livo データ書き出し${d.orgName ? `(${d.orgName})` : ''}`,
    `書き出した日時: ${now}`,
    '',
    '・「賃貸」シート: 1行＝1部屋。入居者は今入居している人。取り込みのひな形と同じ列なので、このまま取り込み直せます。',
    '・「入居の履歴」シート: 退去した人も含む、すべての入居の記録。',
    '・「売買」シート: 1行＝1物件。取り込みのひな形と同じ列です。',
    '・「対応履歴」シート: すべての対応履歴。',
    '・部屋の写真・PDFなどの資料ファイルは含みません。',
  ]) info.addRow([line])
  info.getRow(1).font = { bold: true, size: 14 }

  const buf = await wb.xlsx.writeBuffer()
  return new Uint8Array(buf as ArrayBuffer)
}
