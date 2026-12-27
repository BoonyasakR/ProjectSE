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
