import { describe, it, expect } from 'vitest'
import { parseRentalSheet } from '@/lib/import/rental-sheet'
import { buildRentalTemplate } from '@/lib/import/rental-template'
import { sheetTable, field } from './helpers'

const roomFields = [field('k', 'room', '鍵番号', 'text')]
const rentalFields = [field('b', 'rental', '築年月', 'date')]
const H = ['物件名', '種別', '管理区分', '所在地', '部屋番号', '間取り', '賃料', 'その他費用', '入居者名', '入居日', '電話番号', 'メール', '契約満了日', '鍵番号', '築年月', '謎の列']

describe('賃貸の取り込み', () => {
  it('ひな形の記入例は間違いなしで読める', async () => {
    const tpl = await buildRentalTemplate(roomFields, rentalFields)
    const r = parseRentalSheet(await sheetTable(tpl, '記入例'), roomFields, rentalFields)
    expect(r.errors).toEqual([])
    expect(r.rows).toHaveLength(4)
    expect(r.rows[0].contract_end_date).toBe('2027-03-31')
  })

  it('空のひな形は「行がありません」', async () => {
    const tpl = await buildRentalTemplate([], [])
    const r = parseRentalSheet(await sheetTable(tpl, '入力'), [], [])
    expect(r.errors[0].message).toContain('取り込む行がありません')
  })

  it('正しい行は全部の値を読む', () => {
    const r = parseRentalSheet([H,
      ['サンハイツ', 'アパート', '管理', '宮崎市1', '0101', '1K', '38,000', 2000.4, '宮崎 太郎', '2023/4/1', '090-1', 'a@b.jp', '2025/3/31', 'K-1', '平成10年3月1日', 'x'],
      ['サンハイツ', 'アパート', '管理', '', '102', '', '', '', '', '', '', '', '', '', '', ''],
      ['一戸建の家', '一戸建て', '自社', '', '-', '', '', '', '', '', '', '', '', '', '', ''],
    ], roomFields, rentalFields)
    expect(r.errors).toEqual([])
    const a = r.rows[0]
    expect(a).toMatchObject({ room_number: '0101', rent: 38000, other_fee: 2000, move_in_date: '2023-04-01', contract_end_date: '2025-03-31', tenant_tel: '090-1' })
    expect(a.room_custom).toEqual({ k: 'K-1' })
    expect(a.rental_custom).toEqual({ b: '1998-03-01' })
    expect(r.rows[1].address).toBe('宮崎市1')          // 同じ物件の所在地を引き継ぐ
    expect(r.rows[2].bukken_category).toBe(3)          // 一戸建て → 戸建て
    expect(r.warnings.some((w) => w.includes('謎の列'))).toBe(true)
  })

  it('間違いを行ごとに見つける', () => {
    const r = parseRentalSheet([H,
      ['A', 'アパート', '管理', '', '101', '', '', '', '', '', '', '', '', '', '', ''],
      ['A', 'マンション', '管理', '', '301', '', 'たくさん', '', '佐藤', '', '', 'bad-mail', '', '', '', ''],
      ['A', 'アパート', '管理', '', '101', '', '', '', '', '2024/1/1', '', '', '', '', 'abc', ''],
      ['', 'ビル', '', '', '', '', '', '', '', '', '', '', '', '', '', ''],
      ['B', 'アパート', '管理', '', '1', '', '', '', '田中', '2024/4/1', '', '', '2024/3/31', '', '', ''],
      ['B', 'アパート', '管理', '', '2', '', '', '', '', '', '090', '', '', '', '', ''],
    ], roomFields, rentalFields)
    const at = (line: number) => r.errors.filter((e) => e.line === line).map((e) => e.message).join('|')
    expect(at(3)).toMatch(/種別が違います/)
    expect(at(3)).toMatch(/数字ではありません/)
    expect(at(3)).toMatch(/入居日が空/)
    expect(at(3)).toMatch(/メール/)
    expect(at(4)).toMatch(/重複/)
    expect(at(4)).toMatch(/入居者名が空/)
    expect(at(4)).toMatch(/築年月/)
    expect(at(5)).toMatch(/物件名が空/)
    expect(at(5)).toMatch(/種別「ビル」/)
    expect(at(6)).toMatch(/契約満了日が入居日より前/)
    expect(at(7)).toMatch(/入居者名が空/)
    expect(at(2)).toBe('')
  })

  it('見出しが無ければ止まる / 上に説明行があっても見つける', () => {
    expect(parseRentalSheet([['a', 'b']], [], []).errors[0].message).toContain('物件名')
    expect(parseRentalSheet([['説明'], ['物件名', '種別', '管理区分', '部屋番号'], ['A', '店舗', '自社', '1']], [], []).rows).toHaveLength(1)
  })
})
