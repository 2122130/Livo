import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { timedFetch } from './timed-fetch'

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      global: { fetch: timedFetch('middleware') },
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          )
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  // ログインの印(クッキー)があるかだけを見て、期限切れなら更新する。
  // getUser()は毎回認証サーバーに問い合わせて1回0.3秒ほどかかり、画面の先読みのたびに走って遅くなるため使わない。
  // ここは「未ログインの人をログイン画面へ回す」ためだけ。本当の本人確認は、
  // 画面側(getMyAccount → getUser)とデータベースの行ごとの制限(RLS)で毎回行っている。
  const {
    data: { session },
  } = await supabase.auth.getSession()

  // 未ログインで、かつログイン画面以外にアクセスしようとしたらloginへ
  if (
    !session &&
    !request.nextUrl.pathname.startsWith('/login')
  ) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    return NextResponse.redirect(url)
  }

  return supabaseResponse
}