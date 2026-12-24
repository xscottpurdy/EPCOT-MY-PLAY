/* =====================================================
   EPCOT DND
   SHARED CAST CHARACTER ENGINE

   Shared by:
   - Hero Cast World
   - Villain Cast World

   Handles:
   - Character loading
   - Core stats
   - Exhaustion penalties
   - Heroic Inspiration
   - Skill dice
   - Prepared Actions
   - Eureka
   - Ability Catalog
   - Ability editing/removal
   - Inventory editing/removal
   - Mandatory Realignment
   - Critical Incident state
   ===================================================== */


/* =====================================================
   CAST RULES
   ===================================================== */

const DICE_LADDER =
  [4,6,8,10,12,20];

const MAX_ALIGNMENT =
  10;

const CRITICAL_EXHAUSTION =
  6;

const EXHAUSTION_PENALTY_PER_POINT =
  2;


const SKILL_CONFIG = [

  {
    key:'dreamlight',
    name:'Dreamlight',
    description:'Influence / Charisma',
    color:'#e86d33'
  },

  {
    key:'heartline',
    name:'Heartline',
    description:'Endurance / Constitution',
    color:'#df6a52'
  },

  {
    key:'mindwave',
    name:'Mindwave',
    description:'Analysis / Intelligence',
    color:'#2e86a6'
  },

  {
    key:'bravura',
    name:'Bravura',
    description:'Performance / Strength',
    color:'#efb83f'
  },

  {
    key:'craftspark',
    name:'Craftspark',
    description:'Innovation / Wisdom',
    color:'#27a6a2'
  },

  {
    key:'starpath',
    name:'Starpath',
    description:'Agility / Dexterity',
    color:'#5b75a8'
  }

];


/* =====================================================
   CURRENT STATE
   ===================================================== */

let currentCharacter = null;

let abilityCatalog = [];

let currentAbilityLinks = [];

let currentInventory = [];

let abilityBeingEdited = null;

let inventoryItemBeingEdited = null;


/* =====================================================
   BASIC HELPERS
   ===================================================== */

function byId(id){

  return document.getElementById(id);

}


function numberValue(
  value,
  fallback = 0
){

  const number =
    Number(value);

  return Number.isFinite(number)
    ? number
    : fallback;

}


function getCharacterName(){

  return (
    document.body.dataset.characterName ||
    sessionStorage.getItem(
      'epcot-active-character-name'
    ) ||
    'Unnamed Character'
  );

}


function showError(
  title,
  error
){

  console.error(
    title,
    error
  );

  const message =
    error?.message ||
    String(error);

  alert(
    `${title}\n\n${message}`
  );

}


/* =====================================================
   EXHAUSTION
   ===================================================== */

function getExhaustion(){

  return Math.max(
    0,
    numberValue(
      currentCharacter?.exhaustion,
      0
    )
  );

}


function getExhaustionPenalty(){

  return (
    getExhaustion() *
    EXHAUSTION_PENALTY_PER_POINT
  );

}


function renderExhaustion(value){

  const count =
    Math.max(
      0,
      numberValue(
        value,
        0
      )
    );

  return count === 0
    ? '♡'
    : '♥'.repeat(count);

}


/* =====================================================
   CHARACTER HEADER
   ===================================================== */

function renderCharacterHeader(){

  if(!currentCharacter){
    return;
  }


  const companyProfile =
    currentCharacter.company_profile ||
    null;


  const displayName =
    companyProfile?.display_name ||
    getCharacterName();


  const portraitUrl =
    companyProfile?.image_url ||
    '';


  /*
    HOME NAME

    This already existed in the Character engine.
    For now, it will also use the Company File display
    name so identity stays consistent.
  */

  const dashboardName =
    byId('characterName');

  if(dashboardName){

    dashboardName.textContent =
      displayName;

  }


  /*
    LEVEL
  */

  const dashboardLevel =
    byId('characterLevel');

  if(dashboardLevel){

    dashboardLevel.textContent =
      currentCharacter.level ?? 1;

  }


  /*
    PERFORMANCE RECORD NAME
  */

  const sheetName =
    byId('sheetCharacterName');

  if(sheetName){

    sheetName.textContent =
      displayName;

  }


  /*
    LEVEL
  */

  const sheetLevel =
    byId('sheetLevel');

  if(sheetLevel){

    sheetLevel.textContent =
      currentCharacter.level ?? 1;

  }


  /*
    ALIGNMENT
  */

  const sheetAlignment =
    byId('sheetAlignment');

  if(sheetAlignment){

    sheetAlignment.textContent =
      currentCharacter.alignment ?? 0;

  }


  /*
    EXHAUSTION
  */

  const sheetExhaustion =
    byId('sheetExhaustion');

  if(sheetExhaustion){

    sheetExhaustion.textContent =
      renderExhaustion(
        currentCharacter.exhaustion
      );

  }


  /*
    INSPIRATION
  */

  const inspiration =
    byId('sheetInspiration');

  if(inspiration){

    inspiration.textContent =
      currentCharacter.heroic_inspiration
        ? 'Available'
        : 'None';

  }


  const inspirationButton =
    byId('inspirationButton');

  if(inspirationButton){

    inspirationButton.textContent =
      currentCharacter.heroic_inspiration
        ? 'Use Inspiration'
        : 'Add Inspiration';

  }


  /*
    PORTRAIT

    Company File image is now the preferred source.
    characters.portrait_url remains a fallback.
  */

  const portrait =
    byId('sheetPortrait');

  if(portrait){

    if(portraitUrl){

      portrait.innerHTML = `
        <img
          src="${portraitUrl}"
          alt="${displayName}"
        >
      `;

    }
    else{

      portrait.innerHTML = `
        <div class="portrait-placeholder"></div>
      `;

    }

  }


  renderCharacterStatus();

}


/* =====================================================
   STATUS FLAGS
   ===================================================== */

function renderCharacterStatus(){

  if(!currentCharacter){
    return;
  }


  const alignment =
    numberValue(
      currentCharacter.alignment,
      0
    );


  const exhaustion =
    getExhaustion();


  const realignmentFlag =
    byId('realignmentFlag');

  if(realignmentFlag){

    realignmentFlag.hidden =
      alignment < MAX_ALIGNMENT;

  }


  const criticalFlag =
    byId('criticalIncidentFlag');

  if(criticalFlag){

    criticalFlag.hidden =
      exhaustion < CRITICAL_EXHAUSTION;

  }


  const exhaustionPenalty =
    byId('exhaustionPenalty');

  if(exhaustionPenalty){

    if(exhaustion === 0){

      exhaustionPenalty.textContent =
        'No Exhaustion penalty.';

    }
    else{

      exhaustionPenalty.textContent =
        `Exhaustion ${exhaustion}: −${getExhaustionPenalty()} to all CAST skill-check results.`;

    }

  }

}


/* =====================================================
   UPDATE CHARACTER FIELD
   ===================================================== */

async function updateCharacterField(
  field,
  value
){

  if(!currentCharacter){
    return;
  }


  const updated =
    await supabasePatch(
      `characters?id=eq.${currentCharacter.id}`,
      {
        [field]:value
      }
    );


  currentCharacter[field] =
    updated[0]?.[field] ??
    value;


  renderCharacterHeader();

  renderSkills();

}


/* =====================================================
   LEVEL
   ===================================================== */

async function changeLevel(direction){

  if(!currentCharacter){
    return;
  }


  const current =
    numberValue(
      currentCharacter.level,
      1
    );


  const next =
    Math.max(
      1,
      current + direction
    );


  if(next === current){
    return;
  }


  try{

    await updateCharacterField(
      'level',
      next
    );

  }
  catch(error){

    showError(
      'Level could not be updated.',
      error
    );

  }

}


/* =====================================================
   ALIGNMENT
   ===================================================== */

async function changeAlignment(direction){

  if(!currentCharacter){
    return;
  }


  const current =
    numberValue(
      currentCharacter.alignment,
      0
    );


  const next =
    Math.max(
      0,
      current + direction
    );


  try{

    await updateCharacterField(
      'alignment',
      next
    );


    if(next >= MAX_ALIGNMENT){

      openRealignmentWorkflow();

    }

  }
  catch(error){

    showError(
      'Alignment Units could not be updated.',
      error
    );

  }

}


/* =====================================================
   REALIGNMENT
   ===================================================== */

let realignmentSaving = false;

function realignmentOptions(character){
  return SKILL_CONFIG.flatMap(skill => {
    const field = skill.key + '_die';
    const die = castDie(character[field]);
    const index = DICE_LADDER.indexOf(die);
    return index > 0 ? [{field, skill, die, next: DICE_LADDER[index - 1]}] : [];
  });
}

