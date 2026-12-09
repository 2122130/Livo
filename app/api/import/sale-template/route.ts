import { NextResponse } from 'next/server'
import { getMyAccount } from '@/features/auth/get-my-account'
import { getCustomFields } from '@/features/queries/custom-fields'
import { buildSaleTemplate } from '@/lib/import/sale-template'

// 売買の取り込み用Excelのひな形をダウンロードさせる
export async function GET() {
  const account = await getMyAccount()
  if (!account) return NextResponse.json({ error: 'ログインしてください' }, { status: 401 })

  const body = await buildSaleTemplate(await getCustomFields('sale'))
  return new NextResponse(body as unknown as BodyInit, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="livo_sale_import.xlsx"; filename*=UTF-8''${encodeURIComponent('Livo_売買取り込みひな形.xlsx')}`,
      'Cache-Control': 'no-store',
    },
  })
}
