// 書類画面の「戻る」の行き先。書類作成の入口から来たときは入口へ戻す
const HUB_TYPES = ['contract', 'room', 'sale', 'inquiry']

export function docBack(from: string | undefined, fallback: { href: string; label: string }) {
  if (from && HUB_TYPES.includes(from)) return { href: `/documents?type=${from}`, label: '書類作成へ戻る' }
  return fallback
}