function openRealignmentWorkflow(){
  if(activeCastCheck || realignmentSaving || !currentCharacter) return;
  const modal = byId('realignmentModal');
  if(!modal) return;
  if(!byId('realignmentSkill')){
    const button = byId('completeRealignmentButton');
    const controls = document.createElement('div');
    controls.className = 'nsbi-realignment';
    controls.innerHTML = '<label for="realignmentSkill">Select a skill to demote</label><select id="realignmentSkill"></select><small id="realignmentNote"></small>';
    button.closest('.modal-actions').before(controls);
  }
  const select = byId('realignmentSkill');
  const oldSelection = select.value;
  const options = realignmentOptions(currentCharacter);
  select.replaceChildren(new Option('Choose skill…', ''));
  for(const {field, skill, die, next} of options){
    select.add(new Option(skill.name + ': d' + die + ' → d' + next, field));
  }
  if(options.some(option => option.field === oldSelection)) select.value = oldSelection;
  const button = byId('completeRealignmentButton');
  if(!options.length){
    select.replaceChildren(new Option('All skills already at d4', ''));
    select.disabled = true;
    byId('realignmentNote').textContent = 'No die can be demoted. Confirm with your DM before resetting Alignment.';
    button.textContent = 'Confirm DM-directed reset';
    button.disabled = false;
  }else{
    select.disabled = false;
    byId('realignmentNote').textContent = 'Demote one skill by one die size, then reset Alignment to 0.';
    button.textContent = 'Demote & reset Alignment';
    button.disabled = !select.value;
  }
  select.onchange = () => { button.disabled = !select.value; };
  openModal('realignmentModal');
}

function closeRealignmentWorkflow(){
  closeModal('realignmentModal');
}

async function completeRealignment(){
  if(!currentCharacter || realignmentSaving) return;
  if(numberValue(currentCharacter.alignment) < MAX_ALIGNMENT){
    closeRealignmentWorkflow();
    return;
  }
  const options = realignmentOptions(currentCharacter);
  const selected = options.find(option => option.field === byId('realignmentSkill')?.value);
  if(options.length && !selected) return;
  const fields = ['alignment', ...SKILL_CONFIG.map(skill => skill.key + '_die')];
  const expected = snapshotCastFields(fields);
  const updates = {alignment: 0};
  if(selected) updates[selected.field] = selected.next;
  const button = byId('completeRealignmentButton');
  realignmentSaving = true;
  button.disabled = true;
  try{
    await patchCastOutcome(currentCharacter.id, expected, updates);
    closeRealignmentWorkflow();
  }catch(error){
    showError('Realignment save could not be confirmed. Refresh your character record.', error);
    await loadCastCharacter();
  }finally{
    realignmentSaving = false;
    if(numberValue(currentCharacter?.alignment) >= MAX_ALIGNMENT) openRealignmentWorkflow();
    else closeRealignmentWorkflow();
  }
}


/* =====================================================
   EXHAUSTION
   ===================================================== */

async function changeExhaustion(direction){

  if(!currentCharacter){
    return;
  }


  const current =
    getExhaustion();


  const next =
    Math.max(
      0,
      current + direction
    );


  try{

    await updateCharacterField(
      'exhaustion',
      next
    );

  }
  catch(error){

    showError(
      'Exhaustion could not be updated.',
      error
    );

  }

}


/* =====================================================
   HEROIC INSPIRATION
   ===================================================== */

async function toggleHeroicInspiration(){

  if(!currentCharacter){
    return;
  }


  const next =
    !Boolean(
      currentCharacter.heroic_inspiration
    );


  try{

    await updateCharacterField(
      'heroic_inspiration',
      next
    );

  }
  catch(error){

    showError(
      'Heroic Inspiration could not be updated.',
      error
    );

  }

}


/* =====================================================
   SKILLS
   ===================================================== */

function renderSkills(){

  const grid =
    byId('skillsGrid');

  if(
    !grid ||
    !currentCharacter
  ){
    return;
  }


  const penalty =
    getExhaustionPenalty();


  grid.innerHTML =

    SKILL_CONFIG.map(
      skill => {

        const field =
          `${skill.key}_die`;


        const die =
          numberValue(
            currentCharacter[field],
            4
          );


        const index =
          DICE_LADDER.indexOf(
            die
          );


        return `

          <article
            class="skill-card"
            style="--skill-color:${skill.color}"
          >

            <div class="skill-name">
              ${skill.name}
            </div>


            <div class="skill-description">
              ${skill.description}
            </div>


            <button
              class="skill-roll"
              type="button"
              data-action="roll"
              data-skill="${skill.key}"
              aria-label="Roll ${skill.name}"
            >
              d${die}
            </button>


            ${
              penalty > 0
                ? `
                    <div class="skill-penalty">
                      −${penalty} Exhaustion
                    </div>
                  `
                : ''
            }


            <div class="skill-controls">


              <button
                class="skill-step"
                type="button"
                data-action="decrease"
                data-skill="${skill.key}"
                ${index > 0 ? '' : 'disabled'}
                aria-label="Decrease ${skill.name}"
              >
                −
              </button>


              <button
                class="prepared-action"
                type="button"
                data-action="prepared"
                data-skill="${skill.key}"
                title="Use half the current skill die without rolling"
              >
                Prepared ½
              </button>


              <button
                class="skill-step"
                type="button"
                data-action="increase"
                data-skill="${skill.key}"
                ${
                  index >= 0 &&
                  index < DICE_LADDER.length - 1
                    ? ''
                    : 'disabled'
                }
                aria-label="Increase ${skill.name}"
              >
                +
              </button>


            </div>


            <div
              class="skill-saving"
              id="${skill.key}Saving"
            ></div>

          </article>

        `;

      }

    ).join('');

}


/* =====================================================
   CHANGE SKILL DIE
   ===================================================== */

async function changeSkillDie(
  skillKey,
  direction
){

  if(!currentCharacter){
    return;
  }


  const field =
    `${skillKey}_die`;


  const currentDie =
    numberValue(
      currentCharacter[field],
      4
    );


  const currentIndex =
    DICE_LADDER.indexOf(
      currentDie
    );


  if(currentIndex === -1){
    return;
  }


  const nextIndex =
    currentIndex + direction;


  if(
    nextIndex < 0 ||
    nextIndex >= DICE_LADDER.length
  ){
    return;
  }


  const nextDie =
    DICE_LADDER[nextIndex];


  const saving =
    byId(
      `${skillKey}Saving`
    );


  if(saving){

    saving.textContent =
      'Saving...';

  }


  try{

    const updated =
      await supabasePatch(
        `characters?id=eq.${currentCharacter.id}`,
        {
          [field]:nextDie
        }
      );


    currentCharacter[field] =
      updated[0]?.[field] ??
      nextDie;


    renderSkills();

  }
  catch(error){

    showError(
      'The skill could not be updated.',
      error
    );

  }

}


/* =====================================================
   NSBI CHECK ENGINE
   ===================================================== */

let activeCastCheck = null;

function castDie(value){
  const die = Number(value);
  return DICE_LADDER.includes(die) ? die : 4;
}

function nextCastDie(die){
  const index = DICE_LADDER.indexOf(castDie(die));
  return DICE_LADDER[Math.min(index + 1, DICE_LADDER.length - 1)];
}

function rollCastDie(die){
  return Math.floor(Math.random() * die) + 1;
}

function forcedEurekaCost(die, raw){
  return Math.max(0, die - raw) + 3;
}

function castCheckResult(check, boost = 0){
  const subtotal = check.raw + (check.topUp || 0) + (check.followUp || 0) + (check.abilityModifier || 0) + boost;
  const total = Math.max(0, subtotal - check.penalty);
  const spent = (check.forceCost || 0) + (check.abilityCost || 0) + boost;
  const success = Boolean(check.abilitySuccess) || total >= check.dc;
  return {
    total, spent, success,
    earned: success ? 0 : 1,
    exhaustion: spent > 3 && !check.abilityNoExhaustion ? 1 : 0
  };
}

function snapshotCastFields(fields){
  return Object.fromEntries(fields.map(field => [field, currentCharacter[field] ?? null]));
}

// One conditional PATCH writes the entire mechanical outcome. A stale tab
// cannot silently overwrite a DM edit, and a check cannot charge twice.
async function patchCastOutcome(characterId, expected, updates){
  if(!currentCharacter || currentCharacter.id !== characterId){
    throw new Error('The active character changed. Reopen the character record.');
  }
  const filters = Object.entries(expected).map(([field, value]) =>
    '&' + field + '=' + (value === null ? 'is.null' : 'eq.' + encodeURIComponent(value))
  ).join('');
  const rows = await supabasePatch(
    'characters?id=eq.' + encodeURIComponent(characterId) + filters,
    updates
  );
  if(!Array.isArray(rows) || rows.length !== 1){
    throw new Error('The character record changed while this check was open. Review the current stats before making another check.');
  }
  if(currentCharacter?.id === characterId){
    Object.assign(currentCharacter, rows[0]);
    renderCharacterHeader();
    renderSkills();
  }
  return rows[0];
}

function rollSkill(skillKey){
  startCastCheck(skillKey, false);
}

function preparedAction(skillKey){
  startCastCheck(skillKey, true);
}

function startCastCheck(skillKey, prepared){
  if(!currentCharacter || activeCastCheck) return;
  if(numberValue(currentCharacter.alignment) >= MAX_ALIGNMENT){
    openRealignmentWorkflow();
    return;
  }
  const skill = SKILL_CONFIG.find(item => item.key === skillKey);
  if(!skill) return;
  const field = skill.key + '_die';
  const expected = snapshotCastFields(['alignment','exhaustion','heroic_inspiration',field]);
  activeCastCheck = {
    characterId: currentCharacter.id, skill, field, expected,
    die: castDie(currentCharacter[field]), prepared,
    balance: Math.max(0, numberValue(currentCharacter.alignment)),
    penalty: getExhaustionPenalty(),
    stage: 'setup', dc: null, raw: null, topUp: 0, followUp: 0,
    forceCost: 0, eureka: false, followUpDie: null, eurekaRolls: [], boost: 0,
    abilityModifier: 0, abilityCost: 0, abilitySuccess: false, abilityNoExhaustion: false,
    rollMode: 'normal', rollFaces: [], busy: false
  };
  const dc = byId('castCheckDC');
  dc.value = '';
  byId('castCheckMode').value = 'normal';
  byId('castCheckManualFace').value = '';
  byId('castCheckReplacement').value = '';
  byId('castCheckRollOptions').open = false;
  byId('castCheckAbilitiesPanel').open = false;
  byId('castCheckOtherAbilities').open = false;
  byId('castCheckAbilityOptions').open = false;
  byId('castCheckBoost').value = '0';
  byId('castCheckMessage').textContent = '';
  renderCastCheck();
  openModal('rollModal');
  dc.focus();
}

