import { state } from './store.js';
import { todayKey, addDays } from './srs.js';
import { t, lang } from './i18n.js';

export const DAY_NAMES_FR = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
export const DAY_NAMES_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const DAY_SHORT_FR = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
export const DAY_SHORT_EN = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
export const dayName = d => (lang() === 'en' ? DAY_NAMES_EN : DAY_NAMES_FR)[d];

export function weekStart(key = todayKey()) {
  const [y, m, d] = key.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const shift = (dt.getDay() + 6) % 7; // lundi = 0
  return addDays(key, -shift);
}

export function sessionsThisWeek() {
  const start = weekStart();
  const end = addDays(start, 6);
  return Object.values(state.progress.completed).filter(c => c.date >= start && c.date <= end).length;
}

export function doneToday() {
  const k = todayKey();
  return Object.values(state.progress.completed).some(c => c.date === k);
}

// Prochaine date de séance selon les jours choisis.
export function nextSessionDate() {
  const days = state.settings.days.length ? state.settings.days : [1, 3, 5];
  const today = new Date();
  for (let i = 0; i < 8; i++) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
    if (days.includes(d.getDay())) {
      if (i === 0 && doneToday()) continue;
      return { date: d, offset: i };
    }
  }
  return { date: today, offset: 0 };
}

export function relativeDay({ date, offset }) {
  if (offset === 0) return t("Aujourd'hui");
  if (offset === 1) return t('Demain');
  const n = dayName(date.getDay());
  return lang() === 'en' ? n : n.charAt(0).toUpperCase() + n.slice(1);
}

// Génère un fichier .ics de rappels récurrents (solution gratuite et fiable, sans serveur).
export function buildICS() {
  const map = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
  const [hh, mm] = (state.settings.reminderTime || '19:00').split(':');
  const days = state.settings.days.length ? state.settings.days : [1, 3, 5];
  const now = new Date();
  // Premier jour concerné à partir d'aujourd'hui
  let first = null;
  for (let i = 0; i < 8 && !first; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    if (days.includes(d.getDay())) first = d;
  }
  const pad = n => String(n).padStart(2, '0');
  const dt = `${first.getFullYear()}${pad(first.getMonth() + 1)}${pad(first.getDate())}T${pad(hh)}${pad(mm)}00`;
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const dur = state.settings.duration || 25;
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//English 2027//FR', 'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:english2027-${stamp}@local`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${dt}`,
    `DURATION:PT${dur}M`,
    `RRULE:FREQ=WEEKLY;BYDAY=${days.map(d => map[d]).join(',')};UNTIL=20271231T235959`,
    'SUMMARY:English 2027 · séance d’anglais',
    'DESCRIPTION:Ta séance du jour t’attend dans English 2027.',
    'BEGIN:VALARM', 'TRIGGER:-PT0M', 'ACTION:DISPLAY', 'DESCRIPTION:Séance d’anglais', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
}
