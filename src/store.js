// Tudo fica no localStorage deste aparelho. Nada sai daqui.
const KEY = 'agenda.v1';
const empty = () => ({ items: [], ready: { clock: false, reminder: false }, confirm: null });

const validItem = (i) =>
  i && typeof i.id === 'string' && typeof i.title === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(i.date) &&
  (i.min === null || (Number.isInteger(i.min) && i.min >= 0 && i.min < 1440)) &&
  Number.isInteger(i.lead) && typeof i.done === 'boolean';

export function load(storage = localStorage) {
  const raw = storage.getItem(KEY);
  if (!raw) return empty();
  try {
    const data = JSON.parse(raw);
    if (!Array.isArray(data.items)) throw new Error('formato inválido');
    return { ...empty(), ...data, items: data.items.filter(validItem) };
  } catch {
    storage.setItem(`${KEY}.corrompido`, raw); // guarda para recuperar, em vez de sobrescrever
    return empty();
  }
}

export function save(state, storage = localStorage) {
  storage.setItem(KEY, JSON.stringify(state));
}
