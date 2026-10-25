(function(){
'use strict';
const fmt = n => Math.round(n).toLocaleString('pt-BR');
const fp = (v,d=1) => v.toLocaleString('pt-BR',{minimumFractionDigits:d,maximumFractionDigits:d})+'%';
const REC = /[?&]rec=1/.test(location.search);
if (REC) document.body.classList.add('rec');
if (/[?&]limpo=1/.test(location.search)) document.body.classList.add('limpo');

// ================= DADOS (constantes do roteiro, cenário fictício) =================
const TOTAL_REGISTROS = 853, TOTAL_UNIDADES = 47768, PCT_DESCARTE = 1.6;
const MOTIVOS = [
  {nome:'Divergência comercial', reg:634, un:44069, cor:'#2563EB'},
  {nome:'Falha de separação',    reg:44,  un:822,   cor:'#16A34A'},
  {nome:'Prazo expirado',        reg:35,  un:1206,  cor:'#D97706'},
  {nome:'Acordo de vencidos',    reg:33,  un:104,   cor:'#DC2626'},
  {nome:'Acordo comercial',      reg:25,  un:287,   cor:'#0891B2'},
  {nome:'Outros',                reg:82,  un:1280,  cor:'#7C3AED', det:'validade curta, falta, avaria de transporte, sinistro, troca SAC, erro de expedição, extravio'},
];
const RESPONSAVEIS = [['Comercial',82.2],['Logística',15.2],['Transporte',2.3],['Qualidade',0.2]];
const PRODUTOS = [['Creatina Titan 300g',14841],['Barra Crunch Cacau 12un',7062],['Creatina Titan Limão 350g',1645],
  ['Creatina Titan Morango 300g',1512],['Barra Crunch Brownie 12un',1482],['Whey Pure Baunilha 900g',922]];
const TRANSPORTADORAS = [['TransVia','#2563EB'],['RotaSul','#16A34A'],['Expresso Pinheiro','#B45309']];
const PAL_REG = 10;                                         // 1 palete na cena = 10 registros
MOTIVOS.forEach(m=>{ m.pal = Math.round(m.reg/PAL_REG); m.pct = m.un/TOTAL_UNIDADES*100; });
const N_PAL = MOTIVOS.reduce((s,m)=>s+m.pal,0);             // 85
const PAL_DESC = Math.max(1, Math.round(N_PAL*PCT_DESCARTE/100));
const UN_DESC = TOTAL_UNIDADES*PCT_DESCARTE/100;

// ================= CENA =================
const canvas = document.getElementById('cena');
let renderer;
try { renderer = new THREE.WebGLRenderer({canvas, antialias:true, powerPreference:'high-performance', preserveDrawingBuffer:true}); }
catch(e){ document.getElementById('erro').style.display='flex'; return; }
renderer.setPixelRatio(REC ? 1 : Math.min(window.devicePixelRatio||1, 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const cs = getComputedStyle(document.documentElement);
const C = n => cs.getPropertyValue(n).trim();
const scene = new THREE.Scene();
scene.background = new THREE.Color(C('--bg'));
scene.fog = new THREE.Fog(C('--bg'), 190, 380);
const camera = new THREE.PerspectiveCamera(38, 1, .5, 900);
const V = (x,y,z) => new THREE.Vector3(x,y,z);

scene.add(new THREE.HemisphereLight(0xffffff, 0xd9cfc8, 1.05));
const sol = new THREE.DirectionalLight(0xffffff, 1.5);
sol.position.set(-40, 90, 60); sol.castShadow = true;
sol.shadow.mapSize.set(2048,2048);
Object.assign(sol.shadow.camera, {left:-100,right:100,top:60,bottom:-60,near:10,far:220});
sol.shadow.bias = -0.0005;
scene.add(sol);

const lamb = c => new THREE.MeshLambertMaterial({color:c});
const mats = {
  rack: lamb(C('--rack')), viga: lamb(C('--acc')), zona: lamb(C('--zone')), piso: lamb(C('--floor')),
  patio: lamb('#E8E2DE'), parede: new THREE.MeshLambertMaterial({color:'#D9D2CD', transparent:true, opacity:.38, depthWrite:false}),
  porta: lamb('#4A4A4A'), branco: lamb('#FFFFFF'), cinza: lamb('#9C928C'), escuro: lamb('#3A3330'),
  esteira: lamb('#5E5550'), madeira: lamb(C('--wood')), carga: lamb(0xffffff),
};
const geoBox = new THREE.BoxGeometry(1,1,1);

// ---------- animação: lotes instanciados (crescer / cair), mesmo motor do Galpão 3D ----------
const lotes = [], objs = [], ticks = [];
const easeOut = p => 1-Math.pow(1-p,3);
const easeIO = p => p<.5 ? 4*p*p*p : 1-Math.pow(-2*p+2,3)/2;
const clamp01 = v => v<0?0:v>1?1:v;
function novoLote(mat, cast){ const L={mat, cast, itens:[]}; lotes.push(L); return L; }
function caixa(L, x, y0, z, w, h, d, t0, dur, modo, cor){ L.itens.push({x, y0, z, w, h, d, t0, dur, modo:modo||'cresce', cor}); }
function montaLote(L){
  const m = new THREE.InstancedMesh(geoBox, L.mat, Math.max(1, L.itens.length));
  m.count = L.itens.length; m.castShadow = !!L.cast; m.receiveShadow = true; m.frustumCulled = false;
  if (L.itens.some(i=>i.cor)) L.itens.forEach((it,i)=>m.setColorAt(i, it.cor||new THREE.Color(0xffffff)));
  L.mesh = m; scene.add(m);
}
function atualizaLotes(t){
  lotes.forEach(L=>{
    const a = L.mesh.instanceMatrix.array;
    L.itens.forEach((it,i)=>{
      const p = clamp01((t-it.t0)/it.dur), o=i*16, s = p>0?1:0, e = easeOut(p);
      let sy, y;
      if (it.modo==='cai'){ sy=it.h*s; y = it.y0+it.h/2+(1-e)*9; }
      else { sy=Math.max(it.h*e,.001)*s; y = it.y0+sy/2; }
      a[o]=it.w*s; a[o+5]=sy; a[o+10]=it.d*s; a[o+12]=it.x; a[o+13]=y; a[o+14]=it.z; a[o+15]=1;
      a[o+1]=a[o+2]=a[o+3]=a[o+4]=a[o+6]=a[o+7]=a[o+8]=a[o+9]=a[o+11]=0;
    });
    L.mesh.instanceMatrix.needsUpdate = true;
  });
  objs.forEach(o=>{
    const p = easeOut(clamp01((t-o.t0)/o.dur));
    o.obj.visible = p>0;
    if (o.modo==='cresce') o.obj.scale.y = Math.max(p,.001);
    else if (o.mat) o.mat.opacity = o.op*p;
  });
  ticks.forEach(f=>f(t));
}
function anima(obj, t0, dur, modo, op){
  const o = {obj, t0, dur, modo};
  if (modo==='surge'){ o.mat = obj.material; o.op = op!=null?op:obj.material.opacity; obj.material.transparent = true; }
  objs.push(o); scene.add(obj); return obj;
}
function bloco(mat, w, h, d, x, y, z){ const m = new THREE.Mesh(new THREE.BoxGeometry(w,h,d).translate(0,h/2,0), mat); m.position.set(x,y,z); m.castShadow = m.receiveShadow = true; return m; }

// ---------- texto no piso ----------
const texCache = [];
const DISP = '700 64px Oswald, "Arial Narrow", sans-serif', MONO = '700 60px "JetBrains Mono", Consolas, monospace', BODY = '500 56px Inter, "Segoe UI", sans-serif';
function texto(str, x, z, alt, cor, o){
  o = o||{};
  const fam = o.fam || DISP;
  const c = document.createElement('canvas'), g = c.getContext('2d');
  g.font = fam; const w = Math.ceil(g.measureText(str).width*1.08)+16;
  c.width = w; c.height = 88;
  const pinta = () => { g.clearRect(0,0,c.width,c.height); g.font = fam; g.fillStyle = cor; g.textBaseline='middle'; g.textAlign='center'; g.fillText(str, w/2, 46); };
  pinta();
  const tex = new THREE.CanvasTexture(c); tex.userData.pinta = pinta; tex.anisotropy = 4; tex.colorSpace = THREE.SRGBColorSpace; texCache.push(tex);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(alt*w/88, alt), new THREE.MeshBasicMaterial({map:tex, transparent:true, depthWrite:false}));
  if (o.pe){ m.position.set(x, o.y, z); }                    // em pé (placa)
  else { m.rotation.x = -Math.PI/2; if (o.rot) m.rotation.z = o.rot; m.position.set(x, o.y!=null?o.y:.06, z); }
  m.renderOrder = 2;
  return m;
}
function retPiso(x0, z0, x1, z1, cor, op, y){
  const m = new THREE.Mesh(new THREE.PlaneGeometry(x1-x0, z1-z0), new THREE.MeshLambertMaterial({color:cor, transparent:true, opacity:op==null?1:op, depthWrite:false}));
  m.rotation.x = -Math.PI/2; m.position.set((x0+x1)/2, y||.03, (z0+z1)/2); m.receiveShadow = true; return m;
}
const tracejado = (pts, cor) => { const seg=[]; for(let i=0;i<pts.length-1;i++){ const a=pts[i], b=pts[i+1], L=a.distanceTo(b), n=Math.floor(L/1.6);
  for(let k=0;k<n;k++){ seg.push(a.clone().lerp(b,k/n), a.clone().lerp(b,Math.min(1,(k+.55)/n))); } }
  return new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(seg), new THREE.LineBasicMaterial({color:cor, transparent:true})); };

// ================= FASES DO ROTEIRO (segundos) =================
const F = {
  planta:{t0:0,    nome:'Planta'},
  doca:  {t0:2.0,  nome:'Doca'},
  conf:  {t0:6.0,  nome:'Conferência'},
  tri:   {t0:10.0, nome:'Triagem'},
  insp:  {t0:15.0, nome:'Inspeção'},
  dest:  {t0:18.6, nome:'Destino'},
  fim:   {t0:22.6, nome:'Tudo'},
};
const FIM = 26.0;

// ================= PLANTA =================
// fluxo da esquerda para a direita: DOCA → CONFERÊNCIA → TRIAGEM → INSPEÇÃO → DESTINO
const X0 = -64, X1 = 64, Z0 = -26, Z1 = 26;
const ZONAS = [
  {k:'doca', n:'1', nome:'DOCA',        sub:'recebimento',          x0:-62, x1:-44},
  {k:'conf', n:'2', nome:'CONFERÊNCIA', sub:'leitura da nota',      x0:-42, x1:-24},
  {k:'tri',  n:'3', nome:'TRIAGEM',     sub:'um corredor por motivo', x0:-22, x1:16},
  {k:'insp', n:'4', nome:'INSPEÇÃO',    sub:'qualidade',            x0:18,  x1:34},
  {k:'dest', n:'5', nome:'DESTINO',     sub:'estoque · avaria · descarte', x0:36, x1:62},
];
const picks = [];
function pick(x0, x1, z0, z1, h, html, t0){
  const m = new THREE.Mesh(new THREE.BoxGeometry(x1-x0, h, z1-z0), new THREE.MeshBasicMaterial());
  m.visible = false; m.position.set((x0+x1)/2, h/2, (z0+z1)/2); m.userData = {tip:html, t0}; scene.add(m); picks.push(m);
}
{
  const patio = new THREE.Mesh(new THREE.PlaneGeometry(420, 260), mats.patio);
  patio.rotation.x = -Math.PI/2; patio.position.set(0,-.05,10); patio.receiveShadow = true; scene.add(patio);
  const piso = retPiso(X0, Z0, X1, Z1, C('--floor'), 1, 0); piso.material.depthWrite = true; piso.material.transparent = false; scene.add(piso);
  const HP = 9, ESP = .3;
  const parede = (x,z,w,d) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w,HP,d).translate(0,HP/2,0), mats.parede); m.position.set(x,0,z); m.renderOrder=3; anima(m, 0, 1.4, 'cresce'); };
  parede(0, Z0, X1-X0, ESP); parede(X1, 0, ESP, Z1-Z0);
  // parede da doca com 3 vãos (portas) em z = -12, 0, 12
  [[-26,-15],[-9,-3],[3,9],[15,26]].forEach(([a,b])=>parede(X0, (a+b)/2, ESP, b-a));
  ZONAS.forEach((zn,i)=>{
    anima(retPiso(zn.x0, Z0+2, zn.x1, Z1-2, C('--zone'), 1, .02), .3+i*.12, .9, 'surge', 1);
    anima(texto(zn.n+' · '+zn.nome, (zn.x0+zn.x1)/2, Z1+2.6, 2.6, C('--ink')), .8+i*.12, .8, 'surge', 1);
    anima(texto(zn.sub, (zn.x0+zn.x1)/2, Z1+5, 1.15, C('--ink-mute'), {fam:BODY}), .9+i*.12, .8, 'surge', 1);
    if (i) anima(tracejado([V(zn.x0-1,.05,Z0+1), V(zn.x0-1,.05,Z1-1)], C('--line-strong')), .4, 1.2, 'surge', 1);
  });
  anima(texto('FUNDO DO CD', 0, Z0-3, 1.4, C('--ink-mute'), {fam:MONO}), .5, 1, 'surge', 1);
  anima(texto('PÁTIO', X0-26, Z1+3, 1.6, C('--ink-mute'), {fam:MONO}), .5, 1, 'surge', 1);
}

