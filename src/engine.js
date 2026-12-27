/* ===== 1. Hilfen ===== */
// ---- World constants --------------------------------------------------------
const CHUNK_W = 16;            // chunk width (x and z)
const CHUNK_H = 64;            // Welthoehe (Original 128, fuer Tablets halbiert)
const CHUNK_VOL = CHUNK_W * CHUNK_W * 128; // Index-Layout des Originals bleibt (7 Bit fuer y)
const SEA_LEVEL = 20;
const TICK_RATE = 20;          // simulation ticks per second (like vanilla)
const TICK_DT = 1 / TICK_RATE;
const DAY_LENGTH = 24000;

// Block index inside a chunk: x (4 bits) | z (4 bits) | y (7 bits)
// Keeping y contiguous makes column scans (heightmaps, sky light) cache friendly.
function bidx(x, y, z) { return (x << 11) | (z << 7) | y; }

// Direction tables: +x, -x, +y, -y, +z, -z (face index order used everywhere)
const DIRS = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
const FACE_PX = 0, FACE_NX = 1, FACE_PY = 2, FACE_NY = 3, FACE_PZ = 4, FACE_NZ = 5;
const HDIRS = [[1,0,0],[-1,0,0],[0,0,1],[0,0,-1]]; // horizontal only

// ---- Small math helpers -----------------------------------------------------
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const floor = Math.floor;
const dist2 = (ax, ay, az, bx, by, bz) => (ax-bx)*(ax-bx) + (ay-by)*(ay-by) + (az-bz)*(az-bz);
function hexToRgb(hex) { const n = parseInt(hex.replace('#',''), 16); return [((n>>16)&255)/255, ((n>>8)&255)/255, (n&255)/255]; }
function rgbToHex(r, g, b) { return '#' + [r,g,b].map(v => clamp(Math.round(v),0,255).toString(16).padStart(2,'0')).join(''); }
function mixColor(a, b, t) { return [lerp(a[0],b[0],t), lerp(a[1],b[1],t), lerp(a[2],b[2],t)]; }

// Pack integer world coordinates into a single number usable as a Map key.
// x,z in ±2^20, y in 0..255. Stays below 2^53 so it is an exact double.
function posKey(x, y, z) { return ((x + 1048576) * 256 + y) * 2097152 + (z + 1048576); }
function chunkKey(cx, cz) { return ((cx + 32768) << 16) | ((cz + 32768) & 0xffff); }

// ---- Seeded PRNG (mulberry32) ----------------------------------------------
function hashString(str) {
  // cyrb53-ish 32-bit hash so string seeds map to integers
  let h1 = 0xdeadbeef ^ 7, h2 = 0x41c6ce57 ^ 7;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0) ^ (h1 >>> 0);
}
class Rand {
  constructor(seed) { this.s = (typeof seed === 'string' ? hashString(seed) : (seed | 0)) >>> 0; if (this.s === 0) this.s = 0x9e3779b9; }
  next() { // [0,1)
    let t = (this.s += 0x6D2B79F5) >>> 0;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  int(n) { return floor(this.next() * n); }                  // 0..n-1
  range(a, b) { return a + this.next() * (b - a); }
  irange(a, b) { return a + this.int(b - a + 1); }           // inclusive
  chance(p) { return this.next() < p; }
  pick(arr) { return arr[this.int(arr.length)]; }
}
// Global random for non-deterministic gameplay (mobs, drops, particles)
const rng = new Rand(Date.now() & 0x7fffffff);

// ---- Simplex noise (2D + 3D), seeded --------------------------------------
class Noise {
  constructor(seed) {
    const r = new Rand(seed);
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) { const j = r.int(i + 1); const t = p[i]; p[i] = p[j]; p[j] = t; }
    this.perm = new Uint8Array(512);
    this.permMod12 = new Uint8Array(512);
    for (let i = 0; i < 512; i++) { this.perm[i] = p[i & 255]; this.permMod12[i] = this.perm[i] % 12; }
  }
  static grad3 = [[1,1,0],[-1,1,0],[1,-1,0],[-1,-1,0],[1,0,1],[-1,0,1],[1,0,-1],[-1,0,-1],[0,1,1],[0,-1,1],[0,1,-1],[0,-1,-1]];
  noise2(xin, yin) {
    const F2 = 0.3660254037844386, G2 = 0.21132486540518713;
    const perm = this.perm, pm = this.permMod12, g = Noise.grad3;
    let n0 = 0, n1 = 0, n2 = 0;
    const s = (xin + yin) * F2;
    const i = floor(xin + s), j = floor(yin + s);
    const t = (i + j) * G2;
    const x0 = xin - (i - t), y0 = yin - (j - t);
    let i1, j1; if (x0 > y0) { i1 = 1; j1 = 0; } else { i1 = 0; j1 = 1; }
    const x1 = x0 - i1 + G2, y1 = y0 - j1 + G2, x2 = x0 - 1 + 2 * G2, y2 = y0 - 1 + 2 * G2;
    const ii = i & 255, jj = j & 255;
    let t0 = 0.5 - x0 * x0 - y0 * y0;
    if (t0 >= 0) { const gi = pm[ii + perm[jj]]; t0 *= t0; n0 = t0 * t0 * (g[gi][0] * x0 + g[gi][1] * y0); }
    let t1 = 0.5 - x1 * x1 - y1 * y1;
    if (t1 >= 0) { const gi = pm[ii + i1 + perm[jj + j1]]; t1 *= t1; n1 = t1 * t1 * (g[gi][0] * x1 + g[gi][1] * y1); }
    let t2 = 0.5 - x2 * x2 - y2 * y2;
    if (t2 >= 0) { const gi = pm[ii + 1 + perm[jj + 1]]; t2 *= t2; n2 = t2 * t2 * (g[gi][0] * x2 + g[gi][1] * y2); }
    return 70 * (n0 + n1 + n2); // roughly [-1, 1]
  }
  noise3(xin, yin, zin) {
    const F3 = 1 / 3, G3 = 1 / 6;
    const perm = this.perm, pm = this.permMod12, g = Noise.grad3;
    let n0 = 0, n1 = 0, n2 = 0, n3 = 0;
    const s = (xin + yin + zin) * F3;
    const i = floor(xin + s), j = floor(yin + s), k = floor(zin + s);
    const t = (i + j + k) * G3;
    const x0 = xin - (i - t), y0 = yin - (j - t), z0 = zin - (k - t);
    let i1, j1, k1, i2, j2, k2;
    if (x0 >= y0) {
      if (y0 >= z0) { i1 = 1; j1 = 0; k1 = 0; i2 = 1; j2 = 1; k2 = 0; }
      else if (x0 >= z0) { i1 = 1; j1 = 0; k1 = 0; i2 = 1; j2 = 0; k2 = 1; }
      else { i1 = 0; j1 = 0; k1 = 1; i2 = 1; j2 = 0; k2 = 1; }
    } else {
      if (y0 < z0) { i1 = 0; j1 = 0; k1 = 1; i2 = 0; j2 = 1; k2 = 1; }
      else if (x0 < z0) { i1 = 0; j1 = 1; k1 = 0; i2 = 0; j2 = 1; k2 = 1; }
      else { i1 = 0; j1 = 1; k1 = 0; i2 = 1; j2 = 1; k2 = 0; }
    }
    const x1 = x0 - i1 + G3, y1 = y0 - j1 + G3, z1 = z0 - k1 + G3;
    const x2 = x0 - i2 + 2 * G3, y2 = y0 - j2 + 2 * G3, z2 = z0 - k2 + 2 * G3;
    const x3 = x0 - 1 + 3 * G3, y3 = y0 - 1 + 3 * G3, z3 = z0 - 1 + 3 * G3;
    const ii = i & 255, jj = j & 255, kk = k & 255;
    let t0 = 0.6 - x0 * x0 - y0 * y0 - z0 * z0;
    if (t0 >= 0) { const gi = pm[ii + perm[jj + perm[kk]]]; t0 *= t0; n0 = t0 * t0 * (g[gi][0] * x0 + g[gi][1] * y0 + g[gi][2] * z0); }
    let t1 = 0.6 - x1 * x1 - y1 * y1 - z1 * z1;
    if (t1 >= 0) { const gi = pm[ii + i1 + perm[jj + j1 + perm[kk + k1]]]; t1 *= t1; n1 = t1 * t1 * (g[gi][0] * x1 + g[gi][1] * y1 + g[gi][2] * z1); }
    let t2 = 0.6 - x2 * x2 - y2 * y2 - z2 * z2;
    if (t2 >= 0) { const gi = pm[ii + i2 + perm[jj + j2 + perm[kk + k2]]]; t2 *= t2; n2 = t2 * t2 * (g[gi][0] * x2 + g[gi][1] * y2 + g[gi][2] * z2); }
    let t3 = 0.6 - x3 * x3 - y3 * y3 - z3 * z3;
    if (t3 >= 0) { const gi = pm[ii + 1 + perm[jj + 1 + perm[kk + 1]]]; t3 *= t3; n3 = t3 * t3 * (g[gi][0] * x3 + g[gi][1] * y3 + g[gi][2] * z3); }
    return 32 * (n0 + n1 + n2 + n3);
  }
  // Fractal Brownian motion helpers
  fbm2(x, y, octaves = 4, lacunarity = 2, gain = 0.5) {
    let sum = 0, amp = 1, freq = 1, norm = 0;
    for (let o = 0; o < octaves; o++) { sum += amp * this.noise2(x * freq, y * freq); norm += amp; amp *= gain; freq *= lacunarity; }
    return sum / norm;
  }
  fbm3(x, y, z, octaves = 3, lacunarity = 2, gain = 0.5) {
    let sum = 0, amp = 1, freq = 1, norm = 0;
    for (let o = 0; o < octaves; o++) { sum += amp * this.noise3(x * freq, y * freq, z * freq); norm += amp; amp *= gain; freq *= lacunarity; }
    return sum / norm;
  }
  // Ridged noise: sharp mountain ridges
  ridge2(x, y, octaves = 4) {
    let sum = 0, amp = 0.5, freq = 1, prev = 1;
    for (let o = 0; o < octaves; o++) {
      let n = 1 - Math.abs(this.noise2(x * freq, y * freq)); n *= n; sum += n * amp * prev; prev = n; freq *= 2; amp *= 0.5;
    }
    return sum;
  }
}

// ---- Growable typed buffer for mesh building --------------------------------
class GrowBuf {
  constructor(cap = 1 << 16, Type = Float32Array) { this.a = new Type(cap); this.n = 0; this.Type = Type; }
  reset() { this.n = 0; }
  ensure(extra) {
    if (this.n + extra > this.a.length) {
      let cap = this.a.length * 2; while (cap < this.n + extra) cap *= 2;
      const b = new this.Type(cap); b.set(this.a.subarray(0, this.n)); this.a = b;
    }
  }
  push(v) { if (this.n >= this.a.length) this.ensure(1); this.a[this.n++] = v; }
  slice() { return this.a.slice(0, this.n); }
}

// ---- Tick scheduler: run callbacks N game ticks in the future ---------------
// Used by fluids, falling blocks, redstone torches, fire, spawners.
const Scheduler = {
  tick: 0,
  buckets: new Map(), // tick -> array of {x,y,z,type}
  pending: new Set(), // dedupe key posKey*8+type
  add(x, y, z, delay, type = 0) {
    const t = this.tick + Math.max(1, delay | 0);
    const dk = posKey(x, y, z) * 8 + type;
    if (this.pending.has(dk)) return;
    this.pending.add(dk);
    let b = this.buckets.get(t); if (!b) { b = []; this.buckets.set(t, b); }
    b.push({ x, y, z, type, dk });
  },
  // Called once per game tick by the main loop. `handler(x,y,z,type)` executes the update.
  run(handler) {
    this.tick++;
    const b = this.buckets.get(this.tick);
    if (!b) return;
    this.buckets.delete(this.tick);
    for (const e of b) { this.pending.delete(e.dk); handler(e.x, e.y, e.z, e.type); }
  },
  clear() { this.buckets.clear(); this.pending.clear(); this.tick = 0; }
};

// Tiny event bus so systems can react to world changes without hard coupling.
const Events = {
  map: new Map(),
  on(name, fn) { if (!this.map.has(name)) this.map.set(name, []); this.map.get(name).push(fn); },
  emit(name, ...args) { const l = this.map.get(name); if (l) for (const fn of l) fn(...args); }
};

// Query helper
const $ = (id) => document.getElementById(id);
/* ===== 2. Block-Verzeichnis ===== */
// Face index order everywhere: 0:+x(east) 1:-x(west) 2:+y(top) 3:-y(bottom) 4:+z(south) 5:-z(north)
const FACING_FACE = [FACE_PZ, FACE_NX, FACE_NZ, FACE_PX]; // facing meta 0..3 -> which face shows the "front" texture
const WOOL_COLORS = {
  white: '#f9fffe', orange: '#f9801d', magenta: '#c74ebd', light_blue: '#3ab3da', yellow: '#fed83d', lime: '#80c71f',
  pink: '#f38baa', gray: '#474f52', light_gray: '#9d9d97', cyan: '#169c9c', purple: '#8932b8', blue: '#3c44aa',
  brown: '#835432', green: '#5e7c16', red: '#b02e26', black: '#1d1d21'
};
const WOOL_NAMES = Object.keys(WOOL_COLORS);

// Convert a texture spec into 6 face texture names (see face order above).
function texFaces(tex) {
  if (typeof tex === 'string') return [tex, tex, tex, tex, tex, tex];
  const all = tex.all, side = tex.side || all;
  return [
    tex.px || side, tex.nx || side,
    tex.top || tex.py || all, tex.bottom || tex.ny || tex.top || all,
    tex.pz || tex.front || side, tex.nz || side
  ];
}

const Blocks = {
  byId: [], byName: {}, textureNames: new Set(),
  define(name, o = {}) {
    const id = this.byId.length;
    if (id > 255) throw new Error('Too many blocks for Uint8Array storage');
    const model = o.model || 'cube';
    const transparent = !!o.transparent;
    const b = {
      id, name, displayName: o.displayName || prettify(name),
      tex: o.tex || name,
      model,
      hardness: o.hardness === undefined ? 1 : o.hardness,     // seconds to mine by hand (base). -1 = unbreakable
      tool: o.tool || null,                                     // preferred tool kind
      tier: o.tier || 0,                                        // minimum tool level to harvest when requiresTool
      requiresTool: !!o.requiresTool,
      solid: o.solid === undefined ? (model === 'cube' || model === 'box' || model === 'door') : o.solid,
      transparent,
      cullSame: o.cullSame === undefined ? true : o.cullSame,   // hide faces between two blocks of the same id
      opaque: o.opaque === undefined ? (model === 'cube' && !transparent) : o.opaque, // blocks light + hides neighbours' faces
      opacity: o.opacity || 0,                                  // light attenuation when not opaque
      light: o.light || 0,                                      // emitted light 0..15
      tint: o.tint || null,                                     // 'grass' | 'foliage' | 'water' | 'birch' | 'spruce' | {top:...}
      drops: o.drops,                                           // undefined=self, string=item, fn(rand, meta, heldItem)=>[{item,count}]
      replaceable: !!o.replaceable,                             // placing a block into it overwrites it
      flammable: o.flammable || 0,                              // fire spread chance weight
      box: o.box || null,                                       // [x0,y0,z0,x1,y1,z1] in 1/16 units for 'box'/'layer' models
      variants: o.variants || null,                             // fn(meta) -> tex spec override
      facing: !!o.facing,                                       // stores a horizontal facing in meta bits 0-1
      liquid: !!o.liquid, climbable: !!o.climbable, gravity: !!o.gravity,
      damage: o.damage || 0,                                    // contact damage (cactus, fire, lava)
      needsSupport: o.needsSupport || null,                     // 'below' | 'wall' | 'farmland' | 'any'
      interactive: o.interactive || null,                       // screen/behaviour opened on right click
      tileEntity: !!o.tileEntity,
      noItem: !!o.noItem,
      icon: o.icon || (model === 'cube' || model === 'box' ? 'cube' : 'flat'),
      itemTex: o.itemTex || null,                               // explicit inventory sprite texture
      extraTex: o.extraTex || [],                               // additional textures this block draws (animated stages etc.)
      tiles: null, variantTiles: null, facingTiles: null,       // resolved atlas indices (filled by resolveTiles)
      // behaviour hooks (attached by later systems)
      onUse: null, onRandomTick: null, onNeighborChange: null, onPlace: null, onBreak: null, onEntityInside: null
    };
    this.byId[id] = b; this.byName[name] = b;
    if (model !== 'none') for (const t of texFaces(b.tex)) this.textureNames.add(t);
    for (const t of b.extraTex) this.textureNames.add(t);
    if (b.variants) for (let m = 0; m < 16; m++) { const v = b.variants(m); if (v) for (const t of texFaces(v)) this.textureNames.add(t); }
    if (b.itemTex) this.textureNames.add(b.itemTex);
    return b;
  },
  get(name) { const b = this.byName[name]; if (!b) throw new Error('Unknown block ' + name); return b; },
  // Resolve texture names into atlas tile indices once the atlas knows all names.
  resolveTiles(atlas) {
    for (const b of this.byId) {
      const base = texFaces(b.tex).map(n => atlas.index(n));
      b.tiles = base;
      if (b.variants) {
        b.variantTiles = [];
        for (let m = 0; m < 16; m++) { const v = b.variants(m); b.variantTiles[m] = v ? texFaces(v).map(n => atlas.index(n)) : null; }
      }
      if (b.facing && typeof b.tex === 'object' && b.tex.front) {
        b.facingTiles = [];
        for (let m = 0; m < 4; m++) {
          const t = base.slice();
          const side = atlas.index(b.tex.side || b.tex.all);
          t[FACE_PX] = side; t[FACE_NX] = side; t[FACE_PZ] = side; t[FACE_NZ] = side;
          t[FACING_FACE[m]] = atlas.index(b.tex.front);
          b.facingTiles[m] = t;
        }
      }
    }
  },
  // Atlas indices of the 6 faces for a block with the given meta
  tilesFor(b, meta) {
    if (b.facingTiles) return b.facingTiles[meta & 3];
    if (b.variantTiles) { const v = b.variantTiles[meta & 15]; if (v) return v; }
    return b.tiles;
  }
};
function prettify(name) { return name.split('_').map(s => s.charAt(0).toUpperCase() + s.slice(1)).join(' '); }

// Shorthand: B.stone -> id. Filled after all definitions.
const B = {};

// ---- Bloecke von Cans Welt -------------------------------------------------
// hardness = Sekunden bis zum Abbau, -1 = festgeschraubt
Blocks.define('air', { model: 'none', solid: false, transparent: true, replaceable: true, hardness: 0, noItem: true, cullSame: false, opaque: false });
Blocks.define('bedrock', { displayName: 'Urgestein', hardness: -1 });
Blocks.define('grass_block', { displayName: 'Gras', tex: { top: 'grass_block_top', side: 'grass_block_side', bottom: 'dirt' }, tint: { top: 'grass' }, hardness: 0.22 });
Blocks.define('dirt', { displayName: 'Erde', hardness: 0.2 });
Blocks.define('stone', { displayName: 'Stein', hardness: 0.4 });
Blocks.define('cobblestone', { displayName: 'Pflasterstein', hardness: 0.4 });
Blocks.define('mossy_cobblestone', { displayName: 'Moosstein', hardness: 0.4 });
Blocks.define('stone_bricks', { displayName: 'Steinziegel', hardness: 0.4 });
Blocks.define('sand', { displayName: 'Sand', hardness: 0.2, gravity: true });
for (const [w, n] of [['oak', 'Eiche'], ['birch', 'Birke'], ['spruce', 'Tanne']]) {
  Blocks.define(w + '_log', { displayName: w === 'oak' ? 'Baumstamm' : n + 'nstamm', tex: { top: w + '_log_top', side: w + '_log' }, hardness: 0.35 });
  Blocks.define(w + '_planks', { displayName: w === 'oak' ? 'Holzbretter' : w === 'birch' ? 'Helle Bretter' : 'Dunkle Bretter', hardness: 0.3 });
  Blocks.define(w + '_leaves', { displayName: w === 'oak' ? 'Blätter' : n + 'nblätter', hardness: 0.12, transparent: true, opacity: 1, tint: w === 'oak' ? 'foliage' : w });
}
Blocks.define('bookshelf', { displayName: 'Bücherregal', tex: { top: 'oak_planks', bottom: 'oak_planks', side: 'bookshelf' }, hardness: 0.3 });
Blocks.define('ladder', { displayName: 'Leiter', model: 'ladder', solid: false, transparent: true, hardness: 0.15, climbable: true, needsSupport: 'wall', icon: 'flat' });
Blocks.define('oak_door', { displayName: 'Tür', model: 'door', tex: { all: 'oak_door_bottom', top: 'oak_door_top', bottom: 'oak_door_bottom' }, itemTex: 'oak_door', hardness: 0.3, transparent: true, opaque: false, cullSame: false, icon: 'flat' });
Blocks.define('water', { displayName: 'Wasser', model: 'liquid', liquid: true, solid: false, transparent: true, opacity: 2, tint: 'water', replaceable: true, hardness: 100, noItem: true, tex: 'water_still' });
Blocks.define('short_grass', { displayName: 'Hohes Gras', model: 'cross', solid: false, transparent: true, hardness: 0.05, replaceable: true, tint: 'grass', needsSupport: 'below', icon: 'flat' });
for (const [f, n] of [['dandelion', 'Löwenzahn'], ['poppy', 'Mohnblume'], ['cornflower', 'Kornblume'], ['oxeye_daisy', 'Margerite']]) Blocks.define(f, { displayName: n, model: 'cross', solid: false, transparent: true, hardness: 0.05, needsSupport: 'below', icon: 'flat' });
Blocks.define('torch', { displayName: 'Fackel', model: 'torch', solid: false, transparent: true, light: 14, hardness: 0.1, needsSupport: 'any', icon: 'flat' });
// Fundstuecke aus der Hoehle
Blocks.define('gold_ore', { displayName: 'Gold-Erz', hardness: 0.7 });
Blocks.define('diamond_ore', { displayName: 'Diamant-Erz', hardness: 0.8 });
// Spezial-Bloecke aus dem Laden
Blocks.define('glass', { displayName: 'Glas', hardness: 0.15, transparent: true });
Blocks.define('glowstone', { displayName: 'Leucht-Block', hardness: 0.3, light: 15 });
Blocks.define('gold_block', { displayName: 'Gold-Block', hardness: 0.5 });
Blocks.define('diamond_block', { displayName: 'Diamant-Block', hardness: 0.6 });
const NOPPEN = { rot: '#d8231f', blau: '#1f64c8', gelb: '#ffc81e', gruen: '#2f9e44', orange: '#ff8a1f', weiss: '#f1f1ec', schwarz: '#2b2d33' };
const NOPPEN_NAME = { rot: 'Roter', blau: 'Blauer', gelb: 'Gelber', gruen: 'Grüner', orange: 'Oranger', weiss: 'Weißer', schwarz: 'Schwarzer' };
for (const k of Object.keys(NOPPEN)) Blocks.define('stein_' + k, { displayName: NOPPEN_NAME[k] + ' Noppenstein', tex: { top: 'noppe_' + k, bottom: 'glatt_' + k, side: 'glatt_' + k }, hardness: 0.25 });
// Feste Einrichtung der Huette
Blocks.define('tresor', { displayName: 'Blitz-Tresor', tex: { top: 'tresor_side', bottom: 'tresor_side', side: 'tresor_side', front: 'tresor_front' }, hardness: -1, facing: true, interactive: 'tresor' });
Blocks.define('laden', { displayName: 'Laden', tex: { top: 'laden_top', bottom: 'oak_planks', side: 'laden_side', front: 'laden_front' }, hardness: -1, facing: true, interactive: 'laden' });
Blocks.define('schild_pfosten', { displayName: 'Schild', model: 'box', box: [6, 0, 6, 10, 16, 10], tex: 'spruce_planks', hardness: -1, transparent: true, opaque: false, cullSame: false, interactive: 'schild', noItem: true });
// ---- Weitere Bloecke aus Voxelcraft ----
const D = (n, d, o = {}) => Blocks.define(n, Object.assign({ displayName: d, hardness: 0.4 }, o));
D('granite', 'Granit'); D('diorite', 'Weißer Stein'); D('andesite', 'Grauer Stein'); D('gravel', 'Kies', { hardness: 0.22, gravity: true });
D('sandstone', 'Sandstein', { tex: { top: 'sandstone_top', bottom: 'sandstone_bottom', side: 'sandstone' } });
D('snow_block', 'Schnee', { tex: 'snow', hardness: 0.15 }); D('ice', 'Eis', { hardness: 0.25, transparent: true, opacity: 1 });
D('netherrack', 'Rotfels'); D('end_stone', 'Mondstein'); D('obsidian', 'Vulkanglas', { hardness: 1 });
D('cactus', 'Kaktus', { model: 'box', box: [1, 0, 1, 15, 16, 15], tex: { top: 'cactus_top', bottom: 'cactus_bottom', side: 'cactus_side' }, hardness: 0.2, transparent: true, opaque: false, cullSame: false, needsSupport: 'below' });
D('dead_bush', 'Dürrer Busch', { model: 'cross', solid: false, transparent: true, hardness: 0.05, needsSupport: 'below', icon: 'flat' });
D('fern', 'Farn', { model: 'cross', solid: false, transparent: true, hardness: 0.05, replaceable: true, tint: 'grass', needsSupport: 'below', icon: 'flat' });
for (const [w, n] of [['oak', 'Eichen'], ['birch', 'Birken'], ['spruce', 'Tannen']]) D(w + '_sapling', n + '-Setzling', { model: 'cross', solid: false, transparent: true, hardness: 0.05, needsSupport: 'below', icon: 'flat' });
D('pumpkin', 'Kürbis', { tex: { top: 'pumpkin_top', bottom: 'pumpkin_top', side: 'pumpkin_side' }, hardness: 0.3 });
D('jack_o_lantern', 'Kürbis-Laterne', { tex: { top: 'pumpkin_top', bottom: 'pumpkin_top', side: 'pumpkin_side', front: 'jack_o_lantern' }, hardness: 0.3, light: 15, facing: true });
D('dirt_path', 'Trampelpfad', { model: 'box', box: [0, 0, 0, 16, 15, 16], tex: { top: 'dirt_path_top', side: 'dirt_path_side', bottom: 'dirt' }, hardness: 0.2, transparent: true, opaque: false, cullSame: false });
D('farmland', 'Beet', { model: 'box', box: [0, 0, 0, 16, 15, 16], tex: { top: 'farmland_moist', side: 'dirt', bottom: 'dirt' }, hardness: 0.2, transparent: true, opaque: false, cullSame: false, noItem: true });
D('wheat', 'Weizen', { model: 'crop', solid: false, transparent: true, hardness: 0.05, needsSupport: 'below', noItem: true, tex: 'wheat_stage7', extraTex: [0, 1, 2, 3, 4, 5, 6, 7].map(i => 'wheat_stage' + i) });
const TRUHE = { model: 'box', box: [1, 0, 1, 15, 14, 15], hardness: 0.3, facing: true, transparent: true, opaque: false, cullSame: false };
D('chest', 'Truhe', Object.assign({ tex: { top: 'chest_top', bottom: 'chest_top', side: 'chest_side', front: 'chest_front' }, interactive: 'truhe' }, TRUHE));
D('schatztruhe', 'Schatztruhe', Object.assign({ tex: { top: 'schatz_top', bottom: 'schatz_top', side: 'schatz_side', front: 'schatz_front' }, interactive: 'schatz', light: 7, noItem: true }, TRUHE));
D('crafting_table', 'Werkbank', { tex: { top: 'crafting_table_top', bottom: 'oak_planks', side: 'crafting_table_side', front: 'crafting_table_front' }, facing: true, interactive: 'werkbank' });
D('furnace', 'Ofen', { tex: { top: 'furnace_top', bottom: 'furnace_top', side: 'furnace_side', front: 'furnace_front' }, facing: true, interactive: 'ofen' });
D('furnace_lit', 'Ofen', { tex: { top: 'furnace_top', bottom: 'furnace_top', side: 'furnace_side', front: 'furnace_front_on' }, facing: true, light: 13, interactive: 'ofen', noItem: true });
const WOLLE = { white: 'Weiße', orange: 'Orange', magenta: 'Magenta', light_blue: 'Hellblaue', yellow: 'Gelbe', lime: 'Hellgrüne', pink: 'Rosa', gray: 'Graue', light_gray: 'Hellgraue', cyan: 'Türkise', purple: 'Lila', blue: 'Blaue', brown: 'Braune', green: 'Grüne', red: 'Rote', black: 'Schwarze' };
for (const c of WOOL_NAMES) D(c + '_wool', WOLLE[c] + ' Wolle', { hardness: 0.2 });
D('coal_ore', 'Kohle-Erz', { hardness: 0.6 }); D('iron_ore', 'Eisen-Erz', { hardness: 0.7 }); D('redstone_ore', 'Strom-Erz', { hardness: 0.7, light: 5 }); D('lapis_ore', 'Lasur-Erz', { hardness: 0.7 }); D('emerald_ore', 'Smaragd-Erz', { hardness: 0.8 });
D('coal_block', 'Kohle-Block'); D('iron_block', 'Eisen-Block', { hardness: 0.5 }); D('lapis_block', 'Lasur-Block', { hardness: 0.5 }); D('emerald_block', 'Smaragd-Block', { hardness: 0.5 });
D('lava', 'Lava', { model: 'liquid', liquid: true, solid: false, transparent: true, light: 15, replaceable: true, hardness: 100, noItem: true, tex: 'lava_still' });
D('tnt', 'Rumms-Kiste', { tex: { top: 'tnt_top', bottom: 'tnt_bottom', side: 'rumms_side' }, hardness: 0.2, interactive: 'rumms' });
D('redstone_block', 'Strom-Block'); D('redstone_lamp', 'Lampe', { hardness: 0.3 }); D('redstone_lamp_on', 'Lampe', { hardness: 0.3, light: 15, noItem: true });
D('redstone_wire', 'Stromkabel', { model: 'wire', tex: 'redstone_dust_dot', extraTex: ['redstone_dust_line0'], solid: false, transparent: true, hardness: 0.05, needsSupport: 'below', icon: 'flat', itemTex: 'kabel_bild' });
D('redstone_torch', 'Strom-Fackel', { model: 'torch', solid: false, transparent: true, light: 7, hardness: 0.05, needsSupport: 'any', icon: 'flat' });
D('redstone_torch_off', 'Strom-Fackel', { model: 'torch', solid: false, transparent: true, hardness: 0.05, needsSupport: 'any', icon: 'flat', noItem: true });
D('lever', 'Schalter', { model: 'lever', tex: 'lever', extraTex: ['cobblestone'], solid: false, transparent: true, hardness: 0.1, needsSupport: 'below', interactive: 'schalter', icon: 'flat', itemTex: 'schalter_bild' });
// ---- Moebel: aus mehreren Kaestchen, vorne = +Z. [x0,y0,z0,x1,y1,z1,Textur,(Textur vorne)] ----
const MOEBEL = [];
const MO = (n, d, teile, o = {}) => {
  D(n, d, Object.assign({ model: 'moebel', solid: true, transparent: true, opaque: false, cullSame: false, facing: true, hardness: 0.25, icon: 'moebel', tex: teile[0][6] }, o)); MOEBEL.push(n);
  const b = Blocks.byName[n]; b.teile = teile; b.teile2 = o.teile2 || null; b.art = o.art || 'holz'; b.iconTeile = o.iconTeile || teile; b.sitz = o.sitz || 0;
  const huelle = (l) => l.reduce((a, t) => [Math.min(a[0], t[0]), Math.min(a[1], t[1]), Math.min(a[2], t[2]), Math.max(a[3], t[3]), Math.max(a[4], t[4]), Math.max(a[5], t[5])], [16, 16, 16, 0, 0, 0]);
  b.koll = o.koll || [huelle(teile)]; for (const t of [...teile, ...(o.teile2 || [])]) { Blocks.textureNames.add(t[6]); if (t[7]) Blocks.textureNames.add(t[7]); }
};
// Drehen wie bei Truhe und Ofen: Blickrichtung 0..3 steckt in den unteren zwei Bits
const drehe = (b, m) => m === 0 ? b : m === 1 ? [16 - b[5], b[1], b[0], 16 - b[2], b[4], b[3]] : m === 2 ? [16 - b[3], b[1], 16 - b[5], 16 - b[0], b[4], 16 - b[2]] : [b[2], b[1], 16 - b[3], b[5], b[4], 16 - b[0]];
const VORNE = [[0, 1], [-1, 0], [0, -1], [1, 0]];
const BETTEN = { rot: ['Rotes', 'red'], blau: ['Blaues', 'blue'], gruen: ['Grünes', 'lime'], rosa: ['Rosa', 'pink'], gelb: ['Gelbes', 'yellow'], lila: ['Lila', 'purple'] };
for (const k of Object.keys(BETTEN)) {
  const w = BETTEN[k][1] + '_wool', h = 'spruce_planks', W = 'white_wool';
  const fuss = [[1, 0, 13, 3, 3, 15, h], [13, 0, 13, 15, 3, 15, h], [0, 3, 0, 16, 5, 16, h], [0.5, 5, 0, 15.5, 9, 15, w], [0, 5, 15, 16, 11, 16, h]];
  const kopf = [[1, 0, 1, 3, 3, 3, h], [13, 0, 1, 15, 3, 3, h], [0, 3, 0, 16, 5, 16, h], [0.5, 5, 1, 15.5, 8.6, 9, W], [0.5, 5, 9, 15.5, 9, 16, w], [2.5, 8.6, 2, 13.5, 10.6, 7, W], [0, 5, 0, 16, 14, 1, h]];
  MO('bett_' + k, BETTEN[k][0] + ' Bett', fuss, { teile2: kopf, interactive: 'bett', koll: [[0, 0, 0, 16, 9, 16]], iconTeile: [...kopf, ...fuss.map(t => [t[0], t[1], t[2] + 16, t[3], t[4], t[5] + 16, t[6]])] });
}
{
  const H = 'oak_planks', T = 'spruce_planks', L = 'birch_planks', M = 'moebel_weiss', C2 = 'moebel_chrom';
  const beine = (h, a, b, t) => [[a, 0, a, a + 2, h, a + 2, t], [b, 0, a, b + 2, h, a + 2, t], [a, 0, b, a + 2, h, b + 2, t], [b, 0, b, b + 2, h, b + 2, t]];
  MO('tisch', 'Tisch', [[0, 13, 0, 16, 16, 16, H], ...beine(13, 1, 13, 'oak_log')]);
  MO('stuhl', 'Stuhl', [[2, 7, 2, 14, 9, 14, H], ...beine(7, 2, 12, T), [2, 9, 2, 14, 16, 4, H]], { interactive: 'sitz', sitz: 9, koll: [[2, 0, 2, 14, 9, 14], [2, 9, 2, 14, 16, 4]] });
  MO('sessel', 'Sessel', [[1, 0, 1, 15, 7, 15, 'green_wool'], [3, 7, 4, 13, 9, 15, 'lime_wool'], [1, 7, 1, 15, 16, 4, 'green_wool'], [1, 7, 4, 3, 12, 15, 'green_wool'], [13, 7, 4, 15, 12, 15, 'green_wool']], { interactive: 'sitz', sitz: 9, koll: [[1, 0, 1, 15, 9, 15], [1, 9, 1, 15, 16, 4]], art: 'stoff' });
  MO('sofa', 'Sofa', [[0, 1, 1, 16, 7, 15, 'blue_wool'], [0.4, 7, 4, 15.6, 9, 15, 'light_blue_wool'], [0, 7, 1, 16, 16, 4, 'blue_wool']], { interactive: 'sitz', sitz: 9, koll: [[0, 0, 1, 16, 9, 15], [0, 9, 1, 16, 16, 4]], art: 'stoff' });
  MO('schrank', 'Schrank', [[0, 0, 1, 16, 16, 15, T, 'schrank_vorn']]);
  MO('kommode', 'Kommode', [[0, 0, 2, 16, 13, 15, L, 'kommode_vorn'], [0, 13, 1, 16, 14, 16, H]]);
  MO('computer', 'Computer-Tisch', [[0, 8, 0, 16, 10, 16, L], [1, 0, 1, 3, 8, 15, T], [13, 0, 1, 15, 8, 15, T], [7, 10, 4, 9, 11, 7, 'coal_block'], [2, 11, 4, 14, 16, 5.5, 'coal_block', 'bild_pc'], [3, 10, 9, 13, 10.6, 13, 'moebel_weiss']], { interactive: 'computer', art: 'technik' });
  MO('stehlampe', 'Stehlampe', [[5, 0, 5, 11, 1, 11, 'coal_block'], [7.3, 1, 7.3, 8.7, 10, 8.7, 'coal_block'], [3.5, 9, 3.5, 12.5, 16, 12.5, 'lampe_schirm']], { light: 15, art: 'technik' });
  MO('laterne', 'Laterne', [[5, 0, 5, 11, 1, 11, 'coal_block'], [5.6, 1, 5.6, 10.4, 8, 10.4, 'glowstone'], [5, 8, 5, 11, 9.5, 11, 'coal_block'], [7, 9.5, 7, 9, 11, 9, 'coal_block']], { light: 15, art: 'technik' });
  MO('kerzen', 'Kerzen', [[2, 0, 2, 14, 1, 14, 'gold_block'], [3.5, 1, 7, 5.5, 7, 9, 'moebel_weiss'], [7, 1, 7, 9, 10, 9, 'moebel_weiss'], [10.5, 1, 7, 12.5, 6, 9, 'moebel_weiss'], [4, 7, 7.5, 5, 9, 8.5, 'flamme'], [7.5, 10, 7.5, 8.5, 12, 8.5, 'flamme'], [11, 6, 7.5, 12, 8, 8.5, 'flamme']], { light: 13, art: 'technik' });
  MO('kamin', 'Kamin', [[0, 0, 1, 16, 14, 15, 'stone_bricks', 'kamin_vorn'], [0, 14, 0, 16, 16, 16, T]], { light: 14, art: 'stein', interactive: 'kamin' });
  MO('kuehlschrank', 'Kühlschrank', [[1, 0, 1, 15, 16, 14, M, 'kuehl_vorn'], [12, 5, 14, 13, 13, 15, C2]], { interactive: 'kuehl', art: 'technik' });
  MO('herd', 'Herd', [[0, 0, 1, 16, 15, 15, M, 'herd_vorn'], [0, 15, 1, 16, 16, 15, 'herd_oben']], { art: 'technik', interactive: 'herd' });
  MO('spuele', 'Spüle', [[0, 0, 1, 16, 13, 15, L, 'schrank_vorn'], [0, 13, 1, 16, 14, 15, C2], [3, 14, 5, 13, 14.2, 13, 'water_still'], [7.2, 14, 2, 8.8, 16, 3.6, C2]], { interactive: 'wasserhahn' });
  MO('badewanne', 'Badewanne', [[0, 0, 0, 16, 2, 16, M], [0, 2, 0, 16, 9, 2, M], [0, 2, 14, 16, 9, 16, M], [0, 2, 2, 2, 9, 14, M], [14, 2, 2, 16, 9, 14, M], [2, 2, 2, 14, 7, 14, 'wanne_wasser'], [7, 9, 0, 9, 13, 2, C2]], { interactive: 'sitz', sitz: 3, art: 'stein', koll: [[0, 0, 0, 16, 9, 16]] });
  MO('toilette', 'Toilette', [[5, 0, 4, 11, 6, 12, M], [3.5, 6, 3, 12.5, 8, 14, M], [5, 8, 5, 11, 8.3, 12, 'wanne_wasser'], [3, 6, 0, 13, 15, 3, M], [7, 15, 1, 9, 15.6, 2, C2]], { interactive: 'klo', art: 'stein' });
  MO('waschbecken', 'Waschbecken', [[6, 0, 5, 10, 10, 9, M], [2, 10, 2, 14, 14, 13, M], [4, 14, 5, 12, 14.2, 12, 'wanne_wasser'], [7.2, 14, 2.4, 8.8, 16, 4, C2]], { interactive: 'wasserhahn', art: 'stein' });
  const tv = (b) => [[1, 0, 4, 15, 4, 13, T], [6, 4, 7, 10, 5, 10, 'coal_block'], [0, 5, 7, 16, 16, 9, 'coal_block', b]];
  MO('fernseher', 'Fernseher', tv('tv_aus'), { teile2: tv('tv_an'), interactive: 'tv', art: 'technik' });
  MO('klavier', 'Klavier', [[0, 0, 2, 16, 8, 10, T], [0, 8, 2, 16, 16, 7, T], [0, 8, 7, 16, 9.4, 14, 'klavier_tasten'], [1, 0, 12, 3, 8, 14, T], [13, 0, 12, 15, 8, 14, T]], { interactive: 'klavier' });
  MO('trampolin', 'Trampolin', [...beine(5, 0.5, 13.5, C2), [0, 5, 0, 16, 7, 16, 'trampolin_oben']], { art: 'stoff' });
  MO('zaun', 'Zaun', [[6.5, 0, 6.5, 9.5, 16, 9.5, H], [0, 5, 7.2, 16, 7.5, 8.8, H], [0, 11, 7.2, 16, 13.5, 8.8, H]]);
  MO('treppe', 'Treppe', [[0, 0, 0, 16, 8, 16, H], [0, 8, 0, 16, 16, 8, H]], { koll: [[0, 0, 0, 16, 8, 16], [0, 8, 0, 16, 16, 8]] });
  MO('steintreppe', 'Steintreppe', [[0, 0, 0, 16, 8, 16, 'stone_bricks'], [0, 8, 0, 16, 16, 8, 'stone_bricks']], { koll: [[0, 0, 0, 16, 8, 16], [0, 8, 0, 16, 16, 8]], art: 'stein' });
  MO('stufe', 'Halbe Stufe', [[0, 0, 0, 16, 8, 16, H]]);
  for (const [k, n, w] of [['rot', 'Roter', 'red'], ['blau', 'Blauer', 'blue'], ['gelb', 'Gelber', 'yellow'], ['rosa', 'Rosa', 'pink']]) MO('teppich_' + k, n + ' Teppich', [[0, 0, 0, 16, 1, 16, w + '_wool']], { art: 'stoff' });
  MO('blumentopf', 'Blumentopf', [[5, 0, 5, 11, 6, 11, 'orange_wool'], [5.5, 6, 5.5, 10.5, 6.2, 10.500, 'dirt'], [7.5, 6, 7.5, 8.5, 12, 8.5, 'lime_wool'], [6, 11, 6, 10, 15, 10, 'pink_wool'], [7, 12, 5.500, 9, 14, 10.500, 'yellow_wool']], { art: 'stoff' });
  MO('pokal', 'Goldpokal', [[4, 0, 4, 12, 3, 12, 'coal_block'], [7, 3, 7, 9, 7, 9, 'gold_block'], [4, 7, 4, 12, 15, 12, 'gold_block'], [2, 9, 7, 4, 13, 9, 'gold_block'], [12, 9, 7, 14, 13, 9, 'gold_block']], { interactive: 'pokal', art: 'stein' });
  MO('zielscheibe', 'Zielscheibe', [[0, 0, 5, 16, 16, 9, 'hay_seite', 'ziel_vorn'], [2, 0, 2, 4, 14, 5, T], [12, 0, 2, 14, 14, 5, T]], { interactive: 'ziel' });
  MO('puppe', 'Übungspuppe', [[7, 0, 7, 9, 5, 9, T], [4, 4, 5.500, 12, 11, 10.500, 'hay_seite'], [0, 8, 7, 16, 10, 9, T], [5, 11, 5, 11, 16, 11, 'hay_seite', 'puppe_kopf']], { interactive: 'puppe', art: 'stoff' });
}
for (let i = 0; i < 10; i++) Blocks.textureNames.add('destroy_stage_' + i);
Blocks.textureNames.add('missing');
for (const b of Blocks.byId) B[b.name] = b.id;
const AIR = 0;
const isLeaves = (id) => id === B.oak_leaves || id === B.birch_leaves || id === B.spruce_leaves;
const isLiquidId = (id) => id === B.water || id === B.lava;

