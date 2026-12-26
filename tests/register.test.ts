import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, it } from 'vitest'
import { admin, as, asRole, makeChemical, makeContainer, makeUser, state } from './db'

let staff: string
let lab: string
beforeAll(async () => {
  staff = await makeUser('staff')
  lab = await makeUser('lab_user')
})

const register = 'select public.register_container($1, $2, $3, $4, $5)'

describe('R1 ลงทะเบียนขวด', () => {
  it('ครบแล้วได้ขวดและรายการรับเข้า', async () => {
    const id = await makeContainer(staff, { amount: 100 })
    expect(await state(id)).toMatchObject({ balance: 100, ledger: 100, movements: 1 })
  })

  it('ไม่มีวันหมดอายุ บันทึกไม่ได้', async () => {
    const args = [randomUUID(), await makeChemical(), 'ตู้ A', null, 100]
    await expect(as(staff, register, args)).rejects.toThrow('EXPIRY_REQUIRED')
  })

  it.each([null, 0, -1, 'NaN', 'Infinity', 0.0001, 1e9])('ปริมาณ %s บันทึกไม่ได้', async (amount) => {
    const args = [randomUUID(), await makeChemical(), 'ตู้ A', '2030-01-01', amount]
    await expect(as(staff, register, args)).rejects.toThrow('INVALID_AMOUNT')
  })

  it('ส่งซ้ำได้ขวดเดียว', async () => {
    const args = [randomUUID(), await makeChemical(), 'ตู้ A', '2030-01-01', 100]
    await as(staff, register, args)
    await as(staff, register, args)
    expect(await state(args[0] as string)).toMatchObject({ balance: 100, movements: 1 })
  })
})

it('R1 รหัสเดิมแต่เป็นขวดใหม่ต้องแจ้งข้อผิดพลาด ไม่ใช่ทิ้งเงียบ ๆ', async () => {
  const id = randomUUID()
  await as(staff, register, [id, await makeChemical(), 'ตู้ A', '2030-01-01', 100])
  await expect(
    as(staff, register, [id, await makeChemical(), 'ตู้ A', '2030-01-01', 100]),
  ).rejects.toThrow('ID_REUSED')
})

it.each(['2570-01-01', '1999-12-31'])('R1 วันหมดอายุ %s ไม่รับ', async (expires) => {
  const args = [randomUUID(), await makeChemical(), 'ตู้ A', expires, 100]
  await expect(as(staff, register, args)).rejects.toThrow('EXPIRY_OUT_OF_RANGE')
})

it('R6 เพิ่มสารชื่อซ้ำไม่ได้ แม้ตัวพิมพ์หรือช่องว่างต่างกัน', async () => {
  const name = `Ethanol ${randomUUID()}`
  const add = "insert into public.chemicals (name, unit) values ($1, 'mL')"
  await as(staff, add, [name])
  await expect(as(staff, add, [` ${name.toUpperCase()} `])).rejects.toThrow('chemicals_name_key')
})

describe('T5 ประวัติแก้หรือลบไม่ได้', () => {
  it.each(['staff', 'lab_user'] as const)('บทบาท %s', async (role) => {
    const user = role === 'staff' ? staff : lab
    const id = await makeContainer(staff)
    await expect(
      as(user, 'update public.movements set delta = 1 where id = $1', [id]),
    ).rejects.toThrow('permission denied')
    await expect(
      as(user, 'delete from public.movements where id = $1', [id]),
    ).rejects.toThrow('permission denied')
  })
})

it.each(['update public.movements set delta = 1', 'delete from public.movements'])(
  'T5 secret key ก็ทำไม่ได้: %s',
  async (sql) => {
    await expect(asRole('service_role', sql)).rejects.toThrow('permission denied')
  },
)

it.each(['select * from public.containers', 'select public.is_staff()'])(
  'T6 คนที่ไม่ล็อกอินทำไม่ได้: %s',
  async (sql) => {
    await expect(asRole('anon', sql)).rejects.toThrow('permission denied')
  },
)

describe('T6 สิทธิ์ผู้ใช้แล็บ', () => {
  it('ลงทะเบียนขวดหรือเพิ่มสารไม่ได้', async () => {
    const args = [randomUUID(), await makeChemical(), 'ตู้ A', '2030-01-01', 100]
    await expect(as(lab, register, args)).rejects.toThrow('STAFF_ONLY')
    await expect(
      as(lab, "insert into public.chemicals (name, unit) values ('x', 'g')"),
    ).rejects.toThrow('row-level security')
  })

  it('แก้ยอดหรือตั้งตัวเองเป็นเจ้าหน้าที่ไม่ได้', async () => {
    await expect(as(lab, 'update public.containers set balance = 1')).rejects.toThrow(
      'permission denied',
    )
    await expect(as(lab, "update public.profiles set role = 'staff'")).rejects.toThrow(
      'permission denied',
    )
  })

  it('ใส่ role มาใน metadata ตอนสร้างบัญชีก็ยังเป็นผู้ใช้แล็บ', async () => {
    const id = randomUUID()
    await admin('insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)', [
      id,
      `${id}@example.test`,
      { full_name: 'ก', role: 'staff' },
    ])
    expect(await admin('select role from public.profiles where id = $1', [id])).toEqual([
      { role: 'lab_user' },
    ])
  })

  it('ไม่เห็นรายการของคนอื่น แต่เจ้าหน้าที่เห็น', async () => {
    const id = await makeContainer(staff)
    const sql = 'select id from public.movements where container_id = $1'
    expect(await as(lab, sql, [id])).toHaveLength(0)
    expect(await as(staff, sql, [id])).toHaveLength(1)
  })
})
