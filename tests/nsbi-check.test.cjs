const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');

const path = require('node:path');
const root = path.resolve(__dirname, '..');
const relative = fs.existsSync(path.join(root, 'legacy/assets/js/cast-character.js')) ? 'legacy/assets/js/cast-character.js' : 'assets/js/cast-character.js';
const source = fs.readFileSync(path.join(root, relative),'utf8').split('/* =====================================================\n   INITIALIZE\n')[0];

class MockElement {
  constructor(tag='div'){
    this.tagName=tag;this.value='';this.textContent='';this.hidden=false;this.disabled=false;
    this.dataset={};this.options=[];this.events={};this.attrs={};
    this.classList={add:()=>{},remove:()=>{}};
  }
  addEventListener(event, handler){this.events[event]=handler;}
  setAttribute(name,v){this.attrs[name]=v;}
  focus(){} reportValidity(){} appendChild(){} before(node){}
  replaceChildren(...nodes){this.options=nodes;this.value=nodes[0]?.value??'';}
  add(option){this.options.push(option)}
  closest(){return this}
  querySelector(){return this}
  insertAdjacentHTML(){}
}

function makeContext(){
  const elements=new Map();
  const get=id=>elements.get(id)|| (elements.set(id,new MockElement()),elements.get(id));
  const context=vm.createContext({
    document:{getElementById:get,createElement:tag=>new MockElement(tag),head:new MockElement(),body:{dataset:{}},readyState:'loading'},
    console:{log(){},error(){}}, alert(){}, confirm(){return true;}, Option:function(text,value){this.text=text;this.value=value;},
    URLSearchParams
  });
  vm.runInContext(source+`
    renderCharacterHeader = () => {};
    renderSkills = () => {};
    let serverRow, randomQueue, writes;
    Math.random = () => {if(!randomQueue.length)throw Error('Unexpected extra die');return randomQueue.shift()};
    async function supabasePatch(path, updates){
      const params = new URLSearchParams(path.split('?')[1]);
      for(const [field,filter] of params){
        const actual=serverRow[field]??null;
        if(filter==='is.null'?actual!==null:String(actual)!==filter.slice(3))return [];
      }
      writes.push({...updates});
      serverRow={...serverRow,...updates};return [{...serverRow}];
    }
    function reset(overrides = {}, randoms = []){
      activeCastCheck=null;currentCharacter={id:'test',alignment:0,exhaustion:0,heroic_inspiration:false,dreamlight_die:4,heartline_die:4,mindwave_die:4,bravura_die:4,craftspark_die:4,starpath_die:4,...overrides};
      serverRow={...currentCharacter};randomQueue=randoms.slice();writes=[];
    }
  `,context);
  const run=code=>vm.runInContext(code,context);
  const state=()=>JSON.parse(run('JSON.stringify({check:activeCastCheck,server:serverRow,writes,remainingRandom:randomQueue.length})'));
  const reset=(overrides={},randoms=[])=>run('reset('+JSON.stringify(overrides)+','+JSON.stringify(randoms)+')');
  const check=(dc,prepared=false)=>{run(prepared?"preparedAction('dreamlight')":"rollSkill('dreamlight')");get('castCheckDC').value=String(dc);run('rollActiveCastCheck()')};
  const resolve=async()=>{await run('resolveActiveCastCheck()');return state()};
  return {get,run,state,reset,check,resolve};
}
(async()=>{
  const {get,run,state,reset,check,resolve}=makeContext();
  reset({alignment:5},[.30,.75]);
  check(7);assert.equal(get('rollResult').textContent,2);assert.match(get('castCheckForce').textContent,/5 AU/);
  run('forceActiveCastEureka()');assert.equal(get('rollResult').textContent,9);assert.match(get('eurekaFollowUp').textContent,/d4 → d6/);
  assert.equal(state().writes.length,0);
  let s=await resolve();assert.deepEqual(s.writes,[{alignment:0,exhaustion:1,dreamlight_die:6,heroic_inspiration:true}]);assert.equal(s.check.result.total,9);
  await run('resolveActiveCastCheck()');assert.equal(state().writes.length,1);
  run('closeRollModal()');

  reset({alignment:9,mindwave_die:8},[.01]);check(7);s=await resolve();assert.equal(s.server.alignment,10);
  run('closeRollModal()');assert.equal(get('completeRealignmentButton').disabled,true);
  get('realignmentSkill').value='mindwave_die';get('realignmentSkill').onchange();await run('completeRealignment()');
  assert.equal(state().server.mindwave_die,6);assert.equal(state().server.alignment,0);

  reset({dreamlight_die:20,exhaustion:2},[.99,.10]);check(18);assert.match(get('eurekaFollowUp').textContent,/d20 remains d20/);assert.equal(get('rollResult').textContent,19);
  s=await resolve();assert.equal(s.server.dreamlight_die,20);assert.equal(s.server.heroic_inspiration,true);assert.equal(s.server.exhaustion,2);

  reset({alignment:5},[.30]);check(7);run('setCastCheckBoost(5)');assert.equal(get('rollResult').textContent,7);
  s=await resolve();assert.equal(s.server.alignment,0);assert.equal(s.server.exhaustion,1);assert.equal(s.server.dreamlight_die,4);

  reset({alignment:2},[]);check(7,true);assert.equal(get('castCheckForce').hidden,true);assert.equal(get('rollResult').textContent,2);
  s=await resolve();assert.equal(s.server.alignment,3);
  
  reset({},[.99,.99,.25]);check(9);assert.equal(get('rollResult').textContent,13);assert.equal(get('castCheckForce').hidden,true);
  s=await resolve();assert.equal(s.server.dreamlight_die,8);assert.equal(s.remainingRandom,0);assert.equal(s.writes.length,1);assert.match(get('eurekaBanner').textContent,/DOUBLE EUREKA/);

  reset({alignment:2},[.01]);check(3);run('serverRow.alignment=3');s=await resolve();assert.equal(s.writes.length,0);assert.equal(s.check.stage,'save-error');
  assert.match(get('castCheckMessage').textContent,/Could not confirm the save/);

  reset({alignment:5},[.30,0]);check(7);run('forceActiveCastEureka()');s=await resolve();
  assert.equal(s.check.result.success,false);assert.equal(s.server.alignment,1);assert.equal(s.server.dreamlight_die,6);assert.equal(s.server.exhaustion,1);
  
  reset({alignment:4},[.30]);check(7);assert.equal(get('castCheckForce').disabled,true);run('forceActiveCastEureka()');assert.equal(state().check.eureka,false);
  run('setCastCheckBoost(100)');assert.equal(state().check.boost,4);
  // Cancellation discards pending natural Eureka, bonuses, and all stat effects.
  reset({alignment:5},[.99,.99,.25]);check(10);run('setCastAbilityAdjustment("abilityModifier",3)');
  assert.equal(get('castCheckCancel').hidden,false);run('cancelCastCheck()');
  assert.equal(state().check,null);assert.deepEqual(state().writes,[]);assert.equal(state().server.dreamlight_die,4);
  // Advantage: both faces shown, only the retained face triggers natural Eureka.
  reset({alignment:5},[.01,.99,.50]);run("rollSkill('dreamlight')");
  get('castCheckDC').value='7';get('castCheckMode').value='advantage';run('rollActiveCastCheck()');
  assert.equal(state().check.raw,4);assert.equal(state().check.followUp,4);assert.equal(state().check.eureka,'natural');
  assert.match(get('castCheckRollInfo').textContent,/Advantage: 1, 4/);
  // Disadvantage: discard the maximum; no Eureka or inspiration.
  reset({},[.99,.01]);run("rollSkill('dreamlight')");get('castCheckDC').value='1';
  get('castCheckMode').value='disadvantage';run('rollActiveCastCheck()');s=await resolve();
  assert.equal(s.check.raw,1);assert.equal(s.check.eureka,false);assert.equal(s.server.heroic_inspiration,false);
  // Manual raw die and special ability adjustments; free bonuses never debit AU.
  reset({alignment:5},[]);run("rollSkill('dreamlight')");get('castCheckDC').value='7';
  get('castCheckMode').value='manual';get('castCheckManualFace').value='2';run('rollActiveCastCheck()');
  run('setCastAbilityAdjustment("abilityModifier",6)');run('setCastAbilityAdjustment("abilityCost",3)');
  assert.equal(get('rollResult').textContent,8);s=await resolve();
  assert.equal(s.server.alignment,2);assert.equal(s.server.exhaustion,0);assert.equal(s.server.heroic_inspiration,false);
  // Ability-triggered Eureka is distinct; ability cost and normal boosts share budget.
  reset({alignment:7},[.01,.75]);check(8);run('setCastAbilityAdjustment("abilityCost",3)');
  run('applyCastAbilityEureka()');assert.equal(state().check.eureka,'ability');assert.equal(state().check.raw,1);
  run('setCastCheckBoost(99)');assert.equal(state().check.boost,4);
  run('setCastAbilityAdjustment("abilityNoExhaustion",true)');s=await resolve();
  assert.equal(s.server.alignment,0);assert.equal(s.server.heroic_inspiration,true);assert.equal(s.server.exhaustion,0);
  assert.match(get('castCheckEffects').textContent,/ability-triggered Eureka/);
  // Replacing a natural Eureka with an ordinary face discards its progression.
  reset({},[.99,.50]);check(2);run('replaceCastRoll(2)');s=await resolve();
  assert.equal(s.server.dreamlight_die,4);assert.equal(s.server.heroic_inspiration,false);
  // Adjusted DC and ability-guaranteed success do not invent an extra bonus.
  reset({},[.01]);check(7);run('setCastAbilityAdjustment("dc",4)');run('setCastAbilityAdjustment("abilitySuccess",true)');
  s=await resolve();assert.equal(s.check.result.success,true);assert.equal(s.check.result.total,1);assert.equal(s.server.alignment,0);
  // Ability costs reduce forced Eureka affordability; forced cost remains raw face gap + 3.
  reset({alignment:5},[.30]);check(7);run('setCastAbilityAdjustment("abilityCost",1)');
  assert.equal(get('castCheckForce').disabled,true);run('forceActiveCastEureka()');assert.equal(state().check.eureka,false);
  // Existing inspiration is not stacked; the reason is shown in the Eureka line.
  reset({heroic_inspiration:true},[.99,.99,.25]);check(7);s=await resolve();
  assert.equal(s.server.heroic_inspiration,true);assert.match(get('eurekaFollowUp').textContent,/already held/);
  // Natural triple: initial d4=4, d6=6, d8=8, d10=3, totals 21.
  reset({},[.99,.99,.99,.25]);check(21);
  assert.match(get('eurekaBanner').textContent,/TRIPLE EUREKA/);
  assert.equal(get('rollResult').textContent,21);
  assert.deepEqual(state().check.eurekaRolls,[{die:6,face:6},{die:8,face:8},{die:10,face:3}]);
  assert.match(get('eurekaFollowUp').textContent,/d4 → d10/);
  s=await resolve();assert.equal(s.server.dreamlight_die,10);assert.equal(s.server.heroic_inspiration,true);
  // Forced Eureka purchase starts one chain; additional maximums cost nothing.
  reset({alignment:5},[.30,.99,.99,.25]);check(20);run('forceActiveCastEureka()');
  assert.equal(state().check.forceCost,5);assert.equal(state().check.eurekaRolls.length,3);
  s=await resolve();assert.equal(s.check.result.total,21);assert.equal(s.server.dreamlight_die,10);assert.equal(s.server.alignment,0);assert.equal(s.server.exhaustion,1);
  // d12 advances to d20, repeats d20 on maximum, and never advances past d20.
  reset({dreamlight_die:12},[.99,.99,.99,.30]);check(59);
  assert.deepEqual(state().check.eurekaRolls,[{die:20,face:20},{die:20,face:20},{die:20,face:7}]);
  s=await resolve();assert.equal(s.check.result.total,59);assert.equal(s.server.dreamlight_die,20);
  // Already d20: every maximum adds another d20, with one terminal nonmaximum.
  reset({dreamlight_die:20},[.99,.99,.99,.99,.25]);check(85);
  assert.match(get('eurekaBanner').textContent,/4× EUREKA/);
  s=await resolve();assert.equal(s.check.result.total,86);assert.equal(s.server.dreamlight_die,20);
  assert.equal(s.remainingRandom,0);assert.equal(s.writes.length,1);
  // Special ability start chains naturally, then replacing it removes every follow-up.
  reset({},[.01,.99,.99,.25]);check(4);run('applyCastAbilityEureka()');
  assert.equal(state().check.eurekaRolls.length,3);assert.match(get('eurekaBanner').textContent,/TRIPLE EUREKA.*Ability/);
  run('replaceCastRoll(2)');assert.deepEqual(state().check.eurekaRolls,[]);s=await resolve();assert.equal(s.server.dreamlight_die,4);
  // Owned abilities only; skill category and chosen skill narrow general abilities.
  reset({},[]);
  run(`abilityCatalog = [
    {id:'a',name:'Smile Protocol',category:'Dreamlight Abilities',description:'Lower DC by 3.'},
    {id:'b',name:'Teamwork',category:'General',description:'Combine totals.'},
    {id:'c',name:'Imagineered',category:'General Abilities',description:'Lower chosen skill DC.'},
    {id:'d',name:'Heartline only',category:'Heartline',description:'Heal.'},
    {id:'e',name:'Unowned',category:'Dreamlight',description:'Not selected.'},
    {id:'f',name:'General chosen Dreamlight',category:'General',description:'Relevant.'}
  ]; currentAbilityLinks = [
    {ability_id:'a'},{ability_id:'b'},{ability_id:'c',chosen_skill:'Mindwave'},
    {ability_id:'d'},{ability_id:'f',chosen_skill:'Dreamlight (Influence / Charisma)'}
  ];`);
  const classified = JSON.parse(run("JSON.stringify(classifyCastAbilities(SKILL_CONFIG[0]))"));
  assert.deepEqual(classified.relevant.map(row=>row.ability.id),['a','b','f']);
  assert.deepEqual(classified.other.map(row=>row.ability.id),['c','d']);
  run("rollSkill('dreamlight')");
  assert.match(get('castCheckAbilitiesSummary').textContent,/Relevant abilities \(3\)/);
  assert.match(get('castCheckOtherSummary').textContent,/Other selected abilities \(2\)/);
  assert.equal(get('castCheckAbilitiesPanel').open,false);
  console.log('All mechanics scenarios passed, including cancellation, ability adjustments, Inspiration clarity, and owned-ability filtering.');
})().catch(e=>{console.error(e);process.exit(1)});
