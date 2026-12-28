import { alarmAt, atRisk, fitLead, isSynced, planAlarms, shortcutUrl } from './alarm.js';
import { addDays, cap, clock, dayTitle, dayWord, daysFrom, keyOf, minutesOf, toDate } from './dates.js';
import { parse } from './parser.js';
import { load, save } from './store.js';

const $ = (id) => document.getElementById(id);
const LEADS = { 0: 'na hora', 10: '10 min antes', 30: '30 min antes', 60: '1 h antes' };

let state = load();
let draft = null; // o que está no formulário; só vira item ao salvar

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
function sync(confirmed = false) {
  if (!state.ready) { $('setup').showModal(); return; }
  const now = new Date();
  const risk = atRisk(state.sent, now);
  if (risk.length && !confirmed) { warn(risk); return; }
  const plan = planAlarms(state.items, now);
  state.sent = plan;
  if (commit()) location.href = shortcutUrl(plan, now);
  render();
}

function warn(risk) {
  const list = (items) => items.map((a) => `${a.title} (${a.time})`).join(', ');
  const rang = risk.filter((a) => a.rang);
  const soon = risk.filter((a) => !a.rang);
  const one = risk.length === 1;
  $('warn-title').textContent = one ? `O alarme das ${risk[0].time} vai ser apagado` : `${risk.length} alarmes vão ser apagados`;
  $('warn-rang').hidden = !rang.length;
  $('warn-rang').textContent = `Tocou há pouco: ${list(rang)}. Se está em soneca, a soneca é cancelada e não toca de novo.`;
  $('warn-soon').hidden = !soon.length;
  $('warn-soon').textContent = `Toca em menos de 1 minuto: ${list(soon)}. É apagado antes de tocar.`;
  $('warn').showModal();
}

// Na primeira vez, não dá para saber daqui se funcionou: pergunta na volta.
function askConfirm() {
  if (state.confirming && !$('confirm').open) $('confirm').showModal();
}

/* ---------- formulário ---------- */

function openForm(item = null, withAlarm = true) {
  const now = new Date();
  const next = (now.getHours() + 1) * 60;
  // Sugestão: próxima hora cheia; depois das 23h, amanhã às 09:00.
  const guess = next < 1440 ? { date: keyOf(now), min: next } : { date: addDays(keyOf(now), 1), min: 540 };
  draft = item
    ? { item, date: item.date, min: item.min ?? (item.date === guess.date ? guess.min : 540), alarm: item.min !== null || withAlarm, lead: item.lead, dayChosen: true }
    : { item: null, ...guess, alarm: true, lead: 0, dayChosen: false };
  draft.typed = '';
  $('text').value = item?.title ?? '';
  $('form-title').textContent = item ? 'Editar' : 'Novo';
  $('remove').hidden = !item;
  renderForm();
  $('sheet').showModal();
  if (!item) $('text').focus(); // dentro do toque, o iPhone já abre o teclado
}

const draftItem = () => ({ date: draft.date, min: draft.alarm ? draft.min : null, lead: draft.lead, done: false });

function isPast(now) {
  if (!draft.alarm || alarmAt({ ...draftItem(), lead: 0 }, now) !== null) return false;
  // Corrigir só o título de algo que já passou continua permitido.
  return !(draft.item && draft.item.date === draft.date && draft.item.min === draft.min);
}

