import { expect, it } from 'vitest'
import { safePath } from '../lib/safe-path'

it.each([
  ['/c/1?x=2', '/c/1?x=2'],
  ['//evil.test', '/'],
  ['/\\evil.test', '/'],
  ['https://evil.test', '/'],
  ['/..//evil.test', '/'],
  ['/.//evil.test', '/'],
  [null, '/'],
])('safePath(%j) = %j', (path, value) => expect(safePath(path)).toBe(value))