function rollActiveCastCheck(){
  const check = activeCastCheck;
  if(!check || check.stage !== 'setup') return;
  const dc = byId('castCheckDC');
  const value = Number(dc.value);
  if(dc.value.trim() === '' || !Number.isSafeInteger(value) || value < 1){
    dc.reportValidity();
    byId('castCheckMessage').textContent = 'Enter a positive whole-number DC.';
    return;
  }
  check.dc = value;
  const mode = check.prepared ? 'prepared' : byId('castCheckMode').value || 'normal';
  let faces;
  if(mode === 'manual'){
    const manual = Number(byId('castCheckManualFace').value);
    if(!isValidCastFace(check, manual)){
      byId('castCheckMessage').textContent = 'Enter a raw die face from 1 to ' + check.die + '.';
      return;
    }
    faces = [manual];
  }else if(mode === 'advantage' || mode === 'disadvantage'){
    faces = [rollCastDie(check.die), rollCastDie(check.die)];
  }else{
    faces = [check.prepared ? check.die / 2 : rollCastDie(check.die)];
  }
  check.rollMode = mode;
  check.rollFaces = faces;
  check.raw = mode === 'advantage' ? Math.max(...faces) : mode === 'disadvantage' ? Math.min(...faces) : faces[0];
  check.stage = 'rolled';
  if(!check.prepared && check.raw === check.die){
    applyCastEureka(check, false);
  }
  byId('castCheckMessage').textContent = '';
  renderCastCheck();
  byId('castCheckResolve').focus();
}

function applyCastEureka(check, forced, reason = null){
  if(check.eureka) return;
  if(forced){
    check.topUp = Math.max(0, check.die - check.raw);
    check.forceCost = forcedEurekaCost(check.die, check.raw);
    check.boost = 0;
  }
  check.eureka = forced ? 'forced' : reason || 'natural';
  // Every maximum opens one more Eureka. d20 stays at d20, and there
  // is no fixed chain limit; the first non-maximum follow-up ends it.
  const rolls = [];
  let die = check.die;
  let face;
  let total = 0;
  do{
    die = nextCastDie(die);
    face = rollCastDie(die);
    rolls.push({die, face});
    total += face;
  }while(face === die);
  check.eurekaRolls = rolls;
  check.followUpDie = die;
  check.followUp = total;
}

function forceActiveCastEureka(){
  const check = activeCastCheck;
  if(!check || check.stage !== 'rolled' || check.busy || check.prepared || check.eureka) return;
  const cost = forcedEurekaCost(check.die, check.raw);
  if(castCheckResult(check).success || cost > check.balance - check.abilityCost) return;
  applyCastEureka(check, true);
  byId('castCheckMessage').textContent = '';
  renderCastCheck();
  byId('castCheckResolve').focus();
}

function setCastCheckBoost(value){
  const check = activeCastCheck;
  if(!check || check.stage !== 'rolled' || check.busy) return;
  check.boost = Math.max(0, Math.min(Math.max(0, check.balance - check.forceCost - check.abilityCost), Math.floor(numberValue(value))));
  renderCastCheck();
}

function isValidCastFace(check, value){
  return Number.isSafeInteger(value) && value >= 1 && value <= check.die;
}

function canAdjustCastCheck(check = activeCastCheck){
  return Boolean(check && check.stage === 'rolled' && !check.busy);
}

function setCastAbilityAdjustment(field, value){
  const check = activeCastCheck;
  if(!canAdjustCastCheck(check)) return;
  const number = Number(value);
  if(field === 'dc'){
    if(!Number.isSafeInteger(number) || number < 1){ renderCastCheck(); return; }
    check.dc = number;
  }else if(field === 'abilityModifier'){
    if(!Number.isSafeInteger(number) || Math.abs(number) > 1000){ renderCastCheck(); return; }
    check.abilityModifier = number;
  }else if(field === 'abilityCost'){
    check.abilityCost = Math.max(0, Math.min(check.balance - check.forceCost, Math.floor(numberValue(value))));
    check.boost = Math.min(check.boost, Math.max(0, check.balance - check.forceCost - check.abilityCost));
  }else if(field === 'abilitySuccess' || field === 'abilityNoExhaustion'){
    check[field] = Boolean(value);
  }
  renderCastCheck();
}

// A replacement is explicit; any previous Eureka and provisional AU spend are
// discarded. Ability-specific adjustments stay in place. Nothing is saved yet.
function replaceCastRoll(value){
  const check = activeCastCheck;
  if(!canAdjustCastCheck(check) || check.prepared) return;
  const face = Number(value);
  if(!isValidCastFace(check, face)){
    byId('castCheckMessage').textContent = 'Enter a replacement face from 1 to ' + check.die + '.';
    return;
  }
  check.raw = face;
  check.rollMode = 'replacement';
  check.rollFaces = [face];
  check.eureka = false;
  check.followUpDie = null;
  check.followUp = 0;
  check.eurekaRolls = [];
  check.topUp = 0;
  check.forceCost = 0;
  check.boost = 0;
  if(face === check.die) applyCastEureka(check, false);
  byId('castCheckReplacement').value = '';
  byId('castCheckMessage').textContent = '';
  renderCastCheck();
}

function rerollCastAbility(){
  const check = activeCastCheck;
  if(!canAdjustCastCheck(check) || check.prepared) return;
  replaceCastRoll(rollCastDie(check.die));
}

function applyCastAbilityEureka(){
  const check = activeCastCheck;
  if(!canAdjustCastCheck(check) || check.prepared || check.eureka) return;
  applyCastEureka(check, false, 'ability');
  renderCastCheck();
}

function castCheckNeeded(check){
  return Math.max(0, check.dc - (check.raw + check.topUp + check.followUp + check.abilityModifier - check.penalty));
}

function castCheckUpdates(check){
  const result = castCheckResult(check, check.boost);
  const updates = {alignment: check.balance - result.spent + result.earned};
  if(result.exhaustion){
    updates.exhaustion = Math.min(CRITICAL_EXHAUSTION, Math.max(0, numberValue(check.expected.exhaustion)) + 1);
  }
  if(check.eureka){
    updates[check.field] = check.followUpDie;
    updates.heroic_inspiration = true;
  }
  return {result, updates};
}

async function resolveActiveCastCheck(){
  const check = activeCastCheck;
  if(!check || check.stage !== 'rolled' || check.busy) return;
  check.busy = true;
  byId('castCheckMessage').textContent = '';
  renderCastCheck();
  const {result, updates} = castCheckUpdates(check);
  try{
    const saved = await patchCastOutcome(check.characterId, check.expected, updates);
    check.stage = 'resolved';
    check.savedAlignment = saved.alignment ?? updates.alignment;
    check.savedExhaustion = saved.exhaustion ?? updates.exhaustion ?? check.expected.exhaustion;
    check.result = result;
    byId('castCheckMessage').textContent = 'Check saved.';
  }catch(error){
    // Do not auto-retry an ambiguous write; it could already have succeeded.
    check.stage = 'save-error';
    byId('castCheckMessage').textContent = 'Could not confirm the save. Close and refresh the record before rolling again. ' + (error?.message || error);
    console.error('NSBI check save failed', error);
  }finally{
    check.busy = false;
    renderCastCheck();
    byId('castCheckDone').hidden || byId('castCheckDone').focus();
  }
}

function castAbilitySkillKeys(value){
  const words = String(value || '').toLowerCase().split(/[^a-z0-9]+/);
  return SKILL_CONFIG.filter(skill => words.includes(skill.key)).map(skill => skill.key);
}

function classifyCastAbilities(skill, links = currentAbilityLinks, catalog = abilityCatalog){
  const relevant = [], other = [];
  for(const link of links){
    const ability = catalog.find(item => item.id === link.ability_id);
    if(!ability) continue;
    const chosen = castAbilitySkillKeys(link.chosen_skill);
    const category = castAbilitySkillKeys(ability.category);
    const isGeneral = /(^|[^a-z])general([^a-z]|$)/i.test(ability.category || '');
    const applicable = chosen.length ? chosen.includes(skill.key) : category.includes(skill.key) || isGeneral;
    (applicable ? relevant : other).push({ability, link});
  }
  return {relevant, other};
}

function castRollAbilityCard({ability,link}){
  const card = document.createElement('article');
  card.className = 'nsbi-ability-card';
  const name = document.createElement('strong');
  name.textContent = ability.name || 'Unnamed ability';
  const detail = document.createElement('small');
  detail.textContent = [ability.category, link.chosen_skill ? 'Chosen skill: ' + link.chosen_skill : ''].filter(Boolean).join(' · ');
  const description = document.createElement('p');
  description.textContent = ability.description || 'No description available.';
  card.appendChild(name);
  if(detail.textContent) card.appendChild(detail);
  card.appendChild(description);
  return card;
}

