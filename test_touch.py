import asyncio
from lib import spiel
ok=bad=0
def T(n,c,x=''):
    global ok,bad
    if c: ok+=1
    else: bad+=1
    print(('OK  ' if c else 'FEHLER ')+n,x)
async def m(w,h):
    print('---',w,h)
    async with spiel(w,h,los=False,has_touch=True,is_mobile=True) as g:
        await g.tap('#btn-los'); await g.wait_for_timeout(400); E=g.evaluate; W=g.wait_for_timeout; cdp=await g.context.new_cdp_session(g)
        async def touch(t,p): await cdp.send('Input.dispatchTouchEvent',{'type':t,'touchPoints':[{'x':x,'y':y,'id':i} for i,x,y in p]})
        async def mitte(s): b=await g.locator(s).bounding_box(); return b['x']+b['width']/2,b['y']+b['height']/2
        T('Touch-Knoepfe sichtbar',await g.is_visible('#k-sprung') and await g.is_visible('#stick'))
        # keine Ueberlappung der Bedienelemente
        r=await E("""(()=>{const a=['stick','k-sprung','k-abbau','k-setzen','leiste','btn-rucksack','muenzen','btn-tresor','btn-laden','btn-werk','btn-musik','btn-voll','btn-menu'].map(i=>[i,$(i).getBoundingClientRect()]),o=[];for(let i=0;i<a.length;i++){const [n,A]=a[i];if(A.left<-1||A.top<-1||A.right>innerWidth+1||A.bottom>innerHeight+1)o.push(n+' raus');for(let j=i+1;j<a.length;j++){const [m,B]=a[j];const kreis=/^(k-|stick)/;let u=Math.min(A.right,B.right)-Math.max(A.left,B.left),v=Math.min(A.bottom,B.bottom)-Math.max(A.top,B.top);if(u>1&&v>1){if(kreis.test(n)&&kreis.test(m)){const d=Math.hypot((A.left+A.right-B.left-B.right)/2,(A.top+A.bottom-B.top-B.bottom)/2);if(d>A.width/2+B.width/2-1)continue}o.push(n+'/'+m)}}}return o})()"""); T('keine Ueberlappung',not r,r)
        sx,sy=await mitte('#stick'); lx,ly=w*.6,h*.35
        a=await E("[player.z,player.yaw]"); await touch('touchStart',[(1,sx,sy)]); await touch('touchMove',[(1,sx,sy-50)]); await W(500)
        await touch('touchStart',[(1,sx,sy-50),(2,lx,ly)]); 
        for i in range(6): await touch('touchMove',[(1,sx,sy-50),(2,lx+i*8,ly)]); await W(30)
        await g.screenshot(path=f'shots/touch_{w}.png'); b=await E("[player.z,player.yaw]"); T('Laufen und gleichzeitig umschauen',b[0]-a[0]>.8 and abs(b[1]-a[1])>.1,(b[0]-a[0],b[1]-a[1]))
        await touch('touchEnd',[(2,lx,ly)]); await touch('touchEnd',[]); await W(700); T('Loslassen haelt an',await E("Input.stick.x===0&&Input.stick.y===0&&Math.hypot(player.vx,player.vz)<.2"))
        await E("Player.setzen([24.5,24.01,33.5,Math.PI,-0.9]);for(let y=24;y<28;y++)for(let x=22;x<28;x++)for(let z=32;z<38;z++)world.setBlock(x,y,z,0);for(let x=22;x<28;x++)for(let z=32;z<38;z++)world.setBlock(x,23,z,B.grass_block)"); await W(300); await g.wait_for_function('Interaction.ziel&&Interaction.ziel.y===23',timeout=20000)
        t=await E("[Interaction.ziel.x,Interaction.ziel.y,Interaction.ziel.z]"); kx,ky=await mitte('#k-setzen'); await touch('touchStart',[(1,kx,ky)]); await W(40); await touch('touchEnd',[]); await W(100); T('Setzen-Knopf',await E(f"world.getBlock({t[0]},24,{t[2]})")!=0)
        kx,ky=await mitte('#k-abbau'); await touch('touchStart',[(1,kx,ky)]); await W(40); await touch('touchEnd',[]); await W(900); T('Abbauen-Knopf',await E(f"world.getBlock({t[0]},24,{t[2]})")==0)
        y=await E("player.yaw"); await touch('touchStart',[(1,kx,ky)]); await touch('touchMove',[(1,kx-60,ky)]); await W(100); T('Auf dem Knopf ziehen schaut um',abs(await E("player.yaw")-y)>.1); await touch('touchEnd',[]); await W(600)
        kx,ky=await mitte('#k-sprung'); await E("player.pitch=0"); y0=await E("player.y"); await touch('touchStart',[(1,kx,ky)]); await W(40); await touch('touchEnd',[]); hm=0
        for _ in range(12): await W(40); hm=max(hm,await E("player.y"))
        T('Springen-Knopf',hm-y0>.8,hm-y0)
        # Tresor in der Huette antippen
        await E("Player.setzen([30.6,24.01,36.6,Math.PI,-0.32]);player.yaw=Math.atan2(player.x-29.5,player.z-39.5)"); await W(400)
        p=await E("(()=>{const v=new THREE.Vector3(29.5,24.6,39).project(Game.camera);return [(v.x+1)/2*innerWidth,(1-v.y)/2*innerHeight,v.z]})()"); await g.touchscreen.tap(p[0],p[1]); await W(200); T('Tresor antippen oeffnet ihn',await E("Ui.offen")=='tresor',p)
        if await E("Ui.offen")!='tresor': await g.screenshot(path='shots/x.png'); await E("Ui.auf('tresor')")
        await g.tap('#t-los')
        for i in range(4):
            for c in str(await E("Tresor.a.l")): await g.locator('#num button',has_text=c).tap()
            await g.tap('#num .ok')
        T('NumPad mit dem Finger: 4 richtig = 45',await E("S.coins")==45,await E("S.coins"))
        await E("Tresor.rest=0"); await W(200); await g.tap('#t-ende [data-zu]'); await W(200); T('zurueck in der Welt',await E("Game.spielt()"))
        await g.tap('#btn-laden'); b=g.locator('.ware',has_text='Leucht').locator('.kauf'); await b.scroll_into_view_if_needed(); await b.tap(); T('Kauf per Finger',await E("[S.coins,S.lager.glowstone]")==[5,8]); s=await E("(()=>{const e=$('l-waren').parentElement;return [e.scrollHeight,e.clientHeight]})()"); print('Laden scrollt',s); await g.tap('#f-laden .x')
        await E("S.kraft.flug=1;Hud.kraefte()"); await g.tap('.kraft.flug'); await W(200); T('Flug antippen, Runter-Knopf da',await E("S.aktiv.flug>0") and await g.is_visible('#k-runter')); await g.screenshot(path=f'shots/flug_{w}.png')
        await g.tap('#btn-musik'); await W(600); await g.screenshot(path=f'shots/musik_{w}.png'); T('Musik spielt',await E("Musik.an&&Musik.audio.currentTime>0"))
async def alle():
    for a in ((1024,768),(390,844),(844,390),(667,375),(768,1024),(1366,1024)): await m(*a)
    print('OK',ok,'FEHLER',bad)
asyncio.run(alle())
