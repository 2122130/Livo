import { describe, it, expect } from 'vitest'
import { addYears, contractEndFromStart, renewEnd, daysUntil, todayJst, periodLabel, isIsoDate } from '@/lib/contract-period'

describe('契約期間の計算', () => {
  it('入居日から満了日', () => {
    expect(contractEndFromStart('2024-04-01', 2)).toBe('2026-03-31')
    expect(contractEndFromStart('2024-04-15', 1)).toBe('2025-04-14')
    expect(contractEndFromStart('2024-03-01', 2)).toBe('2026-02-28')
  })
  it('うるう日', () => expect(addYears('2024-02-29', 1)).toBe('2025-02-28'))
  it('更新: 月末で終わる契約は月末のまま', () => {
    expect(renewEnd('2026-03-31', 2)).toBe('2028-03-31')
    expect(renewEnd('2026-02-28', 2)).toBe('2028-02-29')
    expect(renewEnd('2026-04-14', 1)).toBe('2027-04-14')
  })
  it('残り日数', () => {
    expect(daysUntil('2026-12-31', '2026-12-09')).toBe(22)
    expect(daysUntil('2026-12-01', '2026-12-09')).toBe(-8)
  })
  it('日本時間の今日(日付の変わり目)', () => {
    expect(todayJst(new Date('2026-12-09T14:59:00Z'))).toBe('2026-12-09')
    expect(todayJst(new Date('2026-12-09T15:00:00Z'))).toBe('2026-12-10')
  })
  it('期間の表示', () => {
    expect(periodLabel('2024-04-01', '2026-03-31')).toBe('2年')
    expect(periodLabel('2024-04-01', '2025-09-30')).toBe('1年6か月')
    expect(periodLabel('2024-04-10', '2026-03-31')).toBeNull()
  })
  it('日付の形のチェック', () => {
    expect(isIsoDate('2026-02-28')).toBe(true)
    expect(isIsoDate('2026-02-30')).toBe(false)
    expect(isIsoDate('2026/02/28')).toBe(false)
  })
})
