import ExcelJS from 'exceljs'
import { TEMPLATE_COLUMNS, MAX_ROWS } from '@/lib/import/rental-sheet'
import { BUKKEN_CATEGORY_LABEL, MANAGEMENT_TYPE_LABEL } from '@/constants/kbn'
import { CUSTOM_TYPE_LABEL, type CustomField } from '@/lib/custom-fields'

// 賃貸の取り込み用Excelのひな形を作る(その会社の追加項目の列も入れる)
export async function buildRentalTemplate(roomFields: CustomField[], rentalFields: CustomField[]): Promise<Uint8Array> {
  const extra = [
    ...rentalFields.map((f) => ({ label: f.label, note: `物件の追加項目(${CUSTOM_TYPE_LABEL[f.field_type]})。同じ物件ならどれか1行に書けばよい`, type: f.field_type })),
    ...roomFields.map((f) => ({ label: f.label, note: `部屋の追加項目(${CUSTOM_TYPE_LABEL[f.field_type]})`, type: f.field_type })),
  ]
  const columns = [
    ...TEMPLATE_COLUMNS.map((c) => ({ label: c.label, note: c.note, required: !!c.required, key: c.key as string })),
    ...extra.map((e) => ({ label: e.label, note: e.note, required: false, key: `cf:${e.type}` })),
  ]

  const wb = new ExcelJS.Workbook()
  wb.creator = 'Livo'

  // ---- 入力シート ----
  const ws = wb.addWorksheet('入力', { views: [{ state: 'frozen', ySplit: 1 }] })
  ws.columns = columns.map((c) => ({
    header: c.label,
    width: c.key === 'bukken_name' || c.key === 'address' ? 28 : c.key.startsWith('cf:textarea') ? 30 : 14,
  }))
  const head = ws.getRow(1)
  head.font = { bold: true }
  head.height = 22
  columns.forEach((c, i) => {
    const cell = head.getCell(i + 1)
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: c.required ? 'FFFDE68A' : 'FFE2E8F0' } }
    cell.alignment = { vertical: 'middle', horizontal: 'center' }
    cell.note = (c.required ? '【必須】' : '') + (c.note || c.label)
  })

  const colLetter = (key: string) => ws.getColumn(columns.findIndex((c) => c.key === key) + 1).letter
  const last = MAX_ROWS + 1
  const list = (key: string, values: string[]) => {
    const L = colLetter(key)
    ;(ws as unknown as { dataValidations: { add: (range: string, v: ExcelJS.DataValidation) => void } })
      .dataValidations.add(`${L}2:${L}${last}`, {
        type: 'list', allowBlank: true, formulae: [`"${values.join(',')}"`],
        showErrorMessage: true, errorTitle: '選択肢から選んでください', error: values.join(' / '),
      })
  }
  list('bukken_category', Object.values(BUKKEN_CATEGORY_LABEL))
  list('management_type', Object.values(MANAGEMENT_TYPE_LABEL))
  ws.getColumn(colLetter('move_in_date')).numFmt = 'yyyy/m/d'
  ws.getColumn(colLetter('contract_end_date')).numFmt = 'yyyy/m/d'
  ws.getColumn(colLetter('rent')).numFmt = '#,##0'
  ws.getColumn(colLetter('other_fee')).numFmt = '#,##0'
  // 部屋番号は「0101」のような番号を数字に変えられないよう文字として扱う
  ws.getColumn(colLetter('room_number')).numFmt = '@'
  columns.forEach((c, i) => {
    if (c.key === 'cf:date') ws.getColumn(i + 1).numFmt = 'yyyy/m/d'
  })

  // ---- 記入例シート ----
  const ex = wb.addWorksheet('記入例')
  ex.columns = ws.columns.map((c) => ({ header: String(c.header), width: c.width }))
  ex.getRow(1).font = { bold: true }
  const sample: Record<string, (string | number | Date | null)[]> = {
    bukken_name: ['サンハイツ大塚', 'サンハイツ大塚', 'サンハイツ大塚', '橘通り店舗'],
    bukken_category: ['アパート', 'アパート', 'アパート', '店舗'],
    management_type: ['管理', '管理', '管理', '自社'],
    address: ['宮崎市大塚町1-2-3', '', '', '宮崎市橘通東4-5-6'],
    room_number: ['101', '102', '201', '1F'],
    layout: ['1K', '1K', '2DK', ''],
    rent: [38000, 38000, 52000, 120000],
    other_fee: [2000, 2000, 3000, 0],
    parking_number: ['1', '', '3', ''],
    guarantee_company: ['○○保証', '', '○○保証', ''],
    tenant_name: ['宮崎 太郎', '', '日向 花子', '(株)見本商事'],
    move_in_date: [new Date(Date.UTC(2023, 3, 1)), null, new Date(Date.UTC(2024, 8, 15)), new Date(Date.UTC(2022, 0, 10))],
    tenancy_bikou: ['', '', 'ペット可で契約', ''],
    tenant_tel: ['090-1111-2222', '', '080-3333-4444', '0985-00-0000'],
    tenant_email: ['', '', 'hanako@example.com', ''],
    contract_end_date: [new Date(Date.UTC(2027, 2, 31)), null, new Date(Date.UTC(2026, 8, 14)), new Date(Date.UTC(2027, 0, 9))],
  }
  for (let i = 0; i < 4; i++) {
    ex.addRow(columns.map((c) => sample[c.key]?.[i] ?? null))
  }
  ex.getColumn(colLetter('move_in_date')).numFmt = 'yyyy/m/d'
  ex.getColumn(colLetter('contract_end_date')).numFmt = 'yyyy/m/d'
  ex.getColumn(colLetter('rent')).numFmt = '#,##0'

  // ---- 説明シート ----
  const help = wb.addWorksheet('書き方')
  help.columns = [{ width: 18 }, { width: 8 }, { width: 70 }]
  help.addRow(['Livo 賃貸物件の取り込み用ひな形']).font = { bold: true, size: 14 }
  help.addRow([])
  for (const line of [
    '・「入力」シートに、1行＝1部屋で書きます。同じ建物の部屋は、物件名を同じにして行を分けます。',
    '・空いている部屋は、入居者名と入居日を空欄にします。',
    '・黄色の見出しは必須です。見出しの行(1行目)は消したり名前を変えたりしないでください。',
    '・すでにLivoにある「物件名＋部屋番号」の部屋は、取り込むときに自動で飛ばします(上書きはしません)。',
    `・一度に${MAX_ROWS}行まで取り込めます。`,
    '・書き終えたら、Livoの「物件一覧」→「Excelから取り込み」でこのファイルを選びます。',
  ]) help.addRow([line])
  help.addRow([])
  help.addRow(['列', '必須', '書き方']).font = { bold: true }
  for (const c of columns) help.addRow([c.label, c.required ? '○' : '', c.note])

  const buf = await wb.xlsx.writeBuffer()
  return new Uint8Array(buf as ArrayBuffer)
}
