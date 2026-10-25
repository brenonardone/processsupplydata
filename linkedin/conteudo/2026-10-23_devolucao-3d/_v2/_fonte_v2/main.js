// Devolução 3D · v2 cinematográfica — CD Aurora (cenário fictício)
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { SSAOPass } from 'three/examples/jsm/postprocessing/SSAOPass.js';
import { BokehPass } from 'three/examples/jsm/postprocessing/BokehPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import gsap from 'gsap';

// ===================== DADOS (constantes do cenário fictício) =====================
const EMPRESA = 'Vitalis Nutri', UNIDADE = 'CD Aurora';
const DIA0 = {d:1, m:9}, N_DIAS = 50;                          // 01/09 a 20/10
const TOTAL_REGISTROS = 853, TOTAL_UNIDADES = 47768, PCT_DESCARTE = 1.6;
const MOTIVOS = [
  {nome:'Divergência Comercial', reg:634, un:44069, cor:'#3B82F6'},
  {nome:'Falha de Separação',    reg:44,  un:822,   cor:'#22C55E'},
  {nome:'Prazo Expirado',        reg:35,  un:1206,  cor:'#F59E0B'},
  {nome:'Acordo de Vencidos',    reg:33,  un:104,   cor:'#EF4444'},
  {nome:'Acordo Comercial',      reg:25,  un:287,   cor:'#22D3EE'},
  {nome:'Outros',                reg:82,  un:1280,  cor:'#A78BFA', det:'validade curta, falta, avaria de transporte, sinistro, troca SAC, erro de expedição, extravio'},
];
const RESPONSAVEIS = [
  {nome:'Comercial', pct:82.2, cor:'#3B82F6'}, {nome:'Logística', pct:15.2, cor:'#22C55E'},
  {nome:'Transporte', pct:2.3, cor:'#F59E0B'}, {nome:'Qualidade', pct:0.2, cor:'#EF4444'},
];
const PRODUTOS = [
  {nome:'Creatina Titan 300g', un:14841}, {nome:'Barra Crunch Cacau 12un', un:7062},
  {nome:'Creatina Titan Limão 350g', un:1645}, {nome:'Creatina Titan Morango 300g', un:1512},
  {nome:'Barra Crunch Brownie 12un', un:1482}, {nome:'Whey Pure Baunilha 900g', un:922},
];
const TRANSPORTADORAS = [{nome:'TransVia', cor:'#2563EB'}, {nome:'RotaSul', cor:'#16A34A'}, {nome:'Expresso Pinheiro', cor:'#B45309'}];
const CONFERENTES = ['Marina', 'Caio', 'Bruna', 'Tiago'], LIDER = 'Renata';
const PICOS = {'09/09':2.6, '30/09':4.2, '07/10':2.9, '08/10':2.6};   // peso relativo ilustrativo
const FILME = 75;                                                     // segundos do modo filme (= 01/09 → 20/10)
const NEON = {ciano:'#22D3EE', verde:'#22C55E', ambar:'#F59E0B', verm:'#EF4444'};

// ===================== UTILITÁRIOS =====================
const $ = id => document.getElementById(id);
const clamp01 = v => Math.max(0, Math.min(1, v));
const ease = u => u<.5 ? 2*u*u : 1-Math.pow(-2*u+2,2)/2;
const lerp = (a,b,u) => a+(b-a)*u;
const fmt = n => Math.round(n).toLocaleString('pt-BR');
const pct = (v,d=1) => v.toLocaleString('pt-BR',{minimumFractionDigits:d,maximumFractionDigits:d})+'%';
const hash = i => { const s = Math.sin(i*12.9898+78.233)*43758.5453; return s-Math.floor(s); };
const Q = new URLSearchParams(location.search), REC = Q.get('rec')==='1';
const MOBILE = matchMedia('(max-width:820px)').matches || /Mobi|Android/i.test(navigator.userAgent);

// ===================== CALENDÁRIO =====================
const dias = [];
for (let i=0; i<N_DIAS; i++){
  const dt = new Date(2026, DIA0.m-1, DIA0.d+i), rot = String(dt.getDate()).padStart(2,'0')+'/'+String(dt.getMonth()+1).padStart(2,'0');
  const dom = dt.getDay()===0, sab = dt.getDay()===6;
  dias.push({rot, w: PICOS[rot] || (dom ? .25 : sab ? .55 : .75 + .5*hash(i+3)), pico:!!PICOS[rot]});
}
const SOMA_W = dias.reduce((a,d)=>a+d.w,0); { let a = 0; dias.forEach(d=>{ d.f0 = a/SOMA_W; a += d.w; d.f1 = a/SOMA_W; }); }
const DT = FILME/N_DIAS;
const diaDe = T => Math.min(N_DIAS-1, Math.max(0, Math.floor(T/DT)));
const fracAcum = T => { const i = diaDe(T), u = clamp01(T/DT - i); return lerp(dias[i].f0, dias[i].f1, u); };
const nCam = d => d<0||d>=N_DIAS ? 0 : dias[d].pico ? (dias[d].w > 3.5 ? 3 : 2) : (dias[d].w > .4 ? 1 : 0);
// distância acumulada das esteiras (acelera nos picos), determinística
const VEL = dias.map(d=>.55 + .28*d.w), DIST0 = []; { let s = 0; VEL.forEach(v=>{ DIST0.push(s); s += v*DT; }); }
const distEst = T => { const i = diaDe(T); return DIST0[i] + VEL[i]*(T - i*DT); };
const luzDia = T => .5 - .5*Math.cos(2*Math.PI*(T/(DT*7)));   // ciclo dia/noite semanal; começa de madrugada

// ===================== RENDERER + QUALIDADE =====================
const canvas = $('cena');
const renderer = new THREE.WebGLRenderer({canvas, antialias:false, powerPreference:'high-performance', preserveDrawingBuffer:REC});
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.25;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
let QUAL = Q.get('q') || (MOBILE ? 'media' : 'alta');
renderer.setPixelRatio(REC ? 1 : Math.min(devicePixelRatio||1, QUAL==='alta' ? 1.5 : 1.25));
const scene = new THREE.Scene();
const COR_NOITE = new THREE.Color('#050913'), COR_DIA = new THREE.Color('#132238');
scene.background = new THREE.Color('#0B1220');
scene.fog = new THREE.FogExp2('#0B1220', .0085);
const camera = new THREE.PerspectiveCamera(34, 16/9, .3, 900);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture;

const hemi = new THREE.HemisphereLight(0x9FC3FF, 0x0B1220, .6); scene.add(hemi);
const sol = new THREE.DirectionalLight(0xFFE2C4, 2.2); sol.position.set(-40, 70, 45);
sol.castShadow = true; sol.shadow.mapSize.set(2048, 2048); sol.shadow.radius = 4; sol.shadow.bias = -.0004;
Object.assign(sol.shadow.camera, {left:-60, right:60, top:40, bottom:-40, near:10, far:200}); scene.add(sol);
const area = new THREE.DirectionalLight(0x7FB4FF, .5); area.position.set(40, 40, -30); scene.add(area);

// ===================== MATERIAIS =====================
function texCanvas(w, h, desenha, rep){ const c = document.createElement('canvas'); c.width = w; c.height = h; desenha(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (rep){ t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); } return t; }
const texConcreto = texCanvas(512, 512, (g,w,h)=>{ g.fillStyle = '#2B3647'; g.fillRect(0,0,w,h);
  for (let i=0;i<9000;i++){ const v = 30+Math.random()*40; g.fillStyle = `rgba(${v},${v+8},${v+20},${Math.random()*.18})`; g.fillRect(Math.random()*w, Math.random()*h, 2, 2); }
  g.strokeStyle = 'rgba(10,16,28,.5)'; g.lineWidth = 2; g.strokeRect(0,0,w,h); }, [10, 5]);
const texPapelao = texCanvas(256, 256, (g,w,h)=>{ g.fillStyle = '#B08455'; g.fillRect(0,0,w,h);
  for (let i=0;i<2600;i++){ g.fillStyle = `rgba(${90+Math.random()*60},${60+Math.random()*40},30,${Math.random()*.15})`; g.fillRect(Math.random()*w, Math.random()*h, 1+Math.random()*3, 1); }
  g.fillStyle = 'rgba(214,180,128,.85)'; g.fillRect(w*.42, 0, w*.16, h);           // fita adesiva
  g.fillStyle = 'rgba(40,30,20,.55)'; g.fillRect(w*.08, h*.7, w*.22, h*.08); g.fillRect(w*.08, h*.82, w*.3, h*.04); });
