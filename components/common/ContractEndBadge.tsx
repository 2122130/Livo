import { daysUntil, todayJst, RENEWAL_NOTICE_DAYS } from '@/lib/contract-period'
import { toWareki } from '@/lib/date'

// 契約満了日と、満了までの残り日数
export function ContractEndBadge({ end }: { end: string | null | undefined }) {
  if (!end) return <span className="text-muted-foreground">契約満了日: 未登録</span>
  const left = daysUntil(end, todayJst())
  const tone =
    left < 0 ? 'bg-rose-100 text-rose-700'
      : left <= RENEWAL_NOTICE_DAYS ? 'bg-amber-100 text-amber-800'
      : 'bg-slate-100 text-slate-600'
  const text = left < 0 ? `${-left}日過ぎています` : left === 0 ? '今日満了' : `あと${left}日`
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span>契約満了日: {toWareki(end)}</span>
      <span className={`rounded px-1.5 py-0.5 text-xs ${tone}`}>{text}</span>
    </span>
  )
}
