const farmSources=[
 {name:"Warden's Judgment",aliases:["Warden's Judgement"],area:"Hidden Laboratory",enemy:"Warden Krieg (phase 2)",slot:"Weapon",reason:"Skeleton-focused weapon; preserve your current pet conversion and summon modifiers.",damage:"Aether",priority:5,url:"https://grimdawn.fandom.com/wiki/Warden%27s_Judgement"},
 {name:"Salazar's Sovereign Blade",familySource:"https://www.grimdawn.com/guide/items/the-hunt-for-loot/",area:"Depraved Sanctuary",enemy:"Salazar, Blade of Ch'thon",slot:"Weapon",reason:"Additional granted summon; compare its scaling and loss of existing weapon modifiers.",gate:"Sanctuary access required.",priority:2,url:"https://grimdawn.fandom.com/wiki/Salazar%27s_Sovereign_Blade"},
 {name:"Halion's Crest",area:"Hanneffy Mine",enemy:"Halion",slot:"Medal",reason:"Hellhound support candidate; compare actual pet and defensive bonuses.",priority:3,url:"https://forums.crateentertainment.com/t/list-of-mi-locations-updated-for-fangs-of-asterkarn/125553"},
 {name:"Spectral Crown",area:"Bone Pit (Blood Grove)",enemy:"Wraith of Sorrows",slot:"Head",reason:"Skeleton support candidate; inspect skill modifiers on the available tier.",priority:5,url:"https://grimdawn.fandom.com/wiki/Spectral_Crown"},
 {name:"Zaria's Pendant",area:"Darkvale Village",enemy:"Zaria, the Carver",slot:"Amulet",reason:"Hellhound support candidate; compare against current amulet.",priority:3,url:"https://note.com/yoshioka_knock/n/n89161f6ae152?hl=en"},
 {name:"Bloodsworn Signet",area:"Darkvale Gate",enemy:"Thall'Nosh (phase 2 after Karroz)",slot:"Ring",reason:"Pet-oriented ring candidate; check actual rolled bonuses and player resistances.",priority:4,url:"https://note.com/yoshioka_knock/n/n89161f6ae152?hl=en"},
 {name:"Death-Watcher Pendant",routeNote:"Master Ravok has an audited direct pendant-table reference. His proxies require hostile Death’s Vigil standing; faction and placed encounter access are unresolved. Archon Barthollem has a different direct weapon table; the Tomb is not an equivalent confirmed pendant route.",area:"Fort Haron",enemy:"Master Ravok",slot:"Amulet",reason:"Alternate pet amulet candidate; inspect bonuses before replacing existing gear.",priority:3,url:"https://forums.crateentertainment.com/t/list-of-mi-locations-updated-for-fangs-of-asterkarn/125553"}
];
// Small static acquisition identity subset from the independent 1.3.1.2 audit.
// Not a live database validation, enemy level range, loot probability or access verdict.
const farmAuditedSources=[
 ['records/creatures/enemies/boss&quest/warden02.dbr','lootRightHandItem1','records/items/loottables/weapons/tdyn_blunt1h_b01_warden.dbr','gearweapons/blunt1h/b001','_bluntb','|b|c|d|e|f'],
 ['records/creatures/enemies/boss&quest/cultistdungeon_sectleader.dbr','lootRightHandItem1','records/items/loottables/weapons/tdyn_sword1h_b01_salazar.dbr','gearweapons/swords1h/b001','_sword','|b|c|d|e|f'],
 ['records/creatures/enemies/boss&quest/banditminiboss_mine02.dbr','lootMisc2Item1','records/items/loottables/gearaccessories/tdyn_medal_b12_halion.dbr','gearaccessories/medals/b012','_medal','a|b|c|d|e|f'],
 ['records/creatures/enemies/boss&quest/ghost_maninneed_01.dbr','lootMisc2Item1','records/items/loottables/gearhead/tdyn_head_b06_spectralcrown.dbr','gearhead/b015','_head','a|b|c|d|e'],
 ['records/creatures/enemies/boss&quest/cultist_captain_02.dbr','lootMisc2Item1','records/items/loottables/gearaccessories/tdyn_necklace_b04_zaria.dbr','gearaccessories/necklaces/b004','_necklace','a|b|c|d|e'],
 ['records/creatures/enemies/boss&quest/cultist_chthonianmonstrosity.dbr','lootFinger1Item1','records/items/loottables/gearaccessories/tdyn_ring_b04_cultist.dbr','gearaccessories/rings/b005','_ring','a|b|c|d|e'],
 ['records/creatures/enemies/faction/necro_boss01.dbr','lootMisc2Item1','records/items/loottables/gearaccessories/tdyn_necklace_b02_orderdeathvigil.dbr','gearaccessories/necklaces/b002','_necklace','a|b|c|d|e']
];
function farmAuditedSource(n,record){
 const row=farmAuditedSources[n];if(!row)return null;
 const [enemy,field,table,prefix,suffix,variants]=row;
 const index=variants.split('|').findIndex(v=>'records/items/'+prefix+v+suffix+'.dbr'===record);
 return index<0?null:{enemy,field,table,itemField:'lootName'+(index+1),record,version:'1.3.1.2 audit'};
}
function farmSourceAuditMarkup(r){
 if(!r.base)return '';
 const x=farmAuditedSource(r.n,r.base.record);
 if(!x)return '<p class="muted">Exact tier not covered by the static acquisition audit. Check local reference chains.</p>';
 return '<details class="farm-audited-source"><summary>Audited enemy → table → exact tier</summary><p>'+esc(x.version)+' · static record relationship, not a live drop verdict.</p><p>'+esc(x.enemy+' · '+x.field)+'</p><p>'+esc(x.table+' · '+x.itemField)+'</p><p>'+esc(x.record)+'</p><p>Encounter availability, current installed version and exact drop eligibility still require confirmation.</p></details>';
}
function farmKey(){return 'dawndesk-farm-v1:'+String(S?.data?.character?.name||'')}
let farmFilter='All',farmVariants=[],farmQuery='',farmAreaFilter='All',farmSlotFilter='All',farmTrackedOnly=false,farmAccessibleOnly=false,farmUiIdentity=null;
function farmAccessState(raw){
 const difficulties=['Normal','Elite','Ultimate'];
 const result={};
 if(raw===null||raw==='')return {ok:true,value:result};
 try{const v=JSON.parse(raw);
 if(!v||typeof v!=='object'||Array.isArray(v))return {ok:false,value:result};
 if(v.difficulty!==undefined){if(![...difficulties,'Veteran'].includes(v.difficulty))return {ok:false,value:{}};result.difficulty=v.difficulty}
 for(const k of difficulties){
 if(v[k]===undefined)continue;
 if(!v[k]||typeof v[k]!=='object'||Array.isArray(v[k]))return {ok:false,value:{}};
 if(Object.entries(v[k]).some(([area,on])=>!area||typeof on!=='boolean'))return {ok:false,value:{}};
 result[k]=Object.fromEntries(Object.entries(v[k]));
 }
 return {ok:true,value:result};
 }catch(e){return {ok:false,value:{}}}
}
function readFarmAccessState(){try{return farmAccessState(localStorage.getItem(farmKey()))}catch(e){return {ok:false,value:{}}}}
function farmAccess(){
 const a=readFarmAccessState().value;
 if(!a.difficulty){
  const raw=S?.data?.character?.difficulty,name=typeof raw==='string'?raw:raw?.name;
  if(typeof name==='string'){const selected=['Normal','Veteran','Elite','Ultimate'].find(x=>x.toLowerCase()===name.trim().toLowerCase());if(selected)a.difficulty=selected}
 }
 return a;
}
function farmCampaignName(difficulty){return difficulty==='Veteran'?'Normal':['Normal','Elite','Ultimate'].includes(difficulty)?difficulty:null}
function farmQuestEvidence(d,difficulty){
 const e=d?.questEvidence,mode=farmCampaignName(difficulty),q=e?.difficulties?.[mode];
 if(!mode||e?.schema!==1||e.source!=='gd-edit GDD decoder'||!q||typeof q.status!=='string')return null;
 if(q.status!=='Read')return {status:q.status,questCount:null,taskCount:null,tokenCount:null,tokens:[],curated:[]};
 if(!Number.isSafeInteger(q.questCount)||q.questCount<0||q.questCount>4096||!Number.isSafeInteger(q.taskCount)||q.taskCount<0||q.taskCount>32768||!Number.isSafeInteger(q.tokenCount)||q.tokenCount<0||q.tokenCount>4096||!Array.isArray(q.tokens)||q.tokens.length>q.tokenCount||q.tokens.some(x=>typeof x!=='string'||x.length>512)||!Array.isArray(q.curated)||q.curated.length>3)return null;
 const curated=q.curated.filter(x=>x&&Number.isSafeInteger(x.uid)&&typeof x.title==='string'&&typeof x.record==='string'&&Array.isArray(x.tasks)&&x.tasks.length<=32&&x.tasks.every(t=>t&&Number.isSafeInteger(t.uid)&&typeof t.title==='string'&&Number.isSafeInteger(t.rawState)&&Number.isSafeInteger(t.rawWasInProgress)&&Number.isSafeInteger(t.rawPointRewardComplete)));
 return {...q,curated};
}
function farmQuestRouteNote(d,area,difficulty){
 const q=farmQuestEvidence(d,difficulty);
 if(q?.status!=='Read')return '';
 const id={'Hidden Laboratory':-701378048,'Darkvale Gate':437479872,'Bone Pit (Blood Grove)':2073167232}[area];
 const found=q.curated.filter(x=>x.uid===id);
 if(found.length!==1)return '';
 const x=found[0];
 if(area==='Hidden Laboratory'&&q.tokens.includes('WARDEN_SLAIN')&&x.tasks.some(t=>t.uid===-1982819840&&t.rawState===3&&t.rawPointRewardComplete===1))return 'Saved WARDEN_SLAIN token and matching raw kill task support historical Warden progression only.';
 return 'Saved quest identity: '+x.title+'. Raw task states do not establish current entrance or encounter access.';
}
function farmGateName(value){
 return typeof value==='string'?value.normalize('NFKC').toLowerCase().replace(/[’']/g,'').replace(/(?:\s+rift\s*gate|\s+rift)$/,'').replace(/^the\s+/,'').replace(/[^a-z0-9]/g,''):'';
}
function farmCampaignList(d,difficulty,kind='gates'){
 const mode=farmCampaignName(difficulty);if(!mode)return null;
 const evidence=d?.campaignEvidence,raw=evidence?.difficulties?.[mode]?.[kind];
 if(evidence?.schema!==1||evidence.source!=='gd-edit exact show paths'||raw?.available!==true||!Array.isArray(raw.values)||raw.values.length>4096||!Number.isInteger(raw.count)||raw.count<0||raw.count>4096||!Number.isInteger(raw.unresolved)||raw.unresolved<0||raw.unresolved+raw.values.length>raw.count||raw.values.some(x=>typeof x!=='string'||x.length>200))return null;
 return raw;
}
function farmAreaEvidence(d,area,difficulty,manual){
 const raw=farmCampaignList(d,difficulty),gates=raw?.values||[],lookup=new Map(gates.map(g=>[farmGateName(g),g]));
 // Direct riftgate evidence is stronger than a nearby travel anchor. Quest entrances are never unlocked by proximity alone.
 const rules={
  'Hidden Laboratory':{direct:["Hidden Laboratory","Warden's Laboratory","Warden's Lab"]},
  'Darkvale Gate':{direct:['Darkvale Gate']},
  'Hanneffy Mine':{near:['Old Arkovia'],gate:'Entrance route needs confirmation'},
  'Depraved Sanctuary':{near:['Burrwitch Outskirts'],gate:'Strange Key / locked entrance needs confirmation'},
  'Bone Pit (Blood Grove)':{near:['The Blood Grove','Blood Grove'],gate:'A Stranger in Need quest entrance and encounter need confirmation'},
  'Darkvale Village':{near:['Darkvale Gate'],gate:'Village route and encounter need confirmation'},
  'Fort Haron':{near:['The Blood Grove','Blood Grove'],gate:'Conflicting encounter source needs confirmation'}
 };
 const rule=rules[area],match=list=>(list||[]).map(farmGateName).find(k=>lookup.has(k));
 const direct=match(rule?.direct),near=match(rule?.near);
 const mode=farmCampaignName(difficulty);
 const auto=direct?{open:true,label:'Saved destination riftgate',gate:lookup.get(direct)}:near?{open:false,label:'Nearby riftgate unlocked',gate:lookup.get(near),note:rule.gate}: {open:false,label:!mode?'Select a campaign difficulty':!raw?'Save evidence unavailable':raw.count===0?'Saved riftgate list is empty':raw.unresolved>0?'No matching named riftgate; unresolved identities remain':'No matching riftgate evidence',gate:null};
 auto.questNote=farmQuestRouteNote(d,area,difficulty);
 auto.count=raw?.count??null;auto.unresolved=raw?.unresolved??null;
 if(!mode)return {...auto,manual:false};
 if(typeof manual==='boolean')return {...auto,open:manual,label:manual?'Manual: accessible':'Manual: not accessible',autoLabel:auto.label,manual:true};
 return {...auto,manual:false};
}
function farmSetAreaMode(n,mode){
 if(!Number.isInteger(n)||!farmSources[n]||!['Auto','Accessible','Not accessible'].includes(mode))return;
 farmSaveAccess(a=>{const key=farmCampaignName(a.difficulty||farmAccess().difficulty);if(!key)throw Error('Select a campaign difficulty first');const areas={...(a[key]||{})};if(mode==='Auto')delete areas[farmSources[n].area];else areas[farmSources[n].area]=mode==='Accessible';a[key]=areas});render();
}
function farmUseReportedDifficulty(){
 farmSaveAccess(a=>{delete a.difficulty});render();
}
function farmSaveAccess(change){
 const state=readFarmAccessState();
 if(!state.ok){alert('Saved farming access is unreadable. Existing data was not overwritten.');return false}
 try{change(state.value);localStorage.setItem(farmKey(),JSON.stringify(state.value));return true}catch(e){alert('Could not save farming access.');return false}
}
function farmDifficulty(v){if(v==='Unknown'){farmUseReportedDifficulty();return}if(!['Normal','Veteran','Elite','Ultimate'].includes(v))return;farmSaveAccess(a=>{a.difficulty=v});render()}
function farmToggle(n,on){if(typeof on!=='boolean')return;farmSetAreaMode(n,on?'Accessible':'Not accessible')}
function farmName(s){return cleanGameName(s).toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9]/g,'')}
function farmMatches(x,name){const a=[x.name,...(x.aliases||[])].map(farmName);return a.some(k=>farmName(name)===k)}
function farmSlot(x){return x.slot==='Weapon'?null:x.slot}
function farmOwnership(x,variants,d){
 const paths=new Set(variants.map(v=>itemRecordKey(v.record)).filter(Boolean));
 const all=[...(d.equipment||[]).map(i=>({i,equipped:true})),...(S.inventory||[]).map(i=>({i,equipped:false}))];
 return all.map(o=>{
 const key=itemRecordKey(o.i.fields?.basename||o.i.basename),exact=paths.has(key);
 const named=[x.name,...(x.aliases||[])].some(k=>farmName(o.i.name).includes(farmName(k)));
 if(!exact&&!named)return null;
 const v=variants.find(v=>itemRecordKey(v.record)===key);
 return {...o,exact,level:v?.level??null,key};
 }).filter(Boolean);
}
function farmingCombatReview(base,current,protectedCount,exactOwned,triggerCount=0){
 const issues=[];
 if(!base)issues.push('Exact eligible tier unresolved');
 if(current.length!==1)issues.push('Current equipment slot not uniquely matched');
 if(protectedCount>0)issues.push('Current gear has protected mechanics; preserve summon capacity, grants and modifiers until compared');
 if(triggerCount>0)issues.push('Current gear reports conditional triggers; compare effect identity, binding and cooldown before replacing');
 if(exactOwned)issues.push('Matching tier already owned; roll differences are unknown');
 if(base)issues.push('Indexed base item is not a rolled alternative character report');
 issues.push('Effective combat inputs are unverified');
 return {status:'Evidence review only',rank:null,issues};
}
function farmMatchedRollRows(current,alternative){
 if(!current?.readable||!alternative?.readable)return [];
 const rows=[];
 for(const [key,a] of alternative.map){
 const b=current.map.get(key);
 if(!b||!Number.isFinite(a.value)||!Number.isFinite(b.value))continue;
 rows.push({label:a.label,scope:a.scope,unit:a.unit,before:b.value,after:a.value,delta:a.value-b.value});
 }
 return rows.sort((a,b)=>Number(b.scope==='pet')-Number(a.scope==='pet')||Math.abs(b.delta)-Math.abs(a.delta)||a.label.localeCompare(b.label));
}
function farmRollTradeoffs(current,alternative){
 if(!current?.readable||!alternative?.readable)return {status:'Incomplete tooltip',gains:[],losses:[],unmatched:[],mechanics:[],triggers:[]};
 const rows=farmMatchedRollRows(current,alternative);
 const important=r=>r.scope==='pet'||/^(?:to |.*resistance|health|defensive ability)/i.test(r.label);
 const gains=rows.filter(r=>important(r)&&r.delta>0),losses=rows.filter(r=>important(r)&&r.delta<0);
 const unmatched=[];
 for(const [k,r] of current.map)if(important(r)&&!alternative.map.has(k))unmatched.push({...r,side:'Equipped only'});
 for(const [k,r] of alternative.map)if(important(r)&&!current.map.has(k))unmatched.push({...r,side:'Alternative only'});
 const mechanics=protectedMechanics(current).map(m=>({...m,matched:alternative.mechanics.some(a=>a.key===m.key)}));
 const triggers=current.triggers||[];
 return {status:losses.length||mechanics.length||triggers.length?'Review trade-offs':gains.length?'Reported gains; impact unverified':'No demonstrated gain',gains,losses,unmatched,mechanics,triggers};
}
function farmTradeoffMarkup(x){
 const stat=r=>esc(r.label+' · '+(r.delta>0?'+':'')+Number(r.delta.toFixed(2))+(r.unit==='%'?' pp':r.unit));
 return '<div class="farm-tradeoff"><strong>'+esc(x.status)+'</strong>'+
 (x.gains.length?'<h5>Reported increases</h5>'+x.gains.map(r=>'<p class="good">'+stat(r)+'</p>').join(''):'')+
 (x.losses.length?'<h5>Reported decreases</h5>'+x.losses.map(r=>'<p class="bad">'+stat(r)+'</p>').join(''):'')+
 (x.unmatched.length?'<details><summary>Unmatched bonuses · '+x.unmatched.length+'</summary>'+x.unmatched.map(r=>'<p>'+esc(r.side+' · '+r.scope+' · '+r.label+' '+r.value+r.unit)+'</p>').join('')+'<p>Not assumed gained or lost; missing values are not zero.</p></details>':'')+
 (x.mechanics.length?'<h5>Protected mechanics</h5>'+x.mechanics.map(m=>'<p class="warn">'+esc(m.name+' · '+m.line+' · '+(m.matched?'matching text; equivalence unverified':'no matching reported text'))+'</p>').join(''):'')+
 (x.triggers.length?'<p class="warn">Current gear has '+x.triggers.length+' reported conditional triggers; activation and replacement impact unresolved.</p>':'')+'</div>';
}
function farmWeaponHands(base){
 const kind=String(base?.kind||base?.stats?.Class||base?.stats?.class||'').trim(),path=String(base?.record||'').toLowerCase().replace(/\\/g,'/');
 const values=new Set();
 if(/2h(?:$|_)|two[- ]handed/i.test(kind))values.add(2);
 if(/1h(?:$|_)|one[- ]handed/i.test(kind)||/^WeaponMelee_(?:Dagger|Mace|Sword|Axe|Scepter)$/i.test(kind))values.add(1);
 const p=path.match(/\/gearweapons\/(?:swords|blunt|axes|guns|ranged|melee)([12])h\//);
 if(p)values.add(Number(p[1]));
 return values.size===1?[...values][0]:null;
}
function farmReplacementSet(x,base,equipment){
 const items=Array.isArray(equipment)?equipment:[];
 if(x.slot!=='Weapon')return {items:items.filter(e=>e.slot===x.slot),hands:null,complete:true};
 const hands=farmWeaponHands(base);
 return {items:items.filter(e=>e.slot==='Weapon'||hands!==1&&e.slot==='Off-hand'),hands,complete:hands!==null};
}
function farmCompareMarkup(r,d){
 const replacement=farmReplacementSet(r.x,r.base,d.equipment),current=replacement.items;
 const details=r.base?baseDetails(r.base):null;
 const weaponWarning=r.x.slot==='Weapon'?'<p class="muted">'+(replacement.hands===2?'Two-handed replacement: both current hands are at risk; individual numeric comparisons withheld.':replacement.hands===1?'Main-hand comparison only; dual-wield and attribute eligibility remain unchecked.':'Weapon handedness unresolved: both current hands shown as potential losses; numeric comparisons withheld.')+'</p>':'';
 const rolls=(r.x.slot==='Weapon'&&replacement.hands!==1?[]:r.owned).filter(o=>o.exact&&!o.equipped&&r.base&&o.key===itemRecordKey(r.base.record)&&cleanRolledText(o.i.rolledTooltip));
 const statRows=map=>[...map.values()].filter(s=>s.scope==='pet'||buildRelevant(s,buildFocus,buildDamage,buildSkill)).slice(0,12);
 const show=s=>esc(s.label+' · '+s.value+s.unit);
 return '<details class="farm-compare" data-farm-state="compare:'+esc(r.base?.record||r.x.name||r.x.slot)+'"><summary>Compare with equipped gear</summary>'+weaponWarning+'<p class="muted">Indexed base bonuses are not a future rolled item. Numerical changes below use only actual owned rolls with matching reported bonuses.</p><div class="farm-compare-grid"><section><h4>Currently equipped</h4>'+(current.length?current.map(e=>{const evidence=loadoutEvidence(comparisonText(e));return '<p><strong>'+esc(e.name)+' · '+esc(e.slot)+'</strong></p>'+statRows(evidence.map).map(s=>'<p>'+show(s)+'</p>').join('')+protectedMechanics(evidence).map(m=>'<p class="warn">Protect: '+esc(m.name+' · '+m.line)+'</p>').join('')+(!evidence.readable?'<p class="muted">Complete rolled tooltip unavailable.</p>':'')}).join(''):'<p>Slot not resolved.</p>')+'</section><section><h4>Farming target · base record</h4>'+(details?'<p><strong>'+esc(r.base.name)+'</strong></p>'+details.skills.map(s=>'<p>'+esc(s)+'</p>').join('')+details.rows.slice(0,12).map(s=>'<p>'+esc(s.label+' · '+s.value)+'</p>').join('')+'<p class="muted">Affixes, linked effects and component bonuses may change the outcome.</p>':'<p>Exact eligible tier unresolved.</p>')+'</section></div>'+rolls.slice(0,3).map(o=>'<details><summary>Owned roll: '+esc(o.i.name)+'</summary>'+current.map(e=>{const currentEvidence=loadoutEvidence(comparisonText(e)),alternativeEvidence=loadoutEvidence(o.i.rolledTooltip),rows=farmMatchedRollRows(currentEvidence,alternativeEvidence);return '<p>Against '+esc(e.name)+'</p>'+farmTradeoffMarkup(farmRollTradeoffs(currentEvidence,alternativeEvidence))+(rows.length?'<div class="table-scroll"><table><thead><tr><th>Bonus</th><th>Equipped</th><th>Owned</th><th>Change</th></tr></thead><tbody>'+rows.map(s=>'<tr><td>'+esc(s.scope+' · '+s.label)+'</td><td>'+esc(s.before+s.unit)+'</td><td>'+esc(s.after+s.unit)+'</td><td>'+esc((s.delta>0?'+':'')+Number(s.delta.toFixed(2))+(s.unit==='%'?' pp':s.unit))+'</td></tr>').join('')+'</tbody></table></div>':'<p>No matching unambiguous numeric bonuses.</p>')}).join('')+'</details>').join('')+'<p class="muted">No automatic upgrade verdict: unmatched bonuses, slot choice, set bonuses and effective combat impact remain unresolved.</p></details>';
}
function farmReview(x,base,d,owned){
 const current=farmReplacementSet(x,base,d.equipment).items;
 const lines=[];
 let score=x.priority+(x.damage===buildDamage?2:0);
 if(base){
 const details=baseDetails(base),refs=details.skills||[];
 if(buildSkill.trim()&&refs.some(r=>String(r).toLowerCase().includes(buildSkill.toLowerCase()))){score+=4;lines.push('Indexed target skill rank reference');}
 if(Object.keys(base.stats||{}).some(k=>/^petBonusName/.test(k))){score+=2;lines.push('Indexed pet bonus reference');}
 if((base.linkedEffects||[]).some(l=>/^itemSkillName/.test(l.field)&&l.stats&&Object.keys(l.stats).length))lines.push('Indexed granted effect — scaling still needs review');
 }
 const currentEvidence=current.map(e=>loadoutEvidence(comparisonText(e)));
 const deficits=(d.resistances||[]).filter(r=>r.name!=='Physical'&&r.shown!=null&&r.cap!=null&&Number.isFinite(Number(r.shown))&&Number.isFinite(Number(r.cap))&&Number(r.shown)<Number(r.cap)).sort((a,b)=>(b.cap-b.shown)-(a.cap-a.shown)).slice(0,4);
 if(deficits.length)lines.push('Protect current defenses: '+deficits.map(r=>r.name+' '+r.shown+'/'+r.cap+'%').join(' · ')+'; no base-only resistance delta assumed.');
 if(x.slot==='Ring'&&current.length>1)lines.push('Compare both equipped ring slots separately; no automatic replacement slot.');
 const protectedCount=currentEvidence.filter(e=>protectedMechanics(e).length).length;
 const triggerCount=currentEvidence.reduce((n,e)=>n+e.triggers.length,0);
 if(current.length){
 lines.push('Compare with '+current.map(e=>e.name).join(' / '));
 if(protectedCount){
 lines.push('Current gear contains protected build mechanics; verify before replacing');score-=3;
 }
 }else lines.push('No exact current slot match; inspect manually');
 if(triggerCount)lines.push('Current gear has '+triggerCount+' reported conditional trigger line(s); review before replacing');
 const same=owned.filter(o=>o.exact&&base&&o.key===itemRecordKey(base.record));
 if(same.length){score-=4;lines.push('Matching tier already owned; farm only for a better roll');}
 else if(owned.length)lines.push('Another variant may already be owned; compare tier and affixes');
 return {score,lines,combat:farmingCombatReview(base,current,protectedCount,same.length>0,triggerCount)};
}
function farmTierCandidates(variants,level){
 const groups=new Map(),conflicts=new Set();
 for(const v of variants){
 const key=itemRecordKey(v?.record);if(!key)continue;
 if(groups.has(key)){
 const old=groups.get(key);
 if(equipLevel(old.level)!==equipLevel(v.level)||farmName(old.name)!==farmName(v.name))conflicts.add(key);
 }else groups.set(key,v);
 }
 const unique=[...groups.values()];
 const eligible=unique.filter(v=>!conflicts.has(itemRecordKey(v.record))&&level!==null&&equipLevel(v.level)!==null&&equipLevel(v.level)<=level).sort((a,b)=>equipLevel(b.level)-equipLevel(a.level));
 const highest=equipLevel(eligible[0]?.level);
 const top=eligible.filter(v=>equipLevel(v.level)===highest);
 const unresolved=conflicts.size>0||unique.some(v=>equipLevel(v.level)===null);
 const base=top.length===1&&!unresolved?top[0]:null;
 const future=level!==null&&unique.length>0&&!unresolved&&unique.every(v=>equipLevel(v.level)>level);
 return {variants:unique,top,base,future,unresolved,conflicts:conflicts.size};
}
function farmRouteGroups(rows){
 const groups=new Map();
 for(const r of rows||[]){
 if(r.status!=='Review route'||!r.open||!r.base||r.x.routeNote)continue;
 const key=r.x.area;
 if(!groups.has(key))groups.set(key,{area:key,targets:[],score:r.score});
 const g=groups.get(key);g.targets.push({name:r.x.name,enemy:r.x.enemy,level:r.base.level,n:r.n});g.score=Math.max(g.score,r.score);
 }
 return [...groups.values()].sort((a,b)=>b.score-a.score||b.targets.length-a.targets.length||a.area.localeCompare(b.area));
}
function farmRouteSummary(rows){
 const groups=farmRouteGroups(rows);
 return '<details class="farm-card" data-farm-state="route-summary" '+(farmWorkspaceView==='Farming plan'?'open':'')+'><summary>Accessible farming shortlist · '+groups.length+' areas</summary><p>Grouped by saved destination riftgate evidence or manual area access and eligible indexed tier. These are route leads, not confirmed enemy drops. Order follows build relevance hints, not travel time or expected drop rate.</p>'+(groups.length?groups.map(g=>'<div class="army-card"><strong>'+esc(g.area)+'</strong>'+g.targets.map(t=>'<div class="farm-route-target"><span>'+esc(t.name)+'<small>'+esc(t.enemy)+' · equip level '+esc(t.level)+'</small></span>'+(Number.isInteger(t.n)?'<button onclick="farmJumpToTarget('+t.n+')">Review target</button>':'')+'</div>').join('')+'</div>').join(''):'<p>No eligible accessible route leads. Check access and item tiers first.</p>')+'</details>';
}
function farmTargetStatus({exactTier,routeNote,open,base,future,unresolved,ownedFuture}){
 if(exactTier)return 'Already owned';
 if(routeNote)return 'Check route';
 if(ownedFuture&&base&&!unresolved)return 'Owned future tier';
 if(!open)return 'Access unconfirmed';
 if(unresolved)return 'Check item tier';
 return base?'Review route':future?'Future level':'Check item tier';
}
function farmOwnedFuture(base,owned,level){
 if(!base||!Number.isSafeInteger(level)||level<0)return null;
 const current=equipLevel(base.level);if(current===null||current>level)return null;
 const candidates=[];
 for(const o of owned||[]){
  if(!o.exact||o.equipped||!o.key||o.key===itemRecordKey(base.record)||!cleanRolledText(o.i?.rolledTooltip))continue;
  if(!/^(Inventory bag|Shared stash tab|Personal stash tab) \d+$/.test(o.i?.location||''))continue;
  const indexed=equipLevel(o.level),requirements=[...String(cleanRolledText(o.i.rolledTooltip)).matchAll(/Required Player Level:\s*(\d+)\b/gi)].map(m=>Number(m[1]));
  const rolled=requirements.length===1?equipLevel(requirements[0]):null;
  if(indexed===null||rolled===null||indexed<=current||indexed<=level||rolled<indexed)continue;
  candidates.push({record:o.key,name:o.i.name,level:rolled,indexedLevel:indexed});
 }
 return candidates.sort((a,b)=>a.level-b.level||a.record.localeCompare(b.record))[0]||null;
}
function farmActionRank(r){
 const order={'Review route':0,'Check item tier':1,'Check route':2,'Access unconfirmed':3,'Owned future tier':4,'Future level':5,'Already owned':6};
 return Object.hasOwn(order,r.status)?order[r.status]:7;
}
function farmSortRows(rows){
 return [...rows].sort((a,b)=>farmActionRank(a)-farmActionRank(b)||b.score-a.score||a.x.name.localeCompare(b.x.name));
}
function farmPriorityLabel(r){return ({'Review route':'Review now','Check route':'Verify source first','Already owned':'Compare owned rolls','Access unconfirmed':'Confirm access first','Future level':'Later level','Owned future tier':'Wait for owned gear','Check item tier':'Resolve tier first'})[r.status]||'Review evidence'}
function farmActionText(r){
 if(r.status==='Already owned')return r.exactEquipped?'Keep equipped tier unless a better roll is demonstrated':'Compare rolls before farming again';
 if(r.status==='Owned future tier')return 'Recheck owned higher tier at level '+(r.ownedFuture?.level??'requirement')+'; lower tier farming is optional';
 if(r.status==='Check route')return 'Resolve conflicting enemy or location';
 if(r.status==='Access unconfirmed')return 'Confirm campaign access';
 if(r.status==='Future level')return 'Revisit when level requirement is met';
 if(r.status==='Check item tier')return 'Resolve exact item record and level';
 return 'Inspect tier and check enemy drop eligibility';
}
function farmRows(d){
 const a=farmAccess(),difficulty=a.difficulty||'Unknown',access=a[farmCampaignName(difficulty)]||{},level=equipLevel(d.character.level);
 const db=Object.values(learnedItems);
 const byName=new Map();
 for(const v of db){if(!v||!itemRecordKey(v.record))continue;const key=farmName(v.name);if(!key)continue;const list=byName.get(key)||[];list.push(v);byName.set(key,list)}
 return farmSortRows(farmSources.map((x,n)=>{
 const names=new Set([x.name,...(x.aliases||[])].map(farmName));
 const matched=[...names].flatMap(k=>byName.get(k)||[]).filter(v=>slot({fields:{basename:itemRecordKey(v.record)}})===x.slot);
 const tier=farmTierCandidates(matched,level),{variants,top,base,future}=tier;
 const owned=farmOwnership(x,variants,d),areaEvidence=farmAreaEvidence(d,x.area,difficulty,Object.hasOwn(access,x.area)?access[x.area]:undefined),open=areaEvidence.open;
 const exactTier=base&&owned.some(o=>o.exact&&o.key===itemRecordKey(base.record));
 const exactEquipped=!!base&&owned.some(o=>o.equipped&&o.exact&&o.key===itemRecordKey(base.record));
 const ownedFuture=tier.unresolved?null:farmOwnedFuture(base,owned,level);
 const status=farmTargetStatus({exactTier,routeNote:x.routeNote,open,base,future,unresolved:tier.unresolved,ownedFuture});
 const review=farmReview(x,base,d,owned);
 if(ownedFuture)review.lines.push('Higher exact family tier already owned: '+ownedFuture.name+' · reported requirement '+ownedFuture.level+'. Compare its actual roll and requirements when eligible.');
 return {x,n,variants,top,base,owned,open,areaEvidence,status,exactEquipped,ownedFuture,tierUnresolved:tier.unresolved,conflicts:tier.conflicts,score:review.score,review};
 }));
}
function farmIndexedCandidates(items,level,excluded,owned){
 const groups=new Map(),seen=new Map(),conflicts=new Set();
 const validSlots=new Set(['Head','Chest','Legs','Feet','Hands','Shoulders','Ring','Amulet','Belt','Medal','Relic','Off-hand','Weapon','Component','Augment']);
 for(const v of items||[]){
 const record=itemRecordKey(v?.record),name=farmName(v?.name||''),req=equipLevel(v?.level);
 if(!record||!name||excluded.has(name)||owned.has(record))continue;
 const sl=slot({fields:{basename:record}});
 if(!validSlots.has(sl))continue;
 const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
 const signature=JSON.stringify(canonical([name,req,v.stats||{},v.linkedEffects||[],v.kind||'']));
 if(seen.has(record)){if(seen.get(record)!==signature)conflicts.add(record);continue}
 seen.set(record,signature);
 const stats=v.stats||{},links=Array.isArray(v.linkedEffects)?v.linkedEffects:[],reasons=[];
 if(Object.entries(stats).some(([key,value])=>/^petBonusName\d*$/i.test(key)&&typeof value==='string'&&value.trim()))reasons.push('Pet bonus reference');
 const cabalist=/raise[\s_-]*skeleton|summon[\s_-]*(?:raven|familiar|hellhound|blight[\s_-]*fiend)|undead[\s_-]*legion|will[\s_-]*of[\s_-]*(?:the[\s_-]*)?crypt|necromancer|occultist/i;
 if(Object.entries(stats).some(([key,value])=>/^(?:augmentSkillName|augmentMasteryName|modifiedSkillName|modifierSkillName)\d*$/i.test(key)&&typeof value==='string'&&cabalist.test(value)))reasons.push('Cabalist skill reference');
 if(links.some(l=>/^(?:augmentSkillName|augmentMasteryName|modifiedSkillName|modifierSkillName)\d*$/i.test(l.field||'')&&cabalist.test(l.name||'')))reasons.push('Named Cabalist skill reference');
 if(!reasons.length)continue;
 const status=level===null||req===null?'Level unknown':req>level?'Future level':'Equip-level eligible';
 const key=sl+'|'+name;
 const row={v,record,slot:sl,req,status,reasons,key};
 if(!groups.has(key))groups.set(key,[]);
 groups.get(key).push(row);
 }
 const result=[];
 for(const rows of groups.values()){
 const valid=rows.filter(r=>!conflicts.has(r.record));
 if(!valid.length)continue;
 valid.sort((a,b)=>(a.status==='Equip-level eligible'?0:a.status==='Future level'?1:2)-(b.status==='Equip-level eligible'?0:b.status==='Future level'?1:2)||(a.status==='Future level'?(a.req??0)-(b.req??0):(b.req??0)-(a.req??0))||a.record.localeCompare(b.record));
 const r=valid[0],ties=valid.filter(x=>x.status===r.status&&x.req===r.req);
 result.push({...r,variants:valid.length,ambiguous:ties.length>1,choices:ties.map(x=>x.record)});
 }
 return result.sort((a,b)=>(a.status==='Equip-level eligible'?0:a.status==='Future level'?1:2)-(b.status==='Equip-level eligible'?0:b.status==='Future level'?1:2)||b.reasons.length-a.reasons.length||String(a.v.name).localeCompare(String(b.v.name)));
}
function farmOwnershipTierEvidence(base,owned){
 const key=itemRecordKey(base?.record),level=equipLevel(base?.level);
 const result={exact:0,lower:[],higher:[],sameLevelOther:[],unknown:[]};
 for(const o of owned||[]){
 const req=equipLevel(o.level);
 if(key&&o.exact&&o.key===key){result.exact++;continue}
 const row={name:o.i?.name||'Unknown item',level:req,equipped:!!o.equipped};
 if(!o.exact||!key||level===null||req===null)result.unknown.push(row);
 else if(req<level)result.lower.push(row);
 else if(req>level)result.higher.push(row);
 else result.sameLevelOther.push(row);
 }
 return result;
}
function farmOwnershipTierMarkup(base,owned){
 const x=farmOwnershipTierEvidence(base,owned),parts=[];
 if(x.exact)parts.push(x.exact+' matching indexed tier occurrence(s); roll quality still needs comparison.');
 const show=(rows,label)=>{if(rows.length)parts.push(label+': '+rows.map(r=>r.name+(r.level!==null?' (indexed level '+r.level+')':'')).join(', '));};
 show(x.lower,'Owned lower-level family records');show(x.higher,'Owned higher-level family records');show(x.sameLevelOther,'Owned same-level distinct records');show(x.unknown,'Family match or level unresolved');
 return parts.length?'<details><summary>Owned tier evidence</summary>'+parts.map(p=>'<p>'+esc(p)+'</p>').join('')+'<p>Equip level alone does not establish upgrade value or enemy drop eligibility.</p></details>':'';
}
function farmAcquisitionSummary(refs,lookup,loaded){
 const direct=new Map(),blueprints=new Map(),parents=new Map();
 const coverage=typeof loaded==='boolean'?{loot:loaded,blueprint:loaded}:{loot:loaded?.loot===true,blueprint:loaded?.blueprint===true};
 for(const r of refs||[]){
 const key=itemRecordKey(r?.x?.record);
 if(!key)continue;
 if(r.x.kind==='loot table'&&/^lootName\d+$/i.test(r.field||''))direct.set(key,r);
 if(r.x.kind==='blueprint')blueprints.set(key,r);
 }
 for(const key of direct.keys()){
 for(const r of lookup(key)||[]){
 const p=itemRecordKey(r?.x?.record);
 if(p&&p!==key&&!direct.has(p)&&r.x.kind==='loot table'&&/^lootName\d+$/i.test(r.field||''))parents.set(p,r);
 }
 }
 return {status:direct.size?'Loot-table evidence':blueprints.size?'Blueprint reference':coverage.loot&&coverage.blueprint?'No indexed reference':coverage.loot||coverage.blueprint?'Partial index coverage':'Index not loaded',direct:direct.size,parents:parents.size,blueprints:blueprints.size,verifiedRoute:false,coverage};
}
function farmAcquisitionLabel(a){
 if(a.direct)return a.direct+' exact loot table(s)'+(a.parents?' · '+a.parents+' parent table(s)':'')+' · enemy/drop conditions unverified';
 if(a.blueprints)return a.blueprints+' blueprint reference(s) · output or ingredient role unverified';
 return a.status==='Index not loaded'?'Load acquisition index to check references':a.status==='Partial index coverage'?'Only one acquisition index loaded; absence of references is inconclusive':'No indexed acquisition reference; not proof of no drop';
}
let farmDiscoverySlot='All',farmDiscoveryPage=0,farmDiscoverySource='All';

async function farmRefreshAcquisition(){
 if(mobileMode()||auxBusy)return;
 await loadAux();
 if(tab==='Smart Farming')render();
}
let farmDiscoveryOpen=false,farmDiscoveryLoadedKey=null;
function farmDiscoveryPrefs(raw){
 const slots=['All','Head','Chest','Legs','Feet','Hands','Shoulders','Ring','Amulet','Belt','Medal','Relic','Off-hand','Weapon','Component','Augment'],sources=['All','Loot-table evidence','Blueprint reference','No indexed reference','Partial index coverage','Index not loaded','Ambiguous tier'];
 try{const v=JSON.parse(raw||'null')||{};return {slot:slots.includes(v.slot)?v.slot:'All',source:sources.includes(v.source)?v.source:'All',open:v.open===true}}catch(e){return {slot:'All',source:'All',open:false}}
}
function loadFarmDiscoveryPrefs(){
 const key=farmKey()+':discovery';if(key===farmDiscoveryLoadedKey)return;
 let p=farmDiscoveryPrefs(null);try{p=farmDiscoveryPrefs(localStorage.getItem(key))}catch(e){}
 farmDiscoverySlot=p.slot;farmDiscoverySource=p.source;farmDiscoveryOpen=p.open;farmDiscoveryPage=0;farmDiscoveryLoadedKey=key;
}
function saveFarmDiscoveryPrefs(){
 try{if(farmDiscoveryLoadedKey===farmKey()+':discovery')localStorage.setItem(farmDiscoveryLoadedKey,JSON.stringify({slot:farmDiscoverySlot,source:farmDiscoverySource,open:farmDiscoveryOpen}))}catch(e){}
}
function captureFarmDiscoveryView(){
 const changed=farmDiscoveryLoadedKey!==farmKey()+':discovery';loadFarmDiscoveryPrefs();
 const drawer=el('farmDiscoveryDrawer');
 if(changed||!drawer)return {open:farmDiscoveryOpen};
 farmDiscoveryOpen=drawer.open;
 const active=document.activeElement;
 const focus=active&&drawer.contains(active)&&['farmDiscoverySlot','farmDiscoverySource','farmDiscoveryPrev','farmDiscoveryNext','farmDiscoveryRefresh'].includes(active.id)?active.id:null;
 return {open:drawer.open,focus,scroll:window.scrollY};
}
function restoreFarmDiscoveryView(state){
 const drawer=el('farmDiscoveryDrawer');if(!drawer||!state)return;
 drawer.open=!!state.open;farmDiscoveryOpen=drawer.open;
 if(state.focus){const node=el(state.focus);if(node&&!node.disabled)node.focus({preventScroll:true});else drawer.querySelector('summary')?.focus({preventScroll:true});}
 if(Number.isFinite(state.scroll))window.scrollTo(0,state.scroll);
}
function farmDiscoveryPanel(d){
 loadFarmDiscoveryPrefs();
 const exclude=new Set(farmSources.flatMap(x=>[x.name,...(x.aliases||[])].map(farmName)));
 const owned=new Set([...(d.equipment||[]),...(S.inventory||[])].map(i=>itemRecordKey(i.fields?.basename||i.basename)).filter(Boolean));
 const all=farmIndexedCandidates(Object.values(learnedItems),equipLevel(d.character.level),exclude,owned);
 const slots=['All',...new Set(all.map(x=>x.slot))];
 const loaded={loot:auxData!==null,blueprint:recipeData!==null};
 const enriched=all.map(r=>({...r,acquisition:r.ambiguous?{status:'Ambiguous tier',direct:0,blueprints:0,parents:0}:farmAcquisitionSummary(acquisitionEvidence(r.record),acquisitionEvidence,loaded)}));
 const rows=enriched.filter(x=>(farmDiscoverySlot==='All'||x.slot===farmDiscoverySlot)&&(farmDiscoverySource==='All'||x.acquisition.status===farmDiscoverySource));
 const exactCount=enriched.filter(x=>x.acquisition.direct>0).length;
 const blueprintCount=enriched.filter(x=>x.acquisition.blueprints>0).length;
 const pages=Math.max(1,Math.ceil(rows.length/12));farmDiscoveryPage=Math.min(Math.max(0,farmDiscoveryPage),pages-1);
 return card('<details id="farmDiscoveryDrawer" class="farm-card" '+(farmDiscoveryOpen?'open':'')+' ontoggle="if(this===el(\'farmDiscoveryDrawer\')){farmDiscoveryOpen=this.open;saveFarmDiscoveryPrefs()}"><summary>Discover more Cabalist gear · '+all.length+' indexed families</summary><p>Local database candidates with explicit pet or Cabalist references. Routes, enemy drops, roll quality and effective upgrade value are not established. Exact owned records and curated families are excluded. Discovery slot, evidence filter and drawer preferences are stored locally per character; page number is session-only.</p><div class="filters"><label>Slot<select id="farmDiscoverySlot" onchange="farmDiscoverySlot=this.value;farmDiscoveryPage=0;saveFarmDiscoveryPrefs();render()">'+opts(slots,farmDiscoverySlot)+'</select></label><label>Acquisition evidence<select id="farmDiscoverySource" onchange="farmDiscoverySource=this.value;farmDiscoveryPage=0;saveFarmDiscoveryPrefs();render()">'+opts(['All','Loot-table evidence','Blueprint reference','No indexed reference','Partial index coverage','Index not loaded','Ambiguous tier'],farmDiscoverySource)+'</select></label></div><p>'+exactCount+' families with exact loot-table entries · '+blueprintCount+' with blueprint references</p>'+(!mobileMode()?'<button id="farmDiscoveryRefresh" onclick="farmRefreshAcquisition()">Load / refresh acquisition evidence</button>':'')+'<div class="farm-results">'+rows.slice(farmDiscoveryPage*12,farmDiscoveryPage*12+12).map(r=>{
 if(r.ambiguous)return '<article class="farm-card"><h3>'+esc(r.v.name)+'</h3><p>Ambiguous exact tier — comparison and tracking withheld.</p>'+r.choices.map(x=>'<p class="muted">'+esc(x)+'</p>').join('')+'</article>';
 const n=farmVariants.push(r.v)-1;
 return '<article class="farm-card"><div class="planner-option">'+artwork(indexedArtworkIdentity(r.v))+'<div><small>'+esc(r.slot)+'</small>'+farmQuickTitle(n,r.v.name,r.record)+'<p>'+esc(r.status)+' · '+esc(r.req??'Unknown')+'</p></div></div><p>'+esc(r.reasons.join(' · '))+'</p><p class="muted">'+esc(farmAcquisitionLabel(r.acquisition))+' · '+r.variants+' indexed candidate records</p>'+farmCompareMarkup({x:{slot:r.slot},base:r.v,owned:[]},d)+'<div class="filters"><button onclick="farmInspect('+n+')">Inspect item</button>'+wishButton(r.record)+'</div>'+farmCraftControl(r.record)+acquisitionLinks(r.record)+farmGraphControl(r.record)+'</article>';
 }).join('')+'</div>'+(!rows.length?'<p>No additional indexed candidates in this category. Build or refresh the local item index to expand coverage.</p>':'')+'<div class="filters"><button id="farmDiscoveryPrev" '+(farmDiscoveryPage===0?'disabled':'')+' onclick="farmDiscoveryPage--;render()">Previous</button><small>Page '+(farmDiscoveryPage+1)+' / '+pages+'</small><button id="farmDiscoveryNext" '+(farmDiscoveryPage+1>=pages?'disabled':'')+' onclick="farmDiscoveryPage++;render()">Next</button></div></details>');
}
function farmGraphRows(data,record){
 if(!data?.available||data.record!==record||!Array.isArray(data.chains))return [];
 const rows=[],seen=new Set();
 for(const chain of data.chains.slice(0,120)){
  if(!Array.isArray(chain)||!chain.length||chain.length>4)continue;
  let target=record,valid=true;const path=new Set([record]);
  for(const edge of chain){
   if(!edge||edge.target!==target||!craftingRecordKey(edge.source)||path.has(edge.source)||!['base','gdx1','gdx2','gdx3'].includes(edge.layer)){valid=false;break}
   target=edge.source;path.add(target);
  }
  if(!valid)continue;
  const last=chain[chain.length-1],id=JSON.stringify(chain.map(e=>[e.source,e.field,e.ordinal,e.target]));
  if(seen.has(id))continue;seen.add(id);
  const label=last.role==='enemy-loot-reference'?'Enemy-linked loot reference':last.role==='loot-entry'?'Loot-table reference':last.role==='vendor-reference'?'Vendor reference':last.role==='recipe-reference'?'Recipe reference (role unresolved)':'Other database reference';
  rows.push({label,chain,verified:false});
 }
 return rows;
}
function farmGraphGroups(rows){
 const groups=new Map();
 for(const row of rows){
  const last=row.chain.at(-1),id=JSON.stringify([last.source,row.label]);
  if(!groups.has(id))groups.set(id,{label:row.label,source:last.source,name:last.name||last.source,chains:[]});
  groups.get(id).chains.push(row.chain);
 }
 const priority={'Enemy-linked loot reference':0,'Vendor reference':1,'Recipe reference (role unresolved)':2,'Loot-table reference':3,'Other database reference':4};
 return [...groups.values()].sort((a,b)=>(priority[a.label]??9)-(priority[b.label]??9)||String(a.name).localeCompare(String(b.name))||a.source.localeCompare(b.source));
}
function farmSourceSummary(data,record){
 if(!data?.available||data.record!==record)return {state:'Unavailable',enemy:0,vendor:0,recipe:0,loot:0,limited:true};
 if(data.missingOrAmbiguous)return {state:'Missing or ambiguous',enemy:0,vendor:0,recipe:0,loot:0,limited:true};
 const groups=farmGraphGroups(farmGraphRows(data,record));
 const count=label=>groups.filter(x=>x.label===label).length;
 return {state:groups.length?'Raw references found':'No references returned',enemy:count('Enemy-linked loot reference'),vendor:count('Vendor reference'),recipe:count('Recipe reference (role unresolved)'),loot:count('Loot-table reference'),limited:data.limited===true};
}
const farmGraphRequests=new WeakMap(),farmGraphCache=new Map(),farmGraphPending=new Map();
function farmGraphScope(){return JSON.stringify([wishKey(),S?.data?.character?.name||'',S?.updated??null,!!S?.mobileReadOnly])}
async function farmGetGraph(record,refresh=false){
 const key=JSON.stringify([farmGraphScope(),record]),entry=farmGraphCache.get(key);
 if(!refresh&&entry&&Date.now()-entry.at<60000)return entry.data;
 if(farmGraphPending.has(key))return farmGraphPending.get(key);
 const task=(async()=>{
  const res=await fetch('/api/complete-acquisition?record='+encodeURIComponent(record),{cache:'no-store'});
  if(!res.ok)throw Error('Local graph unavailable');
  const data=await res.json();
  if(data.available===true&&data.record===record&&!data.missingOrAmbiguous&&Array.isArray(data.chains)){
   if(farmGraphCache.size>=60)farmGraphCache.delete(farmGraphCache.keys().next().value);
   farmGraphCache.set(key,{at:Date.now(),data});
  }
  return data;
 })();
 farmGraphPending.set(key,task);
 try{return await task}finally{if(farmGraphPending.get(key)===task)farmGraphPending.delete(key)}
}
function farmGraphMarkup(data,record){
 if(!data?.available||data.record!==record)return '<p>Full local index unavailable; existing route evidence retained.</p>';
 if(data.missingOrAmbiguous)return '<p>Exact record missing or ambiguous.</p>';
 const groups=farmGraphGroups(farmGraphRows(data,record)),summary=farmSourceSummary(data,record);
 return '<p>'+groups.length+' distinct source groups'+(data.limited?' · bounded result':'')+'</p><p class="muted">'+summary.enemy+' enemy · '+summary.vendor+' vendor · '+summary.recipe+' recipe · '+summary.loot+' loot-table groups. References, not confirmed drops.</p>'+groups.map(g=>'<details><summary>'+esc(g.label+' · '+g.name)+' · '+g.chains.length+' path(s)</summary>'+g.chains.map((chain,i)=>'<div class="farm-chain"><small>Path '+(i+1)+'</small>'+chain.map(e=>'<p>'+esc(e.source)+'<small> · '+esc(e.field)+' → '+esc(e.target)+' · '+esc(e.layer)+'</small></p>').join('')+'</div>').join('')+'</details>').join('')+'<p class="muted">Raw references only; expansion edge provenance, drop odds, level eligibility and campaign access are not verified.</p>';
}
function farmGraphControl(record){
 if(mobileMode()||!craftingRecordKey(record))return '';
 return '<details class="farm-graph" data-farm-state="graph:'+esc(record)+'"><summary>Full database acquisition evidence</summary><p>Trace this exact record through indexed loot tables, enemies, vendors and recipes. Not a verified farming route.</p><button type="button" data-record="'+esc(record)+'" onclick="farmLoadGraph(this)">Trace exact record</button><div role="status"></div></details>';
}
async function farmLoadGraph(button){
 const record=button.dataset.record,node=button.nextElementSibling;
 if(!node||!craftingRecordKey(record))return;
 const generation=(farmGraphRequests.get(node)||0)+1;farmGraphRequests.set(node,generation);button.disabled=true;node.textContent='Reading local reference graph…';
 try{
  const scope=farmGraphScope(),data=await farmGetGraph(record);
  if(scope!==farmGraphScope()){if(node.isConnected)node.textContent='Character changed; trace again.';return}
  if(!node.isConnected||generation!==farmGraphRequests.get(node))return;
  node.innerHTML=farmGraphMarkup(data,record);
 }catch(e){if(node.isConnected&&generation===farmGraphRequests.get(node))node.textContent='Local graph unavailable; existing route evidence retained.'}
 finally{if(generation===farmGraphRequests.get(node))button.disabled=false}
}
function farmQuickTitle(n,name,record){
 if(n<0)return '<h3>'+esc(name)+'</h3>';
 return '<h3><button type="button" class="farm-quick-title" data-record="'+esc(record||'')+'" aria-haspopup="dialog" onkeydown="farmPreviewKey(event)" onmouseenter="hoverItem(event,'+n+',\'farm\')" onmousemove="moveHover(event)" onmouseleave="farmHoverLeave()" onfocus="focusFarmItem(event,'+n+')" onblur="hideHover()" onclick="farmInspect('+n+',this.dataset.record)" aria-label="'+esc('Inspect indexed base '+name)+'">'+esc(name)+'</button></h3>';
}
function focusFarmItem(e,n){const rect=e.currentTarget.getBoundingClientRect();hoverItem({clientX:rect.left,clientY:rect.bottom,currentTarget:e.currentTarget},n,'farm',true)}
function farmInspect(n,expected=null){const x=farmVariants[n];if(!x||expected!==null&&x.record!==expected)return;++lookupGeneration;hideHover();const d=el('lootDialog');el('lootDialogBody').innerHTML=basePanel(x)+farmCraftControl(x.record)+farmGraphControl(x.record);if(!d.open)d.showModal();d.scrollTop=0;hydrateArt()}
let farmWorkspaceView='Equipment',farmWorkspaceIdentity=null,farmPlanTracked=false;
let farmRenderedContext=null,farmSearchMemo=null;
function farmRenderContext(){return {identity:wishKey(),view:farmWorkspaceView,scope:farmGraphScope(),mobile:mobileMode()}}
function farmSameView(a,b){return !!a&&!!b&&a.identity===b.identity&&a.view===b.view&&a.mobile===b.mobile}
function farmSameEvidence(a,b){return farmSameView(a,b)&&a.scope===b.scope}
function farmCaptureUi(){
 const root=el('view'),context=farmRenderedContext;
 if(!root||!context||!el('farmWorkspaceNav'))return null;
 const open=[...root.querySelectorAll('details[data-farm-state][open]')].map(x=>x.dataset.farmState);
 const inputs={};
 for(const id of ['farmTargetSearch','farmDbQuery','recipeSearch']){
  const node=el(id);if(node)inputs[id]=node.value;
 }
 const active=document.activeElement,focus=active&&root.contains(active)&&Object.hasOwn(inputs,active.id)?{id:active.id,start:active.selectionStart,end:active.selectionEnd}:null;
 return {context,open,inputs,focus,scroll:window.scrollY};
}
function farmRestoreUi(state){
 const current=farmRenderContext();farmRenderedContext=current;
 if(!state||!farmSameView(state.context,current))return;
 const root=el('view'),open=new Set(state.open);
 // Only stable keys are restored. Never retain prior item DOM or action indices.
 for(const node of root.querySelectorAll('details[data-farm-state]'))node.open=open.has(node.dataset.farmState);
 for(const [id,value] of Object.entries(state.inputs)){const node=el(id);if(node)node.value=value}
 const result=el('farmDbResults');
 if(result&&farmSearchMemo&&farmSameView(farmSearchMemo.context,current)){
  if(farmSameEvidence(farmSearchMemo.context,current))result.innerHTML=farmSearchMarkup(farmSearchMemo.data,farmSearchMemo.query);
  else result.textContent='Character synchronised. Search again to refresh the previous database results.';
 }
 if(state.focus){const node=el(state.focus.id);if(node){node.focus({preventScroll:true});if(Number.isInteger(state.focus.start)&&Number.isInteger(state.focus.end))node.setSelectionRange(state.focus.start,state.focus.end)}}
 if(Number.isFinite(state.scroll))window.scrollTo(0,state.scroll);
}
function farmStateChanged(old,next){
 if(!old||!next)return true;
 return old.updated!==next.updated||old.config?.save!==next.config?.save||old.data?.character?.name!==next.data?.character?.name||!!old.mobileReadOnly!==!!next.mobileReadOnly;
}
function farmViewName(value){return ['Equipment','Blueprints','Materials','Farming plan'].includes(value)?value:'Equipment'}
function farmSelectView(value){
 farmWorkspaceView=farmViewName(value);render();el('farmWorkspaceNav')?.scrollIntoView({block:'start'});
}
function farmPlanRows(rows,tracked,only){
 const keys=new Set(tracked||[]);
 return rows.filter(r=>!only||!!r.base&&keys.has(r.base.record));
}
function farmPlanPanel(d,curated){
 const rows=curated?farmRows(d):[],keys=wishes(),selected=farmPlanRows(rows,keys,farmPlanTracked);
 const waiting=selected.filter(r=>r.status!=='Review route');
 const difficulty=farmAccess().difficulty||'Unknown';
 return card('<h2>Farming plan · '+esc(difficulty)+'</h2><p>Group accessible leads by destination; use the checklist for exact tracked records. This is not an optimized travel route or a verified drop schedule.</p><div class="filters"><label>Difficulty<select onchange="farmDifficulty(this.value)">'+opts(['Unknown','Normal','Veteran','Elite','Ultimate'],difficulty)+'</select></label><label><input type="checkbox" '+(farmPlanTracked?'checked':'')+' onchange="farmPlanTracked=this.checked;render()"> Tracked curated targets only</label></div>'+(!curated?'<p>Curated destination groups currently cover Cabalist only. The exact-record checklist remains available.</p>':'')+farmRouteSummary(selected)+'<details data-farm-state="plan-waiting"><summary>Targets needing review · '+waiting.length+'</summary>'+waiting.map(r=>'<div class="farm-route-target"><span>'+esc(r.x.name)+'<small>'+esc(farmPriorityLabel(r))+' · '+esc(r.x.area)+'</small></span><button onclick="farmJumpToTarget('+r.n+')">Review target</button></div>').join('')+(!waiting.length?'<p>No additional curated targets in this selection.</p>':'')+'</details>')+farmObjectivesPanel(d,rows)+farmingJournal()+farmMaterialPanel(true);
}
function farmObjectiveRows(keys,rows,items,owned,level){
 const result=[],seen=new Set();
 for(const key of keys||[]){
  if(typeof key!=='string'||itemRecordKey(key)!==key||seen.has(key))continue;
  seen.add(key);
  const item=items[key]?.record===key?items[key]:null,req=equipLevel(item?.level),matches=rows.filter(r=>Array.isArray(r.variants)&&r.variants.some(v=>v.record===key)),family=matches.length===1?matches[0]:null;
  const base=family?.base,baseLevel=equipLevel(base?.level);
  const higher=family&&!family.tierUnresolved&&!family.conflicts&&base&&base.record!==key&&itemRecordKey(base.record)===base.record&&req!==null&&baseLevel!==null&&level!==null&&baseLevel<=level&&baseLevel>req?{record:base.record,level:baseLevel,name:base.name}:null;
  const present=owned.has(key);
  const status=present?'Exact record reported owned':req===null||level===null?'Level evidence unresolved':req>level?'Future level':higher?'Higher eligible tier to review':family?.status==='Check item tier'?'Tier needs review':family?.status==='Check route'?'Source needs review':family&&!family.open?'Confirm area access':'Not seen in current report';
  result.push({key,name:item?.name||key,req,status,present,higher,family:family?.n??null,area:family?.x?.area??null});
 }
 return result;
}
function farmCurrentObjectives(d,rows,keys){
 const owned=new Set([...(S.inventory||[]),...(d.equipment||[])].map(i=>itemRecordKey(i.fields?.basename||i.basename)).filter(Boolean));
 return farmObjectiveRows(keys,rows,learnedItems,owned,equipLevel(d.character?.level));
}
function farmSessionParse(raw){
 if(raw===null)return {ok:true,value:null};
 try{
  const v=JSON.parse(raw);
  if(v?.schema!==1||!Number.isSafeInteger(v.started)||v.started<0||!Number.isSafeInteger(v.level)||v.level<0||!Array.isArray(v.keys)||!v.keys.length||v.keys.length>200||!Array.isArray(v.reviewed))return {ok:false,value:null};
  const keys=new Set(v.keys),reviewed=new Set(v.reviewed);
  if(keys.size!==v.keys.length||reviewed.size!==v.reviewed.length||v.keys.some(k=>typeof k!=='string'||itemRecordKey(k)!==k)||v.reviewed.some(k=>!keys.has(k)))return {ok:false,value:null};
  return {ok:true,value:v};
 }catch(e){return {ok:false,value:null}}
}
function farmSessionKey(){return wishKey()+':session-v1:'+String(farmAccess().difficulty||'Unknown')}
function farmSessionRead(){try{return farmSessionParse(localStorage.getItem(farmSessionKey()))}catch(e){return {ok:false,value:null}}}
function farmSessionWrite(value){
 const raw=JSON.stringify(value);if(!farmSessionParse(raw).ok)return false;
 try{localStorage.setItem(farmSessionKey(),raw);return true}catch(e){return false}
}
function farmBeginSession(){
 if(!farmCampaignName(farmAccess().difficulty)){alert('Select a campaign difficulty first.');return}
 const state=farmSessionRead();if(!state.ok){alert('Existing session is unreadable; preserved.');return}
 const keys=[...new Set(wishes().filter(k=>typeof k==='string'&&itemRecordKey(k)===k))].slice(0,200),level=equipLevel(S?.data?.character?.level);
 if(!keys.length||level===null){alert('Track at least one exact equipment record and sync your character first.');return}
 if(state.value&&!confirm('Replace the current difficulty’s session with the current tracked objectives?'))return;
 if(!farmSessionWrite({schema:1,started:Date.now(),level,keys,reviewed:[]})){alert('Unable to save session.');return}render();
}
function farmToggleSession(key,on){
 const state=farmSessionRead();if(!state.ok||!state.value||!state.value.keys.includes(key))return;
 const reviewed=new Set(state.value.reviewed);if(on)reviewed.add(key);else reviewed.delete(key);
 if(!farmSessionWrite({...state.value,reviewed:[...reviewed]})){alert('Unable to save session.')}render();
}
function farmEndSession(){
 const state=farmSessionRead();if(!state.ok||!state.value||!confirm('Clear this difficulty’s session checklist? Tracked targets remain unchanged.'))return;
 try{localStorage.removeItem(farmSessionKey());render()}catch(e){alert('Unable to clear session.')}
}
function farmReplaceTracked(oldKey,newKey){
 const d=S?.data;if(!d||!wishes().includes(oldKey))return;
 const rows=(d.character.masteries||[]).map(m=>String(m.name).toLowerCase()).sort().join('/')==='necromancer/occultist'?farmRows(d):[];
 const objective=farmCurrentObjectives(d,rows,[oldKey])[0];
 if(objective?.higher?.record!==newKey)return;
 if(!confirm('Track the higher eligible tier instead? This is not a confirmed upgrade. Existing session objectives will remain unchanged.'))return;
 const keys=wishes();if(!keys.includes(oldKey)||keys.some(k=>typeof k!=='string'||itemRecordKey(k)!==k)){alert('Tracked records are invalid; not overwritten.');return}
 try{localStorage.setItem(wishKey(),JSON.stringify([...new Set(keys.map(k=>k===oldKey?newKey:k))]));render()}catch(e){alert('Unable to update tracked target.')}
}
function farmObjectiveMarkup(row,session=null){
 const checked=session?.reviewed.includes(row.key),action=session?'<label class="farm-session-check"><input type="checkbox" data-record="'+esc(row.key)+'" '+(checked?'checked':'')+' onchange="farmToggleSession(this.dataset.record,this.checked)"> Reviewed this objective</label>':'';
 return '<article class="farm-objective"><strong>'+esc(row.name)+'</strong><small>'+esc(row.status)+(row.req!==null?' · Level '+row.req:'')+(row.area?' · '+esc(row.area):'')+'</small><small>'+esc(row.key)+'</small>'+ (row.higher?'<p>Higher eligible indexed tier: '+esc(row.higher.name||row.higher.record)+' · Level '+row.higher.level+'. Compare before replacing.</p>'+(!session?'<button data-old="'+esc(row.key)+'" data-new="'+esc(row.higher.record)+'" onclick="farmReplaceTracked(this.dataset.old,this.dataset.new)">Track higher tier instead</button>':''):'')+(Number.isInteger(row.family)?'<button onclick="farmJumpToTarget('+row.family+')">Review item family</button>':'')+action+farmGraphControl(row.key)+'</article>';
}
function farmObjectivesPanel(d,rows){
 const tracked=farmCurrentObjectives(d,rows,wishes()),state=farmSessionRead(),session=state.value;
 const owned=tracked.filter(x=>x.present).length,higher=tracked.filter(x=>x.higher).length;
 const sessionRows=session?farmCurrentObjectives(d,rows,session.keys):[];
 return card('<h2>Tracked objective review</h2><p>Exact identities only. Ownership means the record appears in the current report, not that the roll is better or was acquired this session. A higher tier is a comparison lead, not an automatic upgrade.</p><p>'+tracked.length+' tracked · '+owned+' reported owned · '+higher+' higher-tier reviews</p><details data-farm-state="tracked-objectives" open><summary>Review current tracked targets</summary>'+tracked.map(x=>farmObjectiveMarkup(x)).join('')+(!tracked.length?'<p>Track equipment from the Equipment view first.</p>':'')+'</details><div class="farm-session"><h3>Farming session · '+esc(farmAccess().difficulty||'Unknown')+'</h3>'+(!state.ok?'<p class="warn">Stored session is unreadable. It has been preserved.</p>':(session?'<p>Started '+esc(new Date(session.started).toLocaleString())+' · Level '+session.level+' → '+esc(d.character.level)+'</p><p>'+session.reviewed.length+' / '+session.keys.length+' objectives reviewed · '+sessionRows.filter(x=>x.present).length+' currently reported owned</p><progress max="'+session.keys.length+'" value="'+session.reviewed.length+'"></progress><details data-farm-state="session-objectives" open><summary>Session checklist</summary>'+sessionRows.map(x=>farmObjectiveMarkup(x,session)).join('')+'</details><button onclick="farmEndSession()">Clear session</button>':'<p>Start with the current exact tracked list. Review marks are manual and independent of ownership.</p>')+'<button onclick="farmBeginSession()" '+(!tracked.length||!farmCampaignName(farmAccess().difficulty)?'disabled':'')+'>'+ (session?'Replace with current tracked list':'Start session')+'</button>')+'</div><p class="muted">Local browser only; difficulty-specific session. No drop count, kill count, or acquisition time inferred.</p>');
}
function farmMaterialSnapshot(raw){
 if(raw===null)return {ok:true,value:null};
 try{
  const v=JSON.parse(raw);
  if(v?.schema!==1||!craftingRecordKey(v.recipe)||!['softcore','hardcore'].includes(v.pool)||!Number.isSafeInteger(v.batches)||v.batches<1||v.batches>100||typeof v.stockUsed!=='boolean'||typeof v.expanded!=='boolean'||!Array.isArray(v.items)||v.items.length>250||!v.items.length||!Number.isSafeInteger(v.created)||v.created<0)return {ok:false,value:null};
  const seen=new Set();
  for(const x of v.items){if(!craftingRecordKey(x?.record)||seen.has(x.record)||!Number.isSafeInteger(x.quantity)||x.quantity<1||x.quantity>100000000)return {ok:false,value:null};seen.add(x.record)}
  return {ok:true,value:v};
 }catch(e){return {ok:false,value:null}}
}
function farmMaterialKey(){return wishKey()+':material-plan-v1'}
function farmReadMaterials(){try{return farmMaterialSnapshot(localStorage.getItem(farmMaterialKey()))}catch(e){return {ok:false,value:null}}}
function farmSaveMaterials(plan,context){
 if(!plan?.complete||!Array.isArray(plan.needed)||!plan.needed.length||context.identity!==farmMaterialKey())return 'Recalculate a resolved plan for the current character first.';
 const state=farmReadMaterials();
 if(!state.ok)return 'Existing material plan is unreadable; not overwritten.';
 if(state.value&&!confirm('Replace the saved material checklist with this calculation?'))return 'Existing checklist retained.';
 const value={schema:1,recipe:context.recipe,pool:context.pool,batches:context.batches,stockUsed:context.stockUsed,expanded:context.expanded,created:Date.now(),items:plan.needed.map(x=>({record:x.record,quantity:x.quantity}))};
 const raw=JSON.stringify(value);if(!farmMaterialSnapshot(raw).ok)return 'Material plan exceeds supported bounds.';
 try{localStorage.setItem(farmMaterialKey(),raw);return 'Saved to Smart Farming → Materials. Quantities are a calculation snapshot.'}catch(e){return 'Unable to save checklist.'}
}
function farmClearMaterials(){
 const state=farmReadMaterials();if(!state.ok||!state.value||!confirm('Clear this saved material checklist?'))return;
 try{localStorage.removeItem(farmMaterialKey());render()}catch(e){alert('Unable to clear checklist.')}
}
function farmMaterialPanel(compact=false){
 const state=farmReadMaterials(),v=state.value;
 if(!state.ok)return card('<h2>Material checklist</h2><p class="warn">Saved material plan is unreadable. Existing data has been preserved.</p>');
 if(!v)return card('<h2>Material checklist</h2><p>Calculate a resolved recipe plan in Blueprints, then save its missing-material list here.</p>'+(!mobileMode()?'<button onclick="farmSelectView(\'Blueprints\')">Open Blueprints</button>':'') );
 return card('<h2>Material checklist · '+v.items.length+' records</h2><p>'+esc(craftLabel(v.recipe))+' · '+v.batches+' recipe batch(es) · '+esc(v.pool)+' · '+esc(new Date(v.created).toLocaleString())+'</p><p class="muted">'+(v.stockUsed?'After reported stock at calculation time.':'Without inventory subtraction.')+' '+(v.expanded?'Unique intermediate recipes expanded.':'Direct ingredients only.')+' Snapshot only; quantities do not update when inventory changes. Recalculate before crafting.</p>'+v.items.map(x=>'<div class="farm-material-row"><div class="ledger-line"><span>'+esc(craftLabel(x.record))+'<small>'+esc(x.record)+'</small></span><strong>×'+x.quantity+'</strong></div>'+farmGraphControl(x.record)+'</div>').join('')+'<div class="filters">'+(!mobileMode()?'<button onclick="farmSelectView(\'Blueprints\')">Recalculate in Blueprints</button>':'')+'<button onclick="farmClearMaterials()">Clear checklist</button></div>');
}
function farmingWorkspace(d){
 const classes=(d.character.masteries||[]).map(m=>String(m.name).toLowerCase()).sort().join('/');
 const identity=wishKey();if(farmWorkspaceIdentity!==identity){farmWorkspaceIdentity=identity;farmWorkspaceView='Equipment';farmPlanTracked=false;farmSearchMemo=null;farmResetView()}
 const curated=classes==='necromancer/occultist',views=mobileMode()?['Equipment','Materials','Farming plan']:['Equipment','Blueprints','Materials','Farming plan'];
 if(!views.includes(farmWorkspaceView))farmWorkspaceView='Equipment';
 const heading=card('<div class="workspace-title"><small>ACQUISITION PLANNER</small><h2>Smart Farming</h2><p>Find gear, plan crafting and organise your next farming session.</p><div class="workspace-actions"><button onclick="switchTab(\'Equipment\')">Current equipment</button><button onclick="switchTab(\'Build advice\')">Build settings</button></div></div><nav id="farmWorkspaceNav" class="farm-workspace-nav" aria-label="Smart Farming views">'+views.map(v=>'<button type="button" aria-pressed="'+(farmWorkspaceView===v)+'" data-view="'+esc(v)+'" onclick="farmSelectView(this.dataset.view)">'+esc(v)+'</button>').join('')+'</nav>');
 if(farmWorkspaceView==='Blueprints')return heading+recipePanel()+farmDatabaseSearchPanel();
 if(farmWorkspaceView==='Materials')return heading+farmMaterialPanel()+farmDatabaseSearchPanel();
 if(farmWorkspaceView==='Farming plan')return heading+farmPlanPanel(d,curated)+campaignEvidence(d);
 return heading+(classes==='necromancer/occultist'?farmPanel(d)+farmDiscoveryPanel(d)+farmDatabaseSearchPanel()+campaignEvidence(d):card('<h3>Build coverage</h3><p>Curated routes currently target Cabalist summoners. Other builds can use the local database search and checklist without mastery-specific ranking.</p>')+farmDatabaseSearchPanel())+farmingJournal();
}
let encounterAutoLoadKey=null;
function autoLoadEncounterModels(){
 if(mobileMode()||petModelData||petModelBusy||uiUpdateBusy||bulkRunning||skillBusy||recipeBusy||petRootBusy||petCombatBusy||!S?.data?.character?.name||!S.updated)return;
 const key=JSON.stringify([S.data.character.name,S.updated]);
 if(encounterAutoLoadKey===key)return;
 encounterAutoLoadKey=key;loadPetModels();
}
function encounterPage(d){
 if(mobileMode())return card('<div class="workspace-title"><small>COMBAT PLANNING</small><h2>Boss Encounter</h2><p>Local combat model requests are available on the desktop installation. The phone gateway is read-only.</p><button onclick="switchTab(\'Build advice\')">Review build</button></div>');
 return card('<div class="workspace-title"><small>COMBAT PLANNING</small><h2>Boss Encounter</h2><p>Existing local combat evidence loads automatically when you open this page. Compare hypothetical encounters and review observations without re-entering skills.</p></div><button class="workspace-primary" id="petModelLoad" onclick="loadPetModels()" '+(petModelBusy?'disabled':'')+'>Refresh combat models</button><div id="petModelStatus" role="status">'+(petModelData?petRankPanel():'<p>Combat models have not been loaded. No effective DPS is inferred.</p>')+'</div>')+buildSection('Advanced extraction and raw records',petRootPanel());
}
function farmVisibleRows(rows,filters,tracked){
 const q=String(filters.query||'').trim().toLowerCase(),w=new Set(tracked||[]);
 return rows.filter(r=>(filters.status==='All'||r.status===filters.status)
 &&(!filters.area||filters.area==='All'||r.x.area===filters.area)&&(filters.slot==='All'||r.x.slot===filters.slot)&&(!filters.accessible||r.open===true)
 &&(!filters.tracked||!!r.base&&w.has(r.base.record))
 &&(!q||[r.x.name,...(r.x.aliases||[]),r.x.enemy,r.x.area,r.x.slot,r.x.reason,r.base?.record].some(v=>String(v||'').toLowerCase().includes(q))));
}
function farmReviewNow(rows){return rows.filter(r=>r.status==='Review route'&&r.open===true&&!!r.base&&!r.x.routeNote).slice(0,3)}
function farmResetView(){farmFilter='All';farmQuery='';farmAreaFilter='All';farmSlotFilter='All';farmTrackedOnly=false;farmAccessibleOnly=false}
function farmApplySearch(){farmQuery=String(el('farmTargetSearch')?.value||'').trim().slice(0,100);render()}
function farmJumpToTarget(n){farmWorkspaceView='Equipment';farmResetView();render();const target=el('farm-target-'+n);if(target){target.scrollIntoView({block:'start'});target.querySelector('button')?.focus({preventScroll:true})}}
function farmEvidenceOrder(rows){
 return [...rows].sort((a,b)=>Number(b.summary.enemy>0)-Number(a.summary.enemy>0)||Number(b.summary.vendor>0)-Number(a.summary.vendor>0)||Number(b.summary.recipe>0)-Number(a.summary.recipe>0)||Number(b.summary.loot>0)-Number(a.summary.loot>0)||a.order-b.order);
}
async function farmScanShortlist(){
 const node=el('farmShortlistEvidence'),button=el('farmScanButton');if(!node||!button||button.disabled||mobileMode()||!S)return;
 const candidates=farmReviewNow(farmRows(S.data)),scope=farmGraphScope();button.disabled=true;
 const results=[];
 try{
  for(const [order,r] of candidates.entries()){
   if(!node.isConnected||scope!==farmGraphScope())return;
   node.textContent='Checking source '+(order+1)+' of '+candidates.length+'…';
   let data;try{data=await farmGetGraph(r.base.record,true)}catch(e){data=null}
   if(!node.isConnected||scope!==farmGraphScope())return;
   results.push({r,order,summary:farmSourceSummary(data,r.base.record),data});
  }
  node.innerHTML='<p>Source evidence review · enemy, vendor, recipe and loot references first. This does not establish a better upgrade or faster drop.</p>'+farmEvidenceOrder(results).map(x=>'<article class="farm-db-result"><strong>'+esc(x.r.x.name)+'</strong><p>'+esc(x.summary.state)+' · '+x.summary.enemy+' enemy / '+x.summary.vendor+' vendor / '+x.summary.recipe+' recipe / '+x.summary.loot+' loot-table groups'+(x.summary.limited?' · limited':'')+'</p><button onclick="farmJumpToTarget('+x.r.n+')">Review target</button><details><summary>Exact source chains</summary>'+farmGraphMarkup(x.data,x.r.base.record)+'</details></article>').join('')+(!results.length?'<p>No eligible shortlist targets; confirm access and tiers first.</p>':'');
 }finally{button.disabled=false}
}
function farmStartPanel(rows){
 const now=farmReviewNow(rows),waiting=rows.filter(r=>r.status==='Access unconfirmed').length,owned=rows.filter(r=>r.status==='Already owned').length,futureOwned=rows.filter(r=>r.status==='Owned future tier').length;
 return '<section class="farm-start"><h3>What should I review first?</h3><p class="muted">Based on your level, build and saved destination riftgate or manually confirmed access. These are leads, not guaranteed upgrades or fastest routes.</p>'+
 (now.length?'<div class="farm-shortlist">'+now.map((r,i)=>'<button type="button" onclick="farmJumpToTarget('+r.n+')"><small>Review '+(i+1)+' · '+esc(r.x.slot)+'</small><strong>'+esc(r.x.name)+'</strong><span>'+esc(r.x.area)+' · Level '+esc(r.base.level)+'</span></button>').join('')+'</div>':'<p>No accessible, resolved, unowned leads yet. Check area access and item tiers below.</p>')+
 '<div class="farm-start-actions"><button onclick="farmResetView();farmFilter=\'Access unconfirmed\';render()">Confirm access ('+waiting+')</button><button onclick="farmResetView();farmFilter=\'Already owned\';render()">Compare owned ('+owned+')</button><button onclick="farmResetView();farmFilter=\'Owned future tier\';render()">Owned for later ('+futureOwned+')</button><button onclick="farmResetView();farmTrackedOnly=true;render()">Tracked targets</button></div>'+(!mobileMode()&&now.length?'<div class="farm-scan"><button id="farmScanButton" onclick="farmScanShortlist()">Check acquisition sources for shortlist</button><div id="farmShortlistEvidence" role="status"></div></div>':'')+'</section>';
}
function farmSearchResults(data){
 if(!data?.available||!Array.isArray(data.matches))return [];
 const rows=data.matches.slice(0,50).filter(x=>x&&craftingRecordKey(x.key)&&['base','gdx1','gdx2','gdx3'].includes(x.layer)),counts=new Map();
 for(const x of rows)counts.set(x.key,(counts.get(x.key)||0)+1);
 return rows.filter(x=>counts.get(x.key)===1);
}
function farmDatabaseSearchPanel(){
 if(mobileMode())return '';
 return card('<details class="farm-db-search" data-farm-state="database-search"><summary>Find any item, blueprint, material or enemy</summary><p>Search the full local campaign index, including records outside the curated list. These are raw database identities, not ranked upgrades.</p><form class="farm-search-form" onsubmit="event.preventDefault();farmSearchDatabase()"><input id="farmDbQuery" aria-label="Search complete game index" minlength="3" maxlength="48" required placeholder="e.g. Warden, Scrap, Hellhound"><button id="farmDbSearch" type="submit">Search database</button></form><div id="farmDbResults" role="status"></div></details>');
}
function farmSearchMessage(data,rows){
 if(data?.available)return rows.length+' record matches'+(data.truncated?' · refine search for more':'');
 return ({timeout:'Search exceeded the SQL time budget. Retry or refine; absence not established.',busy:'Local database busy. Retry after indexing.',missing:'Full local index not installed.',schema:'Local index schema or SQLite version unsupported.',unreadable:'Local index unreadable or incompatible.',invalid:'Invalid search fragment.'})[data?.status]||'Full local index unavailable. Existing farming guides remain available.';
}
function farmSearchMarkup(data,query){
 const rows=farmSearchResults(data);
 return '<p>'+esc('Search: '+query+' · '+farmSearchMessage(data,rows))+'</p>'+rows.map(x=>'<article class="farm-db-result"><strong>'+esc(x.name||x.key)+'</strong><small>'+esc(String(x.class||'Unknown class')+' · '+x.layer)+'</small><small>'+esc(x.key)+'</small>'+(learnedItems[x.key]?.record===x.key?'<button type="button" data-record="'+esc(x.key)+'" onclick="farmInspectSearch(this.dataset.record)">Inspect indexed item</button>':'')+farmGraphControl(x.key)+'</article>').join('');
}
async function farmSearchDatabase(){
 const input=el('farmDbQuery'),node=el('farmDbResults'),button=el('farmDbSearch');if(!input||!node||!button||button.disabled)return;
 const q=input.value.trim();if(!/^[a-zA-Z0-9_ -]{3,48}$/.test(q)){node.textContent='Enter 3–48 letters, digits, spaces, underscores or hyphens.';return}
 farmSearchMemo=null;button.disabled=true;node.textContent='Searching local index…';
 try{
  const context=farmRenderContext();
  const response=await fetch('/api/complete-index-search?q='+encodeURIComponent(q),{cache:'no-store'});if(!response.ok)throw Error('Unavailable');
  const data=await response.json();if(!node.isConnected||!farmSameEvidence(context,farmRenderContext()))return;
  if(data?.available)farmSearchMemo={context,query:q,data};node.innerHTML=farmSearchMarkup(data,q);
 }catch(e){if(node.isConnected)node.textContent='Database search unavailable; existing farming guides remain available.'}
 finally{button.disabled=false}
}
function farmInspectSearch(record){
 const x=learnedItems[record];if(!x||x.record!==record)return;
 ++lookupGeneration;hideHover();const dialog=el('lootDialog');el('lootDialogBody').innerHTML=basePanel(x)+farmCraftControl(record)+farmGraphControl(record);if(!dialog.open)dialog.showModal();dialog.scrollTop=0;hydrateArt();
}
function farmOwnedReview(current,alternative,attributeRisks){
 if(!current?.readable||!alternative?.readable)return null;
 const trade=farmRollTradeoffs(current,alternative),gains=trade.gains.filter(r=>buildRelevant(r,buildFocus,buildDamage,buildSkill));
 if(!gains.length)return null;
 const warnings=[];
 if(trade.losses.length)warnings.push('Reported defensive, skill or pet losses');
 if(trade.unmatched.length)warnings.push('Unmatched bonuses — not assumed zero');
 if(trade.mechanics.some(m=>!m.matched))warnings.push('Protected summon or conversion effect not matched');
 if(trade.triggers.length)warnings.push('Current conditional effects need review');
 if(attributeRisks.length)warnings.push('Attribute or requirement changes');
 return {gains,trade,warnings,verified:false};
}
function farmOwnedOptions(d,inventory){
 const equipment=d.equipment||[],level=equipLevel(d.character?.level),result=[];
 if(level===null)return result;
 for(const [n,i] of (inventory||[]).entries()){
  const key=itemRecordKey(i.fields?.basename),base=learnedItems[key],sl=slot(i);
  if(!key||!base||base.record!==key||!gearSlots.includes(sl)||!cleanRolledText(i.rolledTooltip))continue;
  if(!/^(Inventory bag|Shared stash tab|Personal stash tab) \d+$/.test(i.location||''))continue;
  const req=equipLevel(actualRequirement(i));
  if(req===null||req>level||requirementReview(i,d).blocked)continue;
  const replacement=farmReplacementSet({slot:sl},base,equipment);
  if(replacement.items.length!==1||!replacement.complete)continue;
  const current=replacement.items[0],currentKey=itemRecordKey(current.fields?.basename||current.basename);
  if(sl==='Weapon'||sl==='Off-hand'){
   const weapon=equipment.filter(e=>e.slot==='Weapon'),currentWeapon=weapon.length===1?learnedItems[itemRecordKey(weapon[0].fields?.basename||weapon[0].basename)]:null;
   if(farmWeaponHands(currentWeapon)!==1||sl==='Weapon'&&replacement.hands!==1)continue;
  }
  const source=equippedEvidenceSource(current);if(source.partial||!cleanRolledText(source.text))continue;
  const before=loadoutEvidence(source.text),after=loadoutEvidence(i.rolledTooltip),review=farmOwnedReview(before,after,attributeSwapRisk(before,after));
  if(review)result.push({n,i,current,review,sameBase:currentKey===key});
 }
 return result.sort((a,b)=>a.review.warnings.length-b.review.warnings.length||b.review.gains.length-a.review.gains.length||a.n-b.n);
}
function farmOwnedPanel(){
 return card('<details id="farmOwnedOptions" data-farm-state="owned-options"><summary>Check your owned gear before farming</summary><p>Review already-owned rolls with at least one matched build-relevant gain. This is not a best-in-slot list; set effects, requirements and combat impact remain unverified.</p><button type="button" onclick="farmShowOwnedOptions()">Check bag and stash</button><div id="farmOwnedResult" role="status"></div></details>');
}
function farmShowOwnedOptions(){
 const node=el('farmOwnedResult');if(!node||!S)return;
 const rows=farmOwnedOptions(S.data,S.inventory);
 node.innerHTML='<p>'+rows.length+' comparison leads · ambiguous slots and weapon swaps withheld.</p>'+rows.slice(0,8).map(r=>'<article class="farm-owned-option"><div class="planner-option">'+artwork(r.i)+'<div><strong>'+esc(r.i.name)+'</strong><small>'+esc(r.i.location)+' · '+esc(r.sameBase?'Same base, owned roll':'Compare with '+r.current.name)+'</small></div></div><p>'+r.review.gains.slice(0,3).map(g=>esc(g.label+' +'+Number(g.delta.toFixed(2))+(g.unit==='%'?' pp':g.unit))).join(' · ')+'</p>'+(r.review.warnings.length?'<p class="warn">'+esc(r.review.warnings.join(' · '))+'</p>':'<p class="muted">No extra warning in matched comparison; not proof of upgrade.</p>')+'<button onclick="lootPreview('+r.n+')">Inspect owned roll</button></article>').join('')+(rows.length>8?'<p>Showing eight leads; see Build advice for more owned gear.</p>':'')+(!rows.length?'<p>No qualifying lead in the current calculated bag/stash reports. This does not prove farming is necessary.</p>':'');
 hydrateArt();
}
function farmExactRecipes(record,evidence,pool){
 if(!craftingRecordKey(record)||!evidence?.available||!evidence.recipes||typeof evidence.recipes!=='object')return [];
 return Object.entries(evidence.recipes).filter(([key,r])=>craftingRecordKey(key)&&r?.record===key&&Array.isArray(r.output)&&r.output.length===1&&r.output[0]?.record===record&&r.output[0].resolved===true&&typeof r.output[0].kind==='string'&&!/loot|table|random/i.test(r.output[0].kind)&&Array.isArray(r.forcedOutput)&&!r.forcedOutput.length&&Number.isSafeInteger(r.outputQuantity)&&r.outputQuantity>0).map(([key,r])=>({key,name:typeof r.name==='string'&&r.name?r.name:key,quantity:r.outputQuantity,learning:recipeLearning(key,evidence,pool)})).sort((a,b)=>Number(b.learning!=='Unknown')-Number(a.learning!=='Unknown')||a.name.localeCompare(b.name)||a.key.localeCompare(b.key));
}
function farmCraftControl(record){
 if(mobileMode()||!craftingRecordKey(record))return '';
 return '<details class="farm-craft" data-farm-state="craft:'+esc(record)+'"><summary>Could I craft this instead?</summary><p>Check exact direct-output recipes, not similar names or random loot outputs.</p><button type="button" data-record="'+esc(record)+'" onclick="farmLoadCraft(this)">Check recipes</button><div role="status"></div></details>';
}
async function farmLoadCraft(button){
 const record=button.dataset.record,node=button.nextElementSibling;if(!node||!craftingRecordKey(record)||button.disabled)return;
 button.disabled=true;node.textContent='Reading local recipe evidence…';
 try{
  const response=await fetch('/api/blueprint-evidence');if(!response.ok)throw Error('Unavailable');
  const data=await response.json();if(!node.isConnected)return;
  if(data.schema!==1||!data.available){node.textContent='Structured recipe index unavailable.';return}
  recipeEvidence=data;
  const rows=farmExactRecipes(record,data,recipePool);
  node.innerHTML='<p>'+esc(rows.length?rows.length+' exact direct-output recipe reference(s)':'No exact direct-output recipe resolved. This does not prove the item is uncraftable.')+'</p>'+rows.slice(0,12).map(x=>'<div class="farm-db-result"><strong>'+esc(x.name)+'</strong><small>Output ×'+x.quantity+' · '+esc(x.learning)+'</small><button type="button" data-record="'+esc(x.key)+'" onclick="farmOpenCraft(this.dataset.record)">Plan materials</button></div>').join('')+(rows.length>12?'<p>Showing 12 recipes; inspect Blueprint Library for more.</p>':'')+'<p>Formula pool: '+esc(recipePool)+' (selected in Blueprint Library). Copied formula evidence only. Learning, station access and actual crafting eligibility are not guaranteed.</p>';
 }catch(e){if(node.isConnected)node.textContent='Local recipe evidence unavailable.'}
 finally{button.disabled=false}
}
function farmOpenCraft(record){
 if(!craftingRecordKey(record)||recipeEvidence?.recipes?.[record]?.record!==record)return;
 ++lookupGeneration;hideHover();const dialog=el('lootDialog');
 el('lootDialogBody').innerHTML='<h2>'+esc(recipeEvidence.recipes[record].name||record)+'</h2><p>'+esc(recipeLearning(record,recipeEvidence,recipePool))+'</p>'+recipeGraphMarkup(record,recipeEvidence)+farmGraphControl(record)+craftPlannerMarkup(record);
 if(!dialog.open)dialog.showModal();dialog.scrollTop=0;hydrateArt();
}
function farmPanel(d){
 const a=farmAccess(),difficulty=a.difficulty||'Unknown';farmVariants=[];
 const identity=farmKey();if(farmUiIdentity!==identity){farmUiIdentity=identity;farmResetView()}
 const allRows=farmRows(d),rows=farmVisibleRows(allRows,{query:farmQuery,area:farmAreaFilter,slot:farmSlotFilter,status:farmFilter,tracked:farmTrackedOnly,accessible:farmAccessibleOnly},wishes()),slots=['All',...new Set(allRows.map(r=>r.x.slot))],areas=['All',...new Set(allRows.map(r=>r.x.area))];
 const counts=['Review route','Check route','Already owned','Access unconfirmed','Owned future tier','Future level','Check item tier'].map(status=>({status,count:allRows.filter(r=>r.status===status).length}));
 return farmOwnedPanel()+card('<div class="farm-dashboard"><h2>Recommended targets · Cabalist</h2><p>Level '+esc(d.character.level)+' · '+esc(buildDamage)+' focus. Guide-listed item families. Normal and Veteran share saved campaign unlocks. Elite and Ultimate are separate. Destination riftgates establish travel access; nearby riftgates and quest gates require review. Enemy drop eligibility remains unverified.</p>'+farmStartPanel(allRows)+(!readFarmAccessState().ok?'<p class="warn">Saved area access is unreadable; changes are blocked to protect existing data.</p>':'')+'<details class="farm-filter-summary" data-farm-state="status-summary"><summary>All target statuses · '+allRows.length+' families</summary><div class="boss-summary">'+counts.map(x=>'<button type="button" aria-pressed="'+(farmFilter===x.status)+'" onclick="farmFilter=\''+x.status+'\';render()"><small>'+esc(x.status)+'</small><strong>'+x.count+'</strong></button>').join('')+'</div></details><div class="filters farm-filter-bar"><label>Difficulty<select aria-label="Difficulty" onchange="farmDifficulty(this.value)">'+opts(['Unknown','Normal','Veteran','Elite','Ultimate'],difficulty)+'</select></label><label>Show<select onchange="farmFilter=this.value;render()">'+opts(['All','Review route','Check route','Already owned','Access unconfirmed','Owned future tier','Future level','Check item tier'],farmFilter)+'</select></label><label>Slot<select aria-label="Farming slot" onchange="farmSlotFilter=this.value;render()">'+opts(slots,farmSlotFilter)+'</select></label><label>Area<select aria-label="Farming area" onchange="farmAreaFilter=this.value;render()">'+opts(areas,farmAreaFilter)+'</select></label></div><form class="farm-search-form" onsubmit="event.preventDefault();farmApplySearch()"><input id="farmTargetSearch" aria-label="Search recommended targets" value="'+esc(farmQuery)+'" placeholder="Item, boss or area"><button type="submit">Filter</button></form><div class="farm-filter-toggles"><label><input type="checkbox" '+(farmAccessibleOnly?'checked':'')+' onchange="farmAccessibleOnly=this.checked;render()"> Accessible areas only</label><label><input type="checkbox" '+(farmTrackedOnly?'checked':'')+' onchange="farmTrackedOnly=this.checked;render()"> Tracked only</label><button onclick="farmResetView();render()">Clear filters</button></div><p class="muted">'+rows.length+' of '+allRows.length+' targets shown</p>'+farmRouteSummary(allRows)+'<div class="farm-results">'+rows.map(r=>{const x=r.x,n=r.base?farmVariants.push(r.base)-1:-1;return '<article id="farm-target-'+r.n+'" class="farm-card farm-target-card"><div class="planner-option">'+(r.base?artwork(indexedArtworkIdentity(r.base)):'')+'<div><small>'+esc(x.slot)+'</small>'+farmQuickTitle(n,x.name,r.base?.record)+'<b class="'+(r.status==='Review route'?'good':'hint')+'">'+esc(r.status)+'</b></div></div><p class="farm-next"><strong>'+esc(farmPriorityLabel(r))+' · </strong> '+esc(farmActionText(r))+'</p><p>'+esc(x.routeNote||('Guide route: '+x.enemy+' · '+x.area))+'</p><p>'+esc(x.reason)+'</p>'+(r.review.lines.some(v=>v.includes('protected build mechanics'))?'<p class="warn farm-mechanics-warning">Protect current summon or skill mechanics before swapping.</p>':'')+'<details data-farm-state="why:'+esc(r.base?.record||r.x.name)+'"><summary>Why this target?</summary>'+bullets(r.review.lines)+'</details>'+farmCompareMarkup(r,d)+'<details data-farm-state="combat:'+esc(r.base?.record||r.x.name)+'"><summary>Combat upgrade readiness</summary><p>'+esc(r.review.combat.status)+' — no DPS rank</p>'+bullets(r.review.combat.issues)+'</details>'+(r.owned.length?'<p class="muted">Owned candidates: '+esc(r.owned.map(o=>o.i.name+(o.equipped?' (equipped)':'')+(o.exact?'':' (name match only)')).join(', '))+'</p>':'') +farmOwnershipTierMarkup(r.base,r.owned)+(r.ownedFuture?'<p class="farm-future-owned"><strong>Already owned for later:</strong> '+esc(r.ownedFuture.name)+' · reported required level '+r.ownedFuture.level+'. Recompare after levelling; attributes and trade-offs still need review.</p>':'')+farmSourceAuditMarkup(r)+(x.gate?'<p class="muted">'+esc(x.gate)+'</p>':'')+'<p class="farm-access-evidence"><strong>'+esc(r.areaEvidence.label)+'</strong>'+(r.areaEvidence.gate?' · '+esc(r.areaEvidence.gate):'')+(r.areaEvidence.note?'<small>'+esc(r.areaEvidence.note)+'</small>':'')+(r.areaEvidence.manual?'<small>Automatic evidence: '+esc(r.areaEvidence.autoLabel)+'</small>':'')+(r.areaEvidence.questNote?'<small>'+esc(r.areaEvidence.questNote)+'</small>':'')+(r.areaEvidence.count!==null?'<small>'+r.areaEvidence.count+' saved riftgate entries · '+r.areaEvidence.unresolved+' unresolved</small>':'')+'</p><label>Area access<select '+(!farmCampaignName(difficulty)?'disabled ':'')+'aria-label="Area access for '+esc(x.name)+'" onchange="farmSetAreaMode('+r.n+',this.value)">'+opts(['Auto','Accessible','Not accessible'],r.areaEvidence.manual?(r.open?'Accessible':'Not accessible'):'Auto')+'</select></label><p class="muted">'+(r.base?'Indexed eligible tier: level '+esc(r.base.level):r.tierUnresolved?'Conflicting or unknown item levels in the local index. Verify the family before selecting a tier.':r.top.length>1?'Multiple matching records at the same equip level. Check the exact variant.':'No eligible local tier resolved; verify before farming.')+'</p><div class="filters">'+(n>=0?'<button onclick="farmInspect('+n+')">Inspect tier</button>'+wishButton(r.base.record):'')+(x.familySource?'<a href="'+esc(x.familySource)+'" target="_blank" rel="noopener noreferrer">Crate confirms the item family and enemy</a>':'')+'<a href="'+esc(x.url)+'" target="_blank" rel="noopener noreferrer">Route guide</a></div>'+(r.base?farmCraftControl(r.base.record):'')+'<details class="farm-technical" data-farm-state="technical:'+esc(r.base?.record||r.x.name)+'"><summary>Source and exact record evidence</summary>'+r.top.map(v=>'<p class="muted">'+esc(v.record)+'</p>'+acquisitionLinks(v.record)+farmGraphControl(v.record)).join('')+'</details></article>'}).join('')+(rows.length?'':'<p>No targets in this category.</p>')+'</div><p class="muted">Area access uses saved destination riftgates or manual overrides; nearby riftgates are not dungeon unlocks. Tier eligibility uses the local index, and source guides may predate the installed patch. Equip level and a checked area do not establish which tier the enemy drops. Only exact indexed tier ownership suppresses a farming lead; name matches are advisory. Ranking uses evidence hints, not predicted DPS. No drop rates or exact affixes assumed.</p></div>');
}


