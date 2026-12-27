/* ============================================================================
   CANS WELT: Spielregeln, Steuerung, Oberflaeche
   ========================================================================== */
const VERSION = 3, SEED = 'cans-welt-1', SPEICHER = 'cansblockwelt.stand', EINST = 'cansblockwelt.einstellungen';
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
const App = window.CanApp || null;                                // nur in der Android-App vorhanden
const ding = (n) => n ? Items.get(n) : null;
const icon = (n) => `<svg class="ic" aria-hidden="true"><use href="#i-${n}"/></svg>`;

/* ===== Spielstand ===== */
const START_LEISTE = ['grass_block', 'dirt', 'stone', 'oak_planks', 'oak_log', 'cobblestone', 'oak_door', 'ladder', 'sand'];
const neuerStand = () => ({ coins: 0, lager: {}, kraft: { speed: 0, sprung: 0, flug: 0 }, aktiv: { speed: 0, sprung: 0, flug: 0 }, leiste: START_LEISTE.slice(), platz: 0, rekord: 0, geloest: 0, fehler: {}, gestartet: false, schaetze: 0, herz: 20, ruestung: { kopf: null, brust: null, beine: null, fuesse: null, schild: null }, bett: null, besiegt: 0, addons: {}, begleiter: null });
let S = neuerStand();
const E = { ton: true, nacht: true, lied: 0, laut: 0.6, wetter: 'sonne', monster: true, grusel: true };

const Speicher = {
  geht: true, original: new Map(), letzter: 0, offen: false, warnung: false,
  lesen(k) { if (App) { try { const v = App.lesen(k); if (v) return v; } catch (e) { /* weiter unten */ } } try { return localStorage.getItem(k); } catch (e) { this.geht = false; return null; } },
  schreiben(k, v) { let ok = false; if (App) { try { ok = App.schreiben(k, v); } catch (e) { /* weiter unten */ } } try { localStorage.setItem(k, v); ok = true; } catch (e) { /* voll oder gesperrt */ } this.geht = ok; return ok; },
  // Kopie der frischen Insel: gespeichert wird nur, was sich davon unterscheidet
  merkeOriginal() { this.original.clear(); for (const c of world.chunks.values()) this.original.set(c.key, [c.blocks.slice(), c.meta.slice()]); },
  packen(c) {
    const [ob, om] = this.original.get(c.key), a = [];
    for (let i = 0; i < c.blocks.length; i++) if (c.blocks[i] !== ob[i] || c.meta[i] !== om[i]) a.push(i & 255, i >> 8, c.blocks[i], c.meta[i]);
    let s = ''; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode.apply(null, a.slice(i, i + 8192));
    return a.length ? btoa(s) : '';
  },
  auspacken(c, txt, ids) {
    const s = atob(txt);
    for (let i = 0; i + 3 < s.length; i += 4) { const k = s.charCodeAt(i) | (s.charCodeAt(i + 1) << 8), id = ids[s.charCodeAt(i + 2)]; if (id === undefined || k >= c.blocks.length) continue; c.blocks[k] = id; c.meta[k] = s.charCodeAt(i + 3); }
    c.recomputeHeights();
  },
  welt: {},
  stand() {
    for (const c of world.chunks.values()) if (c.modified) { const p = this.packen(c); if (p) this.welt[c.cx + ',' + c.cz] = p; else delete this.welt[c.cx + ',' + c.cz]; c.modified = false; }
    const p = player, r = (v) => Math.round(v * 100) / 100;
    return { spiel: 'cans-block-welt', v: VERSION, seed: SEED, ids: Blocks.byId.map(b => b.name), welt: this.welt, spieler: [r(p.x), r(p.y), r(p.z), r(p.yaw), r(p.pitch)], zeit: Math.round(Sky.time), tiere: Mobs.sichern(), s: S };
  },
  sichern() {
    if (!Game.bereit) return false;
    this.offen = false; this.letzter = performance.now();
    const ok = this.schreiben(SPEICHER, JSON.stringify(this.stand()));
    this.schreiben(EINST, JSON.stringify(E));
    if (!ok && !this.warnung) { this.warnung = true; Hud.meldung('Automatisches Speichern geht hier nicht. Sichere im Menü als Datei.', 6000); }
    return ok;
  },
  einstellungen() { try { Object.assign(E, JSON.parse(this.lesen(EINST) || '{}')); } catch (e) { /* kaputt: Standard */ } },
  pruefen(d) { return !!(d && d.spiel === 'cans-block-welt' && Array.isArray(d.ids) && d.welt && Array.isArray(d.spieler) && d.s); },
  laden() { try { const d = JSON.parse(this.lesen(SPEICHER) || 'null'); return this.pruefen(d) ? d : null; } catch (e) { return null; } },
  export() {
    if (App) { App.export(JSON.stringify(this.stand())); return; }
    const a = document.createElement('a'), b = new Blob([JSON.stringify(this.stand())], { type: 'application/json' });
    a.href = URL.createObjectURL(b); a.download = 'Cans_Block_Welt_Spielstand.json'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    Hud.meldung('Spielstand als Datei gesichert.');
  },
  import(file) {
    const r = new FileReader();
    r.onload = () => { let d = null; try { d = JSON.parse(r.result); } catch (e) { /* unten */ } if (!this.pruefen(d)) { Hud.meldung('Das ist kein Spielstand von Cans Block-Welt.', 4000); return; } Ui.zu(true); Game.aufbauen(d); };
    r.readAsText(file);
  }
};

/* ===== Geraeusche (alles im Browser erzeugt) ===== */
const Ton = {
  ctx: null, rausch: null,
  an() { if (!this.ctx) { try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); const n = this.ctx.sampleRate * 0.3; this.rausch = this.ctx.createBuffer(1, n, this.ctx.sampleRate); const d = this.rausch.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; } catch (e) { return false; } } if (this.ctx.state === 'suspended') this.ctx.resume(); return true; },
  ton(f, dauer, o = {}) {
    if (!E.ton || !this.an()) return; const c = this.ctx, t = c.currentTime + (o.nach || 0), g = c.createGain(), os = c.createOscillator();
    os.type = o.art || 'sine'; os.frequency.setValueAtTime(f, t); if (o.bis) os.frequency.exponentialRampToValueAtTime(o.bis, t + dauer);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(o.laut || 0.15, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dauer);
    os.connect(g); g.connect(c.destination); os.start(t); os.stop(t + dauer + 0.02);
  },
  knirsch(f, dauer, laut) {
    if (!E.ton || !this.an()) return; const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), fi = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.rausch; fi.type = 'bandpass'; fi.frequency.value = f * (0.9 + Math.random() * 0.25); fi.Q.value = 1.1; g.gain.setValueAtTime(laut, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dauer);
    s.connect(fi); fi.connect(g); g.connect(c.destination); s.start(t); s.stop(t + dauer);
  },
  klang(def) { const n = def.name; return /leaves|grass|dand|popp|corn|oxeye|dirt|sand|wool|snow|sapling|wheat|farm|fern|bush|gravel/.test(n) ? 700 : /planks|log|door|ladder|shelf|pfosten|chest|truhe|crafting|pumpkin|lantern|cactus/.test(n) ? 420 : /glass|diamond|glow|lamp|ice|emerald/.test(n) ? 3200 : /stein_/.test(n) ? 1900 : 1100; },
  abbau(def) { this.knirsch(this.klang(def), 0.16, 0.5); },
  setzen(def) { this.knirsch(this.klang(def) * 0.7, 0.09, 0.45); this.ton(150, 0.07, { bis: 90, laut: 0.12 }); },
  muenze(k = 0) { this.ton(988, 0.08, { art: 'square', laut: 0.05, nach: k }); this.ton(1319, 0.26, { art: 'square', laut: 0.05, nach: k + 0.08 }); },
  kombo() { [784, 988, 1175, 1568].forEach((f, i) => this.ton(f, 0.16, { art: 'triangle', laut: 0.13, nach: 0.1 + i * 0.07 })); },
  daneben() { this.ton(300, 0.22, { bis: 210, art: 'triangle', laut: 0.12 }); },
  tier(t, laut = 1, klein) {
    const h = klein ? 1.6 : 1, o = (f, d, x) => this.ton(f * h, d, Object.assign({ art: 'sawtooth' }, x, { laut: (x.laut || 0.08) * laut }));
    if (t === 'pig') { for (let i = 0; i < 3; i++) o(190 + Math.random() * 40, 0.1, { bis: 120, nach: i * 0.13 }); } else if (t === 'cow') { o(150, 0.75, { bis: 105, laut: 0.1 }); o(302, 0.6, { bis: 212, laut: 0.03 }); }
    else if (t === 'sheep') { for (let i = 0; i < 6; i++) o(i % 2 ? 330 : 390, 0.09, { nach: i * 0.075, art: 'square', laut: 0.045 }); } else for (let i = 0; i < 3; i++) o(700 + Math.random() * 200, 0.06, { bis: 480, nach: i * 0.12, art: 'square', laut: 0.04 });
  },
  treffer() { this.knirsch(500, 0.12, 0.9); this.ton(180, 0.1, { bis: 80, art: 'triangle', laut: 0.16 }); },
  aua() { this.ton(420, 0.18, { bis: 170, art: 'triangle', laut: 0.16 }); },
  hieb() { this.knirsch(2400, 0.1, 0.22); },
  schuss(p) { if (p) this.ton(520, 0.12, { bis: 190, art: 'triangle', laut: 0.13 }); this.knirsch(3200, 0.09, 0.3); },
  zisch() { this.knirsch(5000, 0.28, 0.35); },
  rumms() { this.ton(120, 0.8, { bis: 32, laut: 0.4 }); this.knirsch(260, 0.3, 1.3); this.knirsch(900, 0.25, 0.8); },
  klick() { this.ton(620, 0.04, { art: 'triangle', laut: 0.08 }); },
  kraft() { this.ton(330, 0.4, { bis: 1320, art: 'triangle', laut: 0.14 }); },
  aus() { this.ton(700, 0.35, { bis: 240, art: 'triangle', laut: 0.12 }); },
  sprung(s) { this.ton(s ? 260 : 210, s ? 0.28 : 0.1, { bis: s ? 900 : 300, laut: s ? 0.1 : 0.04 }); },
  tick() { this.ton(880, 0.035, { art: 'square', laut: 0.03 }); }
};

/* ===== Musik: die echten Songs aus dem Ordner "musik" ===== */
const Musik = {
  audio: null, an: false, liste: [], fehler: 0,
  init() {
    this.liste = (window.CAN_LIEDER || []).filter(l => l && l.datei && l.titel);
    this.audio = new Audio(); this.audio.preload = 'none';
    this.audio.addEventListener('ended', () => this.weiter(1));
    this.audio.addEventListener('playing', () => { this.fehler = 0; });
    this.audio.addEventListener('error', () => {
      if (!this.an) return;
      if (++this.fehler >= Math.min(3, this.liste.length)) { this.an = false; this.fehler = 0; this.malen(); Hud.meldung('Kein Lied gefunden. Der Ordner „musik“ muss neben index.html liegen.', 5000); } else this.weiter(1);
    });
    if (E.lied >= this.liste.length) E.lied = 0;
    this.malen();
  },
  quelle(l) { // In der Tablet-Einzeldatei stecken die Songs direkt in der Seite
    const s = document.getElementById('lied-' + l.datei); if (!s) return 'musik/' + encodeURIComponent(l.datei);
    if (!l.url) { const b = atob(s.textContent.trim()), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); l.url = URL.createObjectURL(new Blob([a], { type: 'audio/mpeg' })); }
    return l.url;
  },
  spielen(i) {
    if (!this.liste.length) { Hud.meldung('Keine Lieder in der Liste.'); return; }
    if (i !== undefined || !this.audio.src) { if (i !== undefined) E.lied = (i + this.liste.length) % this.liste.length; this.audio.src = this.quelle(this.liste[E.lied]); }
    this.an = true; this.pegel(); const p = this.audio.play(); if (p && p.catch) p.catch((e) => { if (e && e.name === 'NotAllowedError') { this.an = false; this.malen(); } }); this.malen();
  },
  pause() { this.an = false; this.audio.pause(); this.malen(); },
  weiter(d) { this.spielen(E.lied + d); },
  hintergrund(weg) { if (weg && this.an) { this.audio.pause(); this.schlaeft = true; } else if (!weg && this.schlaeft) { this.schlaeft = false; if (this.an) { const p = this.audio.play(); if (p && p.catch) p.catch(() => {}); } } },
  pegel() { this.audio.volume = clamp(E.laut * (Ui.offen === 'tresor' ? 0.3 : 1), 0, 1); },
  malen() {
    $('btn-musik').classList.toggle('an', this.an);
    const l = this.liste[E.lied]; $('m-titel').textContent = l ? l.titel : 'Keine Lieder'; $('m-play').innerHTML = icon(this.an ? 'pause' : 'play'); $('m-play').setAttribute('aria-label', this.an ? 'Musik anhalten' : 'Musik abspielen');
    const ul = $('m-liste'); ul.innerHTML = '';
    this.liste.forEach((l, i) => { const b = el('button', i === E.lied ? 'jetzt' : ''); b.textContent = l.titel; b.onclick = () => this.spielen(i); ul.appendChild(b); });
  }
};

/* ===== Eingabe: Tastatur, Maus, Finger ===== */
const Input = {
  keys: {}, dx: 0, dy: 0, locked: false, warGelockt: false, ziehen: false, zieh: null,
  abbau: false, setzen: false, tippAbbau: false, tippSetzen: false, tippSprung: false, stick: { x: 0, y: 0, id: null }, hoch: false, runter: false, touch: false,
  init() {
    const c = this.canvas = $('feld'); // die Maus wird auf dem Spielfeld gefangen, dort haengen auch die Klicks
    addEventListener('keydown', (e) => this.taste(e));
    addEventListener('keyup', (e) => { this.keys[e.code] = false; });
    addEventListener('blur', () => this.leer());
    addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('mousemove', (e) => { if (this.locked) { this.dx += e.movementX; this.dy += e.movementY; } });
    document.addEventListener('mouseup', (e) => { if (e.button === 0) this.abbau = false; if (e.button === 2) this.setzen = false; });
    addEventListener('wheel', (e) => { if (Game.spielt() && !e.ctrlKey) Hud.waehle((S.platz + Math.sign(e.deltaY) + 9) % 9); }, { passive: true });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === c;
      if (this.locked && Ui.offen) { this.locked = false; Ui.selbst = true; document.exitPointerLock(); return; } // Fenster ging gerade auf
      if (this.locked) { this.warGelockt = true; this.ziehen = false; } else { this.leer(); if (Game.spielt() && !Ui.selbst) Ui.auf('menu'); }
      Ui.selbst = false; Hud.klickhinweis();
    });
    document.addEventListener('pointerlockerror', () => this.keinLock());
    // Spielfeld: Finger oder Maus
    const f = $('feld');
    f.addEventListener('pointerdown', (e) => this.runterP(e)); f.addEventListener('pointermove', (e) => this.zug(e));
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) f.addEventListener(t, (e) => this.hochP(e));
    // Knoepfe unten rechts. Mit dem Finger auf Abbauen/Setzen kann man gleichzeitig umschauen.
    this.knopf('k-sprung', (d) => { this.hoch = d; if (d) this.tippSprung = true; }); this.knopf('k-runter', (d) => { this.runter = d; });
    this.knopf('k-abbau', (d) => { this.abbau = d; if (d) this.tippAbbau = true; }, true); this.knopf('k-setzen', (d) => { this.setzen = d; if (d) { Interaction.warten = 0; this.tippSetzen = true; } }, true);
    document.addEventListener('touchmove', (e) => { if (!e.target.closest || !e.target.closest('.rollt')) e.preventDefault(); }, { passive: false });
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    document.addEventListener('dblclick', (e) => e.preventDefault());
    addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') this.modus(true); }, true);
    this.modus(matchMedia('(pointer: coarse)').matches);
  },
  modus(t) { t = t || !!App; if (t === this.touch && document.body.classList.contains('touch') === t) return; this.touch = t; document.body.classList.toggle('touch', t); if (typeof Hud !== 'undefined') Hud.klickhinweis(); },
  leer() { this.keys = {}; this.abbau = this.setzen = this.tippAbbau = this.tippSetzen = this.tippSprung = this.hoch = this.runter = false; this.stick.x = this.stick.y = 0; this.stick.id = null; this.zieh = null; for (const b of document.querySelectorAll('.knopf.gedr')) b.classList.remove('gedr'); this.stickMalen(); },
  lock() {
    if (this.touch || this.locked) return; if (this.ziehen) { Hud.klickhinweis(); return; }
    try { const r = this.canvas.requestPointerLock(); if (r && r.catch) r.catch(() => this.keinLock()); } catch (e) { this.keinLock(); }
  },
  keinLock() { if (!this.warGelockt) this.ziehen = true; Hud.klickhinweis(); },
  unlock() { if (this.locked) { Ui.selbst = true; document.exitPointerLock(); } },
  taste(e) {
    if (Ui.offen === 'tresor' && Tresor.taste(e)) return;
    if (e.target && (e.target.tagName === 'INPUT') && e.target.type !== 'range') return;
    if (e.repeat) { if (e.code === 'Space') e.preventDefault(); return; }
    const c = e.code;
    if (Ui.offen) { if (c === 'Escape' || (c === 'KeyE' && Ui.offen === 'rucksack') || (c === 'KeyL' && Ui.offen === 'laden') || (c === 'KeyT' && Ui.offen === 'tresor') || (c === 'KeyB' && Ui.offen === 'werkbank')) { e.preventDefault(); Ui.zu(); } return; }
    if (!Game.spielt()) return;
    this.keys[c] = true; if (c === 'Space') this.tippSprung = true; if (this.touch && /^(Key[WASD]|Arrow)/.test(c)) this.modus(false);
    if (['Space', 'Tab', 'ArrowUp', 'ArrowDown'].includes(c)) e.preventDefault();
    if (/^Digit[1-9]$/.test(c)) Hud.waehle(+c[5] - 1);
    else if (c === 'KeyE') Ui.auf('rucksack'); else if (c === 'KeyT') Ui.auf('tresor'); else if (c === 'KeyL') Ui.auf('laden'); else if (c === 'KeyB') Ui.auf('werkbank');
    else if (c === 'KeyM') { if (Musik.an) Musik.pause(); else Musik.spielen(); }
    else if (c === 'Escape' || c === 'KeyP') Ui.auf('menu');
    else if (c === 'KeyR') Kraft.start('speed'); else if (c === 'KeyG') Kraft.start('sprung'); else if (c === 'KeyF') Kraft.start('flug');
  },
  knopf(id, fn, schauen) {
    const b = $(id); let p = null, x = 0, y = 0;
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); if (p !== null) return; p = e.pointerId; x = e.clientX; y = e.clientY; try { b.setPointerCapture(p); } catch (err) { /* egal */ } b.classList.add('gedr'); fn(true); });
    b.addEventListener('pointermove', (e) => { if (e.pointerId !== p || !schauen) return; this.schwenk(e.clientX - x, e.clientY - y); x = e.clientX; y = e.clientY; });
    const weg = (e) => { if (e.pointerId !== p) return; p = null; b.classList.remove('gedr'); fn(false); };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, weg);
  },
  schwenk(x, y) { const k = 2.6 / Math.min(1.35, Math.max(0.8, Math.min(innerWidth, innerHeight) / 600)); this.dx += x * k; this.dy += y * k; },
  runterP(e) {
    if (!Game.spielt()) return; e.preventDefault();
    if (e.pointerType === 'mouse' && !App) {
      if (this.locked) { if (e.button === 0) { this.abbau = true; this.tippAbbau = true; } if (e.button === 2) { this.setzen = this.tippSetzen = true; Interaction.warten = 0; } if (e.button === 1) Interaction.aufheben(); return; }
      if (this.touch) this.modus(false);
      if (!this.ziehen) { this.lock(); return; }
      if (e.button === 2) { this.setzen = this.tippSetzen = true; Interaction.warten = 0; return; }
    } else { // Finger: links unten laufen, sonst umschauen
      const links = e.clientX < innerWidth * 0.42 && e.clientY > innerHeight * 0.38;
      if (links && this.stick.id === null) { this.stick.id = e.pointerId; this.stick.ox = clamp(e.clientX, 70, innerWidth * 0.42); this.stick.oy = clamp(e.clientY, 80, innerHeight - 66); this.stick.x = this.stick.y = 0; this.stickMalen(e.clientX, e.clientY); try { e.target.setPointerCapture(e.pointerId); } catch (err) { /* egal */ } return; }
    }
    if (this.zieh) return;
    this.zieh = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), weit: 0 }; try { e.target.setPointerCapture(e.pointerId); } catch (err) { /* egal */ }
  },
  zug(e) {
    if (e.pointerId === this.stick.id) {
      let x = e.clientX - this.stick.ox, y = e.clientY - this.stick.oy; const l = Math.hypot(x, y), R = 52; if (l > R) { x *= R / l; y *= R / l; }
      const k = Math.min(1, l / R), t = k < 0.16 ? 0 : 1; this.stick.x = x / R * t; this.stick.y = y / R * t; this.stickMalen(this.stick.ox + x, this.stick.oy + y); return;
    }
    const z = this.zieh; if (!z || z.id !== e.pointerId) return;
    const x = e.clientX - z.x, y = e.clientY - z.y; z.x = e.clientX; z.y = e.clientY; z.weit = Math.max(z.weit, Math.hypot(e.clientX - z.x0, e.clientY - z.y0));
    if (e.pointerType === 'mouse') { this.dx += x * 1.6; this.dy += y * 1.6; } else this.schwenk(x, y);
  },
  hochP(e) {
    if (e.pointerId === this.stick.id) { this.stick.id = null; this.stick.x = this.stick.y = 0; this.stickMalen(); return; }
    const z = this.zieh; if (!z || z.id !== e.pointerId) return; this.zieh = null;
    if (e.type === 'pointerup' && z.weit < 9 && performance.now() - z.t < 260 && Game.spielt()) { if (e.pointerType === 'mouse') this.tippAbbau = true; else Interaction.antippen(e.clientX, e.clientY); }
  },
  stickMalen(x, y) {
    const s = $('stick'), k = $('stick-knopf'); if (!s) return;
    if (this.stick.id === null) { s.style.left = ''; s.style.top = ''; s.style.bottom = ''; k.style.transform = ''; s.classList.remove('an'); return; }
    s.classList.add('an'); s.style.left = (this.stick.ox - 62) + 'px'; s.style.top = (this.stick.oy - 62) + 'px'; s.style.bottom = 'auto'; k.style.transform = `translate(${clamp(x - this.stick.ox, -52, 52)}px,${clamp(y - this.stick.oy, -52, 52)}px)`;
  },
  maus() { const r = [this.dx, this.dy]; this.dx = this.dy = 0; return r; }
};

