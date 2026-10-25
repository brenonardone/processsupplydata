const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1584,height:396},deviceScaleFactor:2});
for(const c of ['blue','red']){await p.goto('file://'+__dirname+'/capa.html?c='+c);await p.waitForTimeout(400);await p.screenshot({path:__dirname+'/capa_dados_'+(c==='red'?'vermelho':'azul')+'.png'});}await b.close();})();
