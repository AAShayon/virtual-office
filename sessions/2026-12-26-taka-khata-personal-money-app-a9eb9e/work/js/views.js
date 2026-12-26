// Screens: state -> HTML string. No event handling here; buttons carry data-action and data-id.
//
// For app.js:
// - Submit buttons carry data-action (save-setup, save-client-id) and their form carries the same
//   value in data-form. The delegated click listener must leave type="submit" buttons to submit.
// - save-setup with data-id="settings" comes from Settings: keep startDate as it is.
//   Field names: salary, salaryFrom, goal, goalFrom, openingCash, openingSavings.
// - save-setup from first-time setup has: salary, salaryReceived, openingCash, goal, goalDone,
//   openingSavings, and fixedName0..7, fixedAmount0..7, fixedPaid0..7.
// - save-client-id has the field clientId.
// - delete: data-id is the id of an entry, due, repayment or fixed cost.
// - sign-out also leaves demo mode. nav data-id may be "welcome" (back from the guide).
import { html, icon } from './html.js';
import { t, money, num, getLang, dateLabel, monthLabel } from './i18n.js';
import { dayBars, categoryBars, yearBars } from './charts.js';
import { monthPlan, monthReport, yearReport, dueTotals, outstanding, savingsBalance } from './calc.js';

const SETUP_ROWS = 8;
const SHOWN_ROWS = 3;
const FILTERS = ['all', 'expense', 'income', 'deposit', 'withdraw'];

const off = (state) => (state.busy ? html`disabled` : '');
const newest = (a, b) => b.date.localeCompare(a.date) || String(b.updatedAt).localeCompare(String(a.updatedAt));
const screen = (title, body) => String(html`<div class="screen"><h1>${title}</h1>${body}</div>`);
const section = (title, body, extra = '') => html`<section class="section"><div class="section-head"><h2>${title}</h2>${extra}</div>${body}</section>`;
const empty = (text) => html`<p class="empty">${text}</p>`;
const stat = (label, value) => html`<div class="stat"><span class="stat-label">${label}</span><span class="stat-value">${value}</span></div>`;

const button = (state, action, id, label, cls = '') =>
  html`<button type="button" class="btn ${cls}" data-action="${action}" data-id="${id}" ${off(state)}>${label}</button>`;
const iconButton = (state, action, id, name, label) =>
  html`<button type="button" class="icon-btn" data-action="${action}" data-id="${id}" aria-label="${label}" ${off(state)}>${icon(name)}</button>`;
const submit = (state, action, label, id = '') =>
  html`<button type="submit" class="btn btn-primary btn-block" data-action="${action}" data-id="${id}" ${off(state)}>${state.busy ? t('common.saving') : label}</button>`;

const chips = (label, action, current, options) =>
  html`<div class="chips" role="group" aria-label="${label}">${options.map(([id, text]) =>
    html`<button type="button" data-action="${action}" data-id="${id}" aria-pressed="${String(id === current)}">${text}</button>`)}</div>`;

const languageChips = () =>
  chips(t('settings.language'), 'set-lang', getLang(), [['bn', 'বাংলা'], ['en', 'English']]);

const periodNav = (prefix, title, prevLabel, nextLabel) =>
  html`<div class="month-nav"><button type="button" class="icon-btn" data-action="${prefix}-prev" aria-label="${prevLabel}">${icon('prev')}</button><h2>${title}</h2><button type="button" class="icon-btn" data-action="${prefix}-next" aria-label="${nextLabel}">${icon('next')}</button></div>`;

// Money inputs are text, so Bangla digits work; calc.parseAmount reads money() output back.
const moneyField = (name, label, paisa = 0) =>
  html`<label class="field"><span>${label}</span><input type="text" inputmode="decimal" autocomplete="off" name="${name}" value="${paisa ? money(paisa) : ''}"></label>`;
const monthField = (name, label, value) =>
  html`<label class="field"><span>${label}</span><input type="month" name="${name}" value="${value}"></label>`;
const check = (name, label) =>
  html`<label class="check"><input type="checkbox" name="${name}"><span>${label}</span></label>`;

