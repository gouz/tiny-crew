import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from '../panel/vendor/three.js'
import { createNav } from '../panel/nav.js'

const v = (x, z) => new THREE.Vector3(x, 0, z)
const box = (x0, z0, x1, z1) => new THREE.Box3(new THREE.Vector3(x0, 0, z0), new THREE.Vector3(x1, 1, z1))
// does the polyline from → path cross the box (sampled every 2 cm)?
function crosses(from, path, b) {
  let a = from
  for (const p of path) {
    for (let t = 0; t <= 1; t += 0.02 / Math.max(a.distanceTo(p), 0.02)) {
      const q = new THREE.Vector3().lerpVectors(a, p, t)
      if (q.x > b.min.x && q.x < b.max.x && q.z > b.min.z && q.z < b.max.z) return true
    }
    a = p
  }
  return false
}

test('an open floor is one straight segment', () => {
  const path = createNav().findPath(v(-3, 0), v(3, 0))
  assert.equal(path.length, 1)
  assert.ok(path[0].equals(v(3, 0)))
})

test('walks round a wall instead of through it, and ends exactly on the target', () => {
  const nav = createNav()
  const wall = box(-0.5, -2, 0.5, 2)
  nav.add(wall)
  const path = nav.findPath(v(-3, 0), v(3, 0))
  assert.ok(path.length >= 2, 'needs at least one turn')
  assert.ok(!crosses(v(-3, 0), path, wall))
  assert.ok(path.at(-1).equals(v(3, 0)))
})

test('reaches a work spot that sits right against its desk', () => {
  const nav = createNav()
  const desk = box(-0.45, -0.4, 0.45, 0.45)
  nav.add(desk)
  const spot = v(0, -0.6)
  const path = nav.findPath(v(3, -0.6), spot)
  assert.ok(path.at(-1).equals(spot))
  assert.ok(!crosses(v(3, -0.6), path, desk))
})

test('a walled-in target falls back to a straight line', () => {
  const nav = createNav()
  for (const b of [box(-1, -1, 1, -0.6), box(-1, 0.6, 1, 1), box(-1, -1, -0.6, 1), box(0.6, -1, 1, 1)]) nav.add(b)
  assert.equal(nav.findPath(v(-3, 0), v(0, 0)).length, 1)
})

test('reset forgets the props and bumps the version', () => {
  const nav = createNav()
  nav.add(box(-0.5, -2, 0.5, 2))
  const before = nav.version
  nav.reset()
  assert.ok(nav.version > before)
  assert.equal(nav.findPath(v(-3, 0), v(3, 0)).length, 1)
})
