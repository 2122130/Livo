'use server'

import ExcelJS from 'exceljs'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getMyAccount } from '@/features/auth/get-my-account'
import { getCustomFields } from '@/features/queries/custom-fields'
import { parseRentalSheet, type Cell, type ParsedRow, type RowError } from '@/lib/import/rental-sheet'

const MAX_BYTES = 5 * 1024 * 1024

export type PreviewRow = {
  line: number
  bukken_name: string
  room_number: string
  layout: string | null
  rent: number | null
  tenant_name: string | null
  move_in_date: string | null
  result: 'new-bukken' | 'new-room' | 'skip-room'   // 物件ごと新規 / 既存物件に部屋を追加 / 既にある部屋なので飛ばす
}

export type ImportPreview = {
  ok: boolean
  fileName?: string
  errors: RowError[]
  warnings: string[]
  rows: PreviewRow[]
  summary?: { newBukken: number; newRoom: number; newTenancy: number; skipRoom: number }
}

export type ImportResult = {
  ok: boolean
  message: string
  done?: { bukken: number; room: number; tenancy: number; skip: number }
}

// Excelのセルの中身を、文字・数字・日付のどれかにそろえる
function cellValue(v: ExcelJS.CellValue): Cell {
  if (v === null || v === undefined) return null
  if (v instanceof Date) return v
  if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') return v
  if (typeof v === 'object') {
    if ('result' in v) return cellValue((v as ExcelJS.CellFormulaValue).result as ExcelJS.CellValue)
    if ('richText' in v) return (v as ExcelJS.CellRichTextValue).richText.map((t) => t.text).join('')
    if ('text' in v) return String((v as ExcelJS.CellHyperlinkValue).text)
    if ('error' in v) return null
  }
  return String(v)
}

async function readWorkbook(file: File): Promise<Cell[][] | string> {
  const name = file.name.toLowerCase()
  if (!name.endsWith('.xlsx')) return 'Excelファイル(.xlsx)を選んでください。古い形式(.xls)は、Excelで「名前を付けて保存」→「Excelブック(.xlsx)」で保存し直してください。'
  if (file.size > MAX_BYTES) return 'ファイルが大きすぎます(5MBまで)'

  const wb = new ExcelJS.Workbook()
  try {
    await wb.xlsx.load(Buffer.from(await file.arrayBuffer()) as unknown as ArrayBuffer)
  } catch {
    return 'ファイルを開けませんでした。Excelで開けるか確認してください。'
  }
  // 「入力」という名前のシートがあればそれ、無ければ1枚目
  const ws = wb.getWorksheet('入力') ?? wb.worksheets[0]
  if (!ws) return 'シートが見つかりません'

  const table: Cell[][] = []
  const width = Math.min(ws.columnCount, 100)
  ws.eachRow({ includeEmpty: true }, (row, rowNumber) => {
    const cells: Cell[] = []
    for (let c = 1; c <= width; c++) cells.push(cellValue(row.getCell(c).value))
    table[rowNumber - 1] = cells
  })
  for (let i = 0; i < table.length; i++) if (!table[i]) table[i] = []
  return table
}

// データベースにすでにある物件・部屋を引く
async function loadExisting(rows: ParsedRow[]) {
  const supabase = await createClient()
  const names = [...new Set(rows.map((r) => r.bukken_name))]
  const bukkenByName = new Map<string, string>()
  for (let i = 0; i < names.length; i += 200) {
    const { data, error } = await supabase
      .from('m200_rent_bukken')
      .select('bukken_id, bukken_name')
      .in('bukken_name', names.slice(i, i + 200))
      .eq('mukou_kbn', 0)
    if (error) throw error
    for (const b of data ?? []) if (!bukkenByName.has(b.bukken_name)) bukkenByName.set(b.bukken_name, String(b.bukken_id))
  }
  const ids = [...bukkenByName.values()]
  const roomKeys = new Set<string>()
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await supabase
      .from('m210_rent_room')
      .select('bukken_id, room_number')
      .in('bukken_id', ids.slice(i, i + 200))
      .eq('mukou_kbn', 0)
    if (error) throw error
    for (const r of data ?? []) roomKeys.add(`${r.bukken_id}\u0000${r.room_number}`)
  }
  return { bukkenByName, roomKeys }
}

async function parseUpload(formData: FormData) {
  const file = formData.get('file')
  if (!(file instanceof File) || file.size === 0) return { error: 'ファイルを選んでください' } as const
  const table = await readWorkbook(file)
  if (typeof table === 'string') return { error: table } as const
  const [roomFields, rentalFields] = await Promise.all([getCustomFields('room'), getCustomFields('rental')])
  return { file, sheet: parseRentalSheet(table, roomFields, rentalFields) } as const
}

// ① 中身を確認する(まだ登録しない)
export async function previewRentalImport(_prev: ImportPreview | null, formData: FormData): Promise<ImportPreview> {
  const account = await getMyAccount()
  if (!account) redirect('/login')

  const parsed = await parseUpload(formData)
  if ('error' in parsed) return { ok: false, errors: [{ line: 0, message: parsed.error! }], warnings: [], rows: [] }
  const { file, sheet } = parsed

  const { bukkenByName, roomKeys } = await loadExisting(sheet.rows)
  const seenNewBukken = new Set<string>()
  let newBukken = 0, newRoom = 0, newTenancy = 0, skipRoom = 0
  const rows: PreviewRow[] = sheet.rows.map((r) => {
    const existingId = bukkenByName.get(r.bukken_name)
    let result: PreviewRow['result']
    if (existingId && roomKeys.has(`${existingId}\u0000${r.room_number}`)) {
      result = 'skip-room'; skipRoom++
    } else {
      result = existingId ? 'new-room' : 'new-bukken'
      newRoom++
      if (r.tenant_name) newTenancy++
      if (!existingId && !seenNewBukken.has(r.bukken_name)) { seenNewBukken.add(r.bukken_name); newBukken++ }
    }
    return {
      line: r.line, bukken_name: r.bukken_name, room_number: r.room_number, layout: r.layout,
      rent: r.rent, tenant_name: r.tenant_name, move_in_date: r.move_in_date, result,
    }
  })

  return {
    ok: sheet.errors.length === 0 && newRoom > 0,
    fileName: file.name,
    errors: sheet.errors,
    warnings: newRoom === 0 && sheet.errors.length === 0
      ? [...sheet.warnings, '新しく登録する部屋がありません(全部すでにLivoにあります)']
      : sheet.warnings,
    rows,
    summary: { newBukken, newRoom, newTenancy, skipRoom },
  }
}

