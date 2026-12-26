# Virtual Office

**Live:** https://aashayon.github.io/virtual-office/ (no login; replays recorded projects)

A 3D office in the browser. You are the MD and owner: you write one request, and Claude agents do the rest.

1. You brief the CEO. The CEO writes down what they understood and the focus points.
2. The CEO hires a team: PM, BA, Senior SWE, QA and a security reviewer always, plus developers or a designer if the work needs them.
3. The team meets, and the CEO closes the meeting with decisions.
4. The PM writes the board: stories and tasks, each with its focus point, instructions and acceptance criteria.
5. Builders work in parallel, the files are checked for quality and security, rejected work goes back once, and the CEO reports to you.

Each request is a new round in the same project, with its own tasks on the board.

## Start

Needs Node 20 or newer, git, and the `claude` command.

```bash
git clone https://github.com/AAShayon/virtual-office.git
```

```bash
npm install
```

```bash
npm start
```

Then open http://localhost:4310. Use `PORT=4400 npm start` for another port. The next port up (4311) shows what the team built, kept apart so its scripts cannot control the office.

## Who uses which model

Set in `office.config.json` and in the settings under the request box.

| Work | Claude account (preferred) | Tokens.bd |
|---|---|---|
| Decisions, hard tasks, testing, security, fixes | Opus 5.6 or Fable 5.2 | Haiku 5.5 |
| Building | Sonnet 5.6 | Haiku 5.5 or GLM 5.3 Flash |
| Documentation and small edits | Haiku 5.5 | Haiku 5.5 or Qwen 3.7 Flash |

For the Claude account, press **Login to Claude** under the request box and finish in the browser (or run `claude auth login`). Tokens.bd needs `TOKENSBD_API_KEY` or its key file. AgentRouter (DeepSeek) and the gateway in `~/.claude/settings.json` can also be chosen as the account.

AgentRouter and Qwen Code are optional helpers, off by default. When one is on, it gets the small tasks; if it fails, the office switches to another model and says so.

## Token use

The 3D office, walking, replay, cameras and extra staff run in your browser and use no tokens. Only model calls do.

- **Saver** (default): one lead call plans the round, writes the meeting and fills the board. Small rounds get one combined QA and security check, which also drafts the report. The meeting is written by one model on behalf of the team.
- **Full**: every person makes their own call in the meeting, and QA and security always check separately. Slower and uses more tokens.

The Team tab shows the tokens each person used.

If the preferred account is not ready, the office picks one that is and says so. The Team tab shows a warning when a different model answered than the one asked for, because a gateway can swap models silently.

## Views

**Follow work** moves the camera with the project. **CC cameras** shows all six feeds at once; click one to open it. Scroll to zoom, drag to turn, right-drag to move. The receptionist, the barista, visitors and staff without a name tag are scenery.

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

## The live site

GitHub Pages only serves files, so the live site is a read-only copy: it replays the projects in `sessions/` and opens what the team built. New work needs the office running on your computer, because the agents run through your own `claude` command. Every push to `main` tests, rebuilds and publishes the site. Anything in `sessions/` becomes public when you push it.

## Permissions

Staff can read and edit files only in the project's `work/` folder. They cannot run commands unless you tick **Let staff run node, npm and python**. Those programs are not sandboxed and can reach the rest of your computer, so leave it off for requests you do not trust. With it off, QA judges by reading the code and nothing is executed. The server only accepts connections from this computer.

## Tests

```bash
npm test
```

The tests use a stand-in for the AI, so they cost nothing.
