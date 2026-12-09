'use client'

import { useActionState, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  previewRentalImport, runRentalImport, type ImportPreview, type ImportResult, type PreviewRow,
} from '@/features/actions/lv950_rental_import'

const RESULT_LABEL: Record<PreviewRow['result'], { text: string; cls: string }> = {
  'new-bukken': { text: '新しい物件', cls: 'bg-emerald-100 text-emerald-800' },
  'new-room': { text: '既存物件に追加', cls: 'bg-sky-100 text-sky-800' },
  'skip-room': { text: 'すでにある(飛ばす)', cls: 'bg-slate-100 text-slate-500' },
}

export function ImportClient() {
  const router = useRouter()
  const fileRef = useRef<HTMLInputElement>(null)
  const [preview, previewAction, previewing] = useActionState<ImportPreview | null, FormData>(previewRentalImport, null)
  const [result, setResult] = useState<ImportResult | null>(null)
  const [running, startRun] = useTransition()
  const [fileName, setFileName] = useState<string | null>(null)

  const run = () => {
    const file = fileRef.current?.files?.[0]
    if (!file) return
    const fd = new FormData()
    fd.append('file', file)
    startRun(async () => {
      const res = await runRentalImport(fd)
      setResult(res)
      if (res.ok) router.refresh()
    })
  }

  return (
    <div className="space-y-4">
      {/* 1. ひな形 */}
      <Card>
        <CardHeader><CardTitle className="text-base">1. ひな形をダウンロードして書く</CardTitle></CardHeader>
        <CardContent className="space-y-3 text-sm">
          <p>1行＝1部屋で書くExcelです。「記入例」と「書き方」のシートも入っています。</p>
          <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
            <li>同じ建物の部屋は、物件名を同じにして行を分けて書く</li>
            <li>空いている部屋は、入居者名と入居日を空欄にする</li>
            <li>設定の「項目の追加」で足した項目も、列として入っています</li>
            <li>すでにLivoにある部屋(物件名＋部屋番号が同じ)は、自動で飛ばします。上書きはしません</li>
          </ul>
          <Button asChild variant="outline">
            <a href="/api/import/rental-template" download>
              <Download className="mr-2 h-4 w-4" />ひな形をダウンロード
            </a>
          </Button>
        </CardContent>
      </Card>

      {/* 2. 確認 */}
      <Card>
        <CardHeader><CardTitle className="text-base">2. 書いたファイルを選んで、中身を確認する</CardTitle></CardHeader>
        <CardContent>
          <form action={previewAction} className="flex flex-wrap items-center gap-3"
            onSubmit={() => setResult(null)}>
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

      {preview && !previewing && <PreviewView preview={preview} />}

      {/* 3. 登録 */}
      {preview && !previewing && preview.ok && !result?.ok && (
        <Card className="border-emerald-300">
          <CardHeader><CardTitle className="text-base">3. 登録する</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm">
              上の内容で、物件{preview.summary!.newBukken}件・部屋{preview.summary!.newRoom}件・入居{preview.summary!.newTenancy}件を登録します。
            </p>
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
            {result.ok && (
              <Button asChild size="sm" variant="outline"><a href="/bukken?tab=rental">物件一覧で確かめる</a></Button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function PreviewView({ preview }: { preview: ImportPreview }) {
  const { errors, warnings, rows, summary } = preview
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">確認結果{preview.fileName ? `(${preview.fileName})` : ''}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {errors.length > 0 && (
          <div className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
            <p className="mb-2 flex items-center gap-1 font-medium">
              <AlertTriangle className="h-4 w-4" />
              直してほしい所が{errors.length}件あります。Excelを直して、もう一度選んでください(この状態では登録できません)。
            </p>
            <ul className="max-h-64 space-y-0.5 overflow-auto pl-1">
              {errors.map((e, i) => (
                <li key={i}>{e.line > 0 ? <b>{e.line}行目: </b> : null}{e.message}</li>
              ))}
            </ul>
          </div>
        )}

        {warnings.length > 0 && (
          <ul className="space-y-0.5 rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
            {warnings.map((w, i) => <li key={i}>・{w}</li>)}
          </ul>
        )}

        {summary && (
          <div className="flex flex-wrap gap-2 text-sm">
            <Badge variant="outline">新しい物件 {summary.newBukken}件</Badge>
            <Badge variant="outline">新しい部屋 {summary.newRoom}件</Badge>
            <Badge variant="outline">入居中として登録 {summary.newTenancy}件</Badge>
            {summary.skipRoom > 0 && <Badge variant="secondary">すでにあるので飛ばす {summary.skipRoom}件</Badge>}
          </div>
        )}

        {rows.length > 0 && (
          <div className="max-h-[28rem] overflow-auto rounded-md border bg-white">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-slate-50 text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-2 py-1.5">行</th>
                  <th className="px-2 py-1.5">物件名</th>
                  <th className="px-2 py-1.5">部屋</th>
                  <th className="px-2 py-1.5">間取り</th>
                  <th className="px-2 py-1.5 text-right">賃料</th>
                  <th className="px-2 py-1.5">入居者</th>
                  <th className="px-2 py-1.5">入居日</th>
                  <th className="px-2 py-1.5">扱い</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.line} className={`border-t ${r.result === 'skip-room' ? 'text-muted-foreground' : ''}`}>
                    <td className="px-2 py-1 text-xs text-muted-foreground">{r.line}</td>
                    <td className="px-2 py-1">{r.bukken_name}</td>
                    <td className="px-2 py-1">{r.room_number}</td>
                    <td className="px-2 py-1">{r.layout ?? ''}</td>
                    <td className="px-2 py-1 text-right">{r.rent != null ? r.rent.toLocaleString() : ''}</td>
                    <td className="px-2 py-1">{r.tenant_name ?? <span className="text-xs text-muted-foreground">空室</span>}</td>
                    <td className="px-2 py-1">{r.move_in_date ?? ''}</td>
                    <td className="px-2 py-1">
                      <span className={`rounded px-1.5 py-0.5 text-xs ${RESULT_LABEL[r.result].cls}`}>{RESULT_LABEL[r.result].text}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
