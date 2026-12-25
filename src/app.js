import { KINDS, alarmFor, shortcutUrl } from './alarm.js';
import { cap, clock, dayTitle, dayWord, keyOf, minutesOf } from './dates.js';
import { format, parse } from './parser.js';
import { load, save } from './store.js';

const $ = (id) => document.getElementById(id);
const LEADS = [[0, 'Na hora'], [10, '10 min'], [30, '30 min'], [60, '1 h']];

let state = load();
let draft = { id: null, lead: 0 };
let setup = null; // { id, kind } enquanto o passo a passo está aberto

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

/** O site não consegue apagar o alarme já criado no iPhone, então avisa onde desligar. */
function leftover(item) {
  if (!item.armed || item.armed.at <= Date.now()) return '';
  const at = new Date(item.armed.at);
  return `O alarme das ${clock(minutesOf(at))} continua no app ${KINDS[item.armed.kind].app}. Desliga por lá.`;
}

/* ---------- alarme ---------- */

function arm(id, firstTime = false) {
  const item = state.items.find((i) => i.id === id);
  const alarm = item && alarmFor(item);
  if (!alarm) { toast('Esse horário já passou.'); return; }
  if (!state.ready[alarm.kind]) { openSetup(id, alarm.kind); return; }
  item.armed = { at: alarm.at, kind: alarm.kind };
  if (firstTime) state.confirm = { id, kind: alarm.kind };
  if (commit()) location.href = shortcutUrl(item, alarm);
  render();
}

function openSetup(id, kind) {
  setup = { id, kind };
  $('setup-clock').hidden = Boolean(id) && kind !== 'clock';
  $('setup-reminder').hidden = Boolean(id) && kind !== 'reminder';
  $('setup-later').textContent = id ? 'Agora não' : 'Fechar';
  $('setup-done').hidden = !id;
  if (!$('setup').open) $('setup').showModal();
}

