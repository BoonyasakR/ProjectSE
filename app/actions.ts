'use server'

import { redirect } from 'next/navigation'
import { safePath } from '@/lib/safe-path'
import { db } from '@/lib/supabase'

export type FormState = { error?: string; done?: string }

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
  const supabase = await db()
  const { error } = await supabase.auth.signInWithPassword({
    email: String(form.get('email')),
    password: String(form.get('password')),
  })
  if (error?.code === 'invalid_credentials') return { error: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง' }
  if (error) return { error: 'ระบบไม่พร้อมใช้งาน ลองใหม่ภายหลังหรือแจ้งผู้ดูแล' }
  redirect(safePath(form.get('next')))
}

export async function signOut() {
  await (await db()).auth.signOut({ scope: 'local' })
  redirect('/login')
}
