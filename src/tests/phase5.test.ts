import { describe, it, expect } from 'bun:test'
import { app } from '../../src/index'

async function req(path: string, init: RequestInit = {}) {
  return app.handle(new Request(`http://localhost${path}`, init))
}

describe('Phase 5 — Production Polish', () => {
  it('GET /health → 200 + version + uptime', async () => {
    const res = await req('/health')
    expect(res.status).toBe(200)
    const data = (await res.json()) as {
      status: string
      version: string
      uptime: number
    }
    expect(data.status).toBe('ok')
    expect(data.version).toBe('1.0.0')
    expect(data.uptime).toBeGreaterThan(0)
  })

  it('response has x-request-id header', async () => {
    const res = await req('/health')
    expect(res.headers.get('x-request-id')).toBeTruthy()
  })

  it('x-request-id echoes client value', async () => {
    const res = await req('/health', {
      headers: { 'x-request-id': 'my-custom-id-123' },
    })
    expect(res.headers.get('x-request-id')).toBe('my-custom-id-123')
  })

  it('response has rate limit headers', async () => {
    const res = await req('/health')
    expect(res.headers.get('x-ratelimit-limit')).toBeTruthy()
    expect(res.headers.get('x-ratelimit-remaining')).toBeTruthy()
    expect(res.headers.get('x-ratelimit-reset')).toBeTruthy()
  })

  it('GET /swagger → 200 (HTML)', async () => {
    const res = await req('/swagger')
    expect(res.status).toBe(200)
    const text = await res.text()
    expect(text.toLowerCase()).toContain('swagger')
  })

  it('GET /swagger/json → OpenAPI schema (with new tags)', async () => {
    const res = await req('/swagger/json')
    expect(res.status).toBe(200)
    const data = (await res.json()) as {
      openapi: string
      info: { title: string }
      tags: Array<{ name: string }>
      paths: Record<string, unknown>
    }
    expect(data.openapi).toBeTruthy()
    expect(data.info.title).toBe('Blog API')
    // ตรวจว่ามี tag Media + Articles
    const tagNames = data.tags.map((t) => t.name)
    expect(tagNames).toContain('Articles')
    expect(tagNames).toContain('Media')
    // ตรวจว่ามี path /articles/featured ใน docs
    expect(Object.keys(data.paths)).toContain('/articles/featured')
  })
})