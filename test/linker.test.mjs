import { test } from 'node:test'
import assert from 'node:assert/strict'
import { kindOf, createLinker } from '../worker.js'

test('reads the kind of message from the orchestration command', () => {
  const orca = '/Applications/Orca.app/Contents/Resources/bin/orca'
  assert.equal(kindOf(`${orca} orchestration worker-start --environment local --spec "fix" --agent claude`), 'task')
  assert.equal(kindOf('orca orchestration ask --body "which branch?"'), 'question')
  assert.equal(kindOf('orca orchestration reply --id m1 --body main'), 'answer')
  assert.equal(kindOf('orca orchestration send --to dispatch:d1 --subject x --body y'), 'message')
  assert.equal(kindOf('orca orchestration worker_done --status succeeded'), 'done')
  assert.equal(kindOf('orca terminal send --terminal t2 --text hi'), 'message')
  assert.equal(kindOf('orca orchestration inbox --terminal run:r1'), null)
  assert.equal(kindOf('npm test'), null)
  assert.equal(kindOf(undefined), null)
})

function clock() {
  let t = 1_000
  return { now: () => t, tick: (ms) => { t += ms } }
}

test('pairs a command with the prompt it causes, in either order', () => {
  const links = [], c = clock()
  const l = createLinker((x) => links.push(x), { now: c.now })
  l.command('coord', 'task'); c.tick(500); l.prompt('worker')
  l.prompt('coord'); c.tick(200); l.command('worker', 'question')
  assert.deepEqual(links, [
    { from: 'coord', to: 'worker', kind: 'task' },
    { from: 'worker', to: 'coord', kind: 'question' },
  ])
})

test('never pairs an agent with itself, and forgets stale halves', () => {
  const links = [], c = clock()
  const l = createLinker((x) => links.push(x), { now: c.now, windowMs: 1_000 })
  l.command('a', 'message'); l.prompt('a') // a person's prompt to the sender itself
  assert.equal(links.length, 0)
  c.tick(5_000)
  l.prompt('b') // the command above is too old to explain this one
  assert.equal(links.length, 0)
  l.command('c', 'message')
  assert.deepEqual(links, [{ from: 'c', to: 'b', kind: 'message' }])
})
