import { describe, it, expect } from 'vitest'
import { toDate, toNumber } from '@/lib/import/common'

describe('日付の読み方', () => {
  it.each([
    ['2024/4/1', '2024-04-01'], ['2024-04-01', '2024-04-01'], ['2024年4月1日', '2024-04-01'],
    ['令和6年4月1日', '2024-04-01'], ['R6.4.1', '2024-04-01'], ['H31/4/30', '2019-04-30'],
    ['令和元年5月1日', '2019-05-01'], ['２０２４年４月１日', '2024-04-01'], ['昭和60年8月1日', '1985-08-01'],
  ])('%s → %s', (input, want) => expect(toDate(input)).toBe(want))
  it('Excelの日付の通し番号', () => expect(toDate(45383)).toBe('2024-04-01'))
  it('Excelの日付(Date)', () => expect(toDate(new Date(Date.UTC(2023, 3, 1)))).toBe('2023-04-01'))
  it.each(['2024/2/30', '2023/2/29', 'あした', '13/1/2024'])('読めない日付 %s', (input) => expect(toDate(input)).toBe('bad'))
  it('空欄はnull', () => expect(toDate('')).toBeNull())
})

describe('数字の読み方', () => {
  it.each([
    ['58,000円', 58000], ['5.8万', 58000], ['1280万', 12800000], ['５８０００', 58000], [55.2, 55.2], ['8.5', 8.5],
  ])('%s → %s', (input, want) => expect(toNumber(input)).toBe(want))
  it('数字でないもの', () => expect(toNumber('たくさん')).toBe('bad'))
  it('小数は切り捨てない(面積・利回り)', () => expect(toNumber('55.25')).toBe(55.25))
})
