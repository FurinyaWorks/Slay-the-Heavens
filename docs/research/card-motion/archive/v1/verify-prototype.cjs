const fs=require('fs'), vm=require('vm'), assert=require('assert');
const html=fs.readFileSync(require('path').join(__dirname,'index.html'),'utf8');
const code=html.split('<script>')[1].split('</script>')[0];
const ids=new Map(), frames=[], listeners={}, ops={};
const ctx=new Proxy({}, {get:(o,p)=>o[p]??((...a)=>{ops[p]=(ops[p]??0)+1;if(p!=='fillText')for(const v of a)assert(Number.isFinite(v),p+': '+a)}),set:(o,p,v)=>{o[p]=v;return true}});
const mock=()=>({children:[],dataset:{},attributes:{},appendChild(x){this.children.push(x);return x},append(...x){this.children.push(...x)},replaceChildren(){this.children=[]},setAttribute(k,v){this.attributes[k]=v},getContext:()=>ctx});
const getElementById=k=>{if(!ids.has(k))ids.set(k,mock());return ids.get(k)};
const document={getElementById,createElement:mock,addEventListener(k,f){listeners[k]=f}};
const window={};
vm.runInNewContext(code,{document,window,requestAnimationFrame:f=>frames.push(f),console});
const m=window.CARD_MOTION_LAB; assert(m);
const labels=['draw','play','discard','playedDiscard','ret','exhaust','shuffle','create','copy','special','recover','cancel','shuffleStay','burst','combo'];
assert.deepEqual(Object.keys(m.SCENES),labels);
assert.equal(getElementById('slots').children.length,28);
const report={};let calls=0;
for(const [k,s] of Object.entries(m.SCENES)){
 const rows={};
 for(const [key,o] of Object.entries({high:{quality:'high'},normal:{quality:'normal'},low:{quality:'low'},performance:{performance:true},contention:{quality:'high',contention:24},full:{quality:'high',contention:28}})){
  let c=0,b=0,drop=0,total=0,four=0;
  for(let t=0;t<=s.duration;t++){
   const a=m.metrics(k,t,o);calls++;
   assert(a.c<=12&&a.c<=a.quota&&a.c+a.b<=28&&a.slots===28);
   c=Math.max(c,a.c);b=Math.max(b,a.b);drop=Math.max(drop,a.dropped);total=Math.max(total,a.c+a.b);if(a.b===24){assert(a.c<=4);four=Math.max(four,a.c);}if(a.b===28)assert.equal(a.c,0);
  }
  rows[key]={c,b,total,drop,four};
 }
 report[k]={duration:s.duration,byProfile:rows};
 m.choose(k,false);
 for(let t=0;t<=s.duration;t+=1000/60)m.seek(t);
 m.seek(s.duration);
 assert.equal(getElementById('stagePhase').textContent,'已完成');
 assert.equal(m.metrics(k,s.duration,{quality:'high'}).c,0,'terminal release: '+k);
 assert.equal(m.metrics(k,s.duration,{quality:'high'}).b,0,'terminal Dot B release: '+k);
 assert.equal(getElementById('seek').value,String(s.duration));
}
assert(report.exhaust.byProfile.high.c===12);
assert(report.burst.byProfile.high.c===12);
assert(report.combo.byProfile.contention.total===28);
assert(report.cancel.byProfile.high.c===0);
assert(m.metrics('playedDiscard',660,{quality:'high'}).c>0,'post-arrival tail must remain visible');
assert(m.metrics('playedDiscard',760,{quality:'high'}).c===0,'post-arrival tail releases');
assert(report.shuffleStay.byProfile.high.c===0);
m.choose('exhaust',false);
getElementById('seek').oninput({target:{value:'262'}});
m.step(1);assert(getElementById('frame').textContent.includes('0267'));
m.step(-1);assert(getElementById('frame').textContent.includes('0250'));
getElementById('contention').onchange({target:{value:'24'}});assert.equal(getElementById('bused').textContent,24);
getElementById('contention').onchange({target:{value:'28'}});assert.equal(getElementById('bused').textContent,28);assert.equal(getElementById('used').textContent,'0 / 12');
getElementById('contention').onchange({target:{value:'0'}});
assert(m.metrics('draw',160,{drawTrail:true}).c>0);assert.equal(m.metrics('draw',160,{drawTrail:false}).c,0);
getElementById('perf').onchange({target:{checked:true}});assert(parseInt(getElementById('used').textContent)<=3);
getElementById('rate').onchange({target:{value:'.25'}});
getElementById('again').onclick();
frames.shift()(100);frames.shift()(166.6667);
assert(getElementById('frame').textContent.includes('0017'));
let prevented=false;listeners.keydown({target:{},code:'Space',preventDefault(){prevented=true}});assert(prevented);assert.equal(getElementById('play').textContent,'播放');
assert.deepEqual(Object.keys(ops).sort(),['beginPath','closePath','fill','fillRect','fillText','lineTo','moveTo','restore','rotate','save','scale','translate']);
assert(!/(<img|<script\s|<link\s|<iframe|https?:\/\/|fetch\(|shadowBlur|createLinearGradient|createRadialGradient|\blighter\b|bezierCurveTo|quadraticCurveTo)/i.test(html));
console.log(JSON.stringify({coverage:calls,renderOps:ops,report}));

if(process.argv.includes('--write-params')){
 const scenes=Object.fromEntries(Object.entries(m.SCENES).map(([key,s])=>[key,{
  label:s.label,route:s.route,trigger:s.trigger,duration_ms:s.duration,easing:s.ease,
  keyframes:s.keys,arrival_or_phase_marker_ms:s.moveEnd,
  path_xy:s.path??(key==='burst'?{derive_from:'draw',destination:'[333+i*58,389+abs(i-2)*8]',i:'0–4',stagger_ms:78}:{derive_from:['play','exhaust'],at_ms:[0,410]}),
  scale:s.scale??null,rotation_radians:s.rot??null,effect_candidates_per_visual:s.count??null,
  mock_pool_peak:report[key].byProfile,
  logic_commit:key==='cancel'?'无领域状态变更，仍留原手牌槽':'t=0 之前或同拍由现有领域完成；原型不执行任何领域命令',
  completion:'实体进入目标显示位或牌面退尽；装饰到各自截止时间归还共享预算；领域不等待'
 }]));
 fs.writeFileSync(require('path').join(__dirname,'转场参数.json'),JSON.stringify({schema:1,
  provenance:'STH 原型设计，非原版实测。坐标基于 900×480。',
  timeline_sample_stride_ms:1,pool:'28共享模拟；Dot C最大12，非生产测量',
  check_count:calls,scenes},null,2)+'\n');
}
