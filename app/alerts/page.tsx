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
