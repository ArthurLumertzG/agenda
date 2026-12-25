// Transforma "Dentista amanhã 15h" em { title, date, min }. Função pura, sem DOM.
import { addDays, clock, dayWord, keyOf, minutesOf, toDate } from './dates.js';

const END = '(?=[\\s,.;!?]|$)';
const DAY_INDEX = { domingo: 0, segunda: 1, terca: 2, quarta: 3, quinta: 4, sexta: 5, sabado: 6 };
const plain = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const RELATIVE = new RegExp(`(?:^|\\s)(?:daqui\\s+a|em)\\s+(\\d{1,3})\\s*(minutos?|min|horas?|h)${END}`, 'gi');
const NOON = new RegExp(`(?:^|\\s)(?:(?:ao|[àa])\\s+)?(meio|meia)[\\s-](dia|noite)${END}`, 'gi');
const TIME = new RegExp(`(?:^|\\s)([àa]s\\s+)?(\\d{1,2})(?:(\\s*(?:horas?|hs|h(\\d{2})?))|:(\\d{2}))?(?:\\s+da\\s+(manh[ãa]|tarde|noite))?${END}`, 'gi');
const DAY = new RegExp(`(?:^|\\s)(?:n[ao]\\s+)?(hoje|depois\\s+de\\s+amanh[ãa]|amanh[ãa]|segunda(?!\\s+via)|ter[çc]a|quarta|quinta|sexta|s[áa]bado|domingo)(?:-feira)?${END}`, 'gi');
const DATE = new RegExp(`(?:^|\\s)(?:n?o?\\s*dia\\s+)?(\\d{1,2})/(\\d{1,2})(?:/(\\d{4}))?${END}`, 'gi');
const MONTH_DAY = new RegExp(`(?:^|\\s)(?:no\\s+)?dia\\s+(\\d{1,2})${END}`, 'gi');

const hit = (m, value) => ({ start: m.index, end: m.index + m[0].length, ...value });
const last = (hits) => hits.reduce((a, b) => (a && a.start > b.start ? a : b), null);
const blank = (text, { start, end }) => text.slice(0, start) + ' '.repeat(end - start) + text.slice(end);

// Vale sempre a última ocorrência: ao editar, a hora canônica é escrita no fim do texto.
function findTime(text, now) {
  const hits = [];
  let rest = text;
  for (const m of text.matchAll(RELATIVE)) {
    const at = new Date(now.getTime() + m[1] * (/^m/i.test(m[2]) ? 60000 : 3600000));
    hits.push(hit(m, { min: minutesOf(at), date: keyOf(at) }));
  }
  for (const m of text.matchAll(NOON)) hits.push(hit(m, { min: /dia/i.test(m[2]) ? 720 : 0 }));
  for (const h of hits) rest = blank(rest, h);
  for (const m of rest.matchAll(TIME)) {
    if (!m[1] && !m[3] && !m[5] && !m[6]) continue; // número solto, como "2 pães"
    const minutes = +(m[4] || m[5] || 0);
    const part = m[6] ? plain(m[6]) : '';
    let h = +m[2];
    if (h < 12 && (part === 'tarde' || part === 'noite')) h += 12;
    else if (h === 12 && part === 'noite') h = 0;
    if (h < 24 && minutes < 60) hits.push(hit(m, { min: h * 60 + minutes }));
  }
  return last(hits);
}

function validKey(y, m, d) {
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d ? keyOf(date) : null;
}

function findDay(text, now) {
  const today = keyOf(now);
  const hits = [];
  for (const m of text.matchAll(DAY)) {
    const w = plain(m[1]);
    let n = { hoje: 0, amanha: 1 }[w];
    if (w.startsWith('depois')) n = 2;
    if (n === undefined) n = (DAY_INDEX[w] - now.getDay() + 7) % 7 || 7;
    hits.push(hit(m, { date: addDays(today, n) }));
  }
  for (const m of text.matchAll(DATE)) {
    const y = m[3] ? +m[3] : now.getFullYear();
    let key = validKey(y, +m[2], +m[1]);
    if (!m[3] && (!key || key < today)) key = validKey(y + 1, +m[2], +m[1]) ?? null;
    if (key) hits.push(hit(m, { date: key }));
  }
  for (const m of text.matchAll(MONTH_DAY)) {
    for (let i = 0; i < 12; i++) {
      const first = new Date(now.getFullYear(), now.getMonth() + i, 1);
      const key = validKey(first.getFullYear(), first.getMonth() + 1, +m[1]);
      if (key && key >= today) { hits.push(hit(m, { date: key })); break; }
    }
  }
  return last(hits);
}

export function parse(text, now = new Date()) {
  const time = findTime(text, now);
  let rest = time ? blank(text, time) : text;
  const day = findDay(rest, now);
  if (day) rest = blank(rest, day);

  const min = time ? time.min : null;
  const said = Boolean(time?.date || day);
  let date = time?.date ?? day?.date ?? keyOf(now);
  if (!said && min !== null && toDate(date, min) <= now) date = addDays(date, 1);
  return { title: rest.replace(/\s+/g, ' ').trim() || 'Lembrete', date, min, said };
}

/** Texto editável equivalente ao item; parse(format(x)) devolve o mesmo item. */
export function format({ title, date, min }, now = new Date()) {
  return `${title} ${dayWord(date, now)}${min === null ? '' : ` ${clock(min)}`}`;
}
