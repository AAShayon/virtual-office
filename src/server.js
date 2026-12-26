import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Store, safeJoin } from './store.js';
import { Git } from './git.js';
import { Office } from './engine.js';
import { profileStatus } from './providers.js';
import { Login } from './login.js';
import { listClaudeSessions, readClaudeSession } from './claude-sessions.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.md': 'text/plain', '.txt': 'text/plain',
};

export function createApp({ root = ROOT, config, run, sessionsDir = path.join(root, 'sessions'), login = new Login() }) {
  const store = new Store(sessionsDir);
  const git = new Git(root);
  const office = new Office({ store, git, config, run });
  office.recover();
  const port = config.port, previewPort = port + 1;

  const json = (res, code, body) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(body)); };
  const sendFile = (res, file, headers = {}) => {
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return json(res, 404, { error: 'Not found' });
    const type = TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': /^text|javascript|json/.test(type) ? `${type}; charset=utf-8` : type, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-cache', ...headers });
    fs.createReadStream(file).pipe(res);
  };
  // Only pages opened on this computer may talk to the office (blocks other websites and DNS rebinding).
  const localHost = (req, p) => [`localhost:${p}`, `127.0.0.1:${p}`].includes(req.headers.host);
  const sameOrigin = (req) => !req.headers.origin || [`http://localhost:${port}`, `http://127.0.0.1:${port}`].includes(req.headers.origin);
  const body = (req, max = 60 * 1024 * 1024) => new Promise((resolve, reject) => {
    if (!/^application\/json/.test(req.headers['content-type'] ?? '')) return reject(new Error('Send JSON'));
    const parts = []; let size = 0;
    req.on('data', (c) => { size += c.length; if (size > max) { reject(new Error('The file is too large')); req.destroy(); } else parts.push(c); });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(parts).toString('utf8') || '{}')); } catch { reject(new Error('Not valid JSON')); } });
    req.on('error', reject);
  });

  function stream(req, res, id) {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' });
    const after = Number(req.headers['last-event-id'] ?? 0);
    const write = (ev, old) => res.write(`${ev.seq ? `id: ${ev.seq}\n` : ''}data: ${JSON.stringify(old ? { ...ev, old: true } : ev)}\n\n`);
    for (const ev of store.events(id)) if (ev.seq > after) write(ev, true);
    res.write('data: {"type":"live"}\n\n');
    const off = office.subscribe((sid, ev) => { if (sid === id) write(ev); });
    const beat = setInterval(() => res.write(': beat\n\n'), 20000);
    req.on('close', () => { off(); clearInterval(beat); });
  }

  async function api(req, res, url) {
    const [, , a, id, action] = url.pathname.split('/');
    const post = req.method === 'POST';
    if (post && !sameOrigin(req)) return json(res, 403, { error: 'Not allowed' });
    if (a === 'config') {
      const profiles = await Promise.all(Object.entries(config.profiles).map(async ([key, p]) =>
        ({ key, label: p.label, lead: p.lead, build: p.build, light: p.light, login: Boolean(p.login), ...await profileStatus(p) })));
      return json(res, 200, { company: config.company, defaultProfile: config.defaultProfile, helpers: config.helpers ?? [], parallel: config.limits.parallel, previewPort, profiles, git: await git.ready(), active: office.active?.id ?? null });
    }
    if (a === 'login') {
      if (post) login.start();
      return json(res, 200, login.status());
    }
    if (a === 'claude-sessions') {
      if (!post) return json(res, 200, listClaudeSessions());
      const { project, id: sid } = await body(req);
      const found = await readClaudeSession(String(project), String(sid));
      const s = store.create({ title: found.title || 'Imported conversation', imported: { kind: 'claude-code', sourceId: sid, turns: found.turns }, ...office.settings() });
      fs.writeFileSync(path.join(store.dir(s.id), 'context.md'), found.notes);
      store.append(s.id, { type: 'notice', text: `Imported ${found.turns} messages from a Claude Code conversation. The CEO will read them as background when you give the next request.` });
      await git.commit(`sessions/${s.id}`, `office: import conversation - ${s.title}`.slice(0, 120)).catch(() => null);
      return json(res, 200, { id: s.id });
    }
    if (a === 'import' && post) {
      const sid = store.importBundle(await body(req));
      await git.commit(`sessions/${sid}`, `office: import session ${sid}`).catch(() => null);
      return json(res, 200, { id: sid });
    }
    if (a !== 'sessions') return json(res, 404, { error: 'Not found' });
    if (!id) return post ? json(res, 200, { id: office.start({ ...await body(req), id: undefined }) }) : json(res, 200, store.list());
    if (!store.exists(id)) return json(res, 404, { error: 'No such session' });
    if (post) {
      if (action === 'prompt') return json(res, 200, { id: office.start({ ...await body(req), id }) });
      if (action === 'stop') { office.stop(id); return json(res, 200, { ok: true }); }
      return json(res, 404, { error: 'Not found' });
    }
    if (!action) return json(res, 200, store.load(id));
    if (action === 'stream') return stream(req, res, id);
    if (action === 'files') return json(res, 200, store.files(id));
    if (action === 'file') {
      const file = store.workFile(id, url.searchParams.get('path') ?? '');
      if (fs.statSync(file).size > 1024 * 1024) return json(res, 413, { error: 'This file is too large to show' });
      return sendFile(res, file, { 'Content-Type': 'text/plain; charset=utf-8' });
    }
    if (action === 'export') {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Content-Disposition': `attachment; filename="${id}.office.json"` });
      return res.end(JSON.stringify(store.exportBundle(id)));
    }
    return json(res, 404, { error: 'Not found' });
  }

  const guard = (p, fn) => async (req, res) => {
    try {
      if (!localHost(req, p)) return json(res, 403, { error: 'Not allowed' });
      await fn(req, res, new URL(req.url, `http://localhost:${p}`));
    } catch (e) { if (!res.headersSent) json(res, e.code === 'ENOENT' ? 404 : 400, { error: e.code === 'ENOENT' ? 'Not found' : e.message }); else res.end(); }
  };
  const main = http.createServer(guard(port, async (req, res, url) => {
    if (url.pathname.startsWith('/api/')) return api(req, res, url);
    const name = decodeURIComponent(url.pathname);
    if (name.startsWith('/vendor/three/')) return sendFile(res, safeJoin(path.join(ROOT, 'node_modules/three'), name.slice(14)));
    return sendFile(res, safeJoin(path.join(ROOT, 'public'), name === '/' ? 'index.html' : name.slice(1)));
  }));
  // What the team built runs on its own port, so its scripts cannot control the office.
  const preview = http.createServer(guard(previewPort, async (req, res, url) => {
    const [, id, ...rest] = decodeURIComponent(url.pathname).split('/');
    if (!store.exists(id)) return json(res, 404, { error: 'Not found' });
    return sendFile(res, store.workFile(id, rest.join('/') || 'index.html'));
  }));
  return {
    office, store, git, login,
    listen: () => Promise.all([[main, port], [preview, previewPort]].map(([s, p]) => new Promise((ok, no) => s.once('error', no).listen(p, '127.0.0.1', ok)))),
    close: () => { login.cancel(); for (const s of [main, preview]) { s.closeAllConnections(); s.close(); } },
  };
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'office.config.json'), 'utf8'));
  if (process.env.PORT) config.port = Number(process.env.PORT);
  const app = createApp({ config });
  app.listen().then(() => console.log(`Virtual Office is open at http://localhost:${config.port}`), (e) => {
    console.error(e.code === 'EADDRINUSE' ? `Port ${config.port} or ${config.port + 1} is in use. Try: PORT=4400 npm start` : e.message);
    process.exit(1);
  });
  const quit = async () => { app.login.cancel(); const run = app.office.active; run?.abort.abort(); await run?.done; process.exit(0); };
  process.once('SIGINT', quit); process.once('SIGTERM', quit);
}
