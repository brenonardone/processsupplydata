import base64, os, math, random
C = os.path.dirname(os.path.abspath(__file__)); SP = C + '/..'
b64 = lambda p: base64.b64encode(open(p,'rb').read()).decode()
FONTS = (f"@font-face{{font-family:Orb;src:url(data:font/ttf;base64,{b64(SP+'/fonts/Orbitron%5Bwght%5D.ttf')})}}"
         f"@font-face{{font-family:Inter;font-weight:100 900;src:url(data:font/woff2;base64,{b64(SP+'/v3/f2/inter.woff2')})}}"
         f"@font-face{{font-family:JBM;font-weight:100 800;src:url(data:font/woff2;base64,{b64(SP+'/v3/f2/jbm.woff2')})}}")
def page(A, B, name):
    random.seed(7)
    W, H = 1584, 396
    # piso em perspectiva
    hz, vx = 250, 1050
    g = []
    for i in range(-30, 31):
        x = vx + i*90
        g.append(f'<line x1="{vx}" y1="{hz}" x2="{vx+(x-vx)*6}" y2="{H+600}" />')
    y = hz + 4; k = 6
    while y < H:
        g.append(f'<line x1="0" y1="{y:.1f}" x2="{W}" y2="{y:.1f}" />'); k *= 1.35; y += k
    # racks em wireframe (esquerda, atrás da foto)
    racks = []
    for r in range(4):
        x0 = 30 + r*120; h = 150 - r*8
        for c in range(4):
            for l in range(5):
                on = random.random() < .55
                racks.append(f'<rect x="{x0+c*26}" y="{hz-h+l*h/5:.1f}" width="22" height="{h/5-4:.1f}" class="{"cx on" if on else "cx"}"/>')
    # linha de dados subindo
    pts = []
    for i in range(23):
        x = 380 + i*52; t = i/22; y = 368 - 210*t**3 + random.uniform(-7, 7)
        if x < 1250: y = max(y, 292)
        pts.append((x, y))
    path = 'M' + ' L'.join(f'{x:.0f},{y:.0f}' for x, y in pts)
    area = path + f' L{pts[-1][0]:.0f},{H} L{pts[0][0]:.0f},{H} Z'
    dots = ''.join(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{4 if i%4==0 else 2}" class="pt"/>' for i, (x, y) in enumerate(pts) if i%2==0)
    # rede de nós (canto direito)
    nodes = [(random.uniform(1180, 1570), random.uniform(20, 230)) for _ in range(16)]
    net = ''.join(f'<line x1="{a[0]:.0f}" y1="{a[1]:.0f}" x2="{b[0]:.0f}" y2="{b[1]:.0f}"/>' for i, a in enumerate(nodes) for b in nodes[i+1:] if math.dist(a, b) < 120)
    netd = ''.join(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="2.6"/>' for x, y in nodes)
    bars = ''.join(f'<rect x="{1370+i*13}" y="{360-h}" width="8" height="{h}" rx="1.5"/>' for i, h in enumerate([10,16,13,22,19,28,25,34,31,40]))
    html = f"""<!doctype html><html><head><meta charset=utf-8><style>{FONTS}
*{{box-sizing:border-box}}body{{margin:0;width:{W}px;height:{H}px;overflow:hidden;background:radial-gradient(900px 420px at 72% 40%,{B}26,transparent 65%),radial-gradient(700px 400px at 20% 100%,{A}1f,transparent 60%),#050A16;font-family:Inter;color:#EAF6FF;position:relative}}
svg{{position:absolute;inset:0}}
.grid line{{stroke:{A};stroke-opacity:.16;stroke-width:1}}
.cx{{fill:none;stroke:{A};stroke-opacity:.35;stroke-width:1}} .cx.on{{fill:{A};fill-opacity:.16}}
.ln{{fill:none;stroke:url(#gl);stroke-width:3;filter:url(#glow)}} .ar{{fill:url(#ga)}} .pt{{fill:#fff;filter:url(#glow)}}
.net line{{stroke:{B};stroke-opacity:.35}} .net circle{{fill:{B};filter:url(#glow)}}
.bars rect{{fill:{A};fill-opacity:.55}}
.scan{{position:absolute;inset:0;background:repeating-linear-gradient(0deg,rgba(255,255,255,.025) 0 1px,transparent 1px 3px)}}
.txt{{position:absolute;left:640px;top:96px;width:720px}}
.eb{{font:700 13px JBM;letter-spacing:.32em;color:{A};text-transform:uppercase;display:flex;gap:12px;align-items:center}}
.eb i{{width:34px;height:2px;background:{A};box-shadow:0 0 10px {A}}}
h1{{margin:12px 0 0;font:800 50px/1.02 Orb;letter-spacing:.02em;text-transform:uppercase}}
h1 em{{font-style:normal;background:linear-gradient(90deg,{A},{B});-webkit-background-clip:text;color:transparent;filter:drop-shadow(0 0 14px {A}66)}}
.st{{margin-top:16px;font:600 15px JBM;letter-spacing:.06em;color:#9FB3D1}}
.st b{{color:#EAF6FF;font-weight:700}} .st s{{text-decoration:none;color:{A};margin:0 8px}}
.hud{{position:absolute;width:26px;height:26px;border-color:{A};border-style:solid;opacity:.8}}
.tag{{position:absolute;font:600 10px JBM;letter-spacing:.2em;color:{A};opacity:.7}}
</style></head><body>
<svg viewBox="0 0 {W} {H}"><defs>
<linearGradient id="gl" x1="0" x2="1"><stop offset="0" stop-color="{A}" stop-opacity=".2"/><stop offset=".6" stop-color="{A}"/><stop offset="1" stop-color="{B}"/></linearGradient>
<linearGradient id="ga" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{A}" stop-opacity=".16"/><stop offset="1" stop-color="{A}" stop-opacity="0"/></linearGradient>
<filter id="glow"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
<g class="grid">{''.join(g)}</g>
<g>{''.join(racks)}</g>
<path d="{area}" class="ar"/><path d="{path}" class="ln"/>{dots}
<g class="net">{net}{netd}</g><g class="bars">{bars}</g>
</svg>
<div class="scan"></div>
<div class="hud" style="left:610px;top:76px;border-width:2px 0 0 2px"></div>
<div class="hud" style="left:1352px;top:290px;border-width:0 2px 2px 0"></div>
<div class="tag" style="left:1380px;top:372px">SYS · ONLINE</div>
<div class="tag" style="left:1470px;top:16px">v2026</div>
<div class="txt"><div class="eb"><i></i>Supply Chain · Dados · IA</div>
<h1>Logística movida<br><em>por dados</em></h1>
<div class="st"><b>Python</b><s>/</s><b>TypeScript</b><s>/</s><b>Three.js</b><s>/</s>Dashboards<s>/</s>Motion Graphics</div></div>
</body></html>"""
    open(f'{C}/{name}.html', 'w').write(html)
page('#22D3EE', '#8B5CF6', 'capa_ciano')
page('#FF7A1A', '#FF2D6F', 'capa_laranja')
