import { ActionForm } from '../action-form'
import { signIn } from '../actions'

export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>
}) {
  const { next } = await searchParams
  return (
    <>
      <h1>เข้าสู่ระบบ</h1>
      <ActionForm action={signIn} submit="เข้าสู่ระบบ">
        <input type="hidden" name="next" value={next ?? '/'} />
        <label>
          อีเมล
          <input name="email" type="email" autoComplete="username" required />
        </label>
        <label>
          รหัสผ่าน
          <input name="password" type="password" autoComplete="current-password" required />
        </label>
      </ActionForm>
    </>
  )
}
