const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const fn=process.argv[2],dest=process.argv[3];
const original=fs.readFileSync(fn,'utf8').split('<script>')[1].split('</script>')[0];
const noop=()=>{}, make=()=>({style:{setProperty:noop},classList:{toggle:noop},setAttribute:noop,append:noop,prepend:noop,replaceChildren:noop,addEventListener:noop});
const map={},window={addEventListener:noop};
vm.runInNewContext(original+'\nwindow.__qa={pose,anchors};',{window,document:{createElement:make,getElementById(id){return map[id]||=(id==='arena'?{getContext:()=>new Proxy({},{get:()=>noop})}:make())}},URLSearchParams,location:{search:''},performance:{now:()=>0},requestAnimationFrame:noop,cancelAnimationFrame:noop});
const a=window.STHCombatLab,{pose,anchors}=window.__qa,ms=f=>+(f*a.frameMs).toFixed(3);
const precision=(x,p=3)=>+x.toFixed(p);
const presets=[];
for(const family of a.familyKeys)for(const pattern of a.patternKeys)for(const side of ['player','enemy']){
 const z=a.preset(family,pattern,side);if(pattern!==z.p)continue;
 const timeline=z.events.map(e=>({frame:e.f,time_ms:ms(e.f),name:e.k,note:e.note,hitIndex:e.i??null}));
 const frames=[...new Set([0,...z.hits.flatMap(h=>[h-8,h-2,h-1,h,h+1,h+3,h+7,h+12,h+22,h+23]),...z.events.map(x=>x.f),a.durationFrames-1])].filter(f=>f>=0&&f<a.durationFrames).sort((x,y)=>x-y);
 const samples=frames.map(f=>{
   const g=a.sample(family,pattern,side,f);
   return {frame:f,time_ms:ms(f),active_B:g.active,requested_B:g.requested,nodes:g.nodes.map(n=>({role:n.kind,asset:n.tri?100003:100001,x:precision(n.x),y:precision(n.y),width:precision(n.w),height:precision(n.h),rotation_deg:precision(n.a*180/Math.PI),color:n.c,alpha:precision(n.alpha,4)})),actors:Object.fromEntries(Object.keys(anchors).map(k=>[k,pose(z,f,k)])),world_shake:g.shake};
 });
 presets.push({family,pattern,side,source:z.src,targets:z.targets,params:z.config,cue:"synthetic HTML on forward playback contact only; native uses existing ownership",duration_ms:timeline.at(-1).time_ms,
  effective_contact_ms:z.hits.map(ms),visual_pose_hold_ms:ms(z.stop),transient_lifetime_ms:ms(23),timeline,samples});
}
assert.equal(presets.length,34);
fs.writeFileSync(dest,JSON.stringify({source:'browser implementation instrumented without changing shipped HTML; every time is prototype design, not original STS1 capture',resolution:{width:900,height:460},fps:a.fps,slots:a.caps,limit:'Use actual production live/native stats; this is only artwork command allocation.',anchors,presets},null,2)+'\n');
console.log('Exported',presets.length,'distinct cases, with numeric geometry and pose samples');
