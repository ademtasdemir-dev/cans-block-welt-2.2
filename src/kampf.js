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
