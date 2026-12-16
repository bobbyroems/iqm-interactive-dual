import assert from 'node:assert/strict'
import test from 'node:test'
import { mountModuleControlHeight, resetModuleControlHeight } from '../src/js/core/module-control-height.js'

function fixture({ reducedMotion = true } = {}) {
  const label = { textContent: '' }
  const events = new Map()
  const header = { dataset: {} }
  const button = {
    dataset: {},
    attributes: {},
    disabled: false,
    removed: false,
    querySelector: () => label,
    setAttribute(name, value) { this.attributes[name] = value },
    addEventListener(name, callback) { events.set(name, callback) },
    removeEventListener(name) { events.delete(name) },
    remove() { this.removed = true },
    click() { if (!this.disabled) events.get('click')?.({ stopPropagation() {} }) },
    dispatch(type, event) { events.get(type)?.(event) }
  }
  const root = {
    dataset: {},
    ownerDocument: {
      createElement: () => button,
      defaultView: { matchMedia: () => ({ matches: reducedMotion }) }
    },
    querySelector: () => header,
    append() {}
  }
  return { root, button, label, header }
}

globalThis.document = { baseURI: 'http://localhost/' }
test.afterEach(resetModuleControlHeight)

test('switches the same module without replacing its content and reports activity', () => {
  const { root, button, label } = fixture()
  let activity = 0
  const dispose = mountModuleControlHeight({ root, onActivity: () => activity++ })
  assert.equal(root.dataset.controlPosition, 'raised')
  assert.equal(label.textContent, 'Lower controls')
  button.click()
  assert.equal(root.dataset.controlPosition, 'lowered')
  assert.equal(label.textContent, 'Raise controls')
  assert.equal(button.attributes['aria-pressed'], 'true')
  button.click()
  assert.equal(root.dataset.controlPosition, 'raised')
  assert.equal(activity, 2)
  dispose()
})

test('retains the choice across module disposal/re-entry and resets mounted modules', () => {
  const first = fixture()
  const disposeFirst = mountModuleControlHeight({ root: first.root })
  first.button.click()
  disposeFirst()
  const next = fixture()
  const disposeNext = mountModuleControlHeight({ root: next.root })
  assert.equal(next.root.dataset.controlPosition, 'lowered')
  resetModuleControlHeight()
  assert.equal(next.root.dataset.controlPosition, 'raised')
  assert.equal(next.label.textContent, 'Lower controls')
  assert.equal(first.root.dataset.controlPosition, undefined)
  disposeNext()
})

test('serializes the 300 ms transition and reset cancels any in-flight motion', () => {
  const { root, button, header } = fixture({ reducedMotion: false })
  const dispose = mountModuleControlHeight({ root })
  button.click()
  assert.equal(root.dataset.controlMotion, 'lowered')
  assert.equal(button.disabled, true)
  button.click()
  assert.equal(root.dataset.controlPosition, 'lowered')
  resetModuleControlHeight()
  assert.equal(root.dataset.controlPosition, 'raised')
  assert.equal(root.dataset.controlMotion, undefined)
  assert.equal(button.disabled, false)
  dispose()
  assert.equal(button.removed, true)
  assert.equal(header.dataset.heightHeader, undefined)
})

test('reduced motion switches instantly without locking the button', () => {
  const { root, button } = fixture()
  const motions = []
  const dispose = mountModuleControlHeight({ root, onMotion: position => motions.push(position) })
  button.click()
  assert.equal(root.dataset.controlPosition, 'lowered')
  assert.equal(root.dataset.controlMotion, undefined)
  assert.equal(button.disabled, false)
  assert.deepEqual(motions, [])
  dispose()
})

test('notifies secondary motion in both directions, but not on mount or reset', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { root, button } = fixture({ reducedMotion: false })
  const motions = []
  const dispose = mountModuleControlHeight({ root, onMotion: position => motions.push(position) })
  assert.deepEqual(motions, [])
  button.click()
  assert.deepEqual(motions, ['lowered'])
  button.click()
  assert.deepEqual(motions, ['lowered'])
  t.mock.timers.tick(300)
  button.click()
  assert.deepEqual(motions, ['lowered', 'raised'])
  resetModuleControlHeight()
  assert.deepEqual(motions, ['lowered', 'raised'])
  dispose()
})

test('height controls do not bubble into module tap, swipe or keyboard interactions', () => {
  const { root, button } = fixture()
  const dispose = mountModuleControlHeight({ root })
  for (const type of ['keydown', 'keyup', 'pointerdown', 'pointerup', 'click']) {
    let stopped = false
    button.dispatch(type, { stopPropagation() { stopped = true } })
    assert.equal(stopped, true, type)
  }
  dispose()
})
