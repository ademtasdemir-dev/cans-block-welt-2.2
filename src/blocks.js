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
