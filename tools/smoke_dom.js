// DOM smoke for the real assets/app.js, including lazy volume loading.
// Minimal fake DOM; <script> injection loads the real data files from disk.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const base = path.join(__dirname, '..') + path.sep;

class El {
  constructor(tag) {
    this.tagName = (tag || 'div').toUpperCase();
    this.children = []; this.attributes = {}; this.listeners = {};
    this.style = { setProperty() {} };
    this._text = ''; this._classes = new Set();
    this.value = ''; this.hidden = false; this.disabled = false; this.offsetWidth = 100;
    const self = this;
    this.classList = {
      add: function () { for (const c of arguments) self._classes.add(c); },
      remove: function () { for (const c of arguments) self._classes.delete(c); },
      contains: function (c) { return self._classes.has(c); },
      toggle: function (c, force) { const on = force === undefined ? !self._classes.has(c) : !!force; on ? self._classes.add(c) : self._classes.delete(c); return on; },
    };
  }
  get className() { return [...this._classes].join(' '); }
  set className(v) { this._classes = new Set(String(v).split(/\s+/).filter(Boolean)); }
  get textContent() { return this._text + this.children.map(c => c.textContent).join(''); }
  set textContent(v) { this._text = v == null ? '' : String(v); this.children = []; }
  set innerHTML(v) { this._text = ''; this.children = []; }
  appendChild(c) { this.children.push(c); return c; }
  setAttribute(k, v) { this.attributes[k] = String(v); }
  getAttribute(k) { return k in this.attributes ? this.attributes[k] : null; }
  addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); }
  dispatch(t, ev) { (this.listeners[t] || []).forEach(f => f(ev || { preventDefault() {} })); }
  descendants(out) { out = out || []; for (const c of this.children) { out.push(c); c.descendants(out); } return out; }
  querySelectorAll(sel) {
    const all = this.descendants();
    if (sel.startsWith('.')) { const cl = sel.slice(1); return all.filter(e => e._classes.has(cl)); }
    return all.filter(e => e.tagName === sel.toUpperCase());
  }
}

