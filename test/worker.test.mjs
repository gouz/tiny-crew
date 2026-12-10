// node --test test/
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { describe as say } from '../worker.js'

test('summarises the usual tools', () => {
  assert.equal(say('Edit', { file_path: '/repo/src/app.ts' }), 'Editing app.ts')
  assert.equal(say('Read', { file_path: 'C:\\repo\\notes.md' }), 'Reading notes.md')
  assert.equal(say('Bash', { command: 'npm test\nnpm run lint' }), '$ npm test')
  assert.equal(say('mcp__x__thing', {}), 'mcp__x__thing')
})

test('survives whatever an agent sends', () => {
  for (const input of [null, undefined, 'text', 42, [], { command: { a: 1 } }]) {
    assert.equal(typeof say('Bash', input), 'string')
  }
  assert.equal(say(undefined, null), 'tool')
  assert.ok(say('x'.repeat(10_000), {}).length <= 80)
})

test('masks credentials, even when the command is cut', () => {
  const cases = [
    'export GITHUB_TOKEN=ghp_abcdefghijklmnopqrstuvwxyz0123',
    'curl -H "Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.payload" https://api.example.com',
    'git clone https://bob:hunter2hunter2@example.com/repo.git',
    'mysql --password=supersecretvalue -u root',
    'echo sk-ant-api03-abcdefghijklmnop',
    'AWS_SECRET_ACCESS_KEY=wJalrXUtnFEMI/K7MDENG aws s3 ls',
  ]
  for (const command of cases) {
    const out = say('Bash', { command })
    for (const secret of ['ghp_abc', 'eyJhbG', 'hunter2', 'supersecret', 'sk-ant', 'wJalrX']) {
      assert.ok(!out.includes(secret), `${out} leaks ${secret}`)
    }
  }
  assert.equal(say('Grep', { pattern: 'API_KEY=abc123' }), 'Searching "API_KEY=***"')
})
