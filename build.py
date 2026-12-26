import base64,re,subprocess,sys,os
subprocess.run(['python3','extract.py'],check=True,stdout=subprocess.DEVNULL)
R=lambda p:open(p,encoding='utf-8').read()
D=lambda p,m:f"data:{m};base64,"+base64.b64encode(open(p,'rb').read()).decode()
if not os.path.exists('fonts/b.woff2'):
    os.makedirs('fonts',exist_ok=True)
    subprocess.run("cd fonts && tar xzf ../lib/fontsource-lilita-one-6.0.0.tgz && cp package/files/lilita-one-latin-400-normal.woff2 l.woff2 && cp package/LICENSE lilita-LICENSE && tar xzf ../lib/fontsource-variable-baloo-2-6.0.0.tgz && cp package/files/baloo-2-latin-wght-normal.woff2 b.woff2 && cp package/LICENSE baloo-LICENSE && rm -r package",shell=True,check=True)
css=f'''@font-face{{font-family:"Lilita One";src:url({D('fonts/l.woff2','font/woff2')}) format("woff2");font-display:block}}
@font-face{{font-family:"Baloo 2 Variable";font-weight:400 800;src:url({D('fonts/b.woff2','font/woff2')}) format("woff2");font-display:block}}
'''+R('src/style.css')
def args(t):
    a=[];n=0;x=''
    for c in t:
        n+=(c=='(')-(c==')')
        if c==',' and n==0: a.append(x);x=''
        else: x+=c
    return a+[x]
def ersatz(v):
    # min()/max()/clamp() gibt es erst ab Chrome 79: Ersatzwert fuer aeltere Geraete
    while True:
        m=re.search(r'(?<![\w-])(min|max|clamp)\(',v)
        if not m: return v
        n=0
        for i in range(m.end()-1,len(v)):
            n+=(v[i]=='(')-(v[i]==')')
            if n==0: break
        a=args(v[m.end():i]); v=v[:m.start()]+a[{'min':0,'max':0,'clamp':0}[m[1]]]+v[i+1:]
def alt(m):
    d=m[0]; e=ersatz(d); return d if e==d or d.lstrip().startswith('--') else e+';'+d
css=re.sub(r'(?<=[;{])[a-z-]+:[^;{}]+(?=[;}])',alt,css)
css+='@supports not (width:min(1px,2px)){:root,#r-leiste{--g:42px!important}}'
ES='nodetool/node_modules/.bin/esbuild'
def klein(t,art): # neue Schreibweisen fuer aeltere Handys (Chrome 66) umsetzen
    r=subprocess.run([ES,'--loader='+art,'--target=chrome66','--charset=utf8','--log-level=error'],input=t,capture_output=True,text=True)
    assert r.returncode==0,r.stderr
    return r.stdout
css=klein(css,'css')
body=R('src/body.html')
for k,p,m in (('CAN','img/can.webp','image/webp'),('LEYLA','img/leyla.webp','image/webp'),('BRILLE','img/canbrille.webp','image/webp'),('FAMILIE','img/familie.jpg','image/jpeg')): body=body.replace(f'@@{k}@@',D(p,m))
assert '@@' not in body
ico=D('img/favicon.png','image/png') if os.path.exists('img/favicon.png') else 'data:,'
three=R('lib/package/build/three.min.js').replace('</script','<\\/script')
js=klein("'use strict';\nif(!Object.fromEntries)Object.fromEntries=(l)=>{const o={};for(const [k,v] of l)o[k]=v;return o};\n"+R('src/engine.js')+'\n'+R('src/game.js'),'js').replace('</script','<\\/script')
def seite(lieder,extra=''):
    return f'''<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
<meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Cans Welt"><meta name="theme-color" content="#8fc7f7">
<title>Cans Block-Welt</title>
<link rel="icon" href="{ico}"><link rel="apple-touch-icon" href="{ico}">
<!--
  CANS BLOCK-WELT: privates Spiel fuer Can. Laeuft komplett offline, alles steckt in dieser Datei.
  Technische Basis: Voxelcraft, Copyright (c) 2026 BridgeMind, MIT-Lizenz (Welt-Speicher, Licht, Netz-Bau, Physik, Wasser, Texturen).
  3D-Bibliothek: three.js r128, Copyright 2010-2021 Three.js Authors, MIT-Lizenz.
  Schriften: Baloo 2 und Lilita One, SIL Open Font License 1.1. Alle Lizenztexte stehen in LIZENZEN.txt.
-->
<style>{css}</style>
</head>
<body>
{body}
{lieder}{extra}
<script>{three}</script>
<script>
'use strict';
{js}
</script>
</body>
</html>
'''
if __name__=='__main__':
    os.makedirs('out',exist_ok=True)
    open('out/index.html','w',encoding='utf-8').write(seite('<script src="musik/liste.js" onerror="window.CAN_LIEDER=[]"></script>'))
    print(os.path.getsize('out/index.html')//1024,'KB')
