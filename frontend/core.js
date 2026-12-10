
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
function skillName(p){let n=String(p||'').split('/').pop().replace(/\.dbr$/i,'');const aliases={summon_hellhound1:'Summon Hellhound',summon_raven1:'Summon Familiar',item_summonharbinger:'Summon Harbinger'};return aliases[n]||n.replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase())}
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
 const native=nativeImage(i), local=gameArtworkUrl(i);
 let keys=itemArtKeys(i);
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
 verifiedArt.set(u,p);return p;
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

function baseDetails(x){
 x=expandedBase(x);
 const b=x.stats||{},rows=[],skills=[],refs=[];
 for(const [k,v] of Object.entries(b)){
 if(friendly[k]&&Number.isFinite(Number(v))&&Number(v)!==0)rows.push({label:friendly[k],value:v});
 else if(/^(offensiveBase\w+(Min|Max)|offensive\w+(Min|Max)|characterManaRegen|skillCooldownReduction|itemLevel|strengthRequirement|dexterityRequirement|intelligenceRequirement|conversionPercentage)$/.test(k)&&Number.isFinite(Number(v)))rows.push({label:libraryStatLabel(k),value:v});
 const m=k.match(/^augmentSkillName(\d+)$/);
 if(m&&b['augmentSkillLevel'+m[1]])skills.push('+'+b['augmentSkillLevel'+m[1]]+' '+cleanGameName(x.linkedEffects?.find(l=>l.record?.toLowerCase()===String(v).toLowerCase()&&l.name)?.name||skillName(v)));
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

function basePanel(x,compact=false){
 x=expandedBase(x);
 const b=x.stats||{},a=baseDetails(x),i={name:cleanGameName(x.name),fields:{basename:x.record}};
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
function hoverItem(e,n,kind){
 if(!window.matchMedia('(hover: hover)').matches)return;
 const x=kind==='library'?shownLibrary[n]:S.inventory[n];if(!x)return;
 const tip=el('quickItem');if(!tip)return;
 if(kind==='library')tip.innerHTML=basePanel(x,true);
 else{let lines=normalizedBonusLines(x.rolledTooltip).slice(0,7);tip.innerHTML='<div class="inspector-head">'+artwork(x)+'<div><h3>'+esc(x.name)+'</h3><small>'+esc(x.location)+'</small></div></div><p class="data-note">'+(x.rolledTooltip?'Calculated tooltip preview':'Partial base record')+'</p>'+lines.map(l=>'<div class="native-line">'+esc(l.value+l.unit+' '+l.label)+(l.scope==='pet'?' · Pet':'')+'</div>').join('')+'<small>Inspect for complete available details.</small>'}
 tip.hidden=false;moveHover(e);hydrateArt();
}
function moveHover(e){const t=el('quickItem');if(!t||t.hidden)return;let x=e.clientX+18,y=e.clientY+16;t.style.left=Math.max(8,Math.min(x,innerWidth-t.offsetWidth-8))+'px';t.style.top=Math.max(8,Math.min(y,innerHeight-t.offsetHeight-8))+'px'}
function hideHover(){const t=el('quickItem');if(t)t.hidden=true}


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
async function loadGameArtwork(){try{const r=await fetch('/api/artwork-index');if(r.ok)gameArtwork=await r.json()}catch(e){}if(S&&tab!=='Settings')render()}
function gameArtworkUrl(i){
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
 const lead=farmRows(d).find(r=>r.status==='Review route'),difficulty=farmAccess().difficulty||'Normal';
 const point=cabalistPointAction(d);
 const item=(label,action,reason,detail,body)=>'<section class="beta-decision"><h3>'+label+'</h3><strong>'+esc(action)+'</strong><p>'+esc(reason)+'</p>'+betaDetails(detail,body)+'</section>';
 const gearBody=(choice?'<p>'+esc(gear.detail)+'</p><button onclick="compare('+choice.pick.n+','+d.equipment.slice(0,choice.j).filter(e=>e.slot===choice.e.slot).length+')">Compare items</button>':'')+
 '<p>Reported summons: '+esc(summons.join(', ')||'Unknown')+'</p>'+bullets((d.resistances||[]).filter(r=>r.shown!=null&&r.cap!=null&&Number(r.shown)<Number(r.cap)).map(r=>r.name+' resistance: '+r.shown+'% / '+r.cap+'%'));
 return card('<h2>Cabalist next actions</h2><div class="beta-decisions">'+
 item('Equip',choice?'Compare '+choice.pick.i.name+' with '+choice.e.name+'.':missing?'Resolve the equipped tooltip before choosing.':'Keep your current gear for now.',choice?gear.reason:missing?'An equipped tooltip is incomplete.':'No owned replacement passed the gear checks.','Gear evidence, army and survival',gearBody)+
 item('Farm',lead?'Review '+lead.x.area+' for '+lead.x.name+'.':'Check your farming access and item tiers.',lead?difficulty+' access is marked; the exact drop tier needs review.':'No accessible guide route has a unique eligible item tier on '+difficulty+'.','Route, tier and area access',(lead?'<p>'+esc(lead.x.enemy+' · equip level '+lead.base.level)+'</p>':'')+'<div id="farmJump"></div>'+farmPanel(d)+campaignEvidence(d))+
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

let recipeData=null,recipeStatus=null,recipeBusy=false,recipeStop=false,recipeMessage='',recipeQuery='',recipePage=0,recipeShown=[];
function recipeRefs(x){
 return auxReferences(x).filter(r=>r.record!==x.record);
}
function recipeName(x){return cleanGameName(x.fields?.itemNameTag||x.fields?.description||x.fields?.FileDescription||x.record.split('/').pop())}
function recipeResult(){
 if(!recipeData)return '<p class="muted">Load the existing blueprint index, or build it if empty.</p>';
 const q=recipeQuery.trim().toLowerCase(),rows=Object.values(recipeData).filter(x=>[recipeName(x),x.record,...recipeRefs(x).map(r=>r.field+' '+r.record+' '+(learnedItems[r.record]?.name||''))].some(v=>String(v).toLowerCase().includes(q)));
 const pages=Math.max(1,Math.ceil(rows.length/20));recipePage=Math.min(Math.max(recipePage,0),pages-1);recipeShown=rows.slice(recipePage*20,recipePage*20+20);
 return '<p>'+rows.length+' matching blueprints</p><div class="filters"><button onclick="recipePage--;paintRecipes()" '+(recipePage===0?'disabled':'')+'>Previous</button><small>'+ (recipePage+1)+' / '+pages+'</small><button onclick="recipePage++;paintRecipes()" '+(recipePage+1>=pages?'disabled':'')+'>Next</button></div>'+recipeShown.map((x,n)=>'<div class="farm-card"><strong>'+esc(recipeName(x))+'</strong><p class="muted">'+esc(x.class)+' · '+recipeRefs(x).length+' linked records</p><button onclick="recipeInspect('+n+')">Inspect blueprint</button></div>').join('');
}
function recipeInspect(n){
 const x=recipeShown[n];if(!x)return;const dlg=el('lootDialog');++lookupGeneration;hideHover();
 el('lootDialogBody').innerHTML='<h2>'+esc(recipeName(x))+'</h2><p class="muted">Extracted blueprint fields. Recipe ownership, material quantities and crafting eligibility require validation.</p>'+recipeRefs(x).map(r=>'<div class="ledger-line"><span>'+esc(r.field)+'</span><span>'+esc(cleanGameName(learnedItems[r.record]?.name||auxData?.[r.record]?.fields?.itemNameTag||r.record))+'</span></div>').join('')+'<details><summary>Original fields</summary>'+pre(JSON.stringify(x.fields,null,2))+'</details>';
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
 recipeStatus=await a.json();recipeData=await b.json();paintRecipes();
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
function recipePanel(){if(mobileMode())return '';return card('<h2>Crafting blueprint library</h2><p>Independent extraction. Existing equipment and skill caches are unchanged. Pause other indexing and artwork extraction first.</p><div class="filters"><button id="recipeRefresh" onclick="runRecipes(\'refresh\')">Load / refresh</button><button id="recipeBuild" onclick="runRecipes(\'build\')">Build / resume blueprints</button><button id="recipePause" onclick="recipeStop=true">Pause</button><button id="recipeRetry" onclick="runRecipes(\'retry\')">Retry failed</button></div><div id="recipeProgress"></div><input id="recipeSearch" value="'+esc(recipeQuery)+'" placeholder="Search blueprint or linked record" oninput="recipeQuery=this.value;recipePage=0;paintRecipes()"><div id="recipeResults">'+recipeResult()+'</div>')}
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
let petCombatBusy=false,petCombatPause=false,petCombatState=null,petCombatMessage='',petCombatBatches=0;
function petCombatProgress(before,after){
 if(!after||after.schema!==1||!['seeds','resolved','remaining','failed'].every(k=>Number.isSafeInteger(after[k])&&after[k]>=0))return 'invalid';
 if(after.remaining===0)return 'complete';
 if(before&&after.resolved<=before.resolved&&after.failed<=before.failed)return 'stalled';
 return 'continue';
}
function petCombatMarkup(){
 const x=petCombatState,total=x?x.resolved+x.remaining+x.failed:0;
 return '<p>'+esc(petCombatMessage||'Start automatic extraction or check the saved checkpoint.')+'</p>'+(x?'<progress max="'+Math.max(1,total)+'" value="'+x.resolved+'"></progress><p>Seed records: '+esc(x.seeds)+' · Resolved: '+esc(x.resolved)+' · Pending: '+esc(x.remaining)+' · Unresolved: '+esc(x.failed)+'</p><p>Completed requests this session: '+petCombatBatches+' · Total may grow as new references are discovered.</p><details><summary>Example record evidence</summary>'+((x.examples||[]).map(v=>'<p>'+esc(v.record)+' · '+esc(v.class)+' · '+esc(v.links)+' links</p>').join('')||'<p>No resolved records yet.</p>')+'</details>':'');
}
function paintPetCombat(){
 const node=el('petCombatStatus');
 for(const id of ['petCombatResolve','petCombatAuto','petCombatCheck']){const button=el(id);if(button)button.disabled=petCombatBusy||mobileMode()}
 const pause=el('petCombatPause');if(pause)pause.disabled=!petCombatBusy||petCombatPause;
 if(node)node.innerHTML=petCombatMarkup();
}
async function petCombatFetch(resolve){
 const r=await fetch(resolve?'/api/pet-combat-resolve':'/api/pet-combat-status',resolve?{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}:{cache:'no-store'});
 if(!r.ok)throw Error('Pet combat API unavailable (HTTP '+r.status+'). Verify backend v0.79 is running.');
 const x=await r.json();
 if(x.ok===false)throw Error(x.message||'Extraction failed.');
 if(petCombatProgress(null,x)==='invalid')throw Error('Unexpected pet combat index response.');
 return x;
}
function pausePetCombat(){petCombatPause=true;petCombatMessage='Pausing after the current request. Checkpoints are retained.';paintPetCombat()}
async function petCombatRequest(mode='status'){
 if(petCombatBusy||petRootBusy||mobileMode())return;
 if(mode!=='status'&&(bulkRunning||skillBusy||recipeBusy||nativeBusy)){petCombatMessage='Another database task is active. Pause it before starting pet extraction.';paintPetCombat();return}
 petCombatBusy=true;petCombatPause=false;petCombatMessage='Checking saved pet database checkpoint.';paintPetCombat();
 try{
 petCombatState=await petCombatFetch(false);
 if(mode==='status'){petCombatMessage='Local status loaded.';return}
 do{
 if(petCombatPause){petCombatMessage='Paused. Resume from the saved checkpoint.';break}
 const before=petCombatState;
 petCombatMessage='Reading next batch of up to 40 records. Keep DawnDesk and this browser tab open.';paintPetCombat();
 const next=await petCombatFetch(true);
 petCombatBatches++;petCombatState=next;
 const progress=petCombatProgress(before,next);
 if(progress==='complete'){petCombatMessage='Extraction queue finished. Review unresolved records; complete combat coverage is not established.';break}
 if(progress==='stalled'){petCombatMessage='No progress in the last batch. Stopped safely; inspect skill-diagnostic.txt before retrying.';break}
 if(petCombatPause){petCombatMessage='Paused. Resume from the saved checkpoint.';break}
 petCombatMessage='Checkpoint saved.';paintPetCombat();
 if(mode!=='auto')break;
 await new Promise(resolve=>setTimeout(resolve,300));
 }while(!petCombatPause);
 if(petCombatPause&&petCombatMessage==='Checkpoint saved.')petCombatMessage='Paused. Resume from the saved checkpoint.';
 }catch(e){petCombatMessage=e.message+' Automatic extraction stopped; existing checkpoints retained.'}finally{petCombatBusy=false;paintPetCombat()}
}
let petModelBusy=false,petModelData=null,petModelMessage='';
function petModelSummary(data){
 if(!data||data.schema!==1||!Array.isArray(data.models))return null;
 const models=data.models.filter(m=>m&&typeof m.record==='string'&&Array.isArray(m.variants));
 return models.map(m=>{
 const variants=m.variants.filter(v=>v&&v.resolved===true);
 const attacks=new Map();
 for(const v of variants)for(const a of Array.isArray(v.attacks)?v.attacks:[]){
 if(!a||typeof a.record!=='string')continue;
 const old=attacks.get(a.record)||{record:a.record,resolved:false,slots:new Set(),fields:{}};
 old.resolved=old.resolved||a.resolved===true;
 for(const slot of Array.isArray(a.slots)?a.slots:[])old.slots.add(String(slot));
 if(a.resolved===true&&a.fields)old.fields=a.fields;
 attacks.set(a.record,old);
 }
 return {record:m.record,name:m.name||m.record,variants:m.variants.length,resolved:variants.length,attacks:[...attacks.values()].map(a=>({...a,slots:[...a.slots]}))};
 });
}
const petPreviewEntries=new Map();
function petRawNumber(raw,entry){
 if(typeof raw!=='string'||!Number.isSafeInteger(entry)||entry<1)return null;
 const text=raw.trim(),array=text.startsWith('[')&&text.endsWith(']'),parts=(array?text.slice(1,-1):text).trim().split(/\s+/);
 if(!parts.length||!parts.every(v=>/^\d+(?:\.\d+)?$/.test(v)))return null;
 if(!array&&parts.length!==1)return null;
 const value=Number(parts[array?entry-1:0]);
 return Number.isFinite(value)&&value>=0&&value<=1e12?value:null;
}
function petAttackRank(attack){
 const entries=attack?.rankExpressions;
 if(!Array.isArray(entries)||!entries.length)return null;
 const values=entries.map(x=>typeof x.expression==='string'&&/^\d+$/.test(x.expression.trim())?Number(x.expression):null);
 return values.every(x=>Number.isSafeInteger(x)&&x>=0&&x===values[0])?values[0]:null;
}
function petBaseDamage(attack){
 const rank=petAttackRank(attack);
 if(!attack?.resolved||rank===null||rank===0)return {rank,components:[]};
 const fields=attack.fields||{},components=[];
 for(const type of ['Physical','Pierce','Fire','Cold','Lightning','Poison','Life','Aether','Chaos']){
 const key='offensive'+type,min=petRawNumber(fields[key+'Min'],rank);
 if(min===null)continue;
 const max=Object.hasOwn(fields,key+'Max')?petRawNumber(fields[key+'Max'],rank):null;
 if(Object.hasOwn(fields,key+'Max')&&(max===null||max<min))continue;
 components.push({type,min,max});
 }
 return {rank,components};
}
function petCharacterRank(model,rows){
 const norm=x=>String(x||'').trim().toLowerCase();
 const name=norm(model.name);
 const aliases={'raise skeletons':'raise skeletons','summon familiar':'summon familiar','summon hellhound':'summon hellhound','summon blight fiend':'summon blight fiend','familiar':'summon familiar','hellhound':'summon hellhound','blight fiend':'summon blight fiend'};
 if(!Object.hasOwn(aliases,name))return {status:'unmatched'};
 const matches=rows.filter(r=>norm(r.name)===aliases[name]);
 if(matches.length!==1)return {status:matches.length?'ambiguous':'unmatched'};
 const row=matches[0],rank=row.rank,saved=row.saved,gear=row.gear;
 const supported=Number.isSafeInteger(rank)&&rank>0&&Number.isSafeInteger(saved)&&saved>=0&&Number.isSafeInteger(gear)&&gear>=0&&saved+gear===rank;
 const entry=supported&&model.rankPreviews?.some(p=>p.entry===rank&&Array.isArray(p.variants)&&p.variants.length)?rank:null;
 return {status:entry!==null?'candidate':'unconfirmed',rank,saved,gear,entry};
}
function petGearDamageEvidence(entries){
 const types={'physical damage':'Physical','piercing damage':'Pierce','pierce damage':'Pierce','fire damage':'Fire','cold damage':'Cold','lightning damage':'Lightning','acid damage':'Poison','vitality damage':'Life','aether damage':'Aether','chaos damage':'Chaos','all damage':'All','total damage':'All'};
 const sums={},excluded=[];
 for(const e of entries||[]){
 const label=String(e.label||'').trim().toLowerCase().replace(/^to /,'');
 const type=Object.hasOwn(types,label)?types[label]:null;
 if(e.scope!=='pet'||e.partial||e.unit!=='%'||!type||typeof e.value!=='number'||!Number.isFinite(e.value)||e.value<0||e.value>100000){excluded.push(e);continue}
 sums[type]=(sums[type]||0)+e.value;
 }
 return {sums,excluded:excluded.length};
}
function petGearScenario(component,gear,scaling){
 if(scaling!=='Pet'||!component||!Number.isFinite(component.min)||component.min<0||!Number.isFinite(component.max)||component.max<component.min)return null;
 const all=gear?.sums?.All||0,typed=gear?.sums?.[component.type]||0;
 if(!Number.isFinite(all)||!Number.isFinite(typed)||all<0||typed<0||all+typed>100000)return null;
 const multiplier=1+(all+typed)/100;
 return {min:component.min*multiplier,max:component.max*multiplier,percent:all+typed};
}
function petExtraTooltipEvidence(text){
 const result=[],types='Physical|Pierce|Piercing|Fire|Cold|Lightning|Acid|Vitality|Aether|Chaos|Elemental';
 for(const row of tooltipRows(text)){
 if(!directPetBonus(row))continue;
 const line=row.line;
 let m=line.match(new RegExp('^\\+?(\\d+(?:\\.\\d+)?)(?:\\s*[-–]\\s*(\\d+(?:\\.\\d+)?))?\\s+('+types+') Damage$','i'));
 if(m){
 const min=Number(m[1]),max=Number(m[2]??m[1]);
 if(Number.isFinite(min)&&Number.isFinite(max)&&max>=min&&max<=1e9)result.push({kind:'flat',type:m[3],min,max,line});
 continue;
 }
 m=line.match(new RegExp('^(\\d+(?:\\.\\d+)?)%\\s+('+types+') Damage Converted to ('+types+') Damage$','i'));
 if(m&&Number(m[1])<=100&&m[2].toLowerCase()!==m[3].toLowerCase()){result.push({kind:'conversion',percent:Number(m[1]),from:m[2],to:m[3],line});continue}
 m=line.match(/^(\d+(?:\.\d+)?)\s+(Bleeding|Burn|Burning|Frostburn|Electrocute|Electrocution|Poison|Vitality Decay|Internal Trauma) Damage over (\d+(?:\.\d+)?) Seconds?$/i);
 if(m&&Number(m[1])<=1e9&&Number(m[3])>0&&Number(m[3])<=1e6)result.push({kind:'dot',type:m[2],total:Number(m[1]),seconds:Number(m[3]),line});
 }
 return result;
}
function petRawExtraFields(attack){
 const rank=petAttackRank(attack);
 if(!attack?.resolved||!Number.isSafeInteger(rank)||rank<=0)return [];
 return Object.entries(attack.fields||{}).filter(([k])=>/^(offensive|skillWeaponDamage)/i.test(k)&&/duration|dot|burn|bleed|trauma|decay|electrocute|convert|weapon/i.test(k)).map(([field,raw])=>({field,raw,value:petRawNumber(raw,rank)}));
}
function petExtraEvidenceMarkup(entries){
 if(!entries?.length)return '<p>No supported explicit flat, conversion or timed pet damage lines in complete equipment tooltips.</p>';
 return '<details><summary>Additional equipment evidence ('+entries.length+')</summary><p>Not included in the damage scenario: application scope, conversion order, weapon contribution and stacking need validation.</p>'+entries.map(x=>'<p>'+esc(x.item||'Equipment')+' · '+esc(x.kind)+' · '+esc(x.line)+'</p>').join('')+'</details>';
}
function combatComponentScenario(base,flat,conversions,percent,weaponFraction){
 // Explicit mathematical scenario, not an assertion of Grim Dawn modifier ordering.
 const types=['Physical','Pierce','Fire','Cold','Lightning','Poison','Life','Aether','Chaos'];
 const valid=x=>Number.isFinite(x)&&x>=0&&x<=1e12;
 if(!Array.isArray(base)||!Array.isArray(flat)||!Array.isArray(conversions)||!percent||typeof percent!=='object'||!valid(weaponFraction)||weaponFraction>10)return null;
 const original=Object.fromEntries(types.map(t=>[t,{min:0,max:0}]));
 for(const [rows,factor] of [[base,1],[flat,weaponFraction]])for(const row of rows){
 if(!row||!types.includes(row.type)||!valid(row.min)||!valid(row.max)||row.max<row.min)return null;
 original[row.type].min+=row.min*factor;original[row.type].max+=row.max*factor;
 }
 const outgoing={},seen=new Set();
 for(const c of conversions){
 if(!c||!types.includes(c.from)||!types.includes(c.to)||c.from===c.to||!valid(c.percent)||c.percent>100)return null;
 const k=c.from+'>'+c.to;if(seen.has(k))return null;seen.add(k);
 outgoing[c.from]=(outgoing[c.from]||0)+c.percent;
 if(outgoing[c.from]>100)return null;
 }
 const result=Object.fromEntries(types.map(t=>[t,{min:original[t].min*(1-(outgoing[t]||0)/100),max:original[t].max*(1-(outgoing[t]||0)/100)}]));
 // Single simultaneous conversion pass: never recursively convert a converted component.
 for(const c of conversions)for(const edge of ['min','max'])result[c.to][edge]+=original[c.from][edge]*c.percent/100;
 const all=percent.All??0;if(!valid(all))return null;
 for(const t of types){
 const p=percent[t]??0;if(!valid(p))return null;
 const m=1+(all+p)/100;
 for(const edge of ['min','max']){result[t][edge]*=m;if(!valid(result[t][edge]))return null}
 }
 const components=types.filter(t=>result[t].max>0).map(t=>({type:t,...result[t]}));
 return {components,min:components.reduce((n,c)=>n+c.min,0),max:components.reduce((n,c)=>n+c.max,0)};
}
function combatTimedScenario(total,duration,interval,horizon,policy){
 // Deterministic, continuous rate example: a single source with an explicit stacking policy.
 if(![total,duration,interval,horizon].every(Number.isFinite)||total<0||duration<=0||interval<=0||horizon<=0||horizon/interval>10000||!['refresh','stack'].includes(policy))return null;
 const rate=total/duration;let active=0,count=0;
 for(let start=0;start<horizon;start=(++count)*interval){
 active+=Math.min(duration,horizon-start,policy==='refresh'?interval:Infinity);
 }
 return {applications:count,damage:active*rate,average:active*rate/horizon};
}
function combatTimingScenario(hit,interval,horizon,first){
 if(![hit,interval,horizon,first].every(Number.isFinite)||hit<0||interval<=0||horizon<=0||first<0||horizon/interval>10000)return null;
 // Half-open encounter [0,horizon); events at exactly horizon are excluded.
 let attacks=0;for(let at=first;at<horizon;at=first+(++attacks)*interval){}
 return {attacks,damage:attacks*hit,average:attacks*hit/horizon};
}
function petTimingEvidence(attack){
 const rank=petAttackRank(attack);
 if(!attack?.resolved||!Number.isSafeInteger(rank)||rank<=0)return [];
 return Object.entries(attack.fields||{}).filter(([k])=>/^skill(?:Cooldown|Recharge|ActiveDuration)/i.test(k)).map(([field,raw])=>({field,raw,value:petRawNumber(raw,rank)}));
}
function combatDefenceScenario(components,defence){
 // Explicit hypothetical order, not a verified game-specific mitigation formula.
 const types=['Physical','Pierce','Fire','Cold','Lightning','Poison','Life','Aether','Chaos'];
 if(!Array.isArray(components)||!defence||typeof defence.resists!=='object'||!defence.resists||typeof defence.reduction!=='object'||!defence.reduction)return null;
 const armour=defence.armour,absorption=defence.absorption;
 if(!Number.isFinite(armour)||armour<0||armour>1e12||!Number.isFinite(absorption)||absorption<0||absorption>100)return null;
 const rows=[],seen=new Set();
 for(const c of components){
 if(!c||!types.includes(c.type)||seen.has(c.type)||!Number.isFinite(c.min)||!Number.isFinite(c.max)||c.min<0||c.max<c.min||c.max>1e12)return null;
 seen.add(c.type);
 // Missing resistances are not silently treated as zero.
 const r=defence.resists[c.type],rr=defence.reduction[c.type];
 if(!Number.isFinite(r)||r< -100||r>100||!Number.isFinite(rr)||rr<0||rr>200)return null;
 const effective=r-rr,multiplier=1-effective/100;
 const apply=x=>{const post=x*multiplier;return c.type==='Physical'?post-Math.min(post,armour)*absorption/100:post};
 rows.push({type:c.type,min:apply(c.min),max:apply(c.max),effectiveResistance:effective});
 }
 return {components:rows,min:rows.reduce((s,c)=>s+c.min,0),max:rows.reduce((s,c)=>s+c.max,0)};
}
function combatBossScenario(hit,defence,interval,horizon,health){
 if(!hit||!Number.isFinite(health)||health<=0||health>1e15)return null;
 const post=combatDefenceScenario(hit.components,defence);
 if(!post)return null;
 const averageHit=(post.min+post.max)/2;
 const result=combatTimingScenario(averageHit,interval,horizon,0);
 if(!result)return null;
 const hitsToKill=averageHit>0?Math.ceil(health/averageHit):null;
 return {post,...result,hitsToKill,timeToKill:hitsToKill===null?null:(hitsToKill-1)*interval};
}
function combatExplicitSchedule(schedule,horizon){
 if(!Array.isArray(schedule)||schedule.length>100000||!Number.isFinite(horizon)||horizon<=0||horizon>3600)return null;
 if(schedule.some((t,i)=>!Number.isFinite(t)||t<0||t>=horizon||(i>0&&t<=schedule[i-1])))return null;
 return schedule;
}
function combatArmyScenario(sources,defence,horizon,health){
 // Deterministic hypothetical independent actors; simultaneous hits share a timestamp.
 if(!Array.isArray(sources)||!sources.length||sources.length>100||!Number.isFinite(horizon)||horizon<=0||horizon>3600||!Number.isFinite(health)||health<=0||health>1e15)return null;
 const seen=new Set(),events=[],rows=[],blocked=[];
 let budget=0;
 for(const x of sources){
 if(!x||typeof x.id!=='string'||!x.id||seen.has(x.id))return null;
 seen.add(x.id);
 if(!Number.isSafeInteger(x.count)||x.count<1||x.count>1000||!(Array.isArray(x.schedule)?combatExplicitSchedule(x.schedule,horizon)!==null:Number.isFinite(x.interval)&&x.interval>0&&Number.isFinite(x.first)&&x.first>=0)||!Array.isArray(x.components)||!x.components.length){blocked.push({id:x.id,reason:'Missing population, timing or damage'});continue}
 const hit=combatDefenceScenario(x.components,defence);
 if(!hit){blocked.push({id:x.id,reason:'Damage or defence evidence invalid'});continue}
 const mean=(hit.min+hit.max)/2;
 const adjustedByMultiplier=new Map([[1,hit]]);
 // Optional hypothetical periodic availability and pre-mitigation damage modifiers.
 // A zero-duration downtime means continuous availability; attack clocks continue during downtime.
 const cycle=x.availability===undefined?{active:1,down:0,offset:0}:x.availability;
 const buffs=x.buffs===undefined?[]:x.buffs;
 const validCycle=v=>v&&Number.isFinite(v.active)&&v.active>0&&v.active<=3600&&Number.isFinite(v.down)&&v.down>=0&&v.down<=3600&&Number.isFinite(v.offset)&&v.offset>=0&&v.offset<=3600;
 if(!validCycle(cycle)||!Array.isArray(buffs)||buffs.length>8||buffs.some(v=>!validCycle(v)||!Number.isFinite(v.multiplier)||v.multiplier<0||v.multiplier>10)){blocked.push({id:x.id,reason:'Invalid availability or buff assumptions'});continue}
 const activeAt=(v,at)=>at>=v.offset&&(v.down===0||(at-v.offset)%(v.active+v.down)<v.active);
 const schedule=Array.isArray(x.schedule)?combatExplicitSchedule(x.schedule,horizon):null;
 const ticks=schedule?schedule.length:Math.max(0,Math.ceil((horizon-x.first)/x.interval));
 budget+=ticks*x.count;
 if(!Number.isSafeInteger(budget)||budget>100000)return null;
 const row={id:x.id,count:x.count,hits:0,damage:0,potentialDamage:0,meanHit:mean,skippedHits:0,buffedHits:0};
 rows.push(row);
 for(let k=0;k<ticks;k++){
 const at=schedule?schedule[k]:x.first+k*x.interval;
 if(at>=horizon)break;
 if(!activeAt(cycle,at)){row.skippedHits+=x.count;continue}
 const activeBuffs=buffs.filter(v=>v.multiplier!==1&&activeAt(v,at));
 const multiplier=activeBuffs.reduce((p,v)=>p*v.multiplier,1);
 // Recalculate mitigation after buffs: armour cannot be scaled as a final damage multiplier.
 if(!adjustedByMultiplier.has(multiplier))adjustedByMultiplier.set(multiplier,combatDefenceScenario(x.components.map(c=>({...c,min:c.min*multiplier,max:c.max*multiplier})),defence));
 const adjusted=adjustedByMultiplier.get(multiplier);
 if(!adjusted)return null;
 const damage=(adjusted.min+adjusted.max)/2*x.count;
 if(!Number.isFinite(damage))return null;
 events.push({at,index:rows.length-1,hits:x.count,damage,buffed:activeBuffs.length>0});
 row.potentialDamage+=damage;
 }
 }
 // Do not publish aggregate values when any requested source is incomplete.
 if(blocked.length)return {status:'incomplete',blocked,rows:rows.map(({id,count,meanHit})=>({id,count,meanHit}))};
 events.sort((a,b)=>a.at-b.at);
 let remaining=health,killTime=null,total=0,attacks=0;
 const timeline=[];
 for(let i=0;i<events.length&&remaining>0;){
 const time=events[i].at;let j=i,groupDamage=0;
 while(j<events.length&&Math.abs(events[j].at-time)<1e-9){groupDamage+=events[j].damage;j++}
 const applied=Math.min(remaining,groupDamage),fraction=groupDamage>0?applied/groupDamage:0;
 for(let k=i;k<j;k++){
 const e=events[k],row=rows[e.index];
 row.hits+=e.hits;row.damage+=e.damage*fraction;attacks+=e.hits;if(e.buffed)row.buffedHits+=e.hits;
 }
 remaining=Math.max(0,remaining-applied);total+=applied;
 if(timeline.length<500||remaining===0)timeline.push({time,damage:total,remaining});
 if(remaining===0)killTime=time;
 i=j;
 }
 return {status:'complete hypothetical scenario',rows,attacks,total,remaining,killTime,horizon,average:total/horizon,timeline,events:events.length};
}
function combatRotationDamageScenario(actions,defence,horizon,health){
 if(!Array.isArray(actions)||!actions.length||actions.some(a=>!a||!Array.isArray(a.components)||!a.components.length))return null;
 const rotation=combatRotationPreview(actions,horizon);
 if(!rotation)return null;
 const byId=new Map(actions.map(a=>[a.id,[]]));
 for(const event of rotation.events)byId.get(event.id).push(event.at);
 const result=combatArmyScenario(actions.map(a=>({id:a.id,count:1,schedule:byId.get(a.id),components:a.components})),defence,horizon,health);
 if(!result)return null;
 return {...result,assumed:true,rotationCounts:rotation.counts};
}
function combatMultiActorScenario(actors,defence,horizon,health){
 if(!Array.isArray(actors)||!actors.length||actors.length>30)return null;
 const ids=new Set(),sources=[],metadata=new Map();let budget=0;
 for(const actor of actors){
 if(!actor||typeof actor.id!=='string'||!actor.id||ids.has(actor.id)||!Number.isSafeInteger(actor.count)||actor.count<1||actor.count>1000||!Array.isArray(actor.actions)||!actor.actions.length||actor.actions.some(a=>!a||!Array.isArray(a.components)||!a.components.length))return null;
 ids.add(actor.id);
 const rotation=combatRotationPreview(actor.actions,horizon);
 if(!rotation)return null;
 budget+=rotation.events.length*actor.count;
 if(!Number.isSafeInteger(budget)||budget>100000)return null;
 const byId=new Map(actor.actions.map(a=>[a.id,[]]));
 for(const event of rotation.events)byId.get(event.id).push(event.at);
 for(const a of actor.actions){
 const id=JSON.stringify([actor.id,a.id]);
 metadata.set(id,{actor:actor.id,action:a.id});
 sources.push({id,count:actor.count,schedule:byId.get(a.id),components:a.components,availability:actor.availability,buffs:actor.buffs});
 }
 if(sources.length>100)return null;
 }
 const result=combatArmyScenario(sources,defence,horizon,health);
 if(!result)return null;
 if(result.status!=='complete hypothetical scenario')return {...result,assumed:true};
 const rows=result.rows.map(r=>({...r,...metadata.get(r.id)}));
 const groups=actors.map(a=>({id:a.id,count:a.count,hits:0,damage:0}));
 for(const r of rows){const g=groups.find(g=>g.id===r.actor);g.hits+=r.hits;g.damage+=r.damage}
 return {...result,rows,groups,assumed:true};
}
function rawPetRotationCandidates(plan){
 const groups=new Map();
 for(const x of plan?.sources||[]){
 if(!x||x.investmentUnknown||!['pet attack','summon'].includes(x.kind))continue;
 const key=String(x.name||'').trim().toLowerCase();if(!key)continue;
 if(!groups.has(key))groups.set(key,[]);
 groups.get(key).push(x);
 }
 const actors=[],excluded=[];
 for(const [key,rows] of groups){
 const variants=new Set(rows.map(x=>x.variant));
 const limit=rows[0].reportedLimit;
 const ids=new Set(rows.map(x=>x.id));
 const valid=variants.size===1&&!!rows[0].variant&&rows.every(x=>x.kind==='pet attack'&&x.probability===1&&!x.populationAmbiguous&&x.reportedLimit===limit&&Array.isArray(x.components)&&x.components.length&&x.components.every(c=>c&&Number.isFinite(c.min)&&Number.isFinite(c.max)&&c.min>=0&&c.max>=c.min))&&Number.isSafeInteger(limit)&&limit>0&&limit<=1000&&ids.size===rows.length&&rows.length<=30;
 if(!valid){excluded.push({name:rows[0].name,reason:'Population, variant, unique attack identity or raw damage incomplete'});continue}
 const actions=rows.map(x=>({id:x.id,components:x.components.map(c=>({...c})),cooldown:combatTimingConstraints(x.rawTiming).candidateCooldown}));
 if(actions.some(a=>a.cooldown===null)){excluded.push({name:rows[0].name,reason:'At least one attack lacks a unique positive raw cooldown'});continue}
 actors.push({id:key,name:rows[0].name,count:limit,actions});
 }
 return {actors,excluded,verified:false};
}
function rawDirectConversion(components,rule){
 const types=['Physical','Pierce','Fire','Cold','Lightning','Poison','Life','Aether','Chaos'];
 if(!Array.isArray(components)||!components.length||!rule||!types.includes(rule.from)||!types.includes(rule.to)||rule.from===rule.to||!Number.isFinite(rule.percent)||rule.percent<0||rule.percent>100)return null;
 const rows=new Map();
 for(const c of components){
 if(!c||!types.includes(c.type)||rows.has(c.type)||!Number.isFinite(c.min)||!Number.isFinite(c.max)||c.min<0||c.max<c.min||c.max>1e12)return null;
 rows.set(c.type,{...c});
 }
 const from=rows.get(rule.from);if(!from)return [...rows.values()];
 const fraction=rule.percent/100,min=from.min*fraction,max=from.max*fraction;
 from.min*=1-fraction;from.max*=1-fraction;
 const to=rows.get(rule.to)||{type:rule.to,min:0,max:0};
 to.min+=min;to.max+=max;if(to.max>1e12)return null;
 rows.set(rule.to,to);
 return [...rows.values()];
}
function rawConversionScenario(candidates,rule,lock,horizon,health,resistance,effects){
 if(!candidates||!Array.isArray(candidates.actors))return null;
 const actors=[];
 for(const g of candidates.actors){
 const actions=[];
 for(const a of g.actions){
 const components=rawDirectConversion(a.components,rule);if(!components)return null;
 actions.push({...a,components});
 }
 actors.push({...g,actions});
 }
 const x=rawPetRotationScenario({...candidates,actors},lock,horizon,health,resistance,effects);
 return x?{...x,conversion:{...rule},verified:false}:null;
}
function rawPetEffectAssumptions(effects){
 if(effects===undefined)return {rr:0,buffs:[]};
 if(!effects||!Number.isFinite(effects.rr)||effects.rr<0||effects.rr>200||!Array.isArray(effects.buffs)||effects.buffs.length>1)return null;
 if(effects.buffs.some(b=>!b||!Number.isFinite(b.active)||b.active<=0||b.active>3600||!Number.isFinite(b.down)||b.down<0||b.down>3600||!Number.isFinite(b.offset)||b.offset<0||b.offset>3600||!Number.isFinite(b.multiplier)||b.multiplier<0||b.multiplier>10))return null;
 return {rr:effects.rr,buffs:effects.buffs.map(b=>({...b}))};
}
function rawScenarioDefence(types,resistance,rr){
 if(!Array.isArray(types)||!types.length||!Number.isFinite(rr)||rr<0||rr>200)return null;
 const valid=['Physical','Pierce','Fire','Cold','Lightning','Poison','Life','Aether','Chaos'];
 if(types.some(t=>!valid.includes(t)))return null;
 const profile=typeof resistance==='number'?{resists:Object.fromEntries(types.map(t=>[t,resistance])),armour:0,absorption:0}:resistance;
 if(!profile||!profile.resists||!Number.isFinite(profile.armour)||profile.armour<0||profile.armour>1e12||!Number.isFinite(profile.absorption)||profile.absorption<0||profile.absorption>100)return null;
 if(types.some(t=>!Object.prototype.hasOwnProperty.call(profile.resists,t)||!Number.isFinite(profile.resists[t])||profile.resists[t]<-100||profile.resists[t]>100))return null;
 return {resists:Object.fromEntries(types.map(t=>[t,profile.resists[t]])),reduction:Object.fromEntries(types.map(t=>[t,rr])),armour:profile.armour,absorption:profile.absorption};
}
function rawPetRotationScenario(candidates,lock,horizon,health,resistance,effects){
 if(!candidates||!Array.isArray(candidates.actors)||!candidates.actors.length||!Number.isFinite(lock)||lock<.01||lock>3600 )return null;
 const assumed=rawPetEffectAssumptions(effects);if(!assumed)return null;
 const actors=candidates.actors.map(g=>({id:g.id,count:g.count,buffs:assumed.buffs,actions:g.actions.map(a=>({...a,lock,first:0}))}));
 const types=[...new Set(actors.flatMap(g=>g.actions.flatMap(a=>a.components.map(c=>c.type))))];
 const defence=rawScenarioDefence(types,resistance,assumed.rr);if(!defence)return null;
 const result=combatMultiActorScenario(actors,defence,horizon,health);
 return result?.status==='complete hypothetical scenario'?{...result,scope:'raw pet subset only',verified:false,effects:assumed,defence}:null;
}
function rawPetGearComparison(candidates,gear,lock,horizon,health,resistance,effects){
 if(!gear||!gear.sums||typeof gear.sums!=='object'||Array.isArray(gear.sums)||!Object.keys(gear.sums).length)return null;
 const baseline=rawPetRotationScenario(candidates,lock,horizon,health,resistance,effects);
 if(!baseline)return null;
 const actors=[];
 for(const g of candidates.actors){
 const actions=[];
 for(const a of g.actions){
 const components=[];
 for(const c of a.components){
 const scaled=petGearScenario(c,gear,'Pet');
 if(!scaled)return null;
 components.push({...c,min:scaled.min,max:scaled.max});
 }
 actions.push({...a,components});
 }
 actors.push({...g,actions});
 }
 const adjusted=rawPetRotationScenario({...candidates,actors},lock,horizon,health,resistance,effects);
 if(!adjusted)return null;
 return {baseline,adjusted,delta:adjusted.total-baseline.total,verified:false,scope:'isolated reported additive pet percentages',excluded:gear.excluded};
}
function rawEnemyHealthCandidate(record,level){
 if(!record||record.class!=='Monster'||record.effectiveStatsVerified!==false||typeof record.record!=='string'||!record.fields||typeof record.fields.characterLife!=='string')return null;
 const value=bossLevelExpression(record.fields.characterLife,level);
 if(!Number.isFinite(value)||value<=0||value>1e15)return null;
 return {record:record.record,level,health:value,verified:false};
}
let rc3RawGearSnapshot=null;
let rawPetCandidatePlan=null;
function rawPetRotationPanel(plan,gear,extra){
 rawPetCandidatePlan=rawPetRotationCandidates(rawPlanForCategories(plan,[]));rc3RawGearSnapshot=gear||null;
 const conversionEvidence=(extra||[]).filter(x=>x.kind==='conversion');
 const x=rawPetCandidatePlan;
 return '<details class="boss-settings"><summary>Auto-filled raw summon scenario · '+x.actors.length+' groups</summary><p>Experimental raw-record subset, not your effective army. Encounter category exclusions apply when calculating; excluded gear and effects are not used. Includes only resolved single-variant groups with complete direct ranges and positive cooldown candidates. Assumes the reported limit is present, all copies are synchronized, priority follows record order, and attacks land at action start. Missing attacks, player, grants and actual buffs/procs are not included. Optional assumed generic effects are separate from real skill effects. An optional comparison applies isolated reported additive pet percentages only; no effective scaling is verified.</p>'+x.actors.map(g=>'<p>'+esc(g.name)+' · assumed '+g.count+' copies · '+g.actions.length+' raw attacks</p>').join('')+x.excluded.map(g=>'<p class="muted">'+esc(g.name)+' excluded: '+esc(g.reason)+'</p>').join('')+'<div class="boss-inputs"><label>Assumed shared action lock (s)<input id="rawPetLock" type="number" min=".01" step=".01" value="1"></label><label>Window (s)<input id="rawPetWindow" type="number" value="30"></label><label>Hypothetical target HP<input id="rawPetHP" type="number" value="10000"></label><label>Uniform resistance (%)<input id="rawPetRes" type="number" value="0"></label></div><details class="boss-settings"><summary>Optional damage-type defences</summary><p>Explicit hypothetical resistances and armour, not actual boss stats. Blank entries are unknown, never zero. Fill every damage type used by the scenario, including conversion destination.</p><label><input id="rawTypedDefence" type="checkbox"> Use typed defences instead of uniform resistance</label><div class="boss-inputs">'+['Physical','Pierce','Fire','Cold','Lightning','Poison','Life','Aether','Chaos'].map(t=>'<label>'+t+' resistance (%)<input id="rawDef'+t+'" type="number" min="-100" max="100" placeholder="Unknown"></label>').join('')+'<label>Armour<input id="rawDefArmour" type="number" min="0" placeholder="Unknown"></label><label>Armour absorption (%)<input id="rawDefAbsorption" type="number" min="0" max="100" placeholder="Unknown"></label></div></details><details class="boss-settings"><summary>Optional assumed combat effects</summary><p>Generic periodic pre-mitigation damage multiplier and constant resistance reduction in percentage points. No game buff, proc, stacking or uptime is inferred. Off by default.</p><label><input id="rawEffectEnabled" type="checkbox"> Include assumed effects</label><div class="boss-inputs"><label>Resistance reduction (pp)<input id="rawEffectRR" type="number" min="0" max="200" value="0"></label><label>Damage multiplier<input id="rawEffectMult" type="number" min="0" max="10" step=".1" value="1"></label><label>Active seconds<input id="rawEffectActive" type="number" min=".01" value="5"></label><label>Inactive seconds<input id="rawEffectDown" type="number" min="0" value="5"></label><label>Starts at (s)<input id="rawEffectOffset" type="number" min="0" value="0"></label></div></details><details class="boss-settings"><summary>Direct damage conversion experiment</summary><p>One manually selected conversion, applied once to raw direct-hit ranges. Does not resolve game conversion order, skill scope, damage over time, or competing sources. Uniform resistance with zero armour means conversion alone does not change total damage; the optional typed defence assumptions permit sensitivity comparisons.</p><p>Reported pet conversion evidence (not automatically applied):</p>'+ (conversionEvidence.length?conversionEvidence.map(x=>'<p>'+esc(x.item||'Equipment')+' · '+esc(x.line)+'</p>').join(''):'<p>None in supported report lines.</p>')+'<label><input type="checkbox" id="rawConvertEnabled"> Preview one assumed conversion</label><div class="boss-inputs"><label>From<select id="rawConvertFrom">'+['Physical','Pierce','Fire','Cold','Lightning','Poison','Life','Aether','Chaos'].map(t=>'<option>'+t+'</option>').join('')+'</select></label><label>To<select id="rawConvertTo">'+['Fire','Physical','Pierce','Cold','Lightning','Poison','Life','Aether','Chaos'].map(t=>'<option>'+t+'</option>').join('')+'</select></label><label>Converted (%)<input id="rawConvertPct" type="number" min="0" max="100" value="50"></label></div></details><label><input type="checkbox" id="rawPetGearToggle"> Compare isolated reported pet damage percentages</label><p class="muted">Only explicitly reported, non-partial, nonnegative pet-scope percentages are used. Missing effects are not established as zero. This comparison assumes additive application and pet scaling; it is not an equipment upgrade verdict.</p><button onclick="runRawPetRotation()" '+(x.actors.length?'':'disabled')+'>Calculate raw subset</button><div id="rawPetResult" role="status"></div></details>';
}
function runRawPetRotation(){
 const n=el('rawPetResult');if(!n)return;
 const read=id=>{const v=el(id)?.value;return typeof v==='string'&&v.trim()!==''?Number(v):NaN};
 const effects=el('rawEffectEnabled')?.checked&&!autoEncounterDisabled.includes('effects')?{rr:read('rawEffectRR'),buffs:[{active:read('rawEffectActive'),down:read('rawEffectDown'),offset:read('rawEffectOffset'),multiplier:read('rawEffectMult')}]}:undefined;
 const resistance=el('rawTypedDefence')?.checked?{resists:Object.fromEntries(['Physical','Pierce','Fire','Cold','Lightning','Poison','Life','Aether','Chaos'].map(t=>[t,read('rawDef'+t)])),armour:read('rawDefArmour'),absorption:read('rawDefAbsorption')}:read('rawPetRes');
 const selectedPlan=autoEncounterDisabled.includes('summons')?{actors:[],excluded:[]}:rawPetCandidatePlan;
 if(autoEncounterDisabled.includes('summons')){n.textContent='Mastery summons are excluded in encounter configuration. Enable them before calculating this subset.';return}
 const x=rawPetRotationScenario(selectedPlan,read('rawPetLock'),read('rawPetWindow'),read('rawPetHP'),resistance,effects);
 if(!x){n.textContent='No usable raw groups or invalid assumptions.';return}
 const conversion=el('rawConvertEnabled')?.checked&&!autoEncounterDisabled.includes('gear')?rawConversionScenario(selectedPlan,{from:el('rawConvertFrom')?.value,to:el('rawConvertTo')?.value,percent:read('rawConvertPct')},read('rawPetLock'),read('rawPetWindow'),read('rawPetHP'),resistance,effects):null;
 const conversionMarkup=el('rawConvertEnabled')?.checked?(conversion?'<p>Separate conversion experiment: '+esc(conversion.conversion.from)+' → '+esc(conversion.conversion.to)+' · '+conversion.conversion.percent+'% · '+conversion.total.toFixed(2)+' applied damage. Not combined with the gear comparison.</p>':'<p>Invalid conversion assumption or equipment category excluded.</p>'):'';
 const comparison=el('rawPetGearToggle')?.checked&&!autoEncounterDisabled.includes('gear')?rawPetGearComparison(selectedPlan,rc3RawGearSnapshot,read('rawPetLock'),read('rawPetWindow'),read('rawPetHP'),resistance,effects):null;
 n.innerHTML='<p>Defence mode: '+(el('rawTypedDefence')?.checked?'assumed damage-type resistance and armour':'assumed uniform resistance; zero armour')+'.</p>'+conversionMarkup+(el('rawPetGearToggle')?.checked?(comparison?'<div class="boss-notice"><strong>Isolated equipment percentage scenario</strong><p>Raw baseline '+comparison.baseline.total.toFixed(2)+' · Adjusted '+comparison.adjusted.total.toFixed(2)+' · Difference '+comparison.delta.toFixed(2)+'</p><p>Applied damage capped by assumed target health; excluded bonus rows: '+esc(comparison.excluded??'unknown')+'. Not effective DPS.</p></div>':'<p>Reported additive pet comparison unavailable or equipment category excluded.</p>'):'')+'<p>'+ (effects?'Assumed effects enabled: '+x.effects.rr+' pp reduction; '+x.rows.reduce((n,r)=>n+r.buffedHits,0)+' buffed hits.':'Assumed effects disabled.')+'</p><p>Raw subset applied damage: '+x.total.toFixed(2)+'</p>'+x.groups.map(g=>'<p>'+esc(g.id)+' · '+g.hits+' assumed hits · '+g.damage.toFixed(2)+' damage</p>').join('')+'<p>Not a whole-kit result, real DPS, or actual boss kill-time prediction.</p>';
}
function multiActorPanel(){
 return '<details class="boss-settings"><summary>Player and summon rotations (hypothetical)</summary><p>One player and a configurable group of identical summons. Each has two priority attacks sharing its own action lock. Actors are independent; copies within the summon group are synchronized. All values are illustrative assumptions, not extracted effective statistics.</p><div class="boss-inputs"><label>Window (s)<input id="maHorizon" type="number" min="1" max="3600" value="30"></label><label>Target HP<input id="maHP" type="number" min="1" value="10000"></label><label>Fire resistance (%)<input id="maRes" type="number" value="0"></label><label>Identical summons<input id="maCount" type="number" min="1" max="1000" value="3"></label></div>'+['Player','Summon'].map((name,g)=>'<h4>'+name+'</h4><div class="boss-inputs">'+[1,2].map(i=>'<label>Attack '+i+' damage<input id="maHit'+g+i+'" type="number" min="0" value="'+(i===1?100:50)+'"></label><label>Attack '+i+' cooldown (s)<input id="maCD'+g+i+'" type="number" min="0" step=".1" value="'+(i===1?5:1)+'"></label><label>Attack '+i+' lock (s)<input id="maLock'+g+i+'" type="number" min=".01" step=".01" value="1"></label>').join('')+'</div>').join('')+'<button onclick="runMultiActor()">Calculate hypothetical encounter</button><div id="maResult" role="status"></div></details>';
}
function runMultiActor(){
 const n=el('maResult');if(!n)return;
 const read=id=>{const v=el(id)?.value;return typeof v==='string'&&v.trim()!==''?Number(v):NaN};
 const actors=['Player','Summons'].map((id,g)=>({id,count:g?read('maCount'):1,actions:[1,2].map(i=>({id:'Attack '+i,cooldown:read('maCD'+g+i),lock:read('maLock'+g+i),first:0,components:[{type:'Fire',min:read('maHit'+g+i),max:read('maHit'+g+i)}]}))}));
 const x=combatMultiActorScenario(actors,{resists:{Fire:read('maRes')},reduction:{Fire:0},armour:0,absorption:0},read('maHorizon'),read('maHP'));
 if(!x||x.status!=='complete hypothetical scenario'){n.textContent='Invalid or incomplete assumptions.';return}
 n.innerHTML='<p>Applied damage: '+x.total.toFixed(2)+' · Kill time: '+(x.killTime===null?'not reached':x.killTime.toFixed(2)+' s')+'</p>'+x.groups.map(g=>'<div class="army-card"><strong>'+esc(g.id)+'</strong><p>'+g.hits+' hits · '+g.damage.toFixed(2)+' applied damage · '+(x.total?100*g.damage/x.total:0).toFixed(1)+'%</p>'+x.rows.filter(r=>r.actor===g.id).map(r=>'<small>'+esc(r.action)+' · '+r.hits+' hits · '+r.damage.toFixed(2)+' damage</small>').join('')+'</div>').join('')+'<p>Hypothetical actor groups only; no real character DPS inferred.</p>';
}
function rotationDamagePanel(){
 return '<details class="boss-settings"><summary>Priority rotation with damage (hypothetical)</summary><p>Two manually assumed attacks share one actor and action lock. This avoids counting both as independent simultaneous attacks. Uses a common assumed fire resistance; no actual skill or boss stats are inferred.</p><div class="boss-inputs"><label>Duration (s)<input id="rdHorizon" type="number" min="1" max="3600" value="30"></label><label>Target HP<input id="rdHP" type="number" min="1" value="10000"></label><label>Target fire resistance (%)<input id="rdRes" type="number" value="0"></label>'+[1,2].map(i=>'<label>Attack '+i+' damage before mitigation<input id="rdHit'+i+'" type="number" min="0" value="'+(i===1?100:50)+'"></label><label>Attack '+i+' cooldown (s)<input id="rdCD'+i+'" type="number" min="0" step=".1" value="'+(i===1?5:1)+'"></label><label>Attack '+i+' action lock (s)<input id="rdLock'+i+'" type="number" min=".01" step=".01" value="1"></label>').join('')+'</div><button onclick="runRotationDamage()">Calculate hypothetical rotation</button><div id="rdResult" role="status"></div></details>';
}
function runRotationDamage(){
 const n=el('rdResult');if(!n)return;
 const read=id=>{const v=el(id)?.value;return typeof v==='string'&&v.trim()!==''?Number(v):NaN};
 const actions=[1,2].map(i=>({id:'Attack '+i,cooldown:read('rdCD'+i),lock:read('rdLock'+i),first:0,components:[{type:'Fire',min:read('rdHit'+i),max:read('rdHit'+i)}]}));
 const x=combatRotationDamageScenario(actions,{resists:{Fire:read('rdRes')},reduction:{Fire:0},armour:0,absorption:0},read('rdHorizon'),read('rdHP'));
 if(!x||x.status!=='complete hypothetical scenario'){n.textContent='Invalid or incomplete assumptions.';return}
 n.innerHTML='<p>Hypothetical total applied damage: '+x.total.toFixed(2)+' · Kill time: '+(x.killTime===null?'not reached':x.killTime.toFixed(2)+' s')+'</p>'+x.rows.map(r=>'<p>'+esc(r.id)+' · '+r.hits+' hits · '+r.damage.toFixed(2)+' applied damage</p>').join('')+'<p>Assumed single-actor rotation only. Not an automatic whole-kit DPS result.</p>';
}
function armyEncounterLab(){
 return '<details class="army-card"><summary>Multi-source encounter scenario</summary><p>Experimental manual example: two independent actors, simultaneous pets and player attacks. Uses the physical/fire boss defence inputs above. Intervals and populations are assumptions, not database-derived. No AI, resummoning, timed damage, buffs or actual boss mechanics.</p><div class="filters">'+[1,2].map(i=>'<label>Source '+i+' population <input id="armyLabCount'+i+'" type="number" min="1" max="1000" value="'+(i===1?4:1)+'"></label><label>Source '+i+' physical hit <input id="armyLabPhysical'+i+'" type="number" min="0" value="'+(i===1?100:50)+'"></label><label>Source '+i+' fire hit <input id="armyLabFire'+i+'" type="number" min="0" value="'+(i===1?20:200)+'"></label><label>Source '+i+' assumed interval (s) <input id="armyLabInterval'+i+'" type="number" min="0.01" step="0.1" value="'+(i===1?1.5:3)+'"></label><label>Source '+i+' first hit (s) <input id="armyLabFirst'+i+'" type="number" min="0" step="0.1" value="0"></label>').join('')+'<button onclick="runArmyEncounterLab()">Calculate shared timeline</button></div><div id="armyLabResult" role="status"></div></details>';
}
function runArmyEncounterLab(){
 const n=el('armyLabResult');if(!n)return;
 const read=id=>{const v=el(id)?.value;return typeof v==='string'&&v.trim()!==''?Number(v):NaN};
 const sources=[1,2].map(i=>({id:'Source '+i,count:read('armyLabCount'+i),interval:read('armyLabInterval'+i),first:read('armyLabFirst'+i),components:['Physical','Fire'].map(type=>({type,min:read('armyLab'+type+i),max:read('armyLab'+type+i)}))}));
 const defence={resists:{Physical:read('bossPhysical'),Fire:read('bossFire')},reduction:{Physical:read('bossPhysicalRR'),Fire:read('bossFireRR')},armour:read('bossArmour'),absorption:read('bossAbsorb')};
 const x=combatArmyScenario(sources,defence,read('petLabHorizon'),read('bossHealth'));
 if(!x){n.textContent='Invalid input or event budget exceeded.';return}
 if(x.status==='incomplete'){n.textContent='No aggregate result: '+x.blocked.map(b=>b.id+' — '+b.reason).join('; ');return}
 n.innerHTML='<p>Hypothetical damage dealt: '+x.total.toFixed(1)+' · remaining HP: '+x.remaining.toFixed(1)+' · kill time: '+(x.killTime===null?'Not reached':x.killTime.toFixed(2)+' s')+'</p><p>Average damage over full selected window: '+x.average.toFixed(1)+'</p>'+x.rows.map(r=>'<p>'+esc(r.id)+' · '+r.hits+' hits · '+r.damage.toFixed(1)+' applied damage</p>').join('')+'<details><summary>Timeline sample</summary>'+x.timeline.slice(0,20).map(t=>'<p>'+t.time.toFixed(2)+' s · cumulative '+t.damage.toFixed(1)+' · remaining '+t.remaining.toFixed(1)+'</p>').join('')+'</details><p class="muted">Illustrative schedule only. Simultaneous overkill is allocated proportionally; no actual character or boss DPS is inferred.</p>';
}
function bossDefenceLab(){
 return '<details class="army-card"><summary>Experimental boss defence calculator</summary><p>Uses the physical/fire direct-hit scenario above. Enter hypothetical boss stats; no actual boss database binding. Order assumed: resistance minus percentage-point reduction, then physical armour absorption per hit. No other resistance reduction categories, critical hits, DoT, regeneration or AI.</p><div class="filters"><label>Physical resistance % <input id="bossPhysical" type="number" value="25"></label><label>Fire resistance % <input id="bossFire" type="number" value="50"></label><label>Physical reduction (points) <input id="bossPhysicalRR" type="number" value="0"></label><label>Fire reduction (points) <input id="bossFireRR" type="number" value="0"></label><label>Armour <input id="bossArmour" type="number" min="0" value="50"></label><label>Armour absorption % <input id="bossAbsorb" type="number" min="0" max="100" value="70"></label><label>Boss health <input id="bossHealth" type="number" min="1" value="10000"></label><button onclick="runBossDefenceLab()">Calculate hypothetical encounter</button></div><div id="bossLabResult" role="status"></div></details>';
}
function runBossDefenceLab(){
 const n=el('bossLabResult');if(!n)return;
 const read=id=>{const v=el(id)?.value;return typeof v==='string'&&v.trim()!==''?Number(v):NaN};
 const hit=combatComponentScenario([{type:'Physical',min:read('petLabBase'),max:read('petLabBase')}],[{type:'Physical',min:read('petLabFlat'),max:read('petLabFlat')}],[{from:'Physical',to:'Fire',percent:read('petLabConvert')}],{All:read('petLabAll'),Fire:read('petLabFire')},read('petLabWeapon')/100);
 const defence={resists:{Physical:read('bossPhysical'),Fire:read('bossFire')},reduction:{Physical:read('bossPhysicalRR'),Fire:read('bossFireRR')},armour:read('bossArmour'),absorption:read('bossAbsorb')};
 const x=combatBossScenario(hit,defence,read('petLabInterval'),read('petLabHorizon'),read('bossHealth'));
 if(!x){n.textContent='Invalid or missing scenario inputs.';return}
 n.innerHTML='<p>Direct hit after hypothetical mitigation: '+x.post.min.toFixed(2)+'–'+x.post.max.toFixed(2)+'</p>'+x.post.components.map(c=>'<p>'+esc(c.type)+' · effective resistance '+c.effectiveResistance+'% · damage '+c.min.toFixed(2)+'–'+c.max.toFixed(2)+'</p>').join('')+'<p>Scenario direct DPS: '+x.average.toFixed(2)+' · potential damage before encounter termination: '+x.damage.toFixed(2)+'</p><p>Constant mean-hit kill-time scenario: '+(x.timeToKill===null?'No damage':x.timeToKill.toFixed(2)+' s')+'</p><p class="muted">Assumes first hit at time zero, constant defences and uninterrupted attacks. Not a prediction for any actual Grim Dawn boss.</p>';
}
function petScenarioLab(){
 return '<details class="army-card"><summary>Experimental damage and timing calculator</summary><p>Illustrative inputs only; not automatically derived from your character. No boss defences, AI, crits, buffs or attack animations. Conversion is single-pass and flat damage uses the entered weapon fraction.</p><div class="filters"><label>Physical base <input id="petLabBase" type="number" min="0" value="100"></label><label>Flat physical <input id="petLabFlat" type="number" min="0" value="20"></label><label>Weapon damage % <input id="petLabWeapon" type="number" min="0" max="1000" value="100"></label><label>Physical to fire % <input id="petLabConvert" type="number" min="0" max="100" value="50"></label><label>All damage % <input id="petLabAll" type="number" min="0" value="100"></label><label>Fire damage % <input id="petLabFire" type="number" min="0" value="50"></label><label>Assumed attack interval (s) <input id="petLabInterval" type="number" min="0.01" step="0.1" value="1.5"></label><label>Encounter duration (s) <input id="petLabHorizon" type="number" min="0.01" value="30"></label><label>DoT total/application <input id="petLabDot" type="number" min="0" value="90"></label><label>DoT duration (s) <input id="petLabDotDuration" type="number" min="0.01" value="3"></label><label>DoT policy <select id="petLabPolicy"><option value="refresh">Refresh</option><option value="stack">Independent stacking</option></select></label><button onclick="runPetScenarioLab()">Calculate illustrative scenario</button></div><div id="petLabResult" role="status"></div></details>';
}
function runPetScenarioLab(){
 const n=el('petLabResult');if(!n)return;
 const read=id=>{const v=el(id)?.value;return typeof v==='string'&&v.trim()!==''?Number(v):NaN};
 const base=read('petLabBase'),flat=read('petLabFlat'),weapon=read('petLabWeapon')/100,convert=read('petLabConvert'),all=read('petLabAll'),fire=read('petLabFire'),interval=read('petLabInterval'),horizon=read('petLabHorizon');
 const hit=combatComponentScenario([{type:'Physical',min:base,max:base}],[{type:'Physical',min:flat,max:flat}],[{from:'Physical',to:'Fire',percent:convert}],{All:all,Fire:fire},weapon);
 const timed=hit&&combatTimingScenario(hit.min,interval,horizon,0),dot=combatTimedScenario(read('petLabDot'),read('petLabDotDuration'),interval,horizon,el('petLabPolicy')?.value);
 if(!hit||!timed||!dot){n.textContent='Invalid or out-of-range scenario inputs.';return}
 n.innerHTML='<p><strong>Illustrative direct hit:</strong> '+hit.min.toFixed(2)+' · '+hit.components.map(x=>esc(x.type)+': '+x.min.toFixed(2)).join(' · ')+'</p><p>Assumed attacks: '+timed.attacks+' · Direct damage: '+timed.damage.toFixed(2)+' · Timed damage: '+dot.damage.toFixed(2)+'</p><p>Scenario average damage/sec: '+(timed.average+dot.average).toFixed(2)+'</p><p class="muted">Mathematical example only. Not a prediction for your character, equipment or boss.</p>';
}
function petReportEvidence(){
 try{
 const d=S?.data;if(!d?.character)return {ranks:[],gear:null,notes:[]};
 const ranks=rankEvidence(d),snapshot=armySnapshot(d);
 return {ranks,gear:petGearDamageEvidence(snapshot.bonusEntries),extra:snapshot.extraPetEvidence,equipmentTriggers:snapshot.equipmentTriggers,rows:snapshot.rows,devotions:nativeDevotions(d),notes:snapshot.notes};
 }catch(e){return {ranks:[],gear:null,notes:['Character report evidence unavailable.']}}
}
function petEffectRows(creature){
 const rows=[];
 for(const e of creature?.effectEvidence||[]){
 const raw=e.rankExpression;
 const rank=typeof raw==='string'&&/^\d+$/.test(raw.trim())&&Number.isSafeInteger(Number(raw))?Number(raw):null;
 const status=!e.resolved?'missing record':rank===0?'base rank zero':rank===null?'rank unresolved':e.class==='Skill_Passive'?'innate passive candidate':e.class==='Skill_Modifier'?'modifier target unresolved':'buff or trigger candidate';
 const fields=Object.entries(e.fields||{}).map(([field,value])=>({field,value,entry:rank>0?petRawNumber(value,rank):null}));
 const payload=Object.entries(e.payloadFields||{}).map(([field,value])=>({field,value})); // Parent rank is not assumed to be payload rank.
 rows.push({...e,rank,status,fields,payload});
 }
 return rows;
}
function petEffectMarkup(creature){
 const rows=petEffectRows(creature);
 if(!rows.length)return '<p class="muted">No innate/buff payload evidence available; backend v0.85 required.</p>';
 return '<details><summary>Innate abilities, modifiers and buffs ('+rows.length+' references)</summary><p>Not automatically applied. Rank, target, activation, stacking and uptime require verification.</p>'+rows.map(e=>'<details><summary>'+esc(e.record.split('/').pop())+' · '+esc(e.status)+'</summary><p>'+esc(e.slot)+' · '+esc(e.class||'Unknown class')+' · raw rank '+esc(String(e.rankExpression??'unknown'))+'</p>'+e.fields.map(f=>'<p>'+esc(f.field)+': '+esc(String(f.entry??f.value))+'</p>').join('')+(e.payloadRecord?'<p>Buff payload: '+esc(e.payloadRecord)+' · '+(e.payloadResolved?'resolved':'missing')+'</p>'+e.payload.map(f=>'<p>'+esc(f.field)+': '+esc(String(f.value))+'</p>').join(''):'')+'</details>').join('')+'</details>';
}
function petRankMarkup(m,entry){
 const preview=m.rankPreviews?.find(x=>x.entry===entry),evidence=petReportEvidence();
 if(!Array.isArray(preview?.variants)||!preview.variants.length)return '<p>Rank-entry mapping unavailable. No variant assumed.</p>';
 return preview.variants.map(v=>{
 const creature=m.variants.find(x=>x.record===v.record);
 const weight=Number(v.probability);
 if(!Number.isFinite(weight)||weight<0||weight>1)return '<p>Invalid probability evidence.</p>';
 return '<div class="army-card"><strong>'+esc(creature?.name||v.record.split('/').pop())+'</strong><p>'+esc(v.record)+'</p><p>Base spawn weight: '+(weight*100).toFixed(2)+'% · '+(creature?.resolved?'Creature resolved':'Missing creature')+'</p>'+petEffectMarkup(creature)+((creature?.attacks||[]).map(a=>{
 const raw=petBaseDamage(a),extra=petRawExtraFields(a),timing=petTimingEvidence(a);
 const scenario=evidence.gear?raw.components.map(c=>({c,scaled:petGearScenario(c,evidence.gear,creature?.scalingClass)})).filter(x=>x.scaled):[];
 const details=raw.rank===0?'Base rank zero; activation not established':raw.rank===null?'Attack rank unresolved':raw.components.length?raw.components.map(x=>esc(x.type)+': '+x.min+(x.max===null?' (minimum field only)':'–'+x.max)).join(' · '):'No supported direct damage fields';
 return '<details><summary>'+esc(a.record.split('/').pop())+'</summary><p>Slots: '+esc((a.slots||[]).join(', '))+'</p><p>'+details+'</p>'+(scenario.length?'<p>Isolated gear-percent scenario (not effective hit): '+scenario.map(x=>esc(x.c.type)+': '+x.scaled.min.toFixed(1)+'–'+x.scaled.max.toFixed(1)+' (+'+x.scaled.percent+'%)').join(' · ')+'</p>':'')+'<p>Raw ability rank: '+(raw.rank===null?'Unknown':raw.rank)+'</p><p>'+esc(JSON.stringify(a.slotEvidence||{}))+'</p>'+(timing.length?'<p>Raw cooldown/recharge/duration evidence (not attack frequency): '+timing.map(x=>esc(x.field)+': '+esc(String(x.value===null?x.raw:x.value))).join(' · ')+'</p>':'')+(extra.length?'<p>Additional raw timed/conversion/weapon fields (not applied): '+extra.map(x=>esc(x.field)+': '+esc(String(x.value===null?x.raw:x.value))).join(' · ')+'</p>':'')+'</details>';
 }).join('')||'<p>No explicit attack slot evidence.</p>')+'</div>';
 }).join('');
}
function changePetRank(select){
 const index=Number(select.dataset.model),m=petModelData?.models?.[index],entry=Number(select.value);
 if(!m||!Number.isSafeInteger(entry))return;
 petPreviewEntries.set(m.record,entry);
 const node=el('petRankPreview'+index);if(node)node.innerHTML=petRankMarkup(m,entry);
}
function petAutomaticCoverage(models,ranks){
 const result=[];
 const known=['Raise Skeletons','Summon Familiar','Summon Hellhound','Summon Blight Fiend'];
 for(const name of known){
 const reported=ranks.filter(r=>String(r.name).toLowerCase()===name.toLowerCase());
 if(reported.length!==1||reported[0].rank<=0){result.push({name,status:reported.length===1?'not invested':'rank unavailable',variants:[],attacks:[]});continue}
 const matches=models.filter(m=>petCharacterRank(m,[reported[0]]).status!=='unmatched');
 if(matches.length!==1){result.push({name,status:matches.length?'ambiguous root':'root name unresolved',variants:[],attacks:[]});continue}
 const model=matches[0],candidate=petCharacterRank(model,reported);
 const preview=model.rankPreviews?.find(x=>x.entry===candidate.entry);
 if(!Array.isArray(preview?.variants)||!preview.variants.length){result.push({name,status:'rank mapping unresolved',variants:[],attacks:[]});continue}
 const variants=[],attacks=[];
 for(const row of preview.variants){
 if(row.probability===0)continue;
 const v=model.variants.find(x=>x.record===row.record);
 variants.push({record:row.record,probability:row.probability,resolved:v?.resolved===true});
 if(v?.resolved!==true)continue;
 for(const a of v.attacks||[]){
 const damage=petBaseDamage(a);
 const timing=petTimingEvidence(a);
 const slots=a.slots||[];
 const active=slots.some(x=>/^(attackSkillName|specialAttack\d*SkillName)$/i.test(x));
 const complete=damage.rank>0&&damage.components.length>0&&damage.components.every(c=>Number.isFinite(c.max));
 attacks.push({record:a.record,variant:v.record,rank:damage.rank,components:damage.components,timing,active,complete,slots});
 }
 }
 result.push({name,status:'candidate rank '+candidate.entry,variants,attacks});
 }
 return result;
}
function petPopulationEvidence(row){
 const stats=summonNumbers(row?.lines||[]);
 const positiveInteger=x=>Number.isSafeInteger(x)&&x>0&&x<=1000;
 return {limit:positiveInteger(stats.limit)?stats.limit:null,perCast:positiveInteger(stats.perCast)?stats.perCast:null,recharge:Number.isFinite(stats.recharge)&&stats.recharge>0?stats.recharge:null,ambiguous:Object.values(stats).includes('Ambiguous')};
}
function petGrantCoverage(models,rows){
 const grants=[];
 if(!(rows instanceof Map))return grants;
 for(const [key,entries] of rows){
 if(!key.startsWith('grant|'))continue;
 for(const grant of entries){
 const norm=String(grant.name||'').trim().toLowerCase().replace(/[’']/g,"'");
 const isRevenant=/^(?:summon )?revenant of og'napesh$/.test(norm);
 // Known record family only. Multiple versions are never chosen from a name alone.
 const candidates=isRevenant?models.filter(m=>/\/summonrevenantognapesh\.dbr$|\/item_summonrevenantognapesh\.dbr$/i.test(m.record)):models.filter(m=>typeof m.name==='string'&&m.name.trim().toLowerCase()===norm);
 const status=entries.length!==1?'duplicate grant evidence':candidates.length===1?'candidate root (unconfirmed)':candidates.length>1?'multiple candidate roots':'root unresolved';
 grants.push({name:grant.name,source:grant.source,scaling:grant.scaling,status,population:petPopulationEvidence(grant),candidates:candidates.map(m=>({record:m.record,variants:(m.variants||[]).length,resolved:(m.variants||[]).filter(v=>v.resolved).length}))});
 }
 }
 return grants;
}
function petPopulationRoster(rows){
 if(!(rows instanceof Map))return [];
 return [...rows.entries()].map(([key,entries])=>{
 const entry=entries[0],p=entries.length===1?petPopulationEvidence(entry):{limit:null,perCast:null,recharge:null,ambiguous:true};
 return {key,name:entry?.name||key,source:entry?.source||'',...p};
 });
}
function petPopulationMarkup(evidence,models){
 const roster=petPopulationRoster(evidence.rows),grants=petGrantCoverage(models,evidence.rows);
 if(!roster.length)return '<p>No unique synced summon population evidence available.</p>';
 const show=x=>x==null?'Unresolved':String(x);
 return '<h3>Synced summon population and item grants</h3><p>Reported limit is tooltip evidence, not a confirmed simultaneous population. Support-skill and equipment modifiers may already be included; limits are not added together.</p><div class="table-scroll"><table><thead><tr><th>Summon</th><th>Reported limit</th><th>Per cast</th><th>Recharge (s)</th></tr></thead><tbody>'+roster.map(x=>'<tr><td>'+esc(x.name)+'<br><small>'+esc(x.source)+'</small></td><td>'+show(x.limit)+'</td><td>'+show(x.perCast)+'</td><td>'+show(x.recharge)+(x.ambiguous?' · conflicting evidence':'')+'</td></tr>').join('')+'</tbody></table></div>'+grants.map(g=>'<details class="army-card"><summary>'+esc(g.name)+' · '+esc(g.status)+'</summary><p>'+esc(g.source)+' · '+esc(g.scaling||'Unknown scaling')+'</p>'+g.candidates.map(m=>'<p>'+esc(m.record)+' · '+m.resolved+'/'+m.variants+' creature records resolved</p>').join('')+'<p>Exact equipped item-to-skill record linkage and effective rank must be verified before selecting a variant.</p></details>').join('')+'<p class="muted">No total army count or DPS is calculated from these unresolved populations.</p>';
}
function petAutomaticMarkup(models,evidence){
 const rows=petAutomaticCoverage(models,evidence.ranks);
 return petPopulationMarkup(evidence,models)+'<h3>Automatic mastery combat coverage</h3><p>Uses synced mastery ranks and matching root display names. Only candidate variants are selected; item-granted summons, player attacks, devotion effects and actual timing remain separate unresolved dependencies.</p>'+rows.map(r=>'<details class="army-card"><summary>'+esc(r.name)+' · '+esc(r.status)+' · '+r.attacks.length+' ability references</summary>'+r.variants.map(v=>'<p>'+esc(v.record)+' · '+(v.resolved?'resolved':'missing')+' · candidate probability '+(Number.isFinite(v.probability)?(v.probability*100).toFixed(1)+'%':'unknown')+'</p>').join('')+r.attacks.map(a=>'<p>'+esc(a.record.split('/').pop())+' · '+esc(a.variant.split('/').pop())+' · '+(a.rank===null?'unknown rank':'rank '+a.rank)+' · '+(a.active?'attack slot':'other slot')+' · '+(a.complete?'direct range evidence':'incomplete direct range')+' · '+a.timing.length+' timing fields</p>').join('')+'</details>').join('')+'<p class="muted">No aggregate DPS: attack intervals, pet counts, active skill modifiers, boss defences and item-granted root identity are not established.</p>';
}
function combatClassCandidate(value){
 const cls=typeof value==='string'?value.trim().toLowerCase():'';
 if(/^skill_attack(?:_|$)/.test(cls))return 'attack-class candidate';
 if(/^skill_passive(?:_|$)/.test(cls))return 'passive-class candidate';
 if(/^skill_modifier(?:_|$)/.test(cls))return 'modifier-class candidate';
 if(/^skill_buff(?:_|$)/.test(cls))return 'buff-class candidate';
 if(/^skill_(?:spawn|summon)(?:_|$)/.test(cls))return 'summon-class candidate';
 return 'role unresolved';
}
function conditionalTriggerEvidence(lines){
 const found=[];
 for(const raw of (Array.isArray(lines)?lines:[]).slice(0,500)){
 if(typeof raw!=='string'||raw.length>500)continue;
 const line=raw.trim();
 const m=line.match(/^(\d+(?:\.\d+)?)%\s+Chance\s+(?:on|when)\s+(Attack|Hit|Critical Attack|Critical Hit|Kill|Being Hit|Taking Damage)(?:\s*\(.*\))?$/i);
 if(!m||Number(m[1])>100)continue;
 found.push({line,chance:Number(m[1]),trigger:m[2].toLowerCase(),verified:false});
 }
 return found;
}
function equipmentTriggerCandidates(item,slot,text){
 if(typeof item!=='string'||!item.trim()||typeof slot!=='string'||!slot.trim()||typeof text!=='string'||text.length>100000)return [];
 const out=[];
 for(const row of tooltipRows(text)){
 for(const e of conditionalTriggerEvidence([row.line])){
 out.push({...e,owner:item,source:slot,context:row.context||'',kind:'equipment trigger',record:null,rank:null});
 if(out.length>=50)return out;
 }
 }
 return out;
}
function combatKitEvidence(ranks,devotions,index,equipmentTriggers){
 const norm=x=>String(x||'').trim().toLowerCase().replace(/[’]/g,"'");
 const names=new Map();
 for(const [key,x] of Object.entries(index||{})){
 if(!x||typeof x.name!=='string'||!/^records\/skills\/[a-z0-9_./@%\-]+\.dbr$/i.test(x.record||key))continue;
 const name=norm(x.name),rows=names.get(name)||[];
 rows.push({...x,record:x.record||key});names.set(name,rows);
 }
 const make=(name,source,rank,lines,kind)=>{
 const matches=names.get(norm(name))||[];
 const candidate=matches.length===1?matches[0]:null;
 const fields=candidate?.fields||{},cls=fields.Class||candidate?.class||'';
 const supportedRank=Number.isSafeInteger(rank)&&rank>0?rank:null;
 const rawFields=Object.entries(fields).filter(([k])=>/^(offensive|skillCooldown|skillRecharge|skillActiveDuration|skillWeaponDamage|weaponDamagePct|trigger|chance|buffSkillName)/i.test(k)).map(([field,raw])=>({field,raw,preview:supportedRank===null?null:petRawNumber(raw,supportedRank)}));
 return {name,source,kind,rank:supportedRank,status:matches.length>1?'ambiguous record':candidate?'named candidate (unverified rank/activation)':'record unresolved',record:candidate?.record||null,class:cls,role:combatClassCandidate(cls),rawFields,lines:(lines||[]).filter(x=>/damage|recharge|cooldown|chance|duration|on attack|on hit|on kill|on critical|bound|resistance|bonus|summon/i.test(String(x))).slice(0,40)};
 };
 const abilities=(ranks||[]).filter(x=>Number.isSafeInteger(x.rank)&&x.rank>0&&!/^(raise skeletons|summon familiar|summon hellhound|summon blight fiend)$/i.test(x.name)).map(x=>make(x.name,x.mastery,x.rank,x.lines,'Mastery skill'));
 // Constellation completion is not a proc's effective rank; never use star count as ability rank.
 const constellations=(devotions||[]).filter(x=>Number.isSafeInteger(x.stars)&&x.stars>0).map(x=>({name:x.name,stars:x.stars,max:x.max??null,lines:(x.lines||[]).filter(l=>typeof l==='string'&&l.trim()).slice(0,80),status:'Proc identity, rank and binding unresolved'}));
 const conditional=[];
 for(const a of abilities)for(const e of conditionalTriggerEvidence(a.lines))conditional.push({...e,owner:a.name,source:a.source,kind:'mastery trigger',record:a.record,rank:a.rank});
 for(const d of constellations)for(const e of conditionalTriggerEvidence(d.lines))conditional.push({...e,owner:d.name,source:'Devotion report',kind:'devotion trigger',record:null,rank:null});
 for(const e of equipmentTriggers||[])if(e?.kind==='equipment trigger'&&e.verified===false)conditional.push(e);
 return {abilities,constellations,conditional};
}
function combatKitMarkup(evidence,index){
 const k=evidence.preparedKit||combatKitEvidence(evidence.ranks,evidence.devotions,index,evidence.equipmentTriggers);
 return '<h3>Synced player and devotion combat kit</h3><p>All invested non-core-summon mastery abilities are listed, including modifiers and support skills. Exact unique name matches are candidates only; reported ranks are used solely for raw field previews. Constellation stars are never treated as proc rank.</p><p>'+k.abilities.length+' mastery entries · '+k.abilities.filter(x=>x.record).length+' named record candidates · '+k.constellations.length+' invested constellations</p>'+k.abilities.map(x=>'<details class="army-card"><summary>'+esc(x.name)+' · rank '+x.rank+' · '+esc(x.status)+'</summary><p>'+esc(x.source||'Mastery')+' · '+esc(x.class||'Unknown class')+' · '+esc(x.role)+'</p>'+(x.record?'<p>'+esc(x.record)+'</p>':'')+x.rawFields.map(f=>'<p>'+esc(f.field)+': '+esc(String(f.raw))+(f.preview===null?'':' · array preview '+f.preview)+'</p>').join('')+x.lines.map(l=>'<p>'+esc(l)+'</p>').join('')+'</details>').join('')+k.constellations.map(x=>'<details class="army-card"><summary>'+esc(x.name)+' · '+x.stars+' invested stars</summary><p>'+esc(x.status)+'</p>'+x.lines.map(l=>'<p>'+esc(l)+'</p>').join('')+'</details>').join('')+'<details class="army-card"><summary>Explicit conditional trigger evidence ('+k.conditional.length+')</summary><p>Reported text only; no proc rank, event rate or uptime is inferred. Constellation stars are not proc levels.</p>'+k.conditional.map(p=>'<p>'+esc(p.owner)+' · '+esc(p.line)+' · '+esc(p.kind)+(p.context?' · '+esc(p.context):'')+'</p>').join('')+'</details><p class="muted">No player attack or devotion damage is added to pet totals. Trigger identity, binding, active rank, uptime and damage scaling still require validation.</p>';
}
function combatCompareScenarios(a,b,defence,horizon,health){
 const left=combatArmyScenario(a,defence,horizon,health),right=combatArmyScenario(b,defence,horizon,health);
 if(!left||!right||left.status!=='complete hypothetical scenario'||right.status!=='complete hypothetical scenario')return {status:'incomplete',left,right,winner:null};
 let winner='tie';
 if(left.killTime!==null&&right.killTime!==null){if(Math.abs(left.killTime-right.killTime)>1e-9)winner=left.killTime<right.killTime?'A':'B'}
 else if(left.killTime!==null||right.killTime!==null)winner=left.killTime!==null?'A':'B';
 else if(Math.abs(left.total-right.total)>1e-8)winner=left.total>right.total?'A':'B';
 return {status:'complete hypothetical comparison',left,right,winner};
}
function automaticEncounterSources(coverage,population,grants,kit){
 const sources=[],blockers=[];
 const norm=x=>String(x||'').trim().toLowerCase();
 for(const summon of coverage||[]){
 if(summon.status==='not invested')continue;
 const matches=(population||[]).filter(p=>p.key?.startsWith('mastery|')&&norm(p.name)===norm(summon.name));
 const p=matches.length===1?matches[0]:null;
 if(!summon.status.startsWith('candidate rank')||!summon.variants.length){
 sources.push({id:'mastery|'+norm(summon.name),name:summon.name,kind:'summon',investmentUnknown:summon.status==='rank unavailable'&&!p,reportedLimit:p?.limit??null,count:null,components:[],interval:null,first:null,issues:[summon.status]});continue;
 }
 const completeProbability=summon.variants.every(v=>Number.isFinite(v.probability)&&v.probability>0&&v.probability<=1)&&Math.abs(summon.variants.reduce((n,v)=>n+v.probability,0)-1)<1e-6;
 for(const v of summon.variants){
 const attacks=summon.attacks.filter(a=>a.variant===v.record&&a.active);
 if(!v.resolved||!attacks.length){
 sources.push({id:'variant|'+norm(summon.name)+'|'+v.record,name:summon.name,kind:'summon',variant:v.record,probability:v.probability,count:null,components:[],interval:null,first:null,issues:[!v.resolved?'Missing creature record':'No explicit attack slot; basic weapon attacks may be missing']});continue;
 }
 for(const a of attacks){
 const issues=['Attack interval and first-hit timing unverified','Effective damage scaling and activation unverified','Actual simultaneous population unverified'];
 if(!completeProbability)issues.push('Invalid or incomplete spawn probability distribution');
 if(!p||p.ambiguous||!Number.isSafeInteger(p.limit)||p.limit<=0)issues.push('Reported summon limit unresolved');
 if(!a.complete)issues.push('Direct damage range or ability rank incomplete');
 if(summon.variants.length>1)issues.push('Actual variant population cannot be inferred from spawn probability');
 sources.push({id:'pet|'+norm(summon.name)+'|'+v.record+'|'+a.record,name:summon.name,kind:'pet attack',variant:v.record,record:a.record,probability:v.probability,reportedLimit:p?.limit??null,count:null,components:a.complete?a.components:[],interval:null,first:null,rawTiming:a.timing,populationAmbiguous:!p||p.ambiguous===true,issues});
 }
 }
 }
 for(const g of grants||[])sources.push({id:'grant|'+norm(g.name)+'|'+g.source,name:g.name,kind:'item grant',count:null,reportedLimit:g.population?.limit??null,components:[],interval:null,first:null,issues:[g.status,'Exact item-to-root linkage and active variant unverified']});
 for(const a of kit?.abilities||[])sources.push({id:'skill|'+norm(a.source)+'|'+norm(a.name),name:a.name,kind:'mastery ability',record:a.record,rank:a.rank,role:a.role||'role unresolved',count:null,components:[],interval:null,first:null,issues:[a.status,'Attack, passive, modifier or support role and activation unverified']});
 for(const [i,p] of (kit?.conditional||[]).entries())sources.push({id:'proc-candidate|'+i+'|'+norm(p.owner),name:p.owner,kind:'proc candidate',trigger:p.trigger,chance:p.chance,source:p.source,context:p.context||'',record:p.record,rank:p.rank,count:null,components:[],interval:null,first:null,issues:['Reported trigger text only; effect identity, binding, event rate and cooldown unresolved']});
 for(const d of kit?.constellations||[])sources.push({id:'devotion|'+norm(d.name),name:d.name,kind:'devotion',count:null,components:[],interval:null,first:null,issues:['Proc binding, rank, trigger and uptime unverified']});
 // Roster may contain other mastery summons not represented in the four core roots.
 const covered=new Set((coverage||[]).map(x=>norm(x.name)));
 for(const p of population||[]){
 if(!p.key?.startsWith('mastery|')||covered.has(norm(p.name)))continue;
 sources.push({id:p.key,name:p.name,kind:'summon',reportedLimit:p.limit??null,count:null,components:[],interval:null,first:null,issues:['Reported summon outside indexed core roots; exact creature and attacks unresolved']});
 }
 const ids=new Set();
 for(const x of sources){if(ids.has(x.id)){x.issues.push('Duplicate source identity');blockers.push('Duplicate source identity: '+x.name)}ids.add(x.id)}
 if(!sources.length)blockers.push('No synced combat sources available');
 blockers.push('Actual boss defence and resistance reduction unverified');
 return {sources,blockers,status:'incomplete',eligible:0};
}
function combatTimingConstraints(raw){
 const rows=Array.isArray(raw)?raw:[];
 const cooldowns=rows.filter(r=>r&&typeof r.field==='string'&&/^skill(?:Cooldown|Recharge)/i.test(r.field));
 const positive=cooldowns.filter(r=>typeof r.value==='number'&&Number.isFinite(r.value)&&r.value>0&&r.value<=3600);
 const values=[...new Set(positive.map(r=>r.value))];
 const unresolved=cooldowns.length!==positive.length;
 return {candidateCooldown:values.length===1&&!unresolved?values[0]:null,conflicting:values.length>1,unresolved,interval:null,first:null,note:values.length===1&&!unresolved?'Cooldown candidate only; animation, AI, speed and activation still unresolved':values.length>1?'Conflicting cooldown evidence; no candidate selected':'No unambiguous positive cooldown evidence'};
}
function combatRotationPreview(actions,horizon){
 // Explicitly assumed single-actor priority rotation, not game AI.
 if(!Array.isArray(actions)||!actions.length||actions.length>30||!Number.isFinite(horizon)||horizon<=0||horizon>3600)return null;
 const seen=new Set();
 for(const a of actions){
 if(!a||typeof a.id!=='string'||!a.id||seen.has(a.id)||!Number.isFinite(a.cooldown)||a.cooldown<0||a.cooldown>3600||!Number.isFinite(a.lock)||a.lock<0.01||a.lock>3600||!Number.isFinite(a.first)||a.first<0||a.first>3600)return null;
 seen.add(a.id);
 }
 const next=actions.map(a=>a.first),counts=actions.map(a=>({id:a.id,count:0})),events=[];
 let time=0;
 while(time<horizon){
 const i=next.findIndex(t=>t<=time+1e-9);
 if(i<0){time=Math.min(...next);continue}
 if(events.length>=100000)return null;
 const a=actions[i];
 events.push({id:a.id,at:time});counts[i].count++;
 next[i]=time+a.cooldown;
 time+=a.lock;
 }
 return {counts,events,assumed:true};
}
function combatObservationStats(samples,assumed){
 if(!Array.isArray(samples)||samples.length<2||samples.length>1000||!samples.every(x=>x&&Number.isFinite(x.time)&&x.time>=0&&x.time<=3600&&Number.isFinite(x.damage)&&x.damage>=0&&x.damage<=1e12))return null;
 if(samples.some((x,i)=>i>0&&x.time<=samples[i-1].time))return null;
 if(assumed!==null&&(!assumed||!Number.isFinite(assumed.interval)||assumed.interval<=0||!Number.isFinite(assumed.damage)||assumed.damage<0))return null;
 const gaps=samples.slice(1).map((x,i)=>x.time-samples[i].time),hits=samples.map(x=>x.damage);
 const describe=xs=>{const sorted=[...xs].sort((a,b)=>a-b),n=xs.length,mean=xs.reduce((a,b)=>a+b,0)/n;return {mean,min:sorted[0],max:sorted[n-1],median:n%2?sorted[(n-1)/2]:(sorted[n/2-1]+sorted[n/2])/2}};
 const timing=describe(gaps),damage=describe(hits);
 return {count:samples.length,elapsed:samples[samples.length-1].time-samples[0].time,timing,damage,intervalError:assumed?(timing.mean-assumed.interval)/assumed.interval*100:null,damageError:assumed&&assumed.damage>0?(damage.mean-assumed.damage)/assumed.damage*100:null,verified:false};
}
function parseCombatObservations(text){
 if(typeof text!=='string'||text.length>64000)return null;
 const lines=text.trim().split(/\r?\n/);
 if(lines.length>1000)return null;
 const out=[];
 for(const line of lines){const match=line.trim().match(/^(\d+(?:\.\d+)?)[,\t ]+(\d+(?:\.\d+)?)$/);if(!match)return null;out.push({time:Number(match[1]),damage:Number(match[2])})}
 return out;
}
function calibrationEntry(source,context,samples,assumed){
 if(typeof source!=='string'||!source.trim()||source.length>800||typeof context!=='string'||!context.trim()||context.length>180||!combatObservationStats(samples,assumed))return null;
 return {source,context:context.trim(),samples:samples.map(x=>({time:x.time,damage:x.damage})),assumed:assumed===null?null:{interval:assumed.interval,damage:assumed.damage}};
}
function calibrationStorageState(raw){
 if(raw===null||raw==='')return {ok:true,entries:[]};
 if(typeof raw!=='string'||raw.length>500000)return {ok:false,entries:[]};
 try{const data=JSON.parse(raw);
 if(data?.schema!==1||!Array.isArray(data.entries)||data.entries.length>30)return {ok:false,entries:[]};
 const entries=data.entries.map(x=>x&&calibrationEntry(x.source,x.context,x.samples,x.assumed));
 return entries.every(Boolean)?{ok:true,entries}:{ok:false,entries:[]};
 }catch(e){return {ok:false,entries:[]}}
}
function calibrationLibrary(raw){
 if(typeof raw!=='string'||raw.length>500000)return [];
 try{const data=JSON.parse(raw);if(data?.schema!==1||!Array.isArray(data.entries)||data.entries.length>30)return [];
 return data.entries.map(x=>x&&calibrationEntry(x.source,x.context,x.samples,x.assumed)).filter(Boolean)}catch(e){return []}
}
function calibrationSourceOptions(plan){
 const unique=new Map(),duplicates=new Set();
 for(const x of plan?.sources||[]){if(typeof x.id!=='string'||!x.id||x.id.length>800)continue;if(unique.has(x.id))duplicates.add(x.id);else unique.set(x.id,x)}
 return [...unique.values()].filter(x=>!duplicates.has(x.id)).map(x=>({id:x.id,label:[x.name,x.kind,x.variant?.split('/').pop(),x.record?.split('/').pop()].filter(Boolean).join(' · ')}));
}
const CAL_LIBRARY_KEY='dawndesk-combat-calibration-v1';
let calibrationOptions=[];
function readCalibrationState(){try{return calibrationStorageState(localStorage.getItem(CAL_LIBRARY_KEY))}catch(e){return {ok:false,entries:[]}}}
function readCalibrationLibrary(){return readCalibrationState().entries}
function writeCalibrationLibrary(entries){
 try{const raw=JSON.stringify({schema:1,entries});if(entries.length>30||raw.length>500000)return false;localStorage.setItem(CAL_LIBRARY_KEY,raw);return true}catch(e){return false}
}
function calibrationCoverage(plan,entries){
 const options=calibrationSourceOptions(plan),counts=new Map();
 for(const e of entries||[]){if(e&&typeof e.source==='string')counts.set(e.source,(counts.get(e.source)||0)+1)}
 const matched=options.filter(x=>counts.has(x.id));
 const known=new Set(options.map(x=>x.id));
 return {total:options.length,matched:matched.length,sets:matched.reduce((n,x)=>n+counts.get(x.id),0),unmatched:(entries||[]).filter(e=>!known.has(e?.source)).length,verified:0};
}
function calibrationCoverageMarkup(plan){
 const state=readCalibrationState();
 if(!state.ok)return '<p class="warn">Calibration storage unreadable; no observation coverage inferred.</p>';
 const c=calibrationCoverage(plan,state.entries);
 return '<div class="boss-notice"><strong>Observation coverage</strong><p>'+c.matched+' / '+c.total+' unique candidate sources have saved manual observations ('+c.sets+' sets). '+c.unmatched+' sets do not match the current source plan.</p><p>Source IDs alone do not establish matching gear, rank or target. Verified scheduling inputs: 0.</p><button onclick="switchBossView(2)">Review diagnostics</button></div>';
}
function calibrationSavedMarkup(){
 const state=readCalibrationState();if(!state.ok)return '<p>Stored observations are unreadable. Existing data will not be overwritten.</p>';
 const entries=state.entries;
 return entries.length?entries.map((x,i)=>'<div class="army-card"><strong>'+esc(calibrationOptions.find(v=>v.id===x.source)?.label||'Source not in current plan')+'</strong><p>'+esc(x.context)+' · '+x.samples.length+' observations</p><small>Self-entered; not verified or applied to simulation.</small><p><button onclick="loadCalibrationEntry('+i+')">Load observations</button> <button onclick="deleteCalibrationEntry('+i+')">Delete</button></p></div>').join(''):'<p>No saved observation sets.</p>';
}
function saveCalibrationEntry(){
 const n=el('calLibraryStatus');if(!n)return;
 const source=el('calSource')?.value||'',context=(el('calContext')?.value||'').trim(),samples=parseCombatObservations(el('calSamples')?.value||'');
 const i=el('calInterval')?.value||'',d=el('calDamage')?.value||'',assumed=i===''&&d===''?null:{interval:i===''?NaN:Number(i),damage:d===''?NaN:Number(d)};
 const entry=calibrationOptions.some(x=>x.id===source)?calibrationEntry(source,context,samples,assumed):null;
 if(!entry){n.textContent='Select a unique current source and enter valid observations before saving.';return}
 const state=readCalibrationState();if(!state.ok){n.textContent='Stored observations are unreadable; save blocked to preserve existing data.';return}
 const entries=state.entries;
 if(!writeCalibrationLibrary([...entries,entry])){n.textContent='Save failed: storage unavailable or limit reached (30 sets / 500 KB). Existing entries retained.';return}
 n.textContent='Saved locally as unverified evidence.';el('calSaved').innerHTML=calibrationSavedMarkup();
}
function loadCalibrationEntry(i){
 const x=readCalibrationLibrary()[i],n=el('calLibraryStatus');if(!x||!n)return;
 el('calSource').value=calibrationOptions.some(v=>v.id===x.source)?x.source:'';
 el('calContext').value=x.context;el('calSamples').value=x.samples.map(v=>v.time+', '+v.damage).join('\n');
 el('calInterval').value=x.assumed?.interval??'';el('calDamage').value=x.assumed?.damage??'';
 n.textContent='Loaded for review only. Reconfirm source and encounter context before saving again.';runCombatCalibration();
}
function deleteCalibrationEntry(i){
 const state=readCalibrationState(),entries=state.entries,n=el('calLibraryStatus');if(!n)return;if(!state.ok){n.textContent='Stored observations are unreadable; delete blocked.';return}if(!entries[i])return;
 if(!confirm('Delete this locally saved observation set?'))return;
 if(!writeCalibrationLibrary(entries.filter((_,j)=>j!==i))){n.textContent='Delete failed; stored evidence unchanged.';return}
 n.textContent='Observation set deleted.';el('calSaved').innerHTML=calibrationSavedMarkup();
}
function combatCalibrationPanel(plan){
 calibrationOptions=calibrationSourceOptions(plan);
 return '<details class="boss-settings"><summary>Observed combat calibration</summary><p>Record one isolated actor and attack, against one unchanged target, in seconds and landed hit damage. Exclude mixed attacks, missed hits, criticals or damage-over-time unless the sample intentionally represents those conditions. This is manual evidence, not a game telemetry feed.</p><label>Detected combat source<select id="calSource"><option value="">Select source for saving</option>'+calibrationOptions.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.label)+'</option>').join('')+'</select></label><label>Source / target / difficulty notes<input id="calContext" maxlength="180" placeholder="e.g. single Hellhound basic attack, target and difficulty"></label><label>Timestamp, damage — one landed hit per line<textarea id="calSamples" rows="5" maxlength="64000" placeholder="0.5, 100&#10;1.8, 110&#10;3.1, 105"></textarea></label><div class="boss-inputs"><label>Assumed interval (s, optional)<input id="calInterval" type="number" min="0.01" step="0.01"></label><label>Assumed hit damage (optional)<input id="calDamage" type="number" min="0" step="0.01"></label></div><button onclick="runCombatCalibration()">Analyse observations</button> <button onclick="saveCalibrationEntry()">Save evidence locally</button><div id="calResult" role="status"></div><p id="calLibraryStatus" role="status"></p><details><summary>Saved observation sets (this browser only)</summary><div id="calSaved">'+calibrationSavedMarkup()+'</div></details></details>';
}
function runCombatCalibration(){
 const n=el('calResult');if(!n)return;
 const context=(el('calContext')?.value||'').trim(),samples=parseCombatObservations(el('calSamples')?.value||'');
 const i=el('calInterval')?.value||'',d=el('calDamage')?.value||'';
 const assumed=i===''&&d===''?null:{interval:i===''?NaN:Number(i),damage:d===''?NaN:Number(d)};
 const x=context?combatObservationStats(samples,assumed):null;
 if(!x){n.textContent='Enter context, at least two strictly increasing timestamps with nonnegative damage, and either both assumptions or neither.';return}
 const fmt=v=>v.toLocaleString(undefined,{maximumFractionDigits:3});
 n.innerHTML='<h3>Observation summary</h3><p>'+esc(context)+' · '+x.count+' hits over '+fmt(x.elapsed)+' seconds</p><div class="boss-compare-grid">'+[['Landed-hit interval (s)',x.timing],['Landed hit damage',x.damage]].map(([label,v])=>'<section class="boss-side"><strong>'+label+'</strong><p>Mean '+fmt(v.mean)+' · median '+fmt(v.median)+'</p><p>Range '+fmt(v.min)+'–'+fmt(v.max)+'</p></section>').join('')+'</div>'+(assumed?'<p>Observed minus assumed mean: interval '+fmt(x.intervalError)+'% · damage '+(x.damageError===null?'undefined for zero baseline':fmt(x.damageError)+'%')+'</p>':'')+'<p class="muted">Self-entered observations only. Landed-hit gaps are not necessarily animation speed or cooldown. No automatic calibration or whole-kit DPS binding.</p>';
}
function combatRotationPanel(){
 return '<details class="boss-settings"><summary>Priority rotation preview (assumed)</summary><p>Two abilities on one actor. The first ready ability in priority order starts; cooldown measured from start, animation lock blocks other starts. Values are manually assumed, not measured in Grim Dawn.</p><div class="boss-inputs"><label>Window (seconds)<input id="rotHorizon" type="number" value="30" min="0.1" max="3600" step="0.1"></label>'+[1,2].map(i=>'<label>Ability '+i+' cooldown (s)<input id="rotCD'+i+'" type="number" value="'+(i===1?5:1)+'" min="0" step="0.1"></label><label>Ability '+i+' action lock (s)<input id="rotLock'+i+'" type="number" value="1" min="0.01" step="0.01"></label><label>Ability '+i+' first ready (s)<input id="rotFirst'+i+'" type="number" value="0" min="0" step="0.1"></label>').join('')+'</div><button onclick="runCombatRotationPreview()">Preview rotation</button><div id="rotResult" role="status"></div></details>';
}
function runCombatRotationPreview(){
 const n=el('rotResult');if(!n)return;
 const read=id=>{const v=el(id)?.value;return typeof v==='string'&&v.trim()!==''?Number(v):NaN};
 const x=combatRotationPreview([1,2].map(i=>({id:'Ability '+i,cooldown:read('rotCD'+i),lock:read('rotLock'+i),first:read('rotFirst'+i)})),read('rotHorizon'));
 if(!x){n.textContent='Invalid assumptions or event budget exceeded.';return}
 n.innerHTML=x.counts.map(c=>'<p>'+esc(c.id)+': '+c.count+' starts</p>').join('')+'<p>First 20 starts: '+x.events.slice(0,20).map(e=>esc(e.id)+' at '+e.at.toFixed(2)+' s').join(' · ')+'</p><p>Assumed rotation only; no effective attack interval or DPS inferred.</p>';
}
function automaticEncounterMarkup(plan){
 const groups=new Map();
 for(const s of plan.sources){const key=s.kind+'|'+s.name,rows=groups.get(key)||[];rows.push(s);groups.set(key,rows)}
 return '<h3>Automatic encounter source plan</h3><p>'+plan.sources.length+' candidate source entries assembled · '+plan.eligible+' verified scheduling inputs. Candidate damage ranges are not effective hit values.</p><div class="boss-kit">'+[...groups.values()].map(rows=>'<details class="army-card"><summary>'+esc(rows[0].name)+' · '+esc(rows[0].kind)+' · '+rows.length+' entries</summary>'+rows.map(s=>'<p><strong>'+esc(s.record?.split('/').pop()||s.name)+'</strong>'+(s.variant?'<br><small>'+esc(s.variant.split('/').pop())+'</small>':'')+'</p>'+(s.kind==='proc candidate'?'<p>Reported trigger: '+esc(s.trigger)+' · '+esc(String(s.chance))+'%'+(s.source?' · '+esc(s.source):'')+(s.context?' · '+esc(s.context):'')+'</p>':'')+(s.reportedLimit!=null?'<p>Reported limit: '+s.reportedLimit+'</p>':'')+(s.components.length?'<p>Raw ranges: '+s.components.map(c=>esc(c.type)+' '+c.min+'–'+c.max).join(' · ')+'</p>':'')+(s.rawTiming?.length?'<p>Raw timing evidence: '+s.rawTiming.map(t=>esc(t.field)+': '+esc(String(t.value??t.raw))).join(' · ')+'</p>':'')+(s.rawTiming?.length?'<p>'+esc(combatTimingConstraints(s.rawTiming).note)+'</p>':'')+'<p class="muted">'+esc(s.issues.join('; '))+'</p>').join('')+'</details>').join('')+'</div><p class="muted">'+esc(plan.blockers.join('; '))+'</p>';
}
function bossLevelExpression(raw,level){
 // Restricted arithmetic preview. No eval, implicit defaults, external variables or functions.
 if(typeof raw!=='string'||raw.length>256||!Number.isInteger(level)||level<1||level>500)return null;
 const src=raw.trim();if(!src)return null;
 const tokens=src.match(/charLevel\b|(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?|[()+*/^-]|\s+/g);
 if(!tokens||tokens.join('')!==src)return null;
 const ts=tokens.filter(t=>!/^\s+$/.test(t));if(ts.length>100)return null;
 let i=0,depth=0;
 const check=v=>{if(!Number.isFinite(v)||Math.abs(v)>1e15)throw Error('range');return v};
 function atom(){const t=ts[i++];if(t==='('){if(++depth>24)throw Error('depth');const v=sum();if(ts[i++]!==')')throw Error('paren');depth--;return v}if(t==='charLevel')return level;if(typeof t==='string'&&/^(?:\d|\.)/.test(t))return check(Number(t));throw Error('token')}
 function power(){let v=atom();if(ts[i]==='^'){i++;v=check(Math.pow(v,unary()))}return v}
 function unary(){if(ts[i]==='+'||ts[i]==='-'){const op=ts[i++];return check((op==='-'?-1:1)*unary())}return power()}
 function product(){let v=unary();while(ts[i]==='*'||ts[i]==='/'){const op=ts[i++],b=unary();v=check(op==='*'?v*b:v/b)}return v}
 function sum(){let v=product();while(ts[i]==='+'||ts[i]==='-'){const op=ts[i++],b=product();v=check(op==='+'?v+b:v-b)}return v}
 try{const v=sum();return i===ts.length?check(v):null}catch(e){return null}
}
function bossLevelPreview(fields,level){
 if(!fields||typeof fields!=='object'||Array.isArray(fields)||!Number.isInteger(level)||level<1||level>500)return [];
 return Object.entries(fields).filter(([k])=>/^(characterLife|characterOffensiveAbility|characterDefensiveAbility|characterStrength|characterDexterity|characterIntelligence|characterMana|defensive[A-Za-z0-9]+)$/.test(k)).slice(0,100).map(([field,raw])=>({field,raw,value:bossLevelExpression(raw,level),status:bossLevelExpression(raw,level)===null?'unresolved':'arithmetic preview only'}));
}
let bossPreviewLevel=50;
function renderBossLevelPreview(i,level){
 const n=el('bossLevelResult'+i),rows=bossRecordSummary(bossSearchResult);
 if(!n||!rows||!rows[i])return;
 if(!Number.isInteger(level)||level<1||level>500){n.textContent='Enter an integer level from 1 to 500.';return}
 bossPreviewLevel=level;
 const items=bossLevelPreview(rows[i].fields,level);
 n.innerHTML=items.length?items.map(x=>'<p>'+esc(x.field)+': '+(x.value===null?'Unresolved expression':x.value.toLocaleString(undefined,{maximumFractionDigits:2}))+' <small>'+esc(x.status)+'</small></p>').join(''):'<p>No supported stat fields in this record.</p>';
}
function copyRawEnemyHealth(i){
 const rows=bossRecordSummary(bossSearchResult),level=Number(el('bossLevelInput'+i)?.value),candidate=rawEnemyHealthCandidate(rows?.[i],level);
 const n=el('bossLevelResult'+i),target=el('rawPetHP');
 if(!candidate||!target){if(n)n.textContent='No supported positive raw health expression or scenario unavailable.';return}
 target.value=String(candidate.health);
 const result=el('rawPetResult');if(result)result.textContent='Raw health assumption changed; recalculate.';
 if(n)n.textContent='Copied raw health expression at assumed level '+level+' into the hypothetical summon scenario. Actual difficulty-scaled health is not verified.';
 switchBossView(2);target.closest('details').open=true;target.scrollIntoView({block:'center'});
}
function bossLevelPanel(i){
 return '<div class="boss-notice"><strong>Level expression preview</strong><p>Evaluate literal arithmetic and charLevel only. Linked bio records, scaling tables and difficulty modifiers are not resolved here. Values are not effective boss stats.</p><div class="boss-inputs"><label>Assumed enemy level<input type="number" min="1" max="500" id="bossLevelInput'+i+'" value="'+bossPreviewLevel+'"></label><button onclick="renderBossLevelPreview('+i+',Number(el(\'bossLevelInput'+i+'\').value))">Preview expressions</button><button onclick="copyRawEnemyHealth('+i+')">Use raw health assumption</button></div><div id="bossLevelResult'+i+'" role="status"></div></div>';
}
function bossRecordSummary(x){
 if(!x||x.schema!==1||!Array.isArray(x.models)||!Number.isSafeInteger(x.checked)||x.checked<0||x.checked>20)return null;
 return x.models.filter(m=>m&&m.class==='Monster'&&typeof m.record==='string'&&m.fields&&typeof m.fields==='object'&&m.effectiveStatsVerified===false);
}
let bossSearchBusy=false,bossSearchResult=null,bossSearchMessage='',bossSearchGeneration=0,bossSearchQuery='';
function bossRecordResult(){
 const rows=bossRecordSummary(bossSearchResult);
 return '<p>'+esc(bossSearchMessage||'Search a local enemy record-name fragment, such as warden or salazar.')+'</p>'+(rows?'<p>'+rows.length+' monster candidates from '+bossSearchResult.checked+' checked paths. Results are bounded; a missing result does not establish absence.</p>'+rows.map((m,i)=>'<details class="army-card"><summary>'+esc(m.name||m.record)+'</summary><p>'+esc(m.record)+'</p><p>Raw database values only — level, difficulty and boss classification unverified.</p>'+bossLevelPanel(i)+Object.entries(m.fields).map(([k,v])=>'<p>'+esc(k)+': '+esc(String(v))+'</p>').join('')+'</details>').join(''):'');
}
function invalidateBossSearchEvidence(){
 ++bossSearchGeneration;bossSearchResult=null;bossSearchMessage='Target changed; search again.';bossSearchQuery='';
 const n=el('bossRecordResult');if(n)n.innerHTML=bossRecordResult();
}
function bossRecordPanel(){
 return '<details class="boss-settings"><summary>Find actual enemy records</summary><p>Read-only local game database search. No automatic transfer of raw statistics into the simulator.</p><div class="boss-inputs"><label>Record-name fragment<input id="bossRecordQuery" maxlength="48" placeholder="warden" value="'+esc(bossSearchQuery)+'" oninput="invalidateBossSearchEvidence()"></label><button id="bossRecordSearch" onclick="runBossRecordSearch()" '+(bossSearchBusy?'disabled':'')+'>Search game database</button></div><div id="bossRecordResult" role="status">'+bossRecordResult()+'</div></details>';
}
async function runBossRecordSearch(){
 if(bossSearchBusy||mobileMode())return;
 const query=el('bossRecordQuery')?.value||'';
 if(!/^[a-zA-Z0-9_ -]{3,48}$/.test(query)||query.trim().length<3){bossSearchMessage='Enter a 3–48 character record-name fragment.';const n=el('bossRecordResult');if(n)n.innerHTML=bossRecordResult();return}
 const generation=++bossSearchGeneration;bossSearchQuery=query;bossSearchBusy=true;bossSearchResult=null;bossSearchMessage='Reading local enemy records.';
 const paint=()=>{const n=el('bossRecordResult'),b=el('bossRecordSearch');if(n)n.innerHTML=bossRecordResult();if(b)b.disabled=bossSearchBusy};
 paint();
 try{const r=await fetch('/api/boss-record-search',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query})});if(!r.ok)throw Error('Backend v0.86 required (HTTP '+r.status+').');const x=await r.json();if(!x.ok)throw Error(x.message||'Search failed.');if(!bossRecordSummary(x))throw Error('Invalid response.');if(generation===bossSearchGeneration){bossSearchResult=x;bossSearchMessage='Local search completed for '+query+'.'}}catch(e){if(generation===bossSearchGeneration)bossSearchMessage=e.message}finally{bossSearchBusy=false;paint()}
}
function encounterDifficulty(value){
 const key=typeof value==='string'?value.trim().toLowerCase():'';
 return ({normal:'Normal',elite:'Elite',ultimate:'Ultimate',veteran:'Veteran'})[key]||'';
}
function encounterEvidenceAudit(plan){
 const ids=new Set(),duplicates=new Set();let rawDamage=0,rawTiming=0,reportedPopulation=0,unresolved=0;
 for(const x of plan?.sources||[]){
 if(ids.has(x.id))duplicates.add(x.id);ids.add(x.id);
 if(Array.isArray(x.components)&&x.components.length)rawDamage++;
 if(Array.isArray(x.rawTiming)&&x.rawTiming.length)rawTiming++;
 if(Number.isSafeInteger(x.reportedLimit)&&x.reportedLimit>0)reportedPopulation++;
 if(x.kind==='summon'||x.kind==='item grant'||!x.record)unresolved++;
 }
 return {entries:ids.size,duplicates:duplicates.size,rawDamage,rawTiming,reportedPopulation,unresolved,verified:0};
}
function encounterCategories(plan){
 const defs=[['summons','Mastery summons and their attacks'],['grants','Equipment-granted summons'],['skills','Other invested mastery abilities'],['devotions','Invested constellations'],['gear','Equipment bonuses and modifiers'],['effects','Buffs, passives and resistance reduction'],['procs','Equipment and devotion procs']];
 const groups=defs.map(([id,label])=>({id,label,entries:[],enabled:true}));
 const group=id=>groups.find(g=>g.id===id);
 for(const x of plan?.sources||[]){
 const id=x.kind==='summon'||x.kind==='pet attack'?'summons':x.kind==='item grant'?'grants':x.kind==='mastery ability'?(/^(passive|modifier|buff)-class candidate$/.test(x.role||'')?'effects':'skills'):x.kind==='devotion'?'devotions':x.kind==='proc candidate'?'procs':null;
 if(id&&!x.investmentUnknown)group(id).entries.push(x);
 }
 return groups;
}
function encounterAutoPlan(plan,disabled,target,difficulty){
 const categories=encounterCategories(plan),excluded=new Set(Array.isArray(disabled)?disabled:[]);
 for(const c of categories)c.enabled=!excluded.has(c.id);
 const enabled=categories.filter(c=>c.enabled),sources=enabled.flatMap(c=>c.entries);
 const blockers=[];
 if((plan?.sources||[]).some(x=>x.investmentUnknown)&&!excluded.has('summons'))blockers.push('Summon investment report incomplete; unknown summons are not assumed active');
 if(!target||typeof target!=='string'||!/^[a-zA-Z0-9_ -]{3,48}$/.test(target)||target.trim().length<3)blockers.push('Select or enter an enemy record-name fragment');
 if(!encounterDifficulty(difficulty))blockers.push('Select a difficulty');
 const audit=encounterEvidenceAudit({sources});
 if(audit.duplicates)blockers.push('Duplicate source identities require reconciliation');
 if(!sources.length)blockers.push('No enabled candidate combat sources');
 if(sources.some(x=>x.kind==='summon'||x.kind==='pet attack'||x.kind==='item grant'))blockers.push('Effective summon population, rank, damage and attack timing unverified');
 if(sources.some(x=>x.kind==='mastery ability'))blockers.push('Mastery role candidates, actual activation and effective scaling require verification');
 if(sources.some(x=>x.kind==='devotion'))blockers.push('Devotion binding, proc rank and uptime unverified');
 if(enabled.some(x=>x.id==='gear'||x.id==='effects'||x.id==='procs'))blockers.push('Enabled gear effects, buffs and procs require effective values and activation evidence');
 blockers.push('Exact boss identity, difficulty scaling and mitigation unverified');
 return {categories,sources,blockers,audit,status:'incomplete',eligible:0,damage:null,killTime:null,fullKit:categories.every(c=>c.enabled)};
}
let autoEncounterPlan=null,autoEncounterDisabled=[],autoEncounterTarget='salazar',autoEncounterDifficulty='';
function automaticConfigPanel(plan){
 autoEncounterPlan=plan;preparedProcCandidates=[];
 const reported=encounterDifficulty(reportDifficulty(S?.data?.character?.difficulty));
 if(!autoEncounterDifficulty&&reported)autoEncounterDifficulty=reported;
 const x=encounterAutoPlan(plan,autoEncounterDisabled,autoEncounterTarget,autoEncounterDifficulty);
 return '<section class="army-card"><h3>Automatic combat configuration</h3><p>All supported combat categories are included by default. No manual skill entry is required to assemble the candidate plan. Effective stats and rotations still need verification.</p><div class="boss-inputs"><label>Enemy record-name fragment<input id="autoEnemy" maxlength="48" value="'+esc(autoEncounterTarget)+'" oninput="autoEncounterTarget=this.value;invalidateAutoEncounter()"></label><label>Difficulty<select id="autoDifficulty" onchange="autoEncounterDifficulty=this.value;invalidateAutoEncounter()"><option value="">Select difficulty</option>'+['Normal','Veteran','Elite','Ultimate'].map(d=>'<option '+(d===autoEncounterDifficulty?'selected':'')+'>'+d+'</option>').join('')+'</select></label></div><button class="boss-primary" onclick="prepareAutomaticEncounter()">Prepare encounter</button><div id="autoEncounterResult" role="status"></div><details><summary>Optional combat categories (<span id="autoCategoryCount">'+x.categories.filter(c=>c.enabled).length+' / '+x.categories.length+' enabled</span>)</summary><p>Unchecked categories make this a partial-kit plan, not a complete character simulation.</p>'+x.categories.map(c=>'<label><input type="checkbox" '+(c.enabled?'checked':'')+' onchange="toggleAutoEncounterCategory(\''+c.id+'\',this.checked)"> '+esc(c.label)+(c.entries.length?' · '+c.entries.length+' candidates':' · effects to resolve')+'</label>').join('')+'<button onclick="resetAutoEncounterCategories()">Include all categories</button></details></section>';
}
function refreshAutoCategoryCount(){const n=el('autoCategoryCount');if(n)n.textContent=encounterCategories(autoEncounterPlan).filter(c=>!autoEncounterDisabled.includes(c.id)).length+' / '+encounterCategories(autoEncounterPlan).length+' enabled'}
function toggleAutoEncounterCategory(id,enabled){
 if(!encounterCategories(autoEncounterPlan).some(c=>c.id===id))return;
 autoEncounterDisabled=autoEncounterDisabled.filter(x=>x!==id);if(!enabled)autoEncounterDisabled.push(id);preparedProcCandidates=[];refreshAutoCategoryCount();
 const n=el('autoEncounterResult');if(n)n.textContent='Configuration changed. Prepare the encounter again.';
}
function resetAutoEncounterCategories(){
 autoEncounterDisabled=[];preparedProcCandidates=[];refreshAutoCategoryCount();const n=el('autoEncounterResult');if(n){const section=n.closest('section');for(const box of section?.querySelectorAll('input[type=checkbox]')||[])box.checked=true;n.textContent='All categories enabled. Prepare the encounter again.'}
}
function invalidateAutoEncounter(){preparedProcCandidates=[];invalidateBossSearchEvidence();const n=el('autoEncounterResult');if(n)n.textContent='Target or difficulty changed. Prepare the encounter again.'}
function assumedProcExpectation(chance,interval,cooldown,horizon){
 if(!Number.isFinite(chance)||chance<0||chance>100||!Number.isFinite(interval)||interval<.05||interval>3600||!Number.isFinite(cooldown)||cooldown<0||cooldown>3600||!Number.isFinite(horizon)||horizon<=0||horizon>3600)return null;
 const events=Math.ceil(horizon/interval-1e-10),spacing=Math.max(1,Math.ceil(cooldown/interval-1e-10));
 if(events<1||events>72000)return null;
 // Independent eligible events, first ready at t=0, deterministic cooldown.
 // Probability mass of successful events remains blocked until the next eligible index.
 const success=new Float64Array(events);let blocked=0,total=0;
 for(let i=0;i<events;i++){
 if(i>=spacing)blocked-=success[i-spacing];
 const hit=Math.max(0,Math.min(1,1-blocked))*chance/100;
 success[i]=hit;blocked+=hit;total+=hit;
 }
 return {events,expected:total,spacing,verified:false};
}
let preparedProcCandidates=[];
function procExpectationMarkup(sources){
 preparedProcCandidates=(sources||[]).filter(x=>x.kind==='proc candidate'&&Number.isFinite(x.chance)&&x.chance>=0&&x.chance<=100);
 if(!preparedProcCandidates.length)return '';
 return '<details class="boss-settings"><summary>Conditional activation sensitivity · '+preparedProcCandidates.length+' reported candidates</summary><p>Optional experiment, not automatic game behaviour. Assumes independent eligible events at a fixed interval, one cooldown, initially ready. No actual binding, damage, stacking or uptime inferred. Not added to pet totals.</p><div class="boss-inputs"><label>Reported candidate<select id="procCandidate">'+preparedProcCandidates.map((x,i)=>'<option value="'+i+'">'+esc(x.name)+' · '+esc(x.source||'')+' · '+esc(x.trigger)+' · '+x.chance+'%</option>').join('')+'</select></label><label>Assumed eligible event interval (s)<input id="procEventInterval" type="number" min=".05" step=".05" value="1"></label><label>Assumed cooldown (s)<input id="procCooldown" type="number" min="0" step=".1" placeholder="Required"></label><label>Window (s)<input id="procHorizon" type="number" min=".05" value="30"></label></div><button onclick="runProcExpectation()">Preview expected activations</button><div id="procExpectationResult" role="status"></div></details>';
}
function runProcExpectation(){
 const n=el('procExpectationResult');if(!n)return;
 const read=id=>{const v=el(id)?.value;return typeof v==='string'&&v.trim()!==''?Number(v):NaN};
 const selected=read('procCandidate');const p=Number.isSafeInteger(selected)&&selected>=0?preparedProcCandidates[selected]:null;
 const x=p&&assumedProcExpectation(p.chance,read('procEventInterval'),read('procCooldown'),read('procHorizon'));
 n.textContent=x?x.events+' assumed eligible events · '+x.expected.toFixed(3)+' expected activations · hypothetical only; not effective DPS.':'Invalid or missing assumptions.';
}
function encounterReadinessRows(plan){
 const categories=plan?.categories||[];
 return categories.map(c=>{
 const entries=c.entries||[],unresolved=entries.filter(x=>!x.record||!x.components?.length||!x.rawTiming?.length).length;
 return {id:c.id,label:c.label,enabled:c.enabled,count:entries.length,unresolved,status:!c.enabled?'Excluded':entries.length?'Candidate evidence only':'No candidates resolved'};
 });
}
function encounterReadinessMarkup(plan){
 return '<details class="boss-settings"><summary>Combat coverage by category</summary><p>Counts are reported candidate entries, not active abilities or verified damage sources. Categories without entries are unresolved, not confirmed absent.</p>'+encounterReadinessRows(plan).map(x=>'<div class="ledger-line"><span>'+esc(x.label)+'<small> · '+esc(x.status)+'</small></span><b>'+x.count+'</b></div>').join('')+'</details>';
}
function rawPlanForCategories(plan,disabled){
 const excluded=new Set(Array.isArray(disabled)?disabled:[]);
 return {sources:excluded.has('summons')?[]:(plan?.sources||[]).filter(x=>x.kind==='summon'||x.kind==='pet attack')};
}
function openRawEncounterDiagnostics(){
 switchBossView(2);
 const n=el('rawPetLock');if(n){n.closest('details').open=true;n.scrollIntoView({block:'center'});}
}
function prepareAutomaticEncounter(){
 const n=el('autoEncounterResult');if(!n||!autoEncounterPlan)return;
 autoEncounterTarget=el('autoEnemy')?.value||'';autoEncounterDifficulty=el('autoDifficulty')?.value||'';
 const x=encounterAutoPlan(autoEncounterPlan,autoEncounterDisabled,autoEncounterTarget,autoEncounterDifficulty);
 n.innerHTML='<div class="boss-notice"><strong>'+ (x.fullKit?'Full-kit candidate plan':'Partial-kit candidate plan')+'</strong><p>'+x.sources.length+' enabled candidate entries · '+x.eligible+' verified scheduling inputs</p><div class="boss-summary"><div><small>Raw damage ranges</small><strong>'+x.audit.rawDamage+'</strong></div><div><small>Raw timing fields</small><strong>'+x.audit.rawTiming+'</strong></div><div><small>Reported summon limits</small><strong>'+x.audit.reportedPopulation+'</strong></div></div><p>Counts represent candidate entries, not distinct summons or verified inputs.</p><p>Automatic calculation blocked:</p>'+x.blockers.map(b=>'<p>• '+esc(b)+'</p>').join('')+'</div>'+encounterReadinessMarkup(x)+'<div class="workspace-actions"><button onclick="openRawEncounterDiagnostics()">Inspect raw summon scenario</button><button onclick="switchBossView(1)">Compare hypothetical loadouts</button></div>'+procExpectationMarkup(x.sources);
 const query=el('bossRecordQuery');if(query&&/^[a-zA-Z0-9_ -]{3,48}$/.test(autoEncounterTarget)&&autoEncounterTarget.trim().length>=3){query.value=autoEncounterTarget;query.closest('details').open=true;runBossRecordSearch()}
}
function bossWorkspace(models,evidence){
 const rows=petAutomaticCoverage(models,evidence.ranks),roster=petPopulationRoster(evidence.rows),grants=petGrantCoverage(models,evidence.rows),kit=combatKitEvidence(evidence.ranks,evidence.devotions,skillDB,evidence.equipmentTriggers);
 const plan=automaticEncounterSources(rows,roster,grants,kit);
 const missing=['Effective attack timings and rotations','Validated damage scaling and buff activation','Actual boss stats and mitigation rules'];
 if(rows.some(r=>r.status!=='not invested'&&!r.status.startsWith('candidate rank')))missing.push('One or more mastery rank-to-creature mappings');
 if(grants.length)missing.push('Exact equipped item-to-summon linkage');
 if(kit.constellations.length)missing.push('Devotion proc bindings and uptime');
 return '<section class="boss-workspace"><div class="boss-head"><div><h2>Boss Encounter</h2><p>Plan, compare and inspect your combat kit in one place.</p></div><span class="boss-pill">Experimental</span></div><div class="boss-tabs" role="tablist" aria-label="Encounter views">'+['Encounter','Compare','Diagnostics'].map((label,i)=>'<button type="button" role="tab" id="bossTab'+i+'" aria-controls="bossView'+i+'" aria-selected="'+(i===0)+'" onclick="switchBossView('+i+')">'+label+'</button>').join('')+'</div><section id="bossView0" role="tabpanel" aria-labelledby="bossTab0"><div class="boss-summary"><div><small>Reported summons</small><strong>'+roster.length+'</strong></div><div><small>Mastery abilities</small><strong>'+kit.abilities.length+'</strong></div><div><small>Constellations</small><strong>'+kit.constellations.length+'</strong></div></div>'+automaticConfigPanel(plan)+'<h3>Synced combat kit</h3><div class="boss-kit">'+roster.map(x=>'<div><strong>'+esc(x.name)+'</strong><small>'+esc(x.source)+' · reported limit '+(x.limit??'unknown')+'</small></div>').join('')+'</div><div class="boss-notice"><strong>Automatic encounter not ready</strong><p>These dependencies must be verified before a character-level result can be calculated.</p>'+missing.map(x=>'<p>• '+esc(x)+'</p>').join('')+'</div>'+bossRecordPanel()+buildSection('Combat source details',automaticEncounterMarkup(plan))+calibrationCoverageMarkup(plan)+'<button class="boss-primary" onclick="switchBossView(1)">Try hypothetical comparison</button></section><section id="bossView1" role="tabpanel" aria-labelledby="bossTab1" hidden>'+bossComparePanel()+'</section><section id="bossView2" role="tabpanel" aria-labelledby="bossTab2" hidden><p>Raw combat evidence and advanced calculators are available below.</p>'+petAutomaticMarkup(models,evidence)+combatKitMarkup({...evidence,preparedKit:kit},skillDB)+petScenarioLab()+bossDefenceLab()+armyEncounterLab()+combatRotationPanel()+rotationDamagePanel()+multiActorPanel()+rawPetRotationPanel(plan,evidence.gear,evidence.extra)+combatCalibrationPanel(plan)+petExtraEvidenceMarkup(evidence.extra)+'</section></section>';
}
let activeBossView=0;
function switchBossView(i){
 if(!Number.isInteger(i)||i<0||i>2)return;activeBossView=i;
 for(let j=0;j<3;j++){const p=el('bossView'+j),b=el('bossTab'+j);if(p)p.hidden=j!==i;if(b)b.setAttribute('aria-selected',String(j===i))}
 const raw=el('bossRawEvidence');if(raw)raw.hidden=i!==2;
}
function bossComparePanel(){
 const input=(id,label,value,min,max,step='1')=>'<label>'+label+'<input id="'+id+'" type="number" value="'+value+'" min="'+min+'" max="'+max+'" step="'+step+'"></label>';
 return '<h3>Shared encounter settings</h3><p class="muted">Hypothetical physical/fire sources. Both scenarios use exactly the same target and duration. This does not compare synced gear automatically.</p><div class="boss-inputs">'+input('bcHealth','Target health',10000,1,1e12)+input('bcDuration','Duration (s)',30,0.1,3600,'0.1')+'</div><details class="boss-settings"><summary>Advanced target defences</summary><div class="boss-inputs">'+input('bcPhysical','Physical resistance %',25,-100,100)+input('bcFire','Fire resistance %',50,-100,100)+input('bcPRR','Physical reduction (points)',0,0,200)+input('bcFRR','Fire reduction (points)',0,0,200)+input('bcArmour','Armour',50,0,1e12)+input('bcAbsorb','Armour absorption %',70,0,100)+'</div></details><div class="boss-compare-grid">'+['A','B'].map((side,j)=>'<section class="boss-side"><h3>Scenario '+side+'</h3>'+[1,2].map(i=>'<details open><summary>'+ (i===1?'Pet source':'Player source')+'</summary><div class="boss-inputs">'+input('bc'+side+i+'count','Population',i===1?4:1,1,1000)+input('bc'+side+i+'physical','Physical hit',i===1?100+j*20:50,0,1e12)+input('bc'+side+i+'fire','Fire hit',i===1?20:200,0,1e12)+input('bc'+side+i+'interval','Interval (s)',i===1?1.5:3,0.01,3600,'0.01')+'</div><details><summary>Optional uptime and buffs</summary><p class="muted">All members share one repeating availability cycle. Attack clocks continue during downtime. Buffs modify direct damage before mitigation.</p><div class="boss-inputs">'+input('bc'+side+i+'active','Active time (s)',30,0.01,3600,'0.01')+input('bc'+side+i+'down','Downtime / resummon (s)',0,0,3600,'0.01')+input('bc'+side+i+'buffActive','Buff active time (s)',5,0.01,3600,'0.01')+input('bc'+side+i+'buffDown','Buff downtime (s)',10,0,3600,'0.01')+input('bc'+side+i+'buffPct','Buff damage change %',0,-100,900,'1')+input('bc'+side+i+'buffOffset','First buff delay (s)',0,0,3600,'0.01')+'</div></details></details>').join('')+'</section>').join('')+'</div><button class="boss-primary" onclick="runBossComparison()">Compare scenarios</button><div id="bcResult" role="status" aria-live="polite"></div>';
}
function runBossComparison(){
 const node=el('bcResult');if(!node)return;
 const read=id=>{const v=el(id)?.value;return typeof v==='string'&&v.trim()!==''?Number(v):NaN};
 const source=side=>[1,2].map(i=>({id:i===1?'Pets':'Player',count:read('bc'+side+i+'count'),interval:read('bc'+side+i+'interval'),first:0,availability:{active:read('bc'+side+i+'active'),down:read('bc'+side+i+'down'),offset:0},buffs:[{active:read('bc'+side+i+'buffActive'),down:read('bc'+side+i+'buffDown'),offset:read('bc'+side+i+'buffOffset'),multiplier:1+read('bc'+side+i+'buffPct')/100}],components:['Physical','Fire'].map(type=>({type,min:read('bc'+side+i+type.toLowerCase()),max:read('bc'+side+i+type.toLowerCase())}))}));
 const defence={resists:{Physical:read('bcPhysical'),Fire:read('bcFire')},reduction:{Physical:read('bcPRR'),Fire:read('bcFRR')},armour:read('bcArmour'),absorption:read('bcAbsorb')};
 const x=combatCompareScenarios(source('A'),source('B'),defence,read('bcDuration'),read('bcHealth'));
 if(x.status==='incomplete'){node.textContent='Comparison blocked: invalid or missing source/target inputs or event limit exceeded. No winner calculated.';return}
 node.innerHTML='<h3>Hypothetical results</h3><div class="boss-compare-grid">'+[['A',x.left],['B',x.right]].map(([label,y])=>'<section class="boss-side"><h3>Scenario '+label+'</h3><div class="boss-result"><small>Damage dealt</small><strong>'+y.total.toLocaleString(undefined,{maximumFractionDigits:1})+'</strong><small>Kill time</small><strong>'+(y.killTime===null?'Not reached':y.killTime.toFixed(2)+' s')+'</strong><small>Remaining health</small><strong>'+y.remaining.toFixed(1)+'</strong></div>'+y.rows.map(r=>'<p>'+esc(r.id)+': '+r.damage.toFixed(1)+' damage · '+r.hits+' hits · '+r.skippedHits+' unavailable scheduled hits (full window)</p>').join('')+'</section>').join('')+'</div><p><strong>'+(x.winner==='tie'?'Tie under these assumptions':'Scenario '+x.winner+' performs better under these assumptions')+'</strong></p><p class="muted">Faster kill wins when both kill; otherwise a kill wins over survival, or greater damage wins if neither kills. No claim about actual equipment performance.</p>';
}
function petRankPanel(){
 if(!Array.isArray(petModelData?.models))return '';
 const evidence=petReportEvidence();
 return bossWorkspace(petModelData.models,evidence)+'<section id="bossRawEvidence" hidden><h3>Rank-entry and base damage preview</h3><p>Select a database array entry to inspect candidate creatures and raw attack damage. This is not your confirmed effective skill rank or DPS. Isolated gear-percent examples include only unambiguous pet-scope percentage lines from complete equipped item reports. They exclude innate modifiers, conversions, flat damage, buffs, crits, weapon damage, mitigation and timing; the displayed multiplier is a hypothetical additive scenario, not a validated Grim Dawn damage formula.</p>'+petModelData.models.map((m,i)=>{
 const candidate=petCharacterRank(m,evidence.ranks);
 const entries=(m.rankPreviews||[]).filter(x=>Number.isSafeInteger(x.entry)&&x.entry>0);
 if(!entries.length)return '<p>'+esc(m.name||m.record)+': requires rank-aware backend v0.84.</p>';
 const saved=petPreviewEntries.get(m.record),entry=entries.some(x=>x.entry===saved)?saved:candidate.entry??entries[0].entry;
 const rankNote=candidate.status==='candidate'?'Report rank '+candidate.rank+' matches saved '+candidate.saved+' + gear '+candidate.gear+'; suggested array entry, not verified variant.':candidate.status==='unconfirmed'?'Reported rank '+candidate.rank+'; gear inclusion or array mapping unresolved.':'No unique matching mastery report; manual preview only.';
 return '<details class="army-card"><summary>'+esc(m.name||m.record)+'</summary><p>'+esc(rankNote)+'</p><label>Database array entry <select data-model="'+i+'" onchange="changePetRank(this)">'+entries.map(x=>'<option value="'+x.entry+'" '+(x.entry===entry?'selected':'')+'>'+x.entry+'</option>').join('')+'</select></label><div id="petRankPreview'+i+'">'+petRankMarkup(m,entry)+'</div></details>';
 }).join('')+'</section>';
}
function petModelMarkup(){
 const models=petModelSummary(petModelData);
 return '<p>'+esc(petModelMessage||'Load structured models from your local extracted database (backend v0.81).')+'</p>'+(models?'<p>'+models.length+' resolved summon roots. Other summons may lack root records.</p>'+models.map(m=>'<details class="army-card"><summary>'+esc(m.name)+' · '+m.resolved+'/'+m.variants+' variants resolved · '+m.attacks.length+' referenced abilities</summary><p>'+esc(m.record)+'</p>'+m.attacks.map(a=>'<details><summary>'+esc(a.record.split('/').pop())+' · '+(a.resolved?'record resolved':'missing record')+'</summary><p>Slots: '+esc(a.slots.join(', '))+'</p>'+Object.entries(a.fields).filter(([k])=>/^(offensive|skillCooldown|skillRecharge|skillActiveDuration|skillWeaponDamage)/.test(k)).map(([k,v])=>'<p>'+esc(k)+': '+esc(String(v))+'</p>').join('')+'</details>').join('')+'</details>').join(''):'')+petRankPanel()+'<p class="muted">Raw arrays only. Variant/rank choice, buff activation, attack timing and effective damage are not established.</p>';
}
async function loadPetModels(){
 if(petModelBusy||mobileMode())return;
 petModelBusy=true;petModelMessage='Loading local combat evidence.';
 const paint=()=>{const n=el('petModelStatus');if(n)n.innerHTML=tab==='Boss Encounter'?'<p>'+esc(petModelMessage)+'</p>'+petRankPanel():petModelMarkup();const b=el('petModelLoad');if(b)b.disabled=petModelBusy;switchBossView(activeBossView)};
 paint();
 try{const r=await fetch('/api/pet-combat-models',{cache:'no-store'});if(!r.ok)throw Error('Backend v0.81 required (HTTP '+r.status+').');const x=await r.json();if(!petModelSummary(x))throw Error('Invalid combat model response.');petModelData=x;try{await refreshSkillDB(true);petModelMessage='Local combat and skill evidence loaded.'}catch(e){petModelMessage='Pet evidence loaded; local skill index unavailable: '+e.message}}catch(e){petModelData=null;petModelMessage=e.message}finally{petModelBusy=false;paint()}
}
let petRootBusy=false,petRootPause=false,petRootMessage='',petRootState=null;
function petRootProgress(before,next){
 if(!next||!['rootCandidates','rootRemaining','rootChecked'].every(k=>Number.isSafeInteger(next[k])&&next[k]>=0)||next.rootChecked+next.rootRemaining!==next.rootCandidates)return 'invalid';
 if(!next.rootRemaining)return 'complete';
 return before&&next.rootChecked<=before.rootChecked?'stalled':'continue';
}
function paintPetRoots(){
 const n=el('petRootStatus'),b=el('petRootStart'),p=el('petRootPause');
 if(n)n.textContent=petRootMessage+(petRootState?' · '+petRootState.rootChecked+'/'+petRootState.rootCandidates+' candidate paths checked · '+petRootState.remaining+' linked records queued':'');
 if(b)b.disabled=petRootBusy||petCombatBusy;
 if(p)p.disabled=!petRootBusy||petRootPause;
}
async function discoverPetRoots(){
 if(petRootBusy||petCombatBusy||mobileMode())return;
 if(bulkRunning||skillBusy||recipeBusy||nativeBusy){petRootMessage='Pause other database tasks before starting.';paintPetRoots();return}
 petRootBusy=true;petRootPause=false;petRootMessage='Checking Occultist and Necromancer mastery root paths.';paintPetRoots();
 try{
 while(!petRootPause){
 const r=await fetch('/api/pet-root-discover',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
 if(!r.ok)throw Error('Backend v0.82 required (HTTP '+r.status+').');
 const x=await r.json();if(!x.ok)throw Error(x.message||'Root discovery failed.');
 const progress=petRootProgress(petRootState,x);if(progress==='invalid')throw Error('Invalid root discovery response.');
 petRootState=x;petRootMessage='Mastery root checkpoint saved.';paintPetRoots();
 if(progress==='complete'){petRootMessage='Candidate scan finished. Resume automatic extraction if linked records remain.';break}
 if(progress==='stalled')throw Error('Candidate scan stopped making progress.');
 await new Promise(resolve=>setTimeout(resolve,300));
 }
 if(petRootPause)petRootMessage='Paused at saved root checkpoint.';
 }catch(e){petRootMessage=e.message}finally{petRootBusy=false;paintPetRoots()}
}
function petRootPanel(){return '<h3>Targeted Cabalist root discovery</h3><p>Scan existing discovered Occultist and Necromancer mastery paths, including previously unresolved entries. Only exact spawn skill records are added to the pet index. No full database reset.</p><button id="petRootStart" onclick="discoverPetRoots()" '+(petRootBusy||petCombatBusy?'disabled':'')+'>Discover missing summon roots</button> <button id="petRootPause" onclick="petRootPause=true;paintPetRoots()" '+(!petRootBusy||petRootPause?'disabled':'')+'>Pause root scan</button><p id="petRootStatus" role="status">'+esc(petRootMessage||'Requires backend v0.82.')+(petRootState?' · '+petRootState.rootChecked+'/'+petRootState.rootCandidates+' paths checked':'')+'</p>'}
function petModelPanel(){
 if(mobileMode())return '';
 return card('<h2>Summon combat evidence</h2><p>Inspect exact summon roots, creature variants and linked attack fields from the existing checkpoint.</p><button id="petModelLoad" onclick="loadPetModels()" '+(petModelBusy?'disabled':'')+'>Load combat models</button><div id="petModelStatus" role="status">'+petModelMarkup()+'</div>'+petRootPanel());
}
function petCombatPanel(){
 if(mobileMode())return '';
 const disabled=petCombatBusy?' disabled':'';
 return card('<h2>Pet combat database · experimental</h2><p>Extract linked game records automatically in sequential batches. Pause other indexing first and sync your character. Keep this browser tab and DawnDesk open. Progress is saved after each successful batch.</p><div class="filters"><button id="petCombatAuto" onclick="petCombatRequest(\'auto\')"'+disabled+'>Start / resume automatic extraction</button><button id="petCombatPause" onclick="pausePetCombat()"'+(!petCombatBusy||petCombatPause?' disabled':'')+'>Pause</button><button id="petCombatCheck" onclick="petCombatRequest(\'status\')"'+disabled+'>Check status</button><button id="petCombatResolve" onclick="petCombatRequest(\'single\')"'+disabled+'>Extract one batch</button></div><div id="petCombatStatus" role="status">'+petCombatMarkup()+'</div>');
}
function skillDatabasePanel(){return card('<h2>Local skill database</h2><p class="muted">Discover and index game skill records. Pause item indexing first. Records include internal effects and are not necessarily selectable mastery skills.</p><div class="filters"><button id="skillDiscover" onclick="runSkillDB(\'discover\')">Discover skills</button><button id="skillBuild" onclick="runSkillDB(\'build\')">Build / resume</button><button id="skillPause" onclick="skillStop=true;skillMessage=\'Pausing after current batch…\';paintSkills()">Pause</button><button id="skillRetry" onclick="runSkillDB(\'retry\')">Retry failed</button></div><div id="skillDbProgress"></div><input id="skillDbSearch" value="'+esc(skillSearch)+'" placeholder="Search skill names and records" oninput="skillSearch=this.value;skillPage=0;paintSkills()"><div id="skillDbResults"></div>')}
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
 return card('<h2>Devotion effects</h2><p class="muted">Reported constellation bonuses and completion. Proc uptime and affinity requirements are not calculated.</p>'+(rows.length?'<div class="mastery-columns">'+rows.map(x=>'<details class="native-skill"><summary><span>'+esc(x.name)+'</span><b>'+x.stars+'/'+x.max+' stars</b></summary><progress max="'+Math.max(1,x.max,x.stars)+'" value="'+x.stars+'"></progress>'+reportedEffectList(x.lines)+'</details>').join('')+'</div>':'<p>No native devotion sections recognised.</p>'));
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
 const skills=nativeSkillGroups(d).flatMap(g=>g.skills),base=skills.filter(x=>/^Raise Skeletons$/i.test(x.name)),support=skills.filter(x=>/^Undead Legion$/i.test(x.name));
 if(base.length!==1)return null;
 const stats=summonNumbers(base[0].lines),mod=support.length===1?signedSummonModifiers(support[0].lines):{limit:[],recharge:[]};
 // The native report sometimes prints positive supporting limits without a plus.
 const supporting=support.length===1?summonNumbers(support[0].lines):{};
 const gear=[];
 for(const e of d.equipment||[]){
 const src=equippedEvidenceSource(e);
 if(!src.text)continue;
 for(const m of abilityEvidence(src.text,'Raise Skeletons',buildDamage,'Pet & summon')){
 if(/^Raise Skeletons$/i.test(m.name)&&['Summon capacity','Recharge modifier'].includes(m.kind)){
 const signed=/^[+-]/.test(m.line.trim());
 gear.push({...m,item:e.name,usable:signed&&!src.partial});
 }}
 }
 const calculate=(kind,initial)=>{
 const values=mod[kind].slice();
 if(kind==='limit'&&values.length===0&&Number.isFinite(supporting.limit))values.push(supporting.limit);
 const equipment=gear.filter(m=>m.kind===(kind==='limit'?'Summon capacity':'Recharge modifier'));
 if(!Number.isFinite(initial)||support.length!==1||values.length!==1||equipment.some(m=>!m.usable)||(d.equipment||[]).some(e=>{const src=equippedEvidenceSource(e);return !src.text||src.partial}))return null;
 const amount=initial+values[0]+equipment.reduce((a,m)=>a+m.value,0);
 return {initial,support:values[0],equipment:equipment.reduce((a,m)=>a+m.value,0),value:Math.max(0,amount)};
 };
 return {stats,gear,limit:calculate('limit',stats.limit),recharge:calculate('recharge',stats.recharge),supportCount:support.length};
}
function skeletonScenarioPanel(d){
 const x=skeletonScenario(d);if(!x)return '';
 const metric=(label,m,unit)=>'<div class="army-stat"><small>'+label+'</small><b>'+esc(m?Number(m.value.toFixed(2))+unit:'Unresolved')+'</b>'+(m?'<small>'+esc(m.initial+' base '+(m.support>=0?'+':'')+m.support+' support '+(m.equipment>=0?'+':'')+m.equipment+' gear')+'</small>':'')+'</div>';
 return card('<h2>Skeleton capacity worksheet</h2><p class="muted">Conditional estimate only: assumes the Raise Skeletons report values are before separate Undead Legion and equipment modifiers. If the report already includes these effects, adding them again would overcount. Confirm against the in-game skill tooltip.</p><div class="army-stats">'+metric('Conditional summon limit',x.limit,'')+metric('Conditional recharge',x.recharge,' s')+'</div><p>Reported summon limit: '+esc(x.stats.limit??'Unknown')+' · reported recharge: '+esc(x.stats.recharge??'Unknown')+'</p>'+ (x.limit&&x.recharge&&Number.isFinite(x.stats.perCast)&&x.stats.perCast>0?'<p>Under this scenario, '+Math.ceil(x.limit.value/x.stats.perCast)+' casts to reach the limit; actual summon behaviour may differ.</p>':'')+'<details><summary>Equipment modifier evidence</summary>'+ (x.gear.length?x.gear.map(m=>'<div class="ledger-line"><span>'+esc(m.item)+'</span><b>'+esc(m.line+(m.usable?'':' (unverified)'))+'</b></div>').join(''):'<p>No explicit skeleton modifiers parsed.</p>')+'</details><p class="muted">Not used in automatic swap scoring. No global army total, effective skill rank, global cooldown reduction or conversion stacking is assumed.</p>');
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


function rankEvidence(d){
 const saved=d.skills||[],rows=[];
 for(const g of nativeSkillGroups(d))for(const r of g.skills){
 const matches=saved.filter(x=>String(x.name).toLowerCase()===r.name.toLowerCase());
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
 const stats=summonNumbers(base[0].lines),extra=support.length===1?summonNumbers(support[0].lines):{},signed=support.length===1?signedSummonModifiers(support[0].lines):{limit:[],recharge:[]};
 const limit=signed.limit.length===1?signed.limit[0]:signed.limit.length===0&&Number.isFinite(extra.limit)?extra.limit:null;
 const recharge=signed.recharge.length===1?signed.recharge[0]:null;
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
 const scenario={character:c.name,level:equipLevel(c.level),classes,difficulty:reportDifficulty(c.difficulty)};
 const groups=nativeSkillGroups(d),rows=new Map(),notes=[],offense=[],protection=[],bonusEntries=[],skeletonGear=[],extraPetEvidence=[],equipmentTriggers=[];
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
 if(row.depth!==1||!/^Raise Skeletons$/i.test(row.parent||''))continue;
 if(/^[+-]?\d+(?:\.\d+)?\s+(?:Summon Limit|Seconds? (?:Skill )?Recharge)$/i.test(row.line))skeletonGear.push({item:e.name,line:row.line});
 }
 for(const g of partial?[]:grantedDetails(text)){
 if(g.kind!=='Summon'&&!g.lines.some(l=>/\bsummon limit\b/i.test(l))){notes.push('Unclassified granted ability: '+g.name+' ('+e.name+').');continue}
 add('grant|'+g.name.toLowerCase(),{name:g.name,source:e.name+' · granted skill',scaling:g.scaling,lines:g.lines});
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
 return {scenario,rows,notes,defenses,offense,protection,bonusEntries,extraPetEvidence,equipmentTriggers,playerSkills,kitSkills,kitDevotions,skeleton:armySkeletonFields(groups,skeletonGear)};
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
function loadoutSensitivityMarkup(x){
 const rows=reportedPetBonusSensitivity(x.gear);
 return '<details><summary>Isolated reported damage multiplier comparison</summary><p>For a fixed hypothetical raw hit, only explicitly reported all-damage and typed pet percentages present on both sides are compared. Assumes additive percentages, identical base damage and unchanged skill mechanics. Not a gear recommendation or effective DPS.</p>'+(rows.length?rows.map(r=>'<p>'+esc(r.type)+' · '+r.current.toFixed(3)+'× → '+r.alternative.toFixed(3)+'× · '+(r.relative>0?'+':'')+r.relative.toFixed(2)+'% hypothetical relative change</p>').join(''):'<p>No damage type has both required explicit totals on both reports.</p>')+'</details>';
}
function loadoutSimulationMarkup(a,b){
 const x=loadoutSimulationReadiness(a,b);
 if(!x)return '<p>Automatic loadout comparison requires matching character, class, level and known difficulty.</p>';
 const fmt=v=>v===null?'Not reported':String(v)+'%';
 return '<section class="army-card"><h3>Automatic loadout evidence comparison</h3><p><strong>Simulation blocked — no automatic winner</strong></p><p>Compare reported equipment bonuses and combat-source coverage from the two selected reports. These are evidence differences, not effective damage differences.</p><details open><summary>Reported additive pet damage bonuses</summary>'+(x.gear.length?'<div class="boss-compare-grid">'+x.gear.map(g=>'<div class="army-card"><strong>'+esc(g.type)+'</strong><p>Current: '+fmt(g.current)+' · Alternative: '+fmt(g.alternative)+'</p><small>'+(g.delta===null?'Delta unavailable':(g.delta>0?'+':'')+g.delta+' percentage points')+'</small></div>').join('')+'</div>':'<p>No supported explicit bonus values reported.</p>')+'<p class="muted">Excluded or unsupported bonus entries: '+x.excluded[0]+' current / '+x.excluded[1]+' alternative. Unreported is not zero. Totals include only supported explicit equipment tooltip lines.</p></details>'+loadoutSensitivityMarkup(x)+'<details><summary>Source-level blockers ('+x.sources.length+')</summary>'+x.sources.map(k=>'<p><strong>'+esc(k.name)+'</strong> · '+esc(k.kind)+'<br><small>'+esc(k.issues.join('; '))+'</small></p>').join('')+'</details><p class="muted">'+esc(x.blockers.join('; '))+'</p></section>';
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
 const controls=armyExchangePanel()+'<h3>Compare army reports</h3><p>Compare your current report with a second loadout from the same Cabalist. Use the same difficulty. Both columns use the same target-independent scenario: reported summon and equipment fields before combat. Confirm matching buff and target conditions in game.</p><label>Alternative DawnDesk complete report<input type="file" accept=".json,application/json" onchange="loadArmyAlternative(this.files[0])"></label>'+
 '<button onclick="armyUseCurrent()">Use current as alternative</button>'+(armyAlternative?'<button onclick="armyClear()">Clear alternative</button>':'');
 if(armyMessage)return controls+'<p role="status">'+esc(armyMessage)+'</p>';
 if(!armyAlternative)return controls+'<p>Choose a report from Build advice → Download complete report.</p>';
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
 const farm=source(p.farm),access={difficulty:['Normal','Elite','Ultimate'].includes(farm.difficulty)?farm.difficulty:'Normal'};
 for(const diff of ['Normal','Elite','Ultimate'])access[diff]=Object.fromEntries(areas.filter(k=>source(farm[diff])[k]===true).map(k=>[k,true]));
 return {skills,devotions,farm:access};
}
function portableCurrentPlans(){
 return portablePlans({skills:cleanPointPlan(S.data),devotions:{...cleanDevotionPlan(S.data),goals:devotionPlan(S.data).goals},farm:farmAccess()},cabalistPlan.map(x=>x[0]),petDevotionGoals.map(x=>x[0]),farmSources.map(x=>x.area));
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

function render(){if(!S)return;let d=S.data,c=d.character;el('who').textContent=c.name+' · Level '+c.level+' · '+c.masteries.map(m=>m.name).join(' / ');el('status').textContent=S.status;el('err').textContent=S.error||'';el('nav').innerHTML=navMarkup();el('mobileNav').innerHTML=mobileNav();let h='';
if(tab==='Overview'){h=homeActions(d)+actionBoard(d)+dossier(d)+buildSection('Progression history',progressionChart()+progressionPanel())}
if(tab==='Equipment'){h=card('<div class="page-heading"><div><h2>Native character report</h2><small>Load original game artwork and structured stats into matching equipment cards.</small></div><button id="sheetBtn" onclick="nativeSheet()" '+(nativeBusy?'disabled':'')+'>Refresh native report</button></div><p id="sheetStatus" role="status">'+esc(nativeMessage)+'</p><div id="sheetActions"></div>')+equipmentView(d)}
if(tab==='Inventory & stash'){h=card('<h2>Inventory browser</h2>'+lootSummary()+'<div class="filters"><input id="search" placeholder="Search item names" value="'+esc(query)+'" oninput="query=this.value;items()"><select aria-label="Location" onchange="locationFilter=this.value;items()">'+opts(['All',...new Set(S.inventory.map(i=>i.location))],locationFilter)+'</select><select aria-label="Item type" onchange="slotFilter=this.value;items()">'+opts(['All',...new Set(S.inventory.map(slot))],slotFilter)+'</select></div><button onclick="gridMode=!gridMode;render()">'+(gridMode?'List view':'Grid view')+'</button> <button onclick="gearOnly=!gearOnly;render()">'+(gearOnly?'Show all items':'Equipment only')+'</button>'+lootControls()+'<div id="items"></div>')+card('<details><summary>Raw inventory / stash output</summary>'+pre(S.raw||'No live inventory export yet.')+'</details>')}
if(tab==='Catalogue'){h='<div class="filters"><button aria-pressed="'+(!libraryMode)+'" onclick="libraryMode=false;render()">Owned variants</button><button aria-pressed="'+libraryMode+'" onclick="libraryMode=true;render()">Learned game records</button></div>'+(libraryMode?libraryView()+auxPanel()+recipePanel()+setEvidenceCard():catalogueView())}
if(tab==='Compare'){h=compareView(d)}
if(tab==='Skills & devotions'){h=skillQuickControls(d)+buildSection('Plan your next skill points',pointPlanner(d),true)+buildSection('Visual mastery atlas',skillAtlas(d),true)+nativeSkillPanel(d)+buildSection('Skill rank reconciliation',rankEvidencePanel(d))+buildSection('Plan your devotions',devotionPlanner(d),true)+nativeDevotionPanel(d)+skillArtworkPanel()+buildSection('Saved skill ledger',skillLedger(d))+skillDatabasePanel()+petCombatPanel()+petModelPanel()+buildSection('Original exported sections',grid(Object.entries(d.sections||{}).filter(([k])=>!k.includes(':')&&!/Permanent|Activated/.test(k)).map(([k,v])=>card('<h3>'+esc(k)+'</h3>'+pre(v))).join('')));if(!h)h=pre(JSON.stringify({skills:d.skills,devotions:d.devotions},null,2))}
if(tab==='Build advice'){h=buildAdvice(d)}
if(tab==='Smart Farming'){h=farmingWorkspace(d)}
if(tab==='Boss Encounter'){h=encounterPage(d)}
if(tab==='Guide'){h=quickGuide()+phoneGuide()+transferPanel()+releaseCheck(d)+storagePanel()+healthPanel()}
if(tab==='Settings'){h=card('<h2>Connect your game</h2><label>gd-edit folder</label><input id="tool" value="'+esc(S.config.tool)+'"><label>Character save (player.gdc)</label><input id="save" value="'+esc(S.config.save)+'"><p><button onclick="detect()">Find saves automatically</button></p><div id="found"></div><label>Check for saved changes (seconds)</label><input id="interval" type="number" min="10" max="300" value="'+S.config.interval+'"><p><button onclick="configure()">Save and sync</button></p><small>Read-only extraction. Keep DawnDesk running for automatic save monitoring. Software updates are checked at launch if the updater is installed. See Guide for setup and daily usage.</small>')}
if(tab==='Settings'){h+=card('<h2>Local item artwork</h2><p class="muted">Import a folder of PNG images named after their item titles. Images are cached in this browser and never uploaded. Matches item title, base title or record filename. Unmatched items show a category symbol.</p><label for="artFiles">Choose extracted image folder</label><input id="artFiles" type="file" webkitdirectory multiple accept="image/png" onchange="importArt(this.files)"><p id="artStatus">'+esc(artStatus)+'</p><p id="artCoverage" class="muted"></p><p class="muted">Import a GDTool -items PNG export once; new loot looks up cached base titles or texture keys. Unresolved items retain category placeholders.</p><button onclick="clearArt()">Clear local artwork</button>')}if(tab==='Settings'){h+=card('<h2>Game resource diagnostics</h2><p class="muted">Read-only checks for original artwork archives and both weapon sets. Generate a native report first.</p><button id="textureCheck" onclick="resourceCheck(\'texture\')">Check game archives</button> <button id="weaponCheck" onclick="resourceCheck(\'weapon\')">Inspect both weapon sets</button><p id="textureResult" style="white-space:pre-wrap"></p><p id="weaponResult"></p>')}if(tab==='Settings'){h+=card('<h2>Extract original game artwork</h2><p class="muted">Repairs black or invalid cached PNGs using corrected DDS decoding. Uses ArchiveTool and Pillow, with optional texconv fallback. Requires 5 GB free disk space. Game files are not modified.</p><button id="extractArtBtn" onclick="extractArtwork()">Repair / extract game artwork</button><p id="extractArtResult" role="status" style="white-space:pre-wrap">'+Object.keys(gameArtwork).length+' indexed texture paths.</p>')}el('view').innerHTML=mobileBanner()+pageHint()+h;document.body.classList.toggle('phone-readonly',mobileMode());if(tab==='Inventory & stash')items();else hydrateArt();if(tab==='Settings')artworkCoverage();if(tab==='Guide'&&!healthData&&!healthBusy)refreshHealth();if(tab==='Catalogue'&&libraryMode){refreshDiscovery();paintBulk();paintRecipes()}if(tab==='Boss Encounter'){switchBossView(activeBossView);autoLoadEncounterModels()}if(tab==='Skills & devotions'){switchBossView(activeBossView);paintSkills();if(!skillBusy)refreshSkillDB().catch(e=>{skillMessage=e.message;paintSkills()})}}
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
async function poll(force=false){try{let n=await(await fetch('/api/state')).json();let changed=!S||n.updated!==S.updated||n.status!==S.status||n.error!==S.error;if(S&&n.updated!==S.updated){loadItemIndex();chosen=-1;const dlg=el('lootDialog');if(dlg?.open)dlg.close();}trackLoot(n);captureProgress(n);S=n;if(n.updated&&n.config?.save&&!n.mobileReadOnly&&!nativeBusy&&!bulkRunning&&!skillBusy&&!recipeBusy&&!petCombatBusy&&!petRootBusy&&!uiUpdateBusy&&attemptedStamp!==equipmentStamp()&&/sync|ready|loaded/i.test(String(n.status||''))&&!/reading|error|failed|requested/i.test(String(n.status||'')))nativeSheet(false);if(force||first){first=false;if(!S.config.save)tab='Settings';render()}else if(changed&&!(tab==='Equipment'&&(el('sheetBtn')?.disabled||el('sheetActions')?.childElementCount))&&tab!=='Settings'&&!(tab==='Inventory & stash'&&document.activeElement?.id==='search')&&!(tab==='Catalogue'&&['catalogueSearch','librarySearch','auxSearch','recipeSearch'].includes(document.activeElement?.id))&&!(tab==='Skills & devotions'&&['skillDbSearch','journalSkillSearch'].includes(document.activeElement?.id)))render();else{el('status').textContent=S.status;el('err').textContent=S.error||''}}catch(e){el('status').textContent='Local server disconnected'}}restoreBuildProfile();loadSkillArt();loadArt();loadGameArtwork();loadItemIndex();loadDiscovery();loadBulkStatus();poll();setInterval(poll,4000);