/* ===== Spielfigur ===== */
const player = { x: 32.5, y: 30, z: 24.5, vx: 0, vy: 0, vz: 0, w: 0.3, h: 1.75, eyeHeight: 1.58, stepHeight: 1.0, yaw: Math.PI, pitch: 0, onGround: false, hitX: false, hitZ: false, flying: false, sanft: false, reitet: null, inWater: false, headInWater: false, auge: 0, letzterRand: 0 };
const Player = {
  SENS: 0.0022, fovExtra: 0,
  setzen(a) { Object.assign(player, { x: a[0], y: a[1], z: a[2], yaw: a[3] === undefined ? Math.PI : a[3], pitch: a[4] || 0, vx: 0, vy: 0, vz: 0, flying: false, sanft: false, auge: 0, sitzt: null }); if (player.reitet) { player.reitet = null; Hud.reiten(); } },
  richtung() { const c = Math.cos(player.pitch); return [-Math.sin(player.yaw) * c, Math.sin(player.pitch), -Math.cos(player.yaw) * c]; },
  update(dt) {
    const p = player, k = Input.keys, [dx, dy] = Input.maus();
    p.yaw -= dx * this.SENS; p.pitch = clamp(p.pitch - dy * this.SENS, -1.55, 1.55);
    const d = (yy) => world.getDef(floor(p.x), floor(p.y + yy), floor(p.z));
    p.inWater = d(0.1).id === B.water || d(0.9).id === B.water; p.headInWater = d(p.eyeHeight).id === B.water;
    if (d(0.1).id === B.lava || d(0.9).id === B.lava) { p.vy = 11; p.onGround = false; if (performance.now() - p.letzterRand > 1500) { p.letzterRand = performance.now(); Hud.meldung('Heiß! Heiß! Heiß!'); Ton.zisch(); } Particles.burst(p.x, p.y + 0.3, p.z, 12, [1, 0.5, 0.1], 2.5); }
    const leiter = d(0.1).climbable || d(0.9).climbable;
    let mx = Input.stick.x, mz = -Input.stick.y;
    if (k.KeyW || k.ArrowUp) mz += 1; if (k.KeyS || k.ArrowDown) mz -= 1; if (k.KeyA || k.ArrowLeft) mx -= 1; if (k.KeyD || k.ArrowRight) mx += 1;
    const len = Math.hypot(mx, mz); if (len > 1) { mx /= len; mz /= len; }
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
    const wx = fx * mz + rx * mx, wz = fz * mz + rz * mx;
    const flott = S.aktiv.speed > 0; p.flying = S.aktiv.flug > 0;
    let v = 4.5; if (p.flying) v = 8.5; else if (p.inWater) v = 2.9; else if (p.reitet) v = p.reitet.def.reiten; else if (leiter && !p.onGround) v = 2.2;
    if (flott) v *= 1.8;
    const kk = 1 - Math.exp(-(p.flying ? 8 : p.onGround ? 16 : p.inWater ? 7 : 5) * dt);
    p.vx += (wx * v - p.vx) * kk; p.vz += (wz * v - p.vz) * kk;
    const hoch = !!k.Space || Input.hoch || Input.tippSprung, runter = !!k.ShiftLeft || !!k.ShiftRight || Input.runter, stoss = (p.hitX || p.hitZ) && len > 0.2;
    if (p.reitet && runter && (!p.flying || p.onGround)) Mobs.absteigen();
    if (p.sitzt) { // auf Stuhl, Sofa, Wanne
      if (len > 0.3 || hoch || runter || p.flying) { p.y = p.sitzt[1] + 1.02; p.sitzt = null; p.vy = 0; } else { [p.x, p.y, p.z] = p.sitzt; p.vx = p.vy = p.vz = 0; p.onGround = true; p.auge = 0; p.sattel = (p.sattel || 0) + (-0.62 - (p.sattel || 0)) * Math.min(1, dt * 9); Input.tippSprung = false; this.fovExtra *= 0.9; return; }
    }
    Input.tippSprung = false;
    if (p.flying) { p.vy += (((hoch ? 1 : 0) - (runter ? 1 : 0)) * 7 - p.vy) * (1 - Math.exp(-10 * dt)); p.sanft = true; if (p.y > CHUNK_H - 4 && p.vy > 0) p.vy = 0; }
    else if (p.inWater) { if (hoch || stoss) p.vy = Math.min(p.vy + 32 * dt, stoss ? 6.5 : 4.2); else p.vy = Math.max(p.vy - 9 * dt, -2.4); p.sanft = false; }
    else if (leiter) { if (hoch || (stoss && mz > 0)) p.vy = 3.4; else if (runter) p.vy = -3; else p.vy = Math.max(p.vy - 20 * dt, -2); }
    else {
      if (hoch && p.onGround) { const s = S.aktiv.sprung > 0; p.vy = s ? 15.6 : p.reitet ? 9.6 : Physics.JUMP_VEL; p.onGround = false; Ton.sprung(s); if (s) Particles.burst(p.x, p.y + 0.1, p.z, 10, [1, 0.8, 0.15], 1.6); }
      p.vy = Math.max(p.vy - Physics.GRAVITY * dt, p.sanft ? -4.5 : -32);
    }
    const y0 = p.y, ab = p.onGround, fall = p.vy;
    Physics.move(p, p.vx * dt, p.vy * dt, p.vz * dt);
    if (p.hitX) p.vx = 0; if (p.hitZ) p.vz = 0; if (p.onGround) p.sanft = false;
    if (p.onGround && fall < -4 && world.getBlock(floor(p.x), floor(p.y - 0.1), floor(p.z)) === B.trampolin) { p.vy = Math.min(17, hoch ? 16.5 : Math.max(9, -fall * 0.9)); p.onGround = false; Ton.sprung(true); }
    if (ab && p.onGround && Math.abs(p.y - y0) > 0.2) p.auge -= p.y - y0;      // Stufen weich ausgleichen
    p.auge *= Math.exp(-14 * dt);
    if (flott && len > 0.3 && p.onGround && Math.random() < dt * 14) Particles.burst(p.x, p.y + 0.15, p.z, 1, [0.35, 0.75, 1], 0.8);
    this.fovExtra += ((flott && len > 0.3 ? 9 : 0) - this.fovExtra) * Math.min(1, dt * 7);
    p.sattel = (p.sattel || 0) + ((p.reitet ? p.reitet.h + 0.72 - p.eyeHeight : 0) - (p.sattel || 0)) * Math.min(1, dt * 9);
    // Kaktus piekst
    if (performance.now() - (p.piks || 0) > 900) for (const [a, b] of [[0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]]) if (world.getBlock(floor(p.x + a), floor(p.y + 0.5), floor(p.z + b)) === B.cactus) { p.piks = performance.now(); p.vx = -a * 14; p.vz = -b * 14; if (p.onGround) p.vy = 5; Hud.meldung('Autsch! Der Kaktus piekst.', 1500); Ton.daneben(); break; }
    // Rand der Welt
    if ((p.x < 0.6 || p.z < 0.6 || p.x > WELT - 0.6 || p.z > WELT - 0.6) && performance.now() - p.letzterRand > 6000) { p.letzterRand = performance.now(); Hud.meldung('Hier endet Cans Welt. Weiter draußen wohnt nur Suppe.'); }
  }
};

