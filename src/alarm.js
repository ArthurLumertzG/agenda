// Um PWA no iOS não agenda alarme nem notificação local. A ponte é o app Atalhos:
// https://support.apple.com/guide/shortcuts/apd624386f42/ios
import { clock, keyOf, minutesOf, toDate } from './dates.js';

const MINUTE = 60000;

// O atalho cria um lembrete Urgente (iOS 26.4+), que toca como alarme em qualquer data.
export const SHORTCUT = 'Agenda Alarme';

/** Quando avisar. Se a antecedência já passou, avisa na hora; se tudo passou, null. */
export function alarmFor(item, now = new Date()) {
  if (item.min === null || item.done) return null;
  const due = toDate(item.date, item.min).getTime();
  const ok = (t) => t - now.getTime() >= MINUTE;
  const lead = ok(due - item.lead * MINUTE) ? item.lead : 0;
  const at = due - lead * MINUTE;
  return ok(at) ? { at, lead } : null;
}

/** Entrada do atalho: linha 1 = quando, linha 2 = título. */
export function shortcutUrl(item, alarm) {
  const at = new Date(alarm.at);
  const when = `${keyOf(at)} ${clock(minutesOf(at))}`;
  const title = alarm.lead ? `${item.title} às ${clock(item.min)}` : item.title;
  const q = (s) => encodeURIComponent(s); // URLSearchParams usaria "+" no lugar de espaço
  return `shortcuts://run-shortcut?name=${q(SHORTCUT)}&input=text&text=${q(`${when}\n${title}`)}`;
}
