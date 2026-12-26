// Saves sessions into this project's own git repository. Never pushes.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';
const run = promisify(execFile);

export class Git {
  constructor(root) { this.root = root; this.queue = Promise.resolve(); }

  async ready() {
    try {
      const { stdout } = await run('git', ['rev-parse', '--show-toplevel'], { cwd: this.root });
      return fs.realpathSync(stdout.trim()) === fs.realpathSync(this.root);
    } catch { return false; }
  }

  /** Commits only the given path, leaving anything else that is staged alone. Resolves the short hash, or null. */
  commit(rel, message) {
    const job = this.queue.then(async () => {
      if (!await this.ready()) return null;
      const git = (...a) => run('git', a, { cwd: this.root });
      await git('add', '--', rel);
      const changed = await git('diff', '--cached', '--quiet', '--', rel).then(() => false, (e) => { if (e.code === 1) return true; throw e; });
      if (!changed) return null;
      await git('commit', '-q', '-m', message, '--', rel);
      return (await git('rev-parse', '--short', 'HEAD')).stdout.trim();
    });
    this.queue = job.catch(() => {});
    return job;
  }
}
