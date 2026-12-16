import { AppError } from '../plugins/error-handler'
import { imagekit } from '../plugins/imagekit'
import { mediaRepository } from '../repositories/media.repository'

export class MediaError extends AppError {
  constructor(
    code: 'MEDIA_NOT_FOUND' | 'UPLOAD_FAILED' | 'FILE_DELETE_FAILED' | 'FORBIDDEN',
    message: string
  ) {
    const statusMap = {
      MEDIA_NOT_FOUND: 404,
      UPLOAD_FAILED: 500,
      FILE_DELETE_FAILED: 500,
      FORBIDDEN: 403,
    } as const
    super(code, statusMap[code], message)
  }
}

export const mediaService = {
  async list(params: {
    page?: number
    limit?: number
    q?: string
    type?: string
    from?: Date
    to?: Date
    uploadedBy?: string
  }) {
    const page = Math.max(1, params.page ?? 1)
    const limit = Math.min(100, Math.max(1, params.limit ?? 20))
    const offset = (page - 1) * limit

    const [items, total] = await Promise.all([
      mediaRepository.list({ ...params, limit, offset }),
      mediaRepository.count(params),
    ])

    return {
      data: items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    }
  },

  /** ★ register media (เรียกจาก webhook ImageKit หลัง upload สำเร็จ) */
  async registerFromImageKit(data: {
    fileId: string
    url: string
    thumbnailUrl?: string
    fileName: string
    fileType?: string
    fileSize?: number
    width?: number
    height?: number
    uploadedBy?: string
  }) {
    const existing = await mediaRepository.findByFileId(data.fileId)
    if (existing) return existing
    return mediaRepository.create(data)
  },

  /** ★ ลบ media (ลบใน ImageKit + DB) */
  async delete(id: string, userId: string, userRole: string) {
    const media = await mediaRepository.findById(id)
    if (!media) {
      throw new MediaError('MEDIA_NOT_FOUND', 'Media not found')
    }

    // ตรวจ ownership: uploader หรือ admin เท่านั้น
    if (media.uploadedBy !== userId && userRole !== 'admin') {
      throw new MediaError('FORBIDDEN', 'You can only delete your own media')
    }

    // ลบใน ImageKit (ถ้า fail → ยังลบใน DB)
    try {
      await imagekit.deleteFile(media.fileId)
    } catch (err) {
      console.error('[mediaService.delete] ImageKit delete failed:', err)
      // ยังคงลบใน DB — เพราะ media อาจถูกลบไปแล้วที่ ImageKit
    }

    await mediaRepository.delete(id)
    return { deleted: true }
  },
}