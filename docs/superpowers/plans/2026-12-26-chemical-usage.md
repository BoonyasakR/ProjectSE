# ระบบบันทึกการใช้สารเคมี Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** เว็บบนมือถือที่ให้คนหยิบสารสแกน QR แล้วบันทึกปริมาณที่ใช้ โดยยอดคงเหลือเปลี่ยนทันที และรายการที่ตัดยอดไม่ได้ไม่หายไป

**Architecture:** กฎเรื่องยอดและสิทธิ์อยู่ในฟังก์ชัน PostgreSQL ทั้งหมด หน้าเว็บ Next.js เรียกผ่าน Supabase และไม่แก้ตารางโดยตรง (ยกเว้นเพิ่มชนิดสาร ซึ่งมี RLS คุม) ทุกการเปลี่ยนยอดล็อกแถวของขวดก่อน จึงทำทีละรายการ

**Tech Stack:** Next.js 16, React 19, Supabase ในเครื่องผ่าน Docker (PostgreSQL 17, Auth), Vitest, Playwright, `qrcode`

**Spec:** [เอกสารออกแบบ](../specs/2026-12-26-chemical-usage-design.md)

## Global Constraints

- ข้อความที่ผู้ใช้เห็นเป็นภาษาไทย หน่วยเป็น `g` หรือ `mL` เท่านั้น
- ปริมาณมากกว่า 0 ทศนิยมไม่เกิน 3 ตำแหน่ง (ยอดที่นับได้เป็น 0 ได้)
- ใกล้หมดอายุ = เหลือไม่เกิน 30 วัน, หมดอายุ = เลยวันหมดอายุแล้ว, "วันนี้" ใช้เวลา Asia/Bangkok
- `movements` เพิ่มได้อย่างเดียว ยอดของขวดต้องเท่ากับผลรวม `delta` เสมอ
- การแจ้งใช้ถูกปฏิเสธเฉพาะเมื่อปริมาณผิดรูปแบบ ขวดหมดอายุที่ยังไม่ยืนยัน หรือข้อผิดพลาดของระบบ ถ้ายอดไม่พอต้องเก็บเป็นรายการรอนับ
- สิทธิ์บังคับในฐานข้อมูล การซ่อนปุ่มเป็นแค่ความสะดวก
- ไม่ทำ: ขอเบิกและอนุมัติ, จัดซื้อ, ของเสีย, SDS, แจ้งเตือนอีเมล/LINE, หลายแล็บ, ออฟไลน์
- ห้าม commit `.env.local` หรือ secret key
- รันเทสต์กับฐานข้อมูลในเครื่องเท่านั้น
- แต่ละ Task ทำบน branch ใหม่ที่แตกจาก `main` ชื่อ `task/<เลข>-<เรื่อง>` แล้วเปิด 1 PR ที่ปิด issue ของงานนั้น
- ใช้ Node.js 26 ทุกที่ กำหนดที่ `engines` ใน `package.json` ที่เดียว
- วันหมดอายุเป็นปี ค.ศ. 2000–2100 และชื่อสารห้ามซ้ำ (ไม่สนตัวพิมพ์และช่องว่างหัวท้าย)
- ทุกอย่างรันในเครื่องของเจ้าของโปรเจค ไม่ใช้ Supabase Cloud หรือ Vercel และไม่ต้องสมัครบัญชีเพิ่ม

## สถานะการตรวจโค้ดในแผน

โค้ดในแผนนี้ลองในโฟลเดอร์ชั่วคราวแล้ว:

| ส่วน | ผล |
|---|---|
| ฐานข้อมูลและฟังก์ชันช่วย | 67 เทสต์ผ่าน บน PostgreSQL 17 ธรรมดาที่จำลอง `auth` ของ Supabase |
| ตัวล็อกแถว | ลองถอดออกแล้ว T1 และ T2 ล้มทุกครั้ง (3 จาก 3) |
| ขวดซ้ำ, ปี พ.ศ., ชื่อสารซ้ำ, secret key | เทสต์ใหม่ล้ม 6 ข้อกับโค้ดก่อนแก้ และผ่านหลังแก้ |
| หน้าเว็บ | `next build` และตรวจชนิดข้อมูลผ่าน |
| งานที่ 1–2 กับ Supabase ในเครื่อง | 38 เทสต์ผ่าน และลองสิทธิ์กับการกดพร้อมกันผ่าน API จริงแล้ว |
| ล็อกอิน หน้าค้นหา และหน้าขวดกับ Supabase ในเครื่อง | ลองบนเบราว์เซอร์ขนาดจอมือถือและ Safari ใน iPhone จำลองแล้ว |
| หน้าเจ้าหน้าที่และหน้าต้องดูแล | ลองบนเบราว์เซอร์กับ Supabase ในเครื่องแล้ว |
| E2E | 3 ข้อผ่านในเครื่องและใน CI และล้มตรงจุดเมื่อใส่บั๊กกดย้อนกลับคืน |
| ล็อกอินและสแกนด้วยมือถือจริง | **ยังไม่ได้ทำ** เป็นข้อจำกัด ใช้ iPhone จำลองแทน |

## ส่วนที่เพิ่มจากเอกสารออกแบบ

- `containers.version` เพิ่มทุกครั้งที่ขวดมีรายการใหม่ ใช้จับว่ามีคนบันทึกระหว่างนับ
- รหัสรายการเดิมที่มากับขวดหรือปริมาณใหม่จะแจ้งข้อผิดพลาด ไม่เงียบ
- ลงทะเบียนด้วยรหัสเดิมแต่ข้อมูลใหม่จะแจ้งข้อผิดพลาด กันการได้ฉลากของขวดเก่าเมื่อกดย้อนกลับ
- นับขวดที่จำหน่ายออกแล้วได้ 0 ขวดยังคงสถานะจำหน่ายออก ถ้าได้มากกว่า 0 จึงกลับมาใช้งาน
- ไม่มีหน้าสมัครสมาชิก ผู้ดูแลสร้างบัญชีด้วยสคริปต์ และบัญชีใหม่เป็นผู้ใช้แล็บเสมอ

## File Structure

| ไฟล์ | หน้าที่ |
|---|---|
| `supabase/migrations/*_schema.sql` | ตาราง สิทธิ์ และลงทะเบียนขวด |
| `supabase/migrations/*_record_use.sql` | บันทึกการใช้ และแจ้งยอดไม่ตรง |
| `supabase/migrations/*_count.sql` | นับ ปรับยอด และจำหน่ายออก |
| `supabase/migrations/*_views.sql` | รายการขวด วันหมดอายุ และเหลือน้อย |
| `tests/db.ts`, `tests/check-db.ts` | ตัวช่วยเทสต์ฐานข้อมูล |
| `lib/supabase.ts`, `proxy.ts` | เชื่อม Supabase และบังคับล็อกอิน |
| `lib/amount.ts`, `lib/errors.ts`, `lib/safe-path.ts` | ฟังก์ชันช่วย |
| `app/action-form.tsx`, `app/container-item.tsx` | ส่วนหน้าจอที่ใช้ร่วมกัน |
| `app/c/[id]/` | หน้าของขวด (ปลายทางของ QR) |
| `app/staff/` | งานของเจ้าหน้าที่ |
| `app/alerts/page.tsx` | หมดอายุ และเหลือน้อย |
| `scripts/create-user.mjs` | สร้างบัญชี |
| `e2e/flow.spec.ts` | เทสต์ทั้งเส้นทางบนเบราว์เซอร์ |

---

### Task 1: โครงโปรเจค ตาราง สิทธิ์ และลงทะเบียนขวด (R1, T5, T6)

**Files:**
- Create: `.gitignore`, `.env.example`, `package.json`, `tsconfig.json`, `vitest.config.ts`
- Create: `supabase/config.jsonc` (สร้างด้วย CLI), `supabase/migrations/20261226000001_schema.sql`
- Test: `tests/check-db.ts`, `tests/db.ts`, `tests/register.test.ts`

**Interfaces:**
- Produces (SQL): `register_container(p_id uuid, p_chemical uuid, p_location text, p_expires_on date, p_amount numeric) → uuid`, `is_staff() → boolean`, `require_staff()`, `valid_amount(numeric) → boolean`
- Produces (เทสต์): `admin(sql, params)`, `as(userId, sql, params)`, `makeUser(role)`, `makeChemical(threshold)`, `makeContainer(staffId, {amount, expiresIn, chemicalId})`, `state(containerId)`, `collide(containerId, start)`

- [x] **Step 1: ไปที่ branch และเปิด Docker Desktop**

```bash
git switch main && git pull
git switch -c task/1-schema
docker info --format '{{.ServerVersion}}'
```

Expected: สองคำสั่งแรกผ่าน และแสดงเลขเวอร์ชันของ Docker ถ้าขึ้น `Cannot connect to the Docker daemon` ให้เปิด Docker Desktop ก่อน

- [x] **Step 2: สร้างไฟล์ตั้งค่า**

`.gitignore`:

```gitignore
node_modules/
.next/
next-env.d.ts
*.tsbuildinfo
.env*
!.env.example
supabase/.temp/
supabase/.branches/
test-results/
playwright-report/
```

