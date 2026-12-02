// Launch-scoped 3-Act Dual-Class (Ironclad + Defect) GIL packaging trims.
// Source modules and full un-stubbed test builds remain intact; these stubs and
// literal pruners apply only under the launch competition storage profile.

export const launchAllowedClassRelicSources = Object.freeze(['defect']);

// Excluded functions fail on invocation. Excluded data fails on field access.
const fail = (label, ...methods) =>
  `local function U()error("${label} is unavailable in the launch build")end\n`
  + (methods.length ? `return {${methods.map(name => `${name}=U`).join(',')}}\n`
    : 'return setmetatable({},{__index=U})\n');

export const launchStubs = Object.freeze({
  // Original V4 data + runtime (5 modules)
  abyss_original_v4_data: fail('Original V4'),
  abyss_original_v4:
    'local function F()return false end\n'
    + 'local function Z()return 0 end\n'
    + 'local function N()end\n'
    + 'local function U()error("Original V4 is unavailable in the launch build")end\n'
    + 'return {supported=F,needsTarget=F,preflight=function()return false,"unavailable" end,startTurn=Z,'
    + 'intentReduction=Z,reduceAttack=function(_,_,_,b,_,n)return b,n end,block=function(_,_,v)return v end,'
    + 'replay=function()return nil,"unavailable" end,cleanup=N,endEnemyAction=N,enemyDied=N,'
    + 'beginEnemyAction=N,endPhase=N,record=N,init=U,snapshot=U,execute=U,preview=U}\n',
  abyss_original_v4_display:
    'local function E()return "" end\n'
    + 'return {describe=E,faceText=E,summary=E,brief=E,keywordDefinitions=E,target=function()end}\n',
  abyss_original_v4_health:
    'return {hpEvent=function()end,heal=function()return 0 end}\n',
  abyss_original_v4_profiles:
    'local function U()error("Original V4 is unavailable in the launch build")end\n'
    + 'return {is=function()return false end,preview=U,prepare=U}\n',

  // Watcher deferred class + stance/scry/mantra mechanics (10 modules)
  abyss_watcher_cards:
    'local function U()error("Watcher is unavailable in the launch build")end\n'
    + 'return {launchUnavailable=true,withFoundationCards=U}\n',
  abyss_watcher_foreign_pool: fail('Watcher'),
  abyss_watcher_attack_cards:
    'local function U()error("Watcher is unavailable in the launch build")end\n'
    + 'return {adaptDefinition=function(_,_,c)return c end,canUse=function()return true end,'
    + 'prepareEffect=function(_,e)return {e}end,planEffect=function()return {}end,withCards=U}\n',
  abyss_watcher_final_cards:
    'local function F()return false end\n'
    + 'local function N()end\n'
    + 'local function U()error("Watcher is unavailable in the launch build")end\n'
    + 'return {ops={},allOps={},availablePowers=function()return {}end,supported=F,freeAttack=F,'
    + 'describe=N,created=N,drawn=N,used=N,cancelAutomatic=N,gainedBlock=N,endRound=N,'
    + 'choose=function()return false,"invalid_choice" end,execute=U,withCards=U}\n',
  abyss_watcher_flow_cards:
    'local function P()return {top={},bottom={}}end\n'
    + 'local function N()end\n'
    + 'local function U()error("Watcher is unavailable in the launch build")end\n'
    + 'return {ops={},adaptDefinition=function(_,_,c)return c end,damageBonus=function()return 0 end,'
    + 'planUseCard=function(s,c)if not c.dontTriggerOnUseCard and c.type=="attack" and (s.player.statuses.vigor or 0)>0 then '
    + 'return {top={},bottom={{op="removeFlowPower",value=1,status="vigor"}}}end return P()end,'
    + 'planHook=P,planAttacked=P,planStanceChange=P,planScry=P,planWallop=P,disposalPlan=N,'
    + 'prepareEffect=function(_,e)return e end,planEffect=N,applicationPlan=U,withCards=U}\n',
  abyss_mantra:
    'local function N()end\n'
    + 'local function U()error("Watcher is unavailable in the launch build")end\n'
    + 'return {prepareGain=U,apply=U,remove=N,applyDevotion=U,postDraw=N,withCards=U}\n',
  abyss_scry:
    'local function U()error("Watcher is unavailable in the launch build")end\n'
    + 'return {begin=U,choose=function()return false,"no_pending_scry" end}\n',
  abyss_stances:
    'local function N()end\n'
    + 'local function U()error("Watcher is unavailable in the launch build")end\n'
    + 'return {flush=N,reset=N,startTurn=N,change=U}\n',
  abyss_stance_damage:
    'return {damageMultiplier=function()return 1 end,validStance=function(s)return s=="Neutral" end,requirePlayer=function()end}\n',
  abyss_potion_stance:
    'local function U()error("Watcher is unavailable in the launch build")end\n'
    + 'return {view=function()end,begin=U,choose=function()return false,"no_pending_stance_choice" end}\n',

  // Silent deferred class + poison/shiv mechanics (8 modules)
  abyss_silent:
    'local function U()error("Silent is unavailable in the launch build")end\n'
    + 'return {launchUnavailable=true,withFoundationCards=U,generateShivs=U}\n',
  abyss_silent_potions: fail('Silent', 'register', 'shivs'),
  abyss_silent_attack_cards:
    'local function N()end\n'
    + 'local function U()error("Silent is unavailable in the launch build")end\n'
    + 'return {withCardDefinitions=U,applyNextEnergy=U,applyNextBlock=U,onEnergyRecharge=N,removeNextEnergy=N,preDrawBlock=N}\n',
  abyss_silent_discard_cards:
    'local function N()end\n'
    + 'local function U()error("Silent is unavailable in the launch build")end\n'
    + 'return {costAdapter=function(_,_,c)return c end,created=N,onDraw=N,rememberDiscard=N,'
    + 'beginTurn=N,gainEnergyIfDiscard=N,exchangeActions=function()return {}end,withCardDefinitions=U}\n',
  abyss_silent_final_cards:
    'local function F()return false end\n'
    + 'local function N()end\n'
    + 'local function U()error("Silent is unavailable in the launch build")end\n'
    + 'return {ops={},adapt=function(_,_,c)return c end,prepare=function(_,_,e)return e end,'
    + 'powerDescription=N,describe=N,allowedAfterVictory=F,beginRetain=F,onHpLost=N,onDraw=N,'
    + 'onUse=N,startTurn=N,endTurn=N,death=N,choose=function()return false,"invalid_choice" end,'
    + 'apply=U,withCardDefinitions=U}\n',
  abyss_silent_tactics_cards:
    'local function N()end\n'
    + 'local function U()error("Silent is unavailable in the launch build")end\n'
    + 'return {ops={},adaptDefinition=function(_,_,c)return c end,prepareEffect=function(_,e)return e end,'
    + 'planEffect=N,randomDiscardUid=N,reduceGlassKnife=function()return 0 end,planChokeOnUse=function()return {}end,'
    + 'planHook=function(s,id,h,o)o=o or s.player;local n=o.statuses[id];if n~=nil and id=="shackled" and h=="owner_turn_end" then '
    + 'return {{op="applyStatus",value=n,status="strength",targetId=o.id},{op="removeStatus",value=0,status=id,targetId=o.id}}end return {}end,'
    + 'withCardDefinitions=U}\n',
  abyss_shivs:
    'local function N()end\n'
    + 'local function U()error("Silent is unavailable in the launch build")end\n'
    + 'return {adaptDefinition=function(_,_,c)return c end,created=N,onApplied=N,applyAccuracy=N,'
    + 'onDrawOrDiscard=N,removeAccuracy=N,applyInfiniteBlades=N,startTurn=N,withCardDefinitions=U,withInfiniteBladesDefinition=U}\n',
  abyss_poison:
    'local function U()error("Silent is unavailable in the launch build")end\n'
    + 'return {multiply=U,flask=U,postDraw=function()end}\n',

  // Act 4 deferred enemies & ending combat actions (5 modules)
  abyss_act4_enemies:
    'local function F()return false end\n'
    + 'local function U()error("Act 4 is unavailable in the launch build")end\n'
    + 'return {owns=F,register=function()end,validateIntent=F,resolve=function()return nil,"act4_unavailable" end,'
    + 'preBattle=U,initialize=U,advance=U,afterAction=U}\n',
  abyss_corrupt_heart:
    'local function F()return false end\n'
    + 'local function N()end\n'
    + 'return {owns=F,retained=F,register=N,startTurn=N,afterUse=N,'
    + 'capDamage=function(_,a)return a end,incomingAmount=function(_,a)return a end}\n',
  abyss_spire_pair:
    'local function F()return false end\n'
    + 'local function N()end\n'
    + 'return {owns=F,register=N,faceTarget=N,died=N,refreshFacing=N,'
    + 'actualDamage=function(_,_,a)return a end,intentDamage=function(_,_,a)return a end}\n',
  abyss_battle_ending_intent:
    'return {project=function(_,_,i)return i end,describe=function()return false end}\n',
  abyss_ending_actions:
    'return {retained=function()return false end,plan=function()end,resolve=function()error("Act 4 is unavailable in the launch build")end}\n',

  // Disabled opt-in features / dead code in official launch builds (5 modules)
  abyss_component_bridge: fail('Component bridge', 'new'),
  abyss_component_pages: fail('Component pages', 'new'),
  abyss_lumine_idle: fail('Approved idle animation', 'enabled', 'validate', 'sample', 'paint'),
  abyss_v25_texture_runtime:
    'local function alive(c)if type(c)~="table" and type(c)~="userdata" then return false end '
    + 'local ok,v=pcall(function()if c.alive==false then return false end return c.alive end);return ok and v~=false end\n'
    + 'local function T()return true end\n'
    + 'local function F()return false end\n'
    + 'local function N()end\n'
    + 'return {new=function(b,a)if type(b)=="table" and (b.enabled==true or type(b.textures)=="table" and next(b.textures)~=nil) then '
    + 'error("V25 texture runtime is unavailable in the launch build")end;a=a or {};'
    + 'local s={instantiate=a.instantiate,destroy=a.destroy,ready=alive};'
    + 'return {surfaceApi=function()return s end,clear=T,onDestroy=T,update=F,syncMask=F,'
    + 'status=function()return {roots=0,retained=0,ready=0}end,presentationReady=T,setPresentationPage=N}end}\n',
  abyss_v25_card_surface:
    'local function T()return true end\n'
    + 'local function F()return false end\n'
    + 'local function N()end\n'
    + 'return {new=function(c)if type(c)=="table" and c.enabled==true then '
    + 'error("V25 card surface is unavailable in the launch build")end;'
    + 'return {beginFrame=N,endFrame=N,clear=T,onDestroy=T,isReady=F,apply=F}end}\n',
});