// ② 登録する(同じファイルをもう一度読み直して、確認し直してから入れる)
export async function runRentalImport(formData: FormData): Promise<ImportResult> {
  const account = await getMyAccount()
  if (!account) redirect('/login')

  const parsed = await parseUpload(formData)
  if ('error' in parsed) return { ok: false, message: parsed.error! }
  const { sheet } = parsed
  if (sheet.errors.length) return { ok: false, message: `間違いが${sheet.errors.length}件あるため、登録しませんでした。` }

  const supabase = await createClient()
  const { bukkenByName, roomKeys } = await loadExisting(sheet.rows)
  const done = { bukken: 0, room: 0, tenancy: 0, skip: 0 }
  const fail = (step: string) => ({
    ok: false,
    message: `${step}の途中で失敗しました。ここまでに 物件${done.bukken}件・部屋${done.room}件・入居${done.tenancy}件 を登録済みです。もう一度同じファイルを取り込むと、登録済みの部屋は飛ばして続きから入ります。`,
    done,
  })

  // 1. 新しい物件
  const newBukken = new Map<string, ParsedRow>()
  for (const r of sheet.rows) if (!bukkenByName.has(r.bukken_name) && !newBukken.has(r.bukken_name)) newBukken.set(r.bukken_name, r)
  const bukkenList = [...newBukken.values()]
  for (let i = 0; i < bukkenList.length; i += 200) {
    const chunk = bukkenList.slice(i, i + 200)
    const { data, error } = await supabase
      .from('m200_rent_bukken')
      .insert(chunk.map((r) => {
        // 物件の追加項目は、その物件の行のどれかに書かれた値を集める
        const custom = Object.assign({}, ...sheet.rows.filter((x) => x.bukken_name === r.bukken_name).map((x) => x.rental_custom))
        return {
          org_id: account.org_id,
          bukken_name: r.bukken_name,
          bukken_category: r.bukken_category,
          management_type: r.management_type,
          address: r.address,
          custom_fields: custom,
          create_account: account.name,
        }
      }))
      .select('bukken_id, bukken_name')
    if (error) return fail('物件の登録')
    for (const b of data ?? []) bukkenByName.set(b.bukken_name, String(b.bukken_id))
    done.bukken += data?.length ?? 0
  }

  // 2. 新しい部屋
  const roomRows = sheet.rows.filter((r) => {
    const bid = bukkenByName.get(r.bukken_name)!
    if (roomKeys.has(`${bid}\u0000${r.room_number}`)) { done.skip++; return false }
    return true
  })
  const roomIdOf = new Map<number, { room_id: string; bukken_id: string }>()   // 行番号 → 部屋
  for (let i = 0; i < roomRows.length; i += 200) {
    const chunk = roomRows.slice(i, i + 200)
    const { data, error } = await supabase
      .from('m210_rent_room')
      .insert(chunk.map((r) => ({
        org_id: account.org_id,
        bukken_id: bukkenByName.get(r.bukken_name),
        room_number: r.room_number,
        layout: r.layout,
        rent: r.rent,
        other_fee: r.other_fee,
        parking_number: r.parking_number,
        guarantee_company: r.guarantee_company,
        custom_fields: r.room_custom,
        create_account: account.name,
      })))
      .select('room_id, bukken_id, room_number')
    if (error) return fail('部屋の登録')
    for (const room of data ?? []) {
      const src = chunk.find((r) => bukkenByName.get(r.bukken_name) === String(room.bukken_id) && r.room_number === room.room_number)
      if (src) roomIdOf.set(src.line, { room_id: String(room.room_id), bukken_id: String(room.bukken_id) })
    }
    done.room += data?.length ?? 0
  }

  // 3. 入居中の部屋は入居を記録
  const tenancyRows = roomRows.filter((r) => r.tenant_name && r.move_in_date && roomIdOf.has(r.line))
  for (let i = 0; i < tenancyRows.length; i += 200) {
    const chunk = tenancyRows.slice(i, i + 200)
    const { error, count } = await supabase
      .from('t250_rent_room_tenancy')
      .insert(chunk.map((r) => ({
        org_id: account.org_id,
        bukken_id: roomIdOf.get(r.line)!.bukken_id,
        room_id: roomIdOf.get(r.line)!.room_id,
        tenant_name: r.tenant_name,
        move_in_date: r.move_in_date,
        bikou: r.tenancy_bikou,
        create_account: account.name,
      })), { count: 'exact' })
    if (error) return fail('入居の登録')
    done.tenancy += count ?? chunk.length
  }

  revalidatePath('/bukken')
  revalidatePath('/vacancy')
  return {
    ok: true,
    message: `物件${done.bukken}件・部屋${done.room}件・入居${done.tenancy}件を登録しました。${done.skip ? `すでにあった部屋${done.skip}件は飛ばしました。` : ''}`,
    done,
  }
}
