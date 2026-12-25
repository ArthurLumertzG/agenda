import { alarmAt, fitLead, isSynced, planAlarms, shortcutUrl } from './alarm.js';
import { cap, clock, dayTitle, dayWord, keyOf, minutesOf } from './dates.js';
import { format, parse } from './parser.js';
import { load, save } from './store.js';

const $ = (id) => document.getElementById(id);
const LEADS = { 0: 'na hora', 10: '10 min antes', 30: '30 min antes', 60: '1 h antes' };

let state = load();
let draft = { id: null, lead: 0 };

/* ---------- utilidades ---------- */

function commit() {
  try {
    save(state);
    return true;
  } catch {
    toast('Não consegui salvar. O armazenamento do iPhone pode estar cheio.');
    return false;
  }
}

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'onclick') node.addEventListener('click', v);
    else if (k === 'class') node.className = v;
    else if (v !== false && v != null) node.setAttribute(k, v);
  }
  node.append(...children); // strings viram texto, nunca HTML
  return node;
}
const icon = (id) => $(id).content.firstElementChild.cloneNode(true);

let toastTimer;
function toast(message, undo) {
  clearTimeout(toastTimer);
  $('toast-text').textContent = message;
  $('toast-undo').hidden = !undo;
  $('toast-undo').onclick = () => { undo(); $('toast').hidden = true; };
  $('toast').hidden = false;
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 7000);
}

/* ---------- alarme ---------- */

/** Manda a lista inteira ao atalho, que refaz os alarmes no Relógio. */
function sync() {
  if (!state.ready) { $('setup').showModal(); return; }
  const now = new Date();
  const plan = planAlarms(state.items, now);
  state.sent = plan;
  if (commit()) location.href = shortcutUrl(plan, now);
  render();
}

// Na primeira vez, não dá para saber daqui se funcionou: pergunta na volta.
function askConfirm() {
  if (state.confirming && !$('confirm').open) $('confirm').showModal();
}

/* ---------- formulário ---------- */

function setDraft(text, id = null, lead = 0) {
  draft = { id, lead };
  $('text').value = text;
  renderForm();
}

function renderForm() {
  const text = $('text').value;
  const writing = text.trim() !== '';
  const now = new Date();
  const p = writing ? parse(text, now) : null;
  const lead = p ? fitLead({ ...p, lead: draft.lead, done: false }, now) : 0;
  const alarm = p && alarmAt({ ...p, lead, done: false }, now);
  const old = draft.id && state.items.find((i) => i.id === draft.id);

  let summary = 'Com horário, o alarme toca';
  if (alarm) {
    const at = new Date(alarm);
    summary = `Toca ${dayWord(keyOf(at), now)} às ${clock(minutesOf(at))}`;
  } else if (p) {
    summary = p.min !== null ? 'Esse horário já passou, fica sem alarme' : `Anotado para ${dayWord(p.date, now)}, sem alarme`;
  }
  $('summary').textContent = summary;
  $('summary').classList.toggle('on', Boolean(alarm));

  $('add-alarm').hidden = !writing || p.min !== null;
  $('when').hidden = !writing || p.min === null;
  if (p && p.min !== null) {
    if (document.activeElement !== $('date')) $('date').value = p.date;
    if (document.activeElement !== $('time')) $('time').value = clock(p.min);
  }
  $('lead').hidden = !alarm;
  $('lead').textContent = `Avisar ${LEADS[lead]}`;
  $('actions').hidden = !writing;
  document.body.classList.toggle('writing', writing);
  $('remove').hidden = !old;
}

function changeWhen(change) {
  const now = new Date();
  const p = { ...parse($('text').value, now), ...change };
  $('text').value = format(p, now);
  renderForm();
}

function addTime() {
  const now = new Date();
  const p = parse($('text').value, now);
  const next = (now.getHours() + 1) * 60;
  // Próxima hora cheia; depois das 23h ou em outro dia, 09:00.
  if (p.date === keyOf(now) && next < 1440) changeWhen({ min: next });
  else if (p.date === keyOf(now)) changeWhen({ min: 540, date: keyOf(new Date(now.getTime() + 86400000)) });
  else changeWhen({ min: 540 });
}

function submit() {
  if (!$('text').value.trim()) return;
  const { title, date, min } = parse($('text').value);
  const old = state.items.find((i) => i.id === draft.id);
  const item = { id: old?.id ?? crypto.randomUUID(), title, date, min, lead: draft.lead, done: false, doneAt: null };
  item.lead = fitLead(item);
  const before = planAlarms(state.items);

  state.items = old ? state.items.map((i) => (i.id === item.id ? item : i)) : [...state.items, item];
  if (!commit()) return;
  setDraft('');
  $('text').blur();
  render();
  if (!isSynced(planAlarms(state.items), before)) sync(); // só sai do app se algum alarme mudou
}

function remove() {
  const item = state.items.find((i) => i.id === draft.id);
  if (!item) return;
  state.items = state.items.filter((i) => i !== item);
  commit();
  setDraft('');
  render();
  toast('Apagado.', () => { state.items.push(item); commit(); render(); });
}