/* ===== Abbauen, Setzen, Benutzen ===== */
const Interaction = {
  ziel: null, tier: null, monster: null, wort: '', bruch: null, warten: 0, pause: 0, crackTextures: [],
  init(scene) {
    const m = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, fog: false });
    this.rahmen = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004)), m); scene.add(this.rahmen);
    this.glanz = new THREE.Mesh(new THREE.BoxGeometry(1.003, 1.003, 1.003), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.13, depthWrite: false, fog: false })); scene.add(this.glanz);
    this.crackMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: 0.9 });
    this.crack = new THREE.Mesh(new THREE.BoxGeometry(1.008, 1.008, 1.008), this.crackMat); this.crack.visible = this.rahmen.visible = this.glanz.visible = false; scene.add(this.crack);
    for (let s = 0; s < 10; s++) { const cv = document.createElement('canvas'); cv.width = cv.height = 32; Atlas.drawTile(cv.getContext('2d'), Atlas.index('destroy_stage_' + s), 0, 0, 32, 32, null); const t = new THREE.CanvasTexture(cv); t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; this.crackTextures.push(t); }
    Events.on('blockChanged', (x, y, z, alt, neu) => Natur.geaendert(x, y, z, alt, neu));
  },
  verstecken() { this.wort = ''; Hud.wort(''); this.rahmen.visible = this.glanz.visible = this.crack.visible = false; this.bruch = null; },
  strahl(d) { const p = player; return Ray.raycast(p.x, p.y + p.eyeHeight + (p.sattel || 0), p.z, d[0], d[1], d[2], 5.5, S.leiste[S.platz] === 'eimer'); },
  tierStrahl(d, t) { const p = player; return Mobs.strahl([p.x, p.y + p.eyeHeight + (p.sattel || 0), p.z], d, Math.min(5, t ? t.dist : 5)); },
  update(dt) {
    this.warten -= dt; this.pause -= dt;
    const blick = Player.richtung(); let t = this.strahl(blick); const tz = this.tierStrahl(blick, t); this.tier = tz ? tz.m : null; if (tz) t = null;
    const mz = Monster.strahl([player.x, player.y + player.eyeHeight + (player.sattel || 0), player.z], blick, Math.min(4.6, t ? t.dist : 4.6, tz ? tz.dist : 9)); this.monster = mz ? mz.m : null; if (mz) { t = null; this.tier = null; } this.ziel = t;
    this.was(t);
    if (t) {
      const def = world.getDef(t.x, t.y, t.z), bx = blockBoxes(def, world.getMeta(t.x, t.y, t.z)), b = bx && bx.length > 1 ? bx.reduce((a, c) => [Math.min(a[0], c[0]), Math.min(a[1], c[1]), Math.min(a[2], c[2]), Math.max(a[3], c[3]), Math.max(a[4], c[4]), Math.max(a[5], c[5])]) : bx && bx.length ? bx[0] : bx ? [0.1, 0, 0.1, 0.9, 0.95, 0.9] : [0, 0, 0, 1, 1, 1];
      for (const o of [this.rahmen, this.glanz]) { o.position.set(t.x + (b[0] + b[3]) / 2, t.y + (b[1] + b[4]) / 2, t.z + (b[2] + b[5]) / 2); o.scale.set(b[3] - b[0], b[4] - b[1], b[5] - b[2]); }
    }
    this.rahmen.visible = this.glanz.visible = !!t;
    // Abbauen: ein kurzer Tipp reicht, der angefangene Block wird fertig abgebaut
    const inHand = S.leiste[S.platz], waffe = WAFFEN[inHand] && (S.lager[inHand] > 0 || inHand === 'schneeball') ? WAFFEN[inHand] : null; let will = Input.abbau || Input.tippAbbau;
    if (will && waffe && waffe.v) { Input.tippAbbau = false; will = false; Schuss.los(inHand); }
    else if (will && this.monster) { if (this.pause <= 0) { this.pause = 0.42; Ton.hieb(); Kampf.hieb(this.monster); } Input.tippAbbau = false; will = false; }
    else if (will && t && this.pause <= 0 && (waffe || WERKZEUG[inHand]) && world.getDef(t.x, t.y, t.z).interactive === 'puppe') { this.pause = 0.42; Hand.schwung = 1; Input.tippAbbau = false; will = false; Kampf.puppe(t.x, t.y, t.z, Kampf.kraft(inHand)); }
    else if (will && waffe && !t && !this.tier && this.pause <= 0) { this.pause = 0.42; Hand.schwung = 1; Ton.hieb(); }
    if (will && this.tier && this.pause <= 0) { const m = this.tier; this.pause = 0.6; Input.tippAbbau = false; Hand.schwung = 1; m.vy = 6; m.freu = 0.5; Ton.tier(m.type, 1, m.klein > 0); Hud.meldung('Hey! Tiere werden nicht abgebaut, nur gestreichelt.', 1800); }
    if (will && t && this.pause <= 0) {
      const fest = Fest.get(t.x, t.y, t.z), def = world.getDef(t.x, t.y, t.z);
      if (fest || def.hardness < 0) { this.pause = 0.8; Input.tippAbbau = false; this.bruch = null; if (def.interactive === 'tresor' || def.interactive === 'laden') { Ui.auf(def.interactive); return; } this.festSagen(fest); }
      else if (def.interactive === 'schatz') { this.pause = 0.6; Input.tippAbbau = false; this.schatz(t.x, t.y, t.z); }
      else if (def.liquid) { Input.tippAbbau = false; }
      else {
        if (!this.bruch || this.bruch.x !== t.x || this.bruch.y !== t.y || this.bruch.z !== t.z) this.bruch = { x: t.x, y: t.y, z: t.z, f: 0, k: 0 };
        if (Hand.schwung <= 0) Hand.schwung = 1; const wz = S.lager[inHand] > 0 ? WERKZEUG[inHand] : null, passt = wz && (wz.art === 'alles' || wz.art === blockArt(def)); this.bruch.f += dt / def.hardness * (passt ? wz.tempo : 1); this.bruch.k -= dt; if (this.bruch.k <= 0) { this.bruch.k = 0.14; Particles.blockBreak(t.x, t.y, t.z, def, 2); }
        if (this.bruch.f >= 1) { if (passt && wz.baum && /_log$/.test(def.name) && this.baumFaellen(t, wz.baum)) { /* Baum faellt */ } else if (passt && wz.n > 1) this.grossAbbauen(t, wz); else this.abbauen(t.x, t.y, t.z); this.bruch = null; this.pause = 0.1; Input.tippAbbau = false; }
      }
    } else if (!will || !t) { this.bruch = null; if (!t) Input.tippAbbau = false; }
    this.crack.visible = !!this.bruch;
    if (this.bruch) { this.crackMat.map = this.crackTextures[Math.min(9, floor(this.bruch.f * 10))]; this.crackMat.needsUpdate = true; this.crack.position.set(this.bruch.x + 0.5, this.bruch.y + 0.5, this.bruch.z + 0.5); }
    if ((Input.setzen || Input.tippSetzen) && this.warten <= 0) { this.warten = 0.24; this.benutzen(t); } Input.tippSetzen = false;
  },
  festSagen(g) { Hud.meldung(g === 'erna' ? 'Quak! Ente Erna bleibt hier.' : g === 'schild' ? 'Festgeschraubt. Und zwar streng geheim.' : g ? 'Der Tresor ist fest eingebaut.' : 'Tiefer geht es nicht. Darunter schläft die Suppe.'); Ton.daneben(); },
  // Gute Werkzeuge nehmen 3, 5 oder 9 Bloecke in der angeschauten Flaeche
  grossAbbauen(t, wz) {
    const a = t.face >> 1; this.abbauen(t.x, t.y, t.z);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { if (!i && !j) continue; if (wz.n === 5 && i && j) continue; if (wz.n === 3 && (a === 0 ? j : i)) continue; const x = t.x + (a === 0 ? 0 : i), y = t.y + (a === 1 ? 0 : a === 0 ? i : j), z = t.z + (a === 2 ? 0 : j), d = world.getDef(x, y, z); if (d.id === AIR || d.hardness < 0 || d.liquid || d.interactive || Fest.get(x, y, z) || (wz.art !== 'alles' && blockArt(d) !== wz.art)) continue; this.abbauen(x, y, z, true); }
  },
  // Axt: zusammenhaengender Stamm, aber nur, wenn es wirklich ein Baum mit Blaettern ist
  baumFaellen(t, stufe) {
    const id = world.getBlock(t.x, t.y, t.z), art = Blocks.byId[id].name.split('_')[0], blatt = B[art + '_leaves'], da = new Set([posKey(t.x, t.y, t.z)]), staemme = [[t.x, t.y, t.z]], laub = new Map();
    for (let i = 0; i < staemme.length && i < 60; i++) { const [x, y, z] = staemme[i]; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) { const X = x + a, Y = y + b, Z = z + c, k = posKey(X, Y, Z), n = world.getBlock(X, Y, Z); if (n === blatt) laub.set(k, [X, Y, Z]); if (n === id && !da.has(k) && Y >= t.y && Math.abs(X - t.x) < 3 && Math.abs(Z - t.z) < 3 && !Fest.get(X, Y, Z)) { da.add(k); staemme.push([X, Y, Z]); } } }
    if (laub.size < 4) return false; for (const [x, y, z] of staemme) this.abbauen(x, y, z, true); Ton.abbau(Blocks.byName.oak_log);
    if (stufe > 1) { for (let r = 0; r < 3; r++) for (const [x, y, z] of [...laub.values()]) for (const d of DIRS) { const X = x + d[0], Y = y + d[1], Z = z + d[2]; if (world.getBlock(X, Y, Z) === blatt && Math.abs(X - t.x) < 4 && Math.abs(Z - t.z) < 4) laub.set(posKey(X, Y, Z), [X, Y, Z]); } for (const [x, y, z] of laub.values()) if (world.getBlock(x, y, z) === blatt) this.abbauen(x, y, z, true); }
    if (stufe > 2) { const u = world.getBlock(t.x, t.y - 1, t.z); if (u === B.grass_block || u === B.dirt) world.setBlock(t.x, t.y, t.z, B[art + '_sapling'], 0); }
    Hud.meldung('Baum fällt!', 1400); return true;
  },
  // Welches Wort gehoert auf den blauen Knopf?
  was(t) {
    let w = ''; const n = S.leiste[S.platz];
    if (this.tier) w = Mobs.was(this.tier);
    else if (t) { const d = world.getDef(t.x, t.y, t.z); w = { tresor: 'Öffnen', laden: 'Öffnen', schatz: 'Öffnen', truhe: 'Öffnen', werkbank: 'Basteln', ofen: 'Heizen', rumms: 'Zünden', schalter: 'Schalten', schild: '', bett: 'Schlafen', sitz: 'Sitzen', tv: 'Fernsehen', klavier: 'Spielen', klo: 'Spülen', kuehl: 'Öffnen', herd: 'Kochen', wasserhahn: 'Wasser', computer: 'Tippen', kamin: 'Wärmen', pokal: 'Jubeln' }[d.interactive] || (d.model === 'door' ? 'Tür' : ''); }
    const wf = WAFFEN[n]; if (!w && wf && wf.v) w = wf.kalt ? 'Werfen' : 'Schießen'; Hud.rot(wf && wf.v ? (wf.kalt ? 'Werfen' : 'Schießen') : this.monster ? 'Hauen' : ''); if (!w && (n === 'brot' || ESSEN[n]) && S.lager[n] > 0) w = 'Essen'; if (!w && n === 'eimer') w = t && world.getDef(t.x, t.y, t.z).liquid ? 'Schöpfen' : ''; if (!w && WERKZEUG[n] && WERKZEUG[n].art === 'hacke') w = 'Hacken'; if (!w && n === 'hacke') w = 'Hacken'; if (!w && n === 'samen') w = 'Säen';
    if (w !== this.wort) { this.wort = w; Hud.wort(w); }
  },
  SCHAETZE: [{ diamond_block: 4, ei_cow: 1 }, { tnt: 3, emerald_block: 4 }, { gold_block: 6, glowstone: 6 }, { ei_pig: 2, stein_rot: 6, stein_gelb: 6 }, { redstone_lamp: 4, lever: 2, redstone_wire: 10 }, { ei_chicken: 2, ei_sheep: 1, jack_o_lantern: 3 }],
  schatz(x, y, z) {
    const f = this.SCHAETZE[S.schaetze % this.SCHAETZE.length]; S.schaetze++; for (const k of Object.keys(f)) { S.lager[k] = (S.lager[k] || 0) + f[k]; Hud.einsortieren(k); }
    world.setBlock(x, y, z, B.chest, world.getMeta(x, y, z)); Particles.burst(x + 0.5, y + 1, z + 0.5, 70, [1, 0.8, 0.1], 4); Ton.kombo(); Ton.muenze(0.4); Hud.leiste(); Hud.meldung('Schatz ' + S.schaetze + ' von 6! ' + Object.keys(f).map(k => f[k] + ' × ' + ding(k).displayName).join(', '), 5500); Speicher.offen = true;
  },
  abbauen(x, y, z, leise) {
    const id = world.getBlock(x, y, z); if (id === AIR) return; const def = Blocks.byId[id], meta = world.getMeta(x, y, z);
    Particles.blockBreak(x, y, z, def, 16); if (!leise) Ton.abbau(def);
    const ln = lagerName(def.name);
    if (istSpezial.has(ln)) { S.lager[ln] = (S.lager[ln] || 0) + 1; Hud.leiste(); if (/_ore$/.test(ln)) Hud.meldung('Fundstück: ' + def.displayName + '! Die Werkbank macht etwas daraus.'); }
    if (id === B.wheat && meta >= 7) { const k = 1 + rng.int(2); S.lager.weizen = (S.lager.weizen || 0) + k; Hud.einsortieren('weizen'); Hud.leiste(); Hud.meldung(k + ' × Weizen geerntet!', 1600); }
    if (def.model === 'door') { const o = (meta & 1) ? y - 1 : y + 1; if (world.getBlock(x, o, z) === id) world.setBlock(x, o, z, AIR); }
    if (def.interactive === 'bett') { const o = this.bettPaar(x, y, z); if (o) world.setBlock(o[0], y, o[1], AIR); }
    world.setBlock(x, y, z, AIR, 0);
  },
  // Die andere Haelfte vom Bett
  bettPaar(x, y, z) { const m = world.getMeta(x, y, z), v = VORNE[m & 3], k = m & 4 ? 1 : -1, X = x + v[0] * k, Z = z + v[1] * k; return world.getBlock(X, y, Z) === world.getBlock(x, y, z) && world.getMeta(X, y, Z) === (m ^ 4) ? [X, Z] : null; },
  // Fackeln, Blumen, Leitern fallen ab, wenn ihr Halt weg ist (Regeln aus dem Original)
  checkSupport(x, y, z) {
    const def = world.getDef(x, y, z), meta = world.getMeta(x, y, z); let ok = true;
    if (def.needsSupport === 'below') ok = world.isSolid(x, y - 1, z);
    else if (def.needsSupport === 'wall') { const d = HDIRS[meta & 3]; ok = world.isOpaque(x + d[0], y, z + d[2]); }
    else if (def.needsSupport === 'any') { if (meta >= 1 && meta <= 4) { const d = HDIRS[meta - 1]; ok = world.isOpaque(x + d[0], y, z + d[2]); } else ok = world.isSolid(x, y - 1, z); }
    if (!ok) this.abbauen(x, y, z, true);
  },
  antippen(sx, sy) { // Finger-Tipp direkt auf Tresor, Laden, Tuer oder Schild
    const v = new THREE.Vector3(sx / innerWidth * 2 - 1, 1 - sy / innerHeight * 2, 0.5).unproject(Game.camera).sub(Game.camera.position).normalize(), ri = [v.x, v.y, v.z], t = this.strahl(ri), tz = this.tierStrahl(ri, t);
    const mz = Monster.strahl([player.x, player.y + player.eyeHeight + (player.sattel || 0), player.z], ri, Math.min(4.6, t ? t.dist : 4.6)); if (mz) { if (this.pause <= 0) { this.pause = 0.42; Ton.hieb(); Kampf.hieb(mz.m); } return; }
    if (tz) { Mobs.benutzen(tz.m); return; }
    if (t) { const d = world.getDef(t.x, t.y, t.z); if (d.interactive || d.model === 'door') this.benutzen(t); }
  },
  benutzen(t) {
    if (this.tier && t === this.ziel) { this.warten = 0.6; Mobs.benutzen(this.tier); return; }
    const n = S.leiste[S.platz]; if (WAFFEN[n] && WAFFEN[n].v && !(t && world.getDef(t.x, t.y, t.z).interactive && !/ziel|puppe/.test(world.getDef(t.x, t.y, t.z).interactive))) { this.warten = 0.1; Schuss.los(n); return; }
    if (ESSEN[n] && !(t && world.getDef(t.x, t.y, t.z).interactive)) { this.mampfen(n); return; }
    if (n === 'brot' && !(t && world.getDef(t.x, t.y, t.z).interactive)) { this.essen(); return; }
    if (!t) return; const def = world.getDef(t.x, t.y, t.z), art = def.interactive;
    if (art === 'tresor' || art === 'laden' || art === 'werkbank') { Ui.auf(art); return; }
    if (art === 'schatz') { this.warten = 0.6; this.schatz(t.x, t.y, t.z); return; }
    if (art === 'truhe') { this.warten = 0.6; Hud.meldung('Leer. Auf der Insel sind 6 Schatztruhen versteckt!'); Ton.setzen(def); return; }
    if (art === 'ofen') { this.warten = 0.5; world.setBlock(t.x, t.y, t.z, def.id === B.furnace ? B.furnace_lit : B.furnace, world.getMeta(t.x, t.y, t.z)); Ton.zisch(); return; }
    if (art === 'schalter') { this.warten = 0.4; world.setMeta(t.x, t.y, t.z, world.getMeta(t.x, t.y, t.z) ^ 1); Redstone.onChange(t.x, t.y, t.z); Speicher.offen = true; Ton.klick(); return; }
    if (art === 'rumms') { this.warten = 0.6; world.setBlock(t.x, t.y, t.z, AIR); Rumms.zuenden(t.x, t.y, t.z); Hud.meldung('Zündschnur brennt! Lauf weg!', 2600); return; }
    if (def.model === 'moebel' && art && !/ziel|puppe/.test(art)) { this.moebel(art, t, def); return; }
    if (art === 'schild') { Hud.meldung('Festgeschraubt. Und zwar streng geheim.'); return; }
    if (def.model === 'door') { this.tuer(t.x, t.y, t.z); return; }
    if (DINGE[n]) this.werkzeug(n, t, def); else this.setzen(t, def);
  },
  mampfen(n) {
    this.warten = 0.9; if (!(S.lager[n] > 0)) { Hud.meldung(ding(n).displayName + ' ist alle. Die Werkbank hat mehr.'); return; } if (S.herz >= Leben.VOLL) { Hud.meldung('Deine Herzen sind schon voll. Heb es dir auf!', 1800); return; }
    S.lager[n]--; Hand.schwung = 1; Leben.heilen(ESSEN[n]); Ton.knirsch(900, 0.2, 0.6); Ton.kraft(); Hud.leiste(); Hud.meldung('Lecker! ' + ding(n).displayName + ' macht stark.', 1600); Speicher.offen = true;
  },
  LIED: [262, 294, 330, 349, 392, 392, 440, 440, 440, 440, 392, 440, 440, 440, 440, 392, 349, 349, 349, 349, 330, 330, 392, 392, 392, 392, 262], note: 0, spruch: 0,
  moebel(art, t, def) {
    this.warten = 0.5; const x = t.x, y = t.y, z = t.z, m = world.getMeta(x, y, z), sag = (l) => Hud.meldung(l[this.spruch++ % l.length], 2200);
    if (art === 'bett') this.schlafen(x, y, z);
    else if (art === 'sitz') { if (player.reitet) Mobs.absteigen(); player.sitzt = [x + 0.5, y + def.sitz / 16, z + 0.5]; const v = VORNE[m & 3]; player.yaw = Math.atan2(-v[0], -v[1]); Ton.setzen(Blocks.byName.white_wool); Hud.meldung(def.name === 'badewanne' ? 'Blubb! Schön warm.' : Input.touch ? 'Gemütlich! Zum Aufstehen einfach loslaufen.' : 'Gemütlich! Zum Aufstehen loslaufen.', 2000); }
    else if (art === 'tv') { world.setMeta(x, y, z, m ^ 4); Speicher.offen = true; Ton.klick(); Hud.meldung(m & 4 ? 'Fernseher aus.' : 'Gleich kommt Cans Welt!', 1600); }
    else if (art === 'klavier') { this.warten = 0.16; const f = this.LIED[this.note++ % this.LIED.length]; Ton.ton(f, 0.5, { art: 'triangle', laut: 0.2 }); Ton.ton(f * 2, 0.35, { laut: 0.05 }); if (this.note === 1) Hud.meldung('Tippe weiter, dann wird ein Lied daraus!', 2600); }
    else if (art === 'klo') { Ton.knirsch(1200, 0.3, 0.5); Ton.ton(500, 0.9, { bis: 90, laut: 0.08 }); sag(['Gluck, gluck, weg! Und jetzt Hände waschen.', 'Nichts reinwerfen! Auch keine Bonbons.', 'Besetzt? Nö, frei!']); }
    else if (art === 'kuehl') { Ton.setzen(def); sag(['Milch, Käse und ganz hinten Leylas geheimer Pudding.', 'Hmm, kalt. Und das Licht geht wirklich aus.', 'Essen kannst du dir an der Werkbank holen.']); }
    else if (art === 'herd') { Ton.zisch(); sag(['Brutzel, brutzel. Es riecht nach Nudeln.', 'Vorsicht, heiß!']); }
    else if (art === 'wasserhahn') { Ton.knirsch(3000, 0.3, 0.3); Particles.burst(x + 0.5, y + 1, z + 0.5, 12, [0.4, 0.7, 1], 1.2); sag(['Plätscher!', 'Hände sauber. Baba wäre stolz.']); }
    else if (art === 'computer') { for (let i = 0; i < 4; i++) Ton.ton(700 + i * 60, 0.04, { art: 'square', laut: 0.03, nach: i * 0.08 }); sag(['Passwort? Streng geheim.', 'Piep. 7 × 8 ist 56, sagt der Computer.', 'Bitte warten. Und warten. Und warten.']); }
    else if (art === 'kamin') { Particles.burst(x + 0.5, y + 0.6, z + 0.5, 14, [1, 0.6, 0.2], 1.5); Hud.meldung('Knister, knister. Schön warm.', 1600); }
    else if (art === 'pokal') { Particles.burst(x + 0.5, y + 1, z + 0.5, 60, [1, 0.8, 0.1], 4); Ton.kombo(); Hud.meldung(`Dein Rekord: ${S.rekord} richtige Aufgaben. Dein Kapitel: ${Kapitel.nr() + 1}.`, 3200); }
  },
  schlafen(x, y, z) {
    const p = player; S.bett = [p.x, p.y, p.z, p.yaw, x, y, z]; Speicher.offen = true; const nacht = Sky.time > 12000 && Sky.time < 23200;
    if (!nacht) { this.warten = 1; Hud.meldung('Das ist jetzt dein Bett. Schlafen kannst du, wenn es dunkel ist.', 3200); Ton.setzen(Blocks.byName.white_wool); return; }
    p.schlaeft = true; $('schlaf').classList.add('da'); Ton.aus(); this.warten = 3; Monster.alleWeg();
    setTimeout(() => { Sky.time = 1200; S.herz = Leben.VOLL; Hud.herzen(); }, 1100); setTimeout(() => { p.schlaeft = false; $('schlaf').classList.remove('da'); Hud.meldung('Guten Morgen! Alle Herzen sind voll.', 3000); Ton.kraft(); }, 2100);
  },
  essen() { if (!(S.lager.brot > 0)) { this.warten = 1; Hud.meldung('Kein Brot mehr. Back welches an der Werkbank!'); return; } this.warten = 1; S.lager.brot--; S.aktiv.speed = Math.max(S.aktiv.speed, Math.min(Kraft.DAUER, S.aktiv.speed + 15)); Ton.knirsch(900, 0.2, 0.6); Ton.kraft(); Hud.meldung('Mampf! 15 Sekunden Speed!'); Hud.leiste(); Hud.kraefte(); Speicher.offen = true; },
  // Alles, was kein Block ist
  werkzeug(n, t, def) {
    this.warten = 0.35; const alle = (w) => { this.warten = 1; Hud.meldung(ding(n).displayName + ' ist alle. ' + w); Ton.daneben(); }, n1 = DIRS[t.face], frei = def.replaceable ? [t.x, t.y, t.z] : [t.x + n1[0], t.y + n1[1], t.z + n1[2]];
    if (RUESTUNG[n]) { Leben.anziehen(n); Hud.meldung(ding(n).displayName + (S.ruestung[RUESTUNG[n].platz] === n ? ' angezogen.' : ' ausgezogen.'), 1600); return; }
    if (WERKZEUG[n] && WERKZEUG[n].art === 'hacke') { const k = WERKZEUG[n].n; Hand.schwung = 1; let z = 0; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { if (k === 5 && i && j) continue; if (k === 3 && i) continue; const X = t.x + i, Z = t.z + j, d = world.getDef(X, t.y, Z), o = world.getDef(X, t.y + 1, Z); if (!(d.id === B.grass_block || d.id === B.dirt || d.id === B.dirt_path) || Fest.get(X, t.y, Z) || (o.id !== AIR && o.model !== 'cross')) continue; if (o.id !== AIR) this.abbauen(X, t.y + 1, Z, true); world.setBlock(X, t.y, Z, B.farmland, 7); z++; } if (z) Ton.setzen(Blocks.byName.dirt); else Hud.meldung('Die Hacke braucht Gras oder Erde.', 1800); return; }
    if (WERKZEUG[n] || WAFFEN[n]) { if (WERKZEUG[n] || !WAFFEN[n].v) { Hand.schwung = 1; Hud.meldung(DINGE[n].d + ': ' + DINGE[n].hilfe, 2200); this.warten = 0.8; } return; }
    if (n === 'pfeil') { Hud.meldung('Pfeile brauchen einen Bogen oder eine Armbrust.', 2000); return; }
    if (n === 'hacke') { if ((def.id === B.grass_block || def.id === B.dirt || def.id === B.dirt_path) && !Fest.get(t.x, t.y, t.z)) { const o = world.getDef(t.x, t.y + 1, t.z); if (o.id !== AIR && o.model !== 'cross') return; if (o.id !== AIR) this.abbauen(t.x, t.y + 1, t.z, true); world.setBlock(t.x, t.y, t.z, B.farmland, 7); Ton.setzen(Blocks.byName.dirt); } else if (def.model === 'cross') this.abbauen(t.x, t.y, t.z); else Hud.meldung('Die Hacke braucht Gras oder Erde.', 1800); return; }
    if (n === 'samen') { if (def.id === B.farmland && world.getBlock(t.x, t.y + 1, t.z) === AIR) { world.setBlock(t.x, t.y + 1, t.z, B.wheat, 0); Ton.setzen(Blocks.byName.dirt); } else Hud.meldung('Samen brauchen ein Beet. Das macht die Hacke.', 2200); return; }
    if (n === 'schere') { if (isLeaves(def.id) || def.model === 'cross') this.abbauen(t.x, t.y, t.z); else Hud.meldung('Die Schere ist für Schafe.', 1800); return; }
    if (n === 'eimer') { if (def.liquid) { let q = t; if (world.getMeta(t.x, t.y, t.z) !== 0) q = null; const k = def.id === B.water ? 'wassereimer' : 'lavaeimer'; if (q) { world.setBlock(t.x, t.y, t.z, AIR); S.lager[k] = (S.lager[k] || 0) + 1; Hud.einsortieren(k); Hud.leiste(); Hud.meldung(ding(k).displayName + ' voll!', 1600); Ton.zisch(); } else Hud.meldung('Schöpf dort, wo es ruhig ist.', 1800); } else Hud.meldung('Mit dem Eimer kannst du Wasser schöpfen.', 1800); return; }
    if (n === 'weizen') { Hud.meldung('Halte den Weizen einem Tier hin.', 1800); return; }
    const [x, y, z] = frei; if (!(S.lager[n] > 0)) { alle(/eimer$/.test(n) ? 'Schöpf Nachschub mit dem Eimer.' : 'Nachschub gibt es auf dem Marktplatz!'); return; }
    if (x < 0 || z < 0 || x >= WELT || z >= WELT || y < 1 || y >= CHUNK_H - 2 || Fest.get(x, y, z) || !world.getDef(x, y, z).replaceable) return;
    if (/eimer$/.test(n)) { S.lager[n]--; world.setBlock(x, y, z, n === 'wassereimer' ? B.water : B.lava, 0); Ton.zisch(); }
    else { const m = Mobs.spawnMob(n.slice(3), x + 0.5, y + 0.05, z + 0.5); if (!m) { Hud.meldung('Mehr Tiere passen nicht auf die Insel.'); this.warten = 1; return; } S.lager[n]--; Mobs.herz(m); Ton.tier(m.type); Hud.meldung('Hallo ' + m.def.name + '!', 1800); }
    Hud.leiste(); Speicher.offen = true;
  },
  tuer(x, y, z) { const m = world.getMeta(x, y, z), u = (m & 1) ? y - 1 : y, n = (world.getMeta(x, u, z) & ~1) ^ 2; world.setMeta(x, u, z, n); world.setMeta(x, u + 1, z, n | 1); Speicher.offen = true; Ton.setzen(Blocks.byName.oak_door); this.warten = 0.4; },
  setzen(t, tdef) {
    const name = S.leiste[S.platz], def = Blocks.byName[name]; if (!def || !(istFrei.has(name) || istSpezial.has(name))) { Hud.meldung('Dieser Platz ist leer. Hol dir einen Block aus dem Rucksack.'); return; }
    if (!istFrei.has(name) && !(S.lager[name] > 0)) { this.warten = 1; Hud.meldung(/_ore$/.test(name) ? def.displayName + ' ist alle. Mehr gibt es in der Höhle.' : def.displayName + ' ist alle. Die Werkbank hat mehr davon!'); Ton.daneben(); return; }
    let x = t.x, y = t.y, z = t.z; if (!tdef.replaceable) { const n = DIRS[t.face]; x += n[0]; y += n[1]; z += n[2]; }
    if (y < 1 || y >= CHUNK_H - 2) { Hud.meldung('Höher kann man nicht bauen.'); return; }
    if (x < 0 || z < 0 || x >= WELT || z >= WELT || Fest.get(x, y, z)) return;
    const cur = world.getDef(x, y, z); if (!cur.replaceable || (cur.liquid && def.model !== 'cube')) return;
    let meta = 0; const blick = () => { const f = Player.richtung(); return Math.abs(f[0]) > Math.abs(f[2]) ? (f[0] > 0 ? 1 : 3) : (f[2] > 0 ? 2 : 0); };
    if (def.facing) meta = blick();
    if (name === 'ladder') { if (t.face === FACE_PY || t.face === FACE_NY || !tdef.opaque) { Hud.meldung('Eine Leiter braucht eine Wand.'); this.warten = 0.8; return; } const w = DIRS[t.face]; meta = HDIRS.findIndex(d => d[0] === -w[0] && d[2] === -w[2]); }
    else if (name === 'torch' || name === 'redstone_torch') { if (t.face === FACE_PY || tdef.replaceable) { if (!world.isSolid(x, y - 1, z)) return; } else if (t.face === FACE_NY) return; else { const w = DIRS[t.face]; if (!tdef.opaque) return; meta = 1 + HDIRS.findIndex(d => d[0] === -w[0] && d[2] === -w[2]); } }
    else if (def.model === 'wire' || def.model === 'lever' || name === 'cactus') { if (!world.isSolid(x, y - 1, z)) { Hud.meldung(def.displayName + ' braucht festen Boden.', 1600); this.warten = 0.8; return; } }
    else if (def.model === 'cross') { const u = world.getBlock(x, y - 1, z); if (u !== B.grass_block && u !== B.dirt && !(name === 'dead_bush' && u === B.sand)) { Hud.meldung('Pflanzen brauchen Gras oder Erde.'); this.warten = 0.8; return; } }
    else if (def.interactive === 'bett') { const v = VORNE[meta], X = x - v[0], Z = z - v[1], frei = X >= 0 && Z >= 0 && X < WELT && Z < WELT && world.getDef(X, y, Z).replaceable && !world.getDef(X, y, Z).liquid && !Fest.get(X, y, Z) && !(player.x + player.w > X && player.x - player.w < X + 1 && player.z + player.w > Z && player.z - player.w < Z + 1 && player.y < y + 1 && player.y + player.h > y); if (!frei || !world.isSolid(x, y - 1, z)) { Hud.meldung('Ein Bett braucht zwei freie Plätze hintereinander.', 2200); this.warten = 0.8; return; } }
    else if (def.model === 'door') { if (!world.isSolid(x, y - 1, z) || !world.getDef(x, y + 1, z).replaceable || Fest.get(x, y + 1, z)) return; meta = [2, 1, 3, 0][blick()] << 2; }
    if (def.solid) { const bx = blockBoxes(def, meta), p = player, h = def.model === 'door' ? 2 : 1; const drin = (b) => p.x + p.w > x + b[0] && p.x - p.w < x + b[3] && p.y + p.h > y + b[1] && p.y < y + b[4] * h && p.z + p.w > z + b[2] && p.z - p.w < z + b[5]; if (bx === null ? drin([0, 0, 0, 1, 1, 1]) : bx.some(drin)) return; }
    world.setBlock(x, y, z, def.id, meta); if (def.model === 'door') world.setBlock(x, y + 1, z, def.id, meta | 1); if (def.interactive === 'bett') world.setBlock(x - VORNE[meta][0], y, z - VORNE[meta][1], def.id, meta | 4);
    if (!istFrei.has(name)) { S.lager[name]--; Hud.leiste(); }
    Ton.setzen(def);
  },
  aufheben() { const t = this.ziel; if (!t) return; const n = lagerName(world.getDef(t.x, t.y, t.z).name); if (istFrei.has(n) || istSpezial.has(n)) Hud.inHand(n); }
};

