// Um PWA no iOS não cria alarme. A ponte é um atalho do app Atalhos:
// https://support.apple.com/guide/shortcuts/apd624386f42/ios
// A Agenda manda sempre a lista completa; o atalho guarda, apaga os alarmes antigos dela e recria
// os do dia. Rodar de novo não duplica nada, então a automação da virada do dia usa o mesmo atalho.
import { addDays, clock, keyOf, minutesOf, toDate } from './dates.js';

const MINUTE = 60000;
const DAY = 24 * 60 * MINUTE;
const SNOOZE = 15 * MINUTE; // maior soneca que o Relógio oferece
const NIGHTLY_RUN = 1; // a automação roda às 00:01

export const SHORTCUT = 'Agenda';
export const MARK = 'Agenda: '; // o atalho só apaga alarmes com esta marca no nome

const isAhead = (at, now) => at - now.getTime() >= MINUTE;

/** Momento do aviso em ms, ou null se não há horário, já foi feito ou já passou. */
export function alarmAt(item, now = new Date()) {
  if (item.min === null || item.done) return null;
  const at = toDate(item.date, item.min).getTime() - item.lead * MINUTE;
  return isAhead(at, now) ? at : null;
}

/** Se não dá mais tempo de avisar antes, avisa na hora. */
export function fitLead(item, now = new Date()) {
  return alarmAt(item, now) === null ? 0 : item.lead;
}

/** Todos os alarmes futuros, em ordem. */
export function planAlarms(items, now = new Date()) {
  return items
    .map((i) => ({ at: alarmAt(i, now), name: MARK + (i.lead ? `${i.title} às ${clock(i.min)}` : i.title) }))
    .filter((a) => a.at !== null)
    .sort((a, b) => a.at - b.at || a.name.localeCompare(b.name));
}

/**
 * Alarmes que atualizar o Relógio agora apagaria sem recriar: os que tocaram há pouco, e podem
 * estar em soneca, e o que toca dentro de 1 min. A web não sabe se há soneca, só que é possível.
 */
export function atRisk(sent, now = new Date()) {
  return sent
    .filter((a) => a.at > now.getTime() - SNOOZE && !isAhead(a.at, now))
    .map((a) => ({ time: clock(minutesOf(new Date(a.at))), title: a.name.slice(MARK.length), rang: a.at <= now.getTime() }));
}

/** O que está no Relógio ainda corresponde à lista? Alarmes que já tocaram não contam. */
export function isSynced(plan, sent, now = new Date()) {
  const ahead = sent.filter((a) => isAhead(a.at, now));
  return JSON.stringify(ahead) === JSON.stringify(plan);
}

/**
 * { "2027-01-04": [{ hora, nome }] }, por dia em que o atalho deve criar o alarme.
 * O Relógio só guarda a hora, por isso hoje entram apenas as próximas 24 h.
 */
export function payload(plan, now = new Date()) {
  const today = keyOf(now);
  const days = {};
  const add = (key, a) => {
    const d = new Date(a.at);
    (days[key] ??= []).push({ hora: `${keyOf(d)} ${clock(minutesOf(d))}`, nome: a.name });
  };
  for (const a of plan) {
    const soon = a.at - now.getTime() < DAY - MINUTE;
    if (soon) add(today, a);
    const d = new Date(a.at);
    // 00:00 e 00:01 já passaram quando a automação roda: ficam com a véspera.
    const key = minutesOf(d) <= NIGHTLY_RUN ? addDays(keyOf(d), -1) : keyOf(d);
    if (key > today) add(key, a);
  }
  return days;
}

export function shortcutUrl(plan, now = new Date()) {
  const text = encodeURIComponent(JSON.stringify(payload(plan, now)));
  return `shortcuts://run-shortcut?name=${encodeURIComponent(SHORTCUT)}&input=text&text=${text}`;
}
