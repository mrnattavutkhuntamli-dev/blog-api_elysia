# PROJECT_CONTEXT.md — Blog API

> Context summary สำหรับใช้ต่อใน chat ใหม่ — อัปเดตล่าสุด: หลัง Phase 6B

## 🛠️ Stack
- Runtime: **Bun** v1.4.5
- Framework: **Elysia** v1.4.5
- Database: **Neon** (PostgreSQL serverless)
- ORM: **Drizzle ORM** (neon-http driver)
- Auth: **JWT** (`@elysiajs/jwt`) + refresh token rotation
- Media: **ImageKit** (client-side upload via signature)
- Docs: **Swagger** (`@elysiajs/swagger`)
- Validation: Elysia TypeBox (`t.Object`)

## 📁 โครงสร้างไฟล์
blog-api/
├── scripts/
│ └── seed.ts
├── src/
│ ├── db/
│ │ ├── index.ts
│ │ └── schema.ts ← 10 tables
│ ├── plugins/
│ │ ├── auth.ts ← authPlugin + requireAuth + hashToken
│ │ ├── error-handler.ts ← AppError + global onError
│ │ ├── imagekit.ts ← ImageKit client
│ │ ├── rate-limit.ts ← createRateLimit + 3 limiters (skip NODE_ENV=test)
│ │ ├── request-id.ts ← x-request-id header
│ │ ├── require-role.ts ← requireRole('admin')
│ │ └── swagger.ts
│ ├── repositories/
│ │ ├── article.repository.ts
│ │ ├── audit.repository.ts
│ │ ├── category.repository.ts
│ │ ├── comment.repository.ts
│ │ ├── refresh-token.repository.ts
│ │ ├── tag.repository.ts
│ │ ├── token-blacklist.repository.ts
│ │ └── user.repository.ts
│ ├── routes/
│ │ ├── admin.routes.ts
│ │ ├── analytics.routes.ts
│ │ ├── article.routes.ts
│ │ ├── auth.routes.ts
│ │ ├── category.routes.ts
│ │ ├── comment.routes.ts
│ │ ├── media.routes.ts
│ │ ├── tag.routes.ts
│ │ └── user.routes.ts
│ ├── schemas/
│ │ ├── article.schema.ts
│ │ ├── auth.schema.ts
│ │ ├── category.schema.ts
│ │ ├── comment.schema.ts
│ │ └── tag.schema.ts
│ ├── services/
│ │ ├── admin-stats.service.ts
│ │ ├── analytics.service.ts
│ │ ├── article.service.ts
│ │ ├── audit.service.ts
│ │ ├── auth.service.ts
│ │ ├── category.service.ts
│ │ ├── comment.service.ts
│ │ ├── tag.service.ts
│ │ └── user.service.ts
│ ├── tests/
│ │ ├── admin.test.ts
│ │ ├── analytics.test.ts
│ │ ├── articles.test.ts
│ │ ├── auth.test.ts
│ │ ├── auth-refresh.test.ts
│ │ ├── categories.test.ts
│ │ ├── comments.test.ts
│ │ ├── phase5.test.ts
│ │ └── tags.test.ts
│ ├── utils/
│ │ ├── ip.ts
│ │ ├── record-view.ts
│ │ ├── slugify.ts
│ │ └── ua-parser.ts
│ └── index.ts
├── .env.local
├── drizzle.config.ts
├── package.json
└── tsconfig.json

## 🗄️ Database Schema (10 tables)

1. **users** — id, email, passwordHash, name, role, status (`active`/`banned`/`deleted`), avatarUrl, createdAt, updatedAt
2. **categories** — id, slug, name, description, parentId, sortOrder
3. **tags** — id, name, slug
4. **articles** — id, slug, title, content, excerpt, status, authorId, categoryId, viewCount, publishedAt, **isFeatured**, **featuredUntil**, **coverImageUrl**, **coverImageAlt**, **coverImageCredit**, **thumbnailUrl**
5. **article_tags** — articleId, tagId (M:N)
6. **comments** — id, articleId, userId, parentId, content, isHidden
7. **article_views** — id, articleId, userId (nullable), ipAddress, userAgent, deviceType, browser, os, referrer, country, metadata, viewedAt
8. **audit_logs** — id, userId, action, resourceType, resourceId, metadata, ipAddress, userAgent, createdAt
9. **refresh_tokens** — id, userId, tokenHash, expiresAt, revokedAt, replacedBy, ipAddress, userAgent
10. **token_blacklist** — id, tokenHash, userId, expiresAt, reason

**Enums:**
- `role`: `reader` | `author` | `admin`
- `article_status`: `draft` | `published` | `archived`
- `user_status`: `active` | `banned` | `deleted`