/* ===== Kraefte fuer 60 Sekunden ===== */
const KRAFT = { speed: { name: 'Speed-Trank', taste: 'R', los: 'Speed-Trank: Du flitzt!' }, sprung: { name: 'Super-Sprung-Stiefel', taste: 'G', los: 'Super-Sprung: Hoch hinaus!' }, flug: { name: 'Flug-Modus', taste: 'F', los: 'Du kannst fliegen!' } };
const Kraft = {
  DAUER: 60,
  start(k) {
    if (S.aktiv[k] > 0) { Hud.meldung(KRAFT[k].name + (k === 'sprung' ? ' laufen schon.' : ' läuft schon.')); return; }
    if (!(S.kraft[k] > 0)) { Hud.meldung(KRAFT[k].name + (k === 'sprung' ? ' fehlen' : ' fehlt') + ' noch. Schau auf dem Marktplatz vorbei!'); return; }
    S.kraft[k]--; S.aktiv[k] = this.DAUER; Ton.kraft(); Particles.burst(player.x, player.y + 1, player.z, 40, k === 'speed' ? [0.3, 0.7, 1] : k === 'sprung' ? [1, 0.8, 0.1] : [1, 1, 1], 3);
    if (k === 'flug') { player.vy = 5; player.y += 0.05; }
    const wie = k !== 'flug' ? '' : Input.touch ? ' Grün bringt dich hoch, Lila runter.' : ' Hoch mit Leertaste, runter mit Umschalt.';
    Hud.meldung(KRAFT[k].los + wie, 3500); Hud.kraefte(); Speicher.offen = true;
  },
  update(dt) {
    let neu = false;
    for (const k of ['speed', 'sprung', 'flug']) if (S.aktiv[k] > 0) {
      const v = Math.ceil(S.aktiv[k]); S.aktiv[k] = Math.max(0, S.aktiv[k] - dt); const n = Math.ceil(S.aktiv[k]);
      if (n !== v) { neu = true; if (n <= 5 && n > 0) Ton.tick(); }
      if (n === 0) { Ton.aus(); Hud.meldung(KRAFT[k].name + (k === 'sprung' ? ' sind aufgebraucht.' : k === 'flug' ? ' ist vorbei. Sanfte Landung!' : ' ist aufgebraucht.')); if (k === 'flug') player.sanft = true; }
    }
    if (neu) Hud.kraefte();
  }
};

/* ===== Anzeige im Spiel ===== */
const Hud = {
  t: null, nt: null,
  init() {
    const h = $('leiste'); h.innerHTML = '';
    for (let i = 0; i < 9; i++) { const b = el('button', 'fach', `<img alt="" draggable="false"><span class="anz"></span><span class="nr">${i + 1}</span>`); b.onclick = () => { Ton.klick(); this.waehle(i); }; h.appendChild(b); }
    $('btn-rucksack').onclick = () => Ui.auf('rucksack'); $('btn-tresor').onclick = () => Ui.auf('tresor'); $('btn-laden').onclick = () => Ui.auf('laden'); $('btn-werk').onclick = () => Ui.auf('werkbank'); $('btn-menu').onclick = () => Ui.auf('menu'); $('muenzen').onclick = () => Ui.auf('laden');
    $('btn-musik').onclick = () => { const p = $('musik'); const auf = p.classList.toggle('weg'); if (!auf) { $('meldung').classList.remove('da'); Input.unlock(); if (!Musik.an) Musik.spielen(); } };
    $('m-play').onclick = () => { if (Musik.an) Musik.pause(); else Musik.spielen(); }; $('m-vor').onclick = () => Musik.weiter(1); $('m-zur').onclick = () => Musik.weiter(-1);
    $('m-laut').oninput = (e) => { E.laut = e.target.value / 100; Musik.pegel(); }; $('m-laut').value = E.laut * 100;
    if (App) $('btn-voll').classList.add('weg'); $('btn-voll').onclick = () => this.vollbild(); if (!document.documentElement.requestFullscreen && !document.documentElement.webkitRequestFullscreen) $('btn-voll').classList.add('weg');
    document.addEventListener('pointerdown', (e) => { if (!e.target.closest('#musik') && !e.target.closest('#btn-musik')) $('musik').classList.add('weg'); });
  },
  vollbild(nurAn) { const d = document, r = d.documentElement, an = d.fullscreenElement || d.webkitFullscreenElement; try { const p = an ? (nurAn ? null : (d.exitFullscreen || d.webkitExitFullscreen).call(d)) : (r.requestFullscreen || r.webkitRequestFullscreen).call(r); if (p && p.catch) p.catch(() => {}); } catch (e) { /* geht hier nicht */ } },
  alles() { this.coins(); this.leiste(); this.kraefte(); this.herzen(); },
  // Herzen erscheinen, sobald es etwas zu kaempfen gibt
  herzen() { const h = $('herzen'), da = S.herz < Leben.VOLL || (E.monster && Monster.bewaffnet()), z = Leben.schutz(); h.classList.toggle('weg', !da); if (!da) return; const t = S.herz + '/' + z; if (h.dataset.t === t) return; h.dataset.t = t; let x = ''; for (let i = 0; i < 10; i++) x += `<svg class="ic${S.herz >= i * 2 + 2 ? '' : S.herz === i * 2 + 1 ? ' halb' : ' leer'}"><use href="#i-herz"/></svg>`; h.innerHTML = x + (z ? `<span><svg class="ic"><use href="#i-schild"/></svg>${z}</span>` : ''); h.setAttribute('aria-label', `${S.herz / 2} von 10 Herzen, Schutz ${z}`); },
  rot(w) { if (w === this.rotWort) return; this.rotWort = w; $('k-abbau').lastChild.textContent = w || 'Abbauen'; },
  coins(plus) { const z = Admin.an.coins ? '∞' : S.coins; $('coins').textContent = z; for (const e of document.querySelectorAll('.coins-hier')) e.textContent = z; $('admin-an').classList.toggle('weg', !Admin.offen); if (plus) { const m = $('muenzen'); m.classList.remove('hops'); void m.offsetWidth; m.classList.add('hops'); } },
  leiste() {
    [...$('leiste').children].forEach((b, i) => {
      const n = S.leiste[i], frei = istFrei.has(n), a = S.lager[n] || 0; b.classList.toggle('gew', i === S.platz); b.classList.toggle('alle', !!n && !frei && !a);
      const img = b.querySelector('img'), src = n ? Atlas.getIcon(n) : ''; if (img.dataset.n !== (n || '')) { img.dataset.n = n || ''; if (src) img.src = src; else img.removeAttribute('src'); img.style.visibility = src ? '' : 'hidden'; }
      b.querySelector('.anz').textContent = n && !frei && !BLEIBT.has(n) ? a : ''; b.setAttribute('aria-label', n ? ding(n).displayName : 'Leer');
    });
  },
  wort(w) { $('k-setzen').lastChild.textContent = w || 'Setzen'; const t = $('tipp'); t.textContent = w ? 'Rechte Maustaste: ' + w : ''; t.classList.toggle('weg', !w); },
  reiten() { document.body.classList.toggle('reitet', !!player.reitet); $('k-runter').lastChild.textContent = player.reitet ? 'Absteigen' : 'Runter'; },
  waehle(i) { S.platz = i; this.leiste(); const n = S.leiste[i]; const e = $('blockname'); e.textContent = n ? ding(n).displayName : 'Leer'; e.classList.remove('zeig'); void e.offsetWidth; e.classList.add('zeig'); },
  inHand(n) { const i = S.leiste.indexOf(n); if (i >= 0) { this.waehle(i); return; } S.leiste[S.platz] = n; this.waehle(S.platz); },
  // Gekauftes landet in der Leiste: freier Platz, sonst ein leer gewordener Spezial-Platz, sonst der letzte
  einsortieren(n) { if (S.leiste.includes(n)) return; let i = S.leiste.findIndex(x => !x); if (i < 0) i = S.leiste.findIndex(x => !istFrei.has(x) && !(S.lager[x] > 0)); if (i < 0) i = [8, 7, 6, 5].find(k => istFrei.has(S.leiste[k])); if (i === undefined || i < 0) return; S.leiste[i] = n; },
  kraefte() {
    const h = $('kraefte'); h.innerHTML = '';
    for (const k of ['speed', 'sprung', 'flug']) { const a = Math.ceil(S.aktiv[k]), n = S.kraft[k]; if (!a && !n) continue; const b = el('button', 'kraft ' + k + (a ? ' laeuft' : '') + (a && a <= 5 ? ' knapp' : ''), icon(k) + (a ? `<b class="sek">${a}</b>` : `<b class="menge">${n}</b>`) + `<i class="taste">${KRAFT[k].taste}</i>`); b.setAttribute('aria-label', KRAFT[k].name); b.onclick = () => Kraft.start(k); if (a) b.style.setProperty('--rest', (S.aktiv[k] / Kraft.DAUER * 360) + 'deg'); h.appendChild(b); }
    document.body.classList.toggle('fliegt', S.aktiv.flug > 0);
  },
  meldung(t, ms = 2600) { const m = $('meldung'); m.textContent = t; m.classList.add('da'); clearTimeout(this.t); this.t = setTimeout(() => m.classList.remove('da'), ms); },
  klickhinweis() { const z = Game.spielt() && !Input.touch && !Input.locked && !Input.ziehen; $('klick').classList.toggle('weg', !z); }
};

