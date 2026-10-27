const {chromium}=require('playwright');
const [w,W]=process.argv.slice(2).map(Number),FPS=30,N=900;
(async()=>{const b=await chromium.launch({args:['--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const p=await b.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:2/3});
p.on('pageerror',e=>console.log('ERR',e.message));
await p.goto('file:///mnt/project-files/posts/2026-10-27_armazenagem-3d-projeto/armazenagem_3d_ficticio.html?rec');
await p.waitForFunction(()=>window.__seek);
for(let i=w;i<N;i+=W){await p.evaluate(t=>__seek(t),i/FPS);await p.screenshot({path:`fr/${String(i).padStart(4,'0')}.jpg`,type:'jpeg',quality:92});}
await b.close();console.log('fim',w)})();
