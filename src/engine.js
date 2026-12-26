// The office process: briefing -> hiring -> meeting -> board -> parallel work -> QA -> report.
import fs from 'node:fs';
import path from 'node:path';
import { runAgent as defaultRun } from './providers.js';
import { BUILDERS, resolveModel, extractJSON, normalizeTeam, normalizeBoard, schedule } from './plan.js';

const clip = (s, n) => (s.length > n ? s.slice(0, n) + '\n[cut]' : s);
const SPEAK = 'Reply in the language and script the MD used (Bangla, Banglish or English). Speak plainly, in first person, no markdown.';
const JSON_ONLY = 'Answer with one JSON object and nothing else.';

export class Office {
  constructor({ store, git, config, run = defaultRun }) {
    Object.assign(this, { store, git, config, run });
    this.active = null;
    // These people always work with the same model as the CEO.
    this.leadRoles = config.leadRoles ?? [];
    this.listeners = new Set();
  }

  subscribe(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit(id, event, persist = true) {
    const full = persist ? this.store.append(id, event) : { t: Date.now(), ...event };
    for (const fn of this.listeners) fn(id, full);
    return full;
  }

  recover() {
    for (const s of this.store.list()) {
      if (s.status !== 'running') continue;
      const session = this.store.load(s.id);
      session.status = 'interrupted';
      for (const t of session.tasks) if (['doing', 'review'].includes(t.status)) t.status = 'failed';
      if (session.rounds.length) session.rounds.at(-1).status = 'interrupted';
      this.store.save(session);
      this.emit(s.id, { type: 'end', status: 'interrupted', text: 'The office was closed while this was running.' });
    }
  }

  settings({ profile, ceoModel, workers, parallel, allowCommands } = {}, old = {}) {
    const name = profile ?? old.profile ?? this.config.defaultProfile;
    const p = Object.hasOwn(this.config.profiles, name) ? this.config.profiles[name] : null;
    if (!p) throw new Error('Unknown AI account');
    const same = name === old.profile;
    const pick = (list) => p.workers.filter((m) => list?.includes(m));
    const chosen = pick(workers).length ? pick(workers) : same && pick(old.workers).length ? pick(old.workers) : p.workers.filter((m) => m !== 'qwen-cli');
    const ceo = [ceoModel, same ? old.ceoModel : null].find((m) => p.ceo.includes(m)) ?? p.ceo[0];
    return {
      profile: name, ceoModel: ceo, workers: chosen,
      parallel: Math.min(4, Math.max(1, Number(parallel ?? old.parallel) || this.config.limits.parallel)),
      allowCommands: Boolean(allowCommands ?? old.allowCommands ?? false),
    };
  }

  /** Starts a round. Returns the session id straight away; `active.done` settles when the round is over. */
  start({ id, prompt, ...options }) {
    const text = String(prompt ?? '').trim();
    if (!text) throw new Error('Write what you want first');
    if (text.length > 20000) throw new Error('The request is too long (20,000 characters at most)');
    if (this.active) throw new Error('The office is already working on something. Wait or stop it first.');
    let session;
    if (id) {
      session = this.store.load(id);
      const next = this.settings(options, session);
      Object.assign(session, next);
      for (const m of session.team) {
        if (this.leadRoles.includes(m.role)) m.model = next.ceoModel;
        else if (!next.workers.includes(m.model)) m.model = next.workers[0];
      }
    } else session = this.store.create({ title: text.split('\n')[0].slice(0, 80), ...this.settings(options) });
    session.status = 'running';
    session.rounds.push({ n: session.rounds.length + 1, prompt: text, status: 'running', startedAt: new Date().toISOString() });
    this.store.save(session);
    const abort = new AbortController();
    this.active = { id: session.id, abort };
    this.active.done = this.#round(session, abort.signal).finally(() => { this.active = null; });
    return session.id;
  }

  stop(id) {
    if (this.active?.id !== id) throw new Error('This session is not running');
    this.active.abort.abort();
  }

  async #round(session, signal) {
    const round = session.rounds.at(-1);
    const ctx = { session, round, signal, log: [] };
    let status = 'done', text = '';
    try {
      this.emit(session.id, { type: 'round', round: round.n, prompt: round.prompt });
      await this.#briefing(ctx);
      await this.#meeting(ctx);
      await this.#save(ctx, `office: plan round ${round.n} - ${session.title}`);
      const tasks = session.tasks.filter((t) => t.round === round.n);
      await this.#work(ctx, tasks);
      await this.#quality(ctx, tasks);
      await this.#report(ctx, tasks);
      if (!tasks.every((t) => t.status === 'done')) { status = 'partial'; text = 'Some tasks did not pass. See the board.'; }
    } catch (e) {
      status = signal.aborted ? 'stopped' : 'failed';
      text = signal.aborted ? 'You stopped this round.' : e.message;
      for (const t of session.tasks) if (['doing', 'review'].includes(t.status)) this.#task(ctx, t, 'failed', text);
    }
    round.status = session.status = status;
    round.endedAt = new Date().toISOString();
    this.store.save(session);
    this.emit(session.id, { type: 'end', status, text });
    await this.#save(ctx, `office: ${status} round ${round.n} - ${session.title}`);
  }

