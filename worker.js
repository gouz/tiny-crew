// Gathers the agents of every workspace (worktree) of the focused workspace's project,
// with their token use (session history) and the last tool each one ran.
export default function activate(orca) {
  const call = (method, params = {}) => orca.host.call(method, params)

  // terminalId -> last 10 { text, at }, newest last; ponytail: in memory, lost when the idle worker stops (the panel keeps its own copy)
  const activity = new Map()
  let pending = null
  orca.hooks.on('agent.tool.after', (e) => {
    if (!e.terminalId) return
    const list = activity.get(e.terminalId) ?? []
    list.push({ text: describe(e.tool, e.input), at: Date.now() })
    activity.delete(e.terminalId) // re-insert so the Map stays ordered by last use
    activity.set(e.terminalId, list.slice(-10))
    // closed terminals never say so: keep the 50 most recent (also keeps posts far below 256 KiB)
    if (activity.size > 50) activity.delete(activity.keys().next().value)
    // posts are capped at 200 per 10 s: send at most one batch a second
    pending ??= setTimeout(() => {
      pending = null
      try { orca.panels.post('activity', Object.fromEntries(activity)) }
      catch (err) { orca.log('activity post failed: ' + err.message) } // never crash the worker over a display update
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
          }
        }))
        .catch(() => []))) // a workspace closed meanwhile: skip it
    return { agents: lists.flat() }
  })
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
