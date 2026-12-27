import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'

const run = randomUUID().slice(0, 8)
const password = randomUUID()
const chemical = `เอทานอล ${run}`
const email = (role: string) => `${role}-${run}@example.test`

test.beforeAll(() => {
  for (const role of ['staff', 'lab_user']) {
    execFileSync(
      'node',
      ['--env-file=.env.local', 'scripts/create-user.mjs', email(role), `ทดสอบ ${role}`, role],
      { env: { ...process.env, USER_PASSWORD: password } },
    )
  }
})

async function signIn(page: Page, role: string) {
  await page.waitForLoadState('networkidle')
  await page.getByLabel('อีเมล').fill(email(role))
  await page.getByLabel('รหัสผ่าน').fill(password)
  await page.getByRole('button', { name: 'เข้าสู่ระบบ' }).click()
}

async function addChemical(page: Page, name: string, threshold = '0') {
  await page.goto('/staff/register')
  await page.getByLabel('ชื่อสาร').fill(name)
  await page.getByLabel('เตือนเมื่อยอดรวมต่ำกว่า').fill(threshold)
  await page.getByRole('button', { name: 'เพิ่มสาร' }).click()
  await expect(page.getByText(`เพิ่ม ${name} แล้ว`)).toBeVisible()
}

/** คืนลิงก์ที่อยู่ใน QR */
async function register(page: Page, name: string, expires = '2099-12-31') {
  await page.getByRole('combobox', { name: 'สาร', exact: true }).selectOption({ label: `${name} (mL)` })
  await page.getByLabel('ปริมาณ', { exact: true }).fill('100')
  await page.getByLabel('วันหมดอายุ (ปี ค.ศ.)').fill(expires)
  await page.getByLabel('ที่เก็บ').fill('ตู้ A')
  await page.getByLabel('ตรวจปริมาณและวันหมดอายุกับฉลากขวดแล้ว').check()
  await page.getByRole('button', { name: 'ลงทะเบียนและสร้าง QR' }).click()
  return (await page.getByRole('link', { name: 'QR ของขวดนี้' }).getAttribute('href'))!
}

async function staffPage(page: Page) {
  await page.goto('/staff')
  await signIn(page, 'staff')
  await expect(page.getByRole('heading', { name: 'รายการรอนับ' })).toBeVisible()
}

test('ลงทะเบียน สแกน บันทึกการใช้ และค้นหา', async ({ page, browser }) => {
  // R1 เจ้าหน้าที่ลงทะเบียนและได้ QR
  await staffPage(page)
  await addChemical(page, chemical)
  const url = await register(page, chemical)

  // เปิดลิงก์ใน QR ตอนยังไม่ล็อกอิน แล้วต้องกลับมาที่ขวดเดิม
  const phone = await (await browser.newContext()).newPage()
  await phone.goto(url)
  await signIn(phone, 'lab_user')
  await expect(phone.getByRole('heading', { name: chemical })).toBeVisible()

  // R3 เห็นยอดเดิมและยอดใหม่ กดกลับแล้วไม่มีรายการเกิดขึ้น
  await phone.getByLabel('ปริมาณที่ใช้').fill('25')
  await phone.getByRole('button', { name: 'ถัดไป' }).click()
  await expect(phone.getByText('เหลือ 100 → 75 mL')).toBeVisible()
  await phone.getByRole('button', { name: 'กลับไปแก้' }).click()
  await phone.reload()
  await expect(phone.getByText('100 mL', { exact: true })).toBeVisible()

  await phone.getByLabel('ปริมาณที่ใช้').fill('25')
  await phone.getByRole('button', { name: 'ถัดไป' }).click()
  await phone.getByRole('button', { name: 'ยืนยัน' }).click()
  await expect(phone.getByText('บันทึกแล้ว เหลือ 75 mL')).toBeVisible()

  // กดย้อนกลับแล้วใช้ปริมาณเท่าเดิม ต้องเป็นรายการใหม่ ไม่ใช่การส่งซ้ำ
  await phone.getByRole('link', { name: 'ค้นหาสาร' }).click()
  await expect(phone.getByRole('heading', { name: 'ค้นหาสาร' })).toBeVisible()
  await phone.goBack()
  await phone.getByLabel('ปริมาณที่ใช้').fill('25')
  await phone.getByRole('button', { name: 'ถัดไป' }).click()
  await phone.getByRole('button', { name: 'ยืนยัน' }).click()
  await expect(phone.getByText('บันทึกแล้ว เหลือ 50 mL')).toBeVisible()

  // T3 เกินยอด: รายการไม่หาย
  await phone.getByRole('link', { name: 'บันทึกรายการใหม่' }).click()
  await phone.getByLabel('ปริมาณที่ใช้').fill('500')
  await phone.getByRole('button', { name: 'ถัดไป' }).click()
  await phone.getByRole('button', { name: 'ยืนยัน' }).click()
  await expect(phone.getByText('รอเจ้าหน้าที่นับ')).toBeVisible()

  // R4 ค้นหาแล้วเห็นยอดล่าสุด ที่เก็บ และสถานะไม่แน่นอน
  await phone.goto(`/?q=${encodeURIComponent(chemical)}`)
  await expect(phone.getByRole('listitem')).toContainText('เหลือ 50 mL · ตู้ A')
  await expect(phone.getByRole('listitem')).toContainText('ยอดยังไม่แน่นอน')

  // T4 เจ้าหน้าที่นับแล้วปิดรายการ
  await page.goto('/staff')
  await page.getByRole('link', { name: chemical }).click()
  await expect(page.getByText('แจ้งใช้ 500 mL')).toBeVisible()
  await page.getByLabel('ยอดที่นับได้').fill('60')
  await page.getByLabel('เหตุผล').fill('นับจริง')
  await page.getByRole('button', { name: 'บันทึกยอดที่นับ' }).click()
  await expect(page.getByText('ปรับยอดเป็น 60 แล้ว')).toBeVisible()
  await page.goto('/staff')
  await expect(page.getByRole('link', { name: chemical })).toHaveCount(0)
})

// ขวดเหมือนกันสองใบต้องได้ QR คนละอัน แม้กดย้อนกลับมาลงทะเบียนใบที่สอง
test('R1 ลงทะเบียนขวดเหมือนกันสองใบ', async ({ page }) => {
  const name = `ขวดเหมือนกัน ${run}`
  await staffPage(page)
  await addChemical(page, name)
  const first = await register(page, name)
  await page.goBack()
  expect(await register(page, name)).not.toBe(first)
})

test('R5 R6 ขวดหมดอายุขึ้นหน้าต้องดูแล และไม่ถูกนับในยอดรวม', async ({ page }) => {
  const name = `หมดอายุ ${run}`
  await staffPage(page)
  await addChemical(page, name, '50')
  await register(page, name, '2020-01-01')
  await page.getByRole('link', { name: 'ต้องดูแล' }).click()
  const expired = page.locator('section', { has: page.getByRole('heading', { name: 'หมดอายุแล้ว' }) })
  await expect(expired.getByRole('link', { name })).toBeVisible()
  await expect(page.getByText(`${name}: เหลือรวม 0 mL (เกณฑ์ 50)`)).toBeVisible()
})
