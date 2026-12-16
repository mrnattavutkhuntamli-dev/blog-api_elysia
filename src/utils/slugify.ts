/**
 * แปลง title → slug ที่ปลอดภัยสำหรับ URL
 * - lowercase
 * - แทนที่อักขระพิเศษด้วย -
 * - ยุบ - ซ้ำ
 * - trim - หัวท้าย
 * - รองรับ Unicode (ภาษาไทย) แบบ normalize
 */
export function slugify(input: string): string {
  return input
    .normalize('NFKD')                       // แยก diacritics
    .replace(/[\u0300-\u036f]/g, '')         // ลบ diacritics
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}]+/gu, '-')        // อักขระที่ไม่ใช่ letter/number → -
    .replace(/^-+|-+$/g, '')                  // trim - หัวท้าย
    .replace(/-{2,}/g, '-')                   // ยุบ - ซ้ำ
    .slice(0, 100)                            // จำกัดความยาว
}

/**
 * สร้าง slug ที่ไม่ซ้ำกันใน DB
 * ถ้าซ้ำ → ต่อท้าย -2, -3, ...
 */
export async function uniqueSlug(
  base: string,
  isTaken: (slug: string) => Promise<boolean>
): Promise<string> {
  const baseSlug = slugify(base) || 'article'
  let candidate = baseSlug
  let counter = 2

  while (await isTaken(candidate)) {
    candidate = `${baseSlug}-${counter}`
    counter++
    if (counter > 1000) {
      // safety: กัน infinite loop
      candidate = `${baseSlug}-${Date.now()}`
      break
    }
  }
  return candidate
}