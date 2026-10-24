const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const c=await b.newContext({viewport:{width:1280,height:720},recordVideo:{dir:__dirname+'/rv',size:{width:1280,height:720}}});
const t0=Date.now();const p=await c.newPage();
await p.goto('file://'+__dirname+'/vid.html?rec=1');await p.waitForTimeout(800);
const off=(Date.now()-t0)/1000;await p.evaluate(()=>window.__go());
await p.waitForTimeout(31500);await c.close();await b.close();console.log('OFF',off);})();
