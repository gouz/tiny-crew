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
    activity.set(e.terminalId, list.slice(-10))
    // posts are capped at 200 per 10 s: send at most one batch a second
    pending ??= setTimeout(() => {
      pending = null
      orca.panels.post('activity', Object.fromEntries(activity))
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

const base = (p) => String(p ?? '').split('/').pop()
export function describe(tool, input = {}) {
  switch (tool) {
    case 'Read': return 'Reading ' + base(input.file_path)
    case 'Edit': case 'MultiEdit': return 'Editing ' + base(input.file_path)
    case 'Write': return 'Writing ' + base(input.file_path)
    case 'Bash': return '$ ' + String(input.command ?? '').split('\n')[0].slice(0, 40)
    case 'Grep': return 'Searching "' + String(input.pattern ?? '').slice(0, 30) + '"'
    case 'Glob': return 'Listing ' + String(input.pattern ?? '')
    case 'WebFetch': case 'WebSearch': return 'Browsing the web'
    case 'Task': case 'Agent': return 'Delegating to a subagent'
    case 'TodoWrite': return 'Planning'
    default: return tool
  }
}
