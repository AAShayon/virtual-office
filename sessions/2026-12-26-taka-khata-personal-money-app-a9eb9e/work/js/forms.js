// Dialog forms and reading the setup form. All markup goes through html``; errors use textContent.
import { html, icon } from './html.js';
import { t, money } from './i18n.js';
import { parseAmount, outstanding } from './calc.js';
import { lastDay } from './dates.js';

const TABS = { entry: 'Entries', due: 'Dues', repay: 'Repayments', fixed: 'Fixed' };
const TYPES = ['expense', 'income', 'deposit', 'withdraw'];
const KINDS = ['lent', 'borrowed', 'baki'];
const EXPENSE = ['food', 'transport', 'home', 'bills', 'mobile', 'health', 'family', 'education', 'shopping', 'fun', 'other'];
const INCOME = ['salary', 'freelance', 'other'];
const SETUP_ROWS = 8;

let busy = false;

const westernDigits = (text) => String(text).replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09e6));
const isMonth = (value) => /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
const isDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value)
  && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const nextMonth = (month) => {
  const [y, m] = month.split('-').map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
};
const pick = (value, list, fallback) => (list.includes(value) ? value : fallback);

// ---------- markup ----------

const field = (name, label, { type = 'text', value = '', cls = '', mode, min, max, hint } = {}) =>
  html`<div class="field"><label for="f-${name}">${label}</label><input id="f-${name}" class="${cls}" type="${type}" name="${name}" value="${value}" autocomplete="off" ${mode ? html`inputmode="${mode}"` : ''} ${min ? html`min="${min}"` : ''} ${max ? html`max="${max}"` : ''}>${hint ? html`<span class="hint">${hint}</span>` : ''}<p class="error-text" id="err-${name}"></p></div>`;
const amountField = (paisa) =>
  field('amount', t('field.amount'), { mode: 'decimal', cls: 'input-amount', value: paisa ? money(paisa) : '' });
const noteField = (value) => field('note', t('field.note'), { value });
const chips = (name, label, current, options) =>
  html`<div class="field"><span>${label}</span><div class="chips" role="group" aria-label="${label}" data-chips="${name}">${options.map(([id, text]) =>
    html`<button type="button" data-value="${id}" aria-pressed="${String(id === current)}">${text}</button>`)}</div></div>`;
const categoryChips = (name, list, current) =>
  chips(name, t('field.category'), current, list.map((id) => [id, t(`cat.${id}`)]));

// ---------- dialog ----------

function restoreFocus(opener) {
  if (!opener) return;
  let target = opener.isConnected ? opener : null;
  // The screen may have been redrawn after saving: find the same button again.
  if (!target && opener.dataset?.action) {
    target = [...document.querySelectorAll('[data-action]')]
      .find((el) => el.dataset.action === opener.dataset.action && el.dataset.id === opener.dataset.id);
  }
  (target || document.getElementById('view'))?.focus();
}

// Draws the form and shows the dialog. prepare(form, values) returns the save task, or null if invalid.
// values holds the pressed chip of each group.
function show({ title, body, saveLabel, saveClass, prepare, onPick }) {
  const dialog = document.getElementById('dialog');
  const opener = dialog.open ? null : document.activeElement;
  dialog.innerHTML = String(html`<form novalidate>
    <div class="sheet-head"><h2 id="dialog-title">${title}</h2><button type="button" class="icon-btn" data-close aria-label="${t('common.close')}">${icon('close')}</button></div>
    ${body}
    <p class="error-text" id="form-error" role="alert"></p>
    <div class="form-actions"><button type="button" class="btn" data-close>${t('common.cancel')}</button><button type="submit" class="btn ${saveClass}">${saveLabel}</button></div>
  </form>`);
  dialog.classList.add('sheet');
  dialog.setAttribute('aria-labelledby', 'dialog-title');

  const form = dialog.querySelector('form');
  const submitButton = form.querySelector('[type="submit"]');
  const closers = form.querySelectorAll('[data-close]');
  const values = {};

  for (const group of form.querySelectorAll('[data-chips]')) {
    const name = group.dataset.chips;
    const buttons = group.querySelectorAll('button');
    for (const button of buttons) {
      if (button.getAttribute('aria-pressed') === 'true') values[name] = button.dataset.value;
      button.addEventListener('click', () => {
        for (const other of buttons) other.setAttribute('aria-pressed', String(other === button));
        values[name] = button.dataset.value;
        onPick?.(name, button.dataset.value, form);
      });
    }
  }

  for (const closer of closers) closer.addEventListener('click', () => { if (!busy) dialog.close(); });

  const setBusy = (on) => {
    busy = on;
    submitButton.disabled = on;
    for (const closer of closers) closer.disabled = on;
    submitButton.textContent = on ? t('common.saving') : saveLabel;
  };

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (busy) return;
    const task = prepare(form, values);
    if (!task) return;
    form.querySelector('#form-error').textContent = '';
    setBusy(true);
    // The executor runs at once, so the task starts inside the user's submit.
    new Promise((resolve) => resolve(task())).then(
      () => {
        setBusy(false);
        dialog.close();
      },
      (error) => {
        setBusy(false);
        form.querySelector('#form-error').textContent = t('error.' + (error?.code || 'unknown'));
        submitButton.focus();
      },
    );
  });

  dialog.oncancel = (event) => { if (busy) event.preventDefault(); };
  // A second Esc can skip the cancel event, so the key itself is stopped too.
  dialog.onkeydown = (event) => { if (busy && event.key === 'Escape') event.preventDefault(); };
  const previousClose = dialog.onclose;
  dialog.onclose = opener ? () => { if (!dialog.open) restoreFocus(opener); } : previousClose;

  if (!dialog.open) dialog.showModal();
  return form;
}

