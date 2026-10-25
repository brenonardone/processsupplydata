// ================= RESUMO (anonimizado: contagens × escala, percentuais preservados) =================
const ORDEM = ['A','B','C','D','E','F','G','H','I','J','K','L','M','N','O','P','Q','R'];
const sc = n => n*D.escala;
let OPER=0, OCUP=0;
Object.entries(D.ruas).forEach(([k,ps])=>{ if (k==='Y') return; ps.forEach(p=>{ if (p[3]!==2) OPER++; if (p[3]===1) OCUP++; }); });
/*CENA*/
// ---------- posições ----------
function slot(k, p){
  const [vaga, niv, prof] = p, R = RUA[k];
  if (k==='R'){ const st = (CUR1A-CUR0)/NV.R, x0 = R.x+3, wl = (R.w-6)/4, d = 'ABCD'.indexOf(prof);
    return {x: x0+(d+.5)*wl, z: CUR1A-(vaga-.5)*st, y:(niv-1)*PASSO+.35, w: wl-1.6, d: st-1.4}; }
  const st = (CUR1A-CUR0)/44, um = !(R.it.L && R.it.R), bay = um ? vaga : Math.ceil(vaga/2);
  const xf = um ? (R.it.L ? R.x : R.x+RK+AI) : (vaga%2 ? R.x : R.x+RK+AI);
  return {x: xf+RK/2, z: CUR1A-(bay-.5)*st, y:(niv-1)*PASSO+.35, w: RK-1.6, d: st-1.2};
}
const PAL_IT = [], VAZIO = [], INOPS = [], SLOT = {};
ORDEM.concat(['Z','Y']).forEach((k,ri)=>{ (D.ruas[k]||[]).forEach((p,j)=>{ const s = slot(k,p); SLOT[k+'|'+j] = s;
  if (p[4]>=0) PAL_IT.push({k, s, ri, item:p[4]}); else if (p[3]===0) VAZIO.push(s); else if (p[3]===2) INOPS.push(s); }); });
function inst(lista, mat, h){
  const m = new THREE.InstancedMesh(geoBox, mat, lista.length), a = m.instanceMatrix.array;
  lista.forEach((s,i)=>{ const o=i*16; a.fill(0,o,o+16); a[o]=s.w; a[o+5]=h; a[o+10]=s.d; a[o+12]=s.x-CX; a[o+13]=s.y+h/2; a[o+14]=s.z-CZ; a[o+15]=1; });
  m.instanceMatrix.needsUpdate = true; m.frustumCulled = false; scene.add(m); return m;
}
const mVazio = inst(VAZIO, mFrio(0x0EA5E9,.3), .5), mInop = inst(INOPS, mFrio(0xF43F5E,.16), .5);
const pal = new THREE.InstancedMesh(geoBox, new THREE.MeshLambertMaterial({color:0xffffff}), PAL_IT.length); pal.frustumCulled = false; scene.add(pal);
const FAM = {A:'#F59E0B', B:'#E3B27A', C:'#CDBBA7', '-':'#B6C2D1'};
let busca = -1; const tmpC = new THREE.Color();
function pinta(){
  PAL_IT.forEach((q,i)=>{ const c = busca<0 ? FAM[D.itens[q.item][1]]||FAM['-'] : (q.item===busca ? '#E11D48' : '#E5EAF1');
    tmpC.set(c).multiplyScalar(busca>=0 ? 1 : .9 + ((i*2654435761>>>0)%100)/1000); pal.setColorAt(i, tmpC); });
  pal.instanceColor.needsUpdate = true;
}
pinta();
$('legenda').innerHTML = [['Família A',FAM.A],['Família B',FAM.B],['Família C',FAM.C],['vaga livre','rgba(14,165,233,.45)'],['entrada','#10B981'],['saída','#F97316'],['troca','#8B5CF6']]
  .map(([n,c])=>`<span><i class="sw" style="background:${c}"></i>${n}</span>`).join('');