// Gegenstaende, die keine Bloecke sind
const DINGE = {
  hacke: { d: 'Hacke', tex: 'iron_hoe', hilfe: 'Macht aus Gras und Erde ein Beet.' }, samen: { d: 'Weizen-Samen', tex: 'wheat_seeds', hilfe: 'Auf ein Beet setzen und warten.' },
  schere: { d: 'Schere', tex: 'shears', hilfe: 'Schert Schafe.' }, eimer: { d: 'Eimer', tex: 'bucket', hilfe: 'Schöpft Wasser und Lava.' },
  wassereimer: { d: 'Wasser-Eimer', tex: 'water_bucket' }, lavaeimer: { d: 'Lava-Eimer', tex: 'lava_bucket' },
  weizen: { d: 'Weizen', tex: 'wheat', hilfe: 'Damit fütterst du Tiere.' }, brot: { d: 'Brot', tex: 'bread', hilfe: 'Essen gibt 15 Sekunden Speed.' },
  spitzhacke: { d: 'Diamant-Spitzhacke', tex: 'diamond_pickaxe', hilfe: 'Baut 9 Blöcke auf einmal ab.' },
  ei_pig: { d: 'Schweine-Ei', tex: 'ei_pig' }, ei_cow: { d: 'Kuh-Ei', tex: 'ei_cow' }, ei_sheep: { d: 'Schaf-Ei', tex: 'ei_sheep' }, ei_chicken: { d: 'Hühner-Ei', tex: 'ei_chicken' }
};
// ---- Ausruestung: Stufen Holz, Stein, Eisen, Gold, Diamant ----
const STUFEN = { holz: ['Holz', 'wooden'], stein: ['Stein', 'stone'], eisen: ['Eisen', 'iron'], gold: ['Gold', 'golden'], diamant: ['Diamant', 'diamond'] }, STUFE = Object.keys(STUFEN);
const WAFFEN = {}, WERKZEUG = { spitzhacke: { art: 'alles', tempo: 2, n: 9, kraft: 5 } }, RUESTUNG = {}, ESSEN = {};
STUFE.forEach((s, i) => {
  const [d, t] = STUFEN[s], flaeche = [1, 1, 3, 5, 9][i], wort = flaeche > 1 ? ` Nimmt ${flaeche} Blöcke auf einmal.` : ' Geht schneller als mit der Hand.';
  DINGE['schwert_' + s] = { d: d + '-Schwert', tex: t + '_sword', hilfe: 'Roter Knopf: zuschlagen.' }; WAFFEN['schwert_' + s] = { kraft: [4, 5, 7, 9, 12][i], rund: i === 4 };
  if (i < 4) { DINGE['spitz_' + s] = { d: d + '-Spitzhacke', tex: t + '_pickaxe', hilfe: 'Für Stein und Erz.' + wort }; WERKZEUG['spitz_' + s] = { art: 'stein', tempo: 2 + i * 0.7, n: flaeche, kraft: 2 + i }; }
  DINGE['axt_' + s] = { d: d + '-Axt', tex: t + '_axe', hilfe: 'Für Holz.' + (i < 2 ? ' Geht schneller als mit der Hand.' : i === 2 ? ' Fällt den ganzen Stamm.' : i === 3 ? ' Fällt den ganzen Baum.' : ' Fällt den ganzen Baum und pflanzt einen neuen.') }; WERKZEUG['axt_' + s] = { art: 'holz', tempo: 2 + i * 0.7, n: 1, baum: Math.max(0, i - 1), kraft: 3 + i * 1.5 };
  DINGE['schaufel_' + s] = { d: d + '-Schaufel', tex: t + '_shovel', hilfe: 'Für Erde, Sand und Schnee.' + wort }; WERKZEUG['schaufel_' + s] = { art: 'erde', tempo: 2 + i * 0.7, n: flaeche, kraft: 2 + i * 0.5 };
  if (s === 'stein' || i > 2) { const n = s === 'stein' ? 3 : i === 3 ? 5 : 9; DINGE['hacke_' + s] = { d: d + '-Hacke', tex: t + '_hoe', hilfe: `Macht ${n} Beete auf einmal.` }; WERKZEUG['hacke_' + s] = { art: 'hacke', tempo: 1, n, kraft: 2 }; }
});
Object.assign(DINGE, {
  bogen: { d: 'Bogen', tex: 'bow', hilfe: 'Schießt Pfeile.' }, armbrust: { d: 'Armbrust', tex: 'armbrust', hilfe: 'Langsamer als der Bogen, aber stärker.' }, pfeil: { d: 'Pfeile', tex: 'arrow', hilfe: 'Für Bogen und Armbrust. Lauf hin und sammle sie wieder ein.' },
  schleuder: { d: 'Schleuder', tex: 'schleuder', hilfe: 'Kiesel gehen nie aus.' }, schneeball: { d: 'Schneebälle', tex: 'snowball', hilfe: 'Werfen! Bremst Monster.' }
});
Object.assign(WAFFEN, { bogen: { kraft: 7, v: 30, g: 9, pause: 0.6, mun: 'pfeil' }, armbrust: { kraft: 13, v: 42, g: 5, pause: 1.1, mun: 'pfeil' }, schleuder: { kraft: 3, v: 24, g: 13, pause: 0.45 }, schneeball: { kraft: 1, v: 20, g: 15, pause: 0.3, mun: 'schneeball', kalt: true } });
const TEIL = { helm: ['Helm', 'kopf'], brust: ['Brustpanzer', 'brust'], hose: ['Hose', 'beine'], stiefel: ['Stiefel', 'fuesse'] }, RSTOFF = { leder: ['Leder', '#a5662f', [1, 2, 1, 1]], eisen: ['Eisen', '#d5dae0', [2, 3, 3, 2]], gold: ['Gold', '#ffce3a', [2, 4, 4, 2]], diamant: ['Diamant', '#55e2ea', [3, 6, 5, 3]] };
for (const m of Object.keys(RSTOFF)) Object.keys(TEIL).forEach((t, i) => { const n = t + '_' + m; DINGE[n] = { d: RSTOFF[m][0] + '-' + TEIL[t][0], tex: n }; RUESTUNG[n] = { platz: TEIL[t][1], schutz: RSTOFF[m][2][i], farbe: RSTOFF[m][1] }; });
DINGE.schild = { d: 'Schild', tex: 'schild_holz' }; RUESTUNG.schild = { platz: 'schild', schutz: 3, farbe: '#1f64c8' };
for (const [n, d, h] of [['apfel', 'Apfel', 4], ['karotte', 'Karotte', 4], ['melone', 'Melone', 4], ['keks', 'Keks', 2], ['pizza', 'Pizza', 10], ['doener', 'Döner', 12], ['baklava', 'Baklava', 8], ['herztrank', 'Herz-Trank', 20]]) { DINGE[n] = { d, tex: { apfel: 'apple', karotte: 'carrot', melone: 'melon_slice' }[n] || n, hilfe: h >= 20 ? 'Macht alle Herzen voll.' : `Gibt ${h / 2} ${h === 2 ? 'Herz' : 'Herzen'} zurück.` }; ESSEN[n] = h; }
for (const k of Object.keys(DINGE)) Blocks.textureNames.add(DINGE[k].tex);
// Einmal gekauft, fuer immer da (geht nie kaputt)
const BLEIBT = new Set(['spitzhacke', ...Object.keys(WAFFEN).filter(n => n !== 'schneeball'), ...Object.keys(WERKZEUG), ...Object.keys(RUESTUNG)]);
// Welches Werkzeug passt zu welchem Block?
const blockArt = (d) => d.art === 'holz' || d.art === 'stein' ? d.art : /log|planks|bookshelf|door|chest|crafting|ladder|pumpkin|lantern/.test(d.name) ? 'holz' : /^(grass_block|dirt|sand|gravel|snow_block|dirt_path|farmland)$/.test(d.name) ? 'erde' : d.model === 'cube' && !/leaves|wool|stein_|glass|tnt/.test(d.name) ? 'stein' : 'sonst';

// Was gibt es unbegrenzt, was kostet Can-Coins?
const GRUPPEN = {
  natur: ['grass_block', 'dirt', 'sand', 'gravel', 'stone', 'cobblestone', 'mossy_cobblestone', 'granite', 'diorite', 'andesite', 'netherrack', 'end_stone', 'snow_block', 'ice', 'oak_log', 'birch_log', 'spruce_log', 'oak_leaves', 'birch_leaves', 'spruce_leaves', 'cactus', 'pumpkin', 'dandelion', 'poppy', 'cornflower', 'oxeye_daisy', 'short_grass', 'fern', 'dead_bush'],
  bauen: ['oak_planks', 'birch_planks', 'spruce_planks', 'stone_bricks', 'sandstone', 'oak_door', 'ladder', 'bookshelf', 'crafting_table', 'furnace', 'chest', 'dirt_path'],
  bunt: WOOL_NAMES.map(c => c + '_wool'),
  garten: ['hacke', 'samen', 'schere', 'eimer', 'oak_sapling', 'birch_sapling', 'spruce_sapling']
};
const FREI = [].concat(...Object.values(GRUPPEN));
const SPEZIAL = ['glass', 'glowstone', 'torch', 'gold_block', 'diamond_block', 'iron_block', 'emerald_block', 'lapis_block', 'coal_block', 'redstone_block', 'obsidian', ...Object.keys(NOPPEN).map(k => 'stein_' + k), 'jack_o_lantern', 'tnt', 'redstone_wire', 'lever', 'redstone_lamp', 'redstone_torch', 'spitzhacke', 'ei_pig', 'ei_cow', 'ei_sheep', 'ei_chicken', 'weizen', 'brot', 'wassereimer', 'lavaeimer', 'coal_ore', 'iron_ore', 'gold_ore', 'redstone_ore', 'lapis_ore', 'diamond_ore', 'emerald_ore', ...Object.keys(WAFFEN), 'pfeil', ...Object.keys(WERKZEUG).filter(n => n !== 'spitzhacke'), ...Object.keys(RUESTUNG), ...Object.keys(ESSEN), ...MOEBEL];
const istFrei = new Set(FREI), istSpezial = new Set(SPEZIAL);
// Eingeschaltete Varianten landen als normaler Gegenstand im Rucksack
const lagerName = (n) => n === 'redstone_lamp_on' ? 'redstone_lamp' : n === 'redstone_torch_off' ? 'redstone_torch' : n;

// Kleiner Ersatz fuer das Item-System des Originals
const Items = { get(name) { const g = DINGE[name]; if (g) return { name, block: null, tex: g.tex, displayName: g.d }; const b = Blocks.byName[name]; return b ? { name, block: b.id, tex: b.itemTex || b.name, displayName: b.displayName } : null; } };

/* ===== 4. Gemalte Texturen ===== */
const C = (hex) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const mulc = (c, f) => [clamp(c[0] * f, 0, 255), clamp(c[1] * f, 0, 255), clamp(c[2] * f, 0, 255)];

class Pix {
  constructor(seed, n = 16) { this.n = n; this.d = new Uint8ClampedArray(n * n * 4); this.r = new Rand(hashString('tex:' + seed)); }
  set(x, y, c, a = 255) { if (x < 0 || y < 0 || x >= this.n || y >= this.n) return; const i = (y * this.n + x) * 4; this.d[i] = c[0]; this.d[i + 1] = c[1]; this.d[i + 2] = c[2]; this.d[i + 3] = a; }
  get(x, y) { const i = (y * this.n + x) * 4; return [this.d[i], this.d[i + 1], this.d[i + 2], this.d[i + 3]]; }
  alpha(x, y) { return (x < 0 || y < 0 || x >= this.n || y >= this.n) ? 0 : this.d[(y * this.n + x) * 4 + 3]; }
  fill(c, a = 255) { for (let y = 0; y < this.n; y++) for (let x = 0; x < this.n; x++) this.set(x, y, c, a); return this; }
  // Mottled noise: per-pixel jitter plus 2x2 blotches (the classic vanilla look)
  mottle(hex, v = 0.15, blotch = 0.5, a = 255) {
    const c = typeof hex === 'string' ? C(hex) : hex; const n = this.n; const bl = [];
    for (let i = 0; i < (n / 2 + 1) * (n / 2 + 1); i++) bl.push(this.r.next() - 0.5);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const f = 1 + v * ((this.r.next() - 0.5) * (1 - blotch) + bl[(y >> 1) * (n / 2 + 1) + (x >> 1)] * blotch * 2);
      this.set(x, y, mulc(c, f), a);
    }
    return this;
  }
  rect(x, y, w, h, c, a = 255) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, c, a); return this; }
  ellipse(cx, cy, rx, ry, c, a = 255) { for (let y = 0; y < this.n; y++) for (let x = 0; x < this.n; x++) { const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry; if (dx * dx + dy * dy <= 1) this.set(x, y, c, a); } return this; }
  line(x0, y0, x1, y1, c, thick = 1, a = 255) {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 2 + 1;
    for (let s = 0; s <= steps; s++) { const t = s / steps; const x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t; for (let dy = 0; dy < thick; dy++) for (let dx = 0; dx < thick; dx++) this.set(floor(x + dx), floor(y + dy), c, a); }
    return this;
  }
  speck(count, c, size = 1) { for (let i = 0; i < count; i++) { const x = this.r.int(this.n), y = this.r.int(this.n); this.rect(x, y, size, size, c); } return this; }
  // Sprinkle 2x2/3x2 ore clusters over the current texture
  ore(hex, count = 5) { const c = C(hex); for (let i = 0; i < count; i++) { const x = 1 + this.r.int(this.n - 4), y = 1 + this.r.int(this.n - 3); const w = 2 + this.r.int(2); this.rect(x, y, w, 2, c); this.set(x, y, mulc(c, 1.3)); this.set(x + w - 1, y + 1, mulc(c, 0.7)); } return this; }
  outline(c = [20, 20, 20], a = 255) { // dark outline around opaque pixels (icons)
    const add = [];
    for (let y = 0; y < this.n; y++) for (let x = 0; x < this.n; x++) if (this.alpha(x, y) === 0 && (this.alpha(x + 1, y) > 0 || this.alpha(x - 1, y) > 0 || this.alpha(x, y + 1) > 0 || this.alpha(x, y - 1) > 0)) add.push([x, y]);
    for (const [x, y] of add) this.set(x, y, c, a);
    return this;
  }
  shade(fn) { for (let y = 0; y < this.n; y++) for (let x = 0; x < this.n; x++) { const p = this.get(x, y); if (p[3] > 0) this.set(x, y, mulc(p, fn(x, y)), p[3]); } return this; }
  toCanvas() { const cv = document.createElement('canvas'); cv.width = cv.height = this.n; const ctx = cv.getContext('2d'); const img = ctx.createImageData(this.n, this.n); img.data.set(this.d); ctx.putImageData(img, 0, 0); return cv; }
}

// ---- Composite helpers ------------------------------------------------------
function planks(p, hex) {
  p.mottle(hex, 0.12, 0.3);
  const dark = mulc(C(hex), 0.55), light = mulc(C(hex), 1.15);
  for (let y = 3; y < 16; y += 4) p.rect(0, y, 16, 1, dark);
  for (let b = 0; b < 4; b++) { const sx = (b % 2) ? 12 : 4; p.rect(sx, b * 4, 1, 3, dark); p.set(sx + 1, b * 4 + 1, light); }
  return p;
}
function cobble(p, hex = '#7a7a7a') {
  p.mottle(mulc(C(hex), 0.6), 0.2, 0.2);
  for (let i = 0; i < 14; i++) { const x = p.r.int(16), y = p.r.int(16), w = 3 + p.r.int(3), h = 2 + p.r.int(3); const c = mulc(C(hex), 0.85 + p.r.next() * 0.3); p.rect(x, y, w, h, c); p.rect(x, y, w, 1, mulc(c, 1.15)); }
  return p;
}
function logSide(p, bark, dark) { p.mottle(bark, 0.1, 0.2); for (let x = 0; x < 16; x++) if ((x + p.r.int(2)) % 3 === 0) p.rect(x, 0, 1, 16, mulc(C(dark), 0.9 + p.r.next() * 0.2)); return p; }
function logTop(p, bark, inner) { p.mottle(bark, 0.1, 0.3); p.rect(2, 2, 12, 12, C(inner)); for (let r = 1; r < 6; r += 2) { const c = mulc(C(inner), 0.8); p.rect(8 - r, 8 - r, r * 2, 1, c); p.rect(8 - r, 7 + r, r * 2, 1, c); p.rect(8 - r, 8 - r, 1, r * 2, c); p.rect(7 + r, 8 - r, 1, r * 2, c); } return p; }
function leaves(p) { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const v = 120 + p.r.int(110); p.set(x, y, [v, v, v], p.r.next() < 0.22 ? 0 : 255); } return p; }
function bucket(p, fillHex) { const g = C('#9a9a9a'); for (let y = 5; y < 14; y++) p.rect(4 + ((y - 5) >> 2), y, 9 - ((y - 5) >> 1), 1, g); p.rect(4, 5, 9, 1, mulc(g, 1.3)); p.line(5, 4, 8, 2, mulc(g, 0.8), 1); p.line(8, 2, 11, 4, mulc(g, 0.8), 1); if (fillHex) p.rect(5, 6, 7, 2, C(fillHex)); return p.outline(); }
function drawMap(p, map, pal) { for (let y = 0; y < map.length; y++) for (let x = 0; x < map[y].length; x++) { const ch = map[y][x]; if (pal[ch]) p.set(x, y, pal[ch]); } return p.outline(); }

// Tool shapes: 'm' = head material, 'h' = handle
const TOOL_MAPS = {
  pickaxe: ['..........mmmm..', '........mmmmmmm.', '.......mm..h.mmm', '......mm...h..mm', '.....mm...h...m.', '....mm....h.....', '...mm....h......', '..mm....h.......', '.mm....h........', '.m....h.........', '.....h..........', '....h...........', '...h............', '..h.............', '.h..............', 'h...............'],
  axe: ['.........mmmm...', '........mmmmmm..', '.......mmmmmmm..', '......hhmmmmmm..', '.....hh.mmmmm...', '....hh...mmm....', '...hh...........', '..hh............', '.hh.............', 'hh..............', '................', '................', '................', '................', '................', '................'],
  shovel: ['...........mmm..', '..........mmmmm.', '..........mmmmm.', '.........hmmmmm.', '........hh.mmm..', '.......hh.......', '......hh........', '.....hh.........', '....hh..........', '...hh...........', '..hh............', '.hh.............', 'hh..............', '................', '................', '................'],
  hoe: ['..........mmmmm.', '.........mmmmmm.', '........hhmm....', '.......hh.......', '......hh........', '.....hh.........', '....hh..........', '...hh...........', '..hh............', '.hh.............', 'hh..............', '................', '................', '................', '................', '................'],
  sword: ['.............mm.', '............mmm.', '...........mmm..', '..........mmm...', '.........mmm....', '........mmm.....', '.......mmm......', '..hh..mmm.......', '...hhmmm........', '....hhh.........', '...hhhh.........', '..hh..hh........', '.hh.............', 'hh..............', '................', '................']
};
const TOOL_MAT_COLORS = { wooden: '#9c7a4a', stone: '#8f8f8f', iron: '#d8d8d8', golden: '#f4d03f', diamond: '#5decf5' };