function renderRelevantCastAbilities(skill){
  const panel = byId('castCheckAbilitiesPanel');
  if(!panel || !skill) return;
  const {relevant,other} = classifyCastAbilities(skill);
  byId('castCheckAbilitiesSummary').textContent = 'Relevant abilities (' + relevant.length + ')';
  const list = byId('castCheckAbilitiesList');
  list.replaceChildren(...relevant.map(castRollAbilityCard));
  byId('castCheckAbilitiesEmpty').hidden = relevant.length > 0;
  byId('castCheckAbilitiesEmpty').textContent = 'No selected abilities match ' + skill.name + '.';
  byId('castCheckOtherAbilities').hidden = !other.length;
  byId('castCheckOtherSummary').textContent = 'Other selected abilities (' + other.length + ')';
  byId('castCheckOtherList').replaceChildren(...other.map(castRollAbilityCard));
}

function renderCastCheck(){
  const check = activeCastCheck;
  if(!check) return;
  const setup = check.stage === 'setup';
  const rolled = check.stage === 'rolled';
  const resolved = check.stage === 'resolved';
  const result = setup ? null : castCheckResult(check, check.boost);
  const balance = check.balance - (result?.spent || 0);
  const maxBoost = Math.max(0, check.balance - check.forceCost - check.abilityCost);
  const forceCost = setup ? 0 : forcedEurekaCost(check.die, check.raw);
  const canOfferForce = rolled && !check.prepared && !check.eureka && !castCheckResult(check).success;

  byId('rollSkill').textContent = check.skill.name;
  renderRelevantCastAbilities(check.skill);
  byId('rollDie').textContent = (check.prepared ? 'Prepared d' : 'd') + check.die;
  byId('rollResult').hidden = setup;
  byId('rollResult').textContent = setup ? '' : result.total;
  byId('rollCopy').textContent = setup
    ? 'Set a difficulty for this check.'
    : (check.prepared ? 'Prepared ' : 'Rolled ') + check.raw
      + (check.topUp ? ' + ' + check.topUp + ' AU to maximum' : '')
      + (check.followUp ? ' + ' + check.followUp + ' Eureka' : '')
      + (check.abilityModifier ? (check.abilityModifier > 0 ? ' + ' : ' − ') + Math.abs(check.abilityModifier) + ' ability' : '')
      + (check.boost ? ' + ' + check.boost + ' AU' : '')
      + (check.penalty ? ' − ' + check.penalty + ' Exhaustion' : '')
      + ' = ' + result.total;
  byId('eurekaBanner').hidden = !check.eureka;
  const eurekaCount = check.eurekaRolls.length;
  const eurekaOrigin = check.eureka === 'forced' ? 'Forced' : check.eureka === 'ability' ? 'Ability' : 'Natural';
  byId('eurekaBanner').textContent = eurekaCount > 1
    ? (eurekaCount === 2 ? 'DOUBLE EUREKA!' : eurekaCount === 3 ? 'TRIPLE EUREKA!' : eurekaCount + '× EUREKA!')
      + (check.eureka === 'natural' ? '' : ' (' + eurekaOrigin + ')')
    : check.eureka === 'forced' ? 'FORCED EUREKA!' : check.eureka === 'ability' ? 'ABILITY EUREKA!' : 'HOORAY! EUREKA!';
  const rollInfo = byId('castCheckRollInfo');
  rollInfo.hidden = setup || !['advantage','disadvantage','manual','replacement'].includes(check.rollMode);
  rollInfo.textContent = ['advantage','disadvantage'].includes(check.rollMode)
    ? (check.rollMode === 'advantage' ? 'Advantage' : 'Disadvantage') + ': ' + check.rollFaces.join(', ') + ' · kept ' + check.raw
    : check.rollMode === 'manual' ? 'Manual die result' : check.rollMode === 'replacement' ? 'Replacement die result' : '';
  byId('eurekaFollowUp').hidden = !check.eureka;
  byId('eurekaFollowUp').textContent = check.eureka
    ? (check.die === check.followUpDie ? 'd20 remains d20' : 'd' + check.die + ' → d' + check.followUpDie)
      + ' · ' + (eurekaCount === 1 ? 'Follow-up ' : 'Follow-ups: ')
      + check.eurekaRolls.map(roll => 'd' + roll.die + ': ' + roll.face).join(' · ')
      + (check.expected.heroic_inspiration ? ' · Heroic Inspiration already held' : '')
    : '';

  byId('castCheckSetup').hidden = !setup;
  byId('castCheckRollOptions').hidden = check.prepared;
  syncCastRollMode();
  byId('castCheckRoll').textContent = check.prepared ? 'Use prepared action' : byId('castCheckMode').value === 'manual' ? 'Use manual result' : 'Roll d' + check.die;
  byId('castCheckAbilityDC').value = setup ? '' : String(check.dc);
  byId('castCheckAbilityModifier').value = String(check.abilityModifier);
  byId('castCheckAbilityCost').value = String(check.abilityCost);
  byId('castCheckAbilityCost').max = String(Math.max(0, check.balance - check.forceCost));
  byId('castCheckAbilitySuccess').checked = check.abilitySuccess;
  byId('castCheckAbilityNoExhaustion').checked = check.abilityNoExhaustion;
  byId('castCheckReplacement').max = String(check.die);
  byId('castCheckReplacementControls').hidden = check.prepared;
  byId('castCheckAbilityEureka').hidden = check.prepared || Boolean(check.eureka);
  for(const id of ['castCheckAbilityDC','castCheckAbilityModifier','castCheckAbilityCost','castCheckAbilitySuccess','castCheckAbilityNoExhaustion','castCheckReplacement','castCheckUseReplacement','castCheckReroll','castCheckAbilityEureka']){
    byId(id).disabled = check.busy;
  }
  byId('castCheckChoices').hidden = !rolled;
  byId('castCheckStatus').hidden = setup;
  byId('castCheckStatus').textContent = setup ? '' : (result.success ? 'SUCCESS' : 'FAILED') + ' · DC ' + check.dc + (check.abilitySuccess ? ' · ability override' : '');
  byId('castCheckStatus').dataset.success = String(Boolean(result?.success));
  byId('castCheckBalance').textContent = resolved
    ? 'Alignment ' + check.savedAlignment + '/10'
    : 'Alignment available: ' + balance + '/' + check.balance;
  byId('castCheckBoost').max = String(maxBoost);
  byId('castCheckBoost').value = String(check.boost);
  byId('castCheckBoost').disabled = check.busy || maxBoost === 0;
  const needed = setup ? 0 : castCheckNeeded(check);
  byId('castCheckMeetDC').hidden = !rolled || needed === 0 || needed > maxBoost || result.success;
  byId('castCheckMeetDC').textContent = 'Spend ' + needed + ' to meet DC';
  byId('castCheckMeetDC').disabled = check.busy;
  byId('castCheckForce').hidden = !canOfferForce;
  byId('castCheckForce').disabled = check.busy || forceCost > check.balance - check.abilityCost;
  byId('castCheckForce').textContent = 'Force Eureka · ' + forceCost + ' AU';
  byId('castCheckForceHint').hidden = !canOfferForce;
  byId('castCheckForceHint').textContent =
    (check.die - check.raw) + ' to maximum + 3 to activate' +
    (forceCost > check.balance - check.abilityCost ? ' · insufficient AU' : '');
  byId('castCheckResolve').disabled = check.busy;
  byId('castCheckResolve').textContent = check.busy ? 'Saving…' : 'Resolve check';
  byId('castCheckDone').hidden = !resolved && check.stage !== 'save-error';
  byId('castCheckDone').textContent = check.stage === 'save-error' ? 'Close & refresh' : 'Done';
  byId('rollClose').hidden = rolled || check.busy;
  byId('castCheckCancel').hidden = !setup && !rolled;
  byId('castCheckCancel').disabled = check.busy;

  const effects = [];
  if(!setup){
    if(result.spent) effects.push('−' + result.spent + ' Alignment');
    if(result.earned) effects.push('+1 Alignment for failure');
    if(result.exhaustion) effects.push('+1 Exhaustion after check');
    if(check.eureka && !check.expected.heroic_inspiration){
      const reason = check.eureka === 'forced' ? 'forced Eureka' : check.eureka === 'ability' ? 'ability-triggered Eureka' : 'natural maximum';
      effects.push((resolved ? 'Heroic Inspiration granted' : 'Heroic Inspiration on resolve') + ' (' + reason + ')');
    }
    if(result.spent > 3 && check.abilityNoExhaustion) effects.push('Exhaustion waived by ability');
    if(check.balance - result.spent + result.earned >= MAX_ALIGNMENT) effects.push('Mandatory Realignment');
  }
  byId('castCheckEffects').hidden = !effects.length;
  byId('castCheckEffects').textContent = effects.join(' · ');
}

function cancelCastCheck(){
  const check = activeCastCheck;
  if(!check || check.busy || !['setup','rolled'].includes(check.stage)) return;
  activeCastCheck = null;
  closeModal('rollModal');
  if(numberValue(currentCharacter?.alignment) >= MAX_ALIGNMENT) openRealignmentWorkflow();
}

function syncCastRollMode(){
  const check = activeCastCheck;
  if(!check) return;
  const manual = !check.prepared && byId('castCheckMode').value === 'manual';
  const input = byId('castCheckManualFace');
  byId('castCheckManualWrap').hidden = !manual;
  input.disabled = !manual || check.stage !== 'setup';
  input.required = manual && check.stage === 'setup';
  input.max = String(check.die);
}

