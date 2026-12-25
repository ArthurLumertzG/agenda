import test from 'node:test';
import assert from 'node:assert/strict';
import { alarmAt, fitLead, isSynced, payload, planAlarms, shortcutUrl } from '../src/alarm.js';
import { format, parse } from '../src/parser.js';
import { load, save } from '../src/store.js';

const NOW = new Date(2027, 0, 4, 13, 18); // segunda, 4 jan 2027, 13:18
const cases = [
  ['Dentista amanhã 15h', 'Dentista', '2027-01-05', 900],
  ['mercado no sábado às 10:30', 'mercado', '2027-01-09', 630],
  ['remédio 9h', 'remédio', '2027-01-05', 540],
  ['banco 16h45', 'banco', '2027-01-04', 1005],
  ['café 3 da tarde', 'café', '2027-01-04', 900],
  ['jantar amanhã às 8 da noite', 'jantar', '2027-01-05', 1200],
  ['almoço meio-dia', 'almoço', '2027-01-05', 720],
  ['chá daqui a 20 minutos', 'chá', '2027-01-04', 818],
  ['ligar em 11 horas', 'ligar', '2027-01-05', 18],
  ['reunião segunda-feira 8h', 'reunião', '2027-01-11', 480],
  ['prova depois de amanhã 7h', 'prova', '2027-01-06', 420],
  ['viagem 12/02 6h', 'viagem', '2027-02-12', 360],
  ['imposto 02/01', 'imposto', '2028-01-02', null],
  ['consulta dia 3 14h', 'consulta', '2027-02-03', 840],
  ['aluguel dia 31', 'aluguel', '2027-01-31', null],
  ['comprar 2 pães', 'comprar 2 pães', '2027-01-04', null],
  ['pagar segunda via', 'pagar segunda via', '2027-01-04', null],
  ['hoje 9h café', 'café', '2027-01-04', 540],
  ['festa 31/02 20h', 'festa 31/02', '2027-01-04', 1200],
  ['15h', 'Lembrete', '2027-01-04', 900],
];
for (const [text, title, date, min] of cases) {
  test(`parse: ${text}`, () => {
    const p = parse(text, NOW);
    assert.deepEqual([p.title, p.date, p.min], [title, date, min]);
    const again = parse(format(p, NOW), NOW); // editar sem mexer não muda nada
    assert.deepEqual([again.title, again.date, again.min], [title, date, min]);
  });
}
test('editar preserva outra hora escrita no título', () => {
  const p = parse('ligar 15h ou 16h', NOW);
  assert.deepEqual(parse(format(p, NOW), NOW), { ...p, said: true });
});
test('editar item atrasado mantém a data', () => {
  assert.equal(parse(format({ title: 'x', date: '2027-01-01', min: 600 }, NOW), NOW).date, '2027-01-01');
});

const item = (o) => ({ title: 'Mercado & pão', date: '2027-01-04', min: 900, lead: 0, done: false, ...o });
const at = (d, h, m = 0) => new Date(2027, 0, d, h, m).getTime();
const times = (list = []) => list.map((a) => a.hora);
test('alarme: antecedência, passado e feito', () => {
  assert.equal(alarmAt(item({ lead: 30 }), NOW), at(4, 14, 30));
  assert.equal(fitLead(item({ min: 810, lead: 30 }), NOW), 0);
  assert.equal(fitLead(item({ lead: 30 }), NOW), 30);
  assert.equal(alarmAt(item({ min: 798 }), NOW), null);
  assert.equal(alarmAt(item({ min: null }), NOW), null);
  assert.equal(alarmAt(item({ done: true }), NOW), null);
});
test('aviso antecipado que já tocou não vira segundo alarme', () => {
  assert.equal(alarmAt(item({ lead: 30 }), new Date(2027, 0, 4, 14, 40)), null);
});
test('payload: hoje leva 24 h, e cada dia leva os seus', () => {
  const items = [item(), item({ date: '2027-01-05', min: 600 }), item({ date: '2027-01-05', min: 1080 }), item({ date: '2027-01-09', min: 600 })];
  const p = payload(planAlarms(items, NOW), NOW);
  assert.deepEqual(times(p['2027-01-04']), ['2027-01-04 15:00', '2027-01-05 10:00']);
  assert.deepEqual(times(p['2027-01-05']), ['2027-01-05 10:00', '2027-01-05 18:00']);
  assert.deepEqual(times(p['2027-01-09']), ['2027-01-09 10:00']);
});
test('payload: meia-noite fica com a véspera, sem duplicar', () => {
  const p = payload(planAlarms([item({ date: '2027-01-05', min: 0 }), item({ date: '2027-01-09', min: 0 })], NOW), NOW);
  assert.deepEqual(Object.keys(p), ['2027-01-04', '2027-01-08']);
  assert.equal(p['2027-01-04'].length, 1);
});
test('sincronia: alarme que tocou não conta, mudança conta', () => {
  const items = [item(), item({ min: 1080 })];
  const sent = planAlarms(items, NOW);
  const later = new Date(2027, 0, 4, 16, 0);
  assert.ok(isSynced(planAlarms(items, later), sent, later));
  items[1].done = true;
  assert.ok(!isSynced(planAlarms(items, later), sent, later));
});
test('URL do atalho leva JSON codificado e a marca no nome', () => {
  const url = shortcutUrl(planAlarms([item({ lead: 30 })], NOW), NOW);
  assert.ok(url.startsWith('shortcuts://run-shortcut?name=Agenda&input=text&text='));
  assert.deepEqual(JSON.parse(decodeURIComponent(url.split('&text=')[1])),
    { '2027-01-04': [{ hora: '2027-01-04 14:30', nome: 'Agenda: Mercado & pão às 15:00' }] });
});
test('store: dados das versões antigas mantêm a lista e pedem o atalho novo', () => {
  for (const extra of [{ ready: { clock: true, reminder: true }, confirm: null }, { shortcutReady: true, confirmId: null }]) {
    const state = load({ getItem: () => JSON.stringify({ items: [item({ id: 'a' })], ...extra }), setItem() {} });
    assert.equal(state.items.length, 1);
    assert.equal(state.ready, false);
    assert.deepEqual(state.sent, []);
  }
});
test('store: ida e volta, e dado corrompido é guardado', () => {
  const m = new Map();
  const s = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  const state = { ...load(s), items: [item({ id: 'a' })] };
  save(state, s);
  assert.equal(load(s).items.length, 1);
  m.set('agenda.v1', '{quebrado');
  assert.deepEqual(load(s).items, []);
  assert.equal(m.get('agenda.v1.corrompido'), '{quebrado');
});
