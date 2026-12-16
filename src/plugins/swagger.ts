import { swagger } from '@elysiajs/swagger'

export const swaggerPlugin = swagger({
  path: '/swagger',
  documentation: {
    info: {
      title: 'Blog API',
      version: '1.1.0', // ★ bump — เพิ่ม Phase 6D
      description: [
        'REST API สำหรับระบบ Blog สร้างด้วย **Bun + Elysia + Drizzle ORM + Neon**',
        '',
        '## ฟีเจอร์หลัก',
        '- 🔐 Authentication (JWT + Refresh Token + Logout)',
        '- 📝 Articles (CRUD, Publish/Unpublish, Featured, Cover Image via ImageKit)',
        '- 💬 Comments (Nested, Moderation)',
        '- 🏷️ Tags & Categories (M:N, Hierarchy, Admin CRUD)',
        '- 🔍 Search & Filter',
        '- 🖼️ Media (ImageKit upload auth + list + delete)',
        '- 👤 Users (Profile, Password, Activity Logs)',
        '- 👑 Admin Tools (Users, Comments, Stats, Audit Logs)',
        '- 📊 Analytics & Reports (Dashboard, Graphs, Export)',
        '- ⚡ Article Enhancements (Related, Popular, Schedule, View Tracking)', // ★ Phase 6D
        '',
        '## Authentication',
        'ใช้ header: `Authorization: Bearer <accessToken>`',
        '',
        '**Token Lifetimes:**',
        '- Access Token: **15 นาที**',
        '- Refresh Token: **7 วัน** (rotate ทุกครั้งที่ refresh)',
        '',
        '**Roles:**',
        '- `reader` — อ่าน + คอมเมนต์',
        '- `author` — + สร้าง/แก้บทความตัวเอง',
        '- `admin` — + จัดการทุกอย่าง',
        '',
        '**Security Flow:**',
        '1. `POST /auth/login` → ได้ `accessToken` + `refreshToken`',
        '2. ใช้ accessToken ใน header',
        '3. เมื่อหมดอายุ → `POST /auth/refresh` → ได้ token ใหม่ (rotate)',
        '4. `POST /auth/logout` → revoke refresh + blacklist access',
        '5. `POST /auth/logout-all` → revoke ทุก refresh token ของ user',
        '',
        '## Article Enhancements (Phase 6D)',
        '- `GET /articles/:slug` — เพิ่ม `commentCount` (นับเฉพาะ non-hidden)',
        '- `GET /articles/:slug/related` — บทความที่เกี่ยวข้อง (tag ร่วม + category, limit 5)',
        '- `GET /articles/popular?range=7d|30d|all` — บทความยอดนิยม',
        '- `PATCH /articles/:slug/schedule` — ตั้งเวลา publish (lazy publish)',
        '- `DELETE /articles/:slug/schedule` — ล้างเวลา schedule',
        '- `POST /articles/:slug/view` — บันทึก view แยก (explicit)',
      ].join('\n'),
      contact: {
        name: 'Blog API Support',
        email: 'support@example.com',
      },
      license: {
        name: 'MIT',
      },
    },
    servers: [
      {
        url: 'http://localhost:3000',
        description: 'Development server',
      },
      {
        url: 'https://your-domain.com',
        description: 'Production server',
      },
    ],
    tags: [
      {
        name: 'Auth',
        description:
          '🔐 Authentication (register, login, refresh, logout, me, password)',
      },
      {
        name: 'Users',
        description: '👤 User self-service (profile, activity logs)',
      },
      {
        name: 'Articles',
        description:
          '📝 Article CRUD, publish/unpublish, featured carousel, cover images, related, popular, schedule, view tracking', // ★ อัปเดต
      },
      {
        name: 'Comments',
        description: '💬 Nested comments + moderation',
      },
      {
        name: 'Tags',
        description:
          '🏷️ Article tags (M:N) — list, create, attach, detach, replace, admin update/delete',
      },
      {
        name: 'Categories',
        description: '📂 Categories with parent/child hierarchy',
      },
      {
        name: 'Media',
        description:
          '🖼️ ImageKit upload auth + media library (list, delete)',
      },
      {
        name: 'Admin',
        description: '👑 Admin tools — users, comments, stats, audit logs',
      },
      {
        name: 'Analytics',
        description: '📊 Analytics & reports — views timeseries, breakdown, export',
      },
      {
        name: 'System',
        description: '⚙️ Health check, Swagger docs',
      },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: 'Enter your JWT access token (from POST /auth/login)',
        },
      },
    },
  },
})