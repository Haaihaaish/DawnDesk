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


