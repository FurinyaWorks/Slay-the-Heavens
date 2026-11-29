const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const html=fs.readFileSync(process.argv[2],'utf8');
const script=html.split('<script>')[1].split('</script>')[0];
const ids={},noop=()=>{};
const shapeOps=[];
const make=()=>({textContent:'', tagName:'DIV', style:{setProperty:noop}, classList:{toggle:noop}, setAttribute(k,v){this[k]=v;},children:[], append(v){this.children.push(v);},prepend(v){this.children.unshift(v);},replaceChildren(){this.children=[];},addEventListener(k,v){this[k]=v;}});
const ctx={};for(const n of ['fillRect','fillText','beginPath','moveTo','lineTo','closePath','fill','translate','scale','rotate','save','restore'])ctx[n]=(...vals)=>shapeOps.push([n,...vals]); 
const window={addEventListener:noop};let queued;
vm.runInNewContext(script,{window,document:{createElement:make,getElementById(id){if(!ids[id])ids[id]=id==='arena'?{getContext:()=>ctx}:make();return ids[id];}},URLSearchParams,location:{search:''},requestAnimationFrame:cb=>(queued=cb,1),cancelAnimationFrame:()=>{queued=null;},performance:{now:()=>1000}});
const API=window.STHCombatLab;
assert.equal(API.familyKeys.length,8);
const cases=[];let checks=0,max=0,resMax=0,drops=0;
for(const k of API.familyKeys)for(const p of API.patternKeys)for(const side of ['player','enemy']){
 const preset=API.preset(k,p,side);
 assert(preset.events.every((e,i)=>i===0||e.f>=preset.events[i-1].f));
 const clear=preset.events.find(e=>e.k==='CLEAR').f;
 for(let f=0;f<API.durationFrames;f++)for(const c of [0,8,20,28]){
  const m=API.sample(k,p,side,f,c);checks++;
  assert(m.active<=12 && m.total<=28 && m.total===m.active+c && m.active+m.discarded===m.requested);
  if(c===0)max=Math.max(max,m.active);if(c===20)resMax=Math.max(resMax,m.active);
  if(m.discarded)drops++;
  if(f<preset.hits[0])assert.equal(Object.keys(m.seen).length,0);
  if(f>=clear)assert.equal(m.active,0);
  if(preset.hits.includes(f)){assert(preset.targets.every(t=>m.seen[t]>0));assert(!m.nodes.some(n=>['travel','trail'].includes(n.kind)));if(c<=20)assert(m.nodes.some(n=>n.kind==='contact'));}
  for(const e of m.nodes){assert(e.alpha>0&&e.alpha<=1&&Number.isFinite(e.x)&&Number.isFinite(e.y));}
 }
 if(preset.travel)for(const mark of preset.events.filter(e=>e.k==='TRAVEL'))assert(API.sample(k,p,side,mark.f,0).nodes.some(n=>n.kind==='travel'));
 cases.push({k,p,side,preset});
}
const hd=API.preset('heavy','single','player'), hk=hd.hits[0];
const sh=Array.from({length:11},(_,i)=>API.sample('heavy','single','player',hk+i,0).shake);
assert(sh[0].x===0&&sh[0].y===0&&sh[10].x===0&&sh[10].y===0);
assert(sh[2].x>sh[1].x&&sh[2].x<=hd.shake&&sh[5].x<0&&Math.abs(sh[5].x)<sh[2].x);
for(let i=0;i<sh.length;i++)assert(sh[i].x+API.sample('heavy','single','enemy',hk+i,0).shake.x===0);
for(const k of API.familyKeys)for(const direction of ['player','enemy']){
 const p=API.preset(k,'single',direction), info=API.render({family:k,side:direction,frame:p.hits[0],reserve:true,shake:false});
 assert.equal(info.scene.key,k);assert.equal(info.frame,p.hits[0]);assert.equal(info.shakeEnabled,false);
 const f=info.frame;
 ids.next.onclick();assert.equal(API.inspect().frame,f+1);
 ids.prev.onclick();assert.equal(API.inspect().frame,f);
 ids.seek.value='5';ids.seek.oninput();assert.equal(API.inspect().frame,5);
}
ids.speed.onclick();assert.equal(API.inspect().rate,.25);ids.play.onclick();assert.equal(API.inspect().running,true);queued(1034);assert.equal(API.inspect().frame,5);ids.play.onclick();assert.equal(API.inspect().running,false);assert(!queued);
const record={method:'Node VM executing original script with instrumented DOM/Canvas stubs; not browser rendering or physical device QA', familyCount:API.familyKeys.length, scenarios:cases.length, checks,maxB:max,reservedMaxB:resMax,framesWithDegradation:drops,renderOps:shapeOps.length,heavyCameraFrames:sh,cases};
fs.writeFileSync(process.argv[3],JSON.stringify(record,null,2));
console.log(JSON.stringify({...record,cases:undefined}));
