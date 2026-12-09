'use client'

import { useActionState, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  previewSaleImport, runSaleImport, type SalePreview, type SaleImportResult,
} from '@/features/actions/lv951_sale_import'

export function SaleImportClient() {
  const router = useRouter()
  const fileRef = useRef<HTMLInputElement>(null)
  const [preview, previewAction, previewing] = useActionState<SalePreview | null, FormData>(previewSaleImport, null)
  const [result, setResult] = useState<SaleImportResult | null>(null)
  const [running, startRun] = useTransition()
  const [fileName, setFileName] = useState<string | null>(null)

  const run = () => {
    const file = fileRef.current?.files?.[0]
    if (!file) return
    const fd = new FormData()
    fd.append('file', file)
    startRun(async () => {
      const res = await runSaleImport(fd)
      setResult(res)
      if (res.ok) router.refresh()
    })
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader><CardTitle className="text-base">1. ひな形をダウンロードして書く</CardTitle></CardHeader>
        <CardContent className="space-y-3 text-sm">
          <p>1行＝1物件で書くExcelです。「記入例」と「書き方」のシートも入っています。</p>
          <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
            <li>種別と管理区分は必須。物件名と所在地は、どちらか片方があれば登録できる</li>
            <li>間取り・面積・利回り・現況は、種別ごとに入る項目が決まっている(関係ない列に書いた値は取り込まずに知らせます)</li>
            <li>設定の「項目の追加」で売買物件に足した項目も、列として入っています</li>
            <li>すでにLivoにある物件(物件名と所在地が同じ)は、自動で飛ばします。上書きはしません</li>
          </ul>
          <Button asChild variant="outline">
            <a href="/api/import/sale-template" download>
              <Download className="mr-2 h-4 w-4" />ひな形をダウンロード
            </a>
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">2. 書いたファイルを選んで、中身を確認する</CardTitle></CardHeader>
        <CardContent>
          <form action={previewAction} className="flex flex-wrap items-center gap-3" onSubmit={() => setResult(null)}>
            <input ref={fileRef} type="file" name="file" required
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={(e) => { setFileName(e.target.files?.[0]?.name ?? null); setResult(null) }}
              className="text-sm file:mr-3 file:rounded-md file:border file:bg-white file:px-3 file:py-1.5 file:text-sm" />
            <Button type="submit" disabled={previewing || !fileName}>
              {previewing ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />確認中...</> : <><FileSpreadsheet className="mr-2 h-4 w-4" />中身を確認する</>}
            </Button>
          </form>
          <p className="mt-2 text-xs text-muted-foreground">この時点ではまだ登録されません。</p>
        </CardContent>
      </Card>

      {preview && !previewing && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">確認結果{preview.fileName ? `(${preview.fileName})` : ''}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {preview.errors.length > 0 && (
              <div className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
                <p className="mb-2 flex items-center gap-1 font-medium">
                  <AlertTriangle className="h-4 w-4" />
                  直してほしい所が{preview.errors.length}件あります。Excelを直して、もう一度選んでください(この状態では登録できません)。
                </p>
                <ul className="max-h-64 space-y-0.5 overflow-auto pl-1">
                  {preview.errors.map((e, i) => <li key={i}>{e.line > 0 ? <b>{e.line}行目: </b> : null}{e.message}</li>)}
                </ul>
              </div>
            )}
            {preview.warnings.length > 0 && (
              <ul className="space-y-0.5 rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
                {preview.warnings.map((w, i) => <li key={i}>・{w}</li>)}
              </ul>
            )}
            {preview.summary && (
              <div className="flex flex-wrap gap-2 text-sm">
                <Badge variant="outline">新しく登録 {preview.summary.add}件</Badge>
                {preview.summary.skip > 0 && <Badge variant="secondary">すでにあるので飛ばす {preview.summary.skip}件</Badge>}
              </div>
            )}
            {preview.rows.length > 0 && (
              <div className="max-h-[28rem] overflow-auto rounded-md border bg-white">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-slate-50 text-left text-xs text-muted-foreground">
                    <tr>
                      <th className="px-2 py-1.5">行</th>
                      <th className="px-2 py-1.5">物件名</th>
                      <th className="px-2 py-1.5">種別</th>
                      <th className="px-2 py-1.5 text-right">価格</th>
                      <th className="px-2 py-1.5">所在地</th>
                      <th className="px-2 py-1.5">扱い</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.rows.map((r) => (
                      <tr key={r.line} className={`border-t ${r.result === 'skip' ? 'text-muted-foreground' : ''}`}>
                        <td className="px-2 py-1 text-xs text-muted-foreground">{r.line}</td>
                        <td className="px-2 py-1">{r.name}</td>
                        <td className="px-2 py-1">{r.category}</td>
                        <td className="px-2 py-1 text-right">{r.price != null ? r.price.toLocaleString() : ''}</td>
                        <td className="px-2 py-1">{r.address ?? ''}</td>
                        <td className="px-2 py-1">
                          <span className={`rounded px-1.5 py-0.5 text-xs ${r.result === 'new' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-500'}`}>
                            {r.result === 'new' ? '新しく登録' : 'すでにある(飛ばす)'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {preview && !previewing && preview.ok && !result?.ok && (
        <Card className="border-emerald-300">
          <CardHeader><CardTitle className="text-base">3. 登録する</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm">上の内容で、売買物件{preview.summary!.add}件を登録します。</p>
            <Button onClick={run} disabled={running}>
              {running ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />登録中...(閉じないでください)</> : 'この内容で登録する'}
            </Button>
          </CardContent>
        </Card>
      )}

      {result && (
        <div className={`flex items-start gap-2 rounded-md border p-4 text-sm ${result.ok ? 'border-green-600/40 bg-green-50 text-green-800' : 'border-destructive/40 bg-destructive/10 text-destructive'}`}>
          {result.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />}
          <div className="space-y-2">
            <p>{result.message}</p>
            {result.ok && <Button asChild size="sm" variant="outline"><a href="/bukken?tab=sale">物件一覧で確かめる</a></Button>}
          </div>
        </div>
      )}
    </div>
  )
}
