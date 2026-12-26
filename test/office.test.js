import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { execFileSync } from 'node:child_process';
import { extractJSON, normalizeTeam, normalizeBoard, resolveModel, schedule } from '../src/plan.js';
import { Store, redact, safeJoin } from '../src/store.js';
import { createApp } from '../src/server.js';
import { claudeArgs, childEnv } from '../src/providers.js';
import { listClaudeSessions, readClaudeSession } from '../src/claude-sessions.js';

const tmp = () => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'office-')));
const workers = ['w1', 'w2'];
const config = (port = 0) => ({
  company: 'Test Co', port, defaultProfile: 'p',
  limits: { parallel: 2, maxTasks: 6, maxTeam: 7, fixRounds: 1, talkTimeoutSec: 5, workTimeoutSec: 5, maxBudgetUsdPerCall: 1 },
  profiles: { p: { label: 'P', ceo: ['boss'], workers, keyEnv: 'NOPE', keyFile: '~/none' } },
});
const board = { epic: 'E', stories: [{ title: 'S', tasks: [
  { id: 'a', title: 'A', focus: 2, assignee: 'dev1', instructions: 'x', acceptance: ['ok'], dependsOn: [] },
  { id: 'b', title: 'B', assignee: 'dev1', instructions: 'y', acceptance: ['ok'], dependsOn: ['a'] }] }] };

/** Stands in for the AI: answers by what each prompt asks for. */
function fakeAI({ qa = () => true, security = false, onBuild = () => {} } = {}) {
  const calls = [];
  let qaRuns = 0;
  return { calls, run: async (o) => {
    calls.push(o);
    if (o.signal.aborted) throw new Error('Stopped');
    let text = 'Fine by me.';
    if (o.prompt.includes('"hires"')) text = '```json\n' + JSON.stringify({ say: 'On it', goal: 'g', focus: ['Look', 'Speed'], hires: [{ role: 'dev', name: 'Rafi', model: 'w2' }] }) + '\n```';
    else if (o.prompt.includes('Write the board')) text = JSON.stringify(board);
    else if (o.access === 'edit') { await onBuild(o); fs.writeFileSync(path.join(o.cwd, 'index.html'), '<h1>hi</h1>'); o.onTool('Write', 'index.html'); text = 'Built.'; }
    else if (o.access === 'read') {
      if (o.prompt.startsWith('Check')) qaRuns++; else if (security) return { text: JSON.stringify({ results: o.prompt.match(/R\d+-T\d+(?= )/g).map((id) => ({ id, pass: false, note: 'XSS' })) }), served: 's', usage: { input: 1, output: 1 } };
      const ids = [...new Set(o.prompt.match(/R\d+-T\d+/g))];
      text = JSON.stringify({ say: 'Checked', results: ids.map((id) => ({ id, pass: qa(id, qaRuns), note: 'note' })) });
    }
    return { text, served: `real-${o.model}`, usage: { input: 10, output: 2 } };
  } };
}
function office(ai) {
  const root = tmp();
  const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8' });
  git('init', '-q'); git('config', 'user.name', 't'); git('config', 'user.email', 't@example.test'); git('config', 'commit.gpgsign', 'false');
  return { root, log: git, ...createApp({ root, config: config(), run: ai.run }) };
}

test('reads JSON with or without a code fence, and rejects prose', () => {
  assert.deepEqual(extractJSON('Sure!\n```json\n{"a":1}\n```'), { a: 1 });
  assert.deepEqual(extractJSON('ok {"a":{"b":2}} done'), { a: { b: 2 } });
  assert.throws(() => extractJSON('no json here'));
});

test('team always has the core roles, allowed models and unique names', () => {
  const team = normalizeTeam([{ role: 'dev', name: 'Rafi', model: 'expensive' }, { role: 'dev', name: 'Rafi', model: 'w2' }, { role: 'hacker' }], { workers, maxTeam: 7 });
  for (const r of ['pm', 'ba', 'swe', 'qa', 'reviewer']) assert.ok(team.some((m) => m.role === r), r);
  assert.ok(team.every((m) => workers.includes(m.model)));
  assert.equal(new Set(team.map((m) => m.name)).size, team.length);
  assert.equal(new Set(team.map((m) => m.id)).size, team.length);
});

test('CEO, PM and senior engineer share the lead model; the rest get worker models', async () => {
  const root = tmp(), ai = fakeAI();
  const app = createApp({ root, config: { ...config(), leadRoles: ['pm', 'swe'] }, run: ai.run });
  const id = app.office.start({ prompt: 'x' }); await app.office.active.done;
  const s = app.store.load(id);
  for (const m of s.team) assert.equal(m.model, ['pm', 'swe'].includes(m.role) ? 'boss' : m.role === 'dev' ? 'w2' : 'w1', m.role);
});

