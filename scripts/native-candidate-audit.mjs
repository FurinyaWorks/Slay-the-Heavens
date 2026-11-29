import { createHash } from 'node:crypto';

export const sha256 = source => createHash('sha256').update(source).digest('hex');
export const normalizedSource = source => source.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
export function candidateEntrySource(source, receipt, candidateHash) {
  if (receipt === undefined) return source;
  if (!receipt || !/^[0-9a-f]{64}$/i.test(candidateHash ?? '') || receipt.candidate?.sha256 !== candidateHash
    || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(receipt.buildId ?? '')) {
    throw new Error('Build marker requires an exact candidate hash and UUID receipt');
  }
  const body = source.replace(/^\uFEFF/, '');
  if (body.startsWith('print("ABYSS_BUILD ')) throw new Error('Source already contains a build marker');
  return `print("ABYSS_BUILD ${receipt.buildId}")\n${body}`;
}
export function requireSourceSha(source) {
  if (typeof source !== 'string' || !/^[a-f0-9]{40}$/i.test(source)) throw new TypeError('source must be a complete 40-character Git commit SHA');
  return source.toLowerCase();
}
const validAlpha = value => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1;
const rectangleKinds=new Set(['container','image','text','cursorArea','textWindow','animation','presetButton','keyHint','grid','reference']);
const textKind=value=>value.kind==='text'||value.kind==='textWindow';

