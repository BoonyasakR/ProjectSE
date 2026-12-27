import { randomUUID } from 'node:crypto'
import { must, requireStaff } from '@/lib/supabase'
import { ActionForm } from '../../action-form'
import { addChemical, registerContainer } from '../actions'

export default async function RegisterPage() {
  const supabase = await requireStaff()
  const chemicals = must(await supabase.from('chemicals').select('id, name, unit').order('name'))
  return (
    <>
      <h1>ลงทะเบียนขวด</h1>
      <ActionForm action={registerContainer} submit="ลงทะเบียนและสร้าง QR">
        <input type="hidden" name="id" value={randomUUID()} />
        <label>
          สาร
          <select name="chemical" required defaultValue="">
            <option value="" disabled>
              เลือกสาร
            </option>
            {chemicals.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.unit})
              </option>
            ))}
          </select>
        </label>
        <label>
          ปริมาณ
          <input name="amount" inputMode="decimal" required />
        </label>
        <label>
          วันหมดอายุ (ปี ค.ศ.)
          <input name="expires_on" type="date" min="2000-01-01" max="2100-12-31" required />
        </label>
        <label>
          ที่เก็บ
          <input name="location" required />
        </label>
        <label className="check">
          <input type="checkbox" required />
          ตรวจปริมาณและวันหมดอายุกับฉลากขวดแล้ว
        </label>
      </ActionForm>

      <h2>ไม่มีสารในรายการ</h2>
      <ActionForm action={addChemical} submit="เพิ่มสาร">
        <input type="hidden" name="id" value={randomUUID()} />
        <label>
          ชื่อสาร
          <input name="name" required />
        </label>
        <label>
          CAS number (ถ้ามี)
          <input name="cas" />
        </label>
        <label>
          หน่วย
          <select name="unit">
            <option>mL</option>
            <option>g</option>
          </select>
        </label>
        <label>
          เตือนเมื่อยอดรวมต่ำกว่า
          <input name="threshold" inputMode="decimal" defaultValue="0" required />
        </label>
      </ActionForm>
    </>
  )
}
