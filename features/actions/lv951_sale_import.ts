'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getMyAccount } from '@/features/auth/get-my-account'
import { getCustomFields } from '@/features/queries/custom-fields'
import { readWorkbook } from '@/lib/import/read-xlsx'
import { parseSaleSheet, saleKey, DETAIL_TABLE, type SaleRow } from '@/lib/import/sale-sheet'
import { BUKKEN_CATEGORY_LABEL } from '@/constants/kbn'

export type SalePreviewRow = {
  line: number
  name: string
  category: string
  price: number | null
  address: string | null
  result: 'new' | 'skip'
}

export type SalePreview = {
  ok: boolean
  fileName?: string
  errors: { line: number; message: string }[]
  warnings: string[]
  rows: SalePreviewRow[]
  summary?: { add: number; skip: number }
}

export type SaleImportResult = { ok: boolean; message: string }

async function parseUpload(formData: FormData) {
  const file = formData.get('file')
  if (!(file instanceof File) || file.size === 0) return { error: 'ファイルを選んでください' } as const
  const table = await readWorkbook(file)
  if (typeof table === 'string') return { error: table } as const
  return { file, sheet: parseSaleSheet(table, await getCustomFields('sale')) } as const
}

// すでにLivoにある売買物件(物件名+所在地)
async function existingKeys(): Promise<Set<string>> {
  const supabase = await createClient()
  const keys = new Set<string>()
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from('m300_sale_bukken')
      .select('bukken_name, address')
      .eq('mukou_kbn', 0)
      .range(from, from + 999)
    if (error) throw error
    for (const b of data ?? []) keys.add(saleKey(b.bukken_name, b.address))
    if (!data || data.length < 1000) break
  }
  return keys
}

// ① 中身を確認する(まだ登録しない)
export async function previewSaleImport(_prev: SalePreview | null, formData: FormData): Promise<SalePreview> {
  const account = await getMyAccount()
  if (!account) redirect('/login')

  const parsed = await parseUpload(formData)
  if ('error' in parsed) return { ok: false, errors: [{ line: 0, message: parsed.error! }], warnings: [], rows: [] }
  const { file, sheet } = parsed
  const have = await existingKeys()

  let add = 0, skip = 0
  const rows: SalePreviewRow[] = sheet.rows.map((r) => {
    const isSkip = have.has(saleKey(r.bukken_name, r.address))
    if (isSkip) skip++; else add++
    return {
      line: r.line,
      name: r.bukken_name ?? r.address ?? '',
      category: BUKKEN_CATEGORY_LABEL[r.bukken_category],
      price: r.price,
      address: r.address,
      result: isSkip ? 'skip' : 'new',
    }
  })
  const warnings = [...sheet.warnings]
  if (sheet.errors.length === 0 && add === 0 && rows.length > 0) warnings.push('新しく登録する物件がありません(全部すでにLivoにあります)')

  return {
    ok: sheet.errors.length === 0 && add > 0,
    fileName: file.name,
    errors: sheet.errors,
    warnings,
    rows,
    summary: { add, skip },
  }
}

// ② 登録する(同じファイルをもう一度読み直して、確認し直してから入れる)
export async function runSaleImport(formData: FormData): Promise<SaleImportResult> {
  const account = await getMyAccount()
  if (!account) redirect('/login')

  const parsed = await parseUpload(formData)
  if ('error' in parsed) return { ok: false, message: parsed.error! }
  const { sheet } = parsed
  if (sheet.errors.length) return { ok: false, message: `間違いが${sheet.errors.length}件あるため、登録しませんでした。` }

  const supabase = await createClient()
  const have = await existingKeys()
  const targets = sheet.rows.filter((r) => !have.has(saleKey(r.bukken_name, r.address)))
  const skip = sheet.rows.length - targets.length
  let added = 0, detailFailed = 0

  for (let i = 0; i < targets.length; i += 200) {
    const chunk = targets.slice(i, i + 200)
    const { data, error } = await supabase
      .from('m300_sale_bukken')
      .insert(chunk.map((r) => ({
        org_id: account.org_id,
        bukken_category: r.bukken_category,
        bukken_name: r.bukken_name,
        trade_status: r.trade_status,
        management_type: r.management_type,
        price: r.price,
        address: r.address,
        transaction_type: r.transaction_type,
        custom_fields: r.custom,
        create_account: account.name,
      })))
      .select('bukken_id, bukken_name, address')
    if (error) {
      return {
        ok: false,
        message: `物件の登録の途中で失敗しました。ここまでに${added}件を登録済みです。もう一度同じファイルを取り込むと、登録済みの物件は飛ばして続きから入ります。`,
      }
    }
    added += data?.length ?? 0

    // 種別ごとの詳細を入れる
    const byKey = new Map(chunk.map((r) => [saleKey(r.bukken_name, r.address), r]))
    const details = new Map<string, Record<string, unknown>[]>()
    for (const b of data ?? []) {
      const src: SaleRow | undefined = byKey.get(saleKey(b.bukken_name, b.address))
      const table = src ? DETAIL_TABLE[src.bukken_category] : undefined
      if (!src || !table) continue
      details.set(table, [...(details.get(table) ?? []), { bukken_id: b.bukken_id, ...src.detail, create_account: account.name }])
    }
    for (const [table, list] of details) {
      const { error: dErr } = await supabase.from(table).insert(list)
      if (dErr) detailFailed += list.length
    }
  }

  revalidatePath('/bukken')
  if (detailFailed > 0) {
    return {
      ok: false,
      message: `物件${added}件は登録しましたが、そのうち${detailFailed}件の詳細(間取り・面積など)が入りませんでした。該当する物件の編集画面から入れ直してください。`,
    }
  }
  return { ok: true, message: `売買物件${added}件を登録しました。${skip ? `すでにあった${skip}件は飛ばしました。` : ''}` }
}
