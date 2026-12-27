// ใช้: USER_PASSWORD=... node --env-file=.env.local scripts/create-user.mjs <email> <ชื่อ> <lab_user|staff>
import { createClient } from '@supabase/supabase-js'

const [email, fullName, role] = process.argv.slice(2)
const password = process.env.USER_PASSWORD
if (!email || !fullName || !['lab_user', 'staff'].includes(role) || !password) {
  console.error('ต้องมี USER_PASSWORD, อีเมล, ชื่อ และบทบาท lab_user หรือ staff')
  process.exit(1)
}
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SECRET_KEY,
  { auth: { persistSession: false } },
)
const { data, error } = await supabase.auth.admin.createUser({
  email,
  password,
  email_confirm: true,
  user_metadata: { full_name: fullName },
})
if (error) throw error
const { error: roleError } = await supabase
  .from('profiles')
  .update({ role })
  .eq('id', data.user.id)
if (roleError) throw roleError
console.log(`สร้าง ${email} (${role}) แล้ว`)
