const { chromium } = require('playwright');
(async()=>{
  const b = await chromium.launch();
  const p = await b.newPage({viewport:{width:1600,height:900}, deviceScaleFactor:1.2});
  await p.goto('file://'+__dirname+'/anon.html', {waitUntil:'load'});
  await p.waitForTimeout(6000); await p.click('#play');
  await p.screenshot({path:__dirname+'/st_1.png'});
  for (let i=2;i<=7;i++){ await p.click('#next'); await p.waitForTimeout(i===3?5000:3200); await p.screenshot({path:__dirname+`/st_${i}.png`}); }
  await b.close();
})();
