import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import { MODULES } from '../src/js/modules/module-registry.js'

const require = createRequire(import.meta.url)
const { options } = require('../scripts/capture-screenshots.cjs')

test('default collection includes every registered module and both control positions', () => {
  const config = options([])
  assert.deepEqual(config.selected, MODULES.map(module => module.id))
  assert.deepEqual(config.positions, ['raised', 'lowered'])
})

test('capture options select and deduplicate module subsets without losing order', () => {
  const config = options(['--only', 'quantum-platform,states-of-matter,quantum-platform', '--position', 'lowered', '--out', 'review images'])
  assert.deepEqual(config.selected, ['quantum-platform', 'states-of-matter'])
  assert.deepEqual(config.positions, ['lowered'])
  assert.equal(config.out, 'review images')
})

test('capture options reject typos and empty selections instead of running a partial collection', () => {
  for (const args of [
    ['--only', 'states-of-matter,typo'],
    ['--only', ''],
    ['--position', 'low'],
    ['--out', ' '],
    ['--unknown'],
    ['--only']
  ]) assert.throws(() => options(args), undefined, args.join(' '))
})