// ---------- caminho do fluxo (pintado no piso) ----------
const ZA = 21;                                    // corredor da frente, onde a triagem distribui
const ROTA = [V(-56,0,0), V(-24,0,0), V(-21,0,ZA), V(17,0,ZA), V(20,0,0), V(37,0,0)];
const rotaLen = []; { let s=0; ROTA.forEach((p,i)=>{ if(i) s += p.distanceTo(ROTA[i-1]); rotaLen.push(s); }); }
const ROTA_TOT = rotaLen[rotaLen.length-1];
function naRota(u){ const d = u*ROTA_TOT; let i=1; while(i<ROTA.length-1 && rotaLen[i]<d) i++;
  const a=ROTA[i-1], b=ROTA[i], f=(d-rotaLen[i-1])/(rotaLen[i]-rotaLen[i-1]||1); return a.clone().lerp(b, clamp01(f)); }
{
  const pts = ROTA.map(p=>V(p.x,.07,p.z));
  // faixa larga laranja suave + traço central
  for(let i=0;i<pts.length-1;i++){ const a=pts[i], b=pts[i+1], L=a.distanceTo(b);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.4, L), new THREE.MeshBasicMaterial({color:C('--acc'), transparent:true, opacity:.14, depthWrite:false}));
    m.rotation.x = -Math.PI/2; m.rotation.z = -Math.atan2(b.z-a.z, b.x-a.x) + Math.PI/2; m.position.copy(a.clone().lerp(b,.5)); m.position.y = .045;
    anima(m, F.doca.t0+.2+i*.15, .8, 'surge', .14); }
  anima(tracejado(pts, C('--acc')), F.doca.t0+.2, 1.2, 'surge', 1);
  // setas ao longo da rota
  const seta = new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-.6,-.55), new THREE.Vector2(.75,0), new THREE.Vector2(-.6,.55), new THREE.Vector2(-.25,0)]));
  for(let u=.03; u<1; u+=.055){ const p = naRota(u), q = naRota(Math.min(1,u+.01));
    const m = new THREE.Mesh(seta, new THREE.MeshBasicMaterial({color:C('--acc'), transparent:true, depthWrite:false}));
    m.rotation.x = -Math.PI/2; m.rotation.z = -Math.atan2(q.z-p.z, q.x-p.x); m.position.set(p.x,.08,p.z); m.renderOrder = 3;
    anima(m, F.doca.t0+.4+u*1.2, .5, 'surge', .9); }
}