function makeHarness(storage, hash) {
  const byId = {};
  const ids = ['storage-note','page-card','page-heading','page-meta','page-summary','prev-btn','next-btn',
    'jump-input','bookmark-btn','progress-text','progress-fill','pilot-note','volume-select',
    'search-input','search-results','jump-form','font-down','font-up','theme-toggle','print-btn',
    'contents-list','contents-intro','people-list','people-filter','places-list','timeline-list',
    'family-note','family-list','gita-verses','gita-chapter','gita-progress','gita-credit','gita-lang-en','gita-lang-hi','gita-trans','gita-prev','gita-next','gita-to-vol5','view-gita','ambient-btn','gita-narrate','gita-narrate-stop','gita-voice-note'];
  for (const id of ids) { const e = new El(id.includes('btn') || id.includes('toggle') ? 'button' : 'div'); e.id = id; byId[id] = e; }
  byId['volume-select'].value = '0';
  byId['storage-note'].hidden = true;
  const views = [], tabs = [];
  for (const v of ['read','contents','people','places','timeline','family','gita']) {
    const s = new El('section'); s.id = 'view-' + v; s.className = 'view' + (v === 'read' ? ' is-visible' : ''); byId['view-' + v] = s; views.push(s);
    const b = new El('button'); b.setAttribute('data-view', v); b.className = 'tab'; tabs.push(b);
  }
  const documentElement = new El('html');
  const head = new El('head');
  const document = {
    documentElement, head,
    _listeners: {},
    getElementById: id => {
      if (byId[id]) return byId[id];
      for (const v of views) { const hit = v.descendants().find(e => e.id === id); if (hit) return hit; }
      return null;
    },
    createElement: t => new El(t),
    querySelectorAll: sel => sel === '.tab' ? tabs : sel === '.view' ? views : [],
    addEventListener(t, f) { (this._listeners[t] = this._listeners[t] || []).push(f); },
  };
  const spoken = [];
  const fakeSpeech = {
    _cancelled: 0, _paused: false,
    getVoices: () => [
      { name: 'Microsoft Neerja', lang: 'en-IN', localService: true },
      { name: 'Google \u0939\u093f\u0928\u094d\u0926\u0940', lang: 'hi-IN', localService: false },
    ],
    speak: function (u) { spoken.push(u); setTimeout(() => { if (u.onend) u.onend(); }, 0); },
    cancel: function () { fakeSpeech._cancelled++; },
    pause: function () { fakeSpeech._paused = true; },
    resume: function () { fakeSpeech._paused = false; },
    addEventListener: function () {},
  };
  function FakeUtterance(text) { this.text = text; }
  function fakeParam(v) { return { value: v, setValueAtTime(v2) { this.value = v2; }, linearRampToValueAtTime(v2) { this.value = v2; }, setTargetAtTime(v2) { this.value = v2; } }; }
  function FakeAudioContext() {
    this.currentTime = 0; this.sampleRate = 44100; this.state = 'running'; this.destination = {};
  }
  FakeAudioContext.prototype.resume = function () { return Promise.resolve(); };
  FakeAudioContext.prototype.createGain = function () { return { gain: fakeParam(1), connect() {} }; };
  FakeAudioContext.prototype.createBiquadFilter = function () { return { type: '', frequency: fakeParam(0), connect() {} }; };
  FakeAudioContext.prototype.createDelay = function () { return { delayTime: fakeParam(0), connect() {} }; };
  FakeAudioContext.prototype.createOscillator = function () { return { type: '', frequency: fakeParam(440), detune: fakeParam(0), connect() {}, start() {}, stop() {} }; };
  FakeAudioContext.prototype.createBuffer = function (ch, len) { return { getChannelData: () => new Float32Array(len) }; };
  FakeAudioContext.prototype.createBufferSource = function () { return { buffer: null, connect() {}, start() {}, stop() {} }; };
  const window = {
    localStorage: storage, document,
    location: { hash: hash || '', protocol: 'https:' },
    history: { replaceState() {} },
    console: console,
    speechSynthesis: fakeSpeech,
    SpeechSynthesisUtterance: FakeUtterance,
    AudioContext: FakeAudioContext,
  };
  const ctx = vm.createContext({ window, document, console, setTimeout, clearTimeout, setInterval, clearInterval, Promise, speechSynthesis: fakeSpeech, SpeechSynthesisUtterance: FakeUtterance, AudioContext: FakeAudioContext });
  ctx.window = window; ctx.document = document;
  // Dynamic <script> injection (lazy volume loading): execute the real file, then fire onload.
  head.appendChild = function (child) {
    this.children.push(child);
    if (child.tagName === 'SCRIPT' && child.src) {
      const code = fs.readFileSync(path.join(base, child.src), 'utf8');
      vm.runInContext(code, ctx, { filename: child.src });
      if (child.onload) child.onload();
    }
    return child;
  };
  for (const f of ['data/vol01.js', 'data/ledger.js']) {
    vm.runInContext(fs.readFileSync(path.join(base, f), 'utf8'), ctx, { filename: f });
  }
  vm.runInContext(fs.readFileSync(path.join(base, 'assets/app.js'), 'utf8'), ctx, { filename: 'assets/app.js' });
  return { byId, document, window, spoken, fakeSpeech };
}

const mem = () => { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)) }; };
const tick = () => new Promise(r => setTimeout(r, 0));
async function flush() { await tick(); await tick(); await tick(); }
const fails = [];
const chk = (c, msg) => { if (!c) fails.push(msg); };

