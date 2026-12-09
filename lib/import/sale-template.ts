import ExcelJS from 'exceljs'
import { SALE_TEMPLATE_COLUMNS, MAX_SALE_ROWS } from '@/lib/import/sale-sheet'
import {
  BUKKEN_CATEGORY_LABEL, MANAGEMENT_TYPE_LABEL, TRADE_STATUS_LABEL,
  TRANSACTION_TYPE_LABEL, LAND_STATUS_LABEL,
} from '@/constants/kbn'
import { CUSTOM_TYPE_LABEL, type CustomField } from '@/lib/custom-fields'

// 売買の取り込み用Excelのひな形を作る(その会社の売買の追加項目の列も入れる)
export async function buildSaleTemplate(saleFields: CustomField[]): Promise<Uint8Array> {
  const columns = [
    ...SALE_TEMPLATE_COLUMNS.map((c) => ({ label: c.label, note: c.note, required: !!c.required, key: c.key as string })),
    ...saleFields.map((f) => ({ label: f.label, note: `売買物件の追加項目(${CUSTOM_TYPE_LABEL[f.field_type]})`, required: false, key: `cf:${f.field_type}` })),
  ]

  const wb = new ExcelJS.Workbook()
  wb.creator = 'Livo'

  // ---- 入力シート ----
  const ws = wb.addWorksheet('入力', { views: [{ state: 'frozen', ySplit: 1 }] })
  ws.columns = columns.map((c) => ({
    header: c.label,
    width: c.key === 'bukken_name' || c.key === 'address' ? 28 : c.key === 'transaction_type' ? 16 : 13,
  }))
  const head = ws.getRow(1)
  head.font = { bold: true }
  head.height = 22
  columns.forEach((c, i) => {
    const cell = head.getCell(i + 1)
    // 必須=黄色、どちらか必須(物件名・所在地)=薄い黄色、それ以外=灰色
    const either = c.key === 'bukken_name' || c.key === 'address'
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: c.required ? 'FFFDE68A' : either ? 'FFFEF3C7' : 'FFE2E8F0' } }
    cell.alignment = { vertical: 'middle', horizontal: 'center' }
    cell.note = (c.required ? '【必須】' : '') + (c.note || c.label)
  })

  const colLetter = (key: string) => ws.getColumn(columns.findIndex((c) => c.key === key) + 1).letter
  const last = MAX_SALE_ROWS + 1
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
  list('trade_status', Object.values(TRADE_STATUS_LABEL))
  list('transaction_type', Object.values(TRANSACTION_TYPE_LABEL))
  list('current_status', Object.values(LAND_STATUS_LABEL))
  ws.getColumn(colLetter('price')).numFmt = '#,##0'
  columns.forEach((c, i) => { if (c.key === 'cf:date') ws.getColumn(i + 1).numFmt = 'yyyy/m/d' })

  // ---- 記入例シート ----
  const ex = wb.addWorksheet('記入例')
  ex.columns = ws.columns.map((c) => ({ header: String(c.header), width: c.width }))
  ex.getRow(1).font = { bold: true }
  const sample: Record<string, (string | number | null)[]> = {
    bukken_name: ['ライオンズ橘 502号', '大塚コーポ', '', '', '本町の倉庫'],
    bukken_category: ['マンション', 'アパート', '戸建て', '土地', 'その他'],
    trade_status: ['募集中', '募集中', '売却', '募集中', ''],
    management_type: ['自社', '管理', '管理', '自社', '管理'],
    price: [18500000, 42000000, 23800000, 9600000, 5000000],
    transaction_type: ['自社', '一般媒介', '専属専任媒介', '自社', ''],
    address: ['宮崎市橘通東3-1-1', '宮崎市大塚町5-6', '宮崎市清武町7-8', '宮崎市佐土原町9-10', '宮崎市本町1-1'],
    floor_plan: ['3LDK', null, '4LDK', null, null],
    exclusive_area: [72.5, null, null, null, null],
    yield_rate: [null, 8.5, null, null, null],
    total_floor_area: [null, 240, 105.3, null, null],
    land_area: [null, 330, 198.4, 250, null],
    current_status: [null, null, null, '更地', null],
  }
  for (let i = 0; i < 5; i++) ex.addRow(columns.map((c) => sample[c.key]?.[i] ?? null))
  ex.getColumn(colLetter('price')).numFmt = '#,##0'

  // ---- 書き方シート ----
  const help = wb.addWorksheet('書き方')
  help.columns = [{ width: 18 }, { width: 8 }, { width: 70 }]
  help.addRow(['Livo 売買物件の取り込み用ひな形']).font = { bold: true, size: 14 }
  help.addRow([])
  for (const line of [
    '・「入力」シートに、1行＝1物件で書きます。',
    '・種別と管理区分は必須です。物件名と所在地は、どちらか片方があれば登録できます。',
    '・間取り・面積・利回り・現況は、種別ごとに入る項目が決まっています(下の表の「書き方」を見てください)。',
    '  その種別に関係ない列に書かれた値は、取り込まずに知らせます。',
    '・すでにLivoにある物件(物件名と所在地が同じ)は、取り込むときに自動で飛ばします(上書きはしません)。',
    `・一度に${MAX_SALE_ROWS}行まで取り込めます。`,
    '・書き終えたら、Livoの「物件一覧」→「売買」タブ→「Excelから取り込み」でこのファイルを選びます。',
  ]) help.addRow([line])
  help.addRow([])
  help.addRow(['列', '必須', '書き方']).font = { bold: true }
  for (const c of columns) {
    help.addRow([c.label, c.required ? '○' : c.key === 'bukken_name' || c.key === 'address' ? '△' : '', c.note])
  }
  help.addRow([])
  help.addRow(['', '△', '物件名か所在地のどちらかは必須'])

  const buf = await wb.xlsx.writeBuffer()
  return new Uint8Array(buf as ArrayBuffer)
}