/* ===== Fenster (Tresor, Laden, Rucksack, Menue) ===== */
const Ui = {
  offen: null, selbst: false,
  auf(n) {
    if (Ui.offen === n) return; Ui.zu(true); $('meldung').classList.remove('da'); Ui.offen = n; Input.leer(); Input.unlock(); $('musik').classList.add('weg'); $('f-' + n).classList.remove('weg'); Interaction.verstecken(); Ton.klick();
    if (n === 'tresor') Tresor.anfang(); if (n === 'laden') Laden.malen(); if (n === 'rucksack') Rucksack.malen(); if (n === 'menu') Menue.malen(); if (n === 'werkbank') Werkbank.malen(); if (n === 'admin') Admin.malen();
    Musik.pegel(); Hud.klickhinweis();
  },
  zu(still) {
    if (!Ui.offen) return; if (Ui.offen === 'tresor') Tresor.stopp(); $('f-' + Ui.offen).classList.add('weg'); Ui.offen = null; Musik.pegel(); Hud.alles();
    if (!still) { Ton.klick(); Input.leer(); if (Game.zustand === 'spiel') { Input.lock(); Speicher.sichern(); } } Hud.klickhinweis();
  },
  init() { for (const b of document.querySelectorAll('[data-zu]')) b.onclick = () => Ui.zu(); for (const b of document.querySelectorAll('[data-auf]')) b.onclick = () => Ui.auf(b.dataset.auf); }
};

/* ===== Aufgabenkapitel: je mehr geloest, desto mehr ist jede Aufgabe wert ===== */
const Kapitel = {
  PRO: 15, START: 10, JE_KAPITEL: 2, STUFE: 5, // alle 3 geloesten Aufgaben einer Runde +5, jedes Kapitel startet 2 Coins hoeher
  THEMEN: [['Einmaleins', 'mal'], ['Geteilt', 'geteilt'], ['Plus bis 1000', 'plus'], ['Minus bis 1000', 'minus'], ['Lücken füllen', 'luecke'], ['Alles gemischt', null]],
  nr() { return floor(S.geloest / this.PRO); },
  thema(k = this.nr()) { return this.THEMEN[k % this.THEMEN.length]; },
  noch() { return this.PRO - S.geloest % this.PRO; },
  basis(k = this.nr()) { return this.START + this.JE_KAPITEL * k; },
  wert(richtig) { return this.basis() + this.STUFE * floor(richtig / 3); }
};

/* ===== Der 45-Sekunden-Blitz-Tresor ===== */
const Rechnen = {
  zuletzt: [], reihen: [2, 3, 3, 4, 4, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10],
  z(a, b) { return a + floor(Math.random() * (b - a + 1)); },
  w(l) { return l[floor(Math.random() * l.length)]; },
  mal() { const a = this.w(this.reihen), b = this.w(this.reihen); return { v: `${a} × ${b} =`, n: '', l: a * b }; },
  geteilt() { const a = this.w(this.reihen), b = this.w(this.reihen); return { v: `${a * b} : ${a} =`, n: '', l: b }; },
  plus() { const a = this.z(11, 85) * 10; let b = this.z(2, (1000 - a) / 10) * 10; if (Math.random() < 0.3) b = this.z(1, floor((1000 - a) / 100)) * 100; if (Math.random() < 0.55 && a % 100 + b % 100 > 100) b -= b % 100 - (100 - a % 100); if (b < 10) b = 10; return { v: `${a} + ${b} =`, n: '', l: a + b }; },
  minus() { const a = this.z(20, 100) * 10; let b = this.z(2, a / 10 - 5) * 10; if (Math.random() < 0.3) b = this.z(1, floor((a - 10) / 100)) * 100; if (Math.random() < 0.55 && b % 100 > a % 100) b -= b % 100 - a % 100; if (b < 10) b = 10; return { v: `${a} - ${b} =`, n: '', l: a - b }; },
  luecke() { const c = Math.random() < 0.6 ? this.z(3, 10) * 100 : this.z(5, 19) * 50, l = this.z(2, Math.min(40, c / 10 - 5)) * 10; return Math.random() < 0.72 ? { v: `${c - l} +`, n: `= ${c}`, l } : { v: `${c} -`, n: `= ${c - l}`, l }; },
  text(a) { return `${a.v} ${a.l} ${a.n}`.trim(); },
  neu(art) {
    // Was beim letzten Mal schwer war, kommt oefter dran
    const f = Object.keys(S.fehler); if (f.length && Math.random() < 0.22) { const a = S.fehler[this.w(f)]; if (a && !this.zuletzt.includes(this.text(a))) return this.merk({ v: a.v, n: a.n, l: a.l }); }
    for (let i = 0; i < 30; i++) { const r = Math.random(), a = art && Math.random() < 0.6 ? this[art]() : r < 0.42 ? this.mal() : r < 0.68 ? this.geteilt() : r < 0.79 ? this.plus() : r < 0.9 ? this.minus() : this.luecke(); if (!this.zuletzt.includes(this.text(a))) return this.merk(a); }
    return this.mal();
  },
  merk(a) { this.zuletzt.push(this.text(a)); if (this.zuletzt.length > 14) this.zuletzt.shift(); return a; }
};
const Tresor = {
  ZEIT: 45, laeuft: false, haelt: false, rest: 0, eingabe: '', a: null, richtig: 0, verdient: 0, falsch: [], spaeter: [], raf: 0, kapStart: 0,
  init() {
    const n = $('num'); for (const t of ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'weg', '0', 'ok']) { const b = el('button', t === 'ok' ? 'ok' : t === 'weg' ? 'loe' : '', t === 'ok' ? icon('haken') : t === 'weg' ? icon('zurueck') : t); b.setAttribute('aria-label', t === 'ok' ? 'Fertig' : t === 'weg' ? 'Löschen' : t); b.addEventListener('pointerdown', (e) => { e.preventDefault(); this.druck(t); b.classList.add('gedr'); setTimeout(() => b.classList.remove('gedr'), 110); }); n.appendChild(b); }
    const z = $('zeit'); for (let i = 0; i < 45; i++) z.appendChild(el('i'));
    $('t-los').onclick = () => this.los(); $('t-noch').onclick = () => this.los(); $('t-laden').onclick = () => Ui.auf('laden');
    $('t-loesung').addEventListener('pointerdown', () => { if (this.haelt && performance.now() - this.seit > 700) this.weiter(); });
  },
  seite(n) { for (const s of ['anfang', 'runde', 'ende']) $('t-' + s).classList.toggle('weg', s !== n); },
  anfang() { this.stopp(); this.seite('anfang'); this.kapitel($('t-kapitel')); $('t-start').textContent = Kapitel.basis(); $('t-rekord').textContent = S.rekord ? `Dein Rekord: ${S.rekord} richtige Aufgaben` : 'Noch kein Rekord. Zeit, das zu ändern!'; },
  kapitel(e) { const k = Kapitel.nr(), n = Kapitel.noch(), g = Kapitel.PRO - n; e.innerHTML = `<b>Kapitel ${k + 1}: ${Kapitel.thema()[0]}</b><span class="balken"><i style="width:${g / Kapitel.PRO * 100}%"></i></span><span>Noch ${n} ${n === 1 ? 'Aufgabe' : 'Aufgaben'} bis Kapitel ${k + 2}. Dort startet jede Aufgabe bei ${Kapitel.basis(k + 1)} Coins.</span>`; },
  stopp() { this.laeuft = this.haelt = false; cancelAnimationFrame(this.raf); clearTimeout(this.tm); },
  los() { this.stopp(); Ton.kraft(); this.laeuft = true; this.rest = this.ZEIT; this.richtig = this.verdient = 0; this.kapStart = Kapitel.nr(); this.falsch = []; this.spaeter = []; this.seite('runde'); this.naechste(); this.letzt = performance.now(); this.takt(); },
  takt() {
    if (!this.laeuft) return; const n = performance.now(), v = Math.ceil(this.rest); if (!this.haelt) this.rest -= Math.min(0.25, (n - this.letzt) / 1000); this.letzt = n;
    const s = Math.max(0, Math.ceil(this.rest)); if (s !== v || !this.gemalt) { this.gemalt = true; $('t-sek').textContent = s; [...$('zeit').children].forEach((e, i) => e.classList.toggle('leer', i >= s)); $('t-runde').classList.toggle('knapp', s <= 10); if (s <= 5 && s > 0 && s !== v) Ton.tick(); }
    if (this.rest <= 0) { if (this.eingabe && +this.eingabe === this.a.l) this.treffer(); this.ende(); return; }
    this.raf = requestAnimationFrame(() => this.takt());
  },
  naechste() {
    const r = this.spaeter.find(x => x.ab <= this.nr); if (r) { this.spaeter.splice(this.spaeter.indexOf(r), 1); this.a = r.a; } else this.a = Rechnen.neu(Kapitel.thema()[1]);
    this.nr = (this.nr || 0) + 1; this.eingabe = ''; this.gemalt = false; $('t-vor').textContent = this.a.v; $('t-nach').textContent = this.a.n; $('t-aufgabe').classList.toggle('lang', !!this.a.n); this.malen();
  },
  malen() { const e = $('t-ein'); e.textContent = this.eingabe || '?'; e.classList.toggle('frei', !this.eingabe); $('t-verdient').textContent = '+' + this.verdient; $('t-wert').textContent = Kapitel.wert(this.richtig); const d = this.richtig % 3; [...$('t-serie').children].forEach((k, i) => k.classList.toggle('an', i < d)); $('t-gleich').textContent = `noch ${3 - d} bis ${Kapitel.wert(this.richtig + 3 - d)}`; },
  druck(t) { if (!this.laeuft) return; if (this.haelt) { if (performance.now() - this.seit > 700) this.weiter(); return; } if (t === 'ok') { this.pruefen(); return; } if (t === 'weg') this.eingabe = this.eingabe.slice(0, -1); else if (this.eingabe.length < 4) this.eingabe = (this.eingabe === '0' ? '' : this.eingabe) + t; Ton.klick(); this.malen(); },
  taste(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return false; const m = /^(?:Digit|Numpad)([0-9])$/.exec(e.code);
    if (this.laeuft) { if (m) this.druck(m[1]); else if (e.key === 'Enter') { if (!e.repeat) this.druck('ok'); } else if (e.key === 'Backspace') this.druck('weg'); else if (e.key === 'Tab') { /* gesperrt */ } else return false; e.preventDefault(); return true; }
    return false;
  },
  treffer() {
    const c = Kapitel.wert(this.richtig), alt = Kapitel.nr(); this.richtig++; S.geloest++; S.coins += c; this.verdient += c; Hud.coins(true); Ton.muenze(); const neu = Kapitel.wert(this.richtig), kap = Kapitel.nr() > alt; if (neu > c) Ton.kombo();
    const k = Rechnen.text(this.a); if (S.fehler[k]) { if (--S.fehler[k].n2 <= 0) delete S.fehler[k]; }
    const p = $('t-plus'); p.textContent = kap ? `Kapitel ${Kapitel.nr() + 1}! Jetzt ${neu} pro Aufgabe` : neu > c ? `+${c}  Ab jetzt ${neu} pro Aufgabe!` : '+' + c; p.classList.toggle('kombo', neu > c); p.classList.remove('flieg'); void p.offsetWidth; p.classList.add('flieg');
  },
  pruefen() {
    if (!this.eingabe) return;
    if (+this.eingabe === this.a.l) { this.treffer(); this.naechste(); return; }
    // Daneben: Uhr haelt an, richtige Loesung zeigen, Aufgabe kommt spaeter wieder
    Ton.daneben(); const k = Rechnen.text(this.a); if (!this.falsch.includes(k)) this.falsch.push(k); this.spaeter.push({ a: this.a, ab: this.nr + 2 });
    S.fehler[k] = { v: this.a.v, n: this.a.n, l: this.a.l, n2: 2 }; const alle = Object.keys(S.fehler); if (alle.length > 24) delete S.fehler[alle[0]];
    this.haelt = true; this.seit = performance.now(); $('t-richtig').textContent = k; $('t-loesung').classList.remove('weg'); this.malen(); this.tm = setTimeout(() => this.weiter(), 2600);
  },
  weiter() { clearTimeout(this.tm); if (!this.haelt) return; this.haelt = false; $('t-loesung').classList.add('weg'); this.letzt = performance.now(); if (this.laeuft) this.naechste(); },
  ende() {
    this.stopp(); $('t-loesung').classList.add('weg'); const neu = this.richtig > S.rekord; if (neu) S.rekord = this.richtig; this.seite('ende'); if (this.richtig) Ton.kombo();
    $('t-summe').textContent = this.verdient; $('t-anz').textContent = this.richtig === 1 ? '1 Aufgabe richtig' : `${this.richtig} Aufgaben richtig`; $('t-neu').classList.toggle('weg', !neu || !this.richtig);
    const l = $('t-ueben'); l.innerHTML = ''; $('t-uebenbox').classList.toggle('weg', !this.falsch.length); for (const f of this.falsch.slice(0, 6)) { const s = el('span'); s.textContent = f; l.appendChild(s); }
    this.kapitel($('t-kapitel2')); $('t-kapneu').classList.toggle('weg', Kapitel.nr() <= this.kapStart); $('t-kapneu').textContent = `Kapitel ${this.kapStart + 1} geschafft!`;
    Speicher.sichern();
  }
};