// ---------- paletes: base de madeira + carga ----------
const L_base = novoLote(mats.madeira, true), L_carga = novoLote(mats.carga, true);
const PAPEL = ['#C9A27A','#B58B60','#D9C3A5','#E9E1D6','#A97E54'].map(c=>new THREE.Color(c));
let seed = 11; const rnd = () => (seed = (seed*16807)%2147483647)/2147483647;
function palete(x, y0, z, t0, cor, dur){
  caixa(L_base, x, y0, z, 1.25, .16, 1.05, t0, dur||.55, 'cai', null);
  caixa(L_carga, x, y0+.16, z, 1.12, .95, .95, t0, dur||.55, 'cai', cor || PAPEL[(rnd()*PAPEL.length)|0]);
}

// ================= 1 · DOCA =================
const DOCAS = [-12, 0, 12];
const caminhoes = [];
DOCAS.forEach((z,i)=>{
  const [nome, cor] = TRANSPORTADORAS[i];
  // porta + nivelador
  anima(bloco(mats.porta, .4, 5.2, 4.2, X0-.1, 0, z), .6+i*.1, .6, 'cresce');
  anima(bloco(mats.zona, 2.4, .35, 4.2, X0+1.3, 0, z), .8+i*.1, .5, 'cresce');
  anima(texto('DOCA '+(i+1), X0+4.6, z, 1.1, C('--ink-soft'), {fam:MONO, rot:Math.PI/2}), 1+i*.1, .6, 'surge', 1);
  // caminhão: baú + cabine + faixa da transportadora
  const g = new THREE.Group();
  const bau = bloco(mats.branco, 13, 4.1, 3.6, -7.2, .9, 0); g.add(bau);
  const faixa = bloco(lamb(cor), 13.04, .7, 3.64, -7.2, 2.2, 0); faixa.castShadow = false; g.add(faixa);
  const cab = bloco(lamb('#E9E4E1'), 3.2, 3.2, 3.4, -15.6, .9, 0); g.add(cab);
  const vidro = bloco(mats.escuro, .1, 1.1, 2.8, -17.25, 2.6, 0); g.add(vidro);
  [-2.5,-11,-15].forEach(x=>[-1.6,1.6].forEach(zz=>{ const r = new THREE.Mesh(new THREE.CylinderGeometry(.55,.55,.5,14).rotateX(Math.PI/2), mats.escuro); r.position.set(x,.55,zz); r.castShadow = true; g.add(r); }));
  g.position.set(X0-1, 0, z); scene.add(g);
  const t0 = F.doca.t0 + i*.45;
  caminhoes.push(g);
  ticks.push(t=>{ const p = easeOut(clamp01((t-t0)/1.6)); g.visible = t >= t0-.01; g.position.x = X0-1 - (1-p)*46; });
  pick(X0-19, X0-1, z-2, z+2, 5, `<b>${nome}</b><br>transportadora da devolução · doca ${i+1}`, t0);
  // descarga: 4 paletes por doca na área de espera
  for(let k=0;k<4;k++) palete(X0+5.5+(k%2)*1.9, 0, z-1.1+((k/2)|0)*2.2, t0+1.6+k*.22);
});
pick(-62, -44, -24, 24, 1, `<b>1 · Doca</b><br>3 transportadoras trazem as devoluções<br>área de espera antes da conferência`, F.doca.t0);

