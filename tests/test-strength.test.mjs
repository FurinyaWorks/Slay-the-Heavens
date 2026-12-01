import test from 'node:test';
import assert from 'node:assert/strict';

test('mutation classification requires registered assertion origin, not generic nonzero or product text',async()=>{
  const {classifyMutation}=await import('../scripts/check-test-strength.mjs');
  const proof={file:'tests/lua/check.lua',line:8,marker:'[ABYSS_ASSERT M4:atomic]'};
  assert.equal(classifyMutation({status:1,stderr:'tests/lua/check.lua:8: [ABYSS_ASSERT M4:atomic]',stdout:''},proof),'killed_by_assertion');
  assert.equal(classifyMutation({status:0,stderr:'',stdout:''},proof),'survived');
  assert.equal(classifyMutation({status:1,stderr:'src/lua/product.lua:8: assertion failed [ABYSS_ASSERT M4:atomic]',stdout:''},proof),'inconclusive');
  assert.equal(classifyMutation({status:null,error:{code:'ENOENT'}},proof),'infrastructure_error');
  assert.equal(classifyMutation({status:null,error:{code:'ETIMEDOUT'}},proof),'timeout');
});

test('dispatcher preserves distinct baseline, survivor, syntax and missing-tool outcomes',async()=>{
  const {readFileSync}=await import('node:fs');
  const {runMutation}=await import('../scripts/check-test-strength.mjs');
  const op=JSON.parse(readFileSync('config/critical-mutations.json','utf8'))[0];
  const pass=()=>({status:0,stdout:'fixture',stderr:''});
  assert.equal(runMutation({...op,after:op.before+'\n-- neutral fixture'},{runner:pass}).status,'survived');
  assert.equal(runMutation({...op,after:'local ='},{runner:pass}).status,'invalid_mutant');
  assert.equal(runMutation(op,{runner:()=>({status:1,stdout:'',stderr:'baseline failure'})}).status,'inconclusive');
  let calls=0;
  assert.equal(runMutation(op,{runner:()=>++calls===1?pass():{status:null,error:{code:'ENOENT'}}}).status,'infrastructure_error');
  calls=0;
  assert.equal(runMutation(op,{runner:()=>++calls===1?pass():{status:null,error:{code:'ETIMEDOUT'}}}).status,'timeout');
});

test('mutation dispatcher selects the same explicit case for baseline and mutant',async()=>{
  const {readFileSync}=await import('node:fs');
  const {runMutation}=await import('../scripts/check-test-strength.mjs');
  const op=JSON.parse(readFileSync('config/critical-mutations.json','utf8'))[0];
  const calls=[];
  const result=runMutation({...op,caseName:'selected original regression'}, {
    runner:(script,cwd,options)=>{calls.push(options);return {status:0,stdout:'',stderr:''};}
  });
  assert.equal(result.status,'survived');
  assert.equal(calls.length,2);
  for(const options of calls){
    assert.equal(options.caseName,'selected original regression');
    assert(options.timeout<=15000,'retain the existing per-invocation budget');
  }
});

