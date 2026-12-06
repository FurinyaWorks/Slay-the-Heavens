// The six votives belong to the sanctuary. Their silhouettes stay on the back
// wall so the moving orbs and telegraphs in front of the boss keep priority.
export function sixFireSanctuary() {
  const shapes = [];
  const rect = (name, x, y, w, h, colour) => shapes.push({ name, type: 'rect', box: [x, y, w, h], colour, opacity: 1 });
  const poly = (name, points, colour) => shapes.push({ name, type: 'polygon', points, colour, opacity: 1 });
  const line = (name, points, colour, width = 2, opacity = 1) => shapes.push({ name, type: 'line', points, colour, width, opacity });
  const glow = (name, box, colour, opacity) => shapes.push({ name, type: 'ellipse', box, colour, opacity });
  rect('Chamber', -400, -32, 2080, 790, '#131B24');
  rect('Apse', 328, -16, 624, 443, '#263944');
  glow('VaultMist', [339, -110, 616, 561], '#3A5A65', 0.34);
  for (const side of [-1, 1]) {
    const pts = coords => coords.map(([x,y]) => [640 + side*x,y]);
    const face = (name, p, c) => poly(name + side, pts(p), c);
    const rib = (name, p, c, w) => line(name + side, pts(p), c, w);
    // Telescoping pointed vaults and their load-bearing piers.
    for (const [i, span, apex, spring, bottom] of [[0, 114, 102, 207, 396], [1, 210, 47, 176, 415]]) {
      const p = [[0,apex],[span*.57,apex+36],[span,spring],[span,bottom]];
      rib('ArchShade'+i, p, '#172830', 23+i*5);
      rib('StoneRib'+i, p, i===0?'#3B4C52':'#43535A', 10+i*3);
      rib('Arris'+i, p.map(([x,y])=>[x-4,y+3]), '#637075', 2);
    }
    face('Aisle', [[325,-22],[693,-22],[722,459],[361,439],[325,124]], '#202C36');
    for (const [i,x] of [[0,425],[1,560]]) {
      face('Recess'+i, [[x-29,150-i*27],[x,113-i*27],[x+26,151-i*27],[x+38,429],[x-23,424]], '#141E29');
      rib('Archivolt'+i, [[x-29,151-i*27],[x,114-i*27],[x+26,151-i*27]], '#465257', 5);
    }
    face('CornerPier', [[554,-20],[648,-20],[623,456],[566,439]], '#374048');
    face('CornerPierShade', [[624,-20],[658,-20],[652,475],[609,450]], '#212A31');
    face('Plinth', [[548,418],[616,424],[669,462],[645,475],[546,444]], '#47494B');
  }
  // A sealed bronze door below a stone oculus. Faceted copper tracks catch
  // only the light of the hanging fire; the dark central nave remains open.
  poly('Door', [[610,392],[610,282],[640,259],[670,282],[670,392]], '#1A2830');
  line('DoorLintel', [[607,282],[640,257],[673,282]], '#635A4C', 4);
  line('SealedJoint', [[640,269],[640,394]], '#40464A', 2);
  const ring = (radius, colour, width) => {
    const pts = Array.from({length:13},(_,i)=>[640+Math.sin(i*Math.PI/6)*radius,196-Math.cos(i*Math.PI/6)*radius]);
    line('Oculus'+radius, pts, colour, width);
  };
  glow('OculusInterior',[574,130,132,132],'#071719',.7);
  ring(64,'#72736D',6);
  for (let i=0;i<6;i++) {
    const a=i*Math.PI/3;
    line('WheelSpoke'+i,[[640+Math.sin(a)*20,196-Math.cos(a)*20],[640+Math.sin(a)*50,196-Math.cos(a)*50]],'#56605C',4);
  }
  // Alternating heights continue the perspective across the nave.
  for (const [i,x,y,s] of [[0,145,224,1],[1,319,180,.81],[2,467,218,.65],[3,813,218,.65],[4,961,180,.81],[5,1135,224,1]]) {
    const at = coords => coords.map(([dx,dy])=>[x+dx*s,y+dy*s]);
    line('Hanger'+i,[[x,-10],[x,y-98*s]],'#55564E',2);
    line('Bridle'+i,at([[-19,0],[0,-98],[19,0]]),'#706957',2);
    glow('CenserHalo'+i,[x-37*s,y-72*s,74*s,82*s],'#58B598',.34);
    poly('FireMantle'+i,at([[-10,0],[2,-42],[10,0]]),'#588F83');
    poly('FireWick'+i,at([[-5,-2],[3,-26],[4,-2]]),'#B9CC9F');
    poly('CopperBowl'+i,at([[-23,-1],[23,-1],[0,15]]),'#726859');
    line('BowlRim'+i,at([[-22,-2],[21,-2]]),'#B19B75',3*s);
  }
  // A bevelled octagonal dais fills the playable floor. Keep the leading rim
  // below both characters' feet, with the nearest corners tapering into shade.
  rect('AisleFloor',-400,397,2080,370,'#262E34');
  poly('NearFace',[[-170,525],[94,460],[1186,460],[1447,525],[1240,574],[38,574]],'#242931');
  poly('PlatformTop',[[-170,520],[114,414],[347,391],[932,391],[1176,414],[1447,520],[1209,551],[51,551]],'#44494C');
  poly('FloorInner',[[88,513],[247,436],[430,411],[850,411],[1033,436],[1192,513],[1023,531],[259,531]],'#505255');
  line('DaisInlay',[[0,534],[224,425],[417,401],[861,401],[1056,425],[1280,534]],'#8A7962',3);
  line('Lip',[[-156,521],[54,550],[1207,550],[1441,521]],'#8A8477',3);
  for(const [i,x] of [-10,259,484,794,1019,1290].entries()) line('RadialJoint'+i,[[640+(x-640)*.35,413],[x,535]],'#353F43',2);
  for(const [i,y] of [442,471,509].entries()) line('PavingCourse'+i,[[198-i*57,y],[375,y-5],[905,y-5],[1082+i*57,y]],'#3E4649',2);
  line('LowerStair', [[-180,560],[44,587],[1236,587],[1454,560]], '#525254',5);
  rect('Apron',-400,598,2080,158,'#242C32');
  return shapes;
}
