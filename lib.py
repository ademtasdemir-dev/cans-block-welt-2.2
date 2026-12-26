import asyncio,contextlib
from playwright.async_api import async_playwright
@contextlib.asynccontextmanager
async def spiel(w=1280,h=760,url=__import__('pathlib').Path(__file__).with_name('out').joinpath('index.html').as_uri(),los=True,**k):
    async with async_playwright() as p:
        b=await p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required'])
        c=await b.new_context(viewport={'width':w,'height':h},**k); await c.set_offline(True)
        g=await c.new_page()
        g.on('console',lambda m:None if 'GPU stall' in m.text else print('LOG',m.type,m.text[:300])); g.on('pageerror',lambda e:print('ERR',str(e)[:900]))
        await g.goto(url); await g.wait_for_function("Game.zustand==='titel'",timeout=60000)
        if los: await g.click('#btn-los'); await g.wait_for_timeout(300); await g.evaluate("$('meldung').classList.remove('da')")
        yield g
        await b.close()
