// SVG charts. Each returns an html`` result (String(x) is the markup), so put it
// straight into another html`` template. Amounts are paisa; colours come from app.css.
//   dayBars(byDay, month)    monthReport().byDay and 'YYYY-MM'
//   categoryBars(byCategory) monthReport().byCategory
//   yearBars(months)         yearReport().months
// Tooltips are CSS only (:hover and :focus), so no script is needed.
import { html } from './html.js';
import { t, money, num, getLang, monthLabel, dateLabel } from './i18n.js';

const W = 360;
const LEFT = 44;
const RIGHT = 6;
const TOP = 26; // empty band where the tooltip text appears
const PLOT = 130;
const BASE = TOP + PLOT;
const H = BASE + 22;
const SHORT_BN = ['জানু', 'ফেব', 'মার্চ', 'এপ্রি', 'মে', 'জুন', 'জুলা', 'আগ', 'সেপ', 'অক্টো', 'নভে', 'ডিসে'];

const empty = () => html`<p class="empty">${t('report.empty')}</p>`;
const r1 = (n) => Math.round(n * 10) / 10;

function niceMax(paisa) {
  const taka = paisa / 100;
  const unit = 10 ** Math.floor(Math.log10(taka));
  return [1, 2, 4, 5, 10].find((m) => m * unit >= taka) * unit * 100;
}

function short(paisa) {
  const taka = paisa / 100;
  const bn = getLang() === 'bn';
  if (taka >= 100000) return `${num(r1(taka / 100000))}${bn ? 'লা' : 'L'}`;
  if (taka >= 1000) return `${num(r1(taka / 1000))}${bn ? 'হা' : 'k'}`;
  return num(Math.round(taka * 100) / 100);
}

// Upright bar: square at the baseline, 4px round at the data end.
function column(x, width, value, max, series) {
  if (!(value > 0)) return '';
  const height = Math.max(2, (value / max) * PLOT);
  const r = Math.min(4, height, width / 2);
  const y = r1(BASE - height);
  return html`<path class="bar-${series}" d="M${r1(x)} ${BASE}V${r1(y + r)}Q${r1(x)} ${y} ${r1(x + r)} ${y}H${r1(x + width - r)}Q${r1(x + width)} ${y} ${r1(x + width)} ${r1(y + r)}V${BASE}Z"/>`;
}

// One focusable slot: a full-height touch area, its bars and its tooltip.
function slot(x, width, label, bars) {
  const half = label.length * 3.4 + 4;
  const tipX = r1(Math.min(Math.max(x + width / 2, half), W - half));
  return html`<g class="hit" tabindex="0" role="img" aria-label="${label}"><rect class="hit-area" x="${r1(x)}" y="${TOP}" width="${r1(width)}" height="${PLOT}"/>${bars}<text class="tip" x="${tipX}" y="16" text-anchor="middle">${label}</text></g>`;
}

function frame(label, max, body) {
  const grid = [0, 0.5, 1].map((f) => {
    const y = BASE - PLOT * f;
    return html`<line class="${f ? 'grid' : 'baseline'}" x1="${LEFT}" x2="${W - RIGHT}" y1="${y}" y2="${y}"/><text class="axis" x="${LEFT - 6}" y="${y + 4}" text-anchor="end">${short(max * f)}</text>`;
  });
  return html`<svg class="plot" viewBox="0 0 ${W} ${H}" width="100%" role="group" aria-label="${label}">${grid}${body}</svg>`;
}

export function dayBars(byDay, month) {
  const top = Math.max(0, ...byDay);
  if (!top) return empty();
  const max = niceMax(top);
  const step = (W - LEFT - RIGHT) / byDay.length;
  const width = Math.min(18, step - 2);
  const body = byDay.map((value, i) => {
    const x = LEFT + i * step;
    const day = i + 1;
    const date = dateLabel(`${month}-${String(day).padStart(2, '0')}`) || num(day);
    const tick = i % 7 === 0 ? html`<text class="axis" x="${r1(x + step / 2)}" y="${BASE + 16}" text-anchor="middle">${num(day)}</text>` : '';
    const bar = value > 0 ? slot(x, step, `${date}: ${money(value)}`, column(x + (step - width) / 2, width, value, max, 'expense')) : '';
    return html`${bar}${tick}`;
  });
  return html`<figure class="chart">${frame(t('report.byDay'), max, body)}</figure>`;
}

export function categoryBars(byCategory) {
  const rows = Object.entries(byCategory).filter(([, value]) => value > 0).sort((a, b) => b[1] - a[1]);
  if (!rows.length) return empty();
  const total = rows.reduce((sum, [, value]) => sum + value, 0);
  const top = rows[0][1];
  const ROW = 40;
  const body = rows.map(([category, value], i) => {
    const y = i * ROW;
    const name = t(`cat.${category}`);
    const percent = `${num(Math.round((value / total) * 100))}%`;
    const width = Math.max(4, (value / top) * W);
    const r = Math.min(4, width / 2);
    return html`<g class="hit swap" tabindex="0" role="img" aria-label="${name}: ${money(value)}, ${percent}"><rect class="hit-area" x="0" y="${y}" width="${W}" height="${ROW}"/><text class="label" x="0" y="${y + 16}">${name}</text><text class="label value" x="${W}" y="${y + 16}" text-anchor="end">${money(value)}</text><text class="label tip" x="${W}" y="${y + 16}" text-anchor="end">${money(value)} (${percent})</text><path class="bar-expense" d="M0 ${y + 23}H${r1(width - r)}Q${r1(width)} ${y + 23} ${r1(width)} ${y + 23 + r}V${y + 33 - r}Q${r1(width)} ${y + 33} ${r1(width - r)} ${y + 33}H0Z"/></g>`;
  });
  return html`<figure class="chart"><svg class="plot" viewBox="0 0 ${W} ${rows.length * ROW}" width="100%" role="group" aria-label="${t('report.byCategory')}">${body}</svg></figure>`;
}

const swatch = (series) => html`<svg class="swatch" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><rect class="bar-${series}" width="12" height="12" rx="3"/></svg>`;

export function yearBars(months) {
  const top = Math.max(0, ...months.flatMap((m) => [m.income, m.expense]));
  if (!top) return empty();
  const max = niceMax(top);
  const step = (W - LEFT - RIGHT) / months.length;
  const width = Math.min(18, (step - 6) / 2);
  const body = months.map((m, i) => {
    const x = LEFT + i * step;
    const mid = x + step / 2;
    const name = monthLabel(m.month);
    const tick = getLang() === 'bn' ? SHORT_BN[Number(m.month.slice(5)) - 1] : name.slice(0, 3);
    const label = `${name} · ${t('report.income')} ${money(m.income)} · ${t('report.expense')} ${money(m.expense)}`;
    return html`${slot(x, step, label, html`${column(mid - width - 1, width, m.income, max, 'income')}${column(mid + 1, width, m.expense, max, 'expense')}`)}<text class="axis month" x="${r1(mid)}" y="${BASE + 16}" text-anchor="middle">${tick}</text>`;
  });
  return html`<figure class="chart"><figcaption class="legend"><span>${swatch('income')}${t('report.income')}</span><span>${swatch('expense')}${t('report.expense')}</span></figcaption>${frame(t('report.byMonth'), max, body)}</figure>`;
}
