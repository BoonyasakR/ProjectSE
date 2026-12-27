'use client'

import { useState } from 'react'
import { balanceAfter, parseAmount } from '@/lib/amount'
import type { Container } from '@/lib/supabase'
import { recordUse, type UseResult } from './actions'

/** newId มาจากเซิร์ฟเวอร์และเปลี่ยนเมื่อบันทึกสำเร็จหรือเปิดหน้าใหม่ การกดซ้ำหลังเน็ตหลุดจึงไม่นับซ้ำ */
export function UseForm({ c, newId }: { c: Container; newId: string }) {
  const [text, setText] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [acceptExpired, setAcceptExpired] = useState(false)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<UseResult>()
  const amount = parseAmount(text)

  if (result && result.outcome !== 'error') {
    return (
      <div role="status">
        {result.outcome === 'recorded' ? (
          <p>
            บันทึกแล้ว เหลือ {result.balance} {c.unit}
          </p>
        ) : (
          <p>บันทึกแล้ว ยอดยังไม่ถูกตัด รอเจ้าหน้าที่นับ</p>
        )}
        {/* ใช้ <a> เพื่อโหลดหน้าใหม่และได้รหัสรายการใหม่ */}
        <a href={`/c/${c.id}`}>บันทึกรายการใหม่</a>
      </div>
    )
  }

  const errorLine = result?.outcome === 'error' && (
    <p role="alert" className="bad">
      {result.error}
    </p>
  )

  if (confirming && amount !== null) {
    const after = c.status === 'active' ? balanceAfter(c.balance, amount) : null
    const save = async () => {
      setBusy(true)
      try {
        setResult(await recordUse(newId, c.id, amount, acceptExpired))
      } catch {
        setResult({
          outcome: 'error',
          error:
            'ส่งไม่สำเร็จ กดยืนยันอีกครั้งได้ ระบบจะไม่บันทึกซ้ำ ถ้ายังไม่ได้ เปิดหน้านี้ใหม่แล้วดูประวัติก่อนบันทึก',
        })
      }
      setBusy(false)
    }
    return (
      <div className="stack">
        <p>
          {c.name} ใช้ {amount} {c.unit}
        </p>
        {after === null ? (
          <p className="warn">เกินยอดในระบบหรือขวดถูกจำหน่ายออกแล้ว จะส่งให้เจ้าหน้าที่นับ</p>
        ) : (
          <p className="balance">
            เหลือ {c.balance} → {after} {c.unit}
          </p>
        )}
        {errorLine}
        <button onClick={save} disabled={busy}>
          ยืนยัน
        </button>{' '}
        <button className="plain" onClick={() => setConfirming(false)} disabled={busy}>
          กลับไปแก้
        </button>
      </div>
    )
  }

  return (
    <form
      className="stack"
      onSubmit={(event) => {
        event.preventDefault()
        if (amount === null) {
          setResult({ outcome: 'error', error: 'ใส่ตัวเลขมากกว่า 0 ทศนิยมไม่เกิน 3 ตำแหน่ง' })
          return
        }
        setResult(undefined)
        setConfirming(true)
      }}
    >
      <label>
        ปริมาณที่ใช้ ({c.unit})
        <input
          inputMode="decimal"
          value={text}
          onChange={(event) => setText(event.target.value)}
          required
        />
      </label>
      {c.expiry === 'expired' && (
        <label className="check">
          <input
            type="checkbox"
            checked={acceptExpired}
            onChange={(event) => setAcceptExpired(event.target.checked)}
            required
          />
          รับทราบว่าขวดนี้หมดอายุแล้ว
        </label>
      )}
      {errorLine}
      <button>ถัดไป</button>
    </form>
  )
}