test('board drops cycles and unknown assignees, and refuses an empty plan', () => {
  const team = normalizeTeam([], { workers, maxTeam: 7 });
  const b = normalizeBoard({ stories: [{ tasks: [{ id: 'x', dependsOn: ['y'], assignee: 'qa1' }, { id: 'y', dependsOn: ['x', 'zz'] }] }] }, { team, maxTasks: 6 });
  assert.deepEqual(b.tasks.map((t) => t.deps), [[], ['R1-T1']]);
  assert.ok(b.tasks.every((t) => t.assignee === 'swe1'));
  assert.throws(() => normalizeBoard({ stories: [] }, { team, maxTasks: 6 }));
});

test('scheduler respects the limit, dependencies, one task per person, and blocks after a failure', async () => {
  const t = (id, assignee, deps = []) => ({ id, assignee, deps });
  let now = 0, peak = 0; const order = [], blocked = [], busy = new Set();
  await schedule([t('1', 'a'), t('2', 'a'), t('3', 'b'), t('4', 'c'), t('5', 'c', ['1', '3']), t('6', 'd', ['2']), t('7', 'd', ['6'])], 2, async (x) => {
    assert.ok(!busy.has(x.assignee)); busy.add(x.assignee);
    peak = Math.max(peak, ++now); await new Promise((r) => setTimeout(r, 5)); now--; busy.delete(x.assignee); order.push(x.id);
    return x.id !== '2';
  }, (x) => blocked.push(x.id));
  assert.equal(peak, 2);
  assert.ok(order.indexOf('5') > order.indexOf('1') && order.indexOf('5') > order.indexOf('3'));
  assert.deepEqual(blocked, ['6', '7']);
});

test('a full round runs every phase and commits each step', async () => {
  const ai = fakeAI(), o = office(ai);
  const id = o.office.start({ prompt: 'Make a page' });
  assert.throws(() => o.office.start({ prompt: 'second' }), /already working/);
  await o.office.active.done;
  const s = o.store.load(id);
  assert.equal(s.status, 'done');
  assert.ok(s.tasks.every((t) => t.status === 'done'));
  assert.deepEqual(s.rounds[0].focus, ['Look', 'Speed']);
  assert.equal(s.tasks[0].focus, 'Speed');
  assert.equal(s.ceoServed, 'real-boss');
  assert.deepEqual(o.store.events(id).filter((e) => e.type === 'phase').map((e) => e.phase), ['briefing', 'hiring', 'meeting', 'planning', 'work', 'review', 'report']);
  assert.equal(o.log('log', '--oneline').trim().split('\n').length, 4);
  assert.equal(o.log('status', '--porcelain').trim(), '');
  o.office.start({ id, prompt: 'Add an about page' });
  await o.office.active.done;
  const again = o.store.load(id);
  assert.equal(again.rounds.length, 2);
  assert.equal(new Set(again.tasks.map((t) => t.id)).size, 4);
  assert.ok(ai.calls.some((c) => c.prompt.includes('Earlier rounds') && c.prompt.includes('Make a page')));
});

test('QA rejection sends work back once, then marks it failed honestly', async () => {
  const fixed = office(fakeAI({ qa: (_id, run) => run > 1 }));
  const a = fixed.office.start({ prompt: 'x' }); await fixed.office.active.done;
  assert.equal(fixed.store.load(a).status, 'done');
  const broken = office(fakeAI({ qa: () => false }));
  const b = broken.office.start({ prompt: 'x' }); await broken.office.active.done;
  assert.equal(broken.store.load(b).status, 'partial');
  assert.ok(broken.store.load(b).tasks.every((t) => t.status === 'failed'));
});

test('work with a security hole is never marked done, even when QA passes it', async () => {
  const o = office(fakeAI({ security: true }));
  const id = o.office.start({ prompt: 'x' }); await o.office.active.done;
  const s = o.store.load(id);
  assert.equal(s.status, 'partial');
  assert.ok(s.tasks.every((t) => t.status === 'failed' && t.note === 'Security: XSS'));
});

test('a worker model can live on another AI account', () => {
  const profiles = { home: { a: 1 }, other: { b: 2 } };
  assert.deepEqual(resolveModel('other:m/x', 'home', profiles), { profile: { b: 2 }, model: 'm/x' });
  assert.deepEqual(resolveModel('qwen/x:free', 'home', profiles), { profile: { a: 1 }, model: 'qwen/x:free' });
});

