const states=['normal','hover','pressed','disabled'];
const glowStates=states.slice(1);
const menus={title:['start','titleQuit'],resume:['continueRun']};
const outcomes=['start','settle'];
const glowName=state=>'AbyssMenuActionGlow_'+state;
const outcomeName=(button,state)=>`AbyssMenuActionOutcome_${button}_${state}`;
const glowPath=(button,state)=>['menuPanel',button,'v25MenuFace',state];
const outcomePath=(button,state)=>['menuPanel',button,'v25Face',state];
const parts=node=>node?.children??node?.controls??[];
const child=(node,name)=>parts(node).find(item=>item.name===name);
const liveMenuChildren=['seal'];
export const isMenuActionMaterial=name=>name.startsWith('AbyssMenuAction');

function passive(node){
 if(!['image','container'].includes(node.kind)||node.raycastTarget===true)throw Error('Menu art must be passive: '+node.name);
 parts(node).forEach(passive);
}

export function prepareMenuActionMaterials(stage,templates){
 const sharedGlow=new Map();
 for(const button of Object.values(menus).flat())for(const state of glowStates){
  const mount=glowPath(button,state).reduce(child,stage),name=glowName(state);
  if(parts(mount).length!==24)throw Error('Unexpected menu glow count '+button+'/'+state);
  const material={name,kind:'container',size:[208,48],children:mount.children};
  passive(material);
  if(!sharedGlow.has(name))sharedGlow.set(name,material);
  if(JSON.stringify(sharedGlow.get(name))!==JSON.stringify(material))throw Error('Nonuniform title glow '+name);
  mount.children=[];
 }
 templates.push(...sharedGlow.values());
 for(const button of outcomes)for(const state of states){
  const mount=outcomePath(button,state).reduce(child,stage),name=outcomeName(button,state);
  const [paint,...extra]=parts(mount);
  if(paint?.name!=='roundedButton'||extra.length)throw Error('Unexpected result action '+button+'/'+state);
  passive(paint);
  templates.push({...paint,name});
  mount.children=[];
 }
 const vista=child(child(stage,'menuPanel'),'vista');
 if(vista?.visible!==false)throw Error('Dormant title landscape unexpectedly visible');
 vista.children=vista.children.filter(({name})=>liveMenuChildren.includes(name));
}

export function bindMenuActionMaterials(part){
 const group=(path,name)=>({path,paintVisibility:false,waitForChildren:true,parts:[part(name)]});
 return [...Object.entries(menus).map(([role,buttons])=>({role,groups:buttons.flatMap(button=>
  glowStates.map(state=>group(glowPath(button,state),glowName(state))))})),{
  role:'outcome',groups:outcomes.flatMap(button=>states.map(state=>group(outcomePath(button,state),outcomeName(button,state)))),
 }];
}
