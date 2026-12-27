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
