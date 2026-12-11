const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const js=html.slice(html.indexOf('<script>')+8,html.lastIndexOf('</script>'));
new Function(js);
function extract(name,next){const a=js.indexOf('function '+name+'('),b=js.indexOf('function '+next+'(',a+1);assert(a>=0&&b>a,name);return js.slice(a,b)}
const portable=new Function(extract('portablePlans','portableCurrentPlans')+'return portablePlans')();
assert.deepEqual(portable({skills:{A:2,B:-1,C:1000},devotions:{X:1,goals:{X:true,Y:true}},farm:{difficulty:'bad',Normal:{Town:true,Fake:true}}},['A','B','C'],['X'],['Town']),{skills:{A:2},devotions:{X:1,goals:{X:true}},farm:{Normal:{Town:true},Elite:{},Ultimate:{}}});
const risk=new Function(extract('attributeSwapRisk','buildRoadmap')+'return attributeSwapRisk')();
const a={map:new Map([['p',{scope:'player',label:'Physique',value:20}]])},b={map:new Map([['p',{scope:'player',label:'Physique',value:10}]])};
assert.deepEqual(risk(a,b),['Physique']);assert.deepEqual(risk(a,a),[]);
const pick=new Function(extract('uniquePlan','loadoutPlan')+'return uniquePlan')();
const picks=pick([{j:0,options:[{n:1,diff:8},{n:2,diff:7}]},{j:1,options:[{n:1,diff:9},{n:3,diff:2}]}]);
assert.equal(picks.length,2);assert.equal(new Set(picks.map(p=>p.n)).size,2);assert.equal(new Set(picks.map(p=>p.j)).size,2);
const aux=new Function(extract('auxReferences','auxLabel')+'return auxReferences')();
assert.equal(aux({fields:{a:'records/items/foo.dbr',b:'records/skills/copy (5) of _blank.dbr'}}).length,2);
console.log('Passed: syntax, portable profile validation, attribute protection, unique loadout selection, record reference parsing.');


const conflict=[{j:0,options:[{n:0,diff:10},{n:1,diff:9}]},{j:1,options:[{n:0,diff:9}]}];
assert.equal(pick(conflict).reduce((a,b)=>a+b.diff,0),18);
let seed=123;
const rand=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
function brute(g,i=0,used=new Set()){
 if(i===g.length)return 0;
 let best=brute(g,i+1,used);
 for(const o of g[i].options)if(!used.has(o.n)&&o.diff>0){
 used.add(o.n);best=Math.max(best,o.diff+brute(g,i+1,used));used.delete(o.n);
 }
 return best;
}
for(let k=0;k<250;k++){
 const g=Array.from({length:1+Math.floor(rand()*5)},(_,j)=>({j,options:Array.from({length:7},(_,n)=>({n,diff:Math.floor(rand()*20)-4})).filter(()=>rand()>.45)}));
 const p=pick(g);assert.equal(p.reduce((a,b)=>a+b.diff,0),brute(g));assert.equal(new Set(p.map(x=>x.n)).size,p.length);
}
const reduction={map:new Map([['r',{scope:'player',label:'Attribute requirements',value:-15}]])};
assert.equal(risk(reduction,{map:new Map([['r',{scope:'player',label:'Attribute requirements',value:-5}]])}).length,1);
console.log('Passed: 250 exhaustive matching comparisons and signed requirement reduction protection.');

const mechanics=new Function(extract('conversionConflicts','conversionPanel')+'return {conversionConflicts,rrMatches,rrSummary}')();
const conv=mechanics.conversionConflicts([{scope:'All pets',from:'Physical',to:'Aether',amount:99},{scope:'All pets',from:'Physical',to:'Vitality',amount:30},{scope:'Player',from:'Physical',to:'Aether',amount:50}]);
assert.equal(conv.length,2);assert.equal(conv[0].total,129);assert.equal(conv[0].competing,true);assert.equal(conv[0].overBudget,true);assert.equal(conv[1].competing,false);
assert.equal(mechanics.rrMatches('Poison & Acid','Acid'),true);assert.equal(mechanics.rrMatches('Elemental','Aether'),false);assert.equal(mechanics.rrMatches('Elemental','Cold'),true);
console.log('Passed: conversion scope conflicts and resistance type matching.');

// Exercise the production scoring functions together, before the browser startup calls.
const start=js.lastIndexOf('}restoreBuildProfile();');
assert.ok(start>0);
const engine=new Function(js.slice(0,start+1)+
 'return {scenarioEvidence,loadoutEvidence,adaptiveRank,rrCategory,rrEvidenceGroups,setup(d){S={data:d,inventory:[]}}}')();
const pet=lines=>'Rare Ring\nBonus to All Pets\n'+lines.map(l=>'  '+l).join('\n');
const convert='99% Physical Damage converted to Fire Damage';
const conditional='Granted Skills\n  Battle Cry\n    Bonus to All Pets\n      +90% Elemental Damage\n      '+convert;
const elemental=pet(['+12% Elemental Damage']);
const mixed=pet(['+12% Elemental Damage','+3% Fire Damage',convert]);
for(const type of ['Fire','Cold','Lightning'])assert.equal(engine.scenarioEvidence(elemental,type).score,12);
for(const type of ['Aether','Acid','Physical','Pierce'])assert.equal(engine.scenarioEvidence(elemental,type).score,0);
assert.equal(engine.scenarioEvidence(pet(['+9% Pierce Damage']),'Pierce').score,9);
assert.equal(engine.scenarioEvidence(mixed,'Fire').score,15);
assert.equal(engine.scenarioEvidence(pet(['12 Elemental Damage']),'Fire').score,0);
for(const t of [conditional,convert,pet([convert]),'Raise Skeletons\n  '+convert]){
 assert.equal(engine.scenarioEvidence(t,'Fire').score,0);
 assert.equal(engine.loadoutEvidence(t).score,0);
}
assert.equal(engine.scenarioEvidence(conditional+'\n'+elemental,'Fire').score,12);
assert.equal(engine.scenarioEvidence('Rare Ring\n  Bonus to All Pets\n    +12% Elemental Damage','Cold').score,12);
const d={character:{masteries:[]},equipment:[{name:'Fixture',slot:'Ring',rolledTooltip:mixed},{name:'Proc',slot:'Ring',rolledTooltip:conditional}],
 sections:{'Fixture 1/1 stars':'20% Reduced target’s Elemental Resistances for 3 Seconds\n25 Reduced target\'s Resistances for 6 Seconds'}};
engine.setup(d);
const ranked=engine.adaptiveRank(d).rows;
assert.equal(ranked.find(r=>r.type==='Fire').signal,15);
assert.equal(ranked.find(r=>r.type==='Fire').conversion,99);
assert.equal(ranked.find(r=>r.type==='Cold').signal,12);
assert.equal(ranked.find(r=>r.type==='Fire').rr.length,2);
assert.equal(ranked.find(r=>r.type==='Aether').rr.length,1);
assert.equal(engine.rrEvidenceGroups(d).get('Flat reduced resistance')[0].amount,25);
assert.equal(engine.rrCategory('20% Reduced Freeze Duration'),null);
assert.equal(engine.rrCategory('20% Chance of Reduced Resistances'),null);
console.log('Passed: summoner ranking, conditional tooltip scope, conversion review and timed resistance wording.');

// One item family, two equip tiers, and one exact table entry. All paths are synthetic.
const acquisition=new Function('localStorage',js.slice(0,start+1)+
 'return {farmRows,acquisitionLinks,acquisitionEvidence,acquisitionShortlist,setup(d,items,aux,recipes,owned){S={data:d,inventory:owned};learnedItems=items;auxData=aux;recipeData=recipes}}')(
 {getItem:()=>JSON.stringify({difficulty:'Elite',Elite:{'Depraved Sanctuary':true}})});
const family="Salazar's Sovereign Blade",itemDir='records/items/gearweapons/swords/';
const low={record:itemDir+'low.dbr',name:family,level:10,stats:{petBonusName:'fixture'}};
const high={...low,record:itemDir+'high.dbr',level:'20'};
const table='records/items/loottables/direct.dbr',parent='records/items/loottables/parent.dbr';
const auxRows=[
 {kind:'loot table',record:table,fields:{lootName1:low.record.toUpperCase().replaceAll('/','\\'),lootName2:'text '+high.record,description:high.record,lootName3:table}},
 {kind:'loot table',record:parent,fields:{lootName1:table}}
];
const recipes=[{kind:'blueprint',record:'records/items/blueprints/fixture.dbr',fields:{reagent:high.record}}];
const character={character:{name:'Fixture',level:20},equipment:[]};
function routeRows(items,owned=[],level=20){
 const report={...character,character:{...character.character,level}};
 acquisition.setup(report,items,auxRows,recipes,owned);
 return acquisition.farmRows(report).find(row=>row.x.name===family);
}
const ownedLow={name:family,fields:{basename:low.record}};
assert.equal(routeRows([low,high],[ownedLow]).status,'Review route');
assert.equal(acquisition.acquisitionEvidence(high.record).length,1);
assert.equal(acquisition.acquisitionEvidence(low.record)[0].field,'lootName1');
assert.match(acquisition.acquisitionLinks(low.record),/Referenced by table records\/items\/loottables\/parent.dbr/);
assert.match(acquisition.acquisitionLinks(high.record),/Blueprint reference · role unverified/);
assert.doesNotMatch(acquisition.acquisitionLinks(high.record),/Exact table entry/);
assert.equal(routeRows([low,high],[ownedLow],12).status,'Already owned');
assert.equal(routeRows([low,high],[],5).status,'Future level');
for(const bad of [null,'',true,[],1.5,-1])assert.equal(routeRows([{...low,level:bad}]).status,'Check item tier');
assert.equal(routeRows([low],[],null).status,'Check item tier');
const tied={...high,record:itemDir+'other.dbr'};
for(const variants of [[low,high,tied],[tied,high,low]]){
 const row=routeRows(variants,[ownedLow]);
 assert.equal(row.status,'Check item tier');assert.equal(row.base,null);assert.equal(row.top.length,2);
}
assert.equal(routeRows([{...low,record:'records/items/gearhead/same.dbr'}]).variants.length,0);
console.log('Passed: exact loot and parent fields, blueprint-only reference, tier identity, ties, unknown levels and ownership.');
assert.equal(acquisition.farmRows(character).find(row=>row.x.name==='Death-Watcher Pendant').status,'Check route');

const army=new Function(js.slice(0,start+1)+'return {armySnapshot,armyCompare}')();
function cabalist(hit,grant,overrides={}){
 const grantText=grant?'\nGranted Skills\n  Summon Ember\n    1 Summon Limit\n    6 Fire Damage':'';
 return {character:{name:'Test',level:35,difficulty:'Elite',masteries:[{name:'Necromancer'},{name:'Occultist'}],...overrides},
 sections:{'Necromancer (10)':'Raise Skeletons 3/16\n  '+hit+' Physical Damage\n  2 Summon Limit','Occultist (10)':'Summon Familiar 1/16\n  20 Health'},
 equipment:[{slot:'Ring',name:'Test ring',rolledTooltip:'Rare Ring\nBonus to All Pets\n  +15% Fire Damage\n  +5% Health'+grantText}],
 resistances:[{name:'Fire',shown:60}]};
}
const baseline=army.armySnapshot(cabalist(12,false)),morePets=army.armySnapshot(cabalist(9,true));
assert.ok(army.armyCompare(baseline,baseline).rows.every(r=>r.status==='Reported in both'));
const trade=army.armyCompare(baseline,morePets);
assert.match(trade.rows[0].before[0].lines.join(' '),/12 Physical Damage/);
assert.match(trade.rows[0].after[0].lines.join(' '),/9 Physical Damage/);
assert.equal(trade.rows.find(r=>r.status==='Alternative only').after[0].scaling,'Unknown');
assert.ok(army.armyCompare(morePets,baseline).rows.some(r=>r.status==='Current only'));
assert.equal(baseline.defenses.get('Fire'),60);assert.match(baseline.protection[0],/5% Health/);
assert.match(baseline.offense[0],/15% Fire Damage/);
for(const change of [{name:'Other'},{level:36},{difficulty:'Normal'},{masteries:[{name:'Necromancer'}]}]){
 assert.ok(army.armyCompare(baseline,army.armySnapshot(cabalist(12,false,change))).error);
}
const incomplete=cabalist(12,false);
incomplete.equipment[0].rolledTooltip=null;delete incomplete.sections['Occultist (10)'];
assert.equal(army.armySnapshot(incomplete).notes.length,2);
console.log('Passed: paired army sources, changed attack fields, added/lost summon, unknown scaling, protection and incompatible scenarios.');
const changes=new Function(js.slice(0,start+1)+'return armyDamageChanges')();
const direct=lines=>({rank:3,lines});
assert.deepEqual(changes(direct(['  12 Physical Damage']),direct(['  9 Physical Damage'])),['physical damage field: 12 → 9']);
for(const lines of [['Ability:','  9 Physical Damage'],['  9 Physical Damage','  4 Physical Damage'],['  9-12 Physical Damage'],[]]){
 assert.deepEqual(changes(direct(['  12 Physical Damage']),direct(lines)),[]);
}


const hardening=new Function(js.slice(0,start+1)+'return {armySnapshot,grantedDetails,abilityEvidence,weaponMatch,setup(d){S={data:d,inventory:[]}}}')();
const buffOnly=cabalist(12,false);
buffOnly.equipment[0].rolledTooltip='Rare Ring\nGranted Skills\n  Battle Cry\n    Scales with your pet bonuses\n    +20% Fire Damage';
const buffSnapshot=hardening.armySnapshot(buffOnly);
assert.ok(!buffSnapshot.rows.has('grant|battle cry'));
assert.ok(buffSnapshot.notes.some(n=>n.includes('Unclassified granted ability')));
const granted=hardening.grantedDetails('Rare Ring\nGranted Skills\n  Summon Ember\n    1 Summon Limit\n    +50 Health\n    +12 Defensive Ability\n    20 Armor')[0];
assert.ok(granted.lines.some(l=>l.includes('+50 Health')));
assert.ok(granted.lines.some(l=>l.includes('+12 Defensive Ability')));
assert.ok(granted.lines.some(l=>l.includes('20 Armor')));
assert.ok(granted.lines.every(l=>l.startsWith('    ')));
const conditionalCapacity='Rare Ring\nTriggered Effects\n  Raise Skeletons\n    +1 Summon Limit';
assert.ok(!hardening.abilityEvidence(conditionalCapacity,'Raise Skeletons','Aether','Pet & summon').some(m=>m.kind==='Summon capacity'));
const directCapacity='Rare Ring\nRaise Skeletons\n  +1 Summon Limit';
assert.ok(hardening.abilityEvidence(directCapacity,'Raise Skeletons','Aether','Pet & summon').some(m=>m.kind==='Summon capacity'&&m.value===1));
const nestedGrant='Rare Ring\nGranted Skills\n  Battle Cry\n    Summon Ember\n      1 Summon Limit';
assert.ok(!hardening.abilityEvidence(nestedGrant,'Raise Skeletons','Aether','Pet & summon').some(m=>m.kind==='Granted summon'));
const ambiguous=cabalist(12,false);
ambiguous.equipment=[{name:'Fixture weapon',slot:'Weapon',rolledTooltip:'Rare Sword\nBonus to All Pets\n  +10% Fire Damage'}];
const activeWeapon={name:'Fixture weapon',set:0,hand:0,tooltip:'Rare Sword\nBonus to All Pets\n  +20% Fire Damage'};
ambiguous.weaponSets={activeSet:0,items:[activeWeapon,{...activeWeapon}]};
hardening.setup(ambiguous);
assert.equal(hardening.weaponMatch(ambiguous.equipment[0]),null);
const ambiguousSnapshot=hardening.armySnapshot(ambiguous);
assert.ok(ambiguousSnapshot.notes.some(n=>n.includes('ambiguous active weapon')));
assert.equal(ambiguousSnapshot.offense.length,0);
ambiguous.weaponSets.items=[activeWeapon];
assert.equal(hardening.weaponMatch(ambiguous.equipment[0]),activeWeapon);
assert.match(hardening.armySnapshot(ambiguous).offense[0],/20% Fire Damage/);
const malformed=cabalist(12,false);malformed.resistances={Fire:60};
assert.ok(hardening.armySnapshot(malformed).notes.some(n=>n.includes('unsupported format')));
console.log('Passed: grant classification, conditional summon scope, protection fields, active weapon ambiguity and malformed defenses.');

const compatibility=new Function(js.slice(0,start+1)+'return {armySnapshot,armyCompare,equippedEvidenceSource,setup(d){S={data:d,inventory:[]}}}')();
const objectNormal=compatibility.armySnapshot(cabalist(12,false,{difficulty:{index:0,name:'Normal'}}));
const objectNormal2=compatibility.armySnapshot(cabalist(9,true,{difficulty:{index:0,name:'Normal'}}));
assert.ok(!compatibility.armyCompare(objectNormal,objectNormal2).error);
assert.ok(!compatibility.armyCompare(objectNormal,compatibility.armySnapshot(cabalist(9,true,{difficulty:' normal '}))).error);
assert.ok(compatibility.armyCompare(objectNormal,compatibility.armySnapshot(cabalist(9,true,{difficulty:{index:1,name:'Elite'}}))).error);
assert.equal(compatibility.armySnapshot(cabalist(12,false,{difficulty:{index:0}})).scenario.difficulty,null);
const mismatched=cabalist(12,false);
mismatched.equipment=[{name:'Old weapon',slot:'Weapon',rolledTooltip:'Rare Sword\nBonus to All Pets\n  +10% Fire Damage'}];
mismatched.weaponSets={activeSet:0,items:[{name:'Other weapon',set:0,hand:0,tooltip:'Rare Sword\nBonus to All Pets\n  +20% Fire Damage'}]};
compatibility.setup(mismatched);
assert.equal(compatibility.equippedEvidenceSource(mismatched.equipment[0]).partial,true);
assert.equal(compatibility.armySnapshot(mismatched).offense.length,0);
mismatched.weaponSets.items.push({name:'Old weapon',set:0,hand:0,tooltip:mismatched.equipment[0].rolledTooltip});
assert.equal(compatibility.equippedEvidenceSource(mismatched.equipment[0]).text,null);
assert.equal(compatibility.armySnapshot(mismatched).offense.length,0);
console.log('Passed: gd-edit difficulty object compatibility and conflicting active weapon records.');

const realGrant=new Function(js.slice(0,start+1)+'return {grantedDetails,armySnapshot}')();
const windowsTooltip="    Epic Offhand\n    Bonus to All Pets\n      +5% Total Speed [4-6]\n      +20% to All Damage [15-21]\n    Granted Skills\n      Summon Revenant of Og'Napesh\n      Channel the dark writings of Og'Napesh to summon his most foul revenant back\n      into the world of the living. Only one revenant can be summoned at any one\n      time. The revenant scales with Pet Bonuses.\n\n      1 Summon Limit\n      30 Second Skill Recharge\n      180 Energy Cost\n    Mark of Dreeg\n      Granted Skills\n        Dreeg's Infinite Gaze\n        Unleash the infinite gaze of Dreeg around you.\n        55 Acid Damage\n    Required Player Level: 40\n    Item Level: 40";
const actualGrants=realGrant.grantedDetails(windowsTooltip);
assert.equal(actualGrants.length,2);
assert.equal(actualGrants[0].name,"Summon Revenant of Og'Napesh");
assert.equal(actualGrants[0].scaling,'Pet-scaled (explicit tooltip)');
assert.ok(actualGrants[0].lines.some(l=>l.includes('1 Summon Limit')));
assert.equal(actualGrants[1].name,"Dreeg's Infinite Gaze");
const actualFixture=cabalist(12,false);
actualFixture.equipment=[{name:'Fixture offhand',slot:'Off-hand',rolledTooltip:windowsTooltip}];
const actualSnapshot=realGrant.armySnapshot(actualFixture);
assert.equal([...actualSnapshot.rows.keys()].filter(k=>k.startsWith('grant|')).length,1);
console.log('Passed: redacted Windows tooltip structure, wrapped grant descriptions, one Revenant source.');

const partialArmy=new Function(js.slice(0,start+1)+'return {armySnapshot,armySectionEvidence,armyReportPanel,setup(d){S={data:d,inventory:[]};armyAlternative=armySnapshot(d)}}')();
const partialFixture=cabalist(12,false);
partialFixture.equipment=[{slot:'Chest',name:'Fixture chest'},{slot:'Ring',name:'Fixture ring'}];
partialFixture.sections['Chest: Fixture chest']='Common Caster Chest Armor · item level 41 · seed 1\n  Required Spirit: 333\n\n    +4% Physique\n    Bonus to All Pets\n      +25% to All Damage\n      +7% Health\n    Granted Skills\n      Battle Cry\n        Bonus to All Pets\n          +90% Fire Damage\n\n  Silk Swatch · Common Component\n    18% Pierce Resistance';
partialFixture.sections['Ring: Fixture ring']='Common Ring · item level 42 · seed 2\n  Required Spirit: 197\n    Bonus to All Pets\n      +7% Health\n      4% Physical Resistance';
const partialSnapshot=partialArmy.armySnapshot(partialFixture);
assert.equal(partialSnapshot.offense.length,1);
assert.match(partialSnapshot.offense[0],/25% to All Damage \(partial report\)/);
assert.equal(partialSnapshot.protection.length,3);
assert.ok(partialSnapshot.notes.every(n=>n.includes('partial saved-section')));
assert.ok(!partialSnapshot.rows.has('grant|battle cry'));
partialArmy.setup(partialFixture);
const armyHtml=partialArmy.armyReportPanel(partialFixture);
assert.match(armyHtml,/class="army-card"/);
assert.match(armyHtml,/Report quality warnings/);
assert.doesNotMatch(armyHtml,/class="delta-table army-roster"/);
assert.match(armyHtml,/Insufficient data for whole-army damage/);
partialFixture.equipment.push({...partialFixture.equipment[1]});
assert.equal(partialArmy.armySectionEvidence(partialFixture,partialFixture.equipment[1]),null);
console.log('Passed: saved-section pet evidence, conditional exclusion, duplicate equipment ambiguity, responsive army cards.');

const totalsEngine=new Function(js.slice(0,start+1)+'return {armyBonusTotals,armyBonusComparison,armySkeletonFields,armySnapshot}')();
const entries=[{label:'to All Damage',unit:'%',value:25,partial:true},{label:'All Damage',unit:'%',value:20,partial:false},{label:'Health',unit:'%',value:7,partial:true},{label:'Health',unit:'',value:100,partial:false}];
const totals=totalsEngine.armyBonusTotals(entries);
assert.equal(totals.get('all damage|%').value,45);
assert.equal(totals.get('all damage|%').partial,1);
assert.equal(totals.size,3);
const delta=totalsEngine.armyBonusComparison(entries,[]);
assert.ok(delta.every(r=>r.after===null));
const skeletonFixture=cabalist(12,false);
skeletonFixture.sections['Necromancer (10)']+='\nUndead Legion 12/12\n  5 Summon Limit\n  -6 Second Skill Recharge';
skeletonFixture.equipment=[{name:'Fixture weapon',slot:'Weapon',rolledTooltip:'Rare Mace\nRaise Skeletons\n  1 Summon Limit\n  -1 Second Skill Recharge'}];
const sk=totalsEngine.armySnapshot(skeletonFixture).skeleton;
assert.equal(sk.stats.limit,2);assert.equal(sk.limit,5);assert.equal(sk.recharge,-6);assert.equal(sk.gear.length,2);
assert.equal(sk.finalCapacity,undefined);
console.log('Passed: partial bonus sums, unit isolation, missing comparison fields and skeleton modifier evidence.');

assert.match(js,/army-bonus-value/);
assert.match(js,/army-bonus-evidence/);

const mastery=new Function(
 js.slice(js.indexOf('const cabalistPlan='),js.indexOf('function changePointPlan('))+
 extract('nativeSkillGroups','nativeDevotions')+extract('rankEvidence','rankEvidencePanel')+
 "const buildSkill='',buildDamage='',localStorage={getItem:()=>JSON.stringify({'Raise Skeletons':8})};return {pointRows,cleanPointPlan,pointBudget};"
)();
function masteryReport(level,report,budget=4){
 return {character:{name:'Fixture',masteries:[{name:'Necromancer',level:12}],unspent:{skill:budget}},
 skills:[{name:'Raise Skeletons',level}],sections:{'Necromancer (12)':report}};
}
const skillName='Raise Skeletons';
function room(d){return mastery.pointRows(d).find(row=>row.name===skillName).room}
const geared=masteryReport('14','Raise Skeletons 17/16 (+3 from gear)');
assert.equal(room(geared),2);
assert.deepEqual(mastery.cleanPointPlan(geared),{[skillName]:2});
assert.equal(room(masteryReport(14,'Raise Skeletons 14/16')),2);
assert.equal(room(masteryReport(16,'Raise Skeletons 18/16 (+2 from gear)')),0);
for(const level of [0,null,'',true,[],1.5,-1]){
 assert.equal(room(masteryReport(level,'Raise Skeletons 1/16')),0);
}
for(const report of ['Raise Skeletons 15/16','Raise Skeletons 13/16 (+1 from gear)',
 'Raise Skeletons 17/16 (+2 from gear)','Raise Skeletons 14/0',
 'Raise Skeletons 14/16\nRaise Skeletons 14/16']){
 assert.equal(room(masteryReport(14,report)),0);
}
assert.equal(room(masteryReport(2,'Raise Skeletons 2/16 (+2 from gear)')),0);
const duplicate=masteryReport(14,'Raise Skeletons 14/16');
duplicate.skills.push({name:'RAISE SKELETONS',level:14});
assert.deepEqual(mastery.cleanPointPlan(duplicate),{});
const other=masteryReport(14,'');
other.character.masteries.push({name:'Occultist'});
other.sections['Occultist (12)']='Raise Skeletons 14/16';
assert.equal(room(other),0);
for(const raw of [true,[],[3],' ',1.5,-1]){
 const d=masteryReport(14,'Raise Skeletons 14/16',raw);
 assert.equal(mastery.pointBudget(d),null);
 assert.deepEqual(mastery.cleanPointPlan(d),{});
}
assert.deepEqual(mastery.cleanPointPlan(masteryReport(14,'Raise Skeletons 14/16','1')),{[skillName]:1});
console.log('Passed: mastery rank reconciliation, duplicate and cross-mastery evidence, caps and budgets.');
const overNormalCap=mastery.pointRows(masteryReport(17,'Raise Skeletons 17/16')).find(r=>r.name===skillName);
assert.equal(overNormalCap.known,false);
assert.equal(overNormalCap.room,0);
assert.match(overNormalCap.issue,/exceeds/);

