import { createScene, spot, COLORS } from './scene.js';

const $ = (id) => document.getElementById(id);
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k in el && k !== 'list') el[k] = v;
    else if (v !== false && v != null) el.setAttribute(k, v);
  }
  el.append(...kids.flat().filter((x) => x != null && x !== false));
  return el;
}
async function api(path, body) {
  const res = await fetch(`/api/${path}`, body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? 'The office did not answer');
  return data;
}
const fail = (e) => { $('error').textContent = e.message; };

const LABEL = { idle: 'Ready', running: 'Working', done: 'Done', partial: 'Some tasks failed', failed: 'Failed', stopped: 'Stopped', interrupted: 'Interrupted' };
const TASK = { todo: 'To do', doing: 'Doing', review: 'In review', done: 'Done', failed: 'Failed' };
let config, scene, stream, current = null, tab = 'talk', replaying = null;
let S = blank();
function blank() { return { team: new Map(), feed: [], tasks: [], stories: [], epics: [], rounds: [], usage: {}, phase: '', phaseLabel: '', status: 'idle' }; }

const person = (id) => id === 'md' ? { id, name: 'MD', title: 'Owner, you', role: 'md' } : id === 'ceo' ? { id, name: 'CEO', title: 'Chief Executive Officer', role: 'ceo' } : S.team.get(id) ?? { id, name: id, title: '', role: 'dev' };
const deskOf = (id) => [...S.team.keys()].indexOf(id);
const face = (p) => h('span', { class: 'face', style: `background:${COLORS[p.role]}`, 'aria-hidden': 'true' }, p.name.slice(0, 2));

// ---------- the office follows the events ----------
function arrange(phase, instant) {
  const go = (id, kind, n) => scene.place(id, spot(kind, n), instant);
  const meeting = phase === 'meeting' || phase === 'planning';
  go('md', 'md');
  go('ceo', phase === 'briefing' || phase === 'report' ? 'visitor' : meeting ? 'meeting' : 'ceo', 0);
  [...S.team.keys()].forEach((id, i) => go(id, meeting ? 'meeting' : phase === 'end' || phase === '' ? 'coffee' : 'desk', meeting ? i + 1 : i));
  if (!instant) scene.focus({ briefing: 'md', report: 'md', meeting: 'meeting', planning: 'meeting', work: 'floor', review: 'floor', hiring: 'floor' }[phase]);
}
function apply(ev, quiet) {
  const show = !quiet;
  switch (ev.type) {
    case 'round':
      S.status = 'running'; S.rounds.push({ n: ev.round, prompt: ev.prompt, focus: [] });
      S.feed.push({ kind: 'say', who: 'md', text: ev.prompt });
      if (show) scene.say('md', ev.prompt); break;
    case 'phase':
      S.phase = ev.phase; S.phaseLabel = ev.label; S.feed.push({ kind: 'phase', text: ev.label });
      if (show) { arrange(ev.phase); scene.meeting(ev.label, S.rounds.at(-1)?.goal ?? S.rounds.at(-1)?.prompt ?? ''); } break;
    case 'focus': Object.assign(S.rounds.at(-1) ?? {}, { understood: ev.understood, goal: ev.goal, focus: ev.focus }); break;
    case 'decision': (S.rounds.at(-1) ?? {}).decision = ev.text; break;
    case 'hire': {
      S.team.set(ev.member.id, { ...ev.member });
      S.feed.push({ kind: 'note', text: `CEO hired ${ev.member.name} as ${ev.member.title}.` });
      scene.ensure(ev.member.id, ev.member.role, ev.member.name);
      if (show) { scene.place(ev.member.id, spot('entrance'), true); scene.place(ev.member.id, spot('desk', S.team.size - 1)); } break;
    }
    case 'say':
      S.feed.push({ kind: 'say', who: ev.who, text: ev.text });
      if (show) { scene.say(ev.who, ev.text); if (S.phase === 'meeting') scene.meeting(`${person(ev.who).name}, ${person(ev.who).title}`, ev.text); } break;
    case 'think':
      if (show) { scene.setBusy(ev.who, ev.on, S.phase === 'meeting' ? 'thinking' : 'working'); if (S.team.has(ev.who)) scene.deskLight(deskOf(ev.who), ev.on && !['meeting', 'planning'].includes(S.phase)); else scene.roomLight(ev.who, ev.on); } break;
    case 'tool':
      S.feed.push({ kind: 'tool', text: `${person(ev.who).name}: ${ev.tool} ${ev.target}` });
      if (show) scene.setBusy(ev.who, true, `${ev.tool} ${ev.target.split('/').pop().slice(0, 24)}`); break;
    case 'board':
      S.epics.push(ev.epic); S.stories.push(...ev.stories); S.tasks.push(...ev.tasks.map((t) => ({ ...t }))); break;
    case 'task': { const t = S.tasks.find((x) => x.id === ev.id); if (t) { t.status = ev.status; t.note = ev.note ?? t.note; } break; }
    case 'usage':
      S.usage[ev.who] = ev; if (S.team.has(ev.who)) S.team.get(ev.who).model = ev.model; break;
    case 'commit': S.feed.push({ kind: 'tool', text: `git ${ev.hash}: ${ev.message}` }); break;
    case 'notice': S.feed.push({ kind: 'note', text: ev.text }); break;
    case 'end':
      S.status = ev.status; S.phase = 'end'; S.phaseLabel = LABEL[ev.status];
      S.feed.push({ kind: 'note', text: [LABEL[ev.status], ev.text].filter(Boolean).join('. ').replace('..', '.') });
      if (show) { for (const id of ['ceo', ...S.team.keys()]) scene.setBusy(id, false); arrange('end'); setTimeout(() => S.phase === 'end' && scene.focus('home'), 200); } break;
  }
  if (show && ['board', 'task'].includes(ev.type)) scene.board(S.tasks.filter((t) => t.round === S.rounds.at(-1)?.n));
}
function settle() {
  for (const m of S.team.values()) scene.ensure(m.id, m.role, m.name);
  arrange(S.phase, true); scene.board(S.tasks.filter((t) => t.round === S.rounds.at(-1)?.n));
  scene.meeting(S.phaseLabel || config.company, S.rounds.at(-1)?.goal ?? '');
  scene.focus('home');
}
function resetScene() {
  scene.clear(); scene.ensure('md', 'md', 'MD'); scene.ensure('ceo', 'ceo', 'CEO');
}

