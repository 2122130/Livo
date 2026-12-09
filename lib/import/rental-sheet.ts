// 賃貸のExcel取り込み: 1行 = 1部屋。
// ここはExcelの中身を読んで、形を整えて、間違いを見つける所(データベースには触らない)。

import { BUKKEN_CATEGORY_LABEL, MANAGEMENT_TYPE_LABEL } from '@/constants/kbn'
import type { CustomField } from '@/lib/custom-fields'

export const MAX_ROWS = 2000

// 決まっている列(見出しの言い方の揺れも受け付ける)
export const COLUMNS = {
  bukken_name: ['物件名', '建物名'],
  bukken_category: ['種別', '物件種別'],
  management_type: ['管理区分'],
  address: ['所在地', '住所'],
  room_number: ['部屋番号', '号室'],
  layout: ['間取り'],
  rent: ['賃料', '家賃'],
  other_fee: ['その他費用', '共益費', '管理費'],
  parking_number: ['駐車場番号', '駐車場'],
  guarantee_company: ['保証会社'],
  tenant_name: ['入居者名', '入居者', '借主'],
  move_in_date: ['入居日'],
  tenancy_bikou: ['入居の備考', '備考'],
} as const
export type ColumnKey = keyof typeof COLUMNS

// ひな形に出す順番と、必須かどうか
export const TEMPLATE_COLUMNS: { key: ColumnKey; label: string; required?: boolean; note: string }[] = [
  { key: 'bukken_name', label: '物件名', required: true, note: '同じ物件の部屋は、同じ物件名で行を分けて書く' },
  { key: 'bukken_category', label: '種別', required: true, note: 'マンション / アパート / 戸建て / 土地 / 店舗 / その他' },
  { key: 'management_type', label: '管理区分', required: true, note: '自社 / 管理' },
  { key: 'address', label: '所在地', note: '' },
  { key: 'room_number', label: '部屋番号', required: true, note: '101 など' },
  { key: 'layout', label: '間取り', note: '1LDK など' },
  { key: 'rent', label: '賃料', note: '円。数字だけ(58000)' },
  { key: 'other_fee', label: 'その他費用', note: '共益費など。円。数字だけ' },
  { key: 'parking_number', label: '駐車場番号', note: '' },
  { key: 'guarantee_company', label: '保証会社', note: '' },
  { key: 'tenant_name', label: '入居者名', note: '空いている部屋は空欄' },
  { key: 'move_in_date', label: '入居日', note: '入居者名を書いたら必須。2024/4/1 や 令和6年4月1日' },
  { key: 'tenancy_bikou', label: '入居の備考', note: '' },
]

export type Cell = string | number | boolean | Date | null

export type ParsedRow = {
  line: number                 // Excelの行番号
  bukken_name: string
  bukken_category: number | null
  management_type: number | null
  address: string | null
  room_number: string
  layout: string | null
  rent: number | null
  other_fee: number | null
  parking_number: string | null
  guarantee_company: string | null
  tenant_name: string | null
  move_in_date: string | null  // YYYY-MM-DD
  tenancy_bikou: string | null
  room_custom: Record<string, string | number | null>
  rental_custom: Record<string, string | number | null>
}

export type RowError = { line: number; message: string }

export type SheetResult = {
  rows: ParsedRow[]
  errors: RowError[]
  warnings: string[]
}

// ---------- 値の整え方 ----------

const norm = (s: string) =>
  s.normalize('NFKC').replace(/[\s()（）*＊:：・]/g, '').replace(/必須/g, '')

export function text(v: Cell): string | null {
  if (v === null || v === undefined) return null
  if (v instanceof Date) return toIsoDate(v)
  const s = String(v).normalize('NFKC').trim()
  return s === '' ? null : s
}

export function toNumber(v: Cell): number | null | 'bad' {
  if (v === null || v === undefined || v === '') return null
  if (typeof v === 'number') return Number.isFinite(v) ? v : 'bad'
  let s = String(v).normalize('NFKC').trim().replace(/[,円\s]/g, '')
  if (s === '') return null
  let mult = 1
  if (s.endsWith('万')) { mult = 10000; s = s.slice(0, -1) }
  const n = Number(s)
  return Number.isFinite(n) ? Math.round(n * mult) : 'bad'
}