function renderForm() {
  const now = new Date();
  const today = keyOf(now);
  const tomorrow = addDays(today, 1);
  const other = draft.date !== today && draft.date !== tomorrow;
  $('today-chip').setAttribute('aria-pressed', String(draft.date === today));
  $('tomorrow-chip').setAttribute('aria-pressed', String(draft.date === tomorrow));
  $('other-chip').classList.toggle('on', other);
  $('other-label').textContent = other
    ? `${toDate(draft.date).toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')} ${draft.date.slice(8)}/${draft.date.slice(5, 7)}`
    : 'Outro dia';
  $('date').value = draft.date;
  $('date').min = today;

  $('alarm').checked = draft.alarm;
  $('when').hidden = !draft.alarm;
  if (document.activeElement !== $('time')) $('time').value = clock(draft.min);
  const lead = fitLead(draftItem(), now);
  $('lead').textContent = `Avisar ${LEADS[lead]}`;

  const past = isPast(now);
  const at = alarmAt({ ...draftItem(), lead }, now);
  $('summary').textContent = past ? 'Esse horário já passou. Escolhe outro.'
    : at !== null ? `Toca ${dayWord(keyOf(new Date(at)), now)} às ${clock(minutesOf(new Date(at)))}`
    : 'Fica anotado, sem alarme';
  $('save').disabled = past;
}

/** Atalho para quem digita tudo: "Dentista amanhã 15h" preenche dia e hora sozinho. */
function readText() {
  const p = parse($('text').value);
  const typed = `${p.min}|${p.said ? p.date : ''}`;
  if (typed === draft.typed) return; // não desfaz o que foi escolhido à mão
  draft.typed = typed;
  if (p.min !== null) { draft.min = p.min; draft.alarm = true; }
  if (p.said) { draft.date = p.date; draft.dayChosen = true; }
  else if (p.min !== null && !draft.dayChosen) draft.date = p.date;
  renderForm();
}

function setDay(date) {
  draft.date = date;
  draft.dayChosen = true;
  renderForm();
}

function setTime(min) {
  const now = new Date();
  draft.min = min;
  if (!draft.dayChosen) draft.date = toDate(keyOf(now), min) > now ? keyOf(now) : addDays(keyOf(now), 1);
  renderForm();
}

function submit() {
  const text = $('text').value.trim();
  if (isPast(new Date())) { renderForm(); return; }
  if (!text && !draft.alarm) { $('text').focus(); return; }
  const old = draft.item;
  const title = old && text === old.title ? old.title : parse(text).title;
  const item = { id: old?.id ?? crypto.randomUUID(), title, ...draftItem(), doneAt: null };
  item.lead = fitLead(item);

  const before = planAlarms(state.items);
  state.items = old ? state.items.map((i) => (i.id === item.id ? item : i)) : [...state.items, item];
  if (!commit()) return;
  $('sheet').close();
  render();
  if (!isSynced(planAlarms(state.items), before)) sync(); // só sai do app se algum alarme mudou
}

function remove() {
  const { item } = draft;
  state.items = state.items.filter((i) => i.id !== item.id);
  commit();
  $('sheet').close();
  render();
  toast('Apagado.', () => { state.items.push(item); commit(); render(); });
}

/* ---------- tela ---------- */

function toggle(item) {
  item.done = !item.done;
  item.doneAt = item.done ? Date.now() : null;
  commit();
  render();
}

function until(ms) {
  const min = Math.ceil(ms / 60000);
  const h = Math.floor(min / 60);
  if (!h) return `em ${min} min`;
  return min % 60 ? `em ${h} h ${min % 60} min` : `em ${h} h`;
}

function renderNext(now) {
  const next = state.items
    .map((item) => ({ item, at: alarmAt(item, now) }))
    .filter((a) => a.at !== null)
    .sort((a, b) => a.at - b.at)[0];
  $('next').disabled = !next;
  $('next').onclick = next ? () => openForm(next.item) : null;
  $('next').classList.toggle('none', !next);
  if (!next) {
    $('next-label').textContent = 'Próximo alarme';
    $('next-left').textContent = '';
    $('next-time').textContent = 'Nenhum';
    $('next-title').textContent = 'Toca no + para adicionar';
    return;
  }
  const at = new Date(next.at);
  const n = daysFrom(keyOf(at), now);
  $('next-label').textContent = n === 0 ? 'Próximo alarme' : `Próximo alarme, ${dayWord(keyOf(at), now).replace(/\/\d{4}$/, '')}`;
  $('next-left').textContent = n < 2 ? until(next.at - now) : `em ${n} dias`;
  $('next-time').textContent = clock(minutesOf(at));
  $('next-title').textContent = next.item.lead ? `${next.item.title} às ${clock(next.item.min)}` : next.item.title;
}