function closeRollModal(){
  const check = activeCastCheck;
  if(check?.busy || check?.stage === 'rolled') return;
  activeCastCheck = null;
  closeModal('rollModal');
  if(check?.stage === 'save-error'){
    loadCastCharacter();
  }else if(numberValue(currentCharacter?.alignment) >= MAX_ALIGNMENT){
    openRealignmentWorkflow();
  }
}

/* Compact controls, installed into both existing CAST roll dialogs. */
function installCastCheckControls(){
  const card = byId('rollModal')?.querySelector('.roll-card');
  if(!card || byId('castCheckSetup')) return;

  card.insertAdjacentHTML('beforeend', `
    <div class="nsbi-check">
      <details id="castCheckAbilitiesPanel" class="nsbi-options nsbi-abilities">
        <summary id="castCheckAbilitiesSummary">Relevant abilities</summary>
        <div id="castCheckAbilitiesList" class="nsbi-ability-list"></div>
        <p id="castCheckAbilitiesEmpty" hidden></p>
        <details id="castCheckOtherAbilities" class="nsbi-options" hidden>
          <summary id="castCheckOtherSummary">Other selected abilities</summary>
          <div id="castCheckOtherList" class="nsbi-ability-list"></div>
        </details>
      </details>
      <form id="castCheckSetup" class="nsbi-check-section">
        <label for="castCheckDC">Difficulty (DC)</label>
        <input id="castCheckDC" type="number" min="1" step="1" required inputmode="numeric" placeholder="Enter DC">
        <details id="castCheckRollOptions" class="nsbi-options">
          <summary>Roll options</summary>
          <label for="castCheckMode">Roll method</label>
          <select id="castCheckMode">
            <option value="normal">Normal roll</option>
            <option value="advantage">Advantage (keep higher)</option>
            <option value="disadvantage">Disadvantage (keep lower)</option>
            <option value="manual">Manual die result</option>
          </select>
          <div id="castCheckManualWrap" class="nsbi-check-section" hidden>
            <label for="castCheckManualFace">Raw die face (before bonuses)</label>
            <input id="castCheckManualFace" type="number" min="1" step="1" inputmode="numeric">
          </div>
        </details>
        <button id="castCheckRoll" type="submit" class="nsbi-primary">Roll</button>
      </form>
      <p id="castCheckRollInfo" class="nsbi-message" hidden></p>
      <p id="castCheckStatus" class="nsbi-status" role="status" hidden></p>
      <p id="castCheckBalance" class="nsbi-balance"></p>
      <div id="castCheckChoices" class="nsbi-check-section" hidden>
        <label for="castCheckBoost">Add to result (1 AU = +1)</label>
        <input id="castCheckBoost" type="number" min="0" step="1" value="0" inputmode="numeric">
        <button id="castCheckMeetDC" type="button" hidden>Meet DC</button>
        <button id="castCheckForce" type="button" hidden>Force Eureka</button>
        <small id="castCheckForceHint" hidden></small>
        <details id="castCheckAbilityOptions" class="nsbi-options">
          <summary>Ability adjustments</summary>
          <small>Use these only when an ability or the DM allows it.</small>
          <label for="castCheckAbilityDC">Adjusted DC</label>
          <input id="castCheckAbilityDC" type="number" min="1" step="1" inputmode="numeric">
          <label for="castCheckAbilityModifier">Ability bonus / penalty (not AU)</label>
          <input id="castCheckAbilityModifier" type="number" min="-1000" max="1000" step="1" value="0" inputmode="text">
          <label for="castCheckAbilityCost">AU cost of ability</label>
          <input id="castCheckAbilityCost" type="number" min="0" step="1" value="0" inputmode="numeric">
          <div id="castCheckReplacementControls" class="nsbi-check-section">
            <label for="castCheckReplacement">Replace raw die face</label>
            <input id="castCheckReplacement" type="number" min="1" step="1" inputmode="numeric" placeholder="New die result">
            <button id="castCheckUseReplacement" type="button">Use replacement</button>
            <button id="castCheckReroll" type="button">Reroll skill die</button>
            <button id="castCheckAbilityEureka" type="button">Trigger Eureka by ability</button>
          </div>
          <label class="nsbi-check-choice"><input id="castCheckAbilitySuccess" type="checkbox"> Ability makes this check a success</label>
          <label class="nsbi-check-choice"><input id="castCheckAbilityNoExhaustion" type="checkbox"> Ability waives spending Exhaustion</label>
        </details>
        <button id="castCheckResolve" type="button" class="nsbi-primary">Resolve check</button>
      </div>
      <p id="castCheckEffects" class="nsbi-effects" role="status" hidden></p>
      <p id="castCheckMessage" class="nsbi-message" role="status"></p>
      <button id="castCheckCancel" type="button">Cancel check</button>
      <button id="castCheckDone" type="button" class="nsbi-primary" hidden>Done</button>
    </div>
  `);
  const style = document.createElement('style');
  style.textContent = `
    #rollModal .roll-card { width:min(440px,100%); max-height:calc(100vh - 40px); max-height:calc(100dvh - 40px); overflow:auto; box-sizing:border-box; }
    #rollModal [hidden], #realignmentModal [hidden] { display:none!important; }
    #rollModal .roll-result { font-size:clamp(42px,10vw,64px); line-height:1.05; margin:12px 0 4px; }
    #rollModal .roll-copy, #rollModal .eureka-follow-up { margin-top:8px; }
    .nsbi-check { text-align:left; margin-top:14px; font-size:14px; line-height:1.35; }
    .nsbi-check-section { display:grid; gap:9px; margin:10px 0; }
    .nsbi-check label,.nsbi-realignment label { font-weight:700; }
    .nsbi-check input:not([type=checkbox]),.nsbi-check select,.nsbi-realignment select { box-sizing:border-box; width:100%; min-height:42px; padding:8px 10px; font:inherit; border:1px solid currentColor; border-radius:7px; background:#fff; color:#172b36; }
    .nsbi-check button { width:100%; min-height:42px; padding:9px 12px; font:inherit; font-weight:700; border:1px solid currentColor; border-radius:7px; background:#f5f5ee; color:#172b36; cursor:pointer; }
    .nsbi-check button.nsbi-primary { background:#16486b; color:#fff; border-color:#16486b; }
    .nsbi-check button:disabled { opacity:.55; cursor:not-allowed; }
    .nsbi-options { border:1px solid currentColor; border-radius:7px; padding:9px; }
    .nsbi-options summary { font-weight:700; cursor:pointer; }
    .nsbi-abilities { margin-bottom:10px; }
    .nsbi-ability-list { display:grid; gap:8px; }
    .nsbi-ability-list:empty { display:none; }
    .nsbi-ability-card { padding:10px; border:1px solid rgba(110,110,110,.4); border-radius:6px; }
    .nsbi-ability-card strong,.nsbi-ability-card small { display:block; }
    .nsbi-ability-card small { margin-top:3px; opacity:.8; }
    .nsbi-ability-card p { margin:6px 0 0; white-space:pre-wrap; overflow-wrap:anywhere; }
    .nsbi-options[open] > :not(summary) { margin-top:8px; }
    .nsbi-options label { display:block; }
    .nsbi-options .nsbi-check-choice { display:flex; gap:8px; align-items:center; font-weight:500; }
    .nsbi-check-choice input { width:auto!important; min-height:0!important; accent-color:#16486b; margin:0; }
    #castCheckCancel { margin-top:6px; background:transparent; color:inherit; }
    .nsbi-check p { margin:8px 0; }
    .nsbi-status { padding:8px 10px; background:#fff0dc; color:#773b00; font-weight:800; border-radius:6px; }
    .nsbi-status[data-success="true"] { background:#e0f3e5; color:#14542e; }
    .nsbi-balance { font-weight:700; }
    .nsbi-effects { font-weight:600; }
    .nsbi-message:empty { display:none; }
    .nsbi-realignment { display:grid; text-align:left; gap:8px; margin:14px 0; }
    #realignmentModal .realignment-card { max-height:calc(100dvh - 40px); overflow:auto; box-sizing:border-box; }
  `;
  document.head.appendChild(style);
  byId('castCheckSetup').addEventListener('submit', event => {
    event.preventDefault();
    rollActiveCastCheck();
  });
  byId('castCheckMode').addEventListener('change', () => {
    syncCastRollMode();
    renderCastCheck();
  });
  byId('castCheckBoost').addEventListener('change', event => setCastCheckBoost(event.target.value));
  for(const [id,field] of [['castCheckAbilityDC','dc'],['castCheckAbilityModifier','abilityModifier'],['castCheckAbilityCost','abilityCost']]){
    byId(id).addEventListener('change', event => setCastAbilityAdjustment(field,event.target.value));
  }
  for(const [id,field] of [['castCheckAbilitySuccess','abilitySuccess'],['castCheckAbilityNoExhaustion','abilityNoExhaustion']]){
    byId(id).addEventListener('change', event => setCastAbilityAdjustment(field,event.target.checked));
  }
  byId('castCheckUseReplacement').addEventListener('click', () => replaceCastRoll(byId('castCheckReplacement').value));
  byId('castCheckReroll').addEventListener('click', rerollCastAbility);
  byId('castCheckAbilityEureka').addEventListener('click', applyCastAbilityEureka);
  byId('castCheckCancel').addEventListener('click', cancelCastCheck);
  byId('castCheckMeetDC').addEventListener('click', () => {
    const c = activeCastCheck;
    if(c) setCastCheckBoost(castCheckNeeded(c));
  });
  byId('castCheckForce').addEventListener('click', forceActiveCastEureka);
  byId('castCheckResolve').addEventListener('click', resolveActiveCastCheck);
  byId('castCheckDone').addEventListener('click', closeRollModal);
}