const MAT = {
  piso: new THREE.MeshStandardMaterial({map:texConcreto, color:'#AEB9CC', roughness:.28, metalness:.2, envMapIntensity:.9}),
  base: new THREE.MeshStandardMaterial({color:'#0F1828', roughness:.6, metalness:.3}),
  metal: new THREE.MeshStandardMaterial({color:'#A9B6C8', roughness:.32, metalness:.9}),
  metalEsc: new THREE.MeshStandardMaterial({color:'#323E52', roughness:.45, metalness:.75}),
  vidro: new THREE.MeshStandardMaterial({color:'#9FD8FF', roughness:.05, metalness:.1, transparent:true, opacity:.14, depthWrite:false}),
  papelao: new THREE.MeshStandardMaterial({map:texPapelao, roughness:.92, metalness:0}),
  madeira: new THREE.MeshStandardMaterial({color:'#9C7A4F', roughness:.85}),
  borracha: new THREE.MeshStandardMaterial({color:'#11151C', roughness:.9}),
  esteira: new THREE.MeshStandardMaterial({color:'#1B2433', roughness:.7, metalness:.3}),
};
const neon = (cor, k=2.4) => new THREE.MeshBasicMaterial({color:new THREE.Color(cor).multiplyScalar(k), toneMapped:false});
const neonT = (cor, k=2, op=.6) => new THREE.MeshBasicMaterial({color:new THREE.Color(cor).multiplyScalar(k), toneMapped:false, transparent:true, opacity:op, depthWrite:false, blending:THREE.AdditiveBlending});
const pintura = cor => new THREE.MeshStandardMaterial({color:cor, roughness:.35, metalness:.55});
const box = (w,h,d,mat,x,y,z,pai) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), mat); m.position.set(x,y,z); (pai||scene).add(m); return m; };
const cil = (rt,rb,h,mat,x,y,z,seg,pai) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,h,seg||16), mat); m.position.set(x,y,z); (pai||scene).add(m); return m; };

// ===================== PISO, GRADE HOLOGRÁFICA, ZONAS =====================
box(92, 1.2, 46, MAT.base, 0, -.62, 0);
const piso = new THREE.Mesh(new THREE.PlaneGeometry(90, 44), MAT.piso); piso.rotation.x = -Math.PI/2; piso.receiveShadow = true; scene.add(piso);
{ const g = new THREE.GridHelper(90, 45, 0x22D3EE, 0x22D3EE); g.scale.z = 44/90; g.position.y = .02;
  g.material = new THREE.LineBasicMaterial({color:new THREE.Color('#22D3EE').multiplyScalar(.9), transparent:true, opacity:.10, toneMapped:false}); scene.add(g); }
function contorno(x0,z0,x1,z1,cor,y=.04,op=.9){ const p = [[x0,z0],[x1,z0],[x1,z1],[x0,z1],[x0,z0]].map(([x,z])=>new THREE.Vector3(x,y,z));
  const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(p), new THREE.LineBasicMaterial({color:new THREE.Color(cor).multiplyScalar(2), toneMapped:false, transparent:true, opacity:op})); scene.add(l); return l; }
contorno(-44,-21,44,21,NEON.ciano,.03,.55);

// rótulos holográficos (sprites translúcidos)
function texRotulo(linhas, o={}){
  const esc = 2, fs = (o.fs||28)*esc, pad = 16*esc, c = document.createElement('canvas'), g = c.getContext('2d');
  const fonte = i => `${i?500:700} ${i?Math.round(fs*.7):fs}px ${i?'Barlow':'BarlowC'}, sans-serif`;
  const w = Math.max(...linhas.map((l,i)=>{ g.font = fonte(i); return g.measureText(l).width; })) + pad*2;
  const h = fs*1.2 + (linhas.length-1)*fs*.92 + pad*1.1;
  c.width = Math.ceil(w); c.height = Math.ceil(h);
  const cor = o.cor || NEON.ciano;
  g.fillStyle = 'rgba(8,16,30,.72)'; g.strokeStyle = cor; g.lineWidth = 2*esc; const r = 10*esc;
  g.beginPath(); g.moveTo(r,1); g.arcTo(c.width-1,1,c.width-1,c.height-1,r); g.arcTo(c.width-1,c.height-1,1,c.height-1,r); g.arcTo(1,c.height-1,1,1,r); g.arcTo(1,1,c.width-1,1,r); g.fill(); g.globalAlpha = .9; g.stroke(); g.globalAlpha = 1;
  linhas.forEach((l,i)=>{ g.font = fonte(i); g.fillStyle = i ? '#A9BBD6' : '#EAF6FF'; g.textBaseline = 'top'; g.fillText(l, pad, pad*.55 + (i ? fs*1.1 + (i-1)*fs*.92 : 0)); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return {t, w:c.width, h:c.height};
}
const ROTULOS = [];
function rotulo(linhas, x, y, z, o={}){
  const {t,w,h} = texRotulo(linhas, o);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({map:t, transparent:true, depthWrite:false, depthTest:o.dt!==false, toneMapped:false}));
  const k = o.k || .012; s.scale.set(w*k, h*k, 1); s.position.set(x,y,z); s.renderOrder = 20; s.userData = {o, k, op:1}; scene.add(s); ROTULOS.push(s); return s;
}
function trocaRotulo(s, linhas){ const {t,w,h} = texRotulo(linhas, s.userData.o); s.material.map.dispose(); s.material.map = t; s.scale.set(w*s.userData.k, h*s.userData.k, 1); }
function placaChao(txt, x, z, cor){
  const t = texCanvas(640, 110, (g)=>{ g.fillStyle = cor; g.font = '700 70px BarlowC, sans-serif'; g.textBaseline = 'middle'; g.fillText(txt, 6, 58); });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(11, 1.9), new THREE.MeshBasicMaterial({map:t, transparent:true, depthWrite:false, toneMapped:false, opacity:.85}));
  m.rotation.x = -Math.PI/2; m.position.set(x, .05, z); scene.add(m); return m;
}
[['01 · DOCA',-30],['02 · CONFERÊNCIA',-19],['03 · TRIAGEM',-1],['04 · INSPEÇÃO',11],['05 · DESTINO',24]].forEach(([t,x])=>placaChao(t, x, 16.5, '#5FD4F0'));

