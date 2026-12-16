import type { Context } from 'elysia'

export function getClientIP(ctx: Context): string {
  const headers = ctx.request.headers

  // Cloudflare
  const cf = headers.get('cf-connecting-ip')
  if (cf) return cf.trim()

  // Vercel
  const vercel = headers.get('x-vercel-forwarded-for')
  const vercelIp = vercel?.split(',')[0]?.trim()
  if (vercelIp) return vercelIp

  // Proxy ทั่วไป
  const xff = headers.get('x-forwarded-for')
  const xffIp = xff?.split(',')[0]?.trim()
  if (xffIp) return xffIp

  const real = headers.get('x-real-ip')
  if (real) return real.trim()

  // Bun native fallback
  const server = (ctx as any).server
  if (server?.requestIP) {
    return server.requestIP(ctx.request)?.address ?? 'unknown'
  }

  return 'unknown'
}