// ---------- panel ----------
let queued = false;
function render() {
  if (queued) return; queued = true;
  // A timer rather than an animation frame, so a tab in the background stays up to date.
  setTimeout(() => { queued = false; draw(); }, 30);
}
function draw() {
  const running = S.status === 'running' && !replaying;
  $('composer').hidden = running || Boolean(replaying);
  $('title').textContent = current ? S.title : 'New project';
  $('phase').textContent = replaying ? `Replay: ${S.phaseLabel}` : S.phaseLabel;
  $('stop').hidden = !running;
  $('replay').hidden = !current || running || !S.rounds.length; $('replay').textContent = replaying ? 'End replay' : 'Replay';
  $('export').hidden = !current || running;
  if (current) $('export').href = `/api/sessions/${current}/export`;
  $('send').disabled = running || Boolean(replaying);
  $('prompt-label').textContent = current && S.rounds.length ? 'Next request for the CEO' : 'Brief your CEO';
  for (const b of document.querySelectorAll('[data-tab]')) b.setAttribute('aria-selected', b.dataset.tab === tab);
  const view = $('view'), atEnd = view.scrollHeight - view.scrollTop - view.clientHeight < 80, top = view.scrollTop;
  if (tab === 'files') return;
  const openIds = new Set([...view.querySelectorAll('details[open]')].map((d) => d.dataset.id));
  view.replaceChildren(...{ talk: talkView, board: () => boardView(openIds), team: teamView }[tab]());
  view.scrollTop = tab === 'talk' && atEnd ? view.scrollHeight : top;
}
function talkView() {
  if (!S.feed.length) return [h('p', { class: 'soft' }, 'Tell the CEO what you want. The team\'s conversation appears here as they meet and work.')];
  return S.feed.map((f) => {
    if (f.kind === 'phase') return h('div', { class: 'phase-line' }, f.text);
    if (f.kind === 'tool') return h('div', { class: 'act' }, f.text);
    if (f.kind === 'note') return h('div', { class: 'notice' }, f.text);
    const p = person(f.who);
    return h('div', { class: 'msg' }, face(p), h('div', {}, h('b', {}, p.name), ' ', h('span', { class: 'soft small' }, p.title), h('p', {}, f.text)));
  });
}
function taskCard(t, open) {
  const who = person(t.assignee), story = S.stories.find((s) => s.id === t.story);
  const waits = t.deps.map((d) => S.tasks.find((x) => x.id === d)?.title).filter(Boolean);
  return h('details', { class: 'task', open, 'data-id': t.id },
    h('summary', {}, h('b', {}, t.title), h('div', { class: 'soft small' }, `${TASK[t.status]}, ${who.name}`), t.focus && h('div', { class: 'focus' }, `Focus: ${t.focus}`)),
    h('div', { class: 'body' }, story && h('p', { class: 'soft' }, story.title), h('p', {}, t.instructions),
      t.acceptance.length > 0 && h('div', {}, 'Acceptance criteria', h('ul', {}, t.acceptance.map((a) => h('li', {}, a)))),
      waits.length > 0 && h('p', { class: 'soft' }, `Waits for: ${waits.join(', ')}`), t.note && h('p', {}, `Latest note: ${t.note}`)));
}
function boardView(openIds) {
  if (!S.rounds.length) return [h('p', { class: 'soft' }, 'Every request gets its own set of tasks here, with what each one is for.')];
  return [...S.rounds].reverse().flatMap((r) => {
    const tasks = S.tasks.filter((t) => t.round === r.n);
    const groups = [['todo', 'To do'], ['doing', 'Doing'], ['review', 'In review'], ['done', 'Finished']]
      .map(([k, label]) => [label, tasks.filter((t) => t.status === k || (k === 'done' && t.status === 'failed'))]);
    return [h('h2', {}, `Request ${r.n}${S.epics[r.n - 1] ? `: ${S.epics[r.n - 1].title}` : ''}`),
      h('div', { class: 'brief' }, h('dl', {},
        h('dt', {}, 'You asked'), h('dd', {}, r.prompt),
        r.goal && [h('dt', {}, 'What the CEO understood'), h('dd', {}, r.goal)],
        r.focus.length > 0 && [h('dt', {}, 'Working with focus on'), h('dd', {}, h('ol', {}, r.focus.map((f) => h('li', {}, f))))],
        r.decision && [h('dt', {}, 'Decided in the meeting'), h('dd', {}, r.decision)])),
      h('div', { class: 'columns' }, groups.filter(([, list]) => list.length || document.body.classList.contains('wide'))
        .map(([label, list]) => h('div', { class: 'column' }, h('h3', {}, `${label} (${list.length})`), list.map((t) => taskCard(t, openIds.has(t.id))))))];
  });
}
function teamView() {
  const people = [person('ceo'), ...S.team.values()], total = Object.values(S.usage).reduce((a, u) => [a[0] + u.input, a[1] + u.output], [0, 0]);
  return [h('p', { class: 'soft' }, `Tokens used: ${total[0].toLocaleString('en')} in, ${total[1].toLocaleString('en')} out`),
    ...people.map((p) => {
      const u = S.usage[p.id], model = u?.model ?? p.model ?? S.ceoModel ?? '';
      const differs = u?.served && u.served !== model.replace(/^[a-z]+:/, '');
      return h('div', { class: 'person' }, face(p), h('div', {}, h('b', {}, p.name), h('div', { class: 'soft' }, p.title), h('div', { class: 'small' }, model),
        differs && h('div', { class: 'small warn' }, `Answered by a different model: ${u.served}`),
        u && h('div', { class: 'small soft' }, `${u.calls} calls, ${u.input.toLocaleString('en')} in, ${u.output.toLocaleString('en')} out`), p.why && h('div', { class: 'small soft' }, p.why)));
    })];
}
async function filesView() {
  const view = $('view');
  if (!current) return view.replaceChildren(h('p', { class: 'soft' }, 'What the team builds appears here.'));
  const id = current, files = await api(`sessions/${id}/files`);
  if (tab !== 'files' || id !== current) return;
  const url = (p) => `http://${location.hostname}:${config.previewPort}/${id}/${p.split('/').map(encodeURIComponent).join('/')}`;
  view.replaceChildren(...(files.length ? files.map((f) => h('div', {}, h('div', { class: 'row' },
    h('button', { class: 'file', onclick: async (e) => {
      const box = e.currentTarget.closest('.row').parentElement, old = box.querySelector('pre');
      if (old) return old.remove();
      const res = await fetch(`/api/sessions/${id}/file?path=${encodeURIComponent(f.path)}`);
      box.append(h('pre', {}, res.ok ? await res.text() : (await res.json()).error));
    } }, f.path, h('span', { class: 'soft small' }, `${Math.max(1, Math.round(f.size / 1024))} KB`)),
    /\.html?$/.test(f.path) && h('a', { class: 'button', href: url(f.path), target: '_blank', rel: 'noopener' }, 'Open')))) : [h('p', { class: 'soft' }, 'No files yet.')]));
}
function setTab(name) { tab = name; draw(); if (name === 'files') filesView().catch(fail); else if (name === 'talk') $('view').scrollTop = $('view').scrollHeight; }

