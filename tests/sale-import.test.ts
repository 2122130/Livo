import { describe, it, expect } from 'vitest'
import { parseSaleSheet } from '@/lib/import/sale-sheet'
import { buildSaleTemplate } from '@/lib/import/sale-template'
import { sheetTable, field } from './helpers'

const cf = [field('age', 'sale', '築年数', 'number')]

describe('売買の取り込み', () => {
  it('ひな形の記入例は間違いなしで読める', async () => {
    const tpl = await buildSaleTemplate(cf)
    const r = parseSaleSheet(await sheetTable(tpl, '記入例'), cf)
    expect(r.errors).toEqual([])
    expect(r.warnings).toEqual([])
    expect(r.rows).toHaveLength(5)
    expect(r.rows[0].detail).toEqual({ floor_plan: '3LDK', exclusive_area: 72.5 })
    expect(r.rows[3].detail.current_status).toBe(1)
  })

  it('単位付きの数字・種別に関係ない列・間違い', () => {
    const r = parseSaleSheet([
      ['物件名', '種別', '状態', '管理区分', '価格', '取引態様', '所在地', '専有面積', '利回り', '延床面積', '現況', '築年数'],
      ['A棟', 'マンション', '募集中', '自社', '1,280万', '自社', '宮崎1', '55.2㎡', '7.5', '', '', '12'],
      ['', '', 'ほげ', '', 'abc', '仲介', '', '', '', '', '', 'old'],
      ['A棟', 'マンション', '', '自社', '', '', '宮崎1', '', '', '', '', ''],
      ['土地X', '土地', '', '管理', '', '', '', '', '', '', '畑', ''],
      ['B', 'アパート', '', '管理', '', '', '', '', '', '200m2', '', ''],
    ], cf)
    const at = (line: number) => r.errors.filter((e) => e.line === line).map((e) => e.message).join('|')
    const a = r.rows.find((x) => x.line === 2)!
    expect(a.price).toBe(12800000)
    expect(a.detail.exclusive_area).toBe(55.2)
    expect(a.detail.yield_rate).toBeUndefined()
    expect(a.custom.age).toBe(12)
    expect(r.warnings.some((w) => w.includes('2行目') && w.includes('利回り'))).toBe(true)
    expect(at(3)).toMatch(/両方空/)
    expect(at(3)).toMatch(/状態「ほげ」/)
    expect(at(3)).toMatch(/取引態様「仲介」/)
    expect(at(4)).toMatch(/重複/)
    expect(at(5)).toMatch(/現況「畑」/)
    expect(r.rows.find((x) => x.line === 6)!.detail.total_floor_area).toBe(200)
  })
})