function entryRow(state, entry) {
  const byCategory = entry.type === 'expense' || entry.type === 'income';
  const title = byCategory ? t(`cat.${entry.category || 'other'}`) : t(`type.${entry.type}`);
  const sub = [dateLabel(entry.date), entry.type === 'income' ? t('type.income') : '', entry.note].filter(Boolean).join(' · ');
  const cashIn = entry.type === 'income' || entry.type === 'withdraw';
  const name = `${title}, ${money(entry.amount)}, ${dateLabel(entry.date)}`;
  return html`<li class="item"><div class="item-main"><span class="item-title">${title}</span><span class="item-sub">${sub}</span></div><div class="item-end"><span class="amount ${cashIn ? 'in' : ''}">${money(entry.amount)}</span>${iconButton(state, 'edit', entry.id, 'edit', `${t('common.edit')}: ${name}`)}${iconButton(state, 'delete', entry.id, 'delete', `${t('common.delete')}: ${name}`)}</div></li>`;
}

export function welcome(state) {
  return String(html`<div class="welcome intro">
    ${languageChips()}
    <div class="khata cover"><h1>${t('app.name')}</h1><p>${t('app.tagline')}</p></div>
    <h2>${t('welcome.title')}</h2>
    <p>${t('welcome.text')}</p>
    <ul>${['welcome.point1', 'welcome.point2', 'welcome.point3'].map((key) => html`<li>${t(key)}</li>`)}</ul>
    ${button(state, state.clientId ? 'sign-in' : 'show-guide', '', t('welcome.google'), 'btn-primary')}
    ${button(state, 'demo', '', t('welcome.demo'))}
    <p class="hint">${t('welcome.privacy')}</p>
    ${state.clientId ? html`<button type="button" class="link" data-action="show-guide">${t('settings.guide')}</button>` : ''}
  </div>`);
}

export function setup(state) {
  const row = (i) => html`<div role="group" aria-label="${t('setup.fixed')} ${num(i + 1)}">
    <div class="grid2">
      <label class="field"><span>${t('field.name')}</span><input type="text" name="fixedName${i}" maxlength="80" autocomplete="off"></label>
      ${moneyField(`fixedAmount${i}`, t('field.amount'))}
    </div>
    ${check(`fixedPaid${i}`, t('setup.fixedPaid'))}
  </div>`;
  const rows = Array.from({ length: SETUP_ROWS }, (_, i) => row(i));
  return String(html`<div class="welcome">
    <h1>${t('setup.title')}</h1>
    <p>${t('setup.intro')}</p>
    <form data-form="save-setup" novalidate>
      ${moneyField('salary', t('setup.salary'))}
      ${check('salaryReceived', t('setup.salaryReceived'))}
      ${moneyField('openingCash', t('setup.openingCash'))}
      ${moneyField('goal', t('setup.goal'))}
      ${check('goalDone', t('setup.goalDone'))}
      ${moneyField('openingSavings', t('setup.openingSavings'))}
      <fieldset>
        <legend>${t('setup.fixed')}</legend>
        <p class="hint">${t('setup.fixedHint')}</p>
        ${rows.slice(0, SHOWN_ROWS)}
        <details><summary class="link">${t('setup.addFixed')}</summary>${rows.slice(SHOWN_ROWS)}</details>
      </fieldset>
      ${submit(state, 'save-setup', t('setup.start'))}
    </form>
  </div>`);
}

function limitCard(plan) {
  const short = plan.shortfall > 0;
  return html`<div class="khata">
    <p class="khata-label">${t('home.leftToday')}</p>
    <p class="khata-amount">${money(short ? 0 : Math.max(0, plan.leftToday))}</p>
    <div class="khata-split">
      <div><span>${t('home.todayLimit')}</span><strong>${money(short ? 0 : plan.todayLimit)}</strong></div>
      <div><span>${t('home.spentToday')}</span><strong>${money(plan.spentToday)}</strong></div>
    </div>
    ${plan.shortfall > 0
      ? html`<p class="khata-flag">${icon('alert')}<span>${t('home.over')}</span></p>`
      : plan.leftToday < 0
        ? html`<p class="khata-flag">${icon('alert')}<span>${t('home.overToday', { amount: money(-plan.leftToday) })}</span></p>`
        : ''}
  </div>`;
}

function overMonth(plan) {
  if (!(plan.shortfall > 0)) return '';
  // The part of the money set aside for savings that the shortfall uses up (PRD 3.3).
  const eaten = Math.min(plan.shortfall, plan.unsavedGoal);
  return html`<div class="notice notice-warn">${icon('alert')}<div>
    <p><strong>${t('home.shortfall', { amount: money(plan.shortfall) })}</strong></p>
    ${eaten > 0 ? html`<p>${t('home.goalEaten', { amount: money(eaten) })}</p>` : ''}
    ${plan.unsavedGoal > 0 ? html`<p>${t('home.withoutGoal', { amount: money(plan.limitWithoutGoal) })}</p>` : ''}
  </div></div>`;
}

