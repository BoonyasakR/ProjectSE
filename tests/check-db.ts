import pg from 'pg'
import { DATABASE_URL } from './db'

export default async function setup() {
  const client = new pg.Client({ connectionString: DATABASE_URL })
  await client.connect().catch(() => {
    throw new Error('ต่อฐานข้อมูลไม่ได้ ให้รัน npx supabase start ก่อน')
  })
  await client.end()
}