// The native reader expands defaults and lowercases colours. Fill implies mask.
// Keep geometry, text, assets, grid, button states and child order in the comparison.
export function normalizeUi(value, context = Array.isArray(value) ? 'controls' : 'control', source = false) {
  if (typeof value === 'string') return context === 'colour' && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : value;
  if (Array.isArray(value)) return value.map(item => normalizeUi(item, context === 'controls' ? 'control' : 'opaque', source));
  if (!value || typeof value !== 'object') return value;
  const result = {};
  // The encoder supplies this exact default only for an un-sized container.
  if(source&&context==='control'&&value.kind==='container'&&value.size===undefined)result.size=[150,150];
  if(source&&context==='fill'&&value.amount===undefined)result.amount=1;
  for (const name of Object.keys(value).sort()) {
    let item = value[name];
    if(source&&context==='control'&&value.kind==='container'&&name==='size'&&item===undefined)item=[150,150];
    if(source&&context==='fill'&&name==='amount'&&item===undefined)item=1;
    // The XYZ reader returns Z alone when X/Y are zero, and omits all-zero Z.
    if(context==='control'&&rectangleKinds.has(value.kind)&&name==='rotation'&&Array.isArray(item)&&item.length===3&&item.every(Number.isFinite)
      &&item[0]===0&&item[1]===0)item=item[2];
    if (context === 'control' && (name === 'mask' && value.fill || name === 'position' && JSON.stringify(item) === '[0,0]'
      // The native rectangle encoder writes the central pivot for an omitted pair.
      // Its reader omits precisely that pair from the decoded control.
      || name==='pivot' && rectangleKinds.has(value.kind) && Array.isArray(item) && item.length===2 && item[0]===.5 && item[1]===.5
      || name === 'visible' && item === true || name === 'rotation' && item === 0
      || name === 'scale' && ['[1,1]', '[1,1,1]'].includes(JSON.stringify(item)) || name === 'focusable' && item === false
      // The native reader emits child lists only when nonempty.
      || name === 'children' && Array.isArray(item) && item.length === 0)
      // These static decorations have no CursorArea raycast switch.
      || context==='control'&&['container','image','text','textWindow'].includes(value.kind)&&name==='raycastTarget'&&item===false
      || ['control', 'text'].includes(context) && name === 'opacity' && item === 1
      // Native image/text ink is packed as ARGB, so values rounding to 255
      // have the same omitted opaque default as an explicit opacity of 1.
      || source && (context === 'control' && value.kind === 'image' || context === 'text')
        && name === 'opacity' && validAlpha(item) && Math.round(item * 255) === 255
      // scene-save tint packs an image's white + opaque alpha as 0xffffffff;
      // its reader omits BOTH fields only for that exact packed default.
      || context === 'control' && value.kind === 'image' && name === 'colour'
        && typeof item === 'string' && item.toLowerCase() === '#ffffff'
        && (value.opacity === undefined || value.opacity === 1
          || source && validAlpha(value.opacity) && Math.round(value.opacity * 255) === 255)
      || context === 'grid' && (name === 'horizontal' && item === false || name === 'scrollbar' && item === true || name === 'preview')
      // The native reader omits text ink only when its ARGB is 0xffffffff.
      // Keep opacity separate, and never apply this default to opaque metadata.
      || context === 'text' && (name === 'autoSize' && item === false || name === 'content' && item === '' || name==='outline'&&item===true
        // scene-save writes minFontSize ?? 20 and omits exactly 20 on readback.
        || name === 'minFontSize' && item === 20
        || name === 'colour' && typeof item === 'string' && item.toLowerCase() === '#ffffff')) continue;
    const next = context === 'control' && name === 'children' ? 'controls'
      : context==='control'&&name==='text'&&textKind(value)?'text'
      : context==='control'&&(name==='grid'||name==='anchor'&&rectangleKinds.has(value.kind))?name
      : context==='control'&&value.kind==='image'&&name==='fill'?'fill'
      : context === 'control' && name === 'colour' || context === 'text' && ['colour', 'background', 'outlineColour'].includes(name) ? 'colour' : 'opaque';
    result[name] = normalizeUi(item, next, source);
  }
  return result;
}
function interfaceMetadata(spec) {
  const { controls, script, scripts = [], ...metadata } = spec;
  metadata.scripts = [...(script === undefined ? [] : [script]), ...scripts];
  for (const flag of ['hidden', 'showCursor', 'blockKeys', 'blockCursor', 'isolateNavigation']) {
    if (metadata[flag] === undefined) metadata[flag] = false;
  }
  return metadata;
}
function uiComparisonContext(context, key, value) {
  if (context === 'control') {
    if (key === 'children') return 'controls';
    if(key==='text'&&textKind(value)||key==='grid'||key==='anchor'&&rectangleKinds.has(value.kind))return key;
    if(key==='fill'&&value.kind==='image')return 'fill';
    if (['position', 'size', 'scale'].includes(key)) return 'float-vector';
    if (key === 'opacity' && value.kind === 'image') return 'alpha-byte';
    if(key==='rotation'&&rectangleKinds.has(value.kind))return 'rotation';
    if(key==='opacity')return 'float';
  }
  if(context==='anchor'&&['min','max'].includes(key))return 'f32-pair';
  if(context==='fill'&&key==='amount')return 'fill-progress';
  if (context === 'text' && (key === 'opacity' || key === 'backgroundOpacity' && value.background !== undefined
    || key === 'outlineOpacity' && value.outlineColour !== undefined)) return 'alpha-byte';
  if (context === 'text' && ['fontSize', 'minFontSize'].includes(key)) return 'float';
  if (context === 'grid' && ['itemSize', 'spacing', 'padding'].includes(key)) return 'float-vector';
  return 'opaque';
}
function equivalent(left, right, context = 'opaque') {
  if(context==='fill-progress')return validAlpha(left)&&validAlpha(right)&&Math.round(left*100)/100===right;
  if(context==='f32-pair'||context==='rotation'&&Array.isArray(left)){
    const size=context==='f32-pair'?2:3;
    return Array.isArray(left)&&Array.isArray(right)&&left.length===size&&right.length===size
      &&left.every((value,index)=>Number.isFinite(value)&&Number.isFinite(right[index])
        &&(value===right[index]||Math.fround(value)===right[index]));
  }
  if(context==='rotation')return typeof left==='number'&&typeof right==='number'
    &&Number.isFinite(left)&&Number.isFinite(right)&&(left===right||Math.fround(left)===right);
  if (context === 'alpha-byte') {
    return validAlpha(left) && validAlpha(right) && Math.round(left * 255) / 255 === right;
  }
  if (context === 'float' && typeof left === 'number' && typeof right === 'number') {
    return Number.isFinite(left) && Number.isFinite(right) && Math.abs(left - right) <= 0.0001;
  }
  if (!left || !right || typeof left !== 'object' || typeof right !== 'object') return left === right;
  if (Array.isArray(left) !== Array.isArray(right) || Object.keys(left).length !== Object.keys(right).length) return false;
  return Object.keys(left).every(key => {
    const next = Array.isArray(left) ? context === 'controls' ? 'control' : context === 'float-vector' ? 'float' : 'opaque'
      : uiComparisonContext(context, key, left);
    return Object.hasOwn(right, key) && equivalent(left[key], right[key], next);
  });
}
export function controlTreeStats(controls) {
  let count = 0, maxChildren = 0;
  function visit(nodes) { for (const node of nodes) { count++; maxChildren = Math.max(maxChildren, (node.children ?? []).length); visit(node.children ?? []); } }
  visit(controls); return { count, maxChildren };
}