/* ---------- lista ---------- */

function toggle(item) {
  item.done = !item.done;
  item.doneAt = item.done ? Date.now() : null;
  commit();
  render();
}

function edit(item, withTime = false) {
  setDraft(format(item), item.id, item.lead);
  if (withTime) addTime();
  window.scrollTo({ top: 0 });
}

function row(item, now, showDay = false) {
  const alarm = alarmAt(item, now) !== null;
  const day = showDay ? dayWord(item.date, now).replace(/\/\d{4}$/, '') : '';
  const text = el('span', { class: 'title' }, item.title);
  if (alarm && item.lead) text.append(el('small', {}, `aviso ${LEADS[item.lead]}`));
  const open = el('button', { class: 'open', type: 'button', onclick: () => edit(item) }, text);
  if (day) open.append(el('span', { class: 'day' }, day));
  if (item.min !== null) open.append(el('span', { class: alarm ? 'time on' : 'time' }, clock(item.min)));
  const node = el('li', { class: item.done ? 'row done' : 'row' },
    el('button', { class: 'check', type: 'button', 'aria-pressed': String(item.done), 'aria-label': `Feito: ${item.title}`, onclick: () => toggle(item) }, el('span', {}, icon('i-tick'))),
    open);
  if (!item.done && item.min === null) {
    node.append(el('button', { class: 'bell', type: 'button', 'aria-label': `Pôr alarme em ${item.title}`, onclick: () => edit(item, true) }, icon('i-bell')));
  }
  return node;
}

function render() {
  const now = new Date();
  const today = keyOf(now);
  $('today').textContent = cap(now.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }));

  const order = (a, b) => a.date.localeCompare(b.date) || (a.min ?? 1440) - (b.min ?? 1440);
  const open = state.items.filter((i) => !i.done).sort(order);
  const done = state.items.filter((i) => i.done).sort((a, b) => b.doneAt - a.doneAt);

  const section = (name, items, showDay) =>
    el('section', {}, el('h2', {}, name), el('ul', {}, ...items.map((i) => row(i, now, showDay))));
  const out = [];
  const late = open.filter((i) => i.date < today);
  if (late.length) out.push(section('Ficou para trás', late, true));
  for (const day of new Set(open.filter((i) => i.date >= today).map((i) => i.date))) {
    out.push(section(dayTitle(day, now), open.filter((i) => i.date === day)));
  }
  if (done.length) {
    const wasOpen = Boolean(document.querySelector('#list details[open]'));
    out.push(el('details', { open: wasOpen ? '' : null },
      el('summary', {}, `Feitos (${done.length})`),
      el('ul', {}, ...done.map((i) => row(i, now, true)))));
  }
  if (!out.length) out.push(el('p', { class: 'empty' }, 'Nada marcado. Escreve ali em cima.'));
  $('list').replaceChildren(...out);
  $('sync').hidden = isSynced(planAlarms(state.items, now), state.sent, now);
}

/* ---------- início ---------- */

$('form').addEventListener('submit', (e) => { e.preventDefault(); submit(); });
$('text').addEventListener('input', () => { if (!$('text').value) draft = { id: null, lead: 0 }; renderForm(); });
$('add-alarm').addEventListener('click', addTime);
$('lead').addEventListener('click', () => {
  const values = Object.keys(LEADS).map(Number);
  const p = { ...parse($('text').value), done: false };
  const fits = values.filter((v) => fitLead({ ...p, lead: v }) === v);
  draft.lead = fits[(fits.indexOf(draft.lead) + 1) % fits.length];
  renderForm();
});
$('sync').addEventListener('click', sync);
$('time').addEventListener('change', (e) => { if (e.target.value) { const [h, m] = e.target.value.split(':').map(Number); changeWhen({ min: h * 60 + m }); } });
$('date').addEventListener('change', (e) => { if (e.target.value) changeWhen({ date: e.target.value }); });
$('remove').addEventListener('click', remove);
$('help').addEventListener('click', () => $('setup').showModal());

$('copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText($('recipe').textContent);
    $('copy').textContent = 'Copiado';
  } catch {
    $('copy').textContent = 'Segura o texto para copiar';
  }
});
$('setup-later').addEventListener('click', () => $('setup').close());
$('setup-done').addEventListener('click', () => {
  $('setup').close();
  state.ready = true;
  state.confirming = true;
  sync();
});
$('confirm-yes').addEventListener('click', () => { state.confirming = false; commit(); $('confirm').close(); });
$('confirm-no').addEventListener('click', () => {
  Object.assign(state, { confirming: false, ready: false, sent: [] });
  commit();
  $('confirm').close();
  render();
  $('setup').showModal();
});
$('confirm').addEventListener('cancel', (e) => e.preventDefault());

document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  render();
  renderForm();
  askConfirm();
});
setInterval(() => { if (!document.hidden) { render(); renderForm(); } }, 60000);

$('install').hidden = navigator.standalone !== false; // false só existe no Safari do iOS, fora do app instalado
render();
renderForm();
askConfirm();
navigator.storage?.persist?.().catch(() => {});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch((e) => console.error('sw', e));
