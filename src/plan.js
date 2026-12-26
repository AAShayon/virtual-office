// Pure helpers: reading JSON from model text, cleaning up the team and board, scheduling tasks.

export function extractJSON(text) {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  for (const candidate of [fenced?.[1], text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)]) {
    if (!candidate) continue;
    try { return JSON.parse(candidate); } catch { /* try the next shape */ }
  }
  throw new Error('The answer was not valid JSON');
}

export const ROLES = {
  ceo: 'CEO', pm: 'Project Manager', ba: 'Business Analyst', designer: 'UI/UX Designer',
  swe: 'Senior Software Engineer', dev: 'Software Engineer', qa: 'QA Engineer', reviewer: 'Security and Code Reviewer',
};
const DEFAULT_NAMES = { pm: 'Nadia', ba: 'Tanvir', designer: 'Mim', swe: 'Farhan', dev: 'Rafi', qa: 'Sadia', reviewer: 'Arif' };
const REQUIRED = ['pm', 'ba', 'swe', 'qa', 'reviewer'];
export const BUILDERS = ['swe', 'dev', 'designer'];
/** "account:model" runs on another configured AI account; a plain name stays on the project's own. */
export function resolveModel(name, home, profiles) {
  const cut = name.indexOf(':'), key = name.slice(0, cut);
  return cut > 0 && Object.hasOwn(profiles, key) ? { profile: profiles[key], model: name.slice(cut + 1) } : { profile: profiles[home], model: name };
}

const str = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/** Turns the CEO's hiring list into a valid team: known roles, allowed models, core roles always filled. */
export function normalizeTeam(hires, { workers, maxTeam, existing = [], leadModel, leadRoles = [] }) {
  const team = [...existing];
  const add = (h) => {
    let name = str(h.name, 24) || DEFAULT_NAMES[h.role];
    while (team.some((m) => m.name === name)) name += ' II';
    let n = 1;
    while (team.some((m) => m.id === `${h.role}${n}`)) n++;
    team.push({
      id: `${h.role}${n}`, role: h.role, name, title: str(h.title, 40) || ROLES[h.role],
      model: leadModel && leadRoles.includes(h.role) ? leadModel : workers.includes(h.model) ? h.model : workers[0], why: str(h.why, 160),
    });
  };
  const wanted = (Array.isArray(hires) ? hires : []).filter((h) => h && h.role !== 'ceo' && ROLES[h.role]);
  const missing = REQUIRED.filter((r) => !team.some((m) => m.role === r));
  for (const role of missing) add(wanted.splice(wanted.findIndex((h) => h.role === role) >>> 0, 1)[0] ?? { role });
  for (const h of wanted) if (team.length < maxTeam) add(h);
  return team;
}

/** Turns the PM's plan into stories and tasks with safe ids, real assignees and no dependency cycles. */
export function normalizeBoard(raw, { team, maxTasks, round = 1, focus = [] }) {
  const builders = team.filter((m) => BUILDERS.includes(m.role));
  const stories = [], tasks = [], idMap = new Map();
  for (const s of Array.isArray(raw?.stories) ? raw.stories : []) {
    const story = { id: `R${round}-S${stories.length + 1}`, round, title: str(s?.title, 120) || 'Story' };
    const list = Array.isArray(s?.tasks) ? s.tasks : [];
    if (list.length && tasks.length < maxTasks) stories.push(story);
    for (const t of list) {
      if (tasks.length >= maxTasks) break;
      const id = `R${round}-T${tasks.length + 1}`;
      idMap.set(String(t?.id ?? id), id);
      const who = team.find((m) => m.id === t?.assignee || m.name === t?.assignee);
      tasks.push({
        id, story: story.id, round, title: str(t?.title, 120) || 'Task',
        instructions: String(t?.instructions ?? t?.title ?? '').slice(0, 4000),
        acceptance: (Array.isArray(t?.acceptance) ? t.acceptance : []).map((a) => str(a, 240)).filter(Boolean).slice(0, 8),
        focus: focus[Number(t?.focus) - 1] ?? '',
        assignee: builders.includes(who) ? who.id : builders[tasks.length % builders.length].id,
        deps: Array.isArray(t?.dependsOn) ? t.dependsOn.map(String) : [], status: 'todo',
      });
    }
  }
  if (!tasks.length) throw new Error('The plan has no tasks');
  const order = new Map(tasks.map((t, i) => [t.id, i]));
  // A task may only wait for one listed before it, which rules out cycles.
  for (const t of tasks) t.deps = [...new Set(t.deps.map((d) => idMap.get(d)))].filter((d) => d && order.get(d) < order.get(t.id));
  return { epic: { title: str(raw?.epic, 120) || 'Project', round }, stories, tasks };
}

/**
 * Runs tasks in dependency order, at most `limit` at once and one per person.
 * `work(task)` resolves true when the task succeeded. Tasks behind a failure are reported as blocked.
 */
export async function schedule(tasks, limit, work, onBlocked = () => {}) {
  const state = new Map(tasks.map((t) => [t.id, 'waiting']));
  const running = new Map();
  const outside = (id) => !state.has(id);
  for (;;) {
    for (const t of tasks) {
      if (state.get(t.id) !== 'waiting') continue;
      if (t.deps.some((d) => state.get(d) === 'failed')) { state.set(t.id, 'failed'); onBlocked(t); continue; }
      const free = running.size < limit && ![...running.values()].some((r) => r.assignee === t.assignee);
      if (!free || !t.deps.every((d) => outside(d) || state.get(d) === 'done')) continue;
      state.set(t.id, 'running');
      running.set(t.id, {
        assignee: t.assignee,
        promise: Promise.resolve().then(() => work(t)).then((ok) => { state.set(t.id, ok ? 'done' : 'failed'); },
          (e) => { state.set(t.id, 'failed'); throw e; }).finally(() => running.delete(t.id)),
      });
    }
    if (!running.size) {
      const left = tasks.filter((t) => state.get(t.id) === 'waiting');
      if (!left.length) return state;
      if (!left.some((t) => t.deps.some((d) => state.get(d) === 'failed'))) throw new Error('The plan has tasks that wait for each other');
      continue; // tasks behind a failure are settled on the next pass
    }
    try { await Promise.race([...running.values()].map((r) => r.promise)); } catch (e) {
      await Promise.allSettled([...running.values()].map((r) => r.promise));
      throw e;
    }
  }
}
