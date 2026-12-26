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
