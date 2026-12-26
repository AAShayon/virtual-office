// Office sessions on disk. Everything lives under sessions/<id>/ so that git carries it.
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';

export const FORMAT = 'virtual-office/1';
const ID = /^[a-z0-9][a-z0-9-]{2,80}$/;
const SKIP = new Set(['node_modules', '.git', '.DS_Store']);
const MAX_FILE = 5 * 1024 * 1024;

export function safeJoin(root, rel) {
  const full = path.resolve(root, rel);
  if (full !== root && !full.startsWith(root + path.sep)) throw new Error('Path is outside the session');
  return full;
}

export function redact(text) {
  return text
    .replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(-----END [A-Z ]*PRIVATE KEY-----|$)/g, '[private key removed]')
    .replace(/\b(sk|pk|rk|ghp|gho|ghs|github_pat|glpat|xox[abprs]|figd|AKIA|AIza|ya29)[-_A-Za-z0-9.]{12,}/g, '[secret removed]')
    .replace(/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]*/g, '[token removed]')
    .replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]{16,}/gi, '$1[token removed]')
    .replace(/((?:api[_-]?key|secret|token|password|passwd)["']?\s*[:=]\s*["']?)[^\s"',;]{6,}/gi, '$1[removed]')
    .replace(/(\w+:\/\/[^\s:/@]+:)[^\s@/]+@/g, '$1[removed]@');
}

export class Store {
  constructor(root) {
    this.root = path.resolve(root);
    fs.mkdirSync(this.root, { recursive: true });
    this.seq = new Map();
  }

  dir(id) {
    if (!ID.test(id)) throw new Error('Bad session id');
    return path.join(this.root, id);
  }
  work(id) { return path.join(this.dir(id), 'work'); }
  exists(id) { return ID.test(id) && fs.existsSync(path.join(this.dir(id), 'session.json')); }

