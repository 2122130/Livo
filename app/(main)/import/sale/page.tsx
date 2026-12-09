import { PageHeader } from '@/components/common/PageHeader'
import { SaleImportClient } from './_SaleImportClient'

// 売買物件を、Excelからまとめて登録する
export default function SaleImportPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <PageHeader
        title="Excelから取り込み(売買)"
        subtitle="紙の台帳をExcelに書き写して、まとめて登録します"
        backHref="/bukken?tab=sale"
        backLabel="物件一覧へ"
      />
      <SaleImportClient />
    </div>
  )
}
