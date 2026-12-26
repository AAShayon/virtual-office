// Runs one agent turn through a command line tool (Claude Code or Qwen Code).
import { spawn, execFile } from 'node:child_process';
import { createInterface } from 'node:readline';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const expand = (p) => p.replace(/^~(?=\/)/, os.homedir());

function claudeSettingsEnv() {
  try {
    const file = path.join(os.homedir(), '.claude', 'settings.json');
    const env = JSON.parse(fs.readFileSync(file, 'utf8')).env ?? {};
    return Object.fromEntries(Object.entries(env).filter(([k]) =>
      ['ANTHROPIC_BASE_URL', 'ANTHROPIC_AUTH_TOKEN', 'ANTHROPIC_API_KEY'].includes(k)));
  } catch { return {}; }
}

function readKey(profile) {
  if (profile.keyEnv && process.env[profile.keyEnv]) return process.env[profile.keyEnv].trim();
  try { return fs.readFileSync(expand(profile.keyFile), 'utf8').trim(); } catch { return ''; }
}

/** Environment for a child CLI: nothing inherited from a surrounding Claude session. */
export function childEnv(profile, base = process.env) {
  const env = Object.fromEntries(Object.entries(base).filter(([k]) => !/^(ANTHROPIC_|CLAUDE)/.test(k)));
  env.CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC = '1';
  if (profile.fromClaudeSettings) return { ...env, ...claudeSettingsEnv() };
  if (profile.baseUrl) {
    env.ANTHROPIC_BASE_URL = profile.baseUrl;
    env.ANTHROPIC_AUTH_TOKEN = readKey(profile);
  }
  return env;
}

export function profileStatus(profile) {
  if (profile.login) {
    return new Promise((resolve) => {
      const child = execFile('claude', ['--setting-sources', '', 'auth', 'status'],
        { env: childEnv(profile), timeout: 15000 }, (_e, out) => {
          let ok = false;
          try { ok = JSON.parse(out).loggedIn === true; } catch { /* not signed in */ }
          resolve(ok ? { ready: true } : { ready: false, reason: 'Not signed in. Run "claude auth login" in a terminal.' });
        });
      child.stdin?.end();
    });
  }
  if (profile.fromClaudeSettings) {
    const ok = Boolean(claudeSettingsEnv().ANTHROPIC_BASE_URL);
    return Promise.resolve(ok ? { ready: true } : { ready: false, reason: 'No gateway is set in ~/.claude/settings.json.' });
  }
  return Promise.resolve(readKey(profile) ? { ready: true } : { ready: false, reason: `No key found in ${profile.keyEnv} or ${profile.keyFile}.` });
}

const EDIT_TOOLS = ['Read', 'Write', 'Edit', 'Glob', 'Grep'];
const READ_TOOLS = ['Read', 'Glob', 'Grep'];
const SAFE_COMMANDS = ['Bash(node *)', 'Bash(npm test*)', 'Bash(npm run *)', 'Bash(python3 *)', 'Bash(ls *)'];

export function claudeArgs({ model, system, access, commands, budget }) {
  const tools = access === 'edit' ? [...EDIT_TOOLS] : access === 'read' ? [...READ_TOOLS] : [];
  const args = ['-p', '--model', model, '--system-prompt', system, '--output-format', 'stream-json', '--verbose',
    '--setting-sources', '', '--strict-mcp-config', '--disable-slash-commands', '--no-session-persistence',
    '--max-budget-usd', String(budget)];
  if (commands && access) tools.push('Bash');
  args.push('--tools', tools.join(','));
  if (access === 'edit') args.push('--permission-mode', 'acceptEdits');
  if (commands && access) args.push('--allowedTools', ...SAFE_COMMANDS);
  return args;
}

function toolTarget(input = {}, cwd) {
  const raw = input.file_path ?? input.path ?? input.pattern ?? input.command ?? '';
  return String(raw).replaceAll(cwd + path.sep, '').replaceAll(cwd, '.').slice(0, 120);
}

