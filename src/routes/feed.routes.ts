import { Elysia } from 'elysia'
import { feedService } from '../services/feed.service'

/**
 * ★ Phase 6E — SEO / Feed routes
 * - GET /feed.xml          → RSS 2.0
 * - GET /sitemap.xml       → Sitemap
 * - GET /news-sitemap.xml  → Google News Sitemap (48 ชม.)
 *
 * Public (no auth) — เป็น content สำหรับ crawler
 */

export const feedRoutes = new Elysia()
  // ---------- GET /feed.xml (RSS 2.0) ----------
  .get(
    '/feed.xml',
    async ({ set }) => {
      const xml = await feedService.generateRss()
      set.headers['content-type'] = 'application/rss+xml; charset=utf-8'
      set.headers['cache-control'] = 'public, max-age=300' // 5 นาที
      return xml
    },
    {
      detail: {
        tags: ['System'],
        summary: 'RSS 2.0 Feed',
        description: 'RSS 2.0 — 20 latest published articles',
      },
    }
  )

  // ---------- GET /sitemap.xml ----------
  .get(
    '/sitemap.xml',
    async ({ set }) => {
      const xml = await feedService.generateSitemap()
      set.headers['content-type'] = 'application/xml; charset=utf-8'
      set.headers['cache-control'] = 'public, max-age=300'
      return xml
    },
    {
      detail: {
        tags: ['System'],
        summary: 'Sitemap',
        description: 'Sitemap — homepage + published articles + categories',
      },
    }
  )

  // ---------- GET /news-sitemap.xml ----------
  .get(
    '/news-sitemap.xml',
    async ({ set }) => {
      const xml = await feedService.generateNewsSitemap()
      set.headers['content-type'] = 'application/xml; charset=utf-8'
      set.headers['cache-control'] = 'public, max-age=300'
      return xml
    },
    {
      detail: {
        tags: ['System'],
        summary: 'Google News Sitemap (48h)',
        description: 'Google News Sitemap — published ใน 48 ชม. หลังสุด',
      },
    }
  )