## 🌐 Endpoints (~50 endpoints)

### Auth (Phase 1 + 6B)
- `POST /auth/register` — สมัครสมาชิก
- `POST /auth/login` — login → `{ accessToken, refreshToken }` (access 15m, refresh 7d)
- `POST /auth/refresh` — rotate refresh + new access
- `POST /auth/logout` — revoke refresh + blacklist access
- `POST /auth/logout-all` — revoke ทุก refresh ของ user
- `GET /auth/me` — ข้อมูลตัวเอง
- `PATCH /auth/me` — update name, avatarUrl
- `PATCH /auth/me/password` — change password (revoke all refresh)

### Users (Phase 6B)
- `GET /users/me/logs` — audit log ของตัวเอง

### Articles (Phase 2 + 4 + cover + featured)
- `GET /articles` — list published + pagination + filter `?category=slug&tag=slug&author=uuid&q=keyword`
- `GET /articles/featured` — สุ่ม featured (no-cache, ORDER BY RANDOM())
- `GET /articles/:slug` — detail + log view + viewCount++ (params ใช้ `:slug`)
- `POST /articles` — create draft
- `PATCH /articles/:slug` — update (owner)
- `DELETE /articles/:slug` — soft delete → archived (owner)
- `PATCH /articles/:slug/publish` — publish (owner)

### Comments (Phase 3)
- `GET /articles/:slug/comments` — nested tree (admin เห็น hidden)
- `POST /articles/:slug/comments` — create + reply (parentId)
- `DELETE /comments/:id` — ลบของตัวเอง
- `PATCH /admin/comments/:id/hide` — admin hide/unhide

### Tags (Phase 4)
- `GET /tags` — list
- `POST /tags` — create (auto-slug)
- `POST /articles/:slug/tags` — attach (idempotent)
- `DELETE /articles/:slug/tags/:tagId` — detach

### Categories (Phase 4)
- `GET /categories` — list
- `POST /categories` — create (admin)
- `PATCH /categories/:id` — update (admin, cycle detection)
- `DELETE /categories/:id` — delete (admin, block ถ้ามี children/articles)

### Media (Phase 5 + ImageKit)
- `GET /media/upload-auth` — signature สำหรับ client-side upload

### Admin (Phase 6A)
- `GET /admin/users` — list users (filter role/status/q)
- `PATCH /admin/users/:id` — update role/status/name
- `DELETE /admin/users/:id` — soft delete
- `GET /admin/comments` — list all comments (filter hidden/userId)
- `GET /admin/stats` — dashboard overview (`?range=7d|30d|90d|all`)
- `GET /admin/logs` — audit log (filter userId/action/resourceType/q/from/to)

### Analytics (Phase 6J)
- `GET /admin/analytics/views/timeseries` — กราฟรายวัน/สัปดาห์/เดือน
- `GET /admin/analytics/views/summary` — KPI + %growth
- `GET /admin/analytics/views/by-article` — top บทความยอดวิว
- `GET /admin/analytics/views/by-device` — แยกอุปกรณ์
- `GET /admin/analytics/views/by-browser` — แยก browser
- `GET /admin/analytics/views/by-country` — แยกประเทศ
- `GET /admin/analytics/articles-by-category`
- `GET /admin/analytics/articles-by-tag`
- `GET /admin/analytics/articles-by-author`
- `GET /admin/analytics/articles-overview`
- `GET /admin/analytics/reports/comments`
- `GET /admin/analytics/reports/new-users`
- `GET /admin/analytics/reports/new-articles`
- `GET /admin/analytics/reports/top-authors`
- `GET /admin/analytics/reports/export` — CSV/JSON

### System
- `GET /health`
- `GET /swagger` + `GET /swagger/json`

## 🔑 กติกาสำคัญ (Conventions)

1. **`/articles/*` ใช้ `:slug` เท่านั้น** — กัน Elysia router collision (Memoirist)
2. **Route order:** `/articles/featured` ต้องมาก่อน `/articles/:slug`
3. **Error handling:** `throw new AppError(code, statusCode, msg)` → global `onError` map เป็น HTTP status
4. **Validation:** manual type ใน `schemas/` (ไม่ใช้ `.static` ของ Elysia v1.4.5 — buggy)
5. **Layering:** routes → services → repositories → db (service ไม่รู้จัก Elysia)
6. **authPlugin:** `{ as: 'scoped' }` derive `user` — mount ที่ root (index.ts) + ใน route
7. **requireAuth:** ใช้ `.resolve()` + `return status(401)` (ไม่ throw)
8. **Rate limit:** skip เมื่อ `NODE_ENV=test`
9. **Test:** ใช้ `uniqueEmail()` + `uniqueSlug` (Date.now + random) กัน collision กับข้อมูลเก่า
10. **`user!.sub`** — ใช้ `!` หลัง `requireAuth` (runtime ปลอดภัย)