// ---------- checks ----------

// Shows the errors under their fields and focuses the first. Returns true when there is none.
function report(form, errors) {
  for (const input of form.querySelectorAll('input')) {
    input.removeAttribute('aria-invalid');
    input.removeAttribute('aria-describedby');
  }
  for (const line of form.querySelectorAll('.error-text')) line.textContent = '';
  const names = Object.keys(errors);
  for (const name of names) {
    const input = form.elements.namedItem(name);
    input.setAttribute('aria-invalid', 'true');
    input.setAttribute('aria-describedby', `err-${name}`);
    form.querySelector(`#err-${name}`).textContent = errors[name];
  }
  if (names.length) form.elements.namedItem(names[0]).focus();
  return names.length === 0;
}

const text = (form, name) => (form.elements.namedItem(name)?.value ?? '').trim();

function readAmount(form, errors) {
  const value = text(form, 'amount');
  const paisa = parseAmount(value);
  if (!value) errors.amount = t('form.required');
  else if (paisa === null) errors.amount = t('form.badAmount');
  return paisa;
}

function readDate(form, name, errors, { today, min, optional = false } = {}) {
  const value = text(form, name);
  if (!value) {
    // A half-typed date has an empty value but is not an empty field.
    if (form.elements.namedItem(name).validity?.badInput) errors[name] = t('form.badDate');
    else if (!optional) errors[name] = t('form.required');
  } else if (!isDate(value) || (min && value < min)) errors[name] = t('form.badDate');
  else if (today && value > today) errors[name] = t('form.future');
  return value;
}

// ---------- forms ----------

