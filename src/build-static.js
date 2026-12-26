// npm run build -> dist/, a read-only copy of the office for GitHub Pages with the recorded sessions.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Store } from './store.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function buildStatic({ root = ROOT, out = path.join(ROOT, 'dist'), sessionsDir = path.join(root, 'sessions'), source }) {
  const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'office.config.json'), 'utf8'));
  const store = new Store(sessionsDir);
  fs.rmSync(out, { recursive: true, force: true });
  fs.cpSync(path.join(ROOT, 'public'), out, { recursive: true });
  const page = path.join(out, 'index.html');
  fs.writeFileSync(page, fs.readFileSync(page, 'utf8').replace('<html lang="en">', '<html lang="en" data-mode="recorded">'));
  for (const file of ['build/three.module.js', 'build/three.core.js', 'examples/jsm/controls/OrbitControls.js', 'examples/jsm/geometries/RoundedBoxGeometry.js', 'examples/jsm/utils/BufferGeometryUtils.js', 'LICENSE']) {
    fs.cpSync(path.join(ROOT, 'node_modules/three', file), path.join(out, 'vendor/three', file));
  }
  const json = (name, data) => {
    const file = path.join(out, 'data', `${name}.json`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(data));
  };
  const sessions = store.list().filter((s) => s.rounds && s.status !== 'running');
  json('config', { company: config.company, source, defaultProfile: 'recorded', parallel: 1, helpers: [], git: true, active: null,
    profiles: [{ key: 'recorded', label: 'Recorded', ready: true, lead: ['recorded'], build: ['recorded'], light: ['recorded'] }] });
  json('sessions', sessions);
  for (const { id } of sessions) {
    const files = store.files(id);
    json(`sessions/${id}`, store.load(id));
    json(`sessions/${id}/events`, store.events(id));
    json(`sessions/${id}/files`, files);
    json(`sessions/${id}/export`, store.exportBundle(id));
    for (const f of files) fs.cpSync(store.workFile(id, f.path), path.join(out, 'work', id, f.path));
  }
  fs.writeFileSync(path.join(out, '.nojekyll'), '');
  return sessions.length;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const repo = process.env.GITHUB_REPOSITORY ?? 'AAShayon/virtual-office';
  console.log(`Built dist/ with ${buildStatic({ source: `https://github.com/${repo}` })} sessions`);
}
