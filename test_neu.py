import asyncio,json
from lib import spiel
ok=bad=0
def T(n,c,x=''):
    global ok,bad
    if c: ok+=1
    else: bad+=1
    print(('OK  ' if c else 'FEHLER ')+n,x)
async def m():
    async with spiel() as g:
        E=g.evaluate; W=g.wait_for_timeout
        T('Alle Bloecke haben Texturen',await E("Atlas.names.filter(n=>!ProcTex.get(n)).length")==0,await E("Atlas.names.filter(n=>!ProcTex.get(n))"))
        T('Alle Sachen haben Bild und Namen',await E("[...FREI,...SPEZIAL].filter(n=>!ding(n)||!ding(n).displayName||Atlas.getIcon(n).length<200)")==[],await E("[FREI.length,SPEZIAL.length,Blocks.byId.length,new Set([...FREI,...SPEZIAL].map(n=>ding(n).displayName)).size]"))
        T('Startherde',await E("Mobs.list.length")==10,await E("Mobs.list.map(m=>m.type+':'+[m.x|0,m.y|0,m.z|0])"))
        T('Schatztruhen: 6',await E("(()=>{const o=[];for(let x=0;x<64;x++)for(let z=0;z<64;z++)for(let y=0;y<64;y++)if(world.getBlock(x,y,z)===B.schatztruhe)o.push([x,y,z]);window.TR=o;return o.length})()")==6,await E("TR"))
        # Bauplatz
        await E("""window.platz=()=>{for(let y=24;y<34;y++)for(let x=20;x<30;x++)for(let z=24;z<34;z++)if(!Fest.get(x,y,z))world.setBlock(x,y,z,0);for(let x=20;x<30;x++)for(let z=24;z<34;z++)if(!Fest.get(x,23,z))world.setBlock(x,23,z,B.grass_block)};platz();
        window.hand=(n,k)=>{S.leiste[0]=n;S.platz=0;if(k!==undefined)S.lager[n]=k;Hud.leiste()};
        window.nutz=(x,y,z,f)=>{Interaction.tier=null;const t={x,y,z,face:f};Interaction.ziel=null;Interaction.benutzen(t)};Mobs.clear();Player.setzen([22.5,24.01,26.5,Math.PI,-.6])""")
        # Jeder freie und Spezial-Block laesst sich setzen und wieder abbauen
        r=await E("""(()=>{const f=[];for(const n of [...FREI,...SPEZIAL]){const d=Blocks.byName[n];if(!d)continue;world.setBlock(25,24,30,0);world.setBlock(25,25,30,0);world.setBlock(25,24,31,n==='ladder'?B.stone:0);hand(n,istFrei.has(n)?undefined:3);if(n==='ladder')nutz(25,24,31,5);else nutz(25,23,30,2);const id=world.getBlock(25,24,30);if(lagerName(Blocks.byId[id].name)!==n){f.push('setzen '+n+' '+Blocks.byId[id].name);continue}if(!istFrei.has(n)&&S.lager[n]!==2)f.push('zahl '+n);if(id!==B.schatztruhe)Interaction.abbauen(25,24,30);if(world.getBlock(25,24,30)!==0)f.push('abbau '+n);if(!istFrei.has(n)&&S.lager[n]!==3)f.push('zurueck '+n+S.lager[n])}return f})()"""); T('Alle Bloecke setzen und abbauen',r==[],r)
        await E("platz()"); await W(400)
        # Garten
        await E("hand('hacke');nutz(24,23,28,2)"); T('Hacke macht Beet',await E("world.getBlock(24,23,28)===B.farmland"))
        await E("hand('samen');nutz(24,23,28,2)"); T('Saeen',await E("world.getBlock(24,24,28)===B.wheat"))
        await E("for(let i=0;i<8;i++)Natur.wachsen(24,24,28)"); T('Weizen waechst bis 7',await E("world.getMeta(24,24,28)")==7); await g.screenshot(path='shots/beet.png')
        await E("S.lager.weizen=0;Interaction.abbauen(24,24,28)"); T('Ernte',await E("S.lager.weizen")>=1)
        for a in ('oak','birch','spruce'):
            await E(f"world.setBlock(25,24,29,0);world.setBlock(25,23,29,B.grass_block);hand('{a}_sapling');nutz(25,23,29,2);for(let i=0;i<30&&world.getBlock(25,24,29)===B.{a}_sapling;i++)Natur.wachsen(25,24,29)"); T('Setzling wird Baum: '+a,await E(f"world.getBlock(25,24,29)===B.{a}_log&&world.getHeight(25,29)>28")); await E("platz()")
        # Eimer
        await E("world.setBlock(24,23,29,B.water);hand('eimer');nutz(24,23,29,2)"); T('Eimer schoepft',await E("[world.getBlock(24,23,29),S.lager.wassereimer]")==[0,1]); await E("world.setBlock(24,23,29,B.dirt);hand('wassereimer');nutz(24,23,29,2)"); T('Wasser ausgiessen',await E("world.getBlock(24,24,29)===B.water&&S.lager.wassereimer===0")); await W(1200); T('fliesst',await E("world.getBlock(25,24,29)===B.water")); await E("hand('eimer');nutz(24,24,29,2)"); await W(3500); T('versiegt wieder',await E("world.getBlock(25,24,29)===0&&world.getBlock(24,24,30)===0"))
        # Sand rieselt
        await E("platz();world.setBlock(24,28,29,B.sand)"); await W(1200); T('Sand faellt',await E("world.getBlock(24,24,29)===B.sand&&world.getBlock(24,28,29)===0"))
        # Strom
        await E("platz();for(let x=22;x<27;x++){hand('redstone_wire',9);nutz(x,23,29,2)}hand('redstone_lamp',3);nutz(27,23,29,2);hand('lever',2);nutz(21,23,29,2)"); T('Lampe erst aus',await E("world.getBlock(27,24,29)===B.redstone_lamp")); await E("nutz(21,24,29,2)"); await W(200); T('Schalter macht Lampe an',await E("world.getBlock(27,24,29)===B.redstone_lamp_on&&world.getMeta(24,24,29)>0"),await E("[world.getMeta(22,24,29),world.getMeta(26,24,29)]")); await E("Player.setzen([24.5,24.01,25.5,Math.PI,-.45]);Interaction.warten=9"); await W(300); await g.screenshot(path='shots/strom.png'); await E("nutz(21,24,29,2)"); T('und wieder aus',await E("world.getBlock(27,24,29)===B.redstone_lamp"))
        await E("nutz(21,24,29,2);S.lager.redstone_lamp=0;Interaction.abbauen(27,24,29)"); T('Leuchtende Lampe kommt als Lampe zurueck',await E("S.lager.redstone_lamp")==1)
        # Rumms
        await E("platz();for(let y=24;y<27;y++)for(let x=23;x<27;x++)world.setBlock(x,y,31,B.diamond_block);S.lager.diamond_block=0;hand('tnt',2);nutz(25,23,30,2);nutz(24,23,30,2);nutz(25,24,30,2);Player.setzen([25.5,24.01,27,0,0])"); T('Zuendschnur',await E("Rumms.list.length")==1); fe=await E("Fest.map.size"); await W(6500); T('Rumms: Krater, Diamanten zurueck, Kettenreaktion',await E("Rumms.list.length===0&&S.lager.diamond_block>=8&&world.getBlock(25,23,30)===0&&world.getBlock(24,24,30)!==B.tnt"),await E("[S.lager.diamond_block,Rumms.list.length]")); T('Can lebt und ist weggeschubst',await E("Number.isFinite(player.x)&&player.z<26.9"),await E("player.z")); await E("Player.setzen([25.5,28,24.5,Math.PI,-.6]);S.aktiv.flug=9"); await W(500); await g.screenshot(path='shots/krater.png'); await E("S.aktiv.flug=0")
        T('Schilder und Ente ueberleben',await E("(()=>{let n=0;for(let x=0;x<64;x++)for(let z=0;z<64;z++)for(let y=0;y<64;y++)if(Fest.get(x,y,z)==='erna'&&world.getBlock(x,y,z)===0)n++;return n})()")==0)
        # Tiere
        await E("platz();for(const [n,x] of [['ei_pig',22],['ei_cow',24],['ei_sheep',26],['ei_chicken',28]]){hand(n,1);nutz(x,23,30,2)}"); T('Tier-Eier',await E("Mobs.list.map(m=>m.type).join()")=='pig,cow,sheep,chicken' and await E("S.lager.ei_pig")==0)
        await E("Mobs.list.forEach(m=>{m.yaw=0;m.stateTimer=20;m.state='idle'});Player.setzen([25.2,24.01,25.8,Math.PI,-.2]);S.leiste[0]='grass_block'"); await W(500); await g.screenshot(path='shots/tiere.png')
        await E("hand('schere');Interaction.tier=Mobs.list[2]"); T('Wort: Scheren',await E("Mobs.was(Mobs.list[2])")=='Scheren'); await E("Mobs.benutzen(Mobs.list[2])"); T('Schaf geschoren',await E("Mobs.list[2].sheared")); await E("Mobs.list[2].nach=0.01"); await W(200); T('Wolle waechst nach',not await E("Mobs.list[2].sheared"))
        await E("Mobs.spawnMob('pig',23,24.1,29);hand('weizen',5);Mobs.benutzen(Mobs.list[0]);Mobs.benutzen(Mobs.list[4])"); T('Zwei gefuettert = Baby',await E("Mobs.list.length===6&&Mobs.list[5].klein>100&&S.lager.weizen===3")); await W(300)
        await E("Mobs.list[5].klein=0.05"); await W(300); T('Baby wird gross',await E("Mobs.list[5].klein")==0)
        await E("hand('grass_block');Player.setzen([24,24.01,26,0,0])"); await W(100); await E("Mobs.benutzen(Mobs.list[0])"); T('Aufs Schwein',await E("!!player.reitet")); await E("player.yaw=0"); z=await E("player.z"); await g.keyboard.down('KeyW'); await W(900); await g.screenshot(path='shots/reiten.png'); await g.keyboard.up('KeyW'); T('reitet los',z-await E("player.z")>1.5 and await E("Math.abs(player.reitet.x-player.x)<.01"),z-await E("player.z"))
        await g.keyboard.press('ShiftLeft',delay=120); await W(200); T('Absteigen',await E("player.reitet===null")); await W(500)
        await E("Mobs.benutzen(Mobs.list[3])"); T('Huhn wird nur gestreichelt',await E("player.reitet===null&&Mobs.herzen.length>0"))
        await E("Mobs.benutzen(Mobs.list[1]);S.aktiv.flug=5"); await g.keyboard.down('Space'); await W(900); await g.keyboard.up('Space'); T('Fliegende Kuh',await E("player.y>27&&player.reitet.y===player.y")); await E("S.aktiv.flug=0;Mobs.absteigen()")
        await E("for(let i=0;i<40;i++)Mobs.spawnMob('chicken',25,30,28)"); T('Hoechstens 24 Tiere',await E("Mobs.list.length")==24)
        # Schatz, Spitzhacke, Lava, Kaktus, Ofen, Brot
        t=await E("TR[0]"); await E(f"nutz({t[0]},{t[1]},{t[2]},2)"); T('Schatz oeffnen',await E(f"world.getBlock({t[0]},{t[1]},{t[2]})===B.chest&&S.schaetze===1"),await E("$('meldung').textContent"))
        await E("platz();Mobs.clear();for(let x=23;x<28;x++)for(let y=24;y<29;y++)world.setBlock(x,y,30,B.stone);hand('spitzhacke',1);Player.setzen([25.5,24.01,27.5,Math.PI,0])"); await W(300); await g.mouse.down(); await W(40); await g.mouse.up(); await W(700); T('Spitzhacke nimmt 9',await E("(()=>{let n=0;for(let x=23;x<28;x++)for(let y=24;y<29;y++)if(!world.getBlock(x,y,30))n++;return n})()")==9)
        await E("platz();world.setBlock(25,23,28,B.lava);Player.setzen([25.5,24.2,28.5,0,0])"); y=0
        for _ in range(12): await W(60); y=max(y,await E("player.y"))
        T('Lava: hopp statt aua',y>24.8,y); await E("world.setBlock(25,23,28,B.dirt)")
        await E("hand('brot',1);S.aktiv.speed=0;Interaction.essen()"); T('Brot essen',await E("S.aktiv.speed")>14); await E("S.aktiv.speed=0")
        await E("world.setBlock(25,24,30,B.furnace,2);nutz(25,24,30,5)"); T('Ofen an',await E("world.getBlock(25,24,30)===B.furnace_lit"))
        # Werkbank mit echten Klicks
        await E("S.lager={coal_ore:2,gold_ore:3,weizen:3,redstone_ore:1};world.setBlock(25,24,31,B.crafting_table,2);Werkbank.seite='funde';nutz(25,24,31,5)"); T('Werkbank oeffnet',await E("Ui.offen")=='werkbank'); await g.screenshot(path='shots/werkbank.png')
        for n in ('Fackel basteln','Gold-Block basteln','Brot basteln'): await g.get_by_role('button',name=n,exact=True).click()
        T('Basteln',await E("[S.lager.torch,S.lager.gold_block,S.lager.brot,S.lager.gold_ore,S.lager.coal_ore]")==[4,1,1,0,1],await E("S.lager")); await g.get_by_role('button',name='Diamant-Block basteln').click(); T('Ohne Zutaten geht nichts',await E("!S.lager.diamond_block")); await E("Ui.zu()")
        # Rezepte und Waren vollstaendig
        T('Rezepte und Waren kennen alle Sachen',await E("REZEPTE.every(r=>istSpezial.has(r.aus)&&Object.keys(r.braucht).every(k=>istSpezial.has(k))&&(r.frei||[]).every(k=>istFrei.has(k)))&&WAREN.every(w=>w.kraft||Object.keys(Laden.inhalt(w)).every(k=>istSpezial.has(k)))"))
        await E("S.coins=2000;Ui.auf('laden')"); 
        for i in range(15): await g.locator('#l-waren .ware').nth(i).locator('.kauf').click()
        T('Alle 15 Waren kaufbar',await E("2000-S.coins===WAREN.reduce((a,w)=>a+w.preis,0)"),await E("2000-S.coins")); T('Spitzhacke nur einmal',await g.locator('#l-waren .ware').nth(14).locator('.kauf').count()==0); p=await E("WAREN.map(w=>w.preis)"); T('Preise 30-120',min(p)==30 and max(p)==120); await E("Ui.auf('rucksack')")
        for n in ('Natur','Bauen','Bunt','Garten','Meine Sachen'):
            await g.locator('#r-reiter button',has_text=n).click(); T('Reiter '+n,await g.locator('#r-inhalt .kachel').count()>5,await g.locator('#r-inhalt .kachel').count()); await g.screenshot(path=f'shots/r_{n[:3]}.png')
        await E("Ui.zu()")
        # Speichern mit Tieren
        await E("Mobs.clear();Mobs.spawnMob('sheep',30,25,22,{color:'pink'});Mobs.spawnMob('pig',29,25,22,{klein:50});Speicher.sichern()"); await g.reload(); await g.wait_for_function("Game.zustand==='titel'",timeout=60000); T('Tiere, Schaetze und Sachen gespeichert',await E("Mobs.list.length===2&&Mobs.list[0].color==='pink'&&Mobs.list[1].klein>30&&S.schaetze===1&&S.lager.spitzhacke===1"))
        # Alter Spielstand (Version 1) laeuft weiter
        alt=json.loads(await E("localStorage.getItem('cansblockwelt.stand')")); del alt['tiere']; alt['v']=1; alt['ids']=['air','bedrock','grass_block','dirt','stone','diamond_block']; import base64; k=(5<<11)|(5<<7)|30; alt['welt']={'2,2':base64.b64encode(bytes([k&255,k>>8,5,0])).decode()}; alt['s']={'coins':55,'leiste':['grass_block','gibtsnicht'],'lager':{'glass':3},'gestartet':True}
        await E("(t)=>{Game.bereit=false;localStorage.setItem('cansblockwelt.stand',t)}",json.dumps(alt)); await g.reload(); await g.wait_for_function("Game.zustand==='titel'",timeout=60000); T('Alter Spielstand passt',await E("world.getBlock(37,30,37)===B.diamond_block&&S.coins===55&&S.lager.glass===3&&Mobs.list.length===10&&S.leiste[1]===null"))
        await g.click('#btn-los'); await W(200)
        for w in ('regen','schnee'):
            await E(f"E.wetter='{w}';Player.setzen(Insel.start())"); await W(3500); await g.screenshot(path=f'shots/{w}.png'); T('Wetter '+w,await E("Weather.points.visible&&Weather.snowMode===(E.wetter==='schnee')"))
        await E("E.wetter='sonne'"); print('Zurueck-Taste',await E("[zurueck(),Ui.offen,zurueck(),Ui.offen]"))
        print('OK',ok,'FEHLER',bad,await E("[Game.renderer.info.render.calls,Game.renderer.info.render.triangles]"))
asyncio.run(m())
