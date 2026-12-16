import { and, desc, eq, ilike, sql } from 'drizzle-orm'
import { db } from '../db'
import { media, users } from '../db/schema'

export type MediaRow = {
  id: string
  fileId: string
  url: string
  thumbnailUrl: string | null
  fileName: string
  fileType: string | null
  fileSize: number | null
  width: number | null
  height: number | null
  altText: string | null
  caption: string | null
  credit: string | null
  uploadedBy: string | null
  uploaderName: string | null
  createdAt: Date
}

export const mediaRepository = {
  async findById(id: string) {
    const [row] = await db.select().from(media).where(eq(media.id, id)).limit(1)
    return row ?? null
  },

  async findByFileId(fileId: string) {
    const [row] = await db.select().from(media).where(eq(media.fileId, fileId)).limit(1)
    return row ?? null
  },

  async list(params: {
    limit: number
    offset: number
    q?: string
    type?: string
    from?: Date
    to?: Date
    uploadedBy?: string
  }): Promise<MediaRow[]> {
    const conditions: any[] = []
    if (params.q) {
      const like = `%${params.q}%`
      conditions.push(ilike(media.fileName, like))
    }
    if (params.type) conditions.push(eq(media.fileType, params.type))
    if (params.uploadedBy) conditions.push(eq(media.uploadedBy, params.uploadedBy))
    if (params.from) conditions.push(sql`${media.createdAt} >= ${params.from}`)
    if (params.to) conditions.push(sql`${media.createdAt} <= ${params.to}`)

    const where = conditions.length > 0 ? and(...conditions) : undefined

    return db
      .select({
        id: media.id,
        fileId: media.fileId,
        url: media.url,
        thumbnailUrl: media.thumbnailUrl,
        fileName: media.fileName,
        fileType: media.fileType,
        fileSize: media.fileSize,
        width: media.width,
        height: media.height,
        altText: media.altText,
        caption: media.caption,
        credit: media.credit,
        uploadedBy: media.uploadedBy,
        uploaderName: users.name,
        createdAt: media.createdAt,
      })
      .from(media)
      .leftJoin(users, eq(media.uploadedBy, users.id))
      .where(where)
      .orderBy(desc(media.createdAt))
      .limit(params.limit)
      .offset(params.offset)
  },

  async count(params: {
    q?: string
    type?: string
    from?: Date
    to?: Date
    uploadedBy?: string
  }): Promise<number> {
    const conditions: any[] = []
    if (params.q) {
      const like = `%${params.q}%`
      conditions.push(ilike(media.fileName, like))
    }
    if (params.type) conditions.push(eq(media.fileType, params.type))
    if (params.uploadedBy) conditions.push(eq(media.uploadedBy, params.uploadedBy))
    if (params.from) conditions.push(sql`${media.createdAt} >= ${params.from}`)
    if (params.to) conditions.push(sql`${media.createdAt} <= ${params.to}`)

    const where = conditions.length > 0 ? and(...conditions) : undefined

    const [row] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(media)
      .where(where)
    return row?.count ?? 0
  },

  async create(data: {
    fileId: string
    url: string
    thumbnailUrl?: string
    fileName: string
    fileType?: string
    fileSize?: number
    width?: number
    height?: number
    altText?: string
    caption?: string
    credit?: string
    uploadedBy?: string
  }) {
    const [row] = await db
      .insert(media)
      .values({
        fileId: data.fileId,
        url: data.url,
        thumbnailUrl: data.thumbnailUrl,
        fileName: data.fileName,
        fileType: data.fileType,
        fileSize: data.fileSize,
        width: data.width,
        height: data.height,
        altText: data.altText,
        caption: data.caption,
        credit: data.credit,
        uploadedBy: data.uploadedBy,
      })
      .returning()
    if (!row) throw new Error('Failed to create media')
    return row
  },

  async update(
    id: string,
    data: {
      altText?: string
      caption?: string
      credit?: string
    }
  ) {
    const [row] = await db
      .update(media)
      .set(data)
      .where(eq(media.id, id))
      .returning()
    return row ?? null
  },

  async delete(id: string) {
    await db.delete(media).where(eq(media.id, id))
  },
}