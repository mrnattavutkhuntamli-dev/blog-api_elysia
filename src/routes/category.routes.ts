import { Elysia, t } from 'elysia'
import { authPlugin } from '../plugins/auth'
import { requireRole } from '../plugins/require-role'
import {
  createCategoryBodySchema,
  updateCategoryBodySchema,
} from '../schemas/category.schema'
import { categoryService } from '../services/category.service'

const idParamSchema = t.Object({
  id: t.String({ format: 'uuid' }),
})

export const categoryRoutes = new Elysia({ prefix: '/categories' })
  .use(authPlugin)
  // GET /categories — public
  .get('/', async () => ({ categories: await categoryService.listAll() }))
  // Admin only: POST, PATCH, DELETE
  .group('', (app) =>
    app
      .use(requireRole('admin'))
      .post(
        '/',
        async ({ body, status }) => {
          const category = await categoryService.create(body)
          return status(201, { category })
        },
        { body: createCategoryBodySchema }
      )
      .patch(
        '/:id',
        async ({ params, body }) => {
          const category = await categoryService.update(params.id, body)
          return { category }
        },
        { params: idParamSchema, body: updateCategoryBodySchema }
      )
      .delete(
        '/:id',
        async ({ params }) => {
          return categoryService.delete(params.id)
        },
        { params: idParamSchema }
      )
  )