// ================= 2 · CONFERÊNCIA =================
const XS = -33;   // pórtico do scanner
{
  const t0 = F.conf.t0-1.2;
  anima(bloco(mats.esteira, 20, .9, 2.2, -34, 0, 0), t0, .8, 'cresce');           // esteira
  for(let x=-43.5; x<=-24.5; x+=1.2) anima(bloco(mats.cinza, .15, .95, 2.3, x, 0, 0), t0+.2, .6, 'cresce');
  // pórtico
  [-1.7, 1.7].forEach(z=>anima(bloco(mats.rack, .5, 4.2, .5, XS, 0, z), t0+.3, .7, 'cresce'));
  anima(bloco(mats.rack, .6, .5, 3.9, XS, 4.2, 0), t0+.6, .5, 'cresce');
  const luz = new THREE.Mesh(new THREE.BoxGeometry(.2, .08, 3.2), new THREE.MeshBasicMaterial({color:C('--acc'), transparent:true}));
  luz.position.set(XS, 4.15, 0); scene.add(luz);
  const feixe = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), new THREE.MeshBasicMaterial({color:C('--acc'), transparent:true, opacity:0, side:THREE.DoubleSide, depthWrite:false}));
  feixe.rotation.y = Math.PI/2; feixe.position.set(XS, 2.45, 0); scene.add(feixe);
  ticks.push(t=>{ const on = t >= F.conf.t0; luz.visible = t >= t0+.8; feixe.material.opacity = on ? .10+.10*(.5+.5*Math.sin(t*9)) : 0; });
  // bancadas de conferência
  [-9, 9].forEach((z,i)=>{
    anima(bloco(mats.branco, 7, .95, 2.2, -33, 0, z), t0+.4+i*.2, .7, 'cresce');
    anima(bloco(mats.escuro, 1.2, .8, .15, -33, .95, z+(z<0?.7:-.7)), t0+.8+i*.2, .5, 'cresce');
  });
  anima(texto('SCANNER', XS, 3.5, 1.1, C('--rack'), {fam:MONO}), t0+.8, .6, 'surge', 1);
  anima(texto('bancada', -33, -12, 1, C('--ink-mute'), {fam:BODY}), t0+.8, .6, 'surge', 1);
  anima(texto('bancada', -33, 12, 1, C('--ink-mute'), {fam:BODY}), t0+.8, .6, 'surge', 1);
  pick(-43, -23, -11, 11, 5, `<b>2 · Conferência</b><br>${fmt(TOTAL_REGISTROS)} registros · ${fmt(TOTAL_UNIDADES)} unidades<br>cada nota passa no scanner`, F.conf.t0);
}

