/** รับเฉพาะเลขบวก ทศนิยมไม่เกิน 3 ตำแหน่ง ให้ตรงกับ valid_amount ในฐานข้อมูล */
export function parseAmount(text: string, { allowZero = false } = {}): number | null {
  if (!/^\d{1,9}(\.\d{1,3})?$/.test(text.trim())) return null
  const value = Number(text)
  return value > 0 || allowZero ? value : null
}

/** ยอดหลังใช้ หรือ null ถ้าเกินยอด คิดเป็นจำนวนเต็มเพื่อเลี่ยงเศษทศนิยม */
export function balanceAfter(balance: number, amount: number): number | null {
  const left = Math.round(balance * 1000) - Math.round(amount * 1000)
  return left < 0 ? null : left / 1000
}
