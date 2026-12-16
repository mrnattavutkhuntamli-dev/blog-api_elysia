import { eq } from 'drizzle-orm'
import { db } from '../db'
import { users } from '../db/schema'

/**
 * ข้อมูลผู้ใช้ที่ปลอดภัยสำหรับส่งออกหรือใช้งานทั่วไป
 * ตัด `passwordHash` ออกเพื่อป้องกันการเผลอส่งข้อมูลลับไปกับ Response
 */
export type SafeUser = {
  id: string
  email: string
  name: string
  role: 'reader' | 'author' | 'admin'
  createdAt: Date
}

/** ชั้นจัดการการอ่าน/เขียนข้อมูลผู้ใช้ (Data Access Layer) ผ่าน Drizzle ORM */
export const userRepository = {
  /**
   * ค้นหาผู้ใช้จากอีเมล (คืนข้อมูลครบทุกคอลัมน์รวม `passwordHash`)
   * ใช้สำหรับขั้นตอน Login / ตรวจสอบรหัสผ่านเท่านั้น
   */
  findByEmail(email: string) {
    return db
      .select()
      .from(users)
      .where(eq(users.email, email))
      .limit(1)
      .then((rows) => rows[0] ?? null) // คืนแถวแรกที่เจอ หรือ null หากไม่พบ
  },

  /**
   * ค้นหาผู้ใช้จาก ID โดยเลือกเฉพาะคอลัมน์ที่ปลอดภัย (`SafeUser`)
   * เหมาะสำหรับแนบข้อมูลผู้ใช้ใน Session / Auth Guard หรือส่งกลับ API
   */
  findSafeById(id: string) {
    return db
      .select({
        id: users.id,
        email: users.email,
        name: users.name,
        role: users.role,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(eq(users.id, id))
      .limit(1)
      .then((rows) => rows[0] ?? null)
  },

  /**
   * ตรวจสอบว่ามีอีเมลนี้ในระบบหรือไม่ โดยดึงเฉพาะ `id`
   * ช่วยลดปริมาณข้อมูลที่โอนถ่ายจากฐานข้อมูลตอนเช็กอีเมลซ้ำก่อนสมัครสมาชิก
   */
  findIdByEmail(email: string) {
    return db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .limit(1)
      .then((rows) => rows[0] ?? null)
  },

  /**
   * สร้างผู้ใช้ใหม่และกำหนดสิทธิ์เริ่มต้นเป็น `'reader'`
   * ใช้ `.returning(...)` เพื่อรับข้อมูลที่บันทึกจริงกลับทันทีโดยไม่ต้อง query ซ้ำ
   */
  async create(data: {
    email: string
    passwordHash: string
    name: string
  }): Promise<SafeUser> {
    const [row] = await db
      .insert(users)
      .values({ ...data, role: 'reader' }) // บังคับ role เริ่มต้นป้องกันการส่ง role มาเองจากภายนอก
      .returning({
        id: users.id,
        email: users.email,
        name: users.name,
        role: users.role,
        createdAt: users.createdAt,
      })
    if(!row) {
        throw new Error('Failed to create user')
    }
    return row
  },
}