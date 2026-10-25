const { chromium } = require('playwright');
(async()=>{ const b = await chromium.launch(); const p = await b.newPage({viewport:{width:1080,height:1350}});
 for (let i=1;i<=6;i++){ const n=String(i).padStart(2,'0'); await p.goto('file://'+__dirname+`/dist/slide_${n}.html`); await p.evaluate(()=>document.fonts.ready); await p.waitForTimeout(300); await p.screenshot({path:`${__dirname}/dist/slide_${n}.png`}); }
 await b.close(); })();