## 📊 สถานะ Phase

| Phase | ชื่อ | สถานะ | Tests |
|-------|------|-------|-------|
| 0 | Foundation | ✅ | — |
| 1 | Auth & Users | ✅ | 10 |
| 2 | Articles Core | ✅ | 20 |
| 3 | Comments | ✅ | 14 |
| 4 | Tags & Categories & Search | ✅ | 19 |
| 5 | Production Polish | ✅ | 6 |
| 6A | Admin Core | ✅ | 14 |
| 6J | Analytics & Reports | ✅ | 19 |
| 6B | Auth Refresh + Logout + Profile | ✅ | 17 |
| 6C | Content Management | ⬜ | — |

## 🚧 งานที่ยังค้าง (Roadmap)

### Phase 6C — Content Management (6 endpoints)
- `PATCH /articles/:slug/unpublish`
- `PATCH /tags/:id`
- `DELETE /tags/:id`
- `PUT /articles/:slug/tags` (replace ทั้งหมด)
- `GET /media` + `DELETE /media/:id` (ต้องสร้าง media table)

### Phase 6D — Article Enhancements (5 endpoints)
- commentCount ใน `GET /articles/:slug`
- `GET /articles/:slug/related`
- `GET /articles/popular`
- `PATCH /articles/:slug/schedule`
- `POST /articles/:slug/view` (แยก)

### Phase 6E — SEO (3 endpoints)
- `GET /feed.xml`
- `GET /sitemap.xml`
- `GET /news-sitemap.xml`

### Phase 6F — Bulk Operations (3)
### Phase 6G — Editorial Workflow (3, ต้องมี `article_revisions` table)
### Phase 6H — Engagement (3, ต้องมี `article_likes` + `bookmarks`)
### Phase 6I — Admin Tools (3, ต้องมี `webhooks`)

## 🧪 คำสั่งที่ใช้บ่อย

```bash
bun run dev              # dev server (port 3000)
bun run db:push          # sync schema → Neon
bun run db:studio        # Drizzle Studio
bun run seed             # seed admin + sample data
bun test                 # all tests
bun test ./src/tests/auth.test.ts
bunx tsc --noEmit
```
## 🔐 Credentials (seed)
```
Admin: admin@example.com / admin123456
หมายเหตุสำหรับ Phase 6C

ถ้าต้องทำต่อใน chat ใหม่:
บอก context: "ต่อจาก Phase 6B — Blog API (Bun + Elysia + Neon + Drizzle) พร้อมทำ Phase 6C: Content Management


---

# 📦 ส่วนที่ 3: Phase 6C — Content Management (6 endpoints)

## 📁 ไฟล์ที่ต้องสร้าง/แก้ (7 ไฟล์)

| # | ไฟล์ | การเปลี่ยนแปลง |
|---|------|---------------|
| 1 | `src/db/schema.ts` | เพิ่ม `media` table |
| 2 | `src/repositories/media.repository.ts` | 🆕 CRUD media |
| 3 | `src/services/media.service.ts` | 🆕 business logic |
| 4 | `src/routes/media.routes.ts` | ✏️ เพิ่ม `GET /media`, `DELETE /media/:id` |
| 5 | `src/services/article.service.ts` | ✏️ เพิ่ม `unpublishBySlug` |
| 6 | `src/routes/article.routes.ts` | ✏️ เพิ่ม `PATCH /articles/:slug/unpublish` |
| 7 | `src/services/tag.service.ts` | ✏️ เพิ่ม `update`, `delete` |
| 8 | `src/routes/tag.routes.ts` | ✏️ เพิ่ม `PATCH /tags/:id`, `DELETE /tags/:id` |
| 9 | `src/routes/tag.routes.ts` | ✏️ เพิ่ม `PUT /articles/:slug/tags` (replace) |
| 10 | `src/tests/content.test.ts` | 🆕 tests |

> ⚠️ **หมายเหตุ:** Phase 6C มี 6 endpoints + media table → จะยาวมาก ผมจะแบ่งเป็น **2 ข้อความ** (Part 1: unpublish + tags, Part 2: media) — ข้อความนี้จะทำ **media table + unpublish + tags** ก่อน

---

## 1. `src/db/schema.ts` — เพิ่ม `media` table

**เพิ่มต่อท้าย (ก่อน relations):**

```typescript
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
เพิ่ม relation:


export const mediaRelations = relations(media, ({ one }) => ({
  uploader: one(users, { fields: [media.uploadedBy], references: [users.id] }),
}))
เพิ่ม type:

export type Media = typeof media.$inferSelect
export type NewMedia = typeof media.$inferInsert

