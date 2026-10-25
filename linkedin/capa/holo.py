import base64, os, math, random
C = os.path.dirname(os.path.abspath(__file__)); SP = C + '/..'
b64 = lambda p: base64.b64encode(open(p,'rb').read()).decode()
FONTS = (f"@font-face{{font-family:Orb;src:url(data:font/ttf;base64,{b64(SP+'/fonts/Orbitron%5Bwght%5D.ttf')})}}"
         f"@font-face{{font-family:Inter;font-weight:100 900;src:url(data:font/woff2;base64,{b64(SP+'/v3/f2/inter.woff2')})}}"
         f"@font-face{{font-family:JBM;font-weight:100 800;src:url(data:font/woff2;base64,{b64(SP+'/v3/f2/jbm.woff2')})}}")
random.seed(3)
A = '#7FE3FF'
def bars(n, w, h):
    s = ''; bw = w/n
    for i in range(n):
        v = h*(.25+.7*random.random()); s += f'<rect x="{i*bw+1:.1f}" y="{h-v:.1f}" width="{bw-3:.1f}" height="{v:.1f}" rx="1"/>'
    return f'<svg viewBox="0 0 {w} {h}" class="bars">{s}</svg>'
def line(w, h, n=24):
    y = h*.7; pts = []
    for i in range(n): y = min(h-4, max(4, y + random.uniform(-h*.18, h*.15))); pts.append(f'{i*w/(n-1):.1f},{y:.1f}')
    p = ' '.join(pts)
    return f'<svg viewBox="0 0 {w} {h}" class="lin"><polyline points="{p}"/><polygon points="0,{h} {p} {w},{h}"/></svg>'
def donut(r, pct):
    c = 2*math.pi*r
    return f'<svg viewBox="0 0 {2*r+10} {2*r+10}" class="dn"><circle cx="{r+5}" cy="{r+5}" r="{r}" class="bg"/><circle cx="{r+5}" cy="{r+5}" r="{r}" class="fg" stroke-dasharray="{c*pct:.1f} {c:.1f}" transform="rotate(-90 {r+5} {r+5})"/></svg>'
def rings():
    s = ''.join(f'<circle cx="60" cy="60" r="{r}" stroke-dasharray="{d}" />' for r, d in [(54,'4 3'),(44,'60 20'),(34,'2 4'),(24,'40 12'),(14,'100 0')])
    return f'<svg viewBox="0 0 120 120" class="rg">{s}</svg>'
def panel(x, y, w, h, inner, rot=0, op=1, z=0, blur=0):
    return f'<div class="pn" style="left:{x}px;top:{y}px;width:{w}px;height:{h}px;transform:translateZ({z}px) rotateY({rot}deg);opacity:{op};filter:blur({blur}px)">{inner}</div>'