/* =====================================================
   MODAL HELPERS
   ===================================================== */

function openModal(id){

  const modal =
    byId(id);

  if(!modal){
    return;
  }


  modal.classList.add(
    'open'
  );

  modal.setAttribute(
    'aria-hidden',
    'false'
  );

}


function closeModal(id){

  const modal =
    byId(id);

  if(!modal){
    return;
  }


  modal.classList.remove(
    'open'
  );

  modal.setAttribute(
    'aria-hidden',
    'true'
  );

}


/* =====================================================
   ABILITY HELPERS
   ===================================================== */

function getAbilityForLink(
  link
){

  return abilityCatalog.find(
    ability =>
      ability.id ===
      link.ability_id
  );

}


function getSelectedAbilityIds(){

  return new Set(
    currentAbilityLinks.map(
      link =>
        link.ability_id
    )
  );

}


/* =====================================================
   RENDER SELECTED ABILITIES
   ===================================================== */

function renderAbilities(){
  if(activeCastCheck) renderRelevantCastAbilities(activeCastCheck.skill);

  const grid =
    byId(
      'characterAbilitiesGrid'
    );

  if(!grid){
    return;
  }


  if(!currentAbilityLinks.length){

    grid.innerHTML = `
      <div class="character-empty">
        No abilities selected yet.
      </div>
    `;

    return;

  }


  grid.innerHTML =

    currentAbilityLinks.map(
      link => {

        const ability =
          getAbilityForLink(
            link
          );


        if(!ability){
          return '';
        }


        return `

          <article
            class="character-ability-card"
            data-link-id="${link.id}"
          >


            <div class="ability-card-heading">

              <strong>
                ${ability.name}
              </strong>

              <span class="character-ability-category">
                ${ability.category}
              </span>

            </div>


            <p>
              ${ability.description}
            </p>


            ${
              link.chosen_skill
                ? `
                    <div class="ability-detail">
                      Chosen Skill:
                      <strong>
                        ${link.chosen_skill}
                      </strong>
                    </div>
                  `
                : ''
            }


            ${
              link.level_selected
                ? `
                    <div class="ability-detail">
                      Selected at Level
                      <strong>
                        ${link.level_selected}
                      </strong>
                    </div>
                  `
                : ''
            }


            <div class="ability-actions">

              <button
                type="button"
                data-ability-action="edit"
                data-link-id="${link.id}"
              >
                Edit
              </button>


              <button
                type="button"
                data-ability-action="remove"
                data-link-id="${link.id}"
              >
                Remove
              </button>

            </div>


          </article>

        `;

      }

    ).join('');

}


/* =====================================================
   ABILITY CATALOG
   ===================================================== */

function renderAbilityCatalog(
  searchText = ''
){

  const catalog =
    byId(
      'abilityCatalogList'
    );

  if(!catalog){
    return;
  }


  const selectedIds =
    getSelectedAbilityIds();


  const search =
    searchText
      .trim()
      .toLowerCase();


  const filtered =
    abilityCatalog.filter(
      ability => {

        const searchable =
          `
            ${ability.name}
            ${ability.category}
            ${ability.description}
          `
          .toLowerCase();


        return (
          !search ||
          searchable.includes(
            search
          )
        );

      }
    );


  if(!filtered.length){

    catalog.innerHTML = `
      <div class="character-empty">
        No abilities match your search.
      </div>
    `;

    return;

  }


  catalog.innerHTML =

    filtered.map(
      ability => {

        const selected =
          selectedIds.has(
            ability.id
          );


        return `

          <article class="ability-catalog-card">


            <div class="ability-card-heading">

              <strong>
                ${ability.name}
              </strong>

              <span class="character-ability-category">
                ${ability.category}
              </span>

            </div>


            <p>
              ${ability.description}
            </p>


            <button
              type="button"
              data-catalog-add="${ability.id}"
              ${selected ? 'disabled' : ''}
            >

              ${
                selected
                  ? 'Already Added'
                  : 'Add Ability'
              }

            </button>


          </article>

        `;

      }

    ).join('');

}


/* =====================================================
   OPEN ABILITY CATALOG
   ===================================================== */

function openAbilityCatalog(){

  const search =
    byId(
      'abilitySearchInput'
    );


  if(search){

    search.value =
      '';

  }


  renderAbilityCatalog();

  openModal(
    'abilityCatalogModal'
  );

}


/* =====================================================
   ADD ABILITY
   ===================================================== */

async function addAbility(
  abilityId
){

  if(!currentCharacter){
    return;
  }


  const existing =
    currentAbilityLinks.find(
      link =>
        link.ability_id ===
        abilityId
    );


  if(existing){
    return;
  }


  try{

    const inserted =
      await supabasePost(
        'character_abilities',
        {
          character_id:
            currentCharacter.id,

          ability_id:
            abilityId,

          chosen_skill:
            null,

          level_selected:
            currentCharacter.level ?? null
        }
      );


    if(!inserted[0]){

      throw new Error(
        'Supabase did not return the new ability selection.'
      );

    }


    currentAbilityLinks.push(
      inserted[0]
    );


    renderAbilities();

    renderAbilityCatalog(
      byId('abilitySearchInput')?.value ||
      ''
    );

  }
  catch(error){

    showError(
      'Ability could not be added.',
      error
    );

  }

}


/* =====================================================
   OPEN ABILITY EDITOR
   ===================================================== */

function openAbilityEditor(
  linkId
){

  const link =
    currentAbilityLinks.find(
      item =>
        item.id === linkId
    );


  if(!link){
    return;
  }


  const ability =
    getAbilityForLink(
      link
    );


  if(!ability){
    return;
  }


  abilityBeingEdited =
    link;


  const title =
    byId(
      'abilityEditName'
    );

  if(title){

    title.textContent =
      ability.name;

  }


  const description =
    byId(
      'abilityEditDescription'
    );

  if(description){

    description.textContent =
      ability.description;

  }


  const skill =
    byId(
      'abilityEditSkill'
    );

  if(skill){

    skill.value =
      link.chosen_skill ||
      '';

  }


  const level =
    byId(
      'abilityEditLevel'
    );

  if(level){

    level.value =
      link.level_selected ||
      currentCharacter?.level ||
      '';

  }


  openModal(
    'abilityEditModal'
  );

}


/* =====================================================
   SAVE ABILITY EDIT
   ===================================================== */

async function saveAbilityEdit(){

  if(!abilityBeingEdited){
    return;
  }


  const skill =
    byId(
      'abilityEditSkill'
    )?.value.trim() ||
    null;


  const levelInput =
    byId(
      'abilityEditLevel'
    )?.value;


  const level =
    levelInput
      ? numberValue(
          levelInput,
          null
        )
      : null;


  try{

    const updated =
      await supabasePatch(
        `character_abilities?id=eq.${abilityBeingEdited.id}`,
        {
          chosen_skill:
            skill,

          level_selected:
            level
        }
      );


    abilityBeingEdited.chosen_skill =
      updated[0]?.chosen_skill ??
      skill;


    abilityBeingEdited.level_selected =
      updated[0]?.level_selected ??
      level;


    renderAbilities();

    closeModal(
      'abilityEditModal'
    );


    abilityBeingEdited =
      null;

  }
  catch(error){

    showError(
      'Ability could not be updated.',
      error
    );

  }

}


/* =====================================================
   REMOVE ABILITY
   ===================================================== */

async function removeAbility(
  linkId
){

  const link =
    currentAbilityLinks.find(
      item =>
        item.id === linkId
    );


  if(!link){
    return;
  }


  const ability =
    getAbilityForLink(
      link
    );


  const confirmed =
    confirm(
      `Remove ${ability?.name || 'this ability'}?`
    );


  if(!confirmed){
    return;
  }


  try{

    await supabaseDelete(
      `character_abilities?id=eq.${linkId}`
    );


    currentAbilityLinks =
      currentAbilityLinks.filter(
        item =>
          item.id !== linkId
      );


    renderAbilities();

    renderAbilityCatalog(
      byId('abilitySearchInput')?.value ||
      ''
    );

  }
  catch(error){

    showError(
      'Ability could not be removed.',
      error
    );

  }

}


/* =====================================================
   INVENTORY DISPLAY
   ===================================================== */

function renderInventory(){

  const grid =
    byId(
      'characterInventoryGrid'
    );

  if(!grid){
    return;
  }


  if(!currentInventory.length){

    grid.innerHTML = `
      <div class="character-empty">
        Inventory is empty.
      </div>
    `;

    return;

  }


  grid.innerHTML =

    currentInventory.map(
      item => `

        <article
          class="character-inventory-card"
          data-item-id="${item.id}"
        >


          <div class="inventory-card-heading">

            <strong>
              ${item.name}
            </strong>

            <span class="inventory-quantity">
              ×${numberValue(
                item.quantity,
                1
              )}
            </span>

          </div>


          <p>
            ${item.description || ''}
          </p>


          <div class="inventory-actions">

            <button
              type="button"
              data-inventory-action="edit"
              data-item-id="${item.id}"
            >
              Edit
            </button>


            <button
              type="button"
              data-inventory-action="remove"
              data-item-id="${item.id}"
            >
              Remove
            </button>

          </div>


        </article>

      `

    ).join('');

}