`.env.example`:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
# ที่อยู่เว็บที่ฝังใน QR ถ้าจะสแกนด้วยมือถือต้องเป็นชื่อเครื่อง ไม่ใช่ localhost
SITE_URL=http://localhost:3000
# ใช้กับ scripts/create-user.mjs เท่านั้น
SUPABASE_SECRET_KEY=
```

`package.json` (ส่วนแพ็กเกจจะเพิ่มในขั้นถัดไป):

```json
{
  "name": "chemical-usage",
  "private": true,
  "type": "module",
  "engines": {
    "node": "26.x"
  },
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "test": "vitest run",
    "e2e": "playwright test",
    "env:local": "supabase status -o env --override-name api.url=NEXT_PUBLIC_SUPABASE_URL --override-name auth.publishable_key=NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY --override-name auth.secret_key=SUPABASE_SECRET_KEY | grep -E '^(NEXT_PUBLIC_SUPABASE_URL|NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY|SUPABASE_SECRET_KEY)=' > .env.local && echo SITE_URL=${SITE_URL:-http://localhost:3000} >> .env.local"
  }
}
```

`tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": [
      "dom",
      "dom.iterable",
      "esnext"
    ],
    "strict": true,
    "noEmit": true,
    "module": "esnext",
    "moduleResolution": "bundler",
    "resolveJsonModule": true,
    "isolatedModules": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "jsx": "react-jsx",
    "incremental": true,
    "plugins": [
      {
        "name": "next"
      }
    ],
    "paths": {
      "@/*": [
        "./*"
      ]
    },
    "allowJs": true
  },
  "include": [
    "next-env.d.ts",
    "**/*.ts",
    "**/*.tsx",
    ".next/types/**/*.ts",
    ".next/dev/types/**/*.ts"
  ],
  "exclude": [
    "node_modules"
  ]
}
```

`vitest.config.ts`:

```ts
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: { include: ['tests/**/*.test.ts'], globalSetup: ['tests/check-db.ts'], fileParallelism: false },
})
```


- [x] **Step 3: ติดตั้งแพ็กเกจและเริ่ม Supabase**

```bash
npm install next@16.5.3 react react-dom @supabase/ssr@0.12.7 @supabase/supabase-js@2.121.0 qrcode@1.5.4
npm install -D supabase@3.8.0 vitest@5.1.2 @playwright/test pg typescript @types/node @types/pg @types/qrcode @types/react @types/react-dom
npx supabase init
```

ใน `supabase/config.jsonc` ปิดการสมัครเอง โดยแก้บรรทัดใต้คำอธิบาย `Allow/disallow new user signups to your project`:

```jsonc
"enable_signup": false,
```

แก้เฉพาะตัวนี้ อย่าแก้ `enable_signup` ใต้หัวข้อ email เพราะจะปิดการล็อกอินด้วยอีเมล แล้วรัน:

```bash
npx supabase start
```

Expected: แสดง URL ของบริการในเครื่อง (ครั้งแรกดาวน์โหลดหลาย GB)

- [x] **Step 4: เขียนตัวช่วยและเทสต์ที่ยังไม่ผ่าน**

`tests/check-db.ts`:

```ts
import pg from 'pg'
import { DATABASE_URL } from './db'

export default async function setup() {
  const client = new pg.Client({ connectionString: DATABASE_URL })
  await client.connect().catch(() => {
    throw new Error('ต่อฐานข้อมูลไม่ได้ ให้รัน npx supabase start ก่อน')
  })
  await client.end()
}
```

`tests/db.ts`:

```ts
import { randomUUID } from 'node:crypto'
import pg from 'pg'

export const DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? 'postgresql://postgres:postgres@127.0.0.1:54322/postgres'

// เทสต์เขียนข้อมูลจริง จึงห้ามชี้ไปฐานข้อมูลที่ไม่ใช่ในเครื่อง
if (!['127.0.0.1', 'localhost'].includes(new URL(DATABASE_URL).hostname)) {
  throw new Error('เทสต์รันกับฐานข้อมูลในเครื่องเท่านั้น')
}

const pool = new pg.Pool({ connectionString: DATABASE_URL })

/** รัน SQL ด้วยสิทธิ์เจ้าของฐานข้อมูล ใช้เตรียมและตรวจข้อมูล */
export async function admin(sql: string, params: unknown[] = []) {
  return (await pool.query(sql, params)).rows
}

/** รัน SQL ในฐานะผู้ใช้ที่ล็อกอิน เหมือนที่ Supabase ทำ */
export async function as(userId: string, sql: string, params: unknown[] = []) {
  const client = await pool.connect()
  try {
    await client.query('begin')
    await client.query("select set_config('request.jwt.claims', $1, true)", [
      JSON.stringify({ sub: userId, role: 'authenticated' }),
    ])
    await client.query('set local role authenticated')
    const { rows } = await client.query(sql, params)
    await client.query('commit')
    return rows
  } catch (error) {
    await client.query('rollback')
    throw error
  } finally {
    client.release()
  }
}

/**
 * ล็อกขวดไว้ก่อน รอจนทุกคำขอมารอคิวครบ แล้วจึงปล่อยพร้อมกัน
 * ทำให้การชนกันเกิดแน่นอนทุกครั้ง ไม่ขึ้นกับจังหวะเวลา
 */
export async function collide<T>(containerId: string, start: () => Promise<T>[]) {
  const holder = await pool.connect()
  try {
    await holder.query('begin')
    await holder.query('select 1 from public.containers where id = $1 for update', [containerId])
    const running = start()
    const all = Promise.allSettled(running)
    for (let tries = 0; ; tries++) {
      const [{ waiting }] = await admin(
        `select count(*)::int as waiting from pg_stat_activity
         where datname = current_database() and wait_event_type = 'Lock'`,
      )
      if (waiting >= running.length) break
      if (tries > 200) throw new Error('คำขอไม่มารอคิวครบ')
      await new Promise((resolve) => setTimeout(resolve, 10))
    }
    await holder.query('commit')
    await all
    return await Promise.all(running)
  } finally {
    holder.release()
  }
}

/** รัน SQL ในบทบาทที่ไม่มีผู้ใช้: anon คือคนที่ไม่ล็อกอิน service_role คือ secret key */
export async function asRole(role: 'anon' | 'service_role', sql: string) {
  const client = await pool.connect()
  try {
    await client.query('begin')
    await client.query(`set local role ${role}`)
    return (await client.query(sql)).rows
  } finally {
    await client.query('rollback')
    client.release()
  }
}

export async function makeUser(role: 'lab_user' | 'staff') {
  const id = randomUUID()
  await admin('insert into auth.users (id, email) values ($1, $2)', [id, `${id}@example.test`])
  await admin('update public.profiles set role = $2 where id = $1', [id, role])
  return id
}

export async function makeChemical(threshold = 0) {
  const [row] = await admin(
    `insert into public.chemicals (name, unit, low_threshold)
     values ($1, 'mL', $2) returning id`,
    [`สารทดสอบ ${randomUUID()}`, threshold],
  )
  return row.id as string
}

/** expiresIn = จำนวนวันนับจากวันนี้ตามเวลาไทย */
export async function makeContainer(
  staffId: string,
  { amount = 100, expiresIn = 365, chemicalId = '' } = {},
) {
  const id = randomUUID()
  await as(
    staffId,
    `select public.register_container($1, $2, 'ตู้ A',
       (now() at time zone 'Asia/Bangkok')::date + $3::int, $4)`,
    [id, chemicalId || (await makeChemical()), expiresIn, amount],
  )
  return id
}

export async function state(containerId: string) {
  const [c] = await admin(
    `select balance::float, status, version,
       (select sum(delta)::float from public.movements where container_id = c.id) as ledger,
       (select count(*)::int from public.movements where container_id = c.id) as movements,
       (select coalesce(array_agg(claimed_amount::float), '{}') from public.count_requests
         where container_id = c.id and resolved_by is null) as pending
     from public.containers c where id = $1`,
    [containerId],
  )
  return c as {
    balance: number
    status: string
    version: number
    ledger: number
    movements: number
    pending: (number | null)[]
  }
}
```

`tests/register.test.ts`:

```ts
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
```


- [x] **Step 5: รันให้เห็นว่าไม่ผ่าน**

Run: `npx vitest run tests/register.test.ts`
Expected: FAIL มีข้อความ `relation "public.profiles" does not exist`

- [x] **Step 6: เขียน migration**

`supabase/migrations/20261226000001_schema.sql`:

```sql
create type public.app_role as enum ('lab_user', 'staff');
create type public.container_status as enum ('active', 'disposed');
create type public.movement_kind as enum ('receive', 'use', 'adjust', 'dispose');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete restrict,
  full_name text not null,
  role public.app_role not null default 'lab_user'
);

create table public.chemicals (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> ''),
  cas_number text,
  unit text not null check (unit in ('g', 'mL')),
  low_threshold numeric(12, 3) not null default 0 check (low_threshold >= 0 and low_threshold < 1e9)
);
-- ชื่อซ้ำจะทำให้ยอดรวมแยกกันและเตือนเหลือน้อยผิด
create unique index chemicals_name_key on public.chemicals (lower(btrim(name)));

-- version เพิ่มทุกครั้งที่ขวดมีรายการใหม่ ใช้จับว่ามีคนบันทึกระหว่างที่เจ้าหน้าที่กำลังนับ
create table public.containers (
  id uuid primary key,
  chemical_id uuid not null references public.chemicals (id),
  location text not null check (btrim(location) <> ''),
  -- ช่วงปีนี้กันการกรอกเป็น พ.ศ. (2570 จะไม่ถูกเตือนไปอีกหลายร้อยปี)
  expires_on date not null check (expires_on between '2000-01-01' and '2100-12-31'),
  balance numeric(12, 3) not null check (balance >= 0),
  status public.container_status not null default 'active',
  version integer not null default 1
);

create table public.movements (
  id uuid primary key,
  container_id uuid not null references public.containers (id),
  actor_id uuid not null references public.profiles (id),
  kind public.movement_kind not null,
  delta numeric(12, 3) not null,
  reason text,
  created_at timestamptz not null default now(),
  check (kind <> 'adjust' or btrim(coalesce(reason, '')) <> '')
);
create index on public.movements (container_id, created_at desc);

create table public.count_requests (
  id uuid primary key,
  container_id uuid not null references public.containers (id),
  reporter_id uuid not null references public.profiles (id),
  claimed_amount numeric(12, 3) check (claimed_amount > 0),
  created_at timestamptz not null default now(),
  resolved_by uuid references public.movements (id)
);
create index on public.count_requests (container_id) where resolved_by is null;

-- บัญชีใหม่เป็นผู้ใช้แล็บเสมอ ห้ามอ่านบทบาทจาก metadata เพราะผู้ใช้แก้เองได้
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', new.email, 'ไม่มีชื่อ'));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'staff')
$$;

create function public.require_staff() returns void
language plpgsql stable set search_path = '' as $$
begin
  if not public.is_staff() then raise exception 'STAFF_ONLY'; end if;
end $$;

-- ไม่รับค่าติดลบ, NaN, Infinity, เกินขนาดคอลัมน์ หรือทศนิยมเกิน 3 ตำแหน่ง
create function public.valid_amount(x numeric) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(x >= 0 and x < 1e9 and x = round(x, 3), false)
$$;

create function public.register_container(
  p_id uuid, p_chemical uuid, p_location text, p_expires_on date, p_amount numeric
) returns uuid language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_staff();
  if p_expires_on is null then raise exception 'EXPIRY_REQUIRED'; end if;
  if p_expires_on not between '2000-01-01' and '2100-12-31' then
    raise exception 'EXPIRY_OUT_OF_RANGE';
  end if;
  if not public.valid_amount(p_amount) or p_amount = 0 then raise exception 'INVALID_AMOUNT'; end if;

  insert into public.containers (id, chemical_id, location, expires_on, balance)
  values (p_id, p_chemical, p_location, p_expires_on, p_amount)
  on conflict (id) do nothing;
  if found then
    insert into public.movements (id, container_id, actor_id, kind, delta)
    values (p_id, p_id, auth.uid(), 'receive', p_amount);
  -- ส่งซ้ำด้วยข้อมูลเดิมคืนขวดเดิม แต่ข้อมูลใหม่ต้องไม่ถูกทิ้งเงียบ ๆ
  elsif not exists (
    select 1 from public.containers c join public.movements m on m.id = c.id
    where c.id = p_id and c.chemical_id = p_chemical and c.location = p_location
      and c.expires_on = p_expires_on and m.delta = p_amount and m.actor_id = auth.uid()
  ) then
    raise exception 'ID_REUSED';
  end if;
  return p_id;