// ---------- rótulos ----------
ladoA.forEach(it=>{ const R = RUA[it.k]; texto(it.tipo ? 'DRIVE-IN' : it.k, R.cx, CUR1A+16, it.tipo?9:14, '#1E293B', it.tipo?{fam:MONO}:{fam:'600 64px Inter, sans-serif'}); });
texto('LADO A · EXPEDIÇÃO', xA+wA/2, CUR1A+48, 15, '#1E293B');
texto('E-COM', xE+W_ECOM/2, CUR1A+48, 15, '#94A3B8');
texto('LADO B · ALMOXARIFADO', xB+wB/2, CUR1B+70, 15, '#94A3B8');
texto('DOCAS', totalW/2, WALL+26, 10, '#0EA5E9', {fam:MONO});
{ const p=[]; for(let i=0;i<36;i++){ const x = X0+20+i*(totalW-2*X0-40)/35; p.push(W(x-5,.3,WALL+2), W(x+5,.3,WALL+2)); }
  scene.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(p), new THREE.LineBasicMaterial({color:0x0EA5E9, transparent:true, opacity:.7}))); }

// ================= ROTEIRO (30 s) =================
const FIM = 30, T_QUEDA = [2, 6.4], T_BUSCA = [7.2, 12.2], TL = [12.6, 27.4];
const clamp01 = v => v<0?0:v>1?1:v, easeOut = p => 1-Math.pow(1-p,3), easeIO = p => p<.5?4*p*p*p:1-Math.pow(-2*p+2,3)/2;
const cA = xA+wA/2;
const KF = [[0,[CX,1250,470],[CX,0,330]], [6.4,[CX-260,900,980],[CX-260,0,360]], [8.6,[cA,560,900],[cA,0,390]], [12.2,[cA+80,520,880],[cA+40,0,390]]];
[[-.15],[.35],[.8],[1.15]].forEach(([a],i)=>KF.push([TL[0]+ (i+1)*(TL[1]-TL[0])/4, [cA+Math.sin(a)*700, 430-i*20, 390+Math.cos(a)*700], [cA, 0, 390]]));
KF.push([FIM,[CX,1250,470],[CX,0,330]]);
const curvaP = new THREE.CatmullRomCurve3(KF.map(k=>W(...k[1])), false, 'centripetal', .4);
const curvaT = new THREE.CatmullRomCurve3(KF.map(k=>W(...k[2])), false, 'centripetal', .4);
const alvo = new THREE.Vector3();
function camRoteiro(t){
  t = Math.min(Math.max(t,0),FIM); let i = 0; while(i<KF.length-2 && t>KF[i+1][0]) i++;
  let u = clamp01((t-KF[i][0])/(KF[i+1][0]-KF[i][0])); if (i===0 || i===KF.length-2) u = easeIO(u);
  const s = Math.min(1,(i+u)/(KF.length-1)); camera.position.copy(curvaP.getPoint(s)); alvo.copy(curvaT.getPoint(s)); camera.lookAt(alvo);
}
const nR = ORDEM.length+2;
PAL_IT.forEach((q,i)=>{ q.t0 = T_QUEDA[0] + q.ri/nR*(T_QUEDA[1]-T_QUEDA[0]-.8) + (q.s.y/PASSO)*.04 + ((i*7919)%100)/100*.2; });
// timelapse: o dia comprimido na janela TL
const S0 = Math.floor(D.mov[0][0]/3600)*3600, S1 = Math.ceil(D.mov[D.mov.length-1][0]/3600)*3600, DUR = 1.7;
const tDe = s => TL[0] + (s-S0)/(S1-S0)*(TL[1]-TL[0]-DUR);
const MV = D.mov.map(m=>({t0:tDe(m[0]), tipo:m[1], s:SLOT[m[2]+'|'+m[3]]}));
const fl = new THREE.InstancedMesh(geoBox, new THREE.MeshBasicMaterial({color:0xffffff}), MV.length); fl.frustumCulled = false; scene.add(fl);
const CORMV = ['#10B981','#F97316','#8B5CF6','#8B5CF6'].map(c=>new THREE.Color(c)); MV.forEach((m,i)=>fl.setColorAt(i, CORMV[m.tipo]));
function quadroPaletes(t){
  let a = pal.instanceMatrix.array;
  PAL_IT.forEach((q,i)=>{ const p = clamp01((t-q.t0)/.6), o=i*16, s=q.s, h=PASSO-1.6, e = easeOut(p), k = p>0?1:0;
    a.fill(0,o,o+16); a[o]=s.w*k; a[o+5]=h*k; a[o+10]=s.d*k; a[o+12]=s.x-CX; a[o+13]=s.y+h/2+(1-e)*60; a[o+14]=s.z-CZ; a[o+15]=1; });
  pal.instanceMatrix.needsUpdate = true;
  const vis = clamp01((t-1.2)/1.2); mVazio.material.opacity = .3*vis; mInop.material.opacity = .16*vis;
  a = fl.instanceMatrix.array;
  MV.forEach((m,i)=>{ const p = (t-m.t0)/DUR, o=i*16, s=m.s; a.fill(0,o,o+16); a[o+15]=1;
    if (p<0 || p>1) return;
    const e = easeIO(p), doca = [s.x, 0, WALL+10], cima = [s.x, H+90, s.z], vaga = [s.x, s.y, s.z];
    const [A_,B_] = m.tipo===0 ? [doca,vaga] : m.tipo===1 ? [vaga,doca] : m.tipo===2 ? [vaga,cima] : [cima,vaga];
    const y = A_[1]+(B_[1]-A_[1])*e + (m.tipo<2 ? Math.sin(Math.PI*e)*80 : 0);
    a[o]=s.w*1.7; a[o+5]=(PASSO-1.6)*1.7; a[o+10]=s.d*1.7; a[o+12]=A_[0]+(B_[0]-A_[0])*e-CX; a[o+13]=y+PASSO/2; a[o+14]=A_[2]+(B_[2]-A_[2])*e-CZ; });
  fl.instanceMatrix.needsUpdate = true;
}

