import { AppError } from '../plugins/error-handler'
import type { CreateCategoryBody, UpdateCategoryBody } from '../schemas/category.schema'
import { categoryRepository } from '../repositories/category.repository'
import { uniqueSlug } from '../utils/slugify'

export class CategoryError extends AppError {
  constructor(
    code:
      | 'CATEGORY_NOT_FOUND'
      | 'CATEGORY_SLUG_TAKEN'
      | 'CATEGORY_HAS_CHILDREN'
      | 'CATEGORY_HAS_ARTICLES'
      | 'INVALID_PARENT'
      | 'CYCLE_DETECTED',
    message: string
  ) {
    const statusMap = {
      CATEGORY_NOT_FOUND: 404,
      CATEGORY_SLUG_TAKEN: 409,
      CATEGORY_HAS_CHILDREN: 409,
      CATEGORY_HAS_ARTICLES: 409,
      INVALID_PARENT: 400,
      CYCLE_DETECTED: 400,
    } as const
    super(code, statusMap[code], message)
  }
}

export const categoryService = {
  async listAll() {
    return categoryRepository.listAll()
  },

  async create(input: CreateCategoryBody) {
    const name = input.name.trim()

    // parent ต้องมีจริง (ถ้าส่งมา)
    if (input.parentId) {
      const parent = await categoryRepository.findById(input.parentId)
      if (!parent) {
        throw new CategoryError('INVALID_PARENT', 'Parent category not found')
      }
    }

    // slug: ใช้ที่ส่งมา หรือ auto + unique
    let slug: string
    if (input.slug) {
      if (await categoryRepository.slugExists(input.slug)) {
        throw new CategoryError('CATEGORY_SLUG_TAKEN', 'Category slug already exists')
      }
      slug = input.slug
    } else {
      slug = await uniqueSlug(name, categoryRepository.slugExists)
    }

    return categoryRepository.create({
      name,
      slug,
      description: input.description,
      parentId: input.parentId,
      sortOrder: input.sortOrder,
    })
  },

  async update(id: string, input: UpdateCategoryBody) {
    const category = await categoryRepository.findById(id)
    if (!category) {
      throw new CategoryError('CATEGORY_NOT_FOUND', 'Category not found')
    }

    // ถ้าเปลี่ยน parent → validate + กัน cycle
    if (input.parentId !== undefined && input.parentId !== null) {
      if (input.parentId === id) {
        throw new CategoryError('CYCLE_DETECTED', 'Category cannot be its own parent')
      }
      const newParent = await categoryRepository.findById(input.parentId)
      if (!newParent) {
        throw new CategoryError('INVALID_PARENT', 'Parent category not found')
      }
      // candidate (id) ต้องไม่เป็น descendant ของ newParent
      const isDesc = await categoryRepository.isDescendantOf(newParent.id, id)
      if (isDesc) {
        throw new CategoryError('CYCLE_DETECTED', 'Changing parent would create a cycle')
      }
    }

    return categoryRepository.update(id, input)
  },

  async delete(id: string) {
    const category = await categoryRepository.findById(id)
    if (!category) {
      throw new CategoryError('CATEGORY_NOT_FOUND', 'Category not found')
    }

    if (await categoryRepository.hasChildren(id)) {
      throw new CategoryError(
        'CATEGORY_HAS_CHILDREN',
        'Cannot delete category with subcategories'
      )
    }

    if (await categoryRepository.hasArticles(id)) {
      throw new CategoryError(
        'CATEGORY_HAS_ARTICLES',
        'Cannot delete category with articles'
      )
    }

    await categoryRepository.delete(id)
    return { deleted: true }
  },
}