/* ===== Laden ===== */
const WAREN = [
  { id: 'glass', name: 'Glas', dazu: '16 Blöcke', preis: 30, block: 'glass', menge: 16 },
  { id: 'torch', name: 'Fackeln', dazu: '12 Stück', preis: 30, block: 'torch', menge: 12 },
  { id: 'steine', name: 'Bunte Noppensteine', dazu: '7 Farben, je 4 Stück', preis: 40, block: 'stein_rot', kiste: Object.keys(NOPPEN).map(k => 'stein_' + k), menge: 4 },
  { id: 'glowstone', name: 'Leucht-Blöcke', dazu: '8 Blöcke, hell wie am Tag', preis: 40, block: 'glowstone', menge: 8 },
  { id: 'laterne', name: 'Kürbis-Laternen', dazu: '6 Stück, grinsen im Dunkeln', preis: 40, block: 'jack_o_lantern', menge: 6 },
  { id: 'gold', name: 'Gold-Blöcke', dazu: '8 Blöcke', preis: 60, block: 'gold_block', menge: 8 },
  { id: 'edel', name: 'Edelstein-Kiste', dazu: 'Smaragd, Lasur, Eisen, Vulkanglas, je 4', preis: 80, block: 'emerald_block', kiste: ['emerald_block', 'lapis_block', 'iron_block', 'obsidian'], menge: 4 },
  { id: 'diamant', name: 'Diamant-Blöcke', dazu: '8 Blöcke', preis: 90, block: 'diamond_block', menge: 8 },
  { id: 'speed', name: 'Speed-Trank', dazu: '60 Sekunden flitzen', preis: 40, kraft: 'speed' },
  { id: 'sprung', name: 'Super-Sprung-Stiefel', dazu: '60 Sekunden riesig springen', preis: 50, kraft: 'sprung' },
  { id: 'flug', name: 'Flug-Modus', dazu: '60 Sekunden fliegen', preis: 120, kraft: 'flug' },
  { id: 'rumms', name: 'Rumms-Kisten', dazu: '3 Stück. Zünden und weglaufen!', preis: 50, block: 'tnt', menge: 3 },
  { id: 'strom', name: 'Strom-Baukasten', dazu: '3 Lampen, 2 Schalter, 10 Kabel', preis: 50, block: 'redstone_lamp', set: { redstone_lamp: 3, lever: 2, redstone_wire: 10 } },
  { id: 'tiere', name: 'Tier-Eier', dazu: 'Schwein, Kuh, Schaf und Huhn', preis: 60, block: 'ei_pig', kiste: ['ei_pig', 'ei_cow', 'ei_sheep', 'ei_chicken'], menge: 1 },
  { id: 'hacke', name: 'Diamant-Spitzhacke', dazu: 'Baut 9 Blöcke auf einmal ab. Für immer deine!', preis: 120, block: 'spitzhacke', menge: 1, einmal: true }
];
for (const w of WAREN) w.art = { speed: 'essen', sprung: 'essen', flug: 'essen', rumms: 'technik', strom: 'technik', tiere: 'tiere', hacke: 'werkzeug' }[w.id] || 'bloecke';
// Alles, was die Werkbank zusaetzlich baut. Preise wie auf dem Marktplatz: 30 bis 120 Coins
const KATALOG = WAREN.slice(), PREIS5 = [30, 40, 60, 80, 120];
{
  const K = (art, block, preis, dazu, menge = 1, o = {}) => KATALOG.push(Object.assign({ id: block, art, block, preis, dazu, menge, name: ding(block).displayName, einmal: BLEIBT.has(block) }, o));
  STUFE.forEach((s, i) => K('waffen', 'schwert_' + s, PREIS5[i], `Stärke ${WAFFEN['schwert_' + s].kraft}` + (i === 4 ? ', trifft alle ringsum' : '')));
  K('waffen', 'schleuder', 30, 'Stärke 3, Kiesel gehen nie aus'); K('waffen', 'bogen', 60, 'Stärke 7, mit 10 Pfeilen', 1, { set: { bogen: 1, pfeil: 10 } }); K('waffen', 'armbrust', 100, 'Stärke 13, mit 10 Pfeilen', 1, { set: { armbrust: 1, pfeil: 10 } }); K('waffen', 'pfeil', 30, '20 Stück', 20); K('waffen', 'schneeball', 30, '20 Stück, bremsen Monster', 20); K('waffen', 'zielscheibe', 30, 'Zum Üben mit Pfeil und Kiesel'); K('waffen', 'puppe', 30, 'Zum Üben mit dem Schwert');
  const RP = { leder: [30, 40, 30, 30], eisen: [50, 70, 60, 50], gold: [70, 90, 80, 70], diamant: [100, 120, 110, 100] };
  for (const m of Object.keys(RSTOFF)) Object.keys(TEIL).forEach((t, i) => K('ruestung', t + '_' + m, RP[m][i], 'Schutz ' + RSTOFF[m][2][i])); K('ruestung', 'schild', 60, 'Schutz 3');
  STUFE.forEach((s, i) => { if (i < 4) K('werkzeug', 'spitz_' + s, PREIS5[i], 'Für Stein und Erz' + ['', ', schneller', ', 3 auf einmal', ', 5 auf einmal'][i]); });
  STUFE.forEach((s, i) => K('werkzeug', 'axt_' + s, PREIS5[i], ['Für Holz', 'Für Holz, schneller', 'Fällt den ganzen Stamm', 'Fällt den ganzen Baum', 'Fällt den Baum, pflanzt neu'][i]));
  STUFE.forEach((s, i) => K('werkzeug', 'schaufel_' + s, PREIS5[i], 'Für Erde und Sand' + ['', ', schneller', ', 3 auf einmal', ', 5 auf einmal', ', 9 auf einmal'][i]));
  K('werkzeug', 'hacke_stein', 40, '3 Beete auf einmal'); K('werkzeug', 'hacke_gold', 80, '5 Beete auf einmal'); K('werkzeug', 'hacke_diamant', 120, '9 Beete auf einmal');
  for (const k of Object.keys(BETTEN)) K('moebel', 'bett_' + k, 60, 'Nachts schlafen, morgens fit');
  for (const [n, p, d, m] of [['tisch', 30, 'Für Kakao und Karten'], ['stuhl', 30, '2 Stück zum Hinsetzen', 2], ['sessel', 40, 'Zum Hinsetzen'], ['sofa', 50, '2 Teile, passen aneinander', 2], ['schrank', 40, 'Für alles, was rumliegt'], ['kommode', 30, 'Drei Schubladen'], ['computer', 80, 'Piept und denkt'], ['fernseher', 80, 'Lässt sich einschalten'], ['klavier', 80, 'Spielt ein echtes Lied'], ['kuehlschrank', 50, 'Mit Leylas Pudding'], ['herd', 50, 'Brutzelt'], ['spuele', 40, 'Mit Wasserhahn'], ['badewanne', 60, 'Reinsetzen und blubbern'], ['toilette', 40, 'Spülung geht wirklich'], ['waschbecken', 40, 'Hände waschen'], ['kamin', 60, 'Leuchtet und knistert']]) K('moebel', n, p, d, m || 1);
  for (const [n, p, d, m] of [['stehlampe', 40, '2 Stück, sehr hell', 2], ['laterne', 30, '4 Stück', 4], ['kerzen', 30, '3 Leuchter', 3], ['trampolin', 60, 'Drauf und boing!'], ['treppe', 30, '8 Stück', 8], ['steintreppe', 30, '8 Stück', 8], ['stufe', 30, '8 Stück', 8], ['zaun', 30, '10 Stück', 10], ['blumentopf', 30, '3 Stück', 3], ['pokal', 120, 'Zeigt deinen Rekord']]) K('deko', n, p, d, m || 1);
  K('deko', 'teppich_rot', 40, '4 Farben, je 6 Stück', 6, { id: 'teppiche', name: 'Teppiche', kiste: ['teppich_rot', 'teppich_blau', 'teppich_gelb', 'teppich_rosa'] });
  for (const [n, p, m] of [['apfel', 30, 6], ['karotte', 30, 6], ['melone', 30, 6], ['keks', 30, 12], ['baklava', 40, 6], ['pizza', 40, 5], ['doener', 50, 5], ['herztrank', 60, 3]]) K('essen', n, p, `${m} Stück, je ${ESSEN[n] === 20 ? 'alle Herzen' : ESSEN[n] / 2 + (ESSEN[n] === 2 ? ' Herz' : ' Herzen')}`, m);
  K('essen', 'brot', 30, '4 Stück, je 15 Sekunden Speed', 4); K('essen', 'weizen', 30, '10 Stück, zum Füttern', 10);
  for (const [n, p] of [['iron_block', 50], ['emerald_block', 70], ['lapis_block', 60], ['coal_block', 40], ['redstone_block', 50], ['obsidian', 60]]) K('bloecke', n, p, '8 Blöcke', 8);
  K('bloecke', 'coal_ore', 50, 'Alle 7 Erze, je 2 Stück', 2, { id: 'erze', name: 'Erz-Kiste', kiste: ['coal_ore', 'iron_ore', 'gold_ore', 'redstone_ore', 'lapis_ore', 'emerald_ore', 'diamond_ore'] });
  K('technik', 'redstone_lamp', 40, '4 Stück', 4); K('technik', 'redstone_wire', 30, '16 Stück', 16); K('technik', 'lever', 30, '4 Stück', 4); K('technik', 'redstone_torch', 30, '4 Stück', 4); K('technik', 'wassereimer', 30, '2 Stück', 2); K('technik', 'lavaeimer', 40, '2 Stück', 2);
  for (const [n, d] of [['ei_pig', 'Lässt sich reiten'], ['ei_cow', 'Lässt sich reiten'], ['ei_sheep', 'Reiten und scheren'], ['ei_chicken', 'Gackert']]) K('tiere', n, 30, d);
}
const Laden = {
  inhalt: (w) => w.set || (w.kiste ? Object.fromEntries(w.kiste.map(n => [n, w.menge])) : { [w.block]: w.menge }),
  spruch(t) { $('l-spruch').textContent = t; },
  malen(leise) {
    if (!leise) this.spruch(S.coins >= 120 ? 'Oh my George! Du bist ja reich!' : S.coins >= 30 ? 'Na, was darf es sein?' : 'Ohne Coins kein Kram. Ab zum Tresor!');
    Hud.coins(); Begleiter.karten($('l-addons'));
    const h = $('l-waren'); h.innerHTML = '';
    for (const w of WAREN) h.appendChild(this.karte(w, (w, k) => this.kaufen(w, k)));
  },
  karte(w, kaufen) {
    const fehlt = Admin.an.coins ? 0 : w.preis - S.coins, hat = w.kraft ? S.kraft[w.kraft] : w.einmal ? S.lager[w.block] || 0 : Object.keys(this.inhalt(w)).reduce((a, n) => a + (S.lager[n] || 0), 0), habe = w.einmal && hat;
    const k = el('div', 'ware' + (fehlt > 0 && !habe ? ' teuer' : ''), `<div class="bild">${w.kraft ? `<span class="kr ${w.kraft}">${icon(w.kraft)}</span>` : w.kiste || w.set ? Object.keys(this.inhalt(w)).slice(0, 4).map(n => `<img class="viele" alt="" src="${Atlas.getIcon(n)}">`).join('') : `<img alt="" src="${Atlas.getIcon(w.block)}">`}</div><div class="was"><b>${w.name}</b><span>${w.dazu}</span>${hat ? `<em>${habe ? 'Gehört dir' : 'Du hast ' + hat}</em>` : ''}</div>`);
    const b = el('button', 'kauf', fehlt > 0 ? `<small>noch ${fehlt}</small>${icon('coin')}${w.preis}` : `${icon('coin')}${w.preis}`); b.setAttribute('aria-label', `${w.name} für ${w.preis} Coins kaufen`); b.onclick = () => kaufen(w, k); if (!habe) k.appendChild(b); return k;
  },
  geben(w) { if (!Admin.an.coins) S.coins -= w.preis; if (w.kraft) S.kraft[w.kraft]++; else { const i = this.inhalt(w); for (const n of Object.keys(i)) { S.lager[n] = (S.lager[n] || 0) + i[n]; if (RUESTUNG[n]) { const p = RUESTUNG[n].platz, a = RUESTUNG[S.ruestung[p]]; if (!a || a.schutz < RUESTUNG[n].schutz) S.ruestung[p] = n; } } for (const n of Object.keys(i).filter(n => !RUESTUNG[n]).slice(0, w.id === 'steine' || w.id === 'erze' || w.id === 'teppiche' ? 1 : 4)) Hud.einsortieren(n); } },
  kaufen(w, karte) {
    if (!Admin.an.coins && S.coins < w.preis) { Ton.daneben(); this.spruch(`Da fehlen noch ${w.preis - S.coins} Coins. Der Tresor wartet!`); karte.classList.remove('wackel'); void karte.offsetWidth; karte.classList.add('wackel'); return; }
    this.geben(w); Ton.muenze(); Hud.alles(); this.spruch(w.kraft ? (Input.touch ? 'Oben links antippen, dann geht es los!' : `Mit Taste ${KRAFT[w.kraft].taste} geht es los!`) : w.kiste || w.set ? 'Liegt alles im Rucksack bei „Meine Sachen“!' : 'Gekauft! Liegt in deiner Leiste.'); this.malen(true); Speicher.offen = true;
  }
};

/* ===== Rucksack ===== */
const Rucksack = {
  seite: 'sachen', NAMEN: { sachen: 'Meine Sachen', natur: 'Natur', bauen: 'Bauen', bunt: 'Bunt', garten: 'Garten', ruestung: 'Rüstung' },
  malen(oben) {
    const kachel = (n, a) => { const d = ding(n), b = el('button', 'kachel' + (S.leiste[S.platz] === n ? ' gew' : ''), `<img alt="" src="${Atlas.getIcon(n)}"><span>${d.displayName}</span>${a === undefined || BLEIBT.has(n) ? '' : `<b>${a}</b>`}`); b.onclick = () => { Ton.klick(); S.leiste[S.platz] = n; Hud.leiste(); Hud.waehle(S.platz); this.malen(); Speicher.offen = true; }; return b; };
    const t = $('r-reiter'), f = $('r-inhalt'), l = $('r-leiste'); t.innerHTML = f.innerHTML = l.innerHTML = '';
    for (const k of Object.keys(this.NAMEN)) { const b = el('button', k === this.seite ? 'an' : '', this.NAMEN[k]); b.onclick = () => { this.seite = k; Ton.klick(); this.malen(true); }; t.appendChild(b); }
    $('r-figur').classList.toggle('weg', this.seite !== 'ruestung'); if (this.seite === 'ruestung') { this.ruestung(f, l, oben); return; }
    const liste = this.seite === 'sachen' ? SPEZIAL.filter(n => S.lager[n] > 0 && !RUESTUNG[n]) : GRUPPEN[this.seite]; for (const n of liste) f.appendChild(kachel(n, this.seite === 'sachen' ? S.lager[n] : undefined));
    const h = DINGE[S.leiste[S.platz]]; $('r-text').textContent = !liste.length ? 'Noch leer. Spezial-Sachen gibt es an der Werkbank, auf dem Marktplatz, in Schatztruhen und in der Höhle.' : liste.includes(S.leiste[S.platz]) && h && h.hilfe ? h.d + ': ' + h.hilfe : this.seite === 'sachen' ? 'Gekauft, gefunden oder gebastelt.' : 'Davon hast du unendlich viele.'; if (oben) f.parentElement.scrollTop = 0;
    this.fuss(l);
  },
  // Anprobe: Figur links, eigene Ruestung rechts
  ruestung(f, l, oben) {
    const hat = Object.keys(RUESTUNG).filter(n => S.lager[n] > 0); $('r-text').textContent = hat.length ? `Antippen zum An- und Ausziehen. Dein Schutz: ${Leben.schutz()} von 20.` : 'Noch keine Rüstung. An der Werkbank gibt es Helme, Panzer, Hosen, Stiefel und einen Schild.';
    for (const n of hat) { const an = S.ruestung[RUESTUNG[n].platz] === n, b = el('button', 'kachel' + (an ? ' gew' : ''), `<img alt="" src="${Atlas.getIcon(n)}"><span>${ding(n).displayName}</span><small>${an ? 'Angezogen' : 'Schutz ' + RUESTUNG[n].schutz}</small>`); b.setAttribute('aria-pressed', an); b.onclick = () => { Leben.anziehen(n); this.malen(); }; f.appendChild(b); }
    this.figur($('r-figur')); if (oben) f.parentElement.scrollTop = 0; this.fuss(l);
  },
  figur(cv) { // Can als Blockfigur mit dem, was er anhat
    const x = cv.getContext('2d'), R = S.ruestung, q = (a, b, w, h, c) => { x.fillStyle = c; x.fillRect(a, b, w, h); }, hell = (c, k) => { const v = hexToRgb(c).map(i => Math.round(Math.min(1, i * k) * 255)); return `rgb(${v})`; }; x.clearRect(0, 0, 24, 36);
    const teil = (a, b, w, h, c) => { q(a, b, w, h, c); q(a, b, w, 1, hell(c, 1.2)); q(a + w - 1, b, 1, h, hell(c, 0.8)); };
    teil(8, 2, 8, 8, '#ffd23a'); q(8, 1, 8, 3, '#5a3a1e'); q(9, 0, 5, 1, '#5a3a1e'); q(10, 6, 1, 1, '#1b2230'); q(13, 6, 1, 1, '#1b2230'); q(10, 8, 4, 1, '#1b2230'); teil(7, 11, 10, 11, '#d8231f'); teil(3, 11, 4, 10, '#d8231f'); teil(17, 11, 4, 10, '#d8231f'); q(3, 20, 4, 2, '#ffd23a'); q(17, 20, 4, 2, '#ffd23a'); teil(7, 22, 5, 12, '#5f86ab'); teil(12, 22, 5, 12, '#5f86ab');
    const c = (k) => RUESTUNG[R[k]] && RUESTUNG[R[k]].farbe; if (R.beine) { teil(7, 22, 5, 8, c('beine')); teil(12, 22, 5, 8, c('beine')); } if (R.fuesse) { teil(6, 30, 6, 5, c('fuesse')); teil(12, 30, 6, 5, c('fuesse')); } if (R.brust) { teil(7, 11, 10, 11, c('brust')); teil(2, 10, 5, 5, c('brust')); teil(17, 10, 5, 5, c('brust')); q(11, 13, 2, 7, hell(c('brust'), 0.75)); } if (R.kopf) { teil(7, 0, 10, 5, c('kopf')); q(7, 5, 2, 5, c('kopf')); q(15, 5, 2, 5, hell(c('kopf'), 0.85)); } if (R.schild) { teil(0, 15, 8, 9, '#c8ced6'); q(1, 16, 6, 7, '#1f64c8'); q(2, 18, 4, 3, '#ffc81e'); }
  },
  fuss(l) {
    S.leiste.forEach((n, i) => { const b = el('button', 'fach' + (i === S.platz ? ' gew' : ''), n ? `<img alt="" src="${Atlas.getIcon(n)}">` : ''); b.setAttribute('aria-label', 'Platz ' + (i + 1)); b.onclick = () => { Ton.klick(); Hud.waehle(i); this.malen(); }; l.appendChild(b); });
  }
};

/* ===== Werkbank: aus Funden wird etwas ===== */
const REZEPTE = [
  { aus: 'torch', n: 4, braucht: { coal_ore: 1 } }, { aus: 'glass', n: 4, braucht: { coal_ore: 1 }, frei: ['sand'] }, { aus: 'brot', n: 1, braucht: { weizen: 3 } }, { aus: 'jack_o_lantern', n: 1, braucht: { torch: 1 }, frei: ['pumpkin'] },
  { aus: 'gold_block', n: 1, braucht: { gold_ore: 3 } }, { aus: 'diamond_block', n: 1, braucht: { diamond_ore: 3 } }, { aus: 'iron_block', n: 1, braucht: { iron_ore: 3 } }, { aus: 'emerald_block', n: 1, braucht: { emerald_ore: 3 } }, { aus: 'lapis_block', n: 1, braucht: { lapis_ore: 3 } }, { aus: 'coal_block', n: 1, braucht: { coal_ore: 3 } }, { aus: 'redstone_block', n: 1, braucht: { redstone_ore: 3 } },
  { aus: 'redstone_wire', n: 6, braucht: { redstone_ore: 1 } }, { aus: 'lever', n: 1, braucht: { redstone_ore: 1 }, frei: ['cobblestone'] }, { aus: 'redstone_lamp', n: 2, braucht: { redstone_ore: 1, glowstone: 1 } }, { aus: 'redstone_torch', n: 1, braucht: { redstone_ore: 1, torch: 1 } }
];
const Werkbank = {
  seite: 'waffen', NAMEN: { waffen: 'Waffen', ruestung: 'Rüstung', werkzeug: 'Werkzeug', moebel: 'Möbel', deko: 'Wohnen', essen: 'Essen & Tränke', bloecke: 'Blöcke', technik: 'Technik', tiere: 'Tiere', gratis: 'Gratis', funde: 'Aus Funden' },
  auf(n) { this.seite = n; Ui.auf('werkbank'); },
  malen(text) {
    Hud.coins(); const h = $('w-liste'), t = $('w-reiter'), links = t.scrollLeft; h.innerHTML = t.innerHTML = '';
    for (const k of Object.keys(this.NAMEN)) { const b = el('button', k === this.seite ? 'an' : '', this.NAMEN[k]); b.onclick = () => { this.seite = k; Ton.klick(); this.malen(); h.parentElement.scrollTop = 0; const v = t.children[Object.keys(this.NAMEN).indexOf(k)]; t.scrollLeft = v.offsetLeft - t.clientWidth / 2 + v.offsetWidth / 2; }; t.appendChild(b); } t.scrollLeft = links;
    $('w-text').textContent = text || (this.seite === 'funde' ? 'Aus deinen Funden aus der Höhle und vom Beet wird hier etwas Neues, ganz ohne Coins.' : this.seite === 'waffen' ? 'Mit der ersten Waffe kommen nachts und in der Höhle Monster. Rund um die Hütte bleibt es ruhig.' : this.seite === 'ruestung' ? 'Wird gleich angezogen, wenn sie besser ist. Wechseln geht im Rucksack bei „Rüstung“.' : 'Such dir etwas aus. Coins gibt es im Tresor.');
    if (this.seite === 'gratis') { $('w-text').textContent = text || 'Das alles gibt es umsonst und unbegrenzt.'; this.gratis(h); return; }
    if (this.seite === 'funde') { this.funde(h); return; }
    for (const w of KATALOG) if (w.art === this.seite) h.appendChild(Laden.karte(w, (w, k) => this.kaufen(w, k)));
  },
  kaufen(w, karte) {
    if (!Admin.an.coins && S.coins < w.preis) { Ton.daneben(); $('w-text').textContent = `Dafür fehlen noch ${w.preis - S.coins} Coins. Der Tresor wartet!`; karte.classList.remove('wackel'); void karte.offsetWidth; karte.classList.add('wackel'); return; }
    Laden.geben(w); Ton.setzen(Blocks.byName.oak_planks); Ton.muenze(0.1); Hud.alles(); Speicher.offen = true; const n = w.block, y = $('w-liste').parentElement.scrollTop;
    this.malen(w.name + (w.kraft ? ' ist fertig! Oben links antippen.' : RUESTUNG[n] ? (S.ruestung[RUESTUNG[n].platz] === n ? ' ist fertig und angezogen!' : ' ist fertig! Anziehen geht im Rucksack.') : S.leiste.includes(n) ? ' ist fertig! Liegt in deiner Leiste.' : ' ist fertig! Liegt im Rucksack bei „Meine Sachen“.')); $('w-liste').parentElement.scrollTop = y;
  },
  gratis(h) {
    for (const n of FREI) {
      const k = el('div', 'ware', `<div class="bild"><img alt="" src="${Atlas.getIcon(n)}"></div><div class="was"><b>${ding(n).displayName}</b><span>Unbegrenzt</span></div>`), b = el('button', 'kauf', 'Nehmen');
      b.setAttribute('aria-label', ding(n).displayName + ' nehmen'); b.onclick = () => { Hud.inHand(n); Ton.klick(); Speicher.offen = true; const y = h.parentElement.scrollTop; this.malen(ding(n).displayName + ' liegt in deiner Leiste.'); h.parentElement.scrollTop = y; }; k.appendChild(b); h.appendChild(k);
    }
  },
  funde(h) {
    const geht = (r) => Object.keys(r.braucht).every(k => (S.lager[k] || 0) >= r.braucht[k]);
    for (const r of REZEPTE.slice().sort((a, b) => geht(b) - geht(a))) {
      const ok = geht(r), k = el('div', 'ware' + (ok ? '' : ' teuer'), `<div class="bild"><img alt="" src="${Atlas.getIcon(r.aus)}"></div><div class="was"><b>${r.n > 1 ? r.n + ' × ' : ''}${ding(r.aus).displayName}</b><div class="zutat">${Object.keys(r.braucht).map(z => `<i class="${(S.lager[z] || 0) >= r.braucht[z] ? 'da' : ''}"><img alt="" src="${Atlas.getIcon(z)}">${r.braucht[z]} ${ding(z).displayName}</i>`).join('')}${(r.frei || []).map(z => `<i class="da"><img alt="" src="${Atlas.getIcon(z)}">${ding(z).displayName}</i>`).join('')}</div></div>`);
      const b = el('button', 'kauf', 'Basteln'); b.setAttribute('aria-label', ding(r.aus).displayName + ' basteln'); b.onclick = () => { if (!geht(r)) { Ton.daneben(); $('w-text').textContent = 'Es fehlt noch: ' + Object.keys(r.braucht).filter(z => (S.lager[z] || 0) < r.braucht[z]).map(z => ding(z).displayName).join(' und ') + '.'; return; } for (const z of Object.keys(r.braucht)) S.lager[z] -= r.braucht[z]; S.lager[r.aus] = (S.lager[r.aus] || 0) + r.n; Hud.einsortieren(r.aus); Ton.setzen(Blocks.byName.oak_planks); Ton.muenze(0.1); Hud.leiste(); Speicher.offen = true; const y = h.parentElement.scrollTop; this.malen(ding(r.aus).displayName + ' ist fertig!'); h.parentElement.scrollTop = y; }; k.appendChild(b); h.appendChild(k);
    }
  }
};

