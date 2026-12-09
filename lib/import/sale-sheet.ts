// 売買のExcel取り込み: 1行 = 1物件。
// ここはExcelの中身を読んで、形を整えて、間違いを見つける所(データベースには触らない)。

import {
  BUKKEN_CATEGORY_LABEL, MANAGEMENT_TYPE_LABEL, TRADE_STATUS_LABEL,
  TRANSACTION_TYPE_LABEL, LAND_STATUS_LABEL,
} from '@/constants/kbn'
import type { CustomField } from '@/lib/custom-fields'
import { norm, text, toNumber, toDate, labelToCode, type Cell } from '@/lib/import/common'

export const MAX_SALE_ROWS = 2000

// 種別ごとの詳細の入れ先と、そこに入る項目
export const DETAIL_TABLE: Record<number, string> = {
  1: 'm301_sale_bukken_mansion',
  2: 'm302_sale_bukken_apartment',
  3: 'm303_sale_bukken_house',
  4: 'm304_sale_bukken_land',
}
type DetailKey = 'floor_plan' | 'exclusive_area' | 'yield_rate' | 'total_floor_area' | 'land_area' | 'current_status'
export const DETAIL_KEYS: Record<number, DetailKey[]> = {
  1: ['floor_plan', 'exclusive_area'],
  2: ['yield_rate', 'total_floor_area', 'land_area'],
  3: ['floor_plan', 'total_floor_area', 'land_area'],
  4: ['land_area', 'current_status'],
}

export const SALE_COLUMNS = {
  bukken_name: ['物件名', '建物名'],
  bukken_category: ['種別', '物件種別'],
  trade_status: ['状態', '取引状態'],
  management_type: ['管理区分'],
  price: ['価格', '売買価格'],
  transaction_type: ['取引態様'],
  address: ['所在地', '住所'],
  floor_plan: ['間取り'],
  exclusive_area: ['専有面積'],
  yield_rate: ['利回り', '表面利回り'],
  total_floor_area: ['延床面積', '延べ床面積'],
  land_area: ['土地面積'],
  current_status: ['現況'],
} as const
export type SaleColumnKey = keyof typeof SALE_COLUMNS

const ONLY_FOR: Record<DetailKey, string> = {
  floor_plan: 'マンション・戸建て',
  exclusive_area: 'マンション',
  yield_rate: 'アパート',
  total_floor_area: 'アパート・戸建て',
  land_area: 'アパート・戸建て・土地',
  current_status: '土地',
}

export const SALE_TEMPLATE_COLUMNS: { key: SaleColumnKey; label: string; required?: boolean; note: string }[] = [
  { key: 'bukken_name', label: '物件名', note: '物件名か所在地のどちらかは必須' },
  { key: 'bukken_category', label: '種別', required: true, note: 'マンション / アパート / 戸建て / 土地 / 店舗 / その他' },
  { key: 'trade_status', label: '状態', note: '募集中 / 売却' },
  { key: 'management_type', label: '管理区分', required: true, note: '自社 / 管理' },
  { key: 'price', label: '価格', note: '円。数字だけ(12800000)。「1280万」でも可' },
  { key: 'transaction_type', label: '取引態様', note: '自社 / 一般媒介 / 専属専任媒介' },
  { key: 'address', label: '所在地', note: '物件名か所在地のどちらかは必須' },
  { key: 'floor_plan', label: '間取り', note: 'マンション・戸建てだけ。3LDK など' },
  { key: 'exclusive_area', label: '専有面積', note: 'マンションだけ。㎡。数字だけ' },
  { key: 'yield_rate', label: '利回り', note: 'アパートだけ。%。数字だけ(8.5)' },
  { key: 'total_floor_area', label: '延床面積', note: 'アパート・戸建てだけ。㎡。数字だけ' },
  { key: 'land_area', label: '土地面積', note: 'アパート・戸建て・土地だけ。㎡。数字だけ' },
  { key: 'current_status', label: '現況', note: '土地だけ。更地 / 建物あり' },
]

