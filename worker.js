import { readFile, realpath, stat } from 'node:fs/promises'
import { isAbsolute } from 'node:path'
// Gathers the agents of every workspace (worktree) of the focused workspace's project,
// with their token use (session history), the last tool each one ran, and who talks to whom.
export default function activate(orca) {
  const call = (method, params = {}) => orca.host.call(method, params)
  const post = (name, value) => {
    try { orca.panels.post(name, value) }
    catch (err) { orca.log(name + ' post failed: ' + err.message) } // never crash the worker over a display update
  }

  // worker terminal -> coordinator terminal, learnt from dispatches, questions and reports
  const coordinators = new Map()
  const linker = createLinker(({ from, to, kind }) => {
    if (kind === 'task' || kind === 'answer') coordinators.set(to, from)
    if (kind === 'question' || kind === 'done') coordinators.set(from, to)
    if (coordinators.size > 200) coordinators.delete(coordinators.keys().next().value)
    post('interaction', { from, to, kind, at: Date.now() })
  })
  // Orca is about to hand a message to an agent. Only the fact and the target are kept, never the
  // prompt text. Nothing is returned, so the prompt goes on unchanged and at once.
  // Any kind (orchestration, launch, driving): a link still needs an orca command from another agent.
  orca.hooks.on('agent.prompt.before', (e) => {
    if (e.terminalId) linker.prompt(e.terminalId)
  })

  // Claude subagents (Agent/Task tool) run inside their parent's terminal, so Orca lists only the parent.
  // callId -> { parent, title, agent, at, background, file, meta }
  const subagents = new Map()
  // it reported back: the panel walks it over to its parent, then lets it go
  const finish = (id) => {
    const s = subagents.get(id)
    if (s && subagents.delete(id)) post('subagent.done', { id: 'sub:' + id, parent: s.parent })
  }
  orca.hooks.on('agent.tool.before', (e) => { // returns at once: Claude waits on this hook
    if (!isSpawn(e)) return
    subagents.set(e.callId, {
      parent: e.terminalId, at: Date.now(), background: false,
      title: str(e.input?.description || 'subagent').slice(0, 60),
      agent: str(e.input?.subagent_type || 'subagent').slice(0, 30),
    })
    // ponytail: past 100 at once the oldest is dropped from view
    if (subagents.size > 100) subagents.delete(subagents.keys().next().value)
    post('subagents', subagents.size)
  })
  // background subagents end without telling Orca: look every 2 s
  let checking = false
  setInterval(async () => {
    if (checking) return
    checking = true
    try { for (const [id, s] of subagents) if (s.background && await ended(s)) finish(id) }
    finally { checking = false }
  }, 2000).unref?.()

  // terminalId -> last 10 { text, at }, newest last; ponytail: in memory, lost when the idle worker stops (the panel keeps its own copy)
  const activity = new Map()
  let pending = null
  orca.hooks.on('agent.tool.after', (e) => {
    if (!e.terminalId) return
    if (isSpawn(e)) {
      const s = subagents.get(e.callId), out = e.output
      // Claude launches most subagents in the background: the call returns at once, naming the
      // transcript the subagent writes to; a foreground call returns when the subagent is done
      if (s && (out?.isAsync || out?.status === 'async_launched')) {
        s.background = true
        if (typeof out.outputFile === 'string' && isAbsolute(out.outputFile) && out.outputFile.endsWith('.output')) s.file = out.outputFile
      } else finish(e.callId)
    }
    const kind = e.tool === 'Bash' ? kindOf(e.input?.command) : null
    if (kind) linker.command(e.terminalId, kind)
    const list = activity.get(e.terminalId) ?? []
    list.push({ text: describe(e.tool, e.input), at: Date.now() })
    activity.delete(e.terminalId) // re-insert so the Map stays ordered by last use
    activity.set(e.terminalId, list.slice(-10))
    // closed terminals never say so: keep the 50 most recent (also keeps posts far below 256 KiB)
    if (activity.size > 50) activity.delete(activity.keys().next().value)
    // posts are capped at 200 per 10 s: send at most one batch a second
    pending ??= setTimeout(() => {
      pending = null
      post('activity', Object.fromEntries(activity))
    }, 1000)
  })

  orca.panels.handle('terminal.focus', async (input) => {
    if (typeof input?.terminalId !== 'string') throw Object.assign(new Error('terminalId required'), { code: 'invalid_params' })
    return call('terminal.focus', { terminalId: input.terminalId })
  })

  orca.panels.handle('project.agents', async () => {
    const ctx = await call('workspace.readContext')
    if (!ctx) return { agents: [] }
    const [{ workspaces }, history] = await Promise.all([
      call('workspace.list', { includeStatus: true }),
      call('agent.listSessions', { limit: 200 }).catch(() => ({ sessions: [] })),
    ])
    const sessions = new Map(history.sessions.map((s) => [s.sessionId, s]))
    const here = workspaces.find((w) => w.id === ctx.workspaceId)
    const scope = here?.projectId
      ? workspaces.filter((w) => w.projectId === here.projectId && w.status?.terminalCount !== 0)
      : [{ id: ctx.workspaceId, name: ctx.displayName, branch: ctx.branch }]
    const lists = await Promise.all(scope.map((w) =>
      call('agents.list', { workspaceId: w.id })
        .then(({ agents }) => agents.map((a) => {
          const s = sessions.get(a.sessionId)
          return {
            ...a, workspaceId: w.id, workspace: w.name, branch: w.branch,
            tokens: s?.totalTokens ?? null, messages: s?.messageCount ?? null,
            activity: activity.get(a.terminalId) ?? [],
            coordinator: coordinators.get(a.terminalId) ?? null,
          }
        }))
        .catch(() => []))) // a workspace closed meanwhile: skip it
    const agents = lists.flat()
    const parents = new Map(agents.map((a) => [a.terminalId, a]))
    for (const [id, s] of subagents) {
      const p = parents.get(s.parent)
      // parent closed; or a foreground call that never returned (interrupted, refused): its parent moved on;
      // ponytail: or past 2 h, in case an end is never seen
      if (!p || (!s.background && p.state !== 'working') || Date.now() - s.at > 2 * 3600_000) { subagents.delete(id); continue }
      agents.push({
        sessionId: 'sub:' + id, subagent: true, title: s.title, agent: s.agent, state: 'working', stateStartedAt: s.at,
        workspaceId: p.workspaceId, workspace: p.workspace, branch: p.branch, tokens: null, messages: null,
        activity: [], coordinator: s.parent,
      })
    }
    return { agents }
  })
}

