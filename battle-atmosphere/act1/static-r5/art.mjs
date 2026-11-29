/** Static Basalt Seal architecture. Coordinates are 1280×720, top-left. */
const R=(name,x,y,w,h,colour)=>({name,type:'rect',box:[x,y,w,h],colour,opacity:1});
const T=(name,x,y,w,h,colour,dir=1,up=1)=>({name,type:'half',foot:[x,y],size:[w,h],colour,dir,up});
export const far=[
 // Three unequal depth massings, and a narrow off-axis cool opening at the right.
 R('RemoteDeepLedge',415,393,464,38,'#42374B'),
 T('BreakOfRemoteRightPlane',824,319,192,206,'#514458',-1),
 T('LeftFarLowerIncline',518,405,174,125,'#473B50',-1),
 R('PaleOffAxisStoneBehindOpening',664,157,121,233,'#54465D'),
 T('CoolBrokenRoofAtBack',670,163,115,39,'#534859'),
 R('CoolBackGap',699,158,60,202,'#3A3247'),
 T('TornUpperEdgeToGap',747,164,45,49,'#3A3247',-1),
 R('CoolRecedingReveal',753,199,21,150,'#605069'),
 T('FarDebrisOverlap',755,361,73,66,'#50425A',-1),
 T('DistantLeftRockHang',449,282,191,158,'#4B3C50'),
 R('LeftAttachedWallFoot',456,213,111,205,'#4D3E50'),
 T('BrokenShoulderStoneToLeft',569,223,106,72,'#584555',-1),
 R('RoughInterruptedJambUpper',553,203,32,70,'#5B4959'),
 T('LeftInterruptedJambFracture',553,278,58,47,'#625060'),
 R('MidStoneBrokenJambLower',543,313,37,97,'#554756'),
 T('JaggedCornerOnBrokenJamb',545,315,57,39,'#4A3D51'),
 T('NearerRubbleShoulderLeft',541,420,72,71,'#544255',-1),
 T('NearerRubbleShoulderRight',699,420,95,95,'#524155'),
 R('ObeliskDeepLowPlinth',544,399,208,18,'#4C3E53'),
 R('RightRockLowJoint',728,359,43,7,'#42384c'),
];
export const sideWalls=[
 // West: an uneven entry pier and fractured block shelves, away from hero.
 R('WestCroppedBoulderFoot',-400,300,525,112,'#48363A'),
 T('WestCroppedBoulderCrown',-121,311,357,89,'#67483F'),
 T('WestCroppedBoulderOcclusion',-32,409,212,120,'#5E433D'),
 T('WestCroppedBoulderFaceNotch',209,397,98,97,'#5B403A',-1),
 T('WestNearSideCroppedFacet',-115,298,220,54,'#705044'),
 T('WestStoneInteriorBreak',215,312,110,47,'#49363A',-1,-1),
 T('WestStoneLowerFracture',102,409,87,52,'#513836'),
 T('WestBoulderFootShade',-10,420,181,31,'#413035'),
 R('WestLowerStoneAttachedSeat',-55,401,145,19,'#513836'),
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
 [/^(?:StoneBlockBevel\d+|CarvedRock(?:Face\dTri\d+|Vein\d\d))$/,wallDetails],
];
export function toNative(shape,nativeShape,theme){
 if(shape.type!=='half')return nativeShape(shape,theme)[0];
 const [x,y]=shape.foot, [w,h]=shape.size;
 const tint=nativeShape(R(shape.name,x,y,1,1,shape.colour),theme)[0].colour;
 return {name:shape.name,kind:'image',position:[x-640,338-y],size:[w*2,h],image:100003,colour:tint,opacity:1,pivot:[.5,0],
  rotation:shape.dir===1?0:180,scale:[1,shape.dir*shape.up],fill:{shape:'horizontal',from:'right',amount:.5}};
}
