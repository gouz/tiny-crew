// Walkable grid over the diorama: props are boxes, agents find their way round them with A*.
import * as THREE from './vendor/three.js'

export function createNav() {
  let solids = [], blocked = null
  const api = {
    version: 0,
    add(box) { solids.push(box); blocked = null; api.version++ },
    reset(w = 7, d = 5) { // ground size in tiles; the grid adds a one-tile margin all round
      solids = []; blocked = null; api.version++
      X0 = -w / 2 - 1; Z0 = -d / 2 - 1; NX = Math.ceil((w + 2) / CELL); NZ = Math.ceil((d + 2) / CELL)
    },
    findPath,
  }
  const CELL = 0.25, RADIUS = 0.18
  let X0, Z0, NX, NZ
  api.reset()
  const cellOf = (v) => [
    THREE.MathUtils.clamp(Math.floor((v.x - X0) / CELL), 0, NX - 1),
    THREE.MathUtils.clamp(Math.floor((v.z - Z0) / CELL), 0, NZ - 1)]
  const centre = (k) => new THREE.Vector3(X0 + (k % NX + 0.5) * CELL, 0, Z0 + (Math.floor(k / NX) + 0.5) * CELL)
  function grid() {
    if (blocked) return blocked
    blocked = new Uint8Array(NX * NZ)
    for (let k = 0; k < NX * NZ; k++) {
      const c = centre(k)
      blocked[k] = solids.some((b) => c.x > b.min.x - RADIUS && c.x < b.max.x + RADIUS && c.z > b.min.z - RADIUS && c.z < b.max.z + RADIUS) ? 1 : 0
    }
    return blocked
  }
  const free = (i, j) => i >= 0 && j >= 0 && i < NX && j < NZ && !grid()[i + j * NX]
  function clear(a, b) { // straight segment a→b crosses no blocked cell
    const steps = Math.ceil(a.distanceTo(b) / (CELL / 2))
    for (let s = 1; s < steps; s++) {
      const [i, j] = cellOf(new THREE.Vector3().lerpVectors(a, b, s / steps))
      if (!free(i, j)) return false
    }
    return true
  }
  // ponytail: linear-scan open list, fine for grids of a few thousand cells; use a heap if the ground grows a lot
  function findPath(from, to) {
    const [si, sj] = cellOf(from), [ti, tj] = cellOf(to)
    const start = si + sj * NX, goal = ti + tj * NX
    const g = new Float32Array(NX * NZ).fill(Infinity), f = new Float32Array(NX * NZ).fill(Infinity)
    const came = new Int32Array(NX * NZ).fill(-1)
    const h = (k) => { const dx = Math.abs(k % NX - ti), dz = Math.abs(Math.floor(k / NX) - tj); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz) }
    g[start] = 0; f[start] = h(start)
    const open = [start]
    while (open.length) {
      let best = 0
      for (let n = 1; n < open.length; n++) if (f[open[n]] < f[open[best]]) best = n
      const k = open[best]
      open[best] = open[open.length - 1]; open.pop()
      if (k === goal) break
      const i = k % NX, j = Math.floor(k / NX)
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
        const ni = i + di, nj = j + dj, nk = ni + nj * NX
        if ((!di && !dj) || ni < 0 || nj < 0 || ni >= NX || nj >= NZ) continue
        if (nk !== goal && !free(ni, nj)) continue // a work spot may sit right against its prop
        if (di && dj && !(free(i + di, j) && free(i, j + dj))) continue // no cutting corners
        const ng = g[k] + (di && dj ? 1.414 : 1)
        if (ng < g[nk]) { g[nk] = ng; f[nk] = ng + h(nk); came[nk] = k; if (!open.includes(nk)) open.push(nk) }
      }
    }
    if (goal !== start && came[goal] === -1) return [to.clone()] // no way round: go straight
    const pts = []
    for (let k = goal; k !== start && k !== -1; k = came[k]) pts.unshift(centre(k))
    pts[pts.length - 1] = to.clone()
    // keep only the turns: skip every point the previous kept one can see past
    const out = []
    let from_ = from
    for (let n = 0; n < pts.length; n++) {
      if (n === pts.length - 1 || !clear(from_, pts[n + 1])) { out.push(pts[n]); from_ = pts[n] }
    }
    return out
  }

  return api
}
