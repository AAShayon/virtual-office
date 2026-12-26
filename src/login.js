// Starts Claude Code's own sign-in, which opens the browser. The office never sees the password or the token.
import { spawn } from 'node:child_process';
import { childEnv } from './providers.js';

export class Login {
  constructor(command = 'claude', limitMs = 10 * 60 * 1000) {
    Object.assign(this, { command, limitMs, state: 'idle', error: '' });
  }

  start() {
    this.cancel();
    this.state = 'waiting'; this.error = '';
    const child = this.child = spawn(this.command, ['--setting-sources', '', 'auth', 'login', '--claudeai'],
      { env: childEnv({}), stdio: ['pipe', 'ignore', 'pipe'] });
    let stderr = '';
    const finish = (state, error = '') => {
      if (this.child !== child) return; // an older attempt that was replaced
      clearTimeout(this.timer); this.child = null; this.state = state; this.error = error;
    };
    child.stdin.on('error', () => {});
    child.stderr.on('data', (d) => { stderr = (stderr + d).slice(-300); });
    child.on('error', (e) => finish('failed', e.code === 'ENOENT' ? 'The "claude" command is not installed.' : e.message));
    child.on('close', (code) => finish(code === 0 ? 'done' : 'failed', code === 0 ? '' : stderr.trim() || 'The login was not completed.'));
    this.timer = setTimeout(() => { finish('failed', 'The login took too long. Try again.'); child.kill(); }, this.limitMs);
    this.timer.unref();
  }

  cancel() {
    const child = this.child;
    clearTimeout(this.timer); this.child = null; this.state = 'idle';
    child?.kill();
  }

  status() { return { state: this.state, error: this.error }; }
}