// ================= 3 · TRIAGEM =================
const LANE_W = 6, LX0 = -19;
MOTIVOS.forEach((m,i)=>{
  const xc = LX0 + i*LANE_W + LANE_W/2 - .5, zf = 16, zb = -23, cor = new THREE.Color(m.cor);
  const t0 = F.tri.t0 + i*.55;
  // faixas da cor do motivo
  [-LANE_W/2+.35, LANE_W/2-.35].forEach(dx=>anima(retPiso(xc+dx-.15, zb, xc+dx+.15, zf, m.cor, 1, .05), t0-.8, .6, 'surge', 1));
  anima(retPiso(xc-LANE_W/2+.5, zb, xc+LANE_W/2-.5, zf, m.cor, .07, .04), t0-.8, .6, 'surge', .07);
  // nome ao longo do corredor + números na frente
  anima(texto(m.nome.toUpperCase(), xc, (zf+zb)/2+3, 1.35, m.cor, {rot:Math.PI/2}), t0-.4, .6, 'surge', 1);
  anima(texto(fmt(m.reg)+' reg', xc, zf+1.6, 1.15, C('--ink'), {fam:MONO}), t0, .6, 'surge', 1);
  anima(texto(fp(m.pct)+' un.', xc, zf+3.1, 1, C('--ink-soft'), {fam:MONO}), t0+.1, .6, 'surge', 1);
  // paletes: 2 colunas × 3 níveis, do fundo para a frente
  const tinta = new THREE.Color('#E9E1D6').lerp(cor, .55);
  for(let k=0;k<m.pal;k++){
    const lvl = (k/2|0)%3, row = (k/6)|0, col = k%2;
    palete(xc-.85+col*1.7, lvl*1.14, zb+1.6+row*1.5, t0+.15+k*.028, tinta, .45);
  }
  pick(xc-LANE_W/2, xc+LANE_W/2, zb, zf+4, 4, `<b>${m.nome}</b><br>${fmt(m.reg)} registros · ${fmt(m.un)} unidades (${fp(m.pct)})${m.det?'<br>'+m.det:''}<br>${m.pal} paletes na cena`, t0);
});

// ================= 4 · INSPEÇÃO =================
const lampadas = [];
{
  const t0 = F.insp.t0-1.4;
  anima(bloco(mats.esteira, 17, .9, 2.2, 26.5, 0, 0), t0, .8, 'cresce');
  [-7, 7].forEach((z,i)=>{
    anima(bloco(mats.branco, 8, .95, 3, 26, 0, z), t0+.3+i*.2, .7, 'cresce');
    anima(bloco(mats.cinza, .25, 3.6, .25, 30.5, 0, z), t0+.5+i*.2, .6, 'cresce');
    const l = new THREE.Mesh(new THREE.SphereGeometry(.45, 16, 12), new THREE.MeshBasicMaterial({color:'#16A34A'}));
    l.position.set(30.5, 3.9, z); scene.add(l); lampadas.push(l);
    anima(texto(i?'ruim':'bom', 26, z+(i?2.6:-2.6), 1.2, i?'#DC2626':'#16A34A', {fam:MONO}), t0+.8, .6, 'surge', 1);
  });
  ticks.push(t=>{ lampadas.forEach((l,i)=>{ l.visible = t >= t0+.9; const ruim = i===1 && Math.sin(t*3.1)>.2; l.material.color.set(i===0 ? '#16A34A' : (ruim ? '#DC2626' : '#F5B7B1')); }); });
  pick(18, 34, -11, 11, 5, `<b>4 · Inspeção de qualidade</b><br>separa o que volta ao estoque do que vai para avaria ou descarte`, F.insp.t0);
}

// ================= 5 · DESTINO =================
const DZ = { est:[-23,-5], quar:[-2,8], desc:[11,22] };
{
  const t0 = F.dest.t0;
  // Reentrada no estoque: 2 porta-paletes (mesmo desenho do Galpão 3D)
  const L_up = novoLote(mats.rack, true), L_vg = novoLote(mats.viga, true);
  const NIV = 4, PASSO = 1.45, HR = NIV*PASSO+.3, Z0e = DZ.est[0]+1, Z1e = DZ.est[1]-1;
  const racks = [[40, 1], [50.5, 1], [54.5, 1]];
  const vagas = [];
  [41, 47.5, 54].forEach((xr,ri)=>{
    const tR = t0-2.2+ri*.25, n = 9, st = (Z1e-Z0e)/n;
    for(let i=0;i<=n;i++){ const z = Z0e+i*st; [xr-.65, xr+.65].forEach(x=>caixa(L_up, x, 0, z, .14, HR, .14, tR, .8)); }
    for(let l=1;l<=NIV;l++){ [xr-.65, xr+.65].forEach(x=>caixa(L_vg, x, l*PASSO-.12, (Z0e+Z1e)/2, .12, .12, Z1e-Z0e, tR+.15, .8)); }
    for(let l=0;l<NIV;l++) for(let i=0;i<n;i++) vagas.push({x:xr, y:l*PASSO+.02, z:Z0e+(i+.5)*st, ord:ri*100+l*10+i});
  });
  vagas.sort((a,b)=>(a.y-b.y)||(a.ord-b.ord));
  const N_EST = N_PAL - PAL_DESC;           // tudo que não é descarte: volta ao estoque ou segue em análise
  const verde = new THREE.Color('#E9E1D6').lerp(new THREE.Color('#16A34A'), .35);
  for(let k=0;k<Math.min(N_EST, vagas.length);k++){ const v = vagas[k]; palete(v.x, v.y, v.z, t0+.2+k*.03, verde, .4); }
  anima(texto('REENTRADA NO ESTOQUE', 48, DZ.est[1]+1.4, 1.35, '#16A34A'), t0-.4, .6, 'surge', 1);
  pick(38, 61, DZ.est[0], DZ.est[1]+2, 6, `<b>Reentrada no estoque</b><br>itens mais devolvidos:<br>${PRODUTOS.map(([n,u])=>`${n} · ${fmt(u)} un.`).join('<br>')}`, t0);
  // Avaria / quarentena: gaiola tracejada
  { const w = 20, d = DZ.quar[1]-DZ.quar[0], h = 3.4, g = new THREE.BoxGeometry(w, h, d).translate(0,h/2,0);
    const vol = new THREE.Mesh(g, new THREE.MeshBasicMaterial({color:'#D97706', transparent:true, opacity:.07, depthWrite:false}));
    vol.position.set(48.5, 0, (DZ.quar[0]+DZ.quar[1])/2); anima(vol, t0-.2, .8, 'cresce');
    const ed = new THREE.LineSegments(new THREE.EdgesGeometry(g), new THREE.LineDashedMaterial({color:'#D97706', dashSize:.6, gapSize:.4}));
    ed.computeLineDistances(); ed.position.copy(vol.position); anima(ed, t0-.2, .8, 'cresce');
    anima(texto('AVARIA · QUARENTENA', 48.5, DZ.quar[1]+1.4, 1.35, '#D97706'), t0, .6, 'surge', 1);
    pick(38.5, 58.5, DZ.quar[0], DZ.quar[1]+2, 4, `<b>Avaria / quarentena</b><br>em análise da qualidade<br>volume não informado na base`, t0); }
  // Descarte: caçamba
  { const xc = 48.5, zc = (DZ.desc[0]+DZ.desc[1])/2, tD = t0+.6;
    const cac = new THREE.Group();
    const fundo = bloco(mats.escuro, 9, .3, 6, 0, 0, 0); cac.add(fundo);
    [[0,0,3,9,.3],[0,0,-3,9,.3],[4.5,0,0,.3,6],[-4.5,0,0,.3,6]].forEach(([x,y,z,w,d])=>cac.add(bloco(lamb('#7F1D1D'), w, 2.2, d, x, y, z)));
    cac.position.set(xc, 0, zc); anima(cac, tD-.6, .7, 'cresce');
    for(let k=0;k<PAL_DESC;k++) palete(xc-1+k*2, .3, zc, tD+.9+k*.3, new THREE.Color('#E9E1D6').lerp(new THREE.Color('#DC2626'), .45), .6);
    anima(texto('DESCARTE · '+fp(PCT_DESCARTE), xc, DZ.desc[1]+1.4, 1.35, '#DC2626'), tD, .6, 'surge', 1);
    pick(42, 55, DZ.desc[0], DZ.desc[1]+2, 3, `<b>Descarte</b><br>${fp(PCT_DESCARTE)} das unidades · ≈ ${fmt(UN_DESC)} un.`, tD); }
  // saídas do fluxo para os 3 destinos
  [[DZ.est[1]+.5,'#16A34A'],[(DZ.quar[0]+DZ.quar[1])/2,'#D97706'],[DZ.desc[0]-.5,'#DC2626']].forEach(([z,cor],i)=>
    anima(tracejado([V(37,.07,0), V(39,.07,z)], cor), t0-.3+i*.15, .6, 'surge', 1));
}

