// Each compact profile carries both the picture ID and the material role.
// Artwork stays in its existing sibling between the back and the front rails.
import {nativeShape} from './v25-battle-scene.mjs';

const rect = (x,y,w,h,material,image=100001,rotation=0) => ({
  position:[x-75,105-y],size:[w,h],pivot:[.5,.5],scale:[1,1],rotation,image,material,
});
function line([x,y],[u,v],width,material) {
  return rect((x+u)/2,(y+v)/2,Math.hypot(u-x,v-y),width,material,100001,-Math.atan2(v-y,u-x)*180/Math.PI);
}
function polygon(points,material) {
  return nativeShape({type:'polygon',name:'miter',points:points.map(([x,y])=>[565+x,233+y]),
    colour:'#FFFFFF',opacity:1},{},{edgeBleed:.1,earSelection:'balanced'}).map(
      ({position,size,pivot,scale,rotation,image})=>({position,size,pivot,scale,rotation,image,material,half:true}));
}
function rounded(x,y,w,h,r,material,bottomOnly) {
  const result=[rect(x+w/2,y+h/2,w-2*r,h,material),rect(x+w/2,y+h/2-(bottomOnly?r/2:0),w,h-(bottomOnly?r:2*r),material)];
  for(const cx of [x+r,x+w-r])for(const cy of bottomOnly?[y+h-r]:[y+r,y+h-r]){
    result.push(rect(cx,cy,2*r,2*r,material,100002));
  }
  return result;
}
export function compactFrameProfiles(tier) {
  const secondary=tier==='B';
  const pts=[[13,28.5],[13,97],[75,116],[138,97],[138,28.5]];
  const attack=pts.slice(1).map((pt,i)=>line(pts[i],pt,5,'frame'));
  if(secondary) {
    for(const tri of [[[10.5,97],[14,94.8],[14.5,99.9]],[[73.5,118.4],[75,113.4],[76.5,118.4]],[[136.5,99.9],[136,94.8],[140.5,97]]])
      attack.push(...polygon(tri,'frame'));
    attack.push(line([16,95],[74,112.8],.8,'frameShadow'),line([76,112.8],[135,95],.8,'frameShadow'));
  } else {
    attack.push(rect(13,97.1,5,4.8,'frame',100003,-158),rect(75,116,3.4,4.8,'frame',100003,0),
      rect(138,97.1,5,4.8,'frame',100003,158));
  }
  const wellProfiles={
    attack:[rect(75.5,62,120,67,'portrait'),rect(75.75,104.5,120,19,'portrait',100003,180)],
    skill:[...rounded(10.5,26.5,130,90,10,'frame',!secondary),...rounded(15.5,31.5,120,80,5,'portrait',!secondary)],
    power:[rect(75.75,58.25,133.5,114.5,'frame',100002),
      ...(secondary?[rect(75.75,58.25,125.4,106.4,'frameShadow',100002)]:[]),
      rect(75.75,58.25,123.5,104.5,'portrait',100002)],
  };
  return {wellProfiles,frameProfiles:{attack,skill:secondary?[line([21,112.2],[130,112.2],.9,'frameShadow')]:[],power:[]}};
}
export const peakProfiles=profiles=>Math.max(...Object.values(profiles).map(shapes=>shapes.length));
export function poolImage(name,shape,colour){
  if(!shape)return {name,kind:'image',position:[0,0],size:[1,1],image:100001,colour,visible:false};
  const {image,pivot,position,size,scale,rotation,half}=shape;
  return {name,kind:'image',image,pivot,position,size,scale,rotation,colour,
    ...(half?{fill:{shape:'horizontal',from:'right',amount:.5}}:{})};
}
export function compactBanner(rarity){
  const image=(name,s,colour)=>poolImage(name,s,colour);
  // An outward/downward triangle joins the ribbon at its sloped base. Both
  // tails mirror around the card centre, including the inward fold.
  function tail(side,baseY,width,height,angle,x){
    return rect(75+side*x,baseY,width,height,'fold',100003,-side*angle);
  }
  function lowerSlope(side){
    const shape=rect(75+side*50,28.5,43,5.5,'front',100003);
    return {...shape,pivot:[.5,0],scale:[side,-1],half:true};
  }
  // The folds point down and away from the face. The lower sloping facets
  // of the front meet the folded material on both sides.
  return {name:'banner',kind:'container',position:[0,0],size:[150,210],children:[
    ...[-1,1].flatMap(side=>[
      image(side<0?'leftFold':'rightFold',tail(side,32,19,11,166,69),rarity.bannerFold),
      image(side<0?'leftTip':'rightTip',tail(side,36.3,14.5,19,146,74.3),rarity.bannerFold),
    ]),
    {name:'front',kind:'container',size:[150,210],children:[
      image('upper',rect(75,20.5,141,17,'front'),rarity.banner),
      image('lower',rect(75,30.5,100,7,'front'),rarity.banner),
      image('slopeLeft',lowerSlope(-1),rarity.banner),
      image('slopeRight',lowerSlope(1),rarity.banner),
    ]},
  ]};
}
