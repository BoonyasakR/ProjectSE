import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, it } from 'vitest'
import { admin, as, collide, makeContainer, makeUser, state } from './db'

let staff: string
let lab: string
let other: string
beforeAll(async () => {
  staff = await makeUser('staff')
  lab = await makeUser('lab_user')
  other = await makeUser('lab_user')
})

async function use(
  user: string,
  container: string,
  amount: number,
  { id = randomUUID(), confirmExpired = false } = {},
) {
  const [row] = await as(user, 'select public.record_use($1, $2, $3, $4) as r', [
    id,
    container,
    amount,
    confirmExpired,
  ])
  return row.r as { outcome: 'recorded' | 'pending'; balance: number }
}

it('R2 ใช้ 25 จาก 100 เหลือ 75 และตรงกับผลรวมรายการ', async () => {
  const c = await makeContainer(staff)
  expect(await use(lab, c, 25)).toEqual({ outcome: 'recorded', balance: 75 })
  expect(await state(c)).toMatchObject({ balance: 75, ledger: 75 })
})

it('ใช้หมดขวดพอดีได้', async () => {
  const c = await makeContainer(staff)
  expect(await use(lab, c, 100)).toEqual({ outcome: 'recorded', balance: 0 })
})

it.each([0, -5])('ปริมาณ %s ไม่รับ', async (amount) => {
  const c = await makeContainer(staff)
  await expect(use(lab, c, amount)).rejects.toThrow('INVALID_AMOUNT')
})

it('R8 เก็บผู้ทำ ปริมาณ และเวลา', async () => {
  const c = await makeContainer(staff)
  await use(lab, c, 25)
  const rows = await as(
    lab,
    `select actor_id, kind, delta::float, now() - created_at < interval '1 minute' as recent
     from public.movements where container_id = $1`,
    [c],
  )
  expect(rows).toEqual([{ actor_id: lab, kind: 'use', delta: -25, recent: true }])
})

it('T1 เหลือ 100 สองคนใช้คนละ 60 พร้อมกัน', async () => {
  const c = await makeContainer(staff)
  const results = await collide(c, () => [use(lab, c, 60), use(other, c, 60)])
  expect(results.map((r) => r.outcome).sort()).toEqual(['pending', 'recorded'])
  expect(await state(c)).toMatchObject({ balance: 40, ledger: 40, pending: [60] })
})

describe('T2 ส่งซ้ำ', () => {
  it.each([
    { amount: 25, outcome: 'recorded', balance: 75, pending: [], movements: 2 },
    { amount: 130, outcome: 'pending', balance: 100, pending: [130], movements: 1 },
  ])('$outcome เก็บครั้งเดียว', async ({ amount, outcome, ...expected }) => {
    const c = await makeContainer(staff)
    const id = randomUUID()
    const results = await collide(c, () => [
      use(lab, c, amount, { id }),
      use(lab, c, amount, { id }),
    ])
    expect(results.map((r) => r.outcome)).toEqual([outcome, outcome])
    expect(await state(c)).toMatchObject(expected)
  })

  it('รหัสเดิมแต่ปริมาณใหม่ต้องแจ้งข้อผิดพลาด', async () => {
    const c = await makeContainer(staff)
    const id = randomUUID()
    await use(lab, c, 25, { id })
    await expect(use(lab, c, 30, { id })).rejects.toThrow('ID_REUSED')
  })
})

it('T3 เหลือ 10 แจ้งใช้ 30 ยอดไม่เปลี่ยนแต่รายการไม่หาย', async () => {
  const c = await makeContainer(staff, { amount: 10 })
  expect(await use(lab, c, 30)).toEqual({ outcome: 'pending', balance: 10 })
  expect(await state(c)).toMatchObject({ balance: 10, ledger: 10, pending: [30] })
})

it('ขวดที่จำหน่ายออกแล้วแต่มีคนหยิบ เป็นรายการรอนับ', async () => {
  const c = await makeContainer(staff)
  await admin("update public.containers set status = 'disposed' where id = $1", [c])
  expect((await use(lab, c, 5)).outcome).toBe('pending')
})

it('ขวดหมดอายุต้องยืนยันก่อน ส่วนวันหมดอายุเองยังใช้ได้', async () => {
  const expired = await makeContainer(staff, { expiresIn: -1 })
  await expect(use(lab, expired, 5)).rejects.toThrow('EXPIRED_NEEDS_CONFIRM')
  expect((await use(lab, expired, 5, { confirmExpired: true })).outcome).toBe('recorded')
  const today = await makeContainer(staff, { expiresIn: 0 })
  expect((await use(lab, today, 5)).outcome).toBe('recorded')
})

it('แจ้งยอดไม่ตรงโดยไม่ใส่ปริมาณได้', async () => {
  const c = await makeContainer(staff)
  await as(lab, 'select public.report_mismatch($1, $2)', [randomUUID(), c])
  expect(await state(c)).toMatchObject({ balance: 100, pending: [null] })
})

it('แจ้งยอดไม่ตรงซ้ำได้รายการเดียว แต่แจ้งใหม่ด้วยรหัสเก่าต้องไม่เงียบ', async () => {
  const c = await makeContainer(staff)
  const id = randomUUID()
  const report = (container: string) =>
    as(lab, 'select public.report_mismatch($1, $2)', [id, container])
  await report(c)
  await report(c)
  expect(await state(c)).toMatchObject({ pending: [null] })
  await expect(report(await makeContainer(staff))).rejects.toThrow('ID_REUSED')
  // เจ้าหน้าที่นับไปแล้ว การแจ้งครั้งใหม่จากหน้าเดิมจึงเป็นคนละเรื่อง
  await admin('update public.count_requests set resolved_by = $1 where id = $2', [c, id])
  await expect(report(c)).rejects.toThrow('ID_REUSED')
})
