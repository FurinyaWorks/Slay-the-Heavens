import { cardKeywordTip } from './card-keyword-tip-layout.mjs';
import { nativeControls, nativeTheme } from './native-ui-theme.mjs';
import { compactPopupSurface } from './compact-popup-surface.mjs';
import { cardFaceChildren } from './card-face.mjs';
import { merchantControl } from './cinematic-ui-layout.mjs';
import { shopRoom } from './shop-room-layout.mjs';
import { shopCloth } from './v25-node-layout.mjs';
import { augmentMatchEventPicker } from './match-event-layout.mjs';
import { fiveColumnCardGrid } from './deck-ui-layout.mjs';

// Approved PR19 node screens (shop, camp/forge, event, treasure) as one native
// tree. Every view is its own container so no control exceeds the MCP child limit.
export function nodeLayout(theme = nativeTheme) {
  const { text, plate, frame, hit } = nativeControls(theme);
  const layout = theme.layout.nativeNode, { color, font, space, icon, image } = theme;
  const lineHeight = theme.layout.nativeText.lineHeight;
  const iconId = entry => (typeof entry === 'object' ? entry.id : entry);
  const picture = (name, values, id, colour = color.text) => ({ name, kind: 'image', position: values.slice(0, 2),
    size: values.slice(2), image: iconId(id), colour });
  const readable = control => ({...control,text:{...control.text,align:'left',valign:'top',autoSize:false}});
  const hidden = control => ({ ...control, visible: false });
  const group = (name, children, visible = false) => ({ name, kind: 'container', size: [...theme.canvas.base], visible, children });

  // Keep all direct child paths: cursor events select faces and scale the whole
  // framed container, including its dynamic text/icons and existing hit area.
  function framed(name, values, label = null, { primary = false, fontSize = font.body, children = [] } = {}) {
    const size = values.slice(2), [w, h] = size, b = space.border, centre = [0, 0];
    const face = (state, colour) => plate(state, frame(centre, [w - b * 2, h - b * 2]), colour);
    return { name, kind: 'container', position: values.slice(0, 2), size: [...size], children: [
      plate('border', frame(centre, size), primary ? color.goldBright : color.gold),
      face('normal', primary ? color.geo : color.panelRaised), face('disabled', color.panelSunken),
      hidden(face('hover', primary ? color.goldBright : color.buttonHover)), hidden(face('pressed', color.buttonPressedFill)),
      face('selected', color.buttonPressedFill),
      ...children,
      ...(label === null ? [] : [text('label', frame(centre, size.map((value, i) => value - layout.buttonInset[i])), label, fontSize,
        primary ? color.textOnLight : color.goldBright)]),
      hit(size),
    ] };
  }
  const arrow = (name, values, id) => framed(name, values, null, { children: [
    picture('icon', [0, 0, layout.arrowIcon, layout.arrowIcon], id, color.gold)] });

  // Approved 148x208 card: rarity frame, name band, type-coloured art, type line, text, cost disc.
  function card(name, position, interactive = true) {
    return { name, kind: 'container', position, size: [...theme.layout.card.size],
      children: cardFaceChildren(theme, 'node', interactive) };
  }
  function price(name, x, y) {
    const [w, h] = layout.price.size, coin = layout.price.coin;
    return { name, kind: 'container', position: [x, y], size: [w, h], children: [
      picture('coin', [-w / 2 + coin / 2 + space.s, 0, coin, coin], icon.gold, color.text),
      text('value', frame([coin / 2, 0], [w - coin - space.s, h]), '', font.label, color.goldBright),
      hidden(text('sale',layout.price.sale,'特价',font.small,color.positive)),
    ] };
  }

  const bar = layout.topBar;
  const controls = [
    plate('backdrop', layout.backdrop, color.backdrop),
    shopRoom(theme),
    hidden(plate('shopShade', [0, 0, ...theme.canvas.base], '#000000')),
    // Below every shelf/footer; unlike a button this background is not focusable.
    {name:'shopDismiss',kind:'cursorArea',position:[0,0],size:[...theme.canvas.base],focusable:false},
    // TopPanel reuse: same dark band, copper hairline and title wings as the map header
    // (layout.map.presentation.header + color.mapHeader), so map → Neow/event keeps one chrome.
    { ...hidden(plate('topBar', bar.plate, color.panelSunken)) },
    ...(() => { const h = theme.layout.map.presentation.header, line = (name, v, c) => ({ ...picture(name, v, image.fadeLine, c) });
      return [{ ...plate('headerShade', h.shade, color.mapHeader.shade), opacity: h.shadeOpacity },
        line('headerDivider', h.divider, color.mapHeader.border),
        line('titleLineLeft', h.titleLineLeft, color.mapHeader.title), line('titleLineRight', h.titleLineRight, color.mapHeader.title)]; })(),
    text('title', bar.title, '', font.body, color.mapHeader.title),
    picture('hpIcon', bar.hpIcon, icon.hp, color.hp), text('hp', bar.hp, '', font.hud),
    picture('goldIcon', bar.goldIcon, icon.gold, color.text), text('gold', bar.gold, '', font.hud, color.goldBright),
    hidden(text('potions', bar.potions, '', font.label, color.textDim)), hidden(text('relics', bar.relics, '', font.label, color.textDim)),
    picture('deckIcon', bar.deckIcon, icon.deck, color.text), text('deck', bar.deck, '', font.hud),
    text('notice', layout.notice, '', font.body, color.text),
  ];

  const shop = layout.shop, relic = shop.relics;
  const removal = framed('removal', shop.removal, null, { children: [
    picture('icon', [0, 44, 24, 24], icon.remove, color.textDim),
    text('name', frame([0, 14], [shop.removal[2], lineHeight]), '移除一张牌', font.small, color.text),
    text('description', frame([0, -34], [shop.removal[2] - space.s, 64]), '', font.small, color.textDim),
  ] });
  const shopControls = [shopCloth(), hidden(arrow('previous', shop.previous, icon.back)), hidden(arrow('next', shop.next, icon.next)),
    hidden(text('page', shop.page, '', font.small, color.textDim)), removal, price('removalPrice', shop.removal[0], shop.removalPriceY)];
  shop.columns.forEach((x, i) => shopControls.push(card(`card${i + 1}`, [x, shop.cardRows[i]]), price(`price${i + 1}`, x, shop.priceRows[i])));
  relic.columns.forEach((x, i) => {
    const [w, h] = relic.size, left = -w / 2 + space.s + relic.disc / 2;
    const tile = framed(`relic${i + 1}`, [x, relic.y, w, h], null, { children: [
      { ...plate('disc', frame([left, 0], [relic.disc, relic.disc]), color.panelSunken), image: image.disc },
      picture('icon', [left, 0, relic.disc, relic.disc], icon.node.treasure, color.geo),
      text('name', frame([18, 0], [104, lineHeight]), '', font.small, color.text),
      hidden(text('description', frame([0, -h/6], [w-space.l, 60]), '', font.small, color.textDim)),
      hidden(plate('veil', frame([0, 0], [w, h]), color.backdropVeil)),
    ] });
    shopControls.push(tile, price(`relicPrice${i + 1}`, x, relic.priceY));
  });
  shop.potions.columns.forEach((x,i) => {
    const [w,h]=shop.potions.size;
    shopControls.push(framed(`potion${i+1}`, [x,shop.potions.y,w,h], null, { children: [
      picture('icon', [-50,0,32,32], icon.potion.fire_potion, color.text),
      text('name', frame([18,0],[104,lineHeight]), '', font.small, color.text),
      hidden(text('description', frame([0,-h/6],[w-space.l,60]), '', font.small, color.textDim)),
      hidden(plate('veil', frame([0,0],[w,h]), color.backdropVeil)),
    ] }), price(`potionPrice${i+1}`,x,shop.potions.priceY));
  });
  shopControls.push(hidden(arrow('relicPrevious', shop.relicPrevious, icon.back)), hidden(arrow('relicNext', shop.relicNext, icon.next)));
  shopControls.push(hidden({name:'detail',kind:'container',position:shop.detail.slice(0,2),size:shop.detail.slice(2),children:[
    ...compactPopupSurface(theme,shop.detail.slice(2),{face:'panel'}),
    text('name',frame([0,40],[shop.detail[2]-space.l,40]),'',font.body,color.goldBright),
    text('description',frame([0,-20],[shop.detail[2]-space.l,80]),'',font.body,color.text),
  ]}));

  const picker = layout.picker, previewY = picker.previewY;
  const pickerControls = [arrow('previous', picker.previous, icon.back), arrow('next', picker.next, icon.next),
    text('page', picker.page, '', font.small, color.textDim),
    ...picker.columns.map((x, i) => card(`card${i + 1}`, [x, picker.cardY])),
    // Camp/Match retire six stable semantic slots even when this profile only
    // displays three. Empty parents preserve lookup without serialized faces.
    ...Array.from({length:Math.max(0,6-picker.columns.length)},(_,i)=>({
      name:`card${picker.columns.length+i+1}`,kind:'container',position:[0,picker.cardY],
      size:[...theme.layout.card.size],visible:false,children:[],
    })),
    hidden(card('before', [picker.before, previewY], true)), hidden(card('after', [picker.after, previewY], true)),
    hidden(card('target', [picker.target, previewY], false)),
    hidden(picture('arrow', picker.arrow, icon.next, color.positive)),
    text('label', picker.label, '', font.label, color.textDim), text('hint', picker.hint, '', font.small, color.textDim),
    text('empty', picker.empty, '', font.body, color.textMuted)];
  const forge = layout.forge;
  pickerControls.unshift(
    hidden(plate('forgeShade', [0, -22, 1280, 676], '#000000E6')),
    hidden(fiveColumnCardGrid('forgeFit', forge.viewport, 'AbyssForgeCard', false)),
    hidden(fiveColumnCardGrid('forgeScroll', forge.viewport, 'AbyssForgeCard')),
    hidden(group('forgePrompt', [
      plate('plate', forge.prompt, '#000000B3'),
      text('label', forge.prompt, '选择一张卡牌升级', font.heading, color.text),
    ])),
  );
  pickerControls.push(hidden(group('forgeGrid',forge.rows.flatMap((y,row)=>forge.columns.map((x,col)=>
    card(`card${row*forge.columns.length+col+1}`,[x,y]))))));

  const camp = layout.camp;
  const campTile = (name, [x, y], id, tint) => {
    const tile = framed(name, [x, y, ...camp.tileSize], null, { children: [
      picture('icon', camp.icon, id, tint),
      text('name', camp.name, name === 'rest' ? '休息' : '锻造', font.title, color.goldBright),
      text('description', camp.description, '', font.label, color.textDim),
    ] });
    return tile;
  };
  const campControls = [picture('medallion', camp.medallion, icon.medallion.camp, color.text),
    campTile('rest', camp.tiles[0], icon.hp, color.hp), campTile('forge', camp.tiles[1], icon.upgrade, color.geo)];
  campControls.push(hidden(group('result',[
    plate('border',[0,-20,640,200],color.gold),plate('panel',[0,-20,636,196],color.panelSunken),
    text('name',[0,28,600,60],'休息完成',font.title,color.goldBright),
    text('description',[0,-52,600,80],'',font.heading,color.positive),
  ])));

  const event = layout.event, option = event.options;
  const eventControls = [
    ...(event.neow ? [{ name: 'neowFigure', kind: 'container', position: [0, 0], size: [1280, 720], visible: false, children: [
      // Self-built geo key visual (no official backdrop): night field, gold halo behind the NPC slot,
      // floating geo shards (diamond primitives) — same family as menu/select geo backgrounds.
      plate('scene', event.neow.figure, '#141A2BFF'),
      ...[[215, 120, 40, '#8A7444FF'], [555, 150, 34, '#8A7444FF'],
        [250, -60, 26, '#55688CFF'], [520, -40, 46, '#55688CFF'], [-430, 200, 60, '#2E3A55FF'], [-570, 30, 40, '#2E3A55FF'],
        [-150, 240, 30, '#2E3A55FF'], [80, 220, 24, '#4A3F28FF']]
        .map(([x, y, d, c], i) => ({ ...plate('shard' + i, [x, y, d, d * 1.4], c), image: image.diamond })),
      { ...plate('shade', event.neow.figure, '#000000C0'), image: image.vignette },
      // Reuse the existing geo placeholder, not the unrelated shop merchant.
      picture('npc', [event.neow.npc[0], event.neow.npc[1] + 210, 220, 220], icon.geo, color.geo),
    ] }] : []),
...(event.neow ? [hidden({ ...plate('bubble', event.neow.bubble, '#E9E1CCF2'), image: image.discSoft })] : []), plate('plateBorder', event.plate, color.goldDim),
    plate('plate', [...event.plate.slice(0, 2), event.plate[2] - space.border * 2, event.plate[3] - space.border * 2], color.panelRaised),
    { ...plate('glow', [event.art[0], event.art[1], event.art[2] * 2, event.art[3] * 2], color.goldDim), image: image.glow },
    picture('art', event.art, icon.geo, color.geo),
    text('caption', event.caption, '', font.label, color.textDim),
    text('name', event.name, '', font.title, color.goldBright), text('body', event.body, '', font.body, color.text),
    ...option.rows.map((y, i) => {
      const row = framed(`option${i + 1}`, [option.x, y, ...option.size], null, { children: [
        text('title', option.title, '', font.body, color.goldBright),
        text('description', option.description, '', font.small, color.textDim)] });
      return row;
    })];

  const previewCard = hidden(card('previewCard', [0, 0], false));
  const previewWidth = theme.layout.statusInfo.cardHoverWidth, previewHeight = 180;
  eventControls.push(previewCard, hidden({name:'previewRelic',kind:'container',position:[0,0],size:[previewWidth,previewHeight],children:[
    ...compactPopupSurface(theme,[previewWidth,previewHeight],{face:'panel',readOnly:true}),
    readable(text('name',[0,previewHeight/2-27,previewWidth-32,lineHeight],'',font.body,color.goldBright)),
    readable(text('description',[0,-21,previewWidth-32,124],'',20,color.text)),
  ]}));

  const chest = layout.treasure;
  const reward = framed('reward', chest.reward, null, { children: [
    { ...plate('disc', frame([-chest.reward[2] / 2 + space.l + chest.rewardDisc / 2, 0], [chest.rewardDisc, chest.rewardDisc]),
      color.panelSunken), image: image.disc },
    picture('icon', [-chest.reward[2] / 2 + space.l + chest.rewardDisc / 2, 0, chest.rewardDisc - space.l, chest.rewardDisc - space.l],
      icon.node.treasure, color.geo),
    text('name', frame([chest.rewardDisc / 2, chest.reward[3] / 4], [chest.reward[2] - chest.rewardDisc - space.xxl * 2, lineHeight]),
      '', font.body, color.text),
    text('description', frame([chest.rewardDisc / 2, -chest.reward[3] / 4],
      [chest.reward[2] - chest.rewardDisc - space.xxl * 2, lineHeight]), '', font.small, color.textDim),
  ] });
  const treasureControls = [
    { ...plate('glow', chest.glow, color.goldDim), image: image.glow },
    picture('closed', chest.chest, icon.medallion.treasure, color.text),
    hidden(picture('open', chest.chest, icon.medallion.chestOpen, color.text)),
    { name: 'chest', kind: 'container', position: chest.chest.slice(0, 2), size: chest.chest.slice(2), children: [hit(chest.chest.slice(2))] },
    text('hint', chest.hint, '点击打开宝箱', font.heading, color.textDim),
    hidden(reward), hidden(framed('take', chest.take, '拿取并离开', { primary: true, fontSize: font.heading })),
    hidden(arrow('previous', chest.previous, icon.back)), hidden(arrow('next', chest.next, icon.next)),
    hidden(text('page', chest.page, '', font.label, color.goldBright)),
    hidden(text('bossDescription', chest.bossDescription, '', font.small, color.text)),
  ];
  const list=layout.rewardList;
  list.rows.forEach((y,i)=>treasureControls.push(hidden(framed(`rewardItem${i+1}`,[list.x,y,...list.size],null,{children:[
    picture('icon',[-list.size[0]/2+40,0,48,48],icon.node.treasure,color.geo),
    readable(text('name',frame([28,30],[list.size[0]-100,40]),'',24,color.goldBright)),
    readable(text('description',frame([28,-22],[list.size[0]-100,64]),'',20,color.text)),
  ]}))));
  treasureControls.push(hidden({...picture('burst',[...chest.chest.slice(0,2),360,360],image.glow,color.goldBright)}));
  const rd=list.detail;
  treasureControls.push(hidden({name:'details',kind:'container',position:rd.slice(0,2),size:rd.slice(2),children:[
    ...compactPopupSurface(theme,rd.slice(2),{face:'panel'}),
    text('name',[0,rd[3]/2-36,rd[2]-40,44],'',font.heading,color.goldBright),
    readable(text('description',[0,rd[3]/2-116,rd[2]-40,104],'',22,color.text)),
    hidden(text('relatedName',[0,-30,rd[2]-40,40],'',font.body,color.goldBright)),
    hidden(readable(text('relatedDescription',[0,-126,rd[2]-40,144],'',20,color.text))),
  ]}));

  // The shelf and its dismiss surface paint below the shared HUD even while the shelf moves.
  controls.splice(controls.findIndex(control => control.name === 'shopDismiss') + 1, 0, group('shopView', shopControls));
  controls.push(group('campView', campControls), augmentMatchEventPicker(group('pickerView', pickerControls),theme),
    group('eventView', eventControls), group('treasureView', treasureControls), merchantControl(theme),
    cardKeywordTip(theme), framed('back', layout.back, '返回'), framed('confirm', layout.confirm, '确认', { primary: true, fontSize: font.heading }),
    hidden(group('roomEffect',[
      plate('shade',[0,0,...theme.canvas.base],color.backdropVeil),
      {...picture('glow',[0,30,320,320],image.glow,color.goldBright)},
      picture('icon',[0,40,120,120],icon.medallion.camp,color.text),
      text('title',[0,-70,800,60],'',font.title,color.goldBright),
      text('description',[0,-138,800,60],'',font.heading,color.text),
      ...Array.from({length:layout.roomMotion.sparkCount},(_,i)=>picture(`spark${i+1}`,[0,40,layout.roomMotion.sparkSize,layout.roomMotion.sparkSize],image.diamond,color.goldBright)),
    ])));
  return { name: 'AbyssNodes', script: 'abyss_ui', showCursor: true, blockKeys: true, blockCursor: true,
    controls: [{ name: 'nodePanel', kind: 'container', size: [...theme.canvas.base], children: controls }] };
}