end $$;

alter table public.profiles enable row level security;
alter table public.chemicals enable row level security;
alter table public.containers enable row level security;
alter table public.movements enable row level security;
alter table public.count_requests enable row level security;

create policy read_profiles on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_staff()));
create policy read_chemicals on public.chemicals for select to authenticated using (true);
create policy add_chemicals on public.chemicals for insert to authenticated
  with check ((select public.is_staff()));
create policy read_containers on public.containers for select to authenticated using (true);
create policy read_movements on public.movements for select to authenticated
  using (actor_id = (select auth.uid()) or (select public.is_staff()));
create policy read_count_requests on public.count_requests for select to authenticated
  using (reporter_id = (select auth.uid()) or (select public.is_staff()));

-- เขียนข้อมูลได้ผ่านฟังก์ชันเท่านั้น ยกเว้นเพิ่มชนิดสารซึ่งมี policy คุม
-- secret key ก็ห้ามแก้ประวัติ จึงถอนสิทธิ์ service_role ด้วย
revoke all on all tables in schema public from anon, authenticated, service_role;
grant select on all tables in schema public to authenticated;
grant insert on public.chemicals to authenticated;
grant select, update on public.profiles to service_role; -- scripts/create-user.mjs ใช้ตั้งบทบาท
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.is_staff(),
  public.register_container(uuid, uuid, text, date, numeric) to authenticated;
```


- [x] **Step 7: รันให้ผ่าน**

Run: `npx supabase db reset && npx vitest run tests/register.test.ts`
Expected: `24 passed` (`db reset` ล้างข้อมูลและบัญชีทั้งหมดในเครื่อง)

- [x] **Step 8: Commit**

```bash
git add .gitignore .env.example package.json package-lock.json tsconfig.json vitest.config.ts supabase tests docs
git commit -m "feat: add schema, roles and container registration"
```

---

### Task 2: บันทึกการใช้ (R2, R8, T1, T2, T3)

**Files:**
- Create: `supabase/migrations/20261226000002_record_use.sql`
- Test: `tests/use.test.ts`

**Interfaces:**
- Consumes: `valid_amount`, ตารางจาก Task 1, ตัวช่วยใน `tests/db.ts`
- Produces: `record_use(p_id uuid, p_container uuid, p_amount numeric, p_confirm_expired boolean) → jsonb` ได้ `{outcome: 'recorded' | 'pending', balance: number}`, `report_mismatch(p_id uuid, p_container uuid) → void`, `bangkok_today() → date`

- [x] **Step 1: เขียนเทสต์ที่ยังไม่ผ่าน**

`tests/use.test.ts`:

```ts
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
```


- [x] **Step 2: รันให้เห็นว่าไม่ผ่าน**

Run: `npx vitest run tests/use.test.ts`
Expected: `14 failed` มีข้อความ `function public.record_use(...) does not exist`

- [x] **Step 3: เขียน migration**

`supabase/migrations/20261226000002_record_use.sql`:

```sql
create function public.bangkok_today() returns date
language sql stable set search_path = '' as $$
  select (now() at time zone 'Asia/Bangkok')::date
$$;

