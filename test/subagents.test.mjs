// node --test test/
import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, symlinkSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import activate from '../worker.js'

// a stand-in for Orca: one workspace, one Claude terminal, whose state the test sets
function fakeOrca() {
  const hooks = {}, handlers = {}, posts = []
  const host = { state: 'working' }
  const orca = {
    host: {
      call: async (m) => ({
        'workspace.readContext': { workspaceId: 'w' },
        'workspace.list': { workspaces: [{ id: 'w', name: 'repo', branch: 'main', projectId: 'p', status: { terminalCount: 1 } }] },
        'agent.listSessions': { sessions: [] },
        'agents.list': { agents: [{ terminalId: 't1', title: 'Lead', state: host.state }] },
      })[m],
    },
    hooks: { on: (ev, fn) => { hooks[ev] = fn } },
    panels: { handle: (n, fn) => { handlers[n] = fn }, post: (name, value) => posts.push({ name, value }) },
    log() {},
  }
  activate(orca)
  return { hooks, posts, host, list: async () => (await handlers['project.agents']()).agents }
}
const spawn = (callId, extra = {}) => ({ terminalId: 't1', tool: 'Agent', callId, input: { description: 'Review auth', subagent_type: 'Explore', ...extra } })
const reported = (o) => o.posts.find((p) => p.name === 'subagent.done')?.value

test('a subagent shows up under its parent, and reports back when its call returns', async () => {
  const o = fakeOrca()
  o.hooks['agent.tool.before'](spawn('c1'))
  const [, sub] = await o.list()
  assert.equal(sub.title, 'Review auth')
  assert.equal(sub.coordinator, 't1')
  assert.equal(sub.subagent, true)
  assert.ok(o.posts.some((p) => p.name === 'subagents'))
  o.hooks['agent.tool.after'](spawn('c1'))
  assert.deepEqual(reported(o), { id: 'sub:c1', parent: 't1' })
  assert.equal((await o.list()).length, 1)
})

test('a background subagent stays while its parent waits, and reports when Claude marks it finished', async () => {
  mock.timers.enable({ apis: ['setInterval'] })
  const dir = mkdtempSync(join(tmpdir(), 'tiny-crew-'))
  try {
    const o = fakeOrca()
    writeFileSync(join(dir, 'agent-a1.jsonl'), '')
    writeFileSync(join(dir, 'agent-a1.meta.json'), '{"finished":false}')
    o.hooks['agent.tool.before'](spawn('c2'))
    o.hooks['agent.tool.after']({ ...spawn('c2'), output: { isAsync: true, status: 'async_launched', outputFile: join(dir, 'a1.output') } })
    symlinkSync(join(dir, 'agent-a1.jsonl'), join(dir, 'a1.output')) // Claude links it just after the launch
    o.host.state = 'done' // the parent waits for the notification
    assert.equal((await o.list()).length, 2)

    const tick = async () => {
      mock.timers.tick(2000)
      for (let i = 0; i < 50 && !reported(o); i++) await new Promise((r) => setTimeout(r, 0))
    }
    await tick()
    assert.equal(reported(o), undefined)
    writeFileSync(join(dir, 'agent-a1.meta.json'), '{"finished":true}')
    await tick()
    assert.deepEqual(reported(o), { id: 'sub:c2', parent: 't1' })
    assert.equal((await o.list()).length, 1)
  } finally {
    mock.timers.reset()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a call that never returns goes once its parent moves on', async () => {
  const o = fakeOrca()
  o.hooks['agent.tool.before'](spawn('c3'))
  o.host.state = 'waiting'
  assert.equal((await o.list()).length, 1)
})

test('other tools, missing call ids and secrets are left out', async () => {
  const o = fakeOrca()
  o.hooks['agent.tool.before']({ terminalId: 't1', tool: 'Bash', callId: 'b', input: { command: 'ls' } })
  o.hooks['agent.tool.before']({ ...spawn(undefined) })
  o.hooks['agent.tool.before'](spawn('c4', { description: 'use TOKEN=abcdef123456', subagent_type: 'API_KEY=zyxwvu987654' }))
  const subs = (await o.list()).slice(1)
  assert.equal(subs.length, 1)
  assert.ok(!subs[0].title.includes('abcdef'))
  assert.ok(!subs[0].agent.includes('zyxwvu'))
})