const armyExchangeCalc=new Function(extract('armyExchange','armyExchangeValue')+'return armyExchange')();
const matchingPets={current:6,retained:6,added:2,currentBonus:110,candidateBonus:90,retainedStrength:100,addedStrength:100};
const approx=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);
const relativeArmy=armyExchangeCalc(matchingPets);
assert.equal(relativeArmy.verdict,'candidate');
approx(relativeArmy.index,120.63492063492063);
approx(relativeArmy.breakEven,31.57894736842105);
approx(armyExchangeCalc({...matchingPets,candidateBonus:100}).index,126.98412698412699);
assert.equal(armyExchangeCalc({...matchingPets,addedStrength:20}).verdict,'current');
assert.equal(armyExchangeCalc({...matchingPets,addedStrength:relativeArmy.breakEven}).verdict,'tie');
assert.equal(armyExchangeCalc({...matchingPets,retained:4,added:2,addedStrength:100}).verdict,'current');
assert.equal(armyExchangeCalc({...matchingPets,candidateBonus:130}).commonAhead,true);
assert.equal(armyExchangeCalc({...matchingPets,candidateBonus:110}).alreadyEven,true);
assert.equal(armyExchangeCalc({...matchingPets,added:0,addedStrength:''}).breakEven,null);
assert.equal(armyExchangeCalc({...matchingPets,candidateBonus:-100}).index,0);
assert.equal(armyExchangeCalc({...matchingPets,candidateBonus:-100}).breakEven,null);
assert.equal(armyExchangeCalc({...matchingPets,retained:0,added:0,retainedStrength:'',addedStrength:''}).index,0);
for(const input of [{current:''},{current:0},{retained:7},{retained:2.5},{added:-1},{added:true},{candidateBonus:Infinity},{currentBonus:-100},{addedStrength:''},{retainedStrength:[]}]){
 assert.ok(armyExchangeCalc({...matchingPets,...input}).error);
}
console.log('Passed: army break-even, equal and unequal pet output, replaced pets, zero output and invalid count/bonus guards.');

for(const level of [null,undefined,'',true,0,-1,1.5]){
 const d=masteryReport(14,'Raise Skeletons 14/16');
 d.character.masteries[0].level=level;
 assert.equal(room(d),0);
 assert.deepEqual(mastery.cleanPointPlan(d),{});
}
const twoBars=masteryReport(14,'Raise Skeletons 14/16');
twoBars.character.masteries.push({name:'NECROMANCER',level:12});
assert.equal(room(twoBars),0);
const firstRank=masteryReport(0,'Raise Skeletons 0/16');
assert.match(mastery.pointRows(firstRank).find(r=>r.name===skillName).issue,/First rank blocked/);
const spell=masteryReport(14,'Raise Skeletons 14/16');
spell.character.masteries.push({name:'Occultist',level:0});
spell.sections['Occultist (0)']='Blood of Dreeg 1/16';
spell.skills.push({name:'Blood of Dreeg',level:1});
assert.equal(room(spell),2);
assert.equal(mastery.pointRows(spell).find(r=>r.name==='Blood of Dreeg').room,0);
console.log('Passed: independent mastery investment, invalid or duplicate bars, blocked first ranks and plan cleaning.');

const nextPoint=new Function('pointBudget','cleanPointPlan','pointRows',extract('cabalistPointAction','cabalistGearAction')+'return cabalistPointAction')(
 d=>d.budget,d=>d.plan||{},d=>d.rows||[]);
const invested={name:'Raise Skeletons',level:3,cap:16,room:13,known:true,reason:'Core army damage and summon strength'};
assert.match(nextPoint({budget:2,plan:{'Raise Skeletons':1},rows:[invested]}).action,/Plan one point in Raise Skeletons/);
assert.match(nextPoint({budget:1,plan:{'Raise Skeletons':1}}).reason,/already have a plan/);
assert.match(nextPoint({budget:0}).reason,/No unspent/);
assert.match(nextPoint({budget:null}).reason,/no valid budget/);
assert.match(nextPoint({budget:1,rows:[{name:'Raise Skeletons',issue:'No points reported in the mastery bar'}]}).reason,/No points reported/);
const gearAction=new Function('bonusWeight','buildRelevant','buildFocus','buildDamage','buildSkill',extract('cabalistGearAction','cabalistDecisions')+'return cabalistGearAction')(()=>1,()=>true,'Pet & summon','Aether','Raise Skeletons');
const bonus=(label,value)=>({label,value,unit:'%',scope:'pet'});
const recommendation=gearAction({current:{map:new Map([['damage',bonus('Aether Damage',4)],['health',bonus('Health',5)]]),mechanics:[{kind:'Granted summon',key:'pet',name:'Summon Ember'}]},pick:{next:{map:new Map([['damage',bonus('Aether Damage',12)]]),mechanics:[]}}});
assert.match(recommendation.detail,/4% → 12%/);assert.match(recommendation.detail,/Health 5% → unmatched/);assert.match(recommendation.detail,/unmatched summon grant/);
console.log('Passed: Cabalist next point, budget and lock reasons, compared gear fields and unmatched protection.');

assert.match(recommendation.reason,/\+8 percentage points of reported pet aether damage/);

const compareRows=new Function(extract('swapEvidence','reviewSwap')+'return swapEvidence')();
const matchedRing=compareRows(new Map([['pet',bonus('Aether Damage',12)]]),new Map([['pet',bonus('Aether Damage',4)]])).gains[0];
assert.equal(matchedRing.label,'Aether Damage');
assert.equal(matchedRing.delta,8);
console.log('Passed: Compare retains matched stat labels for the build verdict.');

const boss=new Function(extract('bossComponent','bossUpdate')+'return bossComponent')();
const attack={hit:50,hits:12,count:3};
assert.deepEqual(boss(attack,attack),{index:100,currentDamage:1440,alternativeDamage:1440,currentDps:48,alternativeDps:48,verdict:'tie'});
assert.equal(boss(attack,{...attack,hit:60}).index,120);
assert.equal(boss(attack,{...attack,hits:15}).index,125);
assert.equal(boss(attack,{hit:45,hits:12,count:4}).verdict,'alternative');
assert.equal(boss(attack,{hit:45,hits:9,count:4}).verdict,'current');
for(const field of ['hit','hits','count'])assert.equal(boss(attack,{...attack,[field]:''}),null);
assert.equal(boss({...attack,hits:0},attack),null);
assert.equal(boss(attack,{...attack,hits:0}).index,0);
console.log('Passed: boss component baseline, hit and activity changes, reversal, missing coverage and zero denominator.');

assert.equal(boss(attack,{...attack,hit:60}).alternativeDps,57.6);
assert.equal(boss(null,attack),null);
assert.equal(boss(attack,{...attack,count:1.5}),null);
assert.equal(boss(attack,{...attack,hit:Infinity}),null);
assert.match(js,/Not measured or whole-army DPS/);

{
const encounterTest=new Function(extract('bossEncounter','bossSources')+'return bossEncounter')();
const componentTest={source:'mastery|skeletons',attack:'Basic attack',type:'Vitality',resistance:20,confirmed:true,currentAvailable:true,alternativeAvailable:true,current:{hit:50,hits:12,count:3},alternative:{hit:60,hits:12,count:3}};
const revenantTest={...componentTest,source:'grant|revenant',currentAvailable:false,alternative:{hit:100,hits:10,count:1}};
const multiTest=encounterTest([componentTest,revenantTest],30);
assert.equal(multiTest.currentDamage,1440);assert.equal(multiTest.alternativeDamage,2528);assert.equal(multiTest.breakdown.length,2);
assert.equal(multiTest.verdict,'alternative');approx(multiTest.currentDps,48);
assert.ok(encounterTest([componentTest,{...componentTest,attack:' BASIC   ATTACK '}],30).error);
assert.ok(encounterTest([{...componentTest,confirmed:false}],30).error);
assert.ok(encounterTest([{...componentTest,resistance:101}],30).error);
assert.ok(encounterTest([componentTest,{...revenantTest,resistance:30}],30).error);
assert.ok(encounterTest([{...componentTest,current:{...componentTest.current,hits:''}}],30).error);
assert.ok(encounterTest([{...componentTest,currentAvailable:false,alternativeAvailable:false}],30).error);
assert.ok(encounterTest([{...componentTest,source:'player|Bone Harvest'}],30).error);
assert.equal(encounterTest([revenantTest],30).index,null);
assert.equal(encounterTest([{...componentTest,resistance:100}],30).verdict,'tie');
assert.equal(encounterTest([componentTest],60).currentDps,24);
assert.ok(encounterTest([componentTest],0).error);
assert.ok(encounterTest([null],30).error);
const sourceOptionsTest=new Function(extract('bossSources','bossRowMarkup')+'return bossSources')();
const optsTest=sourceOptionsTest({rows:new Map([['a',[{name:'A'}]],['b',[{name:'B'},{name:'B'}]]]),playerSkills:['Bone Harvest']},{rows:new Map([['c',[{name:'C'}]]]),playerSkills:[]});
assert.deepEqual(optsTest.map(x=>[x.key,x.current,x.alternative]),[['a',true,false],['c',false,true],['player|Bone Harvest',true,false]]);
console.log('Passed: multi-component encounters, one-sided sources, duplicate rejection, resistance and duration guards.');
}

{
const drafts=new Function(extract('bossDraftClean','bossDraftStorageKey')+'return bossDraftClean')();
const options=[{key:'mastery|skeletons',current:true,alternative:true}];
const row={source:'mastery|skeletons',attack:'Basic',type:'Vitality',resistance:'20',currentAvailable:true,alternativeAvailable:true,currentHit:'50',currentHits:'12',currentCount:'3',alternativeHit:'60',alternativeHits:'12',alternativeCount:'3',confirmed:true};
const cleaned=drafts({duration:'30',rows:[row]},options);
assert.equal(cleaned.rows[0].confirmed,false);
assert.equal(cleaned.rows[0].currentHit,'50');
assert.equal(cleaned.rows[0].alternativeHit,'60');
assert.equal(drafts({duration:'30',rows:[row]},[{...options[0],alternative:false}]).rows[0].alternativeHit,'');
assert.equal(drafts({duration:'30',rows:[{...row,currentHit:'<script>'}]},options).rows[0].currentHit,'');
assert.equal(drafts({duration:'30',rows:[{...row,resistance:'999'}]},options).rows[0].resistance,'20');
assert.equal(drafts({duration:'4',rows:[row]},options),null);
assert.equal(drafts({duration:'30',rows:[{...row,source:'unknown'}]},options).rows.length,0);
assert.equal(drafts({duration:'30',rows:Array(33).fill(row)},options),null);
const shares=new Function(extract('bossContributionRows','bossRowMarkup')+'return bossContributionRows')();
const result=shares({currentDamage:100,alternativeDamage:200,breakdown:[{current:50,alternative:80,delta:30},{current:50,alternative:120,delta:70}]});
assert.equal(result[0].delta,70);assert.equal(result[0].currentShare,50);assert.equal(result[0].alternativeShare,60);
assert.equal(shares({currentDamage:0,alternativeDamage:0,breakdown:[{current:0,alternative:0,delta:0}]})[0].currentShare,0);
assert.match(js,/data-boss-context/);assert.match(js,/Drafts stay in this browser/);
console.log('Passed: safe scenario draft restoration, coverage changes, reconfirmation and damage contribution shares.');
}

assert.match(js,/\/api\/pet-combat-status/);
assert.match(js,/\/api\/pet-combat-resolve/);
assert.match(js,/petCombatPanel\(\)/);
assert.match(js,/Verify backend v0\.79/);

{
const progress=new Function(extract('petCombatProgress','petCombatMarkup')+'return petCombatProgress')();
const base={schema:1,seeds:501,resolved:36,remaining:490,failed:0};
assert.equal(progress(base,{...base,resolved:76,remaining:510}),'continue');
assert.equal(progress(base,{...base,failed:1,remaining:489}),'continue');
assert.equal(progress(base,{...base}),'stalled');
assert.equal(progress(base,{...base,remaining:0}),'complete');
assert.equal(progress(base,{...base,resolved:-1}),'invalid');
assert.equal(progress(null,{...base,schema:2}),'invalid');
assert.match(js,/Start \/ resume automatic extraction/);
assert.match(js,/!petCombatBusy&&!petRootBusy&&!uiUpdateBusy&&attemptedStamp/);
assert.match(js,/Requires backend v0\.78|Verify backend v0\.79/);
}

{
const kit=new Function(extract('fullKitCoverage','fullKitPanel')+'return fullKitCoverage')();
const left={rows:new Map([['mastery|skeletons',[{name:'Raise Skeletons'}]],['grant|pet',[{name:'Pet'},{name:'Pet'}]]]),playerSkills:['Bone Harvest'],kitSkills:[{name:'Raise Skeletons'},{name:'Bone Harvest'},{name:'Blood of Dreeg'}],kitDevotions:[{name:'Shepherd'}]};
const right={rows:new Map([['mastery|skeletons',[{name:'Raise Skeletons'}]],['mastery|familiar',[{name:'Summon Familiar'}]]]),playerSkills:[],kitSkills:[{name:'Summon Familiar'}],kitDevotions:[]};
const k=kit(left,right);
assert.equal(k.length,6);
assert.equal(k.find(x=>x.key==='grant|pet').ambiguous,true);
assert.equal(k.find(x=>x.name==='Summon Familiar').current,0);
assert.equal(k.find(x=>x.name==='Blood of Dreeg').kind,'Skill / modifier to resolve');
assert.equal(k.find(x=>x.name==='Shepherd').kind,'Devotion to resolve');
assert.equal(k.filter(x=>x.name==='Raise Skeletons').length,1);
assert.equal(k.filter(x=>x.name==='Bone Harvest').length,1);
assert.match(js,/Full-kit simulation readiness/);
}

{
const summary=new Function(extract('petModelSummary','petModelMarkup')+'return petModelSummary')();
const attack={record:'records/hit.dbr',resolved:true,slots:['specialAttackSkillName'],fields:{offensiveFireMin:'[1 2]'}};
const m=summary({schema:1,models:[{record:'records/root.dbr',variants:[{resolved:true,attacks:[attack]},{resolved:true,attacks:[{...attack,slots:['dyingSkillName']}]},{resolved:false}]}]})[0];
assert.equal(m.variants,3);assert.equal(m.resolved,2);assert.equal(m.attacks.length,1);assert.equal(m.attacks[0].slots.length,2);assert.equal(m.attacks[0].fields.offensiveFireMin,'[1 2]');assert.equal(summary({schema:2,models:[]}),null);assert.match(js,/\/api\/pet-combat-models/);
}

{
const p=new Function(extract('petRootProgress','paintPetRoots')+'return petRootProgress')();
const before={rootCandidates:100,rootRemaining:80,rootChecked:20};
assert.equal(p(before,{...before,rootRemaining:40,rootChecked:60}),'continue');
assert.equal(p(before,before),'stalled');
assert.equal(p(before,{...before,rootRemaining:0,rootChecked:100}),'complete');
assert.equal(p(before,{...before,rootRemaining:0}),'invalid');
assert.match(js,/\/api\/pet-root-discover/);
assert.match(js,/Discover missing summon roots/);
assert.match(js,/petCombatBusy\|\|petRootBusy\|\|mobileMode/);
}

{
const api=new Function(extract('petRawNumber','petRankMarkup')+'return {petRawNumber,petAttackRank,petBaseDamage}')();
assert.equal(api.petRawNumber('[10 20]',2),20);
assert.equal(api.petRawNumber('[10 20]',3),null);
assert.equal(api.petRawNumber('10',3),10);
assert.equal(api.petRawNumber('[1 invalid]',1),null);
assert.equal(api.petRawNumber('1 2',1),null);
assert.equal(api.petAttackRank({rankExpressions:[{expression:'1'},{expression:'2'}]}),null);
assert.equal(api.petAttackRank({rankExpressions:[{expression:'0'}]}),0);
const attack={resolved:true,rankExpressions:[{expression:'2'}],fields:{offensiveFireMin:'[10 20]',offensiveFireMax:'[20 40]',offensivePhysicalMin:'5',offensiveColdMin:'10',offensiveColdMax:'2'}};
assert.deepEqual(api.petBaseDamage(attack),{rank:2,components:[{type:'Physical',min:5,max:null},{type:'Fire',min:20,max:40}]});
assert.equal(api.petBaseDamage({...attack,rankExpressions:[{expression:'0'}]}).components.length,0);
assert.equal(api.petBaseDamage({...attack,rankExpressions:[{expression:'skillLevel'}]}).components.length,0);
assert.equal(api.petBaseDamage({...attack,resolved:false}).components.length,0);
assert.match(js,/Rank-entry and base damage preview/);
}

{
const api=new Function(extract('petCharacterRank','petReportEvidence')+'return {petCharacterRank,petGearDamageEvidence,petGearScenario}')();
const model={name:'Raise Skeletons',rankPreviews:[{entry:12,variants:[{}]}]};
const row={name:'Raise Skeletons',rank:12,saved:10,gear:2};
assert.equal(api.petCharacterRank(model,[row]).entry,12);
assert.equal(api.petCharacterRank(model,[row,row]).status,'ambiguous');
assert.equal(api.petCharacterRank(model,[{...row,saved:12}]).status,'unconfirmed');
assert.equal(api.petCharacterRank(model,[{...row,gear:null}]).status,'unconfirmed');
assert.equal(api.petCharacterRank({...model,name:'unknown'},[row]).status,'unmatched');
assert.equal(api.petCharacterRank({...model,rankPreviews:[]},[row]).entry,null);
const gear=api.petGearDamageEvidence([{scope:'pet',unit:'%',label:'All Damage',value:100},{scope:'pet',unit:'%',label:'Fire Damage',value:50},{scope:'player',unit:'%',label:'Fire Damage',value:999},{scope:'pet',unit:'%',label:'Fire Damage',value:999,partial:true},{scope:'pet',unit:'',label:'Fire Damage',value:10},{scope:'pet',unit:'%',label:'Fire Damage',value:NaN}]);
assert.deepEqual(gear,{sums:{All:100,Fire:50},excluded:4});
assert.deepEqual(api.petGearScenario({type:'Fire',min:10,max:20},gear,'Pet'),{min:25,max:50,percent:150});
assert.equal(api.petGearScenario({type:'Fire',min:10,max:20},gear,'PetPlayerScaling'),null);
assert.equal(api.petGearScenario({type:'Fire',min:10,max:null},gear,'Pet'),null);
assert.equal(api.petGearScenario({type:'Fire',min:10,max:5},gear,'Pet'),null);
assert.match(js,/hypothetical additive scenario/);
}

{
const api=new Function(js.slice(js.indexOf('function cleanRolledText('),js.indexOf('function normalizedBonusLines('))+extract('petExtraTooltipEvidence','petExtraEvidenceMarkup')+extract('petRawNumber','petBaseDamage')+'return {petExtraTooltipEvidence,petRawExtraFields}')();
const x=api.petExtraTooltipEvidence('Rare Item\nBonus to All Pets\n  10-20 Fire Damage\n  30% Physical Damage Converted to Fire Damage\n  60 Burning Damage over 3 Seconds\n  20% Fire Damage\n  200% Physical Damage Converted to Fire Damage\nGranted Skill\n  Bonus to All Pets\n    999 Fire Damage');
assert.equal(x.length,3);assert.equal(x[0].min,10);assert.equal(x[0].max,20);assert.equal(x[1].percent,30);assert.equal(x[2].seconds,3);
assert.equal(api.petExtraTooltipEvidence('Rare Item\nBonus to All Pets\n  20-10 Fire Damage').length,0);
assert.equal(api.petExtraTooltipEvidence('Rare Item\nBonus to All Pets\n  50 Poison Damage over 0 Seconds').length,0);
const fields={offensiveBurnMin:'[10 20]',offensiveBurnDuration:'3',offensiveFireMin:'[50 60]',skillWeaponDamage:'[10 20]'};
assert.deepEqual(api.petRawExtraFields({resolved:true,rankExpressions:[{expression:'2'}],fields}).map(x=>x.value),[20,3,20]);
assert.equal(api.petRawExtraFields({resolved:true,rankExpressions:[{expression:'0'}],fields}).length,0);
assert.match(js,/Additional equipment evidence/);
}

{
const api=new Function(extract('combatComponentScenario','petScenarioLab')+extract('petRawNumber','petBaseDamage')+'return {combatComponentScenario,combatTimedScenario,combatTimingScenario,petTimingEvidence}')();
const base=[{type:'Physical',min:100,max:200}],flat=[{type:'Physical',min:20,max:40}],conv=[{from:'Physical',to:'Fire',percent:50}];
const hit=api.combatComponentScenario(base,flat,conv,{All:100,Fire:50},0.5);
assert.deepEqual(hit,{components:[{type:'Physical',min:110,max:220},{type:'Fire',min:137.5,max:275}],min:247.5,max:495});
assert.equal(api.combatComponentScenario(base,[],[...conv,...conv],{},1),null);
assert.equal(api.combatComponentScenario(base,[],[{from:'Physical',to:'Fire',percent:60},{from:'Physical',to:'Cold',percent:50}],{},1),null);
assert.deepEqual(api.combatComponentScenario(base,[],[{from:'Physical',to:'Fire',percent:100},{from:'Fire',to:'Cold',percent:100}],{},1).components,[{type:'Fire',min:100,max:200}]);
assert.equal(api.combatComponentScenario(base,[{type:'Fire',min:3,max:2}],[],{},1),null);
assert.equal(api.combatComponentScenario(base,[],[],{},-1),null);
assert.deepEqual(api.combatTimingScenario(100,2,10,0),{attacks:5,damage:500,average:50});
assert.deepEqual(api.combatTimingScenario(100,2,10,10),{attacks:0,damage:0,average:0});
assert.equal(api.combatTimingScenario(100,0,10,0),null);
assert.equal(api.combatTimingScenario(100,0.00001,10,0),null);
assert.deepEqual(api.combatTimedScenario(90,3,1,4,'refresh'),{applications:4,damage:120,average:30});
assert.deepEqual(api.combatTimedScenario(90,3,1,4,'stack'),{applications:4,damage:270,average:67.5});
assert.equal(api.combatTimedScenario(90,0,1,4,'refresh'),null);
assert.equal(api.combatTimedScenario(90,3,1,4,'unknown'),null);
const a={resolved:true,rankExpressions:[{expression:'2'}],fields:{skillCooldownTime:'[5 4]',skillActiveDuration:'3',offensiveFireMin:'10'}};
assert.deepEqual(api.petTimingEvidence(a).map(x=>x.value),[4,3]);
assert.equal(api.petTimingEvidence({...a,rankExpressions:[{expression:'0'}]}).length,0);
assert.match(js,/Experimental damage and timing calculator/);
}

{
const api=new Function(extract('petAutomaticCoverage','petAutomaticMarkup')+extract('cabalistRankAudit','cabalistRankAuditMarkup')+extract('petCharacterRank','petGearDamageEvidence')+extract('petRawNumber','petCharacterRank')+extract('petTimingEvidence','petScenarioLab')+'return petAutomaticCoverage')();
const attack={record:'records/hit.dbr',resolved:true,rankExpressions:[{expression:'1'}],slots:['specialAttackSkillName'],fields:{offensiveFireMin:'10',offensiveFireMax:'20',skillCooldownTime:'3'}};
const model={name:'Raise Skeletons',rankPreviews:[{entry:2,variants:[{record:'records/pet.dbr',probability:1},{record:'records/zero.dbr',probability:0}]}],variants:[{record:'records/pet.dbr',resolved:true,attacks:[attack]}]};
const ranks=[{name:'Raise Skeletons',rank:2,saved:1,gear:1}];
const a=api([model],ranks)[0];
assert.equal(a.status,'candidate rank 2');assert.equal(a.variants.length,1);assert.equal(a.attacks.length,1);assert.equal(a.attacks[0].complete,true);assert.equal(a.attacks[0].active,true);assert.equal(a.attacks[0].timing[0].value,3);
assert.equal(api([model,model],ranks)[0].status,'ambiguous root');
assert.equal(api([model],[{...ranks[0],gear:null}])[0].status,'rank mapping unresolved');
assert.equal(api([model],[])[0].status,'rank unavailable');
assert.match(js,/Automatic mastery combat coverage/);
}

{
const api=new Function(extract('petPopulationEvidence','petPopulationMarkup')+extract('summonNumbers','signedSummonModifiers')+'return {petPopulationEvidence,petGrantCoverage,petPopulationRoster}')();
const grant={name:"Summon Revenant of Og'Napesh",source:'Off-hand',lines:['1 Summon Limit','+1 Summon','8 Seconds Skill Recharge']};
const rows=new Map([["grant|summon revenant of og'napesh",[grant]]]);
const models=[{record:'records/skills/itemskills/granted/item_summonrevenantognapesh.dbr',variants:[{resolved:true}]},{record:'records/skills/itemskillsgdx3/legendary/summonrevenantognapesh.dbr',variants:[{resolved:true}]}];
assert.deepEqual(api.petPopulationEvidence(grant),{limit:1,perCast:1,recharge:8,ambiguous:false});
assert.equal(api.petPopulationEvidence({lines:['1 Summon Limit','2 Summon Limit']}).limit,null);
assert.equal(api.petPopulationEvidence({lines:['1.5 Summon Limit']}).limit,null);
assert.equal(api.petGrantCoverage(models,rows)[0].status,'multiple candidate roots');
assert.equal(api.petGrantCoverage(models,rows)[0].candidates.length,2);
assert.equal(api.petGrantCoverage(models.slice(0,1),rows)[0].status,'candidate root (unconfirmed)');
assert.equal(api.petGrantCoverage([],rows)[0].status,'root unresolved');
assert.equal(api.petPopulationRoster(new Map([['grant|duplicate',[grant,grant]]]))[0].limit,null);
assert.equal(api.petPopulationRoster(null).length,0);
assert.match(js,/Synced summon population and item grants/);
}