test('Lua runner explicitly supplies a selected case without changing ordinary invocations',async t=>{
  const {mkdtempSync,writeFileSync,rmSync}=await import('node:fs');
  const {tmpdir}=await import('node:os');
  const {join}=await import('node:path');
  const {runLua}=await import('../scripts/test-lua.mjs');
  const dir=mkdtempSync(join(tmpdir(),'abyss-case-selection-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const script=join(dir,'selection.lua');
  writeFileSync(script,`local selected=rawget(_G,'ABYSS_MUTATION_CASE')
local count=0
for _,name in ipairs({'first','second'}) do
 if selected==nil or selected==name then count=count+1;print('CASE '..name) end
end
assert(selected==nil or count==1,'unknown mutation case')
print('COUNT '..count)
`);
  const selected=runLua(script,{caseName:'second',timeout:15000});
  assert.equal(selected.status,0,selected.stderr);
  assert.match(selected.stdout,/COUNT 1/);
  assert.doesNotMatch(selected.stdout,/CASE first/);
  const ordinary=runLua(script,{timeout:15000});
  assert.equal(ordinary.status,0,ordinary.stderr);
  assert.match(ordinary.stdout,/COUNT 2/);
  const missing=runLua(script,{caseName:'missing',timeout:15000});
  assert.notEqual(missing.status,0,'unknown case must fail instead of running zero tests');
});

test('slow mutation baselines name their original regression cases',async()=>{
  const {readFileSync}=await import('node:fs');
  const operators=JSON.parse(readFileSync('config/critical-mutations.json','utf8'));
  assert.equal(operators.find(x=>x.id==='M3').caseName,
    'shop and camp views are detached even for nested offers, card instances and navigation');
  assert.equal(operators.find(x=>x.id==='M4').caseName,
    'potion finalization failure preserves complete state and original references');
});

test('registered Lua regressions reject a missing selected case',async()=>{
  const {runLua}=await import('../scripts/test-lua.mjs');
  for(const script of ['tests/lua/inventory.lua','tests/lua/node_transactions.lua']){
    const result=runLua(script,{caseName:'nonexistent mutation regression',timeout:15000});
    assert.notEqual(result.status,0,`${script} must reject zero executed cases`);
    assert.match(result.stderr,/unknown or duplicate .* mutation case/);
  }
});

test('core high-risk business boundaries',{skip:process.env.GITHUB_JOB==='fast'},async t=>{
  const {runMutation}=await import('../scripts/check-test-strength.mjs');
  const fixture='tests/lua/support/core_mutation_probes.lua';
  const operators=[
    {
      id:'living-wall-stale-purge',
      source:'src/lua/abyss_living_wall.lua',
      before:"if not find(purge,uid,'uid') then return false,'card_not_purgeable' end",
      after:'-- mutation: allow purging a card that became protected after selection',
      caseName:'Living Wall refuses a card newly bottled during selection',
      marker:'[ABYSS_ASSERT living-wall-stale-purge:a newly bottled card cannot be purged]',
      assertionSource:"assert(ok==false and why=='card_not_purgeable',",
    },
    {
      id:'act2-flight-grounding',
      source:'src/lua/abyss_act2_powers.lua',
      before:'if e.statuses.flight==0 then\n    for i,intent',
      after:'if e.statuses.flight<0 then\n    for i,intent',
      caseName:'Byrd grounds when Flight reaches zero',
      marker:'[ABYSS_ASSERT act2-flight-grounding:zero Flight sets the grounded intent]',
      assertionSource:"assert(enemy.intents[enemy.intentIndex].id=='stunned',",
    },
    {
      id:'treasure-reciprocal-link',
      source:'src/lua/abyss_treasure.lua',
      before:' or linked.linkedSlot~=slot',
      after:'',
      caseName:'treasure relic refuses a broken sapphire backlink',
      marker:'[ABYSS_ASSERT treasure-reciprocal-link:broken backlink refuses the relic claim]',
      assertionSource:"assert(claim==nil and reason=='invalid_treasure_link',",
    },
    {
      id:'neow-stale-purge',
      source:'src/lua/abyss_neow.lua',
      before:"if not card or not find(candidates(run,kind),id,'uid')then",
      after:'if not card then',
      caseName:'Neow refuses a protected first pick when removing two cards',
      marker:'[ABYSS_ASSERT neow-stale-purge:protected prior choice refuses both removals]',
      assertionSource:"assert(ok==false and why=='invalid_card',",
    },
    {
      id:'time-eater-inactive-haste',
      source:'src/lua/abyss_time_eater.lua',
      before:'if not A.isActive(source)then return true end',
      after:'-- mutation: allow Haste on an inactive actor',
      caseName:'Time Eater Haste cannot heal an inactive actor',
      marker:'[ABYSS_ASSERT time-eater-inactive-haste:inactive actor cannot heal]',
      assertionSource:'assert(enemy.hp==lifecycle.hp,',
    },
    {
      id:'event-start-rollback',
      source:'src/lua/abyss_event_combat.lua',
      before:"if not called or not ok then return false,called and reason or 'event_combat_unavailable'end",
      after:'-- mutation: continue after event battle setup fails',
      caseName:'event battle setup refusal restores published owners',
      marker:'[ABYSS_ASSERT event-start-rollback:failed setup stays rejected]',
      assertionSource:'assert(ok==false and why==refusal,',
    },
    {
      id:'emerald-stale-battle',
      source:'src/lua/abyss_emerald_rewards.lua',
      before:' or battle.combatGeneration~=owner.combatGeneration',
      after:'',
      caseName:'emerald key refuses a different battle generation before claim',
      marker:'[ABYSS_ASSERT emerald-stale-battle:an offer cannot outlive its battle generation]',
      assertionSource:"assert(claimed==false and why=='no_pending_emerald_key',",
    },
    {
      id:'build-actions-destination',
      source:'src/lua/abyss_build_actions.lua',
      before:"assert(pile=='hand' or pile=='draw','invalid temporary destination')",
      after:'-- mutation: allow temporary generation into an unsupported pile',
      caseName:'temporary generation refuses an unsupported destination',
      marker:'[ABYSS_ASSERT build-actions-invalid:temporary generation refuses invalid input]',
      assertionSource:'assert(not ok,',
    },
    {
      id:'build-actions-active-uid',
      source:'src/lua/abyss_build_actions.lua',
      before:'if state.cardInUse then seen[state.cardInUse.uid]=true end',
      after:"-- mutation: ignore the active card's reserved UID",
      caseName:'temporary generation refuses the active card UID',
      marker:'[ABYSS_ASSERT build-actions-invalid:temporary generation refuses invalid input]',
      assertionSource:'assert(not ok,',
    },
    {
      id:'neow-boss-swap-tier',
      source:'src/lua/abyss_neow.lua',
      before:"elseif kind=='BOSS_RELIC'then return obtainRelic(run,event,'boss')",
      after:"elseif kind=='BOSS_RELIC'then return obtainRelic(run,event,'rare')",
      caseName:'boss swap spends starter before drawing the boss queue',
      marker:'[ABYSS_ASSERT NEOW_BOSS_SWAP]',
      assertionSource:"assert(ok and status=='pending' and #run.relics==1",
    },
    {
      id:'neow-full-potion-claim',
      source:'src/lua/abyss_neow.lua',
      before:'local ok,why=Run.obtainPotion(run,offer.id);if not ok then return false,why end',
      after:'local ok,why=Run.obtainPotion(run,offer.id)',
      caseName:'full potion claim fails atomically and retries the same offer',
      marker:'[ABYSS_ASSERT NEOW_FULL_POTION]',
      assertionSource:"assert(ok==false and why=='potion_slots_full',",
    },
  ];
  const deadline=Date.now()+120000;
  for(const operator of operators){
    await t.test(operator.id, t=>{
      assert(Date.now()<deadline,'the targeted mutation round must fit the existing budget');
      const result=runMutation({...operator,test:fixture},{deadline});
      assert.equal(result.baseline,'pass',result.baselineResult?.stderr || result.reason);
      assert.equal(result.syntax,'pass',result.reason);
      assert.equal(result.status,'killed_by_assertion',result.result?.stderr || result.reason);
      assert.equal(result.originalUnchanged,true);
      assert.equal(result.result.status,1);
      assert.equal(result.result.signal,null);
      const [message,traceback,builtin,caller]=result.result.stderr.replaceAll('\\','/').split(/\r?\n/);
      const origin=`${fixture}:${result.assertion.line}:`;
      const witness=`${origin} ${operator.marker}`;
      assert(message.endsWith(witness)||message.includes(witness+' '),message);
      assert.equal(traceback,'stack traceback:');
      assert.equal(builtin,"\t[JS]: in function 'assert'");
      assert(caller?.startsWith('\t')&&caller.includes(origin+' '),caller);
      t.diagnostic(JSON.stringify({sourceSha256:result.sourceSha256,testSha256:result.testSha256,
        durationMs:result.durationMs,witness:message}));
    });
  }
});
