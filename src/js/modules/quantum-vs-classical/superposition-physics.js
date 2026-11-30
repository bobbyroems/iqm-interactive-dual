import { Quaternion, Vector3 } from 'three'
import { waitForTask } from '../../core/abortable-task.js'

const STEP = 1 / 120
const MAX_FRAME_TIME = 0.1
const SETTLE_TIME = 0.3
const MAX_FLIGHT_TIME = 10
let rapierPromise

function loadRapier() {
  rapierPromise ??= import('@dimforge/rapier3d-compat').then(async ({ default: RAPIER }) => {
    await RAPIER.init()
    return RAPIER
  }).catch(error => {
    rapierPromise = null
    throw error
  })
  return rapierPromise
}

export function getSettledCoinFace(rotation) {
  const normalY = 1 - 2 * (rotation.x ** 2 + rotation.z ** 2)
  if (normalY > 0.92) return 'Heads'
  if (normalY < -0.92) return 'Tails'
  return null
}

export async function createSuperpositionPhysics({
  radius, halfHeight, floorY, peakY, gravity = -11.5, signal, random = Math.random, onImpact
}) {
  const RAPIER = await waitForTask(loadRapier(), signal)
  signal?.throwIfAborted()
  const world = new RAPIER.World({ x: 0, y: gravity, z: 0 })
  try {
    world.timestep = STEP
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
      .setCcdEnabled(true)
      .setAdditionalSolverIterations(4)
      .setAngularDamping(0.12))
    const coin = world.createCollider(RAPIER.ColliderDesc.cylinder(halfHeight, radius)
      .setFriction(0.65)
      .setRestitution(0.3), body)
    const floor = world.createCollider(RAPIER.ColliderDesc.cuboid(8, 0.1, 8)
      .setTranslation(0, floorY - 0.1, 0)
      .setFriction(0.65)
      .setRestitution(0.3))
    const position = new Vector3()
    const rotation = new Quaternion()
    const previousPosition = new Vector3()
    const previousRotation = new Quaternion()
    const savedLinearVelocity = new Vector3()
    const savedAngularVelocity = new Vector3()
    const launchRotation = new Quaternion()
    const up = new Vector3(0, 1, 0)
    let accumulator = 0
    let settledTime = 0
    let flightTime = 0
    let bulletTime = false
    let disposed = false
    let status = 'ready'
    let result = null
    let retryReason = null
    let touchingFloor = false
    let floorImpact = false
    let impactReported = false

    function readTransform() {
      position.copy(body.translation())
      rotation.copy(body.rotation())
    }

    function checkContacts(manifold) {
      for (let index = 0; index < manifold.numContacts(); index += 1) {
        if (manifold.contactDist(index) <= 0.01) touchingFloor = true
        if (manifold.contactImpulse(index) > 0) floorImpact = true
      }
    }

    function reset() {
      body.setGravityScale(1, true)
      body.setTranslation({ x: 0, y: floorY + halfHeight + 0.002, z: 0 }, true)
      body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true)
      body.setLinvel({ x: 0, y: 0, z: 0 }, true)
      body.setAngvel({ x: 0, y: 0, z: 0 }, true)
      body.sleep()
      accumulator = settledTime = flightTime = 0
      status = 'ready'
      result = retryReason = null
      impactReported = false
      readTransform()
      previousPosition.copy(position)
      previousRotation.copy(rotation)
    }

    function retry(reason) {
      retryReason = reason
      status = 'retry'
      body.sleep()
    }

    function step() {
      previousPosition.copy(position)
      previousRotation.copy(rotation)
      world.step()
      readTransform()
      if (status === 'bullet') return

      flightTime += STEP
      if (Math.abs(position.x) > 1.4 || Math.abs(position.z) > 1.8 ||
          position.y < floorY - radius || flightTime > MAX_FLIGHT_TIME) {
        retry('The coin left the play area or did not settle.')
        return
      }
      const linear = body.linvel()
      const angular = body.angvel()
      if (status === 'rising' && linear.y <= 0) {
        if (bulletTime) {
          savedLinearVelocity.copy(linear)
          savedAngularVelocity.copy(angular)
          body.setGravityScale(0, true)
          body.setLinvel({ x: 0, y: 0, z: 0 }, true)
          body.setAngvel({
            x: angular.x * 0.07, y: angular.y * 0.07, z: angular.z * 0.07
          }, true)
          status = 'bullet'
          return
        }
        status = 'falling'
      }
      if (status !== 'falling') return

      touchingFloor = false
      floorImpact = false
      world.contactPair(coin, floor, checkContacts)
      if (floorImpact && !impactReported) {
        impactReported = true
        onImpact?.()
      }
      const still = Math.hypot(linear.x, linear.y, linear.z) < 0.12 &&
        Math.hypot(angular.x, angular.y, angular.z) < 0.2
      settledTime = touchingFloor && still ? settledTime + STEP : 0
      if (settledTime < SETTLE_TIME) return
      result = getSettledCoinFace(rotation)
      if (!result) {
        retry('The coin settled on its edge.')
        return
      }
      status = 'landed'
      body.sleep()
    }

    reset()
    return {
      get status() { return status },
      get result() { return result },
      get retryReason() { return retryReason },
      reset,
      launch(strength = 1, { pauseAtApex = false } = {}) {
        if (status !== 'ready' && status !== 'landed') return
        bulletTime = pauseAtApex
        result = retryReason = null
        impactReported = false
        accumulator = settledTime = flightTime = 0
        // A random yaw changes the tumble axis without choosing a landing face.
        launchRotation.setFromAxisAngle(up, random() * Math.PI * 2)
        launchRotation.multiply(rotation)
        body.setRotation(launchRotation, true)
        body.setLinvel({ x: 0, y: 0, z: 0 }, true)
        // Lift clear of the support before spinning, as a hand would. Starting
        // the tumble against the floor converts spin into an extra upward kick.
        body.setTranslation({ x: 0, y: floorY + halfHeight + radius * 0.22, z: 0 }, true)
        readTransform()
        const speed = Math.sqrt(2 * Math.abs(gravity) * (peakY - position.y)) *
          Math.max(0.99, Math.min(1.02, strength))
        body.applyImpulse({
          x: (random() - 0.5) * 0.12 * body.mass(),
          y: speed * body.mass(),
          z: (random() - 0.5) * 0.12 * body.mass()
        }, true)
        body.setAngvel({
          x: (7 + random() * 2) * Math.max(0.94, Math.min(1.1, strength)),
          y: (random() - 0.5) * 1.2,
          z: (random() - 0.5) * 2
        }, true)
        readTransform()
        previousPosition.copy(position)
        previousRotation.copy(rotation)
        status = 'rising'
      },
      resume() {
        if (status !== 'bullet') return
        body.setGravityScale(1, true)
        body.setLinvel(savedLinearVelocity, true)
        body.setAngvel(savedAngularVelocity, true)
        status = 'falling'
      },
      update(delta) {
        if (disposed || status === 'ready' || status === 'landed' || status === 'retry') return
        accumulator += Math.max(0, Math.min(MAX_FRAME_TIME, delta))
        while (accumulator + 1e-10 >= STEP) {
          accumulator = Math.max(0, accumulator - STEP)
          step()
          if (status === 'landed' || status === 'retry') break
        }
      },
      syncMesh(mesh) {
        const alpha = status === 'landed' || status === 'ready' ? 1 : accumulator / STEP
        mesh.position.lerpVectors(previousPosition, position, alpha)
        mesh.quaternion.slerpQuaternions(previousRotation, rotation, alpha)
      },
      dispose() {
        if (disposed) return
        disposed = true
        world.free()
      }
    }
  } catch (error) {
    world.free()
    throw error
  }
}
