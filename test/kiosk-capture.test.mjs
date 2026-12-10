import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { parseArgs, renderReport } = require('../scripts/capture-kiosk.cjs')

test('capture selection follows reference order and excludes unreferenced platform module', () => {
  const all = parseArgs([]).groups
  assert.equal(all.length, 9)
  assert.equal(all[0].id, 'shell')
  assert.equal(all.at(-1).id, 'nanoscale')
  const selected = parseArgs(['--only=nanoscale,states-of-matter']).groups
  assert.deepEqual(selected.map(group => group.id), ['states-of-matter', 'nanoscale'])
  assert.deepEqual(parseArgs(['--only', 'shell', '--list']).groups.map(group => group.id), ['shell'])
})

test('invalid capture options fail instead of silently capturing the wrong scope', () => {
  for (const args of [
    ['--only'], ['--only', '--list'], ['--only='], ['--only=missing'],
    ['--only=shell,'], ['--only=shell', '--only=nanoscale'], ['--unknown']
  ]) assert.throws(() => parseArgs(args))
})

test('contact sheet links captured PNGs and clearly preserves missing and failed states', () => {
  const html = renderReport({
    startedAt: '2026-12-09', status: 'failed',
    errors: ['Timed out <waiting> & retry'],
    groups: [{
      title: 'Coin & <wave>',
      screens: [
        { id: 'coin', title: '"Measured"', file: 'coin.png' },
        { id: 'wave', title: 'Next' }
      ]
    }]
  })
  assert.match(html, /href="coin\.png"/)
  assert.match(html, /width="1080" height="1920"/)
  assert.match(html, /Not captured/)
  assert.match(html, /class="status">failed/)
  assert.match(html, /Timed out &lt;waiting&gt; &amp; retry/)
  assert.match(html, /Coin &amp; &lt;wave&gt;/)
  assert.match(html, /&quot;Measured&quot;/)
  assert.doesNotMatch(html, /<waiting>|<wave>/)
})