// ---- Generator table --------------------------------------------------------
const G = {};
const M = (hex, v = 0.15, bl = 0.5) => (p) => p.mottle(hex, v, bl);
G.stone = M('#7d7d7d', 0.2); G.andesite = M('#868a86', 0.2); G.dirt = M('#79553a', 0.22); G.sand = M('#dbd3a0', 0.12);
G.granite = (p) => p.mottle('#9a6b5a', 0.2).speck(20, C('#b98a7a')); G.diorite = (p) => p.mottle('#bcbcbc', 0.25).speck(18, C('#7a7a7a'));
G.gravel = (p) => p.mottle('#8a8480', 0.3, 0.7).speck(10, C('#5a5652'), 2);
G.bedrock = M('#5a5a5a', 0.55, 0.6); G.snow = M('#f2f8f8', 0.04); G.netherrack = M('#6f2e2a', 0.3, 0.6);
G.end_stone = (p) => p.mottle('#dcdfa5', 0.12).speck(14, C('#b5b57a'), 2); G.obsidian = (p) => p.mottle('#15101f', 0.35, 0.7).speck(8, C('#3b2a5a'), 2);
G.grass_block_top = M('#9c9c9c', 0.32, 0.5);
G.grass_block_side = (p) => { G.dirt(p); for (let x = 0; x < 16; x++) { const h = 3 + p.r.int(2); p.rect(x, 0, 1, h, mulc(C('#5d9c3c'), 0.85 + p.r.next() * 0.3)); } return p; };
G.cobblestone = (p) => cobble(p); G.mossy_cobblestone = (p) => { cobble(p); for (let i = 0; i < 8; i++) p.rect(p.r.int(14), p.r.int(14), 2 + p.r.int(2), 2, C('#5c7a3a')); return p; };
G.stone_bricks = (p) => { p.mottle('#5f5f5f', 0.1); for (let y = 0; y < 16; y += 4) { const off = (y / 4) % 2 ? 4 : 0; for (let x = 0; x < 16; x += 8) { p.rect(((x + off) % 16), y, 7, 3, mulc(C('#8a8a8a'), 0.9 + p.r.next() * 0.2)); if (x + off + 7 > 16) p.rect(0, y, x + off + 7 - 16, 3, C('#8a8a8a')); } } return p; };
G.sandstone = (p) => { p.mottle('#d6cc8f', 0.1); p.rect(0, 5, 16, 1, C('#bfb07a')); p.rect(0, 10, 16, 1, C('#bfb07a')); return p; };
G.sandstone_top = M('#dbd3a0', 0.08); G.sandstone_bottom = M('#d1c78a', 0.1);
G.oak_log = (p) => logSide(p, '#6b5232', '#4e3a22'); G.oak_log_top = (p) => logTop(p, '#6b5232', '#b08b5a');
G.birch_log = (p) => { p.mottle('#d7d3cc', 0.08); for (let i = 0; i < 7; i++) p.rect(p.r.int(14), p.r.int(15), 2 + p.r.int(3), 1 + p.r.int(2), C('#2a2a2a')); return p; };
G.birch_log_top = (p) => logTop(p, '#d7d3cc', '#c8b68a'); G.spruce_log = (p) => logSide(p, '#3f2a16', '#2c1c0e'); G.spruce_log_top = (p) => logTop(p, '#3f2a16', '#8f6a44');
G.oak_planks = (p) => planks(p, '#b08b5a'); G.birch_planks = (p) => planks(p, '#c8b58a'); G.spruce_planks = (p) => planks(p, '#7a5a36');
G.oak_leaves = leaves; G.birch_leaves = leaves; G.spruce_leaves = leaves;
const sapling = (hex, tri) => (p) => { p.rect(7, 8, 2, 8, C('#6b4a2b')); if (tri) { for (let y = 2; y < 11; y++) p.rect(8 - (y >> 1), y, y, 1, C(hex)); } else p.ellipse(8, 6, 4.5, 4, C(hex)); return p; };
G.oak_sapling = sapling('#4a8f2b'); G.birch_sapling = sapling('#7bb54a'); G.spruce_sapling = sapling('#2d5a34', true);
G.glass = (p) => { p.rect(0, 0, 16, 1, C('#dfeeee')); p.rect(0, 15, 16, 1, C('#dfeeee')); p.rect(0, 0, 1, 16, C('#dfeeee')); p.rect(15, 0, 1, 16, C('#dfeeee')); p.line(2, 6, 6, 2, C('#ffffff'), 1, 140); p.line(2, 9, 9, 2, C('#ffffff'), 1, 90); return p; };
G.ice = (p) => { p.mottle('#a8d4ff', 0.06, 0.3, 215); p.line(2, 12, 9, 3, C('#e8f4ff'), 1, 200); return p; };
G.water_still = (p) => p.mottle('#c9d9ff', 0.12, 0.6, 190);
G.lava_still = (p) => { p.mottle('#d4531b', 0.15, 0.7); for (let i = 0; i < 6; i++) p.ellipse(p.r.int(16), p.r.int(16), 2 + p.r.int(3), 1.5 + p.r.int(2), C('#f5b021')); p.speck(10, C('#9a2e0c'), 2); return p; };
const ORE = { coal: '#2a2a2a', iron: '#c9a37a', gold: '#f6e27a', redstone: '#ff2020', lapis: '#2758c9', diamond: '#5ce6e6', emerald: '#28d45a' };
for (const k of Object.keys(ORE)) G[k + '_ore'] = (p) => { G.stone(p); return p.ore(ORE[k], 5); };
const MB = { coal_block: '#232323', iron_block: '#d8d8d8', gold_block: '#f5d548', diamond_block: '#63e8e2', lapis_block: '#2c4fa8', redstone_block: '#b21f14', emerald_block: '#2fbf5a' };
for (const k of Object.keys(MB)) G[k] = (p) => { const c = C(MB[k]); p.mottle(c, 0.08, 0.2); p.rect(0, 0, 16, 1, mulc(c, 1.25)); p.rect(0, 0, 1, 16, mulc(c, 1.25)); p.rect(15, 0, 1, 16, mulc(c, 0.7)); p.rect(0, 15, 16, 1, mulc(c, 0.7)); return p; };
G.crafting_table_top = (p) => { planks(p, '#b08b5a'); const d = C('#5a3d22'); p.rect(0, 0, 16, 1, d); p.rect(0, 15, 16, 1, d); p.rect(0, 0, 1, 16, d); p.rect(15, 0, 1, 16, d); p.rect(5, 1, 1, 14, d); p.rect(10, 1, 1, 14, d); p.rect(1, 5, 14, 1, d); p.rect(1, 10, 14, 1, d); return p; };
G.crafting_table_side = (p) => { planks(p, '#b08b5a'); p.rect(0, 0, 16, 2, C('#5a3d22')); p.rect(3, 4, 4, 6, C('#8a8a8a')); p.rect(4, 10, 2, 4, C('#5a3d22')); p.rect(10, 4, 3, 8, C('#6a6a6a')); return p; };
G.crafting_table_front = (p) => { planks(p, '#b08b5a'); p.rect(0, 0, 16, 2, C('#5a3d22')); p.line(3, 12, 10, 5, C('#8a8a8a'), 2); p.rect(10, 3, 4, 3, C('#3a3a3a')); return p; };
G.furnace_side = (p) => cobble(p); G.furnace_top = (p) => cobble(p);
G.furnace_front = (p) => { cobble(p); p.rect(4, 7, 8, 7, C('#1e1e1e')); p.rect(4, 6, 8, 1, C('#3a3a3a')); return p; };
G.furnace_front_on = (p) => { G.furnace_front(p); for (let x = 5; x < 11; x++) { const h = 2 + p.r.int(4); p.rect(x, 13 - h, 1, h, C('#ff8a1a')); p.rect(x, 13 - (h >> 1), 1, h >> 1, C('#ffd23c')); } return p; };
const chest = (front) => (p) => { p.mottle('#a5793f', 0.1, 0.3); const d = C('#3b2a14'); p.rect(0, 0, 16, 1, d); p.rect(0, 15, 16, 1, d); p.rect(0, 0, 1, 16, d); p.rect(15, 0, 1, 16, d); p.rect(1, 6, 14, 1, mulc(d, 1.4)); if (front) p.rect(7, 5, 2, 4, C('#8a8a8a')); return p; };
G.chest_top = chest(false); G.chest_side = chest(false); G.chest_front = chest(true);
G.tnt_side = (p) => { p.mottle('#c9331d', 0.12); p.rect(0, 5, 16, 5, C('#e8e8e8')); const k = C('#2a2a2a'); p.rect(2, 6, 3, 1, k); p.rect(3, 6, 1, 3, k); p.rect(6, 6, 1, 3, k); p.rect(7, 7, 1, 1, k); p.rect(8, 6, 1, 3, k); p.rect(10, 6, 3, 1, k); p.rect(11, 6, 1, 3, k); return p; };
G.tnt_top = (p) => { p.mottle('#8a2a1a', 0.12); p.rect(3, 3, 10, 10, C('#9a9a9a')); p.speck(12, C('#6a6a6a')); return p; };
G.tnt_bottom = M('#6a1e12', 0.12);
G.bookshelf = (p) => { planks(p, '#b08b5a'); const cols = ['#b02e26', '#3c44aa', '#5e7c16', '#f9801d', '#8932b8', '#169c9c']; for (const row of [1, 9]) { p.rect(1, row, 14, 6, C('#2b1d10')); let x = 1; while (x < 15) { const w = 1 + p.r.int(2); p.rect(x, row + p.r.int(2), w, 6, C(cols[p.r.int(cols.length)])); x += w + (p.r.chance(0.3) ? 1 : 0); } } return p; };
const torch = (top, glow) => (p) => { p.rect(7, 8, 2, 8, C('#8a6a3a')); p.rect(8, 8, 1, 8, C('#6b4a2b')); p.rect(7, 7, 2, 1, C(top)); p.rect(7, 5, 2, 2, C(glow)); return p; };
G.torch = torch('#ff9a1a', '#ffd648'); G.redstone_torch = torch('#ff3a3a', '#ffb0a0'); G.redstone_torch_off = torch('#5a1010', '#7a1a1a');
G.ladder = (p) => { const c = C('#8a6a3a'); p.rect(1, 0, 2, 16, c); p.rect(13, 0, 2, 16, c); for (const y of [1, 5, 9, 13]) p.rect(1, y, 14, 2, mulc(c, 1.1)); return p; };
for (const c of WOOL_NAMES) G[c + '_wool'] = (p) => { p.mottle(WOOL_COLORS[c], 0.1, 0.3); p.shade((x, y) => ((x + y) & 3) === 0 ? 0.9 : 1); return p; };
G.glowstone = (p) => { p.mottle('#c8a25a', 0.12, 0.6); for (let i = 0; i < 6; i++) p.rect(p.r.int(14), p.r.int(14), 2 + p.r.int(3), 2 + p.r.int(2), C('#f7e39a')); p.speck(10, C('#8a6a3a'), 2); return p; };
G.farmland = (p) => { p.mottle('#5b3d22', 0.15); for (const y of [1, 5, 9, 13]) p.rect(0, y, 16, 1, C('#3d2816')); return p; };
G.farmland_moist = (p) => { p.mottle('#3a2716', 0.15); for (const y of [1, 5, 9, 13]) p.rect(0, y, 16, 1, C('#241a0e')); return p; };
G.dirt_path_top = M('#9c8046', 0.12); G.dirt_path_side = (p) => { G.dirt(p); p.rect(0, 0, 16, 3, C('#9c8046')); return p; };
G.cactus_side = (p) => { p.mottle('#1f6b23', 0.1); for (const x of [3, 7, 11]) p.rect(x, 0, 1, 16, C('#165a1a')); p.speck(10, C('#e6f0b0')); return p; };
G.cactus_top = (p) => { p.mottle('#2f8a34', 0.1); p.rect(4, 4, 8, 8, C('#4aa64a')); return p; }; G.cactus_bottom = M('#2f8a34', 0.1);
G.dead_bush = (p) => { const c = C('#7a5a2a'); p.rect(7, 9, 2, 7, c); p.line(7, 9, 3, 3, c); p.line(8, 9, 12, 4, c); p.line(8, 7, 11, 1, c); p.line(7, 8, 4, 8, c); return p; };
G.short_grass = (p) => { for (let i = 0; i < 9; i++) { const x = 1 + p.r.int(14), h = 5 + p.r.int(9), v = 150 + p.r.int(90); p.rect(x, 16 - h, 1, h, [v, v, v]); } return p; };
G.fern = (p) => { const v = [170, 170, 170]; p.rect(7, 4, 2, 12, v); for (let y = 5; y < 15; y += 2) { p.line(7, y, 2, y - 2, v); p.line(8, y, 13, y - 2, v); } return p; };
const flower = (hex, center) => (p) => { p.rect(7, 8, 2, 8, C('#3f7a2a')); p.line(8, 11, 11, 9, C('#3f7a2a')); p.ellipse(8, 6, 3.5, 3.5, C(hex)); if (center) p.ellipse(8, 6, 1.5, 1.5, C(center)); return p; };
G.dandelion = flower('#f6e23a'); G.poppy = flower('#d62a1a', '#1a1a1a'); G.cornflower = flower('#4a5ee0', '#2a2a8a'); G.oxeye_daisy = flower('#f4f4f4', '#f6e23a');
for (let s = 0; s < 8; s++) G['wheat_stage' + s] = (p) => { const h = 4 + s * 1.5; const c = C(s >= 7 ? '#c9a23a' : s >= 5 ? '#8fb34a' : '#5aa64a'); for (const x of [2, 6, 10, 14]) { p.rect(x, floor(16 - h), 1, floor(h), c); if (s >= 3) p.line(x, 16 - h + 3, x - 2, 16 - h + 1, mulc(c, 0.85)); if (s >= 6) p.rect(x - 1, floor(16 - h), 3, 3, mulc(c, 1.15)); } return p; };
G.pumpkin_side = (p) => { p.mottle('#d68a1e', 0.1); for (const x of [2, 6, 10, 14]) p.rect(x, 0, 1, 16, C('#b06a12')); return p; };
G.pumpkin_top = (p) => { p.mottle('#d68a1e', 0.1); p.rect(7, 7, 2, 2, C('#5a8a2a')); for (let r = 3; r < 8; r += 2) { p.rect(8 - r, 8 - r, r * 2, 1, C('#b06a12')); p.rect(8 - r, 7 + r, r * 2, 1, C('#b06a12')); } return p; };
G.jack_o_lantern = (p) => { G.pumpkin_side(p); const y = C('#f7d24a'); p.rect(3, 4, 3, 3, y); p.rect(10, 4, 3, 3, y); p.rect(4, 10, 8, 2, y); p.rect(3, 9, 2, 2, y); p.rect(11, 9, 2, 2, y); return p; };
G.redstone_dust_dot = (p) => p.ellipse(8, 8, 3.2, 3.2, [230, 230, 230]); G.redstone_dust_line0 = (p) => p.rect(6, 0, 4, 16, [230, 230, 230]);
G.lever = (p) => { p.rect(7, 2, 2, 10, C('#8a6a3a')); p.rect(7, 1, 2, 2, C('#c8c8c8')); return p; };
G.redstone_lamp = (p) => { p.mottle('#6b4a2b', 0.12, 0.6); for (let i = 0; i < 6; i++) p.rect(p.r.int(14), p.r.int(14), 2 + p.r.int(2), 2, C('#4b3320')); return p; };
G.redstone_lamp_on = (p) => { p.mottle('#f5cf6a', 0.1, 0.6); for (let i = 0; i < 6; i++) p.rect(p.r.int(14), p.r.int(14), 2 + p.r.int(2), 2, C('#e0a83a')); return p; };
G.oak_door_top = (p) => { planks(p, '#a57b45'); p.rect(3, 3, 10, 7, C('#2b1d10')); p.rect(4, 4, 8, 5, C('#a8d8ff'), 200); p.rect(7, 4, 2, 5, C('#2b1d10')); return p; };
G.oak_door_bottom = (p) => { planks(p, '#a57b45'); p.rect(3, 2, 10, 10, C('#6b4a2b')); p.rect(4, 3, 8, 8, C('#a57b45')); return p; };
G.oak_door = (p) => { p.rect(4, 0, 8, 16, C('#a57b45')); p.rect(5, 2, 6, 4, C('#a8d8ff')); p.rect(5, 9, 6, 5, C('#6b4a2b')); p.set(10, 8, C('#c8c8c8')); return p.outline(); };
for (let s = 0; s < 10; s++) G['destroy_stage_' + s] = (p) => { for (let i = 0; i < 3 + s * 2; i++) { let x = 8, y = 8; const len = 3 + s * 2; let dx = p.r.int(3) - 1, dy = p.r.int(3) - 1; for (let k = 0; k < len; k++) { p.set(x, y, [10, 10, 10], 150 + s * 10); if (p.r.chance(0.4)) dx = p.r.int(3) - 1; if (p.r.chance(0.4)) dy = p.r.int(3) - 1; x += dx; y += dy; } } return p; };
G.missing = (p) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) p.set(x, y, ((x >> 3) + (y >> 3)) & 1 ? C('#f800f8') : C('#000000')); return p; };
G.snowball = (p) => { p.ellipse(8, 8, 5.5, 5.5, C('#f4faff')); p.ellipse(6.5, 6.5, 2, 2, C('#ffffff')); return p.outline(); };
G.egg = (p) => { p.ellipse(8, 8.5, 4, 5.5, C('#f8f0d8')); p.ellipse(6.5, 6, 1.5, 2, C('#ffffff')); return p.outline(); };
G.wheat = (p) => { for (const x of [4, 8, 12]) { p.rect(x, 6, 1, 10, C('#8fa03a')); p.ellipse(x + 0.5, 5, 1.6, 4, C('#c9a23a')); } return p.outline(); };
G.wheat_seeds = (p) => { for (const [x, y] of [[4, 5], [9, 4], [6, 9], [11, 9], [8, 12]]) p.ellipse(x, y, 1.6, 1.2, C('#5aa64a')); return p.outline(); };
G.apple = (p) => { p.ellipse(8, 9, 5, 5, C('#d62a1a')); p.rect(8, 3, 1, 3, C('#5a3a1a')); p.ellipse(10.5, 4, 2, 1, C('#4a8f2b')); p.ellipse(6, 7, 1.5, 2, C('#ff6a5a')); return p.outline(); };
G.carrot = (p) => { for (let y = 5; y < 15; y++) p.rect(8 - ((15 - y) >> 2), y, ((15 - y) >> 1) + 1, 1, C('#e8801a')); p.rect(7, 1, 1, 4, C('#3f7a2a')); p.rect(9, 2, 1, 3, C('#3f7a2a')); return p.outline(); };
G.melon_slice = (p) => { p.ellipse(8, 9, 6.5, 6, C('#2f8a34')); p.ellipse(8, 9, 5, 4.5, C('#d62a3a')); p.rect(0, 0, 16, 6, [0, 0, 0], 0); p.speck(5, C('#1a1a1a')); return p.outline(); };
G.bread = (p) => { p.ellipse(8, 8, 6.5, 4, C('#c98a3a')); for (const x of [4, 7, 10]) p.line(x, 6, x + 2, 9, C('#8a5a2a')); return p.outline(); };
G.bucket = (p) => bucket(p, null); G.water_bucket = (p) => bucket(p, '#3f76e4'); G.lava_bucket = (p) => bucket(p, '#ff8a1a');
G.bow = (p) => { const c = C('#8a6a3a'); p.line(3, 3, 7, 2, c); p.line(7, 2, 13, 8, c); p.line(13, 8, 13, 13, c); p.line(3, 3, 12, 13, C('#e8e8e8')); return p.outline(); };
G.arrow = (p) => { p.line(3, 12, 11, 4, C('#8a6a3a')); p.rect(11, 2, 3, 3, C('#c8c8c8')); p.rect(2, 11, 3, 3, C('#f4f4f4')); return p.outline(); };
G.shears = (p) => { const g = C('#c8c8c8'); p.line(4, 4, 11, 11, g, 2); p.line(11, 4, 4, 11, g, 2); p.ellipse(4, 12.5, 2, 2, C('#d62a1a')); p.ellipse(12, 12.5, 2, 2, C('#d62a1a')); return p.outline(); };
for (const tier of Object.keys(TOOL_MAT_COLORS)) for (const kind of Object.keys(TOOL_MAPS)) G[tier + '_' + kind] = (p) => drawMap(p, TOOL_MAPS[kind], { m: C(TOOL_MAT_COLORS[tier]), h: C('#6b4a2b') });
// ---- Eigene Texturen fuer Cans Welt ----
G.grass_block_side = (p) => { G.dirt(p); for (let x = 0; x < 16; x++) { const h = 3 + p.r.int(3); p.rect(x, 0, 1, h, mulc(C('#6cb544'), 0.85 + p.r.next() * 0.3)); } return p; };
G.gold_ore = (p) => { G.stone(p); return p.ore('#ffd84a', 6); };
G.diamond_ore = (p) => { G.stone(p); return p.ore('#5ff0ee', 6); };
for (const k of Object.keys(NOPPEN)) {
  const c = C(NOPPEN[k]);
  G['glatt_' + k] = (p) => { p.fill(c); p.rect(0, 0, 16, 1, mulc(c, 1.22)); p.rect(0, 0, 1, 16, mulc(c, 1.12)); p.rect(15, 0, 1, 16, mulc(c, 0.8)); p.rect(0, 15, 16, 1, mulc(c, 0.7)); return p; };
  G['noppe_' + k] = (p) => { // 32 x 32, damit die Noppen rund sind
    p.fill(c); p.rect(0, 0, 32, 1, mulc(c, 1.15)); p.rect(0, 30, 32, 2, mulc(c, 0.8)); p.rect(30, 0, 2, 32, mulc(c, 0.86));
    const hell = k === 'weiss' ? [255, 255, 255] : k === 'schwarz' ? [66, 70, 80] : mulc(c, 1.13), glanz = k === 'schwarz' ? [120, 126, 140] : k === 'weiss' ? [255, 255, 255] : [lerp(c[0], 255, 0.55), lerp(c[1], 255, 0.55), lerp(c[2], 255, 0.55)];
    for (const [x, y] of [[8, 8], [24, 8], [8, 24], [24, 24]]) { p.ellipse(x + 1, y + 1.6, 5.4, 5.4, mulc(c, 0.68)); p.ellipse(x, y, 5.4, 5.4, hell); p.ellipse(x, y, 4.2, 4.2, mulc(c, 1.02)); p.ellipse(x - 1.6, y - 2, 1.7, 1.1, glanz); }
    return p;
  };
}
G.stone = M('#8f9298', 0.17);
G.andesite = M('#9a9d9c', 0.17);
const metall = (p) => { p.mottle('#5d6b7c', 0.05, 0.3); p.rect(0, 0, 16, 1, C('#8494a8')); p.rect(0, 0, 1, 16, C('#8494a8')); p.rect(15, 0, 1, 16, C('#3a4552')); p.rect(0, 15, 16, 1, C('#3a4552')); for (const [x, y] of [[2, 2], [13, 2], [2, 13], [13, 13]]) p.set(x, y, C('#b9c6d6')); return p; };
G.tresor_side = metall;
G.tresor_front = (p) => { metall(p); p.ellipse(8, 8, 5.6, 5.6, C('#2d3641')); p.ellipse(8, 8, 4.8, 4.8, C('#ffc81e')); p.ellipse(8, 8, 3.2, 3.2, C('#d99a00')); const h = C('#fff3c0'); p.rect(7, 3, 2, 10, h); p.rect(3, 7, 10, 2, h); p.ellipse(8, 8, 1.6, 1.6, C('#2d3641')); return p; };
G.laden_side = (p) => planks(p, '#c79a62');
G.laden_top = (p) => { planks(p, '#c79a62'); p.ellipse(8, 8, 4.4, 4.4, C('#d99a00')); p.ellipse(8, 8, 3.4, 3.4, C('#ffc81e')); return p; };
G.laden_front = (p) => { planks(p, '#c79a62'); for (let x = 0; x < 16; x++) { const rot = (x >> 1) & 1; p.rect(x, 0, 1, 5, C(rot ? '#d8231f' : '#f1f1ec')); p.set(x, 5, rot ? C('#a01512') : C('#c9c9c2')); } p.ellipse(8, 11, 3.4, 3.4, C('#d99a00')); p.ellipse(8, 11, 2.5, 2.5, C('#ffc81e')); return p; };

// Schatztruhe mit Goldrand, Rumms-Kiste, Tier-Eier
const schatz = (front) => (p) => { p.mottle('#7a2230', 0.08, 0.3); const g = C('#ffc81e'); p.rect(0, 0, 16, 2, g); p.rect(0, 14, 16, 2, g); p.rect(0, 0, 2, 16, g); p.rect(14, 0, 2, 16, g); p.rect(2, 6, 12, 1, C('#d99a00')); if (front) { p.rect(6, 5, 4, 5, C('#fff3c0')); p.rect(7, 7, 2, 2, C('#7a2230')); } return p; };
G.schatz_top = schatz(false); G.schatz_side = schatz(false); G.schatz_front = schatz(true);
G.rumms_side = (p) => { p.mottle('#d8231f', 0.1); p.rect(0, 0, 16, 1, C('#ff6a5a')); p.rect(0, 15, 16, 1, C('#8f1210')); p.rect(0, 4, 16, 8, C('#fff3c0')); const k = C('#1b2230'); for (const [x, y, w, h] of [[2, 5, 1, 6], [3, 5, 2, 1], [5, 6, 1, 1], [3, 7, 2, 1], [4, 8, 1, 1], [5, 9, 1, 2], [8, 5, 1, 6], [11, 5, 1, 6], [9, 10, 2, 1], [13, 5, 1, 4], [13, 10, 1, 1]]) p.rect(x, y, w, h, k); return p; };
G.kabel_bild = (p) => { const c = C('#e02a20'); p.line(2, 12, 6, 5, c, 2); p.line(6, 5, 9, 10, c, 2); p.line(9, 10, 13, 3, c, 2); return p.outline(); };
G.schalter_bild = (p) => { p.rect(3, 11, 10, 4, C('#8f9298')); p.rect(3, 11, 10, 1, C('#b9bcc2')); p.line(8, 11, 11, 4, C('#8a6a3a'), 2); p.rect(10, 2, 3, 3, C('#d8231f')); return p.outline(); };
const ei = (hell, fleck) => (p) => { p.ellipse(8, 8.5, 4.6, 6, C(hell)); for (const [x, y, r] of [[6, 6, 1.3], [10, 8, 1.6], [7, 11, 1.4], [9.5, 4.5, 0.9]]) p.ellipse(x, y, r, r, C(fleck)); return p.outline(); };
G.ei_pig = ei('#f6b3b3', '#d86f7c'); G.ei_cow = ei('#f2ece2', '#4a2f1f'); G.ei_sheep = ei('#f7f7f3', '#b9b0a0'); G.ei_chicken = ei('#ffe9a8', '#e0a020');

