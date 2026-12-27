'use server'

import { dropCachedPages } from '@/lib/cache'
import { errorText } from '@/lib/errors'
import { db } from '@/lib/supabase'
import type { FormState } from '../../actions'

export type UseResult =
  | { outcome: 'recorded' | 'pending'; balance: number }
  | { outcome: 'error'; error: string }

export async function recordUse(
  id: string,
  container: string,
  amount: number,
  confirmExpired: boolean,
): Promise<UseResult> {
  const { data, error } = await (await db()).rpc('record_use', {
    p_id: id,
    p_container: container,
    p_amount: amount,
    p_confirm_expired: confirmExpired,
  })
  if (error) return { outcome: 'error', error: errorText(error.message) }
  dropCachedPages()
  return data
}

export async function reportMismatch(_: FormState, form: FormData): Promise<FormState> {
  const { error } = await (await db()).rpc('report_mismatch', {
    p_id: form.get('id'),
    p_container: form.get('container'),
  })
  if (error) return { error: errorText(error.message) }
  dropCachedPages()
  return { done: 'แจ้งแล้ว รอเจ้าหน้าที่นับ' }
}
