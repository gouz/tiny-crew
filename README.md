# Tiny Crew

An Orca sidebar panel that shows the agents working on your project as tiny 3D characters in a diorama.

![The six worlds: Shop, Skate, Dungeon, Forest, Arcade and Arena, each with an agent and three of its subagents at work](docs/worlds.png)

- Every agent of every worktree of the focused project gets a character and a work spot.
- **working**: busy at its spot · **blocked / waiting**: shakes its head, tag in orange · **done**: walks to the rest corner.
- Agents walk round the furniture and each other (grid A* plus steering), and the room grows when more agents show up.
- When one agent messages another through Orca orchestration (a task, a question, an answer, a report), it walks over to it with a bubble, then back. A dashed line ties each worker to its coordinator, and the details card says who delegated to whom.
- Claude subagents (a skill or a review that fans out) get an avatar of their own next to their parent, and walk over to it with their report when they finish.
- Each tag shows what the agent is doing (last tool call), its tokens and how long it has been in that state.
- Click an agent (or its tag) for its last 10 actions and a **Go to terminal** button.
- Six worlds: Shop, Skate, Dungeon, Forest, Arcade, Arena. Pick one in the panel or in Settings → Tiny Crew.
- Move the view: drag to rotate, right-drag to pan, scroll to zoom; ⟲ puts it back.

## Install

Needs Orca 1.4.259 or newer.

**From Orca:** open Settings → Plugins, choose **Add plugin**, then **From a Git URL…**, paste
`https://github.com/gouz/tiny-crew` and choose **Install**. Orca takes the newest version tag.

**From the command line:**

```sh
orca plugin install gouz/tiny-crew
```

Orca then lists the access below and asks you to approve it before the plugin runs. Once approved,
open the **Tiny Crew** panel from the right sidebar.

## Access it asks for

| Capability | Used for |
| --- | --- |
| `workspace:read`, `agent:read` | listing the project's worktrees and their agents |
| `history:read` | token and message counts of each agent's session |
| `settings:own` | remembering the world |
| `workspace:write` | the Go to terminal button (`terminal.focus` only) |
| hook `agent.tool.after` | the "what is it doing" line (observe only, agents never wait on it) |
| hook `agent.prompt.before` | seeing that Orca hands a message to an agent: only the target terminal is kept, never the text; the hook returns at once so the prompt goes on unchanged |
| hook `agent.tool.before` | spotting a Claude subagent being launched (its description and type, masked); the hook returns at once, so the call goes on unchanged |

To see that a background subagent has finished, the worker reads the `finished` flag in the small file Claude keeps beside the subagent's transcript, never the transcript itself.

Nothing leaves the machine. Shell commands and search patterns shown on tags are cut short and
what looks like a credential (tokens, passwords, `Bearer …`, `user:pass@`) is masked first; the
masking is a heuristic, so mind what is on screen before you share a screenshot.

## Develop

```sh
orca plugin validate .
orca plugin dev watch .
node --test test/          # pathfinding, tool summaries, credential masking, interactions, subagents
```

`panel/vendor/three.js` is built from `vendor/three-entry.js` (three.js 0.187.0 and the addons the panel uses): `npm install && npm run build:three`. The Kenney models ship as glTF (JSON) with their colour maps beside them.

`panel/vendor/three.js` is three.js 0.187 with `GLTFLoader`, `SkeletonUtils` and `OrbitControls`, bundled with esbuild
because panels have no network and no bare imports.

## Credits

- 3D models: [Kenney](https://kenney.nl) Mini Characters, Mini Shop, Mini Skate, Mini Dungeon, Mini Forest, Mini Arcade, Mini Arena (CC0, see `panel/assets/LICENSE-kenney.txt`).
- [three.js](https://threejs.org) (MIT, see `panel/vendor/LICENSE-three.txt`).