{
const api=new Function(extract('petEffectRows','petEffectMarkup')+extract('petRawNumber','petBaseDamage')+'return petEffectRows')();
const row={record:'records/p.dbr',class:'Skill_Passive',resolved:true,rankExpression:'2',fields:{offensiveTotalDamageModifier:'[10 20]'},payloadFields:{offensiveFireMin:'[1 2]'}};
const x=api({effectEvidence:[row]})[0];
assert.equal(x.status,'innate passive candidate');assert.equal(x.fields[0].entry,20);assert.equal(x.payload[0].value,'[1 2]');
assert.equal(api({effectEvidence:[{...row,rankExpression:'0'}]})[0].status,'base rank zero');
assert.equal(api({effectEvidence:[{...row,rankExpression:'charLevel/4+1'}]})[0].rank,null);
assert.equal(api({effectEvidence:[{...row,class:'Skill_Modifier'}]})[0].status,'modifier target unresolved');
assert.equal(api({effectEvidence:[{...row,resolved:false}]})[0].status,'missing record');
assert.match(js,/Innate abilities, modifiers and buffs/);
}

{
const api=new Function(extract('combatClassCandidate','combatKitMarkup')+extract('petRawNumber','petBaseDamage')+'return combatKitEvidence')();
const ranks=[{name:'Bone Harvest',rank:2,mastery:'Necromancer',lines:['10 Vitality Damage','3 Seconds Skill Recharge']},{name:'Raise Skeletons',rank:5},{name:'Blood of Dreeg',rank:1},{name:'Zero',rank:0}];
const index={'records/skills/playerclass08/hit.dbr':{name:'Bone Harvest',fields:{Class:'Skill_Attack',offensiveLifeMin:'[10 20]',skillCooldownTime:'3'}},'records/skills/playerclass03/buff.dbr':{name:'Blood of Dreeg',fields:{Class:'Skill_Buff'}}};
const out=api(ranks,[{name:'Shepherd',stars:5,max:5,lines:['Shepherd’s Call','25% Chance on Attack']}],index);
assert.equal(out.abilities.length,2);assert.equal(out.abilities[0].rawFields[0].preview,20);assert.equal(out.abilities[0].class,'Skill_Attack');
assert.equal(out.abilities[1].class,'Skill_Buff');assert.equal(out.constellations[0].stars,5);assert.equal(out.constellations[0].rank,undefined);
assert.equal(api(ranks,[],{}).abilities[0].status,'record unresolved');
assert.equal(api(ranks,[],{...index,'records/skills/playerclass08/other.dbr':index['records/skills/playerclass08/hit.dbr']}).abilities[0].status,'ambiguous record');
assert.match(js,/Synced player and devotion combat kit/);
assert.match(js,/await refreshSkillDB\(true\);petModelMessage/);
}

{
const api=new Function(extract('combatDefenceScenario','bossDefenceLab')+extract('combatTimingScenario','petTimingEvidence')+'return {combatDefenceScenario,combatBossScenario}')();
const c=[{type:'Physical',min:100,max:200},{type:'Fire',min:100,max:200}];
const d={resists:{Physical:20,Fire:50},reduction:{Physical:0,Fire:20},armour:50,absorption:70};
const x=api.combatDefenceScenario(c,d);
assert.deepEqual(x,{components:[{type:'Physical',min:45,max:125,effectiveResistance:20},{type:'Fire',min:70,max:140,effectiveResistance:30}],min:115,max:265});
assert.equal(api.combatDefenceScenario(c,{...d,resists:{Physical:20}}),null);
assert.equal(api.combatDefenceScenario(c,{...d,absorption:101}),null);
assert.equal(api.combatDefenceScenario([...c,c[0]],d),null);
assert.equal(api.combatDefenceScenario(c,{...d,reduction:{Physical:0,Fire:201}}),null);
assert.equal(api.combatDefenceScenario([{type:'Fire',min:100,max:100}],{...d,resists:{Fire:0},reduction:{Fire:50}}).min,150);
const y=api.combatBossScenario({components:c},d,2,10,1000);
assert.equal(y.attacks,5);assert.equal(y.average,95);assert.equal(y.hitsToKill,6);assert.equal(y.timeToKill,10);
assert.equal(api.combatBossScenario({components:c},d,0,10,1000),null);
assert.equal(api.combatBossScenario({components:c},d,2,10,0),null);
assert.equal(api.combatBossScenario({components:[{type:'Fire',min:100,max:100}]},{...d,resists:{Fire:100},reduction:{Fire:0}},2,10,1000).timeToKill,null);
assert.match(js,/Experimental boss defence calculator/);
}

{
const api=new Function(extract('combatExplicitSchedule','combatRotationDamageScenario')+extract('combatDefenceScenario','combatBossScenario')+'return combatArmyScenario')();
const d={resists:{Fire:0},reduction:{Fire:0},armour:0,absorption:0};
const a={id:'pets',count:2,interval:2,first:0,components:[{type:'Fire',min:10,max:10}]};
const b={id:'player',count:1,interval:3,first:0,components:[{type:'Fire',min:30,max:30}]};
const x=api([a,b],d,6,1000);
assert.equal(x.total,120);assert.equal(x.attacks,8);assert.equal(x.remaining,880);assert.equal(x.killTime,null);assert.equal(x.rows[0].damage,60);assert.equal(x.rows[1].damage,60);
const y=api([a,b],d,6,40);
assert.equal(y.killTime,0);assert.equal(y.total,40);assert.equal(y.rows[0].damage,16);assert.equal(y.rows[1].damage,24);
assert.equal(api([a,{...b,interval:null}],d,6,1000).status,'incomplete');
assert.equal(api([a,{...b,interval:null}],d,6,1000).total,undefined);
assert.equal(api([a,a],d,6,1000),null);
assert.equal(api([{...a,interval:0.00001}],d,6,1000),null);
assert.equal(api([{...a,first:6}],d,6,1000).total,0);
assert.equal(api([a],{...d,resists:{}},6,1000).status,'incomplete');
assert.equal(api([a],d,0,1000),null);
assert.match(js,/Multi-source encounter scenario/);
}

{
const api=new Function(extract('combatCompareScenarios','bossWorkspace')+extract('combatExplicitSchedule','combatRotationDamageScenario')+extract('combatDefenceScenario','combatBossScenario')+'return combatCompareScenarios')();
const d={resists:{Fire:0},reduction:{Fire:0},armour:0,absorption:0},a={id:'pet',count:1,interval:1,first:0,components:[{type:'Fire',min:10,max:10}]},b={...a,count:2};
assert.equal(api([a],[b],d,10,1000).winner,'B');
assert.equal(api([a],[b],d,10,50).winner,'B');
assert.equal(api([b],[a],d,10,50).winner,'A');
assert.equal(api([a],[a],d,10,50).winner,'tie');
assert.equal(api([a],[{...b,interval:null}],d,10,50).winner,null);
assert.equal(api([a],[{...b,interval:null}],d,10,50).status,'incomplete');
assert.match(js,/Boss Encounter/);
assert.match(js,/role="tablist"/);
assert.match(js,/bossRawEvidence/);
assert.match(js,/Automatic encounter not ready/);
}

{
const api=new Function(extract('automaticEncounterSources','automaticEncounterMarkup')+'return automaticEncounterSources')();
const v={record:'records/pet.dbr',resolved:true,probability:1};
const a={record:'records/hit.dbr',variant:v.record,active:true,complete:true,components:[{type:'Fire',min:10,max:20}],timing:[{field:'skillCooldownTime',value:3}]};
const coverage=[{name:'Raise Skeletons',status:'candidate rank 2',variants:[v],attacks:[a]},{name:'Summon Familiar',status:'not invested',variants:[],attacks:[]}];
const p=[{key:'mastery|raise skeletons',name:'Raise Skeletons',limit:6}];
const plan=api(coverage,p,[],{abilities:[{name:'Bone Harvest',source:'Necromancer',rank:2,status:'named candidate'}],constellations:[{name:'Shepherd'}]});
assert.equal(plan.sources.length,3);assert.equal(plan.eligible,0);assert.equal(plan.status,'incomplete');
assert.equal(plan.sources[0].reportedLimit,6);assert.equal(plan.sources[0].count,null);assert.equal(plan.sources[0].interval,null);
assert.equal(plan.sources[0].rawTiming[0].value,3);assert.equal(plan.sources[0].components[0].min,10);
assert.equal(plan.sources[1].kind,'mastery ability');assert.equal(plan.sources[2].kind,'devotion');
assert.equal(api([{...coverage[0],status:'rank mapping unresolved'}],p,[],{}).sources[0].components.length,0);
assert.match(api([{...coverage[0],variants:[{...v,probability:0.5}]}],p,[],{}).sources[0].issues.join(' '),/Invalid or incomplete/);
assert.match(api(coverage,[],[],{}).sources[0].issues.join(' '),/limit unresolved/);
assert.equal(api([],[],[{name:'Revenant',source:'Off-hand',status:'multiple candidate roots',population:{limit:1}}],{}).sources[0].kind,'item grant');
assert.match(js,/Automatic encounter source plan/);
}

{
const fn=new Function(extract('bossRecordSummary','bossRecordResult')+'return bossRecordSummary')();
const row={record:'records/creatures/enemies/boss/test.dbr',class:'Monster',fields:{characterLife:'charLevel*100'},effectiveStatsVerified:false};
assert.equal(fn({schema:1,checked:1,models:[row]}).length,1);
assert.equal(fn({schema:1,checked:1,models:[{...row,effectiveStatsVerified:true}]}).length,0);
assert.equal(fn({schema:1,checked:21,models:[]}),null);
assert.equal(fn({schema:2,checked:1,models:[]}),null);
assert.match(js,/Find actual enemy records/);
assert.match(js,/\/api\/boss-record-search/);
}

{
const run=new Function(extract('combatExplicitSchedule','combatRotationDamageScenario')+extract('combatDefenceScenario','combatBossScenario')+'return combatArmyScenario')();
const d={resists:{Physical:0},reduction:{Physical:0},armour:5,absorption:100};
const a={id:'pets',count:2,interval:1,first:0,components:[{type:'Physical',min:10,max:10}]};
assert.equal(run([a],d,6,1000).total,60);
const cycle={active:2,down:1,offset:0};
const x=run([{...a,availability:cycle}],d,6,1000);
assert.equal(x.total,40);assert.equal(x.attacks,8);assert.equal(x.rows[0].skippedHits,4);
const buff={active:1,down:2,offset:0,multiplier:2};
const y=run([{...a,availability:cycle,buffs:[buff]}],d,6,1000);
assert.equal(y.total,80);assert.equal(y.rows[0].buffedHits,4);
assert.equal(run([{...a,buffs:[{...buff,offset:6}]}],d,6,1000).total,60);
assert.equal(run([{...a,availability:{...cycle,active:0}}],d,6,1000).status,'incomplete');
assert.equal(run([{...a,buffs:[{...buff,multiplier:-1}]}],d,6,1000).status,'incomplete');
assert.equal(run([{...a,buffs:[{...buff,multiplier:0,down:0}]}],d,6,1000).total,0);
assert.equal(run([{...a,availability:{...cycle,offset:6}}],d,6,1000).total,0);
assert.equal(run([{...a,availability:cycle,buffs:[buff]}],d,6,25).killTime,0);
assert.match(js,/Optional uptime and buffs/);
}

{
const api=new Function(extract('bossLevelExpression','renderBossLevelPreview')+'return {bossLevelExpression,bossLevelPreview}')();
const e=api.bossLevelExpression;
assert.equal(e('charLevel*100+25',50),5025);
assert.equal(e('((charLevel*9)^1.29)+15',50),Math.pow(450,1.29)+15);
assert.equal(e('2^3^2',50),512);
assert.equal(e('-2^2',50),-4);
assert.equal(e('2^-2',50),0.25);
assert.equal(e('1e2 + .5',50),100.5);
for(const v of ['charLevel+lifeRegen','[10 20]','1/0','Math.pow(2,3)','2**3','2(3)','1;2','1 2','(2','', '1e999','2^1000'])assert.equal(e(v,50),null,v);
assert.equal(e('charLevel',0),null);
assert.equal(e('charLevel',1.5),null);
const p=api.bossLevelPreview({characterLife:'charLevel*100',defensiveFire:'50',characterMana:'unknown',description:'boss'},50);
assert.equal(p.length,3);assert.equal(p[0].value,5000);assert.equal(p[1].value,50);assert.equal(p[2].status,'unresolved');
assert.match(js,/Level expression preview/);
}

{
const api=new Function(extract('combatTimingConstraints','combatRotationPanel')+'return {combatTimingConstraints,combatRotationPreview}')();
const f=api.combatTimingConstraints;
assert.equal(f([{field:'skillCooldownTime',value:3}]).candidateCooldown,3);
assert.equal(f([{field:'skillCooldownTime',value:3}]).interval,null);
assert.equal(f([{field:'skillRechargeTime',value:4},{field:'skillCooldownTime',value:3}]).conflicting,true);
assert.equal(f([{field:'skillRechargeTime',value:null},{field:'skillCooldownTime',value:3}]).candidateCooldown,null);
assert.equal(f([{field:'skillActiveDuration',value:3}]).candidateCooldown,null);
const a={id:'A',cooldown:3,lock:1,first:0},b={id:'B',cooldown:1,lock:1,first:0};
const x=api.combatRotationPreview([a,b],6);
assert.deepEqual(x.events.map(e=>e.id),['A','B','B','A','B','B']);
assert.equal(x.counts[0].count,2);
assert.equal(api.combatRotationPreview([{...a,first:6}],6).events.length,0);
assert.equal(api.combatRotationPreview([a,a],6),null);
assert.equal(api.combatRotationPreview([{...a,lock:0}],6),null);
assert.equal(api.combatRotationPreview([{...a,cooldown:0}],3).events.length,3);
assert.equal(api.combatRotationPreview([{...a,lock:0.01,cooldown:0}],3600),null);
assert.match(js,/Priority rotation preview/);
}

{
const api=new Function(extract('loadoutSimulationReadiness','loadoutSimulationMarkup')+extract('fullKitCoverage','loadoutSimulationReadiness')+extract('petGearDamageEvidence','petGearScenario')+'return loadoutSimulationReadiness')();
const scenario={character:'Haai',classes:'necromancer/occultist',level:50,difficulty:'Normal'};
const a={scenario,rows:new Map([['mastery|raise skeletons',[{name:'Raise Skeletons'}]]]),bonusEntries:[{scope:'pet',unit:'%',label:'fire damage',value:20},{scope:'pet',unit:'%',label:'cold damage',value:10}],notes:[]};
const b={...a,rows:new Map(),bonusEntries:[{scope:'pet',unit:'%',label:'fire damage',value:35},{scope:'pet',unit:'%',label:'cold damage',value:100,partial:true}]};
const x=api(a,b);
assert.equal(x.winner,null);assert.equal(x.status,'incomplete');
assert.equal(x.gear.find(g=>g.type==='Fire').delta,15);
assert.equal(x.gear.find(g=>g.type==='Cold').alternative,null);
assert.equal(x.gear.find(g=>g.type==='Cold').delta,null);
assert.equal(x.excluded[1],1);
assert.match(x.sources[0].issues.join(' '),/absence unverified/);
assert.equal(api(a,{...b,scenario:{...scenario,difficulty:'Elite'}}),null);
assert.equal(api(a,{...b,scenario:{...scenario,difficulty:null}}),null);
assert.match(js,/Automatic loadout evidence comparison/);
}

{
const api=new Function(extract('combatObservationStats','combatCalibrationPanel')+'return {combatObservationStats,parseCombatObservations}')();
const samples=api.parseCombatObservations('0, 10\n2, 20\n5, 30');
const x=api.combatObservationStats(samples,{interval:2,damage:10});
assert.equal(x.count,3);assert.equal(x.elapsed,5);assert.equal(x.timing.mean,2.5);assert.equal(x.damage.median,20);assert.equal(x.intervalError,25);assert.equal(x.damageError,100);assert.equal(x.verified,false);
assert.equal(api.combatObservationStats(samples,{interval:2,damage:0}).damageError,null);
assert.equal(api.combatObservationStats(samples,null).intervalError,null);
assert.equal(api.combatObservationStats([{time:1,damage:10},{time:1,damage:20}],null),null);
assert.equal(api.combatObservationStats([{time:2,damage:10},{time:1,damage:20}],null),null);
assert.equal(api.combatObservationStats([{time:0,damage:10}],null),null);
assert.equal(api.parseCombatObservations('0,10\nabc'),null);
assert.equal(api.parseCombatObservations('0,-10'),null);
assert.equal(api.combatObservationStats(samples,{interval:0,damage:10}),null);
assert.match(js,/Observed combat calibration/);
}

{
const api=new Function(extract('combatObservationStats','combatCalibrationPanel')+'return {calibrationEntry,calibrationLibrary,calibrationSourceOptions}')();
const samples=[{time:0,damage:20},{time:1,damage:30}];
const x=api.calibrationEntry('pet|a','Normal isolated hit',samples,null);
assert.equal(x.source,'pet|a');assert.equal(x.samples.length,2);
assert.equal(api.calibrationEntry('','test',samples,null),null);
assert.equal(api.calibrationEntry('pet|a',' ',samples,null),null);
assert.equal(api.calibrationEntry('pet|a','test',[samples[0]],null),null);
assert.deepEqual(api.calibrationLibrary(JSON.stringify({schema:1,entries:[x,null]})),[x]);
assert.deepEqual(api.calibrationLibrary(JSON.stringify({schema:2,entries:[x]})),[]);
assert.deepEqual(api.calibrationLibrary('bad'),[]);
assert.deepEqual(api.calibrationLibrary(JSON.stringify({schema:1,entries:Array(31).fill(x)})),[]);
assert.equal(api.calibrationSourceOptions({sources:[{id:'a',name:'A'},{id:'a',name:'duplicate'},{id:'b',name:'B'}]})[0].id,'b');
assert.match(js,/Saved observation sets/);
assert.match(js,/combatCalibrationPanel\(plan\)/);
}

{
const api=new Function(extract('combatObservationStats','combatCalibrationPanel')+'return {calibrationStorageState,calibrationEntry}')();
const state=api.calibrationStorageState;
const entry=api.calibrationEntry('pet|a','test',[{time:0,damage:10},{time:1,damage:20}],null);
assert.equal(state(null).ok,true);
assert.equal(state('bad').ok,false);
assert.equal(state(JSON.stringify({schema:2,entries:[]})).ok,false);
assert.equal(state(JSON.stringify({schema:1,entries:[entry,null]})).ok,false);
assert.deepEqual(state(JSON.stringify({schema:1,entries:[entry]})).entries,[entry]);
assert.match(js,/save blocked to preserve existing data/);
assert.match(js,/const evidence=petReportEvidence\(\);\s*return bossWorkspace/);
}

{
const api=new Function(extract('farmAccessState','readFarmAccessState')+'return farmAccessState')();
assert.equal(api(null).ok,true);
assert.equal(api('bad').ok,false);
assert.equal(api('[]').ok,false);
assert.equal(api('{"difficulty":"Invalid"}').ok,false);
assert.equal(api('{"Normal":{"area":"true"}}').ok,false);
assert.equal(api('{"Elite":[]}').ok,false);
assert.deepEqual(api('{"difficulty":"Elite","Normal":{"area":true},"Elite":{"area":false}}').value,{difficulty:'Elite',Normal:{area:true},Elite:{area:false}});
assert.match(js,/Saved area access is unreadable/);
assert.match(js,/const allRows=farmRows\(d\)/);
}

{
const row=routeRows([low,high,{...high,record:high.record.toUpperCase()}]);
assert.equal(row.variants.length,2);
assert.equal(row.base.record,high.record);
assert.equal(row.status,'Review route');
const conflict=routeRows([low,high,{...high,level:21}]);
assert.equal(conflict.base,null);assert.equal(conflict.conflicts,1);assert.equal(conflict.status,'Check item tier');
const unknown=routeRows([low,{...high,level:null}]);
assert.equal(unknown.base,null);assert.equal(unknown.tierUnresolved,true);
assert.equal(routeRows([low,high], [{name:family,fields:{basename:'records/items/gearweapons/swords/unrelated.dbr'}}]).status,'Review route');
assert.match(js,/Conflicting or unknown item levels/);
}

{
const api=new Function(extract('combatObservationStats','combatCalibrationPanel')+'return {calibrationCoverage}')();
const plan={sources:[{id:'a',name:'A'},{id:'b',name:'B'},{id:'dup'},{id:'dup'}]};
const c=api.calibrationCoverage(plan,[{source:'a'},{source:'a'},{source:'old'},{source:'dup'}]);
assert.deepEqual(c,{total:2,matched:1,sets:2,unmatched:2,verified:0});
assert.equal(api.calibrationCoverage(plan,[]).matched,0);
assert.match(js,/Observation coverage/);
}
{
const fn=new Function(extract('farmRouteGroups','farmRouteSummary')+'return farmRouteGroups')();
const row=(area,name,score,status='Review route')=>({x:{area,name,enemy:'fixture'},score,status,open:true,base:{level:20}});
const groups=fn([row('A','one',3),row('A','two',5),row('B','three',7),row('C','owned',10,'Already owned'),{...row('D','closed',99),open:false},{...row('E','unknown',99),base:null}]);
assert.equal(groups.length,2);assert.equal(groups[0].area,'B');assert.equal(groups[1].targets.length,2);assert.equal(groups[1].score,5);
assert.match(js,/Accessible farming shortlist/);
}
{
const run=new Function(extract('combatExplicitSchedule','combatRotationDamageScenario')+extract('combatDefenceScenario','combatBossScenario')+'return combatArmyScenario')();
const a={id:'pet',count:1,interval:1,first:0,components:[{type:'Fire',min:10,max:10}]};
const d={resists:{Fire:0},reduction:{Fire:0},armour:0,absorption:0};
const x=run([{...a,buffs:[{active:1,down:1,offset:0,multiplier:1}]}],d,6,1000);
assert.equal(x.total,60);assert.equal(x.rows[0].buffedHits,0);
const y=run([{...a,buffs:[{active:1,down:1,offset:0,multiplier:2}]}],d,6,1000);
assert.equal(y.total,90);assert.equal(y.rows[0].buffedHits,3);
assert.match(js,/adjustedByMultiplier/);
}

{
const fn=new Function(extract('updateBlocked','updateApp').replace(/async\s*$/,'')+'return updateBlocked')();
assert.equal(fn([false,false]),false);assert.equal(fn([false,true]),true);assert.equal(fn([]),false);
assert.match(js,/petCombatBusy,petRootBusy,petModelBusy,bossSearchBusy,auxBusy/);
assert.match(js,/if\(uiUpdateBusy\)return/);
assert.match(js,/Unexpected update response/);
assert.match(js,/!uiUpdateBusy&&attemptedStamp/);
assert.match(js,/switchBossView\(activeBossView\)/);
assert.match(js,/Math.min\(8,entries.length\)/);
assert.match(js,/generation===artHydrationGeneration/);
assert.match(js,/if\(tab==='Inventory & stash'\)items\(\);else hydrateArt/);
assert.match(js,/a=a\|\|candidateInfo\(i\)/);
}

{
assert.match(js,/if\(tab==='Smart Farming'\)\{h=farmingWorkspace\(d\)\}/);
assert.match(js,/if\(tab==='Boss Encounter'\)\{h=encounterPage\(d\)\}/);
assert.match(js,/\['Smart Farming','⌖','Farm'\]/);
assert.match(js,/\['Boss Encounter','⚔','Boss'\]/);
assert.match(js,/if\(!target\)\{switchTab\('Smart Farming'\);return;\}/);
assert.match(js,/classes==='necromancer\/occultist'\?farmPanel/);
assert.match(js,/Local combat model requests are available on the desktop/);
assert.match(js,/buildSection\('Combat source details',automaticEncounterMarkup\(plan\)\)/);
assert.match(js,/tab==='Boss Encounter'\?'<p>'\+esc\(petModelMessage\)/);
assert.match(js,/switchBossView\(activeBossView\)/);
}

{
const api=new Function(extract('encounterDifficulty','automaticConfigPanel')+'return {encounterCategories,encounterAutoPlan}')();
const plan={sources:[{kind:'pet attack',id:'a'},{kind:'item grant',id:'b'},{kind:'mastery ability',id:'c'},{kind:'devotion',id:'d'}]};
const x=api.encounterAutoPlan(plan,[],'salazar','Elite');
assert.equal(x.sources.length,4);assert.equal(x.fullKit,true);assert.equal(x.eligible,0);assert.equal(x.damage,null);assert.equal(x.killTime,null);
assert.equal(x.categories.every(c=>c.enabled),true);
const partial=api.encounterAutoPlan(plan,['summons'],'salazar','Elite');
assert.equal(partial.sources.length,3);assert.equal(partial.fullKit,false);
assert.match(api.encounterAutoPlan(plan,[],'','').blockers.join(' '),/difficulty/);
assert.match(js,/Prepare encounter/);
assert.match(js,/automaticConfigPanel\(plan\)/);
}

{
const api=new Function(extract('encounterDifficulty','automaticConfigPanel')+'return {encounterDifficulty,encounterEvidenceAudit,encounterAutoPlan}')();
assert.equal(api.encounterDifficulty('elite'),'Elite');assert.equal(api.encounterDifficulty('veteran'),'Veteran');assert.equal(api.encounterDifficulty('unknown'),'');
const plan={sources:[{id:'a',kind:'pet attack',record:'r',components:[{}],rawTiming:[{}],reportedLimit:3},{id:'a',kind:'pet attack',record:'r'},{id:'b',kind:'item grant'}]};
const audit=api.encounterEvidenceAudit(plan);
assert.deepEqual(audit,{entries:2,duplicates:1,rawDamage:1,rawTiming:1,reportedPopulation:1,unresolved:1,verified:0});
assert.match(api.encounterAutoPlan(plan,[],'salazar','Veteran').blockers.join(' '),/Duplicate source/);
assert.equal(api.encounterAutoPlan(plan,[],'salazar','Veteran').blockers.includes('Select a difficulty'),false);
assert.match(js,/invalidateAutoEncounter/);assert.match(js,/autoCategoryCount/);
}

