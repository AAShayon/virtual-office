import { createScene, spot, COLORS, CAMERAS } from './scene.js';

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
// The published site has no server behind it: it shows recorded sessions from files made by src/build-static.js.
const RECORDED = document.documentElement.dataset.mode === 'recorded';
async function api(path, body) {
  const res = await fetch(RECORDED ? `data/${path}.json` : `/api/${path}`, body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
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
  if (!instant || S.status === 'running') scene.focus({ briefing: 'md', report: 'md', meeting: 'meeting', planning: 'meeting', work: 'floor', review: 'floor', hiring: 'floor' }[phase]);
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
      if (show) { scene.fillDesks(S.team.size); scene.place(ev.member.id, spot('entrance'), true); scene.place(ev.member.id, spot('desk', S.team.size - 1)); } break;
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
      S.usage[ev.who] = ev; break;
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
  scene.fillDesks(S.team.size); arrange(S.phase, true); scene.board(S.tasks.filter((t) => t.round === S.rounds.at(-1)?.n));
  scene.meeting(S.phaseLabel || config.company, S.rounds.at(-1)?.goal ?? '');
  if (S.status !== 'running') scene.focus('home');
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
  $('composer').hidden = RECORDED || running || Boolean(replaying);
  $('title').textContent = current ? S.title : 'New project';
  $('phase').textContent = replaying ? `Replay: ${S.phaseLabel}` : S.phaseLabel;
  $('stop').hidden = !running;
  $('replay').hidden = !current || running || !S.rounds.length; $('replay').textContent = replaying ? 'End replay' : 'Replay';
  $('export').hidden = !current || running;
  if (current) $('export').href = RECORDED ? `data/sessions/${current}/export.json` : `/api/sessions/${current}/export`;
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
    h('summary', {}, h('b', {}, t.title), h('div', { class: 'soft small' }, [TASK[t.status], who.name, t.model?.split(/[:/]/).pop()].filter(Boolean).join(', ')), t.focus && h('div', { class: 'focus' }, `Focus: ${t.focus}`)),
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
      const u = S.usage[p.id], model = u?.model ?? p.model ?? S.lead ?? '';
      const differs = u?.served && u.served !== model.replace(/^[a-z]+:/, '');
      return h('div', { class: 'person' }, face(p), h('div', {}, h('b', {}, p.name), h('div', { class: 'soft' }, p.title), h('div', { class: 'small' }, model),
        differs && h('div', { class: 'small warn' }, `Answered by a different model: ${u.served}`),
        u && h('div', { class: 'small soft' }, `${u.calls} ${u.calls === 1 ? 'call' : 'calls'}, ${u.input.toLocaleString('en')} in, ${u.output.toLocaleString('en')} out`), p.why && h('div', { class: 'small soft' }, p.why)));
    })];
}
async function filesView() {
  const view = $('view');
  if (!current) return view.replaceChildren(h('p', { class: 'soft' }, 'What the team builds appears here.'));
  const id = current, files = await api(`sessions/${id}/files`);
  if (tab !== 'files' || id !== current) return;
  const link = (p) => `${id}/${p.split('/').map(encodeURIComponent).join('/')}`;
  const url = (p) => RECORDED ? `work/${link(p)}` : `http://${location.hostname}:${config.previewPort}/${link(p)}`;
  view.replaceChildren(...(files.length ? files.map((f) => h('div', {}, h('div', { class: 'row' },
    h('button', { class: 'file', onclick: async (e) => {
      const box = e.currentTarget.closest('.row').parentElement, old = box.querySelector('pre');
      if (old) return old.remove();
      const res = await fetch(RECORDED ? `work/${link(f.path)}` : `/api/sessions/${id}/file?path=${encodeURIComponent(f.path)}`);
      box.append(h('pre', {}, res.ok ? await res.text() : 'This file could not be opened.'));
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
  stream?.close(); waiting = []; replaying?.stop(); replaying = null; $('error').textContent = '';
  current = id; S = blank(); resetScene(); settle();
  if (id) {
    const s = await api(`sessions/${id}`);
    if (current !== id) return;
    Object.assign(S, { title: s.title, lead: s.lead });
    fillSettings(s); connect(id);
  } else fillSettings();
  history.replaceState(null, '', id ? `#${id}` : location.pathname);
  loadList(); setTab(tab);
}
function connect(id) {
  if (RECORDED) {
    recorded(id).then((all) => { if (id !== current || replaying) return; for (const ev of all) apply(ev, true); settle(); render(); }).catch(fail);
    return;
  }
  let live = false;
  stream = new EventSource(`/api/sessions/${id}/stream`);
  stream.onmessage = (m) => {
    if (id !== current) return;
    const ev = JSON.parse(m.data);
    if (ev.type === 'live') { if (!live) { live = true; settle(); if (tab === 'talk') setTimeout(() => { $('view').scrollTop = $('view').scrollHeight; }, 60); } render(); return; }
    if (live) return pace(id, ev);
    apply(ev, true);
  };
}
// The meeting can arrive all at once, so people take turns on screen while the real work carries on.
let waiting = [], pumping = false;
const HOLD = { phase: 2600, say: 2600, hire: 450 };
function pace(id, ev) {
  waiting.push([id, ev]); if (!pumping) pump();
}
function pump() {
  const next = waiting.shift();
  pumping = Boolean(next); if (!next) return;
  const [id, ev] = next;
  if (id === current && !replaying) show(ev);
  const hold = waiting.length ? HOLD[ev.type] ?? 0 : ['phase', 'say'].includes(ev.type) ? 1200 : 0;
  setTimeout(pump, id === current && !document.hidden ? hold : 0);
}
function show(ev) {
  apply(ev, false);
  render(); if (['board', 'end', 'round'].includes(ev.type)) loadList(); if (tab === 'files' && ['task', 'end'].includes(ev.type)) filesView().catch(() => {});
}
async function recorded(id) {
  if (RECORDED) return api(`sessions/${id}/events`);
  const all = [];
  await new Promise((done) => { const es = new EventSource(`/api/sessions/${id}/stream`); es.onmessage = (m) => { const ev = JSON.parse(m.data); if (ev.type === 'live') { es.close(); done(); } else all.push(ev); }; });
  return all;
}
async function replay() {
  if (replaying) return open(current);
  const id = current;
  stream?.close();
  const all = await recorded(id);
  if (id !== current) return;
  let stopped = false; replaying = { stop: () => { stopped = true; } };
  const { title, lead } = S; S = { ...blank(), title, lead }; resetScene(); settle();
  const wait = { round: 1500, phase: 3600, say: 3200, hire: 900, tool: 350, task: 500, think: 250, end: 2500 };
  for (const ev of all) {
    if (stopped) return;
    apply(ev, false); render();
    await new Promise((r) => setTimeout(r, wait[ev.type] ?? 60));
  }
  if (!stopped) open(id);
}

// ---------- request settings ----------
let settings = {}, loggingIn = false;
function fillSettings(s) {
  const usable = (k) => config.profiles.find((p) => p.key === k)?.ready;
  const profile = usable(s?.profile) ? s.profile : (usable(config.defaultProfile) ? config.defaultProfile : config.profiles.find((p) => p.ready)?.key ?? config.defaultProfile);
  settings = { profile, mode: s?.mode ?? 'saver', lead: s?.lead, build: s?.build, light: s?.light, helpers: s?.helpers ?? [], parallel: s?.parallel ?? config.parallel, allowCommands: s?.allowCommands ?? false };
  drawSettings();
}
function drawSettings() {
  const p = config.profiles.find((x) => x.key === settings.profile);
  for (const tier of ['lead', 'build', 'light']) if (!p[tier].includes(settings[tier])) settings[tier] = p[tier][0];
  const wanted = config.profiles.find((x) => x.key === config.defaultProfile);
  $('settings-toggle').textContent = `Lead: ${settings.lead}, ${settings.mode === 'full' ? 'full meeting' : 'token saver'}`;
  $('login').hidden = wanted.ready || !wanted.login;
  if (!loggingIn) $('standin').textContent = `Log in to use ${wanted.lead[0]}. Until then ${settings.lead} leads.`;
  const select = (value, options, set) => h('select', { onchange: (e) => { set(e.target.value); drawSettings(); } }, options.map(([v, label, off]) => h('option', { value: v, selected: v === value, disabled: Boolean(off) }, label)));
  const model = (tier, label) => h('label', {}, label, select(settings[tier], p[tier].map((m) => [m, m]), (v) => { settings[tier] = v; }));
  $('settings').replaceChildren(
    h('label', {}, 'AI account', select(settings.profile, config.profiles.map((x) => [x.key, x.ready ? x.label : `${x.label} (not ready)`, !x.ready]), (v) => { settings.profile = v; })),
    h('label', {}, 'Token use', select(settings.mode, [['saver', 'Saver: plan and meeting in one call'], ['full', 'Full: everyone thinks separately']], (v) => { settings.mode = v; })),
    model('lead', 'Decisions, testing, security'), model('build', 'Building'), model('light', 'Documentation and small edits'),
    h('label', {}, 'Tasks at the same time', h('input', { type: 'number', min: 1, max: 4, value: settings.parallel, onchange: (e) => { settings.parallel = e.target.value; } })),
    config.helpers.length > 0 && h('fieldset', {}, h('legend', {}, 'Optional helpers for small tasks'), config.helpers.map((x) => h('label', {}, h('input', { type: 'checkbox', checked: settings.helpers.includes(x.id), onchange: (e) => {
      settings.helpers = config.helpers.map((y) => y.id).filter((id) => id === x.id ? e.target.checked : settings.helpers.includes(id));
    } }), ` ${x.label}`))),
    h('label', { class: 'full' }, h('input', { type: 'checkbox', checked: settings.allowCommands, onchange: (e) => { settings.allowCommands = e.target.checked; } }),
      ' Let staff run node, npm and python on this computer to test their work'),
    ...config.profiles.filter((x) => !x.ready).map((x) => h('div', { class: 'full small soft' }, `${x.label}: ${x.reason}`)));
}

// ---------- Claude login ----------
async function login() {
  loggingIn = true; $('login-button').textContent = 'Open login page again';
  $('standin').textContent = 'Finish the login in the browser window that just opened.';
  try {
    await api('login', {});
    let now;
    do { await new Promise((r) => setTimeout(r, 1500)); now = await api('login'); } while (now.state === 'waiting');
    if (now.state !== 'done') throw new Error(now.error || 'The login was stopped.');
    config = await api('config');
    const account = config.profiles.find((p) => p.login);
    if (!account.ready) throw new Error('Claude did not confirm the login. Try again.');
    loggingIn = false; Object.assign(settings, { profile: account.key, lead: null, build: null, light: null }); drawSettings();
  } catch (e) {
    loggingIn = false; $('login-button').textContent = 'Login to Claude'; $('standin').textContent = e.message;
  }
}
$('login-button').addEventListener('click', () => {
  if (loggingIn) api('login', {}).catch(fail); else login();
});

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
function pickCamera(key) {
  scene.setCamera(key); $('cctv').hidden = key !== 'wall'; document.body.classList.toggle('wall', key === 'wall');
  for (const b of $('cams').querySelectorAll('[data-cam]')) b.setAttribute('aria-pressed', String(b.dataset.cam === key));
}
$('cams').append(...[['auto', 'Follow work'], ['wall', 'CC cameras'], ...CAMERAS.map((c) => [c.key, c.name]), ['all', 'Whole area']]
  .map(([key, name]) => h('button', { 'data-cam': key, 'aria-pressed': String(key === 'auto'), onclick: () => pickCamera(key) }, name)),
h('div', { class: 'zoom' }, h('button', { 'aria-label': 'Zoom in', onclick: () => scene.zoom(0.7) }, '+'), h('button', { 'aria-label': 'Zoom out', onclick: () => scene.zoom(1.4) }, '−')));
$('cctv').append(...CAMERAS.map((c, i) => h('button', { onclick: () => pickCamera(c.key) }, h('span', {}, `CAM ${i + 1}  ${c.name}`), h('time', {}))));
const tick = () => { for (const t of $('cctv').querySelectorAll('time')) t.textContent = new Date().toLocaleTimeString('en-GB'); };
tick(); setInterval(tick, 1000);
await open(location.hash.slice(1) || config.active || null).catch((e) => { fail(e); return open(null); });
if (RECORDED) {
  for (const id of ['new', 'import-claude', 'import-file']) $(id).hidden = true;
  $('visitor').hidden = false; $('visitor').querySelector('a').href = config.source;
  // A first visit starts the newest project's replay, so there is something happening right away.
  if (!location.hash) { const [first] = await api('sessions'); if (first) { await open(first.id); replay().catch(fail); } }
} else if (!config.git) $('error').textContent = 'Sessions are not being saved to git, because this folder is not its own git repository.';
