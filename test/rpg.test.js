import test from 'node:test'
import assert from 'node:assert/strict'
import { rpg, rpgg, rpgshop, rpgshopp } from '../lib/rpg.js'

test('rpg lookups return the first matching label', () => {
  assert.equal(rpg.emoticon('level'), '🧬 Level')
  assert.equal(rpg.emoticon('diamond'), '💎 Diamond')
  assert.equal(rpg.emoticon('my dog'), '🐕 Dog')
  assert.equal(rpg.emoticon('unknown-item'), '')
})

test('emoji-only tables match too', () => {
  assert.equal(rpgg.emoticon('sword'), '⚔️')
  assert.equal(rpgshop.emoticon('potion'), '🥤 Potion')
  assert.equal(rpgshopp.emoticon('potion'), '🥤')
})

test('matching is case-insensitive and ordered', () => {
  // "petFood" is declared before "pet", so it wins for this input
  assert.equal(rpg.emoticon('PETFOOD'), '🍖 Pet Food')
  assert.equal(rpg.emoticon('pet'), '🍱 Pet Box')
})
