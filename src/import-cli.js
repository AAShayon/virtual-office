// npm run import -- <session.office.json | another virtual-office folder>
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Store } from './store.js';
import { Git } from './git.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = process.argv[2];
if (!source) { console.error('Usage: npm run import -- <session file or another virtual-office folder>'); process.exit(1); }
const store = new Store(path.join(ROOT, 'sessions'));
const git = new Git(ROOT);
let bundles;
if (fs.statSync(source).isDirectory()) {
  if (!fs.existsSync(path.join(source, 'sessions'))) { console.error('That folder has no sessions/ folder'); process.exit(1); }
  const other = new Store(path.join(source, 'sessions'));
  bundles = other.list().filter((s) => !store.exists(s.id)).map((s) => other.exportBundle(s.id));
} else bundles = [JSON.parse(fs.readFileSync(source, 'utf8'))];
for (const b of bundles) {
  const id = store.importBundle(b);
  const hash = await git.commit(`sessions/${id}`, `office: import session ${id}`);
  console.log(`Imported ${id}${hash ? ` (commit ${hash})` : ''}`);
}
if (!bundles.length) console.log('Nothing new to import');