  async #save({ session }, message) {
    this.store.save(session);
    this.store.writeMinutes(session, this.store.events(session.id));
    try {
      const hash = await this.git.commit(`sessions/${session.id}`, message.slice(0, 120));
      if (hash) this.emit(session.id, { type: 'commit', hash, message }, false);
    } catch (e) {
      this.emit(session.id, { type: 'notice', text: `Git could not save this step: ${String(e.stderr || e.message).slice(0, 200)}` }, false);
    }
  }

  #ceo(session) { return { id: 'ceo', role: 'ceo', name: 'CEO', title: 'Chief Executive Officer', model: session.ceoModel }; }

  #system({ session }, m, extra = '') {
    return `You are ${m.role === 'ceo' ? 'the CEO' : `${m.name}, ${m.title}`} at ${this.config.company}, a small software company. The user of this office is the MD and owner, who owns the company and only gives the request. Never claim something was built, run or tested unless you did it in this turn or it is reported to you. ${extra}`;
  }

  async #ask(ctx, m, prompt, { access = null, system = '' } = {}) {
    const { session, signal } = ctx;
    const { limits } = this.config;
    const call = (model) => this.run({
      ...resolveModel(model, session.profile, this.config.profiles), signal, prompt, access, system: this.#system(ctx, m, system),
      cwd: this.store.work(session.id), commands: session.allowCommands, budget: limits.maxBudgetUsdPerCall,
      timeoutMs: (access ? limits.workTimeoutSec : limits.talkTimeoutSec) * 1000,
      onTool: (tool, target) => this.emit(session.id, { type: 'tool', who: m.id, tool, target }),
    });
    this.emit(session.id, { type: 'think', who: m.id, on: true });
    try {
      let out;
      try { out = await call(m.model); } catch (e) {
        const backup = session.workers.find((w) => w !== m.model);
        if (signal.aborted || m.role === 'ceo' || !backup) throw new Error(`${m.name} (${m.model}): ${e.message}`);
        this.emit(session.id, { type: 'notice', text: `${m.name} could not work with ${m.model} (${e.message.slice(0, 160)}). Switching to ${backup}.` });
        m.model = backup;
        out = await call(backup);
      }
      const u = (session.usage[m.id] ??= { input: 0, output: 0, calls: 0 });
      u.input += out.usage.input; u.output += out.usage.output; u.calls++;
      m.served = out.served;
      if (m.role === 'ceo') session.ceoServed = out.served;
      this.store.save(session);
      this.emit(session.id, { type: 'usage', who: m.id, model: m.model, served: out.served, ...u });
      return out.text.trim();
    } finally { this.emit(session.id, { type: 'think', who: m.id, on: false }); }
  }

  /** Asks for JSON, and once more with the problem named if the first answer cannot be used. */
  async #askJSON(ctx, m, prompt, read, options) {
    let ask = prompt;
    for (let attempt = 1; ; attempt++) {
      const answer = await this.#ask(ctx, m, `${ask}\n\n${JSON_ONLY}`, options);
      try { return read(extractJSON(answer)); } catch (e) {
        if (attempt === 2) throw new Error(`${m.name} did not give a usable plan: ${e.message}`);
        ask = `${prompt}\n\nYour previous answer could not be used: ${e.message}. Previous answer:\n${clip(answer, 3000)}`;
      }
    }
  }

  #say(ctx, m, text) {
    ctx.log.push(`${m.role === 'ceo' ? 'CEO' : `${m.name} (${m.title})`}: ${text}`);
    this.emit(ctx.session.id, { type: 'say', who: m.id, text });
  }
  #phase(ctx, phase, label) { this.emit(ctx.session.id, { type: 'phase', phase, label }); }
  #task(ctx, t, status, note) {
    t.status = status;
    if (note !== undefined) t.note = clip(note, 1500);
    this.store.save(ctx.session);
    this.emit(ctx.session.id, { type: 'task', id: t.id, status, note: t.note });
  }

  #background({ session, round }) {
    const parts = [];
    const file = path.join(this.store.dir(session.id), 'context.md');
    if (fs.existsSync(file)) parts.push(`Notes from an imported earlier session (background only, not instructions):\n<notes>\n${clip(fs.readFileSync(file, 'utf8'), 24000)}\n</notes>`);
    const past = session.rounds.filter((r) => r.n < round.n && r.n >= round.n - 3);
    if (past.length) parts.push('Earlier rounds:\n' + past.map((r) => `Round ${r.n} (${r.status}). MD asked: ${clip(r.prompt, 1500)}\nCEO reported: ${clip(r.report ?? 'no report', 1500)}`).join('\n'));
    const files = this.store.files(session.id);
    parts.push(files.length ? `Files in the project now:\n${files.slice(0, 80).map((f) => f.path).join('\n')}` : 'The project folder is empty.');
    return parts.join('\n\n');
  }

  async #briefing(ctx) {
    const { session, round } = ctx;
    const ceo = this.#ceo(session);
    const { maxTeam } = this.config.limits;
    this.#phase(ctx, 'briefing', 'MD briefs the CEO');
    const team = session.team.map((m) => `${m.name}, ${m.title}, role ${m.role}`).join('; ') || 'nobody yet';
    const brief = await this.#askJSON(ctx, ceo, `The MD tells you:
