function wishKey(){return 'dawndesk-targets-v1:'+String(S?.config?.save||S?.data?.character?.name||'')}
function wishes(){try{const a=JSON.parse(localStorage.getItem(wishKey())||'[]');return Array.isArray(a)?a:[]}catch(e){return []}}
function toggleWish(record){
 const a=wishes(),k=String(record).toLowerCase(),n=a.indexOf(k);
 if(n>=0)a.splice(n,1);else a.push(k);
 try{localStorage.setItem(wishKey(),JSON.stringify(a.slice(0,200)))}catch(e){return}
 for(const b of document.querySelectorAll('[data-wish]')){const on=a.includes(b.dataset.wish);b.textContent=on?'Remove target':'Track target';b.setAttribute('aria-pressed',String(on))}
 const p=el('wishList');if(p){p.innerHTML=wishListHtml();hydrateArt()}
}
function wishButton(record){
 const k=String(record).toLowerCase(),on=wishes().includes(k);
 return '<button data-wish="'+esc(k)+'" aria-pressed="'+on+'" onclick="toggleWish(this.dataset.wish)">'+(on?'Remove target':'Track target')+'</button>';
}
let wishRecords=[];
function inspectWish(n){const x=wishRecords[n];if(!x)return;++lookupGeneration;hideHover();const d=el('lootDialog');el('lootDialogBody').innerHTML=basePanel(x);if(!d.open)d.showModal();d.scrollTop=0;hydrateArt()}
function wishListHtml(){
 const owned=new Set([...(S.inventory||[]).map(i=>i.fields?.basename),...(S.data.equipment||[]).map(i=>i.basename||i.fields?.basename)].filter(Boolean).map(x=>String(x).toLowerCase()));
 wishRecords=[];const a=wishes();
 return a.length?a.map(k=>{const x=learnedItems[k]||directRecords[k],n=wishRecords.push(x)-1;return '<div class="planner-option">'+(x?artwork({name:x.name,fields:{basename:k}}):'')+'<div><strong>'+esc(x?cleanGameName(x.name):k)+'</strong><small>'+esc(owned.has(k)?'Owned base item — check your roll':x?.level!=null?'Required level '+x.level:'Requirement unresolved')+'</small></div>'+(x?'<button onclick="inspectWish('+n+')">Inspect</button>':'')+wishButton(k)+'</div>'}).join(''):'<p>Track a catalogue item to create a personal farming checklist.</p>';
}