/* =====================================================
   OPEN NEW INVENTORY ITEM
   ===================================================== */

function openNewInventoryItem(){

  inventoryItemBeingEdited =
    null;


  const title =
    byId(
      'inventoryModalTitle'
    );

  if(title){

    title.textContent =
      'Add Inventory Item';

  }


  const name =
    byId(
      'inventoryItemName'
    );

  if(name){

    name.value =
      '';

  }


  const description =
    byId(
      'inventoryItemDescription'
    );

  if(description){

    description.value =
      '';

  }


  const quantity =
    byId(
      'inventoryItemQuantity'
    );

  if(quantity){

    quantity.value =
      '1';

  }


  openModal(
    'inventoryModal'
  );

}


/* =====================================================
   OPEN INVENTORY EDITOR
   ===================================================== */

function openInventoryEditor(
  itemId
){

  const item =
    currentInventory.find(
      entry =>
        entry.id === itemId
    );


  if(!item){
    return;
  }


  inventoryItemBeingEdited =
    item;


  const title =
    byId(
      'inventoryModalTitle'
    );

  if(title){

    title.textContent =
      'Edit Inventory Item';

  }


  const name =
    byId(
      'inventoryItemName'
    );

  if(name){

    name.value =
      item.name ||
      '';

  }


  const description =
    byId(
      'inventoryItemDescription'
    );

  if(description){

    description.value =
      item.description ||
      '';

  }


  const quantity =
    byId(
      'inventoryItemQuantity'
    );

  if(quantity){

    quantity.value =
      numberValue(
        item.quantity,
        1
      );

  }


  openModal(
    'inventoryModal'
  );

}


/* =====================================================
   SAVE INVENTORY ITEM
   ===================================================== */

async function saveInventoryItem(){

  if(!currentCharacter){
    return;
  }


  const name =
    byId(
      'inventoryItemName'
    )?.value.trim();


  const description =
    byId(
      'inventoryItemDescription'
    )?.value.trim() ||
    '';


  const quantity =
    Math.max(
      1,
      numberValue(
        byId(
          'inventoryItemQuantity'
        )?.value,
        1
      )
    );


  if(!name){

    alert(
      'Please enter an item name.'
    );

    return;

  }


  try{

    if(inventoryItemBeingEdited){

      const updated =
        await supabasePatch(
          `inventory?id=eq.${inventoryItemBeingEdited.id}`,
          {
            name,
            description,
            quantity
          }
        );


      Object.assign(
        inventoryItemBeingEdited,
        updated[0] || {
          name,
          description,
          quantity
        }
      );

    }
    else{

      const inserted =
        await supabasePost(
          'inventory',
          {
            character_id:
              currentCharacter.id,

            name,
            description,
            quantity
          }
        );


      if(!inserted[0]){

        throw new Error(
          'Supabase did not return the new inventory item.'
        );

      }


      currentInventory.push(
        inserted[0]
      );

    }


    renderInventory();

    closeModal(
      'inventoryModal'
    );


    inventoryItemBeingEdited =
      null;

  }
  catch(error){

    showError(
      inventoryItemBeingEdited
        ? 'Inventory item could not be updated.'
        : 'Inventory item could not be added.',
      error
    );

  }

}


/* =====================================================
   REMOVE INVENTORY ITEM
   ===================================================== */

async function removeInventoryItem(
  itemId
){

  const item =
    currentInventory.find(
      entry =>
        entry.id === itemId
    );


  if(!item){
    return;
  }


  const confirmed =
    confirm(
      `Remove ${item.name}?`
    );


  if(!confirmed){
    return;
  }


  try{

    await supabaseDelete(
      `inventory?id=eq.${itemId}`
    );


    currentInventory =
      currentInventory.filter(
        entry =>
          entry.id !== itemId
      );


    renderInventory();

  }
  catch(error){

    showError(
      'Inventory item could not be removed.',
      error
    );

  }

}


/* =====================================================
   LOAD CHARACTER DATA
   ===================================================== */

async function loadCastCharacter(){

  try{

    const characterId =
      document.body.dataset.characterId ||
      sessionStorage.getItem(
        'epcot-active-character-id'
      );


    if(!characterId){

      throw new Error(
        'No active character ID was found.'
      );

    }


    /*
      Load permanent mechanical character record
      by ID, never by character name.
    */

    const characters =
      await supabaseGet(
        `characters?select=*&id=eq.${encodeURIComponent(characterId)}&limit=1`
      );


    if(!characters.length){

      throw new Error(
        'The active character was not returned by Supabase.'
      );

    }


    currentCharacter =
      characters[0];


    /*
      Load Cast identity from Company File.
    */

    const companyProfiles =
      await supabaseGet(
        `company_files?select=*&character_id=eq.${currentCharacter.id}&limit=1`
      );


    currentCharacter.company_profile =
      companyProfiles[0] ||
      null;


    /*
      CHARACTER ABILITIES
    */

    currentAbilityLinks =
      await supabaseGet(
        `character_abilities?select=id,ability_id,chosen_skill,level_selected&character_id=eq.${currentCharacter.id}`
      );


    /*
      ABILITY CATALOG
    */

    abilityCatalog =
      await supabaseGet(
        'abilities?select=id,name,category,description&is_active=eq.true&order=name.asc'
      );


    /*
      INVENTORY
    */

    currentInventory =
      await supabaseGet(
        `inventory?select=id,name,description,quantity&character_id=eq.${currentCharacter.id}&order=name.asc`
      );


    /*
      RENDER PAGE
    */

    renderCharacterHeader();

    renderSkills();

    renderAbilities();

    renderAbilityCatalog();

    renderInventory();


    /*
      REALIGNMENT CHECK
    */

    if(
      numberValue(
        currentCharacter.alignment,
        0
      ) >= MAX_ALIGNMENT
    ){

      openRealignmentWorkflow();

    }

  }
  catch(error){

    console.error(
      'Character load failed:',
      error
    );


    const name =
      byId(
        'sheetCharacterName'
      );


    if(name){

      name.textContent =
        'Character unavailable';

    }


    showError(
      'Character data could not be loaded.',
      error
    );

  }

}

/* =====================================================
   CORE STAT BUTTONS
   ===================================================== */

function connectCoreStatControls(){

  document
    .querySelectorAll(
      '[data-stat-action]'
    )
    .forEach(
      button => {

        button.addEventListener(
          'click',
          () => {

            const stat =
              button.dataset.stat;


            const direction =
              button.dataset.statAction ===
              'increase'
                ? 1
                : -1;


            if(stat === 'level'){

              changeLevel(
                direction
              );

            }


            if(stat === 'alignment'){

              changeAlignment(
                direction
              );

            }


            if(stat === 'exhaustion'){

              changeExhaustion(
                direction
              );

            }

          }

        );

      }

    );

}


/* =====================================================
   SKILL BUTTON EVENTS
   ===================================================== */

function connectSkillButtons(){

  const grid =
    byId(
      'skillsGrid'
    );


  if(!grid){
    return;
  }


  grid.addEventListener(
    'click',
    event => {

      const button =
        event.target.closest(
          'button[data-action]'
        );


      if(!button){
        return;
      }


      const action =
        button.dataset.action;


      const skill =
        button.dataset.skill;


      if(action === 'roll'){

        rollSkill(
          skill
        );

      }


      if(action === 'prepared'){

        preparedAction(
          skill
        );

      }


      if(action === 'increase'){

        changeSkillDie(
          skill,
          1
        );

      }


      if(action === 'decrease'){

        changeSkillDie(
          skill,
          -1
        );

      }

    }

  );

}


/* =====================================================
   ABILITY EVENTS
   ===================================================== */

function connectAbilityControls(){

  const openButton =
    byId(
      'openAbilityCatalogButton'
    );


  if(openButton){

    openButton.addEventListener(
      'click',
      openAbilityCatalog
    );

  }


  const closeCatalog =
    byId(
      'closeAbilityCatalogButton'
    );


  if(closeCatalog){

    closeCatalog.addEventListener(
      'click',
      () =>
        closeModal(
          'abilityCatalogModal'
        )
    );

  }


  const search =
    byId(
      'abilitySearchInput'
    );


  if(search){

    search.addEventListener(
      'input',
      () => {

        renderAbilityCatalog(
          search.value
        );

      }
    );

  }


  const catalog =
    byId(
      'abilityCatalogList'
    );


  if(catalog){

    catalog.addEventListener(
      'click',
      event => {

        const button =
          event.target.closest(
            '[data-catalog-add]'
          );


        if(!button){
          return;
        }


        addAbility(
          button.dataset.catalogAdd
        );

      }

    );

  }


  const selectedGrid =
    byId(
      'characterAbilitiesGrid'
    );


  if(selectedGrid){

    selectedGrid.addEventListener(
      'click',
      event => {

        const button =
          event.target.closest(
            '[data-ability-action]'
          );


        if(!button){
          return;
        }


        const action =
          button.dataset.abilityAction;


        const linkId =
          button.dataset.linkId;


        if(action === 'edit'){

          openAbilityEditor(
            linkId
          );

        }


        if(action === 'remove'){

          removeAbility(
            linkId
          );

        }

      }

    );

  }


  const saveEdit =
    byId(
      'saveAbilityEditButton'
    );


  if(saveEdit){

    saveEdit.addEventListener(
      'click',
      saveAbilityEdit
    );

  }


  const cancelEdit =
    byId(
      'cancelAbilityEditButton'
    );


  if(cancelEdit){

    cancelEdit.addEventListener(
      'click',
      () => {

        abilityBeingEdited =
          null;

        closeModal(
          'abilityEditModal'
        );

      }

    );

  }

}