function toIsoDate(d: Date): string {
  // Excelの日付は「その日の0時(世界標準時)」で入ってくるので、世界標準時の年月日を使う
  const y = d.getUTCFullYear(), m = d.getUTCMonth() + 1, day = d.getUTCDate()
  return `${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

const ERA: Record<string, number> = {
  令和: 2018, R: 2018, r: 2018,
  平成: 1988, H: 1988, h: 1988,
  昭和: 1925, S: 1925, s: 1925,
}

export function toDate(v: Cell): string | null | 'bad' {
  if (v === null || v === undefined || v === '') return null
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? 'bad' : toIsoDate(v)
  if (typeof v === 'number') {
    // Excelの日付の通し番号(1900年1月1日=1)
    if (v < 1 || v > 100000) return 'bad'
    return toIsoDate(new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 864e5))
  }
  const s = String(v).normalize('NFKC').trim()
  if (s === '') return null
  let y: number, m: number, d: number
  let mt = s.match(/^(\d{4})[/\-.年](\d{1,2})[/\-.月](\d{1,2})日?$/)
  if (mt) {
    y = +mt[1]; m = +mt[2]; d = +mt[3]
  } else {
    mt = s.match(/^(令和|平成|昭和|[RrHhSs])\s*(\d{1,2}|元)[/\-.年](\d{1,2})[/\-.月](\d{1,2})日?$/)
    if (!mt) return 'bad'
    y = ERA[mt[1]] + (mt[2] === '元' ? 1 : +mt[2]); m = +mt[3]; d = +mt[4]
  }
  const dt = new Date(Date.UTC(y, m - 1, d))
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return 'bad'
  if (y < 1900 || y > 2100) return 'bad'
  return toIsoDate(dt)
}

function labelToCode(labels: Record<number, string>, v: string | null): number | null | 'bad' {
  if (!v) return null
  const hit = Object.entries(labels).find(([, l]) => norm(l) === norm(v))
  if (hit) return Number(hit[0])
  // 「戸建」「一戸建て」なども受け付ける
  if (/戸建/.test(v)) {
    const house = Object.entries(labels).find(([, l]) => l === '戸建て')
    if (house) return Number(house[0])
  }
  return 'bad'
}

// ---------- 本体 ----------

export function parseRentalSheet(
  table: Cell[][],                         // 1行目=見出し
  roomFields: CustomField[],
  rentalFields: CustomField[],
): SheetResult {
  const errors: RowError[] = []
  const warnings: string[] = []
  const rows: ParsedRow[] = []

  // 見出しの行を探す(上の数行に説明が書いてあっても大丈夫なように)
  const headerIdx = table.findIndex((r) => r.some((c) => c !== null && norm(String(c)) === '物件名'))
  if (headerIdx < 0) {
    return { rows, errors: [{ line: 0, message: '「物件名」の見出しが見つかりません。ひな形の1行目の見出しを消さないでください。' }], warnings }
  }
  const header = table[headerIdx].map((c) => (c === null ? '' : norm(String(c))))

  // 見出し → 列の番号
  const colOf: Partial<Record<ColumnKey, number>> = {}
  const roomCf: { idx: number; f: CustomField }[] = []
  const rentalCf: { idx: number; f: CustomField }[] = []
  header.forEach((h, idx) => {
    if (!h) return
    const key = (Object.keys(COLUMNS) as ColumnKey[]).find((k) => COLUMNS[k].some((a) => norm(a) === h))
    if (key) {
      if (colOf[key] === undefined) colOf[key] = idx
      return
    }
    const rf = roomFields.find((f) => norm(f.label) === h)
    if (rf) { roomCf.push({ idx, f: rf }); return }
    const bf = rentalFields.find((f) => norm(f.label) === h)
    if (bf) { rentalCf.push({ idx, f: bf }); return }
    warnings.push(`見出し「${table[headerIdx][idx]}」はLivoの項目に無いので、取り込みません(設定の「項目の追加」で同じ名前の項目を作れば取り込めます)`)
  })

  for (const k of ['bukken_name', 'bukken_category', 'management_type', 'room_number'] as ColumnKey[]) {
    if (colOf[k] === undefined) {
      errors.push({ line: headerIdx + 1, message: `必須の列「${COLUMNS[k][0]}」が見つかりません` })
    }
  }
  if (errors.length) return { rows, errors, warnings }

  const get = (r: Cell[], k: ColumnKey): Cell => (colOf[k] === undefined ? null : (r[colOf[k]!] ?? null))

  const dataRows = table.slice(headerIdx + 1)
  const nonEmpty = dataRows.filter((r) => r.some((c) => text(c) !== null)).length
  if (nonEmpty > MAX_ROWS) {
    return { rows, errors: [{ line: 0, message: `一度に取り込めるのは${MAX_ROWS}行までです(今は${nonEmpty}行)。ファイルを分けてください。` }], warnings }
  }

  const seenRoom = new Map<string, number>()
  const bukkenInfo = new Map<string, { line: number; cat: number | null; mng: number | null; addr: string | null }>()

  dataRows.forEach((r, i) => {
    const line = headerIdx + 2 + i
    if (!r.some((c) => text(c) !== null)) return   // 空の行は飛ばす
    const err = (message: string) => errors.push({ line, message })

    const bukken_name = text(get(r, 'bukken_name'))
    const room_number = text(get(r, 'room_number'))
    const catText = text(get(r, 'bukken_category'))
    const mngText = text(get(r, 'management_type'))
    const cat = labelToCode(BUKKEN_CATEGORY_LABEL, catText)
    const mng = labelToCode(MANAGEMENT_TYPE_LABEL, mngText)
    const rent = toNumber(get(r, 'rent'))
    const other = toNumber(get(r, 'other_fee'))
    const tenant = text(get(r, 'tenant_name'))
    const moveIn = toDate(get(r, 'move_in_date'))
    const address = text(get(r, 'address'))

    if (!bukken_name) err('物件名が空です')
    if (!room_number) err('部屋番号が空です')
    if (!catText) err('種別が空です')
    else if (cat === 'bad') err(`種別「${catText}」が分かりません(マンション / アパート / 戸建て / 土地 / 店舗 / その他)`)
    if (!mngText) err('管理区分が空です')
    else if (mng === 'bad') err(`管理区分「${mngText}」が分かりません(自社 / 管理)`)
    if (rent === 'bad') err(`賃料「${text(get(r, 'rent'))}」が数字ではありません`)
    else if (rent !== null && rent < 0) err('賃料がマイナスです')
    if (other === 'bad') err(`その他費用「${text(get(r, 'other_fee'))}」が数字ではありません`)
    if (moveIn === 'bad') err(`入居日「${text(get(r, 'move_in_date'))}」が日付として読めません(2024/4/1 や 令和6年4月1日の形で)`)
    if (tenant && moveIn === null) err('入居者名があるのに入居日が空です')
    if (!tenant && typeof moveIn === 'string') err('入居日があるのに入居者名が空です')

    // 同じ物件名の行どうしで、種別・管理区分・所在地が食い違っていないか
    if (bukken_name) {
      const prev = bukkenInfo.get(bukken_name)
      const c = typeof cat === 'number' ? cat : null
      const m = typeof mng === 'number' ? mng : null
      if (!prev) {
        bukkenInfo.set(bukken_name, { line, cat: c, mng: m, addr: address })
      } else {
        if (c !== null && prev.cat !== null && c !== prev.cat) err(`同じ物件「${bukken_name}」なのに、${prev.line}行目と種別が違います`)
        if (m !== null && prev.mng !== null && m !== prev.mng) err(`同じ物件「${bukken_name}」なのに、${prev.line}行目と管理区分が違います`)
        if (address && prev.addr && address !== prev.addr) err(`同じ物件「${bukken_name}」なのに、${prev.line}行目と所在地が違います`)
        if (!prev.addr && address) prev.addr = address
      }
    }

    // 同じ部屋が2回出てきていないか
    if (bukken_name && room_number) {
      const key = `${bukken_name}\u0000${room_number}`
      const first = seenRoom.get(key)
      if (first) err(`「${bukken_name} ${room_number}」が${first}行目と重複しています`)
      else seenRoom.set(key, line)
    }

    // 追加項目
    const cfValue = (f: CustomField, v: Cell): string | number | null => {
      if (f.field_type === 'number') {
        const n = toNumber(v)
        if (n === 'bad') { err(`「${f.label}」が数字ではありません`); return null }
        return n
      }
      if (f.field_type === 'date') {
        const d = toDate(v)
        if (d === 'bad') { err(`「${f.label}」が日付として読めません`); return null }
        return d
      }
      return text(v)
    }
    const room_custom: ParsedRow['room_custom'] = {}
    for (const { idx, f } of roomCf) {
      const v = cfValue(f, r[idx] ?? null)
      if (v !== null) room_custom[f.field_id] = v
    }
    const rental_custom: ParsedRow['rental_custom'] = {}
    for (const { idx, f } of rentalCf) {
      const v = cfValue(f, r[idx] ?? null)
      if (v !== null) rental_custom[f.field_id] = v
    }

    rows.push({
      line,
      bukken_name: bukken_name ?? '',
      bukken_category: typeof cat === 'number' ? cat : null,
      management_type: typeof mng === 'number' ? mng : null,
      address,
      room_number: room_number ?? '',
      layout: text(get(r, 'layout')),
      rent: typeof rent === 'number' ? rent : null,
      other_fee: typeof other === 'number' ? other : null,
      parking_number: text(get(r, 'parking_number')),
      guarantee_company: text(get(r, 'guarantee_company')),
      tenant_name: tenant,
      move_in_date: typeof moveIn === 'string' ? moveIn : null,
      tenancy_bikou: text(get(r, 'tenancy_bikou')),
      room_custom,
      rental_custom,
    })
  })

  if (rows.length === 0 && errors.length === 0) {
    errors.push({ line: 0, message: '取り込む行がありません(見出しの下に1行も書かれていません)' })
  }
  // 同じ物件の所在地は、最初に書かれていた値で揃える
  for (const row of rows) {
    if (!row.address) row.address = bukkenInfo.get(row.bukken_name)?.addr ?? null
  }

  return { rows, errors, warnings }
}
