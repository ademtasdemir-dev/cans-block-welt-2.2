/* ===== 7. Die Insel (48 x 48 Bloecke, rundherum 8 Bloecke Meer) ===== */
const WELT = 64, RAND = 8, SEA_FLOOR = 12;                 // Insel liegt von 8 bis 55
const BIOMES = [
  { grass: '#86c95a', foliage: '#63b83a', water: '#3f8ae8' },
  { grass: '#79c050', foliage: '#58ad36', water: '#3f8ae8' },
  { grass: '#94cf5e', foliage: '#6fbf3c', water: '#3f8ae8' }
];
for (const b of BIOMES) { b.grassRGB = hexToRgb(b.grass); b.foliageRGB = hexToRgb(b.foliage); b.waterRGB = hexToRgb(b.water); }

// Alles, was weder abgebaut noch zugebaut werden darf (Schilder, Ente Erna, Tresor)
const Fest = { map: new Map(), add(x, y, z, grund) { this.map.set(posKey(x, y, z), grund); }, get(x, y, z) { return this.map.get(posKey(x, y, z)); } };
// Schilder: Mitte der Tafel, Blickrichtung (0 = Sueden/+z, 1 = Westen, 2 = Norden/-z, 3 = Osten), Groesse in Bloecken
const SCHILDER = [];

