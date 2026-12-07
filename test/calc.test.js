import test from 'node:test'
import assert from 'node:assert/strict'
import { calc } from '../plugins/tools/utility.js'

test('calc evaluates arithmetic with precedence', () => {
  assert.equal(calc('2+3*4'), 14)
  assert.equal(calc('(2+3)*4'), 20)
  assert.equal(calc('10/4'), 2.5)
  assert.equal(calc('-2^2'), -4)
  assert.equal(calc('2^3^2'), 512) // right associative
  assert.equal(calc('7 % 4'), 3)
})

test('calc supports constants and functions', () => {
  assert.equal(calc('sqrt(16)'), 4)
  assert.equal(calc('round(2.6)'), 3)
  assert.ok(Math.abs(calc('pi') - Math.PI) < 1e-9)
})

test('calc rejects anything that is not a plain expression', () => {
  assert.throws(() => calc('process.exit()'))
  assert.throws(() => calc('alert(1)'))
  assert.throws(() => calc('1+'))
  assert.throws(() => calc('2(3)'))
  assert.throws(() => calc('1/0')) // not finite
  assert.throws(() => calc(''))
})
