// Starts the app: state, routes, events, sign-in and saving. Screens are in views.js, dialogs in forms.js.
// The Google token stays inside auth. localStorage holds only: lang, theme, clientId, email.
import { CLIENT_ID } from './config.js';
import { todayDhaka, addMonths } from './dates.js';
import { monthPlan } from './calc.js';
import { newId } from './schema.js';
import { createMemoryStore } from './memory-store.js';
import { demoData } from './demo-data.js';
import { createAuth } from './google-auth.js';
import { createSheetsStore } from './sheets-store.js';
import { html } from './html.js';
import { t, setLang, getLang } from './i18n.js';
import { openForm, confirmBox, readSetup } from './forms.js';
import { welcome, setup, home, ledger, dues, report, settings, guide } from './views.js';

const VIEWS = { welcome, setup, home, ledger, dues, report, settings, guide };
const APP_SCREENS = ['home', 'ledger', 'dues', 'report', 'settings'];
const LISTS = { Entries: 'entries', Dues: 'dues', Repayments: 'repayments', Fixed: 'fixed' };
const CLIENT_ID_FORMAT = /^[\w-]+\.apps\.googleusercontent\.com$/;
const ABOUT_URL = 'https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)';
const STALE_MS = 60_000;
const TOAST_MS = 3000;

const EMPTY_SESSION = {
  demo: false, data: null, plan: null, sheetUrl: '', email: '', loadedAt: 0,
  month: '', year: '', filter: 'all', reportMode: 'month',
};
const state = { ...EMPTY_SESSION, today: todayDhaka(), clientId: '', theme: '', busy: false, loading: false };

let auth = null;
let store = null;
let shown = '';           // the screen now in #view
let savedTheme = '';
let mustSignIn = false;   // Google refused a token that still looked valid
let edits = 0;            // changes with every save or new session, so an older quiet reload is dropped
let quietLoad = false;
let setupIds = [];        // ids of the fixed costs saved by this first-time setup
let toastTimer = 0;

const $ = (id) => document.getElementById(id);

// ---------- browser storage (may be blocked) ----------

function readLocal(key) {
  try { return localStorage.getItem(key) ?? ''; } catch { return ''; }
}

function writeLocal(key, value) {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch { /* the app works without it */ }
}

// ---------- messages ----------

function showError(error) {
  const banner = $('banner');
  banner.textContent = t(`error.${error?.code || 'unknown'}`);
  banner.hidden = false;
  banner.scrollIntoView({ block: 'nearest' });
}

function clearError() {
  $('banner').hidden = true;
  $('banner').textContent = '';
}

function showToast(text, stay = false) {
  clearTimeout(toastTimer);
  $('toast').textContent = text;
  $('toast').hidden = false;
  if (!stay) toastTimer = setTimeout(hideToast, TOAST_MS);
}

function hideToast() {
  clearTimeout(toastTimer);
  $('toast').hidden = true;
  $('toast').textContent = '';
}

function fieldError(form, name, message) {
  for (const old of form.querySelectorAll('.error-text')) old.remove();
  for (const old of form.querySelectorAll('[aria-invalid]')) old.removeAttribute('aria-invalid');
  const input = form.elements.namedItem(name);
  const line = document.createElement('span');
  line.className = 'error-text';
  line.textContent = message;
  input.closest('details')?.setAttribute('open', '');
  input.setAttribute('aria-invalid', 'true');
  input.closest('label').append(line);
  input.focus();
}

// ---------- drawing ----------

const inApp = () => Boolean(state.data && (state.demo || state.data.settings.startDate));

// The screen the address asks for, or the nearest one that is allowed now.
function currentScreen() {
  const asked = location.hash.slice(1);
  let screen = 'home';
  if (asked === 'guide') screen = 'guide';
  else if (!state.data) screen = 'welcome';
  else if (!inApp()) screen = 'setup';
  else if (APP_SCREENS.includes(asked)) screen = asked;
  if (asked !== screen) history.replaceState(null, '', `#${screen}`);
  return screen;
}

function go(screen) {
  if (location.hash !== `#${screen}`) history.pushState(null, '', `#${screen}`);
  draw();
}

