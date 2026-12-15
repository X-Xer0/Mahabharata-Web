// Data smoke: all volumes 1-10 present, ordered, one paragraph each,
// <=200 words, ledger references resolve, main line intact.
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
function loadAs(rel, key) {
  const w = {};
  const fn = new Function('window', fs.readFileSync(path.join(root, rel), 'utf8') + '\n;return window;');
  return fn(w)[key];
}
const RANGES = [[1,276],[277,551],[552,882],[883,1185],[1186,1496],[1497,1767],[1768,2253],[2254,2988],[2989,3356],[3357,3723]];
const vols = RANGES.map(function (r, i) { return loadAs('data/vol' + String(i + 1).padStart(2, '0') + '.js', 'MB_VOL' + String(i + 1).padStart(2, '0')); });
const ledger = loadAs('data/ledger.js', 'MB_LEDGER');
const fails = [];
function chk(c, m) { if (!c) fails.push(m); }
const all = [];
vols.forEach(function (v, vi) {
  const a = RANGES[vi][0], z = RANGES[vi][1], name = 'vol' + (vi + 1);
  chk(!!v, name + ' missing'); if (!v) return;
  chk(v.pages.length === z - a + 1, name + ' count ' + v.pages.length);
  v.pages.forEach(function (p, i) {
    chk(p.n === a + i, name + ' gap/order at ' + i + ' n=' + p.n);
    const w = (p.summary || '').split(/\s+/).filter(Boolean).length;
    chk(w <= 200 && w > 0, name + ' p' + p.n + ' words=' + w);
    chk(!/\n\s*\n/.test(p.summary || ''), name + ' p' + p.n + ' multi-paragraph');
    all.push(p.n);
  });
  console.log(name, v.pages.length, a + '-' + z);
});
chk(new Set(all).size === all.length, 'duplicate PDF pages');
chk(all.length === 3723, 'total pages ' + all.length + ' expected 3723');
for (const c of ledger.characters) for (const n of c.on) chk(n >= 1 && n <= 3723, 'character ' + c.name + ' on out ' + n);
for (const c of ledger.places) for (const n of c.on) chk(n >= 1 && n <= 3723, 'place ' + c.name + ' on out ' + n);
for (const c of ledger.timeline) for (const n of c.on) chk(n >= 1 && n <= 3723, 'timeline ' + c.label + ' on out ' + n);
const gita = loadAs('data/gita.js', 'MB_GITA');
chk(!!gita, 'gita data missing');
if (gita) {
  chk(gita.chapters.length === 18, 'gita chapters ' + gita.chapters.length);
  let gv = 0;
  const deva = /[\u0900-\u097F]/;
  for (const c of gita.chapters) for (const v of c.verses) {
    gv++;
    chk(!!v.sa && deva.test(v.sa), 'gita sa missing devanagari ' + c.n + '.' + v.n);
    chk(!!v.tr && !!v.en, 'gita tr/en empty ' + c.n + '.' + v.n);
    chk(!!v.hi && deva.test(v.hi), 'gita hi missing devanagari ' + c.n + '.' + v.n);
    chk(v.sa.indexOf('\uFFFD') === -1 && v.en.indexOf('\uFFFD') === -1, 'gita replacement char ' + c.n + '.' + v.n);
  }
  chk(gv === 700, 'gita verses ' + gv + ' expected 700');
  console.log('gita verses', gv);
}
chk(ledger.mainLine.length === 13 && ledger.mainLine[0] === 'Soma' && ledger.mainLine[12] === 'Janamejaya', 'mainLine broken');
const maxW = Math.max.apply(null, vols.map(function (v) { return Math.max.apply(null, v.pages.map(function (p) { return (p.summary || '').split(/\s+/).filter(Boolean).length; })); }));
console.log('total unique pages', all.length, 'maxWords', maxW);
console.log('ledger: characters', ledger.characters.length, 'places', ledger.places.length, 'timeline', ledger.timeline.length);
if (fails.length) { console.log('SMOKE FAILED'); fails.slice(0, 40).forEach(function (f) { console.log(' -', f); }); process.exit(1); }
console.log('SMOKE PASSED');