// ---------- sessions ----------
async function loadList() {
  const list = await api('sessions');
  $('sessions').replaceChildren(...list.map((s) => h('button', { 'aria-current': s.id === current ? 'true' : null, onclick: () => open(s.id) },
    h('span', {}, s.title), h('span', { class: 'soft small' }, s.tasks ? `${LABEL[s.status]}, ${s.done}/${s.tasks} tasks` : s.imported ? 'Imported' : LABEL[s.status]))));
}
async function open(id) {
  stream?.close(); replaying?.stop(); replaying = null; $('error').textContent = '';
  current = id; S = blank(); resetScene(); settle();
  if (id) {
    const s = await api(`sessions/${id}`);
    if (current !== id) return;
    Object.assign(S, { title: s.title, ceoModel: s.ceoModel });
    fillSettings(s); connect(id);
  } else fillSettings();
  history.replaceState(null, '', id ? `#${id}` : location.pathname);
  loadList(); setTab(tab);
}
function connect(id) {
  let live = false;
  stream = new EventSource(`/api/sessions/${id}/stream`);
  stream.onmessage = (m) => {
    if (id !== current) return;
    const ev = JSON.parse(m.data);
    if (ev.type === 'live') { if (!live) { live = true; settle(); } render(); return; }
    apply(ev, !live);
    if (live) { render(); if (['board', 'end', 'round'].includes(ev.type)) loadList(); if (tab === 'files' && ['task', 'end'].includes(ev.type)) filesView().catch(() => {}); }
  };
}
async function replay() {
  if (replaying) return open(current);
  const id = current, all = [];
  stream.close();
  await new Promise((done) => { const es = new EventSource(`/api/sessions/${id}/stream`); es.onmessage = (m) => { const ev = JSON.parse(m.data); if (ev.type === 'live') { es.close(); done(); } else all.push(ev); }; });
  let stopped = false; replaying = { stop: () => { stopped = true; } };
  const { title, ceoModel } = S; S = { ...blank(), title, ceoModel }; resetScene(); settle();
  const wait = { round: 1500, phase: 3600, say: 3200, hire: 900, tool: 350, task: 500, think: 250, end: 2500 };
  for (const ev of all) {
    if (stopped) return;
    apply(ev, false); render();
    await new Promise((r) => setTimeout(r, wait[ev.type] ?? 60));
  }
  if (!stopped) open(id);
}

