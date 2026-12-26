# Baut src/engine.js aus dem Original voxelcraft-main/index.html (MIT) - nur die benoetigten Systeme
import re
L=open('ref/vc.html',encoding='utf-8').read().split('\n')
def between(a,b,start=0):
    i=next(k for k in range(start,len(L)) if L[k].startswith(a)); j=next(k for k in range(i+1,len(L)) if L[k].startswith(b)); return '\n'.join(L[i:j])
def rep(s,a,b,n=1):
    assert s.count(a)>=1,(a[:80]); return s.replace(a,b) if n==0 else s.replace(a,b,n)
out=[]
# 1 Utilities
u=between("// ---- World constants","/* ====")
u=rep(u,"const CHUNK_H = 128;           // world height","const CHUNK_H = 64;            // Welthoehe (Original 128, fuer Tablets halbiert)")
u=rep(u,"const CHUNK_VOL = CHUNK_W * CHUNK_W * CHUNK_H;","const CHUNK_VOL = CHUNK_W * CHUNK_W * 128; // Index-Layout des Originals bleibt (7 Bit fuer y)")
u=rep(u,"const SEA_LEVEL = 62;","const SEA_LEVEL = 20;")
u=rep(u,"const DAY_LENGTH = 24000;      // ticks per day (20 real minutes)","const DAY_LENGTH = 24000;")
out.append("/* ===== 1. Hilfen ===== */\n"+u)
# 2 Registry
r=between("// Face index order everywhere","// ---- Drop helper functions")
out.append("/* ===== 2. Block-Verzeichnis ===== */\n"+r)
out.append(open('src/blocks.js',encoding='utf-8').read())
# 4 Texturen
t=between("const C = (hex)","// ---- Items ----",)
pass
t=re.sub(r"function (pile|gem|ingot|meat)\(.*\n","",t)
drop="furnace_front_xx spawner fire_0 grass_block_snow oak_door_xx".split()
keep=[]; 
for ln in t.split('\n'):
    m=re.match(r"G\.(\w+) =",ln)
    if m and m.group(1) in drop: continue
    keep.append(ln)
t='\n'.join(keep)
it=[ln for ln in between("// ---- Items ----","const ProcTex").split('\n') if re.match(r"(G\.(egg|wheat|wheat_seeds|bread|bucket|shears|apple|carrot|melon_slice|snowball|arrow|bow) =|for \(const tier of)",ln)]
assert len(it)==13,len(it)
t+='\n'+'\n'.join(it)
out.append("/* ===== 4. Gemalte Texturen ===== */\n"+t+"\n"+open('src/textures.js',encoding='utf-8').read()+"\n"+rep(between("const ProcTex","/* ===="),"new Pix(name)","new Pix(name, name.startsWith('noppe_') ? 32 : 16)")+"\n")
# 5 Atlas
a=between("const TINTS","/* ---- Resource pack loader")
a=rep(a,"let src = this.packImages.get(name) || ProcTex.get(name);","let src = ProcTex.get(name);")
a=re.sub(r"    if \(this\.packImages\.size\) \{.*?\n    \}\n","",a,flags=re.S)
a=re.sub(r"  packImages: .*\n","",a)
a=a.replace("// Pick the tile resolution from the pack (mode of image widths, capped at 128).\n","").replace("let res = 16;","const res = 32; // 16er-Pixelbilder verdoppelt, Noppen in 32").replace("tileRes: 16,","tileRes: 32,")
a=rep(a,"    if (block && block.icon === 'cube') {","    if (block && block.icon === 'moebel') this.moebelBild(ctx, block);\n    else if (block && block.icon === 'cube') {")
a=rep(a,"  // Inventory icon as a data URL",r"""  // Bild eines Moebels: Kaestchen schraeg von vorne, automatisch eingepasst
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

  // Inventory icon as a data URL""")
out.append("/* ===== 5. Textur-Atlas ===== */\n"+a)
# 6 Welt
w=between("const SET_SILENT","/* ====")
out.append("/* ===== 6. Welt-Speicher ===== */\n"+w)
out.append(open('src/insel.js',encoding='utf-8').read())
# 8 Licht
out.append("/* ===== 8. Licht ===== */\n"+between("const Lighting = {","/* ===="))
# 9 Mesher
m=between("const FACE_SHADE","/* ====")
for case in ("'fire'",):
    m,n=re.subn(r"      case "+case+r":.*?(?=      case ')","",m,count=1,flags=re.S); assert n==1,case
