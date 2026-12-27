import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'

export async function db() {
  const store = await cookies()
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => store.getAll(),
        setAll: (items) => {
          try {
            items.forEach(({ name, value, options }) => store.set(name, value, options))
          } catch {
            // หน้าเว็บเขียนคุกกี้ไม่ได้ proxy.ts ต่ออายุให้แล้ว
          }
        },
      },
    },
  )
}

/** ใช้ซ่อนหน้าจอเท่านั้น สิทธิ์จริงบังคับในฐานข้อมูล */
export async function requireStaff() {
  const supabase = await db()
  const { data } = await supabase.rpc('is_staff')
  if (!data) redirect('/')
  return supabase
}

/** ถ้าอ่านข้อมูลไม่ได้ต้องแสดงข้อผิดพลาด ไม่ใช่แสดงว่าไม่มีข้อมูล */
export function must<T>({ data, error }: { data: T; error: { message: string } | null }) {
  if (error) throw new Error(error.message)
  return data as NonNullable<T>
}

export type Container = {
  id: string
  name: string
  cas_number: string | null
  unit: string
  location: string
  expires_on: string
  balance: number
  status: 'active' | 'disposed'
  version: number
  uncertain: boolean
  expiry: 'expired' | 'soon' | 'ok'
}