// Claude keeps agent-<id>.meta.json beside a subagent's transcript (agent-<id>.jsonl, which the
// .output file links to); it says finished: true at the end. Only that flag is used, never the transcript.
export async function metaOf(file) {
  try {
    const real = await realpath(file)
    return /[\\/]agent-[\w-]+\.jsonl$/.test(real) ? real.replace(/\.jsonl$/, '.meta.json') : null
  } catch { return null }
}
async function ended(s) {
  s.meta ??= s.file && await metaOf(s.file) || null // the link to the transcript appears just after the launch
  if (s.meta) {
    try { return JSON.parse(await readFile(s.meta, 'utf8')).finished === true } catch { /* not written yet */ }
  }
  // ponytail: no bookkeeping (another Claude version): done once the transcript is still for 10 min
  if (!s.file || Date.now() - s.at < 600_000) return false
  try { return Date.now() - (await stat(s.file)).mtimeMs > 600_000 } catch { return true }
}
// Claude always sends the call id, which pairs a spawn with its return
const isSpawn = (e) => (e.tool === 'Agent' || e.tool === 'Task') && !!e.terminalId && typeof e.callId === 'string'

// Which orchestration message an agent's shell command sends, if any.
export function kindOf(command) {
  const c = String(command ?? '')
  const sub = c.match(/\borchestration\s+([a-z_-]+)/)?.[1]
  if (sub) {
    if (sub === 'worker-start' || sub === 'dispatch') return 'task'
    if (sub === 'ask') return 'question'
    if (sub === 'reply') return 'answer'
    if (sub === 'send') return 'message'
    if (/^worker[_-]?done$/.test(sub)) return 'done'
    return null // inbox, check, worker-read…: no message to anyone
  }
  return /\borca\s+terminal\s+send\b/.test(c) ? 'message' : null
}

// Pairs "agent S ran an orchestration command" with "Orca handed a message to terminal T", in
// either order, within a window. Orca names no sender, so this is a deduction: two agents sending
// at the same moment can be paired the wrong way round.
export function createLinker(onLink, { windowMs = 20_000, now = Date.now } = {}) {
  const cmds = [], prompts = []
  function match() {
    const t = now()
    for (const list of [cmds, prompts]) while (list.length && t - list[0].at > windowMs) list.shift()
    for (let i = 0; i < prompts.length; i++) {
      const j = cmds.findIndex((c) => c.from !== prompts[i].to)
      if (j < 0) continue
      const [c] = cmds.splice(j, 1)
      const [p] = prompts.splice(i--, 1)
      onLink({ from: c.from, to: p.to, kind: c.kind })
    }
  }
  return {
    command(from, kind) { cmds.push({ from, kind, at: now() }); match() },
    prompt(to) { prompts.push({ to, at: now() }); match() },
  }
}

const str = (v) => redact(String(v ?? '')) // mask first, cut after: a cut secret no longer matches
const base = (p) => str(p).split(/[\\/]/).pop()

// Tool inputs come from the agent, so treat them as untrusted text: mask what looks like a
// credential before it reaches the screen (and anyone's screenshot), and bound the length.
const SECRETS = [
  [/\b([A-Z0-9_]*(?:TOKEN|SECRET|PASSWORD|PASSWD|API_?KEY|AUTH)[A-Z0-9_]*)=\S+/gi, '$1=***'],
  [/(--?(?:password|passwd|token|secret|api-key)[= ])\S+/gi, '$1***'],
  [/\b(Bearer|Basic)\s+\S+/gi, '$1 ***'],
  [/:\/\/[^/\s:@]+:[^/\s@]+@/g, '://***@'],
  [/\b(?:sk-|ghp_|gho_|ghs_|github_pat_|glpat-|xox[abpr]-|AKIA)[A-Za-z0-9_-]{8,}/g, '***'],
]
export const redact = (text) => SECRETS.reduce((t, [re, to]) => t.replace(re, to), text)

export function describe(tool, input) {
  return summarise(str(tool) || 'tool', input && typeof input === 'object' ? input : {}).slice(0, 80)
}
function summarise(tool, input) {
  switch (tool) {
    case 'Read': return 'Reading ' + base(input.file_path)
    case 'Edit': case 'MultiEdit': return 'Editing ' + base(input.file_path)
    case 'Write': return 'Writing ' + base(input.file_path)
    case 'Bash': return '$ ' + str(input.command).split('\n')[0].slice(0, 40)
    case 'Grep': return 'Searching "' + str(input.pattern).slice(0, 30) + '"'
    case 'Glob': return 'Listing ' + str(input.pattern).slice(0, 40)
    case 'WebFetch': case 'WebSearch': return 'Browsing the web'
    case 'Task': case 'Agent': return 'Delegating to a subagent'
    case 'TodoWrite': return 'Planning'
    default: return tool
  }
}
