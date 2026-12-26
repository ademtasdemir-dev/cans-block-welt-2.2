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
