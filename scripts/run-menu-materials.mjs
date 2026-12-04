import {choiceActionStates} from './character-ui-layout.mjs';

const buttons=['resume','mainMenu','quit'];
const options=['A','B','C'];
const roles=['roundedButton','highlight'];
const replaced=['border','plate'];
const prefix='AbyssRunMenu';
const statePaint=(button,state)=>`${prefix}Action_${button}_${state}`;
const qualityPaint=role=>`${prefix}Quality_${role}`;
const actionPath=(button,state)=>['runMenu',button,'hit',state,'roundedButton'];
const qualityPath=(option,role)=>['runMenu','qualityPreference',option,'art',role];
const child=(node,name)=>node.children.find(part=>part.name===name);
export const isRunMenuMaterial=name=>name.startsWith(prefix+'Action_')||name.startsWith(prefix+'Quality_');

export function prepareRunMenuMaterials(stage,templates){
 const seen=new Map();
 function split(path,name){
  const artwork=path.reduce(child,stage);
  if(artwork.kind!=='container'||!artwork.children?.length)throw Error('Missing Settings artwork '+path.join('/'));
  const template={...artwork,name};
  // The original settings view still controls the highlight host's visibility.
  delete template.visible;
  if(!seen.has(name))seen.set(name,template);
  if(JSON.stringify(template)!==JSON.stringify(seen.get(name)))throw Error('Nonuniform Settings artwork '+name);
  artwork.children=[];
 }
 for(const button of buttons)for(const state of choiceActionStates){
  const path=actionPath(button,state),face=path.slice(0,-1).reduce(child,stage);
  for(const name of replaced){
   const image=child(face,name);
   if(image?.kind!=='image'||image.visible!==false||image.children?.length)
    throw Error('Settings fallback can still paint '+button+'/'+state+'/'+name);
  }
  face.children=face.children.filter(({name})=>!replaced.includes(name));
  split(path,statePaint(button,state));
 }
 for(const option of options)for(const role of roles)split(qualityPath(option,role),qualityPaint(role));
 templates.push(...seen.values());
}

export function bindRunMenuMaterials(part){
 return [...buttons.map(role=>({role,groups:choiceActionStates.map(state=>({
  path:actionPath(role,state),parts:[part(statePaint(role,state))],
 }))})),{role:'quality',groups:options.flatMap(option=>roles.map(role=>({
  path:qualityPath(option,role),parts:[part(qualityPaint(role))],
  ...(role==='highlight'?{paintVisibility:false}:{}),
 })))}];
}
