import assert from 'node:assert/strict'
import test from 'node:test'
import { Object3D } from 'three'
import {
  createSuperpositionPhysics,
  getSettledCoinFace
} from '../src/js/modules/quantum-vs-classical/superposition-physics.js'

function seededRandom(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 2 ** 32
  }
}

function createPhysics(options = {}) {
  return createSuperpositionPhysics({
    radius: 1, halfHeight: 0.03, floorY: -1.743, peakY: 1.2,
    random: seededRandom(42), ...options
  })
}

test('settled results follow the upward face and reject an edge landing', () => {
  assert.equal(getSettledCoinFace({ x: 0, y: 0, z: 0, w: 1 }), 'Heads')
  assert.equal(getSettledCoinFace({ x: 1, y: 0, z: 0, w: 0 }), 'Tails')
  assert.equal(getSettledCoinFace({ x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 }), null)
})

test('physical trajectories and settled outcomes agree at 30, 60 and 120 FPS', async () => {
  const trajectories = []
  for (const fps of [30, 60, 120]) {
    const physics = await createPhysics()
    try {
      const mesh = new Object3D()
      physics.launch()
      for (let frame = 0; frame < fps / 2; frame += 1) physics.update(1 / fps)
      // Remove interpolation lag when comparing equal simulation times.
      physics.update(1 / 120)
      physics.syncMesh(mesh)
      const airborne = mesh.position.clone()
      let peak = airborne.y
      for (let frame = 0; frame < fps * 11 && !['landed', 'retry'].includes(physics.status); frame += 1) {
        physics.update(1 / fps)
        physics.syncMesh(mesh)
        peak = Math.max(peak, mesh.position.y)
      }
      assert.equal(physics.status, 'landed', physics.retryReason)
      assert.ok(peak < 1.3, 'floor contact must not kick the launch above its intended apex')
      physics.syncMesh(mesh)
      assert.equal(physics.result, getSettledCoinFace(mesh.quaternion))
      assert.ok(mesh.position.y > -1.743, 'coin must not fall through the floor')
      trajectories.push({ airborne, position: mesh.position.clone(), result: physics.result })
    } finally {
      physics.dispose()
    }
  }
  for (const sample of trajectories.slice(1)) {
    // Interpolation is intentionally one fixed step behind the solver.
    assert.ok(sample.airborne.distanceTo(trajectories[0].airborne) < 1e-5)
    assert.ok(sample.position.distanceTo(trajectories[0].position) < 1e-5)
    assert.equal(sample.result, trajectories[0].result)
  }
})

test('the first toss falls normally; later tosses hold at the apex and resume to a physical result', async () => {
  const physics = await createPhysics()
  try {
    const mesh = new Object3D()
    physics.launch(1, { pauseAtApex: true })
    for (let frame = 0; frame < 240 && physics.status !== 'bullet'; frame += 1) physics.update(1 / 120)
    assert.equal(physics.status, 'bullet')
    assert.equal(physics.result, null)
    physics.syncMesh(mesh)
    const apex = mesh.position.y
    const orientation = mesh.quaternion.clone()
    for (let frame = 0; frame < 600; frame += 1) physics.update(1 / 120)
    physics.syncMesh(mesh)
    assert.ok(Math.abs(mesh.position.y - apex) < 0.002)
    assert.ok(orientation.angleTo(mesh.quaternion) > 0.1, 'coin should keep turning in slow motion')
    assert.equal(physics.status, 'bullet')
    physics.resume()
    for (let frame = 0; frame < 1440 && !['landed', 'retry'].includes(physics.status); frame += 1) {
      physics.update(1 / 120)
    }
    assert.equal(physics.status, 'landed', physics.retryReason)
    physics.syncMesh(mesh)
    assert.equal(physics.result, getSettledCoinFace(mesh.quaternion))
  } finally {
    physics.dispose()
  }
})