const HAUS = { x0: 28, x1: 36, z0: 33, z1: 40, y: 23 };    // Aussenwaende, y = Boden
const Insel = {
  n1: null, h: new Uint8Array(WELT * WELT),
  // Hoehenprofil der Insel
  hoehe(x, z) {
    const dx = (x + 0.5 - 32) / 24, dz = (z + 0.5 - 32) / 24;
    const wob = 1 + 0.07 * this.n1.noise2(x * 0.09, z * 0.09);
    const d = Math.pow(Math.pow(Math.abs(dx), 3.2) + Math.pow(Math.abs(dz), 3.2), 1 / 3.2) * wob;   // abgerundetes Quadrat
    const g = (cx, cz, r) => Math.exp(-((x - cx) * (x - cx) + (z - cz) * (z - cz)) / (r * r));
    let land = 23 + 1.5 * this.n1.noise2(x * 0.05 + 7, z * 0.05) + 0.6 * this.n1.noise2(x * 0.13, z * 0.13 + 4);
    land += 15 * g(46, 45, 7.5) + 3 * g(14, 48, 7);                 // Berg im Suedosten, Huegel im Westen
    land -= 9.5 * g(18, 20, 6.4);                                   // See
    const platz = Math.max(smoothstep(11, 6, Math.hypot((x - 32) * 0.8, z - 34)), 0);
    land = lerp(land, 23, platz);                                   // ebener Platz um die Huette
    const k = smoothstep(1.03, 0.74, d);
    return floor(lerp(d > 1.05 ? 13 : 19.2, land, k) + 0.5);
  },
  put(x, y, z, id, meta = 0) { world.setBlockGen(x, y, z, id, meta); },
  fest(x, y, z, id, meta, grund) { this.put(x, y, z, id, meta); Fest.add(x, y, z, grund); },

  bauen(seed) {
    Fest.map.clear(); SCHILDER.length = 0;
    this.n1 = new Noise(seed + ':insel'); const r = new Rand(seed + ':deko');
    for (let cx = 0; cx < WELT / 16; cx++) for (let cz = 0; cz < WELT / 16; cz++) { const c = new Chunk(cx, cz); c.state = CH_GENERATED; world.chunks.set(c.key, c); }
    // 1. Gelaende
    for (let x = 0; x < WELT; x++) for (let z = 0; z < WELT; z++) {
      const h = this.h[x * WELT + z] = this.hoehe(x, z), c = world.chunkAt(x, z), base = ((x & 15) << 11) | ((z & 15) << 7), bl = c.blocks;
      const fels = h > 32, strand = h <= SEA_LEVEL + 1;
      for (let y = 0; y <= h; y++) bl[base | y] = y === 0 ? B.bedrock : y < h - 3 ? B.stone : fels ? B.stone : strand ? B.sand : y === h ? B.grass_block : B.dirt;
      for (let y = h + 1; y <= SEA_LEVEL; y++) bl[base | y] = B.water;
      const t = this.n1.noise2(x * 0.06 + 30, z * 0.06); c.biomes[(x & 15) * 16 + (z & 15)] = t > 0.25 ? 2 : t < -0.25 ? 1 : 0;
    }
    for (const c of world.chunks.values()) c.recomputeHeights();
    this.hoehle(r);
    this.haus();
    this.steg();
    this.ente();
    this.wege();
    this.natur(r);
    this.zugabe();
    this.schilder();
    for (const c of world.chunks.values()) c.recomputeHeights();
  },

  // Kugel aushoehlen (nie zum Meer durchbrechen)
  kugel(cx, cy, cz, rx, ry) {
    for (let x = floor(cx - rx); x <= cx + rx; x++) for (let y = floor(cy - ry); y <= cy + ry; y++) for (let z = floor(cz - rx); z <= cz + rx; z++) {
      if (y < 2 || x < 12 || z < 12 || x > 52 || z > 52) continue;
      const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / rx) ** 2;
      if (d < 1 && world.getBlock(x, y, z) !== B.water) this.put(x, y, z, AIR);
    }
  },
  hoehle(r) {
    // Gang: Eingang am Bergfuss, dann in einer Schleife nach unten, zwei Kammern
    const weg = [[36.5, 25, 45.5], [40, 25.2, 45.5], [44, 24, 45.5], [48, 22, 44], [48.5, 19.5, 40], [45, 17, 37], [40, 14.5, 36], [35, 12.5, 38], [31, 11, 42], [27, 10, 46]];
    for (let i = 0; i < weg.length - 1; i++) { const a = weg[i], b = weg[i + 1], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * 1.5); for (let k = 0; k <= n; k++) { const t = k / n; this.kugel(lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t), 1.9, 2.1); } }
    this.kugel(45, 25.4, 46, 4.2, 3.6); this.kugel(27, 11.5, 46, 6, 4.4); this.kugel(41, 15, 34, 3.4, 2.8);
    // Schaetze: Gold oben, Diamanten in der tiefen Kammer
    const wand = (cx, cy, cz, rad, id, n) => { let tries = 0; while (n > 0 && tries++ < 900) { const x = floor(cx + r.range(-rad, rad)), y = floor(cy + r.range(-rad * 0.7, rad * 0.5)), z = floor(cz + r.range(-rad, rad)); if (world.getBlock(x, y, z) !== B.stone) continue; let frei = false; for (const d of DIRS) if (world.getBlock(x + d[0], y + d[1], z + d[2]) === AIR) frei = true; if (frei) { this.put(x, y, z, id); n--; } } };
    wand(45, 25, 46, 6, B.gold_ore, 5); wand(41, 15, 34, 5, B.gold_ore, 5); wand(27, 11, 46, 7.5, B.diamond_ore, 8); wand(27, 11, 46, 7.5, B.gold_ore, 5);
    // Fackeln am Boden entlang des Gangs
    const licht = (x, z, yo) => { for (let y = floor(yo); y > 2; y--) if (world.isOpaque(x, y - 1, z) && world.getBlock(x, y, z) === AIR) { this.put(x, y, z, B.torch); return; } };
    for (const [x, y, z] of [[40, 26, 46], [44, 26, 48], [47, 25, 47], [48, 22, 42], [44, 18, 37], [41, 16, 32], [36, 14, 38], [31, 12, 41], [24, 12, 43], [30, 12, 48], [25, 12, 50], [27, 12, 45], [38, 27, 44], [45, 20, 38], [33, 13, 39]]) licht(x, z, y);
  },

  haus() {
    const H = HAUS, f = H.y;
    const innen = (x, z) => x > H.x0 && x < H.x1 && z > H.z0 && z < H.z1;
    for (let x = H.x0 - 2; x <= H.x1 + 2; x++) for (let z = H.z0 - 4; z <= H.z1 + 2; z++) for (let y = f + 1; y < f + 14; y++) if (world.getBlock(x, y, z) !== AIR) this.put(x, y, z, AIR);
    for (let x = H.x0; x <= H.x1; x++) for (let z = H.z0; z <= H.z1; z++) {
      this.put(x, f, z, innen(x, z) ? B.oak_planks : B.cobblestone);
      if (innen(x, z)) continue;
      const ecke = (x === H.x0 || x === H.x1) && (z === H.z0 || z === H.z1);
      for (let y = f + 1; y <= f + 4; y++) this.put(x, y, z, ecke ? B.oak_log : y === f + 1 ? B.stone_bricks : B.birch_planks);
    }
    // Tuer und Fenster (Vorderseite schaut nach Norden, zum Startplatz)
    this.put(32, f + 1, H.z0, B.oak_door, 3 << 2); this.put(32, f + 2, H.z0, B.oak_door, (3 << 2) | 1);
    for (const x of [30, 34]) for (const y of [f + 2, f + 3]) this.put(x, y, H.z0, B.glass);
    for (const z of [35, 36, 38]) for (const x of [H.x0, H.x1]) this.put(x, f + 3, z, B.glass), this.put(x, f + 2, z, B.glass);
    // Satteldach mit Ueberstand
    const mitte = (H.x0 + H.x1) / 2;
    for (let s = 0; s <= 5; s++) for (let z = H.z0 - 1; z <= H.z1 + 1; z++) {
      const a = H.x0 - 1 + s, b = H.x1 + 1 - s, y = f + 4 + s;
      if (a > b) break;
      this.put(a, y, z, B.spruce_planks); this.put(b, y, z, B.spruce_planks);
      if (z === H.z0 || z === H.z1) for (let x = a + 1; x < b; x++) this.put(x, y, z, y === f + 4 ? B.birch_planks : B.oak_planks);
    }
    this.put(mitte, f + 6, H.z0, B.glass); this.put(mitte, f + 6, H.z1, B.glass);
    for (let y = f + 5; y <= f + 11; y++) this.put(H.x1 - 1, y, H.z1 - 2, B.cobblestone); // Schornstein
    // Einrichtung
    this.fest(29, f + 1, 39, B.tresor, 2, 'tresor'); this.fest(35, f + 1, 39, B.laden, 2, 'laden');
    this.put(29, f + 1, 35, B.bookshelf); this.put(29, f + 2, 35, B.bookshelf); this.put(29, f + 1, 36, B.bookshelf); this.put(29, f + 2, 36, B.bookshelf);
    this.put(32, f + 5, 37, B.oak_log); this.put(32, f + 4, 37, B.glowstone); this.put(31, f + 5, 37, B.oak_log); this.put(33, f + 5, 37, B.oak_log); this.put(30, f + 5, 37, B.oak_log); this.put(34, f + 5, 37, B.oak_log); this.put(29, f + 5, 37, B.oak_log); this.put(35, f + 5, 37, B.oak_log);
    // Kleiner Tisch
    this.put(35, f + 1, 35, B.oak_log);
    // Vorgarten
    for (const [x, b] of [[29, B.poppy], [30, B.oxeye_daisy], [34, B.cornflower], [35, B.poppy]]) this.put(x, f + 1, H.z0 - 1, b);
    this.put(31, f + 3, H.z0 - 1, B.torch, 3); this.put(33, f + 3, H.z0 - 1, B.torch, 3);
  },
  wege() {
    const pflaster = (x, z) => { const h = world.getHeight(x, z) - 1; const id = world.getBlock(x, h, z); if (id === B.grass_block || id === B.dirt) this.put(x, h, z, B.cobblestone); };
    for (let z = 17; z < HAUS.z0; z++) { pflaster(32, z); if (z % 3) pflaster(33, z); else pflaster(31, z); }
    for (let k = 0; k <= 30; k++) { const t = k / 30; pflaster(Math.round(lerp(38, 38.4, t)), Math.round(lerp(31, 45, t))); }
    for (let x = 33; x <= 38; x++) pflaster(x, 31);
  },
  // Badesteg im Norden
  steg() {
    let z = 24; while (z > RAND && this.h[34 * WELT + z] > SEA_LEVEL + 1) z--;
    for (let k = z + 1; k >= z - 7 && k >= 3; k--) for (let x = 33; x <= 35; x++) { this.put(x, SEA_LEVEL + 1, k, B.spruce_planks); for (let y = SEA_LEVEL + 2; y < SEA_LEVEL + 5; y++) this.put(x, y, k, AIR); if (k === z - 7 || k === z - 3) if (x !== 34) for (let y = SEA_LEVEL; y > this.h[x * WELT + k]; y--) this.put(x, y, k, B.spruce_log); }
    this.stegZ = z;
  },
  // Ente Erna schwimmt im See
  ente() {
    const g = B.stein_gelb, y0 = SEA_LEVEL, ox = 13, oz = 18;
    const s = (x, y, z, id) => this.fest(ox + x, y0 + y, oz + z, id, 0, 'erna');
    for (let x = 0; x < 8; x++) for (let z = 0; z < 5; z++) { if ((x === 0 || x === 7) && (z === 0 || z === 4)) continue; s(x, 0, z, g); s(x, 1, z, g); if (x > 0 && x < 4 && z > 0 && z < 4) s(x, 2, z, g); }
    for (let z = 1; z < 4; z++) s(-1, 2, z, g); s(-2, 3, 2, g); s(-1, 3, 2, g);                                                  // Schwanz
    for (let x = 4; x < 8; x++) for (let y = 2; y < 6; y++) for (let z = 0; z < 5; z++) { if ((z === 0 || z === 4) && (y === 2 || x === 4 || x === 7 || y === 5)) continue; if (y === 2 && x === 4) continue; s(x, y, z, (z === 0 || z === 4) && x === 6 && y === 4 ? B.stein_schwarz : g); }
    for (const z of [1, 2, 3]) { s(8, 3, z, B.stein_orange); if (z === 2) s(9, 3, z, B.stein_orange); }                           // Schnabel
    s(8, 4, 1, B.stein_schwarz); s(8, 4, 3, B.stein_schwarz); s(8, 4, 2, g);
  },
  baum(x, z, art, r) {
    const y = world.getHeight(x, z), unten = world.getBlock(x, y - 1, z);
    if (unten !== B.grass_block && unten !== B.dirt) return;
    const log = B[art + '_log'], leaf = B[art + '_leaves'], frei = (id) => id === AIR || isLeaves(id) || id === B.short_grass;
    const blatt = (a, b, c) => { if (Fest.get(a, b, c) === undefined) world.setBlockGen(a, b, c, leaf, 0, frei); };
    if (art === 'spruce') {
      const h = 6 + r.int(3); let rad = 1;
      for (let ly = y + h; ly >= y + 2; ly--) { const rr = ly === y + h ? 0 : rad; for (let dx = -rr; dx <= rr; dx++) for (let dz = -rr; dz <= rr; dz++) if (!(rr === 2 && Math.abs(dx) === 2 && Math.abs(dz) === 2)) blatt(x + dx, ly, z + dz); rad = rad === 1 ? 2 : 1; }
      for (let i = 0; i < h; i++) this.put(x, y + i, z, log);
    } else {
      const h = (art === 'birch' ? 5 : 4) + r.int(3);
      for (let ly = y + h - 3; ly <= y + h; ly++) { const rr = ly >= y + h - 1 ? 1 : 2; for (let dx = -rr; dx <= rr; dx++) for (let dz = -rr; dz <= rr; dz++) { if (rr === 2 && Math.abs(dx) === 2 && Math.abs(dz) === 2 && r.chance(0.5)) continue; if (rr === 1 && ly === y + h && dx && dz) continue; blatt(x + dx, ly, z + dz); } }
      for (let i = 0; i < h; i++) this.put(x, y + i, z, log);
    }
    if (unten === B.grass_block) this.put(x, y - 1, z, B.dirt);
  },
  natur(r) {
    const baeume = [], nah = (x, z, d) => baeume.some(b => Math.hypot(b[0] - x, b[1] - z) < d);
    const tabu = (x, z) => (x > 25 && x < 41 && z > 17 && z < 44) || (x > 33 && x < 42 && z > 40 && z < 50) || Math.hypot(x - 18, z - 20) < 10;
    for (let i = 0; i < 900 && baeume.length < 46; i++) {
      const x = 11 + r.int(42), z = 11 + r.int(42), h = this.h[x * WELT + z]; if (tabu(x, z) || h <= SEA_LEVEL + 1 || h > 32) continue;
      const wald = x < 26 && z > 30; if (nah(x, z, wald ? 3.2 : 5.2) || (!wald && r.chance(0.45))) continue;
      baeume.push([x, z]); this.baum(x, z, h > 25 ? 'spruce' : x > 40 && z < 28 ? 'birch' : wald && r.chance(0.25) ? 'birch' : 'oak', r);
    }
    for (let x = RAND; x < WELT - RAND; x++) for (let z = RAND; z < WELT - RAND; z++) {
      const h = world.getHeight(x, z); if (world.getBlock(x, h - 1, z) !== B.grass_block || h > 40) continue;
      const wiese = this.n1.noise2(x * 0.12 + 50, z * 0.12), p = r.next();
      if (wiese > 0.35 && p < 0.22) this.put(x, h, z, r.pick([B.dandelion, B.poppy, B.cornflower, B.oxeye_daisy])); else if (p < 0.13) this.put(x, h, z, B.short_grass);
    }
  },
  // Schild: Pfosten (fest) + Tafel als eigenes 3D-Teil (siehe Schilder.zeichnen)
  schild(x, z, blick, breite, hoch, text, o = {}) {
    const y = o.y !== undefined ? o.y : world.getHeight(x, z), quer = blick === 0 || blick === 2;
    if (!o.wand) for (const p of (o.pfosten || [0])) {
      const px = quer ? x + p : x, pz = quer ? z : z + p;
      let u = y - 1; while (u > 2 && !world.isSolid(px, u, pz)) this.fest(px, u--, pz, B.schild_pfosten, 0, 'schild');
      Fest.add(px, u, pz, 'schild');
      for (let k = 0; k < floor(0.9 + hoch); k++) this.fest(px, y + k, pz, B.schild_pfosten, 0, 'schild');
    }
    SCHILDER.push({ x: x + (o.dx || 0), z: z + (o.dz || 0), y: y + (o.wand ? 0 : 0.9), blick, breite, hoch, text, bild: o.bild, farbe: o.farbe || 'holz', wand: !!o.wand });
  },
  schilder() {
    this.schild(28, 30, 2, 5.2, 2.7, ['Willkommen in', 'CANS WELT', 'Streng geheim, gilt auch', 'für dich, Leyla!'], { pfosten: [-1, 1], farbe: 'rot' });
    this.schild(38, 29, 2, 2.7, 1.3, ['ZUR HÖHLE', 'Links am Haus vorbei.'], {});
    this.schild(37, 44, 1, 2.6, 1.5, ['HÖHLE', 'Monster haben', 'heute frei.'], {});
    this.schild(26, 24, 3, 2.9, 1.6, ['ERNA-SEE', 'Baden nur in', 'Begleitung einer Ente.'], { farbe: 'blau' });
    this.schild(32, 13, 0, 2.9, 1.5, ['Hier endet die Insel.', 'Hausaufgaben können', 'nicht schwimmen.'], {});
    this.schild(21, 37, 3, 2.9, 1.5, ['BRUMM-WALD', 'Kein Bär.', 'Das ist nur Baba.'], { farbe: 'gruen' });
    this.schild(39, 26, 2, 2.9, 1.5, ['GARTEN', 'Weizen macht', 'Tiere glücklich.'], { farbe: 'gruen' });
    this.schild(37, 18, 1, 2.9, 1.5, ['TIERE', 'Reiten erlaubt.', 'Beim Huhn verboten.'], { farbe: 'gelb' });
    // in der Huette
    const f = HAUS.y;
    this.schild(32, HAUS.z1, 2, 3.7, 1.75, null, { wand: true, y: f + 1.95, bild: 'familie' });
    this.schild(29, HAUS.z1, 2, 1.25, 0.7, ['TRESOR', 'Köpfchen rein,', 'Coins raus.'], { wand: true, y: f + 2.15, farbe: 'gelb', dx: 0.15 });
    this.schild(35, HAUS.z1, 2, 1.25, 0.7, ['LEYLAS LADEN', 'Nix ist umsonst.'], { wand: true, y: f + 2.15, farbe: 'rosa', dx: -0.15 });
    this.schild(32, HAUS.z0, 2, 1.5, 0.42, ['Bitte 3 × 3 mal klopfen'], { wand: true, y: f + 3.2, farbe: 'holz' });
  },
  // Spaeter dazugekommen. Eigener Zufall, damit alte Spielstaende weiter passen.
  zugabe() {
    const r = new Rand('zugabe'), boden = (x, z, yo) => { for (let y = yo; y > 2; y--) if (world.isSolid(x, y - 1, z) && world.getBlock(x, y, z) === AIR) return y; return 0; };
    const erz = (cx, cy, cz, rad, id, n) => { for (let i = 0; i < 1500 && n > 0; i++) { const x = floor(cx + r.range(-rad, rad)), y = floor(cy + r.range(-rad * 0.6, rad * 0.5)), z = floor(cz + r.range(-rad, rad)); if (world.getBlock(x, y, z) === B.stone && DIRS.some(d => world.getBlock(x + d[0], y + d[1], z + d[2]) === AIR)) { this.put(x, y, z, id); n--; } } };
    erz(45, 25, 46, 6, B.coal_ore, 7); erz(44, 19, 40, 7, B.iron_ore, 7); erz(41, 15, 34, 6, B.coal_ore, 5); erz(41, 15, 34, 6, B.redstone_ore, 6); erz(33, 12, 40, 5, B.lapis_ore, 6); erz(27, 11, 46, 8, B.emerald_ore, 5); erz(27, 11, 46, 8, B.redstone_ore, 5); erz(27, 11, 46, 8, B.iron_ore, 5);
    // Lava-Becken in der tiefen Kammer
    for (const [x, z] of [[25, 48], [26, 48], [25, 49], [26, 49]]) { const y = boden(x, z, 13); if (y) this.put(x, y - 1, z, B.lava); }
    // Schatztruhen
    const truhe = (x, z, yo, meta) => { const y = boden(x, z, yo); if (y) this.put(x, y, z, B.schatztruhe, meta); };
    truhe(23, 45, 14, 3); truhe(41, 33, 18, 2); truhe(46, 45, 60, 2); truhe(11, 28, 40, 3); truhe(52, 20, 40, 1);
    for (let y = 30, x = 34, z = 4; y > 2; y--) if (world.getBlock(x, y, z) === B.water && world.isSolid(x, y - 1, z)) { this.put(x, y, z, B.schatztruhe, 0); break; } // unter dem Steg
    // Werkbank und Ofen in der Huette
    this.put(35, HAUS.y + 1, 35, B.crafting_table, 1); this.put(35, HAUS.y + 1, 36, B.furnace, 1);
    // Garten
    for (let x = 36; x <= 41; x++) for (let z = 22; z <= 24; z++) { for (let y = 24; y < 27; y++) this.put(x, y, z, AIR); if (z === 23) this.put(x, 23, z, B.water); else { this.put(x, 23, z, B.farmland); this.put(x, 24, z, B.wheat, r.int(8)); } }
    for (const [x, z] of [[35, 21], [42, 21], [35, 25], [42, 25]]) if (world.getBlock(x, 23, z) !== AIR && !world.isSolid(x, 24, z)) this.put(x, 24, z, B.pumpkin);
  },
  start() { return [32.5, world.getHeight(32, 20), 20.5]; }
};