// ---------- cargas em movimento pela rota (decorativas) ----------
const N_MOV = 14;
const movB = new THREE.InstancedMesh(geoBox, mats.madeira, N_MOV), movC = new THREE.InstancedMesh(geoBox, mats.carga, N_MOV);
[movB, movC].forEach(m=>{ m.castShadow = true; m.frustumCulled = false; scene.add(m); });
for(let i=0;i<N_MOV;i++) movC.setColorAt(i, PAPEL[i%PAPEL.length]);
const dm = new THREE.Object3D();
ticks.push(t=>{
  for(let i=0;i<N_MOV;i++){
    const u = ((t-F.doca.t0-1.4)*.055 + i/N_MOV) % 1, ativo = t > F.doca.t0+1.4 + 0 && u >= 0;
    // cada carga só entra na rota depois que a sua zona já foi montada
    const p = naRota(Math.max(0,u)), lib = p.x < -24 ? F.doca.t0+1.5 : p.x < 17.5 ? F.conf.t0 : F.insp.t0;
    const s = ativo && t >= lib ? 1 : 0;
    const q = naRota(Math.min(1, Math.max(0,u)+.004)), ang = Math.atan2(q.z-p.z, q.x-p.x);
    const yb = (p.x > -44 && p.x < -23.5 && Math.abs(p.z) < .1) || (p.x > 18 && p.x < 35 && Math.abs(p.z) < .1) ? .95 : 0;
    dm.position.set(p.x, yb+.08, p.z); dm.rotation.set(0,-ang,0); dm.scale.set(1.2*s, .16*s, 1*s); dm.updateMatrix(); movB.setMatrixAt(i, dm.matrix);
    dm.position.y = yb+.16+.47; dm.scale.set(1.05*s, .9*s, .9*s); dm.updateMatrix(); movC.setMatrixAt(i, dm.matrix);
  }
  movB.instanceMatrix.needsUpdate = movC.instanceMatrix.needsUpdate = true;
});
lotes.forEach(montaLote);

