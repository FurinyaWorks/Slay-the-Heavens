const assert=require('node:assert/strict');
const fs=require('node:fs');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const {createHash}=require('node:crypto');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const [rootArg=__dirname,chrome,out]=process.argv.slice(2);
const root=resolve(rootArg);
const key=JSON.parse(fs.readFileSync(resolve(root,'review-key.private.json')));
const sha=b=>createHash('sha256').update(b).digest('hex');
(async()=>{
 const b=await chromium.launch({executablePath:chrome,args:['--no-sandbox','--disable-dev-shm-usage'],headless:true});
 const p=await b.newPage({viewport:{width:1440,height:1000}});
 const errors=[],external=[];
 p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(!/^(file|data):/.test(r.url()))external.push(r.url())});
 const documents={'main':{A0:'A0',B1:'B1',B2:'B2'},...key.mappings};
 let viewed=0;
 for(const [name,map] of Object.entries(documents)){
    await p.goto(pathToFileURL(resolve(root,name==='main'?'index.html':name+'/index.html')).href);
    assert.equal(await p.getByRole('heading',{level:1}).innerText(),'玄武岩封印 · 光色对照');
    for(const w of [1280,1560]){
      await p.locator('[data-width="'+w+'"]').click();
      for(const [label,v] of Object.entries(map)){
         await p.locator('[data-variant="'+label+'"]').click();
         const img=p.locator('#side .var-img');await img.evaluate(e=>e.decode());
         const data=await img.evaluate(e=>[e.src,e.naturalWidth,e.naturalHeight]);
         assert.deepEqual(data.slice(1),[w,720]);
         assert.equal(sha(Buffer.from(data[0].split(',')[1],'base64')),key.frames[w][v]);
         assert.equal(await p.locator('#side .ref-img').evaluate(e=>e.naturalWidth),w);
         viewed++;
      }
    }
    await p.locator('[data-mode=wipe]').click(); assert.equal(await p.locator('#wipe').isVisible(),true);
    await p.locator('#slider').focus(); await p.keyboard.press('Home');
    assert.equal(await p.locator('#stack').evaluate(el=>el.style.getPropertyValue('--curtain')),'100%');
    await p.keyboard.press('End');
    assert.equal(await p.locator('#stack').evaluate(el=>el.style.getPropertyValue('--curtain')),'0%');
    await p.locator('[data-mode=side]').click();
    await p.keyboard.press('1');
    assert.equal(await p.locator('[data-variant][aria-pressed=true]').textContent(),Object.keys(map)[0]);
    await p.setViewportSize({width:390,height:844});
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),390);
    await p.setViewportSize({width:1440,height:1000});
 }
 await p.goto(pathToFileURL(resolve(root,'index.html')).href);
 await p.locator('[data-width="1280"]').click(); await p.locator('[data-variant="B2"]').click();
 if(out)await p.screenshot({path:out,fullPage:true});
 console.log(JSON.stringify({browser:b.version(),documents:Object.keys(documents).length,shaVerifiedImages:viewed,views:[1280,1560],phoneCSS:390,errors,external,slider:true}));
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 await b.close();
})().catch(e=>{console.error(e);process.exit(1)});
