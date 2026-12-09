import { PageHeader } from '@/components/common/PageHeader'
import { LoadingLink } from '@/components/common/LoadingLink'
import { SubmitButton } from '@/components/common/SubmitButton'
import { getUpcomingRenewals } from '@/features/queries/renewals'
import { renewContract } from '@/features/actions/lv960_renewal'
import { RENEWAL_NOTICE_DAYS, renewEnd } from '@/lib/contract-period'
import { toWareki } from '@/lib/date'

// 契約更新が近い部屋(満了の90日前から、満了を過ぎたものも)
export default async function RenewalsPage() {
  const rows = await getUpcomingRenewals()
  const overdue = rows.filter((r) => r.days_left < 0)
  const soon = rows.filter((r) => r.days_left >= 0)

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <PageHeader
        title="契約更新が近い部屋"
        subtitle={`入居中で、契約満了まで${RENEWAL_NOTICE_DAYS}日を切った部屋`}
        backHref="/"
        backLabel="メインメニューへ"
      />

      <div className="rounded-md border bg-white p-3 text-sm text-muted-foreground">
        更新の手続きが終わったら「1年更新」「2年更新」を押すと、満了日がその分先になって、この一覧から消えます(変更履歴に残ります)。
        退去する場合は、部屋の画面で「退去させる」を記録してください。
      </div>

      {rows.length === 0 && (
        <p className="rounded-md border border-dashed bg-white p-8 text-center text-sm text-muted-foreground">
          今、更新が近い部屋はありません。<br />
          入居の記録に「契約満了日」が入っている部屋だけが対象です。
        </p>
      )}

      {overdue.length > 0 && <Section title="満了日を過ぎている" tone="rose" rows={overdue} />}
      {soon.length > 0 && <Section title={`${RENEWAL_NOTICE_DAYS}日以内に満了`} tone="amber" rows={soon} />}
    </div>
  )
}

function Section({ title, tone, rows }: { title: string; tone: 'rose' | 'amber'; rows: Awaited<ReturnType<typeof getUpcomingRenewals>> }) {
  return (
    <section className="space-y-2">
      <h2 className={`border-l-4 pl-2 font-bold ${tone === 'rose' ? 'border-rose-500' : 'border-amber-500'}`}>
        {title}<span className="ml-2 text-sm font-normal text-muted-foreground">{rows.length}件</span>
      </h2>
      <ul className="divide-y overflow-hidden rounded-md border bg-white">
        {rows.map((r) => (
          <li key={r.tenancy_id} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
            <div className="min-w-0 flex-1">
              <LoadingLink href={`/bukken/rental/${r.bukken_id}/rooms/${r.room_id}`} className="font-medium hover:underline">
                {r.bukken_name} {r.room_number}
              </LoadingLink>
              <div className="text-xs text-muted-foreground">
                {r.tenant_name}
                {r.tenant_tel && <> / <a href={`tel:${r.tenant_tel}`} className="hover:underline">{r.tenant_tel}</a></>}
                {' / '}満了日 {toWareki(r.contract_end_date)}
              </div>
            </div>
            <span className={`shrink-0 rounded px-2 py-0.5 text-xs font-medium ${r.days_left < 0 ? 'bg-rose-100 text-rose-700' : r.days_left <= 30 ? 'bg-amber-200 text-amber-900' : 'bg-amber-100 text-amber-800'}`}>
              {r.days_left < 0 ? `${-r.days_left}日過ぎ` : r.days_left === 0 ? '今日満了' : `あと${r.days_left}日`}
            </span>
            <div className="flex shrink-0 gap-1">
              {[1, 2].map((y) => (
                <form key={y} action={renewContract.bind(null, r.tenancy_id, y)}>
                  <SubmitButton className="h-8 px-2 text-xs">
                    {y}年更新
                  </SubmitButton>
                  <span className="sr-only">新しい満了日 {renewEnd(r.contract_end_date, y)}</span>
                </form>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
