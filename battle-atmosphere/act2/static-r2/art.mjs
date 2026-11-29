/** One static experiment: dimensional city silhouettes made from reused slots.
 * Coordinates are authored left/top 1280×720. No imported pixels or new nodes. */
const R=(name,x,y,w,h,colour)=>({name,type:'rect',box:[x,y,w,h],colour,opacity:1});
const T=(name,x,y,w,h,colour,dir=1)=>({name,type:'half',foot:[x,y],size:[w,h],colour,dir});
export const newDepth=[
 // Distant left compound: muted walls and a smaller roof/crown.
 R('SmallAnnexWest',151,309,44,112,'#344D52'),
 R('SmallAnnexEast',214,289,38,133,'#354C53'),
 R('SmallPavilion',168,258,57,164,'#33484F'),
 R('SmallPavilionCrown',163,254,67,10,'#3A5358'),
 T('SmallRoofWest',196,254,34,27,'#354E54',-1),
 T('SmallRoofEast',196,254,34,27,'#354E54'),
 R('SmallWindowWest',181,275,5,12,'#8E7451'),
 R('SmallWindowEast',203,275,5,12,'#806F56'),
 R('MidAlley',278,332,54,90,'#365053'),
 R('MidAlleyCornice',274,329,62,5,'#405A5C'),
 // Main hall: descending architectural mass from the roof to the lower route.
 R('HallWestWing',473,312,63,110,'#31494F'),
 R('HallEastWing',608,291,44,131,'#354E52'),
 R('TallHallBody',515,204,109,218,'#354C52'),
 R('TallHallLeftFace',516,207,19,214,'#30464B'),
 R('HallCornerStone',611,208,7,211,'#466064'),
 R('HallDeepLowerDoor',542,334,55,86,'#2A424A'),
 R('HallLowerDoorLintel',532,324,76,12,'#4A6261'),
 R('HallMainCrown',495,183,149,47,'#3E595E'),
 R('HallUpperCrown',502,162,118,22,'#395356'),
 R('HallHighDrum',535,128,30,17,'#375153'),
 T('HallFinialWest',551,177,61,45,'#344B4F',-1),
 T('HallFinialEast',551,177,72,45,'#415A59'),
 R('HallUpperEave',489,176,137,5,'#58695E'),
 R('HallMainEave',491,223,157,8,'#516760'),
 R('HallMiddleFrieze',516,252,64,4,'#506962'),
 // Window rhythm attaches to one crown; desaturated warm, not isolated sparks.
 R('HallCrownWindow1',509,194,8,18,'#B18E60'),
 R('HallCrownWindow2',524,190,11,23,'#C19964'),
 R('HallCrownWindow3',575,193,11,20,'#B8915E'),
 R('HallCrownWindow4',595,196,7,17,'#A98559'),
 R('HallTallWindow1',537,273,7,17,'#8A7757'),
 R('HallTallWindow2',565,265,11,25,'#A2865D'),
 R('HallTallWindow3',592,272,7,18,'#917A55'),
 R('HallLowerStair',533,374,48,4,'#415D5F'),
 R('HallLowerLanding',517,399,107,5,'#48605D'),
 // Right side stays visually quiet behind enemy marks; only low city mass.
 R('RightHallDistant',850,329,58,93,'#3A545A'),
 R('RightHallDistantEave',845,326,68,5,'#486062'),
 R('RightTinyWindow',876,342,4,8,'#8C7859'),
 R('RightHallSmall',1014,344,51,78,'#40565A'),
 R('RightHallSmallEave',1010,341,59,4,'#4A6163'),
 R('RightSmallLamp',1038,356,4,7,'#89775B'),
];
export const newNear=[
 // Frame the edges. Keep all existing primary column, rail and paving anchors.
 T('WestOuterMass',-152,416,221,105,'#293537'),
 T('WestOuterInnerFace',-76,416,138,58,'#334245'),
 T('WestOuterCap',-29,407,55,26,'#3C4A46'),
 T('WestOuterTrim',-70,418,157,12,'#41504B'),
 T('EastOuterMass',1431,417,237,115,'#293537',-1),
 T('EastOuterInnerFace',1369,417,153,60,'#334245',-1),
 T('EastOuterCap',1316,408,55,26,'#3C4A46',-1),
 T('EastOuterTrim',1365,418,170,12,'#3F4E4B',-1),
];
export const sourceTarget=(name)=>/^(FarCivicHall\d+|FarHallEave\d+[01]|FarLamp\d+)$/.test(name);
export const nearTarget=(name)=>/^RailMasonry[0167][01]$/.test(name);
export function toNative(shape,nativeShape,theme){
 if(shape.type!=='half')return nativeShape(shape,theme)[0];
 const [x,y]=shape.foot, [w,h]=shape.size;
 const tint=nativeShape(R(shape.name,x,y,1,1,shape.colour),theme)[0].colour;
 return {name:shape.name,kind:'image',position:[x-640,338-y],size:[w*2,h],image:100003,colour:tint,opacity:1,pivot:[.5,0],
  rotation:shape.dir===1?0:180,scale:[1,shape.dir],fill:{shape:'horizontal',from:'right',amount:.5}};
}
