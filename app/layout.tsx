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