const farmSources=[
 {name:"Warden's Judgment",aliases:["Warden's Judgement"],area:"Hidden Laboratory",enemy:"Warden Krieg",slot:"Weapon",reason:"Skeleton-focused weapon; preserve your current pet conversion and summon modifiers.",damage:"Aether",priority:5,url:"https://grimdawn.fandom.com/wiki/Warden%27s_Judgement"},
 {name:"Salazar's Sovereign Blade",familySource:"https://www.grimdawn.com/guide/items/the-hunt-for-loot/",area:"Depraved Sanctuary",enemy:"Salazar, Blade of Ch'thon",slot:"Weapon",reason:"Additional granted summon; compare its scaling and loss of existing weapon modifiers.",gate:"Sanctuary access required.",priority:2,url:"https://grimdawn.fandom.com/wiki/Salazar%27s_Sovereign_Blade"},
 {name:"Halion's Crest",area:"Hanneffy Mine",enemy:"Halion",slot:"Medal",reason:"Hellhound support candidate; compare actual pet and defensive bonuses.",priority:3,url:"https://forums.crateentertainment.com/t/list-of-mi-locations-updated-for-fangs-of-asterkarn/125553"},
 {name:"Spectral Crown",area:"Bone Pit (Blood Grove)",enemy:"Wraith of Sorrows",slot:"Head",reason:"Skeleton support candidate; inspect skill modifiers on the available tier.",priority:5,url:"https://grimdawn.fandom.com/wiki/Spectral_Crown"},
 {name:"Zaria's Pendant",area:"Darkvale Village",enemy:"Zaria, the Carver",slot:"Amulet",reason:"Hellhound support candidate; compare against current amulet.",priority:3,url:"https://note.com/yoshioka_knock/n/n89161f6ae152?hl=en"},
 {name:"Bloodsworn Signet",area:"Darkvale Gate",enemy:"Karroz / Thall'Nosh encounter",slot:"Ring",reason:"Pet-oriented ring candidate; check actual rolled bonuses and player resistances.",priority:4,url:"https://note.com/yoshioka_knock/n/n89161f6ae152?hl=en"},
 {name:"Death-Watcher Pendant",routeNote:"The community guide lists both Fort Haron and the Tomb of Archon Barthollem. Verify which encounter applies to your game.",area:"Fort Haron",enemy:"Master Ravok",slot:"Amulet",reason:"Alternate pet amulet candidate; inspect bonuses before replacing existing gear.",priority:3,url:"https://forums.crateentertainment.com/t/list-of-mi-locations-updated-for-fangs-of-asterkarn/125553"}
];
function farmKey(){return 'dawndesk-farm-v1:'+String(S?.data?.character?.name||'')}
let farmFilter='All',farmVariants=[];
function farmAccessState(raw){
 const difficulties=['Normal','Elite','Ultimate'];
 const result={};
 if(raw===null||raw==='')return {ok:true,value:result};
 try{const v=JSON.parse(raw);
 if(!v||typeof v!=='object'||Array.isArray(v))return {ok:false,value:result};
 if(v.difficulty!==undefined){if(!difficulties.includes(v.difficulty))return {ok:false,value:{}};result.difficulty=v.difficulty}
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
function farmAccess(){return readFarmAccessState().value}
function farmSaveAccess(change){
 const state=readFarmAccessState();
 if(!state.ok){alert('Saved farming access is unreadable. Existing data was not overwritten.');return false}
 try{change(state.value);localStorage.setItem(farmKey(),JSON.stringify(state.value));return true}catch(e){alert('Could not save farming access.');return false}
}
function farmDifficulty(v){if(!['Normal','Elite','Ultimate'].includes(v))return;farmSaveAccess(a=>{a.difficulty=v});render()}
function farmToggle(n,on){if(!Number.isInteger(n)||!farmSources[n]||typeof on!=='boolean')return;farmSaveAccess(a=>{const k=a.difficulty||'Normal';a[k]={...(a[k]||{}),[farmSources[n].area]:on}});render()}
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
function farmReview(x,base,d,owned){
 const current=(d.equipment||[]).filter(e=>farmSlot(x)?e.slot===farmSlot(x):/weapon|hand/i.test(e.slot));
 const lines=[];
 let score=x.priority+(x.damage===buildDamage?2:0);
 if(base){
 const details=baseDetails(base),refs=details.skills||[];
 if(buildSkill.trim()&&refs.some(r=>String(r).toLowerCase().includes(buildSkill.toLowerCase()))){score+=4;lines.push('Indexed target skill rank reference');}
 if(Object.keys(base.stats||{}).some(k=>/^petBonusName/.test(k))){score+=2;lines.push('Indexed pet bonus reference');}
 if((base.linkedEffects||[]).some(l=>/^itemSkillName/.test(l.field)&&l.stats&&Object.keys(l.stats).length))lines.push('Indexed granted effect — scaling still needs review');
 }
 const currentEvidence=current.map(e=>loadoutEvidence(comparisonText(e)));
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
 const g=groups.get(key);g.targets.push({name:r.x.name,enemy:r.x.enemy,level:r.base.level});g.score=Math.max(g.score,r.score);
 }
 return [...groups.values()].sort((a,b)=>b.score-a.score||b.targets.length-a.targets.length||a.area.localeCompare(b.area));
}
function farmRouteSummary(rows){
 const groups=farmRouteGroups(rows);
 return '<details class="farm-card"><summary>Accessible farming shortlist · '+groups.length+' areas</summary><p>Grouped by manually confirmed area access and eligible indexed tier. Order follows existing build relevance hints, not travel time or expected drop rate.</p>'+(groups.length?groups.map(g=>'<div class="army-card"><strong>'+esc(g.area)+'</strong>'+g.targets.map(t=>'<p>'+esc(t.name)+' · '+esc(t.enemy)+' · equip level '+esc(t.level)+'</p>').join('')+'</div>').join(''):'<p>No eligible accessible route leads. Check access and item tiers first.</p>')+'</details>';
}
function farmRows(d){
 const a=farmAccess(),access=a[a.difficulty||'Normal']||{},level=equipLevel(d.character.level);
 const db=Object.values(learnedItems);
 const byName=new Map();
 for(const v of db){if(!v||!itemRecordKey(v.record))continue;const key=farmName(v.name);if(!key)continue;const list=byName.get(key)||[];list.push(v);byName.set(key,list)}
 return farmSources.map((x,n)=>{
 const names=new Set([x.name,...(x.aliases||[])].map(farmName));
 const matched=[...names].flatMap(k=>byName.get(k)||[]).filter(v=>slot({fields:{basename:itemRecordKey(v.record)}})===x.slot);
 const tier=farmTierCandidates(matched,level),{variants,top,base,future}=tier;
 const owned=farmOwnership(x,variants,d),open=access[x.area]===true;
 const exactTier=base&&owned.some(o=>o.exact&&o.key===itemRecordKey(base.record));
 const status=exactTier?'Already owned':x.routeNote?'Check route':!open?'Access unconfirmed':base?'Review route':future?'Future level':'Check item tier';
 const review=farmReview(x,base,d,owned);
 return {x,n,variants,top,base,owned,open,status,tierUnresolved:tier.unresolved,conflicts:tier.conflicts,score:review.score,review};
 }).sort((a,b)=>Number(b.status==='Review route')-Number(a.status==='Review route')||Number(b.open)-Number(a.open)||b.score-a.score);
}
function farmInspect(n){const x=farmVariants[n];if(!x)return;++lookupGeneration;hideHover();const d=el('lootDialog');el('lootDialogBody').innerHTML=basePanel(x);if(!d.open)d.showModal();hydrateArt()}
function farmingWorkspace(d){
 const classes=(d.character.masteries||[]).map(m=>String(m.name).toLowerCase()).sort().join('/');
 return card('<div class="workspace-title"><small>ACQUISITION PLANNER</small><h2>Smart Farming</h2><p>Choose a target, check its route and compare the indexed tier against your gear.</p><div class="workspace-actions"><button onclick="switchTab(\'Equipment\')">Current equipment</button><button onclick="switchTab(\'Build advice\')">Build settings</button></div></div>')+(classes==='necromancer/occultist'?farmPanel(d)+campaignEvidence(d):card('<h3>Build coverage</h3><p>Curated routes currently target Cabalist summoners. No other mastery-specific farming ranking is claimed.</p>'))+farmingJournal();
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
function farmPanel(d){
 const a=farmAccess(),difficulty=a.difficulty||'Normal';farmVariants=[];
 const allRows=farmRows(d),rows=allRows.filter(r=>farmFilter==='All'||r.status===farmFilter);
 const counts=['Review route','Check route','Already owned','Access unconfirmed','Future level','Check item tier'].map(status=>({status,count:allRows.filter(r=>r.status===status).length}));
 return card('<h2>Smart farming · Cabalist</h2><p>Level '+esc(d.character.level)+' · '+esc(buildDamage)+' focus. Guide-listed item families. The selected difficulty tracks your area access. Confirm access manually for each difficulty.</p>'+(!readFarmAccessState().ok?'<p class="warn">Saved area access is unreadable; changes are blocked to protect existing data.</p>':'')+'<div class="boss-summary">'+counts.map(x=>'<button type="button" aria-pressed="'+(farmFilter===x.status)+'" onclick="farmFilter=\''+x.status+'\';render()"><small>'+esc(x.status)+'</small><strong>'+x.count+'</strong></button>').join('')+'</div><div class="filters"><label>Difficulty<select aria-label="Difficulty" onchange="farmDifficulty(this.value)">'+opts(['Normal','Elite','Ultimate'],difficulty)+'</select></label><label>Show<select onchange="farmFilter=this.value;render()">'+opts(['All','Review route','Check route','Already owned','Access unconfirmed','Future level','Check item tier'],farmFilter)+'</select></label></div>'+farmRouteSummary(allRows)+rows.map(r=>{const x=r.x,n=r.base?farmVariants.push(r.base)-1:-1;return '<article class="farm-card"><div class="planner-option">'+(r.base?artwork({name:r.base.name,fields:{basename:r.base.record}}):'')+'<div><small>'+esc(x.slot)+'</small><h3>'+esc(x.name)+'</h3><b class="'+(r.status==='Review route'?'good':'hint')+'">'+esc(r.status)+'</b></div></div><p>'+esc(x.routeNote||('Guide route: '+x.enemy+' · '+x.area))+'</p><p>'+esc(x.reason)+'</p><details><summary>Why this target?</summary>'+bullets(r.review.lines)+'</details><details><summary>Combat upgrade readiness</summary><p>'+esc(r.review.combat.status)+' — no DPS rank</p>'+bullets(r.review.combat.issues)+'</details>'+(r.owned.length?'<p class="muted">Owned candidates: '+esc(r.owned.map(o=>o.i.name+(o.equipped?' (equipped)':'')+(o.exact?'':' (name match only)')).join(', '))+'</p>':'')+(x.gate?'<p class="muted">'+esc(x.gate)+'</p>':'')+'<label><input type="checkbox" '+(r.open?'checked':'')+' onchange="farmToggle('+r.n+',this.checked)"> I can access this area</label><p class="muted">'+(r.base?'Indexed eligible tier: level '+esc(r.base.level):r.tierUnresolved?'Conflicting or unknown item levels in the local index. Verify the family before selecting a tier.':r.top.length>1?'Multiple matching records at the same equip level. Check the exact variant.':'No eligible local tier resolved; verify before farming.')+'</p><div class="filters">'+(n>=0?'<button onclick="farmInspect('+n+')">Inspect tier</button>'+wishButton(r.base.record):'')+(x.familySource?'<a href="'+esc(x.familySource)+'" target="_blank" rel="noopener noreferrer">Crate confirms the item family and enemy</a>':'')+'<a href="'+esc(x.url)+'" target="_blank" rel="noopener noreferrer">Route guide</a></div>'+r.top.map(v=>'<p class="muted">'+esc(v.record)+'</p>'+acquisitionLinks(v.record)).join('')+'</article>'}).join('')+(rows.length?'':'<p>No targets in this category.</p>')+'<p class="muted">Area access is manual, tier eligibility uses the local index, and source guides may predate the installed patch. Equip level and a checked area do not establish which tier the enemy drops. Only exact indexed tier ownership suppresses a farming lead; name matches are advisory. Ranking uses evidence hints, not predicted DPS. No drop rates or exact affixes assumed.</p>');
}


const cabalistPlan=[
 ['Raise Skeletons','Necromancer','Core army damage and summon strength',1],
 ['Undead Legion','Necromancer','More skeletons and shorter resummon downtime',2],
 ['Will of the Crypt','Necromancer','Skeleton supporting damage and armour; review conversion synergy',4],
 ['Spectral Wrath','Necromancer','Review reported aether resistance reduction and activation',3],
 ['Call of the Grave','Necromancer','Temporary pet burst support',6],
 ['Summon Blight Fiend','Necromancer','Additional frontline pet',7],
 ['Summon Familiar','Occultist','Additional ranged pet',8],
 ['Summon Hellhound','Occultist','Additional melee pet',8],
 ['Blood of Dreeg','Occultist','Healing and support; check pet effects',5],
 ['Aspect of the Guardian','Occultist','Defensive support; check current pet effects',6],
 ['Bonds of Bysmiel','Occultist','Pet health support',5],
 ['Manipulation','Occultist','Pet damage and speed support',4],
 ['Vulnerability','Occultist','Resistance reduction; review damage-type alignment',9]
];
function pointPlanKey(d){return 'dawndesk-skill-plan-v1:'+String(d.character.name||'')}
function pointPlan(d){try{return JSON.parse(localStorage.getItem(pointPlanKey(d))||'{}')||{}}catch(e){return {}}}
function reportedPoints(value){
 if(typeof value==='string' && /^\d+$/.test(value.trim()))value=Number(value.trim());
 return Number.isSafeInteger(value)&&value>=0?value:null;
}
// A positive mastery bar is a necessary condition even for an already invested
// skill. It supplies neither the skill's tier threshold nor a parent edge.
function masteryBarEvidence(d,mastery){
 const entries=(d.character.masteries||[]).filter(m=>String(m.name).toLowerCase()===mastery.toLowerCase());
 if(entries.length!==1)return {issue:'One unambiguous '+mastery+' mastery entry is required'};
 const points=reportedPoints(entries[0].level);
 if(points===null)return {issue:mastery+' mastery investment is missing or invalid'};
 if(!points)return {issue:'No points reported in the '+mastery+' mastery bar'};
 return {points,issue:''};
}
function pointRows(d){
 const evidence=rankEvidence(d);
 const classes=new Set((d.character.masteries||[]).map(x=>String(x.name).toLowerCase()));
 return cabalistPlan.filter(x=>classes.has(x[1].toLowerCase())).map(([name,mastery,reason,priority])=>{
 const matches=evidence.filter(r=>r.mastery.toLowerCase()===mastery.toLowerCase()&&r.name.toLowerCase()===name.toLowerCase());
 const r=matches.length===1?matches[0]:null;
 const level=r?.saved??null,cap=reportedPoints(r?.normalMax);
 let issue='';
 if(!r)issue=matches.length?'Multiple mastery report rows match':'No matching mastery report row';
 else if(level===null)issue='A single valid saved rank is needed';
 else if(level===0)issue='First rank blocked: the installed mastery tier and parent requirements are unverified';
 else if(!cap||reportedPoints(r.rank)===null)issue='Invalid reported rank or normal cap';
 else if(level>cap)issue='Saved rank exceeds the reported normal cap';
 else if(r.rank===level && r.gear!==null && r.gear>=level)issue='Reported gear could account for the entire rank';
 else if(r.rank!==level && !(reportedPoints(r.gear)!==null && r.rank-level===r.gear))issue='Saved and reported ranks do not reconcile';
 const bar=masteryBarEvidence(d,mastery);
 if(!issue)issue=bar.issue;
 const known=!issue;
 return {name,mastery,bar,reason,priority:priority-(name===buildSkill?3:0)-(name==='Spectral Wrath'&&buildDamage==='Aether'?2:0),level,cap,known,issue,room:known?Math.max(0,cap-level):0};
 }).sort((a,b)=>a.priority-b.priority);
}
function pointBudget(d){return reportedPoints(d.character.unspent?.skill)}
function cleanPointPlan(d){const p=pointPlan(d),budget=pointBudget(d),out={};let left=budget??0;for(const r of pointRows(d)){const v=Math.max(0,Math.min(r.room,left,Math.floor(Number(p[r.name])||0)));if(v){out[r.name]=v;left-=v}}return out}
function changePointPlan(n,delta){const d=S.data,r=pointRows(d)[n];if(!r||!r.known)return;const p=cleanPointPlan(d),used=Object.values(p).reduce((a,b)=>a+b,0),remaining=(pointBudget(d)??0)-used;const v=Math.max(0,Math.min(r.room,(p[r.name]||0)+delta,(p[r.name]||0)+remaining));if(v)p[r.name]=v;else delete p[r.name];try{localStorage.setItem(pointPlanKey(d),JSON.stringify(p))}catch(e){}render()}
function resetPointPlan(){try{localStorage.removeItem(pointPlanKey(S.data))}catch(e){}render()}
function pointPlanner(d){
 const rows=pointRows(d),budget=pointBudget(d),p=cleanPointPlan(d),used=Object.values(p).reduce((a,b)=>a+b,0);
 if(!rows.length)return '';
 return card('<h2>Cabalist skill point planner</h2><p class="muted">Plan additions to invested skills. The saved rank must match the mastery report directly or after accounting for an explicit gear bonus. A positive reported mastery bar is required. First ranks stay blocked until the installed skill tree supplies the tier and parent requirements.</p><div class="ledger-line"><span>Unspent points reported</span><b>'+esc(budget??'Unknown')+'</b></div><div class="ledger-line"><span>Planned / remaining</span><b>'+used+' / '+esc(budget===null?'Unknown':budget-used)+'</b></div><button onclick="resetPointPlan()">Clear plan</button>'+rows.map((r,n)=>'<article class="farm-card"><div class="planner-option">'+nativeSkillIcon(r.name)+'<div><strong>'+esc(r.name)+'</strong><small>'+esc(r.mastery)+'</small></div></div><p>'+esc(r.reason)+'</p><p class="muted">'+(r.known?'Saved '+r.level+' / normal cap '+r.cap+' · '+r.bar.points+' mastery points reported':esc(r.issue))+'</p>'+(r.known&&r.room>0?'<div class="filters"><button aria-label="Remove planned point" onclick="changePointPlan('+n+',-1)" '+(!p[r.name]?'disabled':'')+'>−</button><strong>+'+(p[r.name]||0)+' planned</strong><button aria-label="Add planned point" onclick="changePointPlan('+n+',1)" '+(budget===null||used>=budget||(p[r.name]||0)>=r.room?'disabled':'')+'>+</button></div>':'')+'</article>').join('')+'<p class="muted">Advisory priorities, not simulated DPS. No save file modifications. Verify allocation in Grim Dawn before spending points.</p>');
}
function campaignEvidence(d){
 const c=d.character||{},keys=Object.keys(d.sections||{}).filter(k=>/^(?:quests?|campaign|riftgates?|waypoints?|factions?|reputation|difficulty)(?:\b|:)/i.test(k));
 return card('<h2>Campaign evidence</h2><p class="muted">'+(keys.length?'Potential campaign sections detected; their completion semantics have not been verified.':'No structured campaign unlock or faction sections detected in the current character export.')+'</p>'+ (keys.length?keys.map(k=>'<details><summary>'+esc(k)+'</summary>'+pre(String(d.sections[k]))+'</details>').join(''):'')+'<p>Use the manual access checkboxes in Smart farming until save-field extraction is validated. Character level alone does not prove story access.</p>');
}

function farmingJournal(){return card('<h2>Acquisition checklist</h2><p class="muted">Tracks desired base items and detects ownership after synchronisation. Drop locations and exact affix requirements are not verified.</p><div id="wishList">'+wishListHtml()+'</div>')}