// cone volumétrico falso
const coneMat = new THREE.ShaderMaterial({
  uniforms:{cor:{value:new THREE.Color('#BFE9FF')}, k:{value:1}}, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, side:THREE.DoubleSide,
  vertexShader:`varying float vY; varying vec3 vN; varying vec3 vV; void main(){ vY = position.y; vN = normalize(normalMatrix*normal); vec4 mv = modelViewMatrix*vec4(position,1.); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
  fragmentShader:`uniform vec3 cor; uniform float k; varying float vY; varying vec3 vN; varying vec3 vV; void main(){ float a = smoothstep(-.5,.5,vY); float f = pow(abs(dot(vN,vV)),1.6); gl_FragColor = vec4(cor, a*f*.16*k); }`,
});

// ===================== 1. DOCA =====================
const XD = -28, ZP = [-8, 0, 8];
box(6, 1.3, 26, MAT.metalEsc, XD+1, .65, 0);
box(.5, 7, 26, new THREE.MeshStandardMaterial({color:'#1A2638', roughness:.6, metalness:.4}), XD-2, 3.5, 0);
const conesDoca = [], spots = [];
ZP.forEach((z,i)=>{
  box(.62, 4.2, 3.8, MAT.borracha, XD-2, 2.6, z);
  box(.1, .12, 3.9, neon(NEON.ciano, 2), XD-1.7, 4.75, z);
  box(2.4, .12, 3.4, MAT.metal, XD-3.1, 1.32, z);                   // nivelador
  const sp = new THREE.SpotLight(0xCFEFFF, 0, 22, .42, .6, 1.2); sp.position.set(XD-1, 6.6, z); sp.target.position.set(XD-4, 0, z); scene.add(sp, sp.target); spots.push(sp);
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(.25, 3.2, 6.8, 32, 1, true), coneMat.clone()); cone.position.set(XD-2.4, 3.3, z); cone.rotation.z = -.32; scene.add(cone); conesDoca.push(cone);
  box(.5,.3,.5, neon('#E0F4FF', 3), XD-1, 6.75, z);
});
// caminhões
const CAMINHOES = TRANSPORTADORAS.map((tr, j)=>{
  const g = new THREE.Group(), tinta = pintura(tr.cor), branco = new THREE.MeshStandardMaterial({color:'#E8EDF4', roughness:.3, metalness:.6});
  const bau = new THREE.Group(); g.add(bau);
  box(12, 3.6, 2.9, branco, 0, 2.75, 0, bau);
  box(12.02, .3, 2.92, tinta, 0, 1.1, 0, bau);
  box(12.02, .08, 2.92, neon(tr.cor, 1.6), 0, 4.55, 0, bau);
  const logo = texCanvas(900, 140, (c)=>{ c.fillStyle = tr.cor; c.font = '700 96px BarlowC, sans-serif'; c.textBaseline = 'middle'; c.fillText(tr.nome.toUpperCase(), 20, 74); });
  [1.47,-1.47].forEach(zz=>{ const m = new THREE.Mesh(new THREE.PlaneGeometry(9.5, 1.5), new THREE.MeshStandardMaterial({map:logo, transparent:true, roughness:.4})); m.position.set(.4, 3.0, zz); if (zz<0) m.rotation.y = Math.PI; bau.add(m); });
  const portas = [-1,1].map(s=>{ const p = new THREE.Group(); p.position.set(6.02, 2.75, s*1.45); const f = box(.06, 3.5, 1.42, branco, 0, 0, -s*.71, p); bau.add(p); return p; });
  const cav = new THREE.Group(); cav.position.x = -7.4; g.add(cav);
  box(2.8, 2.5, 2.7, tinta, 0, 2.15, 0, cav); box(1.6, 1.2, 2.6, tinta, -1.9, 1.4, 0, cav);
  box(.06, 1.0, 2.3, new THREE.MeshStandardMaterial({color:'#0A1220', roughness:.05, metalness:.9}), -1.42, 2.75, 0, cav);
  box(.06, .5, 1.9, MAT.metal, -2.72, 1.3, 0, cav);
  const farois = [-.9,.9].map(z=>box(.08,.28,.45, neon('#FFF3D6', 3), -2.75, 1.65, z, cav));
  cil(.12,.12,1.6, MAT.metal, .9, 3.6, -1.15, 10, cav);                // escapamento
  [-4.6,-3.4,3.8,5.0,-7.6,-9.2].forEach(x=>[-1.25,1.25].forEach(z=>{ const r = cil(.52,.52,.36, MAT.borracha, x,.52,z, 18, g); r.rotation.x = Math.PI/2; }));
  const luzF = new THREE.SpotLight(0xFFF1D0, 0, 26, .5, .7, 1.4); luzF.position.set(-10.2, 1.7, 0); luzF.target.position.set(-22, 0, 0); g.add(luzF, luzF.target);
  scene.add(g);
  return {g, portas, farois, luzF, j, nome:tr.nome, cor:tr.cor};
});
const XPARK = XD - 9.2, XFORA = XD - 62;
function xCaminhao(j, T){
  const d = diaDe(T), u = T/DT - d, aq = k => nCam(k) > j;
  if (!aq(d)) return XFORA;
  let x = XPARK;
  if (!aq(d-1)) x = lerp(XFORA, XPARK, 1-Math.pow(1-clamp01(u/.4),3));
  if (!aq(d+1)) x = lerp(x, XFORA, Math.pow(clamp01((u-.68)/.32),2));
  return x;
}
// fumaça
const NFUM = 90, texFum = texCanvas(64, 64, (g)=>{ const r = g.createRadialGradient(32,32,0,32,32,32); r.addColorStop(0,'rgba(200,210,225,.55)'); r.addColorStop(1,'rgba(200,210,225,0)'); g.fillStyle = r; g.fillRect(0,0,64,64); });
const fumGeo = new THREE.BufferGeometry(); fumGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(NFUM*3), 3));
const fumaca = new THREE.Points(fumGeo, new THREE.PointsMaterial({map:texFum, size:1.6, transparent:true, depthWrite:false, opacity:.5})); scene.add(fumaca);
// empilhadeiras
const EMP = ZP.map((z,i)=>{
  const g = new THREE.Group(), amar = pintura('#F59E0B');
  box(1.6, .9, 1.1, amar, 0, .75, 0, g); box(.9, .9, 1.0, amar, .3, 1.6, 0, g); box(.1, 1.2, 1.0, MAT.metalEsc, .75, 2.35, 0, g);
  box(.12, 2.8, .12, MAT.metal, -.95, 1.6, -.4, g); box(.12, 2.8, .12, MAT.metal, -.95, 1.6, .4, g);
  const garfo = new THREE.Group(); g.add(garfo); box(1.3, .08, .14, MAT.metal, -1.6, 0, -.3, garfo); box(1.3, .08, .14, MAT.metal, -1.6, 0, .3, garfo);
  const pal = new THREE.Group(); garfo.add(pal); box(1.3, .16, 1.1, MAT.madeira, -1.65, .14, 0, pal);
  for (let k=0;k<4;k++) box(.6,.55,.5, MAT.papelao, -1.95+(k%2)*.62, .5+Math.floor(k/2)*.57, (k%2?.27:-.27), pal);
  box(.25,.12,.25, neon(NEON.ambar, 3), .3, 2.15, 0, g);
  [[.5,.35],[-.5,.35]].forEach(([x])=>[-.55,.55].forEach(zz=>{ const r = cil(.3,.3,.2, MAT.borracha, x,.3,zz, 14, g); r.rotation.x = Math.PI/2; }));
  scene.add(g); return {g, garfo, pal, z};
});
// paletes aguardando na doca
const filaDoca = ZP.map((z)=>{ const g = new THREE.Group(); for (let p=0;p<2;p++){ box(1.3,.16,1.1, MAT.madeira, XD+1.6+p*1.6, 1.4, z+.0, g); for (let k=0;k<4;k++) box(.6,.55,.5, MAT.papelao, XD+1.3+p*1.6+(k%2)*.62, 1.76+Math.floor(k/2)*.57, z+(k%2?.27:-.27), g); } scene.add(g); return g; });

// ===================== 2. CONFERÊNCIA =====================
const XC0 = -23, XC1 = -14.5;
box(XC1-XC0+1.5, .5, 2.4, MAT.esteira, (XC0+XC1)/2, .95, 0);
box(XC1-XC0+1.5, .06, .06, neon(NEON.ciano, 2.2), (XC0+XC1)/2, 1.22, 1.21); box(XC1-XC0+1.5, .06, .06, neon(NEON.ciano, 2.2), (XC0+XC1)/2, 1.22, -1.21);
const porticoG = new THREE.Group(); scene.add(porticoG);
[-1.7,1.7].forEach(z=>box(.25, 4.2, .25, MAT.metal, 0, 2.1, z, porticoG)); box(.5, .35, 3.9, MAT.metal, 0, 4.25, 0, porticoG);
box(.08, .05, 3.4, neon(NEON.ciano, 3), 0, 4.03, 0, porticoG);
const feixe = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 3.0), neonT(NEON.ciano, 1.2, .18)); feixe.position.set(0, 2.5, 0); feixe.rotation.y = Math.PI/2; porticoG.add(feixe);
const aneis = [0,1,2].map(i=>{ const r = new THREE.Mesh(new THREE.TorusGeometry(1.5, .035, 8, 64), neonT(NEON.ciano, 2.5, .9)); r.rotation.x = Math.PI/2; scene.add(r); return r; });
const paletesConf = Array.from({length:4}, ()=>{ const g = new THREE.Group(); box(1.3,.16,1.1, MAT.madeira, 0, 1.28, 0, g); for (let k=0;k<6;k++) box(.6,.5,.5, MAT.papelao, -.31+(k%2)*.62, 1.62+Math.floor(k/4)*.52, (Math.floor(k/2)%2 ? .27 : -.27), g); scene.add(g); return g; });
function pessoa(nome, x, z, cor, papel){
  const g = new THREE.Group(), roupa = new THREE.MeshStandardMaterial({color:cor, roughness:.6, flatShading:true});
  const corpo = new THREE.Mesh(new THREE.CylinderGeometry(.34,.42,1.25,7), roupa); corpo.position.y = 1.05; g.add(corpo);
  const cab = new THREE.Mesh(new THREE.IcosahedronGeometry(.3, 0), new THREE.MeshStandardMaterial({color:'#E3B994', roughness:.7, flatShading:true})); cab.position.y = 1.98; g.add(cab);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(.31,.31,.12,7), new THREE.MeshStandardMaterial({color:'#F8FAFC', roughness:.5, flatShading:true})); cap.position.y = 2.2; g.add(cap);
  const per = new THREE.Mesh(new THREE.CylinderGeometry(.3,.26,.45,6), new THREE.MeshStandardMaterial({color:'#1E293B', flatShading:true})); per.position.y = .22; g.add(per);
  box(.72,.07,.5, neon(cor, 1.4), 0, 1.25, 0, g);                                  // faixa refletiva
  g.position.set(x, 0, z); scene.add(g);
  const r = rotulo(papel ? [nome, papel] : [nome], x, 3.05, z, {fs:22, k:.0105, cor});
  return {g, nome, papel: papel || 'conferente', r};
}
const PESSOAS = [
  pessoa(CONFERENTES[0], -21.5, -2.2, '#3B82F6', 'conferente · doca 1'), pessoa(CONFERENTES[1], -17.5, -2.2, '#3B82F6', 'conferente · NF'),
  pessoa(CONFERENTES[2], -21.5, 2.2, '#22C55E', 'conferente · lacre'), pessoa(CONFERENTES[3], 9.2, 3.1, '#22C55E', 'conferente · inspeção'),
  pessoa(LIDER, -10.5, -5, '#F59E0B', 'líder de turno'),
];
const cardNF = rotulo(['NF 4.517.209 · 24 cx', 'lacre OK ✓ · registro 0'], -18.5, 6.2, 0, {fs:26, cor:NEON.ciano});
const contConf = rotulo(['Conferência', '0 registros'], -26, 7.8, -12, {fs:24});

// ===================== 3. TRIAGEM =====================
const YE = 1.2, XE0 = -14, XE1 = -6, XL0 = -3, XL1 = 6.5;
const ZL = MOTIVOS.map((_,i)=>(i-(MOTIVOS.length-1)/2)*2.6);
box(XE1-XE0, .4, 1.8, MAT.esteira, (XE0+XE1)/2, YE-.2, 0);
[-.95,.95].forEach(z=>box(XE1-XE0, .06, .06, neon(NEON.ciano, 2.4), (XE0+XE1)/2, YE+.02, z));
box(3.2, .4, ZL[ZL.length-1]*2+2, MAT.esteira, -4.4, YE-.2, 0);
const pistasMat = MOTIVOS.map(m=>neon(m.cor, 2.2));
const pistas = MOTIVOS.map((m,i)=>{
  box(XL1-XL0, .4, 1.5, MAT.esteira, (XL0+XL1)/2, YE-.2, ZL[i]);
  const l1 = box(XL1-XL0, .07, .07, pistasMat[i], (XL0+XL1)/2, YE+.03, ZL[i]-.8), l2 = box(XL1-XL0, .07, .07, pistasMat[i], (XL0+XL1)/2, YE+.03, ZL[i]+.8);
  return [l1, l2];
});
const desviadores = MOTIVOS.map((m,i)=>{ const p = new THREE.Group(); p.position.set(-4.4, YE+.25, ZL[i]); box(.08, .4, 1.4, MAT.metal, 0, 0, .55, p); box(.1, .12, .12, neon(m.cor, 2.5), 0, .25, 1.2, p); scene.add(p); return p; });
const rotPistas = MOTIVOS.map((m,i)=>rotulo([m.nome, `${pct(m.reg/TOTAL_REGISTROS*100)} · ${fmt(m.reg)} reg.`], XL1+1.4, 2.6, ZL[i], {fs:19, k:.0105, cor:m.cor}));
// "milhares" de caixas pequenas nas esteiras (decorativas, proporcionais aos motivos)
const N_DEC = MOBILE ? 900 : 2200;
const decIM = new THREE.InstancedMesh(new THREE.BoxGeometry(.42,.34,.38), MAT.papelao, N_DEC); decIM.castShadow = true; scene.add(decIM);
const decInfo = []; { const cota = MOTIVOS.map(()=>0); for (let i=0;i<N_DEC;i++){ let b = 0, bv = -1e9; MOTIVOS.forEach((m,mi)=>{ const v = (i+1)*m.reg/TOTAL_REGISTROS - cota[mi]; if (v > bv){ bv = v; b = mi; } }); cota[b]++; decInfo.push({mot:b, ph:hash(i*1.3), dz:(hash(i*7.7)-.5)*.9}); } }
// traços de luz correndo nas esteiras
const N_TR = 160, trIM = new THREE.InstancedMesh(new THREE.BoxGeometry(.5,.03,.05), neon(NEON.ciano, 3), N_TR); scene.add(trIM);

// ===================== 4. INSPEÇÃO =====================
const XI = 11;
box(3.6, .25, 4.6, MAT.metal, XI, 1.3, 0);
[[-1.6,-2.1],[1.6,-2.1],[-1.6,2.1],[1.6,2.1]].forEach(([dx,dz])=>box(.15,1.2,.15, MAT.metalEsc, XI+dx,.6,dz));
box(3.7, .05, .05, neon(NEON.ciano, 2), XI, 1.45, 2.32); box(3.7, .05, .05, neon(NEON.ciano, 2), XI, 1.45, -2.32);
function braco(x, z, s){
  const base = new THREE.Group(); base.position.set(x, 0, z); scene.add(base);
  cil(.5,.65,.5, MAT.metalEsc, 0,.25,0, 20, base);
  const gira = new THREE.Group(); gira.position.y = .5; base.add(gira); cil(.3,.35,.6, pintura('#E2E8F0'), 0,.3,0, 16, gira);
  const omb = new THREE.Group(); omb.position.y = .6; gira.add(omb); box(.32, 2.2, .32, pintura('#E2E8F0'), 0, 1.1, 0, omb);
  const cot = new THREE.Group(); cot.position.y = 2.2; omb.add(cot); box(.26, 1.8, .26, pintura('#E2E8F0'), 0, .9, 0, cot);
  box(.3,.08,.3, neon(NEON.ciano, 3), 0, 2.2, 0, omb);
  const pun = new THREE.Group(); pun.position.y = 1.8; cot.add(pun); box(.4,.3,.4, MAT.metalEsc, 0,.15,0, pun); box(.08,.4,.08, MAT.metal, -.12,.45,0, pun); box(.08,.4,.08, MAT.metal, .12,.45,0, pun);
  const ponta = new THREE.Object3D(); ponta.position.y = .6; pun.add(ponta);
  return {gira, omb, cot, pun, ponta, s};
}
const BRACOS = [braco(XI-.5, -3.6, 1), braco(XI+.6, 3.7, -1)];
const laserGeo = new THREE.CylinderGeometry(.025,.025,1,6); laserGeo.translate(0,.5,0);
const lasers = BRACOS.map((b,i)=>{ const l = new THREE.Mesh(laserGeo, neonT(i ? NEON.verde : NEON.verm, 3, .95)); scene.add(l); return l; });
const cardInsp = rotulo(['Inspeção de qualidade', 'analisando…'], XI, 6.4, 0, {fs:24, cor:NEON.ciano});

// ===================== 5. DESTINO =====================
const DEST = [
  {nome:'Reentrada no estoque', cor:NEON.verde, x:24, z:-8},
  {nome:'Avaria / quarentena',  cor:NEON.ambar, x:24, z:0},
  {nome:'Descarte',             cor:NEON.verm, x:24, z:8, sub:`${pct(PCT_DESCARTE)} das unidades`},
];
DEST.forEach((d,i)=>{
  const m = new THREE.Mesh(new THREE.PlaneGeometry(10, 6), new THREE.MeshBasicMaterial({color:new THREE.Color(d.cor).multiplyScalar(.6), transparent:true, opacity:.12, depthWrite:false, toneMapped:false}));
  m.rotation.x = -Math.PI/2; m.position.set(d.x+1.5, .04, d.z); scene.add(m);
  contorno(d.x-3.5, d.z-3, d.x+6.5, d.z+3, d.cor, .06, .95);
  d.rot = rotulo(d.sub ? [d.nome, d.sub] : [d.nome, ''], d.x+1.5, 6.6, d.z, {fs:24, cor:d.cor});
});
// reentrada: estantes + elevador
const EST = DEST[0];
for (let k=0;k<4;k++){ box(.14,5.4,.14, MAT.metal, EST.x-1.5+k*2.5, 2.7, EST.z-1.9); box(.14,5.4,.14, MAT.metal, EST.x-1.5+k*2.5, 2.7, EST.z+1.9); }
[1.6,3.2,4.8].forEach(y=>{ box(7.7,.1,4,MAT.metalEsc, EST.x+2.25, y, EST.z); box(7.7,.05,.05, neon(NEON.verde, 2.2), EST.x+2.25, y+.08, EST.z+2.02); });
for (let k=0;k<7;k++){ const y = [1.6,3.2,4.8][k%3], x = EST.x+.2+Math.floor(k/3)*2.5; box(1.3,.16,1.1, MAT.madeira, x, y+.13, EST.z, null); box(1.1,.9,.9, MAT.papelao, x, y+.66, EST.z); }
const elevador = box(1.6, .1, 1.6, neon(NEON.verde, 1.5), EST.x-3, 1.3, EST.z);
const palElev = new THREE.Group(); box(1.3,.16,1.1, MAT.madeira, 0, .08, 0, palElev); box(1.1,.9,.9, MAT.papelao, 0, .6, 0, palElev); scene.add(palElev);
// quarentena: divisórias de vidro + neon âmbar
const QU = DEST[1];
[[QU.x+1.5, QU.z-2.5, 8, .08],[QU.x+1.5, QU.z+2.5, 8, .08]].forEach(([x,z,w,d])=>{ box(w, 2.6, d, MAT.vidro, x, 1.3, z); box(w, .05, .05, neon(NEON.ambar, 2.4), x, 2.62, z); });
box(.08, 2.6, 5, MAT.vidro, QU.x+5.5, 1.3, QU.z);
for (let k=0;k<4;k++){ const x = QU.x+(k%2)*2.4, z = QU.z+(k<2?-1:1); box(1.3,.16,1.1, MAT.madeira, x,.08,z); box(1.1,.8,.9, MAT.papelao, x,.56,z); box(1.12,.12,.92, neon(NEON.ambar, 1.6), x,.62,z); }
// descarte: caçamba + partículas
const DC = DEST[2];
box(4.6, 2.2, 3.6, pintura('#7F1D1D'), DC.x+1.5, 1.1, DC.z); box(4.7, .08, 3.7, neon(NEON.verm, 2.2), DC.x+1.5, 2.22, DC.z);
const N_PAR = 600, parGeo = new THREE.BufferGeometry(); parGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(N_PAR*3), 3));
const particulas = new THREE.Points(parGeo, new THREE.PointsMaterial({color:new THREE.Color('#FF6B4A').multiplyScalar(2.2), size:.12, transparent:true, opacity:.95, depthWrite:false, blending:THREE.AdditiveBlending, toneMapped:false}));
scene.add(particulas);
const parSem = Array.from({length:N_PAR}, (_,i)=>({a:hash(i*3.1)*Math.PI*2, v:.6+hash(i*5.3)*1.6, up:1+hash(i*7.9)*2.5, k:i%6}));
// poeira na luz
const N_PO = MOBILE ? 250 : 700, poGeo = new THREE.BufferGeometry(); poGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(N_PO*3), 3));
const poeira = new THREE.Points(poGeo, new THREE.PointsMaterial({color:'#BFDFFF', size:.06, transparent:true, opacity:.55, depthWrite:false})); scene.add(poeira);
const poSem = Array.from({length:N_PO}, (_,i)=>[(hash(i)*2-1)*42, .5+hash(i*2.2)*8, (hash(i*3.3)*2-1)*20, hash(i*4.4)]);

// ===================== CAIXAS DO FLUXO (doca → destino) =====================
const fluxo = [];
{ const cota = MOTIVOS.map(()=>0); let idx = 0;
  dias.forEach((d,di)=>{ const n = Math.max(1, Math.round(d.w*3)), dur = 11/Math.min(1.9, .85+.3*d.w);
    for (let k=0;k<n;k++){ let b = 0, bv = -1e9; MOTIVOS.forEach((m,mi)=>{ const v = (idx+1)*m.reg/TOTAL_REGISTROS - cota[mi]; if (v > bv){ bv = v; b = mi; } }); cota[b]++;
      const dest = (idx % 61 === 30) ? 2 : (hash(idx*3.7+1) < .1 ? 1 : 0);            // descarte ≈1,6% das caixas; quarentena ilustrativa
      fluxo.push({s: di*DT + (k+.5)/n*DT, dur, mot:b, dest, porta:k % Math.max(1, nCam(di)), i:idx++}); } }); }
const flIM = new THREE.InstancedMesh(new THREE.BoxGeometry(.85,.7,.8), MAT.papelao, fluxo.length); flIM.castShadow = true; scene.add(flIM);
function rota(b){ const zp = ZP[b.porta], zl = ZL[b.mot], de = DEST[b.dest];
  return [[0,XPARK+5.5,2.4,zp],[.07,XD-1,1.75,zp],[.14,XC0,1.75,zp*.2],[.32,XC1,1.75,0],[.40,XE0,YE+.45,0],[.48,XE1,YE+.45,0],[.53,XL0,YE+.45,zl],[.68,XL1,YE+.45,zl],[.75,XI-1,1.85,zl*.2],[.79,XI,1.85,0],[.86,XI,1.85,0],[.96,de.x,1.85,de.z],[1,de.x+.3,1.2,de.z]]; }
fluxo.forEach(b=>b.rota = rota(b));
const vtmp = new THREE.Vector3();
function noCaminho(r, u, out){ let i = 0; while (i < r.length-2 && u > r[i+1][0]) i++; const k = clamp01((u-r[i][0])/(r[i+1][0]-r[i][0]));
  return out.set(lerp(r[i][1],r[i+1][1],k), lerp(r[i][2],r[i+1][2],k), lerp(r[i][3],r[i+1][3],k)); }

// caixa herói (seguida no modo filme)
const heroi = new THREE.Group(); scene.add(heroi);
{ const m = new THREE.Mesh(new THREE.BoxGeometry(1.05,.9,1.0), MAT.papelao); m.castShadow = true; heroi.add(m);
  const e = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.1,.95,1.05)), new THREE.LineBasicMaterial({color:new THREE.Color(NEON.ciano).multiplyScalar(3), toneMapped:false})); heroi.add(e); }
const ROTA_H = [ // tempo do filme, x, y, z
  [0, XPARK+5.5, 2.4, ZP[0]], [8, XPARK+5.5, 2.4, ZP[0]], [12, XD-1, 1.8, ZP[0]], [16, XC0, 1.8, -.2], [24, XC1, 1.8, 0],
  [27, XE1, YE+.5, 0], [29, XL0, YE+.5, ZL[0]], [35, XL1, YE+.5, ZL[0]], [37.5, XI, 1.95, 0], [45, XI, 1.95, 0],
  [49, EST.x-3, 1.95, EST.z], [53, EST.x-3, 3.9, EST.z], [55, EST.x+.2, 3.9, EST.z], [75, EST.x+.2, 3.9, EST.z]];
const posHeroi = (F, out) => noCaminho(ROTA_H.map(r=>[r[0]/FILME, r[1], r[2], r[3]]), F/FILME, out);

// ===================== PÓS-PROCESSAMENTO =====================
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const ssao = new SSAOPass(scene, camera, 640, 360); ssao.kernelRadius = .9; ssao.minDistance = .002; ssao.maxDistance = .06; composer.addPass(ssao);
const bloom = new UnrealBloomPass(new THREE.Vector2(640, 360), .7, .5, 1.05); composer.addPass(bloom);
const bokeh = new BokehPass(scene, camera, {focus:40, aperture:.00005, maxblur:.004}); composer.addPass(bokeh);
composer.addPass(new OutputPass());
const filme = new ShaderPass({
  uniforms:{tDiffuse:{value:null}, t:{value:0}, vin:{value:.95}, grao:{value:.045}},
  vertexShader:`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader:`uniform sampler2D tDiffuse; uniform float t, vin, grao; varying vec2 vUv;
    float rnd(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + t*7.13)*43758.5453); }
    void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(.299,.587,.114));
      c = mix(c, c*vec3(.92,1.0,1.08), smoothstep(.5,0.,l));      // sombras puxam para azul-petróleo
      c = mix(c, c*vec3(1.06,1.0,.95), smoothstep(.45,1.,l));      // altas um pouco mais quentes
      c = (c-.5)*1.06+.5;
      vec2 d = vUv-.5; c *= mix(1., smoothstep(.85, .2, length(d)*1.25), vin);
      c += (rnd(vUv*vec2(1920.,1080.))-.5)*grao;
      gl_FragColor = vec4(c, 1.); }`,
});
composer.addPass(filme);
function aplicaQualidade(q){
  QUAL = q; ssao.enabled = q==='alta'; bokeh.enabled = q==='alta'; bloom.enabled = q!=='baixa';
  renderer.shadowMap.enabled = q!=='baixa'; sol.castShadow = q!=='baixa';
  scene.traverse(o=>{ if (o.material) o.material.needsUpdate = true; });
  $('b-qual').textContent = 'Qualidade: ' + ({alta:'alta', media:'média', baixa:'leve'})[q];
}

