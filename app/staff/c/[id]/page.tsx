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