test('stop ends the round and frees the office', async () => {
  let o; const ai = fakeAI({ onBuild: () => { o.office.stop(o.office.active.id); throw new Error('Stopped'); } });
  o = office(ai);
  const id = o.office.start({ prompt: 'x' }); await o.office.active.done;
  assert.equal(o.store.load(id).status, 'stopped');
  assert.equal(o.office.active, null);
});

test('a session survives export and import, but command permission does not', async () => {
  const o = office(fakeAI());
  const id = o.office.start({ prompt: 'Make a page', allowCommands: true }); await o.office.active.done;
  const bundle = JSON.parse(JSON.stringify(o.store.exportBundle(id)));
  const other = new Store(path.join(tmp(), 's'));
  assert.equal(other.importBundle(bundle), id);
  assert.equal(other.load(id).allowCommands, false);
  assert.deepEqual(other.events(id), o.store.events(id));
  assert.equal(fs.readFileSync(other.workFile(id, 'index.html'), 'utf8'), '<h1>hi</h1>');
  assert.notEqual(other.importBundle(bundle), id);
  for (const evil of ['../../evil.txt', '.claude/settings.json', 'a/.git/config']) {
    assert.throws(() => other.importBundle({ ...bundle, files: { [evil]: 'eA==' } }), evil);
  }
});

test('paths and symlinks cannot leave the session', () => {
  const s = new Store(path.join(tmp(), 's')), { id } = s.create({ title: 'x' });
  assert.throws(() => safeJoin('/a/b', '../c'));
  fs.symlinkSync('/etc/hosts', path.join(s.work(id), 'link'));
  assert.throws(() => s.workFile(id, 'link'));
});

test('imported Claude conversations are masked and tool output is left out', async () => {
  const root = tmp(), id = '11111111-2222-3333-4444-555555555555';
  fs.mkdirSync(path.join(root, '-p'));
  const secret = 'sk-' + 'a1b2'.repeat(8);
  fs.writeFileSync(path.join(root, '-p', `${id}.jsonl`), [
    { type: 'user', cwd: '/x', message: { content: `Build it, key ${secret}` } },
    { type: 'assistant', message: { content: [{ type: 'text', text: 'Done' }, { type: 'tool_use', name: 'Bash', input: {} }] } },
    { type: 'user', message: { content: [{ type: 'tool_result', content: 'TOOL OUTPUT' }] } }].map((x) => JSON.stringify(x)).join('\n'));
  assert.equal(listClaudeSessions(root).length, 1);
  const r = await readClaudeSession('-p', id, root);
  assert.equal(r.turns, 2);
  assert.ok(!r.notes.includes(secret) && !r.notes.includes('TOOL OUTPUT'));
  await assert.rejects(readClaudeSession('..', id, root));
  assert.ok(!redact('password: hunter22222').includes('hunter'));
});

test('agents get no shell unless allowed, and no inherited Claude settings', () => {
  const base = { model: 'm', system: 's', budget: 1 };
  assert.ok(!claudeArgs({ ...base, access: 'edit', commands: false }).join(' ').includes('Bash'));
  assert.ok(claudeArgs({ ...base, access: 'edit', commands: true }).join(' ').includes('Bash(node *)'));
  assert.ok(!claudeArgs({ ...base, access: null, commands: true }).join(' ').includes('Bash'));
  const env = childEnv({}, { PATH: 'x', ANTHROPIC_BASE_URL: 'y', CLAUDECODE: '1' });
  assert.equal(env.PATH, 'x'); assert.equal(env.ANTHROPIC_BASE_URL, undefined); assert.equal(env.CLAUDECODE, undefined);
});

test('the server refuses other hosts and other websites', async () => {
  const root = tmp(), port = 20000 + Math.floor(Math.random() * 20000);
  const app = createApp({ root, config: config(port), run: fakeAI().run });
  await app.listen();
  const call = (headers, method = 'GET', p = '/api/sessions') => new Promise((ok, no) => {
    const r = http.request({ port, host: '127.0.0.1', path: p, method, headers }, (res) => { res.resume(); ok(res.statusCode); });
    r.on('error', no); r.end(method === 'POST' ? '{}' : undefined);
  });
  try {
    assert.equal(await call({ host: `localhost:${port}` }), 200);
    assert.equal(await call({ host: 'evil.test' }), 403);
    assert.equal(await call({ host: `localhost:${port}`, origin: `http://localhost:${port + 1}`, 'content-type': 'application/json' }, 'POST'), 403);
    assert.equal(await call({ host: `localhost:${port}`, 'content-type': 'text/plain' }, 'POST'), 400);
    assert.equal(await call({ host: `localhost:${port}` }, 'GET', '/..%2fpackage.json'), 400);
  } finally { app.close(); }
});