{
const api=new Function(extract('combatClassCandidate','combatKitMarkup')+extract('petRawNumber','petBaseDamage')+'return {combatClassCandidate,combatKitEvidence}')();
assert.equal(api.combatClassCandidate('Skill_AttackProjectile'),'role unresolved');
assert.equal(api.combatClassCandidate('Skill_Attack'),'attack-class candidate');
assert.equal(api.combatClassCandidate('Skill_Passive'),'passive-class candidate');
assert.equal(api.combatClassCandidate('Skill_Modifier'),'modifier-class candidate');
assert.equal(api.combatClassCandidate('Skill_Buff'),'buff-class candidate');
assert.equal(api.combatClassCandidate('Skill_Attack_Buff'),'attack-class candidate');
assert.equal(api.combatClassCandidate('unverified'),'role unresolved');
const assemble=new Function(extract('automaticEncounterSources','automaticEncounterMarkup')+'return automaticEncounterSources')();
const p=assemble([{name:'Summon Familiar',status:'rank unavailable',variants:[],attacks:[]}],[{key:'mastery|summon fixture',name:'Summon Fixture',limit:1}],[],{abilities:[{name:'Buff',role:'buff-class candidate',source:'fixture'}]});
assert.equal(p.sources[0].investmentUnknown,true);
assert.equal(p.sources.find(x=>x.name==='Summon Fixture').reportedLimit,1);
const config=new Function(extract('encounterDifficulty','automaticConfigPanel')+'return encounterAutoPlan')();
const x=config(p,[],'salazar','Elite');
assert.equal(x.sources.some(s=>s.name==='Summon Familiar'),false);
assert.equal(x.categories.find(c=>c.id==='effects').entries.length,1);
assert.match(x.blockers.join(' '),/investment report incomplete/);
assert.equal(x.eligible,0);
assert.match(js,/autoLoadEncounterModels\(\)/);
assert.match(js,/encounterAutoLoadKey===key/);
}

{
const run=new Function(extract('combatExplicitSchedule','rotationDamagePanel')+extract('combatRotationPreview','combatObservationStats')+extract('combatDefenceScenario','combatBossScenario')+'return {combatExplicitSchedule,combatArmyScenario,combatRotationDamageScenario}')();
const d={resists:{Fire:0},reduction:{Fire:0},armour:0,absorption:0};
const a={id:'pet',count:1,schedule:[0,2,5],components:[{type:'Fire',min:10,max:10}]};
assert.equal(run.combatArmyScenario([a],d,6,1000).total,30);
assert.equal(run.combatArmyScenario([{...a,schedule:[]}],d,6,1000).total,0);
for(const schedule of [[0,0],[2,1],[-1],[6],[NaN]])assert.equal(run.combatExplicitSchedule(schedule,6),null);
const attack=(id,cooldown,damage)=>({id,cooldown,lock:1,first:0,components:[{type:'Fire',min:damage,max:damage}]});
const x=run.combatRotationDamageScenario([attack('a',3,100),attack('b',1,50)],d,6,1000);
assert.equal(x.total,400);assert.equal(x.attacks,6);assert.equal(x.rows[0].hits,2);assert.equal(x.rows[1].hits,4);
assert.equal(run.combatRotationDamageScenario([attack('a',3,100),attack('b',1,50)],d,6,120).killTime,1);
assert.match(js,/Priority rotation with damage/);
}

{
const api=new Function(extract('combatExplicitSchedule','multiActorPanel')+extract('combatRotationPreview','combatObservationStats')+extract('combatDefenceScenario','combatBossScenario')+'return combatMultiActorScenario')();
const d={resists:{Fire:0},reduction:{Fire:0},armour:0,absorption:0};
const a=(id,cooldown,damage)=>({id,cooldown,lock:1,first:0,components:[{type:'Fire',min:damage,max:damage}]});
const actors=[{id:'player',count:1,actions:[a('A',3,100),a('B',1,50)]},{id:'pets',count:3,actions:[a('A',3,100),a('B',1,50)]}];
const x=api(actors,d,6,10000);
assert.equal(x.total,1600);assert.equal(x.attacks,24);assert.equal(x.groups[0].damage,400);assert.equal(x.groups[1].damage,1200);assert.equal(x.groups[1].hits,18);assert.equal(x.assumed,true);
const killed=api(actors,d,6,200);
assert.equal(killed.killTime,0);assert.equal(killed.total,200);assert.equal(killed.groups[0].damage,50);assert.equal(killed.groups[1].damage,150);
assert.equal(api([actors[0],actors[0]],d,6,1000),null);
assert.equal(api([{...actors[0],count:0}],d,6,1000),null);
assert.equal(api([{...actors[0],actions:[a('A',1,5),a('A',1,5)]}],d,6,1000),null);
assert.equal(api([{...actors[0],actions:[]}],d,6,1000),null);
assert.match(js,/Player and summon rotations/);
}

{
const api=new Function(extract('combatExplicitSchedule','rawPetRotationPanel')+extract('combatTimingConstraints','combatObservationStats')+extract('combatDefenceScenario','combatBossScenario')+'return {rawPetRotationCandidates,rawPetRotationScenario}')();
const a={id:'a',name:'Pet',kind:'pet attack',variant:'v',probability:1,reportedLimit:2,components:[{type:'Fire',min:10,max:10}],rawTiming:[{field:'skillCooldownTime',value:2}]};
const x=api.rawPetRotationCandidates({sources:[a]});
assert.equal(x.actors.length,1);assert.equal(x.actors[0].count,2);assert.equal(x.verified,false);
const result=api.rawPetRotationScenario(x,1,6,1000,0);
assert.equal(result.total,60);assert.equal(result.verified,false);assert.equal(result.scope,'raw pet subset only');
assert.equal(api.rawPetRotationScenario(x,1,6,1000,50).total,30);
assert.equal(api.rawPetRotationScenario(x,0,6,1000,0),null);
for(const bad of [{...a,probability:.5},{...a,reportedLimit:null},{...a,rawTiming:[]},{...a,components:[{type:'Fire',min:10,max:null}]}])assert.equal(api.rawPetRotationCandidates({sources:[bad]}).actors.length,0);
assert.equal(api.rawPetRotationCandidates({sources:[a,a]}).actors.length,0);
assert.equal(api.rawPetRotationCandidates({sources:[a,{...a,id:'b',variant:'other'}]}).actors.length,0);
assert.equal(api.rawPetRotationCandidates({sources:[a,{...a,id:'b',kind:'summon'}]}).actors.length,0);
assert.match(js,/Auto-filled raw summon scenario/);
}

{
const api=new Function(extract('combatExplicitSchedule','rawPetRotationPanel')+extract('combatTimingConstraints','combatObservationStats')+extract('combatDefenceScenario','combatBossScenario')+extract('petGearScenario','petExtraTooltipEvidence')+extract('bossLevelExpression','bossLevelPreview')+'return {rawPetRotationCandidates,rawPetGearComparison,rawEnemyHealthCandidate}')();
const a={id:'a',name:'Pet',kind:'pet attack',variant:'v',probability:1,reportedLimit:2,components:[{type:'Fire',min:10,max:10}],rawTiming:[{field:'skillCooldownTime',value:2}]};
const candidates=api.rawPetRotationCandidates({sources:[a]});
const x=api.rawPetGearComparison(candidates,{sums:{All:50,Fire:50},excluded:3},1,6,1000,0);
assert.equal(x.baseline.total,60);assert.equal(x.adjusted.total,120);assert.equal(x.delta,60);assert.equal(x.verified,false);assert.equal(x.excluded,3);
assert.equal(api.rawPetGearComparison(candidates,{sums:{}},1,6,1000,0),null);
assert.equal(api.rawPetRotationCandidates({sources:[{...a,populationAmbiguous:true}]}).actors.length,0);
const boss={record:'records/boss.dbr',class:'Monster',effectiveStatsVerified:false,fields:{characterLife:'charLevel*100'}};
assert.equal(api.rawEnemyHealthCandidate(boss,20).health,2000);
assert.equal(api.rawEnemyHealthCandidate(boss,20).verified,false);
assert.equal(api.rawEnemyHealthCandidate({...boss,effectiveStatsVerified:true},20),null);
assert.equal(api.rawEnemyHealthCandidate({...boss,fields:{characterLife:'unknown*100'}},20),null);
assert.match(js,/Use raw health assumption/);
assert.match(js,/rawPetRotationPanel\(plan,evidence.gear,evidence.extra,summonModifierLedger\(roster,evidence.kitSkills,evidence.summonGear\),evidence.kitSkills\)/);
}

{
const api=new Function(extract('combatExplicitSchedule','rawPetRotationPanel')+extract('combatTimingConstraints','combatObservationStats')+extract('combatDefenceScenario','combatBossScenario')+extract('petGearScenario','petExtraTooltipEvidence')+'return {rawPetEffectAssumptions,rawPetRotationScenario,rawPetGearComparison}')();
const p={actors:[{id:'pet',count:1,actions:[{id:'hit',cooldown:1,components:[{type:'Fire',min:100,max:100}]}]}]};
const e={rr:20,buffs:[{active:1,down:1,offset:0,multiplier:2}]};
assert.equal(api.rawPetRotationScenario(p,1,4,10000,50).total,200);
const x=api.rawPetRotationScenario(p,1,4,10000,50,e);
assert.equal(x.total,420);assert.equal(x.rows[0].buffedHits,2);assert.equal(x.verified,false);
assert.equal(api.rawPetGearComparison(p,{sums:{All:100},excluded:0},1,4,10000,50,e).adjusted.total,840);
assert.equal(api.rawPetEffectAssumptions({...e,rr:-1}),null);
assert.equal(api.rawPetEffectAssumptions({...e,buffs:[{...e.buffs[0],active:0}]}),null);
assert.equal(api.rawPetEffectAssumptions({...e,buffs:[{...e.buffs[0],multiplier:11}]}),null);
assert.equal(api.rawPetRotationScenario(p,1,4,10000,50,null),null);
assert.match(js,/Optional assumed combat effects/);
}

{
const api=new Function(extract('reportedPetBonusSensitivity','loadoutSensitivityMarkup')+'return reportedPetBonusSensitivity')();
const x=api([{type:'All',current:100,alternative:100},{type:'Fire',current:50,alternative:100},{type:'Cold',current:null,alternative:20}]);
assert.equal(x.length,1);assert.equal(x[0].current,2.5);assert.equal(x[0].alternative,3);assert.ok(Math.abs(x[0].relative-20)<1e-9);assert.equal(x[0].verified,false);
assert.equal(api([{type:'Fire',current:0,alternative:100}]).length,0);
assert.equal(api([{type:'All',current:0,alternative:0},{type:'Fire',current:0,alternative:0}])[0].relative,0);
const review=new Function(extract('farmingCombatReview','farmReview')+'return farmingCombatReview')();
const y=review({},[{}],1,true);
assert.equal(y.rank,null);assert.match(y.issues.join(' '),/protected mechanics/);assert.match(y.issues.join(' '),/already owned/);
assert.match(review(null,[],0,false).issues.join(' '),/tier unresolved/);
assert.match(js,/Combat upgrade readiness/);
assert.match(js,/Isolated reported damage multiplier comparison/);
}

{
const fn=new Function(extract('rawDirectConversion','rawConversionScenario')+'return rawDirectConversion')();
const c=[{type:'Physical',min:100,max:200},{type:'Fire',min:20,max:40}];
assert.deepEqual(fn(c,{from:'Physical',to:'Fire',percent:50}),[{type:'Physical',min:50,max:100},{type:'Fire',min:70,max:140}]);
assert.equal(c[0].min,100);
assert.equal(fn(c,{from:'Physical',to:'Fire',percent:101}),null);
assert.equal(fn(c,{from:'Physical',to:'Physical',percent:50}),null);
assert.equal(fn([...c,c[0]],{from:'Physical',to:'Fire',percent:50}),null);
assert.deepEqual(fn(c,{from:'Cold',to:'Fire',percent:50}),c);
assert.match(js,/Direct damage conversion experiment/);
assert.match(js,/Not combined with the gear comparison/);
}

{
const api=new Function(extract('combatExplicitSchedule','rawPetRotationPanel')+extract('combatTimingConstraints','combatObservationStats')+extract('combatDefenceScenario','combatBossScenario')+'return {rawScenarioDefence,rawPetRotationScenario,rawConversionScenario}')();
const p={actors:[{id:'pet',count:1,actions:[{id:'hit',cooldown:1,components:[{type:'Physical',min:100,max:100}]}]}]};
const d={resists:{Physical:0,Fire:50},armour:20,absorption:100};
assert.equal(api.rawPetRotationScenario(p,1,2,10000,d).total,160);
assert.equal(api.rawConversionScenario(p,{from:'Physical',to:'Fire',percent:100},1,2,10000,d).total,100);
assert.equal(api.rawPetRotationScenario(p,1,2,10000,{...d,resists:{}}),null);
assert.equal(api.rawScenarioDefence(['Fire'],{...d,armour:-1},0),null);
assert.equal(api.rawScenarioDefence(['Fire'],{...d,absorption:101},0),null);
assert.equal(api.rawScenarioDefence(['Fire'],{...d,resists:{Fire:NaN}},0),null);
assert.equal(api.rawScenarioDefence(['Fire'],-100,0).resists.Fire,-100);
assert.match(js,/Optional damage-type defences/);
}

{
const api=new Function(extract('conditionalTriggerEvidence','combatKitMarkup')+extract('combatClassCandidate','conditionalTriggerEvidence')+extract('petRawNumber','petBaseDamage')+'return {conditionalTriggerEvidence,combatKitEvidence}')();
assert.deepEqual(api.conditionalTriggerEvidence(['25% Chance on Attack','100% Chance on Critical Hit','101% Chance on Kill','20% Fire Damage','Chance on Hit']),[{line:'25% Chance on Attack',chance:25,trigger:'attack',verified:false},{line:'100% Chance on Critical Hit',chance:100,trigger:'critical hit',verified:false}]);
const k=api.combatKitEvidence([],[{name:'Fixture',stars:4,lines:['25% Chance on Attack']}],{});
assert.equal(k.conditional.length,1);assert.equal(k.conditional[0].rank,null);assert.equal(k.conditional[0].record,null);assert.equal(k.conditional[0].verified,false);
const assemble=new Function(extract('automaticEncounterSources','automaticEncounterMarkup')+'return automaticEncounterSources')();
const plan=assemble([],[],[],k);
assert.equal(plan.sources.find(s=>s.kind==='proc candidate').chance,25);
assert.equal(plan.eligible,0);
const group=new Function(extract('encounterDifficulty','automaticConfigPanel')+'return encounterCategories')();
assert.equal(group(plan).find(c=>c.id==='procs').entries.length,1);
assert.match(js,/Explicit conditional trigger evidence/);
}

{
const api=new Function(extract('conditionalTriggerEvidence','combatKitMarkup')+extract('combatClassCandidate','conditionalTriggerEvidence')+extract('petRawNumber','petBaseDamage')+extract('cleanRolledText','directPetBonus')+'return {equipmentTriggerCandidates,combatKitEvidence}')();
const rows=api.equipmentTriggerCandidates('Fixture Ring','Ring 1','Rare Ring\nGranted Skill\n  25% Chance on Attack\n  101% Chance on Kill');
assert.equal(rows.length,1);assert.equal(rows[0].owner,'Fixture Ring');assert.equal(rows[0].source,'Ring 1');assert.equal(rows[0].context,'Granted Skill');assert.equal(rows[0].rank,null);assert.equal(rows[0].verified,false);
assert.equal(api.equipmentTriggerCandidates('','Ring 1','25% Chance on Attack').length,0);
assert.equal(api.combatKitEvidence([],[],{},rows).conditional.length,1);
assert.match(js,/active.length===1&&cleanRolledText\(active\[0\].tooltip\)\)equipmentTriggers/);
}

{
const api=new Function(extract('protectedTriggerRows','loadoutEvidence')+extract('cleanRolledText','directPetBonus')+extract('farmingCombatReview','farmReview')+'return {protectedTriggerRows,protectedTriggerRisk,farmingCombatReview}')();
const rows=api.protectedTriggerRows('Rare Ring\nGranted Skill\n  25% Chance on Attack\n  0% Chance on Hit\n  101% Chance on Kill');
assert.equal(rows.length,1);assert.equal(rows[0].context,'granted skill');
assert.equal(api.protectedTriggerRisk({triggers:rows},{triggers:rows}).length,1);
assert.equal(api.protectedTriggerRisk({triggers:[]},{}).length,0);
assert.match(api.farmingCombatReview({},[{}],0,false,1).issues.join(' '),/conditional triggers/);
assert.equal(api.farmingCombatReview({},[{}],0,false,1).rank,null);
assert.match(js,/Conditional effects require manual equivalence review/);
}

{
const api=new Function(extract('assumedProcExpectation','procExpectationMarkup')+'return assumedProcExpectation')();
assert.equal(api(100,1,3,10).expected,4);
assert.equal(api(0,1,3,10).expected,0);
assert.equal(api(25,1,0,4).expected,1);
assert.equal(api(50,1,2,2).expected,.75);
assert.equal(api(100,1,1.1,4).expected,2);
assert.equal(api(100,1,0,2).events,2);
assert.equal(api(101,1,0,2),null);
assert.equal(api(50,0,0,2),null);
assert.equal(api(50,1,NaN,2),null);
assert.equal(api(50,1,1,2).verified,false);
assert.match(js,/procExpectationMarkup\(x.sources\)/);
}