/** Resolves { text, served, usage }. Rejects with a readable message. */
export function runAgent(opts) {
  return opts.model === 'qwen-cli' ? runQwen(opts) : runClaude(opts);
}

function launch(cmd, args, { cwd, env, stdin, signal, timeoutMs, onLine }) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new Error('Stopped'));
    const child = spawn(cmd, args, { cwd, env, stdio: ['pipe', 'pipe', 'pipe'] });
    let stderr = '', why = null;
    const kill = (reason) => { why ??= reason; child.kill('SIGTERM'); setTimeout(() => child.kill('SIGKILL'), 4000).unref(); };
    const timer = setTimeout(() => kill(`No answer within ${Math.round(timeoutMs / 1000)} seconds`), timeoutMs);
    const onAbort = () => kill('Stopped');
    signal?.addEventListener('abort', onAbort, { once: true });
    const lines = createInterface({ input: child.stdout });
    lines.on('line', onLine);
    const drained = new Promise((r) => lines.once('close', r));
    child.stderr.on('data', (d) => { stderr = (stderr + d).slice(-2000); });
    child.stdin.on('error', () => {});
    child.stdin.end(stdin);
    const finish = () => { clearTimeout(timer); signal?.removeEventListener('abort', onAbort); };
    child.on('error', (e) => { finish(); reject(new Error(e.code === 'ENOENT' ? `The "${cmd}" command is not installed` : e.message)); });
    child.on('close', async (code) => {
      finish();
      await drained;
      if (why) reject(new Error(why)); else resolve({ code, stderr });
    });
  });
}

async function runClaude(o) {
  let result = null;
  const served = new Set();
  const { code, stderr } = await launch('claude', claudeArgs(o), {
    cwd: o.cwd, env: childEnv(o.profile), stdin: o.prompt, signal: o.signal, timeoutMs: o.timeoutMs,
    onLine: (line) => {
      let ev; try { ev = JSON.parse(line); } catch { return; }
      if (ev.type === 'assistant') {
        if (ev.message?.model && ev.message.model !== '<synthetic>') served.add(ev.message.model);
        for (const block of ev.message?.content ?? []) {
          if (block.type === 'tool_use') o.onTool?.(block.name, toolTarget(block.input, o.cwd));
        }
      } else if (ev.type === 'result') result = ev;
    },
  });
  if (!result) throw new Error(`Claude Code stopped without an answer (exit ${code}). ${stderr.trim().slice(-300)}`);
  if (result.is_error || result.subtype !== 'success') {
    throw new Error(String(result.result || result.errors?.join('; ') || result.subtype).slice(0, 400));
  }
  const u = result.usage ?? {};
  return {
    text: result.result ?? '',
    served: [...served].join(', '),
    usage: {
      input: (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0),
      output: u.output_tokens ?? 0,
    },
  };
}

async function runQwen(o) {
  let raw = '';
  const mode = o.access === 'edit' ? 'auto-edit' : 'plan';
  const { code, stderr } = await launch('qwen', ['-o', 'json', '--approval-mode', mode, '--system-prompt', o.system], {
    cwd: o.cwd, env: process.env, stdin: o.prompt, signal: o.signal, timeoutMs: o.timeoutMs,
    onLine: (line) => { raw += line + '\n'; },
  });
  let events; try { events = JSON.parse(raw); } catch { throw new Error(`Qwen Code gave no readable answer (exit ${code}). ${stderr.slice(-200)}`); }
  const result = [].concat(events).findLast((e) => e.type === 'result');
  const text = String(result?.result ?? '');
  if (!result || result.is_error || /^\[API Error/.test(text)) throw new Error(`Qwen Code: ${text.slice(0, 200) || 'no result'}`);
  const served = Object.keys(result.stats?.models ?? {}).join(', ') || 'qwen';
  return { text, served, usage: { input: result.usage?.input_tokens ?? 0, output: result.usage?.output_tokens ?? 0 } };
}
