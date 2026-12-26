import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { createAuth } from '../js/google-auth.js';

const TOKEN = 'secret-token-123';
const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const GRANTED = { access_token: TOKEN, expires_in: 3600, scope: SCOPE };

afterEach(() => {
  delete globalThis.google;
  delete globalThis.document;
});

// answer(config) plays Google's part once the window is requested.
function fakeGoogle(answer = (config) => config.callback(GRANTED)) {
  const configs = [];
  const google = {
    accounts: {
      oauth2: {
        initTokenClient(config) {
          configs.push(config);
          return { requestAccessToken: () => answer(config) };
        },
        hasGrantedAllScopes: (response, ...scopes) =>
          scopes.every((scope) => (response.scope ?? '').split(' ').includes(scope)),
      },
    },
  };
  return { google, configs };
}

function authWith(answer, options = {}) {
  const { google, configs } = fakeGoogle(answer);
  const loadScript = async () => { globalThis.google = google; };
  return { auth: createAuth({ clientId: 'client-1', loadScript, ...options }), configs };
}

test('signIn asks only for drive.file and gives a valid token', async () => {
  const { auth, configs } = authWith(undefined, { hint: 'me@example.com' });
  assert.equal(auth.valid(), false);
  assert.equal(await auth.signIn(), undefined);
  assert.equal(auth.valid(), true);
  assert.equal(auth.token(), TOKEN);
  assert.equal(configs[0].client_id, 'client-1');
  assert.equal(configs[0].scope, SCOPE);
  assert.equal(configs[0].prompt, '');
  assert.equal(configs[0].login_hint, 'me@example.com');
});

test('token() throws code auth before sign-in and after sign-out', async () => {
  const { auth } = authWith();
  assert.throws(() => auth.token(), { code: 'auth' });
  await auth.signIn();
  auth.signOut();
  assert.equal(auth.valid(), false);
  assert.throws(() => auth.token(), { code: 'auth' });
});

test('the token expires 60 seconds early', async () => {
  let time = 1_000_000;
  const { auth } = authWith(undefined, { now: () => time });
  await auth.signIn();
  time += 3_540_000 - 1;
  assert.equal(auth.valid(), true);
  time += 1;
  assert.equal(auth.valid(), false);
  assert.throws(() => auth.token(), { code: 'auth' });
});

test('the script is loaded only at the first sign-in', async () => {
  let loads = 0;
  const { google } = fakeGoogle();
  const loadScript = async () => { loads += 1; globalThis.google = google; };
  const auth = createAuth({ clientId: 'client-1', loadScript });
  assert.equal(loads, 0);
  await auth.signIn();
  await auth.signIn();
  assert.equal(loads, 1);
});

test('the default loader adds only the Google script', async () => {
  const added = [];
  globalThis.document = {
    createElement: (name) => ({ name }),
    head: {
      append(script) {
        added.push(script);
        globalThis.google = fakeGoogle().google;
        script.onload();
      },
    },
  };
  await createAuth({ clientId: 'client-1' }).signIn();
  assert.equal(added.length, 1);
  assert.equal(added[0].name, 'script');
  assert.equal(added[0].src, 'https://accounts.google.com/gsi/client');
});

test('a script that does not load is a network error', async () => {
  const broken = createAuth({ clientId: 'client-1', loadScript: async () => { throw new Error('offline'); } });
  await assert.rejects(broken.signIn(), { code: 'network' });
  const empty = createAuth({ clientId: 'client-1', loadScript: async () => {} });
  await assert.rejects(empty.signIn(), { code: 'network' });
});

test('prepare loads the script once and opens no window', async () => {
  let loads = 0;
  const { google, configs } = fakeGoogle();
  const loadScript = async () => { loads += 1; globalThis.google = google; };
  const auth = createAuth({ clientId: 'client-1', loadScript });
  await auth.prepare();
  await auth.prepare();
  assert.equal(loads, 1);
  assert.equal(configs.length, 0);
  assert.equal(auth.valid(), false);
});

test('prepare swallows a loading error', async () => {
  const auth = createAuth({ clientId: 'client-1', loadScript: async () => { throw new Error('offline'); } });
  assert.equal(await auth.prepare(), undefined);
});

test('with the script loaded, signIn opens the window before it returns', async () => {
  let requests = 0;
  const { auth } = authWith((config) => { requests += 1; config.callback(GRANTED); });
  await auth.prepare();
  const pending = auth.signIn();
  assert.equal(requests, 1); // no await in between, so still inside the click
  await pending;
});

test('a missing client ID is an auth error', async () => {
  const { auth, configs } = authWith(undefined, { clientId: '' });
  await assert.rejects(auth.signIn(), { code: 'auth' });
  assert.equal(configs.length, 0);
});

test('every refusal is an auth error that leaves no token and does not reveal one', async () => {
  const answers = {
    closed: (config) => config.error_callback({ type: 'popup_closed' }),
    blocked: (config) => config.error_callback({ type: 'popup_failed_to_open' }),
    other: (config) => config.error_callback({ type: 'unknown', message: TOKEN }),
    denied: (config) => config.callback({ error: 'access_denied', error_description: TOKEN }),
    empty: (config) => config.callback({}),
    noScope: (config) => config.callback({ ...GRANTED, scope: 'openid' }),
    throws: () => { throw new Error(TOKEN); },
  };
  for (const [name, answer] of Object.entries(answers)) {
    delete globalThis.google;
    const { auth } = authWith(answer);
    await assert.rejects(auth.signIn(), (error) => {
      assert.equal(error.code, 'auth', name);
      assert.ok(!`${error.stack} ${JSON.stringify(error)} ${error.cause}`.includes(TOKEN), name);
      return true;
    });
    assert.equal(auth.valid(), false, name);
  }
});

test('the token is never logged, stored or exposed on the auth object', async (t) => {
  const seen = [];
  for (const method of ['log', 'info', 'warn', 'error', 'debug']) {
    t.mock.method(console, method, (...args) => seen.push(args));
  }
  const originals = ['localStorage', 'sessionStorage'].map((name) => [
    name, Object.getOwnPropertyDescriptor(globalThis, name),
  ]);
  for (const [name] of originals) {
    const value = { getItem: () => null, setItem: (...args) => seen.push(args) };
    Object.defineProperty(globalThis, name, { value, configurable: true });
  }
  try {
    const { auth } = authWith();
    await auth.signIn();
    auth.token();
    assert.ok(!JSON.stringify(auth).includes(TOKEN));
    auth.signOut();
  } finally {
    for (const [name, descriptor] of originals) {
      delete globalThis[name];
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    }
  }
  assert.deepEqual(seen, []);
});