function compactReadOnlyCardShells(cards) {
  // These faces only paint read-only reference cards. Keep the material and
  // art mounts, text and cost writers, plus independent backs and hits.
  const retired = new Set([
    'nativePlayableRim', 'shadow', 'plate', 'roundShadow', 'roundFrame', 'roundBody', 'nativeCardBody',
    'artWell', 'nativeBannerRight', 'nativeRibbon', 'roleRing', 'roleMark',
  ]);
  for (const card of cards) {
    card.children = card.children.filter(part => {
      if (!retired.has(part.name)) return true;
      if (part.visible !== false || !['container', 'image'].includes(part.kind))
        throw Error('Active read-only card geometry ' + card.name + '/' + part.name);
      return false;
    });
    // These owners only supply the card instance. They never dim the face
    // or sizes the blocked pill. Keep the root for the shared visibility write.
    const pill = card.children.find(part => part.name === 'blockedPill');
    if (pill?.visible !== false) throw Error('Active read-only card blocked pill ' + card.name);
    pill.children = [];
    // When a quality material fails to mount, the compact fallback text
    // still positions the three old art windows. Give the writer inert handles.
    const skin = card.children.find(part => part.name === 'skin');
    if (skin?.children?.length !== 0) throw Error('Unexpected authored read-only card skin ' + card.name);
    skin.children = ['attack', 'skill', 'power'].map(name => ({
      name, kind: 'container', size: [0, 0], visible: false, children: [],
    }));
  }
}