// ================= CÂMERA: roteiro + modo livre =================
const KF = [ // t, câmera, alvo
  [0,    [0, 120, 150],   [0, 0, 2]],
  [2.4,  [-30, 62, 92],   [-18, 0, 2]],
  [5.2,  [-96, 24, 44],   [-58, 1, 0]],
  [8.6,  [-50, 15, 24],   [-33, 2, 0]],
  [12.2, [-6, 34, 56],    [-2, 1, -3]],
  [14.6, [20, 22, 44],    [0, 2, -4]],
  [17.2, [38, 15, 22],    [27, 2, 0]],
  [20.8, [90, 46, 60],    [48, 1, 3]],
  [23.6, [44, 82, 106],   [10, 0, 2]],
  [FIM,  [10, 104, 134],  [10, 0, 4]],
];
const curvaP = new THREE.CatmullRomCurve3(KF.map(k=>V(...k[1])), false, 'centripetal');
const curvaT = new THREE.CatmullRomCurve3(KF.map(k=>V(...k[2])), false, 'centripetal');
const alvo = new THREE.Vector3();
let retrato = false;
function camRoteiro(t){
  t = Math.min(Math.max(t,0),FIM);
  let i = 0; while(i<KF.length-2 && t>KF[i+1][0]) i++;
  const u = clamp01((t-KF[i][0])/(KF[i+1][0]-KF[i][0]));
  const s = Math.min(1, (i + easeIO(u)*.6 + u*.4) / (KF.length-1));
  camera.position.copy(curvaP.getPoint(s)); alvo.copy(curvaT.getPoint(s));
  if (retrato){ const d = camera.position.clone().sub(alvo); camera.position.copy(alvo).add(d.multiplyScalar(1.7)); }
  camera.lookAt(alvo);
}
const orb = {r:150, th:0, ph:1, alvo:new THREE.Vector3(), d:{r:150,th:0,ph:1,alvo:new THREE.Vector3()}};
function syncOrb(){
  const v = camera.position.clone().sub(alvo);
  orb.r = orb.d.r = v.length(); orb.th = orb.d.th = Math.atan2(v.x, v.z); orb.ph = orb.d.ph = Math.acos(clamp01(v.y/orb.r));
  orb.alvo.copy(alvo); orb.d.alvo.copy(alvo);
}
function camLivre(){
  const k = .18;
  orb.r += (orb.d.r-orb.r)*k; orb.th += (orb.d.th-orb.th)*k; orb.ph += (orb.d.ph-orb.ph)*k; orb.alvo.lerp(orb.d.alvo, k);
  camera.position.set(orb.alvo.x + orb.r*Math.sin(orb.ph)*Math.sin(orb.th), orb.alvo.y + orb.r*Math.cos(orb.ph), orb.alvo.z + orb.r*Math.sin(orb.ph)*Math.cos(orb.th));
  camera.lookAt(orb.alvo);
}

// ================= HUD =================
const $ = id => document.getElementById(id);
const M0 = MOTIVOS[0];
const LEG = {
  planta:'Um CD, cinco etapas: <b>doca → conferência → triagem → inspeção → destino</b>.',
  doca:'<b>Doca.</b> Três transportadoras trazem as devoluções e descarregam na área de espera.',
  conf:`<b>Conferência.</b> Cada nota passa no scanner: <b>${fmt(TOTAL_REGISTROS)} registros</b> e <b>${fmt(TOTAL_UNIDADES)} unidades</b> em 50 dias.`,
  tri:`<b>Triagem.</b> Um corredor por motivo. <b>${M0.nome}</b> soma ${fmt(M0.reg)} registros e ${fp(M0.pct)} das unidades.`,
  insp:'<b>Inspeção.</b> A qualidade separa o que volta ao estoque do que vai para avaria ou descarte.',
  dest:`<b>Destino.</b> O que passa na inspeção volta ao estoque. O descarte fica em <b>${fp(PCT_DESCARTE)}</b> das unidades (≈ ${fmt(UN_DESC)}).`,
  fim:`<b>Quem responde:</b> ${RESPONSAVEIS.map(([n,p])=>`${n} ${fp(p)}`).join(' · ')}.`,
};
$('legenda').innerHTML = MOTIVOS.map(m=>`<span><i class="sw" style="background:${m.cor}"></i>${m.nome}</span>`).join('')
  + `<span><i class="sw" style="background:var(--acc)"></i>fluxo</span><span><i class="sw" style="background:var(--rack)"></i>porta-palete</span>`;
const ORDEM = ['planta','doca','conf','tri','insp','dest','fim'];
const chips = ORDEM.slice(1).map(k=>{
  const b = document.createElement('button'); b.className='fase'; b.textContent=F[k].nome; b.dataset.k=k;
  b.addEventListener('click',()=>{ const fim = k==='fim'; ir(fim?FIM:F[k].t0+.01); tocando = !fim; setLivre(false); botoes(); });
  $('fases').appendChild(b); return b;
});
let legAtual = '';
function hud(t){
  const pC = easeIO(clamp01((t-F.conf.t0)/3.4));
  const pT = easeIO(clamp01((t-F.tri.t0)/3.2));
  const pD = easeIO(clamp01((t-F.dest.t0-.6)/2.4));
  $('k-reg').textContent = fmt(TOTAL_REGISTROS*pC);
  $('k-un').textContent = fmt(TOTAL_UNIDADES*pC);
  $('k-mot').textContent = pT>0 ? fp(M0.pct*pT) : '—';
  $('k-mot-s').textContent = pT>0 ? `${M0.nome} · ${fmt(M0.un*pT)} un.` : 'das unidades';
  $('k-bar').style.width = (M0.pct*pT)+'%';
  $('k-desc').textContent = pD>0 ? fp(PCT_DESCARTE*pD) : '—';
  $('k-desc-s').textContent = pD>0 ? `≈ ${fmt(UN_DESC*pD)} unidades` : 'das unidades';
  const fimOn = t >= F.fim.t0;
  $('k-fim').style.display = fimOn ? '' : 'none';
  if (fimOn){ $('k-fim-v').textContent = `${RESPONSAVEIS[0][0]} ${fp(RESPONSAVEIS[0][1])}`; $('k-fim-s').textContent = RESPONSAVEIS.slice(1).map(([n,p])=>`${n} ${fp(p)}`).join(' · '); }
  let k = 'planta'; ORDEM.forEach(f=>{ if (t >= F[f].t0) k = f; });
  if (k !== legAtual){ legAtual = k; $('leg').innerHTML = LEG[k]; chips.forEach(c=>c.classList.toggle('on', c.dataset.k===k)); }
  $('tempo').textContent = t.toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1})+'s';
  $('scrub').value = Math.round(t/FIM*1000);
}