// Na primeira vez de cada atalho, não dá para saber daqui se ele funcionou: pergunta na volta.
function askConfirm() {
  if (!state.confirm || $('confirm').open) return;
  $('confirm-text').textContent = `Abre o app ${KINDS[state.confirm.kind].app} e confere se ele está lá.`;
  $('confirm').showModal();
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
  const alarm = p && alarmFor({ ...p, lead: draft.lead, done: false }, now);
  const old = draft.id && state.items.find((i) => i.id === draft.id);

  let summary = 'Com horário, o alarme toca';
  if (alarm) {
    const at = new Date(alarm.at);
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
  $('leads').hidden = !alarm;
  for (const b of $('leads').children) b.setAttribute('aria-pressed', String(Boolean(alarm) && +b.value === alarm.lead));
  $('actions').hidden = !writing;
  $('remove').hidden = !old;
  $('rearm').hidden = !(old?.armed && alarm && old.armed.at === alarm.at);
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
  const item = {
    id: old?.id ?? crypto.randomUUID(), title, date, min, lead: draft.lead,
    done: false, doneAt: null, armed: old?.armed ?? null,
  };
  const alarm = alarmFor(item);
  const changed = !alarm || item.armed?.at !== alarm.at;
  const warning = old && changed ? leftover(old) : '';
  if (changed) item.armed = null;

  state.items = old ? state.items.map((i) => (i.id === item.id ? item : i)) : [...state.items, item];
  if (!commit()) return;
  setDraft('');
  $('text').blur();
  render();
  if (warning) toast(warning);
  if (alarm && changed) arm(item.id);
}

function remove() {
  const item = state.items.find((i) => i.id === draft.id);
  if (!item) return;
  state.items = state.items.filter((i) => i !== item);
  commit();
  setDraft('');
  render();
  toast(`Apagado. ${leftover(item)}`.trim(), () => { state.items.push(item); commit(); render(); });
}

/* ---------- lista ---------- */

function toggle(item) {
  item.done = !item.done;
  item.doneAt = item.done ? Date.now() : null;
  commit();
  render();
  if (item.done && leftover(item)) toast(leftover(item));
}

function edit(item, withTime = false) {
  setDraft(format(item), item.id, item.lead);
  if (withTime) addTime();
  window.scrollTo({ top: 0 });
}

function row(item, now, showDay = false) {
  const alarm = alarmFor(item, now);
  const armed = alarm && item.armed?.at === alarm.at;
  const time = [showDay && dayWord(item.date, now).replace(/\/\d{4}$/, ''), item.min !== null && clock(item.min)].filter(Boolean).join(' ');
  const node = el('li', { class: item.done ? 'row done' : 'row' },
    el('button', { class: 'check', type: 'button', 'aria-pressed': String(item.done), 'aria-label': `Feito: ${item.title}`, onclick: () => toggle(item) }, el('span', {}, icon('i-tick'))),
    el('button', { class: 'open', type: 'button', onclick: () => edit(item) }, el('span', { class: 'title' }, item.title), el('span', { class: 'time' }, time)));
  if (alarm) {
    const at = clock(minutesOf(new Date(alarm.at)));
    node.append(armed
      ? el('span', { class: 'pill', 'aria-label': `Alarme às ${at}` }, icon('i-bell'), at)
      : el('button', { class: 'pill off', type: 'button', 'aria-label': `Criar o alarme das ${at}`, onclick: () => arm(item.id) }, icon('i-bell'), 'Criar'));
  } else if (!item.done && item.min === null) {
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
  const doneToday = done.filter((i) => keyOf(new Date(i.doneAt)) === today);
  const doneBefore = done.filter((i) => !doneToday.includes(i));

  const section = (name, items, showDay) =>
    el('section', {}, el('h2', {}, name), el('ul', {}, ...items.map((i) => row(i, now, showDay))));
  const out = [];
  const late = open.filter((i) => i.date < today);
  if (late.length) out.push(section('Ficou para trás', late, true));
  for (const day of new Set(open.filter((i) => i.date >= today).map((i) => i.date))) {
    out.push(section(dayTitle(day, now), open.filter((i) => i.date === day)));
  }
  if (doneToday.length) out.push(section('Feito hoje', doneToday));
  if (doneBefore.length) {
    const wasOpen = Boolean(document.querySelector('#list details[open]'));
    out.push(el('details', { open: wasOpen ? '' : null },
      el('summary', {}, `Feitos antes (${doneBefore.length})`),
      el('ul', {}, ...doneBefore.map((i) => row(i, now, true)))));
  }
  if (!out.length) out.push(el('p', { class: 'empty' }, 'Nada marcado. Escreve ali em cima.'));
  $('list').replaceChildren(...out);
}

/* ---------- início ---------- */

for (const [value, label] of LEADS) {
  $('leads').append(el('button', { type: 'button', value, 'aria-label': value ? `${label} antes` : label, onclick: () => { draft.lead = value; renderForm(); } }, label));
}
$('form').addEventListener('submit', (e) => { e.preventDefault(); submit(); });
$('text').addEventListener('input', () => { if (!$('text').value) draft = { id: null, lead: 0 }; renderForm(); });
$('add-alarm').addEventListener('click', addTime);
$('time').addEventListener('change', (e) => { if (e.target.value) { const [h, m] = e.target.value.split(':').map(Number); changeWhen({ min: h * 60 + m }); } });
$('date').addEventListener('change', (e) => { if (e.target.value) changeWhen({ date: e.target.value }); });
$('remove').addEventListener('click', remove);
$('rearm').addEventListener('click', () => { const { id } = draft; setDraft(''); arm(id); });
$('help').addEventListener('click', () => openSetup(null, 'clock'));

$('setup-later').addEventListener('click', () => $('setup').close());
$('setup-done').addEventListener('click', () => {
  $('setup').close();
  state.ready[setup.kind] = true;
  arm(setup.id, true);
});
$('confirm-yes').addEventListener('click', () => { state.confirm = null; commit(); $('confirm').close(); });
$('confirm-no').addEventListener('click', () => {
  const { id, kind } = state.confirm;
  const item = state.items.find((i) => i.id === id);
  state.confirm = null;
  state.ready[kind] = false;
  if (item) item.armed = null;
  commit();
  $('confirm').close();
  render();
  openSetup(item ? id : null, kind);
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
