import { PageHeader } from '@/components/common/PageHeader'
import { ImportClient } from './_ImportClient'

// 賃貸物件・部屋・入居者を、Excelからまとめて登録する
export default function RentalImportPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <PageHeader
        title="Excelから取り込み(賃貸)"
        subtitle="紙の台帳をExcelに書き写して、まとめて登録します"
        backHref="/bukken?tab=rental"
        backLabel="物件一覧へ"
      />
      <ImportClient />
    </div>
  )
}
