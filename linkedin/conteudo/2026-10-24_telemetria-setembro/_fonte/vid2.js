const { chromium } = require('playwright');
(async()=>{
  const b = await chromium.launch();
  const ctx = await b.newContext({viewport:{width:1280,height:720}, deviceScaleFactor:1, recordVideo:{dir:__dirname+'/vid2', size:{width:1280,height:720}}});
  const p = await ctx.newPage(); p.on('pageerror', e=>console.log('ERR',e.message));
  const t0 = Date.now();
  await p.goto('file://'+__dirname+'/anon.html?rec=1', {waitUntil:'domcontentloaded'});
  console.log('nav', Date.now()-t0);
  const log=[]; for(let k=0;k<34;k++){ await p.waitForTimeout(1000); log.push(await p.evaluate(()=>document.querySelector('.scene.active')?.dataset.name)); }
  console.log(log.join(','));
  await ctx.close(); await b.close();
})();
