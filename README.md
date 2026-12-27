# ระบบบันทึกการใช้สารเคมี ณ จุดหยิบ

สแกน QR ที่ขวด ใส่ปริมาณที่ใช้ แล้วยอดเปลี่ยนทันที ใช้กับสารทั่วไปเท่านั้น และไม่ใช่แหล่งข้อมูลความปลอดภัยของสาร

## รันในเครื่อง

ต้องมี Node.js 26 และ Docker Desktop

1. `npm install`
2. `npx supabase start`
3. `npm run env:local`
4. สร้างบัญชีด้วย `scripts/create-user.mjs` (วิธีใช้อยู่บรรทัดแรกของไฟล์)
5. `npm run dev`

## เทสต์

- `npm test` กฎในฐานข้อมูลและฟังก์ชันช่วย
- `npm run e2e` ทั้งเส้นทางบนเบราว์เซอร์ (ครั้งแรกรัน `npx playwright install chromium` และปิดเซิร์ฟเวอร์ที่พอร์ต 3000 ก่อน)

## เอกสาร

- [เอกสารออกแบบ](docs/superpowers/specs/2026-12-26-chemical-usage-design.md) มีตารางโยงปัญหา requirement และเทสต์
- [แผนลงมือทำ](docs/superpowers/plans/2026-12-26-chemical-usage.md)

## เปิดให้มือถือสแกน

ใช้ได้บน macOS มือถือต้องต่อ Wi-Fi เดียวกับเครื่องนี้ หรือให้เครื่องนี้ต่อฮอตสปอตของมือถือ

1. `npx supabase start`
2. `SITE_URL=http://$(scutil --get LocalHostName).local:3000 npm run env:local`
3. `npm run build && npm run start`

- ฉลากฝังชื่อเครื่องไว้ใน QR ถ้าเปลี่ยนชื่อเครื่องหรือย้ายเครื่อง ต้องพิมพ์ฉลากใหม่
- ใช้กับ Wi-Fi ที่ไว้ใจเท่านั้น เพราะฐานข้อมูลในเครื่องใช้รหัสเริ่มต้นและคนในวงเดียวกันอาจเข้าถึงได้
- ใช้ได้เฉพาะตอนที่เครื่องนี้เปิดอยู่

## ข้อมูล

- `npx supabase stop` ปิดโดยเก็บข้อมูลไว้
- `npx supabase migration up` ใส่ migration ใหม่โดยไม่ล้างข้อมูล
- `npx supabase db reset` และ `npx supabase stop --no-backup` **ลบข้อมูลและบัญชีทั้งหมด**
- `npm test` และ `npm run e2e` เพิ่มข้อมูลทดสอบ ก่อนนำเสนอให้ `db reset` แล้วสร้างบัญชีและขวดตัวอย่างใหม่