create function public.record_use(
  p_id uuid, p_container uuid, p_amount numeric, p_confirm_expired boolean default false
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  c public.containers;
  m public.movements;
  r public.count_requests;
begin
  if auth.uid() is null then raise exception 'NOT_SIGNED_IN'; end if;
  if not public.valid_amount(p_amount) or p_amount = 0 then raise exception 'INVALID_AMOUNT'; end if;

  -- ล็อกขวดก่อนอ่านยอด รายการของขวดเดียวกันจึงทำทีละรายการ
  select * into c from public.containers where id = p_container for update;
  if not found then raise exception 'CONTAINER_NOT_FOUND'; end if;

  -- ส่งซ้ำ: คืนผลเดิม แต่ถ้ารหัสเดิมมากับข้อมูลใหม่ต้องไม่เงียบ
  select * into m from public.movements where id = p_id;
  if found then
    if m.container_id <> p_container or m.actor_id <> auth.uid() or m.delta <> -p_amount then
      raise exception 'ID_REUSED';
    end if;
    return jsonb_build_object('outcome', 'recorded', 'balance', c.balance);
  end if;
  select * into r from public.count_requests where id = p_id;
  if found then
    if r.container_id <> p_container or r.reporter_id <> auth.uid()
       or r.claimed_amount is distinct from p_amount then
      raise exception 'ID_REUSED';
    end if;
    return jsonb_build_object('outcome', 'pending', 'balance', c.balance);
  end if;

  if c.expires_on < public.bangkok_today() and not coalesce(p_confirm_expired, false) then
    raise exception 'EXPIRED_NEEDS_CONFIRM';
  end if;

  if c.status = 'disposed' or p_amount > c.balance then
    insert into public.count_requests (id, container_id, reporter_id, claimed_amount)
    values (p_id, p_container, auth.uid(), p_amount);
    update public.containers set version = version + 1 where id = p_container;
    return jsonb_build_object('outcome', 'pending', 'balance', c.balance);
  end if;

  insert into public.movements (id, container_id, actor_id, kind, delta)
  values (p_id, p_container, auth.uid(), 'use', -p_amount);
  update public.containers set balance = balance - p_amount, version = version + 1
  where id = p_container;
  return jsonb_build_object('outcome', 'recorded', 'balance', c.balance - p_amount);
end $$;

create function public.report_mismatch(p_id uuid, p_container uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'NOT_SIGNED_IN'; end if;
  perform 1 from public.containers where id = p_container for update;
  if not found then raise exception 'CONTAINER_NOT_FOUND'; end if;
  insert into public.count_requests (id, container_id, reporter_id)
  values (p_id, p_container, auth.uid()) on conflict (id) do nothing;
  if found then
    update public.containers set version = version + 1 where id = p_container;
  -- ส่งซ้ำระหว่างรอนับไม่เป็นไร แต่ถ้านับไปแล้วหรือเป็นขวดอื่น ต้องไม่ตอบว่าเก็บแล้ว
  elsif not exists (
    select 1 from public.count_requests
    where id = p_id and container_id = p_container and reporter_id = auth.uid()
      and claimed_amount is null and resolved_by is null
  ) then
    raise exception 'ID_REUSED';
  end if;
end $$;

revoke execute on function public.bangkok_today(),
  public.record_use(uuid, uuid, numeric, boolean),
  public.report_mismatch(uuid, uuid) from public, anon, authenticated;
grant execute on function public.bangkok_today(),
  public.record_use(uuid, uuid, numeric, boolean),
  public.report_mismatch(uuid, uuid) to authenticated;
```


- [x] **Step 4: รันให้ผ่าน**

Run: `npx supabase db reset && npx vitest run tests/use.test.ts`
Expected: `14 passed`

- [x] **Step 5: พิสูจน์ว่าเทสต์จับการชนกันได้**

ลบ `for update` ตัวแรกใน `record_use` ชั่วคราว แล้วรันคำสั่งใน Step 4 ซ้ำ
Expected: `3 failed` (T1 และ T2) จากนั้นใส่กลับและรันอีกครั้งให้ได้ `14 passed` เก็บภาพผลทั้งสองรอบไว้ใส่รายงาน

- [x] **Step 6: Commit**

```bash
git add supabase tests
git commit -m "feat: record usage without losing over-balance claims"
```

---

### Task 3: นับ ปรับยอด และจำหน่ายออก (R7, T4, T6)

**Files:**
- Create: `supabase/migrations/20261226000003_count.sql`
- Test: `tests/count.test.ts`

**Interfaces:**
- Consumes: `require_staff`, `valid_amount`, `record_use`
- Produces: `count_container(p_id uuid, p_container uuid, p_counted numeric, p_reason text, p_version integer) → numeric`, `dispose_container(p_id uuid, p_container uuid) → void`

- [x] **Step 1: เขียนเทสต์ที่ยังไม่ผ่าน**

`tests/count.test.ts`:

```ts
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
```


- [x] **Step 2: รันให้เห็นว่าไม่ผ่าน**

Run: `npx vitest run tests/count.test.ts`
Expected: `9 failed` มีข้อความ `function public.count_container(...) does not exist`

- [x] **Step 3: เขียน migration**

`supabase/migrations/20261226000003_count.sql`:

```sql
-- เก็บเลขที่นับได้ไว้ด้วย เพราะ delta อย่างเดียวบอกไม่ได้ว่าการส่งซ้ำเป็นผลนับเดิมหรือไม่
alter table public.movements add column counted numeric(12, 3);

create function public.count_container(
  p_id uuid, p_container uuid, p_counted numeric, p_reason text, p_version integer
) returns numeric language plpgsql security definer set search_path = '' as $$
declare
  c public.containers;
  m public.movements;
begin
  perform public.require_staff();
  if not public.valid_amount(p_counted) then raise exception 'INVALID_AMOUNT'; end if;
  if btrim(coalesce(p_reason, '')) = '' then raise exception 'REASON_REQUIRED'; end if;

  select * into c from public.containers where id = p_container for update;
  if not found then raise exception 'CONTAINER_NOT_FOUND'; end if;

  -- ส่งซ้ำ: คืนยอดปัจจุบัน แต่ถ้ารหัสเดิมมากับผลนับใหม่ต้องไม่เงียบ
  select * into m from public.movements where id = p_id;
  if found then
    if m.container_id <> p_container or m.actor_id <> auth.uid()
       or m.counted is distinct from p_counted or m.reason is distinct from btrim(p_reason) then
      raise exception 'ID_REUSED';
    end if;
    return c.balance;
  end if;

  if c.version is distinct from p_version then raise exception 'CHANGED_WHILE_COUNTING'; end if;

  -- ยอดที่นับได้รวมการหยิบที่แจ้งไว้แล้ว จึงบันทึกแค่ส่วนต่าง ไม่ตัด claimed_amount ซ้ำ
  insert into public.movements (id, container_id, actor_id, kind, delta, reason, counted)
  values (p_id, p_container, auth.uid(), 'adjust', p_counted - c.balance, btrim(p_reason), p_counted);
  update public.count_requests set resolved_by = p_id
  where container_id = p_container and resolved_by is null;
  update public.containers
  set balance = p_counted,
      version = version + 1,
      status = case when p_counted > 0 then 'active' else status end
  where id = p_container;
  return p_counted;
end $$;

create function public.dispose_container(p_id uuid, p_container uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  c public.containers;
  m public.movements;
begin
  perform public.require_staff();
  select * into c from public.containers where id = p_container for update;
  if not found then raise exception 'CONTAINER_NOT_FOUND'; end if;
  -- ดูรหัสก่อนสถานะ เพราะขวดอาจกลับมาใช้งานแล้วก่อนที่คำสั่งเดิมจะส่งซ้ำมาถึง
  select * into m from public.movements where id = p_id;
  if found then
    if m.container_id <> p_container or m.actor_id <> auth.uid() or m.kind <> 'dispose' then
      raise exception 'ID_REUSED';
    end if;
    return;
  end if;
  if c.status = 'disposed' then return; end if;
  insert into public.movements (id, container_id, actor_id, kind, delta)
  values (p_id, p_container, auth.uid(), 'dispose', -c.balance);
  update public.containers set balance = 0, status = 'disposed', version = version + 1
  where id = p_container;
end $$;

revoke execute on function public.count_container(uuid, uuid, numeric, text, integer),
  public.dispose_container(uuid, uuid) from public, anon, authenticated;
grant execute on function public.count_container(uuid, uuid, numeric, text, integer),
  public.dispose_container(uuid, uuid) to authenticated;
```


- [x] **Step 4: รันให้ผ่าน**

Run: `npx supabase migration up && npx vitest run tests/count.test.ts`
Expected: `9 passed`

- [x] **Step 5: Commit**

```bash
git add supabase tests
git commit -m "feat: count, adjust and dispose containers"
```

---

### Task 4: รายการขวด วันหมดอายุ และเหลือน้อย (R4, R5, R6)

**Files:**
- Create: `supabase/migrations/20261226000004_views.sql`
- Test: `tests/views.test.ts`

**Interfaces:**
- Consumes: `bangkok_today`, `record_use`
- Produces: view `container_list` (`id, chemical_id, name, cas_number, unit, location, expires_on, balance, status, version, uncertain, expiry`) โดย `expiry` เป็น `expired | soon | ok`, view `low_stock` (`id, name, unit, low_threshold, total, uncertain`)

- [x] **Step 1: เขียนเทสต์ที่ยังไม่ผ่าน**

`tests/views.test.ts`:

```ts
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
```


- [x] **Step 2: รันให้เห็นว่าไม่ผ่าน**

Run: `npx vitest run tests/views.test.ts`
Expected: `9 failed` มีข้อความ `relation "public.container_list" does not exist`

- [x] **Step 3: เขียน migration**

`supabase/migrations/20261226000004_views.sql`:

```sql
-- ผู้ใช้แล็บอ่านรายการรอนับของคนอื่นไม่ได้ แต่ต้องรู้ว่ายอดยังไม่แน่นอน จึงเปิดเผยแค่ true/false
create function public.has_pending_count(p_container uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.count_requests where container_id = p_container and resolved_by is null
  )
$$;

create view public.container_list with (security_invoker = true) as
select c.id, c.chemical_id, ch.name, ch.cas_number, ch.unit, c.location, c.expires_on,
  c.balance, c.status, c.version,
  public.has_pending_count(c.id) as uncertain,
  case
    when c.expires_on < public.bangkok_today() then 'expired'
    when c.expires_on <= public.bangkok_today() + 30 then 'soon'
    else 'ok'
  end as expiry
from public.containers c
join public.chemicals ch on ch.id = c.chemical_id;

create view public.low_stock with (security_invoker = true) as
select ch.id, ch.name, ch.unit, ch.low_threshold,
  coalesce(sum(l.balance), 0) as total,
  coalesce(bool_or(l.uncertain), false) as uncertain
from public.chemicals ch
left join public.container_list l
  on l.chemical_id = ch.id and l.status = 'active' and l.expiry <> 'expired'
group by ch.id
having coalesce(sum(l.balance), 0) < ch.low_threshold;

revoke all on public.container_list, public.low_stock from anon, authenticated;
grant select on public.container_list, public.low_stock to authenticated;
revoke execute on function public.has_pending_count(uuid) from public, anon, authenticated;
grant execute on function public.has_pending_count(uuid) to authenticated;
```


- [x] **Step 4: รันเทสต์ทั้งหมดให้ผ่าน**

Run: `npx supabase migration up && npm test`
Expected: `56 passed`

- [x] **Step 5: Commit**

```bash
git add supabase tests
git commit -m "feat: add expiry and low-stock views"
```

---

### Task 5: ล็อกอิน หน้าค้นหา และลองบนมือถือ (R4)

เมนูในขั้นนี้มีลิงก์ไปหน้าที่จะสร้างใน Task 6–8 จึงยังขึ้น 404 ได้

**Files:**
- Create: `lib/safe-path.ts`, `lib/supabase.ts`, `proxy.ts`, `scripts/create-user.mjs`
- Create: `app/globals.css`, `app/layout.tsx`, `app/actions.ts`, `app/action-form.tsx`, `app/login/page.tsx`, `app/container-item.tsx`, `app/page.tsx`
- Test: `tests/safe-path.test.ts`

**Interfaces:**
- Consumes: `is_staff`, `container_list`
- Produces: `db()`, `requireStaff()`, `must(result)`, type `Container` จาก `@/lib/supabase`; type `FormState = {error?: string; done?: string}` จาก `app/actions.ts`; `<ActionForm action submit>`; `<Badges c>`, `<ContainerItem c>`

- [x] **Step 1: เขียนเทสต์ที่ยังไม่ผ่าน**

`tests/safe-path.test.ts`:

```ts
import { expect, it } from 'vitest'
import { safePath } from '../lib/safe-path'

it.each([
  ['/c/1?x=2', '/c/1?x=2'],
  ['//evil.test', '/'],
  ['/\\evil.test', '/'],
  ['https://evil.test', '/'],
  ['/..//evil.test', '/'],
  ['/.//evil.test', '/'],
  [null, '/'],
])('safePath(%j) = %j', (path, value) => expect(safePath(path)).toBe(value))
```


- [x] **Step 2: รันให้เห็นว่าไม่ผ่าน**

Run: `npx vitest run tests/safe-path.test.ts`
Expected: FAIL หาไฟล์ `../lib/safe-path` ไม่เจอ

- [x] **Step 3: เขียนส่วนเชื่อมต่อและล็อกอิน**

`lib/safe-path.ts`:

```ts
/** ยอมเฉพาะเส้นทางในเว็บเรา กันลิงก์ล็อกอินที่พาไปเว็บอื่น */
export function safePath(path: unknown): string {
  if (typeof path !== 'string' || !path.startsWith('/')) return '/'
  const url = new URL(path, 'http://local.invalid')
  // '/..//evil.test' ผ่านการเช็ก origin แต่ pathname ที่ได้คือ '//evil.test' ซึ่งพาไปเว็บอื่น
  if (url.origin !== 'http://local.invalid' || url.pathname.startsWith('//')) return '/'
  return url.pathname + url.search
}
```

`lib/supabase.ts`:

```ts
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'

export async function db() {
  const store = await cookies()
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => store.getAll(),
        setAll: (items) => {
          try {
            items.forEach(({ name, value, options }) => store.set(name, value, options))
          } catch {
            // หน้าเว็บเขียนคุกกี้ไม่ได้ proxy.ts ต่ออายุให้แล้ว
          }
        },
      },
    },
  )
}

/** ใช้ซ่อนหน้าจอเท่านั้น สิทธิ์จริงบังคับในฐานข้อมูล */
export async function requireStaff() {
  const supabase = await db()
  const { data } = await supabase.rpc('is_staff')
  if (!data) redirect('/')
  return supabase
}

/** ถ้าอ่านข้อมูลไม่ได้ต้องแสดงข้อผิดพลาด ไม่ใช่แสดงว่าไม่มีข้อมูล */
export function must<T>({ data, error }: { data: T; error: { message: string } | null }) {
  if (error) throw new Error(error.message)
  return data as NonNullable<T>
}

export type Container = {
  id: string
  name: string
  cas_number: string | null
  unit: string
  location: string
  expires_on: string
  balance: number
  status: 'active' | 'disposed'
  version: number
  uncertain: boolean
  expiry: 'expired' | 'soon' | 'ok'
}
```

`proxy.ts`:

```ts
import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request })
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (items) => {
          items.forEach(({ name, value }) => request.cookies.set(name, value))
          response = NextResponse.next({ request })
          items.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
        },
      },
    },
  )
  const { data } = await supabase.auth.getClaims()
  if (!data && request.nextUrl.pathname !== '/login') {
    const url = new URL('/login', request.url)
    url.searchParams.set('next', request.nextUrl.pathname + request.nextUrl.search)
    return NextResponse.redirect(url)
  }
  return response
}

export const config = { matcher: ['/((?!_next/|favicon.ico).*)'] }
```

`app/actions.ts`:

```ts
'use server'

import { redirect } from 'next/navigation'
import { safePath } from '@/lib/safe-path'
import { db } from '@/lib/supabase'

export type FormState = { error?: string; done?: string }

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
  const supabase = await db()
  const { error } = await supabase.auth.signInWithPassword({
    email: String(form.get('email')),
    password: String(form.get('password')),
  })
  if (error?.code === 'invalid_credentials') return { error: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง' }
  if (error) return { error: 'ระบบไม่พร้อมใช้งาน ลองใหม่ภายหลังหรือแจ้งผู้ดูแล' }
  redirect(safePath(form.get('next')))
}

export async function signOut() {
  await (await db()).auth.signOut({ scope: 'local' })
  redirect('/login')
}
```

`app/action-form.tsx`:

```tsx
'use client'

import { startTransition, useActionState, type ReactNode } from 'react'
import type { FormState } from './actions'

type Action = (state: FormState, form: FormData) => Promise<FormState>

