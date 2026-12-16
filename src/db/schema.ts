import {
  pgTable,
  uuid,
  text,
  timestamp,
  boolean,
  integer,
  pgEnum,
  uniqueIndex,
  index,
  jsonb,
} from 'drizzle-orm/pg-core'
import { sql, relations } from 'drizzle-orm'

export const roleEnum = pgEnum('role', ['reader', 'author', 'admin'])
export const statusEnum = pgEnum('article_status', ['draft', 'published', 'archived'])
export const userStatusEnum = pgEnum('user_status', ['active', 'banned', 'deleted'])

// ------------------------------
//  1. Users Table
// ------------------------------
export const users = pgTable('users', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  name: text('name').notNull(),
  role: roleEnum('role').default('reader').notNull(),
  status: userStatusEnum('status').default('active').notNull(),
  avatarUrl: text('avatar_url'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

// ------------------------------
//  2. Categories Table
// ------------------------------
export const categories = pgTable('categories', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  description: text('description'),
  parentId: uuid('parent_id'),
  sortOrder: integer('sort_order').default(0).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

// ------------------------------
//  3. Tags Table
// ------------------------------
export const tags = pgTable('tags', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  name: text('name').notNull().unique(),
  slug: text('slug').notNull().unique(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

// ------------------------------
//  4. Articles Table
// ------------------------------
export const articles = pgTable(
  'articles',
  {
    id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
    coverImageUrl: text('cover_image_url'),
    coverImageAlt: text('cover_image_alt'),
    coverImageCredit: text('cover_image_credit'),
    thumbnailUrl: text('thumbnail_url'),
    slug: text('slug').notNull().unique(),
    title: text('title').notNull(),
    content: text('content').notNull(),
    excerpt: text('excerpt'),
    status: statusEnum('status').default('draft').notNull(),
    authorId: uuid('author_id').references(() => users.id).notNull(),
    categoryId: uuid('category_id').references(() => categories.id),
    viewCount: integer('view_count').default(0).notNull(),
    publishedAt: timestamp('published_at'),
    isFeatured: boolean('is_featured').default(false).notNull(),
    featuredUntil: timestamp('featured_until'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => ({
    categoryIdx: index('articles_category_id_idx').on(table.categoryId),
    statusIdx: index('articles_status_idx').on(table.status),
    publishedIdx: index('articles_published_idx').on(table.publishedAt),
    featuredIdx: index('articles_featured_idx').on(table.isFeatured),
  })
)

// ------------------------------
//  5. Article Tags (M:N)
// ------------------------------
export const articleTags = pgTable(
  'article_tags',
  {
    articleId: uuid('article_id')
      .references(() => articles.id, { onDelete: 'cascade' })
      .notNull(),
    tagId: uuid('tag_id')
      .references(() => tags.id, { onDelete: 'cascade' })
      .notNull(),
  },
  (table) => ({
    uniq: uniqueIndex('article_tags_unique').on(table.articleId, table.tagId),
  })
)

// ------------------------------
//  6. Comments Table
// ------------------------------
export const comments = pgTable(
  'comments',
  {
    id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
    articleId: uuid('article_id')
      .references(() => articles.id, { onDelete: 'cascade' })
      .notNull(),
    userId: uuid('user_id').references(() => users.id).notNull(),
    parentId: uuid('parent_id'),
    content: text('content').notNull(),
    isHidden: boolean('is_hidden').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => ({
    articleIdx: index('comments_article_idx').on(table.articleId),
  })
)

// ------------------------------
//  7. Article Views (LOG)
// ------------------------------
export const articleViews = pgTable(
  'article_views',
  {
    id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
    articleId: uuid('article_id')
      .references(() => articles.id, { onDelete: 'cascade' })
      .notNull(),
    userId: uuid('user_id').references(() => users.id),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    deviceType: text('device_type'),
    browser: text('browser'),
    os: text('os'),
    referrer: text('referrer'),
    country: text('country'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>(),
    viewedAt: timestamp('viewed_at').defaultNow().notNull(),
  },
  (table) => ({
    articleIdx: index('article_views_article_idx').on(table.articleId),
    viewedAtIdx: index('article_views_viewed_at_idx').on(table.viewedAt),
    ipIdx: index('article_views_ip_idx').on(table.ipAddress),
  })
)

// ------------------------------
//  8. Audit Logs Table
// ------------------------------
export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
    userId: uuid('user_id').references(() => users.id),
    action: text('action').notNull(),
    resourceType: text('resource_type').notNull(),
    resourceId: uuid('resource_id'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => ({
    userIdx: index('audit_logs_user_idx').on(table.userId),
    actionIdx: index('audit_logs_action_idx').on(table.action),
    resourceIdx: index('audit_logs_resource_idx').on(table.resourceType, table.resourceId),
    createdIdx: index('audit_logs_created_idx').on(table.createdAt),
  })
)

// ------------------------------
//  9. Refresh Tokens Table
// ------------------------------
export const refreshTokens = pgTable(
  'refresh_tokens',
  {
    id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    tokenHash: text('token_hash').notNull().unique(), // SHA-256 hash ของ refresh token
    expiresAt: timestamp('expires_at').notNull(),
    revokedAt: timestamp('revoked_at'),
    replacedBy: uuid('replaced_by'), // token ใหม่ที่ใช้แทน
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => ({
    userIdx: index('refresh_tokens_user_idx').on(table.userId),
    expiresIdx: index('refresh_tokens_expires_idx').on(table.expiresAt),
  })
)

// ------------------------------
//  10. Token Blacklist Table
// ------------------------------
export const tokenBlacklist = pgTable(
  'token_blacklist',
  {
    id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
    tokenHash: text('token_hash').notNull().unique(), // SHA-256 hash ของ access token
    userId: uuid('user_id').references(() => users.id),
    expiresAt: timestamp('expires_at').notNull(), // TTL — ลบได้หลังหมดอายุ
    reason: text('reason'), // 'logout' | 'logout-all' | 'admin'
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => ({
    tokenIdx: index('token_blacklist_token_idx').on(table.tokenHash),
    expiresIdx: index('token_blacklist_expires_idx').on(table.expiresAt),
  })
)

// ------------------------------
//  11. Media Table
// ------------------------------
export const media = pgTable(
  'media',
  {
    id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
    fileId: text('file_id').notNull().unique(),   // ImageKit fileId
    url: text('url').notNull(),
    thumbnailUrl: text('thumbnail_url'),
    fileName: text('file_name').notNull(),
    fileType: text('file_type'),                  // 'image/jpeg', 'image/png', ...
    fileSize: integer('file_size'),               // bytes
    width: integer('width'),
    height: integer('height'),
    altText: text('alt_text'),
    caption: text('caption'),
    credit: text('credit'),
    uploadedBy: uuid('uploaded_by').references(() => users.id),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => ({
    uploadedByIdx: index('media_uploaded_by_idx').on(table.uploadedBy),
    createdIdx: index('media_created_idx').on(table.createdAt),
    fileIdIdx: index('media_file_id_idx').on(table.fileId),
  })
)

// ------------------------------
//  Relations
// ------------------------------
export const usersRelations = relations(users, ({ many }) => ({
  articles: many(articles),
  comments: many(comments),
  views: many(articleViews),
  auditLogs: many(auditLogs),
}))

export const categoriesRelations = relations(categories, ({ one, many }) => ({
  parent: one(categories, {
    fields: [categories.parentId],
    references: [categories.id],
    relationName: 'category_hierarchy',
  }),
  children: many(categories, { relationName: 'category_hierarchy' }),
  articles: many(articles),
}))

export const articlesRelations = relations(articles, ({ one, many }) => ({
  author: one(users, { fields: [articles.authorId], references: [users.id] }),
  category: one(categories, {
    fields: [articles.categoryId],
    references: [categories.id],
  }),
  comments: many(comments),
  views: many(articleViews),
  articleTags: many(articleTags),
}))

export const articleTagsRelations = relations(articleTags, ({ one }) => ({
  article: one(articles, {
    fields: [articleTags.articleId],
    references: [articles.id],
  }),
  tag: one(tags, { fields: [articleTags.tagId], references: [tags.id] }),
}))

export const tagsRelations = relations(tags, ({ many }) => ({
  articleTags: many(articleTags),
}))

export const commentsRelations = relations(comments, ({ one }) => ({
  article: one(articles, {
    fields: [comments.articleId],
    references: [articles.id],
  }),
  user: one(users, { fields: [comments.userId], references: [users.id] }),
}))

export const articleViewsRelations = relations(articleViews, ({ one }) => ({
  article: one(articles, {
    fields: [articleViews.articleId],
    references: [articles.id],
  }),
  user: one(users, { fields: [articleViews.userId], references: [users.id] }),
}))

export const auditLogsRelations = relations(auditLogs, ({ one }) => ({
  user: one(users, {
    fields: [auditLogs.userId],
    references: [users.id],
  }),
}))

export const refreshTokensRelations = relations(refreshTokens, ({ one }) => ({
  user: one(users, { fields: [refreshTokens.userId], references: [users.id] }),
}))

export const tokenBlacklistRelations = relations(tokenBlacklist, ({ one }) => ({
  user: one(users, { fields: [tokenBlacklist.userId], references: [users.id] }),
}))

export const mediaRelations = relations(media, ({ one }) => ({
  uploader: one(users, { fields: [media.uploadedBy], references: [users.id] }),
}))

// ------------------------------
//  Types
// ------------------------------
export type User = typeof users.$inferSelect
export type NewUser = typeof users.$inferInsert
export type Article = typeof articles.$inferSelect
export type NewArticle = typeof articles.$inferInsert
export type Comment = typeof comments.$inferSelect
export type Tag = typeof tags.$inferSelect
export type Category = typeof categories.$inferSelect
export type ArticleView = typeof articleViews.$inferSelect
export type NewArticleView = typeof articleViews.$inferInsert
export type AuditLog = typeof auditLogs.$inferSelect
export type NewAuditLog = typeof auditLogs.$inferInsert
export type RefreshToken = typeof refreshTokens.$inferSelect
export type NewRefreshToken = typeof refreshTokens.$inferInsert
export type TokenBlacklist = typeof tokenBlacklist.$inferSelect
export type Media = typeof media.$inferSelect
export type NewMedia = typeof media.$inferInsert