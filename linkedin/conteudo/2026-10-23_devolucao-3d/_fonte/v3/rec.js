const { chromium } = require('playwright'); const fs = require('fs');
const [W, NW] = [+process.argv[2], +process.argv[3]], N = 600;
(async()=>{
  const b = await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
  const p = await b.newPage({viewport:{width:1920,height:1080}, deviceScaleFactor:2/3});
  p.on('pageerror', e=>console.log('ERR',e.message));
  await p.goto('file://'+__dirname+'/dist/devolucao_3d_fluxo.html?rec=1', {waitUntil:'domcontentloaded'});
  await p.waitForFunction(()=>window.__pronto, null, {timeout:60000});
  for (let i=W; i<N; i+=NW){
    if (fs.existsSync(`${__dirname}/fr/f_${String(i).padStart(4,'0')}.png`)) continue;
    const v = i/20, t = Math.min(26, v*26/28.5);
    await p.evaluate(t=>window.__seek(t), t);
    await p.screenshot({path:`${__dirname}/fr/f_${String(i).padStart(4,'0')}.png`});
    if (i%60===W) console.log(W, i, new Date().toISOString());
  }
  await b.close(); console.log('fim', W);
})();
