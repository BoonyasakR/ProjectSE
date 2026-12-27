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
