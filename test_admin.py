import asyncio
from lib import spiel
ok=bad=0
def T(n,c,x=''):
    global ok,bad; ok+=bool(c); bad+=not c; print('OK  ' if c else 'FEHLER',n,x)
async def m():
    for w,h,k in ((844,390,dict(has_touch=True,is_mobile=True)),(390,844,dict(has_touch=True,is_mobile=True)),(1280,760,{})):
      async with spiel(w,h,**k) as g:
        E=g.evaluate; W=g.wait_for_timeout
        await E("S.coins=45;S.lager={glass:3,helm_leder:1};S.ruestung.kopf='helm_leder';Ui.auf('menu')"); await g.locator('#f-menu [data-auf=admin]').click(); T('Admin aus dem Menue',await g.is_visible('#a-los'))
        await g.click('#a-los'); T('Einschalten',await E("Admin.offen&&Admin.an.coins&&Admin.an.leben&&Admin.an.alles&&Admin.an.kraft")); await g.screenshot(path=f'shots/a_{w}_1.png'); T('Alles da',await E("SPEZIAL.every(n=>S.lager[n]>=99)")); T('Anzeige unendlich',await E("$('coins').textContent")=='∞')
        await E("Werkbank.seite='essen';Ui.auf('werkbank')"); await g.locator('#w-liste .kauf').first.click(); T('Kauf kostet nichts',await E("S.coins")==45); await E("Ui.zu()")
        await E("Leben.sicher=0;S.herz=20;Leben.treffer(15,{x:1,z:1})"); T('Unverwundbar',await E("S.herz")==20); await E("Sky.time=18000;Monster.uhr=1e9"); await W(300); T('Superkraft',await E("(()=>{Monster.clear();let m;for(let i=0;i<9&&!m;i++)m=Monster.neu('klotz',player.x,player.y+6+i,player.z);Monster.hauen(m,1,0,1);return Monster.list.length})()")==0)
        await E("Ui.auf('admin')"); await g.locator('#a-schalter button',has_text='Dauerflug').click(); await E("Ui.zu()"); await W(1200); T('Dauerflug laeuft nicht ab',await E("S.aktiv.flug>58&&player.flying")); await E("Ui.auf('admin')"); await g.locator('#a-schalter button',has_text='Dauerflug').click(); T('Flug aus',await E("S.aktiv.flug")==0)
        await E("Speicher.sichern()"); await g.reload(); await g.wait_for_function("Game.zustand==='titel'",timeout=60000); T('Neustart sperrt, Can hat seine Sachen',await E("!Admin.offen&&S.coins===45&&JSON.stringify(S.lager)==='{\"glass\":3,\"helm_leder\":1}'&&S.ruestung.kopf==='helm_leder'&&!S.echt"),await E("[S.coins,Object.keys(S.lager).length]"))
        await g.click('#btn-los'); await W(300); await E("Ui.auf('admin')"); await g.click('#a-los'); T('Wieder an',await E("Admin.offen")); await g.click('#a-aus'); T('Beenden stellt zurueck',await E("!Admin.offen&&S.coins===45&&Object.keys(S.lager).length===2&&$('coins').textContent==='45'"))
    print('OK',ok,'FEHLER',bad)
asyncio.run(m())
