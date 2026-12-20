// Collecte toutes les phrases anglaises prononcées par l'app, avec la voix voulue.
const root = process.argv[2];
const out = new Map();
const key = (g, t) => g + '|' + norm(t);
export const norm = s => String(s).replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/…/g, ' ').replace(/\[|\]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
const add = (g, t) => { if (!t || typeof t !== 'string') return; const text = t.replace(/\[|\]/g, '').replace(/…/g, ' ').replace(/\s+/g, ' ').trim(); if (!/[a-z]/i.test(text)) return; out.set(key(g, text), { g, text }); };
const sentences = p => p.match(/[^.!?]+[.!?]+["”]?\s*/g) || [p];
const { readdirSync } = await import('fs');
const nums = readdirSync(`${root}/js/content`).map(f => /^week(\d+)\.js$/.exec(f)).filter(Boolean).map(m => +m[1]).sort((a, b) => a - b);
for (const n of nums) {
  const w = (await import(`${root}/js/content/week${n}.js`)).default;
  const D2 = (await import(`${root}/js/content/dialogues2.js`)).DIALOGUES2;
  for (const d of [w.discover, D2[n]].filter(Boolean)) {
    for (const l of d.lines) add((d.speakers[l.s] || {}).gender || 'f', l.en);
    for (const v of d.vocab) { add('f', v.en); add('f', v.ex); }
  }
  const r = w.remember;
  (r.story?.en || []).forEach(p => sentences(p).forEach(s => add('f', s.trim())));
  for (const x of r.translate || []) add('f', [].concat(x.en)[0]);
  for (const x of r.reformulate || []) add('f', [].concat(x.en)[0]);
  for (const x of r.context || []) add('f', x.en.replace('___', x.answer));
  const s = w.speak;
  for (const x of s.build || []) add('f', x.en);
  for (const x of s.quick || []) add('f', [].concat(x.en)[0]);
  for (const x of [...(s.questions || []), ...(s.opinion || [])]) { add('f', x.q); add('f', x.model); }
  const sc = s.scenario;
  for (const tr of sc.turns) { add(sc.gender || 'm', tr.bot); add('f', tr.model); }
}
const { EXAMPLES } = await import(`${root}/js/content/examples.js`);
for (const e of Object.values(EXAMPLES)) if (e[1]) add('f', e[1][0]);
const { PHRASEBOOK } = await import(`${root}/js/content/phrasebook.js`);
for (const p of PHRASEBOOK) { add('f', p.en); (p.variants || []).forEach(v => add('f', v[0])); (p.convo || []).forEach(([s, l]) => add(s === 'A' ? 'm' : 'f', l)); (p.keys || []).forEach(k => add('f', k[0])); }
const PL = await import(`${root}/js/content/placement.js`);
for (const q of Object.values(PL).flat().filter(q => q && q.audio)) add(q.level % 2 ? 'f' : 'm', q.audio);
add('m', "Hi, I'm Jake. Nice to meet you!"); add('f', "Hi, I'm Emma. How's it going?");
console.log(JSON.stringify([...out.entries()]));
