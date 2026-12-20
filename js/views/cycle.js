// Mon cycle : dates des règles (avec l'heure) → estimation de l'ovulation, de la fenêtre fertile et des prochaines règles.
// Tout reste sur l'appareil (IndexedDB, clé meta 'cycle'), comme le reste du journal.
import { state, saveCycle } from '../store.js';
import { icons } from '../icons.js';
import { esc } from '../util.js';
import { t, lang } from '../i18n.js';
import { toast, confirmModal } from '../ui.js';

const DAY = 86400000;
const pad = n => String(n).padStart(2, '0');
const keyOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dateOf = k => { const [y, m, d] = k.slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const diffDays = (a, b) => Math.round((dateOf(keyOf(b)) - dateOf(keyOf(a))) / DAY);
const locale = () => (lang() === 'en' ? 'en-US' : 'fr-FR');
const fmt = (d, opts = { weekday: 'short', day: 'numeric', month: 'long' }) => d.toLocaleDateString(locale(), opts);

function data() {
  const c = state.cycle || {};
  return { periods: Array.isArray(c.periods) ? c.periods : [], cycleLen: c.cycleLen || 28, periodLen: c.periodLen || 5 };
}

// Moyennes calculées sur tes 6 derniers cycles (sinon les valeurs par défaut que tu as réglées).
export function computeCycle(c = data()) {
  const ps = [...c.periods].sort((a, b) => a.start.localeCompare(b.start));
  const lens = [];
  for (let i = 1; i < ps.length; i++) { const L = diffDays(dateOf(ps[i - 1].start), dateOf(ps[i].start)); if (L >= 18 && L <= 45) lens.push(L); }
  const recent = lens.slice(-6);
  const cycleLen = recent.length ? Math.round(recent.reduce((a, b) => a + b, 0) / recent.length) : c.cycleLen;
  const durs = ps.filter(p => p.end).map(p => diffDays(dateOf(p.start), dateOf(p.end)) + 1).filter(n => n >= 1 && n <= 12).slice(-6);
  const periodLen = durs.length ? Math.round(durs.reduce((a, b) => a + b, 0) / durs.length) : c.periodLen;
  const marks = new Map(); // clé jour → 'period' | 'predicted' | 'fertile' | 'ovulation'
  const set = (d, v) => { const k = keyOf(d); const cur = marks.get(k); if (cur === 'period' || (cur === 'ovulation' && v !== 'period')) return; marks.set(k, v); };
  ps.forEach(p => { const s = dateOf(p.start); const n = p.end ? diffDays(s, dateOf(p.end)) + 1 : periodLen; for (let i = 0; i < Math.max(1, Math.min(n, 12)); i++) set(addDays(s, i), 'period'); });
  const fertile = ov => { for (let i = -5; i <= 1; i++) set(addDays(ov, i), i === 0 ? 'ovulation' : 'fertile'); };
  // Cycles passés : l'ovulation a lieu environ 14 jours avant les règles suivantes.
  for (let i = 1; i < ps.length; i++) { const L = diffDays(dateOf(ps[i - 1].start), dateOf(ps[i].start)); if (L >= 18 && L <= 45) fertile(addDays(dateOf(ps[i].start), -14)); }
  let next = null, ovulation = null, window = null, day = null;
  if (ps.length) {
    const last = dateOf(ps[ps.length - 1].start);
    const today = dateOf(keyOf(new Date()));
    day = diffDays(last, today) + 1;
    // Prochaines règles : la première date prévue qui n'est pas déjà passée (on ajoute un cycle tant que c'est en retard de plus de 3 jours).
    let k = 1; while (diffDays(today, addDays(last, cycleLen * k)) < -3 && k < 24) k++;
    next = addDays(last, cycleLen * k);
    ovulation = addDays(next, -14);
    if (diffDays(today, ovulation) < -1) { ovulation = addDays(next, cycleLen - 14); }
    window = [addDays(ovulation, -5), addDays(ovulation, 1)];
    for (let j = 1; j <= k + 3; j++) {
      const ns = addDays(last, cycleLen * j);
      fertile(addDays(ns, -14));
      for (let i = 0; i < periodLen; i++) set(addDays(ns, i), 'predicted');
    }
  }
  return { ps, cycleLen, periodLen, lens: recent, marks, next, ovulation, window, day };
}

let view = null; // premier jour du mois affiché

export function render(el) {
  const c = data();
  const r = computeCycle(c);
  const now = new Date();
  if (!view) view = new Date(now.getFullYear(), now.getMonth(), 1);
  const today = dateOf(keyOf(now));
  const inDays = d => { const n = diffDays(today, d); return n === 0 ? t('aujourd’hui') : n === 1 ? t('demain') : n > 1 ? t('dans {n} jours', { n }) : t('il y a {n} jours', { n: -n }); };
  const late = r.next && diffDays(today, r.next) < 0;

  // Grille du mois (semaine du lundi au dimanche).
  const first = view, startPad = (first.getDay() + 6) % 7;
  const daysIn = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const wd = [...Array(7)].map((_, i) => fmt(addDays(new Date(2024, 0, 1), i), { weekday: 'narrow' }));
  let cells = '';
  for (let i = 0; i < startPad; i++) cells += '<div></div>';
  for (let d = 1; d <= daysIn; d++) {
    const day = new Date(first.getFullYear(), first.getMonth(), d), k = keyOf(day);
    const m = r.marks.get(k) || '';
    cells += `<button class="cyc-day ${m} ${k === keyOf(today) ? 'today' : ''}" data-day="${k}" aria-label="${esc(fmt(day))}">${d}</button>`;
  }

  el.innerHTML = `
    <a class="btn quiet" href="#/journal" style="padding-left:0">${icons.back} ${t('Mon journal')}</a>
    <div class="eyebrow" style="margin-top:8px">My cycle</div>
    <h1>${t('Mon cycle')}</h1>
    <p class="small muted">${t('Note le premier jour de tes règles chaque mois : l’app calcule ton ovulation, ta fenêtre fertile et tes prochaines règles. Tout reste sur ton téléphone.')}</p>

    ${r.ps.length ? `<div class="card stack cyc-summary" style="margin-top:20px">
      <div class="row between"><div><div class="eyebrow">Cycle day</div><div class="h2" style="margin:2px 0 0">${t('Jour {n} de ton cycle', { n: r.day })}</div></div><span class="tag">${t('cycle moyen : {n} j', { n: r.cycleLen })}</span></div>
      <div class="cyc-line"><span class="cyc-dot predicted"></span><div><b>${t('Prochaines règles')}</b> <span class="tiny muted">· next period</span><div class="small">${esc(fmt(r.next))} · ${inDays(r.next)}${late ? ' · ' + t('en retard') : ''}</div></div></div>
      <div class="cyc-line"><span class="cyc-dot ovulation"></span><div><b>${t('Ovulation estimée')}</b> <span class="tiny muted">· ovulation</span><div class="small">${esc(fmt(r.ovulation))} · ${inDays(r.ovulation)}</div></div></div>
      <div class="cyc-line"><span class="cyc-dot fertile"></span><div><b>${t('Fenêtre fertile')}</b> <span class="tiny muted">· fertile window</span><div class="small">${esc(fmt(r.window[0], { day: 'numeric', month: 'long' }))} – ${esc(fmt(r.window[1], { day: 'numeric', month: 'long' }))}</div></div></div>
    </div>` : ''}

    <form class="card stack" data-add style="margin-top:20px">
      <div class="h2" style="margin:0;font-size:20px">${t('Mes règles ont commencé')}</div>
      <div class="cyc-form">
        <label><span class="tiny muted">${t('Date')}</span><input type="date" name="d" value="${keyOf(now)}" max="${keyOf(now)}" required></label>
        <label><span class="tiny muted">${t('Heure')}</span><input type="time" name="h" value="${pad(now.getHours())}:${pad(now.getMinutes())}"></label>
        <label><span class="tiny muted">${t('Fin (facultatif)')}</span><input type="date" name="e"></label>
      </div>
      <div><button class="btn" type="submit">${icons.plus} ${t('Enregistrer')}</button></div>
    </form>

    <div class="card section" style="margin-top:20px">
      <div class="row between"><button class="icon-btn" data-m="-1" aria-label="${t('Mois précédent')}">${icons.prev}</button>
        <div class="h2" style="margin:0;font-size:20px;text-transform:capitalize">${esc(fmt(first, { month: 'long', year: 'numeric' }))}</div>
        <button class="icon-btn" data-m="1" aria-label="${t('Mois suivant')}">${icons.next}</button></div>
      <div class="cyc-grid" style="margin-top:12px">${wd.map(w => `<div class="tiny muted cyc-wd">${esc(w)}</div>`).join('')}${cells}</div>
      <div class="cyc-legend tiny">
        <span><i class="cyc-dot period"></i>${t('Règles')} · period</span>
        <span><i class="cyc-dot predicted"></i>${t('Règles prévues')}</span>
        <span><i class="cyc-dot fertile"></i>${t('Fenêtre fertile')}</span>
        <span><i class="cyc-dot ovulation"></i>${t('Ovulation')}</span>
      </div>
      <div class="tiny muted" style="margin-top:8px">${t('Touche un jour pour le noter comme premier jour de règles.')}</div>
    </div>

    <div class="section" style="margin-top:24px">
      <div class="h2">${t('Historique')}</div>
      ${r.ps.length ? `<div class="list" style="margin-top:8px">${[...r.ps].reverse().map((p, i, arr) => {
        const s = dateOf(p.start), prev = arr[i + 1];
        const L = prev ? diffDays(dateOf(prev.start), s) : null;
        const dur = p.end ? diffDays(s, dateOf(p.end)) + 1 : null;
        return `<div class="list-item"><span class="cyc-dot period"></span><div class="grow"><div class="title">${esc(fmt(s, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))}${p.start.length > 10 ? ' · ' + esc(p.start.slice(11, 16)) : ''}</div>
          <div class="tiny muted">${dur ? t('{n} jour(s) de règles', { n: dur }) : `<button class="btn quiet small" data-end="${esc(p.start)}" style="padding:0">${t('Ajouter la date de fin')}</button>`}${L ? ' · ' + t('cycle de {n} jours', { n: L }) : ''}</div></div>
          <button class="icon-btn" data-del="${esc(p.start)}" aria-label="${t('Supprimer')}">${icons.trash}</button></div>`;
      }).join('')}</div>` : `<div class="small muted" style="margin-top:8px">${t('Aucune date pour l’instant. Ajoute le premier jour de tes dernières règles pour commencer.')}</div>`}
    </div>

    <div class="card stack" style="margin-top:24px">
      <div class="h2" style="margin:0;font-size:18px">${t('Réglages du calcul')}</div>
      <div class="small muted">${t('Utilisés tant que tu n’as pas noté au moins 2 cycles. Ensuite, l’app prend la moyenne de tes vrais cycles.')}</div>
      <div class="cyc-form">
        <label><span class="tiny muted">${t('Durée du cycle (jours)')}</span><input type="number" min="18" max="45" name="cl" value="${c.cycleLen}"></label>
        <label><span class="tiny muted">${t('Durée des règles (jours)')}</span><input type="number" min="1" max="12" name="pl" value="${c.periodLen}"></label>
      </div>
    </div>
    <p class="tiny muted" style="margin-top:16px">${t('Ce sont des estimations (ovulation ≈ 14 jours avant les règles suivantes). Elles ne remplacent pas un avis médical et ne sont pas une méthode de contraception.')}</p>`;

  const save = patch => { saveCycle({ ...c, ...(state.cycle || {}), ...patch }); render(el); };
  const addStart = (d, h, e) => {
    const start = h ? `${d}T${h}` : d;
    const periods = data().periods.filter(p => p.start.slice(0, 10) !== d);
    periods.push(e && e >= d ? { start, end: e } : { start });
    save({ periods });
    toast(t('Enregistré'));
  };
  el.querySelector('[data-add]').addEventListener('submit', e => {
    e.preventDefault();
    const f = e.target;
    if (!f.d.value) return;
    addStart(f.d.value, f.h.value, f.e.value);
  });
  el.querySelectorAll('[data-m]').forEach(b => b.addEventListener('click', () => { view = new Date(view.getFullYear(), view.getMonth() + +b.dataset.m, 1); render(el); }));
  el.querySelectorAll('[data-day]').forEach(b => b.addEventListener('click', async () => {
    const k = b.dataset.day;
    const existing = data().periods.find(p => p.start.slice(0, 10) === k);
    if (existing) { toast(t('Déjà noté comme premier jour de règles.')); return; }
    if (dateOf(k) > today) { toast(t('Tu ne peux pas noter une date future.')); return; }
    if (await confirmModal(t('Premier jour de règles ?'), esc(fmt(dateOf(k), { weekday: 'long', day: 'numeric', month: 'long' })), t('Noter'))) addStart(k, '', '');
  }));
  el.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', async () => {
    if (!(await confirmModal(t('Supprimer cette date ?'), ''))) return;
    save({ periods: data().periods.filter(p => p.start !== b.dataset.del) });
  }));
  el.querySelectorAll('[data-end]').forEach(b => b.addEventListener('click', () => {
    const inp = document.createElement('input'); inp.type = 'date'; inp.min = b.dataset.end.slice(0, 10); inp.max = keyOf(now);
    b.replaceWith(inp); inp.focus(); inp.showPicker?.();
    inp.addEventListener('change', () => { if (!inp.value) return; save({ periods: data().periods.map(p => p.start === b.dataset.end ? { ...p, end: inp.value } : p) }); });
  }));
  const num = (name, lo, hi, key) => el.querySelector(`[name=${name}]`).addEventListener('change', e => { const v = Math.round(+e.target.value); if (v >= lo && v <= hi) save({ [key]: v }); });
  num('cl', 18, 45, 'cycleLen'); num('pl', 1, 12, 'periodLen');
}
