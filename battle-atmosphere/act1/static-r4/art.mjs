/** Static Basalt Seal architecture. Coordinates are 1280×720, top-left. */
const R=(name,x,y,w,h,colour)=>({name,type:'rect',box:[x,y,w,h],colour,opacity:1});
const T=(name,x,y,w,h,colour,dir=1,up=1)=>({name,type:'half',foot:[x,y],size:[w,h],colour,dir,up});
export const far=[
 // One chamber continues through a visibly darker, broken inner gate.
 R('LowRubblePlinth',404,398,480,33,'#4F4050'),
 T('FarSlopeWest',448,290,204,174,'#46394A'),
 T('FarSlopeEast',837,263,221,152,'#473B4D',-1),
 R('BackPortalBody',493,201,285,220,'#4F4054'),
 R('LeftBackJamb',495,182,67,241,'#4C3E51'),
 R('RightBackJamb',730,218,49,202,'#4B3E50'),
 T('BackPortalCap',665,217,158,66,'#56465B',-1),
 T('CapShoulderWest',583,222,112,51,'#554454',-1),
 T('CapShoulderEast',653,219,99,37,'#604B5C'),
 R('RoofBreak',552,160,60,24,'#58475B'),
 R('ArchDarkVoid',564,226,152,174,'#302838'),
 T('ArchHalfWest',622,229,58,71,'#302838',-1),
 T('ArchHalfEast',650,230,66,51,'#302838'),
 R('InnerWestFace',621,199,32,30,'#302838'),
 R('InnerEastFace',699,223,16,177,'#3C3142'),
 R('BreakLeftStone',535,303,29,16,'#5B4A59'),
 R('BreakRightStone',716,249,69,10,'#5D4B5A'),
 R('RecessLowSill',543,400,194,10,'#544555'),
 R('FarStepShadow',516,416,251,5,'#43394A'),
 R('RightDeepJoint',749,296,15,67,'#44384C'),
];
export const sideWalls=[
 // West: an uneven entry pier and fractured block shelves, away from hero.
 T('WestOuterFoundation',-162,411,371,267,'#483337'),
 T('WestRakingShoulder',102,263,112,114,'#51383B'),
 R('WestPierCore',110,221,96,190,'#4E373A'),
 T('WestPierBrokenCap',166,223,66,59,'#563D3D',-1),
 R('WestUpperBlock',126,176,31,97,'#5E4340'),
 R('WestMiddleFace',151,265,99,55,'#65483F'),
 T('WestMiddleChamfer',151,265,71,39,'#58413E',1,-1),
 R('WestBlockShadow',147,309,102,10,'#433036'),
 T('WestStoneLip',127,385,137,48,'#58403C'),
 R('WestDeepSeam',100,390,142,8,'#3F2D32'),
 T('WestOuterCap',17,160,138,67,'#63433C',-1),
 T('WestUpperCourse',-178,208,222,73,'#563A3A'),
 // East: a narrower broken side with a deep cut and different strata.
 T('EastStoneInterior',1444,407,355,275,'#473237',-1),
 T('EastTopChip',1184,195,119,76,'#5B3D39'),
 R('EastNarrowPier',1108,194,48,178,'#583E3B'),
 T('EastBrokenPierTop',1132,184,46,50,'#5C403D',-1),
 R('EastHighJoint',1104,223,68,12,'#3D2B31'),
 T('EastUpperLedge',1278,257,96,63,'#553B39',-1),
 T('EastMidOuterStone',1312,310,147,54,'#593C38',-1),
 R('EastMidDarkSeam',1164,307,132,8,'#3D2A2F'),
 T('EastLowerWedge',1225,412,150,76,'#593D36',-1),
 R('EastFootTrim',1054,407,193,13,'#523936'),
 T('EastFootCorner',1090,410,46,48,'#66473D'),
];
export const wallDetails=[
 // West jamb joins the old lower buttress; its lit seat is a physical socket.
 R('JambShadow',412,194,32,139,'#483337'),
 R('JambUpperStone',390,176,45,28,'#6A4B40'),
 R('JambUpperLedge',386,202,54,7,'#53393B'),
 T('JambShoulderBevel',394,238,24,33,'#79543F'),
 R('JambNearStone',397,230,32,103,'#684A3E'),
 R('WarmSocketFace',398,235,31,34,'#896048'),
 T('WarmSocketFalloff',399,283,32,32,'#73503F'),
 R('JambLowerJoint',391,295,48,6,'#4B3434'),
 R('JambLowerFoot',387,327,51,10,'#624438'),
 R('FixedSconceHanger',409,236,7,10,'#423034'),
 R('FixedSconceCup',407,250,13,6,'#523638'),
 T('AmberLampCut',413,250,5,17,'#B98650',-1),
 T('AmberLampCore',413,250,5,13,'#C7965E'),
 // Exterior dark ribs/gaps far from HUD and actors; keep the right side quieter.
 R('EastRecessBehindRib',1125,115,33,246,'#402D31'),
 R('EastRecessRib',1122,139,14,233,'#5D403B'),
 T('EastRibBrokenShoulder',1136,152,29,31,'#61403A'),
 R('EastRibSeat',1114,332,48,13,'#634339'),
 R('EastHairline',1127,233,13,32,'#7A5140'),
 R('EastUpperSlotUnderhang',1166,175,48,5,'#412B2F'),
 R('WestStoneBandTop',142,205,61,5,'#4A3234'),
 T('WestStoneBandFoot',114,363,109,36,'#463031'),
 T('WestNearStoneCorner',106,370,37,41,'#6A4A3E',1,-1),
 T('AwaySpillLowLedge',1350,417,153,45,'#65433A',-1),
 R('AwaySpillSeam',1179,412,188,6,'#452F32'),
];
export const eaves=[
 R('WestBrokenThickBeam',375,324,153,18,'#674A3E'),
 T('WestBeamFracture',477,346,68,22,'#533A35'),
 T('EastRakedLintel',895,348,123,28,'#624438',-1),
 R('EastStoneEaveShadow',817,346,102,9,'#44312E'),
];
export const floorFlanks=[
 T('WestLowStoneBite',-184,526,371,87,'#4E3F38'),
 T('WestLowStoneFacet',-102,523,219,43,'#5A4840'),
 T('EastLowStoneBite',1472,522,306,84,'#4F4039',-1),
 T('EastLowStoneFacet',1367,516,184,35,'#58473F',-1),
];
export const cohort=[
 [/^(FarSteppedRidge|FarBrokenRidge)Tri\d+$/,far],
 [/^(?:(?:West|East)StoneFaceTri\d+|Fissure[0145]\d+)$/,sideWalls],
 [/^(?:West|East)Masonry(?:Shade)?$/,eaves],
 [/^(?:West|East)Break[01]$/,floorFlanks],
 [/^(?:StoneBlockBevel\d+|CarvedRock(?:Face\dTri\d+|Vein\d\d))$/,wallDetails],
];
export function toNative(shape,nativeShape,theme){
 if(shape.type!=='half')return nativeShape(shape,theme)[0];
 const [x,y]=shape.foot, [w,h]=shape.size;
 const tint=nativeShape(R(shape.name,x,y,1,1,shape.colour),theme)[0].colour;
 return {name:shape.name,kind:'image',position:[x-640,338-y],size:[w*2,h],image:100003,colour:tint,opacity:1,pivot:[.5,0],
  rotation:shape.dir===1?0:180,scale:[1,shape.dir*shape.up],fill:{shape:'horizontal',from:'right',amount:.5}};
}
