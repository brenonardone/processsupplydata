(function(){
if(!/[?&]rec=1/.test(location.search)) return;
document.body.classList.add('rec');
document.documentElement.setAttribute('data-theme','future');
const NS='http://www.w3.org/2000/svg';
const X={truck0:30,truck1:196,wall:214,stage0:236,stage1:540,faixa0:572,faixa1:632,rua0:690,rua1:1160};
const rowY=i=>150+i*54, ruaY=j=>120+j*(520/7);
const s=document.createElementNS(NS,'svg'); s.setAttribute('viewBox','0 0 1200 700');
let h='';
const R=(x,y,w,hh,f,st,sw)=>h+=`<rect x="${x}" y="${y}" width="${w}" height="${hh}" fill="${f||'none'}" stroke="${st||'none'}" stroke-width="${sw||0}"/>`;
const T=(x,y,t,a)=>h+=`<text x="${x}" y="${y}" style="font-family:Carlito,Calibri,Arial,sans-serif" ${a||''}>${t}</text>`;
// grade do Excel
const CW=1200/13, RH=21;
R(0,0,1200,700,'#fff');
for(let y=22;y<700;y+=RH) h+=`<line x1="0" y1="${y}" x2="1200" y2="${y}" stroke="#E1E1E1" stroke-width="1"/>`;
for(let c=0;c<=13;c++) h+=`<line x1="${c*CW}" y1="0" x2="${c*CW}" y2="700" stroke="#E1E1E1" stroke-width="1"/>`;
R(0,0,1200,22,'#F3F3F3','#D4D4D4',1);
'ABCDEFGHIJKLM'.split('').forEach((l,c)=>T(c*CW+CW/2,16,l,'font-size="13" fill="#555" text-anchor="middle"'));
// carretas: letras na vertical
'CARRETAS'.split('').forEach((l,k)=>T(105,190+k*42,l,'font-size="26" font-weight="700" fill="#222" text-anchor="middle"'));
// títulos
T((X.stage0+X.stage1)/2,64,'STAGE','font-size="24" font-weight="700" fill="#E00000" text-anchor="middle"');
T((X.stage0+X.stage1)/2,104,'RECEBIMENTO','font-size="20" font-weight="700" fill="#E00000" text-anchor="middle"');
// docas e caixas do stage
for(let i=0;i<9;i++){const y=rowY(i);
  R(X.wall-2,y-20,X.stage0-X.wall+70,40,'#FCE4D6','#7F7F7F',1);
  T(X.wall+4,y+6,'DOCA 0'+(i+1),'font-size="15" font-weight="700" fill="#C65911"');
  R(X.stage0+70,y-20,X.stage1-X.stage0-70,40,'#fff','#7F7F7F',1.2);}
// faixa de pedestre
R(X.faixa0,80,X.faixa1-X.faixa0,580,'#F8CBAD','#C65911',1.2);
h+=`<text transform="rotate(-90 ${(X.faixa0+X.faixa1)/2} 370)" x="${(X.faixa0+X.faixa1)/2}" y="377" style="font-family:Carlito,Calibri,Arial,sans-serif" font-size="20" font-weight="700" fill="#833C0B" text-anchor="middle" letter-spacing="3">FAIXA PEDESTRE</text>`;
// ruas
for(let j=0;j<8;j++){const y=ruaY(j);
  R(X.rua0,y-24,X.rua1-X.rua0,48,'#DDEBF7','#2F5597',1.2);
  T((X.rua0+X.rua1)/2,y+6,'RUAS/ PORTA PALETES','font-size="16" font-weight="700" fill="#1F3864" text-anchor="middle"');}
s.innerHTML=h;
const esb=document.getElementById('esb'), dv=document.getElementById('div'), tA=document.getElementById('tA'), tD=document.getElementById('tD');
esb.appendChild(s);
const pan=document.querySelector('.panel');
const ease=t=>t<.5?2*t*t:1-Math.pow(-2*t+2,2)/2;
const clk=(k,i)=>{const n=document.querySelector(`[data-${k}="${i}"]`); n&&n.dispatchEvent(new Event('click'));};
const ZON=[['carretas',8.6],['docas',10.0],['stage',11.4],['faixa',12.8],['ruas',14.2]];
const ROT=[[16.0,2,5],[18.4,6,1],[20.8,8,7],[23.2,4,3],[25.6,1,6],[28.0,7,2]];
let t0=null, zi=-1, ri=0;
function hl(z){document.querySelectorAll('.zone-hl').forEach(e=>e.classList.toggle('on',e.id==='hl-'+z));}
function frame(now){
  if(t0===null) t0=now; const t=(now-t0)/1000;
  // varredura 4,5 s → 8 s
  const p=Math.min(1,Math.max(0,(t-4.5)/3.5)), e=ease(p);
  esb.style.clipPath=`inset(0 0 0 ${e*100}%)`;
  dv.style.display=p>0&&p<1?'block':'none'; dv.style.left=(e*pan.clientWidth-2)+'px';
  tA.style.opacity=String(1-Math.min(1,Math.max(0,(t-6)/1)));
  tD.style.opacity=String(Math.min(1,Math.max(0,(t-6.5)/1)));
  let z=-1; ZON.forEach(([n,ts],k)=>{if(t>=ts)z=k;}); if(t>=15.6) z=99;
  if(z!==zi){zi=z; hl(z>=0&&z<99?ZON[z][0]:'');}
  while(ri<ROT.length&&t>=ROT[ri][0]){clk('doca',ROT[ri][1]);clk('rua',ROT[ri][2]);ri++;}
  if(t<32) requestAnimationFrame(frame);
}
window.__go=()=>requestAnimationFrame(frame);
})();
