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
 R('HallUpperCrown',513,162,113,22,'#395356'),
 R('HallHighDrum',551,122,36,18,'#375153'),
 T('HallFinialWest',569,177,57,45,'#344B4F',-1),
 T('HallFinialEast',569,177,65,45,'#415A59'),
 R('HallUpperEave',507,176,131,5,'#58695E'),
 R('HallMainEave',491,223,157,8,'#516760'),
 R('HallMiddleFrieze',519,254,101,4,'#506962'),
 // Window rhythm attaches to one crown; desaturated warm, not isolated sparks.
 R('HallCrownWindow1',514,194,8,18,'#B18E60'),
 R('HallCrownWindow2',528,190,11,23,'#C19964'),
 R('HallCrownWindow3',588,190,11,23,'#B8915E'),
 R('HallCrownWindow4',606,195,7,17,'#A98559'),
 R('HallTallWindow1',537,273,7,17,'#8A7757'),
 R('HallTallWindow2',565,265,11,25,'#A2865D'),
 R('HallTallWindow3',592,272,7,18,'#917A55'),
 R('HallLowerStair',531,372,78,4,'#415D5F'),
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
 R('WestOuterMass',-400,213,433,204,'#293537'),
 R('WestOuterInnerFace',-400,315,465,102,'#334245'),
 T('WestOuterCap',33,315,32,62,'#3C4A46'),
 R('WestOuterTrim',-400,399,469,9,'#41504B'),
 R('EastOuterMass',1243,203,437,214,'#293537'),
 R('EastOuterInnerFace',1218,309,462,108,'#334245'),
 T('EastOuterCap',1243,309,25,53,'#3C4A46',-1),
 R('EastOuterTrim',1212,399,468,9,'#3F4E4B'),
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