export function openForm(kind, { data, today, item, onSave }) {
  if (busy) return;
  const thisMonth = today.slice(0, 7);
  const save = (tab, obj) => () => onSave(tab, obj);

  if (kind === 'entry') {
    const type = pick(item?.type, TYPES, 'expense');
    const expense = pick(item?.category, EXPENSE, item && type === 'expense' ? 'other' : 'food');
    const income = pick(item?.category, INCOME, item && type === 'income' ? 'other' : 'salary');
    const form = show({
      title: t(item ? 'form.editEntry' : 'form.addEntry'),
      saveLabel: t('common.save'),
      saveClass: 'btn-primary',
      body: html`${chips('type', t('field.type'), type, TYPES.map((id) => [id, t(`type.${id}`)]))}
        ${amountField(item?.amount)}
        <div data-for="expense" ${type === 'expense' ? '' : html`hidden`}>${categoryChips('expense', EXPENSE, expense)}</div>
        <div data-for="income" ${type === 'income' ? '' : html`hidden`}>${categoryChips('income', INCOME, income)}</div>
        ${field('date', t('field.date'), { type: 'date', value: item?.date ?? today, max: today })}
        ${noteField(item?.note ?? '')}`,
      onPick: (name, value, el) => {
        if (name !== 'type') return;
        for (const part of el.querySelectorAll('[data-for]')) part.hidden = part.dataset.for !== value;
      },
      prepare: (el, values) => {
        const errors = {};
        const amount = readAmount(el, errors);
        const date = readDate(el, 'date', errors, { today });
        if (!report(el, errors)) return null;
        return save(TABS.entry, {
          ...item,
          type: values.type,
          amount,
          category: values.type === 'expense' || values.type === 'income' ? values[values.type] : '',
          date,
          note: text(el, 'note'),
          fixedId: item?.fixedId ?? '',
        });
      },
    });
    form.elements.namedItem('amount').focus();
  } else if (kind === 'due') {
    const dueKind = pick(item?.kind, KINDS, 'lent');
    const repaid = item ? item.amount - outstanding(item, data.repayments) : 0;
    let autoDueDate = !item;
    const form = show({
      title: t(item ? 'form.editDue' : 'form.addDue'),
      saveLabel: t('common.save'),
      saveClass: 'btn-primary',
      body: html`${chips('kind', t('field.kind'), dueKind, KINDS.map((id) => [id, t(`kind.${id}`)]))}
        ${field('person', t('field.person'), { value: item?.person ?? '' })}
        ${amountField(item?.amount)}
        ${field('date', t('field.date'), { type: 'date', value: item?.date ?? today, max: today })}
        ${field('dueDate', t('field.dueDate'), { type: 'date', value: item?.dueDate ?? '', hint: t('common.optional') })}
        <div data-baki ${dueKind === 'baki' ? '' : html`hidden`}>${categoryChips('category', EXPENSE, pick(item?.category, EXPENSE, item?.category ? 'other' : 'food'))}</div>
        ${noteField(item?.note ?? '')}`,
      onPick: (name, value, el) => {
        if (name !== 'kind') return;
        el.querySelector('[data-baki]').hidden = value !== 'baki';
        if (autoDueDate) el.elements.namedItem('dueDate').value = value === 'baki' ? lastDay(thisMonth) : '';
      },
      prepare: (el, values) => {
        const errors = {};
        const person = text(el, 'person');
        if (!person) errors.person = t('form.required');
        const amount = readAmount(el, errors);
        if (!errors.amount && amount < repaid) errors.amount = t('form.belowRepaid', { amount: money(repaid) });
        const date = readDate(el, 'date', errors, { today });
        const dueDate = readDate(el, 'dueDate', errors, { min: errors.date ? '' : date, optional: true });
        if (!report(el, errors)) return null;
        return save(TABS.due, {
          ...item,
          kind: values.kind,
          person,
          amount,
          date,
          dueDate,
          category: values.kind === 'baki' ? values.category : '',
          note: text(el, 'note'),
        });
      },
    });
    form.elements.namedItem('dueDate').addEventListener('input', () => { autoDueDate = false; });
    form.elements.namedItem('person').focus();
  } else if (kind === 'repay') {
    const left = outstanding(item, data.repayments);
    const form = show({
      title: t('form.repay'),
      saveLabel: t('common.save'),
      saveClass: 'btn-primary',
      body: html`<p>${item.person} · ${t('dues.left', { amount: money(left) })}</p>
        ${amountField(left)}
        <button type="button" class="btn" data-full>${t('form.full')}</button>
        ${field('date', t('field.date'), { type: 'date', value: today, min: item.date, max: today })}
        ${noteField('')}`,
      prepare: (el) => {
        const errors = {};
        const amount = readAmount(el, errors);
        if (!errors.amount && amount > left) errors.amount = t('form.tooMuch', { amount: money(left) });
        const date = readDate(el, 'date', errors, { today, min: item.date });
        if (!report(el, errors)) return null;
        return save(TABS.repay, { dueId: item.id, amount, date, note: text(el, 'note') });
      },
    });
    const amountInput = form.elements.namedItem('amount');
    form.querySelector('[data-full]').addEventListener('click', () => { amountInput.value = left ? money(left) : ''; });
    amountInput.focus();
  } else if (kind === 'fixed') {
    // paid and left are added by monthPlan and must not be saved.
    const { paid, left, ...base } = item ?? {};
    const form = show({
      title: t(item ? 'form.editFixed' : 'form.addFixed'),
      saveLabel: t('common.save'),
      saveClass: 'btn-primary',
      body: html`${field('name', t('field.name'), { value: item?.name ?? '' })}
        ${amountField(item?.amount)}
        ${categoryChips('category', EXPENSE, pick(item?.category, EXPENSE, item ? 'other' : 'bills'))}
        ${field('fromMonth', t('field.fromMonth'), { type: 'month', value: item ? item.fromMonth : thisMonth })}
        ${field('untilMonth', t('field.untilMonth'), { type: 'month', value: item?.untilMonth ?? '', hint: t('field.untilHint') })}`,
      prepare: (el, values) => {
        const errors = {};
        const name = text(el, 'name');
        if (!name) errors.name = t('form.required');
        const amount = readAmount(el, errors);
        const fromMonth = westernDigits(text(el, 'fromMonth'));
        const untilMonth = westernDigits(text(el, 'untilMonth'));
        // An item that never had a From month may stay without one.
        if (!fromMonth) {
          if (!item || item.fromMonth) errors.fromMonth = t('form.required');
        } else if (!isMonth(fromMonth)) errors.fromMonth = t('form.badDate');
        if (untilMonth) {
          if (!isMonth(untilMonth)) errors.untilMonth = t('form.badDate');
          else if (untilMonth < fromMonth) errors.untilMonth = t('form.badMonths');
        } else if (el.elements.namedItem('untilMonth').validity?.badInput) errors.untilMonth = t('form.badDate');
        if (!report(el, errors)) return null;
        return save(TABS.fixed, { ...base, name, amount, category: values.category, fromMonth, untilMonth });
      },
    });
    form.elements.namedItem('name').focus();
  } else if (kind === 'pay-fixed') {
    const paid = data.entries
      .filter((e) => e.type === 'expense' && e.fixedId === item.id && e.date.slice(0, 7) === thisMonth)
      .reduce((total, e) => total + e.amount, 0);
    const form = show({
      title: t('form.payFixed'),
      saveLabel: t('common.save'),
      saveClass: 'btn-primary',
      body: html`<p>${item.name}</p>
        ${amountField(Math.max(0, item.amount - paid))}
        ${field('date', t('field.date'), { type: 'date', value: today, max: today })}`,
      prepare: (el) => {
        const errors = {};
        const amount = readAmount(el, errors);
        const date = readDate(el, 'date', errors, { today });
        if (!report(el, errors)) return null;
        return save(TABS.entry, {
          type: 'expense', amount, category: item.category, date, note: item.name, fixedId: item.id,
        });
      },
    });
    form.elements.namedItem('amount').focus();
  }
}