/** ฟอร์มที่แสดงผลลัพธ์ และเก็บค่าที่กรอกไว้เมื่อผิดพลาดหรือเน็ตหลุด */
export function ActionForm({
  action,
  submit,
  children,
}: {
  action: Action
  submit: string
  children?: ReactNode
}) {
  const [state, run, pending] = useActionState(async (previous: FormState, form: FormData) => {
    try {
      return await action(previous, form)
    } catch (error) {
      // redirect() ของ Next ทำงานด้วยการ throw จึงต้องปล่อยผ่าน
      const digest = (error as { digest?: unknown } | null)?.digest
      if (typeof digest === 'string' && digest.startsWith('NEXT_')) throw error
      return { error: 'ส่งไม่สำเร็จ กดอีกครั้งได้ ระบบจะไม่บันทึกซ้ำ' }
    }
  }, {})

  if (state.done) return <p role="status">{state.done}</p>
  return (
    <form
      className="stack"
      // ถ้ากดก่อน JavaScript โหลดเสร็จ รหัสผ่านต้องไม่ไปโผล่ใน URL
      method="post"
      onSubmit={(event) => {
        event.preventDefault()
        const form = new FormData(event.currentTarget)
        startTransition(() => run(form))
      }}
    >
      {children}
      {state.error && (
        <p role="alert" className="bad">
          {state.error}
        </p>
      )}
      <button disabled={pending}>{submit}</button>
    </form>
  )
}
```

`app/login/page.tsx`:

```tsx
import { ActionForm } from '../action-form'
import { signIn } from '../actions'

