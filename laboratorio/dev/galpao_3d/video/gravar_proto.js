// grava o protótipo Orbital Twin (empilhadeiras, carretas, docas) · 30 s · 720p
const {chromium}=require('/opt/node-tools/node_modules/playwright');const {spawn}=require('child_process');
const [src,out,shots]=process.argv.slice(2);const FPS=30,TOTAL=30,n=FPS*TOTAL;
// roteiro: [t, ação]
const R=[[0,'speed:30'],[0.1,'cam:geral'],[6,'cam:docas'],[12,'cam:estoque'],[12.2,'mode:giro'],[18,'cam:topo'],[18.2,'layer:calor'],[23.5,'layer:calor'],[23.6,'mode:ocup'],[23.8,'cam:geral'],[24,'cam:orbita']];
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:2/3});
 const errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.addInitScript(()=>{let now=0,q=[];performance.now=()=>now;window.requestAnimationFrame=cb=>{q.push(cb);return q.length;};window.__step=dt=>{now+=dt*1000;const c=q;q=[];c.forEach(f=>f(now));};});
 await p.goto('file://'+src);await p.waitForTimeout(1500);
 for(let i=0;i<60;i++)await p.evaluate(()=>window.__step(1/30)); // aquece a simulação 2 s
 const want=shots?shots.split(',').map(Number):null;
 const f=want?null:spawn('ffmpeg',['-y','-f','image2pipe','-framerate',String(FPS),'-c:v','mjpeg','-i','-','-c:v','libx264','-preset','medium','-crf','20','-pix_fmt','yuv420p','-movflags','+faststart',out],{stdio:['pipe','ignore','inherit']});
 let ri=0;
 for(let i=0;i<n;i++){const t=i/FPS;
  while(ri<R.length&&R[ri][0]<=t){const [k,v]=R[ri++][1].split(':');
    const sel={speed:`#speed button[data-s="${v}"]`,cam:`#camSeg button[data-c="${v}"]`,mode:`#modeSeg button[data-m="${v}"]`,layer:`#layerSeg button[data-l="${v}"]`}[k];
    await p.evaluate(s=>document.querySelector(s).click(),sel);}
  await p.evaluate(()=>window.__step(1/30));
  if(want){if(want.some(w=>Math.abs(w-t)<.5/FPS))await p.screenshot({path:out.replace('.mp4','')+'_'+t.toFixed(0)+'.jpg',type:'jpeg',quality:80});continue;}
  const buf=await p.screenshot({type:'jpeg',quality:90});if(!f.stdin.write(buf))await new Promise(r=>f.stdin.once('drain',r));if(i%150===0)console.log('frame',i,'/',n);}
 if(f){f.stdin.end();await new Promise(r=>f.on('close',r));}
 console.log('ERRORS',JSON.stringify(errs));await b.close();})();
