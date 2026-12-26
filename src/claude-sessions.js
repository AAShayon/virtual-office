// Finds Claude Code conversations on this computer and turns one into notes for the office.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { redact } from './store.js';

const ROOT = path.join(os.homedir(), '.claude', 'projects');
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function textOf(message) {
  const c = message?.content;
  if (typeof c === 'string') return c;
  return Array.isArray(c) ? c.filter((b) => b.type === 'text').map((b) => b.text).join('\n') : '';
}
const clean = (s) => s.replace(/<(system-reminder|command-[a-z]+|local-command-[a-z]+)>[\s\S]*?<\/\1>/g, '').trim();

function edges(file, size) {
  const fd = fs.openSync(file, 'r');
  try {
    const n = 128 * 1024;
    const read = (pos, len) => { const b = Buffer.alloc(len); return b.toString('utf8', 0, fs.readSync(fd, b, 0, len, pos)); };
    return read(0, Math.min(n, size)) + '\n' + (size > n ? read(size - n, n) : '');
  } finally { fs.closeSync(fd); }
}

function describe(file, size) {
  let title = '', first = '', cwd = '';
  for (const line of edges(file, size).split('\n')) {
    let d; try { d = JSON.parse(line); } catch { continue; }
    if (d.type === 'custom-title') title = d.customTitle ?? title;
    cwd ||= d.cwd ?? '';
    if (!first && d.type === 'user' && !d.isMeta) first = clean(textOf(d.message));
  }
  return { title: redact(title || first).replace(/\s+/g, ' ').slice(0, 100), cwd };
}

export function listClaudeSessions(root = ROOT, limit = 40) {
  if (!fs.existsSync(root)) return [];
  const all = fs.readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory()).flatMap((d) =>
    fs.readdirSync(path.join(root, d.name)).filter((f) => f.endsWith('.jsonl') && UUID.test(f.slice(0, -6))).map((f) => {
      const file = path.join(root, d.name, f), st = fs.statSync(file);
      return { file, project: d.name, id: f.slice(0, -6), size: st.size, updatedAt: st.mtimeMs };
    }));
  return all.sort((a, b) => b.updatedAt - a.updatedAt).slice(0, limit)
    .map(({ file, ...s }) => ({ ...s, ...describe(file, s.size) })).filter((s) => s.title);
}

/** Keeps the beginning and the most recent part; tool output is left out and secrets are masked. */
export async function readClaudeSession(project, id, root = ROOT) {
  if (!UUID.test(id) || !/^[\w.-]+$/.test(project) || project.startsWith('..')) throw new Error('Unknown conversation');
  const file = path.join(root, project, `${id}.jsonl`);
  if (!fs.existsSync(file)) throw new Error('Unknown conversation');
  const turns = [];
  for await (const line of createInterface({ input: fs.createReadStream(file) })) {
    let d; try { d = JSON.parse(line); } catch { continue; }
    if (!['user', 'assistant'].includes(d.type) || d.isSidechain || d.isMeta) continue;
    const text = clean(textOf(d.message));
    if (text) turns.push(`${d.type === 'user' ? 'User' : 'Claude'}: ${text.slice(0, 3000)}`);
  }
  if (!turns.length) throw new Error('That conversation has no text to import');
  const full = redact(turns.join('\n\n'));
  const notes = full.length > 22000 ? `${full.slice(0, 5000)}\n\n[middle left out]\n\n${full.slice(-16000)}` : full;
  return { ...describe(file, fs.statSync(file).size), turns: turns.length, notes };
}