export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>
}) {
  const { next } = await searchParams
  return (
    <>
      <h1>เข้าสู่ระบบ</h1>
      <ActionForm action={signIn} submit="เข้าสู่ระบบ">
        <input type="hidden" name="next" value={next ?? '/'} />
        <label>
          อีเมล
          <input name="email" type="email" autoComplete="username" required />
        </label>
        <label>
          รหัสผ่าน
          <input name="password" type="password" autoComplete="current-password" required />
        </label>
      </ActionForm>
    </>
  )
}
```


- [x] **Step 4: เขียนหน้าหลัก**

`app/globals.css`:

```css
:root { color-scheme: light; --line: #c9ced6; --main: #0b5cad; --warn: #8a4b00; --bad: #b00020; }
* { box-sizing: border-box; }
body { margin: 0 auto; max-width: 44rem; padding: 1rem; font: 1rem/1.6 system-ui, sans-serif; color: #1a1d21; overflow-wrap: anywhere; }
nav { display: flex; flex-wrap: wrap; gap: 1rem; align-items: center; border-bottom: 1px solid var(--line); padding-bottom: .5rem; }
nav form { margin-left: auto; }
a { color: var(--main); }
/* minmax(0, 1fr) กันชื่อสารยาว ๆ ดันช่องกรอกล้นจอมือถือ */
form.stack { display: grid; grid-template-columns: minmax(0, 1fr); gap: .75rem; }
label { display: grid; grid-template-columns: minmax(0, 1fr); gap: .25rem; }
label.check { display: flex; gap: .5rem; align-items: center; }
input, select, button { font: inherit; min-height: 2.75rem; padding: .5rem .75rem; border: 1px solid #757c87; border-radius: .375rem; }
label.check input { min-height: 0; width: 1.25rem; height: 1.25rem; }
button { background: var(--main); border-color: var(--main); color: #fff; cursor: pointer; }
button.plain { background: #fff; color: var(--main); }
button:disabled { opacity: .6; cursor: wait; }
ul.list { list-style: none; padding: 0; }
ul.list > li { border-bottom: 1px solid var(--line); padding: .75rem 0; }
.balance { font-size: 1.75rem; font-weight: 700; }
.warn { color: var(--warn); }
.bad { color: var(--bad); }
.label { text-align: center; }
@media print { nav, .no-print { display: none; } }
```

`app/layout.tsx`:

```tsx
import type { Metadata } from 'next'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { db } from '@/lib/supabase'
import { signOut } from './actions'
import './globals.css'

export const metadata: Metadata = { title: 'บันทึกการใช้สารเคมี' }

export default async function Layout({ children }: { children: ReactNode }) {
  const supabase = await db()
  const { data: auth } = await supabase.auth.getClaims()
  const { data: staff } = auth ? await supabase.rpc('is_staff') : { data: false }
  return (
    <html lang="th">
      <body>
        {auth && (
          <nav>
            <Link href="/">ค้นหาสาร</Link>
            <Link href="/alerts">ต้องดูแล</Link>
            {staff && <Link href="/staff">รอนับ</Link>}
            {staff && <Link href="/staff/register">ลงทะเบียนขวด</Link>}
            <form action={signOut}>
              <button className="plain">ออกจากระบบ</button>
            </form>
          </nav>
        )}
        <main>{children}</main>
      </body>
    </html>
  )
}
```

`app/container-item.tsx`:

```tsx
import Link from 'next/link'
import type { Container } from '@/lib/supabase'

export function Badges({ c }: { c: Pick<Container, 'status' | 'expiry' | 'uncertain'> }) {
  return (
    <>
      {c.status === 'disposed' && <strong className="bad"> จำหน่ายออกแล้ว</strong>}
      {c.expiry === 'expired' && <strong className="bad"> หมดอายุแล้ว</strong>}
      {c.expiry === 'soon' && <strong className="warn"> ใกล้หมดอายุ</strong>}
      {c.uncertain && <strong className="warn"> ยอดยังไม่แน่นอน</strong>}
    </>
  )
}

export function ContainerItem({ c }: { c: Container }) {
  return (
    <li>
      <Link href={`/c/${c.id}`}>{c.name}</Link>
      <Badges c={c} />
      <br />
      เหลือ {c.balance} {c.unit} · {c.location} · หมดอายุ {c.expires_on}
    </li>
  )
}
```

`app/page.tsx`:

```tsx
import { db, must, type Container } from '@/lib/supabase'
import { ContainerItem } from './container-item'

export default async function Search({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = String((await searchParams).q ?? '').trim()
  const supabase = await db()
  // ponytail: แสดงสูงสุด 100 ขวด เพิ่มการแบ่งหน้าเมื่อแล็บมีมากกว่านี้
  let query = supabase
    .from('container_list')
    .select('*')
    .eq('status', 'active')
    .order('name')
    .order('expires_on')
    .limit(100)
  if (q) query = query.ilike('name', `%${q.replace(/[\\%_]/g, '\\$&')}%`)
  const containers = must(await query) as Container[]
  return (
    <>
      <h1>ค้นหาสาร</h1>
      <form className="stack">
        <label>
          ชื่อสาร
          <input name="q" type="search" defaultValue={q} />
        </label>
        <button>ค้นหา</button>
      </form>
      {containers.length === 0 && <p>ไม่พบขวดที่ใช้งานอยู่</p>}
      {containers.length === 100 && <p>แสดง 100 ขวดแรก พิมพ์ชื่อสารเพื่อค้นให้แคบลง</p>}
      <ul className="list">
        {containers.map((c) => (
          <ContainerItem key={c.id} c={c} />
        ))}
      </ul>
    </>
  )
}
```


- [x] **Step 5: เขียนสคริปต์สร้างบัญชี**

`scripts/create-user.mjs`:

```js
// ใช้: USER_PASSWORD=... node --env-file=.env.local scripts/create-user.mjs <email> <ชื่อ> <lab_user|staff>
import { createClient } from '@supabase/supabase-js'

const [email, fullName, role] = process.argv.slice(2)
const password = process.env.USER_PASSWORD
if (!email || !fullName || !['lab_user', 'staff'].includes(role) || !password) {
  console.error('ต้องมี USER_PASSWORD, อีเมล, ชื่อ และบทบาท lab_user หรือ staff')
  process.exit(1)
}
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SECRET_KEY,
  { auth: { persistSession: false } },
)
const { data, error } = await supabase.auth.admin.createUser({
  email,
  password,
  email_confirm: true,
  user_metadata: { full_name: fullName },
})
if (error) throw error
const { error: roleError } = await supabase
  .from('profiles')
  .update({ role })
  .eq('id', data.user.id)
if (roleError) throw roleError
console.log(`สร้าง ${email} (${role}) แล้ว`)
```


- [x] **Step 6: สร้าง `.env.local` จาก Supabase ในเครื่อง**

คำสั่งนี้เขียนทับ `.env.local` เดิม

```bash
npm run env:local
grep -c = .env.local
```

Expected: `4`

- [x] **Step 7: ตรวจ**

Run: `npx vitest run tests/safe-path.test.ts && npm run build`
Expected: `7 passed` และ `Compiled successfully`

สร้างบัญชีทดสอบ (คำสั่งจะถามรหัสผ่าน) แล้วเปิดเว็บ:

```bash
read -rs "USER_PASSWORD?รหัสผ่าน: " && export USER_PASSWORD && node --env-file=.env.local scripts/create-user.mjs staff@example.test "เจ้าหน้าที่ทดสอบ" staff; unset USER_PASSWORD
```

```bash
npm run dev
```

Expected: เปิด `http://localhost:3000` แล้วถูกพาไปหน้าล็อกอิน เมื่อล็อกอินจะเห็นหน้าค้นหาพร้อมเมนู "รอนับ" และ "ลงทะเบียนขวด"

- [x] **Step 8: Commit**

```bash
git add app lib proxy.ts scripts tests tsconfig.json
git commit -m "feat: add sign-in and chemical search"
```

- [x] **Step 9: ลองล็อกอินบน iPhone จำลอง**

> เปลี่ยนเกณฑ์เมื่อ 28 ธ.ค. 2569: ล็อกอินบน Safari ใน iPhone จำลองผ่าน `localhost` ได้แล้ว ขั้นตอนข้างล่างสำหรับมือถือจริงยังไม่ได้ทำ

ทำตั้งแต่ตอนนี้เพื่อให้รู้ปัญหาก่อนใกล้ส่ง ปิด `npm run dev` ก่อน แล้วต่อมือถือกับ Wi-Fi เดียวกับเครื่องนี้

```bash
SITE_URL=http://$(scutil --get LocalHostName).local:3000 npm run env:local
```

```bash
npm run build && npm run start
```

เปิด `http://<ชื่อเครื่อง>.local:3000` บนมือถือ (ดูชื่อเครื่องด้วย `scutil --get LocalHostName`) ถ้า macOS ถามเรื่องรับการเชื่อมต่อ ให้กดอนุญาต

Expected: ล็อกอินได้และเห็นหน้าค้นหา ถ้าเปิดไม่ได้ ให้ปล่อยฮอตสปอตจากมือถือแล้วต่อเครื่องนี้แทน เพราะ Wi-Fi มหาวิทยาลัยบางที่กันไม่ให้อุปกรณ์คุยกัน

---

### Task 6: หน้าของขวดและบันทึกการใช้ (R2, R3, R8)

**Files:**
- Create: `lib/amount.ts`, `lib/errors.ts`, `app/c/[id]/actions.ts`, `app/c/[id]/use-form.tsx`, `app/c/[id]/page.tsx`
- Test: `tests/amount.test.ts`

**Interfaces:**
- Consumes: `record_use`, `report_mismatch`, `db`, `must`, `Container`, `ActionForm`, `Badges`
- Produces: `parseAmount(text, {allowZero}) → number | null`, `balanceAfter(balance, amount) → number | null`, `errorText(code) → string`, เส้นทาง `/c/<id>`

- [x] **Step 1: เขียนเทสต์ที่ยังไม่ผ่าน**

`tests/amount.test.ts`:

```ts
import { expect, it } from 'vitest'
import { balanceAfter, parseAmount } from '../lib/amount'

it.each([
  ['25', 25],
  ['0.125', 0.125],
  ['0', null],
  ['-5', null],
  ['1e3', null],
  ['0.0001', null],
  ['', null],
])('parseAmount(%j) = %j', (text, value) => expect(parseAmount(text)).toBe(value))

it('ผลนับเป็น 0 ได้', () => expect(parseAmount('0', { allowZero: true })).toBe(0))

it('คำนวณยอดหลังใช้', () => {
  expect(balanceAfter(100, 25)).toBe(75)
  expect(balanceAfter(0.3, 0.1)).toBe(0.2)
  expect(balanceAfter(10, 30)).toBeNull()
})
```


- [x] **Step 2: รันให้เห็นว่าไม่ผ่าน**

Run: `npx vitest run tests/amount.test.ts`
Expected: FAIL หาไฟล์ `../lib/amount` ไม่เจอ

- [x] **Step 3: เขียนฟังก์ชันช่วย**

`lib/amount.ts`:

```ts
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
```

`lib/errors.ts`:

```ts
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
```


- [x] **Step 4: เขียนหน้าของขวด**

`app/c/[id]/actions.ts`:

```ts
'use server'

import { revalidatePath } from 'next/cache'
import { errorText } from '@/lib/errors'
import { db } from '@/lib/supabase'
import type { FormState } from '../../actions'

export type UseResult =
  | { outcome: 'recorded' | 'pending'; balance: number }
  | { outcome: 'error'; error: string }

/**
 * ทิ้งหน้าที่เบราว์เซอร์จำไว้หลังบันทึกสำเร็จ ไม่อย่างนั้นการกดย้อนกลับจะได้รหัสรายการเดิม
 * แล้วการใช้ครั้งใหม่ที่ปริมาณเท่ากันจะถูกนับเป็นการส่งซ้ำและหายไป
 */
function dropCachedPages() {
  revalidatePath('/', 'layout')
}

export async function recordUse(
  id: string,
  container: string,
  amount: number,
  confirmExpired: boolean,
): Promise<UseResult> {
  const { data, error } = await (await db()).rpc('record_use', {
    p_id: id,
    p_container: container,
    p_amount: amount,
    p_confirm_expired: confirmExpired,
  })
  if (error) return { outcome: 'error', error: errorText(error.message) }
  dropCachedPages()
  return data
}

export async function reportMismatch(_: FormState, form: FormData): Promise<FormState> {
  const { error } = await (await db()).rpc('report_mismatch', {
    p_id: form.get('id'),
    p_container: form.get('container'),
  })
  if (error) return { error: errorText(error.message) }
  dropCachedPages()
  return { done: 'แจ้งแล้ว รอเจ้าหน้าที่นับ' }
}
```

`app/c/[id]/use-form.tsx`:

```tsx
'use client'

import { useState } from 'react'
import { balanceAfter, parseAmount } from '@/lib/amount'
import type { Container } from '@/lib/supabase'
import { recordUse, type UseResult } from './actions'

/** newId มาจากเซิร์ฟเวอร์และเปลี่ยนเมื่อบันทึกสำเร็จหรือเปิดหน้าใหม่ การกดซ้ำหลังเน็ตหลุดจึงไม่นับซ้ำ */
export function UseForm({ c, newId }: { c: Container; newId: string }) {
  const [text, setText] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [acceptExpired, setAcceptExpired] = useState(false)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<UseResult>()
  const amount = parseAmount(text)

  if (result && result.outcome !== 'error') {
    return (
      <div role="status">
        {result.outcome === 'recorded' ? (
          <p>
            บันทึกแล้ว เหลือ {result.balance} {c.unit}
          </p>
        ) : (
          <p>บันทึกแล้ว ยอดยังไม่ถูกตัด รอเจ้าหน้าที่นับ</p>
        )}
        {/* ใช้ <a> เพื่อโหลดหน้าใหม่และได้รหัสรายการใหม่ */}
        <a href={`/c/${c.id}`}>บันทึกรายการใหม่</a>
      </div>
    )
  }

  const errorLine = result?.outcome === 'error' && (
    <p role="alert" className="bad">
      {result.error}
    </p>
  )

  if (confirming && amount !== null) {
    const after = c.status === 'active' ? balanceAfter(c.balance, amount) : null
    const save = async () => {
      setBusy(true)
      try {
        setResult(await recordUse(newId, c.id, amount, acceptExpired))
      } catch {
        setResult({
          outcome: 'error',
          error:
            'ส่งไม่สำเร็จ กดยืนยันอีกครั้งได้ ระบบจะไม่บันทึกซ้ำ ถ้ายังไม่ได้ เปิดหน้านี้ใหม่แล้วดูประวัติก่อนบันทึก',
        })
      }
      setBusy(false)
    }
    return (
      <div className="stack">
        <p>
          {c.name} ใช้ {amount} {c.unit}
        </p>
        {after === null ? (
          <p className="warn">เกินยอดในระบบหรือขวดถูกจำหน่ายออกแล้ว จะส่งให้เจ้าหน้าที่นับ</p>
        ) : (
          <p className="balance">
            เหลือ {c.balance} → {after} {c.unit}
          </p>
        )}
        {errorLine}
        <button onClick={save} disabled={busy}>
          ยืนยัน
        </button>{' '}
        <button className="plain" onClick={() => setConfirming(false)} disabled={busy}>
          กลับไปแก้
        </button>
      </div>
    )
  }

  return (
    <form
      className="stack"
      onSubmit={(event) => {
        event.preventDefault()
        if (amount === null) {
          setResult({ outcome: 'error', error: 'ใส่ตัวเลขมากกว่า 0 ทศนิยมไม่เกิน 3 ตำแหน่ง' })
          return
        }
        setResult(undefined)
        setConfirming(true)
      }}
    >
      <label>
        ปริมาณที่ใช้ ({c.unit})
        <input
          inputMode="decimal"
          value={text}
          onChange={(event) => setText(event.target.value)}
          required
        />
      </label>
      {c.expiry === 'expired' && (
        <label className="check">
          <input
            type="checkbox"
            checked={acceptExpired}
            onChange={(event) => setAcceptExpired(event.target.checked)}
            required
          />
          รับทราบว่าขวดนี้หมดอายุแล้ว
        </label>
      )}
      {errorLine}
      <button>ถัดไป</button>
    </form>
  )
}
```

`app/c/[id]/page.tsx`:

```tsx
import { randomUUID } from 'node:crypto'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { db, must, type Container } from '@/lib/supabase'
import { ActionForm } from '../../action-form'
import { Badges } from '../../container-item'
import { reportMismatch } from './actions'
import { UseForm } from './use-form'

const kinds: Record<string, string> = {
  receive: 'รับเข้า',
  use: 'ใช้',
  adjust: 'ปรับยอด',
  dispose: 'จำหน่ายออก',
}
const time = new Intl.DateTimeFormat('th-TH', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Bangkok',
})

type Movement = {
  id: string
  kind: string
  delta: number
  reason: string | null
  created_at: string
  profiles: { full_name: string } | null
}
type Claim = {
  id: string
  claimed_amount: number | null
  created_at: string
  profiles: { full_name: string } | null
}

export default async function ContainerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) notFound()
  const supabase = await db()
  const [found, moved, claimed, staff] = await Promise.all([
    supabase.from('container_list').select('*').eq('id', id).maybeSingle(),
    supabase
      .from('movements')
      .select('id, kind, delta, reason, created_at, profiles(full_name)')
      .eq('container_id', id)
      .order('created_at', { ascending: false })
      .limit(50),
    supabase
      .from('count_requests')
      .select('id, claimed_amount, created_at, profiles(full_name)')
      .eq('container_id', id)
      .is('resolved_by', null)
      .order('created_at', { ascending: false }),
    supabase.rpc('is_staff'),
  ])
  const c = must(found) as Container | null
  if (!c) notFound()
  const movements = must(moved) as unknown as Movement[]
  const claims = must(claimed) as unknown as Claim[]

  return (
    <>
      <h1>{c.name}</h1>
      <p className="balance">
        {c.balance} {c.unit}
      </p>
      <p>
        {c.location} · หมดอายุ {c.expires_on} {c.cas_number && `· CAS ${c.cas_number}`}
        <Badges c={c} />
      </p>
      {staff.data && <Link href={`/staff/c/${c.id}`}>นับ ปรับยอด หรือจำหน่ายออก</Link>}

      <h2>บันทึกการใช้</h2>
      <UseForm c={c} newId={randomUUID()} />

      <h2>ยอดไม่ตรงกับของจริง?</h2>
      <ActionForm action={reportMismatch} submit="แจ้งว่ายอดไม่ตรง">
        <input type="hidden" name="id" value={randomUUID()} />
        <input type="hidden" name="container" value={c.id} />
      </ActionForm>

      <h2>{staff.data ? 'ประวัติ' : 'ประวัติของฉัน'}</h2>
      <ul className="list">
        {claims.map((r) => (
          <li key={r.id}>
            {time.format(new Date(r.created_at))} · {r.profiles?.full_name} ·{' '}
            {r.claimed_amount === null
              ? 'แจ้งยอดไม่ตรง'
              : `แจ้งใช้ ${r.claimed_amount} ${c.unit}`}{' '}
            <strong className="warn">รอนับ</strong>
          </li>
        ))}
        {movements.map((m) => (
          <li key={m.id}>
            {time.format(new Date(m.created_at))} · {m.profiles?.full_name} · {kinds[m.kind]}{' '}
            {m.delta > 0 && '+'}
            {m.delta} {c.unit} {m.reason && `(${m.reason})`}
          </li>
        ))}
      </ul>
      {movements.length === 50 && <p>แสดง 50 รายการล่าสุด</p>}
    </>
  )
}
```


- [x] **Step 5: ตรวจ**

Run: `npx vitest run tests/amount.test.ts && npm run build`
Expected: `9 passed` และ `Compiled successfully` การกดจริงบนหน้าจอทดสอบใน Task 9

- [x] **Step 6: Commit**

```bash
git add app lib tests
git commit -m "feat: record usage from the container page"
```

---

### Task 7: งานของเจ้าหน้าที่ (R1, R7, T4)

**Files:**
- Create: `lib/cache.ts`, `app/staff/actions.ts`, `app/staff/page.tsx`, `app/staff/register/page.tsx`, `app/staff/label/[id]/page.tsx`, `app/staff/c/[id]/page.tsx`

**Interfaces:**
- Consumes: `register_container`, `count_container`, `dispose_container`, `requireStaff`, `parseAmount`, `errorText`, `ActionForm`
- Produces: เส้นทาง `/staff`, `/staff/register`, `/staff/label/<id>`, `/staff/c/<id>`

- [x] **Step 1: เขียน server actions**

ย้าย `dropCachedPages` จาก `app/c/[id]/actions.ts` มาไว้ที่ `lib/cache.ts` แล้ว import กลับไปใช้ เพราะหน้าของเจ้าหน้าที่มีปัญหาเดียวกัน: ลงทะเบียน กดย้อนกลับ แล้วลงทะเบียนอีกขวดที่เหมือนกัน จะได้ QR ของขวดแรก

`lib/cache.ts`:

```ts
import { revalidatePath } from 'next/cache'

/**
 * ทิ้งหน้าที่เบราว์เซอร์จำไว้หลังบันทึกสำเร็จ ไม่อย่างนั้นการกดย้อนกลับจะได้รหัสรายการเดิม
 * แล้วรายการใหม่ที่ข้อมูลเหมือนกันจะถูกนับเป็นการส่งซ้ำและหายไป
 */
export function dropCachedPages() {
  revalidatePath('/', 'layout')
}
```

`app/staff/actions.ts`:

```ts
'use server'

import { redirect } from 'next/navigation'
import { parseAmount } from '@/lib/amount'
import { dropCachedPages } from '@/lib/cache'
import { errorText } from '@/lib/errors'
import { db } from '@/lib/supabase'
import type { FormState } from '../actions'

const text = (form: FormData, name: string) => String(form.get(name) ?? '').trim()

export async function addChemical(_: FormState, form: FormData): Promise<FormState> {
  const threshold = parseAmount(text(form, 'threshold'), { allowZero: true })
  if (threshold === null) return { error: errorText('INVALID_AMOUNT') }
  const supabase = await db()
  const id = text(form, 'id')
  const row = {
    name: text(form, 'name'),
    cas_number: text(form, 'cas') || null,
    unit: text(form, 'unit'),
    low_threshold: threshold,
  }
  const { error } = await supabase.from('chemicals').insert({ id, ...row })
  if (error?.message.includes('chemicals_name_key')) {
    return { error: 'มีสารชื่อนี้แล้ว เลือกได้ในรายการสาร' }
  }
  if (error?.message.includes('chemicals_pkey')) {
    // ส่งซ้ำด้วยข้อมูลเดิมแปลว่าเพิ่มไปแล้ว แต่ถ้าแก้ข้อมูลก่อนส่งซ้ำต้องไม่บอกว่าเพิ่มแล้ว
    const { data: saved } = await supabase
      .from('chemicals')
      .select('name, cas_number, unit, low_threshold')
      .eq('id', id)
      .maybeSingle<typeof row>()
    const same = saved && (Object.keys(row) as (keyof typeof row)[]).every((k) => saved[k] === row[k])
    if (!same) return { error: errorText('ID_REUSED') }
  } else if (error) return { error: errorText(error.message) }
  dropCachedPages()
  return { done: `เพิ่ม ${row.name} แล้ว เลือกได้ในรายการสาร` }
}

export async function registerContainer(_: FormState, form: FormData): Promise<FormState> {
  const amount = parseAmount(text(form, 'amount'))
  if (amount === null) return { error: errorText('INVALID_AMOUNT') }
  const { data, error } = await (await db()).rpc('register_container', {
    p_id: text(form, 'id'),
    p_chemical: text(form, 'chemical'),
    p_location: text(form, 'location'),
    p_expires_on: text(form, 'expires_on') || null,
    p_amount: amount,
  })
  if (error) return { error: errorText(error.message) }
  dropCachedPages()
  redirect(`/staff/label/${data}`)
}

export async function countContainer(_: FormState, form: FormData): Promise<FormState> {
  const counted = parseAmount(text(form, 'counted'), { allowZero: true })
  if (counted === null) return { error: errorText('INVALID_AMOUNT') }
  const { data, error } = await (await db()).rpc('count_container', {
    p_id: text(form, 'id'),
    p_container: text(form, 'container'),
    p_counted: counted,
    p_reason: text(form, 'reason'),
    p_version: Number(form.get('version')),
  })
  if (error) return { error: errorText(error.message) }
  dropCachedPages()
  return { done: `ปรับยอดเป็น ${data} แล้ว` }
}

export async function disposeContainer(_: FormState, form: FormData): Promise<FormState> {
  const { error } = await (await db()).rpc('dispose_container', {
    p_id: text(form, 'id'),
    p_container: text(form, 'container'),
  })
  if (error) return { error: errorText(error.message) }
  dropCachedPages()
  return { done: 'จำหน่ายขวดออกแล้ว' }
}
```


- [x] **Step 2: เขียนหน้าลงทะเบียนและฉลาก QR**

`app/staff/register/page.tsx`:

```tsx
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
```

`app/staff/label/[id]/page.tsx`:

```tsx
import { notFound } from 'next/navigation'
import QRCode from 'qrcode'
import { requireStaff, type Container } from '@/lib/supabase'

export default async function LabelPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await requireStaff()
  const { data } = await supabase.from('container_list').select('*').eq('id', id).maybeSingle()
  const c = data as Container | null
  if (!c) notFound()
  const url = new URL(`/c/${c.id}`, process.env.SITE_URL).toString()
  return (
    <div className="label">
      <h1>{c.name}</h1>
      <a href={url}>
        <img src={await QRCode.toDataURL(url, { width: 240 })} alt="QR ของขวดนี้" />
      </a>
      <p>
        {c.location} · หมดอายุ {c.expires_on}
      </p>
      <p>
        <small>{c.id.slice(0, 8)}</small>
      </p>
      <p className="no-print">กด Cmd+P หรือ Ctrl+P เพื่อพิมพ์</p>
    </div>
  )
}
```


- [x] **Step 3: เขียนหน้ารอนับและหน้านับ**

`app/staff/page.tsx`:

```tsx
import Link from 'next/link'
import { must, requireStaff, type Container } from '@/lib/supabase'

export default async function PendingPage() {
  const supabase = await requireStaff()
  const containers = must(
    await supabase.from('container_list').select('*').eq('uncertain', true).order('name'),
  ) as Container[]
  return (
    <>
      <h1>รายการรอนับ</h1>
      {containers.length === 0 && <p>ไม่มีขวดที่ต้องนับ</p>}
      <ul className="list">
        {containers.map((c) => (
          <li key={c.id}>
            <Link href={`/staff/c/${c.id}`}>{c.name}</Link> · {c.location} · ยอดในระบบ {c.balance}{' '}
            {c.unit}
          </li>
        ))}
      </ul>
    </>
  )
}
```

`app/staff/c/[id]/page.tsx`:

```tsx
import { randomUUID } from 'node:crypto'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { must, requireStaff, type Container } from '@/lib/supabase'
import { ActionForm } from '../../../action-form'
import { Badges } from '../../../container-item'
import { countContainer, disposeContainer } from '../../actions'

type Claim = {
  id: string
  claimed_amount: number | null
  profiles: { full_name: string } | null
}

export default async function CountPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await requireStaff()
  const { data } = await supabase.from('container_list').select('*').eq('id', id).maybeSingle()
  const c = data as Container | null
  if (!c) notFound()
  const claims = must(
    await supabase
      .from('count_requests')
      .select('id, claimed_amount, profiles(full_name)')
      .eq('container_id', id)
      .is('resolved_by', null)
      .order('created_at'),
  ) as unknown as Claim[]

  return (
    <>
      <h1>นับ {c.name}</h1>
      <p>
        {c.location} · ยอดในระบบ {c.balance} {c.unit}
        <Badges c={c} />
      </p>
      <ul>
        {claims.map((r) => (
          <li key={r.id}>
            {r.profiles?.full_name}:{' '}
            {r.claimed_amount === null ? 'แจ้งยอดไม่ตรง' : `แจ้งใช้ ${r.claimed_amount} ${c.unit}`}
          </li>
        ))}
      </ul>

      <ActionForm action={countContainer} submit="บันทึกยอดที่นับ">
        <input type="hidden" name="id" value={randomUUID()} />
        <input type="hidden" name="container" value={c.id} />
        <input type="hidden" name="version" value={c.version} />
        <p>ใส่ยอดที่วัดได้จริงตอนนี้ ไม่ต้องหักปริมาณที่แจ้งไว้อีก</p>
        {c.status === 'disposed' && (
          <p className="warn">ขวดนี้จำหน่ายออกแล้ว ถ้านับได้มากกว่า 0 ขวดจะกลับมาใช้งานได้</p>
        )}
        <label>
          ยอดที่นับได้ ({c.unit})
          <input name="counted" inputMode="decimal" required />
        </label>
        <label>
          เหตุผล
          <input name="reason" required />
        </label>
      </ActionForm>

      <p>
        <Link href={`/staff/label/${c.id}`}>พิมพ์ฉลาก QR</Link>
      </p>

      {c.status === 'active' && (
        <>
          <h2>จำหน่ายออก</h2>
          <ActionForm action={disposeContainer} submit="จำหน่ายขวดนี้ออก">
            <input type="hidden" name="id" value={randomUUID()} />
            <input type="hidden" name="container" value={c.id} />
            <label className="check">
              <input type="checkbox" required />
              ยืนยันว่าขวดนี้ไม่อยู่ในแล็บแล้ว ยอดจะเป็น 0
            </label>
          </ActionForm>
        </>
      )}
    </>
  )
}
```


- [x] **Step 4: ตรวจ**

Run: `npm run build`
Expected: `Compiled successfully` และมีเส้นทาง `/staff`, `/staff/register`, `/staff/label/[id]`, `/staff/c/[id]`

เปิด `npm run dev` แล้วลงทะเบียนขวดหนึ่งใบ
Expected: ได้หน้าฉลากที่มี QR และเมื่อกด QR จะเปิดหน้าของขวดนั้น

กดย้อนกลับแล้วลงทะเบียนขวดที่ข้อมูลเหมือนเดิมทุกอย่างอีกใบ
Expected: ได้ขวดใหม่และ QR ใหม่

- [x] **Step 5: Commit**

```bash
git add app lib
git commit -m "feat: add staff registration, labels and counting"
```

---

### Task 8: หน้าหมดอายุและเหลือน้อย (R5, R6)

ขอบเขตวันและเกณฑ์เหลือน้อยมีเทสต์แล้วใน Task 4 หน้านี้แค่แสดงผล

**Files:**
- Create: `app/alerts/page.tsx`

**Interfaces:**
- Consumes: `container_list`, `low_stock`, `ContainerItem`
- Produces: เส้นทาง `/alerts`

- [x] **Step 1: เขียนหน้า**

`app/alerts/page.tsx`:

```tsx
import { db, must, type Container } from '@/lib/supabase'
import { ContainerItem } from '../container-item'

type Low = {
  id: string
  name: string
  unit: string
  low_threshold: number
  total: number
  uncertain: boolean
}

export default async function AlertsPage() {
  const supabase = await db()
  // ponytail: Supabase ส่งมาไม่เกิน 1000 แถว เพิ่มการแบ่งหน้าถ้าแล็บมีขวดต้องดูแลมากกว่านี้
  const [expiring, lowStock] = await Promise.all([
    supabase
      .from('container_list')
      .select('*')
      .eq('status', 'active')
      .neq('expiry', 'ok')
      .order('expires_on'),
    supabase.from('low_stock').select('*').order('name'),
  ])
  const containers = must(expiring) as Container[]
  const low = must(lowStock) as Low[]
  const groups = [
    ['หมดอายุแล้ว', containers.filter((c) => c.expiry === 'expired')],
    ['ใกล้หมดอายุ (ไม่เกิน 30 วัน)', containers.filter((c) => c.expiry === 'soon')],
  ] as const
  return (
    <>
      <h1>ต้องดูแล</h1>
      {groups.map(([title, items]) => (
        <section key={title}>
          <h2>{title}</h2>
          {items.length === 0 && <p>ไม่มี</p>}
          <ul className="list">
            {items.map((c) => (
              <ContainerItem key={c.id} c={c} />
            ))}
          </ul>
        </section>
      ))}
      <h2>เหลือน้อย (ไม่นับขวดหมดอายุ)</h2>
      {low.length === 0 && <p>ไม่มี</p>}
      <ul className="list">
        {low.map((x) => (
          <li key={x.id}>
            {x.name}: เหลือรวม {x.total} {x.unit} (เกณฑ์ {x.low_threshold})
            {x.uncertain && <strong className="warn"> ยอดยังไม่แน่นอน</strong>}
          </li>
        ))}
      </ul>
    </>
  )
}
```


- [x] **Step 2: ตรวจ**

Run: `npm run build`
Expected: `Compiled successfully` และมีเส้นทาง `/alerts`

เปิด `npm run dev` ลงทะเบียนขวดที่หมดอายุเมื่อวานและขวดที่หมดอายุพรุ่งนี้ แล้วเปิด `/alerts`
Expected: ขวดแรกอยู่กลุ่ม "หมดอายุแล้ว" ขวดที่สองอยู่กลุ่ม "ใกล้หมดอายุ"

- [x] **Step 3: Commit**

```bash
git add app
git commit -m "feat: show expiring and low-stock chemicals"
```

---

### Task 9: เทสต์ทั้งเส้นทางและสแกนจริง (R1, R3, R4, R5, R6, T3, T4)

**Files:**
- Create: `playwright.config.ts`, `README.md`
- Test: `e2e/flow.spec.ts`

**Interfaces:**
- Consumes: ทุกหน้าจาก Task 5–8 และ `scripts/create-user.mjs`

- [x] **Step 1: เขียนเทสต์บนเบราว์เซอร์**

`playwright.config.ts`:

```ts
import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  use: { baseURL: 'http://localhost:3000', actionTimeout: 10_000, ...devices['Pixel 7'] },
  webServer: {
    command: 'npm run build && npm run start',
    url: 'http://localhost:3000/login',
    // QR ต้องชี้มาที่เซิร์ฟเวอร์ของเทสต์ แม้ .env.local ตั้งชื่อเครื่องไว้ให้มือถือสแกน
    env: { SITE_URL: 'http://localhost:3000' },
    reuseExistingServer: false,
    timeout: 120_000,
  },
})
```

`e2e/flow.spec.ts`:

```ts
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
```


- [x] **Step 2: รัน**

ปิด `npm run dev` ก่อน เพราะเทสต์เปิดเซิร์ฟเวอร์ของตัวเองที่พอร์ต 3000

```bash
npx playwright install chromium
npm run e2e
```

Expected: `3 passed` นี่เป็นครั้งแรกที่ทุกส่วนทำงานร่วมกัน ถ้าล้ม ให้แก้ที่ต้นเหตุ ห้ามลดเงื่อนไขในเทสต์

- [x] **Step 3: เขียน `README.md`**

````markdown
# ระบบบันทึกการใช้สารเคมี ณ จุดหยิบ

สแกน QR ที่ขวด ใส่ปริมาณที่ใช้ แล้วยอดเปลี่ยนทันที ใช้กับสารทั่วไปเท่านั้น และไม่ใช่แหล่งข้อมูลความปลอดภัยของสาร

## รันในเครื่อง

ต้องมี Node.js 26 และ Docker Desktop

1. `npm install`
2. `npx supabase start`
3. `npm run env:local`
4. สร้างบัญชีด้วย `scripts/create-user.mjs` (วิธีใช้อยู่บรรทัดแรกของไฟล์)
5. `npm run dev`

## เทสต์

- `npm test` กฎในฐานข้อมูลและฟังก์ชันช่วย
- `npm run e2e` ทั้งเส้นทางบนเบราว์เซอร์ (ครั้งแรกรัน `npx playwright install chromium` และปิดเซิร์ฟเวอร์ที่พอร์ต 3000 ก่อน)

## เอกสาร

- [เอกสารออกแบบ](docs/superpowers/specs/2026-12-26-chemical-usage-design.md) มีตารางโยงปัญหา requirement และเทสต์
- [แผนลงมือทำ](docs/superpowers/plans/2026-12-26-chemical-usage.md)

## เปิดให้มือถือสแกน

ใช้ได้บน macOS มือถือต้องต่อ Wi-Fi เดียวกับเครื่องนี้ หรือให้เครื่องนี้ต่อฮอตสปอตของมือถือ

1. `npx supabase start`
2. `SITE_URL=http://$(scutil --get LocalHostName).local:3000 npm run env:local`
3. `npm run build && npm run start`

- ฉลากฝังชื่อเครื่องไว้ใน QR ถ้าเปลี่ยนชื่อเครื่องหรือย้ายเครื่อง ต้องพิมพ์ฉลากใหม่
- ใช้กับ Wi-Fi ที่ไว้ใจเท่านั้น เพราะฐานข้อมูลในเครื่องใช้รหัสเริ่มต้นและคนในวงเดียวกันอาจเข้าถึงได้
- ใช้ได้เฉพาะตอนที่เครื่องนี้เปิดอยู่

## ข้อมูล

- `npx supabase stop` ปิดโดยเก็บข้อมูลไว้
- `npx supabase migration up` ใส่ migration ใหม่โดยไม่ล้างข้อมูล
- `npx supabase db reset` และ `npx supabase stop --no-backup` **ลบข้อมูลและบัญชีทั้งหมด**
- `npm test` และ `npm run e2e` เพิ่มข้อมูลทดสอบ ก่อนนำเสนอให้ `db reset` แล้วสร้างบัญชีและขวดตัวอย่างใหม่
````

- [x] **Step 4: รันทุกเทสต์อีกครั้งและ commit**

Run: `npm test && npm run build`
Expected: `72 passed` และ `Compiled successfully`

```bash
git add playwright.config.ts e2e README.md
git commit -m "test: cover the full usage flow"
```

- [x] **Step 5: ตรวจว่า CI รัน E2E จริง**

Push แล้วเปิดผลใน PR
Expected: ขั้น `npm run e2e` ใน job "เทสต์และ build" ขึ้น `3 passed` ไม่ใช่ถูกข้าม

- [x] **Step 6: เปิดลิงก์จาก QR และบันทึกการใช้บน iPhone จำลอง**

> เปลี่ยนเกณฑ์เมื่อ 28 ธ.ค. 2569: อ่าน QR จากภาพฉลากได้ลิงก์ที่ถูกขวด ลิงก์ `.local` เปิดถึงหน้าล็อกอินใน Safari และเมื่อใช้ `localhost` บันทึกการใช้ 25 จาก 100 แล้วเหลือ 75 ตรงกับฐานข้อมูล ขั้นตอนข้างล่างสำหรับมือถือจริงยังไม่ได้ทำ

1. `npx supabase db reset` เพื่อล้างข้อมูลทดสอบ แล้วสร้างบัญชีใหม่
2. ทำตามหัวข้อ "เปิดให้มือถือสแกน" ใน `README.md`
3. ลงทะเบียนขวดหนึ่งใบ พิมพ์ฉลาก แล้วสแกนด้วยมือถือ
   Expected: กล้องเปิดหน้าของขวดที่ถูกต้อง และบันทึกการใช้ได้

---

## ตารางตรวจความครบ

| Requirement | Task | เทสต์ |
|---|---|---|
| R1 ลงทะเบียนขวด | 1, 7 | `register.test.ts`, `flow.spec.ts` |
| R2 ยอดเปลี่ยนทันที | 2, 6 | `use.test.ts`, `flow.spec.ts` |
| R3 ยืนยันก่อนบันทึก | 6 | `amount.test.ts`, `flow.spec.ts` |
| R4 ค้นหาเห็นยอดล่าสุด | 4, 5 | `views.test.ts`, `flow.spec.ts` |
| R5 หมดอายุ | 4, 8, 9 | `views.test.ts`, `flow.spec.ts` |
| R6 เหลือน้อย | 1, 4, 8, 9 | `register.test.ts`, `views.test.ts`, `flow.spec.ts` |
| R7 นับและปรับยอด | 3, 7 | `count.test.ts`, `flow.spec.ts` |
| R8 ประวัติ | 2, 6 | `use.test.ts` |
| T1 บันทึกพร้อมกัน | 2 | `use.test.ts` |
| T2 ส่งซ้ำ | 2 | `use.test.ts` |
| T3 รายการไม่หาย | 2, 6 | `use.test.ts`, `views.test.ts`, `flow.spec.ts` |
| T4 ไม่ตัดยอดซ้ำ | 3, 7 | `count.test.ts`, `flow.spec.ts` |
| T5 ประวัติแก้ไม่ได้ | 1 | `register.test.ts` |
| T6 สิทธิ์ | 1, 3, 4 | `register.test.ts`, `count.test.ts`, `views.test.ts` |
