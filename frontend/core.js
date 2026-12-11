
let S=null,tab='Overview',query='',locationFilter='All',slotFilter='All',chosen=-1,first=true,gearOnly=false,gridMode=true;
const gearSlots=['Head','Chest','Legs','Feet','Hands','Shoulders','Ring','Amulet','Belt','Medal','Relic','Off-hand','Weapon'];
const tabs=['Overview','Equipment','Inventory & stash','Catalogue','Compare','Skills & devotions','Build advice','Smart Farming','Boss Encounter','Guide','Settings'];
const el=id=>document.getElementById(id), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const card=s=>'<div class="card">'+s+'</div>', grid=s=>'<div class="grid">'+s+'</div>', pre=s=>'<pre>'+esc(s)+'</pre>';
function section(k){return S.data.sections?.[k]||''}
function slot(i){let p=(i.fields?.basename||'').toLowerCase();let m=[['gearhead/','Head'],['geartorso/','Chest'],['gearlegs/','Legs'],['gearfeet/','Feet'],['gearhands/','Hands'],['gearshoulders/','Shoulders'],['/rings/','Ring'],['/necklaces/','Amulet'],['/waist/','Belt'],['/medals/','Medal'],['gearrelic/','Relic'],['gearweapons/focus/','Off-hand'],['gearweapons/shields/','Off-hand'],['gearweapons/','Weapon'],['/materia/','Component'],['/enchants/','Augment'],['/blueprints/','Blueprint'],['/questitems/','Quest item']];return m.find(x=>p.includes(x[0]))?.[1]||'Other'}
function opts(a,v){return a.map(x=>'<option'+(x===v?' selected':'')+'>'+esc(x)+'</option>').join('')}
function tooltip(i){return section(i.slot+': '+i.name)||(i.stats||[]).map(s=>s.label+': '+s.value).join('\n')}
function petLines(t){let out=[],pet=false;for(let l of t.split('\n')){if(/Bonus to All Pets/i.test(l)){pet=true;out.push(l.trim());continue}if(pet&&/^\s{6,}\S/.test(l)){out.push(l.trim());continue}if(l.trim())pet=false;if(/\+\d+ to (Raise Skeletons|Undead Legion|Summon Familiar|Summon Hellhound|Summon Blight Fiend|all skills in Necromancer|all skills in Occultist)/i.test(l))out.push(l.trim())}return [...new Set(out)].join('\n')}

function rawRecords(t){
 let records=[],r=null;
 for(const line of String(t||'').split(/\r?\n/)){
  if(/^\s*records\/.*\.dbr\s*$/i.test(line)){r={path:line.trim(),fields:{}};records.push(r);continue}
  let m=line.match(/^\s*([A-Za-z][A-Za-z0-9_]*)\s*:\s*(.*?)\s*$/);
  if(r&&m)r.fields[m[1]]=m[2];
 }
 return records;
}
const friendly={characterDefensiveAbility:'Defensive ability',characterOffensiveAbility:'Offensive ability',characterLife:'Health',characterLifeModifier:'Health (%)',characterStrength:'Physique',characterDexterity:'Cunning',characterIntelligence:'Spirit',defensiveProtection:'Armour',defensiveFire:'Fire resistance (%)',defensiveCold:'Cold resistance (%)',defensiveLightning:'Lightning resistance (%)',defensivePoison:'Poison & acid resistance (%)',defensivePierce:'Pierce resistance (%)',defensiveLife:'Vitality resistance (%)',defensiveAether:'Aether resistance (%)',defensiveChaos:'Chaos resistance (%)',defensiveBleeding:'Bleeding resistance (%)',offensiveLifeModifier:'Vitality damage (%)',offensiveAetherModifier:'Aether damage (%)',offensivePhysicalModifier:'Physical damage (%)',characterAttackSpeedModifier:'Attack speed (%)',characterSpellCastSpeedModifier:'Casting speed (%)',offensiveBaseLifeMin:'Base vitality damage (min)',offensiveBaseLifeMax:'Base vitality damage (max)'};
function skillName(p){let n=String(p||'').replace(/\\/g,'/').split('/').pop().replace(/\.dbr$/i,'');const aliases={summon_hellhound1:'Summon Hellhound',summon_raven1:'Summon Familiar',item_summonharbinger:'Summon Harbinger',summon_skeleton1:'Raise Skeletons',summonskeleton1:'Raise Skeletons'};return aliases[n.toLowerCase()]||n.replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase())}

function candidateInfo(i){
 const rec=rawRecords(i.tooltip),base=rec.find(r=>r.path.toLowerCase()===String(i.fields?.basename||'').toLowerCase()),b=base?.fields||{}, req=Number(b.levelRequirement), skills=[],effects=[],stats=[];
 for(const r of rec){for(const [k,v] of Object.entries(r.fields)){let m=k.match(/^augmentSkillName(\d+)$/);if(m&&v&&Number(r.fields['augmentSkillLevel'+m[1]]))skills.push('+'+Number(r.fields['augmentSkillLevel'+m[1]])+' '+skillName(v));if(/^itemSkillName\d*$/.test(k)&&v)effects.push(skillName(v));}}
 for(const [k,v] of Object.entries(b)){if(friendly[k]&&Number.isFinite(Number(v))&&Number(v)!==0)stats.push({key:k,label:friendly[k],value:Number(v)})}
 return {req:Number.isFinite(req)&&b.levelRequirement!==undefined?req:null,rarity:b.itemClassification||'Unknown rarity',skills:[...new Set(skills)],effects:[...new Set(effects)],stats,records:rec,base};
}
function statTable(rows){return rows.length?'<table class="stat-table">'+rows.map(r=>'<tr><td>'+esc(r.label)+'</td><td>'+esc(r.value)+'</td></tr>').join('')+'</table>':'<p class="muted">Not available in this export.</p>'}
function bullets(a){return a.length?'<ul class="clean-list">'+a.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':'<p class="muted">Not resolved in this export.</p>'}

let lootFocus='All', compareTarget=0;

function cleanRolledText(t){
 const lines=String(t||'').split(/\r?\n/);
 // gd-edit can emit item metadata followed by a second, human-readable tooltip.
 const technical=l=>/^\s*(?:records[\\/]|(?:[A-Za-z][A-Za-z0-9_-]*|X|Y)\s*:\s*(?!$))/i.test(l)&&! /^\s*(?:Speed|Required Player Level|Required Physique|Required Spirit|Required Cunning|Item Level)\s*:/i.test(l);
 const lastMeta=lines.reduce((n,l,i)=>technical(l)?i:n,-1);
 let start=0;
 if(lastMeta>=0){
   start=lines.findIndex((l,i)=>i>lastMeta&&/^\s*(?:Soulbound|(?:Rare|Epic|Legendary|Common|Magical|Unique|Quest)\s|Required Player Level:)/i.test(l));
   if(start<0)return '';
 }
 const clean=[];
 for(let i=start;i<lines.length;i++){
   const l=lines[i];
   if(/^\s*(?:Character:|weapon-sets\/|inventory-sacks\/|transfer-stashes\/|stash-sacks\/|r\) reload|w\) write|>)\s*/i.test(l))break;
   if(technical(l))break;
   clean.push(l.replace(/\^[a-zA-Z]/g,''));
   if(/^\s*Item Level:\s*\d+/i.test(l))break;
 }
 return clean.join('\n').trimEnd();
}

// Preserve indentation so a conditional skill's pet block cannot become an item bonus.
function* tooltipRows(text){
 const parents=[];
 for(const raw of cleanRolledText(text).split(/\r?\n/)){
 const line=raw.trim(),indent=raw.search(/\S/);
 if(!line)continue;
 while(parents.length && parents[parents.length-1].indent>=indent)parents.pop();
 yield {line,indent,parent:parents.at(-1)?.line,context:parents.map(p=>p.line).join(' / '),depth:parents.length};
 if(!/^(?:Soulbound|(?:Rare|Epic|Legendary|Common|Magical|Unique|Quest) .+|Item bonuses)$/i.test(line) || parents.length)parents.push({line,indent});
 }
}
function directPetBonus(row){
 return row.depth===1 && /^Bonus to All Pets$/i.test(row.parent);
}
function normalizedBonusLines(t){
 const lines=[];
 for(const row of tooltipRows(t)){
  const {line}=row,scope=directPetBonus(row)?'pet':'player';
  if(row.depth && scope!=='pet')continue;
  const m=line.match(/^([+-]?\d+(?:\.\d+)?)(%?)\s+(.+?)(?:\s+\[[^\]]+\])?$/);
  if(!m)continue;
  const label=m[3].trim();
  // Only compare unambiguous simple additive bonuses; conversion, procs, skill modifiers and flat damage excluded.
  if(!/^(?:to (?:all skills in .+|[A-Z].+)|(?:Fire|Cold|Lightning|Pierce|Poison(?: & Acid)?|Acid|Aether|Chaos|Vitality|Bleeding|Elemental|Physical) Resistance|(?:to )?All Damage|(?:Fire|Cold|Lightning|Aether|Chaos|Vitality|Physical|Pierce|Acid|Poison|Bleeding|Elemental) Damage|Offensive Ability|Defensive Ability|Total Speed|Attack Speed|Casting Speed|Movement Speed|Health|Spirit|Physique|Cunning|Skill Cooldown Reduction)$/i.test(label))continue;
  if(!m[2]&&/Damage$/i.test(label))continue;
  lines.push({scope,label,unit:m[2],value:Number(m[1])});
 }
 return lines;
}
function comparisonMap(t){
 const map=new Map(), duplicates=new Set();
 for(const l of normalizedBonusLines(t)){
 const k=l.scope+'|'+l.label.toLowerCase()+'|'+l.unit;
 if(map.has(k)){duplicates.add(k);continue}
 map.set(k,l);
 }
 for(const k of duplicates)map.delete(k);
 return map;
}

function nativeBonusText(e){
 const lines=[];
 for(const g of e.groups||[]){
 const heading=String(g.heading||'').trim(),pet=/^Bonus to All Pets$/i.test(heading);
 if(!pet&&!/^(Item bonuses|Skill ranks|Player combat stats|Primary stats|Item statistics)$/i.test(heading))continue;
 const accepted=(g.lines||[]).map(cleanNative).filter(l=>/^[+-]?\d+(?:\.\d+)?%?\s+(?:to |.*(?:Resistance|Damage|Ability|Health|Speed|Spirit|Physique|Cunning))/i.test(l.trim())&&!/converted to/i.test(l));
 if(pet&&accepted.length){lines.push('    Bonus to All Pets');for(const l of accepted)lines.push('      '+l.trim())}
 else for(const l of accepted)if(!/^\s{2,}/.test(l))lines.push('    '+l.trim());
 }
 // Anchor indentation even when the first group is a pet group.
 return lines.length?'    Item bonuses\n'+lines.join('\n'):'';
}
function equippedEvidenceSource(i){
 const ws=S?.data?.weaponSets;
 if(['Weapon','Off-hand'].includes(i.slot)&&ws?.activeSet!=null&&Array.isArray(ws.items)){
 const candidates=ws.items.filter(x=>x&&x.set===ws.activeSet&&((i.slot==='Weapon'&&x.hand===0)||(i.slot==='Off-hand'&&x.hand===1)));
 if(candidates.length>1||candidates.length===1&&candidates[0].name!==i.name)return {text:null,source:'Ambiguous or conflicting active weapon records',partial:true};
 }
 const w=weaponMatch(i);if(w&&cleanRolledText(w.tooltip))return {text:w.tooltip,source:'Active weapon tooltip',partial:false};
 if(cleanRolledText(i.rolledTooltip))return {text:i.rolledTooltip,source:'Calculated tooltip',partial:false};
 if(S.data.equipment.filter(e=>e.name===i.name&&e.slot===i.slot).length!==1)return {text:null,source:'Ambiguous identical equipment',partial:true};
 const exact=section(i.slot+': '+i.name);
 if(exact&&comparisonMap(exact).size)return {text:exact,source:'Saved equipment section',partial:true};
 const native=nativeMatch(i);
 if(native){const t=nativeBonusText(native);if(comparisonMap(t).size)return {text:t,source:'Native report (selected groups)',partial:true}}
 return {text:null,source:'Not resolved',partial:true};
}
function equipmentCoverage(d){
 const sources=d.equipment.map(e=>({e,...equippedEvidenceSource(e)})),full=sources.filter(x=>x.text&&!x.partial).length,partial=sources.filter(x=>x.text&&x.partial).length;
 return card('<h2>Equipment data readiness</h2><div class="readiness"><div><b>'+full+'</b><small>Calculated</small></div><div><b>'+partial+'</b><small>Partial evidence</small></div><div><b>'+(sources.length-full-partial)+'</b><small>Missing</small></div></div><progress max="'+(sources.length||1)+'" value="'+(full+partial)+'"></progress><p class="muted">Partial evidence is useful for review, not automatic swaps.</p><button onclick="nativeSheet(true)" '+(nativeBusy||bulkRunning?'disabled':'')+'>Refresh equipment statistics</button><p class="muted">'+esc(nativeMessage)+'</p><details><summary>Equipment data sources</summary>'+sources.map(x=>'<div class="ledger-line"><span>'+esc(x.e.name)+'</span><small>'+esc(x.source)+'</small></div>').join('')+'</details>');
}
function buildSection(title,content,open=false){if(!content)return '';return '<details class="build-section" '+(open?'open':'')+'><summary>'+esc(title)+'</summary>'+content+'</details>'}

function comparisonText(i){return equippedEvidenceSource(i).text}
function matchedDifferences(candidate,e){
 const x=comparisonMap(candidate.rolledTooltip),y=comparisonMap(comparisonText(e));
 return [...x].filter(([k])=>y.has(k)).map(([k,a])=>({...a,b:y.get(k).value,delta:a.value-y.get(k).value})).sort((a,b)=>(a.scope===b.scope?0:a.scope==='pet'?-1:1)||a.label.localeCompare(b.label));
}
function comparisonLedger(candidate,e){
 const mechanics=mechanicComparison(candidate,e);
 if(!candidate.rolledTooltip||!comparisonText(e))return mechanics+card('<h3>Matched bonus ledger</h3><p class="muted">Both items need a calculated tooltip with preserved hierarchy for numerical comparison. Full item panels remain available below.</p>');
 const rows=matchedDifferences(candidate,e);
 return mechanics+card('<h3>Matched bonus ledger</h3><p class="muted">Only explicitly reported, unambiguous matching bonuses. Missing values are not zero. Not a character-stat or DPS prediction; component effects and unmatched bonuses require review.</p>'+(rows.length?'<div class="scroll"><table class="delta-table"><thead><tr><th>Bonus</th><th>Equipped</th><th>Alternative</th><th>Difference</th></tr></thead><tbody>'+rows.map(r=>'<tr><td><small>'+esc(r.scope==='pet'?'PET':'PLAYER / SKILL')+'</small><br>'+esc(r.label)+'</td><td>'+esc(r.b+r.unit)+'</td><td>'+esc(r.value+r.unit)+'</td><td class="'+(r.delta>0?'good':r.delta<0?'bad':'muted')+'">'+esc((r.delta>0?'+':'')+Number(r.delta.toFixed(2))+(r.unit?' pp':''))+'</td></tr>').join('')+'</tbody></table></div>':'<p class="muted">No comparable matching bonuses were resolved.</p>'));
}
function relevantLoot(i){
 const t=String(i.rolledTooltip||'');
 if(lootFocus==='Calculated')return !!t;
 if(lootFocus==='Pet & summon')return /Bonus to All Pets|\+\d+ to (?:Raise Skeletons|Summon|Undead Legion|all skills in Necromancer|all skills in Occultist)/i.test(t);
 if(lootFocus==='Resistances')return /\d+%.*Resistance/i.test(t);
 return true;
}
function lootHighlights(i){
 const l=normalizedBonusLines(i.rolledTooltip);
 const pick=l.filter(x=>x.scope==='pet'||/^to /i.test(x.label)&&!x.unit||/Resistance$/i.test(x.label)).slice(0,3);
 return pick.length?'<div class="loot-highlights">'+pick.map(x=>'<span class="'+(x.scope==='pet'?'good':'')+'">'+esc((x.value>0?'+':'')+x.value+x.unit+' '+x.label)+(x.scope==='pet'?' <small>Pet</small>':'')+'</span>').join('')+'</div>':'';
}


function swapEvidence(a,b){
 const gains=[],losses=[],same=[],unmatched=[];
 for(const [k,r] of a){
  if(!b.has(k)){unmatched.push({side:'Alternative',text:r.label+' · '+r.value+r.unit,scope:r.scope});continue}
  const old=b.get(k),delta=r.value-old.value,entry={...r,delta,old:old.value};
  (delta>0?gains:delta<0?losses:same).push(entry);
 }
 for(const [k,r] of b)if(!a.has(k))unmatched.push({side:'Equipped',text:r.label+' · '+r.value+r.unit,scope:r.scope});
 return {gains,losses,same,unmatched};
}
function reviewSwap(i,e,d){
 const at=cleanRolledText(i.rolledTooltip),bt=cleanRolledText(comparisonText(e));
 const a=comparisonMap(at),b=comparisonMap(bt),diff=swapEvidence(a,b);
 const am=abilityEvidence(at,buildSkill,buildDamage,buildFocus),bm=abilityEvidence(bt,buildSkill,buildDamage,buildFocus);
 const onlyA=am.filter(x=>!bm.some(y=>y.key===x.key)),onlyB=bm.filter(x=>!am.some(y=>y.key===x.key));
 const critical=m=>m.points>0&&['Summon capacity','Conversion','Recharge modifier'].includes(m.kind);
 const lost=onlyB.filter(critical),added=onlyA.filter(critical);
 const req=actualRequirement(i),level=Number(d.character.level),blocked=req!==null&&req>level;
 const relevantGains=diff.gains.filter(r=>buildRelevant(r,buildFocus,buildDamage,buildSkill));
 const relevantLosses=diff.losses.filter(r=>buildRelevant(r,buildFocus,buildDamage,buildSkill));
 const skillKey='player|to '+buildSkill.trim().toLowerCase()+'|';
 const targetOnlyB=b.has(skillKey)&&!a.has(skillKey);
 const targetOnlyA=a.has(skillKey)&&!b.has(skillKey);
 let title='Situational alternative — review effects',reason='Available evidence does not establish an overall upgrade.',tone='hint';
 if(!at||!bt||equippedEvidenceSource(e).partial){title='Insufficient calculated item data';reason='Complete calculated tooltips are required for a reliable verdict; partial evidence is shown below.'}
 else if(lost.length||targetOnlyB){title='Keep equipped for now';reason='Current item reports target-skill or conversion effects not matched on the alternative. Verify these before replacing it.';tone='good'}
 else if((added.length||targetOnlyA||relevantGains.length)&&!relevantLosses.length){title='Potential upgrade — verify trade-offs';reason='Alternative reports relevant improvements, but unmatched effects, requirements and set interactions remain unverified.';tone='good'}
 if(blocked){reason='Requires level '+req+' ('+(req-level)+' more levels). '+reason;title='Not equippable yet · '+title;tone='bad'}
 const row=r=>'<div class="swap-line"><small>'+esc(r.scope==='pet'?'PET':'PLAYER / SKILL')+'</small><span>'+esc(r.label)+'</span><b>'+esc((r.delta>0?'+':'')+Number(r.delta.toFixed(2))+(r.unit?' pp':''))+'</b></div>';
 const column=(title,list,cls)=>'<section class="swap-column '+cls+'"><h3>'+title+'</h3>'+(list.length?list.map(row).join(''):'<p class="muted">None resolved.</p>')+'</section>';
 const mechanics=(title,arr)=>'<section class="swap-column"><h3>'+title+'</h3>'+(arr.length?arr.map(x=>'<div class="mechanic-row"><small>'+esc(x.kind+' · '+x.name)+'</small>'+esc(x.line)+'</div>').join(''):'<p class="muted">None resolved.</p>')+'</section>';
 return card('<div class="swap-verdict"><small>BUILD ASSESSMENT · '+esc(buildFocus+' / '+buildDamage+' / '+buildSkill)+'</small><h2 class="'+tone+'">'+esc(title)+'</h2><p>'+esc(reason)+'</p><button onclick="switchTab(\'Build advice\')">Adjust build focus</button></div><div class="swap-grid">'+mechanics('Equipped mechanics not matched',onlyB)+mechanics('Alternative mechanics not matched',onlyA)+column('Matched stat gains',diff.gains,'good')+column('Matched stat losses',diff.losses,'bad')+'</div><details><summary>Unmatched bonuses ('+diff.unmatched.length+') — not assumed absent</summary>'+diff.unmatched.map(r=>'<div class="swap-line"><small>'+esc(r.side+' · '+r.scope)+'</small><span>'+esc(r.text)+'</span></div>').join('')+'</details><details><summary>Unchanged matched bonuses ('+diff.same.length+')</summary>'+diff.same.map(row).join('')+'</details><p class="muted">Conservative rule-based advice, not a DPS simulation. Unmatched effects may reflect incomplete extraction. Attribute requirements, two-handed compatibility, set bonuses and granted summon scaling are not verified.</p>');
}

function compareView(d){
 let i=S.inventory[chosen], eligible=S.inventory.map((x,n)=>({x,n})).filter(({x})=>gearSlots.includes(slot(x)));
 let h='<div class="compare-top"><div><small>GEAR LAB</small><h2>Compare equipment</h2><p class="muted">Inspect an owned item against your current gear.</p></div><button onclick="switchTab(\'Inventory & stash\')">Back to inventory</button></div>';
 h+=card('<label for="candidate">Owned equipment</label><select id="candidate" class="wide" onchange="chosen=Number(this.value);compareTarget=0;render()"><option value="-1">Select an item</option>'+eligible.map(({x,n})=>'<option value="'+n+'"'+(chosen===n?' selected':'')+'>'+esc(x.name+' · '+x.location)+'</option>').join('')+'</select>');
 if(!i)return h;
 let a=candidateInfo(i), level=Number(d.character.level), req=actualRequirement(i), blocked=req!==null&&req>level, matching=d.equipment.filter(e=>e.slot===slot(i));
 if(!matching.length)h+=card('<div class="compare-verdict"><span class="'+(blocked?'bad':'hint')+'">'+(blocked?'Not equippable yet':'Comparison incomplete')+'</span><h3>'+(blocked?'Requires level '+req+' — '+(req-level)+' more levels':'No reliable upgrade verdict yet')+'</h3><p class="muted">'+(i.rolledTooltip?'Calculated owned-item tooltip available. Compare the reported bonuses below.':'Owned item has partial database values only.')+' No numerical swap gains are assumed.</p></div>');
 if(matching.length){compareTarget=Math.min(compareTarget,matching.length-1);if(matching.length>1)h+=card('<label>Equipped slot to compare</label><select class="wide" onchange="compareTarget=Number(this.value);render()">'+matching.map((e,n)=>'<option value="'+n+'"'+(compareTarget===n?' selected':'')+'>'+esc(e.name)+'</option>').join('')+'</select>');h+=requirementPanel(i,d)+reviewSwap(i,matching[compareTarget],d)+comparisonLedger(i,matching[compareTarget])+linkedComparisonPanel(i,matching[compareTarget])+setComparisonPanel(i,matching[compareTarget]);}
 let owned='<div class="compare-item"><small>OWNED ALTERNATIVE</small>'+candidatePanel(i)+'</div>';
 let eq=matching.slice(compareTarget,compareTarget+1).map(e=>'<div class="compare-item"><small>CURRENTLY EQUIPPED</small>'+equippedPanel(e)+'</div>').join('');
 h+='<div class="compare-grid">'+(eq||'<div class="compare-item"><p>No matching equipped slot. Check weapon compatibility in game.</p></div>')+owned+'</div>';
 return h;
}


let artURLs=new Map(), artDB=null, artStatus='No local artwork imported';
const artKey=s=>String(s||'').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g,'');
function openArt(){return new Promise((resolve,reject)=>{let q=indexedDB.open('DawnDeskArtwork',1);q.onupgradeneeded=()=>q.result.createObjectStore('images');q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)})}
function artRequest(mode,fn){return new Promise((resolve,reject)=>{let tx=artDB.transaction('images',mode),req=fn(tx.objectStore('images'));tx.oncomplete=()=>resolve(req?.result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error)})}
async function loadArt(){try{artDB=await openArt();let keys=await artRequest('readonly',o=>o.getAllKeys());artStatus=keys.length+' local images cached';}catch(e){artStatus='Local image storage unavailable'}if(S&&tab!=='Settings')render()}
async function importArt(files){let msg=el('artStatus');if(!artDB){msg.textContent='Artwork storage unavailable';return}let n=0;for(let file of files){if(!/\.png$/i.test(file.name)||file.size>4*1024*1024)continue;let k=artKey(file.name.replace(/\.png$/i,''));if(!k)continue;try{await artRequest('readwrite',o=>o.put(file,k));if(artURLs.has(k)){URL.revokeObjectURL(artURLs.get(k));artURLs.delete(k)}n++;if(n%50===0)msg.textContent='Imported '+n+' images…'}catch(e){msg.textContent='Import stopped: '+n+' images saved. Browser storage may be full.';return}}artStatus='Imported '+n+' PNG files into local browser storage';msg.textContent=artStatus;artworkCoverage()}
async function clearArt(){if(!artDB)return;await artRequest('readwrite',o=>o.clear());for(let u of artURLs.values())URL.revokeObjectURL(u);artURLs.clear();nativeIcons.clear();artStatus='Local artwork cleared';el('artStatus').textContent=artStatus}
function itemArtKeys(i){
 let fields=i.tooltip?candidateInfo(i).base?.fields:null;
 let path=i.fields?.basename||i.basename||'';
 let bitmap=String(weaponMatch(i)?.bitmap||fields?.bitmap||'').replace(/\\/g,'/');
 return [...new Set([artKey(i.name),artKey(fields?.itemNameTag),artKey(bitmap.replace(/\.tex$/i,'')),artKey(bitmap.split('/').pop().replace(/\.tex$/i,'')),artKey(path.replace(/\.dbr$/i,''))].filter(Boolean))];
}

const verifiedArt=new Map();
function artwork(i){
 const native=i.exactIndexedArtwork?null:nativeImage(i), local=gameArtworkUrl(i);
 let keys=i.exactIndexedArtwork?[]:itemArtKeys(i);
 let type=i.slot||slot(i), glyph={Weapon:'⚔','Off-hand':'◈',Head:'♜',Chest:'⬡',Shoulders:'◒',Hands:'✦',Legs:'Ⅱ',Feet:'⌑',Ring:'○',Amulet:'◇',Belt:'═',Medal:'✧',Relic:'✹',Component:'◆',Blueprint:'▤',Augment:'✴'}[type]||'•';
 return '<span class="item-art" data-native="'+esc(native||'')+'" data-local="'+esc(local||'')+'" data-art="'+esc(keys.join(','))+'" aria-label="Item artwork or category placeholder"><span>'+glyph+'</span></span>';
}
function checkImage(u){
 if(verifiedArt.has(u))return verifiedArt.get(u);
 const p=new Promise(resolve=>{
 let img=new Image();img.onerror=()=>resolve(false);img.onload=()=>{
 try{const c=document.createElement('canvas');c.width=64;c.height=64;const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0,64,64);const d=ctx.getImageData(0,0,64,64).data;let visible=0,lo=255,hi=0;
 for(let j=0;j<d.length;j+=4){if(d[j+3]<32)continue;let v=Math.max(d[j],d[j+1],d[j+2]);lo=Math.min(lo,v);hi=Math.max(hi,v);if(v>25)visible++}
 resolve(visible>=8&&hi-lo>=12);}catch(e){resolve(false)}
 };img.src=u;
 });
 verifiedArt.set(u,p);p.then(ok=>{if(!ok&&verifiedArt.get(u)===p)verifiedArt.delete(u)});return p;
}
async function hydrateOne(e){
 const set=async(u,alt)=>{if(!u||!await checkImage(u)||!e.isConnected)return false;let img=document.createElement('img');img.alt=alt;img.src=u;e.replaceChildren(img);return true};
 if(await set(e.dataset.native,'Native game artwork'))return;
 if(await set(e.dataset.local,'Extracted game artwork'))return;
 if(!artDB)return;
 for(let k of e.dataset.art.split(',')){if(!k||!e.isConnected)continue;try{
 if(!artURLs.has(k)){let blob=await artRequest('readonly',o=>o.get(k));if(!blob)continue;artURLs.set(k,URL.createObjectURL(blob))}
 if(await set(artURLs.get(k),'Cached game artwork'))return;
 }catch(err){}}
}
let artHydrationGeneration=0;
async function hydrateArt(){
 const generation=++artHydrationGeneration,entries=[...document.querySelectorAll('.item-art[data-art]')];let cursor=0;
 const worker=async()=>{while(generation===artHydrationGeneration&&cursor<entries.length){const e=entries[cursor++];if(!e.isConnected)continue;try{await hydrateOne(e)}catch(err){}}};
 await Promise.all(Array.from({length:Math.min(8,entries.length)},worker));
}
function equippedModel(i){
 const t=section(i.slot+': '+i.name), groups={pet:[],skills:[],defense:[],core:[],offense:[],effects:[],requirements:[],other:[]};
 const seen=new Set();
 function add(g,v){v=String(v||'').trim();if(v&&!seen.has(g+'|'+v)){seen.add(g+'|'+v);groups[g].push(v)}}
 if(t){
 let mode='main';
 for(const raw of t.split(/\r?\n/)){
 let l=raw.trim();if(!l)continue;
 if(/^Bonus to All Pets$/i.test(l)){mode='pet';continue}
 if(/^Granted Skills$/i.test(l)){mode='effects';continue}
 if(/·.*(?:Component|Augment)|Completion Bonus/i.test(l)){mode='other';add('other',l);continue}
 if(mode==='pet'&&/^\s{6,}\S/.test(raw)){add('pet',l);continue}
 if(mode==='effects'&&/^\s{6,}\S/.test(raw)){add('effects',l);continue}
 if(/^\s{0,4}\S/.test(raw))mode='main';
 if(/^Required /i.test(l)){add('requirements',l);continue}
 if(/^\+\d+ to /i.test(l)){add('skills',l);continue}
 if(/Resistance|Reduced Stun|Avoid Melee|Defensive Ability|Armor|Armour/i.test(l)){add('defense',l);continue}
 if(/Health|Energy|Physique|Cunning|Spirit|Movement Speed/i.test(l)){add('core',l);continue}
 if(/Damage|Offensive Ability|Attack Speed|Casting Speed|Crit/i.test(l)){add('offense',l);continue}
 if(/^[+-]?\d|^Increases|^Reduces/.test(l))add('other',l);
 }
 }else{
 for(const v of i.stats||[]){let label=friendly[v.field]||v.label||v.field;if(!label||!Number.isFinite(Number(v.value)))continue;
 let val=String(v.value)+(v.min!=null&&v.max!=null?' ['+v.min+'–'+v.max+']':'');
 add(/resistance|armou?r|defensive/i.test(label)?'defense':/damage|offensive|speed/i.test(label)?'offense':'core',label+': '+val);}
 }
 return {groups,matched:!!t,raw:t||tooltip(i)};
}
function chips(values,cls=''){return '<div class="bonus-chips">'+values.map(v=>'<span class="bonus-chip '+cls+'">'+esc(v)+'</span>').join('')+'</div>'}
function statGroup(title,values,cls=''){return values.length?'<section class="item-group"><h4>'+title+'</h4>'+chips(values,cls)+'</section>':''}

function weaponMatch(i){
 const w=S?.data?.weaponSets;
 if(!w||w.activeSet==null||!Array.isArray(w.items))return null;
 const matches=w.items.filter(x=>x&&x.set===w.activeSet&&x.name===i.name&&((i.slot==='Weapon'&&x.hand===0)||(i.slot==='Off-hand'&&x.hand===1)));return matches.length===1?matches[0]:null;
}

function rollLine(raw){
 let l=raw.trim(),m=l.match(/([+-]?\d+(?:\.\d+)?)(%?)(.*?)\s*\[(-?\d+(?:\.\d+)?)-(-?\d+(?:\.\d+)?)\]$/);
 if(m){let v=Number(m[1]),lo=Number(m[4]),hi=Number(m[5]),pct=hi>lo?Math.max(0,Math.min(100,100*(v-lo)/(hi-lo))):null;
 return '<div class="roll-row"><span>'+esc(l.slice(0,l.lastIndexOf('[')).trim())+'</span><small>'+esc(m[4]+'–'+m[5])+'</small>'+(pct===null?'':'<span class="roll-track" title="Position within reported range, not desirability"><i style="width:'+pct+'%"></i></span>')+'</div>'}
 return '<div class="roll-row"><span>'+esc(l)+'</span></div>'
}
function rolledPanel(t){
 const original=t;t=cleanRolledText(t);if(!t)return '<p class="data-note">Calculated tooltip could not be safely separated from technical records.</p><details class="technical"><summary>Advanced / original export</summary>'+pre(original)+'</details>';
 let groups=[],g=null,mode='main',subIndent=4;
 const add=(title,line)=>{let x=groups.find(v=>v.title===title);if(!x){x={title,lines:[]};groups.push(x)}x.lines.push(line)};
 let nested=null;
 for(const raw of String(t).split(/\r?\n/)){
 let l=raw.trim();if(!l)continue;
 let indent=raw.search(/\S/);
 if(/^Bonus to All Pets$/i.test(l)){mode='pet';nested=null;subIndent=indent;continue}
 if(/^Granted Skills$/i.test(l)){mode='granted';nested=null;subIndent=indent;continue}
 if(/^(Required |Item Level:)/i.test(l)){mode='main';nested=null;add('Requirements',l);continue}
 if(mode!=='main'&&indent>subIndent){add(mode==='pet'?'Pet bonuses':'Granted effects',l);continue}
 if(mode!=='main'){mode='main';nested=null}
 if(indent>4&&nested){add(nested,l);continue}
 if(/^\+\d+ to /i.test(l)){nested=null;add('Skill ranks',l);continue}
 if(/^(Soulbound|Speed:|(?:Rare|Epic|Legendary|Common|Magical)\s|["“])/i.test(l)){nested=null;add('Item information',l);continue}
 if(/^[+-]?\d/.test(l)){nested=null;add(/resistance|health|defensive ability|armou?r/i.test(l)?'Defense & attributes':'Player combat stats',l);continue}
 if(/^[A-Z][\w '’.-]+$/.test(l)){nested=l;continue}
 nested=null;if(/^\s*\S/.test(l))add('Additional item text',l);
 }
 return ['Skill ranks','Pet bonuses','Player combat stats','Defense & attributes','Requirements','Item information','Granted effects','Other tooltip text',...groups.map(g=>g.title)].filter((v,i,a)=>a.indexOf(v)===i).map(title=>groups.find(g=>g.title===title)).filter(Boolean).map(g=>'<section class="item-group roll-group"><h4>'+esc(g.title)+'</h4>'+g.lines.map(rollLine).join('')+'</section>').join('')+'<details class="technical"><summary>Original calculated tooltip</summary>'+pre(t)+'</details>';
}
function equippedPanel(i){const w=weaponMatch(i);if(w)return '<div class="inspector-head">'+artwork(i)+'<div><small>Active weapon set '+(w.set+1)+'</small><h3 class="rarity-'+esc(rarityClass(i.rarity))+'">'+esc(i.name)+'</h3></div></div><p class="data-note">Calculated gd-edit tooltip from active saved weapon set.</p>'+rolledPanel(w.tooltip);let m=equippedModel(i),g=m.groups;const native=nativeMatch(i);if(native)return '<div class="inspector-head">'+artwork(i)+'<div><small>'+esc(i.slot)+'</small><h3 class="rarity-'+esc(rarityClass(native.rarity))+'">'+esc(i.name)+'</h3></div></div>'+nativePanel(native);
 return '<div class="inspector-head">'+artwork(i)+'<div><small>'+esc(i.slot)+' · '+esc(i.rarity||'Unknown rarity')+'</small><h3 class="rarity-'+esc(String(i.rarity||'').toLowerCase())+'">'+esc(i.name)+'</h3>'+chips([i.component?'Component: '+i.component:'No component',...(i.augment?['Augment: '+i.augment]:[])])+'</div></div>'+
 (!m.matched?'<p class="data-note">Partial JSON export — pet and skill modifiers may be missing.</p>':'<p class="data-note">Matching text export · repeated lines are deduplicated, not added together.</p>')+
 statGroup('Pet bonuses',g.pet,'pet-chip')+statGroup('Skill bonuses',g.skills,'skill-chip')+statGroup('Defense & resistances',g.defense)+statGroup('Attributes & recovery',g.core)+statGroup('Damage & combat',g.offense)+statGroup('Granted effects',g.effects)+statGroup('Requirements',g.requirements)+statGroup('Other reported bonuses',g.other)+
 '<details class="technical"><summary>Advanced / raw export</summary>'+pre(m.raw)+'</details>';
}
let equippedChoice=-1;
function showEquipped(n){equippedChoice=n;render();document.getElementById('equipmentInspector')?.scrollIntoView({block:'nearest',behavior:'smooth'})}
function rarityClass(r){return String(r||'').toLowerCase().replace(/[^a-z]/g,'')}

function itemLinkEvidence(i){
 const base=learnedRecord(i),records=rawRecords(i.tooltip),links=new Map();
 const add=(field,record,source,detail)=>{
 const key=String(record||'').replace(/\\/g,'/').toLowerCase();
 if(!/^records\/skills\/[a-z0-9_./@%-]+\.dbr$/.test(key)||key.includes('..'))return;
 const k=field+'|'+key,skill=skillDB[key],prev=links.get(k);
 const stats=[detail?.stats,skill?.fields,prev?.stats].find(x=>x&&Object.keys(x).length)||null;
 links.set(k,{field,record:key,name:detail?.name||(skill?.named?skill.name:null)||prev?.name||skillName(key),stats,source:stats?(detail?.source||'Indexed base skill record'):source});
 };
 for(const l of base?.linkedEffects||[])add(l.field,l.record,'Base item reference',l);
 for(const [field,record] of Object.entries(base?.stats||{}))if(/^(petBonusName|itemSkillName\d*|modifierSkillName\d*|modifiedSkillName\d*|augmentSkillName\d*|augmentMasteryName\d*)$/.test(field))add(field,record,'Base item reference');
 for(const r of records)for(const [field,record] of Object.entries(r.fields||{}))if(/^(petBonusName|itemSkillName\d*|modifierSkillName\d*|modifiedSkillName\d*|augmentSkillName\d*|augmentMasteryName\d*)$/.test(field))add(field,record,'Saved item record reference');
 return [...links.values()];
}
function itemLinkPanel(i){
 const links=itemLinkEvidence(i);if(!links.length)return '';
 const count=links.filter(l=>l.stats&&Object.keys(l.stats).length).length;
 return '<details class="technical"><summary>Linked skill evidence · '+count+'/'+links.length+' resolved</summary><p class="muted">Base skill records can clarify granted effects but are not rolled equipment stats. They do not contribute extra comparison points.</p>'+linkedPanel({linkedEffects:links})+'</details>';
}
function linkedComparisonPanel(i,e){
 const sides=[['Owned alternative',itemLinkEvidence(i)],['Currently equipped',itemLinkEvidence(e)]];
 if(!sides.some(([k,a])=>a.length))return '';
 const names=a=>a.map(l=>'<div class="ledger-line"><span>'+esc(cleanGameName(l.name))+'<small> · '+esc(l.field)+'</small></span><small>'+((l.stats&&Object.keys(l.stats).length)?'Indexed':'Unresolved')+'</small></div>').join('');
 return card('<h2>Linked ability evidence</h2><p class="muted">Compare exact database references independently of calculated tooltip bonuses. A missing reference is not proof of a lost ability.</p><div class="mastery-columns">'+sides.map(([k,a])=>'<section><h3>'+k+'</h3>'+(a.length?names(a):'<p>No references resolved.</p>')+'</section>').join('')+'</div>');
}

function candidatePanel(i){if(i.rolledTooltip)return '<div class="inspector-head">'+artwork(i)+'<div><small>'+esc(i.location)+'</small><h3>'+esc(i.name)+'</h3></div></div><p class="data-note">Calculated gd-edit tooltip from saved inventory.</p>'+rolledPanel(i.rolledTooltip)+itemLinkPanel(i);let a=candidateInfo(i),blocked=a.req!==null&&a.req>Number(S.data.character.level);return '<div class="inspector-head">'+artwork(i)+'<div><small>'+esc(slot(i))+' · '+esc(i.location)+'</small><h3 class="rarity-'+esc(rarityClass(a.rarity))+'">'+esc(i.name)+'</h3>'+chips([a.rarity,a.req===null?'Level unknown':'Requires level '+a.req],blocked?'warning-chip':'')+'</div></div><p class="data-note">Base database records only; final rolls and affix totals are unverified.</p>'+statGroup('Skill references',a.skills,'skill-chip')+statGroup('Granted abilities',a.effects)+statGroup('Base stats',a.stats.map(r=>r.label+': '+r.value))+(a.stats.length||a.skills.length||a.effects.length?'':'<p class="muted">No readable item statistics resolved yet.</p>')+'<details class="technical"><summary>Advanced / raw record</summary>'+pre(i.tooltip||JSON.stringify(i.fields,null,2))+'</details>'+itemLinkPanel(i)}


let lootRarity='All', lootSort='Location', lootReady=false;

let catalogueQuery='',catalogueOnlyResolved=false;
function ownedCatalogue(){
 const all=S.inventory||[], map=new Map();
 all.forEach((i,n)=>{
 const base=String(i.fields?.basename||'');
 const key=base||'unresolved:'+i.name;
 if(!map.has(key))map.set(key,{base,entries:[]});
 map.get(key).entries.push({i,n});
 });
 const rows=[...map.values()].map(x=>({...x, title:candidateInfo(x.entries[0].i).base?.fields?.itemNameTag||x.entries[0].i.name}));
 const q=catalogueQuery.toLowerCase();
 const filtered=rows.filter(x=>(!catalogueOnlyResolved||x.entries.some(({i})=>!!i.rolledTooltip))&&[x.title,x.base,...x.entries.map(({i})=>i.name)].join(' ').toLowerCase().includes(q)).sort((a,b)=>a.title.localeCompare(b.title));
 return '<p class="muted">'+filtered.length+' of '+rows.length+' owned base-record groups · '+all.length+' saved inventory entries. This is an owned-item index, not the full game database.</p><div class="catalogue-list">'+filtered.map(x=>{
 const {i,n}=x.entries[0],a=candidateInfo(i);
 return '<article class="catalogue-entry">'+artwork(i)+'<div><strong class="rarity-'+esc(rarityClass(a.rarity))+'">'+esc(x.title)+'</strong><small>'+esc(slot(i))+' · '+x.entries.length+' saved entries</small><details><summary>Owned variants</summary>'+x.entries.map(({i,n})=>'<button class="variant" onclick="lootPreview('+n+')">'+esc(i.name)+'<small>'+esc(i.location)+(i.rolledTooltip?' · calculated tooltip':' · partial record')+'</small></button>').join('')+'</details></div><button onclick="lootPreview('+n+')">Inspect</button></article>'
 }).join('')+'</div>';
}
function refreshCatalogue(){let e=el('catalogueResults');if(e){e.innerHTML=ownedCatalogue();hydrateArt()}}

let learnedItems={}, libraryMode=false, libraryQuery='', libraryRarity='All';
async function loadItemIndex(){
 try{const r=await fetch('/api/item-index');if(r.ok){const d=await r.json();if(d&&typeof d==='object'&&!Array.isArray(d))learnedItems={...d,...directRecords}}}catch(e){}
 if(tab==='Catalogue'&&libraryMode&&el('libraryResults'))refreshLibrary();if(tab==='Build advice'&&el('plannerPanel'))plannerChoose(plannerSlot);
}
function learnedRecord(i){return learnedItems[String(i.fields?.basename||i.basename||weaponMatch(i)?.fields?.basename||'').toLowerCase()]||null}

let libraryKind='All', libraryMaxLevel=false, shownLibrary=[];
function cleanGameName(v){return String(v??'').replace(/\^[a-zA-Z]/g,'').trim()}
function readableKind(v){return String(v||'Unknown').replace(/^(WeaponMelee|WeaponHunting|WeaponArmor)_/,'').replace(/^Armor(?:Protective|Jewelry)_/,'').replace(/([a-z])([A-Z])/g,'$1 $2').replace(/_/g,' ').replace(/2h\b/i,' (two-handed)').replace(/1h\b/i,' (one-handed)').replace(/Item Relic/i,'Component / relic')}

function expandedBase(x){
 const key=String(x.record||'').toLowerCase();
 const stats={...(x.stats||{})};
 const owned=(S?.inventory||[]).filter(i=>String(i.fields?.basename||'').toLowerCase()===key);
 for(const i of owned){
 const r=rawRecords(i.tooltip).find(r=>r.path.toLowerCase()===key);
 if(r)for(const [k,v] of Object.entries(r.fields)){
 if(/^(character|defensive|offensive|skill|augmentSkill|augmentMastery|modifiedSkill|modifierSkill|petBonus|itemSkill|conversion|levelRequirement|itemLevel|strengthRequirement|dexterityRequirement|intelligenceRequirement|itemText)/.test(k))stats[k]=v;
 }
 }
 return {...x,stats,owned};
}
function libraryStatLabel(k){
 const m={characterManaRegen:'Energy regeneration per second',characterIntelligence:'Spirit',characterStrength:'Physique',characterDexterity:'Cunning',skillCooldownReduction:'Skill cooldown reduction (base)',strengthRequirement:'Required physique (record)',dexterityRequirement:'Required cunning (record)',intelligenceRequirement:'Required spirit (record)',itemLevel:'Item level'};
 return m[k]||k.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/^offensive /i,'').replace(/^character /i,'');
}
function ownedLinks(x){
 if(!x.owned.length)return '';
 return '<section class="item-group"><h4>Owned variants — calculated stats where available</h4>'+x.owned.map(i=>'<button class="variant" onclick="lootPreview('+S.inventory.indexOf(i)+')">'+esc(i.name)+'<small>'+esc(i.location)+' · '+(cleanRolledText(i.rolledTooltip)?'Calculated tooltip':'Partial record')+'</small></button>').join('')+'</section>';
}

function indexedSkillLabel(record,links){
 const key=String(record||'').replace(/\\/g,'/').toLowerCase();
 const raw=skillName(record);
 const db=typeof skillDB==='undefined'?null:skillDB[key];
 const name=cleanGameName(db?.named?db.name:'');
 if(name&&!/^tag|\.dbr$|^records\//i.test(name))return name;
 const linked=cleanGameName((links||[]).find(l=>String(l.record||'').replace(/\\/g,'/').toLowerCase()===key&&l.name)?.name);
 const internal=/\d$/.test(linked.replace(/\s/g,''))||/^tag|\.dbr$|^records\//i.test(linked);
 return linked&&!internal?linked:raw+( /\d$/.test(raw)?' (internal record; name unresolved)':'');
}
function baseDetails(x){
 x=expandedBase(x);
 const b=x.stats||{},rows=[],skills=[],refs=[];
 for(const [k,v] of Object.entries(b)){
 if(friendly[k]&&Number.isFinite(Number(v))&&Number(v)!==0)rows.push({label:friendly[k],value:v});
 else if(/^(offensiveBase\w+(Min|Max)|offensive\w+(Min|Max)|characterManaRegen|skillCooldownReduction|itemLevel|strengthRequirement|dexterityRequirement|intelligenceRequirement|conversionPercentage)$/.test(k)&&Number.isFinite(Number(v)))rows.push({label:libraryStatLabel(k),value:v});
 const m=k.match(/^augmentSkillName(\d+)$/);
 if(m&&b['augmentSkillLevel'+m[1]])skills.push('+'+b['augmentSkillLevel'+m[1]]+' '+indexedSkillLabel(v,x.linkedEffects));
 if(/^(petBonusName|modifierSkillName\d*|itemSkillName\d*|augmentMasteryName\d*)$/.test(k)&&v)refs.push({label:k.replace(/([a-z])([A-Z])/g,'$1 $2'),value:v});
 }
 return {rows,skills,refs};
}

function linkedPanel(x){
 const links=x.linkedEffects||[];
 if(!links.length)return x.linksAttempted?'<p class="muted">No supported linked skill records found.</p>':'';
 return '<section class="item-group"><h4>Linked skill and pet records</h4><p class="muted">Raw base record values; arrays may represent skill ranks. Not calculated or summed into item bonuses.</p>'+links.map(l=>{
 const category=/petBonus/.test(l.field)?'Pet bonus':/modifierSkill/.test(l.field)?'Skill modifier':/itemSkill/.test(l.field)?'Granted effect':'Skill reference';
 const rows=Object.entries(l.stats||{}).filter(([k,v])=>/^(character|defensive|offensive|conversion|skillCooldown|skillActive|skillMana|summon|spawn)/.test(k)&&/^-?\d+(?:\.\d+)?(?:[;,]\s*-?\d+(?:\.\d+)?)*$/.test(v)).map(([k,v])=>({label:friendly[k]||libraryStatLabel(k),value:v}));
 return '<div class="roll-group"><small>'+category+'</small><h3>'+esc(cleanGameName(l.name||skillName(l.record)))+'</h3>'+(l.error?'<p class="muted">'+esc(l.error)+'</p>':rows.length?statTable(rows):'<p class="muted">No supported numeric fields resolved.</p>')+'<details class="technical"><summary>Source record</summary>'+pre(JSON.stringify({record:l.record,stats:l.stats||{}},null,2))+'</details></div>';
 }).join('')+'</section>';
}

function indexedArtworkIdentity(x){return {name:cleanGameName(x.name),fields:{basename:x.record},exactIndexedArtwork:true,indexedBitmap:x.bitmap||x.stats?.bitmap||x.stats?.relicBitmap||x.stats?.shardBitmap||null}}
function basePanel(x,compact=false){
 x=expandedBase(x);
 const b=x.stats||{},a=baseDetails(x),i=indexedArtworkIdentity(x);
 let h='<div class="inspector-head">'+artwork(i)+'<div><small>'+esc(x.rarity+' · '+readableKind(x.kind))+'</small><h3 class="rarity-'+esc(rarityClass(x.rarity))+'">'+esc(i.name)+'</h3><small>Base required level: '+esc(x.level??'Unknown')+'</small></div></div>';
 h+='<p class="data-note">Base database values — not an owned roll or calculated tooltip.</p>';
 if(b.itemText&&!compact)h+='<p class="flavour">'+esc(cleanGameName(b.itemText))+'</p>';
 h+=statGroup('Skill rank references',a.skills,'skill-chip');
 h+=a.rows.length?'<section class="item-group"><h4>Base statistics</h4>'+statTable(compact?a.rows.slice(0,7):a.rows)+'</section>':'<p class="muted">No base bonuses could be resolved from the saved index or current inventory. See owned variants below if available.</p>';
 if(!compact){
 h+=wishButton(x.record)+ownedLinks(x)+craftingReferencePanel(x);if(!x.linksAttempted||x.linkedEffects?.some(l=>l.error||!l.stats))h+='<button class="primary-action" onclick="lookupRecordPanel('+esc(JSON.stringify(x.record))+')">Resolve linked effects from game</button>';
 if(x.linksAttempted||x.linkedEffects?.length)h+=linkedPanel(x);
 if(!x.linksAttempted&&!x.linkedEffects?.length&&a.refs.length)h+='<section class="item-group"><h4>Linked effects — not resolved</h4>'+a.refs.map(r=>'<div class="native-line"><small>'+esc(r.label)+'</small> '+esc(skillName(r.value))+'</div>').join('')+'<p class="muted">Pet effects, granted abilities and skill modifiers require linked-record resolution; their values are not inferred.</p></section>';
 h+='<details class="technical"><summary>Original base record fields</summary>'+pre(JSON.stringify(b,null,2))+'</details>';
 }
 return h;
}

let directRecords={},lookupGeneration=0;
async function directLookup(record){
 const r=await fetch('/api/db-record',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({record})});
 if(!r.ok)throw Error('Database lookup HTTP '+r.status+'. Check backend v0.29.');
 const d=await r.json();if(!d.ok)throw Error(d.message);
 if(d.item?.record!==record.toLowerCase())throw Error('Returned record does not match request.');
 directRecords[d.item.record]=d.item;learnedItems[d.item.record]=d.item;return d.item;
}
async function lookupRecordPanel(record){
 const gen=++lookupGeneration,d=el('lootDialog'),body=el('lootDialogBody');
 body.innerHTML='<p role="status">Reading item and linked skill records from local game database…</p>';if(!d.open)d.showModal();d.scrollTop=0;
 try{const x=await directLookup(record);if(d.open&&gen===lookupGeneration){body.innerHTML=basePanel(x);hydrateArt()}if(tab==='Catalogue'&&libraryMode)refreshLibrary()}
 catch(e){if(d.open&&gen===lookupGeneration)body.innerHTML='<p class="bad">'+esc(e.message)+'</p>'}
}
function manualRecordLookup(){
 const value=el('dbRecordPath').value.trim().toLowerCase();
 if(!/^records\/items\/[a-z0-9_./@%-]+\.dbr$/.test(value)||value.includes('..')){el('dbRecordStatus').textContent='Enter a complete item .dbr record path.';return}
 el('dbRecordStatus').textContent='';lookupRecordPanel(value);
}

async function inspectLibrary(n){
 ++lookupGeneration;
 const x=shownLibrary[n];if(!x)return;
 if(!Object.keys(expandedBase(x).stats).length){await lookupRecordPanel(x.record);return}
 const d=el('lootDialog');el('lootDialogBody').innerHTML=basePanel(x);
 if(!d.open)d.showModal();d.scrollTop=0;hydrateArt();
}
function hoverItem(e,n,kind,keyboard=false){
 if(!keyboard&&!window.matchMedia('(any-hover: hover)').matches)return;
 const x=kind==='farm'?farmVariants[n]:kind==='library'?shownLibrary[n]:S.inventory[n];if(!x)return;
 if(kind==='farm'&&e.currentTarget?.dataset?.record&&x.record!==e.currentTarget.dataset.record)return;
 if(el('lootDialog')?.open)return;
 const tip=el('quickItem');if(!tip)return;
 if(kind==='library'||kind==='farm')tip.innerHTML=basePanel(x,true);
 else{let lines=normalizedBonusLines(x.rolledTooltip).slice(0,7);tip.innerHTML='<div class="inspector-head">'+artwork(x)+'<div><h3>'+esc(x.name)+'</h3><small>'+esc(x.location)+'</small></div></div><p class="data-note">'+(x.rolledTooltip?'Calculated tooltip preview':'Partial base record')+'</p>'+lines.map(l=>'<div class="native-line">'+esc(l.value+l.unit+' '+l.label)+(l.scope==='pet'?' · Pet':'')+'</div>').join('')+'<small>Inspect for complete available details.</small>'}
 tip.hidden=false;tip.dataset.kind=kind;tip.dataset.keyboard=String(keyboard);tip.dataset.record=x.record||'';moveHover(e,true);for(const node of tip.querySelectorAll('.item-art[data-art]'))hydrateOne(node).catch(()=>{});
}
function moveHover(e,force=false){const t=el('quickItem');if(!t||t.hidden||!force&&t.dataset.keyboard==='true')return;let x=e.clientX+18,y=e.clientY+16;t.style.left=Math.max(8,Math.min(x,innerWidth-t.offsetWidth-8))+'px';t.style.top=Math.max(8,Math.min(y,innerHeight-t.offsetHeight-8))+'px'}
function hideHover(){const t=el('quickItem');if(t){t.hidden=true;t.dataset.keyboard='false';t.dataset.record='';t.innerHTML=''}}
function farmHoverLeave(){const t=el('quickItem');if(t?.dataset.keyboard!=='true')hideHover()}
function farmPreviewKey(e){if(e.key==='Escape'&&!el('quickItem')?.hidden){e.preventDefault();e.stopPropagation();hideHover()}}


let libraryPage=0,libraryOrder='Name',libraryFocus='All',libraryOwned=false;
function libraryEvidence(x){
 const b=x.stats||{},links=x.linkedEffects||[];
 const tokens=Object.entries(b).map(([k,v])=>[k,friendly[k]||libraryStatLabel(k),String(v),/^records\//i.test(v)?skillName(v):''].join(' '));
 return [cleanGameName(x.name),x.record,readableKind(x.kind),x.rarity,...tokens,...links.flatMap(l=>[l.name,l.record,l.field,...Object.keys(l.stats||{}).map(k=>friendly[k]||libraryStatLabel(k))])].join(' ').toLowerCase();
}
function libraryMatches(x,owned){
 if(libraryOwned&&!owned.has(x.record))return false;
 const b=x.stats||{},keys=Object.keys(b),links=x.linkedEffects||[];
 if(libraryFocus==='Pet references'&&!keys.some(k=>/^petBonus/i.test(k))&&!links.some(l=>/^petBonus/i.test(l.field)))return false;
 if(libraryFocus==='Skill ranks'&&!keys.some(k=>/^augmentSkillName/i.test(k)))return false;
 if(libraryFocus==='Skill modifiers'&&!keys.some(k=>/^(modifierSkill|modifiedSkill)/i.test(k)))return false;
 if(libraryFocus==='Granted effects'&&!keys.some(k=>/^itemSkillName/i.test(k)))return false;
 if(libraryFocus==='Resistance fields'&&!keys.some(k=>/^defensive(?:Fire|Cold|Lightning|Poison|Pierce|Life|Aether|Chaos|Bleeding|Elemental|Physical)$/i.test(k)&&Number(b[k])!==0))return false;
 return true;
}
function libraryPager(n,pages){
 return '<div class="library-pager"><button '+(libraryPage===0?'disabled':'')+' onclick="libraryPage--;refreshLibrary()">Previous</button><span>Page '+(libraryPage+1)+' / '+pages+' · '+n+' matches</span><button '+(libraryPage>=pages-1?'disabled':'')+' onclick="libraryPage++;refreshLibrary()">Next</button></div>';
}
function libraryExtraControls(){return '<div class="filters"><select aria-label="Bonus focus" onchange="libraryFocus=this.value;libraryPage=0;refreshLibrary()">'+opts(['All','Pet references','Skill ranks','Skill modifiers','Granted effects','Resistance fields'],libraryFocus)+'</select><select aria-label="Sort catalogue" onchange="libraryOrder=this.value;libraryPage=0;refreshLibrary()">'+opts(['Name','Required level','Rarity'],libraryOrder)+'</select><button aria-pressed="'+libraryOwned+'" onclick="libraryOwned=!libraryOwned;libraryPage=0;render()">'+(libraryOwned?'Owned only: on':'Owned only: off')+'</button></div><p class="muted">Search names, base stat labels, skill references and damage types. Reference filters identify recorded fields, not verified build upgrades.</p>'}

function libraryResults(){
 const q=libraryQuery.toLowerCase().trim().split(/\s+/).filter(Boolean),all=Object.values(learnedItems),owned=new Set((S.inventory||[]).map(i=>String(i.fields?.basename||'').toLowerCase()));
 const rows=all.filter(x=>(libraryRarity==='All'||x.rarity===libraryRarity)&&(libraryKind==='All'||readableKind(x.kind)===libraryKind)&&(!libraryMaxLevel||(x.level!=null&&x.level<=Number(S.data.character.level)))&&libraryMatches(x,owned)&&q.every(term=>libraryEvidence(x).includes(term)));
 const ranks={Legendary:5,Epic:4,Rare:3,Magical:2,Common:1};
 rows.sort((a,b)=>(libraryOrder==='Required level'?(b.level??-1)-(a.level??-1):libraryOrder==='Rarity'?(ranks[b.rarity]||0)-(ranks[a.rarity]||0):0)||cleanGameName(a.name).localeCompare(cleanGameName(b.name)));
 const pages=Math.max(1,Math.ceil(rows.length/60));libraryPage=Math.max(0,Math.min(libraryPage,pages-1));
 shownLibrary=rows.slice(libraryPage*60,(libraryPage+1)*60);
 return '<p class="muted">'+rows.length+' / '+all.length+' indexed base records · coverage not exhaustive.</p>'+libraryPager(rows.length,pages)+'<div class="catalogue-list">'+shownLibrary.map((x,n)=>'<article class="catalogue-entry" onmouseenter="hoverItem(event,'+n+',\'library\')" onmousemove="moveHover(event)" onmouseleave="hideHover()">'+artwork({name:cleanGameName(x.name),fields:{basename:x.record}})+'<div><strong class="rarity-'+esc(rarityClass(x.rarity))+'">'+esc(cleanGameName(x.name))+'</strong><small>'+esc(x.rarity)+' · '+esc(readableKind(x.kind))+'</small><small>Base required level: '+esc(x.level??'Unknown')+'</small><small>'+(Object.keys(expandedBase(x).stats).length?'Base stats available':'Metadata only')+'</small></div><button onclick="hideHover();inspectLibrary('+n+')">Inspect</button></article>').join('')+'</div>'+libraryPager(rows.length,pages);
}
function refreshLibrary(){const e=el('libraryResults');if(e){e.innerHTML=libraryResults();hydrateArt()}}

let discoveryPaths=[], discoveryQuery='', discoveryShown=[];
async function loadDiscovery(){
 try{const r=await fetch('/api/discovered-records');if(r.ok){const a=await r.json();if(Array.isArray(a))discoveryPaths=a.filter(x=>typeof x==='string')}}catch(e){}
 refreshDiscovery();
}
function refreshDiscovery(){
 const e=el('discoveryResults');if(!e)return;
 const q=discoveryQuery.toLowerCase();
 const matches=discoveryPaths.filter(p=>p.toLowerCase().includes(q));
 discoveryShown=matches.slice(0,100);
 e.innerHTML='<p class="muted">'+matches.length+' matching discovered paths · '+discoveryPaths.length+' total. Paths are not verified item names.</p>'+discoveryShown.map((p,n)=>'<div class="discovery-row"><span>'+esc(p)+'</span><button onclick="lookupRecordPanel(discoveryShown['+n+'])">Resolve item</button></div>').join('')+(matches.length>100?'<p>Showing first 100; refine search.</p>':'');
}
async function discoverGameItems(){
 const b=el('discoverBtn'),m=el('discoverStatus');b.disabled=true;m.textContent='Reading game database query pages…';
 try{const r=await fetch('/api/discover-items',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});if(!r.ok)throw Error('Discovery HTTP '+r.status+' — backend v0.32 required.');const d=await r.json();if(!d.ok)throw Error(d.message);discoveryPaths=d.paths;m.textContent=d.count+' paths saved. '+d.note;refreshDiscovery();await loadBulkStatus()}catch(e){m.textContent=e.message}finally{b.disabled=false}
}

let bulkRunning=false,bulkStop=false,bulkState=null,bulkMessage='';
function paintBulk(){
 const e=el('bulkProgress');if(!e)return;
 const d=bulkState||{total:discoveryPaths.length,resolved:0,failed:0,remaining:discoveryPaths.length};
 const pct=d.total?Math.round(100*(d.resolved+d.failed+(d.auxiliary||0)+(d.deferred||0))/d.total):0;
 e.innerHTML='<div class="bulk-ledger"><b>'+d.resolved+' equipment resolved</b><span>'+(d.auxiliary||0)+' auxiliary resolved</span><span>'+d.remaining+' remaining</span><span>'+d.failed+' failed</span><span>'+(d.deferred||0)+' blueprints deferred</span></div><progress max="100" value="'+pct+'"></progress><p role="status">'+esc(bulkMessage||'Ready to index discovered paths.')+'</p>'+(d.examples?.length?'<details><summary>Failed record examples</summary>'+d.examples.map(x=>'<p>'+esc(x.record)+' — '+esc(x.error)+'</p>').join('')+'</details>':'');
 const b=el('bulkStart'),p=el('bulkPause'),r=el('bulkRetry');if(b)b.disabled=bulkRunning;if(p)p.disabled=!bulkRunning;if(r)r.disabled=bulkRunning;
}
async function loadBulkStatus(){try{const r=await fetch('/api/bulk-status');if(r.ok)bulkState=await r.json()}catch(e){}paintBulk()}
async function bulkRequest(path){const r=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});if(!r.ok)throw Error('Backend v0.40 required (HTTP '+r.status+').');const d=await r.json();if(!d.ok)throw Error(d.message);return d}
async function startBulk(retry=false){
 if(bulkRunning||skillBusy||recipeBusy)return;
 bulkRunning=true;bulkStop=false;bulkMessage='Preparing local database batch…';paintBulk();
 try{
 if(retry)bulkState=await bulkRequest('/api/bulk-retry');
 await loadBulkStatus();
 if(!bulkState?.total)throw Error('Discover game items first.');
 while(!bulkStop&&bulkState.remaining>0){
 const before=bulkState.remaining;
 bulkMessage='Resolving up to 100 records in one Java session…';paintBulk();
 bulkState=await bulkRequest('/api/bulk-resolve');
 bulkMessage='Checkpoint saved.';paintBulk();
 await loadItemIndex();
 if(bulkState.remaining>=before)throw Error('No indexing progress; inspect diagnostics.');
 }
 bulkMessage=bulkStop?'Paused at saved checkpoint. Resume whenever ready.': 'Discovered paths processed. '+bulkState.failed+' failed records remain for review.';
 }catch(e){bulkMessage=e.message}
 finally{bulkRunning=false;paintBulk();await loadItemIndex()}
}
function bulkView(){return '<div class="bulk-builder"><h3>Build local item library</h3><p class="muted">Resolve discovered base records in batches of 100. Keep this browser tab open. Pause after the current batch; resume from saved checkpoints.</p><button id="bulkStart" onclick="startBulk()">Build / resume item database</button> <button id="bulkPause" onclick="bulkStop=true;bulkMessage=\'Pausing after current batch…\';paintBulk()">Pause</button> <button id="bulkRetry" onclick="startBulk(true)">Retry failed records</button><div id="bulkProgress"></div></div>'}

function discoveryView(){return card('<h2>Game database discovery</h2><p class="muted">Discover up to 800 query pages in one read-only batch, then resolve individual records. This is not yet exhaustive indexing.</p><button id="discoverBtn" onclick="discoverGameItems()">Discover game items</button><p id="discoverStatus" role="status"></p><input placeholder="Filter discovered record paths" value="'+esc(discoveryQuery)+'" oninput="discoveryQuery=this.value;refreshDiscovery()">'+bulkView()+'<details><summary>Advanced: discovered record paths</summary><div id="discoveryResults"></div></details>')}

function libraryView(){return discoveryView()+card('<h2>Learned item library</h2><p class="muted">Persistent base-record index from local gd-edit exports.</p><div class="filters"><input id="librarySearch" placeholder="Search items, skills, damage or resistance…" value="'+esc(libraryQuery)+'" oninput="libraryQuery=this.value;libraryPage=0;refreshLibrary()"><select aria-label="Rarity" onchange="libraryRarity=this.value;libraryPage=0;refreshLibrary()">'+opts(['All',...new Set(Object.values(learnedItems).map(x=>x.rarity))],libraryRarity)+'</select><select aria-label="Item category" onchange="libraryKind=this.value;libraryPage=0;refreshLibrary()">'+opts(['All',...new Set(Object.values(learnedItems).map(x=>readableKind(x.kind)))],libraryKind)+'</select><button aria-pressed="'+libraryMaxLevel+'" onclick="libraryMaxLevel=!libraryMaxLevel;render()">Level eligible only</button><button onclick="loadItemIndex()">Refresh index</button></div>'+libraryExtraControls()+'<details><summary>Look up a game record directly</summary><label for="dbRecordPath">Exact item record path</label><input id="dbRecordPath" placeholder="records/items/… .dbr"><button onclick="manualRecordLookup()">Look up item</button><p id="dbRecordStatus" role="status"></p></details><div id="libraryResults">'+libraryResults()+'</div>')}

function catalogueView(){return card('<h2>Owned item catalogue</h2><div class="filters"><input id="catalogueSearch" value="'+esc(catalogueQuery)+'" placeholder="Search base items, variants or record paths" oninput="catalogueQuery=this.value;refreshCatalogue()"><button aria-pressed="'+catalogueOnlyResolved+'" onclick="catalogueOnlyResolved=!catalogueOnlyResolved;render()">'+(catalogueOnlyResolved?'Calculated only':'All records')+'</button></div><div id="catalogueResults">'+ownedCatalogue()+'</div>')}
function lootSummary(){
 const all=S.inventory||[],gear=all.filter(i=>gearSlots.includes(slot(i))),resolved=gear.filter(i=>!!i.rolledTooltip).length,art=all.filter(i=>!!nativeImage(i)||!!gameArtworkUrl(i)).length;
 return '<div class="loot-ledger"><div><small>Saved entries</small><b>'+all.length+'</b></div><div><small>Equipment</small><b>'+gear.length+'</b></div><div><small>Calculated tooltips</small><b>'+resolved+' / '+gear.length+'</b></div><div><small>Artwork references</small><b>'+art+' / '+all.length+'</b></div></div><small>Artwork references are not a count of visually verified icons.</small>'
}
function actualRequirement(i){
 const m=String(i.rolledTooltip||'').match(/Required Player Level:\s*(\d+)/i);
 return m?Number(m[1]):candidateInfo(i).req;
}

function lootList(){
 const needle=query.toLowerCase(),level=Number(S.data.character.level);
 let list=S.inventory.map((i,n)=>({i,n})).filter(({i})=>String(i.name||'').toLowerCase().includes(needle)&&relevantLoot(i)&&(!gearOnly||gearSlots.includes(slot(i)))&&(locationFilter==='All'||i.location===locationFilter)&&(slotFilter==='All'||slot(i)===slotFilter)&&(!lootReady||(actualRequirement(i)!==null&&actualRequirement(i)<=level))).map(({i,n})=>({i,n,a:candidateInfo(i)})).filter(({a})=>lootRarity==='All'||a.rarity===lootRarity);
 if(lootSort==='Name')list.sort((a,b)=>a.i.name.localeCompare(b.i.name));
 if(lootSort==='Level')list.sort((a,b)=>(actualRequirement(b.i)??-1)-(actualRequirement(a.i)??-1));
 if(lootSort==='Rarity'){const ranks={Legendary:5,Epic:4,Rare:3,Magical:2,Common:1};list.sort((a,b)=>(ranks[b.a.rarity]||0)-(ranks[a.a.rarity]||0))}
 return list;
}
function lootControls(){return '<div class="loot-controls"><select aria-label="Bonus focus" onchange="lootFocus=this.value;items()">'+opts(['All','Pet & summon','Resistances','Calculated'],lootFocus)+'</select><select aria-label="Rarity" onchange="lootRarity=this.value;items()">'+opts(['All',...new Set(S.inventory.map(i=>candidateInfo(i).rarity))],lootRarity)+'</select><select aria-label="Sort" onchange="lootSort=this.value;items()">'+opts(['Location','Name','Level','Rarity'],lootSort)+'</select><button aria-pressed="'+lootReady+'" onclick="lootReady=!lootReady;render()">'+(lootReady?'Level filter on':'Level eligible only')+'</button></div><small>Level filter does not verify attribute requirements.</small>'}
function dossier(d){
 let c=d.character,rows=[['Health',d.attributes?.health],['Armour',d.combat?.armour?.rating],['Offensive ability',d.combat?.offensiveAbility],['Defensive ability',d.combat?.defensiveAbility]];
 return '<div class="dossier"><section class="portrait"><div class="crest">✦</div><small>CHARACTER JOURNAL</small><h2>'+esc(c.name)+'</h2><p>Level '+esc(c.level)+' · '+esc((c.masteries||[]).map(m=>m.name).join(' / '))+'</p><div class="dossier-count"><span>Inventory <b>'+S.inventory.filter(i=>i.location.startsWith('Inventory')).length+'</b></span><span>Shared stash <b>'+S.inventory.filter(i=>i.location.startsWith('Shared')).length+'</b></span></div></section><section class="ledger"><h2>Character attributes</h2>'+rows.map(([k,v])=>'<div class="ledger-line"><span>'+k+'</span><b>'+esc(v??'—')+'</b></div>').join('')+'</section><section class="ledger resist-ledger"><h2>Resistances</h2>'+d.resistances.map(r=>'<div class="resist-line"><span>'+esc(r.name)+'</span><b class="'+(r.name!=='Physical'&&r.shown<r.cap?'bad':'good')+'">'+esc(r.shown)+'%</b><span class="resist-track"><i style="width:'+Math.max(0,Math.min(100,Number(r.shown)/(Number(r.cap)||100)*100))+'%"></i></span><small>'+ (r.name==='Physical'?'Physical':esc(r.cap)+'% cap')+'</small></div>').join('')+'</section></div><p class="muted">Last successful save sync: '+esc(S.updated||'not yet synced')+'</p>';
}
function lootPreview(n){++lookupGeneration;hideHover();
 const i=S.inventory[n];if(!i)return;
 const dlg=el('lootDialog');if(!dlg)return;
 el('lootDialogBody').innerHTML=candidatePanel(i)+(gearSlots.includes(slot(i))?'<button class="primary-action" onclick="el(\'lootDialog\').close();compare('+n+')">Compare with equipped</button>':'');
 if(!dlg.open)dlg.showModal();dlg.scrollTop=0;hydrateArt();
}

function equipmentView(d){
 const order=['Head','Amulet','Medal','Shoulders','Chest','Off-hand','Hands','Belt','Weapon','Ring','Legs','Ring','Feet','Relic'];
 let used=new Set();if(!d.equipment[equippedChoice])equippedChoice=d.equipment.length?0:-1;
 let tiles=order.map(name=>{
 let n=d.equipment.findIndex((e,j)=>e.slot===name&&!used.has(j));if(n<0)return '<div class="gear-tile empty"><small>'+name+'</small><p>Empty</p></div>';used.add(n);
 let i=d.equipment[n],g=equippedModel(i).groups;
 return '<button class="gear-tile select-gear '+(n===equippedChoice?'selected-gear':'')+'" onclick="showEquipped('+n+')" aria-pressed="'+(n===equippedChoice)+'"><small>'+esc(name)+'</small>'+artwork(i)+'<strong class="rarity-'+esc(rarityClass(i.rarity))+'">'+esc(i.name)+'</strong>'+chips([...g.skills,...g.pet].slice(0,2),'pet-chip')+'</button>'
 }).join('');
 for(let n=0;n<d.equipment.length;n++)if(!used.has(n)){let i=d.equipment[n];tiles+='<button class="gear-tile select-gear" onclick="showEquipped('+n+')">'+artwork(i)+esc(i.name)+'</button>'}
 return '<div class="page-heading"><h2>Character equipment</h2><small>'+d.equipment.length+' equipped items</small></div><div class="equipment-workspace"><div class="loadout">'+tiles+'</div><article id="equipmentInspector" class="card inspector">'+(equippedChoice>=0?equippedPanel(d.equipment[equippedChoice]):'<p>No equipped items.</p>')+'</article></div>';
}
function gridItems(list){return '<div class="loot-grid">'+list.map(({i,n,a})=>{
 a=a||candidateInfo(i);let gear=gearSlots.includes(slot(i)),blocked=actualRequirement(i)!==null&&actualRequirement(i)>Number(S.data.character.level);
 return '<article class="loot-tile" onmouseenter="hoverItem(event,'+n+',\'owned\')" onmousemove="moveHover(event)" onmouseleave="hideHover()">'+artwork(i)+'<small>'+esc(slot(i))+' · ×'+esc(i.fields?.['stack-count']||1)+'</small><strong class="rarity-'+esc(a.rarity.toLowerCase().replace(/[^a-z]/g,''))+'">'+esc(i.name)+'</strong><small>'+esc(i.location)+'</small>'+lootHighlights(i)+(blocked?'<span class="bad">Requires level '+actualRequirement(i)+'</span>':'')+'<button onclick="lootPreview('+n+')">Inspect</button>'+(gear?'<button onclick="compare('+n+')">Compare</button>':'')+'<details><summary>Details</summary>'+(gear?statGroup('Skills',a.skills,'skill-chip')+statGroup('Base stats',a.stats.map(r=>r.label+': '+r.value)):'')+'<small>Preview uses base values; inspect for calculated tooltip if available.</small></details></article>'
 }).join('')+'</div>'}


let gameArtwork={};
async function loadGameArtwork(){try{const r=await fetch('/api/artwork-index');if(r.ok){gameArtwork=await r.json();verifiedArt.clear()}}catch(e){}if(S&&tab!=='Settings')render()}
function exactArtworkPath(value){
 if(typeof value!=='string')return '';
 let key=value.trim().replace(/\\/g,'/').toLowerCase().replace(/^\/+/,'');
 if(!key||!key.endsWith('.tex')||key.includes(':')||key.split('/').some(p=>!p||p==='.'||p==='..'))return '';
 if(!key.startsWith('items/'))key='items/'+key;
 return key;
}
function exactArtworkCandidates(i,inventory){
 const keys=new Set(),add=v=>{const k=exactArtworkPath(v);if(k)keys.add(k)};
 add(i.indexedBitmap);
 const record=itemRecordKey(i.fields?.basename);
 if(record)for(const item of inventory||[]){
  if(itemRecordKey(item.fields?.basename||item.basename)!==record)continue;
  for(const row of rawRecords(item.tooltip))if(itemRecordKey(row.path)===record){
   for(const field of ['bitmap','relicBitmap','shardBitmap'])add(row.fields[field]);
  }
 }
 return [...keys];
}
function gameArtworkUrl(i){
 if(i.exactIndexedArtwork){
  const paths=exactArtworkCandidates(i,S?.inventory);
  if(paths.length!==1)return null;
  const u=gameArtwork[paths[0]];return typeof u==='string'&&u.startsWith('/api/artwork/')?u:null;
 }
 const bitmap=String(weaponMatch(i)?.bitmap||candidateInfo(i).base?.fields?.bitmap||candidateInfo(i).base?.fields?.relicBitmap||candidateInfo(i).base?.fields?.shardBitmap||learnedRecord(i)?.bitmap||'').replace(/\\/g,'/').toLowerCase();
 const u=gameArtwork[bitmap];
 return typeof u==='string'&&u.startsWith('/api/artwork/')?u:null;
}
async function extractArtwork(){
 const b=el('extractArtBtn'),msg=el('extractArtResult');b.disabled=true;msg.textContent='Extracting and converting local archives. Keep DawnDesk running.';
 try{const r=await fetch('/api/extract-artwork',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});if(!r.ok)throw Error('Extraction endpoint returned HTTP '+r.status+'. Check that backend v0.19 is running.');const d=await r.json();if(!d.ok)throw Error(d.message);verifiedArt.clear();await loadGameArtwork();msg.textContent=d.archives.map(a=>a.archive+': '+(a.repaired??a.converted)+' converted/repaired, '+(a.reused??0)+' reused, '+a.failed+' failed'+(a.examples?.length?'\n'+a.examples.slice(0,3).map(e=>e.file+': '+e.reason).join('\n'):'')).join('\n')+'\n'+Object.keys(gameArtwork).length+' indexed texture paths. Images are matched only where texture records are available.';}catch(e){msg.textContent=e.message}finally{b.disabled=false}
}


let buildFocus='Pet & summon',buildDamage='Aether',buildSkill='Raise Skeletons',buildLevelOnly=true;
function damageBonusMatches(label,damage){
 const type=damage.toLowerCase();
 return label.toLowerCase()===type+' damage' ||
  (label.toLowerCase()==='elemental damage' && ['fire','cold','lightning'].includes(type));
}
function buildRelevant(r,focus,damage,skill){
 const label=r.label.toLowerCase(),target=damage.toLowerCase(),chosenSkill=skill.trim().toLowerCase();
 const isSkill=/^to /.test(label)&&!r.unit;
 if(focus==='Pet & summon')return (r.scope==='pet'&&(/all damage|total speed|attack speed|casting speed|offensive ability|defensive ability|health|resistance|crit damage/.test(label)||damageBonusMatches(label,target)))||(isSkill&&minionSkill(label.slice(3),chosenSkill));
 if(r.scope!=='player')return false;
 if(focus==='Defense')return /resistance|defensive ability|health/.test(label);
 return damageBonusMatches(label,target)||/all damage|offensive ability|attack speed|casting speed/.test(label)||(isSkill&&chosenSkill&&label==='to '+chosenSkill);
}

let weightAbility=20,weightLimit=35,weightRecharge=8,weightConversion=0.3;

function grantedDetails(t){
 const out=[];let active=false,anchor=-1,entry=null,entryIndent=-1;
 for(const raw of cleanRolledText(t).split(/\r?\n/)){
 const l=raw.trim(),n=raw.search(/\S/);if(!l)continue;
 if(/^Granted Skills?$/i.test(l)){active=true;anchor=n;entry=null;continue}
 if(!active)continue;
 if(n<=anchor){active=false;entry=null;continue}
 if(/^(Required |Item Level)/i.test(l)){active=false;continue}
 if(!entry&&/^[A-Z][\w '’()-]+(?:\s+\([^)]*\))?$/.test(l)&&!/^Bonus to/i.test(l)){
 entry={name:l,kind:/^(Summon|Conjure)\b/i.test(l)?'Summon':'Granted ability',scaling:'Unknown',lines:[]};out.push(entry);entryIndent=n;continue
 }
 if(!entry)continue;
 if(/scales? with (?:your )?pet bonuses|scales? with bonuses to pets/i.test(l))entry.scaling='Pet-scaled (explicit tooltip)';
 else if(/scales? with (?:your )?(?:player|damage) bonuses/i.test(l))entry.scaling='Player-scaled (explicit tooltip)';
 if(/chance|when |on attack|on hit|on block|on critical|on kill|recharge|cooldown|summon limit|\+\d+\s+summon\b|resistance|damage|energy cost|duration|scales|health|defensive ability|armo[u]?r/i.test(l))entry.lines.push(raw);
 }
 return out;
}
function detailedGrantedPanel(t){
 const a=grantedDetails(t);if(!a.length)return '';
 return '<section class="ability-evidence"><h4>Granted abilities — triggers & scaling</h4>'+a.map(x=>'<div class="mechanic-row"><small>'+esc(x.kind+' · '+x.scaling)+'</small><strong>'+esc(x.name)+'</strong>'+x.lines.map(l=>'<div>'+esc(l)+'</div>').join('')+'</div>').join('')+'</section>';
}
function slotRecommendations(d,rows){
 const score=x=>weightedEvidence(x.bonuses)+abilityPoints(x.abilities);
 const html=d.equipment.map((e,j)=>{
 const t=comparisonText(e),readable=!!cleanRolledText(t),current=[...comparisonMap(t).values()].filter(r=>r.value>0&&buildRelevant(r,buildFocus,buildDamage,buildSkill)),mechanics=abilityEvidence(t,buildSkill,buildDamage,buildFocus);
 const candidates=rows.filter(x=>slot(x.i)===e.slot&&x.eligible).slice(0,3);
 const critical=mechanics.filter(m=>m.points>0&&['Summon capacity','Conversion','Recharge modifier'].includes(m.kind));
 return '<article class="slot-review"><h3>'+esc(e.slot)+(e.slot==='Ring'?' · '+esc(e.name):'')+'</h3><div class="slot-current">'+artwork(e)+'<div><small>Equipped</small><strong>'+esc(e.name)+'</strong><small>'+ (readable?(weightedEvidence(current)+abilityPoints(mechanics)).toFixed(1)+' reported relevance points':'Incomplete calculated tooltip')+'</small></div></div>'+candidates.map(x=>{
 const missing=critical.filter(m=>!x.abilities.some(a=>a.key===m.key));
 const caution=missing.length?'Review build-defining effects':!readable?'Equipped stats incomplete':'Candidate — compare trade-offs';
 return '<div class="slot-option">'+artwork(x.i)+'<div><strong>'+esc(x.i.name)+'</strong><small>'+score(x).toFixed(1)+' relevance points · '+esc(caution)+'</small></div><button onclick="compare('+x.n+');compareTarget='+d.equipment.filter((v,k)=>v.slot===e.slot&&k<j).length+';render()">Compare</button></div>'
 }).join('')+(candidates.length?'':'<p class="muted">No level-eligible matching owned candidates with relevant evidence.</p>')+'</article>';
 }).join('');
 return card('<h2>Gear candidates by slot</h2><p class="muted">Up to three owned candidates per equipped slot, ranked by reported relevance. Ring candidates can repeat; this is not a simultaneous loadout. Attribute requirements, two-handed compatibility and set effects remain unchecked.</p><div class="slot-reviews">'+html+'</div>');
}

function abilityEvidence(t,target,damage,focus){
 const result=[];const grantedInfo=grantedDetails(t);let scope='player',anchor=-1,skill='',skillIndent=-1,granted=false,grantIndent=-1;
 const add=(kind,name,line,value,points)=>{const key=[kind,name,line].join('|');if(!result.some(e=>e.key===key))result.push({key,kind,name,line,value,points})};
 const chosen=target.trim().toLowerCase();
 for(const row of tooltipRows(t)){
 const {line:l,indent}=row;
 if(/^Bonus to All Pets$/i.test(l)){scope='pet';anchor=indent;skill='';continue}
 if(/^Granted Skills?$/i.test(l)){granted=true;grantIndent=indent;scope='player';skill='';continue}
 if(scope==='pet'&&indent<=anchor)scope='player';
 if(granted&&indent<=grantIndent)granted=false;
 if(skill&&indent<=skillIndent)skill='';
 const conv=l.match(/^(\d+(?:\.\d+)?)%\s+([a-z &]+?) Damage converted to ([a-z &]+?) Damage(?:\s+\[[^\]]+\])?$/i);
 if(conv){
 const pet=directPetBonus(row),global=row.depth===0;
 const owner=pet?'All pets':global?'Player':('Effect: '+row.context);
 // Source damage and remaining convertible share are absent from equipment exports.
 const points=global&&focus==='Player damage'&&conv[3].toLowerCase()===damage.toLowerCase()?Number(conv[1])*weightConversion:0;
 add('Conversion',owner,l,Number(conv[1]),points);
 continue;
 }
 if(granted&&row.parent&&/^Granted Skills?$/i.test(row.parent)&&/^(Summon|Conjure)\s+[\w '’()-]+$/i.test(l)){skill=l;skillIndent=indent;add('Granted summon',l,'Grants a separate summon ability',1,focus==='Pet & summon'&&grantedInfo.some(x=>x.name===l&&x.scaling.startsWith('Pet-scaled'))?weightAbility:0);continue}
 if(granted&&/^[A-Z][\w '’()-]+$/.test(l)&&!skill&&!/^(Required|Item Level|Bonus)/i.test(l)){skill=l;skillIndent=indent;add('Granted ability',l,'Granted skill or effect; trigger and scaling need review',1,0);continue}
 if(!granted&&row.depth===0&&scope==='player'&&chosen&&(focus==='Pet & summon'?minionSkill(l,chosen):l.toLowerCase()===chosen)){skill=l;skillIndent=indent;continue}
 if(skill&&!granted&&row.parent===skill&&row.depth===1&&(focus==='Pet & summon'?minionSkill(skill,chosen):skill.toLowerCase()===chosen)&&indent>skillIndent){
 const m=l.match(/^([+-]?\d+(?:\.\d+)?)\s+(Summon Limit|Seconds? Skill Recharge|Seconds? Recharge)$/i);
 if(m){const val=Number(m[1]),limit=/limit/i.test(m[2]);add(limit?'Summon capacity':'Recharge modifier',skill,l,val,focus==='Defense'?0:limit&&focus==='Pet & summon'?val*weightLimit:!limit?-val*weightRecharge:0)}
 }
 }
 return result;
}
function abilityPoints(a){return a.reduce((n,e)=>n+e.points,0)}
function abilityPanel(a){
 return a.length?'<section class="ability-evidence"><h4>Abilities & skill mechanics</h4>'+a.map(e=>'<div class="mechanic-row"><small>'+esc(e.kind)+' · '+esc(e.name)+'</small><div>'+esc(e.line)+'</div></div>').join('')+'</section>':'';
}
function mechanicComparison(i,e){
 const a=abilityEvidence(i.rolledTooltip,buildSkill,buildDamage,buildFocus),b=abilityEvidence(comparisonText(e),buildSkill,buildDamage,buildFocus);
 if(!a.length&&!b.length)return '';
 return card('<h3>Ability and conversion comparison</h3><p class="muted">Reported effects on each item. Missing effects are not confirmed absent. Summon scaling, duplicate granted skills, conversion stacking and cooldown interactions need manual review.</p><div class="mechanic-compare"><div><h4>Equipped · '+esc(e.name)+'</h4>'+(abilityPanel(b)||'<p>No mechanics resolved.</p>')+detailedGrantedPanel(comparisonText(e))+'</div><div><h4>Alternative · '+esc(i.name)+'</h4>'+(abilityPanel(a)||'<p>No mechanics resolved.</p>')+detailedGrantedPanel(i.rolledTooltip)+'</div></div>');
}
function abilityControls(){return card('<h2>Ability evaluation weights</h2><div class="filters">'+[['Granted summon','weightAbility',weightAbility],['Extra target summon','weightLimit',weightLimit],['Target recharge reduction per second','weightRecharge',weightRecharge],['Player global conversion per percentage point','weightConversion',weightConversion]].map(([label,key,value])=>'<label>'+label+'<input type="number" min="0" max="100" step="0.1" value="'+value+'" onchange="'+key+'=Math.max(0,Math.min(100,Number(this.value)||0));render()"></label>').join('')+'</div><p class="muted">Adjustable relevance weights, not DPS. Only explicitly pet-scaled granted summons receive summon points; unknown scaling is shown for review. Duplicate skills remain unresolved. Summoner rankings show conversion for review. The available tooltips do not establish how much source damage each pet can convert.</p>')}
function equippedMechanics(d){return card('<h2>Equipped abilities & conversion</h2>'+d.equipment.map(e=>{const a=abilityEvidence(comparisonText(e),buildSkill,buildDamage,buildFocus);return a.length?'<details open><summary>'+esc(e.name)+'</summary>'+abilityPanel(a)+'</details>':''}).join('')+'<p class="muted">Only readable calculated tooltips are included; no character-wide totals inferred.</p>')}

function assessBuildItem(i,d,focus,damage,skill){
 const bonuses=[...comparisonMap(i.rolledTooltip).values()].filter(r=>r.value>0&&buildRelevant(r,focus,damage,skill));
 const req=actualRequirement(i);
 const matches=d.equipment.filter(e=>e.slot===slot(i));
 const comparisons=matches.map(e=>({e,rows:matchedDifferences(i,e).filter(r=>buildRelevant(r,focus,damage,skill)&&r.delta!==0)}));
 const abilities=abilityEvidence(i.rolledTooltip,skill,damage,focus);
 return {bonuses,abilities,req,comparisons,eligible:req!==null&&req<=Number(d.character.level)};
}

let weightSkill=10,weightDamage=1,weightSpeed=2,weightDefense=1,lootBaseline=null,lootEvents=[],lootCharacter='';
function bonusWeight(r){
 const k=r.label.toLowerCase();
 if(/^to /.test(k)&&!r.unit)return weightSkill;
 if(/speed/.test(k))return weightSpeed;
 if(/resistance|health|defensive ability/.test(k))return weightDefense*(r.unit?1:0.05);
 if(/damage/.test(k))return weightDamage;
 return 0.1;
}
function weightedEvidence(rows){return rows.reduce((sum,r)=>sum+r.value*bonusWeight(r),0)}
function suggestedBuild(d){
 const lines=(d.equipment||[]).flatMap(e=>normalizedBonusLines(comparisonText(e)));
 const pet=lines.filter(r=>r.scope==='pet'&&r.value>0);
 const skills=lines.filter(r=>r.scope==='player'&&!r.unit&&/^to (Raise Skeletons|Summon |Conjure )/i.test(r.label));
 const damage=pet.filter(r=>r.unit==='%'&&/^(Aether|Physical|Fire|Cold|Lightning|Vitality|Chaos|Acid|Pierce|Bleeding) Damage$/i.test(r.label)).sort((a,b)=>b.value-a.value)[0];
 return pet.length||skills.length?{focus:'Pet & summon',damage:damage?.label.split(' ')[0]||null,skill:skills.sort((a,b)=>b.value-a.value)[0]?.label.slice(3)||null,evidence:pet.length+' explicit pet bonus lines; '+skills.length+' summon skill rank lines'}:null;
}
function applySuggested(){const p=suggestedBuild(S.data);if(!p)return;buildFocus=p.focus;if(p.damage)buildDamage=p.damage;if(p.skill)buildSkill=p.skill;render()}
function weightControls(d){
 const p=suggestedBuild(d);
 return card('<h2>Build evidence & weights</h2>'+(p?'<p>Suggested pet focus: '+esc(p.evidence)+'. Damage and skill are suggestions only; conversion and actual skill usage are not inferred.</p><button onclick="applySuggested()">Apply suggested focus</button>':'<p>No reliable automatic focus suggestion from available equipped tooltips.</p>')+'<div class="filters">'+[['Skill ranks','weightSkill',weightSkill],['Damage %','weightDamage',weightDamage],['Speed %','weightSpeed',weightSpeed],['Defense','weightDefense',weightDefense]].map(([label,key,value])=>'<label>'+label+'<input type="number" min="0" max="100" step="0.5" value="'+value+'" onchange="'+key+'=Math.max(0,Math.min(100,Number(this.value)||0));render()"></label>').join('')+'</div><p class="muted">Heuristic points only. One point is not one percent DPS. Flat health and ability use reduced weights; omitted or duplicate stats are not treated as zero.</p>');
}
function lootIdentity(i){
 const f=i.fields||{};
 return JSON.stringify([i.name,f.basename,f['prefix-name'],f['suffix-name'],f.seed,f['relic-name'],f['augment-name']]);
}
function trackLoot(n){
 if(!n.updated||!/sync|ready|loaded/i.test(String(n.status||''))||/reading|error|failed|requested/i.test(String(n.status||''))||!Array.isArray(n.inventory))return;
 const who=String(n.config?.save||n.data?.character?.name||'');
 if(!lootBaseline||lootCharacter!==who)restoreLoot(who);
 const next=new Map();
 for(const i of n.inventory){const key=lootIdentity(i);next.set(key,(next.get(key)||0)+1)}
 if(lootBaseline&&lootCharacter===who){
 const remaining=new Map(lootBaseline);
 for(const i of n.inventory){const key=lootIdentity(i),count=remaining.get(key)||0;if(count){remaining.set(key,count-1);continue}lootEvents.unshift({key,name:i.name,location:i.location,at:n.updated})}
 lootEvents=lootEvents.slice(0,100);
 }else lootEvents=[];
 lootBaseline=next;lootCharacter=who;persistLoot();
}
function recentLootPanel(d){
 return card('<h2>Recent inventory additions</h2><p class="muted">Persistent local tracking after successful saves. Moving gear from equipped slots or another character may appear as an addition; this is not a drop log.</p>'+(lootEvents.length?lootEvents.slice(0,25).map(e=>{const n=S.inventory.findIndex(i=>lootIdentity(i)===e.key),i=S.inventory[n];const a=i&&gearSlots.includes(slot(i))?assessBuildItem(i,d,buildFocus,buildDamage,buildSkill):null;return '<div class="ledger-line"><span>'+esc(e.name)+'<small> · '+esc(e.location)+(a&&a.bonuses.length?' · '+a.bonuses.length+' relevant bonuses':'')+'</small></span>'+(n>=0?'<button onclick="lootPreview('+n+')">Inspect</button>':'<small>Not currently owned</small>')+'</div>'}).join(''):'<p>No additions recorded yet.</p>')+'<button onclick="lootEvents=[];persistLoot();render()">Clear recent additions</button>');
}


const profileKey='dawndesk-build-profile-v1';
let adaptiveMode='Adaptive';
function saveBuildProfile(){try{localStorage.setItem(profileKey,JSON.stringify({adaptiveMode,minionArmy,buildFocus,buildDamage,buildSkill,buildLevelOnly,weightSkill,weightDamage,weightSpeed,weightDefense,weightAbility,weightLimit,weightRecharge,weightConversion}));return true}catch(e){return false}}
function restoreBuildProfile(){try{const p=JSON.parse(localStorage.getItem(profileKey)||'null');if(!p)return;
 if(['Locked','Adaptive','Unrestricted'].includes(p.adaptiveMode))adaptiveMode=p.adaptiveMode;
 if(typeof p.minionArmy==='boolean')minionArmy=p.minionArmy;
 if(['Pet & summon','Player damage','Defense'].includes(p.buildFocus))buildFocus=p.buildFocus;
 if(['Aether','Physical','Fire','Cold','Lightning','Vitality','Chaos','Acid','Pierce','Bleeding'].includes(p.buildDamage))buildDamage=p.buildDamage;
 if(typeof p.buildSkill==='string')buildSkill=p.buildSkill.slice(0,100);
 if(typeof p.buildLevelOnly==='boolean')buildLevelOnly=p.buildLevelOnly;
 const val=(k,v)=>typeof p[k]==='number'&&Number.isFinite(p[k])?Math.max(0,Math.min(100,p[k])):v;
 weightSkill=val('weightSkill',weightSkill);weightDamage=val('weightDamage',weightDamage);weightSpeed=val('weightSpeed',weightSpeed);weightDefense=val('weightDefense',weightDefense);weightAbility=val('weightAbility',weightAbility);weightLimit=val('weightLimit',weightLimit);weightRecharge=val('weightRecharge',weightRecharge);weightConversion=val('weightConversion',weightConversion);
 }catch(e){}}
function protectedTriggerRows(t){
 const out=[];
 // Preserve parent context: two effects with identical probabilities are not interchangeable.
 for(const row of tooltipRows(t)){
 const m=row.line.match(/^(\d+(?:\.\d+)?)%\s+Chance\s+(?:on|when)\s+(Attack|Hit|Critical Attack|Critical Hit|Kill|Being Hit|Taking Damage)(?:\s*\(.*\))?$/i);
 if(!m||Number(m[1])<=0||Number(m[1])>100)continue;
 const context=String(row.context||'').trim().toLowerCase();
 out.push({trigger:m[2].toLowerCase(),chance:Number(m[1]),context,line:row.line});
 }
 return out;
}
function protectedTriggerRisk(current,next){
 const before=current?.triggers||[],after=next?.triggers||[];
 if(!before.length)return [];
 // A matching tooltip line does not prove equivalent effect, binding or rank.
 // Require manual review of every replacement of trigger-bearing equipment.
 return before.map(x=>x.line+(x.context?' · '+x.context:''));
}
function loadoutEvidence(t){
 const map=comparisonMap(t),mechanics=abilityEvidence(t,buildSkill,buildDamage,buildFocus);
 const relevant=[...map.values()].filter(r=>buildRelevant(r,buildFocus,buildDamage,buildSkill));
 return {map,mechanics,triggers:protectedTriggerRows(t),score:weightedEvidence(relevant)+abilityPoints(mechanics),readable:!!cleanRolledText(t)};
}
function protectedMechanics(evidence){
 return evidence.mechanics.filter(m=>(m.kind==='Conversion'&&m.value>0&&m.name!=='Player'&&buildFocus==='Pet & summon')||(m.kind==='Granted summon'&&m.points>0)||(['Summon capacity','Recharge modifier'].includes(m.kind)&&m.points>0));
}

function attributeSwapRisk(current,next){
 const losses=[];
 for(const [k,r] of current.map){
 if(r.scope!=='player'||!r.value||!/\b(?:physique|cunning|spirit|all attributes|attribute requirements?)\b/i.test(r.label))continue;
 const n=next.map.get(k),reduction=/attribute requirements?/i.test(r.label)&&r.value<0;
 if(reduction?(!n||n.value>r.value):(!n||n.value<r.value))losses.push(r.label);
 }
 return losses;
}
function cabalistPointAction(d){
 const budget=pointBudget(d);
 if(budget===null)return {action:'Check your unspent skill points.',reason:'The current report has no valid budget.'};
 if(budget===0)return {action:'Hold your skill plan.',reason:'No unspent skill points reported.'};
 const plan=cleanPointPlan(d),used=Object.values(plan).reduce((a,b)=>a+b,0);
 if(used>=budget)return {action:'Review your queued allocations.',reason:'All reported skill points already have a plan.'};
 const rows=pointRows(d),next=rows.find(r=>r.known&&r.room>(plan[r.name]||0));
 if(!next){
 const blocked=rows.find(r=>r.issue);
 return {action:'Hold your skill plan.',reason:blocked?blocked.name+': '+blocked.issue+'.':'Eligible invested skills are capped or fully planned.'};
 }
 return {action:'Plan one point in '+next.name+'.',reason:next.reason+'.'};
}
function cabalistGearAction(group){
 const {current,pick}=group,benefits=[],losses=[],matched=[];
 for(const [key,r] of pick.next.map){
 if(!buildRelevant(r,buildFocus,buildDamage,buildSkill)||r.value<=0)continue;
 const old=current.map.get(key),label=(r.scope==='pet'?'Pet ':'')+r.label;
 if(old&&r.value>old.value){
 const gain=r.value-old.value,scope=r.scope==='pet'?'pet':'player';
 benefits.push(label+' '+old.value+old.unit+' → '+r.value+r.unit);
 matched.push({weight:gain*bonusWeight(r),text:'+'+Number(gain.toFixed(4))+(r.unit==='%'?' percentage points':' points')+' of reported '+scope+' '+r.label.toLowerCase()+'.'});
 }
 else if(!old)benefits.push(label+' '+r.value+r.unit+' on candidate');
 }
 for(const [key,r] of current.map){
 if(!/resistance|health|defensive ability/i.test(r.label)||r.value<=0)continue;
 const alt=pick.next.map.get(key);
 if(!alt||alt.value<r.value)losses.push((r.scope==='pet'?'pet ':'player ')+r.label+' '+r.value+r.unit+' → '+(alt?alt.value+alt.unit:'unmatched'));
 }
 for(const m of current.mechanics){
 if(m.kind==='Granted summon'&&!pick.next.mechanics.some(x=>x.kind===m.kind&&x.key===m.key))losses.push('unmatched summon grant: '+m.name);
 }
 for(const m of pick.next.mechanics)if(m.points>0&&!current.mechanics.some(x=>mechanicPreserved(m,x)))benefits.push(m.name+' · '+m.line);
 const headline=matched.filter(m=>m.weight>0).sort((a,b)=>b.weight-a.weight)[0];
 const reason=(headline?.text||'The candidate has relevant effects; a matched gain is unverified.')+(losses.length?' Check unmatched or reduced protection and summon support.':'');
 return {reason,detail:(benefits.slice(0,2).join(' · ')||'Higher weighted relevance on readable gear')+'. '+(losses.length?'Review tradeoffs: '+losses.slice(0,2).join(' · ')+'.':'Check pet composition and survivability in Compare before equipping.')};
}
function cabalistDecisions(d,rows){
 const plan=loadoutPlan(d,rows),choice=plan.find(g=>g.pick),missing=plan.some(g=>!g.current.readable);
 const summons=[...new Set(armyRoster(d).map(r=>r.name))];
 const gear=choice?cabalistGearAction(choice):null;
 const lead=farmRows(d).find(r=>r.status==='Review route'),difficulty=farmAccess().difficulty||'Unknown';
 const point=cabalistPointAction(d);
 const item=(label,action,reason,detail,body)=>'<section class="beta-decision"><h3>'+label+'</h3><strong>'+esc(action)+'</strong><p>'+esc(reason)+'</p>'+betaDetails(detail,body)+'</section>';
 const gearBody=(choice?'<p>'+esc(gear.detail)+'</p><button onclick="compare('+choice.pick.n+','+d.equipment.slice(0,choice.j).filter(e=>e.slot===choice.e.slot).length+')">Compare items</button>':'')+
 '<p>Reported summons: '+esc(summons.join(', ')||'Unknown')+'</p>'+bullets((d.resistances||[]).filter(r=>r.shown!=null&&r.cap!=null&&Number(r.shown)<Number(r.cap)).map(r=>r.name+' resistance: '+r.shown+'% / '+r.cap+'%'));
 return card('<h2>Cabalist next actions</h2><div class="beta-decisions">'+
 item('Equip',choice?'Compare '+choice.pick.i.name+' with '+choice.e.name+'.':missing?'Resolve the equipped tooltip before choosing.':'Keep your current gear for now.',choice?gear.reason:missing?'An equipped tooltip is incomplete.':'No owned replacement passed the gear checks.','Gear evidence, army and survival',gearBody)+
 item('Farm',lead?'Review '+lead.x.area+' for '+lead.x.name+'.':'Check your farming access and item tiers.',lead?difficulty+' access is marked; the exact drop tier needs review.':(difficulty==='Unknown'?'Select a campaign difficulty; automatic access is withheld.':'No accessible guide route has a unique eligible item tier on '+difficulty+'.'),'Route, tier and area access',(lead?'<p>'+esc(lead.x.enemy+' · equip level '+lead.base.level)+'</p>':'')+'<div id="farmJump"></div>'+farmPanel(d)+campaignEvidence(d))+
 item('Spend a point',point.action,point.reason,'Skill ranks and point budget',pointPlanner(d))+'</div>');
}
function betaDetails(label,content){
 const open=[...document.querySelectorAll('details[data-beta][open]')].some(el=>el.dataset.beta===label);
 return '<details data-beta="'+esc(label)+'"'+(open?' open':'')+'><summary>'+esc(label)+'</summary>'+content+'</details>';
}
function buildRoadmap(d,rows){
 const gaps=(d.resistances||[]).filter(r=>r.name!=='Physical'&&r.shown!=null&&r.cap!=null&&Number.isFinite(Number(r.shown))&&Number.isFinite(Number(r.cap))&&Number(r.shown)<Number(r.cap)).sort((a,b)=>(b.cap-b.shown)-(a.cap-a.shown));
 const plan=loadoutPlan(d,rows),swaps=plan.filter(g=>g.pick);
 const skill=pointBudget(d),dev=devotionBudget(d),sp=Object.values(cleanPointPlan(d)).reduce((a,b)=>a+b,0),dp=Object.values(cleanDevotionPlan(d)).reduce((a,b)=>a+b,0);
 const farms=buildFocus==='Pet & summon'?farmRows(d):[],ready=farms.filter(r=>r.status==='Review route'),unknown=farms.filter(r=>r.status==='Access unconfirmed');
 const incomplete=plan.filter(g=>!g.current.readable).length;
 return card('<h2>Unified build roadmap</h2><p>Level '+esc(d.character.level)+' · '+esc(buildFocus)+' · '+esc(buildDamage)+' · '+esc(buildSkill)+'</p>'+
 '<div class="farm-card"><strong>1. Resolve defensive weaknesses</strong><p>'+esc(gaps.length?gaps.slice(0,4).map(r=>r.name+' '+r.shown+'/'+r.cap+'%').join(' · '):'No known non-physical resistance deficits.')+'</p><button onclick="switchTab(\'Equipment\')">Review equipped gear</button></div>'+
 '<div class="farm-card"><strong>2. Review owned upgrades</strong><p>'+esc(swaps.length+' conservative candidates · '+incomplete+' slots with incomplete evidence')+'</p>'+swaps.slice(0,4).map(g=>'<div class="planner-option">'+artwork(g.pick.i)+'<div><strong>'+esc(g.pick.i.name)+'</strong><small>'+esc(g.e.slot+' · compare with '+g.e.name)+'</small></div><button onclick="compare('+g.pick.n+');compareTarget='+d.equipment.filter((v,k)=>v.slot===g.e.slot&&k<g.j).length+';render()">Compare</button></div>').join('')+'</div>'+
 '<div class="farm-card"><strong>3. Allocate available points</strong><p>Skills: '+esc(sp)+' planned / '+esc(skill??'Unknown')+' available · Devotions: '+esc(dp)+' planned / '+esc(dev??'Unknown')+' available</p><button onclick="switchTab(\'Skills & devotions\')">Open point planners</button></div>'+
 '<div class="farm-card"><strong>4. Plan acquisition</strong><p>'+esc(ready.length?ready.slice(0,3).map(r=>'Route lead: '+r.x.name+' — '+r.x.area).join(' · '):unknown.length?unknown.length+' targets need area access confirmation.':'No accessible route with a resolved equip tier.')+'</p><p>'+wishes().length+' tracked targets</p><button onclick="openFarmDetails()" '+(buildFocus!=='Pet & summon'?'disabled':'')+'>Review farming</button></div>'+
 '<p class="muted">Review each change in game. This is an evidence-based workflow, not a simulated DPS prediction or a verified simultaneous gear swap.</p>');
}

function cautiousSwap(current,next){
 if(!current.readable||!next.readable)return {ok:false,why:'Incomplete calculated tooltip'};
 if(protectedTriggerRisk(current,next).length)return {ok:false,why:'Conditional effects require manual equivalence review'};
 const attrLoss=attributeSwapRisk(current,next);if(attrLoss.length)return {ok:false,why:'Attribute or requirement support not preserved: '+attrLoss.join(', ')};
 const missing=protectedMechanics(current).filter(m=>!next.mechanics.some(x=>mechanicPreserved(m,x)));
 if(missing.length)return {ok:false,why:'Build-defining mechanics not matched'};
 const skill='player|to '+buildSkill.trim().toLowerCase()+'|';
 if(current.map.has(skill)&&(!next.map.has(skill)||next.map.get(skill).value<current.map.get(skill).value))return {ok:false,why:'Target skill ranks not preserved'};
 for(const [k,r] of current.map){
 if(buildFocus==='Pet & summon'&&r.scope==='player'&&!r.unit&&/^to /i.test(r.label)&&minionSkill(r.label.slice(3),buildSkill)&&r.value>0&&(!next.map.has(k)||next.map.get(k).value<r.value))return {ok:false,why:'Minion support skill ranks not preserved'};
 if(r.scope==='player'&&/Resistance$/i.test(r.label)&&r.value>0&&(!next.map.has(k)||next.map.get(k).value<r.value))return {ok:false,why:'Player resistance not preserved'};
 }
 const diff=next.score-current.score;
 return {ok:diff>0,why:diff>0?'Higher reported relevance; check in game':'No positive evidence gain',diff};
}
function uniquePlan(groups){
 // Exact maximum-weight bipartite matching. Each equipped slot can keep its
 // current item (zero gain); each inventory entry can be used at most once.
 const rows=groups.map(g=>({j:g.j,options:g.options.filter(o=>Number.isFinite(o.diff)&&o.diff>0)}));
 const n=rows.length;if(!n)return [];
 // At most n best distinct alternatives per slot suffice: no more than
 // n-1 can be occupied by other slots. This bounds the matrix for large stashes.
 const maps=rows.map(g=>{
 const a=new Map();for(const o of g.options){const prev=a.get(o.n);if(!prev||o.diff>prev.diff)a.set(o.n,o)}
 return new Map([...a].sort((a,b)=>b[1].diff-a[1].diff||a[0]-b[0]).slice(0,n));
 });
 const ids=[...new Set(maps.flatMap(m=>[...m.keys()]))].sort((a,b)=>a-b);
 const m=ids.length+n;
 const u=Array(n+1).fill(0),v=Array(m+1).fill(0),p=Array(m+1).fill(0),way=Array(m+1).fill(0);
 const cost=(i,j)=>j>ids.length?0:-(maps[i-1].get(ids[j-1])?.diff||0);
 for(let i=1;i<=n;i++){
 p[0]=i;let j0=0;const minv=Array(m+1).fill(Infinity),used=Array(m+1).fill(false);
 do{
 used[j0]=true;const i0=p[j0];let delta=Infinity,j1=0;
 for(let j=1;j<=m;j++)if(!used[j]){
 const cur=cost(i0,j)-u[i0]-v[j];
 if(cur<minv[j]){minv[j]=cur;way[j]=j0}
 if(minv[j]<delta){delta=minv[j];j1=j}
 }
 for(let j=0;j<=m;j++){if(used[j]){u[p[j]]+=delta;v[j]-=delta}else minv[j]-=delta}
 j0=j1;
 }while(p[j0]!==0);
 do{const j1=way[j0];p[j0]=p[j1];j0=j1}while(j0!==0);
 }
 const out=[];for(let j=1;j<=ids.length;j++){const i=p[j];if(i&&maps[i-1].has(ids[j-1]))out.push({...maps[i-1].get(ids[j-1]),j:rows[i-1].j})}
 return out.sort((a,b)=>a.j-b.j);
}
function loadoutPlan(d,rows){
 const groups=d.equipment.map((e,j)=>{
 const source=equippedEvidenceSource(e),current=loadoutEvidence(source.text);if(source.partial)current.readable=false;
 // Weapon and off-hand pairing cannot safely be inferred from slot alone.
 const options=['Weapon','Off-hand'].includes(e.slot)?[]:rows.filter(x=>x.eligible&&slot(x.i)===e.slot).map(x=>{const next=loadoutEvidence(x.i.rolledTooltip),verdict=cautiousSwap(current,next);const req=requirementReview(x.i,d);if(req.blocked||req.rows.some(r=>r.have===null)||actualRequirement(x.i)==null||!setSwapReview(e,x.i).ok)verdict.ok=false;return {...verdict,n:x.n,i:x.i,next}}).filter(x=>x.ok);
 return {j,e,current,options};
 });
 const picks=uniquePlan(groups);
 const result=groups.map(g=>({...g,pick:picks.find(p=>p.j===g.j)}));
 return result;
}
function plannedTotals(plan){
 const totals=new Map(),unknown=new Set(),summons=new Map(),conversion=[];
 for(const g of plan){
 const ev=g.pick?.next||g.current;
 if(!ev.readable){unknown.add(g.e.slot);continue}
 for(const r of ev.map.values()){
 if(r.scope!=='pet'&&!/^to /i.test(r.label))continue;
 const k=r.scope+'|'+r.label.toLowerCase()+'|'+r.unit;
 const prev=totals.get(k)||{...r,value:0};totals.set(k,{...prev,value:prev.value+r.value});
 }
 for(const m of ev.mechanics){
 if(m.kind==='Granted summon')summons.set(m.name,(summons.get(m.name)||0)+1);
 if(m.kind==='Conversion')conversion.push({source:g.pick?.i.name||g.e.name,line:m.line});
 }
 }
 return {totals,unknown,summons,conversion};
}
function loadoutPanel(d,rows){
 const plan=loadoutPlan(d,rows),after=plannedTotals(plan),before=plannedTotals(plan.map(g=>({...g,pick:null})));
 const changed=plan.filter(g=>g.pick);
 const lines=plan.map(g=>'<div class="plan-row"><span>'+esc(g.e.slot)+'</span>'+artwork(g.e)+'<div><strong>'+esc(g.e.name)+'</strong><small>Current</small></div>'+(g.pick?artwork(g.pick.i)+'<div><strong>'+esc(g.pick.i.name)+'</strong><small>Review candidate · +'+g.pick.diff.toFixed(1)+' evidence points</small></div><button onclick="compare('+g.pick.n+');compareTarget='+d.equipment.filter((v,k)=>v.slot===g.e.slot&&k<g.j).length+';render()">Compare</button>':'<div class="plan-keep">Keep / no verified replacement</div>')+'</div>').join('');
 const sums=[...after.totals].map(([k,r])=>'<div class="ledger-line"><span>'+esc(r.scope==='pet'?'Pet · ':'Skill · ')+esc(r.label)+'</span><b>'+esc(before.totals.has(k)?before.totals.get(k).value+r.unit:'Not resolved')+' → '+esc(Number(r.value.toFixed(2))+r.unit)+'</b></div>').join('');
 return card('<h2>Proposed loadout — conservative review</h2><p class="muted">'+changed.length+' possible replacements · one inventory entry per slot. Maximum-weight selection of positive reported relevance gains; not a globally optimal or verified equippable loadout. Weapons/off-hands are retained to avoid pairing errors.</p>'+lines+'<details><summary>Reported item contribution totals</summary><p class="muted">Partial sums of explicit, non-duplicate pet and skill bonuses only. Not character stats, effective skill ranks or DPS. Missing bonuses are not zero. Unreadable slots: '+esc([...after.unknown].join(', ')||'None detected')+'</p>'+sums+'</details><details><summary>Granted summons and conversion sources</summary>'+[...after.summons].map(([n,c])=>'<p>'+esc(n)+' · '+c+' reported source(s)'+(c>1?' — duplicate ability review required':'')+'</p>').join('')+after.conversion.map(x=>'<p>'+esc(x.source)+' · '+esc(x.line)+'</p>').join('')+'<p class="muted">Conversion percentages are not summed. Set bonuses, attribute requirements, skill caps and interactions remain unverified.</p></details><p class="muted">No equipment is changed automatically. Verify proposed swaps individually in game.</p>');
}


let plannerSlot=0,plannerFuture=false,plannerRecords=[];
function catalogueTarget(x,slotName,level,owned){
 if(owned.has(String(x.record).toLowerCase())||slot({fields:{basename:x.record}})!==slotName)return null;
 if(!plannerFuture&&!(x.level!=null&&Number.isFinite(Number(x.level))&&Number(x.level)<=level))return null;
 const b=x.stats||{},reasons=[],target=buildSkill.toLowerCase().replace(/[^a-z0-9]/g,'');
 for(const [k,v] of Object.entries(b)){
 if(/^augmentSkillName\d+$/.test(k)&&target){const name=x.linkedEffects?.find(l=>String(l.record).toLowerCase()===String(v).toLowerCase())?.name||skillName(v);if(name.toLowerCase().replace(/[^a-z0-9]/g,'')===target)reasons.push({text:'Target skill rank reference: '+name,weight:5});else if(buildFocus==='Pet & summon'&&minionSkill(cleanGameName(name),buildSkill))reasons.push({text:'Minion support skill reference: '+name,weight:3})}
 if(buildFocus==='Pet & summon'&&/^petBonusName/.test(k)&&v)reasons.push({text:'Pet bonus record — inspect linked effects',weight:2});
 if(/^modifierSkillName/.test(k)&&v&&target&&String(v).toLowerCase().replace(/[^a-z0-9]/g,'').includes(target))reasons.push({text:'Possible target skill modifier — resolve record',weight:4});
 if(/^itemSkillName/.test(k)&&v)reasons.push({text:'Granted ability reference — scaling unverified',weight:1});
 if(buildFocus==='Defense'&&/^defensive/.test(k)&&Number(v)>0)reasons.push({text:friendly[k]||libraryStatLabel(k),weight:1});
 if(buildFocus==='Player damage'&&new RegExp('^offensive'+buildDamage,'i').test(k)&&Number(v)>0)reasons.push({text:friendly[k]||libraryStatLabel(k),weight:1});
 }
 return reasons.length?{x,reasons,score:reasons.reduce((n,r)=>n+r.weight,0)}:null;
}
function plannerInspect(n){const x=plannerRecords[n];if(!x)return;const d=el('lootDialog');el('lootDialogBody').innerHTML=basePanel(x);if(!d.open)d.showModal();d.scrollTop=0;hydrateArt()}
function plannerReview(e,x){
 const source=equippedEvidenceSource(e),a=loadoutEvidence(source.text),b=loadoutEvidence(x.i.rolledTooltip);
 const why=cautiousSwap(a,b);if(requirementReview(x.i,S.data).blocked)return {label:'Requirements not met',reason:'Current reported attributes or level are below the requirement.',cls:'bad'};
 if(!source.text)return {label:'Missing equipped data',reason:'Candidate has relevant bonuses, but current gear cannot be evaluated.',cls:'warn'};
 if(source.partial)return {label:'Review candidate',reason:'Current gear has partial statistics. Compare reported effects before swapping.',cls:'warn'};
 if(why.ok)return {label:'Potential upgrade',reason:why.why,cls:'good'};
 return {label:'Situational alternative',reason:why.why,cls:'hint'};
}
function plannerChoose(j){plannerSlot=j;const p=el('plannerPanel');if(p){p.innerHTML=plannerDetail(S.data);hydrateArt()}document.querySelectorAll('[data-planner-slot]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.plannerSlot)===j)))}
function plannerDetail(d){
 const e=d.equipment[plannerSlot];if(!e)return '<p>No equipment available.</p>';
 const source=equippedEvidenceSource(e),level=Number(d.character.level),owned=new Set((S.inventory||[]).map(i=>String(i.fields?.basename||'').toLowerCase()));
 for(const item of d.equipment){if(item.basename||item.fields?.basename)owned.add(String(item.basename||item.fields.basename).toLowerCase());for(const x of Object.values(learnedItems))if(cleanGameName(x.name)===cleanGameName(item.name))owned.add(String(x.record).toLowerCase())}
 const candidates=(S.inventory||[]).map((i,n)=>({i,n})).filter(x=>slot(x.i)===e.slot).map(x=>({...x,...assessBuildItem(x.i,d,buildFocus,buildDamage,buildSkill)})).filter(x=>x.eligible&&(x.bonuses.length||x.abilities.length)).sort((a,b)=>weightedEvidence(b.bonuses)+abilityPoints(b.abilities)-weightedEvidence(a.bonuses)-abilityPoints(a.abilities)).slice(0,5);
 const targets=Object.values(learnedItems).map(x=>catalogueTarget(x,e.slot,level,owned)).filter(Boolean).sort((a,b)=>b.score-a.score||Number(b.x.level||0)-Number(a.x.level||0)).slice(0,6);
 plannerRecords=targets.map(x=>x.x);
 const index=d.equipment.filter((v,k)=>v.slot===e.slot&&k<plannerSlot).length;
 return '<div class="planner-equipped">'+artwork(e)+'<div><small>Equipped · '+esc(e.slot)+'</small><h3>'+esc(e.name)+'</h3><small>'+esc(source.source)+'</small></div></div><h3>Owned alternatives</h3>'+(candidates.length?candidates.map(x=>{const r=plannerReview(e,x);return '<div class="planner-option">'+artwork(x.i)+'<div><strong>'+esc(x.i.name)+'</strong><small class="'+r.cls+'">'+esc(r.label)+'</small><p>'+esc(r.reason)+'</p><small>'+esc([...x.bonuses.slice(0,3).map(v=>v.value+v.unit+' '+v.label),...x.abilities.slice(0,2).map(v=>v.line)].join(' · '))+'</small></div><button onclick="compare('+x.n+');compareTarget='+index+';render()">Compare</button></div>'}).join(''):'<p class="muted">No level-eligible owned alternative with resolved relevant effects. This does not establish that the equipped item is optimal.</p>')+'<h3>Catalogue targets</h3><label><input type="checkbox" '+(plannerFuture?'checked':'')+' onchange="plannerFuture=this.checked;plannerChoose(plannerSlot)"> Include future levels / unknown requirements</label><p class="muted">Base record leads, not verified upgrades or drop locations. Affixes and linked effects may be missing.</p>'+(targets.length?targets.map((r,n)=>'<div class="planner-option">'+artwork({name:r.x.name,fields:{basename:r.x.record}})+'<div><strong>'+esc(cleanGameName(r.x.name))+'</strong><small>Required level '+esc(r.x.level??'unknown')+'</small><p>'+esc(r.reasons.slice(0,3).map(x=>x.text).join(' · '))+'</p></div><button onclick="plannerInspect('+n+')">Inspect</button></div>').join(''):'<p>No matching indexed target found. Catalogue coverage may be incomplete.</p>');
}
function visualPlanner(d){
 if(!d.equipment.length)return '';
 plannerSlot=Math.min(plannerSlot,d.equipment.length-1);
 const order=['Head','Amulet','Medal','Shoulders','Chest','Off-hand','Hands','Belt','Weapon','Ring','Legs','Ring','Feet','Relic'];
 const remaining=d.equipment.map((e,j)=>({e,j})),sorted=[];
 for(const name of order){const i=remaining.findIndex(x=>x.e.slot===name);if(i>=0)sorted.push(remaining.splice(i,1)[0])}sorted.push(...remaining);
 return card('<h2>Equipment planner</h2><p class="muted">Select a slot to review owned gear and catalogue targets. No changes are made to your save.</p><div class="planner-layout"><div class="planner-slots">'+sorted.map(({e,j})=>'<button data-planner-slot="'+j+'" aria-pressed="'+(j===plannerSlot)+'" onclick="plannerChoose('+j+')">'+artwork(e)+'<small>'+esc(e.slot)+'</small><strong>'+esc(e.name)+'</strong></button>').join('')+'</div><div id="plannerPanel">'+plannerDetail(d)+'</div></div>');
}


function requirementReview(i,d){
 const t=cleanRolledText(i.rolledTooltip),rows=[];
 for(const key of ['Physique','Cunning','Spirit']){
 const m=t.match(new RegExp('Required '+key+':\\s*(\\d+)','i'));if(!m)continue;
 const raw=d.attributes?.[key.toLowerCase()],have=raw==null?NaN:Number(raw),need=Number(m[1]);
 rows.push({key,need,have:Number.isFinite(have)?have:null,blocked:Number.isFinite(have)&&have<need});
 }
 const level=actualRequirement(i);
 return {rows,blocked:rows.some(r=>r.blocked)||(level!=null&&level>Number(d.character.level))};
}
function requirementPanel(i,d){
 const r=requirementReview(i,d);
 return card('<h3>Equipment requirements</h3><strong class="'+(r.blocked?'bad':'hint')+'">'+(r.blocked?'Reported requirements not met':'Verify eligibility in game')+'</strong>'+r.rows.map(x=>'<div class="ledger-line"><span>'+x.key+'</span><b>'+esc(x.have??'Unknown')+' / '+x.need+'</b></div>').join('')+'<p class="muted">Current attributes include gear bonuses. Missing requirements and post-swap attributes are not verified.</p>');
}
function chooseJournalSkill(n){const x=S.data.skills?.[n];if(x){buildSkill=x.name;saveBuildProfile();switchTab('Build advice')}}
function skillLedger(d){
 const sources=new Map(),mastery=[];
 for(const e of d.equipment||[]){
 const src=equippedEvidenceSource(e);
 for(const r of comparisonMap(src.text).values()){
 if(r.scope!=='player'||r.unit||!/^to /i.test(r.label))continue;
 const name=r.label.slice(3),v={item:e.name,value:r.value,partial:src.partial};
 if(/^all skills/i.test(name)){mastery.push({...v,name});continue}
 const k=name.toLowerCase(),a=sources.get(k)||[];a.push(v);sources.set(k,a);
 }
 }
 const skills=Array.isArray(d.skills)?d.skills:[];
 const rows=skills.map((x,n)=>{const a=sources.get(String(x.name).toLowerCase())||[];return '<tr data-journal-skill="'+esc(x.name)+'" '+(journalSkillQuery&&!String(x.name).toLowerCase().includes(journalSkillQuery.toLowerCase())?'hidden':'')+'><td>'+esc(x.name)+'</td><td>'+esc(x.level??'Unknown')+'</td><td>'+(a.length?a.map(v=>'<div>+'+v.value+' · '+esc(v.item)+(v.partial?' (partial)':'')+'</div>').join(''):'Not resolved')+'</td><td><button onclick="chooseJournalSkill('+n+')">Focus build</button></td></tr>'}).join('');
 return card('<h2>Skill journal</h2><p class="muted">Saved skill levels and separate equipment evidence. The export does not establish whether levels include equipment, so they are not added together.</p><div class="scroll"><table class="delta-table"><thead><tr><th>Skill</th><th>Saved level</th><th>Direct gear evidence</th><th></th></tr></thead><tbody>'+rows+'</tbody></table></div><h3>Mastery-wide contributions</h3>'+(mastery.length?mastery.map(x=>'<div class="ledger-line"><span>'+esc(x.name+' · '+x.item)+'</span><b>+'+x.value+'</b></div>').join(''):'<p>No unambiguous mastery-wide bonuses resolved.</p>')+'<h3>Saved devotions</h3>'+(d.devotions||[]).map(x=>'<div class="ledger-line"><span>'+esc(x.name)+'</span><b>'+esc(x.stars??'Unknown')+' reported stars</b></div>').join('')+'<p class="muted">Effective ranks, caps and devotion effects remain unverified.</p>');
}
function progressKey(n){return 'dawndesk-progression-v1:'+String(n.config?.save||n.data?.character?.name||'')}
function historyRead(n){try{const a=JSON.parse(localStorage.getItem(progressKey(n))||'[]');return Array.isArray(a)?a:[]}catch(e){return []}}
function captureProgress(n){
 if(!n.updated||!/sync|ready|loaded/i.test(String(n.status||''))||/reading|error|failed|requested/i.test(String(n.status||''))||!n.data?.character)return;
 const d=n.data,a=historyRead(n),entry={at:n.updated,level:d.character.level,health:d.attributes?.health,oa:d.combat?.offensiveAbility,da:d.combat?.defensiveAbility,armour:d.combat?.armour?.rating,res:(d.resistances||[]).map(r=>[r.name,r.shown]),gear:(d.equipment||[]).map(e=>[e.slot,e.name,e.seed]),skills:(d.skills||[]).map(x=>[x.name,x.level])};
 const signature=x=>JSON.stringify({...x,at:null});
 if(a.length&&signature(a[0])===signature(entry))return;
 try{localStorage.setItem(progressKey(n),JSON.stringify([entry,...a].slice(0,100)))}catch(e){}
}
function progressionPanel(){
 const a=historyRead(S),now=a[0],old=a[1];if(!now)return card('<h2>Progression journal</h2><p>Waiting for a successful save sync.</p>');
 return card('<h2>Progression journal</h2><p class="muted">'+a.length+' distinct local snapshots. No earlier history inferred.</p>'+[['Level','level'],['Health','health'],['Offensive ability','oa'],['Defensive ability','da'],['Armour','armour']].map(([label,k])=>'<div class="ledger-line"><span>'+label+'</span><b>'+esc(now[k]??'Unknown')+(old&&typeof now[k]==='number'&&typeof old[k]==='number'?' · '+(now[k]-old[k]>=0?'+':'')+(now[k]-old[k]):'')+'</b></div>').join('')+'<details><summary>Recent snapshots</summary>'+a.slice(0,15).map(x=>'<div class="ledger-line"><span>'+esc(x.at)+'</span><b>Level '+esc(x.level)+'</b></div>').join('')+'</details><p class="muted">Stored in this browser; changes may reflect gear, buffs or progression.</p>');
}
function synergyPanel(d){
 const mechanics=d.equipment.flatMap(e=>abilityEvidence(comparisonText(e),buildSkill,buildDamage,buildFocus).map(m=>({...m,item:e.name})));
 return card('<h2>Build synergy review</h2>'+mechanics.map(m=>'<div class="mechanic-row"><small>'+esc(m.item+' · '+m.kind)+'</small>'+esc(m.line)+'</div>').join('')+'<p class="muted">Conversion ordering, set thresholds and resistance reduction stacking are not calculated.</p>');
}


let journalMetric='health',journalSkillQuery='';
function progressionChart(){
 const a=historyRead(S).slice().reverse(),metrics={health:'Health',oa:'Offensive ability',da:'Defensive ability',armour:'Armour',level:'Level'};
 const points=a.map((x,i)=>({i,v:x[journalMetric]})).filter(x=>typeof x.v==='number'&&Number.isFinite(x.v));
 let graphic='<p class="muted">Two distinct snapshots with this statistic are needed for a trend.</p>';
 if(points.length>1){
 const min=Math.min(...points.map(x=>x.v)),max=Math.max(...points.map(x=>x.v)),span=max-min||1;
 const coords=points.map(x=>[36+x.i/Math.max(1,a.length-1)*508,112-(x.v-min)/span*88]);
 graphic='<svg viewBox="0 0 580 144" role="img" aria-label="'+esc(metrics[journalMetric]+' across recorded snapshots')+'" style="width:100%;max-height:220px"><path d="M36 18V112H544" fill="none" stroke="#756344"/><polyline fill="none" stroke="#d7b777" stroke-width="2.5" points="'+coords.map(p=>p.join(',')).join(' ')+'"/>'+coords.map((p,i)=>'<circle cx="'+p[0]+'" cy="'+p[1]+'" r="3" fill="#d7b777"><title>'+esc(points[i].v)+'</title></circle>').join('')+'<text x="36" y="12" fill="#c8b38c" font-size="11">'+esc(max)+'</text><text x="36" y="133" fill="#c8b38c" font-size="11">'+esc(min)+'</text></svg>';
 }
 return card('<h2>Progression trends</h2><select aria-label="Progression statistic" onchange="journalMetric=this.value;render()">'+Object.entries(metrics).map(([k,v])=>'<option value="'+k+'" '+(k===journalMetric?'selected':'')+'>'+v+'</option>').join('')+'</select>'+graphic+'<p class="muted">Horizontal axis is snapshot order, not elapsed time. Changes can include gear and buff effects.</p>');
}
function setReferences(x){
 return [...new Set(Object.entries(x?.stats||{}).filter(([k,v])=>/^(itemSetName\d*|setName\d*|itemSet)$/i.test(k)&&typeof v==='string'&&v.trim()&&v!=='0').map(([k,v])=>v.trim().toLowerCase()))];
}
let setInspectRecords=[];
function inspectSetMember(n){const x=setInspectRecords[n];if(!x)return;++lookupGeneration;hideHover();const d=el('lootDialog');el('lootDialogBody').innerHTML=basePanel(x);if(!d.open)d.showModal();d.scrollTop=0;hydrateArt()}

function itemSetEvidence(i){
 const base=learnedRecord(i),key=String(i.fields?.basename||i.basename||'').toLowerCase();
 const raw=rawRecords(i.tooltip).find(r=>r.path.toLowerCase()===key);
 return [...new Set([...setReferences(base),...setReferences(raw?{stats:raw.fields}:null)])];
}
function setComparisonPanel(i,e){const r=setSwapReview(e,i);return r.before.length||r.after.length?card('<h3>Equipment set warning</h3><p>'+esc(r.ok?'No known set reference lost.':'Known set reference lost: '+r.lost.join(', '))+'</p><p class="muted">Actual set bonuses and thresholds remain unverified.</p>'):''}
function setSwapReview(current,next){
 const before=itemSetEvidence(current),after=itemSetEvidence(next);
 const lost=before.filter(r=>!after.includes(r));
 return {before,after,lost,ok:lost.length===0};
}
function setPlanEvidence(plan){
 const count=items=>{
 const groups=new Map();
 for(const i of items)for(const r of itemSetEvidence(i)){
 const key=String(i.fields?.basename||i.basename||'').toLowerCase();
 if(!key)continue;
 const a=groups.get(r)||new Set();a.add(key);groups.set(r,a);
 }
 return groups;
 };
 const before=count(plan.map(g=>g.e)),after=count(plan.map(g=>g.pick?.i||g.e));
 return [...new Set([...before.keys(),...after.keys()])].map(ref=>({ref,before:before.get(ref)?.size||0,after:after.get(ref)?.size||0}));
}
function setPlanPanel(plan){
 const rows=setPlanEvidence(plan);
 return '<h3>Set membership review</h3><p class="muted">Counts distinct indexed base records, not verified active set bonuses. Unknown memberships and set thresholds are not inferred.</p>'+(rows.length?rows.map(r=>'<div class="ledger-line"><span>'+esc(r.ref.split('/').pop())+'</span><b class="'+(r.after<r.before?'warn':r.after>r.before?'good':'')+'">'+r.before+' → '+r.after+'</b></div>').join(''):'<p>No exact set references resolved for this plan.</p>');
}
function transitionPanel(d,x){
 const changes=x.plan.filter(g=>g.pick),risk=x.plan.flatMap(g=>g.tradeoffs||[]),rows=[];
 if(x.type!==buildDamage)rows.push('Review existing pet conversion before adopting '+x.type+'. Keep your current focus until you have checked the replacement in game.');
 rows.push(changes.length?changes.length+' conservative owned gear candidates to compare individually. Recheck attributes, resistances and summon tooltips after each change.':'No conservative owned swaps resolved; keep existing equipment while investigating alternatives.');
 if(risk.length)rows.push('Review rejected alternatives separately; '+risk.length+' slot-level leads may sacrifice protected mechanics or require manual equipment pairing.');
 rows.push('Review relevant resistance reduction and minion innate damage before reallocating skills or devotions.');
 rows.push('Confirm campaign access and item tiers in Smart farming before pursuing unowned equipment.');
 return '<details><summary>Build transition checklist</summary>'+bullets(rows)+setPlanPanel(x.plan)+'<p class="muted">No automatic respec or save modification. This checklist does not validate mastery or affinity prerequisites.</p></details>';
}


let auxData=null,auxBusy=false,auxMessage='',auxKind='All',auxQuery='',auxPage=0,auxShown=[];
function auxReferences(x){
 const out=[];
 for(const [field,value] of Object.entries(x.fields||{})){
 for(const m of String(value).matchAll(/records\/[a-z0-9_./@%() -]+?\.dbr/gi)){
 const record=m[0].toLowerCase();if(record.includes('..'))continue;
 out.push({field,record});
 }}
 return out;
}
function auxLabel(x){return cleanGameName(x.fields?.itemNameTag||x.fields?.description||x.fields?.FileDescription||x.record.split('/').pop())}
function auxInspect(n){
 const x=auxShown[n];if(!x)return;
 const refs=auxReferences(x),d=el('lootDialog');++lookupGeneration;hideHover();
 el('lootDialogBody').innerHTML='<h2>'+esc(auxLabel(x))+'</h2><p>'+esc(x.kind+' · '+x.class)+'</p><small>'+esc(x.record)+'</small><p class="muted">Exact extracted fields, not a calculated equipped item or verified recipe.</p><h3>Linked records</h3>'+refs.map(r=>'<div class="ledger-line"><span>'+esc(r.field)+'</span><span>'+esc(cleanGameName(learnedItems[r.record]?.name||skillDB[r.record]?.name||r.record))+'</span></div>').join('')+pre(JSON.stringify(x.fields,null,2));
 if(!d.open)d.showModal();d.scrollTop=0;
}
function auxResults(){
 if(!auxData)return '<p role="status">'+esc(auxMessage||'Load recovered records to browse relics, sets and crafting tables.')+'</p>';
 const all=Object.values(auxData),q=auxQuery.toLowerCase();
 const rows=all.filter(x=>(auxKind==='All'||x.kind===auxKind)&&(!q||[auxLabel(x),x.record,x.class,...Object.values(x.fields||{})].some(v=>String(v).toLowerCase().includes(q))));
 const pages=Math.max(1,Math.ceil(rows.length/20));auxPage=Math.max(0,Math.min(auxPage,pages-1));auxShown=rows.slice(auxPage*20,auxPage*20+20);
 return '<p>'+rows.length+' matching / '+all.length+' recovered records</p><div class="filters"><button onclick="auxPage--;paintAux()" '+(auxPage===0?'disabled':'')+'>Previous</button><small>Page '+(auxPage+1)+' / '+pages+'</small><button onclick="auxPage++;paintAux()" '+(auxPage+1>=pages?'disabled':'')+'>Next</button></div>'+auxShown.map((x,n)=>{const refs=auxReferences(x),pets=refs.filter(r=>/petbonus|summon|conjure|skeleton|hellhound|familiar|blightfiend/i.test(r.record+' '+r.field));return '<div class="farm-card"><strong>'+esc(auxLabel(x))+'</strong><p class="muted">'+esc(x.kind+' · '+x.class)+'</p><small>'+refs.length+' linked references'+(pets.length?' · '+pets.length+' possible pet-related references':'')+'</small><div><button onclick="auxInspect('+n+')">Inspect fields</button></div></div>'}).join('')+'<p class="muted">Pet references are discovery leads, not verified pet scaling or upgrade scores.</p>';
}
function paintAux(){const p=el('auxResults');if(p)p.innerHTML=auxResults()}
async function loadAux(){if(auxBusy)return;auxBusy=true;auxMessage='Loading recovered records…';paintAux();try{const r=await fetch('/api/auxiliary-item-index');if(!r.ok)throw Error('Auxiliary records require desktop backend v0.74 or later.');const data=await r.json();if(!data||typeof data!=='object'||Array.isArray(data))throw Error('Unexpected auxiliary response');auxData=data;auxMessage='Loaded.'}catch(e){auxMessage=e.message}finally{auxBusy=false;paintAux();const p=el('setEvidenceBody');if(p)p.innerHTML=setEvidencePanel()}}

let recipeEvidence=null,recipePool='softcore',recipeFilter='All';
let recipeData=null,recipeStatus=null,recipeBusy=false,recipeStop=false,recipeMessage='',recipeQuery='',recipePage=0,recipeShown=[];
function recipeRefs(x){
 return auxReferences(x).filter(r=>r.record!==x.record);
}
function recipeName(x){return cleanGameName(x.fields?.itemNameTag||x.fields?.description||x.fields?.FileDescription||x.record.split('/').pop())}
function recipeLearning(record,evidence,pool){
 return Array.isArray(evidence?.known?.[pool])&&evidence.known[pool].includes(record)?'Known in copied '+pool+' formulas':'Unknown';
}
function craftingRecordKey(value){
 return typeof value==='string'&&/^records\/[a-z0-9_./@%&-]+\.dbr$/.test(value)&&!value.includes('..')&&!value.includes('//')?value:null;
}
function craftingStock(inventory){
 const stock=Object.create(null),unknown=new Set(),seen=new Set();
 for(const x of inventory||[]){
  if(!/^(Inventory bag|Shared stash tab|Personal stash tab) \d+$/.test(x.location||''))continue;
  const key=craftingRecordKey(String(x.fields?.basename||'').replace(/\\/g,'/').toLowerCase());
  if(!key)continue;
  const coordinate=JSON.stringify([x.location,x.index]);
  const raw=x.fields?.['stack-count'],n=typeof raw==='string'&&/^\d+$/.test(raw)?Number(raw):raw;
  if(!Number.isSafeInteger(x.index)||seen.has(coordinate)||!Number.isSafeInteger(n)||n<1){unknown.add(key);continue}
  seen.add(coordinate);stock[key]=(stock[key]||0)+n;
 }
 for(const key of unknown)delete stock[key];
 return {stock,unknown:[...unknown]};
}
function craftingPlan(recipes,root,batches,stock={},choices={},expand=false){
 if(!recipes||!craftingRecordKey(root)||!Number.isSafeInteger(batches)||batches<1||batches>100)return null;
 const byOutput=new Map(),remaining=new Map(),needed=new Map(),used=new Map(),steps=[],issues=[],alternatives=[],costs=[];
 const validCount=n=>Number.isSafeInteger(n)&&n>0&&n<=100000000;
 const direct=r=>Array.isArray(r?.output)&&r.output.length===1&&r.output[0].resolved===true&&craftingRecordKey(r.output[0].record)&&typeof r.output[0].kind==='string'&&!/loot|table|random/i.test(r.output[0].kind)&&!(r.forcedOutput||[]).length&&validCount(r.outputQuantity)?r.output[0].record:null;
 for(const [key,r] of Object.entries(recipes)){
  if(!craftingRecordKey(key)||r?.record!==key)continue;
  const output=direct(r);if(output){if(!byOutput.has(output))byOutput.set(output,[]);byOutput.get(output).push(key)}
 }
 for(const [key,n] of Object.entries(stock||{}))if(craftingRecordKey(key)&&validCount(n))remaining.set(key,n);
 const add=(map,key,n)=>{const v=(map.get(key)||0)+n;if(!validCount(v))throw Error('Quantity limit');map.set(key,v)};
 let visits=0;
 const recipe=(key,count,path)=>{
  if(++visits>1000||path.length>32)throw Error('Dependency limit');
  const r=recipes[key];if(!r||r.record!==key||!Array.isArray(r.ingredients)||!validCount(count)){issues.push('Invalid or missing recipe: '+key);return false}
  if(path.includes(key)){issues.push('Circular dependency: '+[...path,key].join(' → '));return false}
  const next=[...path,key];let ok=true;
  for(let i=0;i<r.ingredients.length;i++){
   const g=r.ingredients[i],id=key+'#'+i;
   if(!g||!validCount(g.quantity)||!Array.isArray(g.alternatives)||!g.alternatives.length||g.alternatives.some(v=>!craftingRecordKey(v))||!Array.isArray(g.missing)||g.missing.length){issues.push('Unresolved ingredient group: '+id);ok=false;continue}
   const options=[...new Set(g.alternatives)],qty=g.quantity*count;
   if(!validCount(qty))throw Error('Quantity limit');
   const item=options.length===1?options[0]:choices[id];
   if(options.length>1)alternatives.push({id,quantity:qty,options,selected:options.includes(item)?item:null});
   if(!options.includes(item)){issues.push('Select an alternative: '+id);ok=false;continue}
   const available=remaining.get(item)||0,take=Math.min(available,qty);
   if(take){remaining.set(item,available-take);add(used,item,take)}
   const short=qty-take;if(!short)continue;
   const producers=byOutput.get(item)||[];
   if(expand&&producers.length===1){
    const producer=producers[0],p=recipes[producer],runs=Math.ceil(short/p.outputQuantity);
    if(recipe(producer,runs,next)){const spare=runs*p.outputQuantity-short;if(spare)add(remaining,item,spare)}
    else ok=false;
   }else{
    add(needed,item,short);
    if(expand&&producers.length>1){issues.push('Multiple possible recipes; acquire directly or choose outside this plan: '+item);ok=false}
   }
  }
  const raw=r.craftingCostRaw,price=typeof raw==='string'&&/^\d+$/.test(raw)?Number(raw):raw;
  costs.push(Number.isSafeInteger(price)&&price>=0&&Number.isSafeInteger(price*count)?price*count:null);
  steps.push({record:key,batches:count,output:direct(r),outputQuantity:r.outputQuantity??null});
  return ok;
 };
 try{
  const ok=recipe(root,batches,[]);
  const rootOutput=direct(recipes[root]);
  if(!rootOutput)issues.push('Exact output is not established; requirements only.');
  const total=costs.reduce((n,v)=>n+(v??0),0);
  return {needed:[...needed].map(([record,quantity])=>({record,quantity})),used:[...used].map(([record,quantity])=>({record,quantity})),steps,issues,alternatives,cost:costs.some(v=>v===null)||!Number.isSafeInteger(total)?null:total,complete:ok&&!!rootOutput&&!issues.length,verified:false};
 }catch(e){return {needed:[],used:[],steps:[],issues:[String(e.message)],alternatives:[],cost:null,complete:false,verified:false}}
}
let craftRecipe=null,craftChoices=Object.create(null);
function craftLabel(key){return cleanGameName(learnedItems[key]?.name||auxData?.[key]?.fields?.itemNameTag||key.split('/').pop())}
function craftPlannerMarkup(record){
 if(!recipeEvidence?.recipes?.[record])return '';
 craftRecipe=record;craftChoices=Object.create(null);
 return '<details><summary>Material planner (experimental)</summary><p>Choose recipe batches. Stock is counted only from explicitly reported stack quantities in bag/stash entries; missing counts are unknown. Nested expansion uses unique direct-output recipes only, regardless of learning status. No automatic crafting.</p><label>Recipe batches<input id="craftBatches" type="number" min="1" max="100" value="1" oninput="clearCraftPlan()"></label><label><input id="craftStock" type="checkbox" onchange="clearCraftPlan()"> Use reported bag/stash quantities (confirm matching save pool)</label><label><input id="craftExpand" type="checkbox" onchange="clearCraftPlan()"> Expand unique intermediate recipes</label><button onclick="runCraftPlan()">Calculate materials</button><div id="craftResult" role="status"></div></details>';
}
function clearCraftPlan(){const n=el('craftResult');if(n)n.textContent='Inputs changed; calculate again.'}
function runCraftPlan(){
 const n=el('craftResult');if(!n||!craftRecipe)return;
 const stock=el('craftStock').checked?craftingStock(S?.inventory):{stock:{},unknown:[]};
 const p=craftingPlan(recipeEvidence?.recipes,craftRecipe,Number(el('craftBatches').value),stock.stock,craftChoices,el('craftExpand').checked);
 if(!p){n.textContent='Enter valid recipe batches.';return}
 const rows=(items,trace=false)=>items.map(x=>'<div class="ledger-line"><span>'+esc(craftLabel(x.record))+'<small>'+esc(x.record)+'</small></span><span>×'+x.quantity+'</span></div>'+(trace?farmGraphControl(x.record):'')).join('')||'<p>None in this calculation.</p>';
 n.innerHTML='<p><strong>'+esc(p.complete?'Resolved material scenario':'Partial material scenario')+'</strong> · not verified craftability</p><h3>Materials to obtain (after reported stock)</h3>'+rows(p.needed,true)+'<h3>Reported stock allocated</h3>'+rows(p.used)+'<p>Raw recipe cost subtotal: '+esc(String(p.cost??'Unknown'))+'</p><h3>Recipe steps</h3>'+p.steps.map(x=>'<p>'+esc(recipeEvidence.recipes[x.record]?.name||x.record)+' ×'+x.batches+' · '+esc(recipeLearning(x.record,recipeEvidence,recipePool))+'</p>').join('')+p.alternatives.map((x,i)=>'<label>Alternative for '+esc(x.id)+'<select data-choice="'+i+'"><option value="">Choose one</option>'+x.options.map(v=>'<option value="'+esc(v)+'" '+(x.selected===v?'selected':'')+'>'+esc(craftLabel(v))+'</option>').join('')+'</select></label>').join('')+p.issues.map(x=>'<p class="muted">'+esc(x)+'</p>').join('')+(stock.unknown.length?'<p>Some reported stack counts are missing or ambiguous; excluded from usable stock.</p>':'')+'<p>Unreported materials are not proven absent. Costs and shortages are conditional on this plan.</p>';
 if(p.complete&&p.needed.length&&!mobileMode()){
 const context={identity:farmMaterialKey(),recipe:craftRecipe,pool:recipePool,batches:Number(el('craftBatches').value),stockUsed:el('craftStock').checked,expanded:el('craftExpand').checked};
 const button=document.createElement('button'),msg=document.createElement('p');button.type='button';button.textContent='Save missing materials to Smart Farming';msg.setAttribute('role','status');
 button.addEventListener('click',()=>{msg.textContent=farmSaveMaterials(p,context)});n.append(button,msg);
 }
 n.querySelectorAll('[data-choice]').forEach(node=>node.addEventListener('change',()=>{craftChoices[p.alternatives[Number(node.dataset.choice)].id]=node.value;runCraftPlan()}));
}
function recipeGraphMarkup(record,evidence){
 const g=evidence?.recipes?.[record];if(!g||g.record!==record)return '<p class="muted">Structured recipe evidence unavailable.</p>';
 const show=x=>esc(String(x??'Unknown'));
 const refs=rows=>(Array.isArray(rows)?rows:[]).map(r=>'<p>'+show(r.record)+' · '+show(r.kind)+(r.resolved===false?' · unresolved':'')+'</p>').join('')||'<p>Not established</p>';
 return '<h3>Indexed output</h3>'+refs(g.output)+'<h3>Forced output references</h3>'+refs(g.forcedOutput)+'<p>Output quantity: '+show(g.outputQuantity)+' · Raw crafting cost: '+show(g.craftingCostRaw)+'</p><details><summary>Structured ingredient and recipe evidence</summary>'+pre(JSON.stringify(g,null,2))+'</details><p class="muted">Random outputs and alternative ingredients are not guaranteed. No crafting eligibility inferred.</p>';
}
function recipeResult(){
 if(!recipeData)return '<p class="muted">Load the existing blueprint index, or build it if empty.</p>';
 const q=recipeQuery.trim().toLowerCase(),rows=Object.values(recipeData).filter(x=>(recipeFilter==='All'||(recipeFilter==='Known')===(recipeLearning(x.record,recipeEvidence,recipePool)!=='Unknown'))&&[recipeName(x),x.record,...recipeRefs(x).map(r=>r.field+' '+r.record+' '+(learnedItems[r.record]?.name||''))].some(v=>String(v).toLowerCase().includes(q)));
 const pages=Math.max(1,Math.ceil(rows.length/20));recipePage=Math.min(Math.max(recipePage,0),pages-1);recipeShown=rows.slice(recipePage*20,recipePage*20+20);
 return '<p>'+rows.length+' matching blueprints</p><div class="filters"><button onclick="recipePage--;paintRecipes()" '+(recipePage===0?'disabled':'')+'>Previous</button><small>'+ (recipePage+1)+' / '+pages+'</small><button onclick="recipePage++;paintRecipes()" '+(recipePage+1>=pages?'disabled':'')+'>Next</button></div>'+recipeShown.map((x,n)=>'<div class="farm-card"><strong>'+esc(recipeName(x))+'</strong><p class="muted">'+esc(x.class)+' · '+recipeRefs(x).length+' linked records · '+esc(recipeLearning(x.record,recipeEvidence,recipePool))+'</p><button onclick="recipeInspect('+n+')">Inspect blueprint</button></div>').join('');
}
function recipeInspect(n){
 const x=recipeShown[n];if(!x)return;const dlg=el('lootDialog');++lookupGeneration;hideHover();
 el('lootDialogBody').innerHTML='<h2>'+esc(recipeName(x))+'</h2><p class="muted">Extracted blueprint fields. Crafting eligibility requires validation.</p><p>'+esc(recipeLearning(x.record,recipeEvidence,recipePool))+'</p>'+recipeGraphMarkup(x.record,recipeEvidence)+farmGraphControl(x.record)+craftPlannerMarkup(x.record)+recipeRefs(x).map(r=>'<div class="ledger-line"><span>'+esc(r.field)+'</span><span>'+esc(cleanGameName(learnedItems[r.record]?.name||auxData?.[r.record]?.fields?.itemNameTag||r.record))+'</span></div>').join('')+'<details><summary>Original fields</summary>'+pre(JSON.stringify(x.fields,null,2))+'</details>';
 if(!dlg.open)dlg.showModal();dlg.scrollTop=0;
}
function paintRecipes(){
 const p=el('recipeProgress'),list=el('recipeResults'),d=recipeStatus;
 if(p)p.innerHTML=(d?'<p>'+d.resolved+' indexed · '+d.remaining+' pending · '+d.failed+' failed</p><progress max="'+(d.total||1)+'" value="'+(d.resolved+d.failed)+'"></progress>':'')+'<p role="status">'+esc(recipeMessage)+'</p>';
 if(list)list.innerHTML=recipeResult();
 for(const id of ['recipeBuild','recipeRetry','recipeRefresh']){const b=el(id);if(b)b.disabled=recipeBusy||skillBusy||bulkRunning}
 const pause=el('recipePause');if(pause)pause.disabled=!recipeBusy;
}
async function refreshRecipes(){
 const a=await fetch('/api/blueprint-status'),b=await fetch('/api/blueprint-index');if(!a.ok||!b.ok)throw Error('Restart with backend v0.77 to access blueprints.');
 recipeStatus=await a.json();recipeData=await b.json();recipeEvidence=null;try{const e=await fetch('/api/blueprint-evidence');if(e.ok){const x=await e.json();if(x.schema===1)recipeEvidence=x}}catch{}paintRecipes();
}
async function runRecipes(mode){
 if(recipeBusy||skillBusy||bulkRunning||skillArtBusy||nativeBusy||mobileMode())return;
 recipeBusy=true;recipeStop=false;recipeMessage='Reading blueprint index…';paintRecipes();
 try{
 if(mode==='retry')await skillRequest('/api/blueprint-retry');
 await refreshRecipes();
 if(mode!=='refresh'){
 while(!recipeStop&&recipeStatus.remaining>0){
 const before=recipeStatus.remaining;recipeMessage='Extracting next 50 blueprint records…';paintRecipes();
 recipeStatus=await skillRequest('/api/blueprint-resolve');
 if(recipeStatus.remaining>=before)throw Error('No blueprint progress; inspect blueprint-diagnostic.txt.');
 }
 await refreshRecipes();
 }
 recipeMessage=recipeStop?'Paused at saved checkpoint.':'Blueprint index refreshed.';
 }catch(e){recipeMessage=e.message}finally{recipeBusy=false;paintRecipes()}
}
function recipePanel(){if(mobileMode())return '';return card('<h2>Crafting blueprint library</h2><p>Independent extraction. Existing equipment and skill caches are unchanged. Pause other indexing and artwork extraction first.</p><div class="filters"><button id="recipeRefresh" onclick="runRecipes(\'refresh\')">Load / refresh</button><button id="recipeBuild" onclick="runRecipes(\'build\')">Build / resume blueprints</button><button id="recipePause" onclick="recipeStop=true">Pause</button><button id="recipeRetry" onclick="runRecipes(\'retry\')">Retry failed</button></div><div id="recipeProgress"></div><p>Learning status is from copied formula evidence only. Select the matching save pool; unlisted records remain unknown.</p><div class="filters"><select aria-label="Formula pool" onchange="recipePool=this.value;recipePage=0;paintRecipes()">'+opts(['softcore','hardcore'],recipePool)+'</select><select aria-label="Learning evidence" onchange="recipeFilter=this.value;recipePage=0;paintRecipes()">'+opts(['All','Known','Unknown'],recipeFilter)+'</select></div><input id="recipeSearch" value="'+esc(recipeQuery)+'" placeholder="Search blueprint or linked record" oninput="recipeQuery=this.value;recipePage=0;paintRecipes()"><div id="recipeResults">'+recipeResult()+'</div>')}
function setEvidencePanel(){
 if(!auxData)return '<p>Load recovered auxiliary records in Catalogue to inspect set definitions.</p>';
 const sets=Object.values(auxData).filter(x=>x.kind==='set'),equipped=new Set((S.data.equipment||[]).map(e=>String(e.basename||e.fields?.basename||'').toLowerCase())),owned=new Set((S.inventory||[]).map(i=>String(i.fields?.basename||'').toLowerCase()));
 return sets.map(x=>{
 const members=[...new Set(auxReferences(x).filter(r=>/^records\/items\//.test(r.record)&&learnedItems[r.record]&&setReferences(learnedItems[r.record]).includes(x.record)).map(r=>r.record).concat(Object.values(learnedItems).filter(i=>setReferences(i).includes(x.record)).map(i=>i.record)))];
 const fields=Object.entries(x.fields||{}).filter(([k])=>/bonus|setSize|setCount|itemCount|pieces|threshold/i.test(k));
 return '<details><summary>'+esc(auxLabel(x))+' · '+members.filter(k=>equipped.has(k)).length+' equipped / '+members.length+' linked members</summary>'+members.map(k=>'<div class="ledger-line"><span>'+esc(cleanGameName(learnedItems[k]?.name||k))+'</span><small>'+ (equipped.has(k)?'Equipped':owned.has(k)?'Owned':'Not detected')+'</small></div>').join('')+'<h4>Possible bonus definition fields</h4>'+pre(JSON.stringify(Object.fromEntries(fields),null,2))+'<p class="muted">Counts refer only to corroborated member records. Field semantics and bonus thresholds remain unverified.</p></details>';
 }).join('')||'<p>No set definitions extracted.</p>';
}
function setEvidenceCard(){return mobileMode()?'':card('<h2>Set completion evidence</h2><p>Inspect extracted definitions and exact indexed member references.</p><div id="setEvidenceBody">'+setEvidencePanel()+'</div>')}

function auxPanel(){if(mobileMode())return '';return card('<h2>Relics, sets & crafting references</h2><p>Browse the separate auxiliary database without repeating extraction.</p><div class="filters"><button onclick="loadAux()">Load / refresh records</button><select onchange="auxKind=this.value;auxPage=0;paintAux()">'+opts(['All','relic','set','loot table'],auxKind)+'</select><input id="auxSearch" value="'+esc(auxQuery)+'" placeholder="Search names, abilities or linked items" oninput="auxQuery=this.value;auxPage=0;paintAux()"></div><div id="auxResults">'+auxResults()+'</div>')}
function auxSetFields(ref){
 const x=auxData?.[ref];if(!x||x.kind!=='set')return '';
 return '<details><summary>Extracted set definition</summary>'+pre(JSON.stringify(x.fields,null,2))+'<p class="muted">Raw definition only; active bonus thresholds are not yet interpreted.</p></details>';
}

function setJournal(d){
 const all=Object.values(learnedItems),byRef=new Map(),equipped=new Set(d.equipment.map(e=>String(e.basename||e.fields?.basename||'').toLowerCase()).filter(Boolean));
 const owned=new Set((S.inventory||[]).map(i=>String(i.fields?.basename||'').toLowerCase()).filter(Boolean));
 for(const x of all)for(const ref of setReferences(x)){const a=byRef.get(ref)||[];a.push(x);byRef.set(ref,a)}
 setInspectRecords=[];
 const groups=[...byRef].filter(([r,a])=>a.some(x=>equipped.has(String(x.record).toLowerCase())||owned.has(String(x.record).toLowerCase()))).slice(0,30);
 return card('<h2>Equipment set references</h2><p class="muted">Exact shared database references only; set names, required piece counts and bonuses are not inferred.</p>'+(groups.length?groups.map(([ref,a])=>'<details><summary>'+a.filter(x=>equipped.has(String(x.record).toLowerCase())).length+' equipped / '+a.length+' indexed member records</summary><small>'+esc(ref)+'</small>'+a.map(x=>{const n=setInspectRecords.push(x)-1,k=String(x.record).toLowerCase();return '<div class="planner-option">'+artwork({name:x.name,fields:{basename:x.record}})+'<div><strong>'+esc(cleanGameName(x.name))+'</strong><small>'+(equipped.has(k)?'Equipped':owned.has(k)?'Owned base item':'Catalogue record')+'</small></div><button onclick="inspectSetMember('+n+')">Inspect</button></div>'}).join('')+'</details>').join(''):'<p>No shared set reference found for indexed owned gear. This does not rule out set membership.</p>'));
}
function journalSkillFilter(v){journalSkillQuery=v;document.querySelectorAll('[data-journal-skill]').forEach(r=>r.hidden=!r.dataset.journalSkill.toLowerCase().includes(v.toLowerCase()))}
function skillQuickControls(d){
 return card('<h2>Mastery overview</h2><div class="readiness">'+(d.character.masteries||[]).map(m=>'<div><b>'+esc(m.level??'—')+'</b><small>'+esc(m.name)+'</small></div>').join('')+'<div><b>'+esc(d.character.unspent?.skill??'—')+'</b><small>Unspent skill points</small></div></div><label for="journalSkillSearch">Find a saved skill</label><input id="journalSkillSearch" value="'+esc(journalSkillQuery)+'" oninput="journalSkillFilter(this.value)" placeholder="Search skills…"><p class="muted">Saved skills only; this is not a full mastery tree.</p>');
}


let skillDB={},skillDBStatus=null,skillBusy=false,skillStop=false,skillMessage='',skillSearch='',skillPage=0,skillVisible=[];
let skillRefreshTask=null,skillRefreshAt=0;
async function refreshSkillDB(force=false){
 if(skillRefreshTask)return skillRefreshTask;
 if(!force&&!skillBusy&&Date.now()-skillRefreshAt<30000){paintSkills();return}
 skillRefreshTask=(async()=>{
 const q=await fetch('/api/skill-status');if(!q.ok)throw Error('Skill status unavailable.');
 const status=await q.json();
 if(force||!Object.keys(skillDB).length||status.resolved!==skillDBStatus?.resolved){
 const r=await fetch('/api/skill-index');if(!r.ok)throw Error('Backend v0.45 required. Restart DawnDesk and approve the update.');
 skillDB=await r.json();
 }
 skillDBStatus=status;skillRefreshAt=Date.now();paintSkills();
 })();
 try{await skillRefreshTask}finally{skillRefreshTask=null}
}
function paintSkills(){
 const p=el('skillDbProgress'),list=el('skillDbResults');if(!p||!list)return;
 const d=skillDBStatus||{total:0,resolved:0,remaining:0,failed:0};
 p.innerHTML='<p>'+d.resolved+' resolved · '+d.remaining+' remaining · '+d.failed+' failed</p><progress max="'+(d.total||1)+'" value="'+(d.resolved+d.failed)+'"></progress><p role="status">'+esc(skillMessage)+'</p>';
 for(const id of ['skillDiscover','skillBuild','skillRetry']){const b=el(id);if(b)b.disabled=skillBusy||bulkRunning||recipeBusy}
 const pause=el('skillPause');if(pause)pause.disabled=!skillBusy;
 const query=skillSearch.toLowerCase().trim();
 const rows=Object.values(skillDB).filter(x=>[x.name,x.record,x.kind].some(v=>String(v||'').toLowerCase().includes(query))).sort((a,b)=>String(a.name).localeCompare(String(b.name)));
 const pages=Math.max(1,Math.ceil(rows.length/40));skillPage=Math.max(0,Math.min(skillPage,pages-1));skillVisible=rows.slice(skillPage*40,skillPage*40+40);
 list.innerHTML='<div class="library-pager"><button onclick="skillPage--;paintSkills()" '+(!skillPage?'disabled':'')+'>Previous</button><span>'+rows.length+' records · '+(skillPage+1)+' / '+pages+'</span><button onclick="skillPage++;paintSkills()" '+(skillPage>=pages-1?'disabled':'')+'>Next</button></div>'+skillVisible.map((x,n)=>'<div class="ledger-line"><span>'+iconForSkill(x)+esc(x.name)+'<small> · '+esc(x.kind||'Unclassified')+'</small></span><button onclick="inspectSkillRecord('+n+')">Inspect</button></div>').join('');
}
function inspectSkillRecord(n){
 const x=skillVisible[n];if(!x)return;++lookupGeneration;hideHover();
 const fields=x.fields||{},stats=Object.entries(fields).filter(([k,v])=>/^(skill|offensive|defensive|conversion|summon|spawn|pet)/i.test(k)&&/^-?\d+(?:\.\d+)?(?:[;,]\s*-?\d+(?:\.\d+)?)*$/.test(String(v)));
 const dlg=el('lootDialog');el('lootDialogBody').innerHTML='<h2>'+esc(x.name)+'</h2><p class="muted">Base record fields, not effective character skill values. Rank arrays and references require interpretation.</p>'+statTable(stats.map(([k,v])=>({label:libraryStatLabel(k),value:v})))+'<details><summary>Original record fields</summary>'+pre(JSON.stringify(fields,null,2))+'</details>';if(!dlg.open)dlg.showModal();dlg.scrollTop=0;
}
async function skillRequest(path){const r=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});if(!r.ok)throw Error('Backend v0.45 required (HTTP '+r.status+').');const d=await r.json();if(!d.ok)throw Error(d.message);return d}
async function runSkillDB(mode){
 if(skillBusy||bulkRunning||recipeBusy)return;skillBusy=true;skillStop=false;skillMessage='Preparing game database…';paintSkills();
 try{
 if(mode==='discover'){skillDBStatus=await skillRequest('/api/skill-discover');skillMessage='Discovery checkpoint saved.'}
 else{if(mode==='retry')skillDBStatus=await skillRequest('/api/skill-retry');await refreshSkillDB();if(!skillDBStatus.total)throw Error('Discover skill records first.');
 while(!skillStop&&skillDBStatus.remaining>0){const before=skillDBStatus.remaining;skillMessage='Resolving next 100 skill records…';paintSkills();skillDBStatus=await skillRequest('/api/skill-resolve');await refreshSkillDB(true);if(skillDBStatus.remaining>=before)throw Error('No progress; inspect skill-diagnostic.txt.')}
 skillMessage=skillStop?'Paused at saved checkpoint.':'Discovered skill records processed.'}
 await refreshSkillDB(true);await loadItemIndex();
 }catch(e){skillMessage=e.message}finally{skillBusy=false;paintSkills()}
}
/*__DAWNDESK_COMBAT_SOURCE__*/function skillDatabasePanel(){return card('<h2>Local skill database</h2><p class="muted">Discover and index game skill records. Pause item indexing first. Records include internal effects and are not necessarily selectable mastery skills.</p><div class="filters"><button id="skillDiscover" onclick="runSkillDB(\'discover\')">Discover skills</button><button id="skillBuild" onclick="runSkillDB(\'build\')">Build / resume</button><button id="skillPause" onclick="skillStop=true;skillMessage=\'Pausing after current batch…\';paintSkills()">Pause</button><button id="skillRetry" onclick="runSkillDB(\'retry\')">Retry failed</button></div><div id="skillDbProgress"></div><input id="skillDbSearch" value="'+esc(skillSearch)+'" placeholder="Search skill names and records" oninput="skillSearch=this.value;skillPage=0;paintSkills()"><div id="skillDbResults"></div>')}
function lootStorageKey(who){return 'dawndesk-loot-v1:'+who}
function persistLoot(){try{if(lootBaseline)localStorage.setItem(lootStorageKey(lootCharacter),JSON.stringify({baseline:[...lootBaseline],events:lootEvents}))}catch(e){}}
function restoreLoot(who){try{const a=JSON.parse(localStorage.getItem(lootStorageKey(who))||'null');if(a&&Array.isArray(a.baseline)&&Array.isArray(a.events)){lootBaseline=new Map(a.baseline);lootEvents=a.events.slice(0,100);lootCharacter=who;return}}catch(e){}lootBaseline=null;lootEvents=[];lootCharacter=who}


function nativeSkillGroups(d){
 const names=new Set((d.character.masteries||[]).map(m=>m.name.toLowerCase())),out=[];
 for(const [key,value] of Object.entries(d.sections||{})){
 const mastery=key.match(/^(.+?)\s*\(\d+\)$/);if(!mastery||!names.has(mastery[1].toLowerCase())||typeof value!=='string')continue;
 const skills=[];let current=null;
 for(const raw of value.split(/\r?\n/)){
 const m=raw.trim().match(/^(.+?)\s+(\d+)\/(\d+)(?:\s+\(\+(\d+)\s+from gear\))?\s*$/i);
 if(m){current={name:m[1],rank:Number(m[2]),normalMax:Number(m[3]),gear:m[4]===undefined?null:Number(m[4]),lines:[]};skills.push(current)}
 else if(current&&raw.trim())current.lines.push(raw);
 }
 if(skills.length)out.push({name:mastery[1],skills});
 }
 return out;
}
function nativeDevotions(d){
 const out=[];
 for(const [key,value] of Object.entries(d.sections||{})){
 const m=key.match(/^(.+?)\s+(\d+)\/(\d+)\s+stars(?:\s+\(complete\))?$/i);
 if(m&&typeof value==='string')out.push({name:m[1].trim(),stars:Number(m[2]),max:Number(m[3]),lines:value.split(/\r?\n/).filter(l=>l.trim())});
 }
 // Native constellation headings are authoritative for the displayed tally.
 // Structured proc entries are evidence of an allocation, not a proc level.
 const crook=out.filter(x=>/^Shepherd['’]s Crook$/i.test(x.name));
 const calls=out.filter(x=>/^Shepherd['’]s Call$/i.test(x.name));
 if(crook.length===1&&calls.length===1&&crook[0].stars===4&&calls[0].stars===1&&calls[0].max===1&&(crook[0].max===4||crook[0].max===5)){
 const x=crook[0],call=calls[0];
 x.stars=5;x.max=5;x.lines=[...x.lines,...call.lines];x.splitAllocation=true;x.procRank=null;
 return out.filter(v=>v!==call);
 }
 return out;
}
function reportEffects(lines){
 const out=[];let pet=false,anchor=-1;
 for(const raw of lines){
 const l=raw.trim(),n=raw.search(/\S/);if(!l)continue;
 if(/^Bonus to All Pets$/i.test(l)){pet=true;anchor=n;continue}
 if(pet&&n<=anchor)pet=false;
 out.push({text:l,pet,rr:!!rrCategory(l),summon:/summon limit|^[+-]?\d+\s+summon$/i.test(l)});
 }
 return out;
}
function reportedEffectList(lines){
 return reportEffects(lines).map(x=>'<div class="native-effect '+(x.pet?'pet-effect':'')+'">'+(x.pet?'<small>PET</small> ':'')+esc(x.text)+'</div>').join('');
}
let nativeSkillSelection=[];
function focusNativeSkill(n){const x=nativeSkillSelection[n];if(!x)return;buildSkill=x.name;saveBuildProfile();switchTab('Build advice')}

let skillAtlasSelection=[],skillAtlasCache=null;
function skillAtlasIndex(){
 if(skillAtlasCache?.source===skillDB)return skillAtlasCache;
 const names=new Map();
 for(const x of Object.values(skillDB)){
 const n=cleanGameName(x.name).toLowerCase();
 if(!n||!x.named)continue;
 const a=names.get(n)||[];a.push(x);names.set(n,a);
 }
 return skillAtlasCache={source:skillDB,names};
}
function atlasInspect(n){
 const x=skillAtlasSelection[n];if(!x)return;
 ++lookupGeneration;hideHover();const dlg=el('lootDialog');
 el('lootDialogBody').innerHTML='<h2>'+esc(x.name)+'</h2>'+iconForSkill(x)+'<p class="muted">Exact name match to an indexed game record. Raw rank arrays do not establish effective ranks or prerequisites.</p>'+pre(JSON.stringify(x.fields||{},null,2));
 if(!dlg.open)dlg.showModal();dlg.scrollTop=0;
}
// Batch 23.1: read-only audited discovery, never a legal allocation graph.
const masteryDiscoverySHA='8545c3e6f66d9ae5ae2ea8f5d36facbd3f5fe9a603cc8b59e6b1af83b2a7b136';
const masteryDiscoveryCommit='c80f022864b2eca65d6fef81bedb7c8e6b839522';
const masteryExpected=[['Soldier',33],['Demolitionist',36],['Occultist',31],['Nightblade',34],['Arcanist',31],['Shaman',31],['Inquisitor',34],['Necromancer',32],['Oathkeeper',32],['Berserker',39]];
function masteryRecordId(v){
 return typeof v==='string'&&v.length<=250&&/^records\/(?:skills|ui\/skills)\/[a-z0-9_./@% ()&-]+\.dbr$/.test(v)&&!v.split('/').some(x=>!x||x==='.'||x==='..')?v:null;
}
function masteryDiscoveryRecord(x){
 if(!x||!masteryRecordId(x.id)||!['base','gdx1','gdx2','gdx3'].includes(x.layer)||typeof x.display!=='string'||x.display.length>160||typeof x.class!=='string'||x.class.length>100||!/^([a-f0-9]{64})$/.test(x.rawRecordHash||''))return null;
 return {id:x.id,display:x.display,layer:x.layer,class:x.class,hash:x.rawRecordHash};
}
function masteryRawInt(v,max=1000){return Number.isInteger(v)&&v>=0&&v<=max?v:null}
function masteryDiscoveryRow(row){
 const root=masteryDiscoveryRecord(row?.root);
 if(!root||root.id!==row.skillId||!root.id.startsWith('records/skills/')||!Number.isSafeInteger(row.listSlot)||row.listSlot<1||row.listSlot>200||!Array.isArray(row.classPanelButtons)||row.classPanelButtons.length>8||!Array.isArray(row.linkedFieldEvidence)||!row.linkedFieldEvidence.length||row.linkedFieldEvidence.length>16)return null;
 const buttons=[];
 for(const x of row.classPanelButtons){const v=masteryDiscoveryRecord(x);if(!v||!v.id.startsWith('records/ui/skills/')||masteryRawInt(x.x,10000)===null||masteryRawInt(x.y,10000)===null)return null;buttons.push({...v,x:x.x,y:x.y})}
 const ids=new Set(),links=[];
 for(const x of row.linkedFieldEvidence){
  const v=masteryDiscoveryRecord(x);if(!v||!v.id.startsWith('records/skills/')||ids.has(v.id)||!x.candidateLinks||typeof x.candidateLinks!=='object'||Array.isArray(x.candidateLinks))return null;
  ids.add(v.id);const references=[];
  for(const [field,target] of Object.entries(x.candidateLinks)){
   if(!['buffSkillName','petSkillName'].includes(field)||!masteryRecordId(target)||!target.startsWith('records/skills/'))return null;
   references.push({field,target});
  }
  links.push({...v,references,normalCapRaw:masteryRawInt(x.normalCapRaw),ultimateCapRaw:masteryRawInt(x.ultimateCapRaw),milestoneTierRaw:masteryRawInt(x.milestoneTierRaw),masteryLevelRequiredRaw:masteryRawInt(x.masteryLevelRequiredRaw)});
 }
 const cap=links.find(x=>x.id===row.capEvidenceCandidateId);
 if(!ids.has(root.id)||!cap||cap.normalCapRaw===null)return null;
 // Never accept claimed prerequisite or first-rank verification in a discovery import.
 return {id:root.id,slot:row.listSlot,root,buttons,links,cap,name:cap.display&&!/\.dbr$/i.test(cap.display)?cap.display:root.display,rawTreeLevel:typeof row.skillLevelSlotRaw==='string'?row.skillLevelSlotRaw.slice(0,32):null,requiredMasteryPoints:null,prerequisiteSkillIds:null,firstRankLegalVerified:false};
}
function masteryDiscoveryParse(data){
 if(!data||data.schema!==1||data.candidate!==masteryDiscoveryCommit||data.masteryCount!==10||!Array.isArray(data.masteries)||data.masteries.length!==10)throw Error('Unsupported discovery identity or schema.');
 const groups=[],seen=new Set();
 for(const [i,[name,count]] of masteryExpected.entries()){
  const matches=data.masteries.filter(x=>x?.mastery===name);
  if(matches.length!==1||!Array.isArray(matches[0].rows)||matches[0].rows.length!==count)throw Error('Missing or ambiguous '+name+' tree.');
  const m=matches[0],prefix='records/skills/playerclass'+String(i+1).padStart(2,'0')+'/',training=masteryDiscoveryRecord(m.masteryTraining),tree=masteryDiscoveryRecord(m.tree);
  if(!training||!tree||!training.id.startsWith(prefix)||!tree.id.startsWith(prefix))throw Error('Invalid '+name+' tree identity.');
  const rows=[],slots=new Set(),byId=new Map();let panelRows=0;
  for(const raw of m.rows){
   const row=masteryDiscoveryRow(raw);
   if(!row||!row.id.startsWith(prefix)||slots.has(row.slot))throw Error('Invalid or duplicate '+name+' tree slot.');
   slots.add(row.slot);if(row.buttons.length===1)panelRows++;
   const existing=byId.get(row.id);
   const signature=JSON.stringify({...row,slot:null});
   if(existing){
    if(existing.signature!==signature)throw Error('Conflicting repeated '+name+' tree identity.');
    existing.row.slots.push(row.slot);
   }else{
    if(seen.has(row.id))throw Error('Cross-mastery identity conflict.');
    seen.add(row.id);row.slots=[row.slot];byId.set(row.id,{row,signature});rows.push(row);
   }
  }
  if(!byId.has(training.id))throw Error('Missing mastery training identity.');
  groups.push({name,training,tree,rows,treeRows:slots.size,panelRows,uniqueButtons:rows.filter(x=>x.buttons.length===1).length});
 }
 if(groups.reduce((n,g)=>n+g.panelRows,0)!==329)throw Error('Unexpected panel row coverage.');
 if(groups.reduce((n,g)=>n+g.rows.length,0)!==325)throw Error('Unexpected distinct skill identity coverage.');
 return groups;
}
function masteryReportMatches(group,rows){
 const names=new Map();
 for(const row of group.rows){
  const key=row.name.trim().toLowerCase();
  if(!names.has(key))names.set(key,[]);
  names.get(key).push(row.id);
 }
 return new Map(group.rows.map(row=>{
  const key=row.name.trim().toLowerCase(),matches=rows.filter(x=>String(x.mastery).toLowerCase()===group.name.toLowerCase()&&String(x.name).trim().toLowerCase()===key);
  return [row.id,names.get(key).length===1&&matches.length===1?matches[0]:null];
 }));
}
let masteryEvidence=null,masteryEvidenceMessage='',masteryEvidenceBusy=false,masteryEvidenceClass='',masteryEvidenceQuery='',masteryEvidenceFilter='All';
async function masteryEvidenceLoad(file=null){
 if(mobileMode()||masteryEvidenceBusy)return;
 masteryEvidenceBusy=true;masteryEvidenceMessage='Checking discovery evidence…';paintMasteryEvidence();
 try{
  let data;
  if(file){
   if(file.size!==669541||!globalThis.crypto?.subtle)throw Error('Use the original Batch 23 discovery JSON on the local desktop (SHA-256 verification required).');
   const bytes=await file.arrayBuffer(),hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
   if(hash!==masteryDiscoverySHA)throw Error('Discovery file does not match Friday’s manifest.');
   data=JSON.parse(new TextDecoder().decode(bytes));
  }else{
   const res=await fetch('/api/mastery-discovery',{cache:'no-store'});if(!res.ok)throw Error('Local discovery endpoint unavailable.');
   const payload=await res.json();if(!payload.available||payload.sha256!==masteryDiscoverySHA)throw Error(payload.note||'Audited discovery not installed.');
   data=payload.discovery;
  }
  const groups=masteryDiscoveryParse(data);
  masteryEvidence=groups;masteryEvidenceClass='';masteryEvidenceMessage='Audited discovery loaded for this browser session. Historical evidence only; installed game version has not been revalidated.';
 }catch(e){masteryEvidenceMessage=String(e.message||e)+(masteryEvidence?' · Previous verified discovery retained.':'')}
 finally{masteryEvidenceBusy=false;paintMasteryEvidence()}
}
function masteryEvidenceGroup(d){
 if(!masteryEvidence)return null;
 const classes=new Set((d?.character?.masteries||[]).map(x=>String(x.name).toLowerCase()));
 return masteryEvidence.find(g=>g.name===masteryEvidenceClass)||masteryEvidence.find(g=>classes.has(g.name.toLowerCase()))||masteryEvidence[0];
}
function masteryCurveValidate(payload,row){
 if(!payload?.available||payload.schema!==1||payload.audit!==masteryDiscoverySHA||payload.record!==row.id||payload.verifiedRankAxis!==false||payload.verifiedPrerequisites!==false||!Array.isArray(payload.records)||payload.records.length!==row.links.length)return null;
 const out=[],seen=new Set();
 for(const record of payload.records){
  const source=row.links.find(x=>x.id===record?.id);
  if(!source||seen.has(source.id))return null;seen.add(source.id);
  if(record.status!=='Read'){
   if(!['Ambiguous identity','Record missing','Audit identity changed','Unsupported raw record','Unreadable compressed record'].includes(record.status))return null;
   out.push({id:source.id,status:record.status});continue;
  }
  if(record.layer!==source.layer||record.hash!==source.hash||!Array.isArray(record.fields)||record.fields.length>160||!Array.isArray(record.duplicateFields)||record.duplicateFields.length>4096||typeof record.truncated!=='boolean')return null;
  const names=new Set(),fields=[];
  for(const f of record.fields){
   if(typeof f?.field!=='string'||!/^[a-zA-Z][a-zA-Z0-9_]{0,100}$/.test(f.field)||names.has(f.field)||!['scalar','array'].includes(f.shape)||!Array.isArray(f.values)||!f.values.length||f.values.length>256||f.shape==='scalar'&&f.values.length!==1||f.values.some(x=>typeof x!=='number'||!Number.isFinite(x)||Math.abs(x)>1e12))return null;
   names.add(f.field);fields.push({...f});
  }
  if(record.duplicateFields.some(x=>typeof x!=='string'||x.length>120||names.has(x)))return null;
  out.push({id:source.id,layer:source.layer,status:'Read',fields,duplicateFields:record.duplicateFields,truncated:record.truncated,normalCap:source.normalCapRaw,ultimateCap:source.ultimateCapRaw});
 }
 return out;
}
function masteryCurveDelta(values,entry){
 if(!Array.isArray(values)||!Number.isInteger(entry)||entry<1||entry>=values.length||!Number.isFinite(values[entry-1])||!Number.isFinite(values[entry]))return null;
 const before=values[entry-1],after=values[entry];
 return {before,after,delta:Number((after-before).toPrecision(10))};
}
function masteryCurveBreakpoints(values){
 if(!Array.isArray(values)||values.length<2)return [];
 return values.flatMap((v,i)=>i>0&&Number.isFinite(v)&&Number.isFinite(values[i-1])&&v!==values[i-1]?[i+1]:[]);
}
function masteryCurveAxis(field,record){
 if(field.shape==='scalar')return 'Scalar raw field; no rank curve';
 if(field.values.length>1&&field.values.length===record.ultimateCap)return 'Length matches raw ultimate cap · candidate rank axis only';
 if(field.values.length>1&&field.values.length===record.normalCap)return 'Length matches raw normal cap · candidate rank axis only';
 return 'Array entry axis unresolved';
}
const masteryCurvePanels=new WeakMap();
function masteryCurveMarkup(records,entry){
 return '<p class="muted">Raw database entry comparison; one-based array positions, not confirmed effective skill ranks. Changes are field-local, never summed across wrappers or linked effects. Zero and negative values are preserved.</p>'+records.map(r=>{
 if(r.status!=='Read')return '<p>'+esc(r.id)+' · '+esc(r.status)+'</p>';
 return '<details open><summary>'+esc(r.id.split('/').pop())+' · '+esc(r.layer)+' · '+r.fields.length+' numeric fields</summary><small>'+esc(r.id)+'</small>'+(r.duplicateFields.length?'<p>Duplicate fields withheld: '+esc(r.duplicateFields.join(', '))+'</p>':'')+(r.truncated?'<p>Field display limited.</p>':'')+(!r.fields.length?'<p>No supported numeric fields.</p>':'')+'<div class="scroll"><table class="delta-table"><thead><tr><th>Raw field / axis</th><th>Entry '+entry+'</th><th>Entry '+(entry+1)+'</th><th>Raw change</th></tr></thead><tbody>'+r.fields.map(f=>{
 const delta=f.shape==='array'?masteryCurveDelta(f.values,entry):null;
 return '<tr><td>'+esc(f.field)+'<small class="curve-note">'+esc(masteryCurveAxis(f,r))+'</small>'+(f.shape==='array'?'<details><summary>'+f.values.length+' entries</summary><small>'+esc(f.values.join(', '))+'</small><small class="curve-note">Changes at entries: '+esc(masteryCurveBreakpoints(f.values).join(', ')||'None')+'</small></details>':'')+'</td><td>'+esc(f.shape==='scalar'?f.values[0]:f.values[entry-1]??'—')+'</td><td>'+esc(delta?.after??'—')+'</td><td>'+esc(delta?((delta.delta>0?'+':'')+delta.delta):'—')+'</td></tr>';
 }).join('')+'</tbody></table></div></details>';
 }).join('')+'<p class="muted">Mastery thresholds, parent requirements, actual summon limit, final cooldown, refund legality and marginal combat benefit remain unverified.</p>';
}
function masteryCurveEntry(input){
 const host=input.closest('.mastery-curve-panel'),state=masteryCurvePanels.get(host);
 if(!state)return;
 const entry=Number(input.value);
 if(Number.isInteger(entry)&&entry>=1&&entry<=state.max)host.querySelector('.mastery-curve-body').innerHTML=masteryCurveMarkup(state.records,entry);
}
async function masteryCurveLoad(button){
 const host=button.closest('.mastery-curve-panel'),key=button.dataset.record,row=masteryEvidence?.flatMap(g=>g.rows).find(x=>x.id===key);
 if(!host||!row||mobileMode()||button.disabled)return;
 button.disabled=true;host.querySelector('.mastery-curve-body').textContent='Checking exact local record hashes…';
 try{
  const res=await fetch('/api/mastery-skill-curves?record='+encodeURIComponent(key),{cache:'no-store'});
  if(!res.ok)throw Error('Local curve endpoint unavailable.');
  const payload=await res.json();
  if(!host.isConnected)return;
  if(!payload.available)throw Error(payload.note||'Local curve evidence unavailable.');
  const records=masteryCurveValidate(payload,row);
  if(!records)throw Error('Curve evidence did not match audited identities.');
  const max=Math.max(1,...records.flatMap(r=>(r.fields||[]).filter(f=>f.shape==='array').map(f=>f.values.length-1)));
  masteryCurvePanels.set(host,{records,max});
  const control=host.querySelector('input');control.max=max;control.value=1;control.disabled=max<=1;control.parentElement.hidden=false;
  host.querySelector('.mastery-curve-body').innerHTML=masteryCurveMarkup(records,1);
 }catch(e){if(host.isConnected){masteryCurvePanels.delete(host);host.querySelector('input').parentElement.hidden=true;host.querySelector('.mastery-curve-body').textContent=String(e.message||e)}}
 finally{button.disabled=false}
}
function masteryCurvePanel(row){
 return '<div class="mastery-curve-panel"><button type="button" data-record="'+esc(row.id)+'" onclick="masteryCurveLoad(this)">Inspect local rank arrays</button><label hidden>Compare adjacent array entries<input type="number" min="1" max="1" value="1" oninput="masteryCurveEntry(this)"></label><div class="mastery-curve-body" aria-live="polite"></div></div>';
}
function masteryEvidenceMarkup(d){
 if(mobileMode())return '<p class="muted">The audited mastery evidence explorer is desktop-only in this build. Existing saved-skill views remain available.</p>';
 const buttons='<div class="filters"><button '+(masteryEvidenceBusy?'disabled':'')+' onclick="masteryEvidenceLoad()">Load local audited discovery</button><label class="mastery-file">Or choose original discovery JSON<input type="file" accept=".json,application/json" '+(masteryEvidenceBusy?'disabled':'')+' onchange="if(this.files[0])masteryEvidenceLoad(this.files[0])"></label></div><p role="status">'+esc(masteryEvidenceMessage||'Load Friday’s original JSON from the local backend or choose the file. No game or save writes.')+'</p>';
 if(!masteryEvidence)return buttons+'<p class="muted">Optional local file: complete-index/mastery-discovery.json. Existing point planner is unchanged.</p>';
 const g=masteryEvidenceGroup(d),q=masteryEvidenceQuery.trim().toLowerCase(),report=masteryReportMatches(g,rankEvidence(d)),bar=masteryBarEvidence(d,g.name);
 const rows=g.rows.filter(x=>(!q||[x.name,x.id,x.cap.id].some(v=>v.toLowerCase().includes(q)))&&(masteryEvidenceFilter==='All'||(masteryEvidenceFilter==='Panel matches'?x.buttons.length===1:x.buttons.length!==1)));
 return buttons+'<div class="readiness"><div><b>10</b><small>Masteries</small></div><div><b>333</b><small>Tree slots</small></div><div><b>325</b><small>Distinct skill identities</small></div><div><b>321</b><small>Distinct panel matches</small></div><div><b>0</b><small>Verified first-rank rules</small></div></div><div class="filters"><label>Mastery<select onchange="masteryEvidenceClass=this.value;paintMasteryEvidence()">'+opts(masteryEvidence.map(x=>x.name),g.name)+'</select></label><label>Record type<select onchange="masteryEvidenceFilter=this.value;paintMasteryEvidence()">'+opts(['All','Panel matches','Tree-only / ambiguous'],masteryEvidenceFilter)+'</select></label></div><label for="masteryEvidenceQuery">Find a tree record</label><input id="masteryEvidenceQuery" value="'+esc(masteryEvidenceQuery)+'" oninput="masteryEvidenceQuery=this.value;paintMasteryEvidence(true)" placeholder="Skill name or exact path"><p>'+esc(g.name)+' · '+g.treeRows+' tree slots · '+g.rows.length+' distinct records · '+g.uniqueButtons+' unique panel matches · '+esc(bar.issue||('Reported mastery investment: '+bar.points))+'</p><p class="muted">Rank caps and tier numbers are raw candidate fields, not legal allocation limits. No parent edges inferred from UI positions, wrapper references or names. Name-linked character ranks are diagnostic only.</p><div class="mastery-evidence-grid">'+rows.map(x=>{
 const match=report.get(x.id);
 return '<details class="farm-card"><summary><strong>'+esc(x.name)+'</strong><small> · '+(x.id===g.training.id?'Mastery training':x.buttons.length===1?'Unique panel match':'Tree-only / ambiguous')+'</small></summary><p>'+esc(x.root.class)+' · '+esc(x.root.layer)+'</p><p>Raw normal / ultimate cap: '+esc(x.cap.normalCapRaw??'Unknown')+' / '+esc(x.cap.ultimateCapRaw??'Unknown')+' · candidate tier '+esc(x.cap.milestoneTierRaw??'Unknown')+'</p><p>'+ (match?'Unique mastery/name report match: saved '+esc(match.saved??'Unknown')+' · reported '+esc(match.rank)+' · gear '+esc(match.gear??'Unknown'):'No unique named character report match; not assumed unlearned.')+'</p><p>Required mastery points: unknown · parent prerequisites: unknown · first-rank legality: unverified</p><small>Tree root: '+esc(x.id)+' · slot(s): '+esc(x.slots.join(', '))+'</small><small>Cap source: '+esc(x.cap.id)+'</small>'+x.links.map(l=>'<div class="mastery-link"><small>'+esc(l.id)+' · '+esc(l.layer)+'</small>'+l.references.map(e=>'<small>'+esc(e.field)+' → '+esc(e.target)+'</small>').join('')+'</div>').join('')+x.buttons.map(b=>'<small>UI evidence: '+esc(b.id)+' · x '+b.x+' / y '+b.y+'</small>').join('')+masteryCurvePanel(x)+'</details>';
 }).join('')+'</div>'+(!rows.length?'<p>No matching tree records.</p>':'')+'<p class="muted">Raw array changes may be inspected against matching local DBR identities; no verified rank axis, automatic allocation, refund or combat-value calculation.</p>';
}
function paintMasteryEvidence(keepFocus=false){
 const node=el('masteryEvidencePanel');if(!node||!S?.data)return;
 const old=el('masteryEvidenceQuery'),selection=keepFocus&&old?[old.selectionStart,old.selectionEnd]:null;
 node.innerHTML=masteryEvidenceMarkup(S.data);
 if(selection){const input=el('masteryEvidenceQuery');if(input){input.focus({preventScroll:true});input.setSelectionRange(...selection)}}
}
function masteryEvidencePanel(d){return card('<h2>Mastery intelligence · discovery</h2><div id="masteryEvidencePanel">'+masteryEvidenceMarkup(d)+'</div>')}
function skillAtlas(d){
 const index=skillAtlasIndex(),groups=nativeSkillGroups(d);skillAtlasSelection=[];
 if(!groups.length)return '';
 return card('<h2>Mastery skill atlas</h2><p class="muted">Reported skills grouped by mastery. A matched game record identifies a skill by name. Unlocking its first rank requires the installed tree’s tier threshold and parent links.</p><div class="mastery-columns">'+groups.map(g=>{const bar=masteryBarEvidence(d,g.name);return '<section><h3>'+esc(g.name)+'</h3><p>'+esc(bar.issue||('Reported mastery investment: '+bar.points))+'</p><div class="atlas-grid">'+g.skills.map(x=>{
 const matches=index.names.get(cleanGameName(x.name).toLowerCase())||[],n=matches.length===1?skillAtlasSelection.push(matches[0])-1:-1;
 return '<div class="atlas-node">'+(n>=0?iconForSkill(matches[0]):'')+'<strong>'+esc(x.name)+'</strong><span>'+x.rank+'/'+x.normalMax+'</span><progress max="'+Math.max(1,x.rank,x.normalMax)+'" value="'+x.rank+'"></progress><small>'+esc(x.gear===null?'Gear rank not reported':'+'+x.gear+' gear (reported)')+'</small>'+(n>=0?'<button onclick="atlasInspect('+n+')">Game record</button>':'<small>'+esc(matches.length?'Multiple matches':'No exact named match')+'</small>')+'</div>';
 }).join('')+'</div></section>'}).join('')+'</div>');
}
let relicShown=[];
function relicLeads(d){
 const currentKeys=new Set((d.equipment||[]).map(i=>String(i.fields?.basename||i.basename||'').toLowerCase()));
 const ownedKeys=new Set((S.inventory||[]).map(i=>String(i.fields?.basename||i.basename||'').toLowerCase()));
 return Object.values(auxData||{}).filter(x=>x.kind==='relic').map(x=>{
 const refs=auxReferences(x).filter(r=>/^records\/skills\//i.test(r.record));
 const links=refs.map(r=>({...r,skill:skillDB[r.record]}));
 const relevant=links.filter(r=>/petbonus|summon|conjure|skeleton|hellhound|familiar|blightfiend/i.test(r.field+' '+r.record+' '+(r.skill?.name||''))||Object.keys(r.skill?.fields||{}).some(k=>/^petBonus/i.test(k)));
 const levelText=String(x.fields?.levelRequirement??''),level=/^\d+(?:\.\d+)?$/.test(levelText)?Number(levelText):null;
 const status=currentKeys.has(x.record)?'Equipped':ownedKeys.has(x.record)?'Owned':level===null?'Level unknown':level>Number(d.character.level)?'Future level':'Level eligible; acquisition unverified';
 return {x,relevant,level,status};
 }).filter(r=>r.relevant.length).sort((a,b)=>Number(a.status==='Equipped')-Number(b.status==='Equipped')||Number(b.status==='Owned')-Number(a.status==='Owned')||Number(b.status.startsWith('Level eligible'))-Number(a.status.startsWith('Level eligible'))||b.relevant.length-a.relevant.length);
}
function relicInspect(n){const r=relicShown[n];if(!r)return;const x=r.x,d=el('lootDialog');++lookupGeneration;hideHover();el('lootDialogBody').innerHTML='<h2>'+esc(auxLabel(x))+'</h2><p>'+esc(r.status)+'</p>'+linkedPanel({linkedEffects:r.relevant.map(l=>({field:l.field,record:l.record,name:l.skill?.name||skillName(l.record),stats:l.skill?.fields,error:l.skill?null:'Skill record unresolved'}))})+'<details><summary>Raw relic definition</summary>'+pre(JSON.stringify(x.fields,null,2))+'</details>';if(!d.open)d.showModal();d.scrollTop=0}
function relicLeadHtml(d){
 if(!auxData)return '<p>Load recovered auxiliary records first.</p>';
 relicShown=relicLeads(d).slice(0,16);
 return '<p class="muted">Pet-related relic leads, ordered by ownership and reported level eligibility. No recipe availability, scaling or upgrade strength is assumed.</p>'+(relicShown.length?relicShown.map((r,n)=>'<div class="farm-card"><strong>'+esc(auxLabel(r.x))+'</strong><p>'+esc(r.status)+' · Required level '+esc(r.level??'Unknown')+'</p><p class="muted">'+esc(r.relevant.map(l=>cleanGameName(l.skill?.name||skillName(l.record))).join(' · '))+'</p><button onclick="relicInspect('+n+')">Review effects</button></div>').join(''):'<p>No explicit pet-related relic references resolved.</p>');
}
async function loadRelicLeads(){await loadAux();const p=el('relicLeadBody');if(p&&S?.data)p.innerHTML=relicLeadHtml(S.data)}
function relicLeadPanel(d){if(mobileMode()||buildFocus!=='Pet & summon')return '';return card('<h2>Summoner relic leads</h2><button onclick="loadRelicLeads()">Load / refresh relic evidence</button><div id="relicLeadBody">'+relicLeadHtml(d)+'</div>')}
function itemRecordKey(value){
 if(typeof value!=='string')return '';
 const path=value.trim().replace(/\\/g,'/').toLowerCase();
 return /^records\/items\/(?:[a-z0-9_@%() -]+\/)*[a-z0-9_@%() -]+\.dbr$/.test(path)?path:'';
}
function equipLevel(value){
 if(typeof value==='string' && /^\d+$/.test(value.trim()))value=Number(value.trim());
 return Number.isSafeInteger(value)&&value>=0?value:null;
}

let acquisitionCache=null;
function acquisitionIndex(){
 if(acquisitionCache?.aux===auxData&&acquisitionCache?.recipe===recipeData)return acquisitionCache;
 const byRecord=new Map();
 for(const x of [...Object.values(auxData||{}),...Object.values(recipeData||{})]){
 if(!['loot table','blueprint'].includes(x.kind))continue;
 const refs=x.kind==='loot table'?Object.entries(x.fields||{})
 .filter(([field])=>/^lootName\d+$/i.test(field))
 .map(([field,value])=>({field,record:itemRecordKey(value)})):auxReferences(x);
 for(const r of refs){
 if(r.record===itemRecordKey(x.record)||!itemRecordKey(r.record))continue;
 const a=byRecord.get(r.record)||[];
 if(!a.some(y=>y.x.record===x.record&&y.field===r.field))a.push({x,field:r.field});
 byRecord.set(r.record,a);
 }}
 return acquisitionCache={aux:auxData,recipe:recipeData,byRecord};
}
function acquisitionEvidence(record){return acquisitionIndex().byRecord.get(itemRecordKey(record))||[]}
function acquisitionLinks(record){
 const a=acquisitionEvidence(record);
 if(!a.length)return '';
 const rows=a.slice(0,30).map(({x,field})=>{
 const loot=x.kind==='loot table',parents=loot?acquisitionEvidence(x.record).filter(r=>r.x.kind==='loot table'&&itemRecordKey(r.x.record)!==itemRecordKey(record)):[];
 return '<div class="ledger-line"><span>'+esc(loot?auxLabel(x):recipeName(x))+'<small>'+esc(x.record)+'</small></span><span>'+esc(loot?'Exact table entry':'Blueprint reference · role unverified')+'<small>'+esc(field)+'</small></span></div>'+
 parents.slice(0,3).map(r=>'<small>Referenced by table '+esc(r.x.record)+' · '+esc(r.field)+'</small>').join('');
 });
 return '<details><summary>Acquisition references · '+a.length+'</summary>'+rows.join('')+'<p class="muted">To confirm a drop, link the enemy to an active table entry for this record at the encounter level and difficulty. Blueprint fields can also reference ingredients.</p></details>';

}
async function loadAcquisition(){
 if(mobileMode())return;
 await loadAux();
 if(tab==='Build advice')render();
}
function acquisitionShortlist(d){
 if(mobileMode())return '';
 const ready=!!auxData;
 const level=equipLevel(d.character.level);
 const rows=ready?Object.values(learnedItems).filter(x=>level!==null&&equipLevel(x.level)!==null&&equipLevel(x.level)<=level).map(x=>{
 const refs=acquisitionEvidence(x.record),fields=x.stats||{};
 const pet=Object.keys(fields).some(k=>/^petBonusName/i.test(k)),links=(x.linkedEffects||[]).filter(l=>/petbonus|summon|conjure|skeleton|hellhound|familiar|blightfiend/i.test(l.record||''));
 return {x,refs,pet,links};
 }).filter(r=>r.refs.some(ref=>ref.x.kind==='loot table')&&(r.pet||r.links.length)).sort((a,b)=>Number(b.pet)-Number(a.pet)||b.links.length-a.links.length||Number(b.x.level)-Number(a.x.level)).slice(0,12):[];
 return card('<h2>Acquisition evidence shortlist</h2><p>Indexed pet equipment within your equip level, with an exact loot-table entry. Enemy, encounter conditions and roll quality still need verification.</p><button onclick="loadAcquisition()">Load / refresh acquisition evidence</button>'+(!ready?'<p class="muted">Load the local loot-table index to see exact references.</p>':rows.length?rows.map(r=>'<article class="farm-card"><div class="planner-option">'+artwork({name:r.x.name,fields:{basename:r.x.record}})+'<div><strong>'+esc(cleanGameName(r.x.name))+'</strong><small>Level '+esc(r.x.level)+' · '+r.refs.length+' acquisition references</small></div></div>'+acquisitionLinks(r.x.record)+wishButton(r.x.record)+'</article>').join(''):'<p>No matching level-eligible pet item references resolved.</p>'));
}

function craftingReferencePanel(x){return acquisitionLinks(x.record)}

function nativeSkillPanel(d){
 const groups=nativeSkillGroups(d);nativeSkillSelection=[];
 if(!groups.length)return card('<h2>Mastery skill details</h2><p>Native skill sections not recognised. Saved skill journal remains available.</p>');
 return card('<h2>Mastery skill details</h2><p class="muted">Reported ranks, normal maximums and explicit gear contributions. Do not add gear ranks again: effective rank and hard cap semantics are not established.</p><div class="mastery-columns">'+groups.map(g=>'<section><h3>'+esc(g.name)+'</h3>'+g.skills.map(x=>{const n=nativeSkillSelection.push(x)-1;return '<details class="native-skill"><summary><span>'+nativeSkillIcon(x.name)+esc(x.name)+'</span><b>'+x.rank+'/'+x.normalMax+'</b></summary><progress max="'+Math.max(1,x.normalMax,x.rank)+'" value="'+x.rank+'"></progress><p class="muted">'+(x.gear===null?'Gear contribution not stated':'+'+x.gear+' from gear (reported)')+'</p>'+reportedEffectList(x.lines)+'<button onclick="focusNativeSkill('+n+')">Focus build</button></details>'}).join('')+'</section>').join('')+'</div>');
}

const petDevotionGoals=[
 ["Staff of Rattosh","Pet bonuses and aether-oriented support",1,["Staff Rattosh"]],
 ["Shepherd's Crook","Pet support and activated buff",2,["Shepherds Crook"]],
 ["Panther","Pet offensive support",3,[]],
 ["Hound","Pet survivability",4,[]],
 ["Jackal","Speed and pet support",5,[]],
 ["Tree of Life","Potential defensive and recovery route",7,[]],
 ["Ishtak, the Spring Maiden","Potential defensive pet route",6,["Ishtak"]],
 ["Mogdrogen the Wolf","Potential offensive pet route",6,["Mogdrogen"]]
];
function devotionPlanKey(d){return 'dawndesk-devotion-plan-v1:'+String(d.character.name||'')}
function devotionPlan(d){try{return JSON.parse(localStorage.getItem(devotionPlanKey(d))||'{}')||{}}catch(e){return {}}}
function devotionBudget(d){const v=d.character.unspent?.devotion;return v!==null&&v!==undefined&&v!==''&&Number.isInteger(Number(v))&&Number(v)>=0?Number(v):null}
function devotionGoals(d){
 const norm=x=>String(x).toLowerCase().replace(/[^a-z0-9]/g,'');
 const native=nativeDevotions(d);
 return petDevotionGoals.map(([name,reason,priority,aliases])=>{
 const names=[name,...aliases].map(norm),r=native.find(v=>names.includes(norm(v.name)));
 return {name,reason,priority,r,room:r?Math.max(0,r.max-r.stars):null};
 }).sort((a,b)=>Number(a.room===0)-Number(b.room===0)||Number(b.room>0)-Number(a.room>0)||a.priority-b.priority);
}
function cleanDevotionPlan(d){const p=devotionPlan(d),out={};let left=devotionBudget(d)??0;for(const x of devotionGoals(d)){const n=Math.max(0,Math.min(x.room??0,left,Math.floor(Number(p[x.name])||0)));if(n){out[x.name]=n;left-=n}}return out}
function changeDevotionPlan(n,delta){const d=S.data,x=devotionGoals(d)[n];if(!x||!x.room)return;const p=cleanDevotionPlan(d),goals=devotionPlan(d).goals||{},used=Object.values(p).reduce((a,b)=>a+b,0),left=(devotionBudget(d)??0)-used,v=Math.max(0,Math.min(x.room,(p[x.name]||0)+delta,(p[x.name]||0)+left));if(v)p[x.name]=v;else delete p[x.name];try{localStorage.setItem(devotionPlanKey(d),JSON.stringify({...p,goals}))}catch(e){}render()}
function devotionGoalToggle(n,on){const d=S.data,x=devotionGoals(d)[n];if(!x)return;const p=devotionPlan(d);p.goals={...(p.goals||{}),[x.name]:on};try{localStorage.setItem(devotionPlanKey(d),JSON.stringify(p))}catch(e){}render()}
function devotionPlanner(d){
 if(buildFocus!=='Pet & summon')return '';
 const rows=devotionGoals(d),budget=devotionBudget(d),p=cleanDevotionPlan(d),goals=devotionPlan(d).goals||{},used=Object.values(p).reduce((a,b)=>a+b,0);
 return card('<h2>Summoner devotion planner</h2><p class="muted">Finish relevant existing constellations or bookmark future goals. Affinity and connected-star prerequisites are not available in the current export; confirm every allocation in game.</p><div class="ledger-line"><span>Unspent devotion points</span><b>'+esc(budget??'Not reported')+'</b></div><div class="ledger-line"><span>Planned / remaining</span><b>'+used+' / '+esc(budget===null?'Unknown':budget-used)+'</b></div>'+rows.map((x,n)=>'<article class="farm-card"><h3>'+esc(x.name)+'</h3><p>'+esc(x.reason)+'</p>'+(x.r?'<progress max="'+Math.max(1,x.r.max)+'" value="'+x.r.stars+'"></progress><p>'+x.r.stars+'/'+x.r.max+' reported stars</p>':'<p class="muted">Not present in report — access unverified</p>')+(x.room>0?'<div class="filters"><button onclick="changeDevotionPlan('+n+',-1)" '+(!p[x.name]?'disabled':'')+'>−</button><b>+'+(p[x.name]||0)+' planned</b><button onclick="changeDevotionPlan('+n+',1)" '+(budget===null||used>=budget||(p[x.name]||0)>=x.room?'disabled':'')+'>+</button></div>':'')+'<label><input type="checkbox" '+(goals[x.name]?'checked':'')+' onchange="devotionGoalToggle('+n+',this.checked)"> Track constellation goal</label>'+(x.r?'<details><summary>Reported effects</summary>'+reportedEffectList(x.r.lines)+'</details>':'')+'</article>').join('')+'<p class="muted">These are advisory goals, not a validated affinity route or automatic respec. Unknown point budgets disable allocation.</p>');
}

function nativeDevotionPanel(d){
 const rows=nativeDevotions(d);
 return card('<h2>Devotion effects</h2><p class="muted">Reported constellation bonuses and completion. Proc uptime, binding, proc rank and affinity requirements are not calculated. Split Shepherd’s Call allocation is not an additional constellation.</p>'+(rows.length?'<div class="mastery-columns">'+rows.map(x=>'<details class="native-skill"><summary><span>'+esc(x.name)+'</span><b>'+x.stars+'/'+x.max+' stars</b></summary><progress max="'+Math.max(1,x.max,x.stars)+'" value="'+x.stars+'"></progress>'+reportedEffectList(x.lines)+'</details>').join('')+'</div>':'<p>No native devotion sections recognised.</p>'));
}
function nativeSynergyEvidence(d){
 const target=String(buildDamage).toLowerCase(),skills=nativeSkillGroups(d).flatMap(g=>g.skills),devotions=nativeDevotions(d);
 const sources=[...skills.map(x=>({...x,kind:'Skill'})),...devotions.map(x=>({...x,kind:'Devotion'}))];
 const pet=[],rr=[],summons=[];
 for(const x of sources)for(const e of reportEffects(x.lines)){
 const row={...e,name:x.name,kind:x.kind};
 if(e.pet)pet.push(row);
 if(e.rr)rr.push(row);
 if(e.summon)summons.push(row);
 }
 const renderRows=a=>a.length?a.map(x=>'<div class="ledger-line"><span>'+esc(x.name)+'<small> · '+esc(x.kind)+'</small></span><b>'+esc(x.text)+'</b></div>').join(''):'<p class="muted">No matching effect resolved.</p>';
 const relevant=rr.filter(x=>rrMatches(rrCategory(x.text)?.type,target));
 return card('<h2>Skill & devotion synergy</h2><p class="muted">Reported effects only. Active buffs, target conditions, stacking and proc uptime are not assumed.</p><h3>'+esc(buildDamage)+' resistance reduction evidence</h3>'+renderRows(relevant)+'<details><summary>All reported resistance reduction ('+rr.length+')</summary>'+renderRows(rr)+'</details><details><summary>Summon mechanics ('+summons.length+')</summary>'+renderRows(summons)+'</details><details><summary>Skill and devotion pet effects ('+pet.length+')</summary>'+renderRows(pet)+'</details>');
}


let skillArt={},skillArtBusy=false,skillArtMessage='',minionArmy=true;
function minionSkill(name,primary){
 return name.toLowerCase()===primary.toLowerCase()||(minionArmy&&/^(raise skeletons|undead legion|will of the crypt|summon familiar|summon hellhound|summon blight fiend|mend flesh|storm spirit|ember claw|hellfire|rotting fumes|blight burst|call of the grave|blood of dreeg|aspect of the guardian|bonds of bysmiel|manipulation|emboldening presence|curse of frailty|vulnerability|spectral wrath|all skills in (necromancer|occultist))$/i.test(name));
}
function armyPreset(){buildFocus='Pet & summon';buildDamage='Aether';buildSkill='Raise Skeletons';minionArmy=true;saveBuildProfile();render()}

function summonNumbers(lines){
 const out={limit:null,recharge:null,perCast:null};
 for(const raw of lines){
 const l=raw.trim(),m=l.match(/^(\d+(?:\.\d+)?)\s+(Summon Limit|Seconds? Skill Recharge)$/i),c=l.match(/^\+(\d+)\s+Summon$/i);
 if(m){const k=/limit/i.test(m[2])?'limit':'recharge';out[k]=out[k]===null?Number(m[1]):out[k]===Number(m[1])?out[k]:'Ambiguous'}
 if(c){const v=Number(c[1]);out.perCast=out.perCast===null?v:out.perCast===v?v:'Ambiguous'}
 }
 return out;
}
function armyRoster(d){
 const skills=nativeSkillGroups(d).flatMap(g=>g.skills),rows=[];
 for(const x of skills.filter(x=>/^(Raise Skeletons|Summon Familiar|Summon Hellhound|Summon Blight Fiend)$/i.test(x.name)&&x.rank>0)){
 const stats=summonNumbers(x.lines);
 rows.push({name:x.name,source:'Mastery',rank:x.rank,max:x.normalMax,gear:x.gear,stats});
 }
 for(const e of d.equipment||[])for(const x of grantedDetails(comparisonText(e))){
 if(x.kind!=='Summon')continue;
 rows.push({name:x.name,source:e.name,scaling:x.scaling,stats:summonNumbers(x.lines)});
 }
 return rows;
}

function signedSummonModifiers(lines){
 const out={limit:[],recharge:[]};
 for(const raw of lines||[]){
 const m=String(raw).trim().match(/^([+-]\d+(?:\.\d+)?)\s+(Summon Limit|Seconds? (?:Skill )?Recharge)$/i);
 if(m){const k=/limit/i.test(m[2])?'limit':'recharge';out[k].push(Number(m[1]))}
 }
 return out;
}
function skeletonScenario(d){
 const snapshot=armySnapshot(d),roster=petPopulationRoster(snapshot.rows,snapshot.kitSkills,snapshot.summonGear,snapshot.notes,snapshot.skeleton);
 const row=summonModifierLedger(roster,snapshot.kitSkills,snapshot.summonGear).rows.find(r=>skeletonPopulationNeedsResolution(r.name));
 if(!row)return null;
 const x=scopedSummonArithmetic(row,snapshot.notes);
 const metric=(kind,initial)=>x[kind]===null?null:{initial,support:x.fields[kind].filter(f=>f.scope==='linked skill').reduce((n,f)=>n+f.value,0),equipment:x.fields[kind].filter(f=>f.scope!=='linked skill').reduce((n,f)=>n+f.value,0),value:x[kind]};
 return {stats:snapshot.skeleton?.stats||{},gear:row.direct.map(g=>({...g,usable:x.fields.limit.concat(x.fields.recharge).some(f=>f.owner===g.item&&f.line===g.line)})),limit:metric('limit',row.rawLimit),recharge:metric('recharge',row.rawRecharge),partial:x.partial};
}
function skeletonScenarioPanel(d){
 const x=skeletonScenario(d);if(!x)return '';
 const metric=(label,m,unit)=>'<div class="army-stat"><small>'+label+'</small><b>'+esc(m?Number(m.value.toFixed(2))+unit:'Unresolved')+'</b>'+(m?'<small>'+esc(m.initial+' base '+(m.support>=0?'+':'')+m.support+' support '+(m.equipment>=0?'+':'')+m.equipment+' gear')+'</small>':'')+'</div>';
 return card('<h2>Skeleton capacity worksheet</h2><p class="muted">Conditional estimate only: assumes the Raise Skeletons report values are before separate Undead Legion and equipment modifiers. If the report already includes these effects, adding them again would overcount. Confirm against the in-game skill tooltip.</p>'+ (x.partial?'<p class="warn">Incomplete or ambiguous report evidence.</p>':'')+'<div class="army-stats">'+metric('Conditional summon limit',x.limit,'')+metric('Conditional recharge',x.recharge,' s')+'</div><p>Reported summon limit: '+esc(x.stats.limit??'Unknown')+' · reported recharge: '+esc(x.stats.recharge??'Unknown')+'</p>'+ (x.limit&&x.recharge&&Number.isFinite(x.stats.perCast)&&x.stats.perCast>0?'<p>Under this scenario, '+Math.ceil(x.limit.value/x.stats.perCast)+' casts to reach the limit; actual summon behaviour may differ.</p>':'')+'<details><summary>Equipment modifier evidence</summary>'+ (x.gear.length?x.gear.map(m=>'<div class="ledger-line"><span>'+esc(m.item)+'</span><b>'+esc(m.line+(m.usable?'':' (unverified)'))+'</b></div>').join(''):'<p>No explicit skeleton modifiers parsed.</p>')+'</details><p class="muted">Not used in automatic swap scoring. No global army total, effective skill rank, global cooldown reduction or conversion stacking is assumed.</p>');
}

function armyRosterPanel(d){
 const rows=armyRoster(d),mechanics=d.equipment.flatMap(e=>abilityEvidence(comparisonText(e),buildSkill,buildDamage,buildFocus).map(x=>({...x,item:e.name})));
 const modifiers=mechanics.filter(x=>x.kind==='Summon capacity'||x.kind==='Recharge modifier'),conversions=mechanics.filter(x=>x.kind==='Conversion');
 const field=(label,value)=>'<div class="army-stat"><small>'+label+'</small><b>'+esc(value??'Not reported')+'</b></div>';
 return card('<h2>Summoner command centre</h2><p class="muted">Individual summon sources from your saved report and equipment. Reported limits may be modified by other skills or gear; no assumed combined army size.</p><div class="army-roster">'+rows.map(x=>'<article class="army-card"><div class="army-name">'+nativeSkillIcon(x.name)+'<div><h3>'+esc(x.name)+'</h3><small>'+esc(x.source)+'</small></div></div><p class="muted">'+esc(x.scaling||('Reported rank '+x.rank+'/'+x.max+(x.gear==null?'':' · +'+x.gear+' from gear')))+'</p><div class="army-stats">'+field('Reported limit',x.stats.limit)+field('Recharge (s)',x.stats.recharge)+field('Summons per cast',x.stats.perCast)+'</div>'+ (rows.filter(y=>y.name===x.name).length>1?'<p class="warn">Multiple sources — do not assume independent summons.</p>':'')+'</article>').join('')+'</div>'+(rows.length?'':'<p>No summon records resolved yet.</p>')+'<h3>Summon modifiers from equipment</h3>'+(modifiers.length?modifiers.map(x=>'<div class="ledger-line"><span>'+esc(x.name+' · '+x.item)+'</span><b>'+esc(x.line)+'</b></div>').join(''):'<p class="muted">No resolved modifiers.</p>')+'<h3>Damage conversion sources</h3>'+(conversions.length?conversions.map(x=>'<div class="ledger-line"><span>'+esc(x.name+' · '+x.item)+'</span><b>'+esc(x.line)+'</b></div>').join(''):'<p class="muted">No resolved conversion sources.</p>')+'<p class="muted">Conversion percentages are not summed and summon modifiers are not automatically added to reported limits.</p>');
}

function minionDashboard(d){
 if(buildFocus!=='Pet & summon')return '';
 const skills=nativeSkillGroups(d).flatMap(g=>g.skills).filter(x=>minionSkill(x.name,buildSkill));
 return card('<h2>Minion army</h2><p class="muted">Prioritise pet-scaled summons, their supporting skills, damage conversion, pet survivability and relevant resistance reduction. Primary damage remains configurable.</p><button onclick="armyPreset()">Aether skeleton army preset</button> <button aria-pressed="'+minionArmy+'" onclick="minionArmy=!minionArmy;saveBuildProfile();render()">'+(minionArmy?'All Cabalist minion support: on':'Primary skill only')+'</button><div class="mastery-columns">'+skills.map(x=>'<details class="native-skill"><summary>'+esc(x.name)+' <b>'+x.rank+'/'+x.normalMax+'</b></summary>'+reportedEffectList(x.lines)+'</details>').join('')+'</div><p class="muted">Reported individual skills; summon limits are not added together and buff uptime is not assumed.</p>');
}
function iconForSkill(x){
 const fields=x?.fields||{};
 const urls=[...new Set(Object.entries(fields).filter(([k,v])=>/bitmap|icon/i.test(k)&&typeof v==='string'&&/\.tex$/i.test(v)).map(([k,v])=>skillArt[v.replace(/\\/g,'/').toLowerCase()]).filter(Boolean))];
 return urls.length===1?'<img class="skill-icon" src="'+esc(urls[0])+'" alt="">':'';
}
function nativeSkillIcon(name){
 const matches=skillAtlasIndex().names.get(cleanGameName(name).toLowerCase())||[];
 return matches.length===1?iconForSkill(matches[0]):'';
}
async function loadSkillArt(){try{const r=await fetch('/api/skill-art-index');if(r.ok)skillArt=await r.json()}catch(e){}}
async function extractSkillArt(){
 if(skillArtBusy||recipeBusy)return;skillArtBusy=true;skillArtMessage='Extracting local skill/UI archives…';paintSkillArt();
 try{const d=await skillRequest('/api/skill-art-extract');await loadSkillArt();skillArtMessage=d.indexed+' texture keys indexed; '+d.archives.reduce((n,x)=>n+x.failed,0)+' conversions failed.'}
 catch(e){skillArtMessage=e.message}finally{skillArtBusy=false;if(tab==='Skills & devotions')render()}
}
function paintSkillArt(){const e=el('skillArtStatus');if(e)e.textContent=skillArtMessage||Object.keys(skillArt).length+' cached texture keys';const b=el('skillArtButton');if(b)b.disabled=skillArtBusy}
function skillArtworkPanel(){return card('<h2>Original skill artwork</h2><p class="muted">Extract supported local skill/UI/devotion archives. Icons appear only when their exact texture references resolve. Existing item artwork is preserved.</p><button id="skillArtButton" onclick="extractSkillArt()" '+(skillArtBusy?'disabled':'')+'>Extract skill artwork</button><p id="skillArtStatus" role="status">'+esc(skillArtMessage||Object.keys(skillArt).length+' cached texture keys')+'</p>')}


function rrCategory(line){
 let m=line.match(/^-(\d+(?:\.\d+)?)%\s+(.+?) Resistance$/i);if(m)return {kind:'Specific percentage-point reduction',amount:Number(m[1]),type:m[2]};
 m=line.match(/^(\d+(?:\.\d+)?)(%?)\s+Reduced\s+(?:target['’]s\s+)?(?:(.+?)\s+)?Resistances?(?:\s+for\s+\d+(?:\.\d+)?\s+Seconds?)?$/i);
 if(m)return {kind:m[2]?'Percentage reduced resistance':'Flat reduced resistance',amount:Number(m[1]),type:m[3]?.trim()||'All'};
 return null;
}
function rrReview(d){
 const sources=[...nativeSkillGroups(d).flatMap(g=>g.skills),...nativeDevotions(d)],rows=[];
 for(const x of sources)for(const e of reportEffects(x.lines)){const r=rrCategory(e.text);if(r)rows.push({...r,name:x.name,text:e.text})}
 const relevant=rows.filter(r=>rrMatches(r.type,buildDamage));
 return card('<h2>Resistance reduction review</h2><p class="muted">Effects relevant to '+esc(buildDamage)+'. Categories are separated because stacking rules differ. No combined value is asserted without verified activation and stacking data.</p>'+(relevant.length?relevant.map(r=>'<div class="ledger-line"><span>'+esc(r.name)+'<small> · '+esc(r.kind)+'</small></span><b>'+esc(r.text)+'</b></div>').join(''):'<p>No matching explicit reduction in the current skill and devotion report.</p>'));
}
function priorityPanel(d,rows){
 const gear=d.equipment||[],sources=gear.map(e=>equippedEvidenceSource(e)),full=sources.filter(x=>x.text&&!x.partial).length,partial=sources.filter(x=>x.text&&x.partial).length;
 const gaps=(d.resistances||[]).filter(r=>r.name!=='Physical'&&Number.isFinite(Number(r.cap))&&Number(r.shown)<Number(r.cap)).sort((a,b)=>(b.cap-b.shown)-(a.cap-a.shown));
 const top=rows.filter(x=>x.eligible&&!requirementReview(x.i,d).blocked).slice(0,3);
 return card('<h2>What to do next</h2><div class="readiness"><div><b>'+full+'/'+gear.length+'</b><small>Calculated gear</small></div><div><b>'+partial+'</b><small>Partial gear</small></div><div><b>'+top.length+'</b><small>Owned leads shown</small></div></div>'+(gaps.length?'<h3>Defense first</h3><p>'+esc(gaps.slice(0,3).map(r=>r.name+' '+r.shown+'% / '+r.cap+'%').join(' · '))+'</p>':'<p>No reported non-physical resistance deficit.</p>')+'<h3>Owned gear worth reviewing</h3>'+(top.length?top.map(x=>'<div class="planner-option">'+artwork(x.i)+'<div><strong>'+esc(x.i.name)+'</strong><small>'+esc([...x.bonuses.slice(0,2).map(v=>v.value+v.unit+' '+v.label),...x.abilities.slice(0,2).map(v=>v.line)].join(' · '))+'</small></div><button onclick="compare('+x.n+')">Compare</button></div>').join(''):'<p>No level-eligible owned item with resolved relevant effects. Try the equipment planner and catalogue leads.</p>')+'<p class="muted">These are relevance-ranked leads, not verified upgrades. Keep build-defining abilities until the comparison confirms their replacement.</p>');
}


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
function inspectWish(n){const x=wishRecords[n];if(!x)return;++lookupGeneration;hideHover();const d=el('lootDialog');el('lootDialogBody').innerHTML=basePanel(x)+farmCraftControl(x.record)+farmGraphControl(x.record);if(!d.open)d.showModal();d.scrollTop=0;hydrateArt()}
function wishListHtml(){
 const owned=new Set([...(S.inventory||[]).map(i=>i.fields?.basename),...(S.data.equipment||[]).map(i=>i.basename||i.fields?.basename)].filter(Boolean).map(x=>String(x).toLowerCase()));
 wishRecords=[];const a=wishes();
 return a.length?a.map(k=>{const x=learnedItems[k]||directRecords[k],n=wishRecords.push(x)-1;return '<div class="planner-option">'+(x?artwork({name:x.name,fields:{basename:k}}):'')+'<div><strong>'+esc(x?cleanGameName(x.name):k)+'</strong><small>'+esc(owned.has(k)?'Owned base item — check your roll':x?.level!=null?'Required level '+x.level:'Requirement unresolved')+'</small></div>'+(x?'<button onclick="inspectWish('+n+')">Inspect</button>':'')+wishButton(k)+'</div>'}).join(''):'<p>Track a catalogue item to create a personal farming checklist.</p>';
}

/*__DAWNDESK_FARM_SOURCE__*/const cabalistPlan=[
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
function farmQuestMarkup(q){
 if(!q)return '<p>Separate quest file evidence unavailable.</p>';
 if(q.status!=='Read')return '<p>Quest file: '+esc(q.status)+' (not proof of a locked difficulty).</p>';
 return '<p>'+q.questCount+' saved quest entries · '+q.taskCount+' raw task entries · '+q.tokenCount+' quest-file tokens</p><details><summary>Audited quest identities · '+q.curated.length+'</summary>'+q.curated.map(x=>'<section><strong>'+esc(x.title)+'</strong><small> · '+esc(x.record)+'</small>'+x.tasks.map(t=>'<p>'+esc(t.title)+' · raw state '+t.rawState+' / progress flag '+t.rawWasInProgress+' / reward flag '+t.rawPointRewardComplete+'</p>').join('')+(x.unmappedTaskCount?'<p>'+esc(x.unmappedTaskCount)+' unmapped task entries</p>':'')+'</section>').join('')+'<p>Three curated definition identities only. No blanket completion interpretation.</p></details><details><summary>Quest-file tokens</summary>'+q.tokens.map(t=>'<p>'+esc(t)+'</p>').join('')+(!q.tokens.length?'<p>No tokens reported.</p>':'')+'</details>';
}
function campaignEvidence(d){
 const c=d.character||{},difficulty=farmAccess().difficulty||'Unknown',selected=farmCampaignName(difficulty);
 const rows=['Normal','Elite','Ultimate'].map(name=>{const gates=farmCampaignList(d,name),tokens=farmCampaignList(d,name,'tokens');return {name,gates,tokens,quest:farmQuestEvidence(d,name)}});
 const keys=Object.keys(d.sections||{}).filter(k=>/^(?:quests?|campaign|riftgates?|waypoints?|factions?|reputation|difficulty)(?:\b|:)/i.test(k));
 return card('<h2>Campaign progression · saved evidence</h2><p>Selected farming difficulty: '+esc(difficulty)+' · '+esc(selected||'Unknown')+' campaign preview. '+(readFarmAccessState().value.difficulty?'Manual selection.':selected?'Named saved report; not a live mode.':'No named or manual difficulty; automatic access withheld.')+' Normal/Veteran share unlocks; raw numeric difficulty is not decoded.</p><button onclick="farmUseReportedDifficulty()">Use reported difficulty (automatic)</button><div class="farm-campaign-grid">'+rows.map(r=>'<section class="army-card"><h3>'+esc(r.name)+'</h3><p>'+ (r.gates?esc(r.gates.count)+' saved riftgate entries · '+r.gates.values.length+' named'+(r.gates.unresolved?' · '+r.gates.unresolved+' unresolved':''):'Riftgate data unavailable')+'</p><p>'+(r.tokens?esc(r.tokens.count)+' player.gdc token entries':'Player.gdc token data unavailable')+'</p>'+farmQuestMarkup(r.quest)+(r.gates?'<details><summary>Saved riftgates</summary>'+r.gates.values.map(g=>'<p>'+esc(g)+'</p>').join('')+(!r.gates.values.length?'<p>No resolved names.</p>':'')+'</details>':'')+(r.tokens?'<details><summary>Raw story tokens (not mapped to quest completion)</summary>'+r.tokens.values.map(x=>'<p>'+esc(x)+'</p>').join('')+'</details>':'')+'</section>').join('')+'</div><p class="muted">Riftgates may be unlocked by merits or multiplayer; they do not prove quest completion. Missing evidence is unknown, not locked. Quest-specific gates, faction choices, expansion entitlement and live session status are not inferred.</p>'+(keys.length?'<details><summary>Other report sections</summary>'+keys.map(k=>'<details><summary>'+esc(k)+'</summary>'+pre(String(d.sections[k]))+'</details>').join('')+'</details>':'')+'</section>'.replace('</section>',''));
}
function farmingJournal(){return card('<h2>Acquisition checklist</h2><p class="muted">Tracks desired base items and detects ownership after synchronisation. Drop locations and exact affix requirements are not verified.</p><div id="wishList">'+wishListHtml()+'</div>')}


function rankEvidence(d){
 const saved=Array.isArray(d.skills)?d.skills:[],rows=[];
 for(const g of nativeSkillGroups(d))for(const r of g.skills){
 const matches=saved.filter(x=>String(x.name||'').trim().toLowerCase()===r.name.trim().toLowerCase());
 const v=matches.length===1?reportedPoints(matches[0].level):null;
 const valid=Number.isInteger(v)&&v>=0;
 const hypotheses=[];
 if(valid&&r.gear!==null){
 if(v===r.rank)hypotheses.push('Saved and report rank agree; gear inclusion unresolved');
 if(v+r.gear===r.rank&&r.gear>0)hypotheses.push('Saved + reported gear equals report rank');
 if(v===r.rank+r.gear&&r.gear>0)hypotheses.push('Report + reported gear equals saved rank');
 }
 rows.push({...r,mastery:g.name,saved:valid?v:null,hypotheses});
 }
 return rows;
}
function rankEvidencePanel(d){
 const rows=rankEvidence(d).filter(r=>buildFocus!=='Pet & summon'||minionSkill(r.name,buildSkill));
 return card('<h2>Skill rank reconciliation</h2><p class="muted">Compare independent exported values. A matching arithmetic relationship is evidence, not proof of effective rank semantics. No gear bonus is added automatically.</p>'+(rows.length?'<div class="scroll"><table class="delta-table"><thead><tr><th>Skill</th><th>Saved</th><th>Report</th><th>Gear</th><th>Interpretation</th></tr></thead><tbody>'+rows.map(r=>'<tr><td>'+esc(r.name)+'</td><td>'+esc(r.saved??'Unknown')+'</td><td>'+r.rank+'/'+r.normalMax+'</td><td>'+esc(r.gear===null?'Unknown':'+'+r.gear)+'</td><td>'+esc(r.hypotheses.join('; ')||'Not reconciled')+'</td></tr>').join('')+'</tbody></table></div>':'<p>No matching native skill rows.</p>'));
}
function conversionEvidence(d){
 const out=[];
 for(const e of d.equipment||[]){
 const src=equippedEvidenceSource(e);
 for(const m of abilityEvidence(src.text,buildSkill,buildDamage,buildFocus)){
 if(m.kind!=='Conversion')continue;
 const p=m.line.match(/^(\d+(?:\.\d+)?)%\s+(.+?) Damage converted to (.+?) Damage(?:\s+\[[^\]]+\])?$/i);
 if(p)out.push({item:e.name,scope:m.name,from:p[2],to:p[3],amount:Number(p[1]),partial:src.partial});
 }}
 return out;
}

function conversionConflicts(rows){
 const groups=new Map();
 for(const x of rows){
 if(!Number.isFinite(x.amount)||x.amount<=0)continue;
 const k=x.scope.toLowerCase()+'|'+x.from.toLowerCase(),g=groups.get(k)||[];g.push(x);groups.set(k,g);
 }
 return [...groups.values()].map(g=>{
 const targets=new Map();for(const x of g){const k=x.to.toLowerCase();targets.set(k,(targets.get(k)||0)+x.amount)}
 const total=g.reduce((n,x)=>n+x.amount,0);
 return {scope:g[0].scope,from:g[0].from,total,targets,partial:g.some(x=>x.partial),competing:targets.size>1,overBudget:total>100};
 });
}
function conversionConflictPanel(rows){
 const g=conversionConflicts(rows);
 return g.map(x=>'<div class="ledger-line"><span>'+esc(x.scope+' · '+x.from)+'</span><b class="'+(x.competing||x.overBudget||x.partial?'warn':'hint')+'">'+esc(x.partial?'Incomplete evidence':x.overBudget?'Reported total exceeds 100%':x.competing?'Competing destinations':'Single destination')+'</b></div>').join('')+'<p class="muted">Totals are raw reported percentages, not effective conversion. Scope priority, duplicate modifiers and in-game conversion rules must be checked before assigning damage.</p>';
}
function rrMatches(type,damage){
 const t=String(type).trim().toLowerCase(),d=String(damage).trim().toLowerCase();
 return t===d||t==='all'||t==='elemental'&&['fire','cold','lightning'].includes(d)||['acid','poison','poison & acid','acid & poison'].includes(t)&&['acid','poison'].includes(d);
}
function rrSummary(groups){
 return [...groups].map(([kind,a])=>({kind,count:a.length,strongest:Math.max(0,...a.map(x=>x.amount).filter(Number.isFinite))}));
}

function conversionPanel(d){
 const a=conversionEvidence(d),groups=new Map();
 for(const r of a){const k=r.scope.toLowerCase()+'|'+r.from.toLowerCase(),g=groups.get(k)||[];g.push(r);groups.set(k,g)}
 return card('<h2>Damage conversion map</h2><p class="muted">Separate player, all-pet and skill-specific conversions. Multiple sources may compete; percentages are not added and no damage is converted twice in this worksheet.</p>'+(a.length?[...groups.values()].map(g=>'<article class="farm-card"><strong>'+esc(g[0].scope+' · '+g[0].from)+'</strong>'+g.map(r=>'<div class="ledger-line"><span>'+esc(r.item)+(r.partial?' (partial)':'')+'</span><b class="'+(r.to.toLowerCase()===buildDamage.toLowerCase()?'good':'hint')+'">'+esc(r.amount+'% → '+r.to)+'</b></div>').join('')+(g.length>1?'<p class="warn">Multiple sources: resolve stacking and priority before replacing gear.</p>':'')+'</article>').join('')+conversionConflictPanel(a):'<p>No explicit conversion lines parsed.</p>'));
}
function rrEvidenceGroups(d){
 const groups=new Map();
 for(const x of [...nativeSkillGroups(d).flatMap(g=>g.skills),...nativeDevotions(d)]){
 for(const e of reportEffects(x.lines)){
 const r=rrCategory(e.text);if(!r)continue;
 if(!rrMatches(r.type,buildDamage))continue;
 const a=groups.get(r.kind)||[];
 if(!a.some(y=>y.name===x.name&&y.text===e.text))a.push({...r,name:x.name,text:e.text});
 groups.set(r.kind,a);
 }}
 return groups;
}
function rrEvidencePanel(d){
 const groups=rrEvidenceGroups(d);
 return card('<h2>Resistance reduction source groups</h2><p class="muted">Relevant to '+esc(buildDamage)+'. Sources are grouped by wording; simultaneous activation, stacking and target resistance remain unverified. These are not effective damage multipliers.</p>'+(groups.size?rrSummary(groups).map(r=>'<div class="ledger-line"><span>'+esc(r.kind)+' · '+r.count+' reported sources</span><b>'+esc('Strongest single: '+r.strongest)+'</b></div>').join('')+[...groups].map(([k,a])=>'<article class="farm-card"><strong>'+esc(k)+'</strong>'+a.map(r=>'<div class="ledger-line"><span>'+esc(r.name)+'</span><b>'+esc(r.text)+'</b></div>').join('')+'</article>').join(''):'<p>No matching reported sources.</p>'));
}
function actionBoard(d){
 const gaps=(d.resistances||[]).filter(r=>r.name!=='Physical'&&Number.isFinite(Number(r.shown))&&Number.isFinite(Number(r.cap))&&Number(r.shown)<Number(r.cap)).sort((a,b)=>(b.cap-b.shown)-(a.cap-a.shown));
 const farm=buildFocus==='Pet & summon'?farmRows(d).filter(x=>x.status==='Review route').slice(0,2):[];
 const missing=(d.equipment||[]).filter(e=>{const x=equippedEvidenceSource(e);return !x.text||x.partial}).length;
 const budget=pointBudget(d),dev=devotionBudget(d);
 return card('<h2>Next actions</h2><div class="farm-card"><strong>1. Check survivability</strong><p>'+esc(gaps.length?gaps.slice(0,3).map(r=>r.name+' '+r.shown+'% / '+r.cap+'%').join(' · '):'No reported non-physical resistance gap.')+'</p><button onclick="switchTab(\'Equipment\')">Review equipment</button></div><div class="farm-card"><strong>2. Spend available points</strong><p>'+esc((budget??'Unknown')+' skill · '+(dev??'Unknown')+' devotion points')+'</p><button onclick="switchTab(\'Skills & devotions\')">Open planners</button></div><div class="farm-card"><strong>3. Find farming targets</strong><p>'+esc(farm.length?farm.map(x=>'Route lead: '+x.x.name+' — '+x.x.area).join(' · '):'Confirm accessible areas and resolve item tiers in Smart farming.')+'</p><button onclick="switchTab(\'Smart Farming\')">Open farming assistant</button></div>'+(missing?'<p class="warn">'+missing+' equipped slots have incomplete calculated evidence.</p>':'')+'<p class="muted">Advisory workflow, not an automatic gear change.</p>');
}


const adaptiveTypes=['Aether','Physical','Fire','Cold','Lightning','Vitality','Chaos','Acid','Pierce','Bleeding'];
function adaptiveRank(d){
 const equipped=(d.equipment||[]).map(e=>({e,src:equippedEvidenceSource(e)}));
 const complete=equipped.filter(x=>x.src.text&&!x.src.partial);
 const inventory=(S.inventory||[]).map((i,n)=>({i,n})).filter(({i})=>gearSlots.includes(slot(i))&&!!cleanRolledText(i.rolledTooltip)&&actualRequirement(i)!==null&&actualRequirement(i)<=Number(d.character.level)&&!requirementReview(i,d).blocked);
 const parse=t=>({map:[...comparisonMap(t).values()],mechanics:abilityEvidence(t,buildSkill,buildDamage,'Pet & summon')});
 const gear=complete.map(x=>({...x,parsed:parse(x.src.text)})),owned=inventory.map(x=>({...x,parsed:parse(x.i.rolledTooltip)}));
 const directional=(p,type)=>{
 const bonuses=p.map.filter(r=>r.scope==='pet'&&r.unit==='%'&&damageBonusMatches(r.label,type)&&r.value>0);
 const conversions=p.mechanics.filter(m=>m.kind==='Conversion'&&m.name==='All pets'&&new RegExp(' converted to '+type+' Damage(?:\\s|$)','i').test(m.line));
 return {bonus:bonuses.reduce((n,r)=>n+r.value,0),conversion:Math.max(0,...conversions.map(m=>m.value)),conversions};
 };
 const rows=adaptiveTypes.map(type=>{
 const eq=gear.map(x=>({...x,ev:directional(x.parsed,type)}));
 const petBonus=eq.reduce((n,x)=>n+x.ev.bonus,0);
 const conversion=Math.max(0,...eq.map(x=>x.ev.conversion));
 const sources=eq.filter(x=>x.ev.bonus||x.ev.conversion).map(x=>x.e.name);
 const rr=[];
 for(const x of [...nativeSkillGroups(d).flatMap(g=>g.skills),...nativeDevotions(d)])for(const e of reportEffects(x.lines)){
 const r=rrCategory(e.text);if(r&&rrMatches(r.type,type))if(!rr.some(y=>y.name===x.name&&y.text===e.text))rr.push({name:x.name,text:e.text});
 }
 const leads=owned.map(x=>({...x,ev:directional(x.parsed,type)})).filter(x=>x.ev.bonus||x.ev.conversion).sort((a,b)=>b.ev.bonus-a.ev.bonus).slice(0,3);
 // Directional evidence only: do not count shared pet bonuses once per damage type or assume a conversion applies to every minion.
 return {type,petBonus,conversion,sources,rr,leads,signal:petBonus*weightDamage};
 });
 return {coverage:complete.length,total:equipped.length,owned:owned.length,rows:rows.sort((a,b)=>b.signal-a.signal||Number(b.type===buildDamage)-Number(a.type===buildDamage))};
}
function adaptiveSelect(type){if(!adaptiveTypes.includes(type))return;buildDamage=type;saveBuildProfile();render()}
function adaptiveSetMode(v){if(!['Locked','Adaptive','Unrestricted'].includes(v))return;adaptiveMode=v;saveBuildProfile();render()}
function adaptivePanel(d){
 if(buildFocus!=='Pet & summon')return '';
 const a=adaptiveRank(d),rows=adaptiveMode==='Locked'?a.rows.filter(x=>x.type===buildDamage):a.rows;
 const best=a.rows.find(x=>x.signal>0),full=a.coverage===a.total&&a.total>0;
 return card('<h2>Adaptive damage focus</h2><p>Current focus: <strong>'+esc(buildDamage)+'</strong>. Compare directional pet bonuses, explicit conversion sources, relevant resistance reduction and owned equipment leads across damage types.</p><label>Optimisation mode<select onchange="adaptiveSetMode(this.value)">'+opts(['Locked','Adaptive','Unrestricted'],adaptiveMode)+'</select></label><p class="muted">Calculated equipment coverage: '+a.coverage+'/'+a.total+' · '+a.owned+' level-eligible owned items with readable tooltips.</p>'+(adaptiveMode!=='Locked'&&best&&best.type!==buildDamage?'<p class="warn">'+esc(best.type)+' has stronger directional equipment evidence'+(full?'':' in the resolved subset')+'. Review conversion and summon trade-offs before switching.</p>':'')+rows.map(x=>'<article class="farm-card"><div class="ledger-line"><strong>'+esc(x.type)+(x.type===buildDamage?' · Current':'')+'</strong><small>'+esc(x.signal>0?'Evidence present':'No directional gear evidence')+'</small></div><div class="army-stats"><div class="army-stat"><small>Reported pet damage bonuses</small><b>'+esc(x.petBonus?('+'+Number(x.petBonus.toFixed(2))+'%'):'Not resolved')+'</b></div><div class="army-stat"><small>Largest conversion source</small><b>'+esc(x.conversion?x.conversion+'%':'Not resolved')+'</b></div></div><p class="muted">'+esc(x.sources.length?x.sources.join(' · '):'No matching equipped directional lines')+'</p><details><summary>Resistance reduction · '+x.rr.length+' reported sources</summary>'+ (x.rr.length?x.rr.map(r=>'<div class="ledger-line"><span>'+esc(r.name)+'</span><b>'+esc(r.text)+'</b></div>').join(''):'<p>No matching source resolved.</p>')+'</details><details><summary>Owned gear leads · '+x.leads.length+'</summary>'+x.leads.map(r=>'<div class="planner-option">'+artwork(r.i)+'<div><strong>'+esc(r.i.name)+'</strong><small>'+esc((r.ev.bonus?r.ev.bonus+'% pet damage ':'')+(r.ev.conversion?r.ev.conversion+'% conversion':''))+'</small></div><button onclick="compare('+r.n+')">Compare</button></div>').join('')+'</details>'+(x.type!==buildDamage?'<button onclick="adaptiveSelect('+esc(JSON.stringify(x.type))+')">Use this focus</button>':'')+'</article>').join('')+'<p class="muted">Focus ranking uses explicit pet damage bonuses. Conversion is shown for review because each pet’s source damage is unknown. General pet bonuses and summon capacity are shared across focuses; innate minion damage, conversion conflicts, skill changes, affinity and farming availability need separate review. Unrestricted mode explores all listed types; it does not yet simulate hybrid loadouts or respecs. No automatic equipment changes.</p>');
}


let armyAlternative=null,armyMessage='',armyRead=0;
function difficultyProvenance(value,selected,evidence){
 const raw=Number.isSafeInteger(evidence?.rawLastDifficulty)&&evidence.rawLastDifficulty>=0&&evidence.rawLastDifficulty<=999&&evidence.ambiguous!==true&&evidence.source==='gd-edit show'?evidence.rawLastDifficulty:null;
 const reported=reportDifficulty(value),manual=typeof selected==='string'?reportDifficulty(selected):null;
 const campaign=reported==='veteran'?'normal':reported;
 const mode=manual||(reported==='normal'?null:reported);
 const label=x=>x?x[0].toUpperCase()+x.slice(1):'Unknown';
 return {campaign:label(campaign),mode:label(mode),source:manual?'Manual farming selection':mode?'Reported difficulty; session not independently verified':'Session mode unverified',reported:label(reported),verified:false,rawLastDifficulty:raw,rawMeaning:raw===null?'Unavailable':'Unmapped raw field; not a session mode'};
}
function reportDifficulty(value){
 const name=typeof value==='string'?value:value&&typeof value==='object'?value.name:null;
 if(typeof name!=='string')return null;
 const key=name.trim().toLowerCase();
 return ['normal','veteran','elite','ultimate'].includes(key)?key:null;
}
// Saved equipment sections have a separate indentation convention from rolled tooltips.
function armySectionEvidence(d,e){
 if(d.equipment.filter(x=>x.slot===e.slot&&x.name===e.name).length!==1)return null;
 const raw=d.sections?.[e.slot+': '+e.name];
 if(typeof raw!=='string')return null;
 const lines=raw.split(/\r?\n/),header=lines[0]?.trim();
 if(!/^(Rare|Epic|Legendary|Common|Magical|Unique|Quest)\b/i.test(header||''))return null;
 // gd-edit section item bonuses use four spaces; components and metadata use two.
 // Only direct pet blocks at this known level are recovered; nested effects excluded.
 let inside=false,blocks=[];
 for(const line of lines.slice(1)){
 const v=line.trim(),n=line.search(/\S/);
 if(!v)continue;
 if(n<4){inside=false;continue}
 if(n===4){inside=/^Bonus to All Pets$/i.test(v);if(inside)blocks.push('Bonus to All Pets');continue}
 if(inside&&n===6&&/^[+-]?\d/.test(v))blocks.push('  '+v);
 }
 return blocks.length?'Rare Item\n'+blocks.join('\n'):null;
}
function armyBonusTotals(entries){
 const totals=new Map();
 for(const e of entries){
 const key=e.label.toLowerCase().replace(/^to /,'')+'|'+e.unit;
 const row=totals.get(key)||{label:e.label.replace(/^to /i,''),unit:e.unit,value:0,partial:0,count:0};
 row.value+=e.value;row.count++;if(e.partial)row.partial++;totals.set(key,row);
 }
 return totals;
}
function armyBonusComparison(a,b){
 const left=armyBonusTotals(a),right=armyBonusTotals(b);
 return [...new Set([...left.keys(),...right.keys()])].map(k=>({before:left.get(k)||null,after:right.get(k)||null})).sort((a,b)=>(a.before||a.after).label.localeCompare((b.before||b.after).label));
}
function armySkeletonFields(groups,gear){
 const skills=groups.flatMap(g=>g.skills),base=skills.filter(s=>/^Raise Skeletons$/i.test(s.name)),support=skills.filter(s=>/^Undead Legion$/i.test(s.name));
 if(base.length!==1)return null;
 const stats=summonNumbers(base[0].lines);
 const x=scopedSummonArithmetic({name:'Raise Skeletons',rawLimit:0,rawRecharge:1000,linked:support.map(s=>({name:s.name,lines:s.lines})),direct:[]},[]);
 const limit=support.length===1&&x.limit!==null&&x.fields.limit.length?x.limit:null;
 const recharge=support.length===1&&x.recharge!==null&&x.fields.recharge.length?x.recharge-1000:null;
 return {stats,limit,recharge,gear};
}
function armySkeletonView(x){
 if(!x)return '<p>No unique skeleton skill report.</p>';
 const fmt=(v,u='')=>Number.isFinite(v)?esc(v+u):'Unknown';
 return '<ul><li>Raise Skeletons: '+fmt(x.stats.limit)+' reported limit · '+fmt(x.stats.recharge,' s')+' recharge</li><li>Undead Legion: '+fmt(x.limit)+' separate reported limit field · '+fmt(x.recharge,' s')+' recharge modifier</li>'+x.gear.map(g=>'<li>'+esc(g.item+' · '+g.line)+'</li>').join('')+'</ul><p class="muted">Separate reported fields only. Confirm whether modifiers are already included in the in-game limit; final capacity remains unresolved.</p>';
}
function armySnapshot(d){
 const c=d?.character;
 if(!c||typeof c.name!=='string'||!c.name.trim()||!Array.isArray(c.masteries)||!c.masteries.every(m=>typeof m?.name==='string')||
 !Array.isArray(d.equipment)||!d.equipment.every(e=>e&&typeof e.name==='string')||equipLevel(c.level)===null)throw Error('Select a DawnDesk complete report with a named character, level, masteries and equipment.');
 const classes=c.masteries.map(m=>m.name.toLowerCase()).sort().join('/');
 const scenario={character:c.name,level:equipLevel(c.level),classes,difficulty:reportDifficulty(c.difficulty),difficultyEvidence:difficultyProvenance(c.difficulty,null,d.difficultyEvidence)};
 const groups=nativeSkillGroups(d),rows=new Map(),notes=[],offense=[],protection=[],bonusEntries=[],skeletonGear=[],summonGear=[],extraPetEvidence=[],equipmentTriggers=[];
 const namedSkills=new Set(groups.flatMap(g=>g.skills).map(s=>s.name.toLowerCase()));
 const add=(key,row)=>{const list=rows.get(key)||[];list.push(row);rows.set(key,list)};
 for(const g of groups)for(const s of g.skills){
 if(!s.rank||!(/^(Raise Skeletons|Summon Familiar|Summon Hellhound|Summon Blight Fiend)$/i.test(s.name)||/^(Summon|Conjure) /i.test(s.name)))continue;
 add('mastery|'+s.name.toLowerCase(),{name:s.name,source:g.name+' mastery report',rank:s.rank,lines:s.lines});
 }
 if(groups.length<2)notes.push('Mastery report coverage is incomplete.');
 for(const e of d.equipment){
 // Resolve the active weapon from this snapshot, independently of the selected character in S.
 const w=d.weaponSets,active=w?.activeSet!=null&&Array.isArray(w.items)?w.items.filter(x=>x&&x.set===w.activeSet&&x.name===e.name&&((e.slot==='Weapon'&&x.hand===0)||(e.slot==='Off-hand'&&x.hand===1))):[];
 const handRecords=['Weapon','Off-hand'].includes(e.slot)&&w?.activeSet!=null&&Array.isArray(w.items)?w.items.filter(x=>x&&x.set===w.activeSet&&((e.slot==='Weapon'&&x.hand===0)||(e.slot==='Off-hand'&&x.hand===1))):[];
 if(active.length>1||handRecords.length>1||handRecords.length===1&&active.length!==1){notes.push(e.name+' has ambiguous active weapon records.');continue}
 let text=active.length===1&&cleanRolledText(active[0].tooltip)?active[0].tooltip:e.rolledTooltip;
 let partial=false;
 if(!cleanRolledText(text)){
 text=armySectionEvidence(d,e);partial=true;
 if(!text){notes.push(e.name+' has no calculated tooltip.');continue}
 notes.push(e.name+' uses partial saved-section pet evidence.');
 }
 if(!partial){extraPetEvidence.push(...petExtraTooltipEvidence(text).map(x=>({...x,item:e.name})));
 // Weapon triggers require exactly one resolved active hand; do not infer from fallback equipment text.
 if(!['Weapon','Off-hand'].includes(e.slot)||active.length===1&&cleanRolledText(active[0].tooltip))equipmentTriggers.push(...equipmentTriggerCandidates(e.name,e.slot,text));
 }
 for(const r of comparisonMap(text).values()){
 if(r.scope!=='pet')continue;
 bonusEntries.push({...r,partial,item:e.name});
 const line=e.name+' · '+r.value+r.unit+' '+r.label+(partial?' (partial report)':'');
 if(/resistance|health|defensive ability/i.test(r.label))protection.push(line);
 else offense.push(line);
 }
 if(!partial)for(const row of tooltipRows(text)){
 if(row.depth===1&&row.parent&&namedSkills.has(row.parent.toLowerCase())&&/damage|summon|recharge|cooldown|duration|health|resistance|speed|to all pets|armor|armour|chance/i.test(row.line)){
 summonGear.push({target:row.parent,item:e.name,slot:e.slot,line:row.line});
 }
 if(row.depth!==1||!/^Raise Skeletons$/i.test(row.parent||''))continue;
 if(/^[+-]?\d+(?:\.\d+)?\s+(?:Summon Limit|Seconds? (?:Skill )?Recharge)$/i.test(row.line))skeletonGear.push({item:e.name,slot:e.slot,target:row.parent,line:row.line});
 }
 for(const g of partial?[]:grantedDetails(text)){
 if(g.kind!=='Summon'&&!g.lines.some(l=>/\bsummon limit\b/i.test(l))){notes.push('Unclassified granted ability: '+g.name+' ('+e.name+').');continue}
 const exactItem=active.length===1?active[0].fields?.basename:!['Weapon','Off-hand'].includes(e.slot)?e.fields?.basename:null;
 add('grant|'+g.name.toLowerCase(),{name:g.name,source:e.name+' · granted skill',itemRecord:typeof exactItem==='string'?exactItem.replace(/\\/g,'/').toLowerCase():null,scaling:g.scaling,lines:g.lines});
 }
 }
 if(!d.equipment.length)notes.push('No equipped items reported.');
 const defenses=new Map();
 if(d.resistances!=null&&!Array.isArray(d.resistances))notes.push('Displayed resistance data has an unsupported format.');
 for(const r of Array.isArray(d.resistances)?d.resistances:[]){
 if(typeof r?.name!=='string'||typeof r.shown!=='number'||!Number.isFinite(r.shown))continue;
 defenses.set(r.name,defenses.has(r.name)?null:r.shown);
 }
 // Only named reported player attacks are selectable; ranks alone provide no hit value.
 const named=groups.flatMap(g=>g.skills).filter(s=>s.rank>0&&['Dreeg’s Evil Eye',"Dreeg's Evil Eye",'Ravenous Earth','Bone Harvest','Drain Essence','Sigil of Consumption','Doom Bolt'].includes(s.name)).map(s=>s.name);
 const playerSkills=named.filter(n=>named.indexOf(n)===named.lastIndexOf(n));
 const kitSkills=groups.flatMap(g=>g.skills).filter(s=>s.rank>0).map(s=>({name:s.name,rank:s.rank,lines:s.lines}));
 const kitDevotions=nativeDevotions(d).filter(x=>x.stars>0).map(x=>({name:x.name,stars:x.stars,lines:x.lines}));
 return {scenario,rows,notes,defenses,offense,protection,bonusEntries,extraPetEvidence,equipmentTriggers,playerSkills,kitSkills,kitDevotions,summonGear,skeleton:armySkeletonFields(groups,skeletonGear),rankRows:rankEvidence(d)};
}
// Only compare a simple skill report containing direct numeric fields. Sub-ability
// headings, ranges and conditional text require a richer attack identity.
function directArmyDamage(row){
 const fields=new Map();
 if(!row.rank||!row.lines.length||!row.lines.every(l=>typeof l==='string'&&/^\s*[+\-]?\d/.test(l)))return fields;
 const depth=Math.min(...row.lines.map(l=>l.search(/\S/)));
 for(const line of row.lines){
 const m=line.trim().match(/^(\d+(?:\.\d+)?) (Physical|Fire|Cold|Lightning|Aether|Vitality|Chaos|Pierce|Acid) Damage$/i);
 if(!m||line.search(/\S/)!==depth)continue;
 const key=m[2].toLowerCase(),value=Number(m[1]);
 fields.set(key,fields.has(key)||!Number.isFinite(value)?null:value);
 }
 return fields;
}
function armyDamageChanges(old,next){
 const before=directArmyDamage(old),after=directArmyDamage(next),changes=[];
 for(const [type,v] of before){
 const w=after.get(type);
 if(Number.isFinite(v)&&Number.isFinite(w)&&w!==v)changes.push(type+' damage field: '+v+' → '+w);
 }
 return changes;
}
function armyCompare(a,b){
 const x=a.scenario,y=b.scenario;
 if(x.classes!=='necromancer/occultist'||y.classes!==x.classes||x.character!==y.character||x.level!==y.level||
 (x.difficulty&&y.difficulty&&x.difficulty!==y.difficulty))return {error:'Use two reports for the same Cabalist, character level and difficulty.'};
 const rows=[];
 for(const key of new Set([...a.rows.keys(),...b.rows.keys()])){
 const before=a.rows.get(key)||[],after=b.rows.get(key)||[];
 const status=before.length>1||after.length>1?'Multiple sources; stacking unresolved':before.length&&after.length?'Reported in both':after.length?'Alternative only':'Current only';
 rows.push({before,after,status});
 }
 return {rows};
}
function armyDefenseLine(line){return /health|resistance|armo[u]?r|defensive ability/i.test(line)&&!/reduced|damage/i.test(line)}
function armyContribution(row){
 const evidence=row.lines.filter(l=>!armyDefenseLine(l));
 return '<div class="army-source-detail"><strong>'+esc(row.source)+'</strong><small>'+esc(row.rank?'Reported rank '+row.rank:row.scaling)+'</small>'+
 (evidence.length?evidence.map(l=>'<div>'+esc(l)+'</div>').join(''):'<div>Attack and capacity fields unavailable</div>')+'</div>';
}
function armyExchange(input){
 const numeric=(v,min,max,whole=false)=>{
  if(typeof v!=='number'&&(typeof v!=='string'||!v.trim()))return null;
  const n=Number(v);
  return Number.isFinite(n)&&n>=min&&n<=max&&(!whole||Number.isSafeInteger(n))?n:null;
 };
 const current=numeric(input.current,1,1000,true),retained=numeric(input.retained,0,1000,true),added=numeric(input.added,0,1000,true);
 const currentBonus=numeric(input.currentBonus,-100,100000),candidateBonus=numeric(input.candidateBonus,-100,100000);
 if([current,retained,added,currentBonus,candidateBonus].includes(null))return {error:'Enter valid active counts and damage bonuses for both loadouts.'};
 if(retained>current||retained+added>1000)return {error:'Retained pets cannot exceed the current count, and the candidate count must be at most 1,000.'};
 const retainedStrength=retained?numeric(input.retainedStrength,0,100000):0;
 const addedStrength=added?numeric(input.addedStrength,0,100000):0;
 if(retainedStrength===null||addedStrength===null)return {error:'Enter the assumed relative output for each active group.'};
 const baseline=current*(1+currentBonus/100);
 if(!(baseline>0))return {error:'Current output must be above zero to compare relative damage.'};
 const multiplier=1+candidateBonus/100;
 const common=retained*(retainedStrength/100)*multiplier;
 const candidate=common+added*(addedStrength/100)*multiplier;
 const index=100*candidate/baseline;
 const delta=index-100;
 const gap=baseline-common;
 const breakEven=added&&multiplier>0?100*Math.max(0,gap)/(added*multiplier):null;
 return {index,delta,retained,added,breakEven,commonAhead:gap<-1e-9,alreadyEven:Math.abs(gap)<1e-9,verdict:Math.abs(delta)<1e-8?'tie':delta>0?'candidate':'current'};
}
let armyExchangeInputs={current:'',retained:'',added:'',currentBonus:'',candidateBonus:'',retainedStrength:'100',addedStrength:'100'},armyExchangeOpen=false,armyExchangeResult=null;
function armyExchangeValue(value){return new Intl.NumberFormat(undefined,{maximumFractionDigits:1}).format(value)}
function armyExchangeOutput(r){
 if(!r)return '<p>Enter your own scenario or try the example. DawnDesk does not fill these fields from reported summon sources.</p>';
 if(r.error)return '<p>'+esc(r.error)+'</p>';
 const title=r.verdict==='tie'?'Both loadouts tie':(r.verdict==='candidate'?'Candidate loadout leads by ':'Current loadout leads. Candidate is down ')+armyExchangeValue(Math.abs(r.delta))+'%';
 const detail=!r.added?'No extra pets in this comparison. The result uses only the retained pets and entered bonuses.':
  r.breakEven===null?'The candidate damage multiplier is zero. Extra pets cannot make up the difference in this model.':
  r.commonAhead?'Retained pets already beat the current army under these assumptions.':
  r.alreadyEven?'Retained pets tie on their own. Any positive extra output puts the candidate ahead.':
  'To break even, each extra pet must deliver about '+armyExchangeValue(r.breakEven)+'% of the average current pet’s pre-bonus output. It needs more than that for the candidate to win.';
 return '<p><strong>'+esc(title)+'</strong></p><p>Scenario index: current 100 · candidate '+esc(armyExchangeValue(r.index))+'</p><p>'+esc(detail)+'</p>';
}
function armyExchangeEdit(form){
 for(const key of Object.keys(armyExchangeInputs))armyExchangeInputs[key]=form.elements.namedItem(key).value;
 armyExchangeResult=null;
 const output=form.parentElement.querySelector('[data-army-exchange-output]');
 if(output)output.textContent='Inputs changed. Calculate to refresh the result.';
}
function armyExchangeCalculate(form){
 armyExchangeEdit(form);
 armyExchangeResult=armyExchange(armyExchangeInputs);
 form.parentElement.querySelector('[data-army-exchange-output]').innerHTML=armyExchangeOutput(armyExchangeResult);
}
function armyExchangeExample(button){
 const form=button.form;
 const example={current:'6',retained:'6',added:'2',currentBonus:'110',candidateBonus:'90',retainedStrength:'100',addedStrength:'100'};
 for(const [key,value] of Object.entries(example))form.elements.namedItem(key).value=value;
 armyExchangeCalculate(form);
}
function armyExchangePanel(){
 const field=(key,name,min,max,step)=>'<label>'+esc(name)+'<input name="'+key+'" type="number" inputmode="'+(step==='1'?'numeric':'decimal')+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+esc(armyExchangeInputs[key])+'"></label>';
 return '<details class="army-exchange" '+(armyExchangeOpen?'open':'')+' ontoggle="armyExchangeOpen=this.open"><summary>More summons or stronger pets?</summary>'+
 '<p>See what extra summons would need to contribute to beat your current army. Enter actual active pet counts, not the number of named sources in your report.</p>'+
 '<form oninput="armyExchangeEdit(this)" onsubmit="armyExchangeCalculate(this);return false"><div class="filters">'+
 field('current','Current active pets',1,1000,'1')+field('retained','Current pets kept after swap',0,1000,'1')+field('added','New active pets after swap',0,1000,'1')+
 field('currentBonus','Current damage bonus (%)',-100,100000,'any')+field('candidateBonus','Candidate damage bonus (%)',-100,100000,'any')+
 field('retainedStrength','Retained pet output before bonus (%)',0,100000,'any')+field('addedStrength','New pet output before bonus (%)',0,100000,'any')+
 '</div><button type="submit">Calculate scenario</button> <button type="button" onclick="armyExchangeExample(this)">Try six vs eight example</button></form>'+
 '<div data-army-exchange-output aria-live="polite">'+armyExchangeOutput(armyExchangeResult)+'</div>'+
 '<p class="muted">Hypothetical, not in-game DPS. 100% relative output means the average current pet. Estimate output on the same enemy, including how often pets attack and stay active. Use the full applicable damage bonus for each loadout. Different damage types, conversions and resistance changes are not applied automatically.</p></details>';
}

function bossComponent(current,alternative){
 if(!current||!alternative)return null;
 // One landed, direct nonphysical damage component. Hit counts are for the
 // whole 30-second window per active attacker and already include downtime.
 const output=row=>{
 const number=v=>typeof v==='number'||(typeof v==='string'&&v.trim())?Number(v):NaN;
 const hit=number(row.hit),hits=number(row.hits),count=number(row.count);
 if(!Number.isFinite(hit)||hit<=0||!Number.isSafeInteger(hits)||hits<0||!Number.isSafeInteger(count)||count<1)return null;
 const sum=hit*hits*count*0.8;
 return Number.isFinite(sum)?sum:null;
 };
 const a=output(current),b=output(alternative);
 if(a===null||b===null||a<=0)return null;
 const index=100*(b/a);
 if(!Number.isFinite(index))return null;
 return {index,currentDamage:a,alternativeDamage:b,currentDps:a/30,alternativeDps:b/30,verdict:Math.abs(index-100)<1e-8?'tie':index>100?'alternative':'current'};
}
function bossEncounter(rows,duration){
 const number=v=>typeof v==='number'||(typeof v==='string'&&v.trim())?Number(v):NaN;
 const seconds=number(duration);
 if(!Number.isFinite(seconds)||seconds<5||seconds>300||!Array.isArray(rows)||!rows.length||rows.length>32)return {error:'Enter 1–32 attack components and a duration between 5 and 300 seconds.'};
 const types=['Fire','Cold','Lightning','Aether','Chaos','Vitality','Acid'];
 const keys=new Set(),resistances=new Map(),breakdown=[];
 let a=0,b=0;
 for(const row of rows){
 if(!row||typeof row.source!=='string'||typeof row.attack!=='string')return {error:'Invalid component.'};
 const source=row.source.trim(),attack=row.attack.trim(),type=row.type;
 if(!source||!attack||attack.length>80||!types.includes(type)||row.confirmed!==true)return {error:'Every component needs a source, attack name, damage type and confirmation.'};
 const key=JSON.stringify([source,attack.toLowerCase().replace(/\s+/g,' '),type]);
 if(keys.has(key))return {error:'Duplicate attack component. Enter each source, attack and damage type only once.'};
 keys.add(key);
 const resistance=number(row.resistance);
 if(!Number.isFinite(resistance)||resistance< -100||resistance>100)return {error:'Enter target resistance from −100% to 100%.'};
 if(resistances.has(type)&&resistances.get(type)!==resistance)return {error:'Use the same assumed boss resistance for every component of the same damage type.'};
 resistances.set(type,resistance);
 const output=(side,available)=>{
 if(!available)return 0;
 if(!side)return null;
 const hit=number(side.hit),hits=number(side.hits),count=number(side.count);
 if(!Number.isFinite(hit)||hit<0||!Number.isSafeInteger(hits)||hits<0||!Number.isSafeInteger(count)||count<0||count>1000)return null;
 if(source.startsWith('player|')&&count!==1)return null;
 const damage=hit*hits*count*(1-resistance/100);
 return Number.isFinite(damage)?damage:null;
 };
 if(typeof row.currentAvailable!=='boolean'||typeof row.alternativeAvailable!=='boolean')return {error:'Confirm coverage on both sides.'};
 const current=output(row.current,row.currentAvailable),alternative=output(row.alternative,row.alternativeAvailable);
 if((!row.currentAvailable&&!row.alternativeAvailable)||current===null||alternative===null)return {error:'Complete all available-side inputs. Unavailable sources must be explicitly confirmed absent.'};
 a+=current;b+=alternative;
 breakdown.push({source,attack,type,current,alternative,delta:alternative-current});
 }
 if(!Number.isFinite(a)||!Number.isFinite(b))return {error:'Scenario output exceeds the numeric range.'};
 return {seconds,currentDamage:a,alternativeDamage:b,currentDps:a/seconds,alternativeDps:b/seconds,index:a>0&&Number.isFinite(100*(b/a))?100*(b/a):null,verdict:Math.abs(a-b)<=1e-12*Math.max(1,a,b)?'tie':b>a?'alternative':'current',breakdown};
}
function bossSources(a,b){
 const options=[];
 for(const key of new Set([...a.rows.keys(),...b.rows.keys()])){
 const left=a.rows.get(key)||[],right=b.rows.get(key)||[];
 if(left.length>1||right.length>1)continue;
 options.push({key,name:(left[0]||right[0]).name,current:left.length===1,alternative:right.length===1});
 }
 for(const name of new Set([...(a.playerSkills||[]),...(b.playerSkills||[])]))options.push({key:'player|'+name,name:name+' (player skill)',current:!!a.playerSkills?.includes(name),alternative:!!b.playerSkills?.includes(name)});
 return options;
}
function fullKitCoverage(a,b){
 const list=[];
 for(const key of new Set([...a.rows.keys(),...b.rows.keys()])){
 const left=a.rows.get(key)||[],right=b.rows.get(key)||[];
 list.push({key,name:(left[0]||right[0]).name,kind:'Summon',current:left.length,alternative:right.length,ambiguous:left.length>1||right.length>1});
 }
 const attacks=new Set([...(a.playerSkills||[]),...(b.playerSkills||[])]);
 for(const name of attacks)list.push({key:'player|'+name,name,kind:'Player attack',current:Number(!!a.playerSkills?.includes(name)),alternative:Number(!!b.playerSkills?.includes(name)),ambiguous:false});
 const collect=(x,field)=>new Set((x[field]||[]).map(v=>v.name));
 const left=collect(a,'kitSkills'),right=collect(b,'kitSkills');
 const summons=new Set(list.filter(x=>x.kind==='Summon').map(x=>x.name));
 for(const name of new Set([...left,...right]))if(!attacks.has(name)&&!summons.has(name))list.push({key:'effect|'+name,name,kind:'Skill / modifier to resolve',current:Number(left.has(name)),alternative:Number(right.has(name)),ambiguous:false});
 const ld=collect(a,'kitDevotions'),rd=collect(b,'kitDevotions');
 for(const name of new Set([...ld,...rd]))list.push({key:'devotion|'+name,name,kind:'Devotion to resolve',current:Number(ld.has(name)),alternative:Number(rd.has(name)),ambiguous:false});
 return list;
}
function loadoutSimulationReadiness(a,b){
 if(!a?.scenario||!b?.scenario||!(a.rows instanceof Map)||!(b.rows instanceof Map))return null;
 const x=a.scenario,y=b.scenario;
 if(!x.character||x.character!==y.character||x.level!==y.level||x.classes!==y.classes||!x.difficulty||x.difficulty!==y.difficulty)return null;
 const kit=fullKitCoverage(a,b);
 const left=petGearDamageEvidence(a.bonusEntries),right=petGearDamageEvidence(b.bonusEntries);
 const gear=Object.keys({...left.sums,...right.sums}).sort().map(type=>({type,current:left.sums[type]??null,alternative:right.sums[type]??null,delta:Object.hasOwn(left.sums,type)&&Object.hasOwn(right.sums,type)?right.sums[type]-left.sums[type]:null}));
 const sources=kit.map(k=>({key:k.key,name:k.name,kind:k.kind,current:k.current,alternative:k.alternative,issues:[...(k.ambiguous?['Multiple report records']:[]),...(!k.current||!k.alternative?['Unreported on one side; absence unverified']:[]),k.kind==='Summon'||k.kind==='Player attack'?'Effective damage, population and rotation not verified':'Effect role, activation and uptime not verified']}));
 return {status:'incomplete',winner:null,sources,gear,excluded:[left.excluded,right.excluded],notes:[...(a.notes||[]),...(b.notes||[])],blockers:['Effective combat source inputs are not verified for both reports','Target scaling and mitigation remain unverified']};
}
function reportedPetBonusSensitivity(rows){
 const result=[];
 if(!Array.isArray(rows))return result;
 const types=['Physical','Pierce','Fire','Cold','Lightning','Poison','Life','Aether','Chaos'];
 const all=rows.find(x=>x.type==='All');
 for(const type of types){
 const typed=rows.find(x=>x.type===type);
 // Both explicit totals must be present in both reports; absence is not a zero.
 if(!all||!typed||![all.current,all.alternative,typed.current,typed.alternative].every(v=>Number.isFinite(v)&&v>=0&&v<=100000))continue;
 const current=1+(all.current+typed.current)/100,alternative=1+(all.alternative+typed.alternative)/100;
 result.push({type,current,alternative,relative:(alternative/current-1)*100,verified:false});
 }
 return result;
}
function pairedAttackRangeEvidence(left,right){
 const map=rows=>{
 const out=new Map();
 for(const s of rows||[])for(const a of s.attacks||[]){
 if(!s.name||!a.variant||!a.record)continue;
 const id=JSON.stringify([s.name.trim().toLowerCase(),a.variant,a.record]);
 const row={name:s.name,variant:a.variant,record:a.record,summonRank:s.entry,attackRank:a.attackRank,components:a.components};
 out.set(id,out.has(id)?null:row);
 }
 return out;
 };
 const a=map(left),b=map(right);
 return [...new Set([...a.keys(),...b.keys()])].map(id=>{
 const x=a.get(id),y=b.get(id);
 const valid=r=>r&&Number.isSafeInteger(r.summonRank)&&r.summonRank>0&&Number.isSafeInteger(r.attackRank)&&r.attackRank>0&&Array.isArray(r.components)&&r.components.length&&r.components.every(c=>c&&typeof c.type==='string'&&Number.isFinite(c.min)&&Number.isFinite(c.max)&&c.min>=0&&c.max>=c.min)&&new Set(r.components.map(c=>c.type)).size===r.components.length;
 const comparable=valid(x)&&valid(y)&&x.components.length===y.components.length&&x.components.every(c=>y.components.some(v=>v.type===c.type));
 const components=comparable?x.components.map(c=>{const v=y.components.find(v=>v.type===c.type);return {type:c.type,current:[c.min,c.max],alternative:[v.min,v.max],delta:[v.min-c.min,v.max-c.max]}}):[];
 return {id,name:(x||y)?.name??'Ambiguous source',record:(x||y)?.record??null,variant:(x||y)?.variant??null,currentRank:x?.summonRank??null,alternativeRank:y?.summonRank??null,currentAttackRank:x?.attackRank??null,alternativeAttackRank:y?.attackRank??null,components,status:comparable?'Matched raw direct ranges':'Missing, ambiguous or incompatible attack evidence',verified:false};
 });
}
function pairedAttackRangeMarkup(a,b,models){
 if(!Array.isArray(models)||!models.length)return '<p>Creature model cache unavailable for paired attack inspection. Open the combat model workspace to load cached records.</p>';
 const rows=pairedAttackRangeEvidence(calibratedCreatureCoverage(models,a.rankRows),calibratedCreatureCoverage(models,b.rankRows));
 return '<details><summary>Paired rank-specific attack ranges</summary><p>Matches exact summon, creature variant and attack record across both reports. Raw direct ranges only, without equipment scaling, mitigation, attack timing or population. Unmatched records are not assumed absent. No winner.</p>'+(rows.map(r=>'<section class="army-card"><strong>'+esc(r.name)+' · '+esc(r.record??'Unknown')+'</strong><p>'+esc(r.variant??'Unknown')+' · summon rank '+esc(String(r.currentRank??'Unknown'))+' / '+esc(String(r.alternativeRank??'Unknown'))+' · attack rank '+esc(String(r.currentAttackRank??'Unknown'))+' / '+esc(String(r.alternativeAttackRank??'Unknown'))+'</p><p>'+esc(r.status)+'</p>'+r.components.map(c=>'<p>'+esc(c.type)+': '+c.current.join('–')+' → '+c.alternative.join('–')+' (raw)</p>').join('')+'</section>').join('')||'<p>No exact paired attack records resolved.</p>')+'</details>';
}
function loadoutSensitivityMarkup(x){
 const rows=reportedPetBonusSensitivity(x.gear);
 return '<details><summary>Isolated reported damage multiplier comparison</summary><p>For a fixed hypothetical raw hit, only explicitly reported all-damage and typed pet percentages present on both sides are compared. Assumes additive percentages, identical base damage and unchanged skill mechanics. Not a gear recommendation or effective DPS.</p>'+(rows.length?rows.map(r=>'<p>'+esc(r.type)+' · '+r.current.toFixed(3)+'× → '+r.alternative.toFixed(3)+'× · '+(r.relative>0?'+':'')+r.relative.toFixed(2)+'% hypothetical relative change</p>').join(''):'<p>No damage type has both required explicit totals on both reports.</p>')+'</details>';
}
function pairedLoadoutRankRows(left,right){
 const key=r=>String(r.mastery||'').trim().toLowerCase()+'|'+String(r.name||'').trim().toLowerCase();
 const a=new Map(cabalistRankAudit(left||[]).map(r=>[key(r),r])),b=new Map(cabalistRankAudit(right||[]).map(r=>[key(r),r]));
 return [...new Set([...a.keys(),...b.keys()])].map(k=>{
 const x=a.get(k),y=b.get(k),current=x?.calibratedEstimate??null,alternative=y?.calibratedEstimate??null;
 const comparable=current!==null&&alternative!==null&&x.saved===y.saved;
 return {name:(x||y).name,current,alternative,delta:comparable?alternative-current:null,reason:comparable?'Conditional paired-export estimate':current!==null&&alternative!==null?'Invested ranks changed; equipment-only delta withheld':'Missing or ambiguous rank evidence',verified:false};
 });
}
function pairedLoadoutRankMarkup(a,b){
 const rows=pairedLoadoutRankRows(a.rankRows,b.rankRows);
 const show=v=>v===null?'Unknown':String(v);
 return '<details open><summary>Paired-report skill rank estimates</summary><p class="muted">Only sampled structured skills with explicit gear totals are eligible. Estimates are diagnostic, not verified effective ranks. Equipment-only differences require matching invested ranks.</p>'+(rows.length?'<div class="table-scroll"><table><thead><tr><th>Skill</th><th>Current</th><th>Alternative</th><th>Change</th></tr></thead><tbody>'+rows.map(r=>'<tr><td>'+esc(r.name)+'<br><small>'+esc(r.reason)+'</small></td><td>'+show(r.current)+'</td><td>'+show(r.alternative)+'</td><td>'+show(r.delta)+'</td></tr>').join('')+'</tbody></table></div>':'<p>No rank rows available in the reports.</p>')+'</details>';
}
function pairedSupportEvidence(skills){
 const parents={'undead legion':'Raise Skeletons','will of the crypt':'Raise Skeletons','mend flesh':'Summon Familiar','storm spirit':'Summon Familiar','lightning strike':'Summon Familiar','ember claw':'Summon Hellhound','hellfire':'Summon Hellhound','rotting fumes':'Summon Blight Fiend','blight burst':'Summon Blight Fiend'};
 const rows=new Map(),counts=new Map();
 for(const s of skills||[]){const owner=String(s?.name||'').trim().toLowerCase();if(owner)counts.set(owner,(counts.get(owner)||0)+1)}
 for(const s of skills||[]){
 const owner=String(s?.name||'').trim().toLowerCase();
 if(!owner||!Number.isSafeInteger(s.rank)||s.rank<=0||counts.get(owner)!==1)continue;
 let anchor=null;
 for(const raw of s.lines||[]){
 if(typeof raw!=='string'||!raw.trim())continue;
 const depth=raw.search(/\S/),line=raw.trim();
 if(/^Bonus to All Pets$/i.test(line)){anchor=depth;continue}
 if(anchor!==null&&depth<=anchor)anchor=null;
 const scope=anchor!==null?'Explicit all-pet section':parents[owner]?'Linked to '+parents[owner]+'; target unresolved':null;
 if(!scope)continue;
 const e=combatModifierLine(line);
 if(!e||!e.label)continue;
 const id=JSON.stringify([owner,scope,e.kind,e.label.toLowerCase(),e.unit]);
 const prior=rows.get(id);
 if(prior){if(prior.value!==e.value)prior.ambiguous=true;continue}
 rows.set(id,{id,owner:s.name,scope,label:e.label,unit:e.unit,value:e.value,rank:s.rank,ambiguous:false});
 }
 }
 return rows;
}
function pairedSupportRows(left,right){
 const a=pairedSupportEvidence(left),b=pairedSupportEvidence(right);
 return [...new Set([...a.keys(),...b.keys()])].map(id=>{
 const x=a.get(id),y=b.get(id),r=x||y,current=x&&!x.ambiguous?x.value:null,alternative=y&&!y.ambiguous?y.value:null;
 return {owner:r.owner,scope:r.scope,label:r.label,unit:r.unit,current,alternative,delta:current!==null&&alternative!==null?alternative-current:null,verified:false};
 });
}
function pairedSupportMarkup(a,b){
 const rows=pairedSupportRows(a.kitSkills,b.kitSkills),show=(v,u)=>v===null?'Unknown':String(Number(v.toFixed(3)))+u;
 return '<details><summary>Supporting skill effect comparison</summary><p class="muted">Reported lines only. Linked skill ownership does not establish target coverage; explicit all-pet sections do not establish uptime. No effects are summed or applied to damage predictions. Missing and conflicting lines remain unknown.</p>'+(rows.length?'<div class="table-scroll"><table><thead><tr><th>Source / scope</th><th>Current</th><th>Alternative</th><th>Change</th></tr></thead><tbody>'+rows.map(r=>'<tr><td>'+esc(r.owner+' · '+r.label)+'<br><small>'+esc(r.scope)+'</small></td><td>'+show(r.current,r.unit)+'</td><td>'+show(r.alternative,r.unit)+'</td><td>'+show(r.delta,r.unit==='%'?' pp':r.unit)+'</td></tr>').join('')+'</tbody></table></div>':'<p>No comparable supporting lines reported.</p>')+'</details>';
}
function pairedDevotionEvidence(devotions){
 const out=new Map(),counts=new Map();
 const norm=s=>String(s||'').trim().toLowerCase().replace(/’/g,"'");
 for(const d of devotions||[]){const key=norm(d?.name);if(key)counts.set(key,(counts.get(key)||0)+1)}
 for(const d of devotions||[]){
 const key=norm(d?.name);if(!key||counts.get(key)!==1||!Number.isSafeInteger(d.stars)||d.stars<=0)continue;
 const fields={chance:[],recharge:[],duration:[],binding:[],procRank:[]};
 for(const raw of d.lines||[]){
 const line=String(raw).trim();let m;
 if((m=line.match(/^(\d+(?:\.\d+)?)% Chance (?:on|when) .+$/i))&&Number(m[1])<=100)fields.chance.push(Number(m[1]));
 if((m=line.match(/^(\d+(?:\.\d+)?) Seconds? (?:Skill )?Recharge$/i)))fields.recharge.push(Number(m[1]));
 if((m=line.match(/^(\d+(?:\.\d+)?) Seconds? Duration$/i)))fields.duration.push(Number(m[1]));
 if((m=line.match(/^Bound (?:to|skill:)\s*(.+)$/i)))fields.binding.push(m[1].trim());
 if((m=line.match(/^Proc Rank:\s*(\d+)\/(\d+)$/i))&&Number(m[1])<=Number(m[2]))fields.procRank.push(m[1]+'/'+m[2]);
 }
 const one=v=>new Set(v).size===1?v[0]:null;
 out.set(key,{name:d.name,stars:d.stars,fields:Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,one(v)])),conflicts:Object.keys(fields).filter(k=>new Set(fields[k]).size>1),verified:false,uptime:null});
 }
 return out;
}
function pairedDevotionMarkup(a,b){
 const left=pairedDevotionEvidence(a.kitDevotions),right=pairedDevotionEvidence(b.kitDevotions),keys=[...new Set([...left.keys(),...right.keys()])];
 const show=v=>v==null?'Unknown':String(v);
 const fields=[['chance','Reported trigger chance','%'],['recharge','Reported recharge',' s'],['duration','Reported duration',' s'],['binding','Explicit binding',''],['procRank','Explicit proc rank','']];
 return '<details><summary>Devotion activation evidence</summary><p class="muted">Constellation allocation is not proc rank. Report lines may mix passive and triggered effects; these fields are diagnostic only. Trigger delivery, effective cooldown, actual uptime and pet coverage remain unverified. No temporary bonuses enter permanent totals.</p>'+keys.map(k=>{
 const x=left.get(k),y=right.get(k);
 return '<section class="army-card"><strong>'+esc((x||y).name)+'</strong><p>Allocated stars: '+show(x?.stars)+' / '+show(y?.stars)+' (current / alternative)</p>'+fields.map(([id,label,unit])=>'<p>'+label+': '+esc(show(x?.fields[id])+(x?.fields[id]!=null?unit:''))+' / '+esc(show(y?.fields[id])+(y?.fields[id]!=null?unit:''))+'</p>').join('')+((x?.conflicts.length||y?.conflicts.length)?'<p class="warn">Conflicting report lines withheld.</p>':'')+'</section>';
 }).join('')+(keys.length?'':'<p>No unambiguous devotion allocations reported.</p>')+'</details>';
}
function loadoutSimulationMarkup(a,b){
 const x=loadoutSimulationReadiness(a,b);
 if(!x)return '<p>Automatic loadout comparison requires matching character, class, level and known difficulty.</p>';
 const fmt=v=>v===null?'Not reported':String(v)+'%';
 return '<section class="army-card"><h3>Automatic loadout evidence comparison</h3><p><strong>Simulation blocked — no automatic winner</strong></p><p>Compare reported equipment bonuses and combat-source coverage from the two selected reports. Session difficulty is not verified. Raw last-difficulty: '+esc(a.scenario.difficultyEvidence?.rawLastDifficulty??'Unknown')+' / '+esc(b.scenario.difficultyEvidence?.rawLastDifficulty??'Unknown')+' (unmapped). These are evidence differences, not effective damage differences.</p>'+pairedLoadoutRankMarkup(a,b)+pairedSupportMarkup(a,b)+pairedDevotionMarkup(a,b)+pairedAttackRangeMarkup(a,b,petModelData?.models)+'<details open><summary>Reported additive pet damage bonuses</summary>'+(x.gear.length?'<div class="boss-compare-grid">'+x.gear.map(g=>'<div class="army-card"><strong>'+esc(g.type)+'</strong><p>Current: '+fmt(g.current)+' · Alternative: '+fmt(g.alternative)+'</p><small>'+(g.delta===null?'Delta unavailable':(g.delta>0?'+':'')+g.delta+' percentage points')+'</small></div>').join('')+'</div>':'<p>No supported explicit bonus values reported.</p>')+'<p class="muted">Excluded or unsupported bonus entries: '+x.excluded[0]+' current / '+x.excluded[1]+' alternative. Unreported is not zero. Totals include only supported explicit equipment tooltip lines.</p></details>'+loadoutSensitivityMarkup(x)+'<details><summary>Source-level blockers ('+x.sources.length+')</summary>'+x.sources.map(k=>'<p><strong>'+esc(k.name)+'</strong> · '+esc(k.kind)+'<br><small>'+esc(k.issues.join('; '))+'</small></p>').join('')+'</details><p class="muted">'+esc(x.blockers.join('; '))+'</p></section>';
}
function fullKitPanel(a,b){
 const kit=fullKitCoverage(a,b),sources=kit.filter(x=>x.kind==='Summon'||x.kind==='Player attack'),effects=kit.filter(x=>!sources.includes(x));
 const cell=n=>n===0?'Not reported':n===1?'Reported':'Multiple records';
 const rows=items=>items.map(x=>'<div class="army-card"><strong>'+esc(x.name)+'</strong><small>'+esc(x.kind)+'</small><div class="army-pair"><div>Current: '+cell(x.current)+'</div><div>Alternative: '+cell(x.alternative)+'</div></div><small>'+esc(x.ambiguous?'Ambiguous source — resolve before simulation':x.kind==='Summon'||x.kind==='Player attack'?'Needs resolved attacks, effective damage and timing':'Needs effect classification; do not count as independent damage')+'</small></div>').join('');
 return '<section class="army-card"><h3>Full-kit simulation readiness</h3><p><strong>'+sources.length+' detected combat sources · '+effects.length+' skill/devotion entries to review</strong></p><p>Both reports are scanned automatically. These are named sources, not creature counts. No whole-kit DPS verdict until effective attack data is available.</p><details open><summary>Detected summons and player attacks</summary>'+(rows(sources)||'<p>No supported combat sources reported.</p>')+'</details><details><summary>Skills, buffs and devotion evidence ('+effects.length+')</summary>'+(rows(effects)||'<p>No additional entries reported.</p>')+'</details><p class="muted">Unreported does not mean absent. Basic attacks, equipment procs, pet variants, rotation, conversions and uptime may still be missing.</p></section>';
}
function bossDraftClean(raw,options){
 const lookup=new Map(options.map(o=>[o.key,o]));
 if(!raw||typeof raw!=='object'||!Array.isArray(raw.rows)||raw.rows.length>32)return null;
 const duration=Number(raw.duration);
 if(!Number.isFinite(duration)||duration<5||duration>300)return null;
 const fields=['Hit','Hits','Count'],numeric=v=>typeof v==='string'&&v.length<=40&&/^(?:\d+(?:\.\d*)?|\.\d+)?$/.test(v)?v:'';
 const rows=[];
 for(const item of raw.rows){
 if(!item||typeof item!=='object')return null;
 const source=lookup.get(item.source);
 if(!source)continue;
 const row={source:source.key,attack:typeof item.attack==='string'?item.attack.slice(0,80):'',type:['Fire','Cold','Lightning','Aether','Chaos','Vitality','Acid'].includes(item.type)?item.type:'',resistance:'20',confirmed:false};
 if(typeof item.resistance==='string'&&item.resistance.length<=10&&/^-?\d+(?:\.\d+)?$/.test(item.resistance)&&Number(item.resistance)>=-100&&Number(item.resistance)<=100)row.resistance=item.resistance;
 for(const side of ['current','alternative']){
 const sameCoverage=item[side+'Available']===source[side];
 for(const field of fields)row[side+field]=sameCoverage&&source[side]?numeric(item[side+field]):'';
 }
 rows.push(row);
 }
 return {duration:String(duration),rows};
}
function bossDraftStorageKey(form){return 'dawndesk-boss-draft-v1:'+form.dataset.bossContext}
function bossDraftRead(form){
 return {duration:form.elements.duration.value,rows:[...form.querySelectorAll('[data-boss-row]')].map(row=>{
 const values={};for(const el of row.querySelectorAll('[data-field]'))if(el.dataset.field!=='confirmed')values[el.dataset.field]=el.value;
 const opt=row.querySelector('[data-field="source"]').selectedOptions[0];
 values.currentAvailable=opt?.dataset.current==='yes';values.alternativeAvailable=opt?.dataset.alternative==='yes';
 return values;
 })};
}
function bossDraftStatus(form,message){form.querySelector('[data-boss-draft-status]').textContent=message}
function bossSaveDraft(button){
 const form=button.form,raw=bossDraftRead(form);
 if(!raw.rows.some(r=>r.source)){bossDraftStatus(form,'Choose at least one source first.');return}
 try{localStorage.setItem(bossDraftStorageKey(form),JSON.stringify(raw));bossDraftStatus(form,'Draft saved locally. Reconfirm every component after loading.')}catch(e){bossDraftStatus(form,'Could not save this draft.')}
}
function bossLoadDraft(button){
 const form=button.form,optionList=[...form.querySelector('template').content.querySelector('[data-field="source"]').options].filter(o=>o.value).map(o=>({key:o.value,current:o.dataset.current==='yes',alternative:o.dataset.alternative==='yes'}));
 let raw;try{raw=JSON.parse(localStorage.getItem(bossDraftStorageKey(form))||'null')}catch(e){raw=null}
 const clean=bossDraftClean(raw,optionList);
 if(!clean||!clean.rows.length){bossDraftStatus(form,'No compatible saved draft for this character, level and difficulty.');return}
 const list=form.querySelector('[data-boss-rows]');list.replaceChildren();form.elements.duration.value=clean.duration;
 for(const data of clean.rows){
 list.appendChild(form.querySelector('template').content.cloneNode(true));
 for(const el of list.lastElementChild.querySelectorAll('[data-field]'))if(el.dataset.field!=='confirmed')el.value=data[el.dataset.field]??'';
 }
 bossUpdate(form);bossDraftStatus(form,'Draft loaded. Verify hit values, activity and source coverage for these exact loadouts before confirming.');
}
function bossClearDraft(button){
 const form=button.form;try{localStorage.removeItem(bossDraftStorageKey(form));bossDraftStatus(form,'Saved draft removed. Current inputs retained.')}catch(e){bossDraftStatus(form,'Could not remove saved draft.')}
}
function bossContributionRows(result){
 return result.breakdown.map(x=>({...x,currentShare:result.currentDamage>0?100*(x.current/result.currentDamage):0,alternativeShare:result.alternativeDamage>0?100*(x.alternative/result.alternativeDamage):0})).sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta));
}
function bossRowMarkup(options){
 const input=(side,key,label,step)=>'<label>'+label+'<input data-field="'+side+key+'" type="number" min="0" step="'+step+'"></label>';
 const fields=side=>'<fieldset data-side="'+side+'"><legend>'+(side==='current'?'Current':'Alternative')+'</legend>'+input(side,'Hit','Typed damage per landed hit','any')+input(side,'Hits','Landed hits per attacker in encounter','1')+input(side,'Count','Attackers represented','1')+'</fieldset>';
 return '<section class="army-card" data-boss-row><label>Attack source<select data-field="source"><option value="">Choose source</option>'+options.map(o=>'<option value="'+esc(o.key)+'" data-current="'+(o.current?'yes':'no')+'" data-alternative="'+(o.alternative?'yes':'no')+'">'+esc(o.name)+(o.current&&o.alternative?'':o.current?' (current report only)':' (alternative report only)')+'</option>').join('')+'</select></label><label>Attack name<input data-field="attack" maxlength="80" placeholder="e.g. basic attack"></label><label>Damage type<select data-field="type"><option value="">Choose type</option>'+['Fire','Cold','Lightning','Aether','Chaos','Vitality','Acid'].map(t=>'<option>'+t+'</option>').join('')+'</select></label><label>Assumed target resistance (%)<input data-field="resistance" type="number" min="-100" max="100" value="20"></label><div class="army-pair">'+fields('current')+fields('alternative')+'</div><label><input type="checkbox" data-field="confirmed"> I verified this unique attack component, activity and any source absence. Hit values include rank, gear, buffs and conversion but exclude boss resistance.</label><button type="button" onclick="bossRemove(this)">Remove component</button></section>';
}
function bossRemove(button){const form=button.closest('form');button.closest('[data-boss-row]').remove();bossUpdate(form)}
function bossAdd(button){
 const form=button.form,list=form.querySelector('[data-boss-rows]');
 if(list.children.length>=32)return;
 list.appendChild(form.querySelector('template').content.cloneNode(true));bossUpdate(form);
}
function bossEdit(form,event){
 const row=event.target.closest('[data-boss-row]');
 if(event.target.name==='duration'){
 for(const el of form.querySelectorAll('[data-field="confirmed"]'))el.checked=false;
 }
 if(row&&event.target.dataset.field!=='confirmed'){
 row.querySelector('[data-field="confirmed"]').checked=false;
 if(['source','type'].includes(event.target.dataset.field))for(const el of row.querySelectorAll('fieldset input'))el.value='';
 }
 bossUpdate(form);
}
function bossUpdate(form){
 const out=form.querySelector('[data-boss-result]'),rows=[...form.querySelectorAll('[data-boss-row]')].map(row=>{
 const get=k=>row.querySelector('[data-field="'+k+'"]'),source=get('source'),option=source.selectedOptions[0],player=source.value.startsWith('player|');
 const data={source:source.value,attack:get('attack').value,type:get('type').value,resistance:get('resistance').value,confirmed:get('confirmed').checked};
 for(const side of ['current','alternative']){
 const available=option?.dataset[side]==='yes';
 data[side+'Available']=available;
 row.querySelector('[data-side="'+side+'"]').disabled=!available;
 get(side+'Count').disabled=player;
 if(player)get(side+'Count').value='1';
 data[side]={hit:get(side+'Hit').value,hits:get(side+'Hits').value,count:player?1:get(side+'Count').value};
 }
 return data;
 });
 const result=bossEncounter(rows,form.elements.duration.value);
 if(result.error){out.textContent=result.error;return}
 const fmt=n=>new Intl.NumberFormat(undefined,{maximumFractionDigits:1}).format(n);
 const verdict=result.verdict==='tie'?'Tie':result.verdict==='alternative'?'Alternative leads':'Current leads';
 out.innerHTML='<strong>'+verdict+' for entered components</strong><div class="army-pair">'+['current','alternative'].map(side=>'<div><h5>'+side+'</h5><strong class="army-bonus-value">'+esc(fmt(result[side+'Dps']))+'</strong><small>Scenario damage per second</small><p>'+esc(fmt(result[side+'Damage']))+' damage over '+result.seconds+'s</p></div>').join('')+'</div><p>Relative index: '+(result.index===null?'Unavailable (no positive baseline or index overflow)':'current 100 · alternative '+esc(fmt(result.index)))+'</p><h4>Damage breakdown</h4>'+bossContributionRows(result).map(x=>'<div class="army-card"><strong>'+esc(x.source.replace(/^(mastery|grant|player)\|/,''))+' · '+esc(x.attack)+' · '+esc(x.type)+'</strong><p>'+esc(fmt(x.current))+' → '+esc(fmt(x.alternative))+' damage</p><div class="boss-share"><span style="width:'+Math.min(100,Math.max(0,x.currentShare))+'%"></span></div><small>Current share: '+esc(fmt(x.currentShare))+'%</small><div class="boss-share alt"><span style="width:'+Math.min(100,Math.max(0,x.alternativeShare))+'%"></span></div><small>Alternative share: '+esc(fmt(x.alternativeShare))+'% · damage change: '+esc(fmt(x.delta))+'</small></div>').join('')+'<p class="muted">Not measured or whole-army DPS. Other attacks, damage over time, procs and physical mitigation excluded.</p>';
}
function bossPanel(a,b){
 const difficulty=a.scenario.difficulty;
 if(!difficulty||difficulty!==b.scenario.difficulty)return '<h3>Generic single-target boss</h3><p>Insufficient data. Both reports need the same known difficulty.</p>';
 const options=bossSources(a,b),row=bossRowMarkup(options),context=JSON.stringify([a.scenario.character,a.scenario.level,a.scenario.classes,difficulty]);
 return loadoutSimulationMarkup(a,b)+fullKitPanel(a,b)+'<h3>Experimental boss simulator · multi-component scenario</h3><p>Compare covered attacks from '+esc(difficulty)+' reports. Enter a separate row for each distinct attack and damage type. A source appearing in only one report is not automatically absent in combat: confirm its absence before using that row.</p><form data-boss-context="'+esc(context)+'" oninput="bossEdit(this,event)" onsubmit="bossUpdate(this);return false"><label>Encounter duration (seconds)<input name="duration" type="number" min="5" max="300" value="30"></label><div data-boss-result role="status">Enter verified component inputs to compare.</div><details><summary>Attack inputs and assumptions</summary><p>Resistance is assumed identical for each damage type across both loadouts and all rows of that type. Landed hits already include downtime. Do not count the same damage twice. For mixed attackers, choose a representative average only if justified. This is not an automatic combat log or measured DPS.</p><div data-boss-rows>'+row+'</div><template>'+row+'</template><button type="button" onclick="bossAdd(this)">Add attack component</button> <button type="submit">Calculate encounter</button><div class="boss-draft-controls"><button type="button" onclick="bossSaveDraft(this)">Save draft</button><button type="button" onclick="bossLoadDraft(this)">Load draft</button><button type="button" onclick="bossClearDraft(this)">Delete saved draft</button></div><p data-boss-draft-status aria-live="polite" class="muted">Drafts stay in this browser. Loaded inputs always require confirmation.</p></details></form>';
}

function armyReportPanel(d){
 const controls=armyExchangePanel()+'<h3>Compare army reports</h3><p>Compare your current report with a second complete loadout report from the same Cabalist. A report is a saved snapshot, not proof of a live weapon swap. Matching exported campaign labels do not prove matching session modes. Use the same difficulty. Both columns use the same target-independent scenario: reported summon and equipment fields before combat. Confirm matching buff and target conditions in game.</p><label>Alternative DawnDesk complete report<input type="file" accept=".json,application/json" onchange="loadArmyAlternative(this.files[0])"></label>'+
 '<button onclick="armyUseCurrent()">Use current as alternative</button>'+(armyAlternative?'<button onclick="armyClear()">Clear alternative</button>':'');
 if(armyMessage)return controls+'<p role="status">'+esc(armyMessage)+'</p>';
 if(!armyAlternative)return controls+'<p>Choose a complete report from Build advice → Download complete report. Export both weapon sets separately after syncing. Redacted calibration excerpts may omit required fields; do not substitute them for complete reports.</p>';
 let a;try{a=armySnapshot(d)}catch(e){return controls+'<p>'+esc(e.message)+'</p>'}
 const b=armyAlternative,result=armyCompare(a,b);
 if(result.error)return controls+'<p role="status">'+esc(result.error)+'</p>';
 const cell=list=>list.length?list.map(armyContribution).join(''):'No matching source reported';
 const changeSummary=r=>{
 if(r.before.length!==1||r.after.length!==1)return '';
 const old=r.before[0],next=r.after[0];
 if(old.rank!==next.rank||old.scaling!==next.scaling||old.lines.join('\n')!==next.lines.join('\n'))return '<small>Reported fields changed</small>'+armyDamageChanges(old,next).map(l=>'<small>'+esc(l)+'</small>').join('');
 return '<small>Matching reported fields</small>';
 };
 const roster=result.rows.map(r=>'<article class="army-card"><div class="army-card-heading"><strong>'+esc((r.before[0]||r.after[0]).name)+'</strong><small>'+esc(r.status)+'</small>'+changeSummary(r)+'</div><div class="army-pair"><div><h5>Current</h5>'+cell(r.before)+'</div><div><h5>Alternative</h5>'+cell(r.after)+'</div></div></article>').join('');
 const same=(x,y)=>JSON.stringify(x)===JSON.stringify(y);
 const unchanged=result.rows.filter(r=>r.before.length===1&&r.after.length===1&&same(r.before,r.after)).length;
 const bonusRows=armyBonusComparison(a.bonusEntries,b.bonusEntries);
 const fmtBonus=x=>x?'<strong class="army-bonus-value">'+esc(Number(x.value.toFixed(2))+x.unit)+'</strong><small class="army-bonus-evidence">'+x.count+' reported entries'+(x.partial?' · '+x.partial+' partial':'')+'</small>':'Not reported';
 const summary='<h4>Reported equipment bonus sums</h4><p class="muted">Arithmetic sums of unambiguous reported fields only, not complete character totals. Missing fields are not zero. Changes in coverage can alter these sums.</p>'+bonusRows.map(r=>'<div class="army-card"><strong>'+esc((r.before||r.after).label)+'</strong><div class="army-pair"><div><h5>Current</h5>'+fmtBonus(r.before)+'</div><div><h5>Alternative</h5>'+fmtBonus(r.after)+'</div></div><small>'+esc(r.before&&r.after?(r.before.value===r.after.value?'Matching reported sum':'Reported sum change: '+Number((r.after.value-r.before.value).toFixed(2))+r.after.unit):'Reported on one side only; actual gain or loss unknown')+'</small></div>').join('');
 const sourceList=lines=>lines.length?'<ul>'+lines.map(l=>'<li>'+esc(l)+'</li>').join('')+'</ul>':'No matching fields reported';
 const petDefense=snapshot=>[...snapshot.protection,...[...snapshot.rows.values()].flat().flatMap(row=>row.lines.filter(armyDefenseLine).map(l=>row.name+' ('+row.source+') · '+l.trim()))];
 const pair=(heading,left,right)=>'<h4>'+heading+'</h4><div class="army-pair"><div><h5>Current</h5>'+sourceList(left)+'</div><div><h5>Alternative</h5>'+sourceList(right)+'</div></div>';
 const resistance=value=>value==null?'Unknown':value+'%';
 const difficultyNote=!a.scenario.difficulty||!b.scenario.difficulty?'<p>Difficulty missing from one or both reports. Verify it before interpreting resistance changes.</p>':'';
 const defense=[...new Set([...a.defenses.keys(),...b.defenses.keys()])].map(k=>'<li>'+esc(k)+' · '+resistance(a.defenses.get(k))+' → '+resistance(b.defenses.get(k))+'</li>').join('');
 return controls+bossPanel(a,b)+difficultyNote+'<p>Reported summon sources · '+result.rows.filter(r=>r.before.length&&r.after.length).length+' shared · '+result.rows.filter(r=>!r.before.length).length+' alternative only · '+result.rows.filter(r=>!r.after.length).length+' current only. Counts describe named sources, not active creatures.</p>'+
 '<details '+(unchanged===result.rows.length?'':'open')+'><summary>Summon details · '+unchanged+' identical reported sources</summary><div class="army-cards">'+roster+'</div></details>'+summary+'<h4>Skeleton capacity evidence</h4><div class="army-pair"><div><h5>Current</h5>'+armySkeletonView(a.skeleton)+'</div><div><h5>Alternative</h5>'+armySkeletonView(b.skeleton)+'</div></div>'+
 pair('Direct bonuses to all pets · equipment tooltips',a.offense,b.offense)+
 pair('Pet protection · equipment and summon reports',petDefense(a),petDefense(b))+
 '<h4>Player protection · displayed resistances</h4>'+(defense?'<ul>'+defense+'</ul>':'<p>No displayed resistances reported.</p>')+
 '<p>Insufficient data for whole-army damage. The reports do not establish each active pet’s attacks, damage mix, uptime and target defenses.</p>'+
 '<details><summary>Report quality warnings · '+(a.notes.length+b.notes.length)+'</summary><ul>'+[...new Set([...a.notes.map(n=>'Current: '+n),...b.notes.map(n=>'Alternative: '+n)])].map(n=>'<li>'+esc(n)+'</li>').join('')+'</ul></details>';
}
function armyClear(){armyRead++;armyAlternative=null;armyMessage='';render()}
function armyUseCurrent(){
 armyRead++;armyMessage='';
 try{armyAlternative=armySnapshot(S.data)}catch(e){armyAlternative=null;armyMessage=e.message}
 render();
}
async function loadArmyAlternative(file){
 if(!file)return;
 const id=++armyRead;
 let snapshot=null,message='';
 try{
 if(file.size>32*1024*1024)throw Error('Choose a report under 32 MiB.');
 const report=JSON.parse(await file.text());
 snapshot=armySnapshot(report.data);
 }catch(e){message=e instanceof SyntaxError?'The selected file is not valid JSON.':e.message}
 if(id!==armyRead)return;
 armyAlternative=snapshot;armyMessage=message;render();
}

let scenarioType='',scenarioAll=false;
function scenarioEvidence(t,type,partial=false){
 const map=comparisonMap(t),mechanics=abilityEvidence(t,buildSkill,type,'Pet & summon');
 return {map,mechanics,score:weightedEvidence([...map.values()].filter(r=>buildRelevant(r,'Pet & summon',type,buildSkill)))+abilityPoints(mechanics),readable:!partial&&!!cleanRolledText(t)};
}
function scenarioInputs(d){
 const gear=(d.equipment||[]).map((e,j)=>({e,j,src:equippedEvidenceSource(e)}));
 const owned=(S.inventory||[]).map((i,n)=>({i,n,slot:slot(i)})).filter(x=>{
 const req=actualRequirement(x.i),review=requirementReview(x.i,d);
 return gearSlots.includes(x.slot)&&req!==null&&req<=Number(d.character.level)&&!review.blocked&&!review.rows.some(r=>r.have===null)&&!!cleanRolledText(x.i.rolledTooltip);
 });
 return {gear,owned};
}
function scenarioPlan(d,type,inputs=scenarioInputs(d)){
 const alternatives=inputs.owned.map(x=>({...x,next:scenarioEvidence(x.i.rolledTooltip,type)}));
 const groups=inputs.gear.map(g=>{
 const current=scenarioEvidence(g.src.text,type,g.src.partial);
 const options=[],tradeoffs=[];
 for(const x of alternatives){
 if(x.slot!==g.e.slot||!current.readable||!x.next.readable)continue;
 const diff=x.next.score-current.score;if(diff<=0)continue;
 const verdict=cautiousSwap(current,x.next);
 const setReview=setSwapReview(g.e,x.i);
 const row={...x,diff,why:verdict.why};
 if(!setReview.ok){tradeoffs.push({...row,why:'Known set membership would be lost; check active set bonuses'});continue}
 if(['Weapon','Off-hand'].includes(g.e.slot)){tradeoffs.push({...row,why:'Weapon pairing and conversion require manual review'});continue}
 if(verdict.ok)options.push(row);else tradeoffs.push(row);
 }
 return {...g,current,options,tradeoffs:tradeoffs.sort((a,b)=>b.diff-a.diff).slice(0,2)};
 });
 const picks=uniquePlan(groups),plan=groups.map(g=>({...g,pick:picks.find(p=>p.j===g.j)}));
 const before=plannedTotals(plan.map(g=>({...g,pick:null}))),after=plannedTotals(plan);
 const coverage=groups.filter(g=>g.current.readable).length;
 const currentScore=groups.filter(g=>g.current.readable).reduce((a,g)=>a+g.current.score,0);
 const gain=picks.reduce((a,p)=>a+p.diff,0);
 return {type,plan,before,after,coverage,total:groups.length,currentScore,gain,score:currentScore+gain,owned:alternatives.length};
}
function scenarioOpen(type){if(!adaptiveTypes.includes(type))return;scenarioType=type;scenarioAll=false;render();document.getElementById('scenarioJump')?.scrollIntoView({block:'start'})}
function scenarioCompareAll(){scenarioAll=true;scenarioType='';render();document.getElementById('scenarioJump')?.scrollIntoView({block:'start'})}
function openFarmDetails(){
 const target=document.getElementById('farmJump');
 if(!target){switchTab('Smart Farming');return;}
 for(let details=target.closest('details');details;details=details.parentElement.closest('details'))details.open=true;
 target.scrollIntoView({block:'start'});
}
function scenarioFarm(type){adaptiveSelect(type);openFarmDetails()}
function scenarioPanel(d){
 if(buildFocus!=='Pet & summon')return '';
 const types=adaptiveMode==='Locked'?[buildDamage]:adaptiveTypes;
 const controls=armyReportPanel(d)+'<div class="filters"><label>Preview damage focus<select onchange="scenarioOpen(this.value)"><option value="">Choose a focus</option>'+types.map(t=>'<option '+(t===scenarioType?'selected':'')+'>'+esc(t)+'</option>').join('')+'</select></label><button onclick="scenarioCompareAll()">Compare allowed focuses</button><button onclick="scenarioType=\'\';scenarioAll=false;render()">Clear preview</button></div>';
 if(!scenarioAll&&!types.includes(scenarioType))return card('<div id="scenarioJump"></div><h2>Alternative loadout lab</h2><p>Build an attainable, conservative equipment preview from your owned items without changing your selected focus. Compare all focuses on demand.</p>'+controls);
 const inputs=scenarioInputs(d),results=(scenarioAll?types:[scenarioType]).map(t=>scenarioPlan(d,t,inputs)).sort((a,b)=>b.score-a.score);
 const comparison=results.length>1?'<div class="scroll"><table class="delta-table"><thead><tr><th>Focus</th><th>Current evidence</th><th>Proposed evidence</th><th>Swaps</th></tr></thead><tbody>'+results.map(x=>'<tr><td><button onclick="scenarioOpen('+esc(JSON.stringify(x.type))+')">'+esc(x.type)+'</button></td><td>'+x.currentScore.toFixed(1)+'</td><td>'+x.score.toFixed(1)+'</td><td>'+x.plan.filter(g=>g.pick).length+'</td></tr>').join('')+'</tbody></table></div>':'';
 const x=results[0],changes=x.plan.filter(g=>g.pick),tradeoffs=x.plan.flatMap(g=>g.tradeoffs.map(p=>({...p,g}))).sort((a,b)=>b.diff-a.diff).slice(0,5);
 const changed=changes.map(g=>'<div class="planner-option">'+artwork(g.pick.i)+'<div><strong>'+esc(g.e.slot+' · '+g.pick.i.name)+'</strong><small>Replace '+esc(g.e.name)+' · +'+g.pick.diff.toFixed(1)+' evidence</small></div><button onclick="compare('+g.pick.n+');compareTarget='+d.equipment.filter((v,k)=>v.slot===g.e.slot&&k<g.j).length+';render()">Compare</button></div>').join('');
 const risks=tradeoffs.map(p=>'<div class="planner-option">'+artwork(p.i)+'<div><strong>'+esc(p.i.name)+'</strong><small>'+esc(p.g.e.name+' → '+p.why)+'</small></div><button onclick="compare('+p.n+');compareTarget='+d.equipment.filter((v,k)=>v.slot===p.g.e.slot&&k<p.g.j).length+';render()">Review</button></div>').join('');
 return card('<div id="scenarioJump"></div><h2>Alternative loadout lab</h2>'+controls+'<p class="muted">'+x.coverage+'/'+x.total+' equipped slots resolved · '+x.owned+' owned eligible entries. Scores are heuristic and not comparable to DPS.</p>'+comparison+'<h3>'+esc(x.type)+' preview</h3><p>'+changes.length+' conservative swap candidates · +'+x.gain.toFixed(1)+' evidence points within this focus.</p>'+(changed||'<p>No conservative positive replacements found.</p>')+'<h3>Higher-risk alternatives</h3>'+(risks||'<p>No positive-score rejected alternatives in the available evidence.</p>')+transitionPanel(d,x)+'<button onclick="scenarioFarm('+esc(JSON.stringify(x.type))+')">Use '+esc(x.type)+' focus and review farming</button><p class="muted">Maximum-weight slot matching; one owned entry per swap. Weapons and off-hands retained in the conservative plan. Requirements after combined swaps, set effects, conversion stacking and skill/devotion respecs are not simulated. Alternative focus may be promising but is not proven stronger. Compare buttons use your currently selected focus until you explicitly change it.</p>');
}

function buildAdvice(d){
 const gaps=(d.resistances||[]).filter(r=>r.name!=='Physical'&&Number(r.shown)<Number(r.cap)).sort((a,b)=>(b.cap-b.shown)-(a.cap-a.shown));
 let all=(S.inventory||[]).map((i,n)=>({i,n})).filter(({i})=>gearSlots.includes(slot(i)));
 const rows=all.map(({i,n})=>({i,n,...assessBuildItem(i,d,buildFocus,buildDamage,buildSkill)})).filter(x=>(x.bonuses.length||x.abilities.some(e=>e.points>0))&&(!buildLevelOnly||x.eligible)).sort((a,b)=>weightedEvidence(b.bonuses)+abilityPoints(b.abilities)-weightedEvidence(a.bonuses)-abilityPoints(a.abilities)||a.i.name.localeCompare(b.i.name));
 const compact=buildFocus==='Pet & summon'&&(d.character.masteries||[]).map(m=>String(m.name).toLowerCase()).sort().join('/')==='necromancer/occultist';
 const eq=d.equipment.map(e=>({e,t:comparisonText(e)})).filter(x=>!!cleanRolledText(x.t));
 const active=eq.flatMap(({e,t})=>[...comparisonMap(t).values()].filter(r=>r.scope==='pet').map(r=>({e,r})));
 let h=card('<h2>Build journal</h2><p class="muted">Choose a focus. This shortlist uses explicit calculated item bonuses, not a simulated damage score or an automatic upgrade verdict.</p><div class="filters"><select aria-label="Build focus" onchange="buildFocus=this.value;render()">'+opts(['Pet & summon','Player damage','Defense'],buildFocus)+'</select><select aria-label="Damage type" onchange="buildDamage=this.value;render()">'+opts(['Aether','Physical','Fire','Cold','Lightning','Vitality','Chaos','Acid','Pierce','Bleeding'],buildDamage)+'</select><label>Target skill <input id="buildSkill" value="'+esc(buildSkill)+'" onchange="buildSkill=this.value;render()"></label><button aria-pressed="'+buildLevelOnly+'" onclick="buildLevelOnly=!buildLevelOnly;render()">'+(buildLevelOnly?'Known level eligible only':'Include unknown / future levels')+'</button></div>');
 h+=(compact?'':buildRoadmap(d,rows)+priorityPanel(d,rows))+(buildFocus==='Pet & summon'?buildSection('Compare alternative damage focuses',adaptivePanel(d),true)+(compact?'':buildSection('Alternative loadout lab',scenarioPanel(d),true)):'')+(buildFocus==='Pet & summon'?(compact?'':buildSection('Smart farming assistant','<div id="farmJump"></div>'+farmPanel(d)+campaignEvidence(d),true))+buildSection('Summoner relic leads',relicLeadPanel(d))+buildSection('Acquisition evidence',acquisitionShortlist(d)):'')+equipmentCoverage(d)+card('<button onclick="this.nextElementSibling.textContent=saveBuildProfile()?\'Profile saved locally\':\'Unable to save profile\'">Save build profile</button><small role="status"></small>')+visualPlanner(d)+buildSection('Acquisition checklist',farmingJournal())+(buildFocus==='Pet & summon'?buildSection('Summoner command centre',armyRosterPanel(d)+skeletonScenarioPanel(d)+conversionPanel(d)+minionDashboard(d)): '')+buildSection('Skill and mastery analysis',(compact?'':pointPlanner(d))+devotionPlanner(d)+rankEvidencePanel(d)+skillLedger(d))+buildSection('Build synergies',rrEvidencePanel(d)+nativeSynergyEvidence(d)+synergyPanel(d)+setJournal(d))+buildSection('Character progression',progressionChart()+progressionPanel())+buildSection('Conservative combined loadout',loadoutPanel(d,rows))+buildSection('Gear candidates by slot',slotRecommendations(d,rows))+buildSection('Ability and conversion details',equippedMechanics(d))+buildSection('Recent inventory additions',recentLootPanel(d))+buildSection('Advanced scoring settings',weightControls(d)+abilityControls());
 h+=card('<h2>Defensive priorities</h2>'+(gaps.length?gaps.map(r=>'<div class="ledger-line"><span>'+esc(r.name)+'</span><b class="bad">'+(r.cap-r.shown)+' pp below cap</b></div>').join(''):'<p>No below-cap non-physical resistance reported.</p>')+'<p class="muted">Uses saved character values; does not predict resistance after a swap.</p>');
 h+=card('<h2>Equipped pet bonus evidence</h2><p class="muted">'+eq.length+' / '+d.equipment.length+' equipped entries have readable evidence (including partial sources). Missing armour, mastery, devotion and buff effects are not assumed zero. These are item contributions, not total pet stats.</p>'+(active.length?active.map(({e,r})=>'<div class="ledger-line"><span>'+esc(e.name)+'<small> · '+esc(r.label)+'</small></span><b>'+esc(r.value+r.unit)+'</b></div>').join(''):'<p>No unambiguous calculated pet bonuses resolved.</p>'));
 h+=card('<h2>Owned gear shortlist</h2><p class="muted">'+rows.length+' matching entries · '+all.filter(({i})=>!!cleanRolledText(i.rolledTooltip)).length+' / '+all.length+' owned gear entries have readable calculated tooltips. Ordered by adjustable heuristic weights on reported bonuses, not proven upgrade strength. Level eligibility does not check attributes or weapon compatibility.</p><div class="shortlist">'+rows.slice(0,60).map(x=>'<article class="catalogue-entry">'+artwork(x.i)+'<div><strong class="rarity-'+esc(rarityClass(candidateInfo(x.i).rarity))+'">'+esc(x.i.name)+'</strong><small>'+esc(slot(x.i)+' · '+x.i.location)+' · level '+esc(x.req??'unknown')+' · '+(weightedEvidence(x.bonuses)+abilityPoints(x.abilities)).toFixed(1)+' evidence points'+'</small>'+x.bonuses.map(r=>'<div class="native-line">'+esc('+'+r.value+r.unit+' '+r.label)+(r.scope==='pet'?' · Pet':'')+'</div>').join('')+abilityPanel(x.abilities)+detailedGrantedPanel(x.i.rolledTooltip)+x.comparisons.filter(c=>c.rows.length).map(c=>'<details><summary>Matched changes vs '+esc(c.e.name)+' · '+(weightedEvidence(c.rows.map(r=>({...r,value:r.delta})))).toFixed(1)+' matched points</summary>'+c.rows.map(r=>'<div class="native-line">'+esc(r.label)+' <span class="'+(r.delta>0?'good':'bad')+'">'+esc((r.delta>0?'+':'')+Number(r.delta.toFixed(2))+(r.unit?' pp':''))+'</span></div>').join('')+'</details>').join('')+'</div><div><button onclick="lootPreview('+x.n+')">Inspect</button><button onclick="compare('+x.n+')">Compare</button></div></article>').join('')+'</div>'+(rows.length>60?'<p>Showing 60 matching entries. Use inventory filters for the remainder.</p>':''));
 h+=card('<h2>Export</h2><button onclick="download()">Download complete report</button>');
 if(compact)h=cabalistDecisions(d,rows)+betaDetails('Army reports, boss comparison and break-even calculator',scenarioPanel(d))+betaDetails('Build settings and supporting records',h);
 return h;
}


let healthData=null,healthMessage='',healthBusy=false;
function goLibrary(){libraryMode=true;switchTab('Catalogue')}
function quickGuide(){
 const steps=[['01','Sync your character','Save in Grim Dawn, then use Sync in DawnDesk. Check the character level and last successful sync on Overview.','Overview'],['02','Choose your build','Open Build advice, choose Pet & summon and Aether, then open Summoner command centre and select the Aether skeleton army preset. Save your profile.','Build advice'],['03','Check new loot','Open Inventory & stash. Select Equipment only, Pet & summon and Level eligible only. Inspect an item or compare it with equipped gear.','Inventory & stash'],['04','Understand comparisons','Read the recommendation first. Check summon capacity, skill modifiers and conversion before ordinary damage gains. Unmatched does not mean absent.','Compare'],['05','Plan future equipment','Select a slot in Build advice. Review owned alternatives and catalogue targets. Open an item and press Track target to add it to your acquisition checklist.','Build advice'],['06','Review skills and devotions','Expand the mastery and devotion cards to see reported ranks, effects and pet bonuses. Focus build changes your primary skill, not your actual game allocation.','Skills & devotions']];
 return card('<div class="guide-title"><small>FIELD GUIDE</small><h2>How to use DawnDesk</h2><p>Start here if you are new. All analysis is read-only; DawnDesk never equips items or spends skill points for you.</p></div><div class="guide-steps">'+steps.map(([n,t,body,tab])=>'<article><span class="guide-number">'+n+'</span><div><h3>'+t+'</h3><p>'+body+'</p><button onclick="switchTab(\''+tab+'\')">Open '+tab+'</button></div></article>').join('')+'</div><details><summary>One-time database setup</summary><p>In Catalogue → Learned game records, discover game items and build/resume the index. In Skills & devotions, discover skills and build/resume the skill database. Run only one indexer at a time. Pause at a saved checkpoint before restarting or updating.</p><p>Artwork extraction is optional and only needed when the local cache lacks textures. It does not affect your saved character.</p></details><details><summary>How to interpret advice</summary><p>Potential upgrade means a relevant candidate passed conservative checks, not a guaranteed improvement. Situational alternative means there are trade-offs. Partial data means the actual comparison cannot be confirmed. Relevance points are adjustable heuristics, not DPS. Confirm gear swaps in game.</p></details>');
}

let storageData=null,storageBusy=false,storageMessage='';
function storageHtml(){
 if(!storageData)return '<p role="status">'+esc(storageMessage||'Refresh to measure local storage. Available on the desktop only.')+'</p>';
 const d=storageData,fmt=n=>Number.isFinite(n)?(n/1073741824).toFixed(2)+' GiB':'Unknown';
 const row=(name,n,min)=>'<div class="ledger-line"><span>'+name+'</span><b class="'+(min&&Number.isFinite(n)&&n<min*1073741824?'warn':'')+'">'+esc(fmt(n))+'</b></div>';
 return row('Windows free space',d.systemFree,10)+row('Workspace free space',d.workspaceFree,5)+row('Extracted artwork',d.artworkBytes,0)+row('Temporary workspace files',d.temporaryBytes,0)+'<p class="muted">Backend '+esc(d.backendVersion)+' · Measurements are on-demand. Windows and other applications can consume storage independently. Cache size is logical file bytes, not allocated disk size.</p><p role="status">'+esc(storageMessage)+'</p>';
}
function storagePanel(){if(mobileMode())return '';return card('<h2>Storage protection</h2><p>Temporary processing uses the installation drive with backend v0.69 or later. Keep at least 10–20 GiB free on Windows for normal operation.</p><button id="storageRefresh" onclick="refreshStorage()" '+(storageBusy?'disabled':'')+'>Refresh storage status</button><div id="storageBody">'+storageHtml()+'</div>')}
async function refreshStorage(){
 if(storageBusy||mobileMode())return;storageBusy=true;storageMessage='Measuring local files…';
 const b=el('storageRefresh');if(b)b.disabled=true;
 try{const r=await fetch('/api/storage-status',{cache:'no-store'});if(!r.ok)throw Error('Restart DawnDesk and approve backend v0.69 to enable storage monitoring.');const d=await r.json();if(!Number.isFinite(d.workspaceFree))throw Error('Storage measurements unavailable.');storageData=d;storageMessage='Storage status refreshed.'}
 catch(e){storageMessage=e.message}finally{storageBusy=false;const p=el('storageBody'),b=el('storageRefresh');if(p)p.innerHTML=storageHtml();if(b)b.disabled=false}
}

function healthPanel(){
 return card('<div class="page-heading"><div><h2>Database readiness</h2><small>Check what DawnDesk can actually analyse.</small></div><button onclick="refreshHealth()" id="healthRefresh" '+(healthBusy?'disabled':'')+'>Refresh status</button></div><div id="healthBody">'+healthHtml()+'</div>');
}
function healthHtml(){
 if(!healthData)return '<p role="status">'+esc(healthMessage||'Press Refresh status to inspect your local indexes.')+'</p>';
 const d=healthData,progress=(title,x)=>'<div class="health-progress"><h3>'+title+'</h3><p>'+x.resolved+' / '+x.total+' resolved · '+(x.auxiliary?x.auxiliary+' auxiliary · ':'')+x.remaining+' remaining · '+x.failed+' failed'+(x.deferred?' · '+x.deferred+' deferred':'')+'</p><progress max="'+(x.total||1)+'" value="'+x.resolved+'"></progress></div>';
 return '<div class="readiness"><div><b>'+d.items+'</b><small>Indexed items</small></div><div><b>'+d.skills+'</b><small>Indexed skill records</small></div><div><b>'+d.resolvedLinks+'/'+d.linked+'</b><small>Known links resolved</small></div></div>'+progress('Equipment records',d.itemStatus)+progress('Skill records',d.skillStatus)+'<p class="muted">Known links are not all possible game effects. Discovered paths include internal records; a full progress bar is not proof of complete game coverage.</p><div class="filters"><button onclick="goLibrary()">Open item database</button><button onclick="switchTab(\'Skills & devotions\')">Open skill database</button></div><p role="status">'+esc(healthMessage)+'</p>';
}
async function refreshHealth(){
 if(healthBusy)return;healthBusy=true;healthMessage='Reading local indexes…';const b=el('healthRefresh'),p=el('healthBody');if(b)b.disabled=true;if(p)p.innerHTML=healthHtml();
 try{const r=await fetch('/api/database-health');if(!r.ok)throw Error('Database status requires backend v0.51 or later. Restart DawnDesk and approve the backend update.');const d=await r.json();if(!d.itemStatus||!d.skillStatus)throw Error('Unexpected database response');healthData=d;healthMessage='Local status refreshed.'}
 catch(e){healthMessage=e.message}finally{healthBusy=false;const q=el('healthBody'),b=el('healthRefresh');if(q)q.innerHTML=healthHtml();if(b)b.disabled=false}
}
function homeActions(d){
 return card('<div class="guide-title"><small>YOUR CHARACTER COMPANION</small><h2>Welcome, '+esc(d.character.name)+'</h2><p>Review loot, plan your build and track your next upgrades.</p></div><div class="home-actions">'+[['Build advice','Find relevant owned gear and plan equipment.'],['Inventory & stash','Inspect new loot and compare items.'],['Equipment','See your equipped gear and calculated report.'],['Smart Farming','Find accessible farming targets and track upgrades.'],['Boss Encounter','Inspect combat evidence and compare scenarios.'],['Skills & devotions','Review skill ranks, summons and supporting effects.'],['Guide','Learn how to use the application.']].map(([t,body])=>'<button onclick="switchTab(\''+t+'\')"><strong>'+t+'</strong><small>'+body+'</small></button>').join('')+'</div>');
}
const pageHints={'Equipment':'Select an equipment slot to inspect its details. Refresh the native report if statistics are missing.','Inventory & stash':'Filter to equipment and your build focus, then inspect or compare a candidate.','Catalogue':'Owned variants are actual saved items; learned game records are base database entries.','Compare':'Choose a candidate. Read the verdict, important mechanics and eligibility before the matched stat ledger.','Skills & devotions':'Expand skill and constellation cards to see their reported effects. Database indexing is a separate one-time setup.','Build advice':'Start with What to do next, then select a slot in the equipment planner. Advanced calculations are below.','Settings':'Configure the local save and tools. Extraction and diagnostics are optional setup tasks.'};
function pageHint(){return pageHints[tab]?'<div class="page-guide"><span>'+esc(pageHints[tab])+'</span><button onclick="switchTab(\'Guide\')">How to use</button></div>':''}


let globalHits=[];
function globalSearchOpen(){const d=el('searchDialog');if(!d.open)d.showModal();el('globalQuery').focus();globalSearch();if(!Object.keys(skillDB).length&&!skillBusy)refreshSkillDB().then(()=>{if(d.open)globalSearch()}).catch(()=>{})}
function globalSearch(){
 const q=el('globalQuery').value.trim().toLowerCase(),out=el('globalResults');globalHits=[];
 if(q.length<2){out.innerHTML='<p>Enter at least two characters.</p>';return}
 const match=v=>q.split(/\s+/).every(t=>String(v).toLowerCase().includes(t));
 const groups=[['Owned gear',(S?.inventory||[]).map((x,n)=>({type:'owned',n,name:x.name,sub:x.location})).filter(x=>match(x.name))],['Equipped',(S?.data?.equipment||[]).map((x,n)=>({type:'equipped',n,name:x.name,sub:x.slot})).filter(x=>match(x.name))],['Item library',Object.values(learnedItems).filter(x=>match(cleanGameName(x.name))).map(x=>({type:'item',record:x.record,name:cleanGameName(x.name),sub:x.rarity+' · Level '+(x.level??'unknown')}))],['Skill library',Object.values(skillDB).filter(x=>match(x.name)).map(x=>({type:'skill',record:x.record,name:x.name,sub:x.kind||'Base record'}))]];
 out.innerHTML=groups.filter(([k,a])=>a.length).map(([k,a])=>'<section><h3>'+esc(k)+' · '+a.length+'</h3>'+a.slice(0,8).map(x=>{const n=globalHits.push(x)-1;return '<button class="search-result" onclick="openGlobalHit('+n+')"><strong>'+esc(x.name)+'</strong><small>'+esc(x.sub)+'</small></button>'}).join('')+'</section>').join('')||'<p>No matches in available local records.</p>';
}
function openGlobalHit(n){const x=globalHits[n];if(!x)return;el('searchDialog').close();++lookupGeneration;hideHover();
 if(x.type==='owned'){if(S.inventory[x.n]?.name===x.name)lootPreview(x.n);return}
 if(x.type==='equipped'){if(S.data.equipment[x.n]?.name===x.name){equippedChoice=x.n;switchTab('Equipment')}return}
 if(x.type==='skill'){const r=skillDB[x.record];if(r){skillVisible=[r];inspectSkillRecord(0)}return}
 const r=learnedItems[x.record];if(!r)return;const d=el('lootDialog');el('lootDialogBody').innerHTML=basePanel(r);if(!d.open)d.showModal();hydrateArt();
}
function navMarkup(){return [['PLAY',['Overview','Build advice','Smart Farming','Boss Encounter','Inventory & stash','Equipment','Compare']],['LIBRARY',['Catalogue','Skills & devotions']],['SUPPORT',['Guide','Settings']]].map(([label,a])=>'<div class="nav-group"><small>'+label+'</small>'+a.filter(t=>!mobileMode()||t!=='Settings').map(t=>'<button '+(tab===t?'class="active" aria-current="page"':'')+' onclick="switchTab(\''+t+'\')">'+t+'</button>').join('')+'</div>').join('')}


function phoneGuide(){return card('<h2>Use DawnDesk on your phone</h2><p>Private access via Tailscale. Keep DawnDesk running on your PC and connect both devices to the same trusted tailnet.</p><ol><li>Restart DawnDesk with backend v0.54 or later.</li><li>On your PC, open Windows Terminal as administrator. Check existing Serve configuration with <code>tailscale serve status</code>.</li><li>If HTTPS port 443 is unused, run:</li></ol><pre>tailscale serve --bg --https=443 8766</pre><p>Open the HTTPS URL printed by Tailscale on your iPhone in Safari. Approve HTTPS setup if Tailscale requests it. Use Share → Add to Home Screen for a shortcut.</p><p>To stop sharing DawnDesk on that port:</p><pre>tailscale serve --https=443 off</pre><p class="muted">Use Serve, never Funnel. Restrict tailnet access to trusted users/devices. The phone gateway rejects POST requests. Profiles and history are browser-local and are not synced across devices. This is an online shortcut, not an offline PWA.</p><a href="https://tailscale.com/docs/reference/tailscale-cli/serve" target="_blank" rel="noopener noreferrer">Official Tailscale instructions</a>')}
function mobileMode(){return !!S?.mobileReadOnly}
function mobileBanner(){return mobileMode()?'<div class="page-guide">Phone companion · Read-only</div>':''}


function mobileNav(){
 const pages=[['Overview','⌂','Home'],['Smart Farming','⌖','Farm'],['Inventory & stash','▦','Loot'],['Boss Encounter','⚔','Boss'],['More','☰','More']];
 return pages.map(([t,i,label])=>'<button '+(t===tab||t==='More'&&!pages.some(p=>p[0]===tab)?'class="active"':'')+' onclick="'+(t==='More'?"el('mobileMore').showModal()":"switchTab('"+t+"')")+'"><span aria-hidden="true">'+i+'</span><small>'+label+'</small></button>').join('');
}
function mobileMore(t){el('mobileMore').close();switchTab(t)}



function portablePlans(p,skillNames,devotionNames,areas){
 const source=v=>v&&typeof v==='object'&&!Array.isArray(v)?v:{};
 const points=(v,names)=>Object.fromEntries(names.filter(k=>Number.isInteger(source(v)[k])&&source(v)[k]>0&&source(v)[k]<=100).map(k=>[k,source(v)[k]]));
 const skills=points(p.skills,skillNames),devotions=points(p.devotions,devotionNames);
 devotions.goals=Object.fromEntries(devotionNames.filter(k=>source(source(p.devotions).goals)[k]===true).map(k=>[k,true]));
 const farm=source(p.farm),access={};
 if(['Normal','Veteran','Elite','Ultimate'].includes(farm.difficulty))access.difficulty=farm.difficulty;
 for(const diff of ['Normal','Elite','Ultimate'])access[diff]=Object.fromEntries(areas.filter(k=>Object.hasOwn(source(farm[diff]),k)&&typeof source(farm[diff])[k]==='boolean').map(k=>[k,source(farm[diff])[k]]));
 return {skills,devotions,farm:access};
}
function portableCurrentPlans(){
 return portablePlans({skills:cleanPointPlan(S.data),devotions:{...cleanDevotionPlan(S.data),goals:devotionPlan(S.data).goals},farm:readFarmAccessState().value},cabalistPlan.map(x=>x[0]),petDevotionGoals.map(x=>x[0]),farmSources.map(x=>x.area));
}

function profileExport(){
 const payload={format:'DawnDesk-profile-2',plans:portableCurrentPlans(),profile:{adaptiveMode,minionArmy,buildFocus,buildDamage,buildSkill,buildLevelOnly,weightSkill,weightDamage,weightSpeed,weightDefense,weightAbility,weightLimit,weightRecharge,weightConversion},targets:wishes()};
 const a=document.createElement('a'),u=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}));a.href=u;a.download='DawnDesk-profile.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);
}
async function profileImport(file){
 if(!file)return;const msg=el('profileTransferStatus');
 try{
 if(file.size>100000)throw Error('Profile file too large.');
 const p=JSON.parse(await file.text());
 if(!['DawnDesk-profile-1','DawnDesk-profile-2'].includes(p.format)||!p.profile||!Array.isArray(p.targets))throw Error('Not a supported DawnDesk profile.');
 const x=p.profile;
 if(!['Pet & summon','Player damage','Defense'].includes(x.buildFocus)||!['Aether','Physical','Fire','Cold','Lightning','Vitality','Chaos','Acid','Pierce','Bleeding'].includes(x.buildDamage)||typeof x.buildSkill!=='string'||x.buildSkill.length>100)throw Error('Invalid build settings.');
 const targets=[...new Set(p.targets.filter(v=>typeof v==='string'&&/^records\/items\/[a-z0-9_./@%-]+\.dbr$/i.test(v)&&!v.includes('..')).map(v=>v.toLowerCase()))].slice(0,200);
 const plans=p.format==='DawnDesk-profile-2'?portablePlans(p.plans||{},cabalistPlan.map(x=>x[0]),petDevotionGoals.map(x=>x[0]),farmSources.map(x=>x.area)):null;
 if(!S?.data?.character?.name)throw Error('Sync the target character before importing.');
 if(!confirm('Replace this browser’s build settings and tracked targets'+(plans?', point plans and manually confirmed farming access':'')+' for the current character?'))return;
 localStorage.setItem(profileKey,JSON.stringify(x));localStorage.setItem(wishKey(),JSON.stringify(targets));restoreBuildProfile();
 if(plans){localStorage.setItem(pointPlanKey(S.data),JSON.stringify(plans.skills));localStorage.setItem(devotionPlanKey(S.data),JSON.stringify(plans.devotions));localStorage.setItem(farmKey(),JSON.stringify(plans.farm));localStorage.setItem(pointPlanKey(S.data),JSON.stringify(cleanPointPlan(S.data)));localStorage.setItem(devotionPlanKey(S.data),JSON.stringify({...cleanDevotionPlan(S.data),goals:plans.devotions.goals}));}
 render();const m=el('profileTransferStatus');if(m)m.textContent='Profile imported. Point allocations checked against current reported budgets.';
 }catch(e){if(msg)msg.textContent=e.message}
}
function transferPanel(){return card('<h2>Move your build between devices</h2><p>Export build settings, tracked base items, skill and devotion plans, and manually confirmed farming areas, then import on your other device. This excludes game saves, inventory, local paths and credentials. Import replaces the included plans for the currently selected character. Use the same character on both devices.</p><button onclick="profileExport()">Export full build profile</button><label for="profileImport">Import profile file</label><input id="profileImport" type="file" accept=".json,application/json" onchange="profileImport(this.files[0])"><p id="profileTransferStatus" role="status"></p><p class="muted">Manual transfer; live cross-device synchronisation is not enabled.</p>')}
function releaseCheck(d){
 const gear=d.equipment||[],src=gear.map(e=>equippedEvidenceSource(e)),full=src.filter(x=>x.text&&!x.partial).length;
 const checks=[['Character data',!!S.updated,'Latest reported sync: '+(S.updated||'None')],['Calculated equipped gear',gear.length>0&&full===gear.length,full+'/'+gear.length+' slots with complete evidence'],['Native mastery report',nativeSkillGroups(d).length>0,'Structured mastery sections'],['Native devotion report',nativeDevotions(d).length>0,'Structured constellation sections']];
 return card('<h2>Analysis readiness</h2>'+checks.map(([name,ok,detail])=>'<div class="ledger-line"><span>'+esc(name)+'<small> · '+esc(detail)+'</small></span><b class="'+(ok?'good':'warn')+'">'+(ok?'Available':'Needs review')+'</b></div>').join('')+'<p class="muted">Readiness describes available evidence, not a guarantee of build accuracy.</p>');
}
function mechanicPreserved(m,x){
 if(m.kind!==x.kind||m.name.toLowerCase()!==x.name.toLowerCase())return false;
 if(m.kind==='Granted summon')return x.points>0&&m.key===x.key;
 if(m.kind==='Summon capacity')return x.value>=m.value;
 if(m.kind==='Recharge modifier')return x.value<=m.value;
 if(m.kind==='Conversion'){
 const pattern=/^\d+(?:\.\d+)?%\s+(.+)$/;
 const a=m.line.match(pattern),b=x.line.match(pattern);
 return !!a&&!!b&&a[1].toLowerCase()===b[1].toLowerCase()&&x.value>=m.value;
 }
 return m.key===x.key;
}

function render(){if(!S)return;hideHover();const farmViewState=tab==='Smart Farming'?captureFarmDiscoveryView():null,farmUiState=tab==='Smart Farming'?farmCaptureUi():null;let d=S.data,c=d.character;const difficulty=difficultyProvenance(c.difficulty,readFarmAccessState().value.difficulty,d.difficultyEvidence);el('who').textContent=c.name+' · Level '+c.level+' · '+c.masteries.map(m=>m.name).join(' / ')+' · Campaign: '+difficulty.campaign+' · Mode: '+difficulty.mode+' ('+difficulty.source+')';el('status').textContent=S.status;el('err').textContent=S.error||'';el('nav').innerHTML=navMarkup();el('mobileNav').innerHTML=mobileNav();let h='';
if(tab==='Overview'){h=homeActions(d)+actionBoard(d)+dossier(d)+buildSection('Progression history',progressionChart()+progressionPanel())}
if(tab==='Equipment'){h=card('<div class="page-heading"><div><h2>Native character report</h2><small>Load original game artwork and structured stats into matching equipment cards.</small></div><button id="sheetBtn" onclick="nativeSheet()" '+(nativeBusy?'disabled':'')+'>Refresh native report</button></div><p id="sheetStatus" role="status">'+esc(nativeMessage)+'</p><div id="sheetActions"></div>')+equipmentView(d)}
if(tab==='Inventory & stash'){h=card('<h2>Inventory browser</h2>'+lootSummary()+'<div class="filters"><input id="search" placeholder="Search item names" value="'+esc(query)+'" oninput="query=this.value;items()"><select aria-label="Location" onchange="locationFilter=this.value;items()">'+opts(['All',...new Set(S.inventory.map(i=>i.location))],locationFilter)+'</select><select aria-label="Item type" onchange="slotFilter=this.value;items()">'+opts(['All',...new Set(S.inventory.map(slot))],slotFilter)+'</select></div><button onclick="gridMode=!gridMode;render()">'+(gridMode?'List view':'Grid view')+'</button> <button onclick="gearOnly=!gearOnly;render()">'+(gearOnly?'Show all items':'Equipment only')+'</button>'+lootControls()+'<div id="items"></div>')+card('<details><summary>Raw inventory / stash output</summary>'+pre(S.raw||'No live inventory export yet.')+'</details>')}
if(tab==='Catalogue'){h='<div class="filters"><button aria-pressed="'+(!libraryMode)+'" onclick="libraryMode=false;render()">Owned variants</button><button aria-pressed="'+libraryMode+'" onclick="libraryMode=true;render()">Learned game records</button></div>'+(libraryMode?libraryView()+auxPanel()+recipePanel()+setEvidenceCard():catalogueView())}
if(tab==='Compare'){h=compareView(d)}
if(tab==='Skills & devotions'){h=skillQuickControls(d)+buildSection('Plan your next skill points',pointPlanner(d),true)+buildSection('Mastery intelligence evidence',masteryEvidencePanel(d),true)+buildSection('Visual mastery atlas',skillAtlas(d),true)+nativeSkillPanel(d)+buildSection('Skill rank reconciliation',rankEvidencePanel(d))+buildSection('Plan your devotions',devotionPlanner(d),true)+nativeDevotionPanel(d)+skillArtworkPanel()+buildSection('Saved skill ledger',skillLedger(d))+skillDatabasePanel()+petCombatPanel()+petModelPanel()+buildSection('Original exported sections',grid(Object.entries(d.sections||{}).filter(([k])=>!k.includes(':')&&!/Permanent|Activated/.test(k)).map(([k,v])=>card('<h3>'+esc(k)+'</h3>'+pre(v))).join('')));if(!h)h=pre(JSON.stringify({skills:d.skills,devotions:d.devotions},null,2))}
if(tab==='Build advice'){h=buildAdvice(d)}
if(tab==='Smart Farming'){h=farmingWorkspace(d)}
if(tab==='Boss Encounter'){h=encounterPage(d)}
if(tab==='Guide'){h=quickGuide()+phoneGuide()+transferPanel()+releaseCheck(d)+storagePanel()+healthPanel()}
if(tab==='Settings'){h=card('<h2>Connect your game</h2><label>gd-edit folder</label><input id="tool" value="'+esc(S.config.tool)+'"><label>Character save (player.gdc)</label><input id="save" value="'+esc(S.config.save)+'"><p><button onclick="detect()">Find saves automatically</button></p><div id="found"></div><label>Check for saved changes (seconds)</label><input id="interval" type="number" min="10" max="300" value="'+S.config.interval+'"><p><button onclick="configure()">Save and sync</button></p><small>Read-only extraction. Keep DawnDesk running for automatic save monitoring. Software updates are checked at launch if the updater is installed. See Guide for setup and daily usage.</small>')}
if(tab==='Settings'){h+=card('<h2>Local item artwork</h2><p class="muted">Import a folder of PNG images named after their item titles. Images are cached in this browser and never uploaded. Matches item title, base title or record filename. Unmatched items show a category symbol.</p><label for="artFiles">Choose extracted image folder</label><input id="artFiles" type="file" webkitdirectory multiple accept="image/png" onchange="importArt(this.files)"><p id="artStatus">'+esc(artStatus)+'</p><p id="artCoverage" class="muted"></p><p class="muted">Import a GDTool -items PNG export once; new loot looks up cached base titles or texture keys. Unresolved items retain category placeholders.</p><button onclick="clearArt()">Clear local artwork</button>')}if(tab==='Settings'){h+=card('<h2>Game resource diagnostics</h2><p class="muted">Read-only checks for original artwork archives and both weapon sets. Generate a native report first.</p><button id="textureCheck" onclick="resourceCheck(\'texture\')">Check game archives</button> <button id="weaponCheck" onclick="resourceCheck(\'weapon\')">Inspect both weapon sets</button><p id="textureResult" style="white-space:pre-wrap"></p><p id="weaponResult"></p>')}if(tab==='Settings'){h+=card('<h2>Extract original game artwork</h2><p class="muted">Repairs black or invalid cached PNGs using corrected DDS decoding. Uses ArchiveTool and Pillow, with optional texconv fallback. Requires 5 GB free disk space. Game files are not modified.</p><button id="extractArtBtn" onclick="extractArtwork()">Repair / extract game artwork</button><p id="extractArtResult" role="status" style="white-space:pre-wrap">'+Object.keys(gameArtwork).length+' indexed texture paths.</p>')}el('view').innerHTML=mobileBanner()+pageHint()+h;if(farmViewState){restoreFarmDiscoveryView(farmViewState);farmRestoreUi(farmUiState)}else farmRenderedContext=null;document.body.classList.toggle('phone-readonly',mobileMode());if(tab==='Inventory & stash')items();else hydrateArt();if(tab==='Settings')artworkCoverage();if(tab==='Guide'&&!healthData&&!healthBusy)refreshHealth();if(tab==='Catalogue'&&libraryMode){refreshDiscovery();paintBulk();paintRecipes()}if(tab==='Smart Farming'&&farmWorkspaceView==='Blueprints')paintRecipes();if(tab==='Boss Encounter'){switchBossView(activeBossView);autoLoadEncounterModels()}if(tab==='Skills & devotions'){switchBossView(activeBossView);paintSkills();if(!skillBusy)refreshSkillDB().catch(e=>{skillMessage=e.message;paintSkills()})}}
function items(){let list=lootList();if(gridMode){el('items').innerHTML='<p class="muted">'+list.length+' of '+S.inventory.length+' entries · missing artwork uses a slot symbol.</p>'+gridItems(list);hydrateArt();return}el('items').innerHTML=(S.data.detailStatus?'<p class="muted">Item records retrieved: '+esc(S.data.detailStatus.matched)+' / '+esc(S.data.detailStatus.requested)+' · '+esc(S.data.detailStatus.note)+'</p>':'<p class="muted">Detailed extraction requires the v0.6 backend.</p>')+'<p>'+list.length+' of '+S.inventory.length+' entries</p><div class="scroll"><table><tr><th>Item</th><th>Type</th><th>Location</th><th></th></tr>'+list.map(({i,n})=>'<tr><td><div class="item-line">'+artwork(i)+'<div>'+esc(i.name)+' <small>×'+esc(i.fields?.['stack-count']||1)+'</small>'+(i.tooltip?'<details><summary>Technical item data</summary>'+pre(i.tooltip)+'</details>':'')+'<details><summary>Record</summary>'+pre(JSON.stringify(i.fields||{},null,2))+'</details></div></div></td><td>'+esc(slot(i))+'</td><td>'+esc(i.location)+'</td><td>'+(gearSlots.includes(slot(i))?'<button onclick="compare('+n+')">Compare</button>':'—')+'</td></tr>').join('')+'</table></div>';hydrateArt()}
function compare(n,target=0){chosen=n;compareTarget=target;switchTab('Compare')}function switchTab(t){hideHover();tab=mobileMode()&&t==='Settings'?'Guide':t;render();window.scrollTo(0,0)}
async function post(path,body){let r=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});if(!r.ok)throw Error(await r.text())}



let nativeGear=null, nativeBusy=false, nativeMessage='', attemptedStamp=null, nativeStamp=null;
const nativeIcons=new Map();
function readNative(html){
 const match=html.match(/<script>\s*window\.DATA=([\s\S]*?);<\/script>/);
 if(!match)throw Error('Native data not found.');
 const d=JSON.parse(match[1]);
 if(!Array.isArray(d.sheet?.equipment))throw Error('Equipment data missing.');
 return d;
}
const cleanNative=s=>String(s??'').replace(/\x1b\[[0-9;]*m/g,'');
function nativeMatch(i){
 if(!nativeGear||nativeStamp!==equipmentStamp()||nativeGear.sheet.character.name!==S.data.character.name)return null;
 return nativeGear.sheet.equipment.find(e=>e.name===i.name&&e.slot===i.slot)||null;
}
function nativePanel(e){
 return '<p class="data-note">Native report snapshot · calculated by gd-edit. Not a live roll verification.</p>'+statGroup('Item type',[e.kind,'Item level '+e.itemLevel])+statGroup('Primary stats',(e.primary||[]).map(cleanNative))+(e.groups||[]).map(g=>'<section class="item-group"><h4>'+esc(g.heading||'Item bonuses')+'</h4>'+ (g.lines||[]).map(l=>{let t=cleanNative(l);return t.trim()?'<div class="native-line '+(/^\s/.test(t)?'native-indent':'')+'">'+esc(t.trim())+'</div>':'<div class="native-space"></div>'}).join('')+'</section>').join('')+statGroup('Requirements',(e.requires||[]).map(cleanNative));
}

function nativeImage(i){
 const u=nativeIcons.get(i.name);
 return typeof u==='string'&&/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(u)?u:null;
}
function equipmentStamp(){return JSON.stringify([S?.data?.character?.name,S?.updated,S?.data?.equipment||[]])}
async function cacheNativeIcons(d){
 for(const [name,u] of Object.entries(d.icons||{})){
 if(typeof u!=='string'||!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(u))continue;
 nativeIcons.set(name,u);
 if(artDB){try{const blob=await (await fetch(u)).blob();const k=artKey(name);await artRequest('readwrite',o=>o.put(blob,k));if(artURLs.has(k)){URL.revokeObjectURL(artURLs.get(k));artURLs.delete(k)}}catch(e){}}
 }
}
async function nativeSheet(manual=true){
 if(nativeBusy||!S?.config?.save||!S?.updated)return;
 let stamp=equipmentStamp(),who=S.data.character.name;
 if(!manual&&attemptedStamp===stamp)return;
 attemptedStamp=stamp;nativeBusy=true;nativeMessage='Generating local equipment report…';
 let b=el('sheetBtn');if(b)b.disabled=true;let msg=el('sheetStatus');if(msg)msg.textContent=nativeMessage;
 try{
 const r=await fetch('/api/character-sheet',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
 if(!r.ok)throw Error('Native report unavailable (HTTP '+r.status+').');
 const result=await r.json();if(!result.ok)throw Error(result.message);
 const d=readNative(result.html);
 if(d.sheet.character.name!==who||S.data.character.name!==who)throw Error('Character changed during report.');
 await cacheNativeIcons(d);
 if(equipmentStamp()===stamp){nativeGear=d;nativeStamp=stamp}
 const weapons=d.sheet.equipment.filter(e=>/weapon|off.hand/i.test(e.slot)).map(e=>e.name);
 nativeMessage='Cached '+Object.keys(d.icons||{}).length+' native icon records. Report weapons: '+(weapons.join(', ')||'none')+'. Unmatched items use local artwork.';
 }catch(e){nativeMessage=e.message}
 finally{nativeBusy=false;if(tab==='Equipment'||tab==='Build advice'||tab==='Compare')render();else if(tab==='Inventory & stash'&&document.activeElement?.id!=='search')items();}
}
async function artworkCoverage(){
 if(!artDB||!S)return;
 try{const keys=new Set(await artRequest('readonly',o=>o.getAllKeys()));
 const all=[...(S.data?.equipment||[]),...(S.inventory||[])];
 let matched=0;
 for(const i of all){if(nativeImage(i)||gameArtworkUrl(i)||itemArtKeys(i).some(k=>keys.has(k)))matched++}
 const e=el('artCoverage');if(e)e.textContent=matched+' / '+all.length+' owned entries have an artwork reference (not pixel-verified) · '+keys.size+' cached image keys.';}catch(e){}
}

async function resourceCheck(kind){
 const b=el(kind+'Check'),msg=el(kind+'Result');b.disabled=true;msg.textContent='Checking local resources…';
 try{const r=await fetch('/api/'+kind+'-diagnostic',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});if(!r.ok)throw Error('Restart DawnDesk and approve the v0.15 backend.');
 const d=await r.json();if(!d.ok)throw Error(d.message);
 if(kind==='texture'){msg.textContent='Game found: '+d.gameFound+' · ArchiveTool: '+d.archiveTool+'\n'+d.archives.map(a=>a.path+' · '+(a.bytes/1048576).toFixed(1)+' MB').join('\n');}
 else{msg.textContent='Warden mentioned: '+d.wardenMentioned+' · Grimoire mentioned: '+d.grimoireMentioned+'. Diagnostic saved locally as weapon-diagnostic.txt.';const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([d.log],{type:'text/plain'}));a.download='weapon-diagnostic.txt';a.textContent='Download diagnostic';msg.append(document.createElement('br'),a);}
 }catch(e){msg.textContent=e.message}finally{b.disabled=false}
}

function updateBlocked(flags){return Array.isArray(flags)&&flags.some(Boolean)}
let uiUpdateBusy=false;
async function updateApp(){
 if(uiUpdateBusy)return;
 if(mobileMode()){el('updateMessage').textContent='Update from the desktop DawnDesk installation.';return}
 if(updateBlocked([bulkRunning,skillBusy,recipeBusy,skillArtBusy,nativeBusy,petCombatBusy,petRootBusy,petModelBusy,bossSearchBusy,auxBusy])){el('updateMessage').textContent='Pause indexing and finish active extraction before updating.';return}
 const b=el('updateBtn'), msg=el('updateMessage');
 uiUpdateBusy=true;b.disabled=true;b.textContent='Checking…';msg.textContent='Checking GitHub for a new interface…';
 try{
  const r=await fetch('/api/update-ui',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
  if(r.status===404)throw Error('The live updater needs the v0.8 backend. Restart DawnDesk once and approve the backend update.');
  if(!r.ok)throw Error('The update check failed (HTTP '+r.status+').');
  const result=await r.json();
  if(!result||typeof result.ok!=='boolean'||typeof result.message!=='string'||(result.ok&&typeof result.changed!=='boolean'))throw Error('Unexpected update response; restart normally to check installed version.');
  msg.textContent=result.message;
  if(result.ok&&result.changed){msg.textContent='Update installed. Reloading interface…';window.location.reload();}
 }catch(e){msg.textContent=e.message||'Update check failed.';}
 finally{uiUpdateBusy=false;b.disabled=false;b.textContent='Check for updates';}
}

async function refresh(){try{await post('/api/refresh',{});el('status').textContent='Sync requested'}catch(e){alert(e)}}
async function configure(){try{await post('/api/config',{tool:el('tool').value,save:el('save').value,interval:el('interval').value});tab='Overview';await poll(true)}catch(e){alert(e)}}
async function detect(){let a=await(await fetch('/api/saves')).json();el('found').replaceChildren();for(let p of a){let b=document.createElement('button');b.textContent=p;b.onclick=()=>el('save').value=p;el('found').append(b,document.createElement('br'))}if(!a.length)el('found').textContent='No saves found. Paste your player.gdc path.'}
function download(){let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify({data:S.data,inventory:S.inventory,raw:S.raw,updated:S.updated},null,2)],{type:'application/json'}));a.download='DawnDesk-report.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
async function poll(force=false){try{let n=await(await fetch('/api/state')).json();let farmDataChanged=farmStateChanged(S,n),changed=farmDataChanged||n.status!==S.status||n.error!==S.error;if(S&&farmDataChanged){loadItemIndex();chosen=-1;const dlg=el('lootDialog');if(dlg?.open)dlg.close();}trackLoot(n);captureProgress(n);S=n;if(n.updated&&n.config?.save&&!n.mobileReadOnly&&!nativeBusy&&!bulkRunning&&!skillBusy&&!recipeBusy&&!petCombatBusy&&!petRootBusy&&!uiUpdateBusy&&attemptedStamp!==equipmentStamp()&&/sync|ready|loaded/i.test(String(n.status||''))&&!/reading|error|failed|requested/i.test(String(n.status||'')))nativeSheet(false);if(force||first){first=false;if(!S.config.save)tab='Settings';render()}else if(changed&&!(tab==='Smart Farming'&&!farmDataChanged)&&!(tab==='Equipment'&&(el('sheetBtn')?.disabled||el('sheetActions')?.childElementCount))&&tab!=='Settings'&&!(tab==='Inventory & stash'&&document.activeElement?.id==='search')&&!(tab==='Catalogue'&&['catalogueSearch','librarySearch','auxSearch','recipeSearch'].includes(document.activeElement?.id))&&!(tab==='Skills & devotions'&&['skillDbSearch','journalSkillSearch','masteryEvidenceQuery'].includes(document.activeElement?.id)))render();else{el('status').textContent=S.status;el('err').textContent=S.error||''}}catch(e){el('status').textContent='Local server disconnected'}}restoreBuildProfile();loadSkillArt();loadArt();loadGameArtwork();loadItemIndex();loadDiscovery();loadBulkStatus();poll();setInterval(poll,4000);
