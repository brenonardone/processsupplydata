// roteiro do vídeo do galpão 3D (roda dentro da página, com relógio controlado)
(()=>{
const T=window.__twin, $=s=>document.querySelector(s);
const ease=x=>x<.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2, clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const P=(yaw,pitch,zoom,tx,ty)=>({yaw,pitch,zoom,tx,ty});
// câmera: [t0,t1,de,para] (de=null → parte da posição atual)
const CAM=[
  [0,6,P(-1.0,.98,.92,66,30),P(-.55,.95,1.05,66,32)],
  [6,13,null,P(-.15,1.05,1.45,58,44)],
  [13,17,null,P(-.35,.86,2.9,40,40)],
  [17,22,null,P(-.42,.82,3.1,40,42)],
  [31,34.5,null,P(-.7,.92,1.55,60,46)],
  [34.5,38,null,P(-.45,.8,2.4,72,40)],
  [38,41.5,null,P(.2,1.0,1.3,58,44)],
  [41.5,45,null,P(.45,.9,1.8,50,48)],
  [45,50,null,P(-.3,1.18,1.25,60,44)],
  [62,68,P(-.9,1.0,.95,66,30),P(-.3,.98,1.05,68,30)],
];
const LT=[ // legendas: [t0,t1,kicker,título,sub]
  [6.4,12.6,'01 · OCUPAÇÃO','4.166 posições, 89,5% ocupadas','3.333 posições com palete · cor por nível: normal, alerta e gargalo'],
  [13.4,21.6,'02 · PALETE A PALETE','Cada posição, com o que tem dentro','produto · nº do palete · quantidade · curva ABC'],
  [22.4,30.6,'03 · BUSCA','Onde está o produto 049?','403 posições · 376.950 un · 18 lotes · corredores R, P, Q, Z, A, O, D'],
  [31.4,37.6,'04 · CURVA ABC','26 produtos concentram 80% do volume','Pareto por volume em estoque no porta-palete · calculada no Twin'],
  [38.4,44.6,'05 · PRODUTO','O armazém pela linha do produto','L1 · L2 · L3 · L4 · L5 · prefixo da descrição do cadastro'],
  [45.4,49.6,'06 · GIRO','Os 20 endereços que mais movimentam','pinos pela quantidade de movimentações no WMS'],
  [50.4,61.6,'07 · VISÃO DO CORREDOR','Corredor A, de frente, palete a palete','produto 049 em destaque · navegação pelo corredor e troca de rua'],
];
const done=new Set(), once=(k,t,tt,f)=>{if(t>=tt&&!done.has(k)){done.add(k);f();}};
let from={}, cur=null, hoverPt=null, typed='';
const ov=document.createElement('div');ov.id='mgov';ov.innerHTML=`
  <div class="mg-badge"><i></i><b>ORBITAL TWIN</b> · CD NORTE · EMPRESA X</div>
  <div class="mg-lt"><div class="k"></div><div class="t"></div><div class="s"></div></div>
  <div class="mg-title"><div class="k">CD NORTE · EMPRESA X</div><div class="t"><span>ORBITAL</span> TWIN</div><div class="s">o galpão em 3D, palete a palete · dados fictícios/anonimizados</div></div>
  <div class="mg-end"><div class="t"><span>ORBITAL</span> TWIN</div>
    <div class="row"><div><b>4.166</b><span>posições</span></div><div><b>3.302</b><span>paletes</span></div><div><b>113</b><span>produtos</span></div><div><b>89,5%</b><span>ocupação</span></div></div>
    <div class="s">Dados fictícios/anonimizados para fins ilustrativos</div></div>
  <div class="mg-cur"></div><div class="mg-prog"><i></i></div>`;
document.body.appendChild(ov);
const st=document.createElement('style');st.textContent=`
  .ov-tr,#camSeg,#zoomCtl,#corrHud,#ctl{display:none!important}
  .ov-tl{left:auto!important;right:30px!important;top:30px!important;display:block!important}
  .ov-tl h2,.ov-tl .s{display:none!important}
  .tsearch{width:440px!important;opacity:0;transition:none}
  .tsearch input{font-size:15px!important;padding:12px 40px 12px 14px!important}
  #twRes button{font-size:13px!important} #twRes button b{font-size:14px!important} #twRes button span{font-size:12px!important}
  .twin.twin-max{inset:0!important;border-radius:0!important;box-shadow:none!important;background:radial-gradient(ellipse 1300px 800px at 50% 40%,#071426,#02050b)!important}
  .tooltip{font-size:14px!important;padding:8px 12px!important}
  #mgov{position:fixed;inset:0;z-index:999;pointer-events:none;font-family:'Segoe UI',system-ui,Roboto,Arial,sans-serif;color:#e6f2ff}
  .mg-badge{position:absolute;left:30px;bottom:30px;font:700 13px monospace;letter-spacing:.24em;color:#7d95b4}
  .mg-badge b{color:#e6f2ff} .mg-badge i{display:inline-block;width:8px;height:8px;border-radius:50%;background:#22f59a;box-shadow:0 0 10px #22f59a;margin-right:10px}
  .mg-lt{position:absolute;left:30px;top:28px;padding:18px 26px 18px 22px;background:linear-gradient(90deg,rgba(4,12,26,.92),rgba(4,12,26,.7));border-left:3px solid #1fb6ff;border-radius:4px 14px 14px 4px;box-shadow:0 10px 40px rgba(0,0,0,.45);opacity:0;max-width:880px}
  .mg-lt .k{font:700 14px monospace;letter-spacing:.3em;color:#1fb6ff}
  .mg-lt .t{font:700 38px/1.15 'Segoe UI',system-ui,sans-serif;margin-top:8px;letter-spacing:-.01em}
  .mg-lt .s{font:600 16px monospace;color:#9fb4cf;margin-top:10px;letter-spacing:.02em}
  .mg-title,.mg-end{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;opacity:0;background:radial-gradient(ellipse 1100px 520px at center,rgba(2,6,14,.9),rgba(2,6,14,.62) 55%,rgba(2,6,14,.25))}
  .mg-title .k,.mg-end .s{font:700 16px monospace;letter-spacing:.32em;color:#7d95b4}
  .mg-title .t,.mg-end .t{font:800 120px/1 'Segoe UI',system-ui,sans-serif;letter-spacing:.2em;padding-left:.2em;margin:18px 0}
  .mg-title .t span,.mg-end .t span{color:#1fb6ff;text-shadow:0 0 40px rgba(31,182,255,.7)}
  .mg-title .s{font:600 22px 'Segoe UI',sans-serif;color:#c7d8ee}
  .mg-end .row{display:flex;gap:90px;margin:14px 0 30px}
  .mg-end .row div{display:flex;flex-direction:column;align-items:center}
  .mg-end .row b{font:800 64px 'Segoe UI',sans-serif} .mg-end .row span{font:700 14px monospace;letter-spacing:.24em;color:#7d95b4;text-transform:uppercase;margin-top:6px}
  .mg-cur{position:absolute;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;border:2px solid #fff;box-shadow:0 0 14px rgba(31,182,255,.9),inset 0 0 6px rgba(31,182,255,.8);opacity:0}
  .mg-prog{position:absolute;left:0;right:0;bottom:0;height:3px;background:rgba(60,170,255,.12)} .mg-prog i{display:block;height:100%;background:linear-gradient(90deg,#2f6bff,#1fb6ff);box-shadow:0 0 10px #1fb6ff;transform-origin:0 0}`;
document.head.appendChild(st);
const fade=(t,a,b,f=.5)=>clamp(Math.min((t-a)/f,(b-t)/f),0,1);
const cv=$('#cv');
function pointer(type,x,y){const r=cv.getBoundingClientRect();cv.dispatchEvent(new PointerEvent(type,{clientX:r.left+x,clientY:r.top+y,bubbles:true,pointerId:1}));}
function findPallet(){const r=cv.getBoundingClientRect(),cx=r.width*.5,cy=r.height*.52;
  for(let rad=0;rad<320;rad+=6)for(let a=0;a<6.28;a+=.35){const x=cx+rad*Math.cos(a),y=cy+rad*Math.sin(a)*.7,o=T.hitTest(x,y);if(o&&o.kind==='pos'&&o.pal&&o.pal.length)return [x,y];}return null;}
window.__tick=(t,total)=>{
  // ações
  once('ini',t,0,()=>{window.__corrT0=190;const tw=document.getElementById('p-twin');tw.classList.add('twin-max');document.body.classList.add('has-max');T.setMode('ocup');T.L.rotulos=true;});
  once('hov',t,17.3,()=>{hoverPt=findPallet();});
  once('hovoff',t,22,()=>{pointer('pointerleave',0,0);hoverPt=null;});
  if(t>=22.4&&t<24.6){const q='produto 049',n=Math.min(q.length,Math.floor((t-22.4)/2.0*q.length)+1);if(q.slice(0,n)!==typed){typed=q.slice(0,n);$('#twSearch').value=typed;T.runSearch(typed);}}
  once('apply',t,25.2,()=>{const r=T.getSR()[0];if(r)T.applySearch(r);});
  once('clr',t,31,()=>{T.clearSearch();T.select(null);T.setMode('abc');});
  once('prod',t,38,()=>T.setMode('prod'));
  once('giro',t,45,()=>T.setMode('giro'));
  once('corr',t,50,()=>{T.setMode('prod');T.runSearch('produto 049');const r=T.getSR()[0];if(r)T.applySearch(r);$('#twSearch').value='';T.select(null);T.enterCorr('A');});
  if(t>=53&&t<58.6)T.corrWalk(.13);
  once('corrB',t,59,()=>T.corrStep(1));
  once('out',t,62,()=>{T.exitCorr();T.clearSearch();T.select(null);T.setMode('ocup');});
  // câmera
  const seg=CAM.find(s=>t>=s[0]&&t<s[1]);
  if(seg){if(cur!==seg){cur=seg;from=seg[2]||{yaw:T.cam.yaw,pitch:T.cam.pitch,zoom:T.cam.zoom,tx:T.cam.tx,ty:T.cam.ty};}
    const u=ease(clamp((t-seg[0])/(seg[1]-seg[0]),0,1));
    for(const k of ['yaw','pitch','zoom','tx','ty']){const v=from[k]+(seg[3][k]-from[k])*u;T.cam[k]=v;T.camT[k]=v;}}
  else cur=null;
  // cursor e cartão do palete
  const cu=ov.querySelector('.mg-cur'), r=cv.getBoundingClientRect();
  if(hoverPt&&t<22){const k=ease(clamp((t-17.3)/1.2,0,1)),x0=r.width*.75,y0=r.height*.8,x=x0+(hoverPt[0]-x0)*k,y=y0+(hoverPt[1]-y0)*k;
    cu.style.opacity=String(Math.min(1,(t-17.3)*3,(22-t)*3));cu.style.left=(r.left+x)+'px';cu.style.top=(r.top+y)+'px';if(k>=1)pointer('pointermove',x,y);}
  else cu.style.opacity='0';
  // busca visível só na cena 03
  $('.tsearch').style.opacity=String(fade(t,22.2,31,.4));
  // legendas
  const lt=LT.find(l=>t>=l[0]&&t<l[1]), el=ov.querySelector('.mg-lt');
  if(lt){el.querySelector('.k').textContent=lt[2];el.querySelector('.t').textContent=lt[3];el.querySelector('.s').textContent=lt[4];
    const a=fade(t,lt[0],lt[1],.45);el.style.opacity=String(a);el.style.transform=`translateX(${(1-a)*-30}px)`;}else el.style.opacity='0';
  const ti=ov.querySelector('.mg-title'),a1=fade(t,.4,5.6,.8);ti.style.opacity=String(a1);ti.style.transform=`scale(${1.04-.04*a1})`;
  const en=ov.querySelector('.mg-end'),a2=fade(t,62.8,total+1,.9);en.style.opacity=String(a2);
  ov.querySelector('.mg-badge').style.opacity=String(1-Math.max(a1,a2));
  ov.querySelector('.mg-prog i').style.transform=`scaleX(${t/total})`;
};
})();
