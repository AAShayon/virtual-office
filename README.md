# Virtual Office

A 3D office in the browser. You are the MD and owner: you write one request, and Claude agents do the rest.

1. You brief the CEO. The CEO writes down what they understood and the focus points.
2. The CEO hires a team: PM, BA, Senior SWE, QA and a security reviewer always, plus developers or a designer if the work needs them.
3. The team meets, and the CEO closes the meeting with decisions.
4. The PM writes the board: stories and tasks, each with its focus point, instructions and acceptance criteria.
5. Builders work in parallel, QA and security both check the files, work that either rejects goes back once, and the CEO reports to you.

Each request is a new round in the same project, with its own tasks on the board.

## Start

Needs Node 20 or newer, git, and the `claude` command.

```bash
npm install
```

```bash
npm start
```

Then open http://localhost:4310. Use `PORT=4400 npm start` for another port. The next port up (4311) shows what the team built, kept apart so its scripts cannot control the office.

## Who uses which model

Set in `office.config.json`. Decisions, testing and security share one lead model: the CEO plus the roles in `leadRoles` (PM, Senior SWE, QA, security reviewer); the CEO picks models for everyone else from the ones you allow.

| AI account | Lead model | Other staff | Needs |
|---|---|---|---|
| Claude account (preferred) | Opus 5.6 or Fable 5.2 | Sonnet 5.6, Haiku 5.5, DeepSeek on AgentRouter, Haiku on Tokens.bd, Qwen CLI | `claude auth login` |
| Tokens.bd | Haiku 5.5 | Haiku 5.5, Qwen 3.7 Flash, GLM 5.3 Flash, DeepSeek on AgentRouter | the key in `TOKENSBD_API_KEY` or its key file |
| AgentRouter | DeepSeek V4.1 Flash | same | the key in `~/.config/agentrouter/api-key` |
| Local gateway | whatever the gateway serves | same | the gateway in `~/.claude/settings.json` |

A worker model written as `account:model` runs on that other account, so Opus can lead while cheaper models build.

If the preferred account is not ready, the office picks one that is and says so. The Team tab shows a warning when a different model answered than the one asked for, because a gateway can swap models silently.

## Git, import and export

Everything about a project is in `sessions/<id>/`:

| File | Contents |
|---|---|
| `session.json` | team, board, rounds, token counts |
| `events.jsonl` | every step, used for Replay |
| `minutes.md` | the meeting and board as readable text |
| `work/` | the files the team built |

The office commits that folder after planning, after each task and at the end. It never pushes. Ways to bring sessions in:

- Clone this repository: its sessions are listed when you start the office.
- **Import session file**: a file saved with Export.
- **Import Claude chat**: a Claude Code conversation from this computer, used as background for the next request. Its text is committed too. Known key and password formats are masked, but read `context.md` before you push to a shared repository.
- From another copy of this project, or from an export:

```bash
npm run import -- /path/to/other/virtual-office
```

## Permissions

Staff can read and edit files only in the project's `work/` folder. They cannot run commands unless you tick **Let staff run node, npm and python**. Those programs are not sandboxed and can reach the rest of your computer, so leave it off for requests you do not trust. With it off, QA judges by reading the code and nothing is executed. The server only accepts connections from this computer.

## Tests

```bash
npm test
```

The tests use a stand-in for the AI, so they cost nothing.
