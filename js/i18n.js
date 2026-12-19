// Interface en français par défaut ; traduction anglaise de l'interface (les contenus restent en anglais).
import { state } from './store.js';
import { EN } from './i18n-en.js';

export function t(fr, vars) {
  let s = state.settings.lang === 'en' ? (EN[fr] ?? fr) : fr;
  if (vars) Object.entries(vars).forEach(([k, v]) => { s = s.replaceAll(`{${k}}`, v); });
  return s;
}
export function lang() { return state.settings.lang === 'en' ? 'en' : 'fr'; }
