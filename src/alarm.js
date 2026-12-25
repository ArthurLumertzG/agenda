// Um PWA no iOS não agenda alarme nem notificação local. A ponte é o app Atalhos:
// https://support.apple.com/guide/shortcuts/apd624386f42/ios
import { clock, keyOf, minutesOf, toDate } from './dates.js';

const MINUTE = 60000;
const DAY = 24 * 60 * MINUTE;

// "clock" cria alarme no Relógio, que só guarda hora (toca na próxima vez que ela chegar).
// "reminder" cria no app Lembretes, que guarda a data completa.
export const KINDS = {
  clock: { shortcut: 'Agenda Alarme', app: 'Relógio' },
  reminder: { shortcut: 'Agenda Lembrete', app: 'Lembretes' },
};

/** Quando avisar. Se a antecedência já passou, avisa na hora; se tudo passou, null. */
export function alarmFor(item, now = new Date()) {
  if (item.min === null || item.done) return null;
  const due = toDate(item.date, item.min).getTime();
  const ok = (t) => t - now.getTime() >= MINUTE;
  const lead = ok(due - item.lead * MINUTE) ? item.lead : 0;
  const at = due - lead * MINUTE;
  if (!ok(at)) return null;
  // Margem de 1 min: com 24 h exatas o Relógio poderia tocar já hoje.
  const kind = at - now.getTime() < DAY - MINUTE ? 'clock' : 'reminder';
  return { at, lead, kind };
}

/** Entrada do atalho: linha 1 = quando, linha 2 = título. */
export function shortcutUrl(item, alarm) {
  const at = new Date(alarm.at);
  const time = clock(minutesOf(at));
  const when = alarm.kind === 'clock' ? time : `${keyOf(at)} ${time}`;
  const title = alarm.lead ? `${item.title} às ${clock(item.min)}` : item.title;
  const q = (s) => encodeURIComponent(s); // URLSearchParams usaria "+" no lugar de espaço
  return `shortcuts://run-shortcut?name=${q(KINDS[alarm.kind].shortcut)}&input=text&text=${q(`${when}\n${title}`)}`;
}
