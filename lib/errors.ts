const messages: Record<string, string> = {
  NOT_SIGNED_IN: 'กรุณาเข้าสู่ระบบใหม่',
  STAFF_ONLY: 'เฉพาะเจ้าหน้าที่เท่านั้น',
  INVALID_AMOUNT: 'ปริมาณไม่ถูกต้อง ใส่ตัวเลข ทศนิยมไม่เกิน 3 ตำแหน่ง',
  EXPIRY_REQUIRED: 'ต้องใส่วันหมดอายุ',
  EXPIRY_OUT_OF_RANGE: 'ใส่ปีเป็น ค.ศ. ระหว่าง 2000 ถึง 2100',
  REASON_REQUIRED: 'ต้องใส่เหตุผล',
  CONTAINER_NOT_FOUND: 'ไม่พบขวดนี้',
  ID_REUSED: 'รายการนี้เคยส่งด้วยข้อมูลอื่นแล้ว เปิดหน้านี้ใหม่และตรวจประวัติก่อนบันทึก',
  EXPIRED_NEEDS_CONFIRM: 'ขวดนี้หมดอายุแล้ว เปิดหน้านี้ใหม่แล้วยืนยันก่อนบันทึก',
  CHANGED_WHILE_COUNTING: 'มีคนบันทึกขวดนี้ระหว่างที่คุณนับ เปิดหน้านี้ใหม่แล้วนับอีกครั้ง',
}

export function errorText(message: string) {
  return messages[message] ?? 'บันทึกไม่สำเร็จ ลองอีกครั้ง'
}
