import { expect, it } from 'vitest'
import { balanceAfter, parseAmount } from '../lib/amount'

it.each([
  ['25', 25],
  ['0.125', 0.125],
  ['0', null],
  ['-5', null],
  ['1e3', null],
  ['0.0001', null],
  ['', null],
])('parseAmount(%j) = %j', (text, value) => expect(parseAmount(text)).toBe(value))

it('ผลนับเป็น 0 ได้', () => expect(parseAmount('0', { allowZero: true })).toBe(0))

it('คำนวณยอดหลังใช้', () => {
  expect(balanceAfter(100, 25)).toBe(75)
  expect(balanceAfter(0.3, 0.1)).toBe(0.2)
  expect(balanceAfter(10, 30)).toBeNull()
})
