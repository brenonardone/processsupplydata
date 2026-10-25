const { chromium } = require('playwright');
const [,, w, nw] = process.argv.map(Number); const FPS = 20, N = 600;
(async()=>{
  const b = await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
  const p = await b.newPage({viewport:{width:1920,height:1080}, deviceScaleFactor:2/3});
  await p.goto('file://'+process.cwd()+'/dist/devolucao_3d_cinematica.html?rec=1&q=alta'); await p.waitForTimeout(3000);
  for (let i=w; i<N; i+=nw){ await p.evaluate(t=>window.__seek(t), i/FPS); await p.screenshot({path:`frames/f${String(i).padStart(4,'0')}.png`}); }
  await b.close(); console.log('fim', w);
})();