// Room faces keep the authored sibling order and all input controls, including
// items allocated and recycled by the native forge grid.
export function prepareNodeCardMaterials(layout, templates) {
  const children = node => node.controls ?? node.children ?? [];
  const child = (node, name) => children(node).find(control => control.name === name);
  const panel = child(child(layout, 'stage'), 'nodePanel');
  const parts = ['Back', 'Chrome'].map(suffix => {
    const template = templates.find(control => control.name === 'AbyssCardQualityhistory' + suffix);
    if (!template?.children?.length) throw Error('Missing historical room card template ' + suffix);
    return {role: 'stsReference' + suffix, content: JSON.stringify(template.children)};
  });
  const mounts = [];
  function visit(node) {
    if (child(node, 'stsReferenceBack') || child(node, 'stsReferenceChrome')) {
      for (const part of parts) {
        const mount = child(node, part.role);
        if (!mount || JSON.stringify(mount.children) !== part.content)
          throw Error('Room card template differs at ' + node.name + '/' + part.role);
        mounts.push(mount);
      }
    } else children(node).forEach(visit);
  }
  visit(panel);
  const forge = templates.find(template => template.name === 'AbyssForgeCard');
  if (!forge) throw Error('Missing native forge cell template');
  visit(forge);
  if (!mounts.length) throw Error('Missing fixed room card material mounts');
  for (const mount of mounts) mount.children = [];
  compactReadOnlyCardShells(child(child(panel, 'pickerView'), 'forgeGrid').children);
  compactReadOnlyCardShells([child(child(panel, 'eventView'), 'previewCard')]);
}

