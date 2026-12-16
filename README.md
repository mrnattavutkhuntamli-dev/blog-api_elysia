# Blog API

REST API สำหรับระบบ Blog สร้างด้วย **Bun + Elysia + Drizzle ORM + Neon (PostgreSQL)** รองรับการยืนยันตัวตนด้วย JWT, การจัดการบทความ, คอมเมนต์แบบซ้อน, แท็ก, หมวดหมู่, ค้นหา, ระบบภาพปกผ่าน ImageKit และ Production-Ready features (Rate Limit, Request ID, Swagger, Cache, Seed)

---

## 🛠️ เทคโนโลยีที่ใช้

| Layer | Technology |
|-------|-----------|
| Runtime | Bun |
| Framework | Elysia |
| Database | Neon (PostgreSQL Serverless) |
| ORM | Drizzle ORM |
| Auth | JWT (`@elysiajs/jwt`) |
| Media | ImageKit |
| Docs | Swagger (`@elysiajs/swagger`) |
| Validation | Elysia TypeBox (`t.Object`) |

---

## 📦 การติดตั้ง

```bash
bun install