m=rep(m,"""        for (let y = 0; y < CHUNK_H; y++) { const p = p0 + (y + 1) * PZ; pb[p] = 0; pm[p] = 0; ps[p] = 15; pl[p] = 0; }""",
"""        // Ausserhalb der Insel: offenes Meer, damit am Rand keine Waende entstehen
        for (let y = 0; y < CHUNK_H; y++) { const p = p0 + (y + 1) * PZ; pb[p] = y <= SEA_FLOOR ? B.sand : y <= SEA_LEVEL ? B.water : 0; pm[p] = 0; ps[p] = y > SEA_LEVEL ? 15 : Math.max(1, 15 - 2 * (SEA_LEVEL + 1 - y)); pl[p] = 0; }""")
m=rep(m,"float br = 0.035 + 0.965 * (l * l * 0.55 + l * 0.45);","float br = 0.13 + 0.87 * pow(l, 0.85);\n  float warm = smoothstep(sky - 0.05, sky + 0.35, vLight.y);")
m=rep(m,"vec3 col = tex.rgb * vTint * br;","vec3 col = tex.rgb * vTint * br * mix(vec3(1.0), vec3(1.14, 1.0, 0.80), warm);")
m=rep(m,"    case 'cube': return null;","    case 'cube': return null;\n    case 'moebel': { const k = def.kollM || (def.kollM = [0, 1, 2, 3].map(r => def.koll.map(b => drehe(b, r).map(v => v / 16)))); return k[meta & 3]; }")
m=rep(m,"      case 'torch': {","""      case 'moebel': {
        const r = meta & 3, vf = FACING_FACE[r];
        for (const t of (meta & 4) && def.teile2 ? def.teile2 : def.teile) { const i = Atlas.index(t[6]), l = [i, i, i, i, i, i]; if (t[7]) l[vf] = Atlas.index(t[7]); this.emitBox(b, x, y, z, drehe(t, r), l, cl, WHITE_RGB, false, null); }
        break;
      }
      case 'torch': {""")
out.append("/* ===== 9. Netz-Bau (Greedy Meshing, Shader) ===== */\n"+m)
out.append(open('src/chunks.js',encoding='utf-8').read())
# 11 Physik
out.append("/* ===== 11. Physik ===== */\n"+between("const Physics = {","/* ---- Input"))
# 12 Strahl
rb=between("function rayBox","// ---- Item use behaviours")
i=next(k for k in range(len(L)) if L[k].startswith("  // Voxel DDA raycast.")); j=next(k for k in range(i,len(L)) if L[k].startswith("  update(dt) {"))
rc='\n'.join(L[i:j]).rstrip().rstrip(',')
out.append("/* ===== 12. Zielstrahl ===== */\n"+rb+"\nconst Ray = {\n"+rc+"\n};\n")
# 14 Partikel
p=between("const Particles = {","const Entities")
p=rep(p,"MAX: 4000","MAX: 900")
out.append("/* ===== 14. Partikel ===== */\n"+re.sub(r"/\* ---- .*","",p,flags=re.S))
# 16 Wasser
f=between("const Fluids = {","/* ---- Fire")
f=re.sub(r"for \(const dr of blockDrops\(.*?\}\); \}","void nd; }",f)
out.append("/* ===== 16. Fliessendes Wasser ===== */\nconst TICK_FLUID = 0, TICK_FALL = 1, TICK_REDSTONE = 2, TICK_WACHSEN = 3;\n"+f)
rs=between("const Redstone = {","/* ====",next(k for k in range(len(L)) if L[k].startswith("const Redstone")))
rs=rep(rs,"Interaction.breakBlock(x, y, z, true, null)","Interaction.abbauen(x, y, z, true)",0); rs=rep(rs,"Entities.spawnTNT(x + 0.5, y, z + 0.5)","Rumms.zuenden(x, y, z)")
out.append("/* ===== 17. Strom (Schalter, Kabel, Lampen) ===== */\n"+rs)
wt=between("const Weather = {","/* ====")
wt=re.sub(r"  toggle\(\).*\n","",wt); wt=re.sub(r"  tick\(\) \{ if \(--this\.timer.*\n","",wt)
a0=wt.index("    const bio ="); a1=wt.index("    this.points.material =")
wt=wt[:a0]+"""    const target = E.wetter === 'sonne' ? 0 : 1; if (target) this.snowMode = E.wetter === 'schnee';
    this.amount += (target - this.amount) * Math.min(1, dt * 0.8);
"""+wt[a1:]
wt=rep(wt,"N: 1400","N: 900"); wt=rep(wt,"size: 0.08, transparent: true, opacity: 0.7","size: 0.15, transparent: true, opacity: 0.85"); wt=rep(wt,"size: 0.14, transparent","size: 0.2, transparent")
out.append("/* ===== 18. Wetter ===== */\n"+wt)
out.append(open('src/tiere.js',encoding='utf-8').read())
out.append(open('src/kampf.js',encoding='utf-8').read())
s='\n'.join(out)
open('src/engine.js','w',encoding='utf-8').write(s)
print(len(s)); print(re.findall(r".*void nd;.*",s)[0][:300])