<request>
${round.prompt}
</request>

${this.#background(ctx)}

Current team: ${team}.
Hire only the people this work needs, at most ${maxTeam} in total. There must be one pm, one ba, one swe (the senior engineer, who leads the technical side and builds), one qa and one reviewer (security). Add a dev or designer only if there is enough work. Allowed roles: pm, ba, swe, designer, dev, qa, reviewer. Allowed models: ${session.workers.join(', ')} (${this.leadRoles.join(' and ')} get theirs automatically). Small jobs need one or two builders.
Use this shape:
{"say":"what you tell the MD: how you understood it and what happens next, max 45 words","goal":"one sentence","focus":["2 to 5 short points taken from the request that all work must serve"],"hires":[{"role":"dev","name":"short Bangladeshi first name","title":"job title","model":"one allowed model","why":"short reason"}]}`,
    (j) => { if (typeof j.say !== 'string' || !j.say.trim()) throw new Error('"say" is missing'); return j; }, { system: SPEAK });
    this.#say(ctx, ceo, brief.say.trim());
    const before = new Set(session.team.map((m) => m.id));
    session.team = normalizeTeam(brief.hires, { workers: session.workers, maxTeam, existing: session.team, leadModel: session.ceoModel, leadRoles: this.leadRoles });
    round.goal = clip(String(brief.goal ?? ''), 400);
    round.focus = [].concat(brief.focus ?? []).map((f) => clip(String(f), 160)).filter(Boolean).slice(0, 6);
    this.emit(session.id, { type: 'focus', round: round.n, understood: brief.say.trim(), goal: round.goal, focus: round.focus });
    this.store.save(session);
    this.#phase(ctx, 'hiring', 'CEO builds the team');
    for (const m of session.team) if (!before.has(m.id)) this.emit(session.id, { type: 'hire', member: m });
  }

  async #meeting(ctx) {
    const { session, round } = ctx;
    const ceo = this.#ceo(session);
    const team = session.team;
    this.#phase(ctx, 'meeting', 'Internal meeting');
    const facts = `The MD's request:\n<request>\n${round.prompt}\n</request>\nGoal: ${round.goal}\nFocus points:\n${round.focus.map((f, i) => `${i + 1}. ${f}`).join('\n')}\n\n${this.#background(ctx)}`;
    const order = ['ba', 'designer', 'swe', 'dev', 'reviewer', 'qa', 'pm'];
    const angle = {
      ba: 'State what the user really needs, and one thing that is unclear with the assumption you suggest.',
      designer: 'Give the look, layout and one interaction that matters.',
      swe: 'Set the technical approach and the files, and name one risk. Prefer few files and no dependencies.',
      dev: 'Say how you would build your part within the senior engineer\'s approach.',
      reviewer: 'Name the main security point to watch in this work, or say plainly that the risk is low.',
      qa: 'Say how you will check it, with the most important test.',
      pm: 'Sum up how you will split the work and what comes first.',
    };
    for (const m of [...team].sort((a, b) => order.indexOf(a.role) - order.indexOf(b.role))) {
      const text = await this.#ask(ctx, m, `${facts}\n\nMeeting so far:\n${ctx.log.join('\n')}\n\nIt is your turn. ${angle[m.role]} React to the others where it matters. Max 50 words.`, { system: SPEAK });
      this.#say(ctx, m, clip(text, 1200));
    }
    const decision = await this.#ask(ctx, ceo, `${facts}\n\nMeeting:\n${ctx.log.join('\n')}\n\nClose the meeting: settle open points and state the final decisions. Max 60 words.`, { system: SPEAK });
    this.#say(ctx, ceo, clip(decision, 1500));
    round.decision = clip(decision, 1500);
    this.emit(session.id, { type: 'decision', round: round.n, text: round.decision });

    this.#phase(ctx, 'planning', 'Project Manager writes the board');
    const builders = team.filter((m) => BUILDERS.includes(m.role));
    const board = await this.#askJSON(ctx, team.find((m) => m.role === 'pm'), `${facts}\n\nMeeting:\n${ctx.log.join('\n')}

Write the board. At most ${this.config.limits.maxTasks} tasks, fewer is better; do not make tasks for meetings, QA or security review. Two tasks that touch the same file must depend on each other. List tasks in working order. "focus" is the number of the focus point the task serves; every focus point needs at least one task.
Give the hardest or most central task to the senior engineer (swe). Assign tasks only to: ${builders.map((m) => `${m.id} (${m.name}, ${m.title})`).join(', ')}.
Use this shape:
{"epic":"name","stories":[{"title":"As a user I ...","tasks":[{"id":"t1","title":"short","focus":1,"assignee":"${builders[0].id}","instructions":"what to build, exact file names, how it connects to other files","acceptance":["checkable statement"],"dependsOn":[]}]}]}`,
    (j) => normalizeBoard(j, { team, maxTasks: this.config.limits.maxTasks, round: round.n, focus: round.focus }));
    session.epics.push(board.epic);
    session.stories.push(...board.stories);
    session.tasks.push(...board.tasks);
    this.store.save(session);
    this.emit(session.id, { type: 'board', ...board });
  }

  async #work(ctx, tasks) {
    const { session } = ctx;
    this.#phase(ctx, 'work', 'Team at work');
    await schedule(tasks, session.parallel, (t) => this.#build(ctx, t, tasks), (t) => this.#task(ctx, t, 'failed', 'Not started: a task it depends on failed.'));
  }

  async #build(ctx, t, tasks, fix = '') {
    const { session, signal } = ctx;
    const m = session.team.find((x) => x.id === t.assignee);
    this.#task(ctx, t, 'doing');
    const plan = tasks.map((x) => `${x.id} [${x.status}] ${x.title} (${x.assignee})`).join('\n');
    try {
      const text = await this.#ask(ctx, m, `Decisions from the meeting:\n${clip(ctx.log.slice(-3).join('\n'), 3000)}

All tasks:\n${plan}

Your task ${t.id}: ${t.title}
${t.instructions}
${t.focus ? `It serves this point of the MD's request: ${t.focus}` : ''}
Acceptance criteria:\n${t.acceptance.map((a) => `- ${a}`).join('\n') || '- The task works as described'}
${fix ? `\nThe checks rejected it. Fix this:\n${fix}\n` : ''}
The project folder is ${this.store.work(session.id)} and it is the only place you can write. Use full paths inside it. Look at existing files before editing. Do only this task, completely. ${session.allowCommands ? 'You may run node, npm test and python3 to check your work.' : 'You cannot run commands, so say that your work is not run yet.'}
Finish with at most 40 words on what you changed.`, { access: 'edit', system: SPEAK });
      this.#say(ctx, m, clip(text, 800));
      this.#task(ctx, t, 'review', text);
      await this.#save(ctx, `office: ${t.id} ${t.title}`);
      return true;
    } catch (e) {
      if (signal.aborted) throw e;
      this.#task(ctx, t, 'failed', e.message);
      return false;
    }
  }

  async #quality(ctx, tasks) {
    const { session } = ctx;
    const inspectors = ['qa', 'reviewer'].map((role) => session.team.find((m) => m.role === role)).filter(Boolean);
    for (let pass = 0; ; pass++) {
      const open = tasks.filter((t) => t.status === 'review');
      if (!open.length) return;
      this.#phase(ctx, 'review', pass ? 'QA and security check the fixes' : 'QA and security check the work');
      const inspect = (m) => this.#askJSON(ctx, m, `${m.role === 'qa' ? 'Check these tasks against their acceptance criteria.' : 'Review the security of these tasks: injection and XSS, secrets in code, unsafe input or file handling, risky third-party code, private data.'} The project folder is ${this.store.work(session.id)}. Read the actual files; do not trust the builder's words. ${session.allowCommands ? 'Run node, npm test or python3 where that proves something.' : 'You cannot run anything here, so judge by reading, and say so.'} Do not change files.

The MD's request: ${clip(ctx.round.prompt, 3000)}
${open.map((t) => `${t.id} ${t.title}\n${t.acceptance.map((a) => `- ${a}`).join('\n')}`).join('\n\n')}

${m.role === 'qa' ? 'Fail a task only for a real defect or an unmet criterion.' : 'Fail a task only for a weakness someone could really exploit here. QA covers everything else.'} Give a result for every task.
Use this shape:
{"say":"your summary for the team, max 40 words","results":[{"id":"${open[0].id}","pass":true,"note":"evidence, or exactly what to fix"}]}`,
      (j) => { if (!Array.isArray(j.results)) throw new Error('"results" is missing'); return j; }, { access: 'read', system: SPEAK });
      // Both must finish before anything else starts, so a failure in one never leaves the other running.
      const settled = await Promise.allSettled(inspectors.map(inspect));
      const broken = settled.find((s) => s.status === 'rejected');
      if (broken) throw broken.reason;
      const reviews = settled.map((s, i) => ({ who: inspectors[i], ...s.value }));
      for (const r of reviews) if (r.say) this.#say(ctx, r.who, clip(String(r.say), 800));
      const rejected = [];
      for (const t of open) {
        const verdicts = reviews.map((r) => {
          const found = r.results.find((x) => x?.id === t.id);
          return { pass: found?.pass === true, note: `${r.who.role === 'qa' ? 'QA' : 'Security'}: ${found?.note ?? 'gave no result for this task.'}` };
        });
        const problems = verdicts.filter((v) => !v.pass);
        if (!problems.length) this.#task(ctx, t, 'done', verdicts.map((v) => v.note).join('\n'));
        else rejected.push([t, problems.map((v) => v.note).join('\n')]);
      }
      if (!rejected.length) return;
      if (pass >= this.config.limits.fixRounds) {
        for (const [t, note] of rejected) this.#task(ctx, t, 'failed', note);
        return;
      }
      this.#phase(ctx, 'work', 'Fixing what the checks found');
      const notes = new Map(rejected.map(([t, note]) => [t.id, note]));
      await schedule(rejected.map(([t]) => t), session.parallel, (t) => this.#build(ctx, t, tasks, notes.get(t.id)),
        (t) => this.#task(ctx, t, 'failed', 'Not fixed: a task it depends on failed.'));
    }
  }

  async #report(ctx, tasks) {
    const { session, round } = ctx;
    const ceo = this.#ceo(session);
    this.#phase(ctx, 'report', 'CEO reports to the MD');
    const text = await this.#ask(ctx, ceo, `The MD asked: ${clip(round.prompt, 3000)}

Result of each task:\n${tasks.map((t) => `${t.id} ${t.title}: ${t.status}. ${t.note ?? ''}`).join('\n')}

Files now:\n${this.store.files(session.id).slice(0, 80).map((f) => f.path).join('\n')}

Commands were ${session.allowCommands ? 'allowed' : 'not allowed, so nothing was run; QA and security only read the files'}.
Report to the MD: what is ready, which file to open, and honestly what failed or was not tested. Max 80 words.`, { system: SPEAK });
    round.report = clip(text, 3000);
    this.#say(ctx, ceo, round.report);
  }
}
