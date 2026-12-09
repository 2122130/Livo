// データベース(Supabase)とのやりとりの時間を測る。
// 遅かったもの(0.2秒以上)だけをVercelのログに残す。速いものは何も出さない。
const SLOW_MS = 200

export function timedFetch(where: string): typeof fetch {
  return async (input, init) => {
    const start = Date.now()
    const res = await fetch(input, init)
    const ms = Date.now() - start
    if (ms >= SLOW_MS) {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
      let path = url
      try { const u = new URL(url); path = u.pathname + (u.search ? `?${decodeURIComponent(u.search).slice(0, 120)}` : '') } catch {}
      console.log(`[slow-db] ${ms}ms ${where} ${init?.method ?? 'GET'} ${path}`)
    }
    return res
  }
}
