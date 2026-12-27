import { revalidatePath } from 'next/cache'

/**
 * ทิ้งหน้าที่เบราว์เซอร์จำไว้หลังบันทึกสำเร็จ ไม่อย่างนั้นการกดย้อนกลับจะได้รหัสรายการเดิม
 * แล้วรายการใหม่ที่ข้อมูลเหมือนกันจะถูกนับเป็นการส่งซ้ำและหายไป
 */
export function dropCachedPages() {
  revalidatePath('/', 'layout')
}
