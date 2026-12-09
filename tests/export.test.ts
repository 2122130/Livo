import { describe, it, expect } from 'vitest'
import ExcelJS from 'exceljs'
import { buildExport } from '@/lib/export/build-export'
import { parseRentalSheet } from '@/lib/import/rental-sheet'
import { parseSaleSheet } from '@/lib/import/sale-sheet'
import { sheetTable, field } from './helpers'

const roomFields = [field('k', 'room', '鍵番号', 'text')]
const rentalFields = [field('b', 'rental', '築年月', 'date')]

describe('全データの書き出し', () => {
  it('書き出したExcelは、そのまま取り込み直せる', async () => {
    const buf = await buildExport({
      orgName: '見本不動産',
      rentalBukken: [{ bukken_id: 'B1', bukken_name: 'サンハイツ', bukken_category: 2, management_type: 2, address: '宮崎市1', custom_fields: { b: '1998-03-01' } }],
      rooms: [
        { room_id: 'R1', bukken_id: 'B1', room_number: '0101', layout: '1K', rent: 38000, other_fee: 2000, parking_number: '1', guarantee_company: 'A保証', custom_fields: { k: 'K-1' } },
        { room_id: 'R2', bukken_id: 'B1', room_number: '102', layout: '1K', rent: 38000, other_fee: null, parking_number: null, guarantee_company: null, custom_fields: {} },
      ],
      tenancies: [
        { tenancy_id: 'T0', room_id: 'R1', tenant_name: '前の人', move_in_date: '2020-04-01', move_out_date: '2023-03-20', bikou: null, tenant_tel: null, tenant_email: null, contract_end_date: null },
        { tenancy_id: 'T1', room_id: 'R1', tenant_name: '宮崎 太郎', move_in_date: '2023-04-01', move_out_date: null, bikou: 'メモ', tenant_tel: '090-1', tenant_email: 'a@b.jp', contract_end_date: '2027-03-31' },
      ],
      sales: [{ bukken_id: 'S1', bukken_name: 'A棟', bukken_category: 1, trade_status: 1, management_type: 1, price: 18500000, transaction_type: 2, address: '宮崎2', custom_fields: {}, detail: { floor_plan: '3LDK', exclusive_area: 72.5 } }],
      inquiries: [],
      roomFields, rentalFields, saleFields: [],
    })
    const wb = new ExcelJS.Workbook(); await wb.xlsx.load(buf as unknown as ArrayBuffer)
    expect(wb.worksheets.map((w) => w.name)).toEqual(['賃貸', '入居の履歴', '売買', '対応履歴', 'この書き出しについて'])

    const r = parseRentalSheet(await sheetTable(buf, '賃貸'), roomFields, rentalFields)
    expect(r.errors).toEqual([])
    const r1 = r.rows.find((x) => x.room_number === '0101')!
    expect(r1).toMatchObject({ tenant_name: '宮崎 太郎', move_in_date: '2023-04-01', contract_end_date: '2027-03-31', tenant_tel: '090-1' })
    expect(r1.room_custom).toEqual({ k: 'K-1' })
    expect(r1.rental_custom).toEqual({ b: '1998-03-01' })
    expect(r.rows.find((x) => x.room_number === '102')!.tenant_name).toBeNull()
    expect((await sheetTable(buf, '入居の履歴')).length).toBe(3)

    const s = parseSaleSheet(await sheetTable(buf, '売買'), [])
    expect(s.errors).toEqual([])
    expect(s.rows[0]).toMatchObject({ price: 18500000, transaction_type: 2, detail: { floor_plan: '3LDK', exclusive_area: 72.5 } })
  })
})