// What a redraw of the same screen would lose: typed text, open details and the focus.
function remember(view, keepTyped) {
  const active = view.contains(document.activeElement) ? document.activeElement : null;
  const inputs = keepTyped ? [...view.querySelectorAll('form input')] : [];
  return {
    typed: inputs
      .filter((i) => (i.type === 'checkbox' ? i.checked : i.value !== i.defaultValue))
      .map((i) => ({ name: i.name, value: i.value })),
    open: [...view.querySelectorAll('details')].map((d) => d.open),
    action: active?.dataset.action,
    id: active?.dataset.id,
    name: active?.name,
  };
}

function restore(view, before) {
  const fields = view.querySelector('form')?.elements;
  for (const { name, value } of before.typed) {
    const input = fields?.namedItem(name);
    if (!input) continue;
    if (input.type === 'checkbox') input.checked = true;
    else input.value = value;
  }
  const details = view.querySelectorAll('details');
  if (details.length === before.open.length) details.forEach((d, i) => { d.open = before.open[i]; });
  const target = before.action
    ? [...view.querySelectorAll('[data-action]')]
      .find((el) => el.dataset.action === before.action && el.dataset.id === before.id)
    : before.name && fields?.namedItem(before.name);
  if (target) target.focus({ preventScroll: true });
}

function drawFrame(screen) {
  const root = document.documentElement;
  root.lang = getLang();
  if (savedTheme) root.dataset.theme = savedTheme;
  else delete root.dataset.theme;
  for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const el of document.querySelectorAll('[data-i18n-label]')) el.setAttribute('aria-label', t(el.dataset.i18nLabel));
  for (const el of document.querySelectorAll('#nav [data-action="nav"], #topbar [data-action="nav"]')) {
    if (el.dataset.id === screen) el.setAttribute('aria-current', 'page');
    else el.removeAttribute('aria-current');
  }
  $('topbar').hidden = !inApp();
  $('nav').hidden = !inApp();
  $('demo-badge').hidden = !state.demo;
}

function draw(keepTyped = true) {
  const view = $('view');
  const loading = state.loading && !state.data;
  const screen = loading ? 'loading' : currentScreen();
  const same = screen === shown;
  const before = same ? remember(view, keepTyped) : null;
  const scroll = window.scrollY;

  state.theme = savedTheme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  view.innerHTML = loading ? String(html`<p class="empty">${t('common.loading')}</p>`) : VIEWS[screen](state);
  drawFrame(screen);
  shown = screen;

  if (same) {
    restore(view, before);
    window.scrollTo(0, scroll);
  } else {
    window.scrollTo(0, 0);
    view.focus({ preventScroll: true });
    // Loads the Google script early, so the later click can open the window at once.
    if (screen === 'welcome') auth?.prepare();
  }
}

// ---------- session ----------

function recompute() {
  state.today = todayDhaka();
  state.plan = state.data ? monthPlan(state.data, state.today) : null;
}

function accept(data) {
  state.data = data;
  state.loadedAt = Date.now();
  try { state.sheetUrl = store.url?.() ?? ''; } catch { state.sheetUrl = ''; }
  recompute();
  clearError();
}

function newAuth() {
  return state.clientId ? createAuth({ clientId: state.clientId, hint: readLocal('email') }) : null;
}

function endSession() {
  edits += 1;
  mustSignIn = false;
  setupIds = [];
  store = null;
  // signOut may return a promise or nothing; the token is forgotten either way.
  Promise.resolve().then(auth?.signOut?.bind(auth)).catch(() => {});
  Object.assign(state, EMPTY_SESSION);
  clearError();
  hideToast();
}

const needsSignIn = () => !state.demo && (mustSignIn || !auth?.valid());

// auth.signIn() must be reached with no await before it, or the browser blocks Google's window.
async function signIn() {
  await auth.signIn();
  mustSignIn = false;
  fetchEmail();
}

async function fetchEmail() {
  const owner = auth;
  try {
    const token = await owner.token();
    const response = await fetch(ABOUT_URL, { headers: { Authorization: `Bearer ${token}` } });
    if (!response.ok) return;
    const email = (await response.json()).user?.emailAddress;
    if (!email || owner !== auth || state.demo) return;
    writeLocal('email', email);
    if (email === state.email) return;
    state.email = email;
    if (shown === 'settings') draw();
  } catch { /* only the address on Settings is missing */ }
}

