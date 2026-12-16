import { Elysia } from 'elysia'
import { cors } from '@elysiajs/cors'
import { sql } from 'drizzle-orm'
import { db } from './db'
import { errorHandler } from './plugins/error-handler'
import { requestId } from './plugins/request-id'
import { authPlugin } from './plugins/auth'
import { swaggerPlugin } from './plugins/swagger'
import { apiRateLimit } from './plugins/rate-limit'
import { authRoutes } from './routes/auth.routes'
import { articleRoutes } from './routes/article.routes'
import {
  articleCommentRoutes,
  commentRoutes,
  adminCommentRoutes,
} from './routes/comment.routes'
import { tagRoutes, articleTagRoutes } from './routes/tag.routes'
import { categoryRoutes } from './routes/category.routes'
import { mediaRoutes } from './routes/media.routes'
import { adminRoutes } from './routes/admin.routes'
import { analyticsRoutes } from './routes/analytics.routes'
import { userRoutes } from './routes/user.routes'
import { feedRoutes } from './routes/feed.routes'   // ★ Phase 6E — เพิ่ม
const isProd = process.env.NODE_ENV === 'production'

export const app = new Elysia()
  .use(errorHandler)
  .use(requestId)
  .use(cors({
    origin: isProd ? ['https://yourdomain.com'] : true,
    credentials: true,
  }))
  .use(swaggerPlugin)
  .use(authPlugin)
  .use(apiRateLimit)

  .get('/health', async ({ status }) => {
    try {
      await db.execute(sql`SELECT 1`)
      return {
        status: 'ok',
        version: '1.0.0',
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        memory: {
          rss: Math.round(process.memoryUsage().rss / 1024 / 1024),
          heapUsed: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
        },
        services: { database: 'up' },
      }
    } catch (err) {
      return status(503, {
        status: 'degraded',
        timestamp: new Date().toISOString(),
        services: { database: 'down' },
        error: err instanceof Error ? err.message : 'unknown',
      })
    }
  })

  .use(authRoutes)
  .use(userRoutes)
  .use(articleRoutes)
  .use(articleCommentRoutes)
  .use(commentRoutes)
  .use(adminCommentRoutes)
  .use(tagRoutes)
  .use(articleTagRoutes)
  .use(categoryRoutes)
  .use(mediaRoutes)
  .use(adminRoutes)
  .use(analyticsRoutes)
  .use(feedRoutes)   
if (import.meta.main) {
  const port = Number(process.env.PORT) || 3000
  app.listen(port)
  console.log(`🦊 Elysia running at http://localhost:${port}`)
  console.log(`📚 Swagger docs: http://localhost:${port}/swagger`)
}