export function nativeControlsEqual(source,actual){
  return equivalent(normalizeUi(source,'controls',true),normalizeUi(actual),'controls');
}
export function compareNativeCandidate({ actual, expected, sourceSha, candidateBefore, candidateAfter, bgm = false }) {
  requireSourceSha(sourceSha);
  const issues = [], add = (code, detail) => issues.push({ code, detail });
  const wanted = new Map(expected.modules.map(module => [module.name, module]));
  const modules = actual.scripts.scripts.map(module => {
    const source = wanted.get(module.name)?.source;
    const row = { name: module.name, actualSha256: sha256(module.source), expectedSha256: source === undefined ? null : sha256(source),
      byteIdentical: source === module.source, sourceTextIdentical: source !== undefined && normalizedSource(source) === normalizedSource(module.source) };
    if (!row.sourceTextIdentical) add('MODULE_MISMATCH', module.name);
    if (module.file !== `${module.name}.lua`) add('MODULE_FILE', module.name);
    return row;
  });
  for (const name of wanted.keys()) if (!modules.some(module => module.name === name)) add('MODULE_MISSING', name);
  if (new Set(modules.map(module => module.name)).size !== modules.length) add('MODULE_DUPLICATE', 'Script names must be unique');
  const sourceControls = expected.ui.controls, controls = actual.ui.interface.controls;
  const sourceStats = controlTreeStats(sourceControls), stats = controlTreeStats(controls);
  if (!nativeControlsEqual(sourceControls,controls)) add('UI_MISMATCH', 'Controls differ from same-source generated UI');
  if (!equivalent(normalizeUi(expected.template, 'control', true), normalizeUi(actual.template.template), 'control')) add('TEMPLATE_MISMATCH', 'Deck template differs from same-source generated template');
  if (expected.background) {
    if (!Number.isSafeInteger(expected.background.templateIndex) || expected.background.templateIndex<=0
      || actual.background?.templateIndex!==expected.background.templateIndex)
      add('BACKGROUND_TEMPLATE_BINDING', 'Background template index differs from candidate-local binding');
    if (!equivalent(normalizeUi(expected.background.template, 'control', true), normalizeUi(actual.background?.template), 'control'))
      add('BACKGROUND_TEMPLATE_MISMATCH', 'Background image template differs from the generated source');
  }
  if(expected.runtimeTemplates) {
    const rows=actual.runtimeTemplates??[];
    if(rows.length!==expected.runtimeTemplates.length)add('RUNTIME_TEMPLATE_BINDING','Runtime template inventory differs');
    for(const wanted of expected.runtimeTemplates) {
      const found=rows.filter(row=>row?.template?.name===wanted.template.name);
      const actualTemplate=found.length===1?found[0]:undefined;
      if(!Number.isSafeInteger(wanted.templateIndex)||wanted.templateIndex<=0||actualTemplate?.templateIndex!==wanted.templateIndex)
        add('RUNTIME_TEMPLATE_BINDING',wanted.template.name);
      if(!equivalent(normalizeUi(wanted.template,'control',true),normalizeUi(actualTemplate?.template),'control'))
        add('RUNTIME_TEMPLATE_MISMATCH',wanted.template.name);
    }
  }
  if (!equivalent(interfaceMetadata(expected.ui), interfaceMetadata(actual.ui.interface))) add('INTERFACE_MISMATCH', 'Interface identity, flags, scripts or other root metadata differ');
  const graphContracts = expected.graphs.filter(graph => bgm || graph.name !== '_GSTS_ABYSS_BGM');
  if (actual.inspected.graphs.length !== graphContracts.length) add('GRAPH_COUNT', 'Unexpected/missing server graph');
  for (const contract of graphContracts) {
    const graph = actual.inspected.graphs.find(graph => graph.name === contract.name);
    if (!graph || graph.type !== 20000 || !Number.isSafeInteger(graph.nodeCount) || graph.nodeCount <= 0) { add('GRAPH_MISSING', contract.name); continue; }
    const mounted = actual.inspected.entities.some(entity => entity.templateId === 10003004
      && (entity.graphMounts ?? []).some(mount => mount.graphId === graph.id && mount.category === 20000 && mount.enabled === 1));
    if (!mounted) add('GRAPH_UNMOUNTED', contract.name);
    const signals = (graph.signalReferences ?? []).filter(signal => signal.role === 'monitor').map(signal => signal.name).sort();
    if (JSON.stringify(signals) !== JSON.stringify([...contract.signals].sort())) add('GRAPH_SIGNALS', contract.name);
  }
  const parameters = actual.parameters.records ?? [];
  if (bgm || expected.uiBgmParameter?.type === 'boolean' && expected.uiBgmParameter.value === false) {
    if (parameters.length !== 2 || ![7, 8].every(section => parameters.some(parameter => parameter.section === section
      && parameter.name === 'nativeBgmEnabled' && parameter.type === 4 && parameter.code === 5 && parameter.value === bgm))) {
      add('BGM_PARAMETER', `nativeBgmEnabled must be boolean ${bgm} in both native records`);
    }
  }
  if (!bgm && parameters.some(parameter => parameter.value === true)) add('BGM_NOT_REQUESTED', 'Enabled BGM requires explicit --bgm');
  if (!actual.checked.ok || actual.checked.errors !== 0) add('CLIENT_ERRORS', actual.checked.problems ?? []);
  if (candidateBefore !== candidateAfter) add('CANDIDATE_CHANGED', 'Candidate hash changed during readback');
  return { sourceCommit: sourceSha, candidate: { sha256Before: candidateBefore, sha256After: candidateAfter }, modules,
    sourceNormalization: 'Only optional UTF-8 BOM and CRLF/LF are normalized; original hashes retained.',
    ui: { expectedCount: sourceStats.count, actualCount: stats.count, expectedMaxChildren: sourceStats.maxChildren, actualMaxChildren: stats.maxChildren,
      shellNodesExcluded: 'Native interface container/root are outside interface.controls; counts use source controls scope.' },
    graphs: actual.inspected.graphs, bgmEnabled: bgm, parameters,
    staticCheck: actual.checked, issues, ok: issues.length === 0,
    officialImport: 'NOT_TESTED', playtest: 'NOT_TESTED', audio: 'NOT_TESTED' };
}
