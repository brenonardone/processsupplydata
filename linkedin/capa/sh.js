const { chromium } = require('playwright');
(async()=>{ const b = await chromium.launch(); const p = await b.newPage({viewport:{width:1584,height:396}, deviceScaleFactor:2});
 for (const n of ['capa_ciano','capa_laranja']){ await p.goto('file://'+__dirname+'/'+n+'.html'); await p.evaluate(()=>document.fonts.ready); await p.waitForTimeout(300); await p.screenshot({path:`${__dirname}/${n}@2x.png`}); }
 await b.close(); })();
