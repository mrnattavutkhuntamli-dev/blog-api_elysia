import { neon  } from "@neondatabase/serverless"; // ใช้ neon สำหรับการเชื่อมต่อกับ Neon
import { drizzle } from "drizzle-orm/neon-http"; // ใช้ neon-serverless สำหรับการเชื่อมต่อกับ Neon  
import * as schema from './schema'  // นำเข้าตารางและ enum จาก schema.ts

const sql = neon(process.env.DATABASE_URL!) // ใช้ Neon สำหรับการเชื่อมต่อกับฐานข้อมูล PostgreSQL
export const db = drizzle(sql, { schema }) // สร้าง instance ของ Drizzle ORM โดยใช้ Neon และ schema ที่กำหนดไว้