  newId(title) {
    const slug = title.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32).replace(/-$/, '');
    return [new Date().toISOString().slice(0, 10), slug || 'session', randomBytes(3).toString('hex')].join('-');
  }

  create(fields) {
    const session = {
      format: FORMAT, id: this.newId(fields.title), createdAt: new Date().toISOString(),
      status: 'idle', team: [], epics: [], stories: [], tasks: [], rounds: [], usage: {}, ...fields,
    };
    fs.mkdirSync(this.work(session.id), { recursive: true });
    this.save(session);
    fs.writeFileSync(path.join(this.dir(session.id), 'events.jsonl'), '');
    return session;
  }

  load(id) { return JSON.parse(fs.readFileSync(path.join(this.dir(id), 'session.json'), 'utf8')); }

  save(session) {
    const file = path.join(this.dir(session.id), 'session.json');
    fs.writeFileSync(file + '.tmp', JSON.stringify(session, null, 2) + '\n');
    fs.renameSync(file + '.tmp', file);
  }

  list() {
    return fs.readdirSync(this.root).filter((id) => this.exists(id)).flatMap((id) => {
      try {
        const { title, createdAt, status, imported, rounds, tasks } = this.load(id);
        return [{ id, title, createdAt, status, imported: imported?.kind, rounds: rounds.length, tasks: tasks.length, done: tasks.filter((t) => t.status === 'done').length }];
      } catch { return []; }
    }).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  events(id) {
    let raw; try { raw = fs.readFileSync(path.join(this.dir(id), 'events.jsonl'), 'utf8'); } catch { return []; }
    return raw.split('\n').flatMap((l) => { try { return l ? [JSON.parse(l)] : []; } catch { return []; } });
  }

  append(id, event) {
    const seq = (this.seq.get(id) ?? this.events(id).at(-1)?.seq ?? 0) + 1;
    this.seq.set(id, seq);
    const full = { seq, t: Date.now(), ...event };
    fs.appendFileSync(path.join(this.dir(id), 'events.jsonl'), JSON.stringify(full) + '\n');
    return full;
  }

  files(id) {
    const root = this.work(id), out = [];
    const walk = (dir) => {
      for (const e of fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }) : []) {
        if (SKIP.has(e.name)) continue;
        const full = path.join(dir, e.name);
        if (e.isDirectory()) walk(full);
        else if (e.isFile()) out.push({ path: path.relative(root, full), size: fs.statSync(full).size });
      }
    };
    walk(root);
    return out.sort((a, b) => a.path.localeCompare(b.path));
  }

  /** A file inside work/, refusing symlinks that lead elsewhere. */
  workFile(id, rel) {
    const root = fs.realpathSync(this.work(id));
    return safeJoin(root, path.relative(root, fs.realpathSync(safeJoin(root, rel))));
  }

  exportBundle(id) {
    const files = {};
    for (const f of this.files(id)) {
      if (f.size <= MAX_FILE) files[f.path] = fs.readFileSync(this.workFile(id, f.path)).toString('base64');
    }
    const contextFile = path.join(this.dir(id), 'context.md');
    return {
      format: FORMAT, session: this.load(id), events: this.events(id), files,
      context: fs.existsSync(contextFile) ? fs.readFileSync(contextFile, 'utf8') : undefined,
    };
  }

  importBundle(bundle) {
    const s = bundle?.session;
    if (bundle?.format !== FORMAT || !s || typeof s !== 'object' || !Array.isArray(bundle.events)) {
      throw new Error('This is not a Virtual Office session file');
    }
    for (const key of ['team', 'epics', 'stories', 'tasks', 'rounds']) if (!Array.isArray(s[key])) throw new Error(`The session file has no ${key} list`);
    const title = String(s.title ?? 'Imported session').slice(0, 200);
    const id = typeof s.id === 'string' && ID.test(s.id) && !fs.existsSync(path.join(this.root, s.id)) ? s.id : this.newId(title);
    const work = this.work(id);
    const files = Object.entries(bundle.files ?? {}).map(([rel, data]) => {
      if (rel.split(/[\\/]/).some((p) => p === '.git' || p === '.claude')) throw new Error(`The session file contains a protected path: ${rel}`);
      return [safeJoin(work, rel), Buffer.from(String(data), 'base64')];
    });
    fs.mkdirSync(work, { recursive: true });
    for (const [full, data] of files) {
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, data);
    }
    fs.writeFileSync(path.join(this.dir(id), 'events.jsonl'), bundle.events.map((e) => JSON.stringify(e) + '\n').join(''));
    if (bundle.context) fs.writeFileSync(path.join(this.dir(id), 'context.md'), String(bundle.context));
    // Running commands is a permission of this computer, so it never travels with a session.
    this.save({ ...s, id, title, allowCommands: false, status: s.status === 'running' ? 'interrupted' : s.status });
    return id;
  }

  writeMinutes(session, events) {
    const who = (id) => id === 'md' ? 'MD' : id === 'ceo' ? 'CEO' : session.team.find((m) => m.id === id)?.name ?? id;
    const lines = [`# ${session.title}`, ''];
    for (const e of events) {
      if (e.type === 'round') lines.push(`## Round ${e.round}`, '');
      if (e.type === 'focus') lines.push(`**Goal:** ${e.goal}`, '', ...e.focus.map((f) => `- ${f}`), '');
      if (e.type === 'phase') lines.push(`### ${e.label}`, '');
      if (e.type === 'say') lines.push(`**${who(e.who)}:** ${e.text}`, '');
    }
    if (session.tasks.length) lines.push('## Board', '', ...session.tasks.map((t) => `- [${t.status === 'done' ? 'x' : ' '}] ${t.id} ${t.title} (${who(t.assignee)}, ${t.status})${t.focus ? ` - focus: ${t.focus}` : ''}`), '');
    fs.writeFileSync(path.join(this.dir(session.id), 'minutes.md'), lines.join('\n'));
  }
}