// sombras: o que projeta e o que recebe
scene.traverse(o=>{ if (o.isMesh && !o.material.transparent && o.material.isMeshStandardMaterial){ o.castShadow = true; o.receiveShadow = true; } });
piso.castShadow = false;

// ===================== HUD =====================
const fMot = $('f-mot'), fResp = $('f-resp');
fMot.innerHTML = '<option value="-1">Motivo: todos</option>' + MOTIVOS.map((m,i)=>`<option value="${i}">${m.nome}</option>`).join('');
fResp.innerHTML = '<option value="-1">Responsável: todos</option>' + RESPONSAVEIS.map((r,i)=>`<option value="${i}">${r.nome} · ${pct(r.pct)}</option>`).join('');
let filtroMot = -1, filtroResp = -1;
const motLin = MOTIVOS.map((m,i)=>{
  const d = document.createElement('div'); d.className = 'mot'; d.title = m.det || m.nome;
  d.innerHTML = `<span>${m.nome}</span><div class="bar"><i style="background:${m.cor};box-shadow:0 0 8px ${m.cor}"></i></div><b>0</b>`;
  d.onclick = ()=>{ filtroMot = filtroMot===i ? -1 : i; fMot.value = filtroMot; aplicaFiltros(); };
  $('motivos').appendChild(d); return {d, i:d.querySelector('i'), b:d.querySelector('b')};
});
const anel = $('anel'), ofL = $('of-l');
function desenhaAnel(){
  const R = 36, C = 2*Math.PI*R; let off = 0; const sel = filtroResp<0 ? 0 : filtroResp;
  anel.innerHTML = `<circle cx="48" cy="48" r="${R}" fill="none" stroke="rgba(148,180,220,.15)" stroke-width="11"/>` + RESPONSAVEIS.map((r,i)=>{
    const len = r.pct/100*C, s = `<circle cx="48" cy="48" r="${R}" fill="none" stroke="${r.cor}" stroke-width="${filtroResp===i?15:11}" stroke-dasharray="${Math.max(len,.9)} ${C}" stroke-dashoffset="${-off}" transform="rotate(-90 48 48)" opacity="${filtroResp<0||filtroResp===i?1:.22}" style="filter:drop-shadow(0 0 4px ${r.cor})"/>`;
    off += len; return s; }).join('') +
    `<text x="48" y="47" text-anchor="middle" font-family="BarlowC" font-weight="700" font-size="19" fill="#EAF6FF">${pct(RESPONSAVEIS[sel].pct)}</text><text x="48" y="62" text-anchor="middle" font-family="Barlow" font-size="10" fill="#A9BBD6">${RESPONSAVEIS[sel].nome}</text>`;
  ofL.innerHTML = RESPONSAVEIS.map((r,i)=>`<span data-i="${i}" class="${filtroResp<0||filtroResp===i?'':'off'}"><i style="background:${r.cor}"></i>${r.nome} ${pct(r.pct)}</span>`).join('');
  [...ofL.children].forEach(s=>s.onclick = ()=>{ const i = +s.dataset.i; filtroResp = filtroResp===i ? -1 : i; fResp.value = filtroResp; desenhaAnel(); aplicaFiltros(); });
}
desenhaAnel();
function aplicaFiltros(){
  motLin.forEach((l,i)=>l.d.classList.toggle('off', filtroMot>=0 && filtroMot!==i));
  pistas.forEach((p,i)=>p.forEach(l=>l.visible = filtroMot<0 || filtroMot===i));
  rotPistas.forEach((r,i)=>r.userData.op = filtroMot<0||filtroMot===i ? 1 : .2);
  $('f-aviso').style.display = filtroResp>=0 ? '' : 'none';
}
fMot.onchange = ()=>{ filtroMot = +fMot.value; aplicaFiltros(); };
fResp.onchange = ()=>{ filtroResp = +fResp.value; desenhaAnel(); aplicaFiltros(); };
dias.forEach((d,i)=>{ if (!d.pico) return; const e = document.createElement('span'); e.className = 'pico'; e.textContent = d.rot; e.style.left = ((i+.5)/N_DIAS*100)+'%'; $('tl').appendChild(e); });