function calculation(plan) {
  const line = (label, value, cls = '') => html`<div class="calc-row ${cls}"><dt>${label}</dt><dd>${value}</dd></div>`;
  const minus = (paisa) => (paisa < 0 ? `+ ${money(-paisa)}` : `− ${money(paisa)}`);
  return section(t('home.calc'), html`<dl class="calc">
    ${line(html`${t('home.cashIn')}<span class="item-sub">${t('home.salary')}: ${money(plan.salary)}</span>`, money(plan.cashIn))}
    ${['fixed', 'savings', 'lentOut', 'paidBack', 'dueReserve'].map((key) => line(t(`home.${key}`), minus(plan[key])))}
    ${line(t('home.pool'), money(plan.pool), 'calc-total')}
    ${line(t('home.spentOther'), minus(plan.spentOther))}
    ${line(t('home.formula', { amount: `${money(plan.pool)} − ${money(plan.spentOther)}`, days: plan.daysLeft }), money(plan.todayLimit), 'calc-total')}
    ${line(t('home.spentToday'), minus(plan.spentToday))}
    ${line(t('home.remaining'), money(plan.remaining), 'calc-total')}
  </dl>`);
}

function fixedThisMonth(state, items) {
  const row = (f) => html`<li class="item">
    <div class="item-main"><span class="item-title">${f.name}</span><span class="item-sub">${money(f.amount)}</span></div>
    <div class="item-end">${f.left > 0
      ? html`<span class="amount">${t('home.toPay', { amount: money(f.left) })}</span>${button(state, 'pay-fixed', f.id, t('home.pay'), 'btn-small')}`
      : html`<span class="tag">${icon('check')} ${t('home.paid')}</span>`}</div>
  </li>`;
  return section(t('home.fixedTitle'), items.length
    ? html`<ul class="list">${items.map(row)}</ul>`
    : html`${empty(t('settings.noFixed'))}${button(state, 'add-fixed', '', t('common.add'))}`);
}

export function home(state) {
  const { data, today } = state;
  const plan = state.plan ?? monthPlan(data, today);
  const latest = [...data.entries].sort(newest).slice(0, 5);
  const wholeTaka = (paisa) => money(Math.round(paisa / 100) * 100);
  return screen(t('nav.home'), html`
    <p class="muted home-date">${dateLabel(today)}</p>
    ${state.demo ? html`<div class="demo-line"><span>${t('demo.note')}</span><button type="button" class="link" data-action="sign-out" data-id="" ${off(state)}>${t('demo.exit')}</button></div>` : ''}
    ${data.skipped > 0 ? html`<div class="notice notice-warn">${icon('alert')}<span>${t('home.skipped', { n: data.skipped })}</span>${button(state, 'reload', '', t('common.reload'), 'btn-small')}</div>` : ''}
    <div class="cols">
      <div class="col">
        ${limitCard(plan)}
        ${overMonth(plan)}
        <div class="stats">
          ${stat(t('home.tomorrow'), plan.tomorrowLimit === null ? t('home.lastDay') : money(plan.tomorrowLimit))}
          ${stat(t('home.canSave'), money(plan.canSave))}
          ${stat(t('home.projected'), wholeTaka(plan.projectedSave))}
        </div>
        <p class="muted small">${t('home.daysLeft', { days: plan.daysLeft })} · ${t('home.pace', { amount: wholeTaka(plan.paceDaily) })}</p>
        ${calculation(plan)}
      </div>
      <div class="col">
        ${fixedThisMonth(state, plan.fixedItems)}
        ${section(t('home.latest'), latest.length
          ? html`<ul class="list">${latest.map((e) => entryRow(state, e))}</ul>`
          : empty(t('home.empty')))}
      </div>
    </div>`);
}