// ---------- request settings ----------
let settings = {};
function fillSettings(s) {
  const usable = (k) => config.profiles.find((p) => p.key === k)?.ready;
  const profile = usable(s?.profile) ? s.profile : (usable(config.defaultProfile) ? config.defaultProfile : config.profiles.find((p) => p.ready)?.key ?? config.defaultProfile);
  settings = { profile, ceoModel: s?.ceoModel, workers: s?.workers, parallel: s?.parallel ?? config.parallel, allowCommands: s?.allowCommands ?? false };
  drawSettings();
}
function drawSettings() {
  const p = config.profiles.find((x) => x.key === settings.profile);
  if (!p.ceo.includes(settings.ceoModel)) settings.ceoModel = p.ceo[0];
  settings.workers = (settings.workers ?? []).filter((w) => p.workers.includes(w));
  if (!settings.workers.length) settings.workers = p.workers.filter((w) => w !== 'qwen-cli');
  const wanted = config.profiles.find((x) => x.key === config.defaultProfile);
  $('settings-toggle').textContent = `Decisions, testing, security: ${settings.ceoModel}`;
  $('standin').textContent = wanted.ready ? '' : `${wanted.ceo[0]} is not available yet. ${wanted.reason}`;
  const select = (value, options, set) => h('select', { onchange: (e) => { set(e.target.value); drawSettings(); } }, options.map(([v, label, off]) => h('option', { value: v, selected: v === value, disabled: Boolean(off) }, label)));
  $('settings').replaceChildren(
    h('label', {}, 'AI account', select(settings.profile, config.profiles.map((x) => [x.key, x.ready ? x.label : `${x.label} (not ready)`, !x.ready]), (v) => { settings.profile = v; })),
    h('label', {}, 'Lead model (CEO, PM, Senior SWE, QA, Security)', select(settings.ceoModel, p.ceo.map((m) => [m, m]), (v) => { settings.ceoModel = v; })),
    h('fieldset', {}, h('legend', {}, 'Models the CEO may give to other staff'), p.workers.map((m) => h('label', {}, h('input', { type: 'checkbox', checked: settings.workers.includes(m), onchange: (e) => {
      settings.workers = p.workers.filter((w) => w === m ? e.target.checked : settings.workers.includes(w)); drawSettings();
    } }), ` ${m}`))),
    h('label', {}, 'Tasks at the same time', h('input', { type: 'number', min: 1, max: 4, value: settings.parallel, onchange: (e) => { settings.parallel = e.target.value; } })),
    h('label', { class: 'full' }, h('input', { type: 'checkbox', checked: settings.allowCommands, onchange: (e) => { settings.allowCommands = e.target.checked; } }),
      ' Let staff run node, npm and python on this computer to test their work'),
    ...config.profiles.filter((x) => !x.ready).map((x) => h('div', { class: 'full small soft' }, `${x.label}: ${x.reason}`)));
}

