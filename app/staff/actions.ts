'use server'

import { redirect } from 'next/navigation'
import { parseAmount } from '@/lib/amount'
import { dropCachedPages } from '@/lib/cache'
import { errorText } from '@/lib/errors'
import { db } from '@/lib/supabase'
import type { FormState } from '../actions'

const text = (form: FormData, name: string) => String(form.get(name) ?? '').trim()

export async function addChemical(_: FormState, form: FormData): Promise<FormState> {
  const threshold = parseAmount(text(form, 'threshold'), { allowZero: true })
  if (threshold === null) return { error: errorText('INVALID_AMOUNT') }
  const supabase = await db()
  const id = text(form, 'id')
  const row = {
    name: text(form, 'name'),
    cas_number: text(form, 'cas') || null,
    unit: text(form, 'unit'),
    low_threshold: threshold,
  }
  const { error } = await supabase.from('chemicals').insert({ id, ...row })
  if (error?.message.includes('chemicals_name_key')) {
    return { error: 'มีสารชื่อนี้แล้ว เลือกได้ในรายการสาร' }
  }
  if (error?.message.includes('chemicals_pkey')) {
    // ส่งซ้ำด้วยข้อมูลเดิมแปลว่าเพิ่มไปแล้ว แต่ถ้าแก้ข้อมูลก่อนส่งซ้ำต้องไม่บอกว่าเพิ่มแล้ว
    const { data: saved } = await supabase
      .from('chemicals')
      .select('name, cas_number, unit, low_threshold')
      .eq('id', id)
      .maybeSingle<typeof row>()
    const same = saved && (Object.keys(row) as (keyof typeof row)[]).every((k) => saved[k] === row[k])
    if (!same) return { error: errorText('ID_REUSED') }
  } else if (error) return { error: errorText(error.message) }
  dropCachedPages()
  return { done: `เพิ่ม ${row.name} แล้ว เลือกได้ในรายการสาร` }
}

export async function registerContainer(_: FormState, form: FormData): Promise<FormState> {
  const amount = parseAmount(text(form, 'amount'))
  if (amount === null) return { error: errorText('INVALID_AMOUNT') }
  const { data, error } = await (await db()).rpc('register_container', {
    p_id: text(form, 'id'),
    p_chemical: text(form, 'chemical'),
    p_location: text(form, 'location'),
    p_expires_on: text(form, 'expires_on') || null,
    p_amount: amount,
  })
  if (error) return { error: errorText(error.message) }
  dropCachedPages()
  redirect(`/staff/label/${data}`)
}

export async function countContainer(_: FormState, form: FormData): Promise<FormState> {
  const counted = parseAmount(text(form, 'counted'), { allowZero: true })
  if (counted === null) return { error: errorText('INVALID_AMOUNT') }
  const { data, error } = await (await db()).rpc('count_container', {
    p_id: text(form, 'id'),
    p_container: text(form, 'container'),
    p_counted: counted,
    p_reason: text(form, 'reason'),
    p_version: Number(form.get('version')),
  })
  if (error) return { error: errorText(error.message) }
  dropCachedPages()
  return { done: `ปรับยอดเป็น ${data} แล้ว` }
}

export async function disposeContainer(_: FormState, form: FormData): Promise<FormState> {
  const { error } = await (await db()).rpc('dispose_container', {
    p_id: text(form, 'id'),
    p_container: text(form, 'container'),
  })
  if (error) return { error: errorText(error.message) }
  dropCachedPages()
  return { done: 'จำหน่ายขวดออกแล้ว' }
}
