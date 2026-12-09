// 契約期間まわりの計算(日付は 'YYYY-MM-DD' の文字列で扱う)

export const RENEWAL_NOTICE_DAYS = 90

const parse = (d: string) => {
  const [y, m, day] = d.split('-').map(Number)
  return { y, m, day }
}
const fmt = (y: number, m: number, d: number) =>
  `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate()

export function isIsoDate(d: unknown): d is string {
  if (typeof d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return false
  const { y, m, day } = parse(d)
  return m >= 1 && m <= 12 && day >= 1 && day <= lastDay(y, m)
}

// n年後の同じ日(2/29 → 平年は2/28)
export function addYears(d: string, n: number): string {
  const { y, m, day } = parse(d)
  const ny = y + n
  return fmt(ny, m, Math.min(day, lastDay(ny, m)))
}

export function addDays(d: string, n: number): string {
  const { y, m, day } = parse(d)
  const t = new Date(Date.UTC(y, m - 1, day + n))
  return fmt(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate())
}

// 入居日から n年契約の満了日(2024-04-01 の2年契約 → 2026-03-31)
export function contractEndFromStart(start: string, years: number): string {
  return addDays(addYears(start, years), -1)
}

// 更新したときの新しい満了日(2026-03-31 を2年更新 → 2028-03-31)
export function renewEnd(end: string, years: number): string {
  // 月末で終わる契約は、更新後も月末にそろえる
  const { y, m, day } = parse(end)
  if (day === lastDay(y, m)) {
    const ny = y + years
    return fmt(ny, m, lastDay(ny, m))
  }
  return addYears(end, years)
}

// 今日から満了日までの日数(過ぎていればマイナス)
export function daysUntil(end: string, today: string): number {
  const a = parse(today), b = parse(end)
  return Math.round((Date.UTC(b.y, b.m - 1, b.day) - Date.UTC(a.y, a.m - 1, a.day)) / 864e5)
}

// 日本時間の今日
export function todayJst(now: Date = new Date()): string {
  const t = new Date(now.getTime() + 9 * 3600e3)
  return fmt(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate())
}

// 契約期間を「2年」「1年6か月」のように(満了日は期間の最終日)。
// きっちり月単位にならない期間は null(書類では空欄にして手で書く)
export function periodLabel(start: string, end: string): string | null {
  const s = parse(start), e = parse(addDays(end, 1))
  if (e.day !== s.day) return null
  const months = (e.y - s.y) * 12 + (e.m - s.m)
  if (months <= 0) return null
  const yy = Math.floor(months / 12), mm = months % 12
  return `${yy ? `${yy}年` : ''}${mm ? `${mm}か月` : ''}`
}