export type SaleRow = {
  line: number
  bukken_name: string | null
  bukken_category: number
  trade_status: number | null
  management_type: number
  price: number | null
  transaction_type: number | null
  address: string | null
  detail: Partial<Record<DetailKey, string | number | null>>
  custom: Record<string, string | number | null>
}

export type SaleSheetResult = {
  rows: SaleRow[]
  errors: { line: number; message: string }[]
  warnings: string[]
}

// 物件の見分け方: 物件名と所在地の組み合わせ
export const saleKey = (name: string | null, address: string | null) =>
  `${norm(name ?? '')}\u0000${norm(address ?? '')}`

export function parseSaleSheet(table: Cell[][], saleFields: CustomField[]): SaleSheetResult {
  const errors: SaleSheetResult['errors'] = []
  const warnings: string[] = []
  const rows: SaleRow[] = []

  const headerIdx = table.findIndex((r) => r.some((c) => c !== null && norm(String(c)) === '種別'))
  if (headerIdx < 0) {
    return { rows, errors: [{ line: 0, message: '「種別」の見出しが見つかりません。ひな形の1行目の見出しを消さないでください。' }], warnings }
  }
  const header = table[headerIdx].map((c) => (c === null ? '' : norm(String(c))))

  const colOf: Partial<Record<SaleColumnKey, number>> = {}
  const cfCols: { idx: number; f: CustomField }[] = []
  header.forEach((h, idx) => {
    if (!h) return
    const key = (Object.keys(SALE_COLUMNS) as SaleColumnKey[]).find((k) => SALE_COLUMNS[k].some((a) => norm(a) === h))
    if (key) { if (colOf[key] === undefined) colOf[key] = idx; return }
    const f = saleFields.find((x) => norm(x.label) === h)
    if (f) { cfCols.push({ idx, f }); return }
    warnings.push(`見出し「${table[headerIdx][idx]}」はLivoの項目に無いので、取り込みません(設定の「項目の追加」で売買物件に同じ名前の項目を作れば取り込めます)`)
  })
  for (const k of ['bukken_category', 'management_type'] as SaleColumnKey[]) {
    if (colOf[k] === undefined) errors.push({ line: headerIdx + 1, message: `必須の列「${SALE_COLUMNS[k][0]}」が見つかりません` })
  }
  if (colOf.bukken_name === undefined && colOf.address === undefined) {
    errors.push({ line: headerIdx + 1, message: '「物件名」か「所在地」の列が必要です' })
  }
  if (errors.length) return { rows, errors, warnings }

  const get = (r: Cell[], k: SaleColumnKey): Cell => (colOf[k] === undefined ? null : (r[colOf[k]!] ?? null))
  const dataRows = table.slice(headerIdx + 1)
  const nonEmpty = dataRows.filter((r) => r.some((c) => text(c) !== null)).length
  if (nonEmpty > MAX_SALE_ROWS) {
    return { rows, errors: [{ line: 0, message: `一度に取り込めるのは${MAX_SALE_ROWS}行までです(今は${nonEmpty}行)。ファイルを分けてください。` }], warnings }
  }

  const seen = new Map<string, number>()
  const ignored = new Map<string, number[]>()   // 種別に関係ない列に書かれていた行

  dataRows.forEach((r, i) => {
    const line = headerIdx + 2 + i
    if (!r.some((c) => text(c) !== null)) return
    const err = (message: string) => errors.push({ line, message })

    const name = text(get(r, 'bukken_name'))
    const address = text(get(r, 'address'))
    const catText = text(get(r, 'bukken_category'))
    const mngText = text(get(r, 'management_type'))
    const stText = text(get(r, 'trade_status'))
    const ttText = text(get(r, 'transaction_type'))
    const cat = labelToCode(BUKKEN_CATEGORY_LABEL, catText)
    const mng = labelToCode(MANAGEMENT_TYPE_LABEL, mngText)
    const st = labelToCode(TRADE_STATUS_LABEL, stText)
    const tt = labelToCode(TRANSACTION_TYPE_LABEL, ttText)
    const price = toNumber(get(r, 'price'))

    if (!name && !address) err('物件名と所在地が両方空です(どちらかは必須)')
    if (!catText) err('種別が空です')
    else if (cat === 'bad') err(`種別「${catText}」が分かりません(マンション / アパート / 戸建て / 土地 / 店舗 / その他)`)
    if (!mngText) err('管理区分が空です')
    else if (mng === 'bad') err(`管理区分「${mngText}」が分かりません(自社 / 管理)`)
    if (st === 'bad') err(`状態「${stText}」が分かりません(募集中 / 売却)`)
    if (tt === 'bad') err(`取引態様「${ttText}」が分かりません(自社 / 一般媒介 / 専属専任媒介)`)
    if (price === 'bad') err(`価格「${text(get(r, 'price'))}」が数字ではありません`)
    else if (price !== null && price < 0) err('価格がマイナスです')

    // 種別ごとの詳細
    const detail: SaleRow['detail'] = {}
    const want = typeof cat === 'number' ? (DETAIL_KEYS[cat] ?? []) : []
    for (const k of ['floor_plan', 'exclusive_area', 'yield_rate', 'total_floor_area', 'land_area', 'current_status'] as DetailKey[]) {
      const raw = get(r, k)
      if (text(raw) === null) continue
      if (typeof cat === 'number' && !want.includes(k)) {
        const label = SALE_COLUMNS[k][0]
        ignored.set(label, [...(ignored.get(label) ?? []), line])
        continue
      }
      if (k === 'floor_plan') { detail.floor_plan = text(raw); continue }
      if (k === 'current_status') {
        const v = labelToCode(LAND_STATUS_LABEL, text(raw))
        if (v === 'bad') err(`現況「${text(raw)}」が分かりません(更地 / 建物あり)`)
        else detail.current_status = v
        continue
      }
      const n = toNumber(typeof raw === 'string' ? raw.normalize('NFKC').trim().replace(/(m2|m²|平米|%)$/i, '') : raw)
      if (n === 'bad') err(`${SALE_COLUMNS[k][0]}「${text(raw)}」が数字ではありません`)
      else detail[k] = n
    }

    // 同じ物件が2回出てきていないか
    if (name || address) {
      const key = saleKey(name, address)
      const first = seen.get(key)
      if (first) err(`「${name ?? address}」が${first}行目と重複しています(物件名と所在地が同じ)`)
      else seen.set(key, line)
    }

    // 追加項目
    const custom: SaleRow['custom'] = {}
    for (const { idx, f } of cfCols) {
      const v = r[idx] ?? null
      if (f.field_type === 'number') {
        const n = toNumber(v)
        if (n === 'bad') err(`「${f.label}」が数字ではありません`)
        else if (n !== null) custom[f.field_id] = n
      } else if (f.field_type === 'date') {
        const d = toDate(v)
        if (d === 'bad') err(`「${f.label}」が日付として読めません`)
        else if (d !== null) custom[f.field_id] = d
      } else {
        const t = text(v)
        if (t !== null) custom[f.field_id] = t
      }
    }

    if (typeof cat === 'number' && typeof mng === 'number') {
      rows.push({
        line,
        bukken_name: name,
        bukken_category: cat,
        trade_status: typeof st === 'number' ? st : null,
        management_type: mng,
        price: typeof price === 'number' ? Math.round(price) : null,
        transaction_type: typeof tt === 'number' ? tt : null,
        address,
        detail,
        custom,
      })
    }
  })

  for (const [label, lines] of ignored) {
    const shown = lines.slice(0, 10).join('・') + (lines.length > 10 ? ` ほか${lines.length - 10}行` : '')
    warnings.push(`${shown}行目の「${label}」は、その種別には入らない項目なので取り込みません(${label}は${ONLY_FOR[(Object.keys(SALE_COLUMNS) as SaleColumnKey[]).find((k) => SALE_COLUMNS[k][0] === label) as DetailKey]}だけ)`)
  }
  if (rows.length === 0 && errors.length === 0) {
    errors.push({ line: 0, message: '取り込む行がありません(見出しの下に1行も書かれていません)' })
  }
  return { rows, errors, warnings }
}