/* =====================================================
   INVENTORY EVENTS
   ===================================================== */

function connectInventoryControls(){

  const addButton =
    byId(
      'addInventoryButton'
    );


  if(addButton){

    addButton.addEventListener(
      'click',
      openNewInventoryItem
    );

  }


  const grid =
    byId(
      'characterInventoryGrid'
    );


  if(grid){

    grid.addEventListener(
      'click',
      event => {

        const button =
          event.target.closest(
            '[data-inventory-action]'
          );


        if(!button){
          return;
        }


        const action =
          button.dataset.inventoryAction;


        const itemId =
          button.dataset.itemId;


        if(action === 'edit'){

          openInventoryEditor(
            itemId
          );

        }


        if(action === 'remove'){

          removeInventoryItem(
            itemId
          );

        }

      }

    );

  }


  const save =
    byId(
      'saveInventoryButton'
    );


  if(save){

    save.addEventListener(
      'click',
      saveInventoryItem
    );

  }


  const cancel =
    byId(
      'cancelInventoryButton'
    );


  if(cancel){

    cancel.addEventListener(
      'click',
      () => {

        inventoryItemBeingEdited =
          null;

        closeModal(
          'inventoryModal'
        );

      }

    );

  }

}


/* =====================================================
   INSPIRATION EVENT
   ===================================================== */

function connectInspirationControl(){

  const button =
    byId(
      'inspirationButton'
    );


  if(button){

    button.addEventListener(
      'click',
      toggleHeroicInspiration
    );

  }

}


/* =====================================================
   ROLL MODAL EVENTS
   ===================================================== */

function connectRollModal(){

  installCastCheckControls();

  const close =
    byId(
      'rollClose'
    );


  if(close){

    close.addEventListener(
      'click',
      closeRollModal
    );

  }


  const modal =
    byId(
      'rollModal'
    );


  if(modal){

    modal.addEventListener(
      'click',
      event => {

        if(
          event.target === modal
        ){

          closeRollModal();

        }

      }

    );

  }

}


/* =====================================================
   REALIGNMENT EVENT
   ===================================================== */

function connectRealignmentControls(){

  const complete =
    byId(
      'completeRealignmentButton'
    );


  if(complete){

    complete.addEventListener(
      'click',
      completeRealignment
    );

  }

}


/* =====================================================
   GENERIC MODAL BACKDROP CLOSING
   ===================================================== */

function connectModalBackdrops(){

  [
    'abilityCatalogModal',
    'abilityEditModal',
    'inventoryModal'
  ]
  .forEach(
    id => {

      const modal =
        byId(id);


      if(!modal){
        return;
      }


      modal.addEventListener(
        'click',
        event => {

          if(
            event.target === modal
          ){

            closeModal(
              id
            );

          }

        }

      );

    }

  );

}

/* =====================================================
   REALTIME PERFORMANCE RECORD

   Keeps the active Cast Performance Record synchronized
   when the DM changes:
   - Core character stats
   - NSBI skill dice
   - Heroic Inspiration
   - Ability assignments
   - Master ability definitions
   - Inventory
   ===================================================== */

let castCharacterRealtimeClient =
  null;

let castCharacterRealtimeChannel =
  null;

let castCharacterRealtimeTimer =
  null;


function connectCastCharacterRealtime(){

  if(
    !currentCharacter ||
    !window.supabase ||
    !window.supabase.createClient
  ){

    return;

  }


  /*
    Use the same anonymous/public Supabase path
    already used by cast-character.js.
  */

  if(!castCharacterRealtimeClient){

    castCharacterRealtimeClient =
      window.supabase.createClient(
        SUPABASE_URL,
        SUPABASE_KEY
      );

  }


  if(castCharacterRealtimeChannel){

    castCharacterRealtimeClient
      .removeChannel(
        castCharacterRealtimeChannel
      );

  }


  const characterId =
    currentCharacter.id;


  function refreshCastCharacterLive(){

    clearTimeout(
      castCharacterRealtimeTimer
    );


    castCharacterRealtimeTimer =
      setTimeout(
        async () => {

          try{

            await loadCastCharacter();

          }
          catch(error){

            console.error(
              'Live Performance Record refresh failed:',
              error
            );

          }

        },
        150
      );

  }


  castCharacterRealtimeChannel =
    castCharacterRealtimeClient

      .channel(
        `cast-character-live-${characterId}`
      )

      .on(
        'postgres_changes',
        {
          event:'UPDATE',
          schema:'public',
          table:'characters',
          filter:`id=eq.${characterId}`
        },
        refreshCastCharacterLive
      )

      .on(
        'postgres_changes',
        {
          event:'*',
          schema:'public',
          table:'character_abilities',
          filter:`character_id=eq.${characterId}`
        },
        refreshCastCharacterLive
      )

      .on(
        'postgres_changes',
        {
          event:'*',
          schema:'public',
          table:'inventory',
          filter:`character_id=eq.${characterId}`
        },
        refreshCastCharacterLive
      )

      /*
        Ability definitions are global.

        If the DM edits Smile Protocol, for example,
        any player currently displaying it should
        immediately receive the new definition.
      */

      .on(
        'postgres_changes',
        {
          event:'*',
          schema:'public',
          table:'abilities'
        },
        refreshCastCharacterLive
      )

      .subscribe(
        (
          status,
          error
        ) => {

          console.log(
            'Cast Performance realtime status:',
            status
          );


          if(error){

            console.error(
              'Cast Performance realtime error:',
              error
            );

          }

        }
      );

}

/* =====================================================
   INITIALIZE
   ===================================================== */

function initializeCastCharacter(){

  connectCoreStatControls();

  connectSkillButtons();

  connectAbilityControls();

  connectInventoryControls();

  connectInspirationControl();

  connectRollModal();

  connectRealignmentControls();

  connectModalBackdrops();

loadCastCharacter()
  .then(
    connectCastCharacterRealtime
  );

}


/* =====================================================
   START
   ===================================================== */

if(
  document.readyState ===
  'loading'
){

  document.addEventListener(
    'DOMContentLoaded',
    initializeCastCharacter
  );

}
else{

  initializeCastCharacter();

}

/* =====================================================
   DOWNTIME TICKET TRACKER
   CAST PERFORMANCE RECORD

   Stored on:
   characters.downtime_tickets

   Hero Cast and Hero Unbound share the same character,
   so they automatically share Tickets.

   Villain Cast and Villain Unbound do the same.
   ===================================================== */

(function(){

  /* =====================================================
     INSERT TRACKER
     ===================================================== */

  function ensureCastTicketTracker(){

    if(
      document.getElementById(
        'sheetDowntimeTickets'
      )
    ){
      return;
    }


    const characterMeta =
      document.querySelector(
        '#characterView .character-meta'
      );


    if(!characterMeta){
      return;
    }


    const ticketStat =
      document.createElement(
        'span'
      );


    ticketStat.className =
      'character-stat';


    ticketStat.innerHTML = `

      <span class="character-stat-label">
        Tickets
      </span>


      <div class="character-stat-controls">

        <button
          type="button"
          data-ticket-action="decrease"
          aria-label="Spend one Downtime Ticket"
        >
          −
        </button>


        <strong
          id="sheetDowntimeTickets"
        >
          0
        </strong>


        <button
          type="button"
          data-ticket-action="increase"
          aria-label="Add one Downtime Ticket"
        >
          +
        </button>

      </div>

    `;


    characterMeta.appendChild(
      ticketStat
    );


    ticketStat
      .querySelectorAll(
        '[data-ticket-action]'
      )
      .forEach(
        button => {

          button.addEventListener(
            'click',
            async ()=>{

              if(!currentCharacter){
                return;
              }


              const direction =
                button.dataset.ticketAction ===
                'increase'
                  ? 1
                  : -1;


              const current =
                Math.max(
                  0,
                  Number(
                    currentCharacter
                      .downtime_tickets ??
                    0
                  )
                );


              const next =
                Math.max(
                  0,
                  current +
                  direction
                );


              if(
                next === current
              ){
                return;
              }


              button.disabled =
                true;


              try{

                await updateCharacterField(
                  'downtime_tickets',
                  next
                );


                renderCastTickets();

              }
              catch(error){

                showError(
                  'Downtime Tickets could not be updated.',
                  error
                );

              }
              finally{

                button.disabled =
                  false;

              }

            }
          );

        }
      );


    renderCastTickets();

  }


  /* =====================================================
     RENDER
     ===================================================== */

  function renderCastTickets(){

    const value =
      document.getElementById(
        'sheetDowntimeTickets'
      );


    if(
      !value ||
      !currentCharacter
    ){
      return;
    }


    value.textContent =
      String(
        Math.max(
          0,
          Number(
            currentCharacter
              .downtime_tickets ??
            0
          )
        )
      );

  }


  /* =====================================================
     HOOK INTO EXISTING CHARACTER RENDER
     ===================================================== */

  const originalRenderCharacterHeader =
    renderCharacterHeader;


  renderCharacterHeader =
    function(){

      originalRenderCharacterHeader();


      ensureCastTicketTracker();


      renderCastTickets();

    };


  /*
    Also attempt once immediately in case the
    Performance Record markup is already available.
  */

  ensureCastTicketTracker();

})();