/* The Mahabharata reader logic.
   One summary at a time, page jump, full-text search over all loaded
   volumes, bookmarks and visited progress in local storage, ledger views.
   Volume data files are lazy-loaded on demand (one script per volume);
   Volume 1 and the ledger load eagerly for a fast first paint. */
(function () {
  "use strict";

  var VOL_META = [
    { key: "MB_VOL01", src: "data/vol01.js", title: "Volume 1 (Sections 1 to 15)", first: 1, last: 276 },
    { key: "MB_VOL02", src: "data/vol02.js", title: "Volume 2 (Sections 16 to 32)", first: 277, last: 551 },
    { key: "MB_VOL03", src: "data/vol03.js", title: "Volume 3 (Sections 33 to 44)", first: 552, last: 882 },
    { key: "MB_VOL04", src: "data/vol04.js", title: "Volume 4 (Sections 45 to 59)", first: 883, last: 1185 },
    { key: "MB_VOL05", src: "data/vol05.js", title: "Volume 5 (Sections 60 to 66)", first: 1186, last: 1496 },
    { key: "MB_VOL06", src: "data/vol06.js", title: "Volume 6 (Sections 67 to 72)", first: 1497, last: 1767 },
    { key: "MB_VOL07", src: "data/vol07.js", title: "Volume 7 (Sections 73 to 77)", first: 1768, last: 2253 },
    { key: "MB_VOL08", src: "data/vol08.js", title: "Volume 8 (Sections 78 to 86)", first: 2254, last: 2988 },
    { key: "MB_VOL09", src: "data/vol09.js", title: "Volume 9 (Sections 86 to 87)", first: 2989, last: 3356 },
    { key: "MB_VOL10", src: "data/vol10.js", title: "Volume 10 (Sections 87 to 95)", first: 3357, last: 3723 }
  ];
  var ledger = window.MB_LEDGER;
  var loadedVols = [];
  var loadPromises = [];
  var volIdx = 0;
  var vol = null;
  var pages = [];
  var total = 0;
  var setVolumeToken = 0;
  if (window.MB_VOL01) loadedVols[0] = window.MB_VOL01;

  function loadVolume(v) {
    if (loadedVols[v]) return Promise.resolve(loadedVols[v]);
    if (loadPromises[v]) return loadPromises[v];
    var meta = VOL_META[v];
    loadPromises[v] = new Promise(function (resolve, reject) {
      var sc = document.createElement("script");
      sc.src = meta.src;
      sc.onload = function () {
        loadedVols[v] = window[meta.key];
        if (loadedVols[v]) resolve(loadedVols[v]);
        else reject(new Error("Volume data missing: " + meta.key));
      };
      sc.onerror = function () {
        loadPromises[v] = null;
        reject(new Error("Could not load " + meta.src));
      };
      (document.head || document.documentElement).appendChild(sc);
    });
    return loadPromises[v];
  }
  function ensureAllVolumes() {
    return Promise.all(VOL_META.map(function (_m, i) { return loadVolume(i); }));
  }
  function showLoadError(err) {
    var note = document.getElementById("storage-note");
    if (note) {
      note.hidden = false;
      note.textContent = "That volume could not be loaded on this connection. Please check your connection and try again.";
    }
    if (window.console && console.warn) console.warn(err);
  }

  function volIndexForPdfPage(n) {
    for (var v = 0; v < VOL_META.length; v++) {
      if (n >= VOL_META[v].first && n <= VOL_META[v].last) return v;
    }
    return -1;
  }

  var KIND_LABELS = {
    "text": "text page",
    "image": "page image, described in words",
    "front-matter": "front matter",
    "notes": "endnotes",
    "backmatter": "back matter",
    "blank": "blank page"
  };

  /* ---------- storage (bookmarks, progress, theme, text size) ---------- */
  function storeGet(key) {
    try { return window.localStorage.getItem(key); } catch (e) { return null; }
  }
  function storeSet(key, value) {
    try { window.localStorage.setItem(key, value); return true; }
    catch (e) {
      var note = document.getElementById("storage-note");
      if (note) {
        note.hidden = false;
        note.textContent = "This browser would not save your bookmarks and progress on this device. Reading still works, but marks will not be kept after the page closes.";
      }
      return false;
    }
  }
  function storeSetList(key, set) {
    storeSet(key, JSON.stringify(Array.from(set)));
  }
  function loadSet(key) {
    try {
      var raw = storeGet(key);
      var arr = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(arr) ? arr : []);
    } catch (e) { return new Set(); }
  }

  var visited = loadSet("mbh_visited_v1");
  var bookmarks = loadSet("mbh_bookmarks_v1");
  var current = 0;

  /* ---------- helpers ---------- */
  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }
  function indexOfPdfPage(n) {
    for (var i = 0; i < total; i++) { if (pages[i].n === n) return i; }
    return -1;
  }
  function pageChips(on) {
    var wrap = el("div", "page-chips");
    (on || []).forEach(function (n) {
      var chip = el("button", "page-chip", "PDF page " + n);
      chip.type = "button";
      chip.addEventListener("click", function () { goToPageNumber(n); });
      wrap.appendChild(chip);
    });
    return wrap;
  }

  /* ---------- reading view ---------- */
  var card = document.getElementById("page-card");
  var headingEl = document.getElementById("page-heading");
  var metaEl = document.getElementById("page-meta");
  var summaryEl = document.getElementById("page-summary");
  var prevBtn = document.getElementById("prev-btn");
  var nextBtn = document.getElementById("next-btn");
  var jumpInput = document.getElementById("jump-input");
  var bookmarkBtn = document.getElementById("bookmark-btn");
  var progressText = document.getElementById("progress-text");
  var progressFill = document.getElementById("progress-fill");

  var pilotNoteEl = document.getElementById("pilot-note");
  function updatePilotNote() {
    var m = VOL_META[volIdx];
    pilotNoteEl.textContent =
      "Volumes 1–10 complete — PDF pages 1–3723 of 3723 · Viewing " + m.title +
      " (PDF pages " + m.first + "–" + m.last + "). All 3723 PDF pages are summarized.";
  }
  function showLoading(v) {
    var m = VOL_META[v];
    card.classList.add("is-loading");
    headingEl.textContent = "Loading…";
    metaEl.textContent = m.title + " · PDF pages " + m.first + "–" + m.last;
    summaryEl.textContent = "Loading this volume…";
    jumpInput.value = m.first;
  }

  function renderPage(index, dir) {
    if (!pages.length) return;
    card.classList.remove("is-loading");
    current = Math.max(0, Math.min(total - 1, index));
    var page = pages[current];
    visited.add(page.n);
    storeSetList("mbh_visited_v1", visited);
    storeSet("mbh_last_v1", String(page.n));

    headingEl.textContent = page.heading;
    metaEl.textContent = "PDF page " + page.n + " of " + total + " in this batch · " +
      vol.title + " · " + (KIND_LABELS[page.kind] || page.kind);
    summaryEl.textContent = page.summary;
    jumpInput.value = page.n;
    jumpInput.max = pages[total - 1].n;

    prevBtn.disabled = (volIdx === 0 && current === 0);
    nextBtn.disabled = (volIdx === VOL_META.length - 1 && current === total - 1);

    var marked = bookmarks.has(page.n);
    bookmarkBtn.setAttribute("aria-pressed", marked ? "true" : "false");
    bookmarkBtn.textContent = marked ? "★ Bookmarked — tap to remove" : "☆ Bookmark this page";

    var volVisited = pages.filter(function (p) { return visited.has(p.n); }).length;
    progressText.textContent = "Read " + volVisited + " of " + total + " pages in this volume" +
      (bookmarks.size ? " · " + bookmarks.size + " bookmarked" : "");
    progressFill.style.width = Math.round((volVisited / total) * 100) + "%";

    card.classList.remove("turn-next", "turn-prev");
    if (dir) {
      void card.offsetWidth;
      card.classList.add(dir > 0 ? "turn-next" : "turn-prev");
    }
    refreshContentsState();
    try { window.history.replaceState(null, "", "#p" + page.n); } catch (e) {}
  }

  function setVolume(v, pdfN) {
    var token = ++setVolumeToken;
    var sel = document.getElementById("volume-select");
    if (sel) sel.value = String(v);
    if (!loadedVols[v]) showLoading(v);
    return loadVolume(v).then(function (volObj) {
      if (token !== setVolumeToken) return;
      volIdx = v;
      vol = volObj;
      pages = vol.pages;
      total = pages.length;
      updatePilotNote();
      buildContents();
      var idx = (pdfN == null) ? 0 : indexOfPdfPage(pdfN);
      renderPage(idx === -1 ? 0 : idx, 0);
      refreshContentsState();
    }).catch(showLoadError);
  }

  function goToPageNumber(n) {
    var idx = indexOfPdfPage(n);
    if (idx === -1) {
      var v = volIndexForPdfPage(n);
      if (v !== -1) {
        showView("read");
        setVolume(v, n);
        return;
      }
      var note = document.getElementById("storage-note");
      note.hidden = false;
      note.textContent = "Volumes 1–10 hold PDF pages 1–3723. PDF page " + n +
        " arrives with its own volume batch.";
      return;
    }
    showView("read");
    renderPage(idx, idx > current ? 1 : -1);
  }

  function stepPage(dir) {
    var next = current + dir;
    if (next >= 0 && next < total) { renderPage(next, dir); return; }
    var v = volIdx + dir;
    if (v < 0 || v >= VOL_META.length) return;
    showView("read");
    var target = dir > 0 ? VOL_META[v].first : VOL_META[v].last;
    setVolume(v, target);
  }

  prevBtn.addEventListener("click", function () { stepPage(-1); });
  nextBtn.addEventListener("click", function () { stepPage(1); });
  document.getElementById("jump-form").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var n = parseInt(jumpInput.value, 10);
    if (!isNaN(n)) goToPageNumber(n);
  });
  bookmarkBtn.addEventListener("click", function () {
    if (!pages.length) return;
    var n = pages[current].n;
    if (bookmarks.has(n)) bookmarks.delete(n); else bookmarks.add(n);
    storeSetList("mbh_bookmarks_v1", bookmarks);
    renderPage(current, 0);
  });
  document.addEventListener("keydown", function (ev) {
    var tag = (ev.target && ev.target.tagName) || "";
    if (tag === "INPUT" || tag === "TEXTAREA") return;
    if (!document.getElementById("view-read").classList.contains("is-visible")) return;
    if (ev.key === "ArrowLeft") stepPage(-1);
    if (ev.key === "ArrowRight") stepPage(1);
  });

  /* ---------- search over this batch ---------- */
  var searchInput = document.getElementById("search-input");
  var searchResults = document.getElementById("search-results");
  var searchTimer = null;
  function runSearch(q) {
    searchResults.innerHTML = "";
    if (q.length < 2) { searchResults.hidden = true; return; }
    var hits = [];
    VOL_META.forEach(function (_m, vi) {
      var vv = loadedVols[vi];
      if (!vv) return;
      vv.pages.forEach(function (p) {
        if ((p.heading + " " + p.summary + " PDF page " + p.n).toLowerCase().indexOf(q) !== -1) hits.push(p);
      });
    });
    searchResults.hidden = false;
    if (!hits.length) {
      searchResults.appendChild(el("li", null, "No page matches \u201c" + searchInput.value.trim() + "\u201d."));
      return;
    }
    hits.forEach(function (p) {
      var li = el("li");
      var btn = el("button", null);
      btn.type = "button";
      btn.appendChild(el("span", "result-page", "PDF " + p.n));
      btn.appendChild(el("span", null, p.heading));
      btn.addEventListener("click", function () { goToPageNumber(p.n); });
      li.appendChild(btn);
      searchResults.appendChild(li);
    });
  }
  searchInput.addEventListener("input", function () {
    var q = searchInput.value.trim().toLowerCase();
    if (searchTimer) clearTimeout(searchTimer);
    if (q.length < 2) { searchResults.innerHTML = ""; searchResults.hidden = true; return; }
    searchTimer = setTimeout(function () {
      ensureAllVolumes().then(function () { runSearch(q); }).catch(function () { runSearch(q); });
    }, 250);
  });

  /* ---------- view tabs ---------- */
  var tabs = document.querySelectorAll(".tab");
  function showView(name) {
    tabs.forEach(function (tab) {
      var active = tab.getAttribute("data-view") === name;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-pressed", active ? "true" : "false");
    });
    document.querySelectorAll(".view").forEach(function (view) {
      view.classList.toggle("is-visible", view.id === "view-" + name);
    });
    if (name === "gita") { ensureGita(); updateVoiceNote(); } else stopNarration();
  }
  tabs.forEach(function (tab) {
    tab.addEventListener("click", function () { showView(tab.getAttribute("data-view")); });
  });

  /* ---------- contents view ---------- */
  var contentsList = document.getElementById("contents-list");
  document.getElementById("contents-intro").textContent =
    "Every PDF page in this volume, in order. Choosing a page opens its summary in the reading view.";
  function buildContents() {
    contentsList.innerHTML = "";
    pages.forEach(function (p) {
    var li = el("li");
    li.setAttribute("data-pdf-page", String(p.n));
    var btn = el("button", null);
    btn.type = "button";
    btn.appendChild(el("span", "contents-num", "PDF " + p.n));
    btn.appendChild(el("span", null, p.heading));
    btn.appendChild(el("span", "contents-kind", KIND_LABELS[p.kind] || p.kind));
    btn.addEventListener("click", function () { goToPageNumber(p.n); });
    li.appendChild(btn);
    contentsList.appendChild(li);
    });
  }
  function refreshContentsState() {
    var currentN = pages[current].n;
    contentsList.querySelectorAll("li").forEach(function (li) {
      var n = parseInt(li.getAttribute("data-pdf-page"), 10);
      li.classList.toggle("is-current", n === currentN);
      li.classList.toggle("is-bookmarked", bookmarks.has(n));
    });
  }

  /* ---------- ledger views: people, places, timeline, family ---------- */
  function ledgerEntry(title, kindLabel, note, on) {
    var box = el("div", "ledger-entry");
    var h = el("h3", "ledger-name", title);
    if (kindLabel) h.appendChild(el("span", "ledger-kind", kindLabel));
    box.appendChild(h);
    box.appendChild(el("p", "ledger-note", note));
    box.appendChild(pageChips(on));
    return box;
  }
  function renderPeople(filter) {
    var wrap = document.getElementById("people-list");
    wrap.innerHTML = "";
    var q = (filter || "").trim().toLowerCase();
    ledger.characters.forEach(function (c) {
      if (q && (c.name + " " + c.note).toLowerCase().indexOf(q) === -1) return;
      wrap.appendChild(ledgerEntry(c.name, c.kind, c.note, c.on));
    });
    if (!wrap.children.length) {
      wrap.appendChild(el("div", "ledger-entry", "No person in the ledger matches that filter."));
    }
  }
  document.getElementById("people-filter").addEventListener("input", function (ev) {
    renderPeople(ev.target.value);
  });

  var placesWrap = document.getElementById("places-list");
  ledger.places.forEach(function (p) {
    placesWrap.appendChild(ledgerEntry(p.name, null, p.note, p.on));
  });

  var timelineList = document.getElementById("timeline-list");
  ledger.timeline.forEach(function (t) {
    var li = el("li");
    li.appendChild(el("h3", "timeline-label", t.label));
    li.appendChild(el("p", "timeline-detail", t.detail));
    li.appendChild(pageChips(t.on));
    timelineList.appendChild(li);
  });

  document.getElementById("family-note").textContent = ledger.mainLineNote;
  var familyList = document.getElementById("family-list");
  ledger.mainLine.forEach(function (name) {
    familyList.appendChild(el("li", null, name));
  });

  /* ---------- display: text size, theme, print ---------- */
  var FONT_SIZES = [17, 19, 21, 23];
  var fontIdx = 1;
  var savedFont = parseInt(storeGet("mbh_fontsize_v1") || "", 10);
  if (FONT_SIZES.indexOf(savedFont) !== -1) fontIdx = FONT_SIZES.indexOf(savedFont);
  function applyFont() {
    document.documentElement.style.setProperty("--text-size", FONT_SIZES[fontIdx] + "px");
  }
  document.getElementById("font-up").addEventListener("click", function () {
    fontIdx = Math.min(FONT_SIZES.length - 1, fontIdx + 1);
    applyFont(); storeSet("mbh_fontsize_v1", String(FONT_SIZES[fontIdx]));
  });
  document.getElementById("font-down").addEventListener("click", function () {
    fontIdx = Math.max(0, fontIdx - 1);
    applyFont(); storeSet("mbh_fontsize_v1", String(FONT_SIZES[fontIdx]));
  });

  var themeBtn = document.getElementById("theme-toggle");
  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    var lamp = theme === "lamp";
    themeBtn.setAttribute("aria-pressed", lamp ? "true" : "false");
    themeBtn.textContent = lamp ? "Daylight parchment" : "Evening lamp";
  }
  themeBtn.addEventListener("click", function () {
    var next = document.documentElement.getAttribute("data-theme") === "lamp" ? "parchment" : "lamp";
    applyTheme(next);
    storeSet("mbh_theme_v1", next);
  });
  document.getElementById("print-btn").addEventListener("click", function () { window.print(); });


  /* ---------- ambient tanpura (synthesised live, no audio files) ---------- */
  var ambientCtx = null;
  var ambientMaster = null;
  var ambientPadNodes = [];
  var ambientTimer = null;
  var ambientOn = false;
  var ambientDucked = false;
  var ambientNextTime = 0;
  var ambientBeat = 0;
  var AMBIENT_PATTERN = [207.65, 138.59, 138.59, 277.18]; // Pa, Sa, Sa, Sa' (C# tonic)
  function ambientPluck(freq, when, vol) {
    var ctx = ambientCtx;
    var sr = ctx.sampleRate;
    var dur = 2.8;
    var len = Math.floor(sr * dur);
    var buf = ctx.createBuffer(1, len, sr);
    var d = buf.getChannelData(0);
    var N = Math.max(2, Math.round(sr / freq));
    var i;
    for (i = 0; i < N; i++) d[i] = Math.random() * 2 - 1;
    for (i = N; i < len; i++) d[i] = 0.996 * 0.5 * (d[i - N] + d[i - N + 1]);
    var src = ctx.createBufferSource();
    src.buffer = buf;
    var filt = ctx.createBiquadFilter();
    filt.type = "lowpass";
    filt.frequency.value = 1400;
    var g = ctx.createGain();
    g.gain.value = vol;
    src.connect(filt); filt.connect(g); g.connect(ambientMaster);
    src.start(when);
  }
  function ambientSchedule() {
    if (!ambientOn || !ambientCtx) return;
    while (ambientNextTime < ambientCtx.currentTime + 0.9) {
      ambientPluck(AMBIENT_PATTERN[ambientBeat % AMBIENT_PATTERN.length], ambientNextTime, 0.5);
      ambientBeat++;
      ambientNextTime += (ambientBeat % AMBIENT_PATTERN.length === 0) ? 1.5 : 0.88;
    }
  }
  function startAmbient() {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    if (!ambientCtx) ambientCtx = new AC();
    if (ambientCtx.resume) ambientCtx.resume();
    ambientMaster = ambientCtx.createGain();
    ambientMaster.gain.value = 0;
    ambientMaster.connect(ambientCtx.destination);
    var padFilter = ambientCtx.createBiquadFilter();
    padFilter.type = "lowpass"; padFilter.frequency.value = 380;
    padFilter.connect(ambientMaster);
    [138.59, 207.65].forEach(function (f, i) {
      var osc = ambientCtx.createOscillator();
      osc.type = "sine"; osc.frequency.value = f; osc.detune.value = i ? 3 : -2;
      var g = ambientCtx.createGain(); g.gain.value = i ? 0.008 : 0.014;
      osc.connect(g); g.connect(padFilter); osc.start();
      ambientPadNodes.push(osc);
    });
    var lfo = ambientCtx.createOscillator();
    lfo.type = "sine"; lfo.frequency.value = 0.07;
    var lfoGain = ambientCtx.createGain(); lfoGain.gain.value = 70;
    lfo.connect(lfoGain); lfoGain.connect(padFilter.frequency); lfo.start();
    ambientPadNodes.push(lfo);
    ambientMaster.gain.setValueAtTime(0, ambientCtx.currentTime);
    ambientMaster.gain.linearRampToValueAtTime(ambientDucked ? 0.14 : 0.38, ambientCtx.currentTime + 1.6);
    ambientBeat = 0;
    ambientNextTime = ambientCtx.currentTime + 0.1;
    ambientTimer = setInterval(ambientSchedule, 220);
    ambientSchedule();
    return true;
  }
  function stopAmbient() {
    if (ambientTimer) { clearInterval(ambientTimer); ambientTimer = null; }
    if (ambientCtx && ambientMaster) {
      var t = ambientCtx.currentTime;
      ambientMaster.gain.setValueAtTime(ambientMaster.gain.value, t);
      ambientMaster.gain.linearRampToValueAtTime(0, t + 0.8);
      var nodes = ambientPadNodes.slice();
      setTimeout(function () { nodes.forEach(function (o) { try { o.stop(); } catch (e) {} }); }, 900);
    }
    ambientPadNodes = [];
  }
  function setAmbientDucked(duck) {
    ambientDucked = duck;
    if (ambientOn && ambientCtx && ambientMaster) {
      ambientMaster.gain.setTargetAtTime(duck ? 0.13 : 0.38, ambientCtx.currentTime, 0.4);
    }
  }
  var ambientBtn = document.getElementById("ambient-btn");
  if (ambientBtn) {
    ambientBtn.addEventListener("click", function () {
      ambientOn = !ambientOn;
      ambientBtn.setAttribute("aria-pressed", ambientOn ? "true" : "false");
      if (ambientOn) { if (!startAmbient()) { ambientOn = false; ambientBtn.setAttribute("aria-pressed", "false"); } }
      else stopAmbient();
    });
  }

  /* ---------- Gita narration (on-device Hindi voice, free) ---------- */
  var narrState = { active: false, paused: false, mode: null, token: 0, idx: 0, el: null, keepAlive: null };
  var narrationVoice = null;
  function narrationSupported() {
    return typeof window !== "undefined" && "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;
  }
  function pickNarrationVoice() {
    if (!narrationSupported()) return null;
    var voices = window.speechSynthesis.getVoices() || [];
    var best = null, bestScore = -1;
    voices.forEach(function (v) {
      var lang = (v.lang || "").toLowerCase();
      var name = (v.name || "").toLowerCase();
      var score = 0;
      if (lang.indexOf("hi") === 0) score += 100;
      if (name.indexOf("hindi") > -1 || name.indexOf("\u0939\u093f\u0928\u094d\u0926\u0940") > -1) score += 40;
      if (name.indexOf("google") > -1) score += 10;
      if (v.localService) score += 5;
      if (lang.indexOf("en-in") === 0) score += 15;
      if (score > bestScore) { bestScore = score; best = v; }
    });
    narrationVoice = best && bestScore > 0 ? best : null;
    return narrationVoice;
  }
  function updateVoiceNote() {
    var note = document.getElementById("gita-voice-note");
    if (!note) return;
    if (!narrationSupported()) {
      note.textContent = "Narration needs a browser with speech synthesis (recent Chrome, Edge, Firefox or Safari).";
      return;
    }
    var v = pickNarrationVoice();
    note.textContent = v ? ("Narrated by your device's Hindi voice (" + v.name + ")") : "Narrated by your device's default voice — install a Hindi (hi-IN) voice for closer Sanskrit pronunciation.";
  }
  if (narrationSupported() && window.speechSynthesis.addEventListener) {
    window.speechSynthesis.addEventListener("voiceschanged", function () { narrationVoice = null; updateVoiceNote(); });
  }
  function cleanForSpeech(sa) {
    return sa.replace(/[\u0964\u0965]/g, ", ").replace(/\s+/g, " ").replace(/,\s*,/g, ",").trim();
  }
  function highlightVerse(c, n, scroll) {
    if (narrState.el) narrState.el.classList.remove("is-narrating");
    var art = document.getElementById("gita-" + c + "-" + n);
    narrState.el = art;
    if (art) {
      art.classList.add("is-narrating");
      if (scroll && art.scrollIntoView) { try { art.scrollIntoView({ block: "center" }); } catch (e) {} }
    }
    return art;
  }
  function updateNarrateButtons() {
    var playBtn = document.getElementById("gita-narrate");
    var stopBtn = document.getElementById("gita-narrate-stop");
    if (playBtn) playBtn.textContent = !narrState.active ? "Play chapter" : (narrState.paused ? "Resume" : "Pause");
    if (stopBtn) stopBtn.hidden = !narrState.active;
  }
  function stopNarration() {
    narrState.token++;
    narrState.active = false;
    narrState.paused = false;
    narrState.mode = null;
    if (narrationSupported()) { try { window.speechSynthesis.cancel(); } catch (e) {} }
    if (narrState.keepAlive) { clearInterval(narrState.keepAlive); narrState.keepAlive = null; }
    if (narrState.el) { narrState.el.classList.remove("is-narrating"); narrState.el = null; }
    setAmbientDucked(false);
    updateNarrateButtons();
  }
  function startKeepAlive() {
    if (narrState.keepAlive) clearInterval(narrState.keepAlive);
    narrState.keepAlive = setInterval(function () {
      if (narrState.active && !narrState.paused && narrationSupported()) {
        try { window.speechSynthesis.resume(); } catch (e) {}
      }
    }, 8000);
  }
  function speakVerse(ch, v, onDone) {
    var u = new window.SpeechSynthesisUtterance(cleanForSpeech(v.sa));
    var voice = pickNarrationVoice();
    if (voice) { u.voice = voice; u.lang = voice.lang; } else { u.lang = "hi-IN"; }
    u.rate = 0.92;
    u.pitch = 1;
    var token = narrState.token;
    u.onend = function () { if (token === narrState.token && onDone) onDone(); };
    u.onerror = function () { if (token === narrState.token && onDone) onDone(); };
    window.speechSynthesis.speak(u);
  }
  function advanceChapterNarration(idx) {
    var ch = gitaData.chapters[gitaChapter - 1];
    if (idx >= ch.verses.length) { stopNarration(); return; }
    narrState.idx = idx;
    highlightVerse(ch.n, ch.verses[idx].n, true);
    var token = narrState.token;
    speakVerse(ch, ch.verses[idx], function () {
      if (token === narrState.token && narrState.mode === "chapter" && narrState.active) advanceChapterNarration(idx + 1);
    });
    updateNarrateButtons();
  }
  function playSingleVerse(c, n) {
    if (!narrationSupported() || !gitaData) { updateVoiceNote(); return; }
    stopNarration();
    var ch = gitaData.chapters[c - 1];
    var v = null;
    ch.verses.forEach(function (x) { if (x.n === n) v = x; });
    if (!v) return;
    narrState.active = true; narrState.mode = "verse"; narrState.paused = false;
    setAmbientDucked(true);
    startKeepAlive();
    highlightVerse(c, n, false);
    speakVerse(ch, v, function () { stopNarration(); });
    updateNarrateButtons();
  }
  function toggleChapterNarration() {
    if (!narrationSupported() || !gitaData) { updateVoiceNote(); return; }
    updateVoiceNote();
    if (!narrState.active || narrState.mode !== "chapter") {
      stopNarration();
      narrState.active = true; narrState.mode = "chapter"; narrState.paused = false;
      setAmbientDucked(true);
      startKeepAlive();
      advanceChapterNarration(0);
      return;
    }
    if (!narrState.paused) {
      narrState.paused = true;
      try { window.speechSynthesis.pause(); } catch (e) {}
    } else {
      narrState.paused = false;
      try { window.speechSynthesis.resume(); } catch (e) {}
    }
    updateNarrateButtons();
  }
  var gitaNarrateBtn = document.getElementById("gita-narrate");
  if (gitaNarrateBtn) gitaNarrateBtn.addEventListener("click", toggleChapterNarration);
  var gitaNarrateStop = document.getElementById("gita-narrate-stop");
  if (gitaNarrateStop) gitaNarrateStop.addEventListener("click", function () { stopNarration(); });

  /* ---------- Bhagavad Gita view (lazy-loaded data/gita.js) ---------- */
  var gitaData = null;
  var gitaPromise = null;
  var gitaChapter = 1;
  var gitaLang = "en";
  var gitaPendingVerse = 0;
  var gitaVersesEl = document.getElementById("gita-verses");
  var gitaChapterSel = document.getElementById("gita-chapter");
  var gitaProgressEl = document.getElementById("gita-progress");
  var gitaCreditEl = document.getElementById("gita-credit");

  function loadGita() {
    if (gitaData) return Promise.resolve(gitaData);
    if (gitaPromise) return gitaPromise;
    gitaPromise = new Promise(function (resolve, reject) {
      var sc = document.createElement("script");
      sc.src = "data/gita.js";
      sc.onload = function () {
        gitaData = window.MB_GITA;
        if (gitaData) resolve(gitaData);
        else reject(new Error("Gita data missing"));
      };
      sc.onerror = function () { gitaPromise = null; reject(new Error("Could not load data/gita.js")); };
      (document.head || document.documentElement).appendChild(sc);
    });
    return gitaPromise;
  }
  function ensureGita() {
    return loadGita().then(function () { renderGitaChapter(); }).catch(showLoadError);
  }
  function renderGitaChapter() {
    if (!gitaData || !gitaVersesEl) return;
    stopNarration();
    var ch = gitaData.chapters[gitaChapter - 1];
    if (!gitaChapterSel.children.length) {
      gitaData.chapters.forEach(function (c) {
        var opt = document.createElement("option");
        opt.value = String(c.n);
        opt.textContent = c.n + ". " + c.title.english;
        gitaChapterSel.appendChild(opt);
      });
    }
    gitaChapterSel.value = String(gitaChapter);
    gitaProgressEl.textContent = "Chapter " + ch.n + " of 18 · " + ch.verses.length + " verses · " + ch.title.english;
    var showTrans = document.getElementById("gita-trans").checked;
    gitaVersesEl.innerHTML = "";
    ch.verses.forEach(function (v) {
      var art = document.createElement("article");
      art.className = "gita-verse";
      art.id = "gita-" + ch.n + "-" + v.n;
      var head = el("div", "gita-vhead", ch.n + "." + v.n + (v.sp ? " \u00b7 " + v.sp : ""));
      var listenBtn = el("button", "tool-btn gita-listen", "Listen");
      listenBtn.type = "button";
      listenBtn.setAttribute("aria-label", "Listen to verse " + ch.n + "." + v.n + " in Sanskrit");
      (function (verseN) {
        listenBtn.addEventListener("click", function () { playSingleVerse(ch.n, verseN); });
      })(v.n);
      head.appendChild(listenBtn);
      var sa = el("p", "gita-sa", v.sa);
      sa.setAttribute("lang", "sa");
      art.appendChild(head);
      art.appendChild(sa);
      if (showTrans) {
        var tr = el("p", "gita-tr", v.tr);
        tr.setAttribute("lang", "sa-Latn");
        art.appendChild(tr);
      }
      var tran = el("p", "gita-tran", v[gitaLang]);
      tran.setAttribute("lang", gitaLang === "hi" ? "hi" : "en");
      art.appendChild(tran);
      gitaVersesEl.appendChild(art);
    });
    var prevBtnG = document.getElementById("gita-prev");
    var nextBtnG = document.getElementById("gita-next");
    if (prevBtnG) prevBtnG.disabled = gitaChapter <= 1;
    if (nextBtnG) nextBtnG.disabled = gitaChapter >= 18;
    if (gitaCreditEl && !gitaCreditEl.textContent) {
      gitaCreditEl.textContent = "Text: " + gitaData.source;
    }
    if (gitaPendingVerse) {
      var target = document.getElementById("gita-" + gitaChapter + "-" + gitaPendingVerse);
      gitaPendingVerse = 0;
      if (target && target.scrollIntoView) { try { target.scrollIntoView({ block: "start" }); } catch (e) {} }
    }
    try { window.history.replaceState(null, "", "#gita-" + gitaChapter); } catch (e) {}
  }
  function setGitaLang(lang) {
    gitaLang = lang;
    document.getElementById("gita-lang-en").setAttribute("aria-pressed", lang === "en" ? "true" : "false");
    document.getElementById("gita-lang-hi").setAttribute("aria-pressed", lang === "hi" ? "true" : "false");
    renderGitaChapter();
  }
  if (gitaChapterSel) {
    gitaChapterSel.addEventListener("change", function () {
      gitaChapter = parseInt(gitaChapterSel.value, 10) || 1;
      renderGitaChapter();
    });
  }
  var gitaLangEn = document.getElementById("gita-lang-en");
  var gitaLangHi = document.getElementById("gita-lang-hi");
  if (gitaLangEn) gitaLangEn.addEventListener("click", function () { setGitaLang("en"); });
  if (gitaLangHi) gitaLangHi.addEventListener("click", function () { setGitaLang("hi"); });
  var gitaTransBox = document.getElementById("gita-trans");
  if (gitaTransBox) gitaTransBox.addEventListener("change", function () { renderGitaChapter(); });
  var gitaPrev = document.getElementById("gita-prev");
  var gitaNext = document.getElementById("gita-next");
  if (gitaPrev) gitaPrev.addEventListener("click", function () { if (gitaChapter > 1) { gitaChapter--; renderGitaChapter(); } });
  if (gitaNext) gitaNext.addEventListener("click", function () { if (gitaChapter < 18) { gitaChapter++; renderGitaChapter(); } });
  var gitaToVol5 = document.getElementById("gita-to-vol5");
  if (gitaToVol5) gitaToVol5.addEventListener("click", function () { goToPageNumber(1247); });

  /* ---------- init ---------- */
  var volumeSelect = document.getElementById("volume-select");
  if (volumeSelect) {
    volumeSelect.addEventListener("change", function () {
      var target = pages.length ? pages[0].n : VOL_META[parseInt(volumeSelect.value, 10) || 0].first;
      setVolume(parseInt(volumeSelect.value, 10) || 0, target);
    });
  }
  applyTheme(storeGet("mbh_theme_v1") === "lamp" ? "lamp" : "parchment");
  applyFont();
  renderPeople("");
  var last = parseInt(storeGet("mbh_last_v1") || "", 10);
  try {
    var hashMatch = /^#p(\d+)$/.exec(window.location.hash || "");
    if (hashMatch) last = parseInt(hashMatch[1], 10);
    var gitaHash = /^#gita-(\d+)(?:-(\d+))?$/.exec(window.location.hash || "");
    if (gitaHash) {
      gitaChapter = Math.max(1, Math.min(18, parseInt(gitaHash[1], 10) || 1));
      gitaPendingVerse = parseInt(gitaHash[2] || "0", 10) || 0;
    }
  } catch (e) {}
  var startVol = volIndexForPdfPage(last);
  if (startVol === -1) { startVol = 0; last = VOL_META[0].first; }
  updatePilotNote();
  setVolume(startVol, last).then(function () {
    try {
      if (/^#gita-/.test(window.location.hash || "")) showView("gita");
    } catch (e) {}
    // Warm the neighbouring volume after first paint so switching feels instant.
    setTimeout(function () {
      var nv = volIdx + 1;
      if (nv < VOL_META.length) loadVolume(nv).catch(function () {});
    }, 1500);
    // Offline support (https deployments only; harmless no-op on file://).
    try {
      if (typeof navigator !== "undefined" && navigator.serviceWorker && /^https?:$/.test(window.location.protocol)) {
        navigator.serviceWorker.register("sw.js").catch(function () {});
      }
    } catch (e) {}
  });
})();
