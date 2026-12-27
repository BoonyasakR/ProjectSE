/** ยอมเฉพาะเส้นทางในเว็บเรา กันลิงก์ล็อกอินที่พาไปเว็บอื่น */
export function safePath(path: unknown): string {
  if (typeof path !== 'string' || !path.startsWith('/')) return '/'
  const url = new URL(path, 'http://local.invalid')
  // '/..//evil.test' ผ่านการเช็ก origin แต่ pathname ที่ได้คือ '//evil.test' ซึ่งพาไปเว็บอื่น
  if (url.origin !== 'http://local.invalid' || url.pathname.startsWith('//')) return '/'
  return url.pathname + url.search
}
