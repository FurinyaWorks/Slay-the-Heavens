/** Static Basalt Seal architecture. Coordinates are 1280×720, top-left. */
const R=(name,x,y,w,h,colour)=>({name,type:'rect',box:[x,y,w,h],colour,opacity:1});
const T=(name,x,y,w,h,colour,dir=1,up=1)=>({name,type:'half',foot:[x,y],size:[w,h],colour,dir,up});
export const far=[
 // One chamber continues through a visibly darker, broken inner gate.
 R('LowRubblePlinth',404,398,480,33,'#4F4050'),
 T('FarSlopeWest',563,414,169,53,'#493B49',-1),
 T('FarSlopeEast',693,414,180,48,'#4E4050'),
 R('BackPortalBody',493,201,285,220,'#4F4054'),
 R('LeftBackJamb',501,187,59,236,'#4A3C4F'),
 R('RightBackJamb',733,209,51,211,'#4F4052'),
 R('BackPortalCap',520,169,216,45,'#54465A'),
 T('CapShoulderWest',576,202,78,45,'#594657',-1),
 T('CapShoulderEast',682,202,94,34,'#594959'),
 R('RoofBreak',607,151,53,23,'#554454'),
 R('ArchDarkVoid',563,227,153,173,'#302838'),
 T('ArchHalfWest',641,230,78,52,'#302838',-1),
 T('ArchHalfEast',641,230,75,52,'#302838'),
 R('InnerWestFace',569,231,15,169,'#3A3041'),
 R('InnerEastFace',699,223,16,177,'#3C3142'),
 R('BreakLeftStone',535,303,29,16,'#5B4A59'),
 R('BreakRightStone',716,249,69,10,'#5D4B5A'),
 R('RecessLowSill',543,400,194,10,'#544555'),
 R('FarStepShadow',516,416,251,5,'#43394A'),
 R('RightDeepJoint',749,303,29,6,'#41374B'),
];
export const sideWalls=[
 // West: an uneven entry pier and fractured block shelves, away from hero.
 R('WestOuterFoundation',-400,143,571,258,'#483337'),
 T('WestRakingShoulder',102,263,112,114,'#51383B'),
 R('WestPierCore',110,221,96,190,'#4E373A'),
 T('WestPierBrokenCap',166,223,66,59,'#563D3D',-1),
 R('WestUpperBlock',126,176,31,97,'#5E4340'),
 R('WestMiddleFace',151,265,99,55,'#65483F'),
 T('WestMiddleChamfer',151,265,71,39,'#58413E',1,-1),
 R('WestBlockShadow',147,309,102,10,'#433036'),
 R('WestStoneLip',89,363,168,20,'#58403C'),
 R('WestDeepSeam',100,390,142,8,'#3F2D32'),
 T('WestOuterCap',17,160,138,67,'#63433C',-1),
 R('WestUpperCourse',-400,126,433,19,'#563A3A'),
 // East: a narrower broken side with a deep cut and different strata.
 R('EastStoneInterior',1105,121,575,278,'#473237'),
 T('EastTopChip',1184,195,119,76,'#5B3D39'),
 R('EastNarrowPier',1105,186,70,226,'#583E3B'),
 T('EastBrokenPierTop',1132,184,46,50,'#5C403D',-1),
 R('EastHighJoint',1104,223,68,12,'#3D2B31'),
 R('EastUpperLedge',1184,213,104,44,'#553B39'),
 R('EastMidOuterStone',1164,278,516,24,'#593C38'),
 R('EastMidDarkSeam',1165,301,515,9,'#3D2A2F'),
 T('EastLowerWedge',1225,412,150,76,'#593D36',-1),
 R('EastFootTrim',1054,407,626,13,'#523936'),
 R('EastFootCorner',1087,384,38,26,'#66473D'),
];
export const wallDetails=[
 // West jamb joins the old lower buttress; its lit seat is a physical socket.
 R('JambShadow',412,194,32,139,'#483337'),
 R('JambUpperStone',390,176,45,28,'#6A4B40'),
 R('JambUpperLedge',386,202,54,7,'#53393B'),
 T('JambShoulderBevel',394,238,24,33,'#79543F'),
 R('JambNearStone',397,230,32,103,'#684A3E'),
 R('WarmSocketFace',398,235,31,34,'#805542'),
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
 R('WestStoneBandFoot',146,347,80,7,'#463031'),
 T('WestNearStoneCorner',106,370,37,41,'#6A4A3E',1,-1),
 R('AwaySpillLowLedge',1200,401,158,8,'#65433A'),
 R('AwaySpillSeam',1179,410,151,6,'#452F32'),
];
export const cohort=[
 [/^(FarSteppedRidge|FarBrokenRidge)Tri\d+$/,far],
 [/^(?:(?:West|East)StoneFaceTri\d+|Fissure[0145]\d+)$/,sideWalls],
 [/^(?:StoneBlockBevel\d+|CarvedRock(?:Face\dTri\d+|Vein\d\d))$/,wallDetails],
];
export function toNative(shape,nativeShape,theme){
 if(shape.type!=='half')return nativeShape(shape,theme)[0];
 const [x,y]=shape.foot, [w,h]=shape.size;
 const tint=nativeShape(R(shape.name,x,y,1,1,shape.colour),theme)[0].colour;
 return {name:shape.name,kind:'image',position:[x-640,338-y],size:[w*2,h],image:100003,colour:tint,opacity:1,pivot:[.5,0],
  rotation:shape.dir===1?0:180,scale:[1,shape.dir*shape.up],fill:{shape:'horizontal',from:'right',amount:.5}};
}