function row(item, now, showDay = false) {
  const alarm = alarmAt(item, now) !== null;
  const day = showDay ? dayWord(item.date, now).replace(/\/\d{4}$/, '') : '';
  const text = el('span', { class: 'title' }, item.title);
  if (alarm && item.lead) text.append(el('small', {}, `aviso ${LEADS[item.lead]}`));
  const open = el('button', { class: 'open', type: 'button', onclick: () => openForm(item, false) }, text);
  if (day) open.append(el('span', { class: 'day' }, day));
  if (item.min !== null) open.append(el('span', { class: alarm ? 'time on' : 'time' }, clock(item.min)));
  const node = el('li', { class: item.done ? 'row done' : 'row' },
    el('button', { class: 'check', type: 'button', 'aria-pressed': String(item.done), 'aria-label': `Feito: ${item.title}`, onclick: () => toggle(item) }, el('span', {}, icon('i-tick'))),
    open);
  if (!item.done && item.min === null) {
    node.append(el('button', { class: 'bell', type: 'button', 'aria-label': `Pôr alarme em ${item.title}`, onclick: () => openForm(item) }, icon('i-bell')));
  }
  return node;
}

function render() {
  const now = new Date();
  const today = keyOf(now);
  $('today').textContent = cap(now.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }));
  renderNext(now);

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
  $('list').replaceChildren(...out);
  $('sync').hidden = isSynced(planAlarms(state.items, now), state.sent, now);
}

/* ---------- início ---------- */

$('add').addEventListener('click', () => openForm());
$('form').addEventListener('submit', (e) => { e.preventDefault(); submit(); });
$('cancel').addEventListener('click', () => $('sheet').close());
$('text').addEventListener('input', readText);
$('today-chip').addEventListener('click', () => setDay(keyOf(new Date())));
$('tomorrow-chip').addEventListener('click', () => setDay(addDays(keyOf(new Date()), 1)));
$('date').addEventListener('click', () => { try { $('date').showPicker(); } catch { /* o toque já abre o calendário */ } });
$('date').addEventListener('change', (e) => { if (e.target.value) setDay(e.target.value); });
$('time').addEventListener('change', (e) => {
  if (!e.target.value) return;
  const [h, m] = e.target.value.split(':').map(Number);
  setTime(h * 60 + m);
});
$('alarm').addEventListener('change', (e) => { draft.alarm = e.target.checked; renderForm(); });
$('lead').addEventListener('click', () => {
  const fits = Object.keys(LEADS).map(Number).filter((v) => fitLead({ ...draftItem(), lead: v }) === v);
  draft.lead = fits[(fits.indexOf(fitLead(draftItem())) + 1) % fits.length];
  renderForm();
});
$('remove').addEventListener('click', remove);
$('sync').addEventListener('click', () => sync());
$('warn-wait').addEventListener('click', () => $('warn').close());
$('warn-go').addEventListener('click', () => { $('warn').close(); sync(true); });
$('help').addEventListener('click', () => $('setup').showModal());

$('copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText($('recipe').textContent);
    $('copy').textContent = 'Copiado';
  } catch {
    $('recipe').hidden = false;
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
  if ($('sheet').open) renderForm();
  askConfirm();
});
setInterval(() => { if (!document.hidden) { render(); if ($('sheet').open) renderForm(); } }, 60000);

$('install').hidden = navigator.standalone !== false; // false só existe no Safari do iOS, fora do app instalado
render();
askConfirm();
navigator.storage?.persist?.().catch(() => {});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch((e) => console.error('sw', e));