// Sign in (when asked) and read the whole ledger. toHome: leave the present screen afterwards.
async function openLedger({ ask, toHome }) {
  if (state.busy) return;
  const signedIn = ask ? signIn() : null;
  state.busy = true;
  state.loading = true;
  edits += 1;
  try {
    clearError();
    if (state.data) showToast(t('common.loading'), true);
    draw();
    await signedIn;
    const next = ask ? createSheetsStore({ getToken: () => auth.token() }) : store;
    const data = await next.load();
    store = next;
    if (ask) setupIds = [];
    accept(data);
    if (toHome) history.replaceState(null, '', '#home');
  } catch (error) {
    if (error?.code === 'auth') mustSignIn = true;
    showError(error);
  } finally {
    state.busy = false;
    state.loading = false;
    hideToast();
    draw();
  }
}

async function startDemo() {
  if (state.busy) return;
  endSession();
  auth = newAuth();
  state.busy = true;
  try {
    store = createMemoryStore(demoData(todayDhaka()));
    const data = await store.load();
    state.demo = true;
    accept(data);
    history.replaceState(null, '', '#home');
  } catch (error) {
    showError(error);
  } finally {
    state.busy = false;
    draw();
  }
}

function signOut() {
  endSession();
  writeLocal('email', '');
  auth = newAuth();
  go('welcome');
}

async function onVisible() {
  if (document.visibilityState !== 'visible' || !state.data) return;
  if (todayDhaka() !== state.today) {
    recompute();
    draw();
  }
  if (state.busy || quietLoad || state.demo || needsSignIn() || $('dialog').open) return;
  if (Date.now() - state.loadedAt <= STALE_MS) return;
  quietLoad = true;
  const mark = edits;
  try {
    const data = await store.load();
    if (mark === edits) {
      accept(data);
      draw();
    }
  } catch { /* quiet: the data on screen stays */ } finally {
    quietLoad = false;
  }
}

// ---------- saving ----------

// The one way to write. Runs up to signIn() synchronously, so call it straight from the user's click.
// onScreen: the form is on the page, not in the dialog.
async function change(work, message, { onScreen = false } = {}) {
  if (state.busy) throw new Error('busy');
  state.busy = true;
  edits += 1;
  let done = false;
  try {
    const signedIn = needsSignIn() ? signIn() : null;
    if (onScreen) draw();
    await signedIn;
    await work();
    done = true;
    clearError();
    showToast(t(message));
  } catch (error) {
    if (error?.code === 'auth') mustSignIn = true;
    throw error;
  } finally {
    // Also after a failure: part of the work may have been saved.
    state.busy = false;
    recompute();
    draw(!(done && onScreen));
  }
}

const setList = (key, list) => { state.data = { ...state.data, [key]: list }; };

// id is for a new object. The caller keeps it, so trying again after a lost answer does not add a second row.
async function saveItem(tab, obj, id) {
  let saved;
  if (obj.id) saved = await store.save(tab, obj);
  else {
    try {
      saved = await store.save(tab, { ...obj, id });
    } catch (error) {
      // In case the store takes any given id for an update: let it make the id itself.
      if (error?.code !== 'notfound') throw error;
      saved = await store.save(tab, obj);
    }
  }
  const item = { ...obj, id: obj.id || id, ...saved };
  const key = LISTS[tab];
  const list = state.data[key];
  setList(key, list.some((x) => x.id === item.id)
    ? list.map((x) => (x.id === item.id ? item : x))
    : [...list, item]);
  return item;
}

async function removeItem(tab, id) {
  await store.remove(tab, id);
  const key = LISTS[tab];
  setList(key, state.data[key].filter((x) => x.id !== id));
}

function edit(kind, item) {
  const id = newId();
  openForm(kind, {
    data: state.data,
    today: todayDhaka(),
    item,
    onSave: (tab, obj) => change(() => saveItem(tab, obj, id), 'toast.saved'),
  });
}

function editById(kind, key, id) {
  const item = state.data?.[key].find((x) => x.id === id);
  if (item) edit(kind, item);
}

function askDelete(id) {
  const tab = Object.keys(LISTS).find((name) => state.data?.[LISTS[name]].some((x) => x.id === id));
  if (!tab) return;
  const isDue = tab === 'Dues';
  confirmBox(t(isDue ? 'confirm.deleteDue' : 'confirm.delete'), () => change(async () => {
    if (isDue) {
      for (const r of state.data.repayments.filter((x) => x.dueId === id)) await removeItem('Repayments', r.id);
    }
    await removeItem(tab, id);
  }, 'toast.deleted'));
}

