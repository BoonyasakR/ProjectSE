import { randomUUID } from 'node:crypto'
import { beforeAll, expect, it } from 'vitest'
import { as, makeContainer, makeUser, state } from './db'

let staff: string
let lab: string
beforeAll(async () => {
  staff = await makeUser('staff')
  lab = await makeUser('lab_user')
})

const use = (container: string, amount: number) =>
  as(lab, 'select public.record_use($1, $2, $3)', [randomUUID(), container, amount])

const count = (
  user: string,
  container: string,
  counted: number,
  version: number,
  { reason = 'นับจริง', id = randomUUID() } = {},
) =>
  as(user, 'select public.count_container($1, $2, $3, $4, $5)', [
    id,
    container,
    counted,
    reason,
    version,
  ])

it('R7 ระบบ 40 นับได้ 30 เกิดรายการ -10', async () => {
  const c = await makeContainer(staff, { amount: 40 })
  await count(staff, c, 30, (await state(c)).version)
  expect(await state(c)).toMatchObject({ balance: 30, ledger: 30, movements: 2 })
})

it('R7 ไม่ใส่เหตุผล บันทึกไม่ได้', async () => {
  const c = await makeContainer(staff)
  await expect(count(staff, c, 30, 1, { reason: '  ' })).rejects.toThrow('REASON_REQUIRED')
})

it('T4 นับแล้วปิดรายการรอนับ โดยไม่ตัดยอดซ้ำ', async () => {
  const c = await makeContainer(staff, { amount: 10 })
  await use(c, 30)
  await count(staff, c, 5, (await state(c)).version)
  expect(await state(c)).toMatchObject({ balance: 5, ledger: 5, pending: [] })
})

it.each([{ amount: 5 }, { amount: 500 }])(
  'T4 มีคนบันทึก $amount ระหว่างนับ ต้องนับใหม่',
  async ({ amount }) => {
    const c = await makeContainer(staff)
    const { version } = await state(c)
    await use(c, amount)
    await expect(count(staff, c, 90, version)).rejects.toThrow('CHANGED_WHILE_COUNTING')
  },
)

it('ส่งผลนับซ้ำ เก็บครั้งเดียว แม้มีคนใช้ต่อไปแล้ว', async () => {
  const c = await makeContainer(staff)
  const id = randomUUID()
  await count(staff, c, 90, 1, { id })
  await count(staff, c, 90, 1, { id })
  expect(await state(c)).toMatchObject({ balance: 90, movements: 2 })
  await use(c, 5)
  await count(staff, c, 90, 1, { id })
  expect(await state(c)).toMatchObject({ balance: 85, ledger: 85, movements: 3 })
})

it('ส่งรหัสเดิมด้วยผลนับใหม่ ต้องไม่ตอบว่าเก็บแล้ว', async () => {
  const c = await makeContainer(staff)
  const id = randomUUID()
  await count(staff, c, 90, 1, { id })
  await expect(count(staff, c, 80, 1, { id })).rejects.toThrow('ID_REUSED')
  await expect(count(staff, c, 90, 1, { id, reason: 'หก' })).rejects.toThrow('ID_REUSED')
  await expect(count(staff, await makeContainer(staff), 90, 1, { id })).rejects.toThrow('ID_REUSED')
  expect(await state(c)).toMatchObject({ balance: 90, ledger: 90, movements: 2 })
})

it('จำหน่ายออกแล้วยอดเป็น 0 ถ้านับเจอของจริงจึงกลับมาใช้งาน', async () => {
  const c = await makeContainer(staff)
  const id = randomUUID()
  const dispose = (container: string) =>
    as(staff, 'select public.dispose_container($1, $2)', [id, container])
  await dispose(c)
  expect(await state(c)).toMatchObject({ balance: 0, ledger: 0, status: 'disposed' })
  await count(staff, c, 0, (await state(c)).version)
  expect((await state(c)).status).toBe('disposed')
  await count(staff, c, 20, (await state(c)).version)
  // คำสั่งเดิมที่ส่งซ้ำมาช้า ต้องไม่ล้มและไม่จำหน่ายออกอีกรอบ
  await dispose(c)
  expect(await state(c)).toMatchObject({ balance: 20, ledger: 20, status: 'active' })
  await expect(dispose(await makeContainer(staff))).rejects.toThrow('ID_REUSED')
})

it('T6 ผู้ใช้แล็บนับหรือจำหน่ายออกไม่ได้', async () => {
  const c = await makeContainer(staff)
  await expect(count(lab, c, 90, 1)).rejects.toThrow('STAFF_ONLY')
  await expect(
    as(lab, 'select public.dispose_container($1, $2)', [randomUUID(), c]),
  ).rejects.toThrow('STAFF_ONLY')
})
