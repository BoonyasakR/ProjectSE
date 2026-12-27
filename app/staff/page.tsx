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