export const launchStubbedModules = Object.freeze(Object.keys(launchStubs).sort());

export function launchStubSource(name) {
  return Object.hasOwn(launchStubs, name) ? launchStubs[name] : null;
}

const fieldKeyName = field => (field.key?.type === 'Identifier' ? field.key.name : field.key?.type === 'StringLiteral' ? field.key.value : null);

export function pruneLaunchLiteral(name, root) {
  if (root?.type !== 'TableConstructorExpression') return { root, pruned: false };
  if (name === 'abyss_traveler_portrait_assets') {
    const fields = root.fields.filter(field => fieldKeyName(field) !== 'battlePixel');
    if (fields.length === root.fields.length) return { root, pruned: false };
    return { root: { ...root, fields }, pruned: true };
  }
  if (name === 'abyss_data') {
    let pruned = false;
    const allowed = new Set(launchAllowedClassRelicSources);
    const fields = root.fields.map(field => {
      if (fieldKeyName(field) !== 'classRelicSources' || field.value?.type !== 'TableConstructorExpression') return field;
      const kept = field.value.fields.filter(entry => allowed.has(fieldKeyName(entry)));
      if (kept.length === field.value.fields.length) return field;
      pruned = true;
      return { ...field, value: { ...field.value, fields: kept } };
    });
    return pruned ? { root: { ...root, fields }, pruned: true } : { root, pruned: false };
  }
  return { root, pruned: false };
}