let regAnt = -1, insAnt = -1;
function hud(T, F){
  const f = fracAcum(T), d = diaDe(T), dia = dias[d];
  $('k-reg').textContent = fmt(TOTAL_REGISTROS*f);
  $('k-un').textContent = fmt(TOTAL_UNIDADES*f);
  $('k-desc-s').textContent = `≈ ${fmt(TOTAL_UNIDADES*f*PCT_DESCARTE/100)} un. descartadas`;
  const nc = CAMINHOES.filter(c=>xCaminhao(c.j,T) > XPARK-4).length;
  $('k-cam').textContent = nc; $('k-cam-s').textContent = dia.pico ? 'dia de pico · doca cheia' : 'na doca agora';
  $('data').textContent = dia.rot; $('data').classList.toggle('pico', dia.pico);
  $('data-s').textContent = luzDia(T) < .35 ? 'turno da noite' : 'turno do dia';
  const maxR = MOTIVOS[0].reg;
  motLin.forEach((l,i)=>{ const v = MOTIVOS[i].reg*f; l.i.style.width = (v/maxR*100)+'%'; l.b.textContent = fmt(v); });
  const reg = Math.round(TOTAL_REGISTROS*f);
  if (reg !== regAnt){ regAnt = reg; trocaRotulo(cardNF, [`NF ${fmt(4517209 + reg*37)} · ${12 + reg%19} cx`, `lacre OK ✓ · registro ${fmt(reg)}`]); trocaRotulo(contConf, ['Conferência', `${fmt(reg)} registros`]); }
  const fase = F>=37.5 && F<45 ? 1 : 0;
  if (fase !== insAnt){ insAnt = fase; trocaRotulo(cardInsp, fase ? ['Inspeção concluída', 'apto · reentrada no estoque ✓'] : ['Inspeção de qualidade', 'laser e braços robóticos']); }
  $('linha').value = Math.round(T/FILME*1000);
}

