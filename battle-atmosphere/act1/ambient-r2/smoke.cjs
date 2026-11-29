const assert=require('node:assert/strict');
const {resolve,dirname,join}=require('node:path');
const {readFileSync,writeFileSync}=require('node:fs');
const {pathToFileURL}=require('node:url');
const {createHash}=require('node:crypto');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const {loadImage,createCanvas}=require(process.env.NAPI_CANVAS_MODULE||'@napi-rs/canvas');
const [path=join(__dirname,'index.html'),chrome]=process.argv.slice(2);
const src=resolve(path),folder=dirname(src);
const sha=b=>createHash('sha256').update(b).digest('hex');
const stats=(a,b,w,h)=>{
 let n=0,max=0,d10=0,minX=w,minY=h,maxX=-1,maxY=-1;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  let i=(y*w+x)*4;
  let d=Math.max(...[0,1,2].map(ch=>Math.abs(a[i+ch]-b[i+ch])));
  if(d){n++;if(d>=10)d10++;if(d>max)max=d;minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);}
  assert.equal(a[i+3],b[i+3],'alpha coverage changed');
 }
 return {n,max,d10,box:n?[minX,minY,maxX+1,maxY+1]:null};
};
async function screenshotData(buf) {
 const im=await loadImage(buf), c=createCanvas(im.width,im.height).getContext('2d');
 c.drawImage(im,0,0);
 return [c.getImageData(0,0,im.width,im.height).data,im.width,im.height];
}
(async()=>{
 const browser=await chromium.launch({executablePath:chrome,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 const p=await browser.newPage({viewport:{width:1440,height:960},deviceScaleFactor:1});
 const external=[],errors=[];
 p.on('pageerror',e=>errors.push(e.message));p.on('request',q=>{if(!/^(file|data):/.test(q.url()))external.push(q.url())});
 await p.addInitScript(()=>{
    const api=CanvasRenderingContext2D.prototype;
    for(const f of ['createPattern','createLinearGradient','createRadialGradient','createConicGradient','bezierCurveTo','quadraticCurveTo','arc','ellipse','stroke','fillText','strokeText'])
     api[f]=()=>{throw Error('forbidden Canvas primitive: '+f)};
    let t=1000,id=0,queue=new Map;
    Object.defineProperty(performance,'now',{value:()=>t});
    window.requestAnimationFrame=cb=>{const x=++id;queue.set(x,cb);return x};
    window.cancelAnimationFrame=x=>queue.delete(x);
    window.frameControl={step(dt){t+=dt;const todo=[...queue.values()];queue.clear();for(const cb of todo)cb(t);return queue.size},pending:()=>queue.size};
    window.pixelProbe=(full=false)=>{
      const [x,y,w,h]=full?[0,0,1280,720]:[630,313,24,34];
      const a=document.querySelector('#a').getContext('2d').getImageData(x,y,w,h).data;
      const b=document.querySelector('#b').getContext('2d').getImageData(x,y,w,h).data;
      let n=0,max=0,d10=0,minX=w,minY=h,maxX=-1,maxY=-1;
      for(let Y=0;Y<h;Y++)for(let X=0;X<w;X++){
       const p=(Y*w+X)*4, d=Math.max(Math.abs(a[p]-b[p]),Math.abs(a[p+1]-b[p+1]),Math.abs(a[p+2]-b[p+2]));
       if(a[p+3]!==b[p+3])throw Error('coverage');
       if(d){n++;if(d>=10)d10++;if(d>max)max=d;minX=Math.min(minX,X);minY=Math.min(minY,Y);maxX=Math.max(maxX,X);maxY=Math.max(maxY,Y);}
      }
      return {n,max,d10,box:n?[minX+x,minY+y,maxX+1+x,maxY+1+y]:null};
    };
 });
 await p.goto(pathToFileURL(src).href);
 await p.evaluate(()=>new Promise((ok,bad)=>{const started=Date.now();const t=setInterval(()=>{if(ambientSnapshot().ready){clearInterval(t);ok()}else if(Date.now()-started>6000){clearInterval(t);bad(new Error('load timeout'))}},20)}));
 const snap=()=>p.evaluate(()=>ambientSnapshot()), sample=(dt,full=false)=>p.evaluate(([dt,full])=>{
   const queued=frameControl.step(dt);return {queued,state:ambientSnapshot(),pixels:pixelProbe(full)}
 },[dt,full]);
 let s=await sample(123,true);
 assert.deepEqual([s.pixels.n,s.queued,s.state.lease,s.state.backgroundRows,s.state.activeRows,s.state.originalReflectionOpacity],[0,0,0,229,229,.18]);
 await p.locator('#toggle').click();
 s=await sample(0,true);
 assert.deepEqual([s.pixels.n,s.queued,s.state.lease,s.state.activeRows],[0,1,1,230]);
 let timeline=[];
 for(let t=0;t<=6200;t+=20){
   const f=await sample(t===0?0:20);
   assert.equal(f.state.lease,1);
   const row={t,alpha:f.state.alpha,...f.pixels};
   if(row.n) { const [x,y,right,bottom]=row.box;assert(x>=633&&y>=318&&right<=651&&bottom<=342,'effect leaves sprite bounds'); }
   timeline.push(row);
 }
 assert.equal(timeline.at(-1).n,0,'nonzero at reset');
 assert.equal(timeline[0].n,0);
 const mr=timeline.reduce((a,b)=>a.max>=b.max?a:b);
 assert(mr.max>=25&&mr.max<=80);
 assert(timeline.filter(r=>r.max>=15).length>=10);
 const report={desktop:{},handheld:{},timeline:{samplingMs:20,samples:timeline.length,periodMs:6200,peak:mr,
  px15DurationMs:timeline.filter(r=>r.max>=15).length*20,distinctAlpha:new Set(timeline.map(r=>r.alpha)).size,
  keySamples:[220,600,880,1580,2280,2980,3800,4820,5360,6200].map(t=>timeline[t/20])}};
 for(const [name,width] of [['desktop',1440],['handheld',390]]){
   await p.setViewportSize({width,height:960});
   await p.locator('#toggle').click(); // Stop resets the baseline.
   const staticShot=await p.locator('#b').screenshot();
   await p.locator('#toggle').click();
   const f=await sample(2270,true);
   assert.equal(f.state.lease,1);
   const peakShot=await p.locator('#b').screenshot();
   const [a,w,h]=await screenshotData(staticShot),[b,W,H]=await screenshotData(peakShot);
   assert.deepEqual([w,h],[W,H]);
   const compared=stats(a,b,w,h);
   assert(compared.max>=12&&compared.n>0&&compared.n<=300);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
   report[name]={viewportWidth:width,canvasDisplayed:[w,h],canvasPixelDelta:compared,nativePixels:f.pixels};
   if(name==='desktop')await p.screenshot({path:join(folder,'preview.png'),fullPage:true});
   else await p.screenshot({path:join(folder,'preview-390.png'),fullPage:true});
 }
 await p.locator('#other').selectOption('27');
 s=await sample(2270,true);
 assert.deepEqual([s.queued,s.state.lease,s.state.load],[1,1,28]);
 assert(s.pixels.n);
 await p.locator('#other').selectOption('28');
 s=await sample(2270,true);
 assert.deepEqual([s.queued,s.state.lease,s.state.load,s.pixels.n,s.state.activeRows],[0,0,28,0,229]);
 await p.locator('#other').selectOption('0');
 s=await sample(2270,true);assert(s.pixels.n);
 await p.emulateMedia({reducedMotion:'reduce'});
 await p.waitForFunction(()=>ambientSnapshot().enabled===false);
 s=await sample(5000,true);
 assert.deepEqual([s.queued,s.state.lease,s.state.load,s.pixels.n],[0,0,0,0]);
 const actual=await browser.newPage({viewport:{width:1200,height:860},deviceScaleFactor:1});
 await actual.goto(pathToFileURL(src).href);
 await actual.waitForFunction(()=>ambientSnapshot().ready);
 await actual.locator('#toggle').click();
 await actual.waitForFunction(()=>ambientSnapshot().frame>2&&ambientSnapshot().lease===1,{},{timeout:3000});
 await actual.locator('#other').selectOption('28');
 await actual.waitForFunction(()=>ambientSnapshot().lease===0&&!ambientSnapshot().pendingRaf);
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 report.browser=browser.version();report.htmlSha256=sha(readFileSync(src));report.errors=errors;report.external=external;
 report.saturation='28 full: bit-exact A; 27 + lease = 28; all release paths restore base; no queued frame under saturation/off/reduced preference';
 report.actualRealtimeRaf=true;
 writeFileSync(join(folder,'browser-receipt.json'),JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify(report));
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
