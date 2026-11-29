const assert=require('node:assert/strict');
const {readFileSync,writeFileSync}=require('node:fs');
const {createHash}=require('node:crypto');
const {dirname,resolve,join}=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const [name=join(__dirname,'index.html'),executablePath]=process.argv.slice(2);
const html=resolve(name), folder=dirname(html), receipts=JSON.parse(readFileSync(join(folder,'evidence/r2-over-r1.json')));
const sha=b=>createHash('sha256').update(b).digest('hex');
(async()=>{
 const b=await chromium.launch({executablePath,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 const p=await b.newPage({viewport:{width:1440,height:980},deviceScaleFactor:1});
 const errors=[],external=[];
 p.on('pageerror',e=>errors.push(e.message));p.on('request',q=>{if(!/^(file|data):/.test(q.url()))external.push(q.url())});
 await p.goto(pathToFileURL(html).href);assert.equal(await p.locator('h1').innerText(),'玉渠长廊 · 斜边复核');
 let verified=0;
 for(const w of [1280,1560]){
   await p.locator('[data-width="'+w+'"]').click();
   for(const id of ['A','R1','R2']){
     await p.locator('[data-variant="'+id+'"]').click();
     const e=p.locator('#side .var-img');
     await e.evaluate(i=>i.decode());
     const [W,H,base64]=await e.evaluate(i=>[i.naturalWidth,i.naturalHeight,i.src.split(',')[1]]);
     assert.deepEqual([W,H],[w,720]);assert.equal(sha(Buffer.from(base64,'base64')),receipts[w].frames[id]);verified++;
   }
 }
 await p.locator('[data-mode=wipe]').click();const slider=p.locator('#slider');
 await slider.focus();await p.keyboard.press('Home');assert.equal(await p.locator('#stack').evaluate(e=>e.style.getPropertyValue('--curtain')),'100%');
 await p.keyboard.press('End');assert.equal(await p.locator('#stack').evaluate(e=>e.style.getPropertyValue('--curtain')),'0%');
 await p.locator('[data-mode=side]').click();await p.setViewportSize({width:390,height:844});
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),390);
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 const receipt={browser:b.version(),verified,desktop:1440,cssMobile:390,slider:true,errors,external,htmlSha256:sha(readFileSync(html))};
 writeFileSync(join(folder,'evidence/chromium.json'),JSON.stringify(receipt,null,2)+'\n');
 console.log(receipt);await b.close();
})().catch(e=>{console.error(e);process.exit(1)});
