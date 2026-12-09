import { NextResponse } from 'next/server'
import { getMyAccount } from '@/features/auth/get-my-account'
import { getCustomFields } from '@/features/queries/custom-fields'
import { buildRentalTemplate } from '@/lib/import/rental-template'

// 賃貸の取り込み用Excelのひな形をダウンロードさせる
export async function GET() {
  const account = await getMyAccount()
  if (!account) return NextResponse.json({ error: 'ログインしてください' }, { status: 401 })

  const [roomFields, rentalFields] = await Promise.all([getCustomFields('room'), getCustomFields('rental')])
  const body = await buildRentalTemplate(roomFields, rentalFields)
  return new NextResponse(body as unknown as BodyInit, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="livo_rental_import.xlsx"; filename*=UTF-8''${encodeURIComponent('Livo_賃貸取り込みひな形.xlsx')}`,
      'Cache-Control': 'no-store',
    },
  })
}
