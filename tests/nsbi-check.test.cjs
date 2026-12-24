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
    console:{log(){},error(){}}, alert(){}, Option:function(text,value){this.text=text;this.value=value;},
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
  
  reset({},[.99,.99]);check(9);assert.equal(get('rollResult').textContent,10);assert.equal(get('castCheckForce').hidden,true);
  s=await resolve();assert.equal(s.server.dreamlight_die,6);assert.equal(s.remainingRandom,0);assert.equal(s.writes.length,1);

  reset({alignment:2},[.01]);check(3);run('serverRow.alignment=3');s=await resolve();assert.equal(s.writes.length,0);assert.equal(s.check.stage,'save-error');
  assert.match(get('castCheckMessage').textContent,/Could not confirm the save/);

  reset({alignment:5},[.30,0]);check(7);run('forceActiveCastEureka()');s=await resolve();
  assert.equal(s.check.result.success,false);assert.equal(s.server.alignment,1);assert.equal(s.server.dreamlight_die,6);assert.equal(s.server.exhaustion,1);
  
  reset({alignment:4},[.30]);check(7);assert.equal(get('castCheckForce').disabled,true);run('forceActiveCastEureka()');assert.equal(state().check.eureka,false);
  run('setCastCheckBoost(100)');assert.equal(state().check.boost,4);
  console.log('All 9 scenarios passed: natural/forced Eureka, d20, DC boost, failed Eureka, exhaustion, prepared, realignment, stale update and duplicate-submit protection.');
})().catch(e=>{console.error(e);process.exit(1)});