// ===================== CÂMERA: MODO FILME (GSAP) E MODO LIVRE =====================
const cam = {px:0,py:60,pz:90, tx:0,ty:0,tz:0, ox:0,oy:0,oz:0, lx:0,ly:0,lz:0, b:0, ang:-.9, rad:95, alt:55};
const tl = gsap.timeline({paused:true, defaults:{ease:'power2.inOut'}});
tl.set(cam, {b:0, ang:-1.15, rad:96, alt:58, tx:-2, ty:0, tz:0})
  .to(cam, {ang:-.55, rad:70, alt:36, duration:8, ease:'sine.inOut'}, 0)                          // drone ao amanhecer
  .to(cam, {b:1, duration:2.5, ease:'power3.inOut'}, 6.5)
  .set(cam, {ox:-6, oy:9, oz:-16, lx:0, ly:.5, lz:0}, 0)
  .to(cam, {ox:3, oy:7, oz:-14, duration:5}, 8)                                                // doca
  .to(cam, {ox:5, oy:7.5, oz:14, duration:3, ease:'power3.inOut'}, 13)                         // corte suave → conferência
  .to(cam, {ox:-6, oy:6, oz:12, duration:7}, 16)
  .to(cam, {ox:-10, oy:12, oz:14, duration:3, ease:'power3.inOut'}, 23.5)                        // → triagem
  .to(cam, {ox:-8, oy:8.5, oz:11, duration:8}, 27)
  .to(cam, {ox:7, oy:7.5, oz:12, duration:2.5, ease:'power3.inOut'}, 35)                       // → inspeção
  .to(cam, {ox:-5.5, oy:6, oz:10, duration:7.5}, 37.5)
  .to(cam, {ox:-11, oy:8, oz:15, duration:3, ease:'power3.inOut'}, 45)                          // → destino
  .to(cam, {ox:-9, oy:5.5, oz:13, duration:7}, 48)
  .set(cam, {ang:.45, rad:40, alt:12, tx:22, ty:2, tz:-4}, 54.9)
  .to(cam, {b:0, duration:4, ease:'power2.inOut'}, 55)
  .to(cam, {ang:1.25, rad:104, alt:62, tx:0, ty:0, tz:0, duration:20, ease:'sine.inOut'}, 55)   // sobe e mostra o CD inteiro
  .to({}, {duration:.01}, FILME);
const vH = new THREE.Vector3(), vA = new THREE.Vector3(), vT = new THREE.Vector3();
function camFilme(F){
  tl.seek(F, false); posHeroi(F, vH);
  vA.set(cam.tx + Math.sin(cam.ang)*cam.rad, cam.alt, cam.tz + Math.cos(cam.ang)*cam.rad);
  camera.position.set(lerp(vA.x, vH.x+cam.ox, cam.b), lerp(vA.y, vH.y+cam.oy, cam.b), lerp(vA.z, vH.z+cam.oz, cam.b));
  vT.set(lerp(cam.tx, vH.x+cam.lx, cam.b), lerp(cam.ty, vH.y+cam.ly, cam.b), lerp(cam.tz, vH.z+cam.lz, cam.b));
  camera.lookAt(vT);
  bokeh.uniforms.focus.value = camera.position.distanceTo(vT);
}
// modo livre: órbita, zoom e foco por zona
const ZONAS = [{n:'Doca', a:[-30,2,0], r:42}, {n:'Conferência', a:[-18.5,2,0], r:30}, {n:'Triagem', a:[1,1.5,0], r:38}, {n:'Inspeção', a:[11,2,0], r:26}, {n:'Destino', a:[25,2,0], r:40}];
const orb = {th:.55, ph:.95, r:95, alvo:new THREE.Vector3(0,0,0)}, des = {th:.55, ph:.95, r:95, alvo:new THREE.Vector3(0,0,0)};
function aplicaOrb(){ const s = Math.sin(orb.ph); camera.position.set(orb.alvo.x + orb.r*s*Math.sin(orb.th), orb.alvo.y + orb.r*Math.cos(orb.ph), orb.alvo.z + orb.r*s*Math.cos(orb.th)); camera.lookAt(orb.alvo); bokeh.uniforms.focus.value = orb.r; }
function syncOrb(){ const v = camera.position.clone().sub(vT); orb.r = des.r = v.length(); orb.th = des.th = Math.atan2(v.x, v.z); orb.ph = des.ph = Math.acos(clamp01(v.y/orb.r)); orb.alvo.copy(vT); des.alvo.copy(vT); }
let livre = false;
function setLivre(v){ if (v && !livre) syncOrb(); livre = v; $('b-modo').textContent = livre ? 'Modo filme' : 'Modo livre'; document.body.classList.toggle('livre', livre); }
$('b-modo').onclick = ()=>setLivre(!livre);
const toques = new Map(); let pinch0 = 0, r0 = 0, arrastou = false;
canvas.addEventListener('pointerdown', e=>{ canvas.setPointerCapture(e.pointerId); toques.set(e.pointerId, {x:e.clientX, y:e.clientY, x0:e.clientX, y0:e.clientY}); arrastou = false;
  if (toques.size===2){ const [a,b] = [...toques.values()]; pinch0 = Math.hypot(a.x-b.x, a.y-b.y); r0 = des.r; } });
