import ExcelJS from 'exceljs'
import type { Cell } from '@/lib/import/common'

const MAX_BYTES = 5 * 1024 * 1024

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

export async function readWorkbook(file: File): Promise<Cell[][] | string> {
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