/* ===== Admin: Cheats zum Ein- und Ausschalten. Nach jedem Neustart wieder aus ===== */
const Admin = {
  offen: false, uhr: 0,
  an: { coins: false, leben: false, alles: false, kraft: false, flug: false, speed: false, sprung: false },
  NAMEN: { coins: 'Unendlich Coins', leben: 'Unverwundbar', alles: 'Alles freigeschaltet', kraft: 'Superkraft', flug: 'Dauerflug', speed: 'Dauer-Speed', sprung: 'Dauer-Supersprung' },
  init() { $('a-los').onclick = () => this.rein(); $('a-aus').onclick = () => { this.raus(); Ton.aus(); this.malen(); }; },
  rein() {
    this.offen = true; S.echt = JSON.parse(JSON.stringify({ lager: S.lager, ruestung: S.ruestung, kraft: S.kraft, aktiv: S.aktiv }));
    for (const k of ['coins', 'leben', 'alles', 'kraft']) this.an[k] = true; this.wirken(); Ton.kombo(); this.malen(); Speicher.sichern();
  },
  // Zurueck zum echten Spielstand: Sachen, Ruestung und Traenke wie vorher, Coins wurden nie angefasst
  raus() { for (const k of Object.keys(this.an)) this.an[k] = false; this.offen = false; this.zurueck(); Hud.alles(); Speicher.offen = true; },
  zurueck() { if (!S.echt) return; Object.assign(S, S.echt); delete S.echt; },
  wirken() {
    if (!this.offen) return; if (this.an.alles) for (const n of SPEZIAL) if (!(S.lager[n] >= 99)) S.lager[n] = 999;
    for (const k of ['flug', 'speed', 'sprung']) if (this.an[k]) S.aktiv[k] = Kraft.DAUER; if (this.an.leben) S.herz = Leben.VOLL; Hud.alles();
  },
  update(dt) { if (this.offen && (this.uhr -= dt) <= 0) { this.uhr = 0.5; this.wirken(); } },
  schalten(k) {
    this.an[k] = !this.an[k]; if (!this.an[k]) { if (k === 'alles') { S.lager = Object.assign({}, S.echt.lager); S.ruestung = Object.assign({}, S.echt.ruestung); } if (S.aktiv[k] !== undefined) S.aktiv[k] = 0; } Ton.klick(); this.wirken(); Hud.alles(); this.malen();
  },
  malen() {
    $('a-zu').classList.toggle('weg', this.offen); $('a-offen').classList.toggle('weg', !this.offen); $('a-text').textContent = (this.offen ? 'Beim Beenden bekommt Can genau seine eigenen Sachen zurück. Gebautes bleibt stehen.' : 'Unendlich Coins, unverwundbar und alles freigeschaltet. Cans eigener Spielstand bleibt dabei erhalten.');
    const h = $('a-schalter'); h.innerHTML = ''; for (const k of Object.keys(this.an)) { const b = el('button', 'stein ' + (this.an[k] ? 'gruen' : 'hell'), `${this.NAMEN[k]} <b>${this.an[k] ? 'an' : 'aus'}</b>`); b.setAttribute('aria-pressed', this.an[k]); b.onclick = () => this.schalten(k); h.appendChild(b); }
  }
};

/* ===== Spielzeit: 1,5 Stunden am Tag, mit Abschiedsgruss ===== */
const SPRUCH_WARNUNG = [
  'Hey Can, mein Lieber! In fünf Minuten ist unsere Zeit für heute vorbei. Bau in Ruhe noch fertig.',
  'Can, psst! Noch fünf Minuten. Such dir schon mal ein schönes Plätzchen zum Aufhören.',
  'Na, Baumeister? Fünf Minuten haben wir noch. Was wird dein letztes Werk heute?',
  'Can, es war so schön mit dir! Noch fünf Minuten, dann mache ich ein Nickerchen.',
  'Achtung, Chef Can: noch fünf Minuten! Bring deine Tiere gut nach Hause.',
  'Hey Can, die Sonne geht bald unter. Noch fünf Minuten, dann ist Feierabend.',
  'Can, mein Freund, nur noch fünf Minuten. Setz noch einen letzten Turm obendrauf!'
];
const SPRUCH_ENDE = [
  'Heute hast du super gespielt, Can! Ich pass auf deine Welt auf. Bis morgen!',
  'Das war ein toller Tag mit dir, Can. Morgen bauen wir weiter, versprochen.',
  'Can, du bist ein richtig guter Baumeister! Jetzt ruhen wir uns aus. Bis morgen!',
  'Schön war es! Deine Häuser warten auf dich. Wir sehen uns morgen wieder, Can.',
  'Stark gemacht, Can! Sogar die Kühe winken dir. Bis morgen, mein Lieber!',
  'Für heute ist Schluss, Can. Ich freu mich schon, wenn du morgen wiederkommst.',
  'Du warst heute spitze, Can! Gib zu Hause jemandem einen dicken Drücker. Bis morgen!'
];
const Spielzeit = {
  LIMIT: 90 * 60, WARNUNG: 5 * 60, KEY: 'cansblockwelt.zeit', z: { tag: '', s: 0, extra: 0, pin: '', gewarnt: false }, gesperrt: false, weg: false, last: 0, uhr: 0, eingabe: '',
  heute() { const d = new Date(), p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; },
  rest() { return this.LIMIT + this.z.extra - this.z.s; },
  spruch(liste, art) { const i = Math.floor(Date.parse(this.z.tag) / 864e5) % liste.length; const a = new Audio(`sprueche/${art}-${i + 1}.mp3`), p = a.play(), vorlesen = () => { if (window.CanApp && CanApp.sprechen) CanApp.sprechen(liste[i]); };
    // eigene Aufnahme, falls vorhanden, sonst liest die Stimme des Geraets vor
    if (p && p.catch) p.catch(vorlesen); else vorlesen(); return liste[i]; },
  merken() { Speicher.schreiben(this.KEY, JSON.stringify(this.z)); },
  init() {
    try { Object.assign(this.z, JSON.parse(Speicher.lesen(this.KEY) || '{}')); } catch (e) { /* neu anfangen */ }
    this.last = performance.now(); $('sz-ok').onclick = () => $('sz-warnung').classList.add('weg');
    $('sz-zu').onclick = () => { $('sz-eltern').classList.add('weg'); }; $('sz-eltern-knopf').onclick = () => this.eltern(); $('o-zeit').onclick = () => this.eltern();
    if (window.CanApp && CanApp.beenden) { $('sz-ende').classList.remove('weg'); $('sz-ende').onclick = () => { this.merken(); Speicher.sichern(); CanApp.beenden(); }; }
    const t = $('sz-tasten'); for (const n of ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0']) { const b = el('button', 'stein hell', n); b.onclick = () => this.ziffer(n); t.appendChild(b); }
    this.pruefen(); setInterval(() => this.takt(), 1000);
  },
  takt() {
    const j = performance.now(), dt = Math.min(2, (j - this.last) / 1000); this.last = j;
    if (document.hidden || this.weg) return;
    if (!this.gesperrt) this.z.s += dt; this.pruefen(); if (++this.uhr % 5 === 0) this.merken();
  },
  pruefen() {
    // Nur ein spaeterer Tag setzt zurueck: Datum zurueckdrehen bringt nichts
    const t = this.heute(); if (t > this.z.tag) { Object.assign(this.z, { tag: t, s: 0, extra: 0, gewarnt: false }); this.merken(); }
    const r = this.rest();
    if (r <= 0 && !this.gesperrt) this.sperren();
    else if (r > 0 && this.gesperrt) { this.gesperrt = false; $('sz-schluss').classList.add('weg'); }
    else if (r > 0 && r <= this.WARNUNG && !this.z.gewarnt && Game.zustand === 'spiel') { this.z.gewarnt = true; this.merken(); $('sz-warntext').textContent = this.spruch(SPRUCH_WARNUNG, 'warnung'); $('sz-warnung').classList.remove('weg'); $('sz-ok').classList.toggle('weg', !!document.pointerLockElement); setTimeout(() => $('sz-warnung').classList.add('weg'), 20000); }
  },
  sperren() {
    this.gesperrt = true; Input.leer(); if (document.exitPointerLock) document.exitPointerLock(); if (Musik.an) Musik.pause(); if (Game.bereit) Speicher.sichern(); this.merken();
    $('sz-warnung').classList.add('weg'); $('sz-endtext').textContent = this.spruch(SPRUCH_ENDE, 'ende'); $('sz-schluss').classList.remove('weg');
  },
  eltern() {
    if (this.gesperrt && !this.z.pin) { $('sz-endtext').textContent = 'Heute geht nichts mehr. Morgen wieder!'; return; }
    this.eingabe = ''; $('sz-eltern').classList.remove('weg'); this.malen(this.z.pin ? `Heute noch ${Math.max(0, Math.ceil(this.rest() / 60))} Minuten. PIN eingeben für 30 Minuten mehr.` : 'Eltern: Jetzt eine PIN mit 4 Ziffern festlegen.');
  },
  ziffer(n) {
    if (this.eingabe.length >= 4) return; this.eingabe += n; this.malen();
    if (this.eingabe.length < 4) return; const p = this.eingabe; this.eingabe = '';
    if (!this.z.pin) { this.z.pin = p; this.merken(); this.malen('PIN gespeichert. Gut merken!'); }
    else if (p === this.z.pin) { this.z.extra = Math.max(this.z.extra, this.z.s - this.LIMIT) + 1800; this.z.gewarnt = false; this.merken(); $('sz-eltern').classList.add('weg'); this.pruefen(); Hud.meldung('30 Minuten mehr.'); }
    else this.malen('Falsche PIN.');
  },
  malen(text) { if (text) $('sz-text').textContent = text; $('sz-punkte').textContent = '●'.repeat(this.eingabe.length) + '○'.repeat(4 - this.eingabe.length); }
};

/* ===== Menue ===== */
const Menue = {
  sicher: -1e9,
  init() {
    $('o-ton').onclick = () => { E.ton = !E.ton; Ton.klick(); this.malen(); }; $('o-nacht').onclick = () => { E.nacht = !E.nacht; if (!E.nacht) Sky.time = 5000; Ton.klick(); this.malen(); };
    $('o-wetter').onclick = () => { const w = ['sonne', 'regen', 'schnee']; E.wetter = w[(w.indexOf(E.wetter) + 1) % 3]; Ton.klick(); this.malen(); };
    $('o-monster').onclick = () => { E.monster = !E.monster; if (!E.monster) Monster.alleWeg(); Hud.herzen(); Ton.klick(); this.malen(); };
    $('o-grusel').onclick = () => { E.grusel = !E.grusel; if (!E.grusel) Monster.gruselWeg(); Ton.klick(); this.malen(); };
    if (window.CanApp && CanApp.beenden) for (const id of ['o-ende', 'btn-ende']) { $(id).classList.remove('weg'); $(id).onclick = () => { Speicher.sichern(); CanApp.beenden(); }; }
    $('o-heim').onclick = () => { Player.setzen(Insel.start()); Ui.zu(); Hud.meldung('Zurück an der Hütte.'); };
    $('o-export').onclick = () => Speicher.export(); $('o-import').onclick = () => $('o-datei').click(); $('o-datei').onchange = (e) => { if (e.target.files[0]) Speicher.import(e.target.files[0]); e.target.value = ''; };
    $('o-neu').onclick = () => { if (performance.now() - this.sicher > 5000) { this.sicher = performance.now(); $('o-neu').textContent = 'Wirklich? Alles Gebaute verschwindet!'; $('o-neu').classList.add('heiss'); setTimeout(() => { if (Ui.offen === 'menu') this.malen(); }, 5000); return; } this.sicher = -1e9; const alt = S; Ui.zu(true); S = Object.assign(neuerStand(), { coins: alt.coins, lager: alt.lager, kraft: alt.kraft, rekord: alt.rekord, geloest: alt.geloest, fehler: alt.fehler, leiste: alt.leiste, ruestung: alt.ruestung, besiegt: alt.besiegt, addons: alt.addons, begleiter: alt.begleiter, echt: alt.echt, gestartet: true }); Game.aufbauen(null, true); };
    $('o-titel').onclick = () => { Speicher.sichern(); Ui.zu(true); Game.titel(); };
  },
  malen() { $('o-ton').innerHTML = `Geräusche <b>${E.ton ? 'an' : 'aus'}</b>`; $('o-nacht').innerHTML = `Nacht <b>${E.nacht ? 'an' : 'aus'}</b>`; $('o-wetter').innerHTML = `Wetter <b>${{ sonne: 'Sonne', regen: 'Regen', schnee: 'Schnee' }[E.wetter] || 'Sonne'}</b>`; $('o-monster').innerHTML = `Monster <b>${E.monster ? 'an' : 'aus'}</b>`; $('o-grusel').innerHTML = `Zombie, Skelett, Creeper <b>${E.grusel ? 'an' : 'aus'}</b>`; $('o-neu').textContent = 'Neue Insel anfangen'; $('o-neu').classList.remove('heiss'); $('o-info').textContent = Speicher.geht ? 'Der Spielstand speichert sich von selbst.' : 'Hier kann der Browser nicht selbst speichern. Nutze „Als Datei sichern“.'; }
};

/* ===== Himmel, Wolken, Meer ===== */
const Sky = {
  time: 3000, hell: 1, tag: 1, c: { dt: hexToRgb('#4f9cf5'), dh: hexToRgb('#c9e8ff'), nt: hexToRgb('#0b1540'), nh: hexToRgb('#2a3a78'), ab: hexToRgb('#ffa35c') }, fog: new THREE.Color(),
  init(scene) {
    this.group = new THREE.Group(); scene.add(this.group);
    const mat = new THREE.ShaderMaterial({ uniforms: { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() } }, side: THREE.BackSide, depthWrite: false, depthTest: false, vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }', fragmentShader: 'uniform vec3 top; uniform vec3 hor; varying vec3 vP; void main(){ float h = normalize(vP).y; float t = smoothstep(-0.02, 0.5, h); gl_FragColor = vec4(mix(hor, top, t), 1.0); }' });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(150, 20, 10), mat); this.dome.renderOrder = -10; this.dome.frustumCulled = false; this.group.add(this.dome);
    this.pivot = new THREE.Group(); this.pivot.rotation.x = 0.35; this.group.add(this.pivot);
    const scheibe = (farbe, licht, g, y) => { const cv = document.createElement('canvas'); cv.width = cv.height = 16; const x = cv.getContext('2d'); x.fillStyle = farbe; x.fillRect(1, 1, 14, 14); x.fillStyle = licht; x.fillRect(3, 3, 10, 10); const t = new THREE.CanvasTexture(cv); t.magFilter = THREE.NearestFilter; const m = new THREE.Mesh(new THREE.PlaneGeometry(g, g), new THREE.MeshBasicMaterial({ map: t, transparent: true, fog: false, depthWrite: false, side: THREE.DoubleSide })); m.position.y = y; m.rotation.x = Math.PI / 2; m.renderOrder = -8; this.pivot.add(m); return m; };
    scheibe('#ffd75e', '#fff6c9', 20, 120); scheibe('#aab6d8', '#eef2ff', 14, -120);
    const n = 420, pos = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const a = rng.next() * 6.283, b = Math.acos(rng.next() * 2 - 1); pos[i * 3] = 140 * Math.sin(b) * Math.cos(a); pos[i * 3 + 1] = 140 * Math.cos(b); pos[i * 3 + 2] = 140 * Math.sin(b) * Math.sin(a); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false })); this.stars.renderOrder = -9; this.stars.frustumCulled = false; this.pivot.add(this.stars);
    scene.fog = new THREE.Fog(0xc9e8ff, 60, 120);
    // Klotz-Wolken in einem einzigen Netz
    const r = new Rand('wolken'), geo = new THREE.BoxGeometry(1, 1, 1), teile = []; for (let i = 0; i < 15; i++) { const x = r.range(-110, 110), z = r.range(-110, 110); for (let k = 0; k < 4; k++) teile.push([x + r.range(-6, 6), r.range(0, 1.4), z + r.range(-4, 4), r.irange(6, 13), r.irange(2, 3), r.irange(5, 9)]); }
    this.wolken = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.86, fog: false }), teile.length); const m4 = new THREE.Matrix4(); teile.forEach((t, i) => { m4.makeScale(t[3], t[4], t[5]); m4.setPosition(t[0], t[1], t[2]); this.wolken.setMatrixAt(i, m4); }); this.wolken.position.set(32, 78, 32); this.wolken.frustumCulled = false; scene.add(this.wolken);
    // Offenes Meer rund um die Insel, gleiche Textur wie das Wasser im Spiel
    const flaeche = (y, tile, mat2, ton, licht) => { const b = new MeshBuilder(), W = WELT, R = 130; for (const [x0, z0, x1, z1] of [[-R, -R, W + R, 0], [-R, W, W + R, W + R], [-R, 0, 0, W], [W, 0, W + R, W]]) { const v = (x, z) => b.vertex(x, y, z, x, z, tile, licht, 0, ton[0], ton[1], ton[2]); b.quad(v(x0, z1), v(x1, z1), v(x1, z0), v(x0, z0), false); } const m = new THREE.Mesh(b.toGeometry(), mat2); m.frustumCulled = false; scene.add(m); return m; };
    flaeche(SEA_LEVEL + 0.875, Atlas.index('water_still'), Mesher.waterMaterial, BIOMES[0].waterRGB, 13 / 15).renderOrder = 1; flaeche(SEA_FLOOR + 1, Atlas.index('sand'), Mesher.material, [1, 1, 1], 1 / 15);
  },
  update(dt, cam, scene) {
    if (Game.spielt() || Game.zustand === 'titel') { const nachts = this.time > 12500 && this.time < 22500; this.time += dt * (Game.zustand === 'titel' ? 0 : nachts ? 55 : 24); } // Tag ca. 9 Minuten, Nacht ca. 3
    if (this.time >= DAY_LENGTH) this.time -= DAY_LENGTH; if (!E.nacht && this.time > 9500) this.time = 2500;
    const th = this.time / DAY_LENGTH * Math.PI * 2 - Math.PI / 2, alt = Math.cos(th), c = this.c; this.tag = smoothstep(-0.12, 0.25, alt); this.hell = (0.42 + 0.58 * this.tag) * (1 - 0.22 * Weather.amount);
    const ab = Math.max(0, 1 - Math.abs(alt) / 0.22) * 0.8, grau = Weather.amount * 0.75, o = mixColor(mixColor(c.nt, c.dt, this.tag), [0.42 * this.hell, 0.5 * this.hell, 0.6 * this.hell], grau), h = mixColor(mixColor(mixColor(c.nh, c.dh, this.tag), c.ab, ab * (1 - grau)), [0.66 * this.hell, 0.72 * this.hell, 0.8 * this.hell], grau);
    this.dome.material.uniforms.top.value.setRGB(...o); this.dome.material.uniforms.hor.value.setRGB(...h); this.pivot.rotation.z = th; this.stars.material.opacity = 1 - this.tag; this.group.position.copy(cam.position);
    this.wolken.position.x = 32 + ((this.wolke = (this.wolke || 0) + dt * 0.7) % 60) - 30; this.wolken.material.color.setScalar(0.3 + 0.7 * this.tag);
    if (player.headInWater && Game.zustand === 'spiel') { this.fog.setRGB(0.10 * this.hell, 0.34 * this.hell, 0.72 * this.hell); this.dome.material.uniforms.top.value.copy(this.fog); this.dome.material.uniforms.hor.value.copy(this.fog); scene.fog.near = 1; scene.fog.far = 20; } else { this.fog.setRGB(...h); scene.fog.near = 60; scene.fog.far = 125; }
    scene.fog.color.copy(this.fog); Game.renderer.setClearColor(this.fog); Mesher.setSkyBrightness(this.hell);
    for (const s of Schilder.aussen) s.color.setScalar(0.25 + 0.75 * this.hell);
  }
};

