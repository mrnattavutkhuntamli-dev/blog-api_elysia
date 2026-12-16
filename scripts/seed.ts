import { db } from '../src/db'
import { users, articles, tags, categories } from '../src/db/schema'
import { eq } from 'drizzle-orm'

const ADMIN_EMAIL = 'admin@example.com'
const ADMIN_PASSWORD = 'admin123456'

async function main() {
  console.log('🌱 Seeding database...')

  // 1. Admin
  const existingAdmin = await db.select().from(users).where(eq(users.email, ADMIN_EMAIL)).limit(1)
  let adminId: string
  if (existingAdmin.length > 0) {
    adminId = existingAdmin[0]!.id
    console.log(`✓ Admin exists: ${ADMIN_EMAIL}`)
  } else {
    const passwordHash = await Bun.password.hash(ADMIN_PASSWORD, { algorithm: 'bcrypt', cost: 10 })
    const [admin] = await db.insert(users).values({
      email: ADMIN_EMAIL, passwordHash, name: 'Admin', role: 'admin',
    }).returning()
    adminId = admin!.id
    console.log(`✓ Admin created`)
  }

  // 2. Categories
  const categoryData = [
    { name: 'Technology', slug: 'technology', description: 'Tech news' },
    { name: 'Programming', slug: 'programming', description: 'Dev articles' },
    { name: 'Design', slug: 'design', description: 'UI/UX' },
  ]
  const createdCats: Array<{ id: string; slug: string }> = []
  for (const cat of categoryData) {
    const existing = await db.select().from(categories).where(eq(categories.slug, cat.slug)).limit(1)
    if (existing.length > 0) {
      createdCats.push({ id: existing[0]!.id, slug: cat.slug })
    } else {
      const [created] = await db.insert(categories).values(cat).returning()
      createdCats.push({ id: created!.id, slug: cat.slug })
    }
  }

  // 3. Tags
  for (const tag of [
    { name: 'JavaScript', slug: 'javascript' },
    { name: 'TypeScript', slug: 'typescript' },
    { name: 'Bun', slug: 'bun' },
    { name: 'Elysia', slug: 'elysia' },
  ]) {
    const ex = await db.select().from(tags).where(eq(tags.slug, tag.slug)).limit(1)
    if (ex.length === 0) await db.insert(tags).values(tag)
  }

  // 4. Sample articles — featured!
  const techCatId = createdCats.find(c => c.slug === 'technology')!.id
  const progCatId = createdCats.find(c => c.slug === 'programming')!.id

  // สร้าง 8 articles featured เพื่อให้สุ่มได้หลากหลาย
  const featuredArticles = [
    {
      slug: 'maniac',
      title: 'Maniac',
      content: 'Lorem ipsum dolor sit amet.',
      excerpt: 'Maniac — ดูได้แล้วทุกตอน',
      categoryId: techCatId,
      coverImageUrl: 'https://picsum.photos/seed/maniac/800/450',
      coverImageAlt: 'Maniac cover',
      coverImageCredit: 'Photo by Lorem Picsum',
      thumbnailUrl: 'https://picsum.photos/seed/maniac/400/225',
      isFeatured: true,
    },
    {
      slug: 'from-now-on',
      title: 'จากสุดท้าย',
      content: 'Lorem ipsum.',
      excerpt: 'ตอนใหม่ ทุกวันศุกร์',
      categoryId: progCatId,
      coverImageUrl: 'https://picsum.photos/seed/fromnow/800/450',
      coverImageAlt: 'จากสุดท้าย',
      coverImageCredit: 'Photo by Lorem Picsum',
      thumbnailUrl: 'https://picsum.photos/seed/fromnow/400/225',
      isFeatured: true,
    },
    {
      slug: 'breadcrumb',
      title: 'Breadcrumb',
      content: 'Lorem ipsum.',
      excerpt: 'Breadcrumb — ซีรีส์',
      categoryId: techCatId,
      coverImageUrl: 'https://picsum.photos/seed/breadcrumb/800/450',
      coverImageAlt: 'Breadcrumb',
      coverImageCredit: 'Photo by Lorem Picsum',
      thumbnailUrl: 'https://picsum.photos/seed/breadcrumb/400/225',
      isFeatured: true,
    },
    {
      slug: 'office-hours',
      title: 'ห้องทำงาน',
      content: 'Lorem ipsum.',
      excerpt: 'ห้องทำงาน',
      categoryId: progCatId,
      coverImageUrl: 'https://picsum.photos/seed/office/800/450',
      coverImageAlt: 'ห้องทำงาน',
      coverImageCredit: 'Photo by Lorem Picsum',
      thumbnailUrl: 'https://picsum.photos/seed/office/400/225',
      isFeatured: true,
    },
    {
      slug: 'garden-secret',
      title: 'สวนลับ',
      content: 'Lorem ipsum.',
      excerpt: 'สวนลับ',
      categoryId: techCatId,
      coverImageUrl: 'https://picsum.photos/seed/garden/800/450',
      coverImageAlt: 'สวนลับ',
      coverImageCredit: 'Photo by Lorem Picsum',
      thumbnailUrl: 'https://picsum.photos/seed/garden/400/225',
      isFeatured: true,
    },
  ]

  for (const art of featuredArticles) {
    const existing = await db.select().from(articles).where(eq(articles.slug, art.slug)).limit(1)
    if (existing.length > 0) {
      console.log(`✓ Article exists: ${art.title}`)
      // ★ อัปเดต isFeatured + cover ถ้ามีอยู่แล้ว
      await db.update(articles).set({
        isFeatured: art.isFeatured,
        coverImageUrl: art.coverImageUrl,
        coverImageAlt: art.coverImageAlt,
        coverImageCredit: art.coverImageCredit,
        thumbnailUrl: art.thumbnailUrl,
        status: 'published',
        publishedAt: existing[0]!.publishedAt ?? new Date(),
      }).where(eq(articles.id, existing[0]!.id))
    } else {
      await db.insert(articles).values({
        ...art,
        authorId: adminId,
        status: 'published',
        publishedAt: new Date(),
      })
      console.log(`✓ Article created: ${art.title}`)
    }
  }

  console.log('✅ Seeding complete!')
  process.exit(0)
}

main().catch((err) => {
  console.error('❌ Seed failed:', err)
  process.exit(1)
})