canvas.addEventListener('pointermove', e=>{
  const p = toques.get(e.pointerId);
  if (!p){ dica(e); return; }
  if (Math.hypot(e.clientX-p.x0, e.clientY-p.y0) > 5){ if (!livre) setLivre(true); arrastou = true; }
  if (arrastou && toques.size===1){ des.th -= (e.clientX-p.x)*.006; des.ph = Math.max(.08, Math.min(1.45, des.ph - (e.clientY-p.y)*.005)); }
  p.x = e.clientX; p.y = e.clientY;
  if (toques.size===2){ const [a,b] = [...toques.values()]; const d = Math.hypot(a.x-b.x, a.y-b.y); if (pinch0) des.r = Math.max(10, Math.min(200, r0*pinch0/d)); }
});
canvas.addEventListener('pointerup', e=>{ toques.delete(e.pointerId); pinch0 = 0; if (!arrastou) cliqueZona(e); });
canvas.addEventListener('pointercancel', e=>{ toques.delete(e.pointerId); pinch0 = 0; });
canvas.addEventListener('wheel', e=>{ e.preventDefault(); if (!livre) setLivre(true); des.r = Math.max(10, Math.min(200, des.r*(1+Math.sign(e.deltaY)*.1))); }, {passive:false});
// alvos de raycast (zonas e objetos com dica)
const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
const hits = [];
function alvoInv(w,h,d,x,y,z,info){ const m = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), new THREE.MeshBasicMaterial({visible:false})); m.position.set(x,y,z); m.userData = info; scene.add(m); hits.push(m); return m; }
const hitCam = CAMINHOES.map(c=>{ const m = alvoInv(16,5,3.2, 0,2.5,0, {tipo:'cam', c}); c.g.add(m); return m; });
PESSOAS.forEach(p=>alvoInv(1,2.4,1, p.g.position.x,1.2,p.g.position.z, {tipo:'pessoa', p}));
filaDoca.forEach((g,i)=>alvoInv(3.4,1.6,1.3, XD+2.4,1.9,ZP[i], {tipo:'palete', i}));
ZONAS.forEach((z,i)=>alvoInv([12,10,16,8,14][i], .3, 30, z.a[0], .1, 0, {tipo:'zona', z}));
function pega(e){ mouse.set(e.clientX/innerWidth*2-1, -e.clientY/innerHeight*2+1); ray.setFromCamera(mouse, camera); const r = ray.intersectObjects(hits, false); return r.length ? r[0].object.userData : null; }
function dica(e){
  const tip = $('tip'), u = pega(e); if (!u || u.tipo==='zona'){ tip.style.display = 'none'; canvas.style.cursor = u ? 'pointer' : ''; return; }
  canvas.style.cursor = 'pointer';
  const T = tAtual, d = dias[diaDe(T)];
  tip.innerHTML = u.tipo==='cam' ? `<b>${u.c.nome}</b><br>carreta de devolução · doca ${u.c.j+1}<br>${d.pico ? 'dia de pico' : 'operação normal'} · ${d.rot}`
    : u.tipo==='pessoa' ? `<b>${u.p.nome}</b><br>${u.p.papel}` : `<b>Palete devolvido</b><br>doca ${u.i+1} · aguardando conferência`;
  tip.style.display = 'block'; tip.style.left = (e.clientX+14)+'px'; tip.style.top = (e.clientY+14)+'px';
}
function cliqueZona(e){ const u = pega(e); if (!u || u.tipo!=='zona') return; if (!livre) setLivre(true); des.alvo.set(...u.z.a); des.r = u.z.r; des.ph = .9; }

// ===================== ÁUDIO AMBIENTE (WebAudio) =====================
let audio = null, mudo = true;
function iniciaAudio(){
  const ac = new (window.AudioContext||window.webkitAudioContext)(), mestre = ac.createGain(); mestre.gain.value = .0; mestre.connect(ac.destination);
  const buf = ac.createBuffer(1, ac.sampleRate*2, ac.sampleRate), d = buf.getChannelData(0); let last = 0;
  for (let i=0;i<d.length;i++){ const w = Math.random()*2-1; last = (last + .02*w)/1.02; d[i] = last*3.5; }
  const ruido = ac.createBufferSource(); ruido.buffer = buf; ruido.loop = true; const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380; ruido.connect(lp).connect(mestre); ruido.start();
  const hum = ac.createOscillator(); hum.frequency.value = 58; const hg = ac.createGain(); hg.gain.value = .05; hum.connect(hg).connect(mestre); hum.start();
  audio = {ac, mestre, bip(f=880){ const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f; o.type = 'sine'; g.gain.setValueAtTime(.0001, ac.currentTime); g.gain.exponentialRampToValueAtTime(.12, ac.currentTime+.01); g.gain.exponentialRampToValueAtTime(.0001, ac.currentTime+.18); o.connect(g).connect(mestre); o.start(); o.stop(ac.currentTime+.2); }};
}
$('b-som').onclick = ()=>{ if (!audio) iniciaAudio(); mudo = !mudo; audio.mestre.gain.setTargetAtTime(mudo ? 0 : .5, audio.ac.currentTime, .2); $('b-som').textContent = mudo ? '🔇 Som' : '🔊 Som'; };