export function ledger(state) {
  const { data } = state;
  const month = state.month || state.today.slice(0, 7);
  const filter = FILTERS.includes(state.filter) ? state.filter : 'all';
  const list = data.entries
    .filter((e) => e.date.slice(0, 7) === month && (filter === 'all' || e.type === filter))
    .sort(newest);
  const { byDay } = monthReport(data, month);
  const days = [...new Set(list.map((e) => e.date))];
  const day = (date) => {
    const spent = byDay[Number(date.slice(8, 10)) - 1];
    return html`<section>
      <h3 class="day-head"><span>${date === state.today ? t('common.today') : dateLabel(date)}</span>${spent > 0 && (filter === 'all' || filter === 'expense') ? html`<span>${t('ledger.daySpent', { amount: money(spent) })}</span>` : ''}</h3>
      <ul class="list">${list.filter((e) => e.date === date).map((e) => entryRow(state, e))}</ul>
    </section>`;
  };
  return screen(t('ledger.title'), html`
    ${periodNav('month', monthLabel(month), t('common.prevMonth'), t('common.nextMonth'))}
    ${chips(t('ledger.filter'), 'filter', filter, FILTERS.map((id) => [id, id === 'all' ? t('ledger.all') : t(`type.${id}`)]))}
    <div>${days.length ? days.map(day) : empty(t('ledger.empty'))}</div>`);
}

function dueRow(state, due) {
  const { repayments } = state.data;
  const left = outstanding(due, repayments);
  const paid = due.amount - left;
  const history = repayments.filter((r) => r.dueId === due.id).sort(newest);
  const sub = [t(`kind.${due.kind}`), dateLabel(due.date), due.note].filter(Boolean).join(' · ');
  const progress = t('dues.progress', { total: money(due.amount), paid: money(paid) });
  const name = `${due.person}, ${money(due.amount)}`;
  return html`<li class="item">
    <div class="item-main">
      <span class="item-title">${due.person}</span>
      <span class="item-sub">${sub}</span>
      <span class="item-sub">${due.dueDate ? t('dues.due', { date: dateLabel(due.dueDate) }) : t('dues.noDate')}</span>
      ${left > 0 && due.dueDate && due.dueDate < state.today ? html`<span class="flag">${icon('alert')} ${t('dues.overdue')}</span>` : ''}
    </div>
    <div class="item-end">${left > 0
      ? html`<span class="amount">${t('dues.left', { amount: money(left) })}</span>`
      : html`<span class="tag">${icon('check')} ${t('dues.settled')}</span>`}</div>
    <div class="item-wide">
      <progress class="progress" max="${due.amount}" value="${paid}" aria-label="${progress}"></progress>
      <span class="item-sub">${progress}</span>
      <div class="actions">
        ${left > 0 ? button(state, 'repay', due.id, t('dues.repay'), 'btn-small') : ''}
        ${iconButton(state, 'edit-due', due.id, 'edit', `${t('common.edit')}: ${name}`)}
        ${iconButton(state, 'delete', due.id, 'delete', `${t('common.delete')}: ${name}`)}
      </div>
      ${history.length ? html`<details><summary class="link">${t('dues.history')}</summary><ul class="list">${history.map((r) => html`<li class="item">
        <div class="item-main"><span class="item-title">${dateLabel(r.date)}</span><span class="item-sub">${r.note}</span></div>
        <div class="item-end"><span class="amount">${money(r.amount)}</span>${iconButton(state, 'delete', r.id, 'delete', `${t('common.delete')}: ${money(r.amount)}, ${dateLabel(r.date)}`)}</div>
      </li>`)}</ul></details>` : ''}
    </div>
  </li>`;
}

export function dues(state) {
  const { data } = state;
  const totals = dueTotals(data);
  // Open dues first, by due date (no date last); settled ones at the end.
  const order = (a, b) =>
    (outstanding(a, data.repayments) === 0) - (outstanding(b, data.repayments) === 0)
    || (a.dueDate || '9999').localeCompare(b.dueDate || '9999')
    || newest(a, b);
  const group = (title, list) => section(title, list.length
    ? html`<ul class="list">${list.sort(order).map((d) => dueRow(state, d))}</ul>`
    : empty(t('dues.empty')));
  return screen(t('dues.title'), html`
    <div class="stats">
      ${stat(t('dues.receivable'), money(totals.receivable))}
      ${stat(t('dues.payable'), money(totals.payable))}
    </div>
    <div class="actions">${button(state, 'add-due', '', t('dues.add'), 'btn-primary')}</div>
    <div class="cols">
      ${group(t('dues.receivable'), data.dues.filter((d) => d.kind === 'lent'))}
      ${group(t('dues.payable'), data.dues.filter((d) => d.kind === 'borrowed' || d.kind === 'baki'))}
    </div>`);
}