const nodeScenery = [
  ['AbyssNodeShopRoom', ['shopRoom']],
  ['AbyssNodeShopCloth', ['shopView', 'v25ShopCloth']],
  ['AbyssNodeCampScene', ['campView', 'v25CampScene']],
  ['AbyssNodeNeowFigure', ['eventView', 'neowFigure']],
  ['AbyssNodeTreasureField', ['treasureView', 'v25TreasureField']],
  ['AbyssNodeTreasureClosed', ['treasureView', 'closed']],
  ['AbyssNodeTreasureOpen', ['treasureView', 'open']],
  ['AbyssNodeTreasurePaper', ['treasureView', 'v25RewardPaper']],
];
const treasureContent = 'AbyssTreasureRoomContent';
const matchContent = 'AbyssNodeMatchBoardContent';
const shopContent = 'AbyssNodeShopShelfContent';
const pickerContent = 'AbyssNodePickerContent';
const eventArtContent = 'AbyssNodeEventArtContent';
const fixedPicker = new Set(['forgeShade','forgeFit','forgeScroll','forgePrompt','page','label','hint','forgeGrid','matchRetry']);
export const nodeRoomSceneryNames = [...nodeScenery.map(([name]) => name), treasureContent, matchContent, shopContent, pickerContent, eventArtContent];

