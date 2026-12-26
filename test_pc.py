import asyncio,json,re,sys
from lib import spiel
ok=0;bad=0
def T(n,c,x=''):
    global ok,bad
    if c: ok+=1
    else: bad+=1
    print(('OK  ' if c else 'FEHLER ')+n,x)
async def m():
    async with spiel(accept_downloads=True) as g:
        E=g.evaluate; w=g.wait_for_timeout
        # Rechenaufgaben
        r=await E("""(()=>{const f=[],art={};for(let i=0;i<60000;i++){const a=Rechnen.neu(),t=Rechnen.text(a);let m;const N=/^(\\d+) ([×:+-]) (\\d+) = (\\d+)$/.exec(t);if(!N){f.push(t);continue}const [,x,o,y,z]=N.map((v,i)=>i===2?v:+v);const r=o==='×'?x*y:o===':'?x/y:o==='+'?x+y:x-y;const k=(a.n?'Lücke ':'')+o;art[k]=(art[k]||0)+1;if(r!==z||a.l<0||a.l>1000)f.push(t);if(o==='×'&&(x>10||y>10||x<2||y<2))f.push(t);if(o===':'&&(y>10||z>10))f.push(t);if((o==='+'||o==='-')&&(x%10||y%10||z%10||x>1000||z>1000||z<0||y<10))f.push(t)}return [f.length,f.slice(0,8),art]})()""")
        T('60.000 Aufgaben stimmen',r[0]==0,r)
        T('Maus gefangen',await E("Input.locked"))
        # Laufen, Springen
        z0=await E("player.z"); await g.keyboard.down('KeyW'); await w(1200); await g.keyboard.up('KeyW'); z1=await E("player.z"); T('W laeuft vorwaerts',z1-z0>2,z1-z0)
        await g.keyboard.down('Space'); await w(60); await g.keyboard.up('Space'); hm=0
        for _ in range(12): await w(40); hm=max(hm,await E("player.y"))
        T('Springen',0.85<hm-24<1.4,hm-24)
        y0=await E("player.yaw"); await g.mouse.move(640,380); await g.mouse.move(740,400,steps=4); T('Maus dreht',abs(await E("player.yaw")-y0)>.05)
        # Setzen/Abbauen
        await E("Player.setzen([24.5,24.01,33.5,Math.PI,-0.9]);for(let y=24;y<28;y++)for(let x=22;x<28;x++)for(let z=32;z<38;z++)world.setBlock(x,y,z,0);for(let x=22;x<28;x++)for(let z=32;z<38;z++)world.setBlock(x,23,z,B.grass_block)"); await w(300)
        t=await E("[Interaction.ziel.x,Interaction.ziel.y,Interaction.ziel.z,Interaction.ziel.face]"); await g.mouse.down(button='right'); await w(60); await g.mouse.up(button='right'); await w(80)
        T('Block setzen (rechts)',await E(f"world.getBlock({t[0]},{t[1]}+1,{t[2]})===B.grass_block"),t)
        T('Block steht noch',await E(f"world.getBlock({t[0]},{t[1]}+1,{t[2]})!==0")); await g.mouse.down(); await w(40); await g.mouse.up(); await w(900); T('Block abbauen mit kurzem Klick',await E(f"world.getBlock({t[0]},{t[1]}+1,{t[2]})===0"))
        await g.keyboard.press('Digit7'); await w(60); await g.mouse.down(button='right'); await w(60); await g.mouse.up(button='right'); await w(100)
        d=await E(f"[world.getDef({t[0]},24,{t[2]}).name,world.getDef({t[0]},25,{t[2]}).name,world.getMeta({t[0]},24,{t[2]})]"); T('Tuer setzen',d[0]=='oak_door' and d[1]=='oak_door',d)
        await E("player.pitch=-0.3"); await w(500); await g.mouse.down(button='right'); await w(60); await g.mouse.up(button='right'); await w(100); T('Tuer auf',(await E(f"world.getMeta({t[0]},24,{t[2]})"))^d[2]==2)
        await g.screenshot(path='shots/tuer.png')
        # leerer Spezialblock
        await E("S.leiste[7]='glass';S.lager.glass=0;Hud.waehle(7);player.pitch=-1.2"); await w(300); await g.mouse.down(button='right'); await w(60); await g.mouse.up(button='right'); await w(50); T('Glas ohne Vorrat geht nicht',(await E("$('meldung').textContent")).startswith('Glas ist alle'))
        # Tresor per Tastatur: echte Runde
        await g.keyboard.press('KeyT'); await w(100); await g.click('#t-los'); n=0; soll=0
        async def antwort(rich=True):
            l=await E("Tresor.a.l"); 
            for c in str(l if rich else l+1): await g.keyboard.press('Digit'+c)
            await g.keyboard.press('Enter')
        for i in range(7): await antwort(); 
        c=await E("[S.coins,Tresor.richtig]"); T('7 richtig = 3x10 + 3x15 + 20',c==[95,7],c)
        rest=await E("Tresor.rest"); k=await E("Rechnen.text(Tresor.a)"); await antwort(False); await w(1200); T('Falsch: Uhr haelt an, Loesung sichtbar',await E("Tresor.haelt") and abs(await E("Tresor.rest")-rest)<.6 and k==await E("$('t-richtig').textContent")); T('Coins bleiben',await E("S.coins")==95)
        await w(1700); T('geht von selbst weiter',not await E("Tresor.haelt")); T('Wert bleibt nach einem Fehler',await E("Kapitel.wert(Tresor.richtig)")==20)
        kommt=False
        for i in range(3):
            if await E("Rechnen.text(Tresor.a)")==k: kommt=True
            await antwort()
        T('falsche Aufgabe kommt wieder',kommt); T('Stufe steigt weiter',await E("S.coins")==160,await E("S.coins"))
        await E("Tresor.rest=0.3"); l=await E("Tresor.a.l"); 
        for ch in str(l): await g.keyboard.press('Digit'+ch)
        await w(700); T('Bei 0 zaehlt die getippte richtige Antwort',await E("S.coins")==185 and await E("Tresor.richtig")==11,await E("[S.coins,Tresor.richtig]")); T('Ende sichtbar',await g.is_visible('#t-summe') and (await g.inner_text('#t-summe'))=='185'); T('Rekord',await E("S.rekord")==11)
        # Laden
        await E('S.coins=125'); await g.click('#t-laden'); await w(100)
        await g.locator('.ware',has_text='Speed-Trank').locator('.kauf').click(); await g.locator('.ware',has_text='Super-Sprung').locator('.kauf').click(); await g.locator('.ware',has_text='16 Blöcke').locator('.kauf').click()
        T('Kaufen: 125-40-50-30=5',await E("[S.coins,S.kraft.speed,S.kraft.sprung,S.lager.glass]")==[5,1,1,16],await E("[S.coins,S.kraft,S.lager]"))
        await g.locator('.ware',has_text='Flug-Modus').locator('.kauf').click(); T('zu teuer wird abgelehnt',await E("[S.coins,S.kraft.flug]")==[5,0])
        p=await E("WAREN.map(w=>w.preis)"); T('Preise 30 bis 120',min(p)==30 and max(p)==120,p)
        await g.keyboard.press('Escape'); await w(1600)
        if not await E("Input.locked"): await g.mouse.click(640,300); await w(300)
        T('weiter spielen',await E("Game.spielt()&&Input.locked"))
        # Kraefte
        await E("Player.setzen([32.5,24.01,24.5,Math.PI,0])"); await w(200); await g.keyboard.press('KeyG'); await g.keyboard.down('Space'); await w(60); await g.keyboard.up('Space'); hm=0
        for _ in range(16): await w(50); hm=max(hm,await E("player.y"))
        T('Super-Sprung',3.2<hm-24<4.4,hm-24); await w(700)
        await g.keyboard.press('KeyR'); z0=await E("[player.z,performance.now()]"); await g.keyboard.down('KeyS'); await w(700); await g.keyboard.up('KeyS'); z1=await E("[player.z,performance.now()]"); T('Speed',(z0[0]-z1[0])/((z1[1]-z0[1])/1000)>5.5,(z0[0]-z1[0])/((z1[1]-z0[1])/1000))
        await E("S.kraft.flug=1"); await g.keyboard.press('KeyF'); await g.keyboard.down('Space'); await w(1200); await g.keyboard.up('Space'); h=await E("player.y"); await w(700); T('Fliegen und schweben',h>28 and abs(await E("player.y")-h)<1.6,h)
        await E("S.aktiv.flug=0.05"); await w(1500); vy=await E("player.vy"); T('Sanfte Landung',-5<vy<=0,vy); await w(2500); T('gelandet',await E("player.onGround"))
        # Rucksack
        await g.keyboard.press('KeyE'); await w(100); await g.locator('.kachel',has_text='Glas').click(); T('Rucksack legt Glas in die Leiste',await E("S.leiste[S.platz]")=='glass'); await g.keyboard.press('KeyE'); await w(1500)
        # Festes
        T('Schild fest',await E("(()=>{const s=[...Fest.map.values()];return s.includes('schild')&&s.includes('erna')&&s.includes('tresor')&&s.includes('laden')})()"))
        # Wasser fliesst
        await E("world.setBlock(33,20,4,B.water)"); 
        r=await E("(()=>{for(let x=9;x<55;x++)for(let z=9;z<55;z++)for(const d of HDIRS){const i=world.getBlock(x,20,z);if(i===B.sand&&world.getBlock(x+d[0],20,z+d[2])===B.water&&!Fest.get(x,20,z)){world.setBlock(x,21,z,0);world.setBlock(x,20,z,0);return [x,z]}}})()"); await w(1500); T('Wasser fliesst nach',await E(f"world.getBlock({r[0]},20,{r[1]})===B.water"),r)
        # Speichern
        await E("world.setBlock(30,26,26,B.diamond_block);world.setBlock(47,24,47,B.stein_rot);S.coins=77;Speicher.sichern()"); L=await E("localStorage.getItem('cansblockwelt.stand').length"); pos=await E("[player.x,player.y,player.z]")
        async with g.expect_download() as dl: await E("Speicher.export()")
        f=await (await dl.value).path()
        await g.reload(); await g.wait_for_function("Game.zustand==='titel'",timeout=60000); T('Spielstand nach Neustart',await E("[world.getBlock(30,26,26)===B.diamond_block,world.getBlock(47,24,47)===B.stein_rot,S.coins,S.rekord,Math.abs(player.x-%f)<.1]"%pos[0])==[True,True,77,11,True],f'{L} Zeichen'); T('Knopf heisst Weiterspielen',await g.inner_text('#btn-los')=='Weiterspielen')
        await g.click('#btn-los'); await w(300); await E("Ui.auf('menu')"); await g.click('#o-neu'); await w(100); T('Neue Insel fragt nach','Wirklich' in await g.inner_text('#o-neu')); await g.click('#o-neu'); await g.wait_for_function("Game.zustand==='spiel'",timeout=30000); T('Neue Insel, Coins bleiben',await E("[world.getBlock(30,26,26),S.coins]")==[0,77])
        await E("Ui.auf('menu')"); await g.set_input_files('#o-datei',f); await g.wait_for_function("Game.zustand==='titel'",timeout=30000); T('Import holt alles zurueck',await E("world.getBlock(30,26,26)===B.diamond_block"))
        await g.click('#btn-los'); await w(300)
        # Musik
        await E("Ui.auf('menu');Ui.zu()"); await w(200); await g.keyboard.press('KeyM'); await w(900); print('Musik',await E("[Musik.an,Musik.audio.currentTime,Musik.audio.error&&Musik.audio.error.code,Musik.liste.length,Musik.audio.currentSrc]"))
        print('OK',ok,'FEHLER',bad)
asyncio.run(m())