/* ===== Schilder ===== */
const Schilder = {
  gruppe: null, aussen: [], bild: null, F: { holz: ['#d9a766', '#3a2210', '#8a5a2c'], rot: ['#d8231f', '#ffffff', '#8f1210'], blau: ['#1f64c8', '#ffffff', '#123f82'], gruen: ['#2f9e44', '#ffffff', '#1b6129'], gelb: ['#ffc81e', '#2a2208', '#b98a00'], rosa: ['#f08bbb', '#3d0f25', '#b04f80'] },
  zeichnen(scene) {
    if (this.gruppe) scene.remove(this.gruppe); this.gruppe = new THREE.Group(); scene.add(this.gruppe); this.aussen = []; const max = Game.renderer.capabilities.getMaxAnisotropy();
    for (const s of SCHILDER) {
      const P = s.wand && !s.bild ? 220 : 128, cv = document.createElement('canvas'); cv.width = Math.round(s.breite * P); cv.height = Math.round(s.hoch * P); const x = cv.getContext('2d'), [bg, fg, rand] = this.F[s.farbe], W = cv.width, H = cv.height, r = P * 0.07;
      x.fillStyle = rand; x.fillRect(0, 0, W, H);
      if (s.bild) { x.fillStyle = '#6b4524'; x.fillRect(0, 0, W, H); if (this.bild) { const k = Math.max((W - 4 * r) / this.bild.width, (H - 4 * r) / this.bild.height), bw = (W - 4 * r) / k, bh = (H - 4 * r) / k; x.drawImage(this.bild, (this.bild.width - bw) / 2, (this.bild.height - bh) / 2, bw, bh, 2 * r, 2 * r, W - 4 * r, H - 4 * r); } }
      else {
        x.fillStyle = bg; x.fillRect(r, r, W - 2 * r, H - 2 * r); if (s.farbe === 'holz') { x.fillStyle = 'rgba(90,50,15,.16)'; for (let i = 1; i < 4; i++) x.fillRect(r, H * i / 4, W - 2 * r, 3); }
        const ein = s.text.length === 1, gross = s.text.findIndex(t => t === t.toUpperCase() && /[A-Z]/.test(t)), gew = s.text.map((t, i) => i === gross ? 1.65 : 1), sum = gew.reduce((a, b) => a + b, 0), zh = (H - 3.4 * r) / sum; let y = 1.7 * r; x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
        s.text.forEach((t, i) => { const h = zh * gew[i]; let g = h * (ein ? 0.95 : i === gross ? 0.92 : 0.84); const f = () => { x.font = i === gross ? `${g}px "Lilita One", sans-serif` : `700 ${g}px "Baloo 2 Variable", sans-serif`; }; f(); const b = x.measureText(t).width; if (b > W - 4.4 * r) { g *= (W - 4.4 * r) / b; f(); } x.fillText(t, W / 2, y + h * 0.54); y += h; });
      }
      const t = new THREE.CanvasTexture(cv); t.anisotropy = max; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; const vorn = new THREE.MeshBasicMaterial({ map: t }), holz = new THREE.MeshBasicMaterial({ color: 0x7a5230 });
      const m = new THREE.Mesh(new THREE.BoxGeometry(s.breite, s.hoch, 0.1), [holz, holz, holz, holz, vorn, holz]), d = [[0, 1], [-1, 0], [0, -1], [1, 0]][s.blick], v = s.wand ? 0.56 : 0.18;
      m.position.set(s.x + 0.5 + d[0] * v, s.y + s.hoch / 2, s.z + 0.5 + d[1] * v); m.rotation.y = [0, -Math.PI / 2, Math.PI, Math.PI / 2][s.blick]; this.gruppe.add(m); if (!s.wand) this.aussen.push(vorn);
    }
  }
};

/* ===== Hauptschleife ===== */
const Game = {
  zustand: 'laden', bereit: false, last: 0, tick: 0, fov: 70, q: 1, qMax: 1, zeiten: [],
  spielt() { return this.zustand === 'spiel' && !Ui.offen; },
  async init() {
    const c = $('gl'); this.renderer = new THREE.WebGLRenderer({ canvas: c, antialias: false, powerPreference: 'high-performance' });
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(70, 1, 0.05, 320); this.camera.rotation.order = 'YXZ';
    this.qMax = Math.min(window.devicePixelRatio || 1, 1.6); this.q = this.qMax;
    this.groesse(); addEventListener('resize', () => this.groesse());
    c.addEventListener('webglcontextlost', (e) => { e.preventDefault(); Speicher.sichern(); $('fehler').classList.remove('weg'); $('fehler-text').textContent = 'Die Grafik hat eine Pause gemacht. Dein Spielstand ist sicher.'; });
    for (const n of Blocks.textureNames) Atlas.register(n); Atlas.build(); Blocks.resolveTiles(Atlas); Mesher.init(); ChunkManager.init(this.scene); Particles.init(this.scene); Sky.init(this.scene); Weather.init(this.scene); Mobs.init(this.scene); Interaction.init(this.scene); Hand.init(this.camera, this.scene);
    Speicher.einstellungen(); Hud.init(); Ui.init(); Tresor.init(); Menue.init(); Admin.init(); Input.init(); Musik.init(); Spielzeit.init();
    $('btn-los').onclick = () => this.los();
    const bild = new Image(); bild.src = $('bild-familie').src; await Promise.all([bild.decode().then(() => { Schilder.bild = bild; }).catch(() => {}), document.fonts ? Promise.race([Promise.all([document.fonts.load('40px "Lilita One"'), document.fonts.load('700 40px "Baloo 2 Variable"', 'ÄÖÜß')]), new Promise(r => setTimeout(r, 2500))]).catch(() => {}) : 0]);
    addEventListener('pagehide', () => Speicher.sichern()); document.addEventListener('visibilitychange', () => { if (document.hidden) { Speicher.sichern(); Input.leer(); } if (App || Input.touch) Musik.hintergrund(document.hidden); });
    this.aufbauen(Speicher.laden()); this.last = performance.now(); requestAnimationFrame((t) => this.schleife(t));
  },
  groesse() { const w = innerWidth, h = innerHeight; this.renderer.setPixelRatio(this.q); this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); },
  // Welt erzeugen und (falls da) den Spielstand darueberlegen
  aufbauen(d, direkt) {
    this.bereit = false; this.zustand = 'laden'; this.direkt = !!direkt; $('titel').classList.add('weg'); $('hud').classList.add('weg'); $('ladebild').classList.remove('weg');
    for (const c of world.chunks.values()) ChunkManager.disposeMesh(c); world.reset(SEED); Scheduler.clear(); Particles.n = 0; Mobs.clear(); Monster.clear(); Schuss.clear(); Begleiter.weg(); Rumms.clear(); player.reitet = null; player.sitzt = null; player.schlaeft = false; Hud.reiten(); Insel.bauen(SEED); Speicher.merkeOriginal(); Speicher.welt = {}; Player.setzen(Insel.start()); Sky.time = 3000;
    if (d) {
      for (const k of Object.keys(Admin.an)) Admin.an[k] = false; Admin.offen = false;
      const n = neuerStand(), s = d.s; S = Object.assign(n, s, { kraft: Object.assign(n.kraft, s.kraft), aktiv: Object.assign(n.aktiv, s.aktiv), ruestung: Object.assign(n.ruestung, s.ruestung) }); Admin.zurueck(); for (const k of Object.keys(S.ruestung)) if (!RUESTUNG[S.ruestung[k]] || !(S.lager[S.ruestung[k]] > 0)) S.ruestung[k] = null; S.herz = clamp(S.herz === undefined ? 20 : S.herz | 0, 1, 20); if (!Array.isArray(S.bett) || !S.bett.every(Number.isFinite)) S.bett = null; S.leiste = (Array.isArray(s.leiste) ? s.leiste : START_LEISTE).slice(0, 9).map(x => istFrei.has(x) || istSpezial.has(x) ? x : null); while (S.leiste.length < 9) S.leiste.push(null); S.platz = clamp(S.platz | 0, 0, 8); S.coins = Math.max(0, S.coins | 0);
      const ids = d.ids.map(x => B[x]); for (const k of Object.keys(d.welt)) { const [cx, cz] = k.split(',').map(Number), c = world.getChunk(cx, cz); if (c) { Speicher.auspacken(c, d.welt[k], ids); c.modified = true; } }
      for (const c of world.chunks.values()) if (c.modified) for (let i = 0; i < c.blocks.length; i++) if (c.blocks[i] === B.water && c.meta[i]) Fluids.schedule(c.cx * 16 + (i >> 11), i & 127, c.cz * 16 + ((i >> 7) & 15), 5);
      if (d.spieler.every(Number.isFinite)) Player.setzen(d.spieler); Sky.time = Number.isFinite(d.zeit) ? d.zeit : 3000;
    }
    if (d && Array.isArray(d.tiere)) Mobs.laden(d.tiere); else Mobs.anfang(); Natur.wecken();
    Schilder.zeichnen(this.scene); Hud.alles();
  },
  titel() { this.zustand = 'titel'; $('hud').classList.add('weg'); $('titel').classList.remove('weg'); $('ladebild').classList.add('weg'); Interaction.verstecken(); $('btn-los').textContent = S.gestartet ? 'Weiterspielen' : 'Losspielen'; $('titel-coins').classList.toggle('weg', !S.gestartet); Hud.coins(); Hud.klickhinweis(); },
  los() {
    Ton.an(); Ton.kraft(); const erst = !S.gestartet; S.gestartet = true; this.zustand = 'spiel'; $('titel').classList.add('weg'); $('hud').classList.remove('weg'); Input.leer(); if (Physics.intersects(player)) player.y = world.getHeight(floor(player.x), floor(player.z)) + 0.01;
    if (!App && Input.touch && /Android/i.test(navigator.userAgent)) Hud.vollbild(true); Input.lock(); Hud.klickhinweis(); Hud.waehle(S.platz);
    if (erst) Hud.meldung(Input.touch ? 'Links laufen, rechts wischen zum Umschauen.' : 'W A S D laufen, Maus umschauen, E Rucksack.', 5500);
  },
  schleife(t) {
    requestAnimationFrame((n) => this.schleife(n)); const roh = t - this.last, dt = clamp(roh / 1000, 0, 0.05); this.last = t;
    if (this.zustand === 'laden') {
      if (ChunkManager.laden(24)) { for (const c of world.chunks.values()) c.dirty = false; this.bereit = true; if (this.direkt) { this.titel(); this.los(); Hud.meldung('Eine frische Insel. Viel Spaß beim Bauen!'); Speicher.sichern(); } else this.titel(); } $('ladebalken').style.width = (ChunkManager.fertig * 100) + '%';
    } else if (this.spielt() && !Spielzeit.gesperrt) {
      Player.update(dt); this.tick += dt; let n = 0; while (this.tick >= TICK_DT && n++ < 3) { this.tick -= TICK_DT; Scheduler.run((x, y, z, a) => Natur.lauf(x, y, z, a)); Mobs.tick(); Monster.tick(); }
      if (!player.schlaeft) Interaction.update(dt); Kraft.update(dt); Mobs.update(dt); Monster.update(dt); Schuss.update(dt); Begleiter.update(dt); Leben.update(dt); Admin.update(dt); Rumms.update(dt); Weather.update(dt); Particles.update(dt); ChunkManager.update(player.x, player.z, 5);
      const j = performance.now(); if ((Speicher.offen && j - Speicher.letzter > 2500) || j - Speicher.letzter > 15000) Speicher.sichern(); this.leistung(roh);
    }
    const p = player, cam = this.camera; let f = 70;
    if (this.zustand === 'titel') { Mobs.update(dt); const a = t * 0.00007 + 0.6; cam.position.set(32 + Math.sin(a) * 37, 42, 32 + Math.cos(a) * 37); cam.lookAt(32, 23, 32); f = cam.aspect < 1 ? 82 : 55; }
    else { cam.position.set(p.x, p.y + p.eyeHeight + p.auge + (p.sattel || 0), p.z); cam.rotation.set(p.pitch, p.yaw, 0); f = (cam.aspect < 1 ? 84 : 70) + Player.fovExtra; }
    if (Math.abs(cam.fov - f) > 0.05) { cam.fov = f; cam.updateProjectionMatrix(); }
    Hand.update(dt, this.zustand === 'spiel' && !Ui.offen && !player.schlaeft); Sky.update(dt, cam, this.scene); if (!Ui.offen || !this.standbild || t - this.standbild > 250) { this.standbild = t; this.renderer.render(this.scene, cam); }
  },
  // Aufloesung anpassen, damit es auch auf aelteren Tablets fluessig bleibt
  leistung(ms) {
    if (ms > 250) return; const z = this.zeiten; z.push(ms); if (z.length < 75) return; const m = z.slice().sort((a, b) => a - b)[45]; z.length = 0;
    if (m > 24 && this.q > 0.6) { this.q = Math.max(0.6, this.q * 0.82); this.groesse(); this.ruhig = 0; } else if (m < 17.5 && this.q < this.qMax && ++this.ruhig > 5) { this.q = Math.min(this.qMax, this.q * 1.12); this.groesse(); this.ruhig = 0; }
  }
};
addEventListener('load', () => { Game.init().catch((e) => { console.error(e); $('fehler').classList.remove('weg'); $('fehler-text').textContent = /WebGL/i.test(e.message || '') ? 'Dieser Browser zeigt keine 3D-Grafik (WebGL). Nimm Chrome, Edge, Firefox oder Safari.' : 'Beim Start ist etwas schiefgegangen: ' + e.message; }); });

// Zurueck-Taste am Handy: Fenster zu, sonst Menue. Im Startbild 'ende' = App schliessen
window.zurueck = () => { if (Spielzeit.gesperrt) return 'ende'; if (!$('musik').classList.contains('weg')) { $('musik').classList.add('weg'); return 'ok'; } if (Ui.offen) { Ui.zu(); return 'ok'; } if (Game.zustand === 'spiel') { Ui.auf('menu'); return 'ok'; } return 'ende'; };
window.appPause = (weg) => { Spielzeit.weg = weg; if (weg) { Speicher.sichern(); Input.leer(); } Musik.hintergrund(weg); };
