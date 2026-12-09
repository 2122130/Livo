import ExcelJS from 'exceljs'
import type { Cell } from '@/lib/import/common'
import type { CustomField } from '@/lib/custom-fields'

// テスト用: Excelのシートを、取り込みと同じ形(行×列の配列)にする
export async function sheetTable(buf: ArrayBuffer | Uint8Array, name: string): Promise<Cell[][]> {
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.load(buf as ArrayBuffer)
  const ws = wb.getWorksheet(name)!
  const t: Cell[][] = []
  ws.eachRow({ includeEmpty: true }, (row, n) => {
    const c: Cell[] = []
    for (let i = 1; i <= ws.columnCount; i++) {
      const v = row.getCell(i).value as unknown
      c.push(v && typeof v === 'object' && !(v instanceof Date) && 'result' in (v as object) ? (v as { result: Cell }).result : (v as Cell))
    }
    t[n - 1] = c
  })
  for (let i = 0; i < t.length; i++) if (!t[i]) t[i] = []
  return t
}

export const field = (id: string, target: CustomField['target'], label: string, type: CustomField['field_type']): CustomField =>
  ({ field_id: id, target, label, field_type: type, sort_order: 0 })