// ---- Moebel, Waffen, Ruestung, Essen ----
G.moebel_weiss = (p) => { p.mottle('#eef1f3', 0.03, 0.2); return p; };
G.moebel_chrom = (p) => { p.mottle('#aeb8c2', 0.06, 0.2); for (let y = 0; y < 16; y += 5) p.rect(0, y, 16, 1, C('#d8e0e6')); return p; };
G.wanne_wasser = (p) => { p.mottle('#6db8f2', 0.08); for (const [x, y] of [[3, 4], [9, 9], [12, 3], [5, 12]]) p.rect(x, y, 2, 1, C('#d3edff')); return p; };
G.lampe_schirm = (p) => { p.mottle('#ffe9a6', 0.05); p.rect(0, 0, 16, 1, C('#e0b84a')); p.rect(0, 6, 16, 1, C('#e0b84a')); return p; };
G.flamme = (p) => { p.fill(C('#ffb21e')); p.rect(0, 0, 16, 5, C('#fff0a8')); return p; };
G.schrank_vorn = (p) => { planks(p, '#7a5a34'); for (const x of [0, 8]) { p.rect(x, 0, 8, 16, C('#8a683e')); p.rect(x + 1, 1, 6, 14, C('#9c7a4a')); p.rect(x + 1, 1, 6, 1, C('#b8935e')); } p.rect(6, 7, 1, 3, C('#ffc81e')); p.rect(9, 7, 1, 3, C('#ffc81e')); return p; };
G.kommode_vorn = (p) => { p.fill(C('#b79a66')); for (const y of [3, 7, 11]) { p.rect(1, y, 14, 4, C('#d8c08a')); p.rect(1, y + 3, 14, 1, C('#a98b56')); p.rect(7, y + 1, 2, 1, C('#5a4020')); } return p; };
G.bild_pc = (p) => { p.fill(C('#16202c')); p.rect(2, 0, 12, 5, C('#2f78d0')); p.rect(3, 1, 5, 1, C('#ffffff')); p.rect(3, 3, 8, 1, C('#8fd0ff')); return p; };
G.tv_aus = (p) => { p.fill(C('#15181d')); p.rect(1, 1, 14, 9, C('#262c35')); p.line(3, 8, 8, 2, C('#3a4350')); return p; };
G.tv_an = (p) => { p.fill(C('#15181d')); p.rect(1, 1, 14, 6, C('#7ec8ff')); p.rect(1, 7, 14, 3, C('#58b84a')); p.ellipse(12, 3, 1.6, 1.6, C('#ffe14a')); p.rect(4, 4, 3, 4, C('#d8231f')); p.rect(4, 2, 3, 2, C('#ffd23a')); p.rect(9, 5, 3, 3, C('#f0a5a5')); return p; };
G.kamin_vorn = (p) => { G.stone_bricks(p); p.rect(3, 5, 10, 11, C('#1a1512')); p.rect(4, 13, 8, 2, C('#5a3a1c')); for (const [x, h] of [[4, 4], [5, 6], [6, 5], [7, 8], [8, 7], [9, 5], [10, 6], [11, 3]]) { p.rect(x, 13 - h, 1, h, C('#ff7a1a')); p.rect(x, 13 - (h >> 1), 1, h >> 1, C('#ffd84a')); } return p; };
G.kuehl_vorn = (p) => { G.moebel_weiss(p); p.rect(1, 5, 14, 1, C('#aab4bd')); p.rect(3, 8, 3, 3, C('#ffc81e')); p.rect(4, 12, 3, 2, C('#f08bbb')); return p; };
G.herd_vorn = (p) => { G.moebel_weiss(p); p.rect(2, 6, 12, 8, C('#2a2f36')); p.rect(3, 7, 10, 6, C('#ff9a3a')); p.rect(3, 4, 10, 1, C('#8a949e')); for (const x of [2, 5, 9, 12]) p.rect(x, 2, 2, 1, C('#d8231f')); return p; };
G.herd_oben = (p) => { p.fill(C('#2a2f36')); for (const [x, y] of [[4.5, 4.5], [11.5, 4.5], [4.5, 11.5], [11.5, 11.5]]) { p.ellipse(x, y, 2.8, 2.8, C('#d8231f')); p.ellipse(x, y, 1.8, 1.8, C('#5a1412')); } return p; };
G.klavier_tasten = (p) => { p.fill(C('#fbfbf5')); for (let x = 0; x < 16; x += 2) p.rect(x, 0, 1, 16, C('#c4c4bc')); for (const x of [1, 3, 7, 9, 11, 15]) p.rect(x, 0, 1, 11, C('#17171a')); return p; };
G.trampolin_oben = (p) => { p.fill(C('#1f64c8')); p.rect(2, 2, 12, 12, C('#1a1f28')); for (let i = 2; i < 14; i += 3) { p.rect(i, 2, 1, 12, C('#2c3442')); p.rect(2, i, 12, 1, C('#2c3442')); } p.ellipse(8, 8, 2, 2, C('#ffc81e')); return p; };
G.hay_seite = (p) => { p.mottle('#d9b04a', 0.14); for (let y = 0; y < 16; y += 2) p.rect(0, y, 16, 1, mulc(C('#d9b04a'), 0.86 + p.r.next() * 0.1)); p.rect(0, 4, 16, 1, C('#a03a2a')); p.rect(0, 11, 16, 1, C('#a03a2a')); return p; };
G.ziel_vorn = (p) => { p.fill(C('#d9b04a')); for (const [r, c] of [[7.6, '#f4f4f0'], [6, '#1f64c8'], [4.2, '#f4f4f0'], [2.8, '#d8231f'], [1.2, '#ffc81e']]) p.ellipse(8, 8, r, r, C(c)); return p; };
G.puppe_kopf = (p) => { G.hay_seite(p); p.rect(0, 0, 16, 6, C('#e6c878')); p.rect(6, 1, 1, 2, C('#1b2230')); p.rect(9, 1, 1, 2, C('#1b2230')); p.rect(6, 4, 4, 1, C('#8a2a20')); return p; };
G.armbrust = (p) => { const h = C('#7a5230'), e = C('#c8ced6'); p.line(3, 13, 11, 5, h, 2); p.line(6, 2, 13, 3, e, 2); p.line(13, 3, 14, 10, e, 2); p.line(6, 2, 8, 8, C('#f4f4f4')); p.line(14, 10, 8, 8, C('#f4f4f4')); return p.outline(); };
G.schleuder = (p) => { const h = C('#8a5a2c'); p.line(7, 14, 7, 8, h, 2); p.line(7, 8, 3, 3, h, 2); p.line(8, 8, 12, 3, h, 2); p.line(4, 3, 8, 6, C('#d8231f')); p.line(12, 3, 8, 6, C('#d8231f')); return p.outline(); };
G.schild_holz = (p) => { const r = C('#c8ced6'), b = C('#1f64c8'); p.rect(3, 1, 10, 9, r); for (let i = 0; i < 5; i++) p.rect(3 + i, 10 + i, 10 - 2 * i, 1, r); p.rect(4, 2, 8, 8, b); for (let i = 0; i < 4; i++) p.rect(4 + i, 10 + i, 8 - 2 * i, 1, b); p.ellipse(8, 6.5, 3, 3, C('#ffc81e')); p.ellipse(8, 6.5, 1.6, 1.6, C('#d99a00')); return p.outline(); };
for (const m of Object.keys(RSTOFF)) {
  const c = C(RSTOFF[m][1]), h = mulc(c, 1.18), d = mulc(c, 0.74);
  G['helm_' + m] = (p) => { p.rect(3, 3, 10, 9, c); p.rect(3, 3, 10, 2, h); p.rect(5, 8, 6, 4, [0, 0, 0], 0); p.rect(3, 11, 2, 1, d); p.rect(11, 11, 2, 1, d); p.rect(7, 6, 2, 3, d); return p.outline(); };
  G['brust_' + m] = (p) => { p.rect(1, 2, 4, 5, c); p.rect(11, 2, 4, 5, c); p.rect(4, 3, 8, 11, c); p.rect(6, 2, 4, 2, [0, 0, 0], 0); p.rect(4, 4, 8, 1, h); p.rect(1, 2, 4, 1, h); p.rect(11, 2, 4, 1, h); p.rect(7, 6, 2, 7, d); p.rect(4, 13, 8, 1, d); return p.outline(); };
  G['hose_' + m] = (p) => { p.rect(4, 2, 8, 4, c); p.rect(4, 6, 3, 8, c); p.rect(9, 6, 3, 8, c); p.rect(4, 2, 8, 1, h); p.rect(7, 3, 2, 1, d); p.rect(4, 13, 3, 1, d); p.rect(9, 13, 3, 1, d); return p.outline(); };
  G['stiefel_' + m] = (p) => { p.rect(2, 4, 4, 8, c); p.rect(10, 4, 4, 8, c); p.rect(1, 10, 6, 3, c); p.rect(9, 10, 6, 3, c); p.rect(2, 4, 4, 1, h); p.rect(10, 4, 4, 1, h); p.rect(1, 12, 6, 1, d); p.rect(9, 12, 6, 1, d); return p.outline(); };
}
G.keks = (p) => { p.ellipse(8, 8, 5.6, 5.6, C('#d9a35a')); p.ellipse(7, 7, 4, 4, C('#e6b56e')); for (const [x, y] of [[5, 6], [9, 5], [10, 9], [6, 10], [8, 8]]) p.rect(x, y, 2, 1, C('#5a3216')); return p.outline(); };
G.pizza = (p) => { for (let y = 3; y < 14; y++) { const b = (14 - y) * 0.62; p.rect(Math.round(8 - b), y, Math.max(1, Math.round(b * 2)), 1, C(y < 5 ? '#c98a3a' : '#ffd35a')); } for (const [x, y] of [[6, 7], [9, 6], [8, 10]]) p.ellipse(x, y, 1.3, 1.3, C('#d8231f')); p.rect(10, 7, 1, 1, C('#3f8f2a')); p.rect(5, 6, 1, 1, C('#3f8f2a')); return p.outline(); };
G.doener = (p) => { p.ellipse(8, 9, 6.2, 5, C('#e0b06a')); p.rect(2, 4, 12, 4, [0, 0, 0], 0); p.rect(3, 6, 10, 2, C('#6fbf3a')); p.rect(4, 5, 3, 2, C('#9a5a2c')); p.rect(8, 5, 4, 2, C('#a8662f')); p.rect(6, 7, 2, 1, C('#d8231f')); p.rect(10, 7, 2, 1, C('#f4f4f0')); return p.outline(); };
G.baklava = (p) => { for (let y = 0; y < 9; y++) { const w = y < 5 ? y + 1 : 9 - y; p.rect(8 - w, 3 + y, w * 2, 1, C('#e0a63a')); } for (let y = 0; y < 5; y++) p.rect(3 + y, 8 + y, 10 - 2 * y, 2, C(y % 2 ? '#b8762a' : '#d6942f')); p.ellipse(8, 7, 2, 1.4, C('#7fbf3a')); return p.outline(); };
G.herztrank = (p) => { p.rect(6, 1, 4, 2, C('#8a5a2c')); p.rect(6, 3, 4, 3, C('#d6e6f0')); p.ellipse(8, 10, 5, 4.6, C('#d6e6f0')); p.ellipse(8, 10.6, 4, 3.6, C('#ff3b5c')); p.rect(5, 8, 1, 2, C('#ffd0d8')); return p.outline(); };
// Axt mit breiter Schneide, damit sie nicht wie die Schaufel aussieht; Melone ohne Streupunkte
TOOL_MAPS.axe = ['................', '......mm..hh....', '.....mmmmhh.....', '....mmmmmhm.....', '...mmmmmhhmm....', '...mmmmhhmmm....', '...mmmhh.mm.....', '....mhh.........', '....hh..........', '...hh...........', '..hh............', '.hh.............', 'hh..............', '................', '................', '................'];
G.melon_slice = (p) => { for (let y = 0; y < 9; y++) { const w = Math.round(7 * Math.sqrt(1 - (y / 9) ** 2)); p.rect(8 - w, 4 + y, w * 2, 1, C('#2f8a34')); if (y < 8) { const v = Math.max(1, w - 2); p.rect(8 - v, 4 + y, v * 2, 1, C('#e23a48')); } } for (const [x, y] of [[5, 6], [8, 7], [10, 6], [7, 9]]) p.rect(x, y, 1, 1, C('#1a1a1a')); return p.outline(); };

const ProcTex = {
  cache: new Map(),
  has(name) { return !!G[name]; },
  get(name) {
    if (this.cache.has(name)) return this.cache.get(name);
    const gen = G[name];
    let cv = null;
    if (gen) { const p = new Pix(name, name.startsWith('noppe_') ? 32 : 16); gen(p); cv = p.toCanvas(); }
    this.cache.set(name, cv);
    return cv;
  }
};

/* ===== 5. Textur-Atlas ===== */
const TINTS = { grass: '#79c05a', foliage: '#59ae30', birch: '#80a755', spruce: '#619961', water: '#3f76e4' };

const Atlas = {
  names: [], indexOf: new Map(),
  tileRes: 32, tilesPerRow: 1, size: 16,
  canvas: null, texture: null,
  avgColor: null,              // Float32Array(n*3): average colour per tile (particles)
  iconCache: new Map(),

  register(name) {
    if (!this.indexOf.has(name)) { this.indexOf.set(name, this.names.length); this.names.push(name); }
    return this.indexOf.get(name);
  },
  index(name) { const i = this.indexOf.get(name); return i === undefined ? this.indexOf.get('missing') : i; },

  // (Re)draw the atlas from pack images, falling back to procedural tiles.
  build() {
        const res = 32; // 16er-Pixelbilder verdoppelt, Noppen in 32
    this.tileRes = res;
    this.tilesPerRow = Math.ceil(Math.sqrt(this.names.length));
    this.size = this.tilesPerRow * res;
    const cv = this.canvas || document.createElement('canvas');
    cv.width = cv.height = this.size;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, cv.width, cv.height);
    this.avgColor = new Float32Array(this.names.length * 3);
    let missing = 0;
    for (let i = 0; i < this.names.length; i++) {
      const name = this.names[i];
      let src = ProcTex.get(name);
      if (!src) { src = ProcTex.get('missing'); missing++; }
      const sw = src.width, sh = src.height;
      // Animated textures are vertical strips of square frames: use the first frame.
      const frame = (sh > sw && sh % sw === 0) ? sw : sh;
      const tx = (i % this.tilesPerRow) * res, ty = floor(i / this.tilesPerRow) * res;
      ctx.drawImage(src, 0, 0, sw, frame, tx, ty, res, res);
      // average colour (used for break particles and ambient tints)
      const data = ctx.getImageData(tx, ty, res, res).data;
      let r = 0, g = 0, b = 0, n = 0;
      for (let p = 0; p < data.length; p += 4) if (data[p + 3] > 0) { r += data[p]; g += data[p + 1]; b += data[p + 2]; n++; }
      if (n) { this.avgColor[i * 3] = r / n / 255; this.avgColor[i * 3 + 1] = g / n / 255; this.avgColor[i * 3 + 2] = b / n / 255; }
    }
    this.canvas = cv;
    if (!this.texture) {
      this.texture = new THREE.CanvasTexture(cv);
      this.texture.magFilter = THREE.NearestFilter;
      this.texture.minFilter = THREE.NearestFilter;
      this.texture.generateMipmaps = false;
      this.texture.flipY = false; // v=0 is the top row of the canvas (see mesher UV conventions)
    }
    this.texture.needsUpdate = true;
    this.iconCache.clear();
    Events.emit('atlasRebuilt');
    if (missing) console.warn('Atlas: ' + missing + ' textures had no generator and use the missing texture');
  },

  // Draw one atlas tile into a context at (dx,dy,dw,dh), optionally tinted.
  drawTile(ctx, index, dx, dy, dw, dh, tint) {
    const res = this.tileRes, sx = (index % this.tilesPerRow) * res, sy = floor(index / this.tilesPerRow) * res;
    if (!tint) { ctx.drawImage(this.canvas, sx, sy, res, res, dx, dy, dw, dh); return; }
    const t = Atlas._tmp || (Atlas._tmp = document.createElement('canvas'));
    t.width = t.height = res;
    const tc = t.getContext('2d');
    tc.clearRect(0, 0, res, res);
    tc.globalCompositeOperation = 'source-over';
    tc.drawImage(this.canvas, sx, sy, res, res, 0, 0, res, res);
    tc.globalCompositeOperation = 'multiply'; tc.fillStyle = tint; tc.fillRect(0, 0, res, res);
    tc.globalCompositeOperation = 'destination-in'; tc.drawImage(this.canvas, sx, sy, res, res, 0, 0, res, res);
    ctx.drawImage(t, 0, 0, res, res, dx, dy, dw, dh);
  },

  // Bild eines Moebels: Kaestchen schraeg von vorne, automatisch eingepasst
  moebelBild(ctx, def) {
    const l = def.iconTeile, P = (x, y, z) => [x + z, (z - x) * 0.5 - y * 1.25], e = [];
    for (const t of l) for (const x of [t[0], t[3]]) for (const y of [t[1], t[4]]) for (const z of [t[2], t[5]]) e.push(P(x, y, z));
    const X = e.map(p => p[0]), Y = e.map(p => p[1]), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y), s = Math.min(42 / (x1 - x0), 42 / (y1 - y0)), ox = 24 - (x0 + x1) / 2 * s, oy = 24 - (y0 + y1) / 2 * s, r = this.tileRes / 16;
    const seite = (n, o, u, v, su, sv, sw, sh, dunkel) => { // o = Ecke, u/v = Kanten in Bildpunkten
      const i = this.index(n), tx = (i % this.tilesPerRow) * this.tileRes, ty = floor(i / this.tilesPerRow) * this.tileRes; su = clamp(su, 0, 15); sv = clamp(sv, 0, 15); sw = Math.max(0.5, Math.min(sw, 16 - su)); sh = Math.max(0.5, Math.min(sh, 16 - sv));
      ctx.setTransform(u[0] * s, u[1] * s, v[0] * s, v[1] * s, ox + o[0] * s, oy + o[1] * s); ctx.drawImage(this.canvas, tx + su * r, ty + sv * r, sw * r, sh * r, 0, 0, 1, 1); if (dunkel) { ctx.fillStyle = `rgba(0,0,0,${dunkel})`; ctx.fillRect(0, 0, 1, 1); }
    };
    const tiefe = (t) => (t[2] + t[5]) - (t[0] + t[3]) + (t[1] + t[4]) * 1.2;
    for (const t of l.slice().sort((a, b) => tiefe(a) - tiefe(b))) {
      const [a, b, c, d, f, g, n, vorn] = t, z16 = c % 16;
      seite(n, P(a, f, c), [g - c, (g - c) * 0.5], [0, (f - b) * 1.25], z16, 16 - f, g - c, f - b, 0.22); seite(vorn || n, P(a, f, g), [d - a, (a - d) * 0.5], [0, (f - b) * 1.25], a, 16 - f, d - a, f - b, vorn ? 0.05 : 0.36); seite(n, P(a, f, c), [d - a, (a - d) * 0.5], [g - c, (g - c) * 0.5], a, z16, d - a, g - c, 0);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  },

  // Inventory icon as a data URL (isometric cube for cube blocks, flat sprite otherwise).
  getIcon(itemName) {
    if (this.iconCache.has(itemName)) return this.iconCache.get(itemName);
    const item = Items.get(itemName);
    const cv = document.createElement('canvas'); cv.width = cv.height = 48;
    const ctx = cv.getContext('2d'); ctx.imageSmoothingEnabled = false;
    const block = item && item.block !== null ? Blocks.byId[item.block] : null;
    if (block && block.icon === 'moebel') this.moebelBild(ctx, block);
    else if (block && block.icon === 'cube') {
      const tiles = Blocks.tilesFor(block, 0);
      const tintTop = tintColor(block, FACE_PY), tintSide = tintColor(block, FACE_PZ);
      ctx.setTransform(16, -8, 16, 8, 8, 14); this.drawTile(ctx, tiles[FACE_PY], 0, 0, 1, 1, tintTop);
      ctx.setTransform(16, 8, 0, 20, 8, 14); this.drawTile(ctx, tiles[FACE_PZ], 0, 0, 1, 1, tintSide);
      ctx.setTransform(16, -8, 0, 20, 24, 22); this.drawTile(ctx, tiles[FACE_PX], 0, 0, 1, 1, tintSide);
      // shade the two side faces
      ctx.globalCompositeOperation = 'multiply';
      ctx.setTransform(16, 8, 0, 20, 8, 14); ctx.fillStyle = 'rgb(200,200,200)'; ctx.fillRect(0, 0, 1, 1);
      ctx.setTransform(16, -8, 0, 20, 24, 22); ctx.fillStyle = 'rgb(150,150,150)'; ctx.fillRect(0, 0, 1, 1);
      ctx.globalCompositeOperation = 'source-over';
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    } else {
      const texName = item ? item.tex : 'missing';
      const idx = this.index(block && !block.itemTex ? texFaces(block.tex)[0] : texName);
      const tint = block ? tintColor(block, FACE_PZ) : null;
      this.drawTile(ctx, idx, 4, 4, 40, 40, tint);
    }
    const url = cv.toDataURL();
    this.iconCache.set(itemName, url);
    return url;
  }
};
// Tint colour (CSS) used by icons; the mesher uses biome-aware variants of the same table.
function tintColor(block, face) {
  const t = block.tint;
  if (!t) return null;
  if (typeof t === 'string') return TINTS[t] || null;
  if (face === FACE_PY && t.top) return TINTS[t.top] || null;
  if (face !== FACE_PY && face !== FACE_NY && t.side) return TINTS[t.side] || null;
  return null;
}

/* ===== 6. Welt-Speicher ===== */
const SET_SILENT = 1;     // generation writes: no lighting, no notifications, no dirtying
const SET_NO_NOTIFY = 2;  // skip neighbour notifications (used by fluid/redstone internals)
const CH_EMPTY = 0, CH_GENERATED = 1, CH_DECORATED = 2, CH_LIT = 3;

class Chunk {
  constructor(cx, cz) {
    this.cx = cx; this.cz = cz; this.key = chunkKey(cx, cz);
    this.blocks = new Uint8Array(CHUNK_VOL);
    this.meta = new Uint8Array(CHUNK_VOL);
    this.sky = new Uint8Array(CHUNK_VOL);
    this.blk = new Uint8Array(CHUNK_VOL);
    this.height = new Uint8Array(CHUNK_W * CHUNK_W); // highest non-air y + 1, index x*16+z
    this.biomes = new Uint8Array(CHUNK_W * CHUNK_W);
    this.state = CH_EMPTY;
    this.dirty = false;        // mesh out of date
    this.modified = false;     // contains non-generated changes (persisted in saves)
    this.mesh = null; this.waterMesh = null; this.meshed = false;
    this.tiles = new Map();    // local block index -> tile entity (chest/furnace/spawner data)
    this.spawnedPassive = false;
  }
  get(x, y, z) { return this.blocks[bidx(x, y, z)]; }
  updateHeight(x, z) {
    let y = CHUNK_H - 1;
    const base = (x << 11) | (z << 7);
    while (y >= 0 && this.blocks[base | y] === 0) y--;
    this.height[x * CHUNK_W + z] = y + 1;
  }
  recomputeHeights() { for (let x = 0; x < CHUNK_W; x++) for (let z = 0; z < CHUNK_W; z++) this.updateHeight(x, z); }
}

class World {
  constructor() {
    this.chunks = new Map();          // key -> Chunk (loaded)
    this.stored = new Map();          // key -> Chunk (unloaded but modified, kept for persistence)
    this.pendingFeatures = new Map(); // key -> [[lx,y,lz,id,meta]...] features spilling into ungenerated chunks
    this.lastChunk = null;
    this.seed = 0;
  }
  reset(seed) {
    for (const c of this.chunks.values()) if (typeof ChunkManager !== 'undefined') ChunkManager.disposeMesh(c);
    this.chunks.clear(); this.stored.clear(); this.pendingFeatures.clear(); this.lastChunk = null; this.seed = seed;
  }
  getChunk(cx, cz) {
    const k = chunkKey(cx, cz);
    const lc = this.lastChunk;
    if (lc && lc.key === k) return lc;
    const c = this.chunks.get(k);
    if (c) this.lastChunk = c;
    return c || null;
  }
  chunkAt(x, z) { return this.getChunk(x >> 4, z >> 4); }
  isLoaded(x, z) { const c = this.chunkAt(x, z); return !!(c && c.state >= CH_GENERATED); }

  getBlock(x, y, z) {
    if (y < 0 || y >= CHUNK_H) return AIR;
    const c = this.chunkAt(x, z);
    if (!c || c.state === CH_EMPTY) return AIR;
    return c.blocks[bidx(x & 15, y, z & 15)];
  }
  getMeta(x, y, z) {
    if (y < 0 || y >= CHUNK_H) return 0;
    const c = this.chunkAt(x, z);
    return (c && c.state) ? c.meta[bidx(x & 15, y, z & 15)] : 0;
  }
  getDef(x, y, z) { return Blocks.byId[this.getBlock(x, y, z)]; }
  getSky(x, y, z) {
    if (y >= CHUNK_H) return 15; if (y < 0) return 0;
    const c = this.chunkAt(x, z);
    return (c && c.state) ? c.sky[bidx(x & 15, y, z & 15)] : 15;
  }
  getBlockLight(x, y, z) {
    if (y < 0 || y >= CHUNK_H) return 0;
    const c = this.chunkAt(x, z);
    return (c && c.state) ? c.blk[bidx(x & 15, y, z & 15)] : 0;
  }
  // Combined light 0..15 as seen by gameplay (mob spawning etc.) given the sky brightness 0..1
  getLightLevel(x, y, z, skyFactor) { return Math.max(this.getBlockLight(x, y, z), this.getSky(x, y, z) * skyFactor); }
  getHeight(x, z) { const c = this.chunkAt(x, z); return (c && c.state) ? c.height[(x & 15) * CHUNK_W + (z & 15)] : SEA_LEVEL; }
  getBiome(x, z) { const c = this.chunkAt(x, z); return (c && c.state) ? c.biomes[(x & 15) * CHUNK_W + (z & 15)] : 0; }
  isSolid(x, y, z) { return Blocks.byId[this.getBlock(x, y, z)].solid; }
  isOpaque(x, y, z) { return Blocks.byId[this.getBlock(x, y, z)].opaque; }

  // ---- The block change pipeline ----
  setBlock(x, y, z, id, meta = 0, flags = 0) {
    if (y < 0 || y >= CHUNK_H) return false;
    const c = this.chunkAt(x, z);
    if (!c || c.state === CH_EMPTY) return false;
    const lx = x & 15, lz = z & 15, i = bidx(lx, y, lz);
    const oldId = c.blocks[i], oldMeta = c.meta[i];
    if (oldId === id && oldMeta === meta) return false;
    // Tile entity cleanup when the block type changes
    if (oldId !== id && c.tiles.has(i)) {
      const tile = c.tiles.get(i);
      c.tiles.delete(i);
      if (!(flags & SET_SILENT)) Events.emit('tileRemoved', x, y, z, tile, oldId);
    }
    c.blocks[i] = id; c.meta[i] = meta;
    // Heightmap
    const hi = lx * CHUNK_W + lz;
    if (id !== AIR) { if (y >= c.height[hi]) c.height[hi] = y + 1; }
    else if (y === c.height[hi] - 1) c.updateHeight(lx, lz);
    if (flags & SET_SILENT) return true;
    c.modified = true;
    if (oldId !== id) Lighting.onBlockChanged(x, y, z, oldId, id);
    ChunkManager.markDirty(x, y, z);
    if (!(flags & SET_NO_NOTIFY)) {
      Events.emit('blockChanged', x, y, z, oldId, id, oldMeta, meta);
      this.notifyNeighbors(x, y, z);
    }
    return true;
  }
  setMeta(x, y, z, meta) {
    const c = this.chunkAt(x, z); if (!c || !c.state) return;
    const i = bidx(x & 15, y, z & 15);
    if (c.meta[i] === meta) return;
    c.meta[i] = meta; c.modified = true;
    ChunkManager.markDirty(x, y, z);
  }
  // Tell the 6 neighbours that (x,y,z) changed so they can react (support checks, fluids, redstone).
  notifyNeighbors(x, y, z) {
    for (const d of DIRS) {
      const nx = x + d[0], ny = y + d[1], nz = z + d[2];
      const id = this.getBlock(nx, ny, nz);
      if (id === AIR) continue;
      const def = Blocks.byId[id];
      if (def.onNeighborChange) def.onNeighborChange(nx, ny, nz, x, y, z);
      else if (def.needsSupport && typeof Interaction !== 'undefined') Interaction.checkSupport(nx, ny, nz);
    }
  }

  // ---- Tile entities ----
  getTile(x, y, z) { const c = this.chunkAt(x, z); return c ? (c.tiles.get(bidx(x & 15, y, z & 15)) || null) : null; }
  setTile(x, y, z, tile) { const c = this.chunkAt(x, z); if (!c) return; c.tiles.set(bidx(x & 15, y, z & 15), tile); c.modified = true; }
  setTileGen(x, y, z, tile) { const c = this.chunkAt(x, z); if (c) c.tiles.set(bidx(x & 15, y, z & 15), tile); }
  removeTile(x, y, z) { const c = this.chunkAt(x, z); if (c) c.tiles.delete(bidx(x & 15, y, z & 15)); }

  // ---- Generation-time writes (no lighting/notifications) ----
  // Features (trees, structures) may spill into chunks that do not exist yet;
  // those blocks are queued and applied when that chunk generates.
  setBlockGen(x, y, z, id, meta = 0, replaceOnly = null) {
    if (y < 0 || y >= CHUNK_H) return;
    const c = this.chunkAt(x, z);
    if (c && c.state >= CH_GENERATED) {
      const i = bidx(x & 15, y, z & 15);
      const old = c.blocks[i];
      if (replaceOnly && !replaceOnly(old)) return;
      if (old === id && c.meta[i] === meta) return;
      c.blocks[i] = id; c.meta[i] = meta;
      const hi = (x & 15) * CHUNK_W + (z & 15);
      if (id !== AIR && y >= c.height[hi]) c.height[hi] = y + 1;
      else if (id === AIR && y === c.height[hi] - 1) c.updateHeight(x & 15, z & 15);
      // Neighbour decoration landing in an already-lit chunk: relight incrementally + remesh
      if (c.state >= CH_LIT) { if (old !== id) Lighting.onBlockChanged(x, y, z, old, id); ChunkManager.markDirty(x, y, z); }
    } else {
      const k = chunkKey(x >> 4, z >> 4);
      let list = this.pendingFeatures.get(k);
      if (!list) { list = []; this.pendingFeatures.set(k, list); }
      list.push([x & 15, y, z & 15, id, meta, replaceOnly ? 1 : 0]);
    }
  }
  applyPending(chunk) {
    const list = this.pendingFeatures.get(chunk.key);
    if (!list) return;
    this.pendingFeatures.delete(chunk.key);
    for (const [lx, y, lz, id, meta, soft] of list) {
      const i = bidx(lx, y, lz);
      if (soft && chunk.blocks[i] !== AIR && !isLeaves(chunk.blocks[i])) continue; // don't let leaves overwrite trunks/terrain
      chunk.blocks[i] = id; chunk.meta[i] = meta;
    }
    chunk.recomputeHeights();
  }

  // ---- Serialisation (RLE for the block/meta arrays) ----
  static rle(arr) { const out = []; let cur = arr[0], run = 0; for (let i = 0; i < arr.length; i++) { if (arr[i] === cur && run < 65535) run++; else { out.push(cur, run); cur = arr[i]; run = 1; } } out.push(cur, run); return out; }
  static unrle(list, arr) { let p = 0; for (let i = 0; i < list.length; i += 2) { const v = list[i], n = list[i + 1]; arr.fill(v, p, p + n); p += n; } }
  serializeChunk(c) {
    const tiles = [];
    for (const [i, t] of c.tiles) tiles.push([i, t]);
    return { cx: c.cx, cz: c.cz, b: World.rle(c.blocks), m: World.rle(c.meta), t: tiles, bio: Array.from(c.biomes) };
  }
  deserializeChunk(d) {
    const c = new Chunk(d.cx, d.cz);
    World.unrle(d.b, c.blocks); World.unrle(d.m, c.meta);
    if (d.bio) c.biomes.set(d.bio);
    for (const [i, t] of d.t || []) c.tiles.set(i, t);
    c.recomputeHeights();
    c.state = CH_DECORATED; c.modified = true;
    return c;
  }
}
const world = new World();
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

/* ===== 8. Licht ===== */
const Lighting = {
  QCAP: 1 << 18,
  qx: new Int32Array(1 << 18), qy: new Int32Array(1 << 18), qz: new Int32Array(1 << 18), ql: new Int32Array(1 << 18),
  qh: 0, qt: 0,   // ring buffer head/tail (propagate queue)
  rx: new Int32Array(1 << 16), ry: new Int32Array(1 << 16), rz: new Int32Array(1 << 16), rl: new Int32Array(1 << 16),
  rh: 0, rt: 0,   // removal queue

  push(x, y, z) { const i = this.qt; this.qx[i] = x; this.qy[i] = y; this.qz[i] = z; this.qt = (i + 1) & (this.QCAP - 1); if (this.qt === this.qh) console.warn('light queue overflow'); },
  pushR(x, y, z, l) { const i = this.rt; this.rx[i] = x; this.ry[i] = y; this.rz[i] = z; this.rl[i] = l; this.rt = (i + 1) & 0xffff; },

  get(c, i, sky) { return sky ? c.sky[i] : c.blk[i]; },
  set(c, i, sky, v, x, y, z) {
    if (sky) c.sky[i] = v; else c.blk[i] = v;
    c.dirty = true;
    // Border light changes affect the neighbour's smooth lighting
    const lx = x & 15, lz = z & 15;
    if (lx === 0 || lx === 15 || lz === 0 || lz === 15) ChunkManager.markDirty(x, y, z);
  },

  // Full initial lighting for a freshly generated chunk (neighbours may be unlit).
  initChunk(c) {
    const bl = c.blocks, sky = c.sky, blk = c.blk, ox = c.cx * 16, oz = c.cz * 16;
    sky.fill(0); blk.fill(0);
    // 1. Straight-down sky light per column
    for (let x = 0; x < 16; x++) for (let z = 0; z < 16; z++) {
      const base = (x << 11) | (z << 7);
      let l = 15;
      for (let y = CHUNK_H - 1; y >= 0; y--) {
        const def = Blocks.byId[bl[base | y]];
        if (def.opaque) l = 0; else if (def.opacity && l > 0) l = Math.max(0, l - def.opacity);
        sky[base | y] = l;
        if (l === 0) { for (let yy = y - 1; yy >= 0; yy--) sky[base | yy] = 0; break; }
      }
    }
    // 2. Seed sky BFS from lit blocks that border a darker non-opaque block (inside chunk) + all border columns
    this.qh = this.qt = 0;
    for (let x = 0; x < 16; x++) for (let z = 0; z < 16; z++) {
      const base = (x << 11) | (z << 7), border = x === 0 || x === 15 || z === 0 || z === 15;
      for (let y = 0; y < CHUNK_H; y++) {
        const l = sky[base | y];
        if (l === 0) continue;
        if (border) { this.push(ox + x, y, oz + z); continue; }
        if ((x > 0 && sky[base - 2048 + y] < l - 1) || (x < 15 && sky[base + 2048 + y] < l - 1) || (z > 0 && sky[base - 128 + y] < l - 1) || (z < 15 && sky[base + 128 + y] < l - 1)) this.push(ox + x, y, oz + z);
      }
    }
    this.seedFromNeighbors(c, true);
    this.propagate(true);
    // 3. Block light from emitters
    this.qh = this.qt = 0;
    for (let x = 0; x < 16; x++) for (let z = 0; z < 16; z++) {
      const base = (x << 11) | (z << 7);
      for (let y = 0; y < CHUNK_H; y++) { const e = Blocks.byId[bl[base | y]].light; if (e) { blk[base | y] = e; this.push(ox + x, y, oz + z); } }
    }
    this.seedFromNeighbors(c, false);
    this.propagate(false);
    c.state = CH_LIT;
    c.dirty = true;
  },
  // Enqueue lit blocks of neighbouring chunks that touch this chunk's border.
  seedFromNeighbors(c, sky) {
    const ox = c.cx * 16, oz = c.cz * 16;
    const sides = [[c.cx - 1, c.cz, 15, -1], [c.cx + 1, c.cz, 0, -1], [c.cx, c.cz - 1, -1, 15], [c.cx, c.cz + 1, -1, 0]];
    for (const [ncx, ncz, fx, fz] of sides) {
      const n = world.getChunk(ncx, ncz);
      if (!n || n.state < CH_LIT) continue;
      const arr = sky ? n.sky : n.blk;
      for (let t = 0; t < 16; t++) {
        const lx = fx >= 0 ? fx : t, lz = fz >= 0 ? fz : t, base = (lx << 11) | (lz << 7);
        for (let y = 0; y < CHUNK_H; y++) if (arr[base | y] > 1) this.push(ncx * 16 + lx, y, ncz * 16 + lz);
      }
    }
  },

  // BFS flood: spread light from every queued block to its neighbours.
  propagate(sky) {
    while (this.qh !== this.qt) {
      const i = this.qh; this.qh = (i + 1) & (this.QCAP - 1);
      const x = this.qx[i], y = this.qy[i], z = this.qz[i];
      const c = world.chunkAt(x, z); if (!c || c.state < CH_GENERATED) continue;
      const l = this.get(c, bidx(x & 15, y, z & 15), sky);
      if (l <= 1) continue;
      for (let d = 0; d < 6; d++) {
        const nx = x + DIRS[d][0], ny = y + DIRS[d][1], nz = z + DIRS[d][2];
        if (ny < 0 || ny >= CHUNK_H) continue;
        const nc = (nx >> 4) === c.cx && (nz >> 4) === c.cz ? c : world.chunkAt(nx, nz);
        if (!nc || nc.state < CH_GENERATED) continue;
        const ni = bidx(nx & 15, ny, nz & 15);
        const def = Blocks.byId[nc.blocks[ni]];
        if (def.opaque) continue;
        const nl = (sky && d === FACE_NY && l === 15) ? 15 - def.opacity : l - Math.max(1, def.opacity);
        if (nl <= 0) continue;
        if (this.get(nc, ni, sky) >= nl) continue;
        this.set(nc, ni, sky, nl, nx, ny, nz);
        this.push(nx, ny, nz);
      }
    }
  },
  // Removal flood: clear light that depended on removed light, collecting re-propagation seeds.
  unpropagate(sky) {
    while (this.rh !== this.rt) {
      const i = this.rh; this.rh = (i + 1) & 0xffff;
      const x = this.rx[i], y = this.ry[i], z = this.rz[i], ol = this.rl[i];
      for (let d = 0; d < 6; d++) {
        const nx = x + DIRS[d][0], ny = y + DIRS[d][1], nz = z + DIRS[d][2];
        if (ny < 0 || ny >= CHUNK_H) continue;
        const nc = world.chunkAt(nx, nz);
        if (!nc || nc.state < CH_GENERATED) continue;
        const ni = bidx(nx & 15, ny, nz & 15);
        const nl = this.get(nc, ni, sky);
        if (nl === 0) continue;
        if (nl < ol || (sky && d === FACE_NY && ol === 15 && nl === 15)) { this.set(nc, ni, sky, 0, nx, ny, nz); this.pushR(nx, ny, nz, nl); }
        else this.push(nx, ny, nz);
      }
    }
  },

  // Incremental update after a single block changes at (x,y,z).
  onBlockChanged(x, y, z, oldId, newId) {
    const c = world.chunkAt(x, z); if (!c || c.state < CH_LIT) return;
    const i = bidx(x & 15, y, z & 15);
    const newDef = Blocks.byId[newId];
    for (const sky of [true, false]) {
      this.qh = this.qt = 0; this.rh = this.rt = 0;
      const old = this.get(c, i, sky);
      if (old > 0) { this.set(c, i, sky, 0, x, y, z); this.pushR(x, y, z, old); this.unpropagate(sky); }
      if (!sky && newDef.light > 0) { this.set(c, i, false, newDef.light, x, y, z); this.push(x, y, z); }
      if (!newDef.opaque) for (let d = 0; d < 6; d++) this.push(x + DIRS[d][0], y + DIRS[d][1], z + DIRS[d][2]);
      this.propagate(sky);
    }
  }
};
/* ===== 9. Netz-Bau (Greedy Meshing, Shader) ===== */
const FACE_SHADE = [0.6, 0.6, 1.0, 0.5, 0.8, 0.8];
const AO_CURVE = [0.45, 0.65, 0.85, 1.0];
const WHITE_RGB = [1, 1, 1];
const BIRCH_RGB = hexToRgb(TINTS.birch), SPRUCE_RGB = hexToRgb(TINTS.spruce);
const PX = 18, PY = CHUNK_H + 2, PZ = 18;
const pidx = (x, y, z) => ((x + 1) * PY + (y + 1)) * PZ + (z + 1);
const OPEN_SIDE = [2, 3, 1, 0]; // door: which side the slab swings to when opened

