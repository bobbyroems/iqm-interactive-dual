import test from 'node:test'
import assert from 'node:assert/strict'
import { createNanoscaleRasterRefresh } from '../src/js/modules/nanoscale/nanoscale-presentation.js'
import { visibleFramebufferRegion } from '../src/js/core/visible-framebuffer-region.js'
import {
  CAROUSEL_HEIGHT_MOTION_MS,
  carouselHeightMotionOffset,
  INTENSITY
} from '../src/js/core/carousel-spring.js'
import { ModuleCarousel } from '../src/js/core/module-carousel.js'

test('height motion initially lags travel, rebounds gently and settles within 800 ms', () => {
  const first = carouselHeightMotionOffset(CAROUSEL_HEIGHT_MOTION_MS / 8, 1)
  const rebound = carouselHeightMotionOffset(CAROUSEL_HEIGHT_MOTION_MS * 3 / 8, 1)
  const lastBob = carouselHeightMotionOffset(CAROUSEL_HEIGHT_MOTION_MS * 5 / 8, 1)
  assert.ok(first < -INTENSITY * 0.4 && first > -INTENSITY * 0.8)
  assert.ok(rebound > 0 && rebound < Math.abs(first) / 2)
  assert.ok(lastBob < 0 && Math.abs(lastBob) < rebound / 2)
  for (let elapsed = 0; elapsed <= CAROUSEL_HEIGHT_MOTION_MS; elapsed += 10) {
    assert.ok(Math.abs(carouselHeightMotionOffset(elapsed, 1)) <= INTENSITY * 0.8)
    assert.equal(carouselHeightMotionOffset(elapsed, -1), -carouselHeightMotionOffset(elapsed, 1) || 0)
  }
  for (const elapsed of [-1, 0, CAROUSEL_HEIGHT_MOTION_MS, CAROUSEL_HEIGHT_MOTION_MS + 200, 60000]) {
    assert.equal(carouselHeightMotionOffset(elapsed, 1), 0)
  }
})

test('carousel height motion retriggers in the new direction and cancels when hidden or reduced', t => {
  let now = 1000
  let reducedMotion = false
  t.mock.method(performance, 'now', () => now)
  const previousWindow = globalThis.window
  globalThis.window = {
    matchMedia: () => ({ matches: reducedMotion }),
    requestAnimationFrame: () => 1,
    cancelAnimationFrame() {}
  }
  t.after(() => { globalThis.window = previousWindow })
  const properties = new Map()
  const element = {
    addEventListener() {},
    style: { setProperty: (name, value) => properties.set(name, value) }
  }
  const carousel = new ModuleCarousel({
    root: element, track: element, viewport: element, pagination: element,
    previousButton: element, nextButton: element
  })
  carousel.wobbleForControlHeight('lowered')
  assert.equal(carousel.getHeightMotionOffset(now + 100), 0)
  carousel.active = true
  carousel.wobbleForControlHeight('lowered')
  const lowerStart = carousel.heightMotion.startedAt
  assert.ok(lowerStart > now)
  assert.equal(carousel.getHeightMotionOffset(lowerStart - 1), 0)
  assert.ok(carousel.getHeightMotionOffset(lowerStart + 100) < 0)
  now += 350
  carousel.wobbleForControlHeight('raised')
  assert.equal(carousel.getHeightMotionOffset(now), 0)
  const raiseStart = carousel.heightMotion.startedAt
  assert.ok(carousel.getHeightMotionOffset(raiseStart + 100) > 0)
  assert.equal(carousel.getHeightMotionOffset(raiseStart + CAROUSEL_HEIGHT_MOTION_MS), 0)
  carousel.wobbleForControlHeight('lowered')
  reducedMotion = true
  assert.equal(carousel.getHeightMotionOffset(now + 100), 0)
  reducedMotion = false
  assert.equal(carousel.getHeightMotionOffset(now + 150), 0)
  carousel.wobbleForControlHeight('lowered')
  carousel.setActive(false)
  assert.equal(carousel.getHeightMotionOffset(now + 100), 0)
  assert.equal(properties.get('--carousel-preview-motion-y'), '0px')
})

test('zoom refresh restores promotion on the next frame and limits repaint frequency', () => {
  const refresh = createNanoscaleRasterRefresh()
  assert.equal(refresh(0, 1, 0, false), false)
  assert.equal(refresh(0, 1.6, 200, true), true)
  assert.equal(refresh(0, 1.8, 216, true), false)
  assert.equal(refresh(0, 3, 250, true), false)
  assert.equal(refresh(0, 3, 400, true), true)
  assert.equal(refresh(0, 3, 416, false), false)
  assert.equal(refresh(1, 1, 600, true), false)
})

test('a quick flick can sharpen before the first interval elapses', () => {
  const refresh = createNanoscaleRasterRefresh()
  refresh(0, 1, 0, false)
  assert.equal(refresh(0, 1.6, 50, true), true)
  assert.equal(refresh(0, 1.8, 66, true), false)
  assert.equal(refresh(0, 3, 100, true), false)
})

test('framebuffer crop uses bottom-left pixels and retains the full blur guard band', () => {
  const canvas = { left: -100, right: 1100, top: -750, bottom: 2000, width: 1200, height: 2750 }
  const stage = { left: 0, right: 1080, top: 0, bottom: 1920 }
  assert.deepEqual(visibleFramebufferRegion(1200, 2750, canvas, stage, 9), {
    x: 91, y: 71, width: 1098, height: 1938
  })
  assert.deepEqual(visibleFramebufferRegion(600, 1375, canvas, stage, 9), {
    x: 41, y: 31, width: 558, height: 978
  })
})

test('framebuffer cropping keeps an unclipped scene intact and handles offstage canvases', () => {
  const canvas = { left: 0, right: 100, top: 0, bottom: 100, width: 100, height: 100 }
  assert.deepEqual(visibleFramebufferRegion(100, 100, canvas, canvas, 9), {
    x: 0, y: 0, width: 100, height: 100
  })
  assert.deepEqual(visibleFramebufferRegion(100, 100, canvas, { left: 200, right: 300, top: 0, bottom: 100 }, 9), {
    x: 0, y: 0, width: 0, height: 0
  })
})
