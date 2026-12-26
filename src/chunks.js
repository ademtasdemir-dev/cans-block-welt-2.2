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
