import { randomUUID } from 'node:crypto'
import { beforeAll, expect, it } from 'vitest'
import { as, asRole, makeChemical, makeContainer, makeUser } from './db'

let staff: string
let lab: string
let other: string
beforeAll(async () => {
  staff = await makeUser('staff')
  lab = await makeUser('lab_user')
  other = await makeUser('lab_user')
})

const listed = async (id: string) =>
  (
    await as(
      lab,
      'select balance::float, location, expiry, uncertain from public.container_list where id = $1',
      [id],
    )
  )[0]

it('R4 บันทึกการใช้แล้วเห็นยอดล่าสุดและที่เก็บ', async () => {
  const c = await makeContainer(staff)
  await as(other, 'select public.record_use($1, $2, 25)', [randomUUID(), c])
  expect(await listed(c)).toMatchObject({ balance: 75, location: 'ตู้ A' })
})

it.each([
  [-1, 'expired'],
  [0, 'soon'],
  [30, 'soon'],
  [31, 'ok'],
])('R5 หมดอายุในอีก %i วัน อยู่กลุ่ม %s', async (expiresIn, expiry) => {
  expect(await listed(await makeContainer(staff, { expiresIn }))).toMatchObject({ expiry })
})

it.each([
  { amount: 99, low: true },
  { amount: 100, low: false },
])('R6 เกณฑ์ 100 ยอดรวม $amount', async ({ amount, low }) => {
  const chemicalId = await makeChemical(100)
  await makeContainer(staff, { chemicalId, amount: 50 })
  await makeContainer(staff, { chemicalId, amount: amount - 50 })
  await makeContainer(staff, { chemicalId, amount: 500, expiresIn: -1 })
  const rows = await as(lab, 'select total::float from public.low_stock where id = $1', [chemicalId])
  expect(rows).toEqual(low ? [{ total: amount }] : [])
})

it('T3 คนอื่นเห็นว่ายอดยังไม่แน่นอน แต่ไม่เห็นว่าใครแจ้ง', async () => {
  const chemicalId = await makeChemical(100)
  const c = await makeContainer(staff, { chemicalId, amount: 10 })
  await as(lab, 'select public.record_use($1, $2, 30)', [randomUUID(), c])
  const seen = await as(other, 'select uncertain from public.container_list where id = $1', [c])
  expect(seen).toEqual([{ uncertain: true }])
  const low = await as(other, 'select uncertain from public.low_stock where id = $1', [chemicalId])
  expect(low).toEqual([{ uncertain: true }])
  expect(
    await as(other, 'select id from public.count_requests where container_id = $1', [c]),
  ).toEqual([])
})

it('T6 คนที่ไม่ล็อกอินถามไม่ได้ว่าขวดไหนมีรายการรอนับ', async () => {
  await expect(
    asRole('anon', `select public.has_pending_count('${randomUUID()}')`),
  ).rejects.toThrow('permission denied')
})