const CHUNK_VERT = `
attribute float tile; attribute vec2 light; attribute vec3 tint;
varying vec2 vUv; varying float vTile; varying vec2 vLight; varying vec3 vTint;
#include <fog_pars_vertex>
void main() {
  vUv = uv; vTile = tile; vLight = light; vTint = tint;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const CHUNK_FRAG = `
uniform sampler2D uAtlas; uniform float uTiles; uniform float uSkyBright; uniform float uAlphaTest; uniform vec3 uNightTint;
varying vec2 vUv; varying float vTile; varying vec2 vLight; varying vec3 vTint;
#include <fog_pars_fragment>
void main() {
  float t = floor(vTile + 0.5);
  vec2 tp = vec2(mod(t, uTiles), floor(t / uTiles));
  vec2 f = clamp(fract(vUv), 0.002, 0.998);
  vec4 tex = texture2D(uAtlas, (tp + f) / uTiles);
  if (tex.a < uAlphaTest) discard;
  float sky = vLight.x * uSkyBright;
  float l = max(sky, vLight.y);
  float br = 0.13 + 0.87 * pow(l, 0.85);
  float warm = smoothstep(sky - 0.05, sky + 0.35, vLight.y);
  vec3 col = tex.rgb * vTint * br * mix(vec3(1.0), vec3(1.14, 1.0, 0.80), warm);
  col = mix(col, col * uNightTint, (1.0 - uSkyBright) * (1.0 - smoothstep(sky, sky + 0.05, vLight.y)));
  gl_FragColor = vec4(col, tex.a);
  #include <fog_fragment>
}`;

// Collision/render boxes for non-cube blocks, in block units (0..1). null = full cube, [] = none.
function blockBoxes(def, meta) {
  switch (def.model) {
    case 'cube': return null;
    case 'moebel': { const k = def.kollM || (def.kollM = [0, 1, 2, 3].map(r => def.koll.map(b => drehe(b, r).map(v => v / 16)))); return k[meta & 3]; }
    case 'box': case 'layer': { const b = def.box; return [[b[0] / 16, b[1] / 16, b[2] / 16, b[3] / 16, b[4] / 16, b[5] / 16]]; }
    case 'door': {
      const side = (meta & 2) ? OPEN_SIDE[(meta >> 2) & 3] : ((meta >> 2) & 3);
      return [[[13 / 16, 0, 0, 1, 1, 1], [0, 0, 0, 3 / 16, 1, 1], [0, 0, 13 / 16, 1, 1, 1], [0, 0, 0, 1, 1, 3 / 16]][side]];
    }
    default: return [];
  }
}

class MeshBuilder {
  constructor() { this.pos = new GrowBuf(1 << 15); this.uv = new GrowBuf(1 << 14); this.tile = new GrowBuf(1 << 13); this.light = new GrowBuf(1 << 14); this.tint = new GrowBuf(1 << 15); this.index = new GrowBuf(1 << 14, Uint32Array); this.vcount = 0; }
  reset() { this.pos.reset(); this.uv.reset(); this.tile.reset(); this.light.reset(); this.tint.reset(); this.index.reset(); this.vcount = 0; }
  vertex(x, y, z, u, v, tile, ls, lb, r, g, b) {
    this.pos.push(x); this.pos.push(y); this.pos.push(z); this.uv.push(u); this.uv.push(v); this.tile.push(tile);
    this.light.push(ls); this.light.push(lb); this.tint.push(r); this.tint.push(g); this.tint.push(b);
    return this.vcount++;
  }
  quad(a, b, c, d, flip) {
    const ix = this.index;
    if (flip) { ix.push(b); ix.push(c); ix.push(d); ix.push(b); ix.push(d); ix.push(a); }
    else { ix.push(a); ix.push(b); ix.push(c); ix.push(a); ix.push(c); ix.push(d); }
  }
  toGeometry() {
    if (this.vcount === 0) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos.slice(), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(this.uv.slice(), 2));
    g.setAttribute('tile', new THREE.BufferAttribute(this.tile.slice(), 1));
    g.setAttribute('light', new THREE.BufferAttribute(this.light.slice(), 2));
    g.setAttribute('tint', new THREE.BufferAttribute(this.tint.slice(), 3));
    g.setIndex(new THREE.BufferAttribute(this.index.slice(), 1));
    g.computeBoundingSphere();
    return g;
  }
}

const Mesher = {
  pb: new Uint8Array(PX * PY * PZ), pm: new Uint8Array(PX * PY * PZ), ps: new Uint8Array(PX * PY * PZ), pl: new Uint8Array(PX * PY * PZ),
  opaqueById: null,
  mT: new Int32Array(16 * CHUNK_H), mK1: new Int32Array(16 * CHUNK_H), mK2: new Int32Array(16 * CHUNK_H), mK3: new Int32Array(16 * CHUNK_H),
  ob: new MeshBuilder(), wb: new MeshBuilder(),
  material: null, waterMaterial: null,
  cl: [[0, 0, 3], [0, 0, 3], [0, 0, 3], [0, 0, 3]],

  init() {
    this.opaqueById = new Uint8Array(256);
    for (const b of Blocks.byId) this.opaqueById[b.id] = b.opaque ? 1 : 0;
    const mk = (transparent, alphaTest) => new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
        uAtlas: { value: null }, uTiles: { value: 1 }, uSkyBright: { value: 1 }, uAlphaTest: { value: alphaTest }, uNightTint: { value: new THREE.Vector3(0.62, 0.7, 1.0) }
      }]),
      vertexShader: CHUNK_VERT, fragmentShader: CHUNK_FRAG, fog: true, transparent, depthWrite: true, side: THREE.FrontSide
    });
    this.material = mk(false, 0.5);
    this.waterMaterial = mk(true, 0.05);
    this.updateAtlas();
    Events.on('atlasRebuilt', () => this.updateAtlas());
  },
  updateAtlas() {
    for (const m of [this.material, this.waterMaterial]) { m.uniforms.uAtlas.value = Atlas.texture; m.uniforms.uTiles.value = Atlas.tilesPerRow; }
  },
  setSkyBrightness(v) { this.material.uniforms.uSkyBright.value = v; this.waterMaterial.uniforms.uSkyBright.value = v; },

  // Copy the chunk plus a 1-block border of its neighbours into padded arrays.
  fillPadded(c) {
    const pb = this.pb, pm = this.pm, ps = this.ps, pl = this.pl, ox = c.cx * 16, oz = c.cz * 16;
    for (let dx = -1; dx <= 16; dx++) for (let dz = -1; dz <= 16; dz++) {
      const wx = ox + dx, wz = oz + dz;
      const ch = (dx >= 0 && dx < 16 && dz >= 0 && dz < 16) ? c : world.chunkAt(wx, wz);
      const p0 = pidx(dx, -1, dz);
      pb[p0] = B.bedrock; pm[p0] = 0; ps[p0] = 0; pl[p0] = 0;
      const top = pidx(dx, CHUNK_H, dz); pb[top] = 0; pm[top] = 0; ps[top] = 15; pl[top] = 0;
      if (!ch || ch.state < CH_GENERATED) {
        // Ausserhalb der Insel: offenes Meer, damit am Rand keine Waende entstehen
        for (let y = 0; y < CHUNK_H; y++) { const p = p0 + (y + 1) * PZ; pb[p] = y <= SEA_FLOOR ? B.sand : y <= SEA_LEVEL ? B.water : 0; pm[p] = 0; ps[p] = y > SEA_LEVEL ? 15 : Math.max(1, 15 - 2 * (SEA_LEVEL + 1 - y)); pl[p] = 0; }
        continue;
      }
      const lx = wx & 15, lz = wz & 15, base = (lx << 11) | (lz << 7);
      const bl = ch.blocks, me = ch.meta, sk = ch.sky, bk = ch.blk;
      for (let y = 0; y < CHUNK_H; y++) { const p = p0 + (y + 1) * PZ, i = base | y; pb[p] = bl[i]; pm[p] = me[i]; ps[p] = sk[i]; pl[p] = bk[i]; }
    }
  },

  faceVisible(def, ndef) {
    if (ndef.id === AIR) return true;
    if (ndef.opaque) return false;
    if (ndef.transparent && ndef.cullSame && ndef.id === def.id) return false;
    return true;
  },
  tintFor(def, face, biome) {
    const t = def.tint; if (!t) return WHITE_RGB;
    const key = typeof t === 'string' ? t : (face === FACE_PY ? t.top : face === FACE_NY ? t.bottom : t.side);
    switch (key) {
      case 'grass': return biome.grassRGB; case 'foliage': return biome.foliageRGB; case 'water': return biome.waterRGB;
      case 'birch': return BIRCH_RGB; case 'spruce': return SPRUCE_RGB; default: return WHITE_RGB;
    }
  },

  // Emit one axis-aligned face of the box [x0..x1]x[y0..y1]x[z0..z1] (local chunk coords).
  // cl: 4 corner lights [sky, blk, ao] indexed (isMaxI?1:0)+(isMaxJ?2:0) on the face's (i,j) axes.
  emitFace(b, face, x0, y0, z0, x1, y1, z1, tile, cl, tint, shade, uvo, bothSides) {
    let V;
    switch (face) {
      case FACE_PX: V = [x1, y0, z1, x1, y0, z0, x1, y1, z0, x1, y1, z1]; break;
      case FACE_NX: V = [x0, y0, z0, x0, y0, z1, x0, y1, z1, x0, y1, z0]; break;
      case FACE_PY: V = [x0, y1, z1, x1, y1, z1, x1, y1, z0, x0, y1, z0]; break;
      case FACE_NY: V = [x1, y0, z1, x0, y0, z1, x0, y0, z0, x1, y0, z0]; break;
      case FACE_PZ: V = [x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1]; break;
      default:      V = [x1, y0, z0, x0, y0, z0, x0, y1, z0, x1, y1, z0];
    }
    const bx = floor(x0 + 1e-4), by = floor(y0 + 1e-4), bz = floor(z0 + 1e-4);
    const axis = face >> 1;
    const r = tint[0] * shade, g = tint[1] * shade, bb = tint[2] * shade;
    const ids = [0, 0, 0, 0];
    let sumA = 0, sumB = 0;
    for (let k = 0; k < 4; k++) {
      const vx = V[k * 3], vy = V[k * 3 + 1], vz = V[k * 3 + 2];
      let u, v;
      switch (face) {
        case FACE_PX: u = (bz + 1) - vz; v = (by + 1) - vy; break;
        case FACE_NX: u = vz - bz; v = (by + 1) - vy; break;
        case FACE_PY: u = vx - bx; v = vz - bz; break;
        case FACE_NY: u = (bx + 1) - vx; v = vz - bz; break;
        case FACE_PZ: u = vx - bx; v = (by + 1) - vy; break;
        default: u = (bx + 1) - vx; v = (by + 1) - vy;
      }
      if (uvo) { u = uvo[0] + (u - floor(u + 1e-4)) * (uvo[2] - uvo[0]); v = uvo[1] + (v - floor(v + 1e-4)) * (uvo[3] - uvo[1]); }
      const iCoord = axis === 0 ? vz : vx, jCoord = axis === 1 ? vz : vy;
      const ci = (iCoord > (axis === 0 ? z0 : x0) + 1e-4 ? 1 : 0) + (jCoord > (axis === 1 ? z0 : y0) + 1e-4 ? 2 : 0);
      const L = cl[ci], ao = AO_CURVE[L[2]];
      const tot = (L[0] + L[1]) * ao;
      if (k === 0 || k === 2) sumA += tot; else sumB += tot;
      ids[k] = b.vertex(vx, vy, vz, u, v, tile, L[0] / 15 * ao, L[1] / 15 * ao, r, g, bb);
    }
    b.quad(ids[0], ids[1], ids[2], ids[3], sumA < sumB);
    if (bothSides) b.quad(ids[3], ids[2], ids[1], ids[0], sumA < sumB);
  },

  // Greedy meshing of all full-cube blocks in the chunk
  greedy(c) {
    const pb = this.pb, pm = this.pm, ps = this.ps, pl = this.pl, op = this.opaqueById, byId = Blocks.byId;
    const mT = this.mT, mK1 = this.mK1, mK2 = this.mK2, mK3 = this.mK3, cl = this.cl, ob = this.ob;
    const DIMS = [16, CHUNK_H, 16];
    const p = [0, 0, 0], q = [0, 0, 0];
    for (let axis = 0; axis < 3; axis++) {
      const iAxis = axis === 0 ? 2 : 0, jAxis = axis === 1 ? 2 : 1;
      const ni = DIMS[iAxis], nj = DIMS[jAxis], n = DIMS[axis];
      const iu = [0, 0, 0], ju = [0, 0, 0]; iu[iAxis] = 1; ju[jAxis] = 1;
      for (let side = 0; side < 2; side++) {
        const face = axis * 2 + side, dn = side === 0 ? 1 : -1, shade = FACE_SHADE[face];
        for (let s = 0; s < n; s++) {
          let any = false;
          for (let j = 0; j < nj; j++) for (let i = 0; i < ni; i++) {
            const m = j * ni + i;
            p[axis] = s; p[iAxis] = i; p[jAxis] = j;
            const pi = pidx(p[0], p[1], p[2]);
            const id = pb[pi];
            if (id === AIR) { mT[m] = 0; continue; }
            const def = byId[id];
            if (def.model !== 'cube') { mT[m] = 0; continue; }
            q[0] = p[0]; q[1] = p[1]; q[2] = p[2]; q[axis] += dn;
            const qi = pidx(q[0], q[1], q[2]);
            if (!this.faceVisible(def, byId[pb[qi]])) { mT[m] = 0; continue; }
            const tiles = Blocks.tilesFor(def, pm[pi]);
            const bio = BIOMES[c.biomes[((p[0]) << 4) | p[2]] || 0];
            const tint = this.tintFor(def, face, bio);
            let k1 = 0, k2 = 0;
            for (let cidx = 0; cidx < 4; cidx++) {
              const si = (cidx & 1) ? 1 : -1, sj = (cidx & 2) ? 1 : -1;
              const s1 = pidx(q[0] + si * iu[0], q[1] + si * iu[1], q[2] + si * iu[2]);
              const s2 = pidx(q[0] + sj * ju[0], q[1] + sj * ju[1], q[2] + sj * ju[2]);
              const cc = pidx(q[0] + si * iu[0] + sj * ju[0], q[1] + si * iu[1] + sj * ju[1], q[2] + si * iu[2] + sj * ju[2]);
              const o1 = op[pb[s1]], o2 = op[pb[s2]], oc = op[pb[cc]];
              const ao = (o1 && o2) ? 0 : 3 - (o1 + o2 + oc);
              let ssum = ps[qi], bsum = pl[qi], cnt = 1;
              if (!o1) { ssum += ps[s1]; bsum += pl[s1]; cnt++; }
              if (!o2) { ssum += ps[s2]; bsum += pl[s2]; cnt++; }
              if (!oc && !(o1 && o2)) { ssum += ps[cc]; bsum += pl[cc]; cnt++; }
              const sa = Math.round(ssum / cnt), ba = Math.round(bsum / cnt);
              k1 |= (sa << (cidx * 4)) | (ao << (16 + cidx * 2));
              k2 |= ba << (cidx * 4);
            }
            mT[m] = tiles[face] + 1; mK1[m] = k1; mK2[m] = k2 | (tint === WHITE_RGB ? 0 : 1 << 16);
            mK3[m] = (Math.round(tint[0] * 255) << 16) | (Math.round(tint[1] * 255) << 8) | Math.round(tint[2] * 255);
            any = true;
          }
          if (!any) continue;
          for (let j = 0; j < nj; j++) for (let i = 0; i < ni;) {
            const m = j * ni + i;
            if (!mT[m]) { i++; continue; }
            const t = mT[m], k1 = mK1[m], k2 = mK2[m], k3 = mK3[m];
            let w = 1; while (i + w < ni && mT[m + w] === t && mK1[m + w] === k1 && mK2[m + w] === k2 && mK3[m + w] === k3) w++;
            let h = 1;
            outer: while (j + h < nj) {
              for (let k = 0; k < w; k++) { const mm = (j + h) * ni + i + k; if (mT[mm] !== t || mK1[mm] !== k1 || mK2[mm] !== k2 || mK3[mm] !== k3) break outer; }
              h++;
            }
            for (let cidx = 0; cidx < 4; cidx++) { cl[cidx][0] = (k1 >> (cidx * 4)) & 15; cl[cidx][1] = (k2 >> (cidx * 4)) & 15; cl[cidx][2] = (k1 >> (16 + cidx * 2)) & 3; }
            const tint = [((k3 >> 16) & 255) / 255, ((k3 >> 8) & 255) / 255, (k3 & 255) / 255];
            const lo = [0, 0, 0], hi = [0, 0, 0];
            lo[axis] = hi[axis] = s + (side === 0 ? 1 : 0);
            lo[iAxis] = i; hi[iAxis] = i + w; lo[jAxis] = j; hi[jAxis] = j + h;
            this.emitFace(ob, face, lo[0], lo[1], lo[2], hi[0], hi[1], hi[2], t - 1, cl, tint, shade, null, false);
            for (let hh = 0; hh < h; hh++) for (let k = 0; k < w; k++) mT[(j + hh) * ni + i + k] = 0;
            i += w;
          }
        }
      }
    }
  },

  // ---- Non-cube models ----
  lightAt(x, y, z) { const i = pidx(x, y, z); const c = this.cl; for (let k = 0; k < 4; k++) { c[k][0] = this.ps[i]; c[k][1] = this.pl[i]; c[k][2] = 3; } return c; },
  emitBox(b, x, y, z, box, tiles, cl, tint, cullFlush, uvTop) {
    const x0 = x + box[0] / 16, y0 = y + box[1] / 16, z0 = z + box[2] / 16, x1 = x + box[3] / 16, y1 = y + box[4] / 16, z1 = z + box[5] / 16;
    for (let f = 0; f < 6; f++) {
      if (cullFlush) {
        const flush = (f === 0 && box[3] === 16) || (f === 1 && box[0] === 0) || (f === 2 && box[4] === 16) || (f === 3 && box[1] === 0) || (f === 4 && box[5] === 16) || (f === 5 && box[2] === 0);
        if (flush && this.opaqueById[this.pb[pidx(x + DIRS[f][0], y + DIRS[f][1], z + DIRS[f][2])]]) continue;
      }
      this.emitFace(b, f, x0, y0, z0, x1, y1, z1, tiles[f], cl, tint, FACE_SHADE[f], f === FACE_PY ? uvTop : null, false);
    }
  },
  emitCross(b, x, y, z, tile, cl, tint) {
    const a = 0.06, c = 0.94;
    // two diagonal quads, both windings so they are visible from all sides
    const q = (ax, az, bx, bz) => {
      const v0 = b.vertex(x + ax, y, z + az, 0, 1, tile, cl[0][0] / 15, cl[0][1] / 15, tint[0], tint[1], tint[2]);
      const v1 = b.vertex(x + bx, y, z + bz, 1, 1, tile, cl[0][0] / 15, cl[0][1] / 15, tint[0], tint[1], tint[2]);
      const v2 = b.vertex(x + bx, y + 1, z + bz, 1, 0, tile, cl[0][0] / 15, cl[0][1] / 15, tint[0], tint[1], tint[2]);
      const v3 = b.vertex(x + ax, y + 1, z + az, 0, 0, tile, cl[0][0] / 15, cl[0][1] / 15, tint[0], tint[1], tint[2]);
      b.quad(v0, v1, v2, v3, false); b.quad(v3, v2, v1, v0, false);
    };
    q(a, a, c, c); q(a, c, c, a);
  },
  emitLiquid(b, x, y, z, def, meta, bio) {
    const pb = this.pb, id = def.id;
    const same = (dx, dy, dz) => pb[pidx(x + dx, y + dy, z + dz)] === id;
    const above = same(0, 1, 0);
    let h = 1;
    if (!above) h = meta === 0 ? 0.875 : (meta >= 8 ? 0.875 : (8 - meta) / 9);
    const cl = this.lightAt(x, y, z), tile = def.tiles[0];
    const tint = def.tint === 'water' ? bio.waterRGB : WHITE_RGB;
    if (!above) this.emitFace(b, FACE_PY, x, y, z, x + 1, y + h, z + 1, tile, cl, tint, 1.0, null, true);
    if (!same(0, -1, 0) && !this.opaqueById[pb[pidx(x, y - 1, z)]]) this.emitFace(b, FACE_NY, x, y, z, x + 1, y + h, z + 1, tile, cl, tint, 0.5, null, false);
    for (let f = 0; f < 6; f++) {
      if (f === FACE_PY || f === FACE_NY) continue;
      const d = DIRS[f];
      if (same(d[0], 0, d[2])) continue;
      const nid = pb[pidx(x + d[0], y, z + d[2])];
      if (this.opaqueById[nid]) continue;
      this.emitFace(b, f, x, y, z, x + 1, y + h, z + 1, tile, cl, tint, FACE_SHADE[f], null, false);
    }
  },
  emitModel(b, x, y, z, def, meta, bio) {
    const cl = this.lightAt(x, y, z);
    switch (def.model) {
      case 'cross': this.emitCross(b, x, y, z, def.tiles[0], cl, this.tintFor(def, FACE_PZ, bio)); break;
      case 'crop': {
        const tile = Atlas.index('wheat_stage' + Math.min(7, meta));
        const tnt = WHITE_RGB, L = cl[0];
        const quad = (x0, z0, x1, z1) => {
          const v0 = b.vertex(x + x0, y, z + z0, 0, 1, tile, L[0] / 15, L[1] / 15, 1, 1, 1), v1 = b.vertex(x + x1, y, z + z1, 1, 1, tile, L[0] / 15, L[1] / 15, 1, 1, 1);
          const v2 = b.vertex(x + x1, y + 1, z + z1, 1, 0, tile, L[0] / 15, L[1] / 15, 1, 1, 1), v3 = b.vertex(x + x0, y + 1, z + z0, 0, 0, tile, L[0] / 15, L[1] / 15, 1, 1, 1);
          b.quad(v0, v1, v2, v3, false); b.quad(v3, v2, v1, v0, false);
        };
        quad(0, 0.25, 1, 0.25); quad(0, 0.75, 1, 0.75); quad(0.25, 0, 0.25, 1); quad(0.75, 0, 0.75, 1); void tnt;
        break;
      }
      case 'box': case 'layer': this.emitBox(b, x, y, z, def.box, Blocks.tilesFor(def, meta), cl, WHITE_RGB, true, null); break;
      case 'moebel': {
        const r = meta & 3, vf = FACING_FACE[r];
        for (const t of (meta & 4) && def.teile2 ? def.teile2 : def.teile) { const i = Atlas.index(t[6]), l = [i, i, i, i, i, i]; if (t[7]) l[vf] = Atlas.index(t[7]); this.emitBox(b, x, y, z, drehe(t, r), l, cl, WHITE_RGB, false, null); }
        break;
      }
      case 'torch': {
        let box = [7, 0, 7, 9, 10, 9];
        if (meta >= 1 && meta <= 4) { const d = HDIRS[meta - 1]; box = [7 + d[0] * 6, 3, 7 + d[2] * 6, 9 + d[0] * 6, 13, 9 + d[2] * 6]; }
        const t = def.tiles[0];
        this.emitBox(b, x, y, z, box, [t, t, t, t, t, t], cl, WHITE_RGB, false, [7 / 16, 6 / 16, 9 / 16, 8 / 16]);
        break;
      }
      case 'ladder': {
        const d = meta & 3, t = def.tiles[0];
        const box = [[15, 0, 0, 16, 16, 16], [0, 0, 0, 1, 16, 16], [0, 0, 15, 16, 16, 16], [0, 0, 0, 16, 16, 1]][d];
        const face = [FACE_NX, FACE_PX, FACE_NZ, FACE_PZ][d];
        this.emitFace(b, face, x + box[0] / 16, y, z + box[2] / 16, x + box[3] / 16, y + 1, z + box[5] / 16, t, cl, WHITE_RGB, 0.8, null, false);
        break;
      }
      case 'wire': {
        const isRs = (dx, dz) => { const id = this.pb[pidx(x + dx, y, z + dz)]; return id === B.redstone_wire || id === B.redstone_torch || id === B.redstone_torch_off || id === B.lever || id === B.redstone_block || this.pb[pidx(x + dx, y + 1, z + dz)] === B.redstone_wire || this.pb[pidx(x + dx, y - 1, z + dz)] === B.redstone_wire; };
        const ex = isRs(1, 0), wx = isRs(-1, 0), sz = isRs(0, 1), nz = isRs(0, -1);
        const straightX = (ex || wx) && !sz && !nz, straightZ = (sz || nz) && !ex && !wx;
        const p = meta & 15, k = 0.25 + 0.75 * (p / 15);
        const tint = [k, p > 0 ? 0.08 * k : 0.02, 0.02];
        const tile = Atlas.index(straightX || straightZ ? 'redstone_dust_line0' : 'redstone_dust_dot');
        const uvo = straightX ? [0, 0, 1, 1] : null;
        if (straightX) { // rotate 90°: swap uv axes by drawing with an override that transposes
          const L = cl[0];
          const v0 = b.vertex(x, y + 1 / 16, z + 1, 1, 1, tile, L[0] / 15, L[1] / 15, tint[0], tint[1], tint[2]), v1 = b.vertex(x + 1, y + 1 / 16, z + 1, 1, 0, tile, L[0] / 15, L[1] / 15, tint[0], tint[1], tint[2]);
          const v2 = b.vertex(x + 1, y + 1 / 16, z, 0, 0, tile, L[0] / 15, L[1] / 15, tint[0], tint[1], tint[2]), v3 = b.vertex(x, y + 1 / 16, z, 0, 1, tile, L[0] / 15, L[1] / 15, tint[0], tint[1], tint[2]);
          b.quad(v0, v1, v2, v3, false);
        } else this.emitFace(b, FACE_PY, x, y, z, x + 1, y + 1 / 16, z + 1, tile, cl, tint, 1.0, uvo, false);
        break;
      }
      case 'lever': {
        const cob = Atlas.index('cobblestone'), t = def.tiles[0];
        this.emitBox(b, x, y, z, [5, 0, 5, 11, 3, 11], [cob, cob, cob, cob, cob, cob], cl, WHITE_RGB, false, null);
        const on = meta & 1, off = on ? 3 : -3;
        this.emitBox(b, x, y, z, [7 + off, 3, 7, 9 + off, 11, 9], [t, t, t, t, t, t], cl, WHITE_RGB, false, [7 / 16, 1 / 16, 9 / 16, 3 / 16]);
        break;
      }
      case 'door': {
        const boxes = blockBoxes(def, meta)[0];
        const t = Atlas.index((meta & 1) ? 'oak_door_top' : 'oak_door_bottom');
        this.emitBox(b, x, y, z, boxes.map(v => v * 16), [t, t, t, t, t, t], cl, WHITE_RGB, false, null);
        break;
      }
    }
  },

  // Build (or rebuild) the meshes of a chunk. Returns true if anything was built.
  buildChunk(c) {
    this.fillPadded(c);
    this.ob.reset(); this.wb.reset();
    this.greedy(c);
    const pb = this.pb, pm = this.pm, byId = Blocks.byId;
    for (let x = 0; x < 16; x++) for (let z = 0; z < 16; z++) {
      const bio = BIOMES[c.biomes[(x << 4) | z] || 0];
      const top = c.height[x * 16 + z];
      for (let y = 0; y < top; y++) {
        const id = pb[pidx(x, y, z)];
        if (id === AIR) continue;
        const def = byId[id];
        if (def.model === 'cube' || def.model === 'none') continue;
        if (def.model === 'liquid') this.emitLiquid(id === B.water ? this.wb : this.ob, x, y, z, def, pm[pidx(x, y, z)], bio);
        else this.emitModel(this.ob, x, y, z, def, pm[pidx(x, y, z)], bio);
      }
    }
    ChunkManager.disposeMesh(c);
    const g = this.ob.toGeometry(), wg = this.wb.toGeometry();
    if (g) { c.mesh = new THREE.Mesh(g, this.material); c.mesh.position.set(c.cx * 16, 0, c.cz * 16); c.mesh.matrixAutoUpdate = false; c.mesh.updateMatrix(); ChunkManager.scene.add(c.mesh); }
    if (wg) { c.waterMesh = new THREE.Mesh(wg, this.waterMaterial); c.waterMesh.position.set(c.cx * 16, 0, c.cz * 16); c.waterMesh.matrixAutoUpdate = false; c.waterMesh.updateMatrix(); c.waterMesh.renderOrder = 1; ChunkManager.scene.add(c.waterMesh); }
    c.meshed = true; c.dirty = false;
    return true;
  }
};
/* ===== 10. Abschnitte: Aufbau in kleinen Portionen, damit nichts ruckelt ===== */
const ChunkManager = {
  scene: null, liste: [], fertig: 0,
  init(scene) { this.scene = scene; },
  disposeMesh(c) {
    if (c.mesh) { this.scene.remove(c.mesh); c.mesh.geometry.dispose(); c.mesh = null; }
    if (c.waterMesh) { this.scene.remove(c.waterMesh); c.waterMesh.geometry.dispose(); c.waterMesh = null; }
    c.meshed = false;
  },
  markDirty(x, y, z) {
    const cx = x >> 4, cz = z >> 4, lx = x & 15, lz = z & 15;
    const dxs = lx === 0 ? -1 : lx === 15 ? 1 : 0, dzs = lz === 0 ? -1 : lz === 15 ? 1 : 0;
    for (const [a, b] of [[0, 0], [dxs, 0], [0, dzs], [dxs, dzs]]) { const n = world.getChunk(cx + a, cz + b); if (n) n.dirty = true; }
  },
  // Erst alle beleuchten, dann alle bauen. Gibt true zurueck, sobald alles steht.
  laden(ms) {
    const t0 = performance.now(), alle = Array.from(world.chunks.values()), n = alle.length;
    let k = 0;
    for (const c of alle) { if (c.state < CH_LIT) { if (performance.now() - t0 > ms) { this.fertig = k / (2 * n); return false; } Lighting.initChunk(c); } k++; }
    for (const c of alle) { if (!c.meshed) { if (performance.now() - t0 > ms) { this.fertig = k / (2 * n); return false; } Mesher.buildChunk(c); } k++; }
    this.fertig = 1; return true;
  },
  // Nach grossen Aenderungen: Licht der ganzen Insel neu rechnen
  neuLicht() { for (const c of world.chunks.values()) c.state = CH_GENERATED; for (const c of world.chunks.values()) Lighting.initChunk(c); },
  // Geaenderte Abschnitte neu bauen, der naechste zuerst
  update(px, pz, ms) {
    const t0 = performance.now(), w = [];
    for (const c of world.chunks.values()) if (c.dirty) w.push(c);
    if (!w.length) return;
    const d = (c) => (c.cx * 16 + 8 - px) ** 2 + (c.cz * 16 + 8 - pz) ** 2;
    w.sort((a, b) => d(a) - d(b));
    for (const c of w) { Mesher.buildChunk(c); if (performance.now() - t0 > ms) break; }
  }
};

/* ===== 11. Physik ===== */
const Physics = {
  GRAVITY: 32, TERMINAL: 78, JUMP_VEL: 8.4,
  _boxes: [],
  // Collect solid block boxes overlapping the query AABB (world coordinates)
  collectBoxes(minx, miny, minz, maxx, maxy, maxz) {
    const out = this._boxes; out.length = 0;
    const x0 = floor(minx), x1 = floor(maxx), y0 = Math.max(0, floor(miny)), y1 = Math.min(CHUNK_H - 1, floor(maxy)), z0 = floor(minz), z1 = floor(maxz);
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
      const c = world.chunkAt(x, z);
      const loaded = c && c.state >= CH_GENERATED;
      for (let y = y0; y <= y1; y++) {
        if (!loaded) { out.push(x, y, z, x + 1, y + 1, z + 1); continue; } // unloaded terrain is solid
        const id = c.blocks[bidx(x & 15, y, z & 15)];
        if (id === AIR) continue;
        const def = Blocks.byId[id];
        if (!def.solid) continue;
        const bx = blockBoxes(def, c.meta[bidx(x & 15, y, z & 15)]);
        if (bx === null) out.push(x, y, z, x + 1, y + 1, z + 1);
        else for (const b of bx) out.push(x + b[0], y + b[1], z + b[2], x + b[3], y + b[4], z + b[5]);
      }
    }
    if (miny < 0) out.push(x0 - 1, -2, z0 - 1, x1 + 2, 0, z1 + 2); // void floor
    return out;
  },
  // Sweep the entity box along one axis against the collected boxes. Returns the allowed delta.
  sweep(e, axis, d, boxes) {
    if (d === 0) return 0;
    const EPS = 1e-4;
    let minx = e.x - e.w, maxx = e.x + e.w, miny = e.y, maxy = e.y + e.h, minz = e.z - e.w, maxz = e.z + e.w;
    for (let i = 0; i < boxes.length; i += 6) {
      const bx0 = boxes[i], by0 = boxes[i + 1], bz0 = boxes[i + 2], bx1 = boxes[i + 3], by1 = boxes[i + 4], bz1 = boxes[i + 5];
      if (axis !== 0 && (bx1 <= minx + EPS || bx0 >= maxx - EPS)) continue;
      if (axis !== 1 && (by1 <= miny + EPS || by0 >= maxy - EPS)) continue;
      if (axis !== 2 && (bz1 <= minz + EPS || bz0 >= maxz - EPS)) continue;
      const emin = axis === 0 ? minx : axis === 1 ? miny : minz, emax = axis === 0 ? maxx : axis === 1 ? maxy : maxz;
      const bmin = axis === 0 ? bx0 : axis === 1 ? by0 : bz0, bmax = axis === 0 ? bx1 : axis === 1 ? by1 : bz1;
      if (d > 0 && bmin >= emax - EPS) d = Math.min(d, bmin - emax - EPS);
      else if (d < 0 && bmax <= emin + EPS) d = Math.max(d, bmax - emin + EPS);
    }
    return d;
  },
  // Move an entity by (dx,dy,dz) resolving collisions. Sets e.onGround, e.hitX, e.hitZ.
  move(e, dx, dy, dz) {
    const pad = 1.0;
    const boxes = this.collectBoxes(e.x - e.w - Math.abs(dx) - pad, e.y - Math.abs(dy) - pad, e.z - e.w - Math.abs(dz) - pad, e.x + e.w + Math.abs(dx) + pad, e.y + e.h + Math.abs(dy) + pad, e.z + e.w + Math.abs(dz) + pad);
    const wasOnGround = e.onGround;
    const sx = e.x, sy = e.y, sz = e.z;
    const ady = this.sweep(e, 1, dy, boxes); e.y += ady;
    if (ady !== dy) { if (dy < 0) e.onGround = true; e.vy = 0; } else e.onGround = false;
    if (dy < 0 && ady === dy) e.onGround = false;
    let adx = this.sweep(e, 0, dx, boxes); e.x += adx;
    let adz = this.sweep(e, 2, dz, boxes); e.z += adz;
    e.hitX = adx !== dx; e.hitZ = adz !== dz;
    // Step up: retry the horizontal move from up to stepHeight higher
    if ((e.hitX || e.hitZ) && (wasOnGround || e.onGround) && e.stepHeight > 0 && !e.noStep) {
      const px = e.x, py = e.y, pz = e.z;
      e.x = sx; e.y = sy + ady; e.z = sz;
      const up = this.sweep(e, 1, e.stepHeight, boxes); e.y += up;
      const tdx = this.sweep(e, 0, dx, boxes); e.x += tdx;
      const tdz = this.sweep(e, 2, dz, boxes); e.z += tdz;
      const down = this.sweep(e, 1, -up, boxes); e.y += down;
      const gained = tdx * tdx + tdz * tdz, before = adx * adx + adz * adz;
      if (gained > before + 1e-6 && down !== -up) { e.onGround = true; e.hitX = tdx !== dx; e.hitZ = tdz !== dz; }
      else { e.x = px; e.y = py; e.z = pz; }
    }
    // Sneaking: do not walk off edges
    if (e.sneaking && wasOnGround && !e.onGround) {
      const test = this.collectBoxes(e.x - e.w, e.y - 0.6, e.z - e.w, e.x + e.w, e.y, e.z + e.w);
      let ground = false;
      for (let i = 0; i < test.length; i += 6) if (test[i + 4] >= e.y - 0.6 && test[i] < e.x + e.w && test[i + 3] > e.x - e.w && test[i + 2] < e.z + e.w && test[i + 5] > e.z - e.w) { ground = true; break; }
      if (!ground) { e.x = sx; e.z = sz; e.onGround = true; }
    }
  },
  // Is the entity AABB intersecting any solid block?
  intersects(e) { const b = this.collectBoxes(e.x - e.w, e.y, e.z - e.w, e.x + e.w, e.y + e.h, e.z + e.w); for (let i = 0; i < b.length; i += 6) if (b[i] < e.x + e.w && b[i + 3] > e.x - e.w && b[i + 1] < e.y + e.h && b[i + 4] > e.y && b[i + 2] < e.z + e.w && b[i + 5] > e.z - e.w) return true; return false; },
  // Does a block-sized box at (x,y,z) intersect the entity?
  blockIntersects(e, x, y, z) { return x < e.x + e.w && x + 1 > e.x - e.w && y < e.y + e.h && y + 1 > e.y && z < e.z + e.w && z + 1 > e.z - e.w; }
};

/* ===== 12. Zielstrahl ===== */
function rayBox(ox, oy, oz, dx, dy, dz, x0, y0, z0, x1, y1, z1) {
  let tmin = -Infinity, tmax = Infinity, face = -1;
  const axes = [[ox, dx, x0, x1, FACE_NX, FACE_PX], [oy, dy, y0, y1, FACE_NY, FACE_PY], [oz, dz, z0, z1, FACE_NZ, FACE_PZ]];
  for (const [o, d, lo, hi, fneg, fpos] of axes) {
    if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) return null; continue; }
    let t1 = (lo - o) / d, t2 = (hi - o) / d, f = fneg;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; f = fpos; }
    if (t1 > tmin) { tmin = t1; face = f; }
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }
  if (tmax < 0) return null;
  return [Math.max(tmin, 0), face];
}

const Ray = {
  // Voxel DDA raycast. Returns {x,y,z,face,px,py,pz,dist} or null.
  raycast(ox, oy, oz, dx, dy, dz, maxDist, hitLiquid = false) {
    let x = floor(ox), y = floor(oy), z = floor(oz);
    const stepX = Math.sign(dx), stepY = Math.sign(dy), stepZ = Math.sign(dz);
    const tdx = Math.abs(1 / (dx || 1e-9)), tdy = Math.abs(1 / (dy || 1e-9)), tdz = Math.abs(1 / (dz || 1e-9));
    let tmx = (stepX > 0 ? (x + 1 - ox) : (ox - x)) * tdx, tmy = (stepY > 0 ? (y + 1 - oy) : (oy - y)) * tdy, tmz = (stepZ > 0 ? (z + 1 - oz) : (oz - z)) * tdz;
    let face = -1, dist = 0;
    for (let i = 0; i < 200; i++) {
      const id = world.getBlock(x, y, z);
      if (id !== AIR) {
        const def = Blocks.byId[id];
        if (def.liquid ? hitLiquid : true) {
          // Non-cube blocks: test against their boxes (or a thin slab for plants)
          let hit = true;
          const boxes = blockBoxes(def, world.getMeta(x, y, z));
          if (boxes && boxes.length) {
            hit = false;
            for (const b of boxes) { const r = rayBox(ox, oy, oz, dx, dy, dz, x + b[0], y + b[1], z + b[2], x + b[3], y + b[4], z + b[5]); if (r) { hit = true; dist = r[0]; face = r[1]; break; } }
          } else if (boxes && boxes.length === 0) {
            const r = rayBox(ox, oy, oz, dx, dy, dz, x + 0.1, y, z + 0.1, x + 0.9, y + (def.model === 'wire' ? 0.15 : 1), z + 0.9);
            if (r) { dist = r[0]; face = r[1]; } else hit = false;
          }
          if (hit && dist <= maxDist) return { x, y, z, face: face < 0 ? FACE_PY : face, dist, px: ox + dx * dist, py: oy + dy * dist, pz: oz + dz * dist };
        }
      }
      if (tmx < tmy && tmx < tmz) { x += stepX; dist = tmx; tmx += tdx; face = stepX > 0 ? FACE_NX : FACE_PX; }
      else if (tmy < tmz) { y += stepY; dist = tmy; tmy += tdy; face = stepY > 0 ? FACE_NY : FACE_PY; }
      else { z += stepZ; dist = tmz; tmz += tdz; face = stepZ > 0 ? FACE_NZ : FACE_PZ; }
      if (dist > maxDist || y < 0 || y >= CHUNK_H) return null;
    }
    return null;
  }
};

/* ===== 14. Partikel ===== */
const Particles = {
  MAX: 900, n: 0, pos: null, vel: null, life: null, col: null, points: null,
  init(scene) {
    this.pos = new Float32Array(this.MAX * 3); this.vel = new Float32Array(this.MAX * 3); this.life = new Float32Array(this.MAX); this.col = new Float32Array(this.MAX * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    g.setDrawRange(0, 0);
    this.points = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.14, vertexColors: true, sizeAttenuation: true }));
    this.points.frustumCulled = false; scene.add(this.points);
  },
  spawn(x, y, z, vx, vy, vz, life, r, g, b) {
    if (this.n >= this.MAX) return;
    const i = this.n++;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z; this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz; this.life[i] = life;
    this.col[i * 3] = r; this.col[i * 3 + 1] = g; this.col[i * 3 + 2] = b;
  },
  blockBreak(x, y, z, def, count) {
    const tiles = Blocks.tilesFor(def, 0), t = tiles[FACE_PZ] * 3, tint = Mesher.tintFor(def, FACE_PZ, BIOMES[world.getBiome(x, z)]);
    const r = Atlas.avgColor[t] * tint[0], g = Atlas.avgColor[t + 1] * tint[1], b = Atlas.avgColor[t + 2] * tint[2];
    for (let i = 0; i < count; i++) { const k = 0.7 + rng.next() * 0.5; this.spawn(x + rng.next(), y + rng.next(), z + rng.next(), (rng.next() - 0.5) * 3, rng.next() * 3 + 1, (rng.next() - 0.5) * 3, 0.5 + rng.next() * 0.6, r * k, g * k, b * k); }
  },
  burst(x, y, z, count, rgb, speed = 2) { for (let i = 0; i < count; i++) { const k = 0.8 + rng.next() * 0.4; this.spawn(x + (rng.next() - 0.5) * 0.5, y + (rng.next() - 0.5) * 0.5, z + (rng.next() - 0.5) * 0.5, (rng.next() - 0.5) * speed * 2, rng.next() * speed, (rng.next() - 0.5) * speed * 2, 0.4 + rng.next() * 0.6, rgb[0] * k, rgb[1] * k, rgb[2] * k); } },
  splash(x, y, z, count) { for (let i = 0; i < count; i++) this.spawn(x + (rng.next() - 0.5), y, z + (rng.next() - 0.5), (rng.next() - 0.5) * 2, rng.next() * 4 + 1, (rng.next() - 0.5) * 2, 0.6, 0.4, 0.6, 1.0); },
  update(dt) {
    const p = this.pos, v = this.vel;
    for (let i = 0; i < this.n;) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) { // swap-remove
        const l = --this.n;
        for (let k = 0; k < 3; k++) { p[i * 3 + k] = p[l * 3 + k]; v[i * 3 + k] = v[l * 3 + k]; this.col[i * 3 + k] = this.col[l * 3 + k]; }
        this.life[i] = this.life[l]; continue;
      }
      v[i * 3 + 1] -= 18 * dt;
      const nx = p[i * 3] + v[i * 3] * dt, ny = p[i * 3 + 1] + v[i * 3 + 1] * dt, nz = p[i * 3 + 2] + v[i * 3 + 2] * dt;
      if (world.isSolid(floor(nx), floor(ny), floor(nz))) { v[i * 3] *= 0.5; v[i * 3 + 2] *= 0.5; if (v[i * 3 + 1] < 0) v[i * 3 + 1] = 0; }
      else { p[i * 3] = nx; p[i * 3 + 1] = ny; p[i * 3 + 2] = nz; }
      i++;
    }
    this.points.geometry.attributes.position.needsUpdate = true; this.points.geometry.attributes.color.needsUpdate = true;
    this.points.geometry.setDrawRange(0, this.n);
  }
};

/* ===== 16. Fliessendes Wasser ===== */
const TICK_FLUID = 0, TICK_FALL = 1, TICK_REDSTONE = 2, TICK_WACHSEN = 3;
const Fluids = {
  schedule(x, y, z, delay) { Scheduler.add(x, y, z, delay, TICK_FLUID); },
  strength(id, meta) { return meta === 0 || meta >= 8 ? 8 : 8 - meta; },
  delay(id) { return id === B.water ? 5 : 25; },
  tick(x, y, z) {
    const id = world.getBlock(x, y, z);
    if (!isLiquidId(id)) return;
    const meta = world.getMeta(x, y, z), drop = id === B.water ? 1 : 2, delay = this.delay(id);
    let str = this.strength(id, meta);
    // 1. Re-evaluate supply for non-source blocks
    if (meta !== 0) {
      let best = 0; const aboveSame = world.getBlock(x, y + 1, z) === id;
      if (aboveSame) best = 8;
      for (const d of HDIRS) { const nx = x + d[0], nz = z + d[2]; if (world.getBlock(nx, y, nz) === id) best = Math.max(best, this.strength(id, world.getMeta(nx, y, nz)) - drop); }
      if (best <= 0) { world.setBlock(x, y, z, AIR, 0); return; }
      const newMeta = aboveSame ? 8 : 8 - best;
      // Infinite water: two adjacent sources on solid ground make a new source
      if (id === B.water) { let src = 0; for (const d of HDIRS) if (world.getBlock(x + d[0], y, z + d[2]) === id && world.getMeta(x + d[0], y, z + d[2]) === 0) src++; const below = world.getDef(x, y - 1, z); if (src >= 2 && (below.solid || (below.id === id && world.getMeta(x, y - 1, z) === 0))) { world.setMeta(x, y, z, 0); str = 8; } }
      if (newMeta !== world.getMeta(x, y, z) && world.getMeta(x, y, z) !== 0) { world.setMeta(x, y, z, newMeta); str = best; for (const d of HDIRS) if (world.getBlock(x + d[0], y, z + d[2]) === id) this.schedule(x + d[0], y, z + d[2], delay); if (world.getBlock(x, y - 1, z) === id) this.schedule(x, y - 1, z, delay); }
    }
    // 2. Flow down
    const below = world.getBlock(x, y - 1, z), bdef = Blocks.byId[below];
    if (y > 0 && this.canFlowInto(id, below, x, y - 1, z)) {
      if (this.interact(id, x, y - 1, z)) return;
      if (!(below === id && world.getMeta(x, y - 1, z) === 0)) { world.setBlock(x, y - 1, z, id, 8); this.schedule(x, y - 1, z, delay); }
      if (meta >= 8) return; // falling columns only spread once they land
    }
    // 3. Spread sideways
    const next = str - drop;
    if (next < 1) return;
    if (y > 0 && !bdef.solid && !(below === id) && bdef.replaceable) return; // still falling
    for (const d of HDIRS) {
      const nx = x + d[0], nz = z + d[2], nid = world.getBlock(nx, y, nz);
      if (!this.canFlowInto(id, nid, nx, y, nz)) continue;
      if (this.interact(id, nx, y, nz)) continue;
      if (nid === id) { if (this.strength(id, world.getMeta(nx, y, nz)) >= next) continue; }
      else if (nid !== AIR) { const nd = Blocks.byId[nid]; void nd; }
      world.setBlock(nx, y, nz, id, 8 - next);
      this.schedule(nx, y, nz, delay);
    }
  },
  canFlowInto(id, nid, x, y, z) {
    if (nid === AIR) return true;
    const nd = Blocks.byId[nid];
    if (nd.liquid) { if (nid === id) return world.getMeta(x, y, z) !== 0; return true; }
    return nd.replaceable && !nd.liquid;
  },
  // Water/lava interaction at the destination block. Returns true if handled.
  interact(id, x, y, z) {
    const nid = world.getBlock(x, y, z);
    if (nid === B.lava && id === B.water) { world.setBlock(x, y, z, world.getMeta(x, y, z) === 0 ? B.obsidian : B.cobblestone); Particles.burst(x + 0.5, y + 1, z + 0.5, 10, [0.4, 0.4, 0.4]); return true; }
    if (nid === B.water && id === B.lava) { world.setBlock(x, y, z, B.cobblestone); Particles.burst(x + 0.5, y + 1, z + 0.5, 10, [0.4, 0.4, 0.4]); return true; }
    return false;
  }
};

/* ===== 17. Strom (Schalter, Kabel, Lampen) ===== */
const Redstone = {
  RS_IDS: null,
  isComponent(id) { return id === B.redstone_wire || id === B.redstone_torch || id === B.redstone_torch_off || id === B.lever || id === B.redstone_block || id === B.redstone_lamp || id === B.redstone_lamp_on || id === B.oak_door || id === B.tnt; },
  torchAttached(x, y, z, meta) { if (meta >= 1 && meta <= 4) { const d = HDIRS[meta - 1]; return [x + d[0], y, z + d[2]]; } return [x, y - 1, z]; },
  // Is the block at (x,y,z) receiving power?
  isPowered(x, y, z) {
    for (const d of DIRS) {
      const nx = x + d[0], ny = y + d[1], nz = z + d[2], id = world.getBlock(nx, ny, nz), meta = world.getMeta(nx, ny, nz);
      if (id === B.redstone_block) return true;
      if (id === B.lever && (meta & 1)) return true;
      if (id === B.redstone_wire && (meta & 15) > 0 && d[1] <= 0) return true;
      if (id === B.redstone_torch) { const a = this.torchAttached(nx, ny, nz, meta); if (!(a[0] === x && a[1] === y && a[2] === z)) return true; }
    }
    return false;
  },
  sourceLevel(x, y, z) { // strongest source adjacent to a wire node
    let best = 0;
    for (const d of DIRS) {
      const nx = x + d[0], ny = y + d[1], nz = z + d[2], id = world.getBlock(nx, ny, nz), meta = world.getMeta(nx, ny, nz);
      if (id === B.redstone_block || (id === B.lever && (meta & 1)) || id === B.redstone_torch) best = 15;
    }
    return best;
  },
  onChange(x, y, z) {
    // Gather nearby wire network(s)
    const seeds = [];
    const consider = (px, py, pz) => { const id = world.getBlock(px, py, pz); if (id === B.redstone_wire) seeds.push([px, py, pz]); };
    consider(x, y, z);
    for (const d of DIRS) consider(x + d[0], y + d[1], z + d[2]);
    for (const d of HDIRS) { consider(x + d[0], y + 1, z + d[2]); consider(x + d[0], y - 1, z + d[2]); }
    const visited = new Set(), nodes = [];
    const queue = seeds.slice();
    while (queue.length && nodes.length < 600) {
      const [px, py, pz] = queue.pop(); const k = posKey(px, py, pz);
      if (visited.has(k)) continue; visited.add(k);
      if (world.getBlock(px, py, pz) !== B.redstone_wire) continue;
      nodes.push([px, py, pz]);
      for (const d of HDIRS) for (const dy of [0, 1, -1]) queue.push([px + d[0], py + dy, pz + d[2]]);
    }
    // Relax power levels
    const power = new Map();
    for (const n of nodes) power.set(posKey(n[0], n[1], n[2]), this.sourceLevel(n[0], n[1], n[2]));
    let changed = true, iter = 0;
    while (changed && iter++ < 20) {
      changed = false;
      for (const n of nodes) {
        const k = posKey(n[0], n[1], n[2]); let p = power.get(k);
        for (const d of HDIRS) for (const dy of [0, 1, -1]) { const nk = posKey(n[0] + d[0], n[1] + dy, n[2] + d[2]); if (power.has(nk)) p = Math.max(p, power.get(nk) - 1); }
        if (p !== power.get(k)) { power.set(k, p); changed = true; }
      }
    }
    const touched = [];
    for (const n of nodes) {
      const p = power.get(posKey(n[0], n[1], n[2]));
      if (world.getMeta(n[0], n[1], n[2]) !== p) world.setMeta(n[0], n[1], n[2], p);
      touched.push(n);
    }
    // Update consumers around the network and the changed block
    const seen = new Set();
    const consumers = [[x, y, z]];
    for (const d of DIRS) consumers.push([x + d[0], y + d[1], z + d[2]]);
    for (const n of touched) for (const d of DIRS) consumers.push([n[0] + d[0], n[1] + d[1], n[2] + d[2]]);
    for (const [cx, cy, cz] of consumers) { const k = posKey(cx, cy, cz); if (seen.has(k)) continue; seen.add(k); this.updateConsumer(cx, cy, cz); }
  },
  updateConsumer(x, y, z) {
    const id = world.getBlock(x, y, z); if (id === AIR) return;
    if (id === B.redstone_lamp || id === B.redstone_lamp_on) { const p = this.isPowered(x, y, z); if (p !== (id === B.redstone_lamp_on)) world.setBlock(x, y, z, p ? B.redstone_lamp_on : B.redstone_lamp, 0, SET_NO_NOTIFY); }
    else if (id === B.oak_door) { const meta = world.getMeta(x, y, z), lower = (meta & 1) ? y - 1 : y; const p = this.isPowered(x, lower, z) || this.isPowered(x, lower + 1, z); const m = world.getMeta(x, lower, z); if (p && !(m & 2)) { world.setMeta(x, lower, z, m | 2); world.setMeta(x, lower + 1, z, m | 3); } else if (!p && (m & 2) && this.recentlyPowered(x, lower, z)) { world.setMeta(x, lower, z, m & ~2); world.setMeta(x, lower + 1, z, (m & ~2) | 1); } }
    else if (id === B.tnt) { if (this.isPowered(x, y, z)) { world.setBlock(x, y, z, AIR); Rumms.zuenden(x, y, z); } }
    else if (id === B.redstone_torch || id === B.redstone_torch_off) Scheduler.add(x, y, z, 2, TICK_REDSTONE);
  },
  recentlyPowered() { return true; },
  torchTick(x, y, z) {
    const id = world.getBlock(x, y, z); if (id !== B.redstone_torch && id !== B.redstone_torch_off) return;
    const meta = world.getMeta(x, y, z), a = this.torchAttached(x, y, z, meta);
    const shouldBeLit = !this.isPowered(a[0], a[1], a[2]);
    if (shouldBeLit !== (id === B.redstone_torch)) { world.setBlock(x, y, z, shouldBeLit ? B.redstone_torch : B.redstone_torch_off, meta, SET_NO_NOTIFY); this.onChange(x, y, z); }
  }
};
Blocks.byName.redstone_wire.onNeighborChange = (x, y, z) => { if (!world.isSolid(x, y - 1, z)) Interaction.abbauen(x, y, z, true); };
Blocks.byName.lever.onNeighborChange = (x, y, z) => { if (!world.isSolid(x, y - 1, z)) Interaction.abbauen(x, y, z, true); };
/* ===== 18. Wetter ===== */
const Weather = {
  raining: false, amount: 0, timer: 6000, points: null, pos: null, N: 900, snowMode: false,
  init(scene) {
    this.pos = new Float32Array(this.N * 3);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.rainMat = new THREE.PointsMaterial({ color: 0x9db4ff, size: 0.15, transparent: true, opacity: 0.85, sizeAttenuation: true });
    this.snowMat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.2, transparent: true, opacity: 0.9, sizeAttenuation: true });
    this.points = new THREE.Points(g, this.rainMat); this.points.visible = false; this.points.frustumCulled = false; scene.add(this.points);
    for (let i = 0; i < this.N; i++) this.reset(i, true);
  },
  reset(i, anywhere) { this.pos[i * 3] = player.x + (rng.next() - 0.5) * 28; this.pos[i * 3 + 1] = player.y + (anywhere ? rng.next() * 20 - 4 : 14 + rng.next() * 6); this.pos[i * 3 + 2] = player.z + (rng.next() - 0.5) * 28; },
  update(dt) {
    const target = E.wetter === 'sonne' ? 0 : 1; if (target) this.snowMode = E.wetter === 'schnee';
    this.amount += (target - this.amount) * Math.min(1, dt * 0.8);
    this.points.material = this.snowMode ? this.snowMat : this.rainMat;
    this.points.visible = this.amount > 0.05;
    if (!this.points.visible) return;
    const speed = this.snowMode ? 3 : 22, p = this.pos;
    const n = floor(this.N * this.amount);
    for (let i = 0; i < n; i++) {
      p[i * 3 + 1] -= speed * dt * (0.8 + (i % 5) * 0.1);
      if (this.snowMode) p[i * 3] += Math.sin(p[i * 3 + 1] + i) * dt * 0.5;
      const gx = floor(p[i * 3]), gz = floor(p[i * 3 + 2]);
      if (p[i * 3 + 1] < world.getHeight(gx, gz) || p[i * 3 + 1] < player.y - 10 || Math.abs(p[i * 3] - player.x) > 16 || Math.abs(p[i * 3 + 2] - player.z) > 16) {
        if (rng.chance(0.15) && world.getBlock(gx, floor(p[i * 3 + 1]), gz) === B.water) Particles.splash(p[i * 3], p[i * 3 + 1] + 0.9, p[i * 3 + 2], 1);
        this.reset(i, false);
      }
    }
    for (let i = n; i < this.N; i++) p[i * 3 + 1] = -100;
    this.points.geometry.attributes.position.needsUpdate = true;
  }
};
/* ===== 19. Tiere (Modelle und Verhalten aus Voxelcraft, hier alle friedlich) ===== */
const MOB_TYPES = {
  pig: { w: 0.45, h: 0.9, speed: 1.6, name: 'Schwein', reiten: 6.4 }, cow: { w: 0.45, h: 1.4, speed: 1.4, name: 'Kuh', reiten: 5.4 },
  sheep: { w: 0.45, h: 1.3, speed: 1.5, name: 'Schaf', reiten: 5.6 }, chicken: { w: 0.2, h: 0.7, speed: 1.7, name: 'Huhn' }
};
const SHEEP_COLORS = ['white', 'white', 'white', 'white', 'black', 'gray', 'light_gray', 'brown', 'pink'];
const Mobs = {
  MAX: 24, list: [], scene: null, faceTex: new Map(), herzen: [],
  init(scene) {
    this.scene = scene; scene.add(new THREE.HemisphereLight(0xffffff, 0x777777, 0.9)); const dl = new THREE.DirectionalLight(0xffffff, 0.4); dl.position.set(0.4, 1, 0.6); scene.add(dl);
    const p = new Pix('herz', 8), r = C('#ff3b5c'); for (const [y, a, b] of [[1, 1, 3], [1, 5, 7], [2, 0, 8], [3, 0, 8], [4, 1, 7], [5, 2, 6], [6, 3, 5]]) p.rect(a, y, b - a, 1, r); p.set(1, 2, C('#ffd0d8')); const t = new THREE.CanvasTexture(p.toCanvas()); t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; this.herzTex = t;
  },
  clear() { for (const m of this.list) this.weg(m); this.list.length = 0; for (const h of this.herzen) this.scene.remove(h.s); this.herzen.length = 0; },
  weg(m) { this.scene.remove(m.mesh); m.mesh.traverse(o => { if (o.isMesh) { o.geometry.dispose(); for (const mt of [].concat(o.material)) mt.dispose(); } }); },
  faceTexture(type, base) {
    const key = type + base; if (this.faceTex.has(key)) return this.faceTex.get(key);
    const p = new Pix('face' + key, 8).fill(C(base)), eyes = (c1, c2) => { p.set(1, 3, C(c1)); p.set(2, 3, C(c2)); p.set(5, 3, C(c2)); p.set(6, 3, C(c1)); };
    if (type === 'pig') { eyes('#ffffff', '#000000'); p.rect(2, 5, 4, 3, C('#e08a8a')); p.set(3, 6, C('#a05050')); p.set(4, 6, C('#a05050')); }
    else if (type === 'cow') { eyes('#ffffff', '#000000'); p.rect(2, 5, 4, 3, C('#c8b8a8')); p.rect(3, 0, 2, 3, C('#f2ece2')); }
    else if (type === 'sheep') { eyes('#ffffff', '#000000'); p.rect(2, 6, 4, 2, C('#a89888')); }
    else { eyes('#000000', '#000000'); p.rect(3, 4, 2, 2, C('#f0c020')); p.rect(3, 6, 2, 1, C('#d02020')); }
    const tex = new THREE.CanvasTexture(p.toCanvas()); tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false; this.faceTex.set(key, tex); return tex;
  },
  box(parent, w, h, d, x, y, z, color, opts = {}) {
    const m = new THREE.MeshLambertMaterial({ color }), mesh = new THREE.Mesh(new THREE.BoxGeometry(w / 16, h / 16, d / 16), opts.face ? [m, m, m, m, m, new THREE.MeshLambertMaterial({ map: opts.face })] : m), pivot = new THREE.Group();
    pivot.position.set(x / 16, y / 16, z / 16); if (opts.oben) mesh.position.y = -h / 32; pivot.add(mesh); parent.add(pivot); return pivot;
  },
  buildModel(m) {
    const g = new THREE.Group(), t = m.type, parts = { legs: [], arms: [] }, face = (b) => this.faceTexture(t, b);
    if (t !== 'chicken') {
      const legH = t === 'pig' ? 6 : 12, body = t === 'pig' ? '#f0a5a5' : t === 'cow' ? '#4a2f1f' : m.sheared ? '#e2c8b8' : WOOL_COLORS[m.color], skin = t === 'pig' ? '#f0a5a5' : t === 'cow' ? '#4a2f1f' : '#c8b8a8', dick = t === 'sheep' && !m.sheared ? 2 : 0;
      this.box(g, 10 + dick, 8 + dick, 16 + dick, 0, legH + 4, 0, body);
      parts.head = this.box(g, 8, 8, 8, 0, legH + 6, -10, t === 'sheep' ? (m.sheared ? '#e2c8b8' : WOOL_COLORS[m.color]) : skin, { face: face(skin) });
      for (const [lx, lz] of [[-3, -5], [3, -5], [-3, 5], [3, 5]]) parts.legs.push(this.box(g, 4, legH, 4, lx, legH, lz, skin, { oben: true }));
      if (t === 'cow') { this.box(g, 1, 3, 1, -4, legH + 10, -10, '#e8e8e8'); this.box(g, 1, 3, 1, 4, legH + 10, -10, '#e8e8e8'); this.box(g, 6, 5, 10.4, 2.3, legH + 5.7, 2, '#f2ece2'); this.box(g, 5, 4, 5, -2.8, legH + 6.2, -4, '#f2ece2'); }
      if (t === 'pig') { this.box(g, 4, 3, 1, 0, legH + 4.5, -14.5, '#e08a8a'); this.box(g, 1, 3, 1, 0, legH + 6, 8.6, '#e08a8a'); }
    } else {
      this.box(g, 6, 6, 8, 0, 8, 0, '#f4f4f4'); parts.head = this.box(g, 4, 6, 3, 0, 13, -4, '#f4f4f4', { face: face('#f4f4f4') }); this.box(g, 1, 2, 3, 0, 17, -4, '#d8231f'); this.box(g, 2, 1.4, 2, 0, 13, -6.2, '#f0a020');
      for (const lx of [-1.5, 1.5]) parts.legs.push(this.box(g, 1, 5, 1, lx, 5, 0, '#f0c020', { oben: true })); for (const lx of [-3.5, 3.5]) parts.arms.push(this.box(g, 1, 4, 6, lx, 10, 0, '#e8e8e8', { oben: true }));
    }
    g.traverse(o => { if (o.isMesh) o.userData.basis = [].concat(o.material).map(x => x.color.clone()); }); g.rotation.order = 'YXZ'; m.mesh = g; m.parts = parts; m.licht = 0;
  },
  spawnMob(type, x, y, z, o = {}) {
    const def = MOB_TYPES[type]; if (!def || this.list.length >= this.MAX) return null;
    const m = Object.assign({ type, def, x, y, z, vx: 0, vy: 0, vz: 0, w: def.w, h: def.h, yaw: rng.next() * 6.283, onGround: false, stepHeight: 1, state: 'idle', stateTimer: rng.range(1, 4), moveX: 0, moveZ: 0, walkPhase: 0, sheared: false, nach: 0, color: rng.pick(SHEEP_COLORS), klein: 0, satt: 0, freu: 0, licht: 0 }, o);
    this.buildModel(m); this.scene.add(m.mesh); this.list.push(m); return m;
  },
  anfang() { // Startherde, wenn noch keine Tiere im Spielstand sind
    for (const [t, x, z] of [['pig', 28, 23], ['pig', 30, 27], ['cow', 27, 28], ['cow', 45, 25], ['sheep', 38, 27], ['sheep', 43, 28], ['sheep', 24, 34], ['chicken', 30, 22], ['chicken', 36, 27], ['chicken', 40, 28]]) { let y = Insel.h[x * WELT + z] + 1; while (y < 60 && world.isSolid(x, y, z)) y++; this.spawnMob(t, x + 0.5, y, z + 0.5); }
  },
  sichern() { const r = (v) => Math.round(v * 10) / 10; return this.list.map(m => [m.type, r(m.x), r(m.y), r(m.z), m.color, m.sheared ? 1 : 0, Math.round(m.klein)]); },
  laden(l) { for (const a of l) if (Array.isArray(a) && MOB_TYPES[a[0]] && a.slice(1, 4).every(Number.isFinite)) this.spawnMob(a[0], a[1], a[2] + 0.05, a[3], { color: WOOL_COLORS[a[4]] ? a[4] : 'white', sheared: !!a[5], nach: 60, klein: a[6] || 0 }); },
  herz(m, n = 5) { for (let i = 0; i < n; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.herzTex, transparent: true, fog: false })); s.scale.set(0.3, 0.3, 1); s.position.set(m.x + rng.range(-0.5, 0.5), m.y + m.h + rng.range(0, 0.4), m.z + rng.range(-0.5, 0.5)); this.scene.add(s); this.herzen.push({ s, t: 1 + rng.next() * 0.6 }); } m.freu = 1; },
  tick() {
    for (const m of this.list) {
      if (m === player.reitet) continue; m.stateTimer -= TICK_DT;
      const dx = player.x - m.x, dz = player.z - m.z, dist = Math.hypot(dx, dz), lockt = S.leiste[S.platz] === 'weizen' && dist < 9 && dist > 1.8 && Math.abs(player.y - m.y) < 4;
      if (lockt) { m.state = 'folgen'; m.stateTimer = 1; m.moveX = dx / dist; m.moveZ = dz / dist; m.yaw = Math.atan2(-m.moveX, -m.moveZ); }
      else if (m.state === 'folgen' || m.stateTimer <= 0) {
        if (m.state !== 'idle') { m.state = 'idle'; m.stateTimer = rng.range(1.5, 6); m.moveX = m.moveZ = 0; } else { m.state = 'wandern'; m.stateTimer = rng.range(2, 5); const a = rng.next() * 6.283; m.moveX = Math.sin(a); m.moveZ = Math.cos(a); m.yaw = Math.atan2(-m.moveX, -m.moveZ); }
      }
      if (m.state !== 'idle') { const ax = floor(m.x + m.moveX * 1.2), az = floor(m.z + m.moveZ * 1.2), ay = floor(m.y), v = world.getDef(ax, ay, az), u = world.getDef(ax, ay - 1, az), u2 = world.getDef(ax, ay - 2, az); if (v.liquid || u.liquid || (!u.solid && !u2.solid)) { if (m.state === 'folgen') m.moveX = m.moveZ = 0; else { m.moveX = -m.moveX; m.moveZ = -m.moveZ; m.yaw += Math.PI; } } }
      else if (dist < 5) m.yaw = Math.atan2(-dx, -dz);
      if (dist < 12 && rng.chance(0.0016)) Ton.tier(m.type, 0.5, m.klein > 0);
    }
  },
  update(dt) {
    for (const m of this.list) {
      const reit = m === player.reitet, imWasser = world.getDef(floor(m.x), floor(m.y + 0.2), floor(m.z)).liquid; let hs;
      if (reit) { const p = player; m.x = p.x; m.y = p.y; m.z = p.z; hs = Math.hypot(p.vx, p.vz); if (hs > 0.5) { let d = Math.atan2(-p.vx, -p.vz) - m.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); m.yaw += d * Math.min(1, dt * 9); } }
      else {
        const k = 1 - Math.exp(-(m.onGround ? 10 : 2) * dt), v = m.def.speed * (m.state === 'folgen' ? 1.7 : 1); m.vx += (m.moveX * v - m.vx) * k; m.vz += (m.moveZ * v - m.vz) * k;
        if (imWasser) m.vy = Math.min(m.vy + 25 * dt, 2.5); else m.vy = Math.max(m.vy - Physics.GRAVITY * dt, m.type === 'chicken' ? -3 : -30);
        Physics.move(m, m.vx * dt, m.vy * dt, m.vz * dt); if ((m.hitX || m.hitZ) && m.onGround && !imWasser) m.vy = Physics.JUMP_VEL * 0.95; hs = Math.hypot(m.vx, m.vz);
        if (m.y < -5) { const s = Insel.start(); m.x = s[0]; m.y = s[1]; m.z = s[2]; }
      }
      m.walkPhase += hs * dt * 4; const s = Math.sin(m.walkPhase) * Math.min(1, hs) * 0.7; m.parts.legs.forEach((l, i) => { l.rotation.x = s * (i % 2 ? -1 : 1) * (i >= 2 ? -1 : 1); });
      m.freu = Math.max(0, m.freu - dt); m.satt = Math.max(0, m.satt - dt); const flat = m.type === 'chicken' && (!m.onGround || m.freu > 0); m.parts.arms.forEach((a, i) => { a.rotation.z = (flat ? 0.6 + Math.sin(performance.now() / 40) * 0.5 : 0) * (i ? 1 : -1); });
      if (m.klein > 0) { m.klein = Math.max(0, m.klein - dt); }
      if (m.sheared && (m.nach -= dt) <= 0) { m.sheared = false; this.neu(m); }
      const g = m.klein > 0 ? 0.5 : 1; m.mesh.scale.setScalar(g); m.mesh.position.set(m.x, m.y + (reit ? player.auge : 0) + Math.abs(Math.sin(m.freu * 9)) * 0.25 * (m.freu > 0 ? 1 : 0), m.z); m.mesh.rotation.y = m.yaw; if (reit) { m.mesh.position.x -= Math.sin(m.yaw) * 0.32; m.mesh.position.z -= Math.cos(m.yaw) * 0.32; }
      if ((m.licht -= dt) <= 0) { m.licht = 0.25; const x = floor(m.x), y = floor(m.y + 0.5), z = floor(m.z), l = clamp(Math.max(world.getBlockLight(x, y, z), world.getSky(x, y, z) * Sky.hell) / 15, 0, 1), b = 0.2 + 0.8 * l; m.mesh.traverse(o => { if (o.isMesh) [].concat(o.material).forEach((mt, i) => mt.color.copy(o.userData.basis[i]).multiplyScalar(b)); }); }
    }
    for (const h of this.herzen) { h.t -= dt; h.s.position.y += dt * 0.9; h.s.material.opacity = Math.min(1, h.t * 2); if (h.t <= 0) { this.scene.remove(h.s); h.s.material.dispose(); } }
    if (this.herzen.some(h => h.t <= 0)) this.herzen = this.herzen.filter(h => h.t > 0);
  },
  neu(m) { this.weg(m); this.buildModel(m); this.scene.add(m.mesh); },
  strahl(o, d, max) { let best = null, bd = max; for (const m of this.list) { if (m === player.reitet) continue; const g = m.klein > 0 ? 0.6 : 1, r = rayBox(o[0], o[1], o[2], d[0], d[1], d[2], m.x - m.w * g - 0.1, m.y, m.z - m.w * g - 0.1, m.x + m.w * g + 0.1, m.y + m.h * g + 0.1, m.z + m.w * g + 0.1); if (r && r[0] < bd) { bd = r[0]; best = m; } } return best ? { m: best, dist: bd } : null; },
  was(m) { const n = S.leiste[S.platz]; if (n === 'weizen' && S.lager.weizen > 0) return 'Füttern'; if (n === 'schere' && m.type === 'sheep' && !m.sheared && !m.klein) return 'Scheren'; return m.def.reiten && !m.klein ? 'Reiten' : 'Streicheln'; },
  benutzen(m) {
    const w = this.was(m); Ton.tier(m.type, 1, m.klein > 0);
    if (w === 'Füttern') {
      S.lager.weizen--; Hud.leiste(); this.herz(m, 7); if (m.klein > 0) { m.klein = Math.max(0.01, m.klein - 40); Hud.meldung('Das Kleine wächst schneller!'); return; } m.satt = 30;
      const p = this.list.find(x => x !== m && x.type === m.type && x.satt > 0 && !x.klein && dist2(x.x, x.y, x.z, m.x, m.y, m.z) < 80);
      if (p) { m.satt = p.satt = 0; this.herz(p, 7); const b = this.spawnMob(m.type, (m.x + p.x) / 2, Math.max(m.y, p.y) + 0.1, (m.z + p.z) / 2, { klein: 120, color: rng.pick([m.color, p.color]) }); if (b && Physics.intersects(b)) { b.x = m.x; b.y = m.y; b.z = m.z; } Hud.meldung(b ? 'Ein Baby! Willkommen auf der Insel!' : 'Mehr Tiere passen nicht auf die Insel.', 3500); if (b) Ton.kombo(); }
      else Hud.meldung('Lecker! Füttere noch ein zweites ' + (m.type === 'cow' ? 'Tier: Kuh' : m.def.name) + ', dann gibt es ein Baby.', 3500);
    } else if (w === 'Scheren') { m.sheared = true; m.nach = 90; this.neu(m); Particles.burst(m.x, m.y + 1, m.z, 30, hexToRgb(WOOL_COLORS[m.color]), 2); Hud.meldung('Frisch vom Friseur! Die Wolle wächst nach.'); }
    else if (w === 'Reiten') { player.reitet = m; m.moveX = m.moveZ = 0; player.x = m.x; player.y = m.y; player.z = m.z; player.vx = player.vy = player.vz = 0; Hud.reiten(); Hud.meldung(Input.touch ? 'Los geht der Ritt! Lila Knopf: absteigen.' : 'Los geht der Ritt! Umschalt: absteigen.', 3200); }
    else { this.herz(m, 4); if (m.type === 'chicken') Hud.meldung('Das Huhn ist kein Pony. Aber es mag dich.'); }
  },
  absteigen() { const m = player.reitet; if (!m) return; player.reitet = null; m.vy = 0; m.state = 'idle'; m.stateTimer = 3; player.vy = 6; const f = Math.cos(player.yaw), g = -Math.sin(player.yaw); player.vx = f * 4; player.vz = g * 4; Hud.reiten(); }
};

/* ===== 20. Rumms-Kiste: laut, aber niemand tut sich weh ===== */
const Rumms = {
  list: [],
  clear() { for (const e of this.list) Game.scene.remove(e.mesh); this.list.length = 0; },
  zuenden(x, y, z, sek = 4) {
    if (this.list.length > 30) return; const b = new MeshBuilder(), cl = [[15, 15, 3], [15, 15, 3], [15, 15, 3], [15, 15, 3]]; for (let f = 0; f < 6; f++) Mesher.emitFace(b, f, 0.01, 0, 0.01, 0.99, 0.98, 0.99, Blocks.byName.tnt.tiles[f], cl, WHITE_RGB, FACE_SHADE[f], null, false);
    const g = b.toGeometry(); g.translate(-0.5, 0, -0.5); const e = { x: x + 0.5, y, z: z + 0.5, vx: 0, vy: 3, vz: 0, w: 0.49, h: 0.98, zeit: sek, onGround: false, stepHeight: 0, mesh: new THREE.Mesh(g, Mesher.material) }; Game.scene.add(e.mesh); this.list.push(e); Ton.zisch();
  },
  update(dt) {
    for (const e of this.list) { e.vy -= 16 * dt; Physics.move(e, 0, e.vy * dt, 0); const v = Math.ceil(e.zeit); e.zeit -= dt; if (Math.ceil(e.zeit) !== v && e.zeit > 0) Ton.tick(); e.mesh.scale.setScalar(1 + 0.12 * Math.max(0, Math.sin(e.zeit * 14))); e.mesh.position.set(e.x, e.y, e.z); if (Math.random() < dt * 20) Particles.burst(e.x, e.y + 1.1, e.z, 1, [1, 0.8, 0.3], 1); }
    const f = this.list.filter(e => e.zeit <= 0); if (!f.length) return; this.list = this.list.filter(e => e.zeit > 0); for (const e of f) { Game.scene.remove(e.mesh); e.mesh.geometry.dispose(); } this.krach(f);
  },
  krach(liste) {
    const R = 3.4, rand = []; Ton.rumms();
    for (const e of liste) {
      const X = floor(e.x), Y = floor(e.y + 0.5), Z = floor(e.z); Particles.burst(e.x, e.y + 0.5, e.z, 90, [1, 0.75, 0.25], 7); Particles.burst(e.x, e.y + 0.5, e.z, 50, [0.85, 0.85, 0.85], 4);
      for (let dx = -5; dx <= 5; dx++) for (let dy = -5; dy <= 5; dy++) for (let dz = -5; dz <= 5; dz++) {
        const x = X + dx, y = Y + dy, z = Z + dz, d = Math.sqrt(dx * dx + dy * dy + dz * dz); if (d > 5) continue; rand.push([x, y, z]); if (d > R * (0.8 + rng.next() * 0.3)) continue;
        const id = world.getBlock(x, y, z); if (id === AIR) continue; const def = Blocks.byId[id]; if (def.hardness < 0 || def.liquid || id === B.obsidian || id === B.schatztruhe || Fest.get(x, y, z)) continue;
        const c = world.chunkAt(x, z), i = bidx(x & 15, y, z & 15); c.blocks[i] = AIR; c.meta[i] = 0; c.modified = true; c.updateHeight(x & 15, z & 15);
        if (id === B.tnt) this.zuenden(x, y, z, 0.25 + rng.next() * 0.5); else { const n = lagerName(def.name); if (istSpezial.has(n)) S.lager[n] = (S.lager[n] || 0) + 1; }
      }
      const px = player.x - e.x, pz = player.z - e.z, l = Math.hypot(px, pz) || 1; if (l < 7 && Math.abs(player.y - e.y) < 6) { const k = (7 - l) * 1.7; player.vx += px / l * k; player.vz += pz / l * k; player.vy = Math.max(player.vy, 4 + k * 0.7); player.sanft = false; }
      for (const m of Monster.list.slice()) if (dist2(m.x, m.y, m.z, e.x, e.y, e.z) < 30) Monster.hauen(m, 20, m.x - e.x, m.z - e.z);
      for (const m of Mobs.list) if (m !== player.reitet && dist2(m.x, m.y, m.z, e.x, e.y, e.z) < 40) { m.vy = 8; m.vx = (m.x - e.x) * 2; m.vz = (m.z - e.z) * 2; Ton.tier(m.type, 0.8); }
    }
    ChunkManager.neuLicht(); const da = new Set(); // Rand des Kraters: Halt, Wasser, Sand
    for (const [x, y, z] of rand) { const k = posKey(x, y, z); if (da.has(k)) continue; da.add(k); const id = world.getBlock(x, y, z); if (id === AIR) continue; const d = Blocks.byId[id]; if (d.liquid) Fluids.schedule(x, y, z, 5); if (d.gravity) Scheduler.add(x, y, z, 2, TICK_FALL); if (d.needsSupport) Interaction.checkSupport(x, y, z); if (d.interactive === 'bett' && !Interaction.bettPaar(x, y, z)) world.setBlock(x, y, z, AIR); if (d.model === 'door') { const m = world.getMeta(x, y, z); if (world.getBlock(x, (m & 1) ? y - 1 : y + 1, z) !== id) world.setBlock(x, y, z, AIR); } }
    Speicher.offen = true; Hud.leiste();
  }
};

/* ===== 21. Was von selbst passiert: Wachsen, Rieseln, Strom ===== */
const Natur = {
  lauf(x, y, z, art) {
    if (art === TICK_FLUID) Fluids.tick(x, y, z);
    else if (art === TICK_FALL) { const id = world.getBlock(x, y, z); if (!Blocks.byId[id].gravity || Fest.get(x, y, z)) return; const u = world.getDef(x, y - 1, z); if (y > 1 && !u.solid) { if (u.id !== AIR && !u.liquid) Interaction.abbauen(x, y - 1, z, true); world.setBlock(x, y, z, AIR, 0); world.setBlock(x, y - 1, z, id, 0); Scheduler.add(x, y - 1, z, 2, TICK_FALL); } }
    else if (art === TICK_REDSTONE) Redstone.torchTick(x, y, z);
    else if (art === TICK_WACHSEN) this.wachsen(x, y, z);
  },
  geaendert(x, y, z, alt, neu) {
    const n = Blocks.byId[neu]; if (n.liquid) Fluids.schedule(x, y, z, Fluids.delay(neu)); if (n.gravity) Scheduler.add(x, y, z, 2, TICK_FALL); if (neu === B.wheat || /_sapling$/.test(n.name)) this.pflanzen(x, y, z);
    for (const d of DIRS) { const a = x + d[0], b = y + d[1], c = z + d[2], id = world.getBlock(a, b, c); if (id === AIR) continue; const e = Blocks.byId[id]; if (e.liquid) Fluids.schedule(a, b, c, Fluids.delay(id)); if (e.gravity && d[1] === 1) Scheduler.add(a, b, c, 2, TICK_FALL); }
    if (Blocks.byId[alt].opaque !== n.opaque || Redstone.isComponent(neu) || Redstone.isComponent(alt)) Redstone.onChange(x, y, z);
    Speicher.offen = true;
  },
  pflanzen(x, y, z) { Scheduler.add(x, y, z, 140 + rng.int(160), TICK_WACHSEN); },
  wachsen(x, y, z) {
    const id = world.getBlock(x, y, z), d = Blocks.byId[id];
    if (id === B.wheat) { const m = world.getMeta(x, y, z); if (m < 7) { world.setMeta(x, y, z, m + 1); Speicher.offen = true; if (m < 6) this.pflanzen(x, y, z); } }
    else if (/_sapling$/.test(d.name)) {
      const frei = world.getHeight(x, z) === y + 1 && !(Math.abs(player.x - x - 0.5) < 1 && Math.abs(player.z - z - 0.5) < 1); if (!frei || rng.chance(0.35)) { this.pflanzen(x, y, z); return; }
      world.setBlock(x, y, z, AIR, 0); Insel.baum(x, z, d.name.split('_')[0], rng); for (const a of [-3, 3]) for (const b of [-3, 3]) { const c = world.chunkAt(x + a, z + b); if (c) c.modified = true; } Particles.burst(x + 0.5, y + 3, z + 0.5, 30, [0.4, 0.8, 0.3], 3); Ton.kraft(); Speicher.offen = true;
    }
  },
  wecken() { for (const c of world.chunks.values()) for (let x = 0; x < 16; x++) for (let z = 0; z < 16; z++) for (let y = 1; y < c.height[x * 16 + z]; y++) { const id = c.blocks[bidx(x, y, z)]; if ((id === B.wheat && c.meta[bidx(x, y, z)] < 7) || id === B.oak_sapling || id === B.birch_sapling || id === B.spruce_sapling) this.pflanzen(c.cx * 16 + x, y, c.cz * 16 + z); } }
};

/* ===== 22. Monster: kommen nur nachts und in die Hoehle, und nur, wenn eine Waffe da ist ===== */
const MONSTER = {
  schleim: { name: 'Schleim', w: 0.42, h: 0.8, leben: 10, stoss: 2, speed: 3.1, beute: ['coal_ore', 'coal_ore', 'redstone_ore', 'iron_ore'] },
  spuk: { name: 'Bettlaken-Spuk', w: 0.38, h: 1.5, leben: 13, stoss: 3, speed: 2.1, beute: ['iron_ore', 'lapis_ore', 'gold_ore'] },
  klotz: { name: 'Steinklotz', w: 0.45, h: 1.7, leben: 28, stoss: 5, speed: 1.6, beute: ['gold_ore', 'diamond_ore', 'emerald_ore', 'iron_ore'] },
  zombie: { name: 'Zombie', grusel: true, w: 0.33, h: 1.8, leben: 18, stoss: 3, speed: 2.3, beute: ['iron_ore', 'coal_ore', 'gold_ore'] },
  skelett: { name: 'Skelett', grusel: true, w: 0.3, h: 1.85, leben: 14, stoss: 2, speed: 2.2, beute: ['coal_ore', 'redstone_ore', 'lapis_ore'] },
  creeper: { name: 'Creeper', grusel: true, w: 0.33, h: 1.6, leben: 16, stoss: 6, speed: 2.4, beute: ['redstone_ore', 'diamond_ore', 'emerald_ore'] }
};
const Monster = {
  list: [], uhr: 3, pfeile: [],
  clear() { for (const m of this.list) Mobs.weg(m); this.list.length = 0; this.pfeileWeg(); },
  pfeileWeg() { for (const a of this.pfeile) Schuss.weg(a); this.pfeile.length = 0; },
  wahl(arten) { return rng.pick(E.grusel ? arten.concat('zombie', 'skelett', 'creeper') : arten); },
  bewaffnet() { return Object.keys(WAFFEN).some(n => S.lager[n] > 0); },
  gesicht(t, base) {
    const k = 'm_' + t; if (Mobs.faceTex.has(k)) return Mobs.faceTex.get(k); const p = new Pix(k, 8).fill(C(base)), d = C('#16202c'), w = C('#ffffff');
    if (t === 'zombie') { p.rect(1, 3, 2, 1, d); p.rect(5, 3, 2, 1, d); p.rect(3, 4, 2, 1, C('#3f6b35')); p.rect(2, 6, 4, 1, C('#2c4a26')); }
    else if (t === 'skelett') { p.rect(1, 3, 2, 2, d); p.rect(5, 3, 2, 2, d); p.rect(3, 5, 2, 1, C('#7d7d78')); p.rect(1, 6, 6, 1, d); p.set(2, 6, w); p.set(5, 6, w); }
    else if (t === 'creeper') { p.rect(1, 2, 2, 2, d); p.rect(5, 2, 2, 2, d); p.rect(3, 4, 2, 2, d); p.rect(2, 5, 4, 2, d); p.set(2, 7, d); p.set(5, 7, d); }
    else if (t === 'schleim') { p.rect(1, 2, 2, 2, w); p.rect(5, 2, 2, 2, w); p.set(2, 3, d); p.set(5, 3, d); p.rect(2, 5, 4, 1, d); p.set(1, 4, d); p.set(6, 4, d); }
    else if (t === 'spuk') { p.rect(1, 2, 2, 3, d); p.rect(5, 2, 2, 3, d); p.rect(3, 6, 2, 2, d); }
    else { p.rect(1, 3, 2, 1, C('#ffb21e')); p.rect(5, 3, 2, 1, C('#ffb21e')); p.rect(1, 2, 2, 1, C('#4a4d52')); p.rect(5, 2, 2, 1, C('#4a4d52')); p.rect(2, 6, 4, 1, C('#4a4d52')); }
    const x = new THREE.CanvasTexture(p.toCanvas()); x.magFilter = x.minFilter = THREE.NearestFilter; x.generateMipmaps = false; Mobs.faceTex.set(k, x); return x;
  },
  bauen(m) {
    const g = new THREE.Group(), t = m.type, parts = { legs: [], arms: [] }, box = Mobs.box.bind(Mobs);
    if (t === 'schleim') { parts.head = box(g, 13, 11, 13, 0, 6, 0, '#63c94e', { face: this.gesicht(t, '#63c94e') }); box(g, 9, 2, 9, 0, 12, 0, '#8be077'); }
    else if (t === 'spuk') { parts.head = box(g, 10, 10, 10, 0, 18, 0, '#f3f5fb', { face: this.gesicht(t, '#f3f5fb') }); box(g, 11, 10, 11, 0, 9, 0, '#e6eaf5'); for (const [x, z] of [[-3.5, -3.5], [3.5, -3.5], [-3.5, 3.5], [3.5, 3.5]]) parts.legs.push(box(g, 3, 5, 3, x, 5, z, '#d5dbec', { oben: true })); for (const x of [-7, 7]) parts.arms.push(box(g, 3, 7, 3, x, 14, 0, '#e6eaf5', { oben: true })); }
    else if (t === 'zombie' || t === 'skelett') {
      const z = t === 'zombie', haut = z ? '#5c9a4a' : '#d9d9d2', b = z ? 4 : 2;
      parts.head = box(g, 8, 8, 8, 0, 28, 0, haut, { face: this.gesicht(t, haut) }); box(g, 8, 12, 4, 0, 18, 0, z ? '#2f8f9d' : '#c4c4bc');
      for (const x of [-2, 2]) parts.legs.push(box(g, b, 12, b, x, 12, 0, z ? '#3d4a8f' : haut, { oben: true }));
      for (const x of z ? [-6, 6] : [-5, 5]) parts.arms.push(box(g, b, 12, b, x, 23, 0, haut, { oben: true }));
    }
    else if (t === 'creeper') { parts.head = box(g, 8, 8, 8, 0, 22, 0, '#4fb548', { face: this.gesicht(t, '#4fb548') }); box(g, 8, 12, 4, 0, 12, 0, '#43a23d'); for (const [x, z] of [[-2, -4], [2, -4], [-2, 4], [2, 4]]) parts.legs.push(box(g, 4, 6, 4, x, 6, z, '#388a33', { oben: true })); }
    else { parts.head = box(g, 9, 8, 8, 0, 23, 0, '#8f9298', { face: this.gesicht(t, '#9a9da3') }); box(g, 13, 11, 8, 0, 13.5, 0, '#7f8288'); box(g, 5, 3, 0.5, -2, 15, -4.2, '#6f9a55'); for (const x of [-3.5, 3.5]) parts.legs.push(box(g, 5, 8, 6, x, 8, 0, '#6c6f75', { oben: true })); for (const x of [-9, 9]) parts.arms.push(box(g, 4, 13, 6, x, 19, 0, '#8f9298', { oben: true })); }
    g.traverse(o => { if (o.isMesh) o.userData.basis = [].concat(o.material).map(x => x.color.clone()); }); g.rotation.order = 'YXZ'; m.mesh = g; m.parts = parts;
  },
  neu(type, x, y, z) {
    const def = MONSTER[type], m = { type, def, x, y, z, vx: 0, vy: 0, vz: 0, w: def.w, h: def.h, yaw: rng.next() * 6.283, onGround: false, stepHeight: type === 'schleim' ? 0 : 1, leben: def.leben, blitz: 0, kalt: 0, warte: 1, phase: rng.next() * 6, moveX: 0, moveZ: 0, denk: 0, licht: 0 };
    if (Physics.intersects(m)) return null; this.bauen(m); Mobs.scene.add(m.mesh); this.list.push(m); Particles.burst(x, y + 0.6, z, 16, [0.7, 0.7, 0.8], 1.5); return m;
  },
  dunkel(x, y, z) { return world.getBlockLight(x, y, z) < 7; },
  suchen() { // Platz fuer ein neues Monster
    const p = player, px = floor(p.x), py = floor(p.y + 0.5), pz = floor(p.z), hoehle = p.y < 22 && world.getSky(px, py, pz) < 4;
    for (let i = 0; i < 14; i++) {
      const a = rng.next() * 6.283, d = hoehle ? rng.range(6, 13) : rng.range(12, 20), x = floor(p.x + Math.sin(a) * d), z = floor(p.z + Math.cos(a) * d); if (x < 9 || z < 9 || x > 54 || z > 54) continue;
      if (hoehle) { for (let y = Math.max(2, py - 4); y < py + 4; y++) if (world.getBlock(x, y, z) === AIR && world.getBlock(x, y + 1, z) === AIR && world.isSolid(x, y - 1, z) && world.getSky(x, y, z) < 4 && this.dunkel(x, y, z)) return this.neu(this.wahl(['schleim', 'schleim', 'spuk', 'klotz']), x + 0.5, y + 0.05, z + 0.5); }
      else if (Sky.tag < 0.25) {
        if (Math.abs(x - 32) < 9 && z > 25 && z < 47) continue; // rund um die Huette bleibt es ruhig
        if (S.bett && Math.hypot(x - S.bett[0], z - S.bett[2]) < 7) continue;
        const y = world.getHeight(x, z), u = world.getDef(x, y - 1, z); if (!u.solid || u.model !== 'cube' || isLeaves(u.id) || !this.dunkel(x, y, z)) continue; return this.neu(this.wahl(['schleim', 'schleim', 'schleim', 'spuk', 'klotz']), x + 0.5, y + 0.05, z + 0.5);
      }
    }
    return null;
  },
  tick() {
    if (!E.monster || !this.bewaffnet()) { if (this.list.length) this.alleWeg(); return; }
    if ((this.uhr -= TICK_DT) <= 0) { this.uhr = 3.5; if (this.list.length < 5) this.suchen(); }
    for (const m of this.list.slice()) {
      const dx = player.x - m.x, dy = player.y - m.y, dz = player.z - m.z, d = Math.hypot(dx, dz), x = floor(m.x), y = floor(m.y + 0.5), z = floor(m.z);
      if (d > 34 || m.y < -3 || (Sky.tag > 0.45 && world.getSky(x, y, z) > 9)) { this.puff(m); continue; }
      m.denk -= TICK_DT; if (d < 15 && Math.abs(dy) < 9) { m.moveX = dx / (d || 1); m.moveZ = dz / (d || 1); m.jagt = true; } else { m.jagt = false; if (m.denk <= 0) { m.denk = rng.range(1.5, 4); const a = rng.next() * 6.283, g = rng.chance(0.6); m.moveX = g ? Math.sin(a) : 0; m.moveZ = g ? Math.cos(a) : 0; } }
      if (m.type !== 'spuk') { const v = world.getDef(floor(m.x + m.moveX), y - 1, floor(m.z + m.moveZ)); if (v.liquid) { m.moveX = m.moveZ = 0; } }
      if (m.type === 'skelett' && m.jagt) {
        if (d < 5) { m.moveX = -m.moveX; m.moveZ = -m.moveZ; } else if (d < 9) { m.moveX = m.moveZ = 0; m.yaw = Math.atan2(-dx, -dz); }
        if (d < 11 && m.warte <= 0 && this.frei(m)) { m.warte = 2.4; this.schiessen(m); }
        continue;
      }
      if (m.type === 'creeper') {
        if (m.zuend === undefined && d < 2.2 && Math.abs(dy) < 1.7) { m.zuend = 1.5; Ton.knirsch(2600, 0.9, 0.5); }
        else if (m.zuend !== undefined && d > 3.8) m.zuend = undefined;
        if (m.zuend !== undefined) m.moveX = m.moveZ = 0;
        continue;
      }
      if (d < m.w + 0.95 && Math.abs(dy) < 1.7 && m.warte <= 0) { m.warte = 1.1; m.schlag = 0.35; Leben.treffer(m.def.stoss, m); }
    }
  },
  frei(m) { // freie Sicht zum Spieler
    const x = player.x - m.x, y = player.y + 1.2 - (m.y + 1.4), z = player.z - m.z, l = Math.hypot(x, y, z) || 1; return !Ray.raycast(m.x, m.y + 1.4, m.z, x / l, y / l, z / l, l);
  },
  schiessen(m) {
    const v = 14, o = [m.x, m.y + 1.4, m.z], a = [player.x - o[0], player.y + 1.1 - o[1], player.z - o[2]], t = Math.hypot(...a) / v; a[1] += 0.5 * 9 * t * t; const l = Math.hypot(...a) || 1;
    const g = new THREE.Group(), s = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.6), new THREE.MeshBasicMaterial({ color: 0x9a6a3a })); g.add(s); Mobs.scene.add(g);
    this.pfeile.push({ m, x: o[0], y: o[1], z: o[2], vx: a[0] / l * v, vy: a[1] / l * v, vz: a[2] / l * v, zeit: 3, mesh: g }); Ton.schuss(true);
  },
  knall(m) { // tut weh, macht aber nichts kaputt
    Particles.burst(m.x, m.y + 0.8, m.z, 90, [1, 0.75, 0.2], 7); Particles.burst(m.x, m.y + 0.8, m.z, 50, [0.6, 0.6, 0.6], 4); Ton.knirsch(180, 0.7, 1);
    if (dist2(m.x, m.y, m.z, player.x, player.y, player.z) < 12) Leben.treffer(m.def.stoss, m);
    const i = this.list.indexOf(m); if (i >= 0) { Mobs.weg(m); this.list.splice(i, 1); }
  },
  pfeileLauf(dt) {
    for (const a of this.pfeile) {
      a.zeit -= dt; a.vy -= 9 * dt; const v = Math.hypot(a.vx, a.vy, a.vz), d = [a.vx / v, a.vy / v, a.vz / v];
      if (Ray.raycast(a.x, a.y, a.z, d[0], d[1], d[2], v * dt)) { a.zeit = 0; continue; }
      a.x += a.vx * dt; a.y += a.vy * dt; a.z += a.vz * dt;
      if (Math.hypot(a.x - player.x, a.z - player.z) < 0.5 && a.y > player.y - 0.1 && a.y < player.y + 1.9) { a.zeit = 0; Leben.treffer(a.m.def.stoss, a.m); }
      a.mesh.position.set(a.x, a.y, a.z); a.mesh.rotation.order = 'YXZ'; a.mesh.rotation.set(-Math.asin(d[1]), Math.atan2(d[0], d[2]), 0);
    }
    if (this.pfeile.some(a => a.zeit <= 0)) { for (const a of this.pfeile) if (a.zeit <= 0) Schuss.weg(a); this.pfeile = this.pfeile.filter(a => a.zeit > 0); }
  },
  update(dt) {
    this.pfeileLauf(dt);
    for (const m of this.list.slice()) {
      if (m.zuend !== undefined && (m.zuend -= dt) <= 0) { this.knall(m); continue; }
      const v = m.def.speed * (m.kalt > 0 ? 0.35 : 1) * (m.jagt ? 1 : 0.5); m.warte -= dt; m.kalt = Math.max(0, m.kalt - dt); m.blitz = Math.max(0, m.blitz - dt); m.schlag = Math.max(0, (m.schlag || 0) - dt); m.phase += dt * (m.type === 'schleim' ? 5 : 4);
      const wasser = world.getDef(floor(m.x), floor(m.y + 0.2), floor(m.z)).liquid;
      if (m.type === 'schleim') { if (m.onGround) { m.vx *= Math.exp(-9 * dt); m.vz *= Math.exp(-9 * dt); m.hops = (m.hops === undefined ? 0.3 : m.hops) - dt; if (m.hops <= 0 && (m.moveX || m.moveZ)) { m.hops = m.jagt ? 0.35 : 0.9; m.vy = 7.6; m.vx = m.moveX * v * 1.3; m.vz = m.moveZ * v * 1.3; m.onGround = false; } } m.vy = wasser ? 2 : Math.max(m.vy - 26 * dt, -30); }
      else {
        const k = 1 - Math.exp(-6 * dt); m.vx += (m.moveX * v - m.vx) * k; m.vz += (m.moveZ * v - m.vz) * k;
        if (m.type === 'spuk') { const ziel = m.jagt ? player.y + 0.4 : world.getHeight(floor(m.x), floor(m.z)) + 1; m.vy += (clamp(ziel - m.y, -1.6, 1.6) + Math.sin(m.phase) * 0.5 - m.vy) * k; if (m.hitX || m.hitZ) m.vy = 2.6; }
        else { m.vy = wasser ? 2.2 : Math.max(m.vy - Physics.GRAVITY * dt, -30); if ((m.hitX || m.hitZ) && m.onGround) m.vy = Physics.JUMP_VEL * 0.95; }
      }
      Physics.move(m, m.vx * dt, m.vy * dt, m.vz * dt);
      if (m.moveX || m.moveZ) { let q = Math.atan2(-m.moveX, -m.moveZ) - m.yaw; q = Math.atan2(Math.sin(q), Math.cos(q)); m.yaw += q * Math.min(1, dt * 7); }
      const s = Math.sin(m.phase * 1.7) * Math.min(1, Math.hypot(m.vx, m.vz)) * 0.6; m.parts.legs.forEach((l, i) => { l.rotation.x = s * (i % 2 ? -1 : 1); }); m.parts.arms.forEach((a, i) => { a.rotation.x = m.type === 'spuk' ? 1.2 + Math.sin(m.phase + i) * 0.2 : -s * (i ? -1 : 1) + m.schlag * 4; });
      if (m.type === 'schleim') { const q = m.onGround ? 1 - 0.12 * Math.abs(Math.sin(m.phase)) : 1.12; m.mesh.scale.set(2 - q, q, 2 - q); }
      if (m.type === 'zombie') m.parts.arms.forEach(a => { a.rotation.x = 1.45 + m.schlag; });
      if (m.type === 'creeper') m.mesh.scale.setScalar(m.zuend === undefined ? 1 : 1 + 0.18 * Math.abs(Math.sin(m.zuend * 12)));
      m.mesh.position.set(m.x, m.y, m.z); m.mesh.rotation.y = m.yaw;
      if ((m.licht -= dt) <= 0 || m.blitz > 0 || m.rot) { m.licht = 0.25; m.rot = m.blitz > 0; const x = floor(m.x), y = floor(m.y + 0.5), z = floor(m.z), l = clamp(Math.max(world.getBlockLight(x, y, z), world.getSky(x, y, z) * Sky.hell) / 15, 0, 1), b = 0.34 + 0.66 * l; m.mesh.traverse(o => { if (o.isMesh) [].concat(o.material).forEach((mt, i) => { mt.color.copy(o.userData.basis[i]).multiplyScalar(b); if (m.rot) mt.color.setRGB(1, mt.color.g * 0.45, mt.color.b * 0.45); else if (m.kalt > 0) mt.color.b = Math.min(1, mt.color.b + 0.4); }); }); }
    }
  },
  strahl(o, d, max, q = 0.15) { let best = null, bd = max; for (const m of this.list) { const r = rayBox(o[0], o[1], o[2], d[0], d[1], d[2], m.x - m.w - q, m.y - q * 2, m.z - m.w - q, m.x + m.w + q, m.y + m.h + q, m.z + m.w + q); if (r && r[0] < bd) { bd = r[0]; best = m; } } return best ? { m: best, dist: bd } : null; },
  hauen(m, kraft, dx, dz, kalt) {
    if (!this.list.includes(m)) return; m.leben -= Admin.an.kraft ? 999 : kraft; m.blitz = 0.18; m.warte = Math.max(m.warte, 0.5); const l = Math.hypot(dx, dz) || 1, k = m.type === 'klotz' ? 4 : 7; m.vx = dx / l * k; m.vz = dz / l * k; if (m.type !== 'spuk') { m.vy = Math.max(m.vy, 4.5); m.onGround = false; } if (kalt) m.kalt = 4;
    Particles.burst(m.x, m.y + m.h * 0.6, m.z, 10, m.type === 'schleim' ? [0.4, 0.85, 0.3] : m.type === 'spuk' || m.type === 'skelett' ? [0.9, 0.93, 1] : m.type === 'zombie' || m.type === 'creeper' ? [0.35, 0.7, 0.3] : [0.6, 0.6, 0.62], 3); Ton.treffer();
    if (m.leben > 0) return;
    S.besiegt = (S.besiegt || 0) + 1; const b = rng.pick(m.def.beute), n = 1 + rng.int(2); S.lager[b] = (S.lager[b] || 0) + n; Hud.meldung(`${m.def.name} verpufft! Beute: ${n} × ${ding(b).displayName}`, 2600); Ton.kombo(); this.puff(m); Hud.leiste(); Speicher.offen = true;
  },
  puff(m) { const i = this.list.indexOf(m); if (i < 0) return; Particles.burst(m.x, m.y + 0.6, m.z, 34, [0.95, 0.95, 1], 3); Mobs.weg(m); this.list.splice(i, 1); },
  alleWeg() { this.pfeileWeg(); for (const m of this.list.slice()) this.puff(m); },
  gruselWeg() { this.pfeileWeg(); for (const m of this.list.slice()) if (m.def.grusel) this.puff(m); }
};

/* ===== 23. Herzen und Ruestung: niemand verliert etwas ===== */
const Leben = {
  VOLL: 20, sicher: 0, ruhe: 0,
  schutz() { return Object.keys(S.ruestung).reduce((a, k) => a + (RUESTUNG[S.ruestung[k]] ? RUESTUNG[S.ruestung[k]].schutz : 0), 0); },
  treffer(d, m) {
    if (this.sicher > 0 || player.schlaeft || Admin.an.leben) return; this.sicher = 0.9; this.ruhe = 6; const x = Math.max(1, Math.round(d * (1 - 0.04 * this.schutz()))); S.herz = Math.max(0, S.herz - x);
    if (m) { const a = player.x - m.x, b = player.z - m.z, l = Math.hypot(a, b) || 1; player.vx = a / l * 8; player.vz = b / l * 8; if (player.onGround) player.vy = 4.5; if (player.sitzt) player.sitzt = null; }
    Ton.aua(); const r = $('rot'); r.classList.remove('da'); void r.offsetWidth; r.classList.add('da'); Hud.herzen(); if (S.herz <= 0) this.pause();
  },
  pause() { // Herzen leer: kurz ausruhen, alles bleibt da
    S.herz = this.VOLL; Monster.alleWeg(); Monster.uhr = 12; if (player.reitet) Mobs.absteigen(); player.sitzt = null; Player.setzen(this.zuhause()); this.sicher = 4; Hud.herzen(); Hud.meldung(S.bett ? 'Puh, kurz ausgeruht! Du bist wieder an deinem Bett. Alles ist noch da.' : 'Puh, kurz ausgeruht! Du bist wieder an der Hütte. Alles ist noch da.', 4500); Speicher.offen = true;
  },
  zuhause() { const b = S.bett; if (b && world.getDef(b[4], b[5], b[6]).interactive === 'bett') { player.x = b[0]; player.y = b[1]; player.z = b[2]; if (!Physics.intersects(player)) return [b[0], b[1], b[2], b[3], 0]; return [b[4] + 0.5, b[5] + 0.6, b[6] + 0.5, b[3], 0]; } return Insel.start(); },
  heilen(n) { S.herz = Math.min(this.VOLL, S.herz + n); Hud.herzen(); },
  update(dt) { this.sicher = Math.max(0, this.sicher - dt); if (S.herz < this.VOLL && (this.ruhe -= dt) <= 0) { this.ruhe = 3; this.heilen(1); } },
  anziehen(n) { const r = RUESTUNG[n]; if (!r) return; S.ruestung[r.platz] = S.ruestung[r.platz] === n ? null : n; Ton.setzen(Blocks.byName.iron_block); Hud.herzen(); Speicher.offen = true; }
};

/* ===== 24. Pfeile, Kiesel, Schneebaelle ===== */
const Schuss = {
  list: [], pause: 0,
  clear() { for (const s of this.list) this.weg(s); this.list.length = 0; },
  weg(s) { Mobs.scene.remove(s.mesh); s.mesh.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); },
  los(n) {
    const w = WAFFEN[n]; if (this.pause > 0) return; if (w.mun && !(S.lager[w.mun] > 0)) { this.pause = 0.9; Hud.meldung(ding(w.mun).displayName + ' sind alle. Neue gibt es an der Werkbank.'); Ton.daneben(); return; }
    this.pause = w.pause; Hand.schwung = 1; if (w.mun) { S.lager[w.mun]--; Hud.leiste(); Speicher.offen = true; }
    const p = player, o = [p.x, p.y + p.eyeHeight + (p.sattel || 0), p.z]; let d = Player.richtung();
    // Kleine Zielhilfe: ein Monster fast in der Mitte wird getroffen
    let best = 0.985; for (const m of Monster.list) { const a = [m.x - o[0], m.y + m.h * 0.6 - o[1], m.z - o[2]], l = Math.hypot(...a); if (l > 26 || l < 0.5) continue; const c = (a[0] * d[0] + a[1] * d[1] + a[2] * d[2]) / l; if (c > best) { best = c; const t = l / w.v, b = [a[0], a[1] + 0.5 * w.g * t * t, a[2]], q = Math.hypot(...b); d = [b[0] / q, b[1] / q, b[2] / q]; } }
    const g = new THREE.Group(), kiste = (a, b, c, f, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(a, b, c), new THREE.MeshBasicMaterial({ color: f })); m.position.z = z; g.add(m); };
    if (w.mun === 'pfeil') { kiste(0.05, 0.05, 0.6, 0x9a6a3a, 0); kiste(0.09, 0.09, 0.12, 0xdfe4ea, 0.33); kiste(0.14, 0.02, 0.16, 0xd8231f, -0.25); kiste(0.02, 0.14, 0.16, 0xffffff, -0.25); } else kiste(0.16, 0.16, 0.16, n === 'schneeball' ? 0xf6fbff : 0x8f9298, 0);
    const s = { n, w, x: o[0] + d[0] * 0.4, y: o[1] - 0.1 + d[1] * 0.4, z: o[2] + d[2] * 0.4, vx: d[0] * w.v, vy: d[1] * w.v, vz: d[2] * w.v, zeit: 5, mesh: g }; Mobs.scene.add(g); this.list.push(s); if (this.list.length > 40) this.weg(this.list.shift()); Ton.schuss(w.mun === 'pfeil');
  },
  update(dt) {
    this.pause = Math.max(0, this.pause - dt);
    for (const s of this.list) {
      s.zeit -= dt;
      if (s.steckt) { if (s.w.mun === 'pfeil' && dist2(s.x, s.y, s.z, player.x, player.y + 0.8, player.z) < 3.2) { s.zeit = 0; S.lager.pfeil = (S.lager.pfeil || 0) + 1; Hud.leiste(); Ton.klick(); } continue; }
      s.vy -= s.w.g * dt; const v = Math.hypot(s.vx, s.vy, s.vz), d = [s.vx / v, s.vy / v, s.vz / v], l = v * dt, b = Ray.raycast(s.x, s.y, s.z, d[0], d[1], d[2], l), m = Monster.strahl([s.x, s.y, s.z], d, b ? b.dist : l, 0.4);
      if (m) { Monster.hauen(m.m, s.w.kraft, s.vx, s.vz, s.w.kalt); s.zeit = 0; if (s.w.mun === 'pfeil' && rng.chance(0.6)) { S.lager.pfeil++; Hud.leiste(); } continue; }
      if (b) { s.x = b.px - d[0] * 0.12; s.y = b.py - d[1] * 0.12; s.z = b.pz - d[2] * 0.12; this.gelandet(s, b); if (s.w.mun === 'pfeil') { s.steckt = true; s.zeit = 25; } else { s.zeit = 0; Particles.burst(s.x, s.y, s.z, 10, s.w.kalt ? [0.95, 0.98, 1] : [0.6, 0.6, 0.6], 2); } }
      else { s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; if (s.y < 0 || s.x < -20 || s.z < -20 || s.x > 84 || s.z > 84) s.zeit = 0; }
      s.mesh.position.set(s.x, s.y, s.z); s.mesh.rotation.order = 'YXZ'; s.mesh.rotation.set(-Math.asin(d[1]), Math.atan2(d[0], d[2]), 0);
    }
    if (this.list.some(s => s.zeit <= 0)) { for (const s of this.list) if (s.zeit <= 0) this.weg(s); this.list = this.list.filter(s => s.zeit > 0); }
  },
  gelandet(s, b) {
    const d = world.getDef(b.x, b.y, b.z);
    if (d.interactive === 'ziel') { const v = VORNE[world.getMeta(b.x, b.y, b.z) & 3], a = v[0] ? b.pz - b.z - 0.5 : b.px - b.x - 0.5, r = Math.hypot(a, b.py - b.y - 0.5); Particles.burst(b.px, b.py, b.pz, 24, [1, 0.8, 0.2], 3); if (r < 0.13) { Ton.kombo(); Hud.meldung('Volltreffer! Genau in die Mitte!'); } else { Ton.klick(); Hud.meldung(r < 0.3 ? 'Stark! Fast in der Mitte.' : 'Getroffen!', 1400); } }
    else if (d.interactive === 'puppe') Kampf.puppe(b.x, b.y, b.z, s.w.kraft); else Ton.klick();
  }
};

/* ===== 25. Zuschlagen und das, was man in der Hand sieht ===== */
const Kampf = {
  kraft(n) { return WAFFEN[n] && !WAFFEN[n].v ? WAFFEN[n].kraft : WERKZEUG[n] ? WERKZEUG[n].kraft : 2; },
  hieb(m) { // Schlag auf ein Monster
    const n = S.leiste[S.platz], w = WAFFEN[n]; Hand.schwung = 1; const dx = m.x - player.x, dz = m.z - player.z; Monster.hauen(m, this.kraft(n), dx, dz); if (w && w.rund) for (const o of Monster.list.slice()) if (o !== m && dist2(o.x, o.y, o.z, m.x, m.y, m.z) < 7) Monster.hauen(o, w.kraft * 0.6, o.x - player.x, o.z - player.z);
  },
  puppe(x, y, z, k) { Particles.burst(x + 0.5, y + 0.8, z + 0.5, 18, [0.9, 0.75, 0.3], 3); Ton.treffer(); Hud.meldung('Zack! Stärke ' + k, 900); }
};
const Hand = {
  gruppe: null, n: undefined, netze: new Map(), schwung: 0, wackel: 0,
  init(cam, scene) { scene.add(cam); this.gruppe = new THREE.Group(); cam.add(this.gruppe); },
  // Pixelbild mit Dicke: jeder Bildpunkt wird ein kleiner Klotz
  netz(n) {
    if (this.netze.has(n)) return this.netze.get(n); let m = null; const d = ding(n);
    if (d && d.block === null) {
      const cv = ProcTex.get(d.tex), N = cv.width, px = cv.getContext('2d').getImageData(0, 0, N, N).data, a = (x, y) => x < 0 || y < 0 || x >= N || y >= N ? 0 : px[(y * N + x) * 4 + 3], pos = [], col = [], t = 0.5 / N;
      const q = (v, c, s) => { for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...v[i]); col.push(c[0] * s, c[1] * s, c[2] * s); } };
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { if (!a(x, y)) continue; const i = (y * N + x) * 4, c = [px[i] / 255, px[i + 1] / 255, px[i + 2] / 255], x0 = x / N - 0.5, x1 = x0 + 1 / N, y1 = 0.5 - y / N, y0 = y1 - 1 / N; q([[x0, y0, t], [x1, y0, t], [x1, y1, t], [x0, y1, t]], c, 1); q([[x1, y0, -t], [x0, y0, -t], [x0, y1, -t], [x1, y1, -t]], c, 1); if (!a(x - 1, y)) q([[x0, y0, -t], [x0, y0, t], [x0, y1, t], [x0, y1, -t]], c, 0.7); if (!a(x + 1, y)) q([[x1, y0, t], [x1, y0, -t], [x1, y1, -t], [x1, y1, t]], c, 0.7); if (!a(x, y - 1)) q([[x0, y1, t], [x1, y1, t], [x1, y1, -t], [x0, y1, -t]], c, 0.85); if (!a(x, y + 1)) q([[x0, y0, -t], [x1, y0, -t], [x1, y0, t], [x0, y0, t]], c, 0.6); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })); const lang = WAFFEN[n] && !WAFFEN[n].mun || WERKZEUG[n]; m.rotation.set(0.1, Math.PI - 0.6, lang ? 0.15 : 0); m.scale.setScalar(lang ? 1.15 : 0.8);
    } else if (d) { const i = new Image(), t = new THREE.Texture(i); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; i.onload = () => { t.needsUpdate = true; }; i.src = Atlas.getIcon(n); m = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.85), new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: 0.4, fog: false })); }
    if (m) { m.frustumCulled = false; m.renderOrder = 5; } this.netze.set(n, m); return m;
  },
  update(dt, da) {
    const g = this.gruppe, n = S.leiste[S.platz], hat = n && (istFrei.has(n) || S.lager[n] > 0) ? n : null; g.visible = da; if (!da) return;
    if (hat !== this.n) { this.n = hat; while (g.children.length) g.remove(g.children[0]); const m = hat && this.netz(hat); if (m) g.add(m); this.hoch = 0; }
    this.schwung = Math.max(0, this.schwung - dt * 4.2); this.hoch = Math.min(1, (this.hoch || 0) + dt * 6); const v = Math.hypot(player.vx, player.vz); if (player.onGround) this.wackel += dt * v * 1.7;
    const s = Math.sin(this.schwung * Math.PI), k = 0.25, asp = Game.camera.aspect, x = Math.min(0.46, 0.3 * asp), wx = Math.sin(this.wackel) * 0.018 * Math.min(1, v), wy = Math.abs(Math.cos(this.wackel)) * 0.018 * Math.min(1, v);
    g.position.set((x - s * 0.24 + wx) * k, (-0.27 - (1 - this.hoch) * 0.4 + s * 0.08 + wy) * k, (-0.72 - s * 0.12) * k); g.rotation.set(-s * 0.9, s * 0.35, s * 0.5); g.scale.setScalar(0.3 * k * clamp(asp, 0.62, 1));
    const l = clamp(Math.max(world.getBlockLight(floor(player.x), floor(player.y + 1), floor(player.z)), world.getSky(floor(player.x), floor(player.y + 1), floor(player.z)) * Sky.hell) / 15, 0, 1), m = g.children[0]; if (m) m.material.color.setScalar(0.3 + 0.7 * l);
  }
};

/* ===== 26. Addons vom Marktplatz: Begleiter, die hinterherlaufen ===== */
const ADDONS = {
  schnappi: { name: 'Schnee\u00adschnappi', preis: 100, dazu: 'Kleiner Schnee-Schnapper, der dir folgt', farbe: '#f4f8ff', sagt: 'Schnapp! Schnapp!' },
  drache: { name: 'Mini-Drache', preis: 120, dazu: 'Flattert neben dir her', farbe: '#7b4fd0', sagt: 'Fauch!' },
  robo: { name: 'Robo-Kumpel', preis: 80, dazu: 'Rollt und piept hinterher', farbe: '#9fb0c2', sagt: 'Piep piep!' }
};
const Begleiter = {
  t: null, netz: null, teile: null, p: null, uhr: 0,
  weg() { if (this.netz) Mobs.weg({ mesh: this.netz }); this.netz = this.p = this.t = null; },
  bauen(t) {
    const g = new THREE.Group(), box = Mobs.box.bind(Mobs), f = ADDONS[t].farbe, fl = [];
    const augen = (y, z, c) => { for (const x of [-2, 2]) box(g, 1.6, 1.6, 0.6, x, y, z, c); };
    if (t === 'schnappi') { box(g, 10, 7, 10, 0, 6, 0, f); box(g, 9, 4, 9, 0, 13, -0.5, f); augen(14.5, -5.2, '#16202c'); box(g, 7, 2, 4, 0, 10.5, -6, '#ff8a1f'); fl.push(box(g, 7, 1.5, 4, 0, 8, -6, '#e8701a')); box(g, 6, 2, 6, 0, 16, 0, '#d8231f'); for (const x of [-3, 3]) box(g, 3, 3, 4, x, 1.5, -1, '#ff8a1f'); }
    else if (t === 'drache') { box(g, 7, 7, 10, 0, 8, 0, f); box(g, 6, 6, 6, 0, 13, -6, f); augen(14, -9.2, '#ffe14a'); box(g, 2, 2, 8, 0, 8, 8, '#5d37a8'); for (const x of [-7, 7]) fl.push(box(g, 7, 1, 6, x, 11, 0, '#b08cff')); for (const x of [-2, 2]) box(g, 1.2, 3, 1.2, x, 17, -5, '#ffe14a'); }
    else { box(g, 9, 8, 7, 0, 7, 0, f); box(g, 7, 6, 6, 0, 14.5, 0, '#c9d6e3'); augen(15, -3.2, '#19c6ff'); box(g, 1, 4, 1, 0, 19, 0, '#55606c'); box(g, 2, 2, 2, 0, 21.5, 0, '#d8231f'); for (const x of [-4, 4]) box(g, 2, 4, 8, x, 2, 0, '#2b2d33'); for (const x of [-6, 6]) fl.push(box(g, 2, 6, 2, x, 8, 0, '#8494a6')); }
    g.rotation.order = 'YXZ'; this.netz = g; this.teile = fl; this.t = t; this.uhr = 0; this.p = null; Mobs.scene.add(g);
  },
  update(dt) {
    const t = S.begleiter; if (t !== this.t) { this.weg(); if (ADDONS[t]) this.bauen(t); } if (!this.netz) return;
    const r = Player.richtung(), l = Math.hypot(r[0], r[2]) || 1;
    // Ziel: schraeg vorne links, damit man ihn sieht
    const zx = player.x + (r[0] * 1.9 + r[2] * 1.1) / l, zz = player.z + (r[2] * 1.9 - r[0] * 1.1) / l, zy = player.y + (t === 'drache' ? 0.8 : 0);
    if (!this.p || Math.hypot(zx - this.p.x, zz - this.p.z) > 14) this.p = { x: zx, y: zy, z: zz };
    const p = this.p, k = 1 - Math.exp(-2.5 * dt), weit = Math.hypot(zx - p.x, zz - p.z); p.x += (zx - p.x) * k; p.z += (zz - p.z) * k; p.y += (zy - p.y) * Math.min(1, dt * 6); this.uhr += dt;
    const hops = t === 'schnappi' && weit > 0.3 ? Math.abs(Math.sin(this.uhr * 9)) * 0.25 : t === 'drache' ? Math.sin(this.uhr * 3) * 0.15 : 0;
    this.netz.position.set(p.x, p.y + hops, p.z); this.netz.rotation.y = Math.atan2(p.x - player.x, p.z - player.z);
    this.teile.forEach((f, i) => { if (t === 'drache') f.rotation.z = Math.sin(this.uhr * 10) * 0.5 * (i ? -1 : 1); else if (t === 'schnappi') f.rotation.x = -Math.max(0, Math.sin(this.uhr * 6)) * 0.5; else f.rotation.x = Math.sin(this.uhr * 5 + i * 3) * 0.4; });
  },
  karten(h) {
    h.innerHTML = '';
    for (const id of Object.keys(ADDONS)) {
      const a = ADDONS[id], hat = !!S.addons[id], da = S.begleiter === id, fehlt = hat || Admin.an.coins ? 0 : a.preis - S.coins;
      const k = el('div', 'ware' + (fehlt > 0 ? ' teuer' : ''), `<div class="bild"><span style="display:block;width:34px;height:34px;border-radius:9px;border:3px solid #16202c;background:${a.farbe}"></span></div><div class="was"><b>${a.name}</b><span>${a.dazu}</span>${da ? '<em>Ist bei dir</em>' : hat ? '<em>Gehört dir</em>' : ''}</div>`);
      const b = el('button', 'kauf', da ? 'Heimschicken' : hat ? 'Mitnehmen' : `${fehlt > 0 ? `<small>noch ${fehlt}</small>` : ''}${icon('coin')}${a.preis}`); b.setAttribute('aria-label', a.name);
      b.onclick = () => {
        if (!S.addons[id]) { if (!Admin.an.coins) { if (S.coins < a.preis) { Ton.daneben(); Laden.spruch(`Da fehlen noch ${a.preis - S.coins} Coins. Der Tresor wartet!`); return; } S.coins -= a.preis; } S.addons[id] = true; S.begleiter = id; Ton.muenze(); Laden.spruch(a.sagt); }
        else { S.begleiter = da ? null : id; Ton.klick(); Laden.spruch(da ? 'Bis später!' : a.sagt); }
        Hud.coins(); Speicher.offen = true; this.karten(h);
      };
      k.appendChild(b); h.appendChild(k);
    }
  }
};