P = []
P.append(panel(40, 30, 230, 120, f'<div class="ph">ESTOQUE</div>{bars(18,210,80)}', 18, .45, -200, 1.2))
P.append(panel(300, 18, 250, 150, f'<div class="ph">OCUPAÇÃO</div><div class="row">{donut(26,.82)}{donut(26,.64)}{donut(26,.91)}</div><div class="mini">{bars(30,230,40)}</div>', 14, .95, 0))
P.append(panel(110, 190, 200, 150, f'<div class="ph">ACURÁCIA</div>{rings()}', 20, .6, -120, .6))
P.append(panel(570, 40, 200, 120, f'<div class="ph">EXPEDIÇÃO</div>{line(180,80)}', 10, .9, 40))
P.append(panel(340, 200, 270, 150, f'<div class="ph">LEAD TIME</div>{line(250,60)}<div class="mini">{bars(24,250,40)}</div>', 12, 1, 60))
P.append(panel(630, 190, 170, 150, f'<div class="ph">KPIs</div>' + ''.join(f'<div class="kv"><i style="width:{random.randint(35,95)}%"></i></div>' for _ in range(6)), 8, .85, 30))
P.append(panel(800, 70, 150, 110, f'<div class="ph">RECEBIMENTO</div>{bars(12,130,60)}', 6, .5, -80, .8))
bok = ''.join(f'<i class="bk" style="left:{random.uniform(0,1584):.0f}px;top:{random.uniform(0,396):.0f}px;width:{(s:=random.uniform(6,40)):.0f}px;height:{s:.0f}px;opacity:{random.uniform(.08,.35):.2f}"></i>' for _ in range(45))
html = f"""<!doctype html><html><head><meta charset=utf-8><style>{FONTS}
*{{box-sizing:border-box}}body{{margin:0;width:1584px;height:396px;overflow:hidden;position:relative;font-family:Inter;color:#EAF8FF;
background:radial-gradient(520px 300px at 60% 35%,rgba(64,170,255,.35),transparent 70%),radial-gradient(900px 500px at 20% 60%,rgba(20,80,180,.45),transparent 70%),linear-gradient(120deg,#020812 0%,#06183A 45%,#03122C 70%,#010611 100%)}}
.bk{{position:absolute;border-radius:50%;background:radial-gradient(circle,#9FE6FF,rgba(80,170,255,.2) 60%,transparent 70%);filter:blur(2px)}}
.stage{{position:absolute;left:170px;top:10px;width:1000px;height:380px;perspective:900px;transform-style:preserve-3d}}
.pn{{position:absolute;border:1px solid rgba(127,227,255,.55);border-radius:6px;padding:8px 10px;background:linear-gradient(160deg,rgba(90,190,255,.20),rgba(20,90,200,.08));
box-shadow:0 0 18px rgba(80,190,255,.45),inset 0 0 22px rgba(120,210,255,.18);backdrop-filter:blur(2px);transform-origin:left center}}
.ph{{font:700 9px JBM;letter-spacing:.22em;color:{A};margin-bottom:6px;text-shadow:0 0 6px {A}}}
svg{{display:block;width:100%}} .bars rect{{fill:{A};opacity:.75}} .mini{{margin-top:6px;opacity:.6}}
.lin polyline{{fill:none;stroke:#BFF2FF;stroke-width:2;filter:drop-shadow(0 0 3px {A})}} .lin polygon{{fill:{A};opacity:.15}}
.row{{display:flex;gap:10px}} .row svg{{width:64px}}
.dn circle{{fill:none;stroke-width:7}} .dn .bg{{stroke:rgba(127,227,255,.18)}} .dn .fg{{stroke:#BFF2FF;filter:drop-shadow(0 0 3px {A})}}
.rg{{width:110px;margin:0 auto}} .rg circle{{fill:none;stroke:{A};stroke-width:2.5;opacity:.85}}
.kv{{height:7px;margin:8px 0;background:rgba(127,227,255,.15);border-radius:4px}} .kv i{{display:block;height:100%;background:linear-gradient(90deg,{A},#3B82F6);border-radius:4px;box-shadow:0 0 6px {A}}}
.touch{{position:absolute;left:925px;top:95px;width:46px;height:46px;border-radius:50%;background:radial-gradient(circle,#fff 0,#BFF2FF 25%,rgba(80,190,255,.4) 55%,transparent 72%);box-shadow:0 0 40px 12px rgba(80,190,255,.45)}}
.touch:before,.touch:after{{content:"";position:absolute;inset:-18px;border:1.5px solid rgba(127,227,255,.6);border-radius:50%}} .touch:after{{inset:-38px;opacity:.4}}
.floor{{position:absolute;left:0;right:0;bottom:0;height:90px;background:linear-gradient(0deg,rgba(0,0,0,.55),transparent)}}
.txt{{position:absolute;left:1075px;top:112px;width:490px}}
.eb{{font:700 12px JBM;letter-spacing:.3em;color:{A};display:flex;gap:10px;align-items:center}} .eb i{{width:30px;height:2px;background:{A};box-shadow:0 0 8px {A}}}
h1{{margin:10px 0 0;font:800 39px/1.05 Orb;text-transform:uppercase;text-shadow:0 0 18px rgba(80,190,255,.45)}}
h1 em{{font-style:normal;color:#8BE9FF}}
.st{{margin-top:14px;font:600 13px JBM;letter-spacing:.05em;color:#A9C6E6}} .st s{{text-decoration:none;color:{A};margin:0 6px}}
</style></head><body>{bok}<div class="stage">{''.join(P)}</div><div class="touch"></div><div class="floor"></div>
<div class="txt"><div class="eb"><i></i>SUPPLY CHAIN · DADOS · IA</div><h1>Logística movida<br><em>por dados</em></h1>
<div class="st">Python<s>/</s>TypeScript<s>/</s>Three.js<s>/</s>Dashboards<br>Automação<s>/</s>Motion Graphics</div></div></body></html>"""
open(C+'/capa_holo.html','w').write(html)
