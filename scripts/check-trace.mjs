// ตรวจว่า requirement ทุกข้อในเอกสารออกแบบมี Task และเทสต์ในตารางท้ายแผน
import { readFileSync } from 'node:fs'

const spec = readFileSync('docs/superpowers/specs/2026-12-26-chemical-usage-design.md', 'utf8')
const plan = readFileSync('docs/superpowers/plans/2026-12-26-chemical-usage.md', 'utf8')
const table = plan.split('## ตารางตรวจความครบ')[1] ?? ''

const required = [...spec.matchAll(/^\| ([RT]\d+) \|/gm)].map((m) => m[1])
const covered = [...table.matchAll(/^\| ([RT]\d+) [^|]*\|\s*[^|\s][^|]*\|\s*[^|\s][^|]*\|/gm)].map((m) => m[1])
const missing = required.filter((id) => !covered.includes(id))
const unknown = covered.filter((id) => !required.includes(id))

if (required.length === 0 || missing.length || unknown.length) {
  console.error({ พบในเอกสารออกแบบ: required.length, ไม่มีในแผน: missing, ไม่มีในเอกสารออกแบบ: unknown })
  process.exit(1)
}
console.log(`requirement ครบ ${required.length} ข้อ: ${required.join(', ')}`)