// ===================== ATUALIZAÇÃO DA CENA =====================
const m4 = new THREE.Matrix4(), q0 = new THREE.Quaternion(), vs = new THREE.Vector3(), vp = new THREE.Vector3(), cor = new THREE.Color();
const COR_M = MOTIVOS.map(m=>new THREE.Color('#ffffff').lerp(new THREE.Color(m.cor), .5)), APAGADO = new THREE.Color('#2A3446');
const ZERO = new THREE.Matrix4().makeScale(0,0,0);
let ultBip = -1;
function atualiza(T, F, tr){
  const L = luzDia(T), noite = 1-L, pico = dias[diaDe(T)].pico;
  // dia e noite
  scene.background.copy(COR_NOITE).lerp(COR_DIA, L); scene.fog.color.copy(scene.background);
  sol.intensity = .35 + 2.1*L; sol.color.setHSL(.08, .6, .72 + .12*L); hemi.intensity = .55 + .6*L;
  spots.forEach(s=>s.intensity = 4 + 38*noite); conesDoca.forEach(c=>c.material.uniforms.k.value = .2 + .7*noite);
  bloom.strength = .6 + .3*noite + (pico ? .3 : 0);
  // caminhões, portas, faróis, fumaça
  const pf = fumGeo.attributes.position;
  CAMINHOES.forEach((c,j)=>{
    const x = xCaminhao(j,T); c.g.position.set(x, 0, ZP[j]); c.g.visible = x > XFORA+1;
    const parado = Math.abs(x-XPARK) < .05, ab = parado ? ease(clamp01((T/DT - diaDe(T))/.25 - .2)) : 0;
    c.portas.forEach((p,s)=>p.rotation.y = (s ? 1 : -1)*ab*1.9);
    const movendo = !parado && c.g.visible;
    c.farois.forEach(f=>f.material.color.setScalar(movendo || noite > .5 ? 3 : .6)); c.luzF.intensity = movendo ? 40 : noite*12;
    for (let k=0;k<30;k++){ const i = j*30+k, a = ((tr*.6 + k/30) % 1); if (!c.g.visible){ pf.setXYZ(i, 0,-50,0); continue; }
      pf.setXYZ(i, x-6.5 + (hash(i)-.5)*.4 + a*1.2, 4.4 + a*3.2, ZP[j]-1.15 + (hash(i*2)-.5)*.6 + a*.8); }
  });
  pf.needsUpdate = true;
  // empilhadeiras: vai e volta entre o baú e a doca enquanto há caminhão
  EMP.forEach((e,i)=>{
    const tem = Math.abs(xCaminhao(i,T)-XPARK) < .05, ciclo = (T*.9 + i*.33) % 1, ida = ciclo < .5, u = ease(ida ? ciclo*2 : (ciclo-.5)*2);
    const x = tem ? (ida ? lerp(XD+1.2, XD-4.6, u) : lerp(XD-4.6, XD+1.2, u)) : XD+2.6;
    e.g.position.set(x, 1.3, e.z + 1.2);
    e.pal.visible = tem && !ida; e.garfo.position.y = .3 + (e.pal.visible ? .35 : 0);
  });
  // conferência: paletes andando sob o pórtico, anéis de scanner
  const dC = distEst(T);
  paletesConf.forEach((p,i)=>{ const s = ((dC*.35 + i/4) % 1); p.position.set(lerp(XC0, XC1, s), 0, 0); });
  porticoG.position.set(lerp(XC0+1, XC1-1, .5+.5*Math.sin(tr*1.3)), 0, 0);
  aneis.forEach((r,i)=>{ const a = (tr*.8 + i/3) % 1; r.position.set(porticoG.position.x, 4 - a*3.3, 0); r.material.opacity = .95*(1-a); r.scale.setScalar(.85 + .25*a); });
  feixe.material.opacity = .12 + .08*Math.sin(tr*9);
  if (audio && !mudo){ const r = Math.round(TOTAL_REGISTROS*fracAcum(T)); if (r !== ultBip){ ultBip = r; audio.bip(r%5 ? 1320 : 990); } }
  // esteiras: caixas decorativas e traços de luz
  const dE = distEst(T)*1.4;
  for (let i=0;i<N_DEC;i++){
    const inf = decInfo[i], s = (inf.ph + dE*.12) % 1, zl = ZL[inf.mot];
    let x, z;
    if (s < .35){ x = lerp(XE0, XE1, s/.35); z = inf.dz*.8; } else if (s < .45){ const u = (s-.35)/.1; x = lerp(XE1, XL0, u); z = lerp(inf.dz*.8, zl+inf.dz*.6, ease(u)); } else { x = lerp(XL0, XL1, (s-.45)/.55); z = zl + inf.dz*.6; }
    const sc = s > .97 ? (1-s)/.03 : 1;
    m4.compose(vp.set(x, YE+.17, z), q0, vs.set(sc,sc,sc)); decIM.setMatrixAt(i, m4);
    decIM.setColorAt(i, filtroMot>=0 && filtroMot!==inf.mot ? APAGADO : COR_M[inf.mot]);
  }
  decIM.instanceMatrix.needsUpdate = true; decIM.instanceColor.needsUpdate = true;
  for (let i=0;i<N_TR;i++){
    const lane = i % (MOTIVOS.length+2), s = ((i*.137 + dE*.2) % 1);
    if (lane < MOTIVOS.length){ m4.compose(vp.set(lerp(XL0, XL1, s), YE+.04, ZL[lane] + (i%2 ? .8 : -.8)), q0, vs.set(1,1,1)); }
    else if (lane === MOTIVOS.length){ m4.compose(vp.set(lerp(XE0, XE1, s), YE+.04, i%2 ? .95 : -.95), q0, vs.set(1,1,1)); }
    else { m4.compose(vp.set(lerp(XC0, XC1, s), 1.24, i%2 ? 1.21 : -1.21), q0, vs.set(1,1,1)); }
    trIM.setMatrixAt(i, m4);
  }
  trIM.instanceMatrix.needsUpdate = true;
  desviadores.forEach((p,i)=>p.rotation.y = .45*Math.sin(dE*2.2 + i*1.1));
  // caixas do fluxo
  fluxo.forEach((b,i)=>{
    let a = T - b.s; if (a < 0) a += FILME; const u = a/b.dur;
    if (u < 0 || u > 1 || (u < .07 && xCaminhao(b.porta, b.s) < XPARK-3)){ flIM.setMatrixAt(i, ZERO); return; }
    noCaminho(b.rota, u, vp); const sc = u > .96 ? (1-u)/.04 : 1;
    m4.compose(vp, q0, vs.set(sc,sc,sc)); flIM.setMatrixAt(i, m4);
    cor.copy(COR_M[b.mot]); if (u > .84) cor.lerp(new THREE.Color(DEST[b.dest].cor), clamp01((u-.84)/.08));
    flIM.setColorAt(i, filtroMot>=0 && b.mot!==filtroMot ? APAGADO : cor);
  });
  flIM.instanceMatrix.needsUpdate = true; flIM.instanceColor.needsUpdate = true;
  // herói
  posHeroi(F, vH); heroi.position.copy(vH); heroi.visible = F >= 7.5 && F < FILME; heroi.rotation.y = 0;
  // braços robóticos + laser na caixa da mesa
  BRACOS.forEach((b,i)=>{
    const w = tr*1.4 + i*1.7;
    b.gira.rotation.y = b.s*(1.2 + .35*Math.sin(w*.6)); b.omb.rotation.z = -b.s*(.55 + .2*Math.sin(w)); b.cot.rotation.z = -b.s*(1.0 + .25*Math.sin(w*1.3+1)); b.pun.rotation.y = w*2;
    b.ponta.getWorldPosition(vA); const alvo = vT.set(XI + Math.sin(w*2.3)*.3, 2.0, Math.cos(w*1.7)*.3);
    const L_ = lasers[i], dir = alvo.clone().sub(vA), len = dir.length(); L_.position.copy(vA); L_.scale.set(1, len, 1); L_.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0), dir.normalize());
    L_.visible = Math.sin(w*3) > -.2;
  });
  // reentrada: elevador sobe o palete para a estante
  const ce = (tr*.25) % 1, he = ce < .6 ? ease(ce/.6) : 1;
  elevador.position.y = 1.3 + he*3.5; palElev.position.set(EST.x-3 + (ce > .7 ? ease((ce-.7)/.3)*2.2 : 0), elevador.position.y + .06, EST.z); palElev.visible = ce < .97;
  // descarte: caixas se desintegram em partículas
  const pp = parGeo.attributes.position;
  for (let i=0;i<N_PAR;i++){ const p = parSem[i], ciclo = (tr*.45 + p.k/6) % 1, a = ciclo; const r = a*p.v*2.2;
    pp.setXYZ(i, DC.x+1.5 + Math.cos(p.a)*r, 2.3 + p.up*a - 3.2*a*a, DC.z + Math.sin(p.a)*r); }
  pp.needsUpdate = true; particulas.material.opacity = .9;
  // poeira flutuando
  const po = poGeo.attributes.position;
  for (let i=0;i<N_PO;i++){ const s = poSem[i]; po.setXYZ(i, s[0] + Math.sin(tr*.2+s[3]*9)*.6, s[1] + Math.sin(tr*.3+s[3]*5)*.4, s[2] + Math.cos(tr*.25+s[3]*7)*.6); }
  po.needsUpdate = true;
  // pessoas: leve movimento
  PESSOAS.forEach((p,i)=>{ p.g.rotation.y = Math.sin(tr*1.3+i)*.4; });
  filme.uniforms.t.value = tr % 10;
}
function fadeRotulos(){ ROTULOS.forEach(s=>{ const d = s.position.distanceTo(camera.position); s.material.opacity = s.userData.op * clamp01((d-12)/10); });
}

// ===================== TÍTULO E KPIs FINAIS (modo filme) =====================
function sobreposicoes(F){
  const tIn = REC || livre ? 0 : clamp01(F/1.2)*(1-clamp01((F-6.5)/1.2));
  $('titulo').style.opacity = tIn; $('titulo').style.transform = `translate(-50%, ${(1-tIn)*10}px)`;
  const fIn = REC || livre ? 0 : clamp01((F-62)/1.5);
  $('final').style.opacity = fIn; $('final').style.transform = `translate(-50%, ${(1-fIn)*16}px)`;
}

// ===================== LAÇO, CONTROLES, RESIZE =====================
let tAtual = 0, vel = 1, tocando = true, ult = performance.now(), tReal = 0;
$('b-play').onclick = ()=>{ tocando = !tocando; $('b-play').textContent = tocando ? '❚❚ Pausar' : '▶ Play'; };
document.querySelectorAll('[data-vel]').forEach(b=>b.onclick = ()=>{ vel = +b.dataset.vel; document.querySelectorAll('[data-vel]').forEach(x=>x.classList.toggle('on', x===b)); });
$('linha').oninput = e=>{ tAtual = e.target.value/1000*FILME; };
$('b-qual').onclick = ()=>{ aplicaQualidade(({alta:'media', media:'baixa', baixa:'alta'})[QUAL]); autoQ = false; };
function ajusta(){
  const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); composer.setSize(w, h);
  camera.aspect = w/h; camera.fov = w/h < 1 ? 52 : 34; camera.updateProjectionMatrix();
  bloom.resolution.set(w/2, h/2);
}
addEventListener('resize', ajusta); ajusta();
// fallback automático: mede o fps e reduz SSAO/DoF/bloom se a GPU não acompanhar
let autoQ = !Q.get('q') && !REC, amostras = [], qualCheck = 0;
function monitoraFps(dt){
  if (!autoQ) return; amostras.push(dt); if (amostras.length < 75) return;
  const fps = amostras.length / amostras.reduce((a,b)=>a+b,0); amostras = [];
  if (fps < 38 && QUAL==='alta') aplicaQualidade('media'); else if (fps < 24 && QUAL==='media') aplicaQualidade('baixa'); else if (++qualCheck > 3) autoQ = false;
}
function quadro(T, F, tr){
  atualiza(T, F, tr); hud(T, F); sobreposicoes(F);
  if (livre){ const k = .12; orb.th += (des.th-orb.th)*k; orb.ph += (des.ph-orb.ph)*k; orb.r += (des.r-orb.r)*k; orb.alvo.lerp(des.alvo, k); aplicaOrb(); }
  else camFilme(F);
  fadeRotulos();
  composer.render();
}
// vídeo do post (30 s, sem título): mapeia o tempo do vídeo para o filme de 75 s
const MAPA_VIDEO = [[0,0],[4,8],[24,55],[30,75]];
const filmeDoVideo = t => { let i = 0; while (i < MAPA_VIDEO.length-2 && t > MAPA_VIDEO[i+1][0]) i++; const a = MAPA_VIDEO[i], b = MAPA_VIDEO[i+1]; return lerp(a[1], b[1], clamp01((t-a[0])/(b[0]-a[0]))); };
window.__seek = t => { const F = Math.min(FILME-.001, filmeDoVideo(t)); tAtual = F; quadro(F, F, t*1.6); };
window.__qual = q => aplicaQualidade(q);
function loop(){
  const ag = performance.now(), dt = Math.min(.1, (ag-ult)/1000); ult = ag; tReal += dt; monitoraFps(dt);
  if (tocando) tAtual = (tAtual + dt*vel) % FILME;
  quadro(tAtual, tAtual, tReal);
  requestAnimationFrame(loop);
}
aplicaQualidade(QUAL);
if (REC){ document.body.classList.add('rec'); window.__seek(0); } else requestAnimationFrame(loop);
