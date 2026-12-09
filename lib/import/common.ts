// Excel取り込みの共通部品: セルの値を文字・数字・日付にそろえる

export type Cell = string | number | boolean | Date | null

// ---------- 値の整え方 ----------

export const norm = (s: string) =>
  s.normalize('NFKC').replace(/[\s()（）*＊:：・]/g, '').replace(/必須/g, '')

export function text(v: Cell): string | null {
  if (v === null || v === undefined) return null
  if (v instanceof Date) return toIsoDate(v)
  const s = String(v).normalize('NFKC').trim()
  return s === '' ? null : s
}

export function toNumber(v: Cell): number | null | 'bad' {
  if (v === null || v === undefined || v === '') return null
  if (typeof v === 'number') return Number.isFinite(v) ? v : 'bad'
  let s = String(v).normalize('NFKC').trim().replace(/[,円\s]/g, '')
  if (s === '') return null
  let mult = 1
  if (s.endsWith('万')) { mult = 10000; s = s.slice(0, -1) }
  const n = Number(s)
  // 「5.8万」→58000。小数(面積・利回り)はそのまま返す。金額を整数にするのは呼ぶ側
  return Number.isFinite(n) ? (mult === 1 ? n : Math.round(n * mult)) : 'bad'
}

export function toIsoDate(d: Date): string {
  // Excelの日付は「その日の0時(世界標準時)」で入ってくるので、世界標準時の年月日を使う
  const y = d.getUTCFullYear(), m = d.getUTCMonth() + 1, day = d.getUTCDate()
  return `${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

const ERA: Record<string, number> = {
  令和: 2018, R: 2018, r: 2018,
  平成: 1988, H: 1988, h: 1988,
  昭和: 1925, S: 1925, s: 1925,
}

export function toDate(v: Cell): string | null | 'bad' {
  if (v === null || v === undefined || v === '') return null
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? 'bad' : toIsoDate(v)
  if (typeof v === 'number') {
    // Excelの日付の通し番号(1900年1月1日=1)
    if (v < 1 || v > 100000) return 'bad'
    return toIsoDate(new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 864e5))
  }
  const s = String(v).normalize('NFKC').trim()
  if (s === '') return null
  let y: number, m: number, d: number
  let mt = s.match(/^(\d{4})[/\-.年](\d{1,2})[/\-.月](\d{1,2})日?$/)
  if (mt) {
    y = +mt[1]; m = +mt[2]; d = +mt[3]
  } else {
    mt = s.match(/^(令和|平成|昭和|[RrHhSs])\s*(\d{1,2}|元)[/\-.年](\d{1,2})[/\-.月](\d{1,2})日?$/)
    if (!mt) return 'bad'
    y = ERA[mt[1]] + (mt[2] === '元' ? 1 : +mt[2]); m = +mt[3]; d = +mt[4]
  }
  const dt = new Date(Date.UTC(y, m - 1, d))
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return 'bad'
  if (y < 1900 || y > 2100) return 'bad'
  return toIsoDate(dt)
}

export function labelToCode(labels: Record<number, string>, v: string | null): number | null | 'bad' {
  if (!v) return null
  const hit = Object.entries(labels).find(([, l]) => norm(l) === norm(v))
  if (hit) return Number(hit[0])
  // 「戸建」「一戸建て」なども受け付ける
  if (/戸建/.test(v)) {
    const house = Object.entries(labels).find(([, l]) => l === '戸建て')
    if (house) return Number(house[0])
  }
  return 'bad'
}

