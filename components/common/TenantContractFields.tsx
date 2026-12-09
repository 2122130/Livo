'use client'

import { useRef } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { contractEndFromStart, isIsoDate } from '@/lib/contract-period'

// 入居者の連絡先と契約満了日の入力欄(入居登録・入居情報の修正で共通)
export function TenantContractFields({
  tel,
  email,
  contractEnd,
}: {
  tel?: string | null
  email?: string | null
  contractEnd?: string | null
}) {
  const wrap = useRef<HTMLDivElement>(null)

  // 「2年契約」などを押すと、同じフォームの入居日から満了日を計算して入れる
  const fillEnd = (years: number) => {
    const form = wrap.current?.closest('form')
    const start = (form?.elements.namedItem('move_in_date') as HTMLInputElement | null)?.value
    const end = form?.elements.namedItem('contract_end_date') as HTMLInputElement | null
    if (!end) return
    if (!isIsoDate(start)) {
      alert('先に入居日を入れてください')
      return
    }
    end.value = contractEndFromStart(start, years)
  }

  return (
    <div ref={wrap} className="space-y-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="tenant_tel">電話番号</Label>
          <Input id="tenant_tel" name="tenant_tel" type="tel" inputMode="tel" defaultValue={tel ?? ''} placeholder="090-1234-5678" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="tenant_email">メール</Label>
          <Input id="tenant_email" name="tenant_email" type="email" defaultValue={email ?? ''} />
        </div>
      </div>
      <div className="space-y-1">
        <Label htmlFor="contract_end_date">契約満了日</Label>
        <div className="flex flex-wrap items-center gap-2">
          <Input id="contract_end_date" name="contract_end_date" type="date" defaultValue={contractEnd ?? ''} className="w-44" />
          <button type="button" onClick={() => fillEnd(1)} className="rounded-md border px-2 py-1 text-xs hover:bg-slate-50">1年契約</button>
          <button type="button" onClick={() => fillEnd(2)} className="rounded-md border px-2 py-1 text-xs hover:bg-slate-50">2年契約</button>
        </div>
        <p className="text-xs text-muted-foreground">
          入れておくと、満了の90日前から「契約更新が近い部屋」に出ます。ボタンで入居日から計算できます
        </p>
      </div>
    </div>
  )
}