// ---------- start ----------
$('composer').addEventListener('submit', async (e) => {
  e.preventDefault(); $('error').textContent = ''; $('send').disabled = true;
  try {
    const body = { prompt: $('prompt').value, ...settings };
    const wasOpen = current;
    const { id } = await api(wasOpen ? `sessions/${wasOpen}/prompt` : 'sessions', body);
    $('prompt').value = ''; $('settings').hidden = true; $('settings-toggle').setAttribute('aria-expanded', 'false');
    if (!wasOpen) { tab = 'talk'; await open(id); }
  } catch (err) { fail(err); $('send').disabled = false; }
});
$('prompt').addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) $('composer').requestSubmit(); });
$('settings-toggle').addEventListener('click', () => { const s = $('settings'); s.hidden = !s.hidden; $('settings-toggle').setAttribute('aria-expanded', String(!s.hidden)); });
$('new').addEventListener('click', () => { open(null).catch(fail); $('prompt').focus(); });
$('stop').addEventListener('click', () => api(`sessions/${current}/stop`, {}).catch(fail));
$('replay').addEventListener('click', () => replay().catch(fail));
$('expand').addEventListener('click', () => { const on = document.body.classList.toggle('wide'); $('expand').title = on ? 'Back to the office' : 'Widen panel'; $('expand').setAttribute('aria-label', $('expand').title); draw(); });
for (const b of document.querySelectorAll('[data-tab]')) b.addEventListener('click', () => setTab(b.dataset.tab));
$('import-file').addEventListener('click', () => $('file').click());
$('file').addEventListener('change', async () => {
  const file = $('file').files[0]; $('file').value = ''; if (!file) return;
  try {
    let data; try { data = JSON.parse(await file.text()); } catch { throw new Error('That file is not a session file'); }
    open((await api('import', data)).id);
  } catch (e) { fail(e); }
});
$('import-claude').addEventListener('click', async () => {
  const d = $('dialog');
  try {
    const list = await api('claude-sessions');
    d.replaceChildren(h('div', { class: 'row between' }, h('h2', {}, 'Import a Claude Code chat'), h('button', { onclick: () => d.close() }, 'Close')),
      h('p', { class: 'soft' }, 'The CEO reads it as background for your next request. The text is saved in this project\'s git history, with passwords and keys masked where they are recognised.'),
      ...list.map((s) => h('button', { class: 'file', onclick: async () => {
        d.close(); try { open((await api('claude-sessions', { project: s.project, id: s.id })).id); } catch (e) { fail(e); }
      } }, h('span', {}, s.title, h('div', { class: 'soft small' }, s.cwd.split('/').pop())), h('span', { class: 'soft small' }, new Date(s.updatedAt).toLocaleDateString()))),
      !list.length && h('p', {}, 'No Claude Code chats were found on this computer.'));
    d.showModal();
  } catch (e) { fail(e); }
});

config = await api('config');
$('company').textContent = config.company; document.title = config.company;
scene = createScene($('stage'), $('labels'), config.company);
await open(location.hash.slice(1) || config.active || null).catch((e) => { fail(e); return open(null); });
if (!config.git) $('error').textContent = 'Sessions are not being saved to git, because this folder is not its own git repository.';