export function confirmBox(message, onYes) {
  if (busy) return;
  const form = show({
    title: message,
    body: '',
    saveLabel: t('common.delete'),
    saveClass: 'btn-danger',
    prepare: () => () => onYes(),
  });
  form.querySelector('.btn[data-close]').focus();
}

// ---------- setup ----------

export function readSetup(form, { data, today, fromSettings }) {
  let error = null;
  const fail = (name, key) => { error ??= { name, message: t(key) }; };

  // Empty or zero means 0.
  const moneyValue = (name) => {
    const value = text(form, name);
    if (!value || /^0+(\.0{1,2})?$/.test(westernDigits(value).replace(/[\s,৳]/g, ''))) return 0;
    const paisa = parseAmount(value);
    if (paisa === null) fail(name, 'form.badAmount');
    return paisa ?? 0;
  };
  const monthValue = (name) => {
    const value = westernDigits(text(form, name));
    if (value && !isMonth(value)) fail(name, 'form.badDate');
    return value;
  };

  const thisMonth = today.slice(0, 7);
  const after = (name) => (form.elements.namedItem(name)?.checked ? nextMonth(thisMonth) : thisMonth);

  const settings = {
    ...data?.settings,
    salary: moneyValue('salary'),
    goal: moneyValue('goal'),
    openingCash: moneyValue('openingCash'),
    openingSavings: moneyValue('openingSavings'),
    startDate: fromSettings ? data.settings.startDate : today,
    salaryFrom: fromSettings ? monthValue('salaryFrom') : after('salaryReceived'),
    goalFrom: fromSettings ? monthValue('goalFrom') : after('goalDone'),
  };

  const fixed = [];
  for (let i = 0; !fromSettings && i < SETUP_ROWS; i += 1) {
    const name = text(form, `fixedName${i}`);
    const value = text(form, `fixedAmount${i}`);
    if (!name && !value) continue;
    if (!name) fail(`fixedName${i}`, 'form.required');
    else if (!value) fail(`fixedAmount${i}`, 'form.required');
    else {
      const amount = parseAmount(value);
      if (amount === null) fail(`fixedAmount${i}`, 'form.badAmount');
      else fixed.push({ name, amount, category: 'bills', fromMonth: after(`fixedPaid${i}`), untilMonth: '' });
    }
  }

  return { error, settings, fixed };
}
