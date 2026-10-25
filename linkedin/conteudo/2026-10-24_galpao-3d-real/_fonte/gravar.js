// grava o roteiro de 30 s do galpao_3d_real.html em MP4 720p (quadro a quadro, relógio controlado)
const {chromium}=require('/opt/node-tools/node_modules/playwright');const {spawn}=require('child_process');
const [src,out]=process.argv.slice(2);const FPS=30,TOTAL=30,n=FPS*TOTAL;
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const p=await b.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:2/3});const errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.addInitScript(()=>{window.__gravando=true;window.requestAnimationFrame=()=>0;});
 await p.goto('file://'+src);await p.waitForTimeout(2500);
 await p.addStyleTag({content:'.base .ctrl{display:none!important} .busca input::placeholder{color:transparent} *{transition:none!important}'});
 const f=spawn('ffmpeg',['-y','-f','image2pipe','-framerate',String(FPS),'-c:v','mjpeg','-i','-','-c:v','libx264','-preset','medium','-crf','20','-pix_fmt','yuv420p','-movflags','+faststart',out],{stdio:['pipe','ignore','inherit']});
 for(let i=0;i<n;i++){await p.evaluate(t=>window.__seek(t),Math.min(i/FPS,TOTAL-0.001));
  const buf=await p.screenshot({type:'jpeg',quality:90});if(!f.stdin.write(buf))await new Promise(r=>f.stdin.once('drain',r));if(i%150===0)console.log('quadro',i,'/',n);}
 f.stdin.end();await new Promise(r=>f.on('close',r));console.log('ERROS',JSON.stringify(errs));await b.close();})();
