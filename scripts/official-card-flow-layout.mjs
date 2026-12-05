// Post-pass builder for P0-1 framed card-flow mini-cards and dormant exhaust VFX pool.
// Operates strictly inside battlePanel/feedback (+0 direct children on battlePanel).
const children = node => node?.controls ?? node?.children ?? [];
const child = (node, name) => children(node).find(item => item.name === name);

function imageNode(name, image, x, y, w, h, colour, extra = {}) {
  return {
    name,
    kind: 'image',
    position: [x, y],
    size: [w, h],
    image,
    colour,
    raycastTarget: false,
    ...extra,
  };
}

function miniCardChildren(theme) {
  const rect = theme.image.rect;
  const coin = theme.officialAssets?.images?.battleCoin ?? theme.image.disc;
  const artId = theme.icon?.cardArt?.attack ?? rect;
  return [
    imageNode('shadow', rect, 0, -5, 154, 214, '#080A0F', {opacity: 0.52}),
    imageNode('border', rect, 0, 0, 148, 208, '#E8CA7A'),
    imageNode('plate', rect, 0, 0, 138, 198, '#4E3D31'),
    imageNode('stripe', rect, 0, 80, 134, 22, theme.color.cardType.attack),
    imageNode('artWell', rect, 0, 22, 122, 82, '#2B221D'),
    imageNode('art', artId, 0, 22, 76, 76, '#FFF4DC', {imageType: 'basic'}),
    imageNode('badge', coin, -56, 86, 32, 32, '#F4BC54', {imageType: 'basic'}),
    {
      name: 'name',
      kind: 'text',
      position: [0, -56],
      size: [132, 40],
      raycastTarget: false,
      text: {
        content: '',
        fontSize: 18,
        minFontSize: 14,
        colour: '#FAF2E1',
        autoSize: true,
        outline: true,
        outlineColour: '#181412',
        outlineOpacity: 1,
      },
    },
  ];
}

function upgradeMiniCard(node, theme) {
  if (!node) return;
  node.active = false;
  node.visible = false;
  node.raycastTarget = false;
  node.children = miniCardChildren(theme);
}

function exhaustBurst(index, theme) {
  const img = theme.image;
  return {
    name: `burst${index}`,
    kind: 'container',
    position: [0, 0],
    size: [260, 300],
    active: false,
    visible: false,
    raycastTarget: false,
    children: [
      imageNode('scorchGlow', img.glowWide, 0, 0, 196, 196, '#FFB14A', {imageType: 'basic'}),
      imageNode('ash1', img.smokePuff, -24, 16, 116, 48, '#5E4D52', {imageType: 'basic', opacity: 0}),
      imageNode('ash2', img.smokePuff, 26, 20, 104, 44, '#4F4046', {imageType: 'basic', opacity: 0}),
      imageNode('scorchDust', img.ashDissolve, 0, 4, 108, 138, '#FF8C36', {imageType: 'basic', opacity: 0}),
      imageNode('flameOuter', img.flame, 0, 12, 118, 160, '#FF541C', {imageType: 'basic', opacity: 0}),
      imageNode('flameCore', img.flame, 0, 6, 82, 118, '#FFF4B4', {imageType: 'basic', opacity: 0}),
      imageNode('ember1', img.twinkle, -34, 12, 28, 28, '#FFF5B8', {imageType: 'basic', opacity: 0}),
      imageNode('ember2', img.twinkle, -12, 24, 24, 24, '#FFBA4A', {imageType: 'basic', opacity: 0}),
      imageNode('ember3', img.twinkle, 16, 18, 26, 26, '#FFF5B8', {imageType: 'basic', opacity: 0}),
      imageNode('ember4', img.twinkle, 36, 10, 22, 22, '#FF7E26', {imageType: 'basic', opacity: 0}),
    ],
  };
}

export function applyCardFlowLayout(battle, theme) {
  const feedback = child(battle, 'feedback');
  if (!feedback) return;
  upgradeMiniCard(child(feedback, 'playedCard'), theme);
  for (let i = 1; i <= 10; i++) {
    upgradeMiniCard(child(feedback, `cardTrail${i}`), theme);
  }
  if (!child(feedback, 'exhaustVfx')) {
    const [w, h] = theme.canvas.base;
    feedback.children.push({
      name: 'exhaustVfx',
      kind: 'container',
      position: [0, 0],
      size: [w, h],
      active: false,
      visible: false,
      raycastTarget: false,
      children: [exhaustBurst(1, theme), exhaustBurst(2, theme)],
    });
  }
}