test('weak and strong swipes keep the apex in the lesson frame without ground-driven kicks', async () => {
  for (const strength of [0.96, 1.12]) {
    const physics = await createPhysics({ peakY: 1.3 })
    try {
      const mesh = new Object3D()
      physics.launch(strength, { pauseAtApex: true })
      for (let frame = 0; frame < 360 && physics.status !== 'bullet'; frame += 1) physics.update(1 / 120)
      assert.equal(physics.status, 'bullet')
      physics.syncMesh(mesh)
      assert.ok(mesh.position.y > 1.15 && mesh.position.y < 1.45, `Apex ${mesh.position.y}`)
      assert.ok(Math.abs(mesh.position.x) < 0.1 && Math.abs(mesh.position.z) < 0.1)
    } finally {
      physics.dispose()
    }
  }
})

test('stalled frames are bounded, airborne launches are ignored, and reset clears a toss', async () => {
  const physics = await createPhysics()
  try {
    const mesh = new Object3D()
    physics.launch()
    physics.update(20)
    physics.syncMesh(mesh)
    assert.equal(physics.status, 'rising')
    assert.ok(mesh.position.y < 0, 'a stalled frame must not advance seconds of physics')
    const before = mesh.position.clone()
    physics.launch(1, { pauseAtApex: true })
    physics.syncMesh(mesh)
    assert.deepEqual(mesh.position, before)
    physics.reset()
    assert.equal(physics.status, 'ready')
    assert.equal(physics.result, null)
    physics.dispose()
    physics.dispose()
    physics.update(1)
  } finally {
    physics.dispose()
  }
})

test('aborted initialization cannot create an abandoned physics world', async () => {
  await assert.rejects(createPhysics({ signal: AbortSignal.abort() }), { name: 'AbortError' })
})

test('an unsettled toss requests a bounded retry without inventing a result and can be reset', async () => {
  const physics = await createPhysics({ gravity: -0.1, radius: 0.1, halfHeight: 0.003 })
  try {
    physics.launch()
    for (let frame = 0; frame < 1440 && !['landed', 'retry'].includes(physics.status); frame += 1) {
      physics.update(1 / 120)
    }
    assert.equal(physics.status, 'retry')
    assert.equal(physics.result, null)
    assert.match(physics.retryReason, /play area|settle/)
    physics.reset()
    assert.equal(physics.retryReason, null)
    physics.launch()
    assert.equal(physics.status, 'rising')
  } finally {
    physics.dispose()
  }
})

test('floor impact is reported once before settling, not during flight or the superposition hold', async () => {
  for (const fps of [30, 60, 120]) {
    for (const pauseAtApex of [false, true]) {
      const impacts = []
      const physics = await createPhysics({
        onImpact: () => impacts.push({ status: physics.status, result: physics.result })
      })
      try {
        physics.launch(1, { pauseAtApex })
        for (let frame = 0; frame < fps / 2; frame += 1) physics.update(1 / fps)
        assert.deepEqual(impacts, [])
        if (pauseAtApex) {
          for (let frame = 0; frame < fps * 2 && physics.status !== 'bullet'; frame += 1) {
            physics.update(1 / fps)
          }
          assert.equal(physics.status, 'bullet')
          for (let frame = 0; frame < fps * 5; frame += 1) physics.update(1 / fps)
          assert.deepEqual(impacts, [])
          physics.resume()
        }
        for (let frame = 0; frame < fps * 12; frame += 1) physics.update(1 / fps)
        assert.deepEqual(impacts, [{ status: 'falling', result: null }])
      } finally {
        physics.dispose()
      }
    }
  }
})

test('new tosses rearm the impact event, while reset and disposal do not emit it', async () => {
  let impacts = 0
  const physics = await createPhysics({ onImpact: () => impacts++ })
  try {
    physics.launch()
    for (let frame = 0; frame < 1440; frame += 1) physics.update(1 / 120)
    assert.equal(physics.status, 'landed')
    assert.equal(impacts, 1)
    physics.launch()
    for (let frame = 0; frame < 1440; frame += 1) physics.update(1 / 120)
    assert.equal(impacts, 2)
    physics.reset()
    physics.update(1)
    assert.equal(impacts, 2)
    physics.launch()
    physics.update(0.1)
    physics.reset()
    physics.update(1)
    assert.equal(impacts, 2)
    physics.dispose()
    physics.update(1)
    assert.equal(impacts, 2)
  } finally {
    physics.dispose()
  }
})