function table(caption, head, rows, total) {
  const cells = (row) => row.map((cell, i) => (i ? html`<td>${cell}</td>` : html`<th scope="row">${cell}</th>`));
  return html`<div class="table-wrap" tabindex="0" role="region" aria-label="${caption}"><table class="table">
    <caption class="sr-only">${caption}</caption>
    <thead><tr>${head.map((h) => html`<th scope="col">${h}</th>`)}</tr></thead>
    <tbody>${rows.map((row) => html`<tr>${cells(row)}</tr>`)}</tbody>
    ${total ? html`<tfoot><tr>${cells(total)}</tr></tfoot>` : ''}
  </table></div>`;
}

const totalsStats = (report, data) => html`<div class="stats">
  ${stat(t('report.income'), money(report.income))}
  ${stat(t('report.expense'), money(report.expense))}
  ${stat(t('report.saved'), money(report.saved))}
  ${stat(t('report.net'), money(report.net))}
  ${stat(t('report.balance'), money(savingsBalance(data)))}
</div>`;

function monthBody(data, month) {
  const r = monthReport(data, month);
  const nothing = !r.income && !r.expense && !r.deposits && !r.withdrawals;
  if (nothing) return html`${totalsStats(r, data)}${empty(t('report.empty'))}`;
  const categories = Object.entries(r.byCategory).sort((a, b) => b[1] - a[1]);
  const incomes = Object.entries(r.incomeBy).filter(([, value]) => value > 0);
  const days = r.byDay.map((value, i) => [i + 1, value]).filter(([, value]) => value > 0);
  const head = (first) => [first, t('field.amount')];
  return html`${totalsStats(r, data)}
    <div class="cols">
      <div class="col">
        ${section(t('report.byCategory'), categoryBars(r.byCategory))}
        ${section(t('report.byDay'), dayBars(r.byDay, month))}
      </div>
      <div class="col">
        ${section(t('report.table'), html`<div class="stack">
          ${table(t('report.expense'), head(t('report.expense')), categories.map(([c, v]) => [t(`cat.${c}`), money(v)]), [t('common.total'), money(r.expense)])}
          ${table(t('report.income'), head(t('report.income')), incomes.map(([c, v]) => [t(`cat.${c}`), money(v)]), [t('common.total'), money(r.income)])}
          ${table(t('report.saved'), head(t('report.saved')), [[t('type.deposit'), money(r.deposits)], [t('type.withdraw'), money(r.withdrawals)]], [t('common.total'), money(r.saved)])}
          ${days.length ? html`<details><summary class="link">${t('report.byDay')}</summary>${table(t('report.byDay'), head(t('field.date')), days.map(([d, v]) => [dateLabel(`${month}-${String(d).padStart(2, '0')}`), money(v)]))}</details>` : ''}
        </div>`)}
      </div>
    </div>`;
}

function yearBody(data, year) {
  const r = yearReport(data, year);
  const rows = r.months.map((m) => [monthLabel(m.month), money(m.income), money(m.expense), money(m.saved)]);
  return html`${totalsStats(r, data)}
    <div class="cols">
      ${section(t('report.byMonth'), yearBars(r.months))}
      ${section(t('report.table'), table(t('report.byMonth'),
        [t('report.month'), t('report.income'), t('report.expense'), t('report.saved')],
        rows, [t('common.total'), money(r.income), money(r.expense), money(r.saved)]))}
    </div>`;
}

export function report(state) {
  const mode = state.reportMode === 'year' ? 'year' : 'month';
  const month = state.month || state.today.slice(0, 7);
  const year = state.year || state.today.slice(0, 4);
  return screen(t('report.title'), html`
    ${chips(t('report.title'), 'report-mode', mode, [['month', t('report.month')], ['year', t('report.year')]])}
    ${mode === 'month'
      ? periodNav('month', monthLabel(month), t('common.prevMonth'), t('common.nextMonth'))
      : periodNav('year', num(String(year)), t('common.prevYear'), t('common.nextYear'))}
    ${mode === 'month' ? monthBody(state.data, month) : yearBody(state.data, year)}`);
}