(async function main() {
  let h = makeHarness(mem(), '');
  await flush();
  chk(h.byId['page-heading'].textContent.length > 0, 'init: no heading');
  chk(h.byId['page-summary'].textContent.length > 0, 'init: no summary');
  chk(h.byId['pilot-note'].textContent.includes('1–3723'), 'init: pilot note: ' + h.byId['pilot-note'].textContent);
  chk(h.byId['contents-list'].children.length === 276, 'init contents (vol1) = ' + h.byId['contents-list'].children.length);
  chk(h.byId['people-list'].children.length === h.window.MB_LEDGER.characters.length, 'people entries = ' + h.byId['people-list'].children.length);
  const firstHeading = h.byId['page-heading'].textContent;
  h.byId['next-btn'].dispatch('click'); await flush();
  chk(String(h.byId['jump-input'].value) === '2', 'next: jump input = ' + h.byId['jump-input'].value);
  chk(h.byId['page-heading'].textContent !== firstHeading, 'next: heading unchanged');
  // Lazy jump into Volume 10 (forces on-demand script load)
  h.byId['jump-input'].value = '3424';
  h.byId['jump-form'].dispatch('submit', { preventDefault() {} });
  await flush();
  chk(String(h.byId['volume-select'].value) === '9', 'jump 3424: volume-select = ' + h.byId['volume-select'].value);
  chk(h.byId['contents-list'].children.length === 367, 'jump 3424: contents (vol10) = ' + h.byId['contents-list'].children.length);
  chk(h.byId['pilot-note'].textContent.includes('3357–3723'), 'jump 3424: pilot note = ' + h.byId['pilot-note'].textContent);
  chk(String(h.byId['jump-input'].value) === '3424', 'jump 3424: at ' + h.byId['jump-input'].value);
  // Jump to first Vol10 page, Previous crosses back to Vol9 last page (3356) via lazy load
  h.byId['jump-input'].value = '3357';
  h.byId['jump-form'].dispatch('submit', { preventDefault() {} });
  await flush();
  h.byId['prev-btn'].dispatch('click'); await flush();
  chk(String(h.byId['jump-input'].value) === '3356', 'prev across volumes: at ' + h.byId['jump-input'].value);
  chk(String(h.byId['volume-select'].value) === '8', 'prev across volumes: vol = ' + h.byId['volume-select'].value);
  // Keyboard arrow steps forward again
  (h.document._listeners.keydown || []).forEach(f => f({ target: { tagName: 'BODY' }, key: 'ArrowRight' }));
  await flush();
  chk(String(h.byId['jump-input'].value) === '3357', 'arrow right across volumes: at ' + h.byId['jump-input'].value);
  // Lazy search across all volumes (loads the rest on demand, debounced)
  h.byId['search-input'].value = 'Svargarohana';
  h.byId['search-input'].dispatch('input');
  await new Promise(r => setTimeout(r, 400)); await flush();
  chk(h.byId['search-results'].hidden === false && h.byId['search-results'].children.length > 0, 'search: no hits loaded across volumes');
  // Bhagavad Gita view: lazy load, Devanagari rendering, EN/HI toggle, chapter switch
  h.byId['gita-trans'].checked = true;
  const gitaTab = h.document.querySelectorAll('.tab').find(t => t.getAttribute('data-view') === 'gita');
  chk(!!gitaTab, 'gita tab missing');
  if (gitaTab) gitaTab.dispatch('click');
  await flush();
  const gv = h.byId['gita-verses'];
  chk(gv.children.length === 47, 'gita ch1 verses rendered = ' + gv.children.length);
  const sa0 = gv.querySelectorAll('.gita-sa')[0];
  chk(!!sa0 && /[\u0900-\u097F]/.test(sa0.textContent), 'gita sa devanagari missing');
  chk(!!sa0 && sa0.getAttribute('lang') === 'sa', 'gita sa lang attr wrong');
  chk(h.byId['gita-chapter'].children.length === 18, 'gita chapter options = ' + h.byId['gita-chapter'].children.length);
  h.byId['gita-lang-hi'].dispatch('click'); await flush();
  const hi0 = gv.querySelectorAll('.gita-tran')[0];
  chk(!!hi0 && hi0.getAttribute('lang') === 'hi' && /[\u0900-\u097F]/.test(hi0.textContent), 'gita hindi toggle failed');
  h.byId['gita-lang-en'].dispatch('click'); await flush();
  h.byId['gita-chapter'].value = '18';
  h.byId['gita-chapter'].dispatch('change'); await flush();
  chk(gv.children.length === 78, 'gita ch18 verses = ' + gv.children.length);
  // Gita deep-link init (#gita-2-47)
  let hg = makeHarness(mem(), '#gita-2-47');
  await flush();
  chk(String(hg.byId['gita-chapter'].value) === '2', 'gita hash: chapter = ' + hg.byId['gita-chapter'].value);
  chk(hg.byId['view-gita'].classList.contains('is-visible'), 'gita hash: view not opened');
  // Ambient tanpura toggle (fake WebAudio)
  h.byId['ambient-btn'].dispatch('click'); await flush();
  chk(h.byId['ambient-btn'].getAttribute('aria-pressed') === 'true', 'ambient: not on after toggle');
  h.byId['ambient-btn'].dispatch('click'); await flush();
  chk(h.byId['ambient-btn'].getAttribute('aria-pressed') === 'false', 'ambient: not off after second toggle');
  // Gita narration: single verse listen picks the Hindi voice; chapter play chains
  const listen0 = gv.querySelectorAll('.gita-listen')[0];
  chk(!!listen0, 'gita listen button missing');
  const spokenBefore = h.spoken.length;
  if (listen0) listen0.dispatch('click');
  await flush();
  chk(h.spoken.length > spokenBefore, 'narration: single verse not spoken');
  chk(h.spoken.length > spokenBefore && /[\u0900-\u097F]/.test(h.spoken[spokenBefore].text), 'narration: spoken text not devanagari');
  chk(h.spoken.length > spokenBefore && h.spoken[spokenBefore].voice && h.spoken[spokenBefore].voice.lang.indexOf('hi') === 0, 'narration: hindi voice not picked');
  const beforeChapter = h.spoken.length;
  h.byId['gita-narrate'].dispatch('click');
  await flush();
  chk(h.byId['gita-narrate-stop'].hidden === false, 'narration: stop button not shown while playing');
  await new Promise(r => setTimeout(r, 350)); await flush();
  chk(h.spoken.length > beforeChapter + 3, 'narration: chapter chain did not advance (' + h.spoken.length + ' vs ' + beforeChapter + ')');
  h.byId['gita-narrate-stop'].dispatch('click'); await flush();
  chk(h.fakeSpeech._cancelled >= 1, 'narration: stop did not cancel speech');
  // Bookmark toggles
  h.byId['bookmark-btn'].dispatch('click'); await flush();
  chk(h.byId['bookmark-btn'].getAttribute('aria-pressed') === 'true', 'bookmark: not pressed');
  h.byId['bookmark-btn'].dispatch('click'); await flush();
  chk(h.byId['bookmark-btn'].getAttribute('aria-pressed') === 'false', 'bookmark toggle off failed');
  // Out-of-range jump shows honest note
  h.byId['jump-input'].value = '9999';
  h.byId['jump-form'].dispatch('submit', { preventDefault() {} });
  await flush();
  chk(h.byId['storage-note'].hidden === false && h.byId['storage-note'].textContent.includes('1–3723'), 'out-of-range note wrong');
  // Deep-link hash init (#p3723 -> final page of Volume 10)
  let h3 = makeHarness(mem(), '#p3723');
  await flush();
  chk(String(h3.byId['jump-input'].value) === '3723', 'hash init: at ' + h3.byId['jump-input'].value);
  chk(String(h3.byId['volume-select'].value) === '9', 'hash init: vol = ' + h3.byId['volume-select'].value);
  // Throwing storage: warning appears, reading still works
  const throwing = { getItem: () => null, setItem: () => { throw new Error('denied'); } };
  let h2 = makeHarness(throwing, '');
  await flush();
  chk(h2.byId['storage-note'].hidden === false, 'throwing storage: note not shown');
  chk(h2.byId['storage-note'].textContent.includes('would not save'), 'throwing storage: note text = ' + h2.byId['storage-note'].textContent);
  chk(h2.byId['page-summary'].textContent.length > 0, 'throwing storage: summary missing');

  if (fails.length) { console.log('DOM SMOKE FAILED'); fails.forEach(f => console.log(' -', f)); process.exit(1); }
  console.log('DOM SMOKE PASSED (init, lazy vol10 jump, cross-volume prev/arrow, lazy all-volume search, gita EN/HI + chapters + deep-link, bookmark, throwing-storage)');
})().catch(e => { console.log('DOM SMOKE FAILED', e); process.exit(1); });
