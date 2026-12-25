// Datas sempre no fuso local do aparelho. Dia = 'AAAA-MM-DD', hora = minutos desde 00:00.
const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const pad = (n) => String(n).padStart(2, '0');

export const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export const clock = (min) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
export const minutesOf = (d) => d.getHours() * 60 + d.getMinutes();
export const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function toDate(key, min = 0) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, Math.floor(min / 60), min % 60);
}

export function addDays(key, n) {
  const d = toDate(key);
  d.setDate(d.getDate() + n);
  return keyOf(d);
}

export function daysFrom(key, now) {
  // Round absorve a diferença de 1 h do horário de verão.
  return Math.round((toDate(key) - toDate(keyOf(now))) / 86400000);
}

/** Palavra que o parser sabe ler de volta: "hoje", "sexta" ou "12/01/2027". */
export function dayWord(key, now) {
  const n = daysFrom(key, now);
  if (n === 0) return 'hoje';
  if (n === 1) return 'amanhã';
  if (n > 1 && n < 7) return WEEKDAYS[toDate(key).getDay()];
  const [y, m, d] = key.split('-');
  return `${d}/${m}/${y}`;
}

export function dayTitle(key, now) {
  const n = daysFrom(key, now);
  if (n >= 0 && n < 7) return cap(dayWord(key, now));
  return cap(toDate(key).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }));
}
