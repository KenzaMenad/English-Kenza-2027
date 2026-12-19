// Test de positionnement. Niveaux : 1=A1 … 6=C2. Estimation indicative, non officielle.
export const SKILLS = { vocab: 'Vocabulaire', grammar: 'Grammaire', reading: 'Compréhension écrite', building: 'Construction de phrases', listening: 'Compréhension orale' };
export const LEVELS = ['A1', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

const READ_A = "Hi Tom, I'm sorry, but I can't come to your party on Saturday. My sister is getting married that day, and I have to help my parents with everything. Can we have lunch next week instead? — Lisa";
const READ_B = "Remote work was once seen as a perk reserved for a lucky few. Today, many companies offer hybrid schedules, arguing that flexibility boosts productivity. Critics, however, point out that spontaneous conversations, often the source of new ideas, are harder to replicate online. As a result, some firms are now asking employees to return to the office at least three days a week.";

export const PLACEMENT = [
  // Vocabulaire
  { skill: 'vocab', level: 1, q: "Quel mot signifie « une pomme » ?", options: ['an apple', 'a chair', 'a road', 'a shirt'], a: 0 },
  { skill: 'vocab', level: 2, q: "I'm going to the ___ to buy some bread.", options: ['bakery', 'library', 'gas station', 'gym'], a: 0 },
  { skill: 'vocab', level: 3, q: "Can you ___ me your car this weekend? Mine is broken.", options: ['lend', 'borrow', 'rent', 'owe'], a: 0 },
  { skill: 'vocab', level: 3, q: "I don't speak Spanish very well, but I can ___.", options: ['get by', 'get over', 'get up', 'get away'], a: 0 },
  { skill: 'vocab', level: 4, q: "The meeting was ___ because the manager was sick.", options: ['called off', 'called up', 'turned down', 'put up'], a: 0 },
  { skill: 'vocab', level: 4, q: "Quel mot signifie « inévitable » ?", options: ['unavoidable', 'unbearable', 'unreliable', 'unaware'], a: 0 },
  { skill: 'vocab', level: 5, q: "His explanation was so ___ that nobody could follow it.", options: ['convoluted', 'concise', 'candid', 'compelling'], a: 0 },
  { skill: 'vocab', level: 6, q: "She has a ___ for languages: she picks them up effortlessly.", options: ['knack', 'niche', 'knot', 'nuance'], a: 0 },
  // Grammaire
  { skill: 'grammar', level: 1, q: "She ___ in Paris.", options: ['lives', 'live', 'living', 'is live'], a: 0 },
  { skill: 'grammar', level: 2, q: "I ___ to Rome last year.", options: ['went', 'go', 'have gone', 'was go'], a: 0 },
  { skill: 'grammar', level: 2, q: "There isn't ___ milk left.", options: ['any', 'some', 'many', 'a'], a: 0 },
  { skill: 'grammar', level: 3, q: "I ___ here since 2020.", options: ['have lived', 'live', 'am living', 'lived'], a: 0 },
  { skill: 'grammar', level: 3, q: "If it rains tomorrow, we ___ at home.", options: ['will stay', 'stay', 'would stay', 'stayed'], a: 0 },
  { skill: 'grammar', level: 4, q: "If I ___ more time, I would learn the piano.", options: ['had', 'have', 'would have', 'will have'], a: 0 },
  { skill: 'grammar', level: 4, q: "I'm looking forward to ___ you.", options: ['seeing', 'see', 'be seeing', 'saw'], a: 0 },
  { skill: 'grammar', level: 5, q: "Hardly ___ arrived when the phone rang.", options: ['had I', 'I had', 'I have', 'have I'], a: 0 },
  { skill: 'grammar', level: 5, q: "I'd rather you ___ tell anyone about this.", options: ["didn't", "don't", "won't", 'not'], a: 0 },
  // Compréhension écrite
  { skill: 'reading', level: 2, text: READ_A, q: "Why can't Lisa go to the party?", options: ["Her sister's wedding is that day.", 'She is sick.', 'She has to work.', "She doesn't like parties."], a: 0 },
  { skill: 'reading', level: 2, text: READ_A, q: "What does Lisa suggest?", options: ['Having lunch next week', 'Having dinner on Saturday', 'Calling Tom tonight', 'Nothing'], a: 0 },
  { skill: 'reading', level: 3, text: READ_B, q: "According to the text, why do companies offer hybrid schedules?", options: ['They believe flexibility improves productivity.', 'It is cheaper for them.', 'The law requires it.', 'Their offices are closed.'], a: 0 },
  { skill: 'reading', level: 4, text: READ_B, q: "What concern do critics raise?", options: ['Spontaneous conversations are harder online.', 'Employees work too many hours.', 'The internet is too slow.', 'Offices are too expensive.'], a: 0 },
  { skill: 'reading', level: 5, text: READ_B, q: "In the text, the word “perk” is closest in meaning to…", options: ['a benefit', 'an obligation', 'a risk', 'a salary'], a: 0 },
  // Construction de phrases
  { skill: 'building', level: 2, build: "Where do you work?", fr: "Où est-ce que tu travailles ?" },
  { skill: 'building', level: 3, build: "I have never been to New York.", fr: "Je ne suis jamais allé(e) à New York." },
  { skill: 'building', level: 4, build: "She asked me where I had been.", fr: "Elle m'a demandé où j'étais allé(e)." },
  { skill: 'building', level: 5, build: "Had I known, I would have called you.", fr: "Si j'avais su, je t'aurais appelé(e).", tiles: ['Had', 'I', 'known,', 'I', 'would', 'have', 'called', 'you'] },
  // Compréhension orale (synthèse vocale)
  { skill: 'listening', level: 1, audio: "My name is Sarah, and I'm thirty years old.", q: "How old is Sarah?", options: ['30', '13', '33', '40'], a: 0 },
  { skill: 'listening', level: 2, audio: "The train to Boston leaves at a quarter past eight from platform three.", q: "When does the train leave?", options: ['8:15', '8:45', '7:45', '3:08'], a: 0 },
  { skill: 'listening', level: 3, audio: "I'd love to come, but I've got a lot on my plate this week. Can we do it next Friday instead?", q: "What does the speaker mean?", options: ["They're too busy this week and suggest another day.", "They're very hungry.", "They never want to come.", "They're coming this Friday."], a: 0 },
  { skill: 'listening', level: 4, audio: "Honestly, the movie wasn't half bad. I went in with low expectations, and it turned out to be pretty entertaining.", q: "What did the speaker think of the movie?", options: ['It was better than expected.', 'It was terrible.', 'It was exactly as expected.', 'It was too long.'], a: 0 },
  { skill: 'listening', level: 5, audio: "Had we left ten minutes earlier, we wouldn't have missed the opening speech.", q: "What happened?", options: ['They arrived late and missed the speech.', 'They left early.', 'They gave a speech.', "They didn't go at all."], a: 0 },
];

// Estimation : on monte de niveau tant que la moitié au moins des réponses du niveau est juste.
export function estimate(answers) {
  const bySkill = {};
  PLACEMENT.forEach((q, i) => {
    const s = (bySkill[q.skill] = bySkill[q.skill] || {});
    const l = (s[q.level] = s[q.level] || { ok: 0, n: 0 });
    l.n += 1;
    if (answers[i]) l.ok += 1;
  });
  const result = {};
  Object.entries(bySkill).forEach(([skill, levels]) => {
    let est = 1;
    const sorted = Object.keys(levels).map(Number).sort((a, b) => a - b);
    for (const lv of sorted) {
      const { ok, n } = levels[lv];
      if (ok / n >= 0.5) est = Math.max(est, lv); else break;
    }
    result[skill] = est;
  });
  const vals = Object.values(result);
  const overall = Math.floor(vals.reduce((a, b) => a + b, 0) / vals.length);
  return { skills: result, overall };
}
