'use client'

import { useMemo, useState } from 'react'
import { ChevronRight, Search } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { LoadingLink } from '@/components/common/LoadingLink'
import type { PickItem } from '@/features/queries/documents-hub'

const TONE: Record<NonNullable<PickItem['badgeTone']>, string> = {
  green: 'bg-emerald-100 text-emerald-800',
  amber: 'bg-amber-100 text-amber-800',
  slate: 'bg-slate-100 text-slate-600',
  rose: 'bg-rose-100 text-rose-700',
}

// 検索できる一覧。押すとその書類の画面が開く
export function PickList({
  items,
  placeholder,
  empty,
  autoFocus = false,
}: {
  items: PickItem[]
  placeholder: string
  empty: string
  autoFocus?: boolean
}) {
  const [q, setQ] = useState('')
  const shown = useMemo(() => {
    const words = q.normalize('NFKC').trim().toLowerCase().split(/\s+/).filter(Boolean)
    if (words.length === 0) return items
    return items.filter((it) => {
      const s = it.search.normalize('NFKC').toLowerCase()
      return words.every((w) => s.includes(w))
    })
  }, [q, items])

  if (items.length === 0) {
    return <p className="rounded-md border border-dashed bg-white p-6 text-center text-sm text-muted-foreground">{empty}</p>
  }

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} className="bg-white pl-9" autoFocus={autoFocus} />
      </div>
      <p className="text-xs text-muted-foreground">{shown.length}件{q ? `(全${items.length}件中)` : ''}</p>
      <ul className="divide-y overflow-hidden rounded-md border bg-white">
        {shown.slice(0, 300).map((it) => (
          <li key={it.id}>
            <LoadingLink href={it.href} className="flex items-center gap-3 px-3 py-2.5 hover:bg-slate-50">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate font-medium">{it.title}</span>
                  {it.badge && (
                    <span className={`shrink-0 rounded px-1.5 py-0.5 text-xs ${TONE[it.badgeTone ?? 'slate']}`}>{it.badge}</span>
                  )}
                </div>
                {it.sub && <div className="truncate text-xs text-muted-foreground">{it.sub}</div>}
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
            </LoadingLink>
          </li>
        ))}
      </ul>
      {shown.length > 300 && (
        <p className="text-xs text-muted-foreground">多いので先頭の300件だけ出しています。検索で絞り込んでください。</p>
      )}
      {shown.length === 0 && (
        <p className="rounded-md border border-dashed bg-white p-4 text-center text-sm text-muted-foreground">「{q}」に当てはまるものがありません</p>
      )}
    </div>
  )
}
