import assert from 'node:assert/strict'
import test from 'node:test'
import { createVideoSeekQueue } from '../src/js/modules/states-of-matter/media.js'
import {
  TIMELINE_LAST_FRAME,
  TIMELINE_STOPS,
  frameForKeyboardKey,
  frameToProgress,
  frameToTime,
  snapTimelineFrame,
  visualStateForFrame
} from '../src/js/modules/states-of-matter/timeline.js'

test('snap stops land on settled state labels, effects and the final reveal', () => {
  for (const { id, frame } of TIMELINE_STOPS) {
    const state = visualStateForFrame(frame)
    assert.equal(state.phase.id, id)
    assert.equal(state.labels[id], 1)
    assert.equal(snapTimelineFrame(frame - 4), frame)
    assert.equal(snapTimelineFrame(frame + 4), frame)
    if (id === 'liquid') assert.equal(state.vfx.condensation, 1)
    if (id === 'gas') assert.ok(state.vfx.fog > 0.75)
    if (id === 'topoconductor') {
      assert.equal(state.vfx.fog, 0)
      assert.equal(frameToProgress(frame), 1)
      assert.equal(frameToTime(frame, 12.5), 299 / 24)
    }
  }
})

test('magnetic snapping is monotonic, local and continuous at its outer edge', () => {
  let previous = 0
  for (let frame = 0; frame <= TIMELINE_LAST_FRAME; frame++) {
    const snapped = snapTimelineFrame(frame)
    assert.ok(snapped >= previous, `reversed at frame ${frame}`)
    assert.ok(snapped - previous <= 3, `jumped at frame ${frame}`)
    assert.ok(Math.abs(snapped - frame) <= 6)
    if (TIMELINE_STOPS.every(stop => Math.abs(stop.frame - frame) >= 12)) {
      assert.equal(snapped, frame)
    }
    previous = snapped
  }
  assert.equal(snapTimelineFrame(-100), 0)
  assert.equal(snapTimelineFrame(500), TIMELINE_LAST_FRAME)
})

test('keyboard fine control can leave a detent one frame at a time', () => {
  assert.equal(frameForKeyboardKey('ArrowRight', 140), 141)
  assert.equal(frameForKeyboardKey('ArrowLeft', 240), 239)
  assert.equal(frameForKeyboardKey('Home', 240), 0)
  assert.equal(frameForKeyboardKey('End', 0), TIMELINE_LAST_FRAME)
})

test('rapid direct scrubbing keeps only the latest seek and lands on the released stop', () => {
  const callbacks = new Map()
  let id = 0
  const tick = () => {
    const batch = [...callbacks.values()]
    callbacks.clear()
    batch.forEach(callback => callback())
  }
  const video = new EventTarget()
  video.duration = 12.5
  video.readyState = 2
  video.currentTime = 0
  video.seeking = false
  const committed = []
  const queue = createVideoSeekQueue(video, {
    onCommit: frame => committed.push(frame),
    requestAnimationFrameFn: callback => {
      callbacks.set(++id, callback)
      return id
    },
    cancelAnimationFrameFn: id => callbacks.delete(id)
  })

  queue.request(60)
  queue.request(140)
  assert.equal(callbacks.size, 1)
  tick()
  assert.equal(video.currentTime, 140 / 24)
  video.seeking = true
  queue.request(200)
  queue.request(snapTimelineFrame(243))
  tick()
  assert.equal(video.currentTime, 140 / 24)
  video.seeking = false
  video.dispatchEvent(new Event('seeked'))
  tick()
  assert.equal(video.currentTime, 10)
  video.dispatchEvent(new Event('seeked'))
  assert.deepEqual(committed, [140, 240])
  assert.equal(callbacks.size, 0)
  queue.request(399)
  queue.dispose()
  assert.equal(callbacks.size, 0)
})
