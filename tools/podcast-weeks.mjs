const root = process.argv[2]; const nums = process.argv.slice(3).map(Number);
const out = [];
for (const n of nums) { const w = (await import(`${root}/js/content/week${n}.js`)).default; out.push({ week: w.week, theme: w.theme, discover: w.discover }); }
console.log(JSON.stringify(out));