// ================= HUD =================
const FRASES = [
  [0, 'O <b>Lado A</b> de um CD, de expedição, em 3D.'],
  [2, 'Cada palete cai na <b>posição onde está guardado</b>.'],
  [7.2, '<b>Busca:</b> digite um item e veja onde ele está espalhado.'],
  [12.6, '<b>Um dia em 15 segundos:</b> entradas chegam das docas, saídas voltam para elas.'],
  [27.4, 'O estoque e o fluxo do dia <b>na mesma tela</b>.'],
];
const BUSCA_DEMO = 0, qEl = $('q');
function aplicaBusca(i){ if (i===busca) return; busca = i; pinta(); }
function infoBusca(i){ const ps = PAL_IT.filter(q=>q.item===i), ruas = new Set(ps.map(q=>q.k));
  return `<div class="lb">Busca</div><div class="v">${D.itens[i][0]}</div><div class="s">${fmt(sc(ps.length))} paletes em ${ruas.size} ruas · família ${D.itens[i][1]}</div>`; }
const fimRow = (e,s) => [[fmt(sc(OPER)),'posições'],[fp(OCUP/OPER*100),'ocupação'],[fmt(sc(e)),'entradas no dia'],[fmt(sc(s)),'saídas no dia']].map(([b,x])=>`<div><b>${b}</b><span>${x}</span></div>`).join('');
const TOT = {e:MV.filter(m=>m.tipo===0).length, s:MV.filter(m=>m.tipo===1).length, t:MV.filter(m=>m.tipo===2).length};
$('fim-row').innerHTML = fimRow(TOT.e, TOT.s);
let fraseAtual = -1;
const hhmm = s => String(Math.floor(s/3600)).padStart(2,'0')+':'+String(Math.floor(s%3600/60)).padStart(2,'0');
function hud(t){
  const caidos = PAL_IT.reduce((s,q)=>s+(t>=q.t0+.3?1:0),0);
  $('k-op').textContent = fmt(sc(OPER)*easeIO(clamp01(t/2)));
  const oc = OCUP/OPER*100*caidos/PAL_IT.length; $('k-pal').textContent = fp(oc); $('k-bar').style.width = oc+'%';
  let fi = 0; FRASES.forEach((f,i)=>{ if (t>=f[0]) fi = i; }); if (fi!==fraseAtual){ fraseAtual = fi; $('leg').innerHTML = FRASES[fi][1]; }
  const info = $('info');
  if (!livre && t>=T_BUSCA[0] && t<T_BUSCA[1]){
    const txt = D.itens[BUSCA_DEMO][0], n = Math.min(txt.length, Math.floor((t-T_BUSCA[0])/1.2*txt.length));
    qEl.value = txt.slice(0,n); aplicaBusca(n>=txt.length ? BUSCA_DEMO : -1);
    info.style.opacity = n>=txt.length ? 1 : 0; if (n>=txt.length) info.innerHTML = infoBusca(BUSCA_DEMO);
  } else if (t>=TL[0] && t<TL[1]+1.4){
    if (!livre){ aplicaBusca(-1); qEl.value = ''; }
    const s = S0 + clamp01((t-TL[0])/(TL[1]-TL[0]-DUR))*(S1-S0), feito = MV.filter(m=>t>=m.t0+DUR);
    info.style.opacity = 1;
    info.innerHTML = `<div class="lb">Um dia de operação</div><div class="v relogio">${hhmm(Math.min(s,S1))}</div>`+
      `<div class="s"><b style="color:#10B981">${fmt(sc(feito.filter(m=>m.tipo===0).length))}</b> entradas · <b style="color:#F97316">${fmt(sc(feito.filter(m=>m.tipo===1).length))}</b> saídas · <b style="color:#8B5CF6">${fmt(sc(feito.filter(m=>m.tipo===2).length))}</b> trocas</div>`;
  } else if (!livre){ info.style.opacity = 0; if (t<T_BUSCA[0] || t>=T_BUSCA[1]){ aplicaBusca(-1); qEl.value=''; } }
  if (livre && busca>=0){ info.style.opacity = 1; info.innerHTML = infoBusca(busca); }
  $('fim').style.opacity = livre ? 0 : String(clamp01((t-27.8)/1.2));
  $('tempo').textContent = t.toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1})+'s';
  $('scrub').value = Math.round(t/FIM*1000);
}
qEl.addEventListener('input', ()=>{ const q = qEl.value.trim().toLowerCase().replace(/\s+/g,' ');
  if (!livre) setLivreDepois = true; const n = q.match(/\d+/); let i = -1;
  if (q) i = n ? D.itens.findIndex(x=>x[0]===`Item ${n[0].padStart(3,'0')}`) : D.itens.findIndex(x=>x[0].toLowerCase().includes(q));
  aplicaBusca(i); });
let setLivreDepois = false;
/*LOOP*/
// dica: item e família (sem endereço)
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), tip = $('tip'); let tD = 0;
function dica(e){
  if (!e){ tip.classList.remove('on'); return; }
  const agora = performance.now(); if (agora-tD < 40) return; tD = agora;
  ndc.set(e.clientX/innerWidth*2-1, -(e.clientY/innerHeight)*2+1); ray.setFromCamera(ndc, camera);
  const h = ray.intersectObject(pal, false).find(h=>t >= PAL_IT[h.instanceId].t0+.6);
  if (!h){ tip.classList.remove('on'); return; }
  const q = PAL_IT[h.instanceId], it = D.itens[q.item];
  tip.innerHTML = `<div class="cd">${it[0]}</div><div class="mt">família ${it[1]} · rua ${q.k}</div>`;
  tip.style.left = e.clientX+'px'; tip.style.top = (e.clientY-10)+'px'; tip.classList.add('on');
}
canvas.addEventListener('pointerleave', ()=>dica(null));