{
const api=new Function(extract('encounterReadinessRows','encounterReadinessMarkup')+'return encounterReadinessRows')();
const x=api({categories:[{id:'summons',label:'Summons',enabled:true,entries:[{record:'a',components:[{}],rawTiming:[{}]},{record:null}]},{id:'gear',label:'Gear',enabled:true,entries:[]},{id:'procs',label:'Procs',enabled:false,entries:[{}]}]});
assert.equal(x[0].count,2);assert.equal(x[0].unresolved,1);assert.equal(x[0].status,'Candidate evidence only');
assert.equal(x[1].status,'No candidates resolved');assert.equal(x[2].status,'Excluded');
assert.deepEqual(api(null),[]);
assert.match(js,/encounterReadinessMarkup\(x\)/);
assert.match(js,/function invalidateAutoEncounter\(\)\{preparedProcCandidates=\[\]/);
assert.match(js,/combatKitMarkup\(\{\.\.\.evidence,preparedKit:kit\},skillDB\)/);
assert.match(js,/Reported trigger:/);
}

{
const fn=new Function(extract('rawPlanForCategories','openRawEncounterDiagnostics')+'return rawPlanForCategories')();
const p={sources:[{kind:'summon'},{kind:'pet attack'},{kind:'proc candidate'}]};
assert.equal(fn(p,[]).sources.length,2);assert.equal(fn(p,['summons']).sources.length,0);
assert.equal(fn(null,[]).sources.length,0);
assert.match(js,/Mastery summons are excluded in encounter configuration/);
assert.match(js,/generation===bossSearchGeneration/);
assert.match(js,/oninput="invalidateBossSearchEvidence\(\)"/);
assert.match(js,/preparedProcCandidates=\[\];refreshAutoCategoryCount/);
assert.match(js,/!autoEncounterDisabled.includes\('gear'\)/);
assert.match(js,/!autoEncounterDisabled.includes\('effects'\)/);
}

{
const status=new Function(extract('farmTargetStatus','farmRows')+'return farmTargetStatus')();
assert.equal(status({open:true,future:true,unresolved:true}),'Check item tier');
assert.equal(status({open:true,future:true}),'Future level');
assert.equal(status({open:true,base:{}}),'Review route');
assert.equal(status({open:true,base:{},unresolved:true}),'Check item tier');
assert.equal(status({exactTier:true,unresolved:true}),'Already owned');
assert.equal(status({routeNote:'ambiguous',open:true,base:{}}),'Check route');
assert.equal(status({open:false,base:{}}),'Access unconfirmed');
}

{
const needs=new Function(extract('skeletonPopulationNeedsResolution','petPopulationRoster')+'return skeletonPopulationNeedsResolution')();
assert.equal(needs('Raise Skeletons'),true);assert.equal(needs('Summon Familiar'),false);
assert.match(js,/capacityUnresolved:skeletonPopulationNeedsResolution/);
assert.match(js,/populationAmbiguous:!p\|\|p\.ambiguous===true\|\|p\.capacityUnresolved===true/);
assert.match(js,/final capacity unresolved/);
}

{
const api=new Function(extract('skeletonCapacityBreakdown','skeletonPopulationNeedsResolution')+'return {skeletonCapacityBreakdown,skeletonCapacityMarkup}')();
const s={stats:{limit:3},limit:4,gear:[{line:'+2 Summon Limit'},{line:'-1 Seconds Skill Recharge'}]};
assert.deepEqual(api.skeletonCapacityBreakdown(s,[]),{base:3,support:4,gear:2,subtotal:9,complete:true});
assert.equal(api.skeletonCapacityBreakdown(s,['missing tooltip']).complete,false);
assert.equal(api.skeletonCapacityBreakdown({...s,limit:null},[]).subtotal,null);
assert.equal(api.skeletonCapacityBreakdown({...s,gear:[{line:'2 Summon Limit'}]},[]).complete,false);
assert.equal(api.skeletonCapacityBreakdown({...s,gear:[{line:'-1 Summon Limit'}]},[]).subtotal,6);
assert.match(api.skeletonCapacityMarkup(s,[]),/Conditional estimate: 9/);
assert.match(api.skeletonCapacityMarkup(s,['missing tooltip']),/Conditional known subtotal: 9/);
assert.match(js,/summonArithmeticMarkup\(summonModifierLedger\(roster,evidence.kitSkills,evidence.summonGear\)/);
}

{
const api=new Function(extract('summonModifierLedger','summonModifierMarkup')+'return summonModifierLedger')();
const roster=[{name:'Raise Skeletons',limit:3},{name:'Summon Familiar',limit:1},{name:'Summon Hellhound',limit:1},{name:'Summon Blight Fiend',limit:1},{name:'Summon Revenant',limit:1}];
const skills=[{name:'Undead Legion',rank:5,lines:['+4 Summon Limit']},{name:'Storm Spirit',rank:2,lines:['12% Damage']},{name:'Hellfire',rank:3,lines:['10 Fire Damage']},{name:'Blight Burst',rank:1,lines:['5 Acid Damage']},{name:'Blood of Dreeg',rank:5,lines:['10% Health']},{name:'Ember Claw',rank:0,lines:['Damage']}];
const gear=[{target:'Storm Spirit',item:'A',line:'+10% Damage'},{target:'Summon Hellhound',item:'B',line:'+1 Summon Limit'},{target:'Blood of Dreeg',item:'C',line:'+2 Seconds Recharge'}];
const x=api(roster,skills,gear);
assert.equal(x.rows.length,5);
assert.equal(x.rows[0].linked[0].name,'Undead Legion');
assert.equal(x.rows[1].linked[0].name,'Storm Spirit');
assert.equal(x.rows[1].direct.length,1);
assert.equal(x.rows[2].linked.length,1);
assert.equal(x.rows[2].direct[0].line,'+1 Summon Limit');
assert.equal(x.rows[3].linked[0].name,'Blight Burst');
assert.equal(x.rows[4].linked.length,0);
assert.equal(x.unmapped[0].name,'Blood of Dreeg');
assert.equal(x.unassigned.length,1);
assert.equal(x.rows.every(r=>!r.verified),true);
assert.match(js,/summonModifierMarkup\(roster,evidence.kitSkills,evidence.summonGear,evidence.notes\)/);
}

{
const fn=new Function(extract('scopedSummonArithmetic','summonArithmeticMarkup')+'return scopedSummonArithmetic')();
const row={name:'Summon Hellhound',rawLimit:1,rawRecharge:18,linked:[{name:'Support',lines:['-2 Seconds Skill Recharge']}],direct:[{target:'Summon Hellhound',item:'Gear',slot:'Head',line:'+1 Summon Limit'}]};
const x=fn(row,[]);
assert.equal(x.limit,2);assert.equal(x.recharge,16);assert.equal(x.verified,false);
assert.equal(fn(row,['missing gear']).partial,true);
assert.equal(fn({...row,rawLimit:null},[]).limit,null);
assert.equal(fn({...row,direct:[{target:'Support',item:'Gear',line:'+1 Summon Limit'}]},[]).partial,true);
assert.equal(fn({...row,direct:[{target:row.name,item:'Gear',line:'1 Summon Limit'}]},[]).partial,true);
assert.equal(fn({...row,direct:[...row.direct,...row.direct]},[]).partial,true);
assert.equal(fn({...row,direct:[{target:row.name,item:'Gear',line:'+0.5 Summon Limit'}]},[]).partial,true);
assert.equal(fn({...row,rawRecharge:1},[]).recharge,null);
assert.match(js,/summonArithmeticMarkup\(r,notes\)/);
}

{
const api=new Function(extract('petPopulationEvidence','petPopulationMarkup')+extract('summonNumbers','signedSummonModifiers')+'return petPopulationRoster')();
const rows=new Map([['mastery|summon hellhound',[{name:'Summon Hellhound',lines:['1 Summon Limit']}]]]);
assert.equal(api(rows,[],[],[])[0].capacityUnresolved,false);
assert.equal(api(rows,[],[{target:'Summon Hellhound',item:'Gear',line:'+1 Summon Limit'}],[])[0].capacityUnresolved,true);
assert.equal(api(rows,[],[],['Missing equipment'])[0].capacityUnresolved,true);
assert.equal(api(rows,[],[],[])[0].limit,1);
assert.match(js,/petPopulationRoster\(evidence.rows,evidence.kitSkills,evidence.summonGear,evidence.notes,evidence.skeleton\)/);
}

{
const a=new Function(extract('combatModifierLine','summonModifierLedger')+'return {combatModifierLine,sharedPetSkillEvidence,combatModifierAudit}')();
assert.equal(a.combatModifierLine('+20% Fire Damage').kind,'damage');
assert.equal(a.combatModifierLine('15% Attack Speed').kind,'speed');
assert.equal(a.combatModifierLine('-25% Fire Resistance').kind,'resistance');
assert.equal(a.combatModifierLine('50% Physical Damage Converted to Aether Damage').kind,'conversion');
assert.equal(a.combatModifierLine('25% Chance on Attack').kind,'trigger');
assert.equal(a.combatModifierLine('+2 Summon Limit').kind,'capacity');
assert.equal(a.combatModifierLine('-2 Seconds Skill Recharge').kind,'recharge');
assert.equal(a.combatModifierLine('120% Physical Damage Converted to Aether Damage'),null);
const skills=[{name:'Buff',rank:3,lines:['  20% Fire Damage','  Bonus to All Pets','    15% Attack Speed','  30% Health']},{name:'Inactive',rank:0,lines:['Bonus to All Pets','  10% Health']}];
const shared=a.sharedPetSkillEvidence(skills);
assert.equal(shared.length,1);assert.equal(shared[0].kind,'speed');assert.equal(shared[0].verified,false);
const audit=a.combatModifierAudit({rows:[],unmapped:[]},skills,[],{sums:{Fire:20}},[{kind:'conversion'}],[{name:'D',stars:2,lines:['10% Health']}]);
assert.equal(audit.shared.length,1);assert.equal(audit.globalGear.length,1);assert.equal(audit.rawExtra.length,1);assert.equal(audit.devotion[0].activation,'unresolved');assert.equal(audit.verified,false);
assert.match(js,/combatModifierAuditMarkup\(summonModifierLedger/);
}

{
const a=new Function(extract('cabalistRankAudit','cabalistRankAuditMarkup')+'return cabalistRankAudit')();
const r={name:'Raise Skeletons',mastery:'Necromancer',rank:16,saved:12,gear:4};
assert.equal(a([r])[0].candidate,16);
assert.equal(a([{...r,saved:16,gear:4}])[0].candidate,null);
assert.equal(a([{...r,saved:16,gear:0}])[0].candidate,16);
assert.equal(a([{...r,saved:20}])[0].candidate,null);
assert.equal(a([r,r])[0].candidate,null);
assert.equal(a([{...r,gear:null}])[0].candidate,null);
assert.equal(a([r])[0].verified,false);
assert.match(js,/cabalistRankAuditMarkup\(evidence.ranks\)/);
}

{
const a=new Function(extract('combatExplicitSchedule','rawPetRotationPanel')+extract('combatTimingConstraints','combatObservationStats')+extract('combatDefenceScenario','combatBossScenario')+'return {rawPopulationScenario,rawPetPopulationComparison}')();
const p={actors:[{id:'pet',name:'Pet',count:3,actions:[{id:'hit',components:[{type:'Fire',min:10,max:10}],cooldown:2}]}],excluded:[]};
assert.equal(a.rawPopulationScenario(p,{pet:9}).actors[0].count,9);
assert.equal(p.actors[0].count,3);
assert.equal(a.rawPopulationScenario(p,{pet:0}),null);
assert.equal(a.rawPopulationScenario(p,{pet:1.5}),null);
assert.equal(a.rawPopulationScenario(p,{pet:1001}),null);
assert.equal(a.rawPopulationScenario(p,{unknown:2}),null);
const x=a.rawPetPopulationComparison(p,{pet:9},1,6,10000,0);
assert.equal(x.baseline.total,90);assert.equal(x.adjusted.total,270);assert.equal(x.delta,180);assert.equal(x.verified,false);
assert.equal(a.rawPetPopulationComparison(p,{pet:9},1,6,100,0).adjusted.total,100);
assert.match(js,/rawPopulationEnabled/);
}

{
const a=new Function(extract('combatExplicitSchedule','rawPetRotationPanel')+extract('combatTimingConstraints','combatObservationStats')+extract('combatDefenceScenario','combatBossScenario')+'return {rawCombinedPlan,rawCombinedComparison}')();
const p={actors:[{id:'pet',count:3,actions:[{id:'hit',components:[{type:'Fire',min:10,max:10}],cooldown:2}]}]};
const m={counts:{pet:9},damagePercent:100,cooldownPercent:50,actionSpeedPercent:0};
const x=a.rawCombinedComparison(p,m,1,6,10000,0);
assert.equal(x.baseline.total,90);assert.equal(x.adjusted.total,1080);assert.equal(x.delta,990);assert.equal(x.verified,false);
assert.equal(a.rawCombinedPlan(p,{...m,cooldownPercent:100}),null);
assert.equal(a.rawCombinedPlan(p,{...m,damagePercent:-1}),null);
assert.equal(a.rawCombinedComparison(p,{...m,actionSpeedPercent:-1},1,6,10000,0),null);
assert.equal(p.actors[0].actions[0].cooldown,2);
assert.equal(a.rawCombinedComparison(p,m,1,6,100,0).adjusted.total,100);
assert.match(js,/rawCombinedEnabled/);
}

{
const a=new Function(extract('petPopulationEvidence','petPopulationMarkup')+extract('summonNumbers','signedSummonModifiers')+'return petPopulationRoster')();
const rows=new Map([['mastery|raise skeletons',[{name:'Raise Skeletons',lines:['3 Summon Limit']}]],['mastery|summon hellhound',[{name:'Summon Hellhound',lines:['1 Summon Limit']}]]]);
const skeleton={stats:{limit:3},limit:4,gear:[{line:'+2 Summon Limit'}]};
const support=[{name:'Undead Legion',rank:12,lines:['4 Summon Limit']}],gear=[{target:'Raise Skeletons',item:'Warden',slot:'Weapon',line:'2 Summon Limit'},{target:'Summon Hellhound',item:'Test',line:'+1 Summon Limit'}];
const x=a(rows,support,gear,[],skeleton);
assert.equal(x[0].capacityCandidate.value,9);
assert.equal(x[0].capacityCandidate.verified,false);
assert.equal(x[0].capacityUnresolved,true);
assert.equal(x[1].capacityCandidate.value,2);
assert.equal(x[1].capacityUnresolved,true);
assert.match(a(rows,support,gear,['missing gear'],skeleton)[0].capacityCandidate.reason,/Incomplete/);
assert.equal(a(rows,[],[],[],null)[0].capacityCandidate.value,3);
}

{
const a=new Function(extract('farmActionRank','farmRows')+'return {farmSortRows,farmActionText}')();
const r=(status,score,name)=>({status,score,x:{name}});
const rows=[r('Already owned',100,'A'),r('Review route',1,'B'),r('Check route',99,'C'),r('Access unconfirmed',99,'D'),r('Future level',99,'E'),r('Check item tier',99,'F')];
assert.deepEqual(a.farmSortRows(rows).map(x=>x.x.name),['B','F','C','D','E','A']);
assert.equal(rows[0].x.name,'A');
assert.match(a.farmActionText(rows[0]),/Compare rolls/);
assert.match(a.farmActionText(rows[1]),/drop eligibility/);
assert.match(a.farmActionText(rows[2]),/conflicting/);
assert.match(js,/farmActionText\(r\)/);
}

{
const fn=new Function(extract('farmMatchedRollRows','farmCompareMarkup')+'return farmMatchedRollRows')();
const a={readable:true,map:new Map([['pet|damage|%',{label:'Damage',scope:'pet',unit:'%',value:20}],['player|health|',{label:'Health',scope:'player',unit:'',value:100}]])};
const b={readable:true,map:new Map([['pet|damage|%',{label:'Damage',scope:'pet',unit:'%',value:35}],['player|health|',{label:'Health',scope:'player',unit:'',value:80}],['extra',{label:'Speed',scope:'pet',unit:'%',value:10}]])};
const rows=fn(a,b);
assert.equal(rows.length,2);assert.equal(rows[0].delta,15);assert.equal(rows[1].delta,-20);
assert.equal(fn({...a,readable:false},b).length,0);
assert.equal(fn(a,{...b,readable:false}).length,0);
assert.match(js,/farmCompareMarkup\(r,d\)/);
}

{
const a=new Function('protectedMechanics',extract('farmMatchedRollRows','farmCompareMarkup')+'return farmRollTradeoffs')(e=>e.mechanics);
const row=(label,scope,value,unit='%')=>({label,scope,value,unit});
const make=(entries,mechanics=[],triggers=[])=>({readable:true,map:new Map(entries),mechanics,triggers});
const x=make([['pet',row('All Damage','pet',20)],['res',row('Fire Resistance','player',30)],['health',row('Health','player',100,'')]], [{key:'summon',name:'Raise Skeletons',line:'+2 Summon Limit'}],[{}]);
const y=make([['pet',row('All Damage','pet',35)],['res',row('Fire Resistance','player',20)],['speed',row('Attack Speed','pet',10)]]);
const z=a(x,y);
assert.equal(z.status,'Review trade-offs');assert.equal(z.gains[0].delta,15);assert.equal(z.losses[0].delta,-10);assert.equal(z.unmatched.length,2);assert.equal(z.mechanics[0].matched,false);assert.equal(z.triggers.length,1);
assert.equal(a({...x,readable:false},y).status,'Incomplete tooltip');
assert.equal(a(make([['pet',row('All Damage','pet',20)]]),y).status,'Reported gains; impact unverified');
assert.equal(a(x,make([...y.map],x.mechanics)).mechanics[0].matched,true);
assert.match(js,/farmTradeoffMarkup\(farmRollTradeoffs/);
}

{
const fn=new Function('itemRecordKey','farmName','equipLevel','slot',extract('farmIndexedCandidates','farmInspect')+'return farmIndexedCandidates')(s=>typeof s==='string'&&s.startsWith('records/items/')?s:'',s=>s.toLowerCase(),v=>Number.isSafeInteger(v)?v:null,()=> 'Head');
const v=(name,id,level,stats)=>({name,record:'records/items/'+id+'.dbr',level,stats});
const pet={petBonusName:'records/skills/pet.dbr'};
const items=[v('A','a1',20,pet),v('A','a2',40,pet),v('A','a3',60,pet),v('B','b',55,pet),v('C','c',1,{}),v('D','d',10,{augmentSkillName1:'records/skills/raise_skeletons.dbr'}),v('E','e',10,pet),v('F','f',10,pet)];
const r=fn(items,50,new Set(['e']),new Set(['records/items/f.dbr']));
assert.equal(r.length,3);assert.equal(r.find(x=>x.v.name==='A').req,40);assert.equal(r.find(x=>x.v.name==='A').variants,3);assert.equal(r.find(x=>x.v.name==='B').status,'Future level');assert.match(r.find(x=>x.v.name==='D').reasons[0],/Cabalist/);
assert.equal(fn([items[0],items[0]],50,new Set(),new Set()).length,1);
assert.equal(fn([v('G','g',null,pet)],50,new Set(),new Set())[0].status,'Level unknown');
assert.match(js,/farmPanel\(d\)\+farmDiscoveryPanel\(d\)/);
}

{
const a=new Function('itemRecordKey',extract('farmAcquisitionSummary','farmDiscoveryPanel')+'return {farmAcquisitionSummary,farmAcquisitionLabel}')(s=>typeof s==='string'&&s.startsWith('records/items/')?s:'');
const r=(id,kind,field)=>({x:{record:'records/items/'+id+'.dbr',kind},field});
const direct=r('loot','loot table','lootName1'),parent=r('parent','loot table','lootName2'),bp=r('recipe','blueprint','ingredient1');
const v=a.farmAcquisitionSummary([direct,direct,bp,r('bad','loot table','description')],()=>[parent,parent,direct],true);
assert.equal(v.direct,1);assert.equal(v.parents,1);assert.equal(v.blueprints,1);assert.equal(v.verifiedRoute,false);assert.equal(v.status,'Loot-table evidence');assert.match(a.farmAcquisitionLabel(v),/enemy\/drop conditions unverified/);
assert.equal(a.farmAcquisitionSummary([bp],()=>[],true).status,'Blueprint reference');
assert.equal(a.farmAcquisitionSummary([],()=>[],false).status,'Index not loaded');
assert.equal(a.farmAcquisitionSummary([],()=>[],true).status,'No indexed reference');
assert.match(js,/farmRefreshAcquisition/);
}

{
const a=new Function(extract('combatExplicitSchedule','rawPetRotationPanel')+extract('combatTimingConstraints','combatObservationStats')+extract('combatDefenceScenario','combatBossScenario')+extract('petGearScenario','petExtraTooltipEvidence')+extract('combatModifierLine','sharedPetSkillEvidence')+'return {scopedDamageCandidates,rawScopedDamagePlan,rawScopedDamageComparison}')();
const row={name:'Summon Familiar',direct:[{target:'Summon Familiar',item:'Amulet',slot:'Amulet',line:'+50% Fire Damage'},{target:'Lightning Strike',item:'Amulet',slot:'Amulet',line:'+100% Fire Damage'}]};
const s=a.scopedDamageCandidates({rows:[row]});
assert.equal(s.groups['summon familiar'].sums.Fire,50);assert.equal(s.excluded.length,1);
const actor=id=>({id,count:1,actions:[{id:'hit',cooldown:2,components:[{type:'Fire',min:10,max:10}]}]});
const p={actors:[actor('summon familiar'),actor('summon hellhound')]};
const q=a.rawScopedDamagePlan(p,s,null);
assert.equal(q.actors[0].actions[0].components[0].min,15);
assert.equal(q.actors[1].actions[0].components[0].min,10);
assert.equal(p.actors[0].actions[0].components[0].min,10);
assert.equal(a.rawScopedDamagePlan(p,s,{sums:{All:20}}).actors[0].actions[0].components[0].min,17);
const x=a.rawScopedDamageComparison(p,s,null,1,6,10000,0);
assert.equal(x.baseline.total,60);assert.equal(x.adjusted.total,75);assert.equal(x.delta,15);assert.equal(x.verified,false);
const dup=a.scopedDamageCandidates({rows:[{...row,direct:[row.direct[0],row.direct[0]]}]});
assert.equal(dup.groups['summon familiar'].ambiguous,true);assert.equal(a.rawScopedDamagePlan(p,dup,null),null);
assert.equal(a.rawScopedDamagePlan({actors:[actor('summon hellhound')]},s,null),null);
assert.equal(a.rawScopedDamagePlan(p,a.scopedDamageCandidates({rows:[row,row]}),null),null);
assert.equal(a.rawScopedDamagePlan(p,a.scopedDamageCandidates({rows:[{...row,direct:[{...row.direct[0],slot:''}]}]}),null),null);
assert.equal(a.rawScopedDamagePlan(p,a.scopedDamageCandidates({rows:[{...row,direct:[{...row.direct[0],line:'+50% Cold Damage'}]}]}),null),null);
assert.match(js,/rawScopedEnabled/);
}

{
const a=new Function(extract('combatExplicitSchedule','rawPetRotationPanel')+extract('combatTimingConstraints','combatObservationStats')+extract('combatDefenceScenario','combatBossScenario')+extract('petGearScenario','petExtraTooltipEvidence')+extract('combatModifierLine','summonModifierLedger')+'return {sharedSkillDamageCandidates,rawSharedSkillComparison}')();
const skill={name:'Test aura',rank:5,lines:['Bonus to All Pets','  +50% Fire Damage','  +10% Attack Speed','Other','+99% Fire Damage']};
const s=a.sharedSkillDamageCandidates([skill]);
assert.equal(s.rows.length,1);assert.equal(s.rows[0].sums.Fire,50);assert.equal(s.excluded,1);
assert.equal(a.sharedSkillDamageCandidates([skill,skill]).rows.length,0);
assert.equal(a.sharedSkillDamageCandidates([{...skill,rank:0}]).rows.length,0);
assert.equal(a.sharedSkillDamageCandidates([{...skill,lines:['Bonus to All Pets','  +50% Fire Damage','  +10% Fire Damage']}]).rows.length,0);
const actor=(id,type)=>({id,count:1,actions:[{id:'hit',cooldown:2,components:[{type,min:10,max:10}]}]});
const p={actors:[actor('familiar','Fire'),actor('hellhound','Fire'),actor('other','Cold')]};
const x=a.rawSharedSkillComparison(p,s,'test aura',1,6,10000,0);
assert.equal(x.baseline.total,90);assert.equal(x.adjusted.total,120);assert.equal(x.delta,30);assert.equal(x.verified,false);
assert.equal(a.rawSharedSkillComparison(p,s,'unknown',1,6,10000,0),null);
assert.equal(a.rawSharedSkillComparison({actors:[actor('other','Cold')]},s,'test aura',1,6,10000,0),null);
assert.match(js,/rawSharedEnabled/);
}

{
const a=new Function(extract('scopedSummonArithmetic','summonArithmeticMarkup')+'return scopedSummonArithmetic')();
const row={name:'Raise Skeletons',rawLimit:3,rawRecharge:18,linked:[{name:'Undead Legion',lines:['5 Summon Limit','-6 Second Skill Recharge']}],direct:[{target:'Raise Skeletons',item:'Warped Warden’s Judgment of Caged Souls',slot:'Weapon',line:'1 Summon Limit'},{target:'Raise Skeletons',item:'Warped Warden’s Judgment of Caged Souls',slot:'Weapon',line:'-1 Second Skill Recharge'}]};
const x=a(row,[]);
assert.equal(x.limit,9);assert.equal(x.recharge,11);assert.equal(x.verified,false);assert.equal(x.fields.limit.length,2);
assert.equal(a({...row,direct:[]},[]).limit,8);
assert.equal(a(row,['missing tooltip']).partial,true);
assert.equal(a({...row,direct:[{...row.direct[0],target:'Undead Legion'}]},[]).limit,8);
assert.equal(a({...row,direct:[{...row.direct[0],slot:''}]},[]).partial,true);
}

{
const a=new Function(extract('cabalistRankAudit','cabalistRankAuditMarkup')+'return cabalistRankAudit')();
const r={name:'Raise Skeletons',mastery:'Necromancer',rank:16,saved:null,gear:3};
const x=a([r])[0];
assert.equal(x.candidate,null);assert.equal(x.verified,false);assert.deepEqual(x.hypotheses.map(h=>h.value),[16,19]);
assert.equal(a([{...r,saved:16}])[0].candidate,null);
assert.equal(a([{...r,saved:16,gear:null}])[0].hypotheses.length,1);
assert.equal(a([r,r])[0].hypotheses.length,0);
const dev=new Function(extract('nativeDevotions','reportEffects')+'return nativeDevotions')();
const d={sections:{"Shepherd's Crook 4/4 stars":"Pet bonus","Shepherd's Call 1/1 stars":"Proc","Hound 3/3 stars":"Other"}};
const rows=dev(d);assert.equal(rows.length,2);assert.equal(rows[0].stars,5);assert.equal(rows[0].max,5);assert.equal(rows[0].procRank,null);assert.equal(rows[0].splitAllocation,true);
assert.equal(dev({sections:{"Shepherd's Crook 5/5 stars":"Complete"}})[0].stars,5);
}

{
const a=new Function('el','document','window',extract('farmDiscoveryPrefs','farmDiscoveryPanel')+`let farmDiscoveryOpen=false,farmDiscoveryLoadedKey='test:discovery';const farmKey=()=> 'test';return {captureFarmDiscoveryView,restoreFarmDiscoveryView}`) ;
let focused=false,scroll=null;
const node={id:'farmDiscoverySource',focus(o){focused=o.preventScroll}};
const drawer={open:true,contains:n=>n===node,querySelector:()=>node};
const api=a(id=>id==='farmDiscoveryDrawer'?drawer:id==='farmDiscoverySource'?node:null,{activeElement:node},{scrollY:240,scrollTo:(x,y)=>{scroll=y}});
const state=api.captureFarmDiscoveryView();assert.equal(state.open,true);assert.equal(state.focus,'farmDiscoverySource');assert.equal(state.scroll,240);
drawer.open=false;api.restoreFarmDiscoveryView(state);assert.equal(drawer.open,true);assert.equal(focused,true);assert.equal(scroll,240);
assert.match(js,/captureFarmDiscoveryView\(\)/);assert.match(js,/restoreFarmDiscoveryView\(farmViewState\)/);
const fn=new Function('skillName','cleanGameName','skillDB',extract('indexedSkillLabel','baseDetails')+'return indexedSkillLabel')(()=> 'Raw1',x=>String(x||''),{'records/skills/x.dbr':{named:true,name:'Readable skill'}});
assert.equal(fn('records/skills/x.dbr',[]),'Readable skill');
assert.match(fn('records/skills/y.dbr',[{record:'records/skills/y.dbr',name:'Internal2'}]),/name unresolved/);
assert.equal(fn('records/skills/z.dbr',[{record:'records/skills/z.dbr',name:'Known skill'}]),'Known skill');
}

{
const a=new Function('itemRecordKey','equipLevel',extract('farmOwnershipTierEvidence','farmOwnershipTierMarkup')+'return farmOwnershipTierEvidence')(s=>typeof s==='string'&&s.startsWith('records/items/')?s:'',x=>Number.isSafeInteger(x)&&x>=0?x:null);
const key='records/items/target.dbr',base={record:key,level:32};
const owned=[{exact:true,key,level:32,i:{name:'Same'}},{exact:true,key:'records/items/low.dbr',level:20,i:{name:'Low'}},{exact:true,key:'records/items/high.dbr',level:52,i:{name:'High'}},{exact:true,key:'records/items/other.dbr',level:32,i:{name:'Other'}},{exact:false,key:'',level:20,i:{name:'Name only'}}];
const x=a(base,owned);
assert.equal(x.exact,1);assert.equal(x.lower.length,1);assert.equal(x.higher.length,1);assert.equal(x.sameLevelOther.length,1);assert.equal(x.unknown.length,1);
assert.equal(a(null,owned).unknown.length,5);
assert.equal(a(base,[{...owned[1],level:null}]).unknown.length,1);
const b=new Function('itemRecordKey',extract('farmAcquisitionSummary','farmDiscoveryPanel')+'return {farmAcquisitionSummary,farmAcquisitionLabel}')(s=>s||'');
const p=b.farmAcquisitionSummary([],()=>[],{loot:true,blueprint:false});
assert.equal(p.status,'Partial index coverage');assert.equal(p.verifiedRoute,false);assert.match(b.farmAcquisitionLabel(p),/inconclusive/);
assert.equal(b.farmAcquisitionSummary([],()=>[],{loot:false,blueprint:true}).status,'Partial index coverage');
assert.equal(b.farmAcquisitionSummary([],()=>[],{loot:true,blueprint:true}).status,'No indexed reference');
assert.match(js,/farmOwnershipTierMarkup\(r.base,r.owned\)/);
}

{
const a=new Function(extract('combatExplicitSchedule','rawPetRotationPanel')+extract('combatTimingConstraints','combatObservationStats')+extract('combatDefenceScenario','combatBossScenario')+extract('petGearScenario','petExtraTooltipEvidence')+'return rawTimedSharedSkillComparison')();
const actor=(id,type)=>({id,count:1,actions:[{id:'hit',cooldown:2,components:[{type,min:10,max:10}]}]});
const p={actors:[actor('familiar','Fire'),actor('other','Cold')]};
const shared={rows:[{id:'aura',name:'Test aura',sums:{Fire:50}}],ambiguous:[]};
const run=(cycle,res=0)=>a(p,shared,'aura',cycle,1,6,10000,res);
const x=run({active:2,down:2,offset:0});
assert.equal(x.baseline.total,60);assert.equal(x.adjusted.total,70);assert.equal(x.delta,10);
assert.equal(x.adjusted.groups.find(g=>g.id==='other').damage,30);
assert.equal(x.adjusted.rows.find(g=>g.actor==='familiar').buffedHits,2);
assert.equal(x.adjusted.rows.find(g=>g.actor==='other').buffedHits,0);
assert.equal(run({active:2,down:0,offset:0}).adjusted.total,75);
assert.equal(run({active:2,down:2,offset:2}).adjusted.total,65);
assert.equal(run({active:2,down:2,offset:6}).adjusted.total,60);
assert.equal(run({active:2,down:2,offset:0},50).adjusted.total,35);
assert.equal(run({active:0,down:2,offset:0}),null);
assert.equal(run({active:2,down:-1,offset:0}),null);
assert.equal(run({active:2,down:2,offset:NaN}),null);
assert.equal(x.verified,false);
assert.match(js,/rawSharedActive/);
}

{
const a=new Function(extract('combatExplicitSchedule','rawPetRotationPanel')+extract('combatTimingConstraints','combatObservationStats')+extract('combatDefenceScenario','combatBossScenario')+'return {rrStackCandidate,rawRRStackComparison}')();
const e=(id,kind,type,value)=>({id,kind,type,value});
const effects=[e('a','additive','Fire',30),e('b','additive','Elemental',23),e('c','flat','All',32),e('d','flat','Fire',20),e('e','relative','Fire',18),e('f','relative','All',10)];
const x=a.rrStackCandidate(60,'Fire',effects);
assert.equal(x.additive,53);assert.equal(x.flat,32);assert.equal(x.relative,18);assert.ok(Math.abs(x.final+26.26)<1e-9);
assert.ok(Math.abs(a.rrStackCandidate(40,'Fire',effects).final+47.34)<1e-9);
assert.equal(a.rrStackCandidate(60,'Cold',effects).additive,23);
assert.equal(a.rrStackCandidate(60,'Chaos',effects).additive,0);
assert.equal(a.rrStackCandidate(60,'Fire',[effects[0],effects[0]]),null);
assert.equal(a.rrStackCandidate(60,'Fire',[e('bad','relative','All',101)]),null);
assert.equal(a.rrStackCandidate(60,'Fire',[e('bad','flat','Unknown',10)]),null);
const p={actors:[{id:'pet',count:1,actions:[{id:'hit',cooldown:2,components:[{type:'Fire',min:100,max:100}]}]}]};
const r=a.rawRRStackComparison(p,effects,1,6,10000,60);
assert.equal(r.baseline.total,120);assert.ok(Math.abs(r.adjusted.total-378.78)<1e-8);assert.equal(r.verified,false);
assert.match(js,/rawRRStackEnabled/);
}

{
const read=new Function(extract('farmAccessState','readFarmAccessState')+'return farmAccessState')();
assert.equal(read('{"difficulty":"Veteran","Normal":{"Town":true}}').ok,true);
assert.equal(read('{"difficulty":"Veteran","Normal":{"Town":true}}').value.Normal.Town,true);
const p=new Function(extract('portablePlans','portableCurrentPlans')+'return portablePlans')();
assert.equal(p({farm:{difficulty:'Veteran',Normal:{Town:true}}},[],[],['Town']).farm.difficulty,'Veteran');
assert.equal(p({farm:{difficulty:'Veteran',Normal:{Town:true}}},[],[],['Town']).farm.Normal.Town,true);
assert.match(js,/difficulty==='Veteran'\?'Normal':\['Normal','Elite','Ultimate'\]/);
assert.match(js,/opts\(\['Unknown','Normal','Veteran','Elite','Ultimate'\],difficulty\)/);
}

{
const a=new Function(extract('combatExplicitSchedule','rawPetRotationPanel')+extract('combatTimingConstraints','combatObservationStats')+extract('combatDefenceScenario','combatBossScenario')+'return {rrActiveEffects,rawRRStackComparison}')();
const p={actors:[{id:'pet',count:1,actions:[{id:'hit',cooldown:2,components:[{type:'Fire',min:100,max:100}]}]}]};
const e={id:'curse',kind:'additive',type:'Fire',value:30,cycle:{active:2,down:2,offset:0}};
const r=a.rawRRStackComparison(p,[e],1,6,10000,50);
assert.equal(r.baseline.total,150);assert.equal(r.adjusted.total,210);assert.equal(r.timed,true);
assert.equal(a.rawRRStackComparison(p,[{...e,cycle:{active:2,down:0,offset:0}}],1,6,10000,50).adjusted.total,240);
assert.equal(a.rawRRStackComparison(p,[{...e,cycle:{active:2,down:2,offset:2}}],1,6,10000,50).adjusted.total,180);
assert.equal(a.rawRRStackComparison(p,[{...e,cycle:{active:0,down:2,offset:0}}],1,6,10000,50),null);
assert.equal(a.rrActiveEffects([e],2).length,0);
assert.equal(a.rrActiveEffects([e],4).length,1);
assert.equal(a.rrActiveEffects([e,e],0),null);
assert.match(js,/rawRRActive/);
}

{
const a=new Function(extract('combatExplicitSchedule','rawPetRotationPanel')+extract('combatTimingConstraints','combatObservationStats')+extract('combatDefenceScenario','combatBossScenario')+extract('petGearScenario','petExtraTooltipEvidence')+'return rawJointEffectsComparison')();
const p={actors:[{id:'pet',count:1,actions:[{id:'hit',cooldown:2,components:[{type:'Fire',min:100,max:100}]}]}]};
const shared={rows:[{id:'aura',name:'Aura',sums:{Fire:50}}],ambiguous:[]};
const cycle={active:2,down:2,offset:0},rr=[{id:'curse',kind:'additive',type:'Fire',value:30,cycle}];
const x=a(p,shared,'aura',cycle,rr,1,6,10000,50);
assert.equal(x.baseline.total,150);assert.equal(x.skillOnly.total,200);assert.equal(x.rrOnly.total,210);assert.equal(x.adjusted.total,290);assert.equal(x.delta,140);assert.equal(x.verified,false);
assert.equal(a(p,shared,'aura',cycle,[{...rr[0],cycle:{...cycle,offset:2}}],1,6,10000,50).adjusted.total,230);
assert.equal(a(p,shared,'aura',cycle,[],1,6,10000,50),null);
assert.equal(a(p,shared,'unknown',cycle,rr,1,6,10000,50),null);
assert.match(js,/jointMarkup/);
}

{
const a=new Function(extract('combatExplicitSchedule','rawPetRotationPanel')+extract('combatTimingConstraints','combatObservationStats')+extract('combatDefenceScenario','combatBossScenario')+extract('petGearScenario','petExtraTooltipEvidence')+'return rawMultiSharedComparison')();
const p={actors:[{id:'pet',count:1,actions:[{id:'hit',cooldown:2,components:[{type:'Fire',min:100,max:100}]}]}]};
const shared={rows:[{id:'a',name:'A',sums:{Fire:50}},{id:'b',name:'B',sums:{All:20}}],ambiguous:[]};
const cycle={active:2,down:2,offset:0},s=[{owner:'a',cycle},{owner:'b',cycle:{active:2,down:0,offset:0}}];
const x=a(p,shared,s,[],1,6,10000,50);
assert.equal(x.baseline.total,150);assert.equal(x.skillOnly.total,230);assert.equal(x.adjusted.total,230);
assert.equal(x.verified,false);
assert.equal(a(p,shared,[s[0],s[0]],[],1,6,10000,50),null);
assert.equal(a(p,shared,[s[0],{...s[1],cycle:{...cycle,down:-1}}],[],1,6,10000,50),null);
assert.equal(a(p,shared,s,[{id:'rr',kind:'additive',type:'Fire',value:30,cycle}],1,6,10000,50).adjusted.total,332);
assert.equal(a(p,{...shared,ambiguous:['b']},s,[],1,6,10000,50),null);
assert.match(js,/rawSharedExtraOwner/);
}

{
const a=new Function(extract('assumedCooldown','procExpectationMarkup')+'return {assumedCooldown,assumedProcUptime}')();
assert.ok(Math.abs(a.assumedCooldown(18,7,17).result-9.13)<1e-10);
assert.equal(a.assumedCooldown(18,18,0),null);
assert.equal(a.assumedCooldown(18,0,100),null);
assert.equal(a.assumedProcUptime(100,1,4,10,2).occupied,6);
assert.equal(a.assumedProcUptime(100,1,4,9,2).occupied,5);
assert.equal(a.assumedProcUptime(0,1,4,10,2).uptime,0);
assert.equal(a.assumedProcUptime(100,1,4,10,5),null);
assert.equal(a.assumedProcUptime(100,1,0,10,0),null);
assert.match(js,/procDuration/);
}

{
const a=new Function(extract('combatExplicitSchedule','rawPetRotationPanel')+extract('combatTimingConstraints','combatObservationStats')+extract('combatDefenceScenario','combatBossScenario')+'return {cycleActiveAt,rawRRStackComparison}')();
assert.equal(a.cycleActiveAt({offset:.2,active:.1,down:.2},.3),false);
assert.equal(a.cycleActiveAt({offset:.2,active:.1,down:.2},.5),true);
const p={actors:[{id:'pet',count:1,actions:[{id:'hit',cooldown:2,components:[{type:'Fire',min:100,max:100}]}]}]};
const rr=[0,2].map((offset,i)=>({id:String(i),kind:'additive',type:'Fire',value:110,cycle:{active:2,down:2,offset}}));
assert.ok(a.rawRRStackComparison(p,rr,1,6,10000,50));
assert.equal(a.rawRRStackComparison(p,rr.map(x=>({...x,cycle:{...x.cycle,offset:0}})),1,6,10000,50),null);
assert.match(js,/oninput="clearProcExpectation\(\)"/);
}

{
const fn=new Function('itemRecordKey','farmName','equipLevel','slot',extract('farmIndexedCandidates','farmInspect')+'return farmIndexedCandidates')(s=>s,s=>s.toLowerCase(),v=>v,()=> 'Head');
const a={name:'Crown',record:'a',level:30,stats:{petBonusName:'pet'}},b={...a,record:'b'};
const r=fn([a,b],47,new Set(),new Set())[0];
assert.equal(r.ambiguous,true);assert.deepEqual(r.choices,['a','b']);
assert.equal(fn([a,a],47,new Set(),new Set())[0].variants,1);
assert.equal(fn([a,{...a,level:31}],47,new Set(),new Set()).length,0);
assert.match(js,/Ambiguous exact tier/);
assert.match(js,/rawRRSource/);
assert.match(js,/Main-hand comparison only/);
}

{
const p=new Function(extract('difficultyProvenance','armySectionEvidence')+'return difficultyProvenance')();
assert.equal(p({index:0,name:'Normal'},null).mode,'Unknown');
assert.equal(p({index:0,name:'Normal'},'Veteran').campaign,'Normal');
assert.equal(p({index:0,name:'Normal'},'Veteran').mode,'Veteran');
assert.equal(p({index:0,name:'Normal'},'Veteran').verified,false);
const d=new Function(extract('farmDiscoveryPrefs','loadFarmDiscoveryPrefs')+'return farmDiscoveryPrefs')();
assert.deepEqual(d('{"slot":"Head","source":"Ambiguous tier","open":true}'),{slot:'Head',source:'Ambiguous tier',open:true});
assert.deepEqual(d('{"slot":"bad","source":"bad","open":1}'),{slot:'All',source:'All',open:false});
assert.deepEqual(d('bad'),{slot:'All',source:'All',open:false});
const storage=new Map(),api=new Function('localStorage',extract('farmDiscoveryPrefs','captureFarmDiscoveryView')+ "let farmDiscoverySlot='All',farmDiscoverySource='All',farmDiscoveryOpen=false,farmDiscoveryPage=0,farmDiscoveryLoadedKey=null,name='A';const farmKey=()=>name;return {load:loadFarmDiscoveryPrefs,save:saveFarmDiscoveryPrefs,set:(slot,source,open)=>{farmDiscoverySlot=slot;farmDiscoverySource=source;farmDiscoveryOpen=open},character:n=>name=n,get:()=>[farmDiscoverySlot,farmDiscoverySource,farmDiscoveryOpen]}")({getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)});
api.load();api.set('Head','Ambiguous tier',true);api.save();api.character('B');api.load();assert.deepEqual(api.get(),['All','All',false]);api.character('A');api.load();assert.deepEqual(api.get(),['Head','Ambiguous tier',true]);
}

{
const a=new Function(extract('farmWeaponHands','farmCompareMarkup')+'return {farmWeaponHands,farmReplacementSet}')();
const gear=[{slot:'Weapon',name:'Mace'},{slot:'Off-hand',name:'Book'},{slot:'Head',name:'Hat'}];
assert.equal(a.farmWeaponHands({kind:'WeaponMelee_Mace1h'}),1);
assert.equal(a.farmWeaponHands({kind:'WeaponMelee_Mace_1h'}),1);
assert.equal(a.farmWeaponHands({kind:'WeaponHunting_Ranged_2h'}),2);
assert.equal(a.farmWeaponHands({}),null);
assert.deepEqual(a.farmReplacementSet({slot:'Weapon'},{kind:'WeaponMelee_Mace_1h'},gear).items,[gear[0]]);
assert.deepEqual(a.farmReplacementSet({slot:'Weapon'},{kind:'WeaponMelee_Mace_2h'},gear).items,gear.slice(0,2));
assert.equal(a.farmReplacementSet({slot:'Weapon'},{},gear).complete,false);
assert.deepEqual(a.farmReplacementSet({slot:'Off-hand'},{},gear).items,[gear[1]]);
assert.match(js,/individual numeric comparisons withheld/);
}

{
assert.match(js,/Automatic damage prediction unavailable/);
assert.match(js,/0 independently verified effective ranks/);
assert.match(js,/Advanced simulation lab/);
assert.match(js,/Summon and rank evidence/);
assert.match(js,/Enemy and source evidence/);
}

{
const a=new Function(extract('scopedSummonArithmetic','summonArithmeticMarkup')+'return scopedSummonArithmetic')();
const r={name:'Raise Skeletons',rawLimit:3,rawRecharge:18,linked:[{name:'Undead Legion',lines:['5 Summon Limit','+5 Summon Limit','-6 Second Skill Recharge']}],direct:[{target:'Raise Skeletons',item:'Warden',slot:'Weapon',line:'+1 Summon Limit'}]};
assert.equal(a(r,[]).limit,9);assert.equal(a(r,[]).fields.limit.length,2);
assert.equal(a({...r,linked:[{name:'Undead Legion',lines:['5 Summon Limit','+4 Summon Limit']}]},[]).limit,null);
assert.equal(a({...r,linked:[{name:'Undead Legion',lines:['-6 Second Skill Recharge','-4 Second Skill Recharge']}]},[]).recharge,null);
const w=new Function(extract('farmWeaponHands','farmCompareMarkup')+'return farmWeaponHands')();
assert.equal(w({kind:'WeaponMelee_Dagger',record:'records/items/gearweapons/swords1h/a.dbr'}),1);
assert.equal(w({kind:'WeaponMelee_Mace',record:'records/items/gearweapons/blunt1h/a.dbr'}),1);
assert.equal(w({kind:'WeaponHunting_Ranged2h',record:'records/items/gearweapons/guns2h/a.dbr'}),2);
assert.equal(w({kind:'WeaponMelee_Mace',record:'records/items/gearweapons/blunt2h/a.dbr'}),null);
const f=new Function('itemRecordKey','farmName','equipLevel','slot',extract('farmIndexedCandidates','farmInspect')+'return farmIndexedCandidates')(s=>s,s=>s.toLowerCase(),v=>v,()=> 'Head');
const v={name:'Crown',record:'a',level:30,stats:{petBonusName:'pet',other:2}};
assert.equal(f([v,{...v,stats:{other:2,petBonusName:'pet'}}],47,new Set(),new Set()).length,1);
assert.match(js,/oninput="clearBossComparison\(\)"/);
}

{
const a=new Function(extract('canonicalRRIdentity','runRawPetRotation')+'return canonicalRRIdentity')();
assert.equal(a('curse-of-frailty',''),'curse-of-frailty');
assert.equal(a('custom',' CoF '),'curse-of-frailty');
assert.equal(a('custom','Curse-of-Frailty'),'curse-of-frailty');
assert.equal(a('custom','Vulnerability'),'vulnerability');
assert.equal(a('custom',' '),'');
assert.equal(a('','CoF'),'');
assert.equal(a('custom','Different source'),'custom:differentsource');
assert.match(js,/Other \/ self-declared source/);
}

{
const audit=new Function(extract('cabalistRankAudit','cabalistRankAuditMarkup')+'return cabalistRankAudit')();
// RC16 calibration.zip: native excerpts A/B and calibration.json; B live values are transcribed.
const skills=[['Raise Skeletons',16,16,5,4,21,20],['Undead Legion',12,12,0,2,12,14],['Summon Blight Fiend',4,16,5,4,9,8],['Summon Familiar',4,16,3,3,7,7],['Summon Hellhound',6,16,5,5,11,11]];
for(const [name,saved,normalMax,ga,gb,ea,eb] of skills){
 const r={name,saved,rank:saved,normalMax,gear:ga};
 const a=audit([r])[0],b=audit([{...r,gear:gb}])[0];
 assert.equal(a.calibratedEstimate,ea);assert.equal(b.calibratedEstimate,eb);
 assert.equal(a.verified,false);assert.equal(b.verified,false);
 assert.equal(audit([{...r,gear:null}])[0].calibratedEstimate,null);
 assert.equal(audit([r,r])[0].calibratedEstimate,null);
}
const r={name:'Raise Skeletons',saved:16,rank:16,normalMax:16,gear:5};
assert.equal(audit([{...r,name:'Will of the Crypt'}])[0].calibratedEstimate,null);
assert.equal(audit([{...r,rank:21}])[0].calibratedEstimate,null);
assert.equal(audit([{...r,normalMax:null}])[0].calibratedEstimate,null);
assert.equal(audit([{...r,gear:11}])[0].calibratedEstimate,null);
assert.equal(audit([{...r,saved:0,rank:0}])[0].calibratedEstimate,null);
const cd=new Function(extract('assumedCooldown','assumedProcExpectation')+'return assumedCooldown')();
assert.equal(cd(18,7,17).result.toFixed(1),'9.1');
assert.equal(cd(18,6.4,0).result.toFixed(1),'11.6');
assert.equal(cd(18,0,17).result.toFixed(1),'14.9');
assert.equal(cd(18,0,0).result.toFixed(1),'18.0');
assert.equal(cd(18,7,17).verified,false);
assert.match(js,/Paired-export estimate/);
}

{
const f=new Function(extract('cabalistRankAudit','cabalistRankAuditMarkup')+extract('pairedLoadoutRankRows','pairedLoadoutRankMarkup')+'return pairedLoadoutRankRows')();
const a={name:'Raise Skeletons',mastery:'Necromancer',saved:16,rank:16,normalMax:16,gear:5},b={...a,gear:4};
assert.equal(f([a],[b])[0].delta,-1);
assert.equal(f([a],[{...b,saved:15,rank:15}])[0].delta,null);
assert.equal(f([a],[])[0].alternative,null);
assert.equal(f([a,a],[b])[0].delta,null);
assert.equal(f([a],[{...b,gear:null}])[0].delta,null);
assert.equal(f([a],[b])[0].verified,false);
assert.match(js,/pairedLoadoutRankMarkup\(a,b\)/);
}

{
const f=new Function(extract('combatModifierLine','sharedPetSkillEvidence')+extract('pairedSupportEvidence','pairedSupportMarkup')+'return pairedSupportRows')();
const a={name:'Will of the Crypt',rank:7,lines:['47 Vitality Damage','+68% Vitality Damage']},b={...a,rank:9,lines:['50 Vitality Damage','+75% Vitality Damage']};
const r=f([a],[b]);assert.equal(r.length,2);assert.equal(r[0].delta,3);assert.equal(r[1].delta,7);assert.match(r[0].scope,/Raise Skeletons/);
assert.equal(f([a],[])[0].delta,null);
assert.equal(f([a,a],[b])[0].current,null);
assert.equal(f([{...a,lines:['47 Vitality Damage','48 Vitality Damage']}],[b])[0].current,null);
const storm={name:'Storm Spirit',rank:4,lines:['Bonus to All Pets','  +38% Elemental Damage','+13 Elemental Damage']};
const sr=f([storm],[storm]);assert.equal(sr.length,2);assert.equal(sr[0].scope,'Explicit all-pet section');assert.match(sr[1].scope,/Summon Familiar/);assert.equal(sr[0].verified,false);
assert.match(js,/pairedSupportMarkup\(a,b\)/);
}

{
const f=new Function(extract('pairedDevotionEvidence','pairedDevotionMarkup')+'return pairedDevotionEvidence')();
const d={name:"Shepherd's Crook",stars:5,lines:['25% Chance on Attack','5 Second Skill Recharge','4 Second Duration','Bound to Fireblast','Proc Rank: 12/25']};
const x=f([d]).get("shepherd's crook");
assert.equal(x.fields.chance,25);assert.equal(x.fields.recharge,5);assert.equal(x.fields.duration,4);assert.equal(x.fields.binding,'Fireblast');assert.equal(x.fields.procRank,'12/25');assert.equal(x.uptime,null);assert.equal(x.verified,false);
assert.equal(f([{...d,lines:[]}]).get("shepherd's crook").fields.procRank,null);
assert.equal(f([{...d,lines:[...d.lines,'6 Second Skill Recharge']}]).get("shepherd's crook").fields.recharge,null);
assert.equal(f([d,d]).size,0);
assert.match(js,/pairedDevotionMarkup\(a,b\)/);
}

{
const f=new Function(extract('difficultyProvenance','armySectionEvidence')+'return difficultyProvenance')();
const raw={rawLastDifficulty:16,source:'gd-edit show',ambiguous:false};
assert.equal(f({name:'Normal'},null,raw).rawLastDifficulty,16);
assert.equal(f({name:'Normal'},null,raw).mode,'Unknown');
assert.equal(f({name:'Normal'},'Veteran',raw).mode,'Veteran');
assert.equal(f({name:'Normal'},null,{...raw,ambiguous:true}).rawLastDifficulty,null);
assert.equal(f({name:'Normal'},null,{...raw,source:'unknown'}).rawLastDifficulty,null);
assert.equal(f({name:'Normal'},null,{...raw,rawLastDifficulty:'16'}).rawLastDifficulty,null);
assert.equal(f({name:'Normal'},null,raw).verified,false);
assert.match(js,/Session difficulty is not verified/);
}

{
assert.match(js,/Export both weapon sets separately after syncing/);
assert.match(js,/saved snapshot, not proof of a live weapon swap/);
}

{
const f=new Function(extract('combatTimingConstraints','combatRotationPreview')+extract('encounterScheduleEvidence','encounterScheduleMarkup')+'return encounterScheduleEvidence')();
const x={id:'attack-1',kind:'pet attack',name:'Skeleton',record:'attack.dbr',variant:'skeleton.dbr',components:[{type:'Physical',min:10,max:20}],reportedLimit:9,rawTiming:[{field:'skillCooldown',value:2}]};
const row=f([x])[0];assert.equal(row.cooldown,2);assert.equal(row.interval,null);assert.equal(row.first,null);assert.equal(row.verified,false);
assert.equal(f([{...x,rawTiming:[{field:'skillCooldown',value:2},{field:'skillCooldown',value:3}]}])[0].cooldown,null);
assert.ok(f([x,x])[0].issues.includes('Source identity ambiguous'));
assert.ok(f([{...x,populationAmbiguous:true}])[0].issues.includes('Population unresolved'));
assert.equal(f([{...x,kind:'devotion'}]).length,0);
assert.match(js,/encounterScheduleMarkup\(x\)/);
}

{
const f=new Function(extract('combatRotationPreview','combatObservationStats')+extract('combatTimingConstraints','combatRotationPreview')+extract('summonRotationActors','summonRotationMarkup')+'return {summonRotationActors,summonRotationScenario}')();
const x={id:'a',kind:'pet attack',name:'Skeleton',variant:'warrior',record:'strike',rawTiming:[{field:'skillCooldown',value:2}]};
const y={...x,id:'b',record:'slash'},z={...x,id:'c',variant:'mage'};
const groups=f.summonRotationActors([x,y,z]);assert.equal(groups.length,2);assert.equal(groups[0].actions.length,2);assert.equal(groups[1].actions.length,1);
assert.equal(f.summonRotationActors([x,x]).length,0);
const inputs=[{id:'a',cooldown:2,lock:1,first:0},{id:'b',cooldown:2,lock:1,first:0}];
const r=f.summonRotationScenario(groups[0],inputs,6);assert.equal(r.events.length,6);assert.equal(r.counts[0].count,3);assert.equal(r.counts[1].count,3);assert.equal(r.verified,false);
assert.equal(f.summonRotationScenario(groups[0],inputs.slice(0,1),6),null);
assert.equal(f.summonRotationScenario(groups[0],[inputs[0],{...inputs[1],id:'unknown'}],6),null);
assert.equal(f.summonRotationScenario(groups[0],[inputs[0],{...inputs[1],id:'a'}],6),null);
assert.equal(f.summonRotationScenario(groups[0],[inputs[0],{...inputs[1],lock:NaN}],6),null);
assert.match(js,/summonRotationMarkup\(x\)/);
}

{
const f=new Function(extract('combatTimingConstraints','combatRotationPreview')+extract('combatRotationPreview','combatObservationStats')+extract('summonRotationActors','summonRotationMarkup')+extract('summonArmyGroups','summonArmyMarkup')+'return {summonArmyGroups,summonArmySchedule}')();
const x={id:'a',kind:'pet attack',name:'Skeleton',variant:'warrior',record:'strike',reportedLimit:9,rawTiming:[{field:'skillCooldown',value:2}]};
const y={...x,id:'b',variant:'mage',record:'bolt'},z={...x,id:'c',name:'Familiar',variant:'bird',record:'zap',reportedLimit:1};
const groups=f.summonArmyGroups([x,y,z]);assert.equal(groups.length,2);assert.equal(groups[0].reportedLimit,9);assert.equal(groups[0].actors.length,2);
const input=(a,count)=>({id:a.id,count,actions:a.actions.map(v=>({id:v.id,cooldown:2,lock:1,first:0}))});
const A=input(groups[0].actors[0],5),B=input(groups[0].actors[1],4),C=input(groups[1].actors[0],1);
const r=f.summonArmySchedule(groups,[A,B,C],6);assert.equal(r.population,10);assert.equal(r.starts,30);assert.equal(r.rows[0].starts,15);assert.equal(r.rows[1].starts,12);assert.equal(r.rows[2].starts,3);assert.equal(r.damage,null);assert.equal(r.verified,false);
assert.equal(f.summonArmySchedule(groups,[A,{...B,count:5}],6),null);
assert.equal(f.summonArmySchedule(groups,[A,A],6),null);
assert.equal(f.summonArmySchedule(groups,[{...A,count:1.5}],6),null);
assert.equal(f.summonArmySchedule(groups,[{...A,actions:[]}],6),null);
assert.equal(f.summonArmySchedule(groups,[{...C,count:2}],6),null);
assert.equal(f.summonArmyGroups([x,{...y,reportedLimit:8}])[0].reportedLimit,null);
assert.equal(f.summonArmyGroups([x,{...y,populationAmbiguous:true}])[0].reportedLimit,null);
assert.equal(f.summonArmyGroups([x,x])[0].reportedLimit,null);
assert.equal(f.summonArmySchedule(groups,[A],0),null);
assert.match(js,/summonArmyMarkup\(x\)/);
}

{
const f=new Function(extract('cabalistRankAudit','cabalistRankAuditMarkup')+extract('petRawNumber','petCharacterRank')+extract('petCharacterRank','petGearDamageEvidence')+extract('calibratedCreatureCoverage','calibratedCreatureMarkup')+'return calibratedCreatureCoverage')();
const r={name:'Raise Skeletons',mastery:'Necromancer',saved:16,rank:16,gear:5,normalMax:16};
const m={name:'Raise Skeletons',rankPreviews:[{entry:21,variants:[{record:'skeleton',probability:1}]}],variants:[{record:'skeleton',resolved:true,attacks:[]}]};
const x=f([m],[r])[0];assert.equal(x.entry,21);assert.equal(x.variants.length,1);assert.equal(x.verified,false);assert.equal(x.basis,'Conditional paired-export estimate');
assert.equal(f([m],[{...r,gear:null}])[0].entry,null);
assert.equal(f([m],[r,r])[0].entry,null);
assert.equal(f([m,m],[r])[0].variants.length,0);
assert.equal(f([{...m,rankPreviews:[m.rankPreviews[0],m.rankPreviews[0]]}],[r])[0].variants.length,0);
assert.equal(f([m],[{...r,rank:21}])[0].entry,21);
assert.equal(f([m],[{...r,rank:21}])[0].basis,'Reported rank agreement');
assert.match(js,/calibratedCreatureMarkup\(models,evidence\)/);
}

{
const f=new Function(extract('combatComponentScenario','combatTimedScenario')+extract('creatureEquipmentScenario','creatureEquipmentMarkup')+'return {creatureEquipmentScenario,creatureEquipmentEvidence}')();
const b=[{type:'Physical',min:100,max:120}],p={id:'global',scope:'global pet',kind:'percent',type:'All',value:50},q={id:'local',scope:'summon specific',kind:'percent',type:'Physical',value:50},c={id:'conversion',scope:'summon specific',kind:'conversion',from:'Physical',to:'Aether',value:50};
assert.equal(f.creatureEquipmentScenario(b,[p,q]).min,200);
const x=f.creatureEquipmentScenario(b,[p,q,c]);assert.equal(x.min,175);assert.equal(x.max,210);assert.equal(x.verified,false);
assert.equal(f.creatureEquipmentScenario(b,[p,p]),null);
assert.equal(f.creatureEquipmentScenario(b,[p,{...q,scope:'player'}]),null);
assert.equal(f.creatureEquipmentScenario(b,[c,{...c,id:'other',value:60}]),null);
assert.equal(f.creatureEquipmentScenario([{...b[0],max:null}],[p]),null);
assert.equal(f.creatureEquipmentScenario(b,[]),null);
assert.equal(f.creatureEquipmentEvidence({sums:{All:50,Physical:20,Unknown:99}}).length,2);
assert.equal(f.creatureEquipmentEvidence(null).length,0);
assert.match(js,/creatureEquipmentMarkup\(rows,evidence\)/);
}

{
const f=new Function(extract('combatModifierLine','sharedPetSkillEvidence')+extract('sharedPetSkillEvidence','combatModifierAudit')+extract('creatureEquipmentEvidence','creatureEquipmentMarkup')+extract('pairedDevotionEvidence','pairedDevotionMarkup')+extract('supportingBuffEvidence','integratedModifierEvidenceMarkup')+'return {supportingBuffEvidence,equipmentSourceReconciliation,devotionActivationEvidence}')();
const skill={name:'Storm Spirit',rank:4,lines:['Bonus to All Pets','  +38% Elemental Damage','  9 Fire Damage','Other Heading','  +99% All Damage']};
const b=f.supportingBuffEvidence([skill]);assert.equal(b.length,2);assert.equal(b[0].application,null);assert.equal(b[0].verified,false);assert.equal(f.supportingBuffEvidence([skill,skill]).length,0);
assert.equal(f.supportingBuffEvidence([{...skill,lines:['Bonus to All Pets','  +20% All Damage','  +30% All Damage']}])[0].conflict,true);
const local={slot:'Weapon',item:'Warden',target:'Raise Skeletons',line:'50% Physical Damage Converted to Aether Damage'};
const g=f.equipmentSourceReconciliation({sums:{All:50}},[local,local]);assert.equal(g.global.length,1);assert.equal(g.local.length,2);assert.equal(g.appliedLocal,0);assert.equal(g.local[0].reason,'Duplicate or conflicting source');
const dev={name:"Shepherd's Crook",stars:5,lines:['25% Chance on Attack','5 Second Skill Recharge','4 Second Duration','Bound to Fireblast','Proc Rank: 12/25']};
const p=f.devotionActivationEvidence([dev])[0];assert.equal(p.missing.length,0);assert.equal(p.uptime,null);assert.equal(p.eligibleEventRate,null);assert.equal(p.verified,false);
assert.equal(f.devotionActivationEvidence([{...dev,lines:[...dev.lines,'6 Second Skill Recharge']}])[0].fields.recharge,null);
assert.equal(f.devotionActivationEvidence([dev,dev]).length,0);
assert.match(js,/integratedModifierEvidenceMarkup\(evidence\)/);
}

{
const f=new Function(extract('bossLevelExpression','bossLevelPreview')+extract('bossLevelPreview','renderBossLevelPreview')+extract('rawEnemyHealthCandidate','rawPetRotationPanel')+extract('bossCandidateEvidence','lifecyclePreviewMarkup')+extract('combatTimingConstraints','combatRotationPreview')+extract('combatRotationPreview','combatObservationStats')+extract('summonRotationActors','summonRotationMarkup')+extract('summonArmyGroups','summonArmyMarkup')+'return {bossCandidateEvidence,assumedSummonLifecycle,integratedSummonStarts,summonArmyGroups}')();
const m={record:'boss.dbr',class:'Monster',effectiveStatsVerified:false,fields:{characterLife:'1000',defensiveFire:'25'}};
const b=f.bossCandidateEvidence(m,50);assert.equal(b.rawHealth,1000);assert.equal(b.effectiveHealth,null);assert.equal(b.difficulty,null);
assert.equal(f.bossCandidateEvidence({...m,effectiveStatsVerified:true},50),null);
const l=f.assumedSummonLifecycle(10,100,25,2);assert.equal(l.deaths,1);assert.equal(l.replacements,1);assert.equal(l.uptime,.8);
assert.equal(f.assumedSummonLifecycle(10,100,0,2).uptime,1);assert.equal(f.assumedSummonLifecycle(10,100,25,0),null);
assert.equal(f.assumedSummonLifecycle(4,100,25,2).deaths,0);
const x={id:'a',kind:'pet attack',name:'Skeleton',variant:'warrior',record:'strike',reportedLimit:9,rawTiming:[]};
const g=f.summonArmyGroups([x]),id=g[0].actors[0].id;
const inputs=[{id,count:2,actions:[{id:'a',cooldown:2,lock:1,first:0}]}];
const z=f.integratedSummonStarts(g,inputs,10,[{id,health:100,incoming:25,respawn:2}]);
assert.equal(z.baselineStarts,10);assert.equal(z.starts,8);assert.equal(z.rows[0].deaths,2);assert.equal(z.damage,null);assert.equal(z.verified,false);
assert.equal(f.integratedSummonStarts(g,inputs,10,[]),null);
assert.match(js,/lifecyclePreviewMarkup\(\)/);
}

{
const f=new Function(extract('pairedAttackRangeEvidence','pairedAttackRangeMarkup')+'return pairedAttackRangeEvidence')();
const a={name:'Raise Skeletons',entry:21,attacks:[{variant:'warrior',record:'strike',attackRank:3,components:[{type:'Physical',min:100,max:120}]}]};
const b={...a,entry:20,attacks:[{...a.attacks[0],attackRank:2,components:[{type:'Physical',min:90,max:100}]}]};
const x=f([a],[b])[0];assert.equal(x.currentRank,21);assert.equal(x.alternativeRank,20);assert.deepEqual(x.components[0].delta,[-10,-20]);assert.equal(x.verified,false);
assert.equal(f([a],[])[0].components.length,0);
assert.equal(f([a,a],[b])[0].components.length,0);
assert.equal(f([a],[{...b,attacks:[{...b.attacks[0],variant:'mage'}]}]).length,2);
assert.equal(f([a],[{...b,attacks:[{...b.attacks[0],components:[{type:'Fire',min:90,max:100}]}]}])[0].components.length,0);
assert.equal(f([a],[{...b,attacks:[{...b.attacks[0],components:[{type:'Physical',min:90,max:null}]}]}])[0].components.length,0);
assert.match(js,/pairedAttackRangeMarkup\(a,b,petModelData\?\.models\)/);
}

{
const f=new Function(extract('encounterTargetPresets','chooseEncounterPreset')+'return encounterTargetPresets')();
assert.deepEqual(f().map(x=>x.query),['salazar','warden','']);
assert.equal(new Set(f().map(x=>x.query)).size,3);
assert.match(js,/Experimental scheduling and survival tools/);
assert.match(js,/id="bossRawLabGroup"/);
assert.match(js,/if\(group\)group.open=true/);
assert.match(js,/if\(!mobileMode\(\)&&query&&/);
assert.match(js,/3\. Inspect synced combat kit/);
}

{
const api=new Function(extract('combatObservationStats','combatCalibrationPanel')+'return {calibrationEntry,calibrationContextMatch,calibrationStorageState}')();
const c={character:'Haai',loadout:'A',target:'boss.dbr',difficulty:'Veteran',gameVersion:'1.3.1.2',attackRank:'3'};
const samples=[{time:0,damage:10},{time:1,damage:20}];
const x=api.calibrationEntry('attack','isolated',samples,null,c);
assert.deepEqual(x.conditions,c);
assert.equal(api.calibrationContextMatch(x,'attack',c),true);
for(const key of Object.keys(c))assert.equal(api.calibrationContextMatch(x,'attack',{...c,[key]:'other'}),false);
assert.equal(api.calibrationContextMatch(x,'other',c),false);
assert.equal(api.calibrationContextMatch(api.calibrationEntry('attack','legacy',samples,null),'attack',c),false);
assert.equal(api.calibrationEntry('attack','partial',samples,null,{...c,loadout:''}),null);
assert.deepEqual(api.calibrationStorageState(JSON.stringify({schema:1,entries:[x]})).entries[0],x);
assert.equal(api.calibrationStorageState(JSON.stringify({schema:1,entries:[{...x,conditions:{}}]})).ok,false);
assert.match(js,/calibrationConditionsMarkup\(\)/);
}

{
const f=new Function(extract('unifiedSummonScenario','encounterScheduleMarkup')+extract('summonArmyGroups','summonArmyMarkup')+extract('summonRotationActors','summonRotationMarkup')+extract('combatTimingConstraints','combatObservationStats')+extract('summonAliveAt','lifecyclePreviewMarkup')+extract('creatureEquipmentScenario','creatureEquipmentMarkup')+extract('combatComponentScenario','combatTimedScenario')+extract('combatDefenceScenario','combatBossScenario')+extract('combatExplicitSchedule','combatRotationDamageScenario')+'return unifiedSummonScenario')();
const source={id:'a',kind:'pet attack',name:'Skeleton',variant:'warrior',record:'strike',reportedLimit:9,rawTiming:[],components:[{type:'Physical',min:100,max:100}]};
const id=JSON.stringify(['skeleton','warrior']);
const action={id:'a',cooldown:2,lock:1,first:0,modifiers:[{id:'gear',scope:'global pet',kind:'percent',type:'All',value:50}]};
const inputs=[{id,count:2,actions:[action]}],life=[{id,health:100,incoming:25,respawn:2}],assumptions={horizon:10,health:10000,defence:{resists:{Physical:0},reduction:{Physical:0},armour:0,absorption:0}};
const x=f({sources:[source]},inputs,life,assumptions);
assert.equal(x.result.total,1200);assert.equal(x.scheduledStarts,8);assert.equal(x.baselineStarts,10);assert.equal(x.verified,false);assert.equal(x.automaticWinner,null);
assert.equal(f({sources:[source,source]},inputs,life,assumptions),null);
assert.equal(f({sources:[source]},[{...inputs[0],count:10}],life,assumptions),null);
assert.equal(f({sources:[source]},inputs,[],assumptions),null);
assert.equal(f({sources:[source]},inputs,life,{...assumptions,defence:{...assumptions.defence,resists:{}}}),null);
assert.equal(f({sources:[source]},[{...inputs[0],actions:[{...action,modifiers:undefined}]}],life,assumptions),null);
}

{
const api=new Function(extract('combatObservationStats','combatCalibrationPanel')+'return {calibrationMatchReview,calibrationEntry}')();
const c={character:'Haai',loadout:'A',target:'boss.dbr',difficulty:'Veteran',gameVersion:'1.3.1.2',attackRank:'3'};
const e=api.calibrationEntry('a','isolated',[{time:0,damage:10},{time:1,damage:20}],null,c);
assert.equal(api.calibrationMatchReview([e],'a',c).matches,1);
assert.equal(api.calibrationMatchReview([e,e],'a',c).matches,2);
assert.equal(api.calibrationMatchReview([e],'a',{...c,loadout:'B'}).matches,0);
assert.equal(api.calibrationMatchReview([e],'a',null).applied,false);
assert.match(js,/runUnifiedPreparedScenario/);
assert.match(js,/unifiedSummonScenario\(unifiedPreparedPlan,inputs,lifecycle/);
assert.match(js,/unifiedPreparedPlan=null;summonArmyOptions=\[\]/);
assert.match(js,/Partial hypothetical result/);
}

{
const f=new Function(extract('encounterAssumptionSuggestions','applyEncounterSuggestions')+'return encounterAssumptionSuggestions')();
const a={id:'a',actions:[{id:'hit',cooldown:2},{id:'other',cooldown:null}]},b={id:'b',actions:[]};
const x=f([{actors:[a],reportedLimit:9},{actors:[a,b],reportedLimit:9},{actors:[b],reportedLimit:null}],{sums:{All:125}});
assert.equal(x.population.length,1);assert.equal(x.population[0].value,9);assert.equal(x.cooldowns.length,2);assert.equal(x.bonus,125);assert.equal(x.verified,false);
assert.equal(f([],{}).bonus,null);assert.equal(f([],{sums:{All:0}}).bonus,0);assert.equal(f([],{sums:{All:-1}}).bonus,null);
assert.match(js,/encounterSuggestionMarkup\(\)/);
assert.match(js,/Raw cooldown is not attack cadence/);
}

{
const f=new Function(extract('populationSuggestionAllowed','markSummonPopulationEdited')+'return populationSuggestionAllowed')();
assert.equal(f('0',false),true);assert.equal(f('0',true),false);assert.equal(f('2',false),false);assert.equal(f('',false),false);
const api=new Function(extract('combatObservationStats','combatCalibrationPanel')+'return {calibrationRepeatability,calibrationEntry}')();
const c={character:'Test',loadout:'A',target:'boss.dbr',difficulty:'Veteran',gameVersion:'1.3.1.2',attackRank:'3'};
const a=api.calibrationEntry('a','first',[{time:0,damage:10},{time:1,damage:20}],null,c);
const b=api.calibrationEntry('a','second',[{time:100,damage:30},{time:102,damage:40}],null,c);
const x=api.calibrationRepeatability([a,b],'a',c);
assert.equal(x.sets,2);assert.equal(x.hits,4);assert.deepEqual(x.meanIntervalSpan,{min:1,max:2});assert.deepEqual(x.meanDamageSpan,{min:15,max:35});assert.equal(x.applied,false);assert.equal(x.verified,false);
assert.equal(api.calibrationRepeatability([a,b],'a',{...c,loadout:'B'}),null);
assert.match(js,/markSummonPopulationEdited\(this\)/);
}

{
const f=new Function(extract('summonAliveAt','lifecyclePreviewMarkup')+'return summonAliveAt')();
assert.equal(f(.4,.1,.2),false);assert.equal(f(.1,.1,.2),false);assert.equal(f(.3,.1,.2),true);assert.equal(f(.6,.1,.2),true);assert.equal(f(.7,.1,.2),false);assert.equal(f(.399999,.1,.2),true);assert.equal(f(.299999,.1,.2),false);
const run=new Function(extract('unifiedSummonScenario','encounterScheduleMarkup')+extract('summonArmyGroups','summonArmyMarkup')+extract('summonRotationActors','summonRotationMarkup')+extract('combatTimingConstraints','combatObservationStats')+extract('summonAliveAt','lifecyclePreviewMarkup')+extract('creatureEquipmentScenario','creatureEquipmentMarkup')+extract('combatComponentScenario','combatTimedScenario')+extract('combatDefenceScenario','combatBossScenario')+extract('combatExplicitSchedule','combatRotationDamageScenario')+'return unifiedSummonScenario')();
const source={id:'a',kind:'pet attack',name:'Skeleton',variant:'warrior',record:'strike',reportedLimit:9,rawTiming:[],components:[{type:'Physical',min:100,max:100}]};
const id=JSON.stringify(['skeleton','warrior']),inputs=[{id,count:1,actions:[{id:'a',cooldown:.1,lock:.05,first:0,modifiers:[]}]}],life=[{id,health:10,incoming:100,respawn:.2}];
const x=run({sources:[source]},inputs,life,{horizon:.5,health:10000,defence:{resists:{Physical:0},reduction:{Physical:0},armour:0,absorption:0}});
assert.equal(x.result.total,200);assert.equal(x.scheduledStarts,2);
const api=new Function(extract('combatObservationStats','combatCalibrationPanel')+'return {calibrationRepeatability,calibrationEntry,calibrationTrialKey}')();
const c={character:'Test',loadout:'A',target:'boss.dbr',difficulty:'Veteran',gameVersion:'1.3.1.2',attackRank:'3'};
const a=api.calibrationEntry('a','first',[{time:0,damage:10},{time:1,damage:20}],null,c),b=api.calibrationEntry('a','second',[{time:100,damage:30},{time:102,damage:40}],null,c);
assert.equal(api.calibrationRepeatability([a,b,b],'a',c).sets,2);assert.equal(api.calibrationRepeatability([a,b,b],'a',c).hits,4);assert.equal(api.calibrationTrialKey(b),api.calibrationTrialKey({...b,context:'renamed'}));
assert.match(js,/Identical observation trial already saved/);
assert.match(js,/currentAttackRank:x\?\.attackRank/);
assert.match(js,/kind==='farm'\?farmVariants\[n\]/);
assert.match(js,/farmQuickTitle\(n,x.name/);
assert.match(js,/farmQuickTitle\(n,r.v.name/);
}

{
const f=new Function(extract('petAutomaticCoverage','petAutomaticMarkup')+extract('cabalistRankAudit','cabalistRankAuditMarkup')+extract('petCharacterRank','petGearDamageEvidence')+extract('petRawNumber','petCharacterRank')+extract('petTimingEvidence','petScenarioLab')+'return petAutomaticCoverage')();
const v={record:'creature',probability:1},model={name:'Summon Hellhound',rankPreviews:[{entry:11,variants:[v]}],variants:[{record:'creature',resolved:true,attacks:[{record:'hit',resolved:true,slots:['attackSkillName'],rankExpressions:[{expression:'1'}],fields:{offensivePhysicalMin:'10',offensivePhysicalMax:'20'}}]}]};
const ranks=[{name:'Summon Hellhound',mastery:'Occultist',rank:8,saved:8,gear:3,normalMax:16}];
const x=f([model],ranks).find(r=>r.name==='Summon Hellhound');
assert.equal(x.entry,11);assert.equal(x.rankBasis,'conditional paired-export estimate');assert.equal(x.verified,false);assert.equal(x.attacks.length,1);assert.equal(x.attacks[0].rank,1);assert.equal(x.attacks[0].complete,true);
assert.equal(f([{...model,rankPreviews:[...model.rankPreviews,...model.rankPreviews]}],ranks).find(r=>r.name==='Summon Hellhound').status,'rank mapping unresolved');
assert.equal(f([model],[{...ranks[0],gear:null}]).find(r=>r.name==='Summon Hellhound').status,'rank mapping unresolved');
assert.match(js,/current export semantics and version not verified/);
}

{
const api=new Function(extract('petPopulationEvidence','petPopulationMarkup')+extract('summonNumbers','signedSummonModifiers')+'return petGrantCoverage')();
const root='records/skills/itemskills/granted/item_summonrevenantognapesh.dbr',other='records/skills/itemskillsgdx3/legendary/summonrevenantognapesh.dbr';
const models=[{record:root,variants:[]},{record:other,variants:[]}],g={name:"Summon Revenant of Og'Napesh",source:'Grimoire',itemRecord:'records/items/gearweapons/focus/c008_focus.dbr',lines:[]};
const run=(m,rows)=>api(m,new Map([['grant|revenant',rows]]))[0];
assert.equal(run(models,[g]).exactRoot,root);assert.equal(run(models,[g]).candidates.length,1);assert.equal(run([models[1]],[g]).candidates.length,0);assert.equal(run(models,[g,g]).exactRoot,null);assert.equal(run(models,[{...g,itemRecord:null}]).candidates.length,2);
}

{
const f=new Function(extract('recipeLearning','recipeGraphMarkup')+'return recipeLearning')();
const e={known:{softcore:['a'],hardcore:['b']}};
assert.equal(f('a',e,'softcore'),'Known in copied softcore formulas');
assert.equal(f('a',e,'hardcore'),'Unknown');
assert.equal(f('b',e,'hardcore'),'Known in copied hardcore formulas');
assert.equal(f('missing',e,'softcore'),'Unknown');
assert.equal(f('a',null,'softcore'),'Unknown');
assert.match(js,/\/api\/blueprint-evidence/);
}

{
const f=new Function(extract('craftingRecordKey','craftPlannerMarkup')+'return {craftingPlan,craftingStock}')();
const key=x=>'records/items/'+x+'.dbr',a=key('a'),b=key('b'),m=key('m'),n=key('n'),r=key('recipe'),s=key('sub');
const group=(quantity,alternatives)=>({quantity,alternatives,missing:[]});
const recipe=(record,output,outputQuantity,ingredients)=>({record,output:[{record:output,resolved:true,kind:'ItemArtifact'}],forcedOutput:[],outputQuantity,ingredients,craftingCostRaw:'10'});
const graph={[r]:recipe(r,a,1,[group(3,[b]),group(1,[m])]),[s]:recipe(s,b,2,[group(2,[m])])};
let p=f.craftingPlan(graph,r,1,{[b]:1,[m]:1},{},true);
assert.equal(p.complete,true);assert.deepEqual(p.needed,[{record:m,quantity:2}]);assert.equal(p.cost,20);
assert.deepEqual(p.used,[{record:b,quantity:1},{record:m,quantity:1}]);
p=f.craftingPlan(graph,r,2,{}, {},true);assert.equal(p.needed[0].quantity,8);assert.equal(p.cost,50);
const alt={[r]:recipe(r,a,1,[group(2,[m,n])])};
assert.equal(f.craftingPlan(alt,r,1).complete,false);
assert.deepEqual(f.craftingPlan(alt,r,1,{}, {[r+'#0']:n}).needed,[{record:n,quantity:2}]);
assert.equal(f.craftingPlan({...graph,[s]:recipe(s,b,1,[group(1,[a])])},r,1,{}, {},true).complete,false);
assert.equal(f.craftingPlan({...graph,[s]:{...graph[s],output:[{record:b,resolved:true,kind:'LootItemTable'}]}},r,1,{}, {},true).steps.length,1);
assert.equal(f.craftingPlan(graph,r,0),null);
assert.equal(f.craftingPlan({[r]:{...graph[r],ingredients:[{...group(1,[m]),missing:[m]}]}},r,1).complete,false);
assert.equal(f.craftingStock([{location:'Inventory bag 1',index:0,fields:{basename:m,'stack-count':'3'}}]).stock[m],3);
assert.equal(f.craftingStock([{location:'Inventory bag 1',index:0,fields:{basename:m}}]).stock[m],undefined);
assert.match(js,/craftPlannerMarkup\(x.record\)/);
}

{
const f=new Function(extract('craftingRecordKey','craftingStock')+extract('farmGraphRows','farmGraphControl')+'return farmGraphRows')();
const key='records/items/test.dbr',table='records/items/loot/test.dbr',enemy='records/creatures/enemies/boss&quest/test.dbr';
const a={source:table,target:key,layer:'base',role:'loot-entry',field:'lootName1',ordinal:0};
const b={source:enemy,target:table,layer:'gdx3',role:'enemy-loot-reference',field:'lootTable1',ordinal:0};
const data={available:true,record:key,chains:[[a],[a,b],[a,b],[a,{...b,target:key}],[a,{...b,layer:'crucible1'}],[a,{...b,source:key}]]};
const rows=f(data,key);assert.equal(rows.length,2);assert.equal(rows[1].label,'Enemy-linked loot reference');assert.equal(rows[1].verified,false);
assert.equal(f(data,table).length,0);assert.equal(f({...data,available:false},key).length,0);
assert.match(js,/farmGraphControl\(r.record\)/);assert.match(js,/farmGraphControl\(v.record\)/);assert.match(js,/rows\(p.needed,true\)/);
}

{
const f=new Function(extract('indexedArtworkIdentity','basePanel')+'return indexedArtworkIdentity')();
}
{
const f=new Function('cleanGameName',extract('indexedArtworkIdentity','basePanel')+'return indexedArtworkIdentity')(x=>x);
const x=f({name:'Test',record:'records/items/test.dbr',stats:{bitmap:'test.tex'}});
assert.equal(x.exactIndexedArtwork,true);assert.equal(x.indexedBitmap,'test.tex');assert.equal(x.fields.basename,'records/items/test.dbr');
const p=new Function(extract('farmPriorityLabel','farmActionText')+'return farmPriorityLabel')();
assert.equal(p({status:'Already owned'}),'Compare owned rolls');assert.equal(p({status:'Review route'}),'Review now');
assert.match(js,/farmGraphRequests.get\(node\)/);assert.match(js,/onfocus="focusFarmItem/);assert.match(js,/if\(!S\)return;hideHover\(\)/);assert.match(js,/indexedArtworkIdentity\(r.base\)/);
}

{
const f=new Function(extract('farmVisibleRows','farmResetView')+'return {farmVisibleRows,farmReviewNow}')();
const r=(n,status,slot,open,base,routeNote)=>({n,status,open,base,x:{name:'Item '+n,enemy:'Boss '+n,area:'Area '+n,slot,routeNote}});
const a=r(1,'Review route','Weapon',true,{record:'records/items/a.dbr'}),b=r(2,'Already owned','Head',true,{record:'records/items/b.dbr'}),c=r(3,'Access unconfirmed','Weapon',false,{record:'records/items/c.dbr'}),d=r(4,'Review route','Weapon',true,null);
const rows=[a,b,c,d],filters={query:'',slot:'All',status:'All',accessible:false,tracked:false};
assert.deepEqual(f.farmReviewNow(rows),[a]);
assert.deepEqual(f.farmVisibleRows(rows,{...filters,query:'boss 2'},[]),[b]);
assert.deepEqual(f.farmVisibleRows(rows,{...filters,slot:'Weapon',accessible:true},[]),[a,d]);
assert.deepEqual(f.farmVisibleRows(rows,{...filters,tracked:true},[b.base.record]),[b]);
assert.deepEqual(f.farmVisibleRows(rows,{...filters,status:'Access unconfirmed'},[]),[c]);
const search=new Function(extract('craftingRecordKey','craftingStock')+extract('farmSearchResults','farmDatabaseSearchPanel')+'return farmSearchResults')();
const x={key:'records/items/a.dbr',layer:'base'},y={key:'records/items/b.dbr',layer:'gdx3'};
assert.deepEqual(search({available:true,matches:[x,x,y,{...x,layer:'crucible1'},{key:'records/../bad.dbr',layer:'base'}]}),[y]);
assert.deepEqual(search({available:false,matches:[x]}),[]);
assert.match(js,/farmStartPanel\(allRows\)/);
assert.match(js,/farmDatabaseSearchPanel\(\)\+campaignEvidence/);
assert.match(js,/farm-technical/);
assert.match(js,/farmTrackedOnly/);
}

{
const f=new Function('farmRollTradeoffs','buildRelevant','buildFocus','buildDamage','buildSkill',extract('farmOwnedReview','farmOwnedOptions')+'return farmOwnedReview')((a,b)=>b.trade,r=>r.scope==='pet','Pet & summon','Aether','Raise Skeletons');
const trade={gains:[{scope:'pet',label:'Pet damage',delta:10},{scope:'player',label:'Health',delta:10}],losses:[{}],unmatched:[{}],mechanics:[{matched:false}],triggers:[{}]};
const x=f({readable:true},{readable:true,trade},['Physique']);
assert.equal(x.gains.length,1);assert.equal(x.warnings.length,5);assert.equal(x.verified,false);
assert.equal(f({readable:false},{readable:true,trade},[]),null);
assert.equal(f({readable:true},{readable:true,trade:{...trade,gains:[]}},[]),null);
const g=new Function(extract('craftingRecordKey','craftingStock')+extract('recipeLearning','recipeGraphMarkup')+extract('farmExactRecipes','farmCraftControl')+'return farmExactRecipes')();
const key=x=>'records/items/'+x+'.dbr',item=key('target'),a=key('a'),b=key('b'),c=key('c'),d=key('d');
const recipe=(record,output,kind='ItemArtifact')=>({record,name:record,output:[{record:output,resolved:true,kind}],forcedOutput:[],outputQuantity:1});
const e={available:true,recipes:{[a]:recipe(a,item),[b]:recipe(b,item),[c]:recipe(c,item,'LootTable'),[d]:{...recipe(d,item),forcedOutput:[{}]}},known:{softcore:[b]}};
assert.deepEqual(g(item,e,'softcore').map(x=>x.key),[b,a]);assert.equal(g(item,e,'hardcore')[0].learning,'Unknown');assert.equal(g(item,{...e,available:false},'softcore').length,0);
const rows=new Function(extract('farmVisibleRows','farmResetView')+'return farmVisibleRows')();
assert.equal(rows([{x:{area:'A',slot:'Head'},status:'Review route'},{x:{area:'B',slot:'Head'},status:'Review route'}],{status:'All',slot:'All',area:'B'},[]).length,1);
assert.match(js,/farmOwnedPanel\(\)\+card/);assert.match(js,/farmCraftControl\(r.base.record\)/);assert.match(js,/farmCraftControl\(r.record\)/);assert.match(js,/farmAreaFilter/);
}

{
const f=new Function(extract('craftingRecordKey','craftingStock')+extract('farmMaterialSnapshot','farmMaterialKey')+'return farmMaterialSnapshot')();
const key='records/items/test.dbr',recipe='records/items/recipe.dbr';
const v={schema:1,recipe,pool:'softcore',batches:1,stockUsed:true,expanded:false,created:1,items:[{record:key,quantity:5}]};
assert.deepEqual(f(null),{ok:true,value:null});assert.deepEqual(f(JSON.stringify(v)),{ok:true,value:v});
assert.equal(f(JSON.stringify({...v,items:[...v.items,...v.items]})).ok,false);
assert.equal(f(JSON.stringify({...v,items:[{record:key,quantity:0}]})).ok,false);
assert.equal(f(JSON.stringify({...v,recipe:'records/../bad.dbr'})).ok,false);
assert.equal(f(JSON.stringify({...v,pool:'unknown'})).ok,false);
assert.equal(f('corrupt').ok,false);
const rows=new Function(extract('farmPlanRows','farmPlanPanel')+'return farmPlanRows')();
const a={base:{record:key}},b={base:null},c={base:{record:recipe}};
assert.deepEqual(rows([a,b,c],[key],true),[a]);assert.deepEqual(rows([a,b,c],[],false),[a,b,c]);
const view=new Function(extract('farmViewName','farmSelectView')+'return farmViewName')();
assert.equal(view('Materials'),'Materials');assert.equal(view('invalid'),'Equipment');
assert.match(js,/farmWorkspaceView='Equipment';farmResetView\(\);render/);
assert.match(js,/Save missing materials to Smart Farming/);
assert.match(js,/farmMaterialPanel\(true\)/);
assert.match(js,/farmWorkspaceView==='Blueprints'\)return heading\+recipePanel/);
}

{
const f=new Function(extract('craftingRecordKey','craftingStock')+extract('farmGraphRows','farmGraphControl').split('const farmGraphRequests')[0]+'return {farmGraphGroups,farmSourceSummary}')();
const key='records/items/test.dbr',a='records/items/loot/a.dbr',b='records/items/loot/b.dbr',enemy='records/creatures/enemies/boss&quest/test.dbr';
const edge=(source,target,role)=>({source,target,role,layer:'base',name:source,field:'lootName1',ordinal:0});
const p=edge(a,key,'loot-entry'),q=edge(b,key,'loot-entry'),u=edge(enemy,a,'enemy-loot-reference'),v=edge(enemy,b,'enemy-loot-reference');
const data={available:true,record:key,chains:[[p],[q],[p,u],[q,v],[p,u]],limited:true};
const summary=f.farmSourceSummary(data,key);
assert.equal(summary.enemy,1);assert.equal(summary.loot,2);assert.equal(summary.limited,true);
assert.equal(f.farmSourceSummary(data,a).state,'Unavailable');
assert.equal(f.farmSourceSummary({...data,missingOrAmbiguous:true},key).state,'Missing or ambiguous');
const order=new Function(extract('farmEvidenceOrder','farmScanShortlist').replace(/async\s*$/,'')+'return farmEvidenceOrder')();
const x={order:0,summary:{enemy:0,vendor:1,recipe:0,loot:0}},y={order:1,summary:{enemy:1,vendor:0,recipe:0,loot:0}};
assert.deepEqual(order([x,y]),[y,x]);assert.match(js,/farmGraphPending.has\(key\)/);assert.match(js,/farmScanShortlist\(\)/);
}

{
const api=new Function(extract('farmSameView','farmCaptureUi')+extract('farmStateChanged','farmViewName')+'return {farmSameView,farmSameEvidence,farmStateChanged}')();
const a={identity:'saveA',view:'Equipment',scope:'sync1',mobile:false};
assert.equal(api.farmSameView(a,{...a,scope:'sync2'}),true);assert.equal(api.farmSameEvidence(a,{...a,scope:'sync2'}),false);
assert.equal(api.farmSameView(a,{...a,identity:'saveB'}),false);assert.equal(api.farmSameView(a,{...a,view:'Materials'}),false);assert.equal(api.farmSameView(a,{...a,mobile:true}),false);
const b={updated:1,config:{save:'A'},data:{character:{name:'Test'}},mobileReadOnly:false,status:'ready'};
assert.equal(api.farmStateChanged(b,{...b,status:'reading',error:'x'}),false);
assert.equal(api.farmStateChanged(b,{...b,updated:2}),true);assert.equal(api.farmStateChanged(b,{...b,config:{save:'B'}}),true);assert.equal(api.farmStateChanged(b,{...b,mobileReadOnly:true}),true);
assert.equal(api.farmStateChanged(null,b),true);
assert.match(js,/farmRestoreUi\(farmUiState\)/);assert.match(js,/tab==='Smart Farming'&&!farmDataChanged/);assert.match(js,/Character synchronised. Search again/);assert.match(js,/farmSameEvidence\(context,farmRenderContext\(\)\)/);
}

{
const api=new Function(extract('itemRecordKey','equipLevel')+extract('equipLevel','acquisitionIndex')+extract('farmObjectiveRows','farmCurrentObjectives')+extract('farmSessionParse','farmSessionKey')+'return {farmObjectiveRows,farmSessionParse}')();
const key=n=>'records/items/'+n+'.dbr',old={record:key('old'),name:'Old',level:20},higher={record:key('higher'),name:'Higher',level:40},future={record:key('future'),name:'Future',level:60},items={[old.record]:old,[higher.record]:higher,[future.record]:future};
const family={n:0,x:{area:'A'},variants:[old,higher,future],base:higher,open:true,status:'Review route',conflicts:0,tierUnresolved:false};
let rows=api.farmObjectiveRows([old.record,old.record,higher.record,future.record,key('missing'),'bad'],[family],items,new Set([higher.record]),45);
assert.equal(rows.length,4);assert.equal(rows[0].status,'Higher eligible tier to review');assert.equal(rows[0].higher.record,higher.record);assert.equal(rows[1].status,'Exact record reported owned');assert.equal(rows[2].status,'Future level');assert.equal(rows[3].status,'Level evidence unresolved');
assert.equal(api.farmObjectiveRows([old.record],[{...family,tierUnresolved:true}],items,new Set(),45)[0].higher,null);
assert.equal(api.farmObjectiveRows([old.record],[family,family],items,new Set(),45)[0].higher,null);
assert.equal(api.farmObjectiveRows([old.record],[family],items,new Set(),25)[0].higher,null);
assert.equal(api.farmObjectiveRows([old.record],[family],items,new Set([old.record]),45)[0].present,true);
const v={schema:1,started:100,level:45,keys:[old.record,higher.record],reviewed:[old.record]};
assert.deepEqual(api.farmSessionParse(null),{ok:true,value:null});assert.deepEqual(api.farmSessionParse(JSON.stringify(v)),{ok:true,value:v});
assert.equal(api.farmSessionParse(JSON.stringify({...v,reviewed:[future.record]})).ok,false);
assert.equal(api.farmSessionParse(JSON.stringify({...v,keys:[old.record,old.record]})).ok,false);
assert.equal(api.farmSessionParse(JSON.stringify({...v,keys:['bad']})).ok,false);
assert.equal(api.farmSessionParse('bad').ok,false);
assert.match(js,/farmObjectivesPanel\(d,rows\)/);assert.match(js,/Existing session objectives will remain unchanged/);
}

{
const api=new Function(extract('farmCampaignName','farmSetAreaMode')+'return {farmCampaignName,farmCampaignList,farmAreaEvidence}')();
const gates=values=>({available:true,values,count:values.length,unresolved:0});
const d={campaignEvidence:{schema:1,source:'gd-edit exact show paths',difficulties:{Normal:{gates:gates(["The Warden's Laboratory Riftgate","Burrwitch Outskirts","The Blood Grove","Old Arkovia","Darkvale Gate"])},Elite:{gates:gates(['Old Arkovia'])}}}};
assert.equal(api.farmAreaEvidence(d,'Hidden Laboratory','Veteran').open,true);
assert.equal(api.farmAreaEvidence(d,'Hidden Laboratory','Elite').open,false);
assert.equal(api.farmAreaEvidence(d,'Hidden Laboratory','Ultimate').label,'Save evidence unavailable');
assert.equal(api.farmAreaEvidence(d,'Darkvale Gate','Normal').open,true);
assert.equal(api.farmAreaEvidence(d,'Depraved Sanctuary','Normal').open,false);
assert.equal(api.farmAreaEvidence(d,'Bone Pit (Blood Grove)','Normal').label,'Nearby riftgate unlocked');
assert.equal(api.farmAreaEvidence(d,'Hanneffy Mine','Elite').open,false);
assert.equal(api.farmAreaEvidence(d,'Darkvale Village','Normal').open,false);
assert.equal(api.farmAreaEvidence(d,'Hidden Laboratory','Normal',false).open,false);
assert.equal(api.farmAreaEvidence(d,'Depraved Sanctuary','Normal',true).open,true);
assert.equal(api.farmAreaEvidence({character:{level:100}},'Hidden Laboratory','Normal').open,false);
assert.equal(api.farmCampaignList({campaignEvidence:{...d.campaignEvidence,source:'other'}},'Normal'),null);
assert.equal(api.farmCampaignList(d,'Elite').values.length,1);
assert.match(js,/farmSetAreaMode/);assert.match(js,/quest-specific gates|Quest-specific gates/);
}

{
const api=new Function(extract('farmCampaignName','farmSetAreaMode')+'return {farmCampaignName,farmCampaignList,farmAreaEvidence,farmQuestEvidence,farmQuestRouteNote}')();
const gates=(values,count=values.length,unresolved=0)=>({available:true,values,count,unresolved});
const d={campaignEvidence:{schema:1,source:'gd-edit exact show paths',difficulties:{Normal:{gates:gates(["Warden's Laboratory Rift"])},Elite:{gates:gates([])},Ultimate:{gates:gates([],2,2)}}},questEvidence:{schema:1,source:'gd-edit GDD decoder',difficulties:{Normal:{status:'Read',questCount:1,taskCount:1,tokenCount:1,tokens:['WARDEN_SLAIN'],curated:[{uid:-701378048,title:'The Warden',record:'mq_warden.qst',tasks:[{uid:-1982819840,title:'Kill the Warden',rawState:3,rawWasInProgress:1,rawPointRewardComplete:1}]}]},Elite:{status:'Quest file absent'}}}};
assert.equal(api.farmCampaignName(16),null);assert.equal(api.farmCampaignName(undefined),null);
assert.equal(api.farmAreaEvidence(d,'Hidden Laboratory',undefined).open,false);
assert.equal(api.farmAreaEvidence(d,'Hidden Laboratory','Unknown',true).open,false);
assert.equal(api.farmAreaEvidence(d,'Hidden Laboratory','Elite').label,'Saved riftgate list is empty');
assert.equal(api.farmAreaEvidence(d,'Hidden Laboratory','Ultimate').label,'No matching named riftgate; unresolved identities remain');
assert.equal(api.farmAreaEvidence(d,'Hidden Laboratory','Ultimate').unresolved,2);
assert.equal(api.farmQuestEvidence(d,'Veteran').tokenCount,1);
assert.equal(api.farmQuestEvidence(d,'Elite').status,'Quest file absent');
assert.equal(api.farmQuestEvidence(d,'Ultimate'),null);
assert.equal(api.farmQuestEvidence(d,'Unknown'),null);
assert.match(api.farmQuestRouteNote(d,'Hidden Laboratory','Veteran'),/historical Warden progression only/);
assert.equal(api.farmAreaEvidence({...d,campaignEvidence:null},'Hidden Laboratory','Normal').open,false);
assert.equal(api.farmAreaEvidence(d,'Bone Pit (Blood Grove)','Veteran').open,false);
assert.match(js,/campaign preview/);assert.match(js,/No blanket completion interpretation/);
}

{
const fn=new Function('equipLevel','itemRecordKey','cleanRolledText','actualRequirement',extract('farmOwnedFuture','farmActionRank')+'return farmOwnedFuture')(x=>Number.isSafeInteger(x)&&x>=0?x:null,x=>typeof x==='string'?x:'',x=>x||'',i=>i.requirement);
const base={record:'records/items/low.dbr',level:32};
const o={exact:true,key:'records/items/high.dbr',level:52,equipped:false,i:{name:'Higher',rolledTooltip:'Required Player Level: 52',location:'Inventory bag 1',requirement:52}};
assert.equal(fn(base,[o],48).level,52);
assert.equal(fn(base,[{...o,exact:false}],48),null);
assert.equal(fn(base,[{...o,equipped:true}],48),null);
assert.equal(fn(base,[{...o,i:{...o.i,rolledTooltip:''}}],48),null);
assert.equal(fn(base,[{...o,i:{...o.i,rolledTooltip:'Required Player Level: 40'}}],48),null);
assert.equal(fn(base,[{...o,i:{...o.i,location:'Unknown'}}],48),null);
assert.equal(fn(base,[o],52),null);
assert.equal(fn(base,[{...o,i:{...o.i,rolledTooltip:'Calculated without level'}}],48),null);
assert.equal(fn(base,[{...o,i:{...o.i,rolledTooltip:'Required Player Level: 52\nRequired Player Level: 60'}}],48),null);
const status=new Function(extract('farmTargetStatus','farmRows')+'return farmTargetStatus')();
assert.equal(status({base,ownedFuture:o,open:false}),'Owned future tier');
assert.equal(status({base,ownedFuture:o,exactTier:true}),'Already owned');
assert.equal(status({base,ownedFuture:o,routeNote:'conflict'}),'Check route');
assert.equal(status({base,ownedFuture:o,open:true,unresolved:true}),'Check item tier');
const start=js.indexOf('const farmAuditedSources='),end=js.indexOf('function farmSourceAuditMarkup(',start);
const source=new Function(js.slice(start,end)+'return farmAuditedSource')();
assert.equal(source(5,'records/items/gearaccessories/rings/b005a_ring.dbr').enemy,'records/creatures/enemies/boss&quest/cultist_chthonianmonstrosity.dbr');
assert.equal(source(0,'records/items/gearweapons/blunt1h/b001b_bluntb.dbr').itemField,'lootName2');
assert.equal(source(6,'records/items/gearaccessories/necklaces/b002a_necklace.dbr').enemy,'records/creatures/enemies/faction/necro_boss01.dbr');
assert.equal(source(5,'records/items/gearaccessories/rings/b005z_ring.dbr'),null);
assert.match(js,/Compare both equipped ring slots separately/);
assert.match(js,/Archon Barthollem has a different direct weapon table/);
assert.match(js,/Owned for later/);
}

{
const fn=new Function('itemRecordKey','rawRecords',extract('exactArtworkPath','gameArtworkUrl')+'return {exactArtworkPath,exactArtworkCandidates}')(x=>typeof x==='string'?x.toLowerCase():null,x=>x||[]);
assert.equal(fn.exactArtworkPath('GearWeapons\\swords\\test.TEX'),'items/gearweapons/swords/test.tex');
assert.equal(fn.exactArtworkPath('items/gear/test.tex'),'items/gear/test.tex');
assert.equal(fn.exactArtworkPath('items/../test.tex'),'');
assert.equal(fn.exactArtworkPath('C:/test.tex'),'');
const i={fields:{basename:'records/items/a.dbr'},indexedBitmap:'items/test.tex'};
const o={fields:{basename:'records/items/a.dbr'},tooltip:[{path:'records/items/a.dbr',fields:{bitmap:'test.tex'}}]};
assert.deepEqual(fn.exactArtworkCandidates(i,[o]),['items/test.tex']);
assert.deepEqual(fn.exactArtworkCandidates({...i,indexedBitmap:null},[o]),['items/test.tex']);
assert.deepEqual(fn.exactArtworkCandidates({...i,indexedBitmap:null},[{...o,fields:{basename:'records/items/b.dbr'}}]),[]);
assert.deepEqual(fn.exactArtworkCandidates(i,[{...o,tooltip:[{path:'records/items/a.dbr',fields:{bitmap:'other.tex'}}]}]),['items/test.tex','items/other.tex']);
const message=new Function(extract('farmSearchMessage','farmSearchMarkup')+'return farmSearchMessage')();
assert.match(message({status:'timeout'},[]),/time budget/);
assert.match(message({status:'missing'},[]),/not installed/);
assert.match(message({status:'schema'},[]),/schema/);
assert.equal(message({available:true},[]),'0 record matches');
assert.match(js,/data-record="\x27\+esc\(record/);
assert.match(js,/onkeydown="farmPreviewKey/);
assert.match(js,/farmInspect\('\+n\+',this.dataset.record\)/);
assert.match(js,/if\(data\?\.available\)farmSearchMemo/);
assert.match(js,/i\.exactIndexedArtwork\?\[\]:itemArtKeys/);
}

{
const p=new Function(extract('portablePlans','portableCurrentPlans')+'return portablePlans')();
for(const v of [undefined,null,16,'Unknown','bad']) {
 const x=p({farm:{difficulty:v,Normal:{Town:false,Other:true,Bad:'false'},Elite:{Town:true},Ultimate:{Town:false}}},[],[],['Town','Other','Bad']);
 assert.equal(Object.hasOwn(x.farm,'difficulty'),false);
 assert.deepEqual(x.farm.Normal,{Town:false,Other:true});
 assert.deepEqual(x.farm.Elite,{Town:true});assert.deepEqual(x.farm.Ultimate,{Town:false});
}
for(const difficulty of ['Normal','Veteran','Elite','Ultimate']){
 const x=p({farm:{difficulty,Normal:{Town:false}}},[],[],['Town']);
 assert.equal(x.farm.difficulty,difficulty);assert.equal(x.farm.Normal.Town,false);
 assert.deepEqual(p(JSON.parse(JSON.stringify(x)),[],[],['Town']),x);
}
assert.match(js,/farm:readFarmAccessState\(\)\.value/);
assert.doesNotMatch(extract('portableCurrentPlans','profileExport'),/farm:farmAccess\(\)/);
}

{
const start=js.indexOf("const masteryDiscoverySHA="),end=js.indexOf("let masteryEvidence=null",start);
const api=new Function(js.slice(start,end)+"return {masteryDiscoveryRow,masteryDiscoveryParse,masteryReportMatches,masteryExpected,masteryDiscoveryCommit}")();
const rec=(id,display='Skill',cls='Skill_Modifier',layer='base')=>({id,display,class:cls,layer,rawRecordHash:'a'.repeat(64)});
const make=(i,n)=>{const prefix='records/skills/playerclass'+String(i+1).padStart(2,'0')+'/',id=prefix+'skill'+n+'.dbr',root=rec(id,'Skill '+n);
return {skillId:id,listSlot:n+1,root,skillLevelSlotRaw:'0',classPanelButtons:i===9&&n>=35?[]:[{...rec('records/ui/skills/class'+i+'/skill'+n+'.dbr'),x:246,y:319}],linkedFieldEvidence:[{...root,candidateLinks:{},normalCapRaw:12,ultimateCapRaw:22,milestoneTierRaw:3,masteryLevelRequiredRaw:0}],capEvidenceCandidateId:id,requiredMasteryPoints:1,prerequisiteSkillIds:[],firstRankLegalVerified:true}};
const data={schema:1,candidate:api.masteryDiscoveryCommit,masteryCount:10,masteries:api.masteryExpected.map(([mastery,count],i)=>{const rows=Array.from({length:count},(_,n)=>make(i,n));return {mastery,rows,masteryTraining:rows[0].root,tree:rec('records/skills/playerclass'+String(i+1).padStart(2,'0')+'/tree.dbr')}})};
// Real audit includes five repeated root identities across eight extra slots.
for(const [i,groups] of [[1,[[12,17,28]]],[3,[[22,24,26]]],[6,[[13,28]]],[9,[[13,17,20],[15,24]]]]){
 for(const group of groups){
  const rows=data.masteries[i].rows,root=rows[group[0]];
  for(const j of group.slice(1))rows[j]={...root,listSlot:j+1};
 }
}
const g=api.masteryDiscoveryParse(data);
assert.equal(g.length,10);assert.equal(g.reduce((n,x)=>n+x.treeRows,0),333);assert.equal(g.reduce((n,x)=>n+x.rows.length,0),325);assert.equal(g.reduce((n,x)=>n+x.panelRows,0),329);assert.equal(g.reduce((n,x)=>n+x.uniqueButtons,0),321);
assert.deepEqual(g[1].rows.find(x=>x.slot===13).slots,[13,18,29]);
const conflicting=JSON.parse(JSON.stringify(data));conflicting.masteries[1].rows[17].linkedFieldEvidence[0].normalCapRaw=99;
let rejected=false;try{api.masteryDiscoveryParse(conflicting)}catch(e){rejected=/Conflicting repeated/.test(e.message)}assert.equal(rejected,true);
assert.equal(g[7].rows.length,32);assert.equal(g[2].rows.length,31);
const row=g[7].rows[1];assert.equal(row.requiredMasteryPoints,null);assert.equal(row.prerequisiteSkillIds,null);assert.equal(row.firstRankLegalVerified,false);
assert.equal(row.cap.normalCapRaw,12);assert.equal(row.cap.ultimateCapRaw,22);
const raw=make(7,1);assert.equal(api.masteryDiscoveryRow({...raw,skillId:'records/skills/wrong.dbr'}),null);
assert.equal(api.masteryDiscoveryRow({...raw,capEvidenceCandidateId:'records/skills/absent.dbr'}),null);
assert.equal(api.masteryDiscoveryRow({...raw,linkedFieldEvidence:[...raw.linkedFieldEvidence,...raw.linkedFieldEvidence]}),null);
const wrapper={...raw,linkedFieldEvidence:[{...raw.linkedFieldEvidence[0],normalCapRaw:null,candidateLinks:{buffSkillName:'records/skills/playerclass08/buff.dbr'}},{...rec('records/skills/playerclass08/buff.dbr','Linked skill'),normalCapRaw:16,ultimateCapRaw:26,candidateLinks:{}}],capEvidenceCandidateId:'records/skills/playerclass08/buff.dbr'};
const w=api.masteryDiscoveryRow(wrapper);assert.equal(w.name,'Linked skill');assert.equal(w.cap.normalCapRaw,16);assert.equal(w.links[0].references[0].field,'buffSkillName');assert.equal(w.firstRankLegalVerified,false);
const reports=[{mastery:'Necromancer',name:'Skill 1',rank:5,saved:3,gear:2},{mastery:'Occultist',name:'Skill 1',rank:9}];
assert.equal(api.masteryReportMatches(g[7],reports).get(row.id).saved,3);
assert.equal(api.masteryReportMatches(g[7],[...reports,reports[0]]).get(row.id),null);
assert.equal(api.masteryReportMatches(g[7],[]).get(row.id),null);
assert.match(js,/Mastery intelligence evidence/);assert.match(js,/crypto\.subtle\.digest/);assert.match(js,/First rank blocked/);
}

{
const api=new Function('masteryDiscoverySHA',extract('masteryCurveValidate','masteryCurveMarkup')+'return {masteryCurveValidate,masteryCurveDelta,masteryCurveBreakpoints,masteryCurveAxis}')('audit');
const id='records/skills/playerclass08/summon_skeleton2.dbr',row={id,links:[{id,layer:'gdx1',hash:'a'.repeat(64),normalCapRaw:12,ultimateCapRaw:22}]};
const raw={id,layer:'gdx1',hash:'a'.repeat(64),status:'Read',fields:[{field:'petLimit',shape:'array',values:[1,1,2]},{field:'skillCooldownTime',shape:'array',values:[-2,-3,-3.7]},{field:'skillManaCost',shape:'scalar',values:[0]}],duplicateFields:[],truncated:false};
const payload={available:true,schema:1,audit:'audit',record:id,records:[raw],verifiedRankAxis:false,verifiedPrerequisites:false};
assert.equal(api.masteryCurveValidate(payload,row)[0].fields.length,3);
assert.equal(api.masteryCurveValidate({...payload,record:'wrong'},row),null);
assert.equal(api.masteryCurveValidate({...payload,verifiedRankAxis:true},row),null);
assert.equal(api.masteryCurveValidate({...payload,records:[{...raw,hash:'b'.repeat(64)}]},row),null);
assert.equal(api.masteryCurveValidate({...payload,records:[{...raw,fields:[raw.fields[0],raw.fields[0]]}]},row),null);
assert.equal(api.masteryCurveValidate({...payload,records:[{...raw,fields:[{field:'petLimit',shape:'array',values:[1,NaN]}]}]},row),null);
assert.equal(api.masteryCurveValidate({...payload,records:[{...raw,duplicateFields:['petLimit']}]},row),null);
assert.equal(api.masteryCurveValidate({...payload,records:[{id,status:'Record missing'}]},row)[0].status,'Record missing');
assert.deepEqual(api.masteryCurveDelta([1,1,2],2),{before:1,after:2,delta:1});
assert.deepEqual(api.masteryCurveDelta([-2,-3,-3.7],2),{before:-3,after:-3.7,delta:-0.7});
assert.equal(api.masteryCurveDelta([1,2],2),null);
assert.equal(api.masteryCurveDelta([1,2],0),null);
assert.deepEqual(api.masteryCurveBreakpoints([1,1,2,2,3]),[3,5]);
assert.deepEqual(api.masteryCurveBreakpoints([0,0,0]),[]);
assert.match(api.masteryCurveAxis(raw.fields[2],row.links[0]),/Scalar/);
assert.match(api.masteryCurveAxis({shape:'array',values:Array(22).fill(1)},{ultimateCap:22}),/candidate rank axis only/);
assert.match(api.masteryCurveAxis(raw.fields[0],{ultimateCap:22}),/unresolved/);
assert.match(js,/masteryCurvePanel\(x\)/);assert.match(js,/mastery-skill-curves\?record=/);
}
