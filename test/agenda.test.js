import test from 'node:test';
import assert from 'node:assert/strict';
import { alarmFor, shortcutUrl } from '../src/alarm.js';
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
test('alarme: antecedência, passado e feito', () => {
  assert.equal(alarmFor(item({ lead: 30 }), NOW).at, new Date(2027, 0, 4, 14, 30).getTime());
  assert.equal(alarmFor(item({ min: 810, lead: 30 }), NOW).lead, 0);
  assert.equal(alarmFor(item({ min: 798 }), NOW), null);
  assert.equal(alarmFor(item({ min: null }), NOW), null);
  assert.equal(alarmFor(item({ done: true }), NOW), null);
});
test('alarme: funciona em qualquer data', () => {
  assert.equal(alarmFor(item({ date: '2027-12-24' }), NOW).at, new Date(2027, 11, 24, 15, 0).getTime());
});
test('store: lê dados da versão 1 e pede o atalho novo', () => {
  const v1 = { items: [item({ id: 'a' })], ready: { clock: true, reminder: true }, confirm: null };
  const state = load({ getItem: () => JSON.stringify(v1), setItem() {} });
  assert.equal(state.items.length, 1);
  assert.equal(state.shortcutReady, false);
});
test('URL do atalho codifica espaço, & e acento', () => {
  const i = item({ lead: 30 });
  const url = shortcutUrl(i, alarmFor(i, NOW));
  assert.ok(url.startsWith('shortcuts://run-shortcut?name=Agenda%20Alarme&input=text&text='));
  assert.ok(!url.includes('+'));
  assert.equal(decodeURIComponent(url.split('&text=')[1]), '2027-01-04 14:30\nMercado & pão às 15:00');
  const far = item({ date: '2027-01-09' });
  assert.equal(decodeURIComponent(shortcutUrl(far, alarmFor(far, NOW)).split('&text=')[1]), '2027-01-09 15:00\nMercado & pão');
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
