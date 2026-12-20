// Interface en français par défaut ; traduction anglaise de l'interface (les contenus restent en anglais).
import { state } from './store.js';
import { EN } from './i18n-en.js';
import { CONTENT_EN, CONTENT_PATTERNS } from './content/en-content.js';

function toEN(fr) {
  if (fr in EN) return EN[fr];
  if (fr in CONTENT_EN) return CONTENT_EN[fr];
  for (const [re, fn] of CONTENT_PATTERNS) if (re.test(fr)) return fr.replace(re, fn);
  return fr;
}

export function t(fr, vars) {
  let s = state.settings.lang === 'en' && typeof fr === 'string' ? toEN(fr) : fr;
  if (vars) Object.entries(vars).forEach(([k, v]) => { s = s.replaceAll(`{${k}}`, v); });
  return s;
}
export function lang() { return state.settings.lang === 'en' ? 'en' : 'fr'; }
