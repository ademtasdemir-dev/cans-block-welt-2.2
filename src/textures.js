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
