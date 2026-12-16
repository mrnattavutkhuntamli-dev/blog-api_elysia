import { Elysia } from 'elysia'
import { cors } from '@elysiajs/cors'
import { sql } from 'drizzle-orm'
import { db } from './db'
import { errorHandler } from './plugins/error-handler'
import { authRoutes } from './routes/auth.routes'
import { articleRoutes } from './routes/article.routes'
import {
  articleCommentRoutes,
  commentRoutes,
  adminCommentRoutes,
} from './routes/comment.routes'
import { tagRoutes, articleTagRoutes } from './routes/tag.routes'
import { categoryRoutes } from './routes/category.routes'

export const app = new Elysia()
  .use(errorHandler)   // ← ต้องมาก่อนทุกอย่าง
  .use(cors())
  .get('/health', async ({ status }) => {
    try {
      await db.execute(sql`SELECT 1`)
      return {
        status: 'ok',
        timestamp: new Date().toISOString(),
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
  .use(articleRoutes)
  .use(articleCommentRoutes)
  .use(commentRoutes)
  .use(adminCommentRoutes)
  .use(tagRoutes)
  .use(articleTagRoutes)
  .use(categoryRoutes)
if (import.meta.main) {
  const port = Number(process.env.PORT) || 3000
  app.listen(port)
  console.log(`🦊 Elysia running at http://localhost:${port}`)
}