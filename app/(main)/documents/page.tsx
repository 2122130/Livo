import { FileSignature, FileText, Building2, ClipboardList } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { PageHeader } from '@/components/common/PageHeader'
import { AccessLogger } from '@/components/common/AccessLogger'
import { LoadingLink } from '@/components/common/LoadingLink'
import { SCREEN } from '@/constants/screens'
import { ROLE } from '@/constants/kbn'
import { getMyAccount } from '@/features/auth/get-my-account'
import { getEnabledFeatures } from '@/features/features-flag/api'
import {
  getRoomPickItems, getSalePickItems, getInquiryPickItems, getContractDrafts,
} from '@/features/queries/documents-hub'
import { PickList } from './_PickList'

type DocType = 'contract' | 'room' | 'sale' | 'inquiry'

const DOCS: { type: DocType; label: string; desc: string; icon: LucideIcon; need: 'rental' | 'sale' | null }[] = [
  { type: 'contract', label: '契約書(頭書)', desc: '賃貸借契約書の、毎回書くページ。住居用・店舗用', icon: FileSignature, need: 'rental' },
  { type: 'room', label: '物件概要書(賃貸)', desc: '部屋の情報をまとめた資料', icon: Building2, need: 'rental' },
  { type: 'sale', label: '物件概要書(売買)', desc: '売買物件の情報をまとめた資料', icon: FileText, need: 'sale' },
  { type: 'inquiry', label: '対応報告書', desc: '対応履歴1件の報告書。オーナーへの報告などに', icon: ClipboardList, need: null },
]

// 書類作成の入口: 作る書類を選んで、対象を選ぶ
export default async function DocumentsPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string }>
}) {
  const { type } = await searchParams
  const [account, features] = await Promise.all([getMyAccount(), getEnabledFeatures()])
  const isSystem = account?.role === ROLE.SYSTEM
  const codes = features.map((f) => f.feature_code)
  const has = { rental: isSystem || codes.includes('RENTAL'), sale: isSystem || codes.includes('SALE') }

  const docs = DOCS.filter((d) => d.need === null || has[d.need])
  const active: DocType = (docs.find((d) => d.type === type) ?? docs[0]).type

  const [items, drafts] = await Promise.all([
    active === 'contract' ? getRoomPickItems('contract')
      : active === 'room' ? getRoomPickItems('room')
      : active === 'sale' ? getSalePickItems()
      : getInquiryPickItems(),
    active === 'contract' ? getContractDrafts() : Promise.resolve([]),
  ])

  const current = docs.find((d) => d.type === active)!
  const withFrom = (list: typeof items) =>
    list.map((it) => ({ ...it, href: `${it.href}${it.href.includes('?') ? '&' : '?'}from=${active}` }))

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <AccessLogger screenId={SCREEN.DOCUMENTS} />
      <PageHeader title="書類作成" subtitle="作る書類を選んで、対象を選ぶ" backHref="/" backLabel="メインメニューへ" />

      {/* 1. 書類の種類 */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {docs.map((d) => {
          const Icon = d.icon
          const on = d.type === active
          return (
            <LoadingLink key={d.type} href={`/documents?type=${d.type}`}
              className={`flex items-start gap-3 rounded-xl border p-3 transition ${on ? 'border-emerald-600 bg-emerald-50 ring-1 ring-emerald-600' : 'border-slate-200 bg-white hover:border-slate-300'}`}>
              <div className={`rounded-lg p-2 ${on ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600'}`}>
                <Icon className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="font-bold">{d.label}</div>
                <div className="text-xs text-muted-foreground">{d.desc}</div>
              </div>
            </LoadingLink>
          )
        })}
      </div>

      {/* 書きかけの契約書 */}
      {active === 'contract' && drafts.length > 0 && (
        <section className="space-y-2">
          <h2 className="border-l-4 border-amber-500 pl-2 font-bold">書きかけの契約書</h2>
          <p className="text-xs text-muted-foreground">途中まで書いて保存してあるものです。押すと続きから書けます。</p>
          <PickList items={withFrom(drafts)} placeholder="物件名・部屋番号・借主名で探す" empty="" />
        </section>
      )}

      {/* 2. 対象を選ぶ */}
      <section className="space-y-2">
        <h2 className="border-l-4 border-emerald-600 pl-2 font-bold">
          {active === 'contract' && drafts.length > 0 ? '新しく作る: ' : ''}
          {active === 'inquiry' ? 'どの対応の報告書を作りますか' : active === 'sale' ? 'どの物件の書類を作りますか' : 'どの部屋の書類を作りますか'}
          <span className="ml-2 text-sm font-normal text-muted-foreground">{current.label}</span>
        </h2>
        <PickList
          items={withFrom(items)}
          autoFocus
          placeholder={
            active === 'inquiry' ? '件名・物件名・相談者名・日付で探す'
              : active === 'sale' ? '物件名・所在地・種別で探す'
              : '物件名・部屋番号・入居者名・所在地で探す(スペースで区切ると絞り込み)'
          }
          empty={
            active === 'inquiry' ? '対応履歴がまだありません。メインメニューの「対応履歴」から登録してください。'
              : active === 'sale' ? '売買物件がまだありません。物件一覧の「売買」から登録してください。'
              : '部屋がまだありません。物件一覧から登録するか、「Excelから取り込み」でまとめて入れてください。'
          }
        />
      </section>
    </div>
  )
}