export function settings(state) {
  const { data } = state;
  const s = data.settings;
  const fixedRow = (f) => {
    const period = [f.fromMonth, f.untilMonth].map((m) => (m ? monthLabel(m) : '')).join(' – ');
    return html`<li class="item">
      <div class="item-main"><span class="item-title">${f.name}</span><span class="item-sub">${period}</span></div>
      <div class="item-end"><span class="amount">${money(f.amount)}</span>${iconButton(state, 'edit-fixed', f.id, 'edit', `${t('common.edit')}: ${f.name}`)}${iconButton(state, 'delete', f.id, 'delete', `${t('common.delete')}: ${f.name}`)}</div>
    </li>`;
  };
  const sheet = String(state.sheetUrl ?? '').startsWith('https://') ? state.sheetUrl : '';
  return screen(t('settings.title'), html`<div class="cols">
    <div class="col">
      ${section(t('settings.money'), html`<form data-form="save-setup" novalidate>
        ${s.startDate ? html`<p class="hint">${t('settings.startDate', { date: dateLabel(s.startDate) })}</p>` : ''}
        ${moneyField('salary', t('setup.salary'), s.salary)}
        ${monthField('salaryFrom', `${t('setup.salary')}: ${t('field.fromMonth')}`, s.salaryFrom)}
        ${moneyField('goal', t('setup.goal'), s.goal)}
        ${monthField('goalFrom', `${t('setup.goal')}: ${t('field.fromMonth')}`, s.goalFrom)}
        ${moneyField('openingCash', t('setup.openingCash'), s.openingCash)}
        ${moneyField('openingSavings', t('setup.openingSavings'), s.openingSavings)}
        ${submit(state, 'save-setup', t('settings.saveMoney'), 'settings')}
      </form>`)}
    </div>
    <div class="col">
      ${section(t('settings.fixed'), data.fixed.length ? html`<ul class="list">${data.fixed.map(fixedRow)}</ul>` : empty(t('settings.noFixed')),
        button(state, 'add-fixed', '', t('common.add'), 'btn-small'))}
      ${section(t('settings.language'), languageChips())}
      ${section(t('settings.theme'), chips(t('settings.theme'), 'set-theme', state.theme, [['light', t('settings.light')], ['dark', t('settings.dark')]]))}
      ${section(t('settings.account'), html`<div class="stack">
        ${state.demo
          ? html`<p class="notice">${t('demo.note')}</p><div class="actions">${button(state, 'sign-out', '', t('demo.exit'))}</div>`
          : html`${state.email ? html`<p>${state.email}</p>` : ''}
            ${sheet ? html`<a class="btn" href="${sheet}" target="_blank" rel="noopener noreferrer">${t('settings.sheet')} ${icon('external')}</a>` : ''}
            <div class="actions">
              ${button(state, 'reload', '', t('common.reload'))}
              ${button(state, 'sign-in', '', t('settings.signIn'))}
              ${button(state, 'sign-out', '', t('settings.signOut'), 'btn-danger')}
            </div>`}
        <button type="button" class="link" data-action="show-guide">${t('settings.guide')}</button>
      </div>`)}
    </div>
  </div>`);
}

export function guide(state) {
  const link = (url) => html`<br><a class="link" href="${url}" target="_blank" rel="noopener noreferrer">${t('guide.open')} ${icon('external')}</a>`;
  const step = (key, url) => html`<li>${t(key)}${link(url)}</li>`;
  const origin = globalThis.location?.origin ?? '';
  const inApp = state.demo || state.data?.settings.startDate;
  return String(html`<div class="welcome">
    <div><button type="button" class="link" data-action="nav" data-id="${inApp ? 'settings' : 'welcome'}">${icon('prev')} ${t('common.back')}</button></div>
    <h1>${t('guide.title')}</h1>
    <p>${t('guide.intro')}</p>
    <ol class="steps">
      ${step('guide.project', 'https://console.cloud.google.com/projectcreate')}
      ${step('guide.sheets', 'https://console.cloud.google.com/apis/library/sheets.googleapis.com')}
      ${step('guide.drive', 'https://console.cloud.google.com/apis/library/drive.googleapis.com')}
      ${step('guide.consent', 'https://console.cloud.google.com/auth/overview')}
      ${step('guide.publish', 'https://console.cloud.google.com/auth/audience')}
      <li>${t('guide.client')}<code class="code">${origin}</code>${link('https://console.cloud.google.com/auth/clients')}</li>
      <li>${t('guide.paste')}
        <form data-form="save-client-id" novalidate>
          <label class="field"><span>${t('guide.clientId')}</span><input type="text" name="clientId" value="${state.clientId}" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
          ${submit(state, 'save-client-id', t('guide.saveId'))}
        </form>
      </li>
    </ol>
  </div>`);
}
