# Prueft Werkbank, Waffen, Ruestung, Werkzeug, Moebel, Betten, Monster, Aufgabenkapitel
import asyncio,json
from lib import spiel
ok=bad=0
def T(n,c,x=''):
    global ok,bad
    if c: ok+=1
    else: bad+=1
    print(('OK  ' if c else 'FEHLER ')+n,x)
PL="""window.platz=(b)=>{for(let y=24;y<40;y++)for(let x=18;x<32;x++)for(let z=18;z<33;z++)if(!Fest.get(x,y,z))world.setBlock(x,y,z,0);for(let x=18;x<32;x++)for(let z=18;z<33;z++)if(!Fest.get(x,23,z))world.setBlock(x,23,z,b||B.grass_block)};
window.hand=(n,k)=>{S.leiste[0]=n;S.platz=0;if(k!==undefined)S.lager[n]=k;Hud.leiste()};window.nutz=(x,y,z,f)=>{Interaction.tier=null;Interaction.monster=null;Interaction.ziel=null;Interaction.benutzen({x,y,z,face:f})};platz();Mobs.clear();Monster.uhr=1e9;"""
async def m():
    async with spiel() as g:
        E=g.evaluate; W=g.wait_for_timeout
        # --- Katalog
        T('Jede Sache im Spiel steht an der Werkbank',await E("SPEZIAL.filter(n=>!KATALOG.some(w=>!w.kraft&&n in Laden.inhalt(w)))")==[]); T('Preise 30 bis 120',await E("KATALOG.every(w=>w.preis>=30&&w.preis<=120)"),await E("KATALOG.length")); T('Jeder Eintrag hat einen Reiter und Text',await E("KATALOG.filter(w=>!Werkbank.NAMEN[w.art]||!w.name||!w.dazu||/undefined/.test(w.name+w.dazu)).map(w=>w.id)")==[])
        T('Keine doppelten Namen',await E("(()=>{const n=[...FREI,...SPEZIAL].map(x=>ding(x).displayName);return n.filter((x,i)=>n.indexOf(x)!==i)})()")==[])
        await E("S.coins=0;S.geloest=0"); await g.keyboard.press('KeyB'); await W(100); T('Werkbank mit Taste B',await E("Ui.offen")=='werkbank'); await g.locator('#w-liste .kauf').first.click(); T('Ohne Coins kein Kauf',await E("S.coins===0&&!S.lager.schwert_holz") and 'fehlen noch 30' in await g.inner_text('#w-text'))
        await E("S.coins=99999;Werkbank.malen()"); n=0; summe=0
        for r in ('Waffen','Rüstung','Werkzeug','Möbel','Wohnen','Essen & Tränke','Blöcke','Technik','Tiere'):
            await g.locator('#w-reiter button',has_text=r).click(); k=g.locator('#w-liste .ware'); z=await k.count(); ids=await E("KATALOG.filter(w=>w.art===Werkbank.seite).map(w=>[w.name,w.preis])")
            for i in range(z):
                v=await E("S.coins"); await k.nth(i).locator('.kauf').click(); 
                if v-await E("S.coins")!=ids[i][1]: T('Kauf '+ids[i][0],False)
                n+=1; summe+=ids[i][1]
            b=await E("[...document.querySelectorAll('#w-liste .ware')].filter(e=>{const w=e.querySelector('.was').getBoundingClientRect(),k=e.querySelector('.kauf');return e.scrollWidth>e.clientWidth+1||(k&&w.right>k.getBoundingClientRect().left+1)}).length"); T('Reiter '+r,z>0 and b==0,(z,b))
        T('Alles gekauft',n==await E("KATALOG.length") and 99999-await E("S.coins")==summe,(n,summe)); T('Alles liegt jetzt im Besitz',await E("SPEZIAL.filter(n=>!(S.lager[n]>0))")==[]); await g.locator('#w-reiter button',has_text='Waffen').click(); T('Gekaufte Waffen gibt es nur einmal',await g.locator('#w-liste .kauf').count()==4,await g.locator('#w-liste .kauf').count())
        T('Beste Ruestung ist an',await E("Object.values(S.ruestung).join()")=='helm_diamant,brust_diamant,hose_diamant,stiefel_diamant,schild',await E("Leben.schutz()")); await E("Ui.zu()")
        await E(PL)
        # --- Moebel: setzen in alle vier Richtungen, benutzen, abbauen
        f=await E("""(()=>{const f=[];for(const n of MOEBEL)for(let r=0;r<4;r++){platz();hand(n,5);Player.setzen([25.5,24.01,25.5,[0,-Math.PI/2,Math.PI,Math.PI/2][r],0]);const z=[[25,22],[28,25],[25,28],[22,25]][r];nutz(z[0],23,z[1],2);if(world.getBlock(z[0],24,z[1])!==B[n]){f.push(n+' setzen '+r);continue}if(S.lager[n]!==4)f.push(n+' zahl');const bett=/^bett/.test(n);let c=0;for(let x=18;x<32;x++)for(let q=18;q<33;q++)if(world.getBlock(x,24,q)===B[n])c++;if(c!==(bett?2:1))f.push(n+' teile '+c);Interaction.abbauen(z[0],24,z[1]);for(let x=18;x<32;x++)for(let q=18;q<33;q++)if(world.getBlock(x,24,q)===B[n])f.push(n+' rest '+r);if(S.lager[n]!==5)f.push(n+' zurueck '+S.lager[n])}return f})()"""); T('Alle Moebel: setzen, drehen, abbauen',f==[],f[:6])
        await E("platz();hand('bett_rot',2);Player.setzen([25.5,24.01,25.5,Math.PI,0]);nutz(25,23,28,2);Interaction.abbauen(25,24,29)"); T('Kopfende abbauen nimmt ganzes Bett, gibt eins zurueck',await E("[world.getBlock(25,24,28),S.lager.bett_rot]")==[0,2])
        await E("world.setBlock(25,24,29,B.stone);nutz(25,23,28,2)"); T('Bett ohne Platz wird abgelehnt',await E("world.getBlock(25,24,28)")==0)
        await E("platz();for(const [i,n] of ['stuhl','fernseher','klavier','toilette','kuehlschrank','herd','spuele','computer','kamin','pokal','badewanne','sofa','sessel','waschbecken'].entries())world.setBlock(18+(i%7)*2,24,26+(i/7|0)*3,B[n],2)")
        await E("Player.setzen([24.5,24.01,24.5,Math.PI,0]);nutz(18,24,26,5)"); await W(500); T('Hinsetzen',await E("!!player.sitzt&&Math.abs(player.x-18.5)<.01")); await g.keyboard.down('KeyW'); await W(400); await g.keyboard.up('KeyW'); T('Aufstehen',await E("!player.sitzt&&!Physics.intersects(player)"))
        await E("nutz(20,24,26,5)"); T('Fernseher an',await E("world.getMeta(20,24,26)")==6); 
        r=await E("(()=>{const f=[];for(const [x,z] of [[22,26],[24,26],[26,26],[28,26],[30,26],[18,29],[20,29],[22,29],[30,29]]){$('meldung').textContent='';Interaction.note=0;nutz(x,24,z,5);if(!$('meldung').textContent)f.push(x+','+z+Blocks.byId[world.getBlock(x,24,z)].name)}return f})()"); T('Alle Geraete antworten',r==[],r); await E("nutz(24,24,29,5)"); await W(200); T('Badewanne',await E("!!player.sitzt")); await E("player.sitzt=null")
        await E("platz();world.setBlock(25,24,25,B.trampolin);Player.setzen([25.5,27,25.5,0,0])"); hm=0; await W(500)
        for _ in range(25): await W(40); hm=max(hm,await E("player.y"))
        T('Trampolin federt',hm>25.6,hm)
        # --- Schlafen
        await E("platz();world.setBlock(25,24,28,B.bett_blau,2);world.setBlock(25,24,29,B.bett_blau,6);Player.setzen([25.5,24.01,26.5,Math.PI,0]);Sky.time=5000;nutz(25,24,28,2)"); T('Tags: Bett wird Zuhause',await E("S.bett.length===7&&Sky.time<5100"))
        await E("Sky.time=17000;S.herz=6;nutz(25,24,28,2)"); await W(600); await g.screenshot(path='shots/schlaf.png'); await W(2600); T('Nachts: schlafen bis morgens, Herzen voll',await E("Sky.time<2000&&S.herz===20&&!player.schlaeft"),await E("[Sky.time,S.herz]"))
        # --- Monster
        await E("Player.setzen([25.5,24.01,21.5,Math.PI,-.1]);S.herz=20;Sky.time=17500"); await W(400)
        for w,t,schl in (('schwert_holz','schleim',3),('schwert_diamant','klotz',3),('axt_gold','spuk',2)):
            await E(f"Monster.clear();hand('{w}',1);window.m0=Monster.neu('{t}',25.5,24.1,24.2);m0.def=Object.assign({{}},m0.def,{{speed:0,stoss:0}})"); k=await E("Kampf.kraft(S.leiste[0])"); l=await E("m0.leben"); b0=await E("S.besiegt||0"); c0=await E("S.coins"); a=0
            for _ in range(9):
                await E("m0.x=25.5;m0.z=24.2;m0.y=24.05;m0.vx=m0.vz=m0.vy=0;Player.setzen([25.5,24.01,21.8,Math.PI,-.25])"); await W(120); await g.mouse.down(); await W(40); await g.mouse.up(); a+=1; await W(500)
                if await E("Monster.list.length")==0: break
            T(f'{t} mit {w} besiegt',await E("Monster.list.length")==0 and await E("S.besiegt")==b0+1,(a,'Schlaege')); T('Monster geben Funde, keine Coins',await E("S.coins")==c0)
        for w in ('bogen','armbrust','schleuder','schneeball'):
            await E(f"Monster.clear();Schuss.clear();hand('{w}',S.lager['{w}']||5);S.lager.pfeil=10;Player.setzen([21.5,24.01,19.5,Math.PI,-.02]);window.m0=Monster.neu('schleim',21.5,24.1,27);m0.def=Object.assign({{}},m0.def,{{speed:0,stoss:0}});m0.hops=1e9;window.l0=m0.leben"); await W(250); await g.mouse.down(); await W(40); await g.mouse.up(); await W(900); T(w+' trifft',await E("Monster.list.length===0||Monster.list[0].leben<l0"),await E("[S.lager.pfeil,Monster.list[0]&&Monster.list[0].leben]"))
        await E("Monster.clear();S.lager.pfeil=0;hand('bogen',1)"); await W(700); await g.mouse.down(); await W(40); await g.mouse.up(); await W(150); T('Ohne Pfeile: Hinweis','alle' in await g.inner_text('#meldung') and await E("Schuss.list.length")==0)
        await E("world.setBlock(25,25,26,B.zielscheibe,2);S.lager.pfeil=3;Player.setzen([25.5,24.01,21.5,Math.PI,-.02]);Schuss.pause=0"); await W(300); await g.mouse.down(); await W(40); await g.mouse.up(); await W(500); T('Zielscheibe',await g.inner_text('#meldung') in ('Volltreffer! Genau in die Mitte!','Stark! Fast in der Mitte.','Getroffen!'),await g.inner_text('#meldung')); await E("Player.setzen([25.5,24.01,24.6,Math.PI,0])"); await W(400); T('Pfeil wieder eingesammelt',await E("S.lager.pfeil")==3)
        await E("platz();world.setBlock(25,24,24,B.puppe,2);hand('schwert_eisen',1);Player.setzen([25.5,24.01,22,Math.PI,-.4])"); await W(400); await g.mouse.down(); await W(40); await g.mouse.up(); await W(200); T('Uebungspuppe',await E("world.getBlock(25,24,24)===B.puppe") and 'Stärke 7' in await g.inner_text('#meldung'))
        # Treffer auf Can, Ruestung hilft, Ausruhen kostet nichts
        await E("platz();S.herz=20;Leben.sicher=0;S.ruestung={kopf:null,brust:null,beine:null,fuesse:null,schild:null};Leben.treffer(5,{x:25,z:30})"); a=await E("S.herz"); await E("S.herz=20;Leben.sicher=0;S.ruestung={kopf:'helm_diamant',brust:'brust_diamant',beine:'hose_diamant',fuesse:'stiefel_diamant',schild:'schild'};Leben.treffer(5,{x:25,z:30})"); b=await E("S.herz"); T('Ruestung schuetzt',a==15 and b==19,(a,b)); 
        v=await E("JSON.stringify([S.coins,S.lager])"); await E("world.setBlock(25,24,28,B.bett_blau,2);world.setBlock(25,24,29,B.bett_blau,6);S.herz=1;Leben.sicher=0;Leben.treffer(5,{x:25,z:30})"); T('Herzen leer: ausruhen am Bett, nichts verloren',await E("S.herz===20&&Math.hypot(player.x-25.5,player.z-26.5)<2") and v==await E("JSON.stringify([S.coins,S.lager])")); await E("world.setBlock(25,24,28,0);world.setBlock(25,24,29,0);S.herz=1;Leben.sicher=0;Leben.treffer(5,{x:25,z:30})"); T('ohne Bett: an der Huette',await E("Math.hypot(player.x-32.5,player.z-20.5)<1"))
        await E("S.herz=10;hand('apfel',2)"); await E("nutz(25,23,25,2)"); T('Apfel gibt 2 Herzen',await E("[S.herz,S.lager.apfel]")==[14,1]); await E("S.herz=20;Interaction.warten=0;nutz(25,23,25,2)"); T('Voll: Essen bleibt',await E("S.lager.apfel")==1); await E("S.herz=3;hand('herztrank',1);nutz(25,23,25,2)"); T('Herz-Trank',await E("S.herz")==20); await E("S.herz=10;Leben.ruhe=0"); await W(300); T('Herzen wachsen nach',await E("S.herz")==11); await E("S.herz=20")
        # Wann kommen Monster?
        await E("Monster.clear();S.herz=20;Player.setzen([20.5,world.getHeight(20,20)+.01,20.5,0,0]);Sky.time=6000"); await W(300); T('Tags kommt keins',await E("(()=>{for(let i=0;i<40;i++)Monster.suchen();return Monster.list.length})()")==0)
        await E("Sky.time=18000"); await W(300); T('Nachts kommen welche',await E("(()=>{for(let i=0;i<60;i++)if(Monster.list.length<5)Monster.suchen();return Monster.list.length})()")>=1); T('nicht an der Huette',await E("Monster.list.every(m=>!(Math.abs(m.x-32)<8&&m.z>26&&m.z<46))")); d=await E("Math.min(...Monster.list.map(m=>Math.hypot(m.x-player.x,m.z-player.z)))"); await W(4000); await E("Sky.time=6000"); await W(600); T('Morgens verpuffen sie',await E("Monster.list.length")==0,d)
        await E("Sky.time=18000"); await W(200); await E("for(let i=0;i<60;i++)if(Monster.list.length<3)Monster.suchen();E.monster=false"); await W(200); T('Menue: Monster aus',await E("Monster.list.length")==0); await E("E.monster=true;window.sl=S.lager;S.lager={};for(let i=0;i<30;i++)Monster.tick()"); T('Ohne Waffe keine Monster',await E("Monster.list.length")==0); await E("S.lager=sl;Sky.time=4000")
        await E("Monster.uhr=1e9;Mobs.clear();platz();window.sch=Mobs.spawnMob('pig',25.5,24.1,23.5);sch.def=Object.assign({},sch.def,{speed:0});hand('schwert_diamant',1);Player.setzen([25.5,24.01,21.6,Math.PI,-.45])"); await W(300); await E("sch.x=25.5;sch.z=23.5"); await W(60); await g.mouse.down(); await W(40); await g.mouse.up(); await W(150); T('Tieren passiert nichts',await E("Mobs.list.length===1") and 'gestreichelt' in await g.inner_text('#meldung')); await E("Mobs.clear()")
        # --- Werkzeug
        for w,b,n in (('spitz_holz','stone',1),('spitz_eisen','stone',3),('spitz_gold','stone',5),('spitzhacke','stone',9),('schaufel_eisen','dirt',3),('schaufel_diamant','dirt',9),('spitz_gold','oak_planks',1)):
            await E(f"platz();for(let x=23;x<28;x++)for(let y=24;y<29;y++)world.setBlock(x,y,30,B.{b});hand('{w}',1);Player.setzen([25.5,24.01,27.5,Math.PI,0])"); await W(250); await g.mouse.down(); await W(40); await g.mouse.up(); await W(800); z=await E("(()=>{let n=0;for(let x=23;x<28;x++)for(let y=24;y<29;y++)if(!world.getBlock(x,y,30))n++;return n})()"); T(f'{w} an {b}: {n}',z==n,z)
        for w,st in (('axt_eisen',1),('axt_gold',2),('axt_diamant',3)):
            await E(f"platz();Insel.baum(25,27,'oak',new Rand('t'));for(let x=22;x<29;x++)for(let z=24;z<27;z++)for(const y of [25,26])world.setBlock(x,y,z,0);for(const c of world.chunks.values())c.dirty=true;hand('{w}',1);Player.setzen([25.5,24.01,24.5,Math.PI,-.45])"); await W(500); v=await E("(()=>{let l=0,b=0;for(let x=20;x<31;x++)for(let y=24;y<38;y++)for(let z=22;z<33;z++){const i=world.getBlock(x,y,z);if(i===B.oak_log)l++;if(i===B.oak_leaves)b++}return [l,b]})()"); await g.mouse.down(); await W(40); await g.mouse.up(); await W(900); q=await E("(()=>{let l=0,b=0;for(let x=20;x<31;x++)for(let y=24;y<38;y++)for(let z=22;z<33;z++){const i=world.getBlock(x,y,z);if(i===B.oak_log)l++;if(i===B.oak_leaves)b++}return [l,b,world.getBlock(25,24,27)===B.oak_sapling]})()"); T(w+' faellt Baum',v[0]>=4 and q[0]==0 and (st==1 or q[1]<v[1]*.2) and q[2]==(st==3),(v,q))
        await E("platz();for(let y=24;y<28;y++)world.setBlock(25,y,27,B.oak_log);hand('axt_diamant',1)"); await W(300); await g.mouse.down(); await W(40); await g.mouse.up(); await W(700); T('Balken ohne Blaetter: nur einer faellt',await E("[24,25,26,27].filter(y=>world.getBlock(25,y,27)===B.oak_log).length")==3)
        for w,n in (('hacke_stein',3),('hacke_gold',5),('hacke_diamant',9)):
            await E(f"platz();hand('{w}',1);nutz(25,23,26,2)"); z=await E("(()=>{let n=0;for(let x=22;x<29;x++)for(let z=23;z<30;z++)if(world.getBlock(x,23,z)===B.farmland)n++;return n})()"); T(w,z==n,z)
        # --- Ruestung im Rucksack
        await E("S.ruestung.kopf=null;Rucksack.seite='ruestung';Ui.auf('rucksack')"); await g.locator('#r-inhalt .kachel',has_text='Gold-Helm').click(); T('Anziehen',await E("S.ruestung.kopf")=='helm_gold'); await g.locator('#r-inhalt .kachel',has_text='Gold-Helm').click(); T('Ausziehen',await E("S.ruestung.kopf")==None); await E("Ui.zu()")
        # --- Aufgabenkapitel
        await E("S.geloest=0;S.coins=0;S.fehler={};Ui.auf('tresor')"); await g.click('#t-los'); wert=[]
        for i in range(18):
            c=await E("S.coins"); await E("Tresor.rest=40;for(const c of String(Tresor.a.l))Tresor.druck(c);Tresor.druck('ok')"); wert.append(await E("S.coins")-c)
        T('Wert steigt nach jeder 3. Aufgabe, Kapitel 2 ab Aufgabe 16',wert==[10]*3+[15]*3+[20]*3+[25]*3+[30]*3+[37]*3,wert); await E("Tresor.rest=0.01"); await W(400); T('Kapitel geschafft','Kapitel 1 geschafft' in await g.inner_text('#t-ende')); await g.click('#t-noch'); c=await E("S.coins"); await E("for(const c of String(Tresor.a.l))Tresor.druck(c);Tresor.druck('ok')"); T('Naechste Runde startet hoeher (12)',await E("S.coins")-c==12); await E("Tresor.rest=0.01"); await W(300)
        r=await E("(()=>{const o={};for(const [n,a] of Kapitel.THEMEN){let f=0,t=0;Rechnen.zuletzt=[];for(let i=0;i<4000;i++){const x=Rechnen.neu(a),q=Rechnen.text(x).replace('×','*').replace(' : ',' / ').split('=');if(Math.abs(eval(q[0])-eval(q[1]))>1e-9||x.l<0||x.l>1000||x.l%1)f++;if(a==='mal'&&/×/.test(x.v)||a==='geteilt'&&/ : /.test(x.v)||a==='plus'&&/\\+/.test(x.v)||a==='minus'&&/ - /.test(x.v)||a==='luecke'&&x.n)t++}o[n]=[f,t/4000]}return o})()"); T('24.000 Aufgaben richtig, Thema ueberwiegt',all(v[0]==0 for v in r.values()) and all(v[1]>.55 for k,v in r.items() if k!='Alles gemischt'),r); await E("Ui.zu()")
        # --- Speichern
        await E("platz();world.setBlock(25,24,28,B.bett_lila,1);world.setBlock(26,24,28,B.bett_lila,5);S.ruestung.brust='brust_gold';S.herz=9;S.bett=[25.5,24.01,26.5,0,25,24,28];E.monster=false;Speicher.sichern();Leben.ruhe=99"); await g.reload(); await g.wait_for_function("Game.zustand==='titel'",timeout=60000); T('Alles gespeichert',await E("[world.getBlock(25,24,28)===B.bett_lila,world.getMeta(26,24,28),S.ruestung.brust,S.herz,S.bett.length,E.monster,S.geloest]")==[True,5,'brust_gold',9,7,False,19],await E("[S.herz,S.geloest]"))
        # Spielstand aus Version 2 (die App von heute)
        d=json.loads(await E("localStorage.getItem('cansblockwelt.stand')")); d['v']=2; s=d['s']
        for k in ('herz','ruestung','bett','besiegt'): s.pop(k,None)
        s['coins']=321; s['geloest']=32; s['lager']={'spitzhacke':1,'gold_block':5}; s['leiste'][0]='spitzhacke'; await E("(t)=>{Game.bereit=false;localStorage.setItem('cansblockwelt.stand',t);localStorage.setItem('cansblockwelt.einstellungen','{\"ton\":true}')}",json.dumps(d)); await g.reload(); await g.wait_for_function("Game.zustand==='titel'",timeout=60000); T('Spielstand aus Version 2 laeuft weiter, Kapitel 3',await E("[S.coins,S.herz,S.ruestung.kopf,Kapitel.nr()+1,Kapitel.basis(),E.monster,S.leiste[0]]")==[321,20,None,3,14,True,'spitzhacke'])
        await g.click('#btn-los'); await W(400); await E("Ui.auf('menu')"); await g.click('#o-monster'); T('Schalter im Menue',await E("E.monster")==False); await E("Ui.zu()")
        print('OK',ok,'FEHLER',bad)
asyncio.run(m())
