'use client'

import { startTransition, useActionState, type ReactNode } from 'react'
import type { FormState } from './actions'

type Action = (state: FormState, form: FormData) => Promise<FormState>

/** ฟอร์มที่แสดงผลลัพธ์ และเก็บค่าที่กรอกไว้เมื่อผิดพลาดหรือเน็ตหลุด */
export function ActionForm({
  action,
  submit,
  children,
}: {
  action: Action
  submit: string
  children?: ReactNode
}) {
  const [state, run, pending] = useActionState(async (previous: FormState, form: FormData) => {
    try {
      return await action(previous, form)
    } catch (error) {
      // redirect() ของ Next ทำงานด้วยการ throw จึงต้องปล่อยผ่าน
      const digest = (error as { digest?: unknown } | null)?.digest
      if (typeof digest === 'string' && digest.startsWith('NEXT_')) throw error
      return { error: 'ส่งไม่สำเร็จ กดอีกครั้งได้ ระบบจะไม่บันทึกซ้ำ' }
    }
  }, {})

  if (state.done) return <p role="status">{state.done}</p>
  return (
    <form
      className="stack"
      // ถ้ากดก่อน JavaScript โหลดเสร็จ รหัสผ่านต้องไม่ไปโผล่ใน URL
      method="post"
      onSubmit={(event) => {
        event.preventDefault()
        const form = new FormData(event.currentTarget)
        startTransition(() => run(form))
      }}
    >
      {children}
      {state.error && (
        <p role="alert" className="bad">
          {state.error}
        </p>
      )}
      <button disabled={pending}>{submit}</button>
    </form>
  )
}
