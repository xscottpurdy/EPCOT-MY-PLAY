/* My Play: all requests remain same-origin; no browser database credentials. */
(function(){
 const args=new URLSearchParams(location.search);let boot;
 if(parent!==window)document.documentElement.classList.add('myplay-embedded');
 function parentBoot(){try{return parent!==window&&parent.location.origin===location.origin?parent.MyPlayContext?.()?.bootstrap:null}catch{return null}}
 const initial=parentBoot(),selected=initial?.characters?.find(c=>c.id===args.get('character'));
 if(selected&&document.body&&selected.campaign===document.body.dataset.campaign){document.body.dataset.characterId=selected.id;document.body.dataset.characterName=(document.body.dataset.reality==='unbound'?selected.unbound_display_name:selected.display_name)||selected.display_name||'Character';sessionStorage.setItem('epcot-active-character-id',selected.id);sessionStorage.setItem('epcot-active-character-name',document.body.dataset.characterName);}
 const isDm=document.body?.dataset?.campaign==null && /DM Dashboard/i.test(decodeURIComponent(location.pathname));
 async function request(path,method='GET',data){if(parent===window||parent.location.origin!==location.origin||!parent.MyPlayAPI)throw Error('Open this interface through EPCOT My Play');return parent.MyPlayAPI.api(path,method,data);}
 function notify(){try{parent.postMessage({type:'epcot:data-changed'},location.origin)}catch{}}
 class Query{
  constructor(t){this.q={table:t,operation:'select',filters:[],orders:[]};this.mode='array'}
  select(c='*'){this.q.columns=c;return this} eq(c,v){return this.f(c,'eq',v)} neq(c,v){return this.f(c,'neq',v)} gt(c,v){return this.f(c,'gt',v)} gte(c,v){return this.f(c,'gte',v)} lt(c,v){return this.f(c,'lt',v)} lte(c,v){return this.f(c,'lte',v)} ilike(c,v){return this.f(c,'ilike',v)} like(c,v){return this.f(c,'like',v)} is(c,v){return this.f(c,'is',v)} in(c,v){return this.f(c,'in',v)} f(column,op,value){this.q.filters.push({column,op,value});return this}
  or(s){this.q.or=s.split(',').map(part=>{const [column,op,...v]=part.split('.');return {column,op,value:v.join('.')}});return this}
  order(column,o={}){this.q.orders.push({column,ascending:o.ascending??true,nullsFirst:o.nullsFirst});return this} limit(n){this.q.limit=n;return this} range(a,b){this.q.offset=a;this.q.limit=b-a+1;return this}
  single(){this.mode='single';return this} maybeSingle(){this.mode='maybe';return this} insert(body){this.q.operation='insert';this.q.body=body;return this} update(body){this.q.operation='update';this.q.body=body;return this} delete(){this.q.operation='delete';return this} upsert(body,o={}){this.q.operation='upsert';this.q.body=body;this.q.onConflict=o.onConflict;this.q.ignoreDuplicates=o.ignoreDuplicates;return this}
  async run(){try{let {data}=await request('query','POST',this.q);if(this.q.operation!=='select')notify();if(this.mode!=='array'){if(data.length>1||(this.mode==='single'&&data.length!==1))throw Error('Expected one row, received '+data.length);data=data[0]??null}return {data,error:null}}catch(e){return {data:null,error:{message:e.message,code:'MYPLAY'}}}}
  then(a,b){return this.run().then(a,b)}
 }
 const client={from:t=>new Query(t),rpc:async(name,params)=>{try{const r=await request('rpc','POST',{name,params});if(!['epcot_lore_read'].includes(name)&&params?.p_action!=='catalog'&&params?.p_action!=='read')notify();return {data:r.data,error:null}}catch(e){return {data:null,error:{message:e.message,code:'MYPLAY'}}}},channel(){const c={on(){return c},subscribe(){return c},unsubscribe(){}};return c},removeChannel(){return Promise.resolve()},auth:{signOut:async()=>{await request('logout','POST',{});return {error:null}}}};
 const getBoot=()=>Promise.resolve(parentBoot()||null).then(b=>b||(boot||(boot=request('bootstrap').catch(e=>{boot=null;throw e}))));
 const getAccount=async()=>{const a=(await getBoot()).account;sessionStorage.setItem('epcot-account-id',a.id);return {...a,role:isDm?'dm':'player',active:true}};
 const getPlayerCharacters=async()=>{const data=(await getBoot()).characters;const selected=data.find(x=>x.id===args.get('character'));const choose=c=>selected?.campaign===c?selected:data.find(x=>x.campaign===c);const hero=choose('hero'),villain=choose('villain');return {account_id:(await getAccount()).id,hero_character_id:hero?.id,villain_character_id:villain?.id,hero,villain}};
 const getRealityState=async()=>({account_id:(await getAccount()).id,campaign:document.body.dataset.campaign||'hero',reality:document.body.dataset.reality||'cast',free_access:true});
 async function getCharacterIdentity(id,reality='cast'){const cached=(await getBoot()).companyFiles?.find(f=>f.character_id===id);let data=cached;if(!data){const result=await client.from('company_files').select('*').eq('character_id',id).maybeSingle();if(result.error)throw Error(result.error.message);data=result.data;}const f=data||{};const unbound=reality==='unbound';return {character_id:id,reality,name:(unbound?f.unbound_display_name:f.display_name)||f.display_name||'Unnamed Character',image_url:(unbound?f.unbound_image_url:f.image_url)||f.image_url||'',company_file:f}}
 async function logout(){await request('logout','POST',{});top.location.href=new URL('../index.html?v=101',location.href).href}
 const context=async()=>{const account=await getAccount();return {account,profile:account,assignments:await getPlayerCharacters(),reality:await getRealityState()}};
 window.epcotAuth={client,getCurrentAccount:getAccount,getAccountById:getAccount,getProfile:getAccount,getUser:getAccount,getSession:getAccount,getPlayerCharacters,getRealityState,getCharacterIdentity,getPlayerContext:context,isDM:()=>isDm,isPlayer:()=>!isDm,watch:()=>()=>{},logout};
 window.supabase={createClient:()=>client};window.MYPLAY={request,client,notify,getBoot};
})();
