import asyncio,base64
from playwright.async_api import async_playwright
from PIL import Image
B=lambda p:'data:image/'+p[-3:].replace('ebp','webp')+';base64,'+base64.b64encode(open(p,'rb').read()).decode()
async def m():
    async with async_playwright() as p:
        b=await p.chromium.launch(); g=await b.new_page(viewport={'width':432,'height':432})
        await g.set_content('<body style="margin:0;background:transparent"><canvas id=c width=432 height=432></canvas>')
        await g.evaluate("""async([can,gr,di])=>{const x=c.getContext('2d'),I=u=>new Promise(r=>{const i=new Image();i.onload=()=>r(i);i.src=u}),[C,G,D]=[await I(can),await I(gr),await I(di)];
        x.drawImage(C,216-87,82,174,174*C.height/C.width);const z=(i,X,Y,s)=>x.drawImage(i,X,Y,s,s);for(const X of [-60,60,190,310])z(G,X-20,190,190);z(D,72,166,118);for(const X of [-110,0,125,240,350])z(G,X-22,238,190);
        const [a,b2]=[284,140];x.beginPath();x.arc(a,b2,37,0,7);x.fillStyle='#14181f';x.fill();x.beginPath();x.arc(a,b2,31,0,7);x.fillStyle='#ffc81e';x.fill();x.beginPath();x.arc(a,b2,24,0,7);x.fillStyle='#f0ab00';x.fill();x.strokeStyle='#fff6d0';x.lineWidth=8;x.lineCap='round';x.beginPath();x.arc(a,b2,13,.8,5.48);x.stroke()}""",[B('img/can.webp'),B('img/grass_block.png'),B('img/diamond_block.png')])
        await g.screenshot(path='apk/res/mipmap-xxxhdpi/ic_vorn.png',omit_background=True)
        await g.set_content('<body style="margin:0;height:432px;background:linear-gradient(#3f93f3,#bfe4ff 70%)">'); await g.screenshot(path='apk/res/mipmap-xxxhdpi/ic_hinten.png'); await b.close()
asyncio.run(m())
v=Image.open('apk/res/mipmap-xxxhdpi/ic_vorn.png').convert('RGBA'); h=Image.open('apk/res/mipmap-xxxhdpi/ic_hinten.png').convert('RGBA'); k=Image.alpha_composite(h,v)
from PIL import ImageDraw
c=k.crop((72,72,360,360)); m1=Image.new('L',(288,288),0); ImageDraw.Draw(m1).ellipse((0,0,287,287),fill=255); W=Image.new('RGB',(620,310),'white'); W.paste(c,(10,10),m1); m2=Image.new('L',(288,288),0); ImageDraw.Draw(m2).rounded_rectangle((0,0,287,287),80,fill=255); W.paste(c,(315,10),m2); W.save('shots/icon2.png')