// ================= LOOP =================
let t = 0, tocando = true, livre = false, ultimo = performance.now(), sujo = true, tUlt = -1;
const reduz = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
function ir(nt){ t = Math.max(0, Math.min(FIM, nt)); sujo = true; }
function botoes(){ $('b-play').textContent = tocando ? '❚❚' : '▶'; $('b-livre').setAttribute('aria-pressed', livre); }
function setLivre(v){ if (v && !livre) syncOrb(); livre = v; botoes(); }
$('b-play').onclick = () => { if (!tocando && t>=FIM) ir(0); tocando = !tocando; if (tocando) setLivre(false); botoes(); };
$('b-replay').onclick = () => { ir(0); tocando = true; setLivre(false); };
$('b-livre').onclick = () => setLivre(!livre);
$('scrub').oninput = e => { ir(e.target.value/1000*FIM); tocando = false; botoes(); };
window.__seek = s => { ir(s); tocando = false; botoes(); quadro(); };
window.__FIM = FIM;

function redimensiona(){
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false); camera.aspect = w/h; retrato = w/h < 1;
  camera.fov = retrato ? 58 : 38; camera.updateProjectionMatrix(); sujo = true;
}
addEventListener('resize', redimensiona); redimensiona();

function quadro(){
  const agora = performance.now(), dt = Math.min(.1, (agora-ultimo)/1000); ultimo = agora;
  if (tocando){ t += dt; if (t >= FIM){ t = FIM; tocando = false; if (!livre) setLivre(true); botoes(); } sujo = true; }
  if (sujo || t !== tUlt){ atualizaLotes(t); hud(t); tUlt = t; }
  if (livre) camLivre(); else camRoteiro(t);
  renderer.render(scene, camera);
  sujo = false;
}
function loop(){ quadro(); requestAnimationFrame(loop); }

// ---------- interação (girar, mover, zoom, toque) ----------
const ptrs = new Map(); let modoPan = false, pinch0 = 0, toque0 = null;
canvas.addEventListener('contextmenu', e=>e.preventDefault());
canvas.addEventListener('pointerdown', e=>{
  canvas.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, {x:e.clientX, y:e.clientY});
  toque0 = {x:e.clientX, y:e.clientY};
  if (!livre) setLivre(true);
  modoPan = e.button===2 || e.shiftKey || ptrs.size===2; canvas.classList.add('drag'); if (e.pointerType==='mouse') dica(null);
  if (ptrs.size===2){ const [a,b]=[...ptrs.values()]; pinch0 = Math.hypot(a.x-b.x,a.y-b.y); }
});
canvas.addEventListener('pointermove', e=>{
  const p = ptrs.get(e.pointerId);
  if (!p){ dica(e); return; }
  const dx = e.clientX-p.x, dy = e.clientY-p.y; p.x = e.clientX; p.y = e.clientY;
  if (ptrs.size===2){
    const [a,b]=[...ptrs.values()], d = Math.hypot(a.x-b.x,a.y-b.y);
    if (pinch0) orb.d.r = Math.min(320, Math.max(12, orb.d.r*pinch0/d)); pinch0 = d;
  }
  if (modoPan){
    const s = orb.d.r*.0012, th = orb.d.th;
    orb.d.alvo.x += (-Math.cos(th)*dx - Math.sin(th)*dy*1.4)*s*(ptrs.size===2?.5:1);
    orb.d.alvo.z += ( Math.sin(th)*dx - Math.cos(th)*dy*1.4)*s*(ptrs.size===2?.5:1);
  } else {
    orb.d.th -= dx*.006; orb.d.ph = Math.min(1.48, Math.max(.12, orb.d.ph - dy*.005));
  }
});
const solta = e => {
  ptrs.delete(e.pointerId);
  if (!ptrs.size){ canvas.classList.remove('drag'); modoPan=false; }
  pinch0=0;
  // toque curto no celular mostra a dica da área
  if (e.pointerType!=='mouse' && toque0 && Math.hypot(e.clientX-toque0.x, e.clientY-toque0.y) < 8) dica(e, true);
};
canvas.addEventListener('pointerup', solta); canvas.addEventListener('pointercancel', solta);
canvas.addEventListener('wheel', e=>{ e.preventDefault(); if (!livre) setLivre(true); orb.d.r = Math.min(320, Math.max(12, orb.d.r*Math.exp(e.deltaY*.0011))); }, {passive:false});
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), tip = $('tip');
let tDica = 0, tipTimer = 0;
function dica(e, toque){
  if (!e){ tip.classList.remove('on'); return; }
  const agora = performance.now(); if (!toque && agora-tDica < 40) return; tDica = agora;
  ndc.set(e.clientX/innerWidth*2-1, -(e.clientY/innerHeight)*2+1);
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects(picks, false).find(h=>t >= h.object.userData.t0);
  if (hit){
    tip.innerHTML = hit.object.userData.tip;
    const x = Math.min(innerWidth-160, Math.max(160, e.clientX));
    tip.style.left = x+'px'; tip.style.top = (e.clientY-8)+'px'; tip.classList.add('on');
    if (toque){ clearTimeout(tipTimer); tipTimer = setTimeout(()=>tip.classList.remove('on'), 3500); }
  } else tip.classList.remove('on');
}
canvas.addEventListener('pointerleave', ()=>dica(null));

const inicia = () => { texCache.forEach(tx=>{ tx.userData.pinta(); tx.needsUpdate = true; }); if (reduz && !REC){ t = FIM; tocando = false; setLivre(true); } if (REC) tocando = false; camRoteiro(t); botoes(); loop(); window.__pronto = true; };
let ok = false; const go = () => { if (!ok){ ok = true; inicia(); } };
const fontes = document.fonts ? Promise.all(['700 64px Oswald','500 56px Inter','700 60px "JetBrains Mono"'].map(f=>document.fonts.load(f))).catch(()=>{}) : Promise.resolve();
fontes.then(go); setTimeout(go, 2500);
})();