// Every row keeps the id of its first try. After a page reload the same name finds the row again.
async function saveSetupFixed(fixed) {
  for (const [i, item] of fixed.entries()) {
    setupIds[i] ??= state.data.fixed.find((f) => f.name === item.name && !setupIds.includes(f.id))?.id ?? newId();
    setupIds[i] = (await saveItem('Fixed', item, setupIds[i])).id;
  }
  // Rows saved in an earlier try and cleared since.
  while (setupIds.length > fixed.length) {
    const id = setupIds.at(-1);
    if (state.data.fixed.some((f) => f.id === id)) await removeItem('Fixed', id);
    setupIds.pop();
  }
}

function saveSetup(form) {
  const fromSettings = form.querySelector('[type="submit"]').dataset.id === 'settings';
  const result = readSetup(form, { data: state.data, today: todayDhaka(), fromSettings });
  if (result.error) {
    fieldError(form, result.error.name, result.error.message);
    return;
  }
  change(async () => {
    if (!fromSettings) await saveSetupFixed(result.fixed);
    // Last, because startDate marks the setup as finished.
    await store.saveSettings(result.settings);
    state.data = { ...state.data, settings: { ...state.data.settings, ...result.settings } };
  }, 'toast.saved', { onScreen: true })
    .catch(showError)
    .then(() => $('view').querySelector('[data-form="save-setup"] [type="submit"]')?.focus({ preventScroll: true }));
}

function saveClientId(form) {
  const id = form.elements.namedItem('clientId').value.trim();
  if (!CLIENT_ID_FORMAT.test(id)) {
    fieldError(form, 'clientId', t('guide.badId'));
    return;
  }
  endSession();
  writeLocal('clientId', id);
  state.clientId = id;
  auth = newAuth();
  go('welcome');
}

// ---------- events ----------

function moveMonth(n) {
  state.month = addMonths(state.month || state.today.slice(0, 7), n);
  draw();
}

function moveYear(n) {
  state.year = String(Number(state.year || state.today.slice(0, 4)) + n);
  draw();
}

const ACTIONS = {
  nav: go,
  'show-guide': () => go('guide'),
  demo: startDemo,
  'sign-in': () => (auth ? openLedger({ ask: true, toHome: true }) : go('guide')),
  'sign-out': signOut,
  reload: () => openLedger({ ask: needsSignIn(), toHome: false }),
  add: () => edit('entry'),
  'add-due': () => edit('due'),
  'add-fixed': () => edit('fixed'),
  edit: (id) => editById('entry', 'entries', id),
  'edit-due': (id) => editById('due', 'dues', id),
  'edit-fixed': (id) => editById('fixed', 'fixed', id),
  repay: (id) => editById('repay', 'dues', id),
  'pay-fixed': (id) => editById('pay-fixed', 'fixed', id),
  delete: askDelete,
  'month-prev': () => moveMonth(-1),
  'month-next': () => moveMonth(1),
  'year-prev': () => moveYear(-1),
  'year-next': () => moveYear(1),
  filter: (id) => { state.filter = id; draw(); },
  'report-mode': (id) => { state.reportMode = id; draw(); },
  'set-lang': (id) => { setLang(id); writeLocal('lang', getLang()); draw(); },
  'set-theme': (id) => { savedTheme = id; writeLocal('theme', id); draw(); },
};

const FORMS = { 'save-setup': saveSetup, 'save-client-id': saveClientId };

function onClick(event) {
  const button = event.target.closest?.('[data-action]');
  if (!button || button.type === 'submit' || state.busy) return;
  ACTIONS[button.dataset.action]?.(button.dataset.id ?? '');
}

// Dialog forms have no data-form; forms.js handles them.
function onSubmit(event) {
  const form = event.target.closest?.('form[data-form]');
  if (!form) return;
  event.preventDefault();
  if (!state.busy) FORMS[form.dataset.form]?.(form);
}

function onRoute() {
  if (!state.busy && $('dialog').open) $('dialog').close();
  if (!state.busy && location.hash === '#demo') startDemo();
  else draw();
}

function start() {
  setLang(readLocal('lang'));
  const theme = readLocal('theme');
  savedTheme = theme === 'light' || theme === 'dark' ? theme : '';
  state.clientId = [readLocal('clientId'), CLIENT_ID].find((id) => CLIENT_ID_FORMAT.test(id)) ?? '';
  auth = newAuth();
  document.addEventListener('click', onClick);
  document.addEventListener('submit', onSubmit);
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('hashchange', onRoute);
  onRoute();
}

// Inside another site's frame nothing is shown.
if (window.top === window.self) start();