export function prepareNodeRoomScenery(layout, templates) {
  const child = (node, name) => (node.controls ?? node.children).find(item => item.name === name);
  const panel = child(child(layout, 'stage'), 'nodePanel');
  function passive(node) {
    if (!['image', 'text', 'container'].includes(node.kind)) throw Error('Interactive room scenery ' + node.name);
    node.children?.forEach(passive);
  }
  const rows = nodeScenery.map(([name, path]) => {
    const mount = path.reduce(child, panel);
    if (templates.some(t => t.name === name) || mount?.kind !== 'container' || !mount.children?.length ||
        mount.anchor || mount.pivot) throw Error('Invalid native scenery mount ' + name);
    passive(mount);
    // Unlike the passive backdrop, the trailing shop label is written by the room controller.
    const caption=mount.name==='shopRoom' && mount.children.at(-1)?.name==='shopPrompt' ? mount.children.at(-1) : null;
    // The fixed host carries the original rotation, scale, position and sibling
    // order. This centred child supplies exactly its original local canvas.
    return {mount,caption,template:{name, kind:'container', position:[0,0], size:[...mount.size], children:caption ? mount.children.slice(0,-1) : mount.children}};
  });
  for (const {mount,caption,template} of rows) {
    templates.push(template);
    // The common page-material owner hides its own host while allocating.
    // Keep visibility on the semantic parent under the room controller.
    mount.children=[{name:'roomMaterial',kind:'container',size:[...mount.size],position:[0,0],children:[]}];
    if(caption)mount.children.push(caption);
  }
  const treasure = child(panel, 'treasureView');
  const details = treasure.children.at(-1);
  if (details.name !== 'details' || treasure.children.length !== 19 ||
      templates.some(template => template.name === treasureContent)) throw Error('Invalid native treasure shell');
  templates.push({name:treasureContent,kind:'container',position:[0,0],size:[...treasure.size],
    children:treasure.children.slice(0,-1)});
  treasure.children = [details];
  const picker = child(panel,'pickerView');
  const match = child(picker,'forgeGrid');
  if (match.children.length !== 12 || templates.some(template => template.name === matchContent))
    throw Error('Invalid native Match board shell');
  templates.push({name:matchContent,kind:'container',position:[0,0],size:[...match.size],children:match.children});
  match.children = [];
  const shop = child(panel,'shopView');
  if (shop.children[0]?.name !== 'v25ShopCloth' || shop.children.length !== 20 ||
      templates.some(template => template.name === shopContent)) throw Error('Invalid native shop shelf shell');
  templates.push({name:shopContent,kind:'container',position:[0,0],size:[...shop.size],children:shop.children.slice(1)});
  shop.children = shop.children.slice(0,1);
  if (picker.children.length !== 22 || templates.some(template => template.name === pickerContent))
    throw Error('Invalid native picker shell');
  templates.push({name:pickerContent,kind:'container',position:[0,0],size:[...picker.size],
    children:picker.children.filter(control=>!fixedPicker.has(control.name))});
  picker.children = picker.children.filter(control=>fixedPicker.has(control.name));
  const art = child(child(panel,'eventView'),'artArt');
  if (art.children.length !== 60 || art.children.some((shape, i) => shape.kind !== 'image' ||
      shape.name !== 'shape' + i || shape.visible !== false) ||
      templates.some(template => template.name === eventArtContent)) throw Error('Invalid native event art pool');
  templates.push({name:eventArtContent,kind:'container',position:[0,0],size:[...art.size],children:art.children});
  art.children=[];
}
