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
