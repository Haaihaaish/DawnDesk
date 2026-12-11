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
function cycleActiveAt(v,at){
 const elapsed=at-v.offset,eps=1e-9;
 if(elapsed< -eps)return false;
 if(v.down===0)return true;
 const period=v.active+v.down,phase=Math.max(0,elapsed)%period;
 return phase< v.active-eps||period-phase<=eps;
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
 const typedList=x.typedBuffs===undefined?(x.typedBuff===undefined?[]:[x.typedBuff]):x.typedBuffs;
 if((x.typedBuff!==undefined&&x.typedBuffs!==undefined)||!Array.isArray(typedList)||typedList.length>8||typedList.some(v=>!validCycle(v)||!v.sums||typeof v.sums!=='object'||Array.isArray(v.sums)||Object.entries(v.sums).some(([k,p])=>!['All','Physical','Pierce','Fire','Cold','Lightning','Poison','Life','Aether','Chaos'].includes(k)||!Number.isFinite(p)||p<0||p>10000))){blocked.push({id:x.id,reason:'Invalid typed buff assumptions'});continue}
 if(x.typedBuffs!==undefined&&(typedList.some(v=>typeof v.id!=='string'||!v.id.trim())||new Set(typedList.map(v=>v.id)).size!==typedList.length)){blocked.push({id:x.id,reason:'Duplicate or missing typed buff identity'});continue}
 const rr=x.rrEffects;
 if(rr!==undefined&&(rrActiveEffects(rr,0)===null||x.components.some(c=>!rrStackCandidate(defence.resists[c.type],c.type,rr)||defence.reduction[c.type]!==0))){blocked.push({id:x.id,reason:'Invalid or overlapping resistance reduction assumptions'});continue}
 const activeAt=(v,at)=>cycleActiveAt(v,at);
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
 const activeTyped=typedList.filter(v=>activeAt(v,at));
 const typedPercent=c=>activeTyped.reduce((sum,v)=>sum+(v.sums.All||0)+(v.sums[c.type]||0),0);
 const typedValues=x.components.map(typedPercent),typedActive=typedValues.some(p=>p>0);
 const activeRR=rr===undefined?[]:rrActiveEffects(rr,at);
 if(activeRR===null)return null;
 const rrRows=activeRR.length?x.components.map(c=>rrStackCandidate(defence.resists[c.type],c.type,activeRR)):[];
 if(rrRows.some(r=>!r||r.base-r.final<0||r.base-r.final>200))return null;
 const hitDefence=rrRows.length?{...defence,reduction:{...defence.reduction,...Object.fromEntries(rrRows.map(r=>[r.type,r.base-r.final]))}}:defence;
 const baseKey=typedActive?JSON.stringify([multiplier,typedValues]):multiplier;
 const cacheKey=rrRows.length?JSON.stringify([baseKey,rrRows.map(r=>r.final)]):baseKey;
 if(!adjustedByMultiplier.has(cacheKey))adjustedByMultiplier.set(cacheKey,combatDefenceScenario(x.components.map(c=>{const factor=multiplier*(1+typedPercent(c)/100);return {...c,min:c.min*factor,max:c.max*factor}}),hitDefence));
 const adjusted=adjustedByMultiplier.get(cacheKey);
 if(!adjusted)return null;
 const damage=(adjusted.min+adjusted.max)/2*x.count;
 if(!Number.isFinite(damage))return null;
 events.push({at,index:rows.length-1,hits:x.count,damage,buffed:activeBuffs.length>0||typedActive});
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
 sources.push({id,count:actor.count,schedule:byId.get(a.id),components:a.components,availability:actor.availability,buffs:actor.buffs,typedBuff:actor.typedBuff,typedBuffs:actor.typedBuffs,rrEffects:actor.rrEffects});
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
function rawPopulationScenario(candidates,counts){
 if(!candidates||!Array.isArray(candidates.actors)||!candidates.actors.length||!counts||typeof counts!=='object'||Array.isArray(counts))return null;
 const known=new Set(candidates.actors.map(g=>g.id));
 if(Object.keys(counts).some(id=>!known.has(id)))return null;
 const actors=candidates.actors.map(g=>{
 const count=Object.hasOwn(counts,g.id)?counts[g.id]:g.count;
 return Number.isSafeInteger(count)&&count>=1&&count<=1000?{...g,count}:null;
 });
 return actors.every(Boolean)?{...candidates,actors,verified:false}:null;
}
function rawPetPopulationComparison(candidates,counts,lock,horizon,health,resistance,effects){
 const adjustedPlan=rawPopulationScenario(candidates,counts);
 if(!adjustedPlan)return null;
 const baseline=rawPetRotationScenario(candidates,lock,horizon,health,resistance,effects);
 const adjusted=rawPetRotationScenario(adjustedPlan,lock,horizon,health,resistance,effects);
 if(!baseline||!adjusted)return null;
 return {baseline,adjusted,delta:adjusted.total-baseline.total,verified:false};
}
function rawCombinedPlan(candidates,changes){
 if(!changes||typeof changes!=='object'||!Number.isFinite(changes.damagePercent)||changes.damagePercent<0||changes.damagePercent>10000||!Number.isFinite(changes.cooldownPercent)||changes.cooldownPercent<0||changes.cooldownPercent>=100)return null;
 const plan=rawPopulationScenario(candidates,changes.counts);
 if(!plan)return null;
 const damage=1+changes.damagePercent/100,cooldown=1-changes.cooldownPercent/100;
 const actors=plan.actors.map(g=>({...g,actions:g.actions.map(a=>({...a,cooldown:a.cooldown*cooldown,components:a.components.map(c=>({...c,min:c.min*damage,max:c.max*damage}))}))}));
 return {...plan,actors,verified:false};
}
function rawCombinedComparison(candidates,changes,lock,horizon,health,resistance,effects){
 const plan=rawCombinedPlan(candidates,changes);
 if(!plan||!Number.isFinite(changes.actionSpeedPercent)||changes.actionSpeedPercent<0||changes.actionSpeedPercent>1000)return null;
 const adjustedLock=lock/(1+changes.actionSpeedPercent/100);
 const baseline=rawPetRotationScenario(candidates,lock,horizon,health,resistance,effects);
 const adjusted=rawPetRotationScenario(plan,adjustedLock,horizon,health,resistance,effects);
 if(!baseline||!adjusted)return null;
 return {baseline,adjusted,delta:adjusted.total-baseline.total,verified:false};
}
function scopedDamageCandidates(ledger){
 const types={'all damage':'All','physical damage':'Physical','pierce damage':'Pierce','piercing damage':'Pierce','fire damage':'Fire','cold damage':'Cold','lightning damage':'Lightning','acid damage':'Poison','vitality damage':'Life','aether damage':'Aether','chaos damage':'Chaos'};
 const groups=Object.create(null),excluded=[];
 for(const row of ledger?.rows||[]){
 const key=String(row.name||'').trim().toLowerCase();
 if(!key)continue;
 if(Object.hasOwn(groups,key)){groups[key]={sums:{},accepted:[],ambiguous:true};continue}
 const sums={},seen=new Set(),accepted=[];let ambiguous=false;
 for(const g of row.direct||[]){
 const e=combatModifierLine(g.line);
 if(!e||e.kind!=='damage')continue;
 const type=types[String(e.label).toLowerCase()];
 if(String(g.target||'').trim().toLowerCase()!==key||e.unit!=='%'||!type||e.value<0||e.value>10000){excluded.push({name:row.name,line:g.line,reason:'Child scope, unsupported damage category or non-percentage modifier'});continue}
 if(!g.slot||!g.item){ambiguous=true;excluded.push({name:row.name,line:g.line,reason:'Source identity missing'});continue}
 const id=JSON.stringify([g.slot,g.item,type]);
 if(seen.has(id)){ambiguous=true;excluded.push({name:row.name,line:g.line,reason:'Duplicate or ambiguous source'});continue}
 seen.add(id);accepted.push({id,type,value:e.value,item:g.item});
 }
 if(ambiguous){groups[key]={sums:{},accepted:[],ambiguous:true};continue}
 for(const a of accepted)sums[a.type]=(sums[a.type]||0)+a.value;
 groups[key]={sums,accepted,ambiguous:false};
 }
 return {groups,excluded,verified:false};
}
function rawScopedDamagePlan(candidates,scoped,globalGear){
 if(!Array.isArray(candidates?.actors)||!scoped?.groups)return null;
 let applied=0;const actors=[];
 for(const g of candidates.actors){
 const local=scoped.groups[g.id];
 if(local?.ambiguous)return null;
 const sums={...(globalGear?.sums||{})};
 for(const [type,value] of Object.entries(local?.sums||{}))sums[type]=(sums[type]||0)+value;
 const used=new Set();const actions=[];
 for(const a of g.actions){
 const components=[];
 for(const c of a.components){
 const scaled=petGearScenario(c,{sums},'Pet');
 if(!scaled)return null;
 for(const e of local?.accepted||[])if(e.type==='All'||e.type===c.type)used.add(e.id);
 components.push({...c,min:scaled.min,max:scaled.max});
 }
 actions.push({...a,components});
 }
 applied+=used.size;
 actors.push({...g,actions});
 }
 return applied?{...candidates,actors,applied,verified:false}:null;
}
function rawScopedDamageComparison(candidates,scoped,globalGear,lock,horizon,health,resistance,effects){
 const plan=rawScopedDamagePlan(candidates,scoped,globalGear);
 if(!plan)return null;
 const baseline=rawPetRotationScenario(candidates,lock,horizon,health,resistance,effects);
 const adjusted=rawPetRotationScenario(plan,lock,horizon,health,resistance,effects);
 return baseline&&adjusted?{baseline,adjusted,delta:adjusted.total-baseline.total,applied:plan.applied,verified:false}:null;
}
function sharedSkillDamageCandidates(skills){
 const types={'all damage':'All','physical damage':'Physical','pierce damage':'Pierce','piercing damage':'Pierce','fire damage':'Fire','cold damage':'Cold','lightning damage':'Lightning','acid damage':'Poison','vitality damage':'Life','aether damage':'Aether','chaos damage':'Chaos'};
 const byOwner=new Map(),ambiguous=new Set(),excluded=[];
 const owners=new Map();
 for(const s of skills||[]){
 if(!Number.isSafeInteger(s?.rank)||s.rank<=0)continue;
 const key=String(s.name||'').trim().toLowerCase();
 if(!key)continue;
 owners.set(key,(owners.get(key)||0)+1);
 }
 for(const e of sharedPetSkillEvidence(skills)){
 const key=String(e.owner||'').trim().toLowerCase(),label=String(e.label||'').toLowerCase(),type=Object.hasOwn(types,label)?types[label]:null;
 if(e.kind!=='damage'||!type||e.unit!=='%'||e.value<=0||e.value>10000){excluded.push(e);continue}
 if(!key||owners.get(key)!==1){ambiguous.add(key);continue}
 if(!byOwner.has(key))byOwner.set(key,{id:key,name:e.owner,rank:e.rank,sums:{},lines:[]});
 const row=byOwner.get(key);
 if(Object.hasOwn(row.sums,type)){ambiguous.add(key);continue}
 row.sums[type]=e.value;row.lines.push(e.raw);
 }
 return {rows:[...byOwner.values()].filter(x=>!ambiguous.has(x.id)),ambiguous:[...ambiguous],excluded:excluded.length,verified:false};
}
function rrStackCandidate(base,type,effects){
 const types=['Physical','Pierce','Fire','Cold','Lightning','Poison','Life','Aether','Chaos'];
 if(!types.includes(type)||!Number.isFinite(base)||base< -100||base>100||!Array.isArray(effects)||effects.length>30)return null;
 const ids=new Set();let additive=0,flat=0,relative=0;
 for(const e of effects){
 if(!e||typeof e.id!=='string'||!e.id.trim()||ids.has(e.id)||!['additive','flat','relative'].includes(e.kind)||!['All','Elemental',...types].includes(e.type)||!Number.isFinite(e.value)||e.value<0||e.value>(e.kind==='relative'?100:200))return null;
 ids.add(e.id);
 if(e.type!==type&&e.type!=='All'&&!(e.type==='Elemental'&&['Fire','Cold','Lightning'].includes(type)))continue;
 if(e.kind==='additive')additive+=e.value;
 else if(e.kind==='flat')flat=Math.max(flat,e.value);
 else relative=Math.max(relative,e.value);
 }
 // Experimental community-tested B -> C -> A ordering; no automatic skill assignment.
 const remaining=base-additive,final=remaining*(remaining<0?1+relative/100:1-relative/100)-flat;
 return {base,type,additive,flat,relative,final,multiplier:1-final/100,verified:false};
}
function rrActiveEffects(effects,at){
 if(!Array.isArray(effects)||effects.length>30||!Number.isFinite(at)||at<0)return null;
 const active=[],ids=new Set();
 for(const e of effects){
 if(!e||typeof e.id!=='string'||!e.id.trim()||ids.has(e.id))return null;
 ids.add(e.id);
 const v=e.cycle;
 if(v!==undefined&&(!v||!Number.isFinite(v.active)||v.active<=0||v.active>3600||!Number.isFinite(v.down)||v.down<0||v.down>3600||!Number.isFinite(v.offset)||v.offset<0||v.offset>3600))return null;
 if(!v||cycleActiveAt(v,at))active.push(e);
 }
 return active;
}
function rawRRStackComparison(candidates,effects,lock,horizon,health,resistance){
 if(!Array.isArray(candidates?.actors)||!candidates.actors.length||!Number.isFinite(lock)||lock<.01||lock>3600)return null;
 const actors=candidates.actors.map(g=>({id:g.id,count:g.count,actions:g.actions.map(a=>({...a,lock,first:0}))}));
 const types=[...new Set(actors.flatMap(g=>g.actions.flatMap(a=>a.components.map(c=>c.type))))];
 const defence=rawScenarioDefence(types,resistance,0);if(!defence)return null;
 const rows=types.map(type=>rrStackCandidate(defence.resists[type],type,effects));
 if(rows.some(r=>!r)||rrActiveEffects(effects,0)===null)return null;
 const baseline=combatMultiActorScenario(actors,defence,horizon,health);
 const adjusted=combatMultiActorScenario(actors.map(a=>({...a,rrEffects:effects})),defence,horizon,health);
 if(baseline?.status!=='complete hypothetical scenario'||adjusted?.status!=='complete hypothetical scenario')return null;
 return {baseline,adjusted,rows,timed:effects.some(e=>e.cycle),delta:adjusted.total-baseline.total,verified:false};
}
function rawMultiSharedComparison(candidates,shared,selections,rrEffects,lock,horizon,health,resistance){
 if(!Array.isArray(selections)||!selections.length||selections.length>8||!Array.isArray(rrEffects)||!Array.isArray(candidates?.actors)||!candidates.actors.length||!Number.isFinite(lock)||lock<.01||lock>3600)return null;
 const seen=new Set(),buffs=[],valid=(n,min,max)=>Number.isFinite(n)&&n>=min&&n<=max;
 for(const e of selections){
 if(!e||typeof e.owner!=='string'||seen.has(e.owner)||shared?.ambiguous?.includes(e.owner))return null;
 seen.add(e.owner);
 const rows=(shared?.rows||[]).filter(r=>r.id===e.owner),v=e.cycle;
 if(rows.length!==1||!v||!valid(v.active,.01,3600)||!valid(v.down,0,3600)||!valid(v.offset,0,3600))return null;
 const sums=rows[0].sums;
 if(!candidates.actors.some(g=>g.actions.some(a=>a.components.some(c=>{const p=petGearScenario(c,{sums},'Pet');return p&&p.percent>0}))))return null;
 buffs.push({id:e.owner,name:rows[0].name,...v,sums:{...sums}});
 }
 const actors=candidates.actors.map(g=>({id:g.id,count:g.count,actions:g.actions.map(a=>({...a,lock,first:0}))}));
 const types=[...new Set(actors.flatMap(g=>g.actions.flatMap(a=>a.components.map(c=>c.type))))];
 const defence=rawScenarioDefence(types,resistance,0);if(!defence)return null;
 const baseline=combatMultiActorScenario(actors,defence,horizon,health);
 const skillOnly=combatMultiActorScenario(actors.map(a=>({...a,typedBuffs:buffs})),defence,horizon,health);
 const adjusted=rrEffects.length?combatMultiActorScenario(actors.map(a=>({...a,typedBuffs:buffs,rrEffects})),defence,horizon,health):skillOnly;
 if([baseline,skillOnly,adjusted].some(x=>x?.status!=='complete hypothetical scenario'))return null;
 return {baseline,skillOnly,adjusted,buffs,delta:adjusted.total-baseline.total,verified:false};
}
function rawJointEffectsComparison(candidates,shared,owner,cycle,rrEffects,lock,horizon,health,resistance){
 const single=rawTimedSharedSkillComparison(candidates,shared,owner,cycle,lock,horizon,health,resistance);
 const rr=rawRRStackComparison(candidates,rrEffects,lock,horizon,health,resistance);
 if(!single||!rr||!rrEffects.length)return null;
 const sums=shared.rows.find(r=>r.id===owner).sums;
 const actors=candidates.actors.map(g=>({id:g.id,count:g.count,actions:g.actions.map(a=>({...a,lock,first:0})),typedBuff:{...cycle,sums:{...sums}},rrEffects}));
 const types=[...new Set(actors.flatMap(g=>g.actions.flatMap(a=>a.components.map(c=>c.type))))];
 const defence=rawScenarioDefence(types,resistance,0);if(!defence)return null;
 const adjusted=combatMultiActorScenario(actors,defence,horizon,health);
 if(adjusted?.status!=='complete hypothetical scenario')return null;
 return {baseline:single.baseline,skillOnly:single.adjusted,rrOnly:rr.adjusted,adjusted,delta:adjusted.total-single.baseline.total,verified:false};
}
function rawTimedSharedSkillComparison(candidates,shared,owner,cycle,lock,horizon,health,resistance){
 const rows=(shared?.rows||[]).filter(x=>x.id===owner);
 if(rows.length!==1||shared.ambiguous?.includes(owner)||!Array.isArray(candidates?.actors)||!candidates.actors.length||!Number.isFinite(lock)||lock<.01||lock>3600)return null;
 const valid=(n,min,max)=>Number.isFinite(n)&&n>=min&&n<=max;
 if(!cycle||!valid(cycle.active,.01,3600)||!valid(cycle.down,0,3600)||!valid(cycle.offset,0,3600))return null;
 const sums=rows[0].sums,actors=[],types=new Set();let applicable=false;
 for(const g of candidates.actors){
 const actions=[];
 for(const a of g.actions){
 const components=[];
 for(const c of a.components){
 const adjusted=petGearScenario(c,{sums},'Pet');if(!adjusted)return null;
 types.add(c.type);if(adjusted.percent>0)applicable=true;
 components.push({...c});
 }
 actions.push({...a,lock,first:0,components});
 }
 actors.push({id:g.id,count:g.count,actions});
 }
 if(!applicable)return null;
 const defence=rawScenarioDefence([...types],resistance,0);if(!defence)return null;
 const baseline=combatMultiActorScenario(actors,defence,horizon,health);
 const adjusted=combatMultiActorScenario(actors.map(g=>({...g,typedBuff:{...cycle,sums:{...sums}}})),defence,horizon,health);
 if(baseline?.status!=='complete hypothetical scenario'||adjusted?.status!=='complete hypothetical scenario')return null;
 return {baseline,adjusted,delta:adjusted.total-baseline.total,owner:rows[0].name,cycle:{...cycle},verified:false};
}
function rawSharedSkillComparison(candidates,shared,owner,lock,horizon,health,resistance,effects){
 const rows=(shared?.rows||[]).filter(x=>x.id===owner);
 if(rows.length!==1||shared.ambiguous?.includes(owner)||!Array.isArray(candidates?.actors))return null;
 const sums=rows[0].sums;
 if(!candidates.actors.some(g=>g.actions.some(a=>a.components.some(c=>(sums.All||0)>0||(sums[c.type]||0)>0))))return null;
 const x=rawPetGearComparison(candidates,{sums,excluded:shared.excluded},lock,horizon,health,resistance,effects);
 return x?{...x,owner:rows[0].name,scope:'one reported all-pet skill, assumed continuously active',verified:false}:null;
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
let rawScopedSnapshot=null;
let rawSharedSnapshot=null;
function rawPetRotationPanel(plan,gear,extra,ledger,skills){
 rawSharedSnapshot=sharedSkillDamageCandidates(skills);
 rawScopedSnapshot=scopedDamageCandidates(ledger);
 rawPetCandidatePlan=rawPetRotationCandidates(rawPlanForCategories(plan,[]));rc3RawGearSnapshot=gear||null;
 const conversionEvidence=(extra||[]).filter(x=>x.kind==='conversion');
 const x=rawPetCandidatePlan;
 return '<details class="boss-settings"><summary>Auto-filled raw summon scenario · '+x.actors.length+' groups</summary><p>Experimental raw-record subset, not your effective army. Encounter category exclusions apply when calculating; excluded gear and effects are not used. Includes only resolved single-variant groups with complete direct ranges and positive cooldown candidates. Assumes the reported limit is present, all copies are synchronized, priority follows record order, and attacks land at action start. Missing attacks, player, grants and actual buffs/procs are not included. Optional assumed generic effects are separate from real skill effects. An optional comparison applies isolated reported additive pet percentages only; no effective scaling is verified.</p>'+x.actors.map(g=>'<p>'+esc(g.name)+' · assumed '+g.count+' copies · '+g.actions.length+' raw attacks</p>').join('')+x.excluded.map(g=>'<p class="muted">'+esc(g.name)+' excluded: '+esc(g.reason)+'</p>').join('')+'<details class="boss-settings"><summary>Compare assumed active summon populations</summary><p>Change copies for already resolved attack groups only. This is a hypothetical comparison, not a verified summon limit; excluded groups remain excluded.</p><label><input type="checkbox" id="rawPopulationEnabled"> Compare alternative populations</label>'+x.actors.map((g,i)=>'<label>'+esc(g.name)+'<input id="rawPopulation'+i+'" type="number" min="1" max="1000" step="1" value="'+g.count+'"></label>').join('')+'</details><details class="boss-settings"><summary>Combined modifier experiment</summary><p>Assumed uniform changes to resolved groups only. Action speed changes action lock, not cooldown. Damage, recharge and population changes are not inferred from gear.</p><label><input type="checkbox" id="rawCombinedEnabled"> Compare combined changes</label><div class="boss-inputs"><label>Additional damage (%)<input id="rawCombinedDamage" type="number" min="0" value="0"></label><label>Cooldown reduction (%)<input id="rawCombinedCooldown" type="number" min="0" max="99" value="0"></label><label>Action speed increase (%)<input id="rawCombinedSpeed" type="number" min="0" value="0"></label></div></details><div class="boss-inputs"><label>Assumed shared action lock (s)<input id="rawPetLock" type="number" min=".01" step=".01" value="1"></label><label>Window (s)<input id="rawPetWindow" type="number" value="30"></label><label>Hypothetical target HP<input id="rawPetHP" type="number" value="10000"></label><label>Uniform resistance (%)<input id="rawPetRes" type="number" value="0"></label></div><details class="boss-settings"><summary>Optional damage-type defences</summary><p>Explicit hypothetical resistances and armour, not actual boss stats. Blank entries are unknown, never zero. Fill every damage type used by the scenario, including conversion destination.</p><label><input id="rawTypedDefence" type="checkbox"> Use typed defences instead of uniform resistance</label><div class="boss-inputs">'+['Physical','Pierce','Fire','Cold','Lightning','Poison','Life','Aether','Chaos'].map(t=>'<label>'+t+' resistance (%)<input id="rawDef'+t+'" type="number" min="-100" max="100" placeholder="Unknown"></label>').join('')+'<label>Armour<input id="rawDefArmour" type="number" min="0" placeholder="Unknown"></label><label>Armour absorption (%)<input id="rawDefAbsorption" type="number" min="0" max="100" placeholder="Unknown"></label></div></details><details class="boss-settings"><summary>Resistance reduction stacking experiment</summary><p>Enter distinct assumed effects and their hypothetical activation windows. Choose a canonical source where listed. Other names are self-declared; unknown aliases cannot be automatically reconciled. Duplicate identities are rejected. Source selection does not verify actual effect scope or magnitude. Categories and optional activation windows are selected manually; no proc chance or delivery is inferred. Community-tested order: additive, relative, then flat. Separate from other experiments.</p><label><input type="checkbox" id="rawRRStackEnabled"> Compare resistance reduction stack</label>'+Array.from({length:5},(_,i)=>'<div class="boss-inputs"><label>Source identity<select id="rawRRSource'+i+'"><option value="">Choose source</option><option value="curse-of-frailty">Curse of Frailty (CoF)</option><option value="vulnerability">Vulnerability</option><option value="custom">Other / self-declared source</option></select></label><label>Other source name<input id="rawRRCustom'+i+'" maxlength="100" placeholder="Required for Other"></label><label>Effect '+(i+1)+' category<select id="rawRRKind'+i+'"><option value="additive">-X% resistance</option><option value="flat">Flat reduced resistance</option><option value="relative">% reduced resistance</option></select></label><label>Damage scope<select id="rawRRType'+i+'">'+['All','Elemental','Physical','Pierce','Fire','Cold','Lightning','Poison','Life','Aether','Chaos'].map(t=>'<option>'+t+'</option>').join('')+'</select></label><label>Magnitude (0 = off)<input id="rawRRValue'+i+'" type="number" min="0" max="200" value="0"></label><label>Active seconds<input id="rawRRActive'+i+'" type="number" min=".01" max="3600" value="5"></label><label>Inactive seconds<input id="rawRRDown'+i+'" type="number" min="0" max="3600" value="0"></label><label>Starts at (s)<input id="rawRROffset'+i+'" type="number" min="0" max="3600" value="0"></label></div>').join('')+'</details><details class="boss-settings"><summary>Optional assumed combat effects</summary><p>Generic periodic pre-mitigation damage multiplier and constant resistance reduction in percentage points. No game buff, proc, stacking or uptime is inferred. Off by default.</p><label><input id="rawEffectEnabled" type="checkbox"> Include assumed effects</label><div class="boss-inputs"><label>Resistance reduction (pp)<input id="rawEffectRR" type="number" min="0" max="200" value="0"></label><label>Damage multiplier<input id="rawEffectMult" type="number" min="0" max="10" step=".1" value="1"></label><label>Active seconds<input id="rawEffectActive" type="number" min=".01" value="5"></label><label>Inactive seconds<input id="rawEffectDown" type="number" min="0" value="5"></label><label>Starts at (s)<input id="rawEffectOffset" type="number" min="0" value="0"></label></div></details><details class="boss-settings"><summary>Direct damage conversion experiment</summary><p>One manually selected conversion, applied once to raw direct-hit ranges. Does not resolve game conversion order, skill scope, damage over time, or competing sources. Uniform resistance with zero armour means conversion alone does not change total damage; the optional typed defence assumptions permit sensitivity comparisons.</p><p>Reported pet conversion evidence (not automatically applied):</p>'+ (conversionEvidence.length?conversionEvidence.map(x=>'<p>'+esc(x.item||'Equipment')+' · '+esc(x.line)+'</p>').join(''):'<p>None in supported report lines.</p>')+'<label><input type="checkbox" id="rawConvertEnabled"> Preview one assumed conversion</label><div class="boss-inputs"><label>From<select id="rawConvertFrom">'+['Physical','Pierce','Fire','Cold','Lightning','Poison','Life','Aether','Chaos'].map(t=>'<option>'+t+'</option>').join('')+'</select></label><label>To<select id="rawConvertTo">'+['Fire','Physical','Pierce','Cold','Lightning','Poison','Life','Aether','Chaos'].map(t=>'<option>'+t+'</option>').join('')+'</select></label><label>Converted (%)<input id="rawConvertPct" type="number" min="0" max="100" value="50"></label></div></details><details class="boss-settings"><summary>Reported shared pet skill effects</summary><p>Choose one reported all-pet skill and optionally add up to three distinct skills. Matching percentages are assumed additive, not multiplicative. Activation, aura range, stacking and actual uptime remain unverified. This scenario is separate from gear and other modifier experiments.</p><label><input type="checkbox" id="rawSharedEnabled"> Preview shared skills</label><label>Reported skill<select id="rawSharedOwner"><option value="">Select a skill</option>'+rawSharedSnapshot.rows.map(r=>'<option value="'+esc(r.id)+'">'+esc(r.name)+' · rank '+r.rank+'</option>').join('')+'</select></label><div class="boss-inputs"><label>Active seconds<input id="rawSharedActive" type="number" min=".01" max="3600" value="5"></label><label>Inactive seconds (0 = continuous)<input id="rawSharedDown" type="number" min="0" max="3600" value="0"></label><label>Starts at (s)<input id="rawSharedOffset" type="number" min="0" max="3600" value="0"></label></div>'+Array.from({length:3},(_,i)=>'<div class="boss-inputs"><label>Additional skill '+(i+1)+'<select id="rawSharedExtraOwner'+i+'"><option value="">None</option>'+rawSharedSnapshot.rows.map(r=>'<option value="'+esc(r.id)+'">'+esc(r.name)+' · rank '+r.rank+'</option>').join('')+'</select></label><label>Active seconds<input id="rawSharedExtraActive'+i+'" type="number" min=".01" max="3600" value="5"></label><label>Inactive seconds<input id="rawSharedExtraDown'+i+'" type="number" min="0" max="3600" value="0"></label><label>Starts at (s)<input id="rawSharedExtraOffset'+i+'" type="number" min="0" max="3600" value="0"></label></div>').join('')+rawSharedSnapshot.rows.map(r=>'<p>'+esc(r.name+' · '+r.lines.join(' · '))+'</p>').join('')+(!rawSharedSnapshot.rows.length?'<p>No supported unambiguous percentage damage rows in the current report.</p>':'')+'</details><label><input type="checkbox" id="rawScopedEnabled"> Preview reported summon-specific damage percentages</label><p class="muted">Only direct equipment modifiers naming the summon are candidates. Assumes these percentages apply to all its included attacks; child-skill, flat damage, conversion and ambiguous sources excluded. No effective scaling confirmed.</p><label><input type="checkbox" id="rawPetGearToggle"> Compare isolated reported pet damage percentages</label><p class="muted">Only explicitly reported, non-partial, nonnegative pet-scope percentages are used. Missing effects are not established as zero. This comparison assumes additive application and pet scaling; it is not an equipment upgrade verdict.</p><button onclick="runRawPetRotation()" '+(x.actors.length?'':'disabled')+'>Calculate raw subset</button><div id="rawPetResult" role="status"></div></details>';
}
function canonicalRRIdentity(choice,custom){
 const known=['curse-of-frailty','vulnerability'];
 if(known.includes(choice))return choice;
 if(choice!=='custom')return '';
 const raw=String(custom||'').trim().toLowerCase(),normalized=raw.replace(/[^a-z0-9]/g,'');
 if(!normalized)return '';
 if(['curseoffrailty','cof'].includes(normalized))return 'curse-of-frailty';
 if(normalized==='vulnerability')return 'vulnerability';
 return 'custom:'+normalized;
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
 const population=el('rawPopulationEnabled')?.checked?rawPetPopulationComparison(selectedPlan,Object.fromEntries(selectedPlan.actors.map((g,i)=>[g.id,read('rawPopulation'+i)])),read('rawPetLock'),read('rawPetWindow'),read('rawPetHP'),resistance,effects):null;
 const populationMarkup=el('rawPopulationEnabled')?.checked?(population?'<div class="boss-notice"><strong>Assumed population comparison</strong><p>Baseline '+population.baseline.total.toFixed(2)+' · Alternative '+population.adjusted.total.toFixed(2)+' · Difference '+population.delta.toFixed(2)+'</p><p>Damage capped by target health. Not a verified summon capacity or upgrade verdict.</p></div>':'<p>Invalid alternative population.</p>'):'';
 const combined=el('rawCombinedEnabled')?.checked?rawCombinedComparison(selectedPlan,{counts:el('rawPopulationEnabled')?.checked?Object.fromEntries(selectedPlan.actors.map((g,i)=>[g.id,read('rawPopulation'+i)])):{},damagePercent:read('rawCombinedDamage'),cooldownPercent:read('rawCombinedCooldown'),actionSpeedPercent:read('rawCombinedSpeed')},read('rawPetLock'),read('rawPetWindow'),read('rawPetHP'),resistance,effects):null;
 const combinedMarkup=el('rawCombinedEnabled')?.checked?(combined?'<div class="boss-notice"><strong>Combined hypothetical modifiers</strong><p>Baseline '+combined.baseline.total.toFixed(2)+' · Adjusted '+combined.adjusted.total.toFixed(2)+' · Difference '+combined.delta.toFixed(2)+'</p><p>Not effective DPS or a verified equipment comparison.</p></div>':'<p>Invalid combined assumptions.</p>'):'';
 const conversion=el('rawConvertEnabled')?.checked&&!autoEncounterDisabled.includes('gear')?rawConversionScenario(selectedPlan,{from:el('rawConvertFrom')?.value,to:el('rawConvertTo')?.value,percent:read('rawConvertPct')},read('rawPetLock'),read('rawPetWindow'),read('rawPetHP'),resistance,effects):null;
 const conversionMarkup=el('rawConvertEnabled')?.checked?(conversion?'<p>Separate conversion experiment: '+esc(conversion.conversion.from)+' → '+esc(conversion.conversion.to)+' · '+conversion.conversion.percent+'% · '+conversion.total.toFixed(2)+' applied damage. Not combined with the gear comparison.</p>':'<p>Invalid conversion assumption or equipment category excluded.</p>'):'';
 const scoped=el('rawScopedEnabled')?.checked&&!autoEncounterDisabled.includes('gear')?rawScopedDamageComparison(selectedPlan,rawScopedSnapshot,null,read('rawPetLock'),read('rawPetWindow'),read('rawPetHP'),resistance,effects):null;
 const scopedMarkup=el('rawScopedEnabled')?.checked?(scoped?'<div class="boss-notice"><strong>Conditional summon-specific scaling</strong><p>Raw baseline '+scoped.baseline.total.toFixed(2)+' · Adjusted '+scoped.adjusted.total.toFixed(2)+' · Difference '+scoped.delta.toFixed(2)+'</p><p>'+scoped.applied+' candidate modifier rows. Not effective DPS.</p></div>':'<p>No unambiguous direct modifier for included summon groups, or equipment excluded.</p>'):'';
 const rrEnabled=el('rawRRStackEnabled')?.checked;
 const rrRows=Array.from({length:5},(_,i)=>({id:canonicalRRIdentity(el('rawRRSource'+i)?.value,el('rawRRCustom'+i)?.value),kind:el('rawRRKind'+i)?.value,type:el('rawRRType'+i)?.value,value:read('rawRRValue'+i),cycle:{active:read('rawRRActive'+i),down:read('rawRRDown'+i),offset:read('rawRROffset'+i)}})).filter(r=>r.value!==0);
 const rrStack=rrEnabled&&!autoEncounterDisabled.includes('effects')?rawRRStackComparison(selectedPlan,rrRows,read('rawPetLock'),read('rawPetWindow'),read('rawPetHP'),resistance):null;
 const rrMarkup=rrEnabled?(rrStack?'<div class="boss-notice"><strong>Assumed resistance reduction stack and uptime</strong><p>Baseline '+rrStack.baseline.total.toFixed(2)+' · Adjusted '+rrStack.adjusted.total.toFixed(2)+' · Difference '+rrStack.delta.toFixed(2)+'</p><p>All-active reference (not encounter average):</p>'+rrStack.rows.map(r=>'<p>'+esc(r.type)+' · '+r.base+'% → '+Number(r.final.toFixed(2))+'% · additive '+r.additive+' / flat max '+r.flat+' / relative max '+r.relative+'</p>').join('')+'<p>Independent hypothetical comparison. Not effective DPS.</p></div>':'<p>Invalid stack assumptions, missing or repeated source name, reduction outside supported bounds, or effects excluded.</p>'):'';
 const shared=el('rawSharedEnabled')?.checked&&!autoEncounterDisabled.includes('effects')?rawTimedSharedSkillComparison(selectedPlan,rawSharedSnapshot,el('rawSharedOwner')?.value,{active:read('rawSharedActive'),down:read('rawSharedDown'),offset:read('rawSharedOffset')},read('rawPetLock'),read('rawPetWindow'),read('rawPetHP'),resistance):null;
 const extraSelections=Array.from({length:3},(_,i)=>({owner:el('rawSharedExtraOwner'+i)?.value,cycle:{active:read('rawSharedExtraActive'+i),down:read('rawSharedExtraDown'+i),offset:read('rawSharedExtraOffset'+i)}})).filter(x=>x.owner);
 const multiRequested=el('rawSharedEnabled')?.checked&&extraSelections.length>0;
 const multi=multiRequested&&!autoEncounterDisabled.includes('effects')&&(!rrEnabled||rrStack)?rawMultiSharedComparison(selectedPlan,rawSharedSnapshot,[{owner:el('rawSharedOwner')?.value,cycle:{active:read('rawSharedActive'),down:read('rawSharedDown'),offset:read('rawSharedOffset')}},...extraSelections],rrEnabled?rrRows:[],read('rawPetLock'),read('rawPetWindow'),read('rawPetHP'),resistance):null;
 const multiMarkup=multiRequested?(multi?'<div class="boss-notice"><strong>Multiple shared skill experiment</strong><p>'+multi.buffs.map(b=>esc(b.name)).join(' · ')+'</p><p>Baseline '+multi.baseline.total.toFixed(2)+' · Skills only '+multi.skillOnly.total.toFixed(2)+' · With selected debuffs '+multi.adjusted.total.toFixed(2)+'</p><p>Assumes distinct additive bonuses within chosen windows. No automatic stacking or uptime verification.</p></div>':'<p>Multiple-skill scenario blocked: select distinct applicable skills and valid cycles, and resolve any enabled debuff inputs.</p>'):'';
 const joint=shared&&rrStack?rawJointEffectsComparison(selectedPlan,rawSharedSnapshot,el('rawSharedOwner')?.value,{active:read('rawSharedActive'),down:read('rawSharedDown'),offset:read('rawSharedOffset')},rrRows,read('rawPetLock'),read('rawPetWindow'),read('rawPetHP'),resistance):null;
 const jointMarkup=shared&&rrStack?(joint?'<div class="boss-notice"><strong>Combined shared skill and resistance reduction</strong><p>Baseline '+joint.baseline.total.toFixed(2)+' · Skill only '+joint.skillOnly.total.toFixed(2)+' · Debuffs only '+joint.rrOnly.total.toFixed(2)+' · Both '+joint.adjusted.total.toFixed(2)+'</p><p>Joint attack-time calculation, not a sum of isolated gains. Does not include other experimental toggles or verify effect identity, uptime or actual DPS.</p></div>':'<p>Combined assumptions unavailable.</p>'):'';
 const sharedMarkup=el('rawSharedEnabled')?.checked?(shared?'<div class="boss-notice"><strong>'+esc(shared.owner)+' · assumed activation cycle</strong><p>Baseline '+shared.baseline.total.toFixed(2)+' · Adjusted '+shared.adjusted.total.toFixed(2)+' · Difference '+shared.delta.toFixed(2)+'</p><p>Isolated skill scenario; only matching damage components during active windows are adjusted. Generic effects are not included. Not effective DPS.</p></div>':'<p>No applicable selected skill, or effects excluded.</p>'):'';
 const comparison=el('rawPetGearToggle')?.checked&&!autoEncounterDisabled.includes('gear')?rawPetGearComparison(selectedPlan,rc3RawGearSnapshot,read('rawPetLock'),read('rawPetWindow'),read('rawPetHP'),resistance,effects):null;
 n.innerHTML='<p>Defence mode: '+(el('rawTypedDefence')?.checked?'assumed damage-type resistance and armour':'assumed uniform resistance; zero armour')+'.</p>'+populationMarkup+combinedMarkup+conversionMarkup+scopedMarkup+sharedMarkup+rrMarkup+jointMarkup+multiMarkup+(el('rawPetGearToggle')?.checked?(comparison?'<div class="boss-notice"><strong>Isolated equipment percentage scenario</strong><p>Raw baseline '+comparison.baseline.total.toFixed(2)+' · Adjusted '+comparison.adjusted.total.toFixed(2)+' · Difference '+comparison.delta.toFixed(2)+'</p><p>Applied damage capped by assumed target health; excluded bonus rows: '+esc(comparison.excluded??'unknown')+'. Not effective DPS.</p></div>':'<p>Reported additive pet comparison unavailable or equipment category excluded.</p>'):'')+'<p>'+ (effects?'Assumed effects enabled: '+x.effects.rr+' pp reduction; '+x.rows.reduce((n,r)=>n+r.buffedHits,0)+' buffed hits.':'Assumed effects disabled.')+'</p><p>Raw subset applied damage: '+x.total.toFixed(2)+'</p>'+x.groups.map(g=>'<p>'+esc(g.id)+' · '+g.hits+' assumed hits · '+g.damage.toFixed(2)+' damage</p>').join('')+'<p>Not a whole-kit result, real DPS, or actual boss kill-time prediction.</p>';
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
 return {ranks,gear:petGearDamageEvidence(snapshot.bonusEntries),extra:snapshot.extraPetEvidence,equipmentTriggers:snapshot.equipmentTriggers,rows:snapshot.rows,skeleton:snapshot.skeleton,summonGear:snapshot.summonGear,kitSkills:snapshot.kitSkills,devotions:nativeDevotions(d),notes:snapshot.notes};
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
 const audit=cabalistRankAudit(reported),estimate=audit.length===1?audit[0].calibratedEstimate:null;
 const entry=candidate.entry??(Number.isSafeInteger(estimate)&&estimate>0?estimate:null);
 const previews=(model.rankPreviews||[]).filter(x=>x.entry===entry&&Array.isArray(x.variants)&&x.variants.length);
 const preview=previews.length===1?previews[0]:null;
 if(!Array.isArray(preview?.variants)||!preview.variants.length){result.push({name,status:'rank mapping unresolved',variants:[],attacks:[]});continue}
 const variants=[],attacks=[],ids=new Set();
 if(preview.variants.some(v=>!v.record||ids.has(v.record)||(ids.add(v.record),false))){result.push({name,status:'rank mapping unresolved',variants:[],attacks:[]});continue}
 for(const row of preview.variants){
 if(row.probability===0)continue;
 const matching=(model.variants||[]).filter(x=>x.record===row.record),v=matching.length===1?matching[0]:null;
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
 result.push({name,status:'candidate rank '+entry+(candidate.entry===null?' (conditional paired-export estimate)':''),rankBasis:candidate.entry===null?'conditional paired-export estimate':'reported rank agreement',entry,verified:false,variants,attacks});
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
 const exactRoot=isRevenant&&grant.itemRecord==='records/items/gearweapons/focus/c008_focus.dbr'?'records/skills/itemskills/granted/item_summonrevenantognapesh.dbr':null;
 const candidates=exactRoot?models.filter(m=>m.record===exactRoot):isRevenant?models.filter(m=>/\/summonrevenantognapesh\.dbr$|\/item_summonrevenantognapesh\.dbr$/i.test(m.record)):models.filter(m=>typeof m.name==='string'&&m.name.trim().toLowerCase()===norm);
 const status=entries.length!==1?'duplicate grant evidence':candidates.length===1?(exactRoot?'Exact item-to-root candidate':'candidate root (unconfirmed)'):candidates.length>1?'multiple candidate roots':'root unresolved';
 grants.push({name:grant.name,source:grant.source,itemRecord:grant.itemRecord??null,exactRoot:entries.length===1&&candidates.length===1?exactRoot:null,scaling:grant.scaling,status,population:petPopulationEvidence(grant),candidates:candidates.map(m=>({record:m.record,variants:(m.variants||[]).length,resolved:(m.variants||[]).filter(v=>v.resolved).length}))});
 }
 }
 return grants;
}
function skeletonCapacityBreakdown(skeleton,notes){
 const base=skeleton?.stats?.limit,support=skeleton?.limit;
 const valid=x=>Number.isSafeInteger(x)&&x>=0&&x<=1000;
 if(!valid(base)||!valid(support)||!Array.isArray(skeleton?.gear))return {base:valid(base)?base:null,support:valid(support)?support:null,gear:null,subtotal:null,complete:false};
 const x=scopedSummonArithmetic({name:'Raise Skeletons',rawLimit:base,rawRecharge:skeleton.stats.recharge,linked:[{name:'Undead Legion',lines:[support+' Summon Limit',...(Number.isFinite(skeleton.recharge)?[(skeleton.recharge>=0?'+':'')+skeleton.recharge+' Seconds Skill Recharge']:[])]}],direct:skeleton.gear.map(g=>({...g,target:g.target||'Raise Skeletons'}))},notes);
 return {base,support,gear:x.fields.limit.filter(f=>f.scope!=='linked skill').reduce((n,f)=>n+f.value,0),subtotal:x.limit,complete:!x.partial};
}
function skeletonCapacityMarkup(skeleton,notes){
 const x=skeletonCapacityBreakdown(skeleton,notes);
 const show=v=>v===null?'unresolved':String(v);
 return '<div class="boss-notice"><strong>Skeleton capacity breakdown</strong><p>Raw Raise Skeletons limit: '+show(x.base)+' · Undead Legion modifier: '+show(x.support)+' · scoped equipment modifiers: '+show(x.gear)+'</p><p>Conditional '+(x.complete?'estimate':'known subtotal')+': '+show(x.subtotal)+'</p><p>'+ (x.complete?'Assumes separate modifiers are not already included in the raw limit.':'Incomplete or ambiguous report evidence; additional modifiers may be missing.')+' Confirm maximum simultaneous skeletons in game. This estimate is not used for automatic damage.</p></div>';
}
function scopedSummonArithmetic(row,notes){
 const limit=row.rawLimit,recharge=row.rawRecharge;
 const fields={limit:[],recharge:[]},issues=[],seen=new Set();
 const add=(owner,line,scope,allowUnsigned=false)=>{
 const s=String(line||'').trim();
 if(!/summon limit|(?:skill )?recharge$/i.test(s))return;
 const m=s.match(/^([+-]?\d+(?:\.\d+)?)\s+(Summon Limit|Seconds? (?:Skill )?Recharge)$/i);
 if(!m||(!/^[+-]/.test(s)&&!(allowUnsigned&&/^\d+\s+Summon Limit$/i.test(s)))){issues.push('Unresolved modifier: '+owner+' · '+s);return}
 const kind=/limit/i.test(m[2])?'limit':'recharge',v=Number(m[1]);
 if(!Number.isFinite(v)||Math.abs(v)>1000||kind==='limit'&&!Number.isSafeInteger(v)){issues.push('Invalid modifier: '+owner+' · '+s);return}
 const key=JSON.stringify([String(owner).trim().toLowerCase(),String(scope).trim().toLowerCase(),kind,v]);
 if(seen.has(key)){issues.push('Duplicate modifier: '+owner+' · '+s);return}
 seen.add(key);fields[kind].push({owner,scope,value:v,line:s});
 };
 // Only explicitly signed population/recharge lines from linked support skills
 // are candidates. Equipment targeting a child skill is not a direct summon change.
 for(const s of row.linked||[])for(const l of s.lines||[])add(s.name,l,'linked skill',/^Raise Skeletons$/i.test(row.name)&&/^Undead Legion$/i.test(s.name));
 for(const g of row.direct||[]){
 if(String(g.target).trim().toLowerCase()===String(row.name).trim().toLowerCase())add(g.item,g.line,g.slot||'equipment',/^Raise Skeletons$/i.test(row.name)&&!!g.item&&!!g.slot);
 else if(/summon limit|recharge/i.test(g.line))issues.push('Child-skill equipment effect requires scope review: '+g.target);
 }
 const calc=(base,kind)=>{
 const grouped=new Map();for(const f of fields[kind]){const key=JSON.stringify([String(f.owner).trim().toLowerCase(),String(f.scope).trim().toLowerCase()]);const values=grouped.get(key)||new Set();values.add(f.value);grouped.set(key,values)}
 if([...grouped.values()].some(v=>v.size>1)){issues.push('Conflicting '+kind+' modifiers from the same source');return null}
 if(!Number.isFinite(base)||base<0||kind==='limit'&&!Number.isSafeInteger(base))return null;
 const v=base+fields[kind].reduce((n,x)=>n+x.value,0);
 return Number.isFinite(v)&&v>=0&&v<=1000&&(kind!=='limit'||Number.isSafeInteger(v)&&v>0)?v:null;
 };
 return {limit:calc(limit,'limit'),recharge:calc(recharge,'recharge'),fields,issues,partial:issues.length>0||!Array.isArray(notes)||notes.length>0,verified:false};
}
function summonArithmeticMarkup(row,notes){
 const x=scopedSummonArithmetic(row,notes),show=v=>v==null?'unresolved':String(Number(v.toFixed(3)));
 return '<p>Raw limit '+show(row.rawLimit)+' · raw recharge '+show(row.rawRecharge)+' s</p><p>Conditional additive subtotal: '+show(x.limit)+' summons · '+show(x.recharge)+' s recharge</p>'+x.fields.limit.concat(x.fields.recharge).map(f=>'<p class="muted">'+esc(f.owner+' · '+f.line)+'</p>').join('')+x.issues.map(s=>'<p class="warn">'+esc(s)+'</p>').join('')+'<p class="muted">'+(x.partial?'Incomplete or ambiguous evidence. ':'')+'Assumes reported scoped effects are separate and additive; not used as effective combat inputs.</p>';
}
function combatModifierLine(line){
 const raw=String(line||'').trim();
 if(!raw||raw.length>500)return null;
 let m=raw.match(/^([+-]?\d+(?:\.\d+)?)%\s+([a-z &]+?) Damage Converted to ([a-z &]+?) Damage$/i);
 if(m&&Number(m[1])>=0&&Number(m[1])<=100&&m[2].toLowerCase()!==m[3].toLowerCase())return {kind:'conversion',value:Number(m[1]),unit:'%',from:m[2],to:m[3],raw};
 m=raw.match(/^([+-]?\d+(?:\.\d+)?)%\s+Chance\s+(on .+|when .+)$/i);
 if(m&&Number(m[1])>=0&&Number(m[1])<=100)return {kind:'trigger',value:Number(m[1]),unit:'%',trigger:m[2],raw};
 m=raw.match(/^([+-]?\d+(?:\.\d+)?)\s*(%)?\s+(All Damage|Total Damage|(?:Physical|Pierce|Piercing|Fire|Cold|Lightning|Elemental|Acid|Vitality|Aether|Chaos|Bleeding|Poison) Damage|(?:Total|Attack|Casting|Movement) Speed|Health|Defensive Ability|Offensive Ability|[a-z &]+ Resistance|Summon Limit|Seconds? (?:Skill )?Recharge|Seconds? Duration)$/i);
 if(!m||Math.abs(Number(m[1]))>100000)return null;
 const label=m[3],unit=m[2]||'',kind=/summon limit/i.test(label)?'capacity':/recharge/i.test(label)?'recharge':/duration/i.test(label)?'duration':/resistance/i.test(label)?'resistance':/speed/i.test(label)?'speed':/damage/i.test(label)?'damage':'stat';
 return {kind,label,value:Number(m[1]),unit,raw};
}
function sharedPetSkillEvidence(skills){
 const result=[];
 for(const s of skills||[]){
 if(!Number.isSafeInteger(s.rank)||s.rank<=0)continue;
 let anchor=null;
 for(const line of s.lines||[]){
 if(typeof line!=='string'||!line.trim())continue;
 const depth=line.search(/\S/);
 if(/^Bonus to All Pets$/i.test(line.trim())){anchor=depth;continue}
 if(anchor===null)continue;
 if(depth<=anchor){anchor=null;continue}
 const effect=combatModifierLine(line);
 if(effect)result.push({...effect,owner:s.name,rank:s.rank,scope:'all pets',activation:'unresolved',verified:false});
 }
 }
 return result;
}
function combatModifierAudit(ledger,skills,gear,gearBonus,extra,devotions){
 const rows=(ledger?.rows||[]).map(r=>({name:r.name,effects:[...r.linked.flatMap(s=>(s.lines||[]).map(combatModifierLine).filter(Boolean).map(e=>({...e,owner:s.name,scope:'linked skill'}))),...r.direct.map(g=>{const e=combatModifierLine(g.line);return e&&{...e,owner:g.item,scope:g.target};}).filter(Boolean)]}));
 const shared=sharedPetSkillEvidence(skills);
 const globalGear=Object.entries(gearBonus?.sums||{}).map(([label,value])=>({label,value,scope:'reported pet gear',kind:'damage',unit:'%'}));
 const rawExtra=(extra||[]).filter(e=>['flat','conversion','dot'].includes(e?.kind));
 const devotion=(devotions||[]).filter(d=>Number.isSafeInteger(d.stars)&&d.stars>0).map(d=>({name:d.name,effects:(d.lines||[]).map(combatModifierLine).filter(Boolean),activation:'unresolved'}));
 const unassigned=(ledger?.unmapped||[]).map(s=>({name:s.name,effects:s.lines.map(combatModifierLine).filter(Boolean)})).filter(s=>s.effects.length);
 return {rows,shared,globalGear,rawExtra,devotion,unassigned,verified:false};
}
function cabalistRankAudit(rows){
 // Paired gd-edit excerpts, Grim Dawn 1.3.1.2 x64, RC16 calibration capture.
 // Only five names have structured native rank evidence. Matching numbers in a later
 // export do not identify the game/export version or prove the same rank semantics.
 const pairedSkills=new Set(['raise skeletons','undead legion','summon blight fiend','summon familiar','summon hellhound']);
 const grouped=new Map();
 for(const r of rows||[]){
 if(!r||typeof r.name!=='string'||!r.name.trim())continue;
 const key=String(r.mastery||'').toLowerCase()+'|'+r.name.trim().toLowerCase();
 const list=grouped.get(key)||[];list.push(r);grouped.set(key,list);
 }
 return [...grouped.values()].map(list=>{
 const r=list[0],valid=n=>Number.isSafeInteger(n)&&n>=0&&n<=1000;
 const report=valid(r.rank)?r.rank:null,saved=valid(r.saved)?r.saved:null,gear=valid(r.gear)?r.gear:null;
 let candidate=null,status='Rank semantics unresolved',hypotheses=[];
 if(list.length!==1)status='Duplicate skill report';
 else if(report!==null&&saved!==null&&gear!==null&&gear>0&&saved+gear===report){candidate=report;status='Saved + gear agrees with reported rank'}
 else if(report!==null&&saved===report&&gear===0){candidate=report;status='Saved and reported rank agree; zero reported gear'}
 else if(report!==null&&saved!==null&&gear!==null&&report+gear===saved&&gear>0){status='Saved may include gear; verify report semantics'}
 else if(saved!==null&&saved===report){status=gear===null?'Saved and reported agree; gear field absent':'Saved and reported agree; gear may already be included'}
 else if(saved===null&&report!==null)status='Saved rank absent or ambiguous; reported rank only';
 if(list.length===1&&report!==null){
 hypotheses.push({value:report,basis:'Reported rank as effective'});
 if(gear!==null&&gear>0&&report+gear<=1000)hypotheses.push({value:report+gear,basis:'If reported rank excludes gear'});
 if(saved!==null&&gear!==null&&saved+gear<=1000&&!hypotheses.some(x=>x.value===saved+gear))hypotheses.push({value:saved+gear,basis:'If saved rank excludes gear'});
 }
 const calibratedEstimate=list.length===1&&pairedSkills.has(r.name.trim().toLowerCase())&&saved!==null&&saved>0&&saved===report&&gear!==null&&Number.isSafeInteger(r.normalMax)&&r.normalMax>0&&saved<=r.normalMax&&saved+gear<=r.normalMax+10?saved+gear:null;
 return {name:r.name,mastery:r.mastery,report,saved,gear,candidate,status,hypotheses,verified:false,calibratedEstimate,calibrationBasis:calibratedEstimate===null?null:'Paired native rank evidence (1.3.1.2); current saved + separately reported gear, conditional, not independently verified or version-matched'};
 });
}
function cabalistRankAuditMarkup(rows){
 const a=cabalistRankAudit(rows),show=v=>v===null?'—':String(v);
 return '<details class="boss-settings"><summary>Skill rank reconciliation · '+a.filter(x=>x.candidate!==null).length+'/'+a.length+' candidate agreements</summary><p>Candidate agreements are not independently verified effective ranks. Alternate interpretations below are diagnostic only, not selected combat inputs. Missing gear is not zero. Paired-export estimate uses the five sampled native skills only; not a version-matched current observation or a combat input.</p><div class="table-scroll"><table><thead><tr><th>Skill</th><th>Saved</th><th>Report</th><th>Gear</th><th>Candidate</th><th>Paired-export estimate</th></tr></thead><tbody>'+a.map(x=>'<tr><td>'+esc(x.name)+'<br><small>'+esc(x.status)+'</small>'+x.hypotheses.map(h=>'<small class="muted">'+esc(h.basis+': '+h.value)+'</small>').join('')+'</td><td>'+show(x.saved)+'</td><td>'+show(x.report)+'</td><td>'+show(x.gear)+'</td><td>'+show(x.candidate)+'</td><td>'+show(x.calibratedEstimate)+(x.calibrationBasis?'<small class="muted">'+esc(x.calibrationBasis)+'</small>':'')+'</td></tr>').join('')+'</tbody></table></div></details>';
}
function combatModifierAuditMarkup(ledger,evidence){
 const a=combatModifierAudit(ledger,evidence.kitSkills,evidence.summonGear,evidence.gear,evidence.extra,evidence.devotions);
 const show=e=>esc([e.owner,e.raw||((e.value??'')+(e.unit||'')+' '+(e.label||''))].filter(Boolean).join(' · '));
 const section=(name,rows)=>'<details class="army-card"><summary>'+esc(name)+' · '+rows.length+'</summary>'+rows.map(e=>'<p>'+show(e)+'</p>').join('')+'</details>';
 return '<details class="boss-settings"><summary>Build-wide modifier audit</summary><p>Typed evidence only. Skills, equipment and devotion effects remain separated by scope. No stacking, uptime or effective damage is inferred.</p>'+a.rows.map(r=>section(r.name,r.effects)).join('')+section('Explicit all-pet mastery effects (activation unresolved)',a.shared)+section('Reported all-pet equipment damage percentages',a.globalGear)+section('Other flat, conversion and damage-over-time gear evidence',a.rawExtra)+a.devotion.map(d=>section(d.name+' (devotion binding unresolved)',d.effects)).join('')+a.unassigned.map(s=>section(s.name+' (scope unresolved)',s.effects)).join('')+'</details>';
}
function summonModifierLedger(roster,skills,gear){
 const norm=x=>String(x||'').trim().toLowerCase();
 // Known Cabalist tree relationships, not inferred from neighbouring report headings.
 const parents={'undead legion':'raise skeletons','will of the crypt':'raise skeletons','mend flesh':'summon familiar','storm spirit':'summon familiar','lightning strike':'summon familiar','ember claw':'summon hellhound','hellfire':'summon hellhound','rotting fumes':'summon blight fiend','blight burst':'summon blight fiend'};
 const effectLine=x=>typeof x==='string'&&/damage|summon|recharge|cooldown|duration|health|resistance|speed|to all pets|armor|armour|chance/i.test(x);
 const active=(skills||[]).filter(s=>Number.isSafeInteger(s.rank)&&s.rank>0);
 const rows=(roster||[]).map(p=>{
 const name=norm(p.name),modifiers=active.filter(s=>parents[norm(s.name)]===name);
 const targets=new Set([name,...modifiers.map(s=>norm(s.name))]);
 const direct=(gear||[]).filter(g=>targets.has(norm(g.target)));
 const linked=modifiers.map(s=>({name:s.name,rank:s.rank,lines:(s.lines||[]).filter(effectLine).slice(0,40)}));
 return {name:p.name,key:p.key,rawLimit:p.limit,rawRecharge:p.recharge,linked,direct,verified:false};
 });
 const unmapped=active.filter(s=>!parents[norm(s.name)]&&!rows.some(r=>norm(r.name)===norm(s.name))).map(s=>({name:s.name,rank:s.rank,lines:(s.lines||[]).filter(effectLine).slice(0,40)})).filter(s=>s.lines.length);
 const unassigned=(gear||[]).filter(g=>!rows.some(r=>r.direct.includes(g)));
 return {rows,unmapped,unassigned};
}
function summonModifierMarkup(roster,skills,gear,notes){
 const x=summonModifierLedger(roster,skills,gear);
 const lines=a=>a.length?a.map(l=>'<p class="muted">'+esc(l)+'</p>').join(''):'<p class="muted">No explicit effect lines in report.</p>';
 return '<details class="boss-settings"><summary>Summon skills and modifier evidence</summary><p>Known support relationships and named equipment effects are grouped automatically. Raw effects are not final damage, attack rates or verified stacking.</p>'+x.rows.map(r=>'<details class="army-card"><summary>'+esc(r.name)+' · '+r.linked.length+' support skills · '+r.direct.length+' equipment lines</summary>'+summonArithmeticMarkup(r,notes)+r.linked.map(s=>'<p><strong>'+esc(s.name)+' · reported rank '+s.rank+'</strong></p>'+lines(s.lines)).join('')+r.direct.map(g=>'<p>'+esc(g.item+' → '+g.target+' · '+g.line)+'</p>').join('')+(!r.linked.length&&!r.direct.length?'<p>No linked modifiers resolved; this does not establish that none apply.</p>':'')+'</details>').join('')+'<details><summary>Other skills and equipment effects — scope unresolved</summary>'+x.unmapped.map(s=>'<p><strong>'+esc(s.name)+'</strong></p>'+lines(s.lines)).join('')+x.unassigned.map(g=>'<p>'+esc(g.item+' → '+g.target+' · '+g.line)+'</p>').join('')+'</details></details>';
}
function skeletonPopulationNeedsResolution(name){return /^raise skeletons$/i.test(String(name||'').trim())}
function summonCapacityCandidate(row,arithmetic,skeleton,notes){
 const valid=v=>Number.isSafeInteger(v)&&v>0&&v<=1000;
 if(row.ambiguous||!valid(row.limit))return {value:null,reason:'Raw population missing or conflicting',verified:false};
 if(!valid(arithmetic.limit))return {value:null,reason:'Modifier arithmetic unresolved',verified:false};
 if(arithmetic.fields.limit.length)return {value:arithmetic.limit,reason:arithmetic.partial?'Incomplete scoped-modifier subtotal':'Conditional scoped-modifier estimate',verified:false};
 return {value:row.limit,reason:'Raw report only; final population unverified',verified:false};
}
function petPopulationRoster(rows,skills,gear,notes,skeleton){
 if(!(rows instanceof Map))return [];
 const roster=[...rows.entries()].map(([key,entries])=>{
 const entry=entries[0],p=entries.length===1?petPopulationEvidence(entry):{limit:null,perCast:null,recharge:null,ambiguous:true};
 return {key,name:entry?.name||key,source:entry?.source||'',...p,capacityUnresolved:skeletonPopulationNeedsResolution(entry?.name)};
 });
 const ledger=summonModifierLedger(roster,skills,gear);
 return roster.map((r,i)=>{const x=scopedSummonArithmetic(ledger.rows[i],notes);return {...r,capacityCandidate:summonCapacityCandidate(r,x,skeleton,notes),capacityUnresolved:r.capacityUnresolved||r.ambiguous||x.fields.limit.length>0||x.issues.length>0||!Array.isArray(notes)||notes.length>0};});
}
function petPopulationMarkup(evidence,models){
 const roster=petPopulationRoster(evidence.rows,evidence.kitSkills,evidence.summonGear,evidence.notes,evidence.skeleton),grants=petGrantCoverage(models,evidence.rows);
 if(!roster.length)return '<p>No unique synced summon population evidence available.</p>';
 const show=x=>x==null?'Unresolved':String(x);
 return '<h3>Synced summon population and item grants</h3><p>Reported limit is tooltip evidence, not a confirmed simultaneous population. Support-skill and equipment modifiers may already be included; limits are not added together.</p><div class="table-scroll"><table><thead><tr><th>Summon</th><th>Reported limit</th><th>Per cast</th><th>Recharge (s)</th></tr></thead><tbody>'+roster.map(x=>'<tr><td>'+esc(x.name)+'<br><small>'+esc(x.source)+'</small></td><td>'+show(x.limit)+(x.capacityUnresolved?' (raw; final unresolved)':'')+'</td><td>'+show(x.perCast)+'</td><td>'+show(x.recharge)+(x.ambiguous?' · conflicting evidence':'')+'</td></tr>').join('')+'</tbody></table></div>'+grants.map(g=>'<details class="army-card"><summary>'+esc(g.name)+' · '+esc(g.status)+'</summary><p>'+esc(g.source)+' · '+esc(g.scaling||'Unknown scaling')+'</p>'+g.candidates.map(m=>'<p>'+esc(m.record)+' · '+m.resolved+'/'+m.variants+' creature records resolved</p>').join('')+'<p>Exact equipped item-to-skill record linkage and effective rank must be verified before selecting a variant.</p></details>').join('')+'<p class="muted">No total army count or DPS is calculated from these unresolved populations.</p>';
}
function calibratedCreatureCoverage(models,ranks){
 const names=['Raise Skeletons','Summon Familiar','Summon Hellhound','Summon Blight Fiend'];
 return names.map(name=>{
 const rows=(ranks||[]).filter(r=>String(r.name||'').trim().toLowerCase()===name.toLowerCase());
 const audit=cabalistRankAudit(rows),r=audit.length===1?audit[0]:null;
 const entry=rows.length===1?(r?.candidate??r?.calibratedEstimate??null):null;
 const basis=r?.candidate!=null?'Reported rank agreement':r?.calibratedEstimate!=null?'Conditional paired-export estimate':'Unresolved';
 const result={name,entry,basis,saved:r?.saved??null,gear:r?.gear??null,variants:[],attacks:[],verified:false,status:'Rank unresolved'};
 if(!Number.isSafeInteger(entry)||entry<=0)return result;
 const matches=(models||[]).filter(m=>petCharacterRank(m,rows).status!=='unmatched');
 if(matches.length!==1)return {...result,status:'Creature root missing or ambiguous'};
 const previews=(matches[0].rankPreviews||[]).filter(p=>p.entry===entry&&Array.isArray(p.variants)&&p.variants.length);
 if(previews.length!==1)return {...result,status:'Rank preview missing or ambiguous'};
 const model=matches[0],preview=previews[0],ids=new Set();
 if(preview.variants.some(v=>!v.record||ids.has(v.record)||(ids.add(v.record),false)))return {...result,status:'Duplicate or missing variant identity'};
 for(const row of preview.variants){
 if(row.probability===0)continue;
 const candidates=(model.variants||[]).filter(v=>v.record===row.record);
 const v=candidates.length===1?candidates[0]:null;
 result.variants.push({record:row.record,resolved:v?.resolved===true,probability:row.probability});
 if(v?.resolved!==true)continue;
 for(const a of v.attacks||[]){
 const damage=petBaseDamage(a);
 result.attacks.push({record:a.record,variant:v.record,attackRank:damage.rank,components:damage.components,rankBasis:'Creature attack record expression, not summon rank',verified:false});
 }
 }
 result.status='Conditional rank preview; attack rank and gear scaling remain separate';
 return result;
 });
}
function creatureEquipmentScenario(components,modifiers){
 const types=['All','Physical','Pierce','Fire','Cold','Lightning','Poison','Life','Aether','Chaos'];
 if(!Array.isArray(components)||!components.length||!Array.isArray(modifiers)||!modifiers.length||modifiers.length>200)return null;
 const seen=new Set(),percent={},conversions=[];
 for(const m of modifiers){
 if(!m||typeof m.id!=='string'||!m.id.trim()||seen.has(m.id)||!['global pet','summon specific'].includes(m.scope)||!Number.isFinite(m.value)||m.value<0)return null;
 seen.add(m.id);
 if(m.kind==='percent'&&types.includes(m.type)&&m.value<=10000)percent[m.type]=(percent[m.type]||0)+m.value;
 else if(m.kind==='conversion'&&types.slice(1).includes(m.from)&&types.slice(1).includes(m.to)&&m.value<=100)conversions.push({from:m.from,to:m.to,percent:m.value});
 else return null;
 }
 const result=combatComponentScenario(components,[],conversions,percent,0);
 return result?{...result,modifierCount:seen.size,verified:false,scope:'Explicit equipment-only scenario; conversion before percentage scaling assumed'}:null;
}
function creatureEquipmentEvidence(gear){
 const sums=gear?.sums;
 if(!sums||typeof sums!=='object')return [];
 return Object.entries(sums).filter(([type,value])=>['All','Physical','Pierce','Fire','Cold','Lightning','Poison','Life','Aether','Chaos'].includes(type)&&Number.isFinite(value)&&value>=0&&value<=10000).map(([type,value])=>({id:'aggregate-global-pet:'+type,scope:'global pet',kind:'percent',type,value}));
}
function creatureEquipmentMarkup(rows,evidence){
 const mods=creatureEquipmentEvidence(evidence.gear);
 return '<details><summary>Equipment-only damage illustration</summary><p>Applies reported aggregate global pet percentages to candidate raw direct ranges, assuming pet scaling. Item-level identities, local modifiers, conversion and support effects are not reconciled with these aggregates; they are deliberately excluded. Not effective damage or DPS.</p>'+(mods.length?'<p>'+esc(mods.map(m=>m.type+' +'+m.value+'%').join(' · '))+'</p>':'<p>No usable reported global pet percentage evidence.</p>')+rows.map(r=>'<section class="army-card"><strong>'+esc(r.name)+'</strong>'+r.attacks.map(a=>{const v=creatureEquipmentScenario(a.components,mods);return '<p>'+esc(String(a.record||'Unknown'))+' · '+(v?esc(v.components.map(x=>x.type+' '+x.min.toFixed(1)+'–'+x.max.toFixed(1)).join(', ')||'Zero direct range'):'Range withheld')+'</p>'}).join('')+'</section>').join('')+'</details>';
}
function supportingBuffEvidence(skills){
 const norm=x=>String(x||'').trim().toLowerCase(),counts=new Map(),out=[];
 for(const s of skills||[]){const key=norm(s?.name);if(key)counts.set(key,(counts.get(key)||0)+1)}
 const shared=sharedPetSkillEvidence((skills||[]).filter(s=>counts.get(norm(s?.name))===1));
 for(const e of shared)out.push({...e,id:JSON.stringify([norm(e.owner),e.kind,e.label||e.from,e.to||'',e.unit]),application:null});
 const ids=new Map();for(const e of out)ids.set(e.id,(ids.get(e.id)||0)+1);
 return out.map(e=>({...e,conflict:ids.get(e.id)>1,verified:false,activation:'unresolved'}));
}
function equipmentSourceReconciliation(gear,local){
 const global=creatureEquipmentEvidence(gear),accepted=[],blocked=[];
 const counts=new Map(),norm=x=>String(x||'').trim().toLowerCase();
 for(const x of local||[]){
 if(!x||!x.slot||!x.item||!x.target||!x.line)continue;
 const effect=combatModifierLine(x.line);
 if(!effect)continue;
 const id=JSON.stringify([norm(x.slot),norm(x.item),norm(x.target),effect.kind,norm(effect.label||effect.from),norm(effect.to),effect.unit]);
 const row={id,item:x.item,target:x.target,effect,verified:false};
 accepted.push(row);counts.set(id,(counts.get(id)||0)+1);
 }
 for(const row of accepted)blocked.push({...row,reason:counts.get(row.id)>1?'Duplicate or conflicting source': 'Local applicability and aggregate overlap unresolved'});
 return {global,local:blocked,appliedLocal:0,verified:false};
}
function devotionActivationEvidence(devotions){
 return [...pairedDevotionEvidence(devotions).values()].map(d=>{
 const f=d.fields,missing=['chance','recharge','duration','binding','procRank'].filter(k=>f[k]===null);
 return {...d,missing,eligibleEventRate:null,triggerIdentity:null,uptime:null,verified:false,status:missing.length?'Incomplete or conflicting proc fields':'Reported fields present; actual trigger eligibility and cadence unresolved'};
 });
}
function integratedModifierEvidenceMarkup(evidence){
 const buffs=supportingBuffEvidence(evidence.kitSkills),gear=equipmentSourceReconciliation(evidence.gear,evidence.summonGear),dev=devotionActivationEvidence(evidence.devotions);
 const show=v=>esc(String(v??'Unknown'));
 return '<details><summary>Supporting buffs, equipment sources and devotion activation</summary><p>Reported effects only. No automatic activation, source overlap reconciliation or proc uptime assumed.</p><h4>Explicit all-pet skill effects</h4>'+(buffs.map(x=>'<p>'+show(x.owner)+' · '+show(x.raw)+(x.conflict?' · duplicate/conflicting effect':' · activation unresolved')+'</p>').join('')||'<p>No explicit scoped effects resolved.</p>')+'<h4>Equipment source reconciliation</h4><p>'+gear.global.length+' aggregate categories · '+gear.local.length+' local candidates withheld</p>'+gear.local.map(x=>'<p>'+show(x.item)+' · '+show(x.target)+' · '+show(x.effect.raw)+' · '+show(x.reason)+'</p>').join('')+'<h4>Devotion activation evidence</h4>'+(dev.map(x=>'<p>'+show(x.name)+' · rank '+show(x.fields.procRank)+' · binding '+show(x.fields.binding)+' · chance '+show(x.fields.chance)+' · recharge '+show(x.fields.recharge)+' · duration '+show(x.fields.duration)+' · '+show(x.status)+'</p>').join('')||'<p>No unambiguous allocated devotion report.</p>')+'</details>';
}
function calibratedCreatureMarkup(models,evidence){
 const rows=calibratedCreatureCoverage(models,evidence.ranks);
 return '<details><summary>Calibrated creature rank and attack evidence</summary><p>Diagnostic only. Saved and equipment ranks are reconciled once; creature attack expressions are evaluated separately. No equipment damage, supporting effects or timing are applied here.</p>'+rows.map(r=>'<section class="army-card"><strong>'+esc(r.name)+'</strong><p>Saved: '+esc(String(r.saved??'Unknown'))+' · Gear: '+esc(String(r.gear??'Unknown'))+' · Candidate summon rank: '+esc(String(r.entry??'Unknown'))+'</p><p>'+esc(r.basis+' · '+r.status)+'</p>'+r.attacks.map(a=>'<p>'+esc(String(a.record||'Unknown'))+' · attack rank '+esc(String(a.attackRank??'Unknown'))+' · '+esc(a.components.map(x=>x.type+' '+x.min+'–'+(x.max??'Unknown')).join(', ')||'Raw damage unavailable')+'</p>').join('')+'</section>').join('')+'</details>'+creatureEquipmentMarkup(rows,evidence)+integratedModifierEvidenceMarkup(evidence);
}
function petAutomaticMarkup(models,evidence){
 const rows=petAutomaticCoverage(models,evidence.ranks);
 return petPopulationMarkup(evidence,models)+calibratedCreatureMarkup(models,evidence)+'<h3>Automatic mastery combat coverage</h3><p>Uses synced mastery ranks and matching root display names. Only candidate variants are selected; item-granted summons, player attacks, devotion effects and actual timing remain separate unresolved dependencies.</p>'+rows.map(r=>'<details class="army-card"><summary>'+esc(r.name)+' · '+esc(r.status)+' · '+r.attacks.length+' ability references</summary>'+r.variants.map(v=>'<p>'+esc(v.record)+' · '+(v.resolved?'resolved':'missing')+' · candidate probability '+(Number.isFinite(v.probability)?(v.probability*100).toFixed(1)+'%':'unknown')+'</p>').join('')+r.attacks.map(a=>'<p>'+esc(a.record.split('/').pop())+' · '+esc(a.variant.split('/').pop())+' · '+(a.rank===null?'unknown rank':'rank '+a.rank)+' · '+(a.active?'attack slot':'other slot')+' · '+(a.complete?'direct range evidence':'incomplete direct range')+' · '+a.timing.length+' timing fields</p>').join('')+'</details>').join('')+'<p class="muted">No aggregate DPS: attack intervals, pet counts, active skill modifiers, boss defences and item-granted root identity are not established.</p>';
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
 if(summon.rankBasis==='conditional paired-export estimate')issues.push('Conditional summon rank '+summon.entry+'; current export semantics and version not verified');
 if(!completeProbability)issues.push('Invalid or incomplete spawn probability distribution');
 if(!p||p.ambiguous||!Number.isSafeInteger(p.limit)||p.limit<=0)issues.push('Reported summon limit unresolved');
 if(p?.capacityUnresolved)issues.push('Final summon capacity unresolved: reconcile supporting skills and equipment modifiers');
 if(!a.complete)issues.push('Direct damage range or ability rank incomplete');
 if(summon.variants.length>1)issues.push('Actual variant population cannot be inferred from spawn probability');
 sources.push({id:'pet|'+norm(summon.name)+'|'+v.record+'|'+a.record,name:summon.name,kind:'pet attack',variant:v.record,record:a.record,probability:v.probability,reportedLimit:p?.limit??null,count:null,components:a.complete?a.components:[],interval:null,first:null,rawTiming:a.timing,summonRank:summon.entry??null,rankBasis:summon.rankBasis??null,attackRank:a.rank??null,populationAmbiguous:!p||p.ambiguous===true||p.capacityUnresolved===true,issues});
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
function calibrationConditions(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;
 const keys=['character','loadout','target','difficulty','gameVersion','attackRank'];
 const out={};
 for(const key of keys){
 const v=raw[key];if(typeof v!=='string'||!v.trim()||v.length>180)return null;
 out[key]=v.trim();
 }
 if(!['Normal','Veteran','Elite','Ultimate'].includes(out.difficulty)||!/^\d+$/.test(out.attackRank)||Number(out.attackRank)<1||Number(out.attackRank)>1000)return null;
 return out;
}
function calibrationContextMatch(entry,source,conditions){
 const a=calibrationConditions(entry?.conditions),b=calibrationConditions(conditions);
 return !!a&&!!b&&entry.source===source&&Object.keys(a).every(k=>a[k]===b[k]);
}
function calibrationTrialKey(e){
 return JSON.stringify([e.source,e.conditions?calibrationConditions(e.conditions):e.context.trim(),e.samples.map(x=>[x.time,x.damage])]);
}
function uniqueCalibrationTrials(entries){
 const seen=new Set();return entries.filter(e=>{const key=calibrationTrialKey(e);if(seen.has(key))return false;seen.add(key);return true});
}
function calibrationRepeatability(entries,source,conditions){
 if(!Array.isArray(entries)||!calibrationConditions(conditions)||typeof source!=='string'||!source)return null;
 const selected=uniqueCalibrationTrials(entries.filter(e=>calibrationContextMatch(e,source,conditions)));
 const sets=selected.map(e=>combatObservationStats(e.samples,null));
 if(!sets.length||sets.some(s=>!s))return null;
 const span=values=>({min:Math.min(...values),max:Math.max(...values)});
 return {sets:sets.length,hits:sets.reduce((n,s)=>n+s.count,0),meanIntervalSpan:span(sets.map(s=>s.timing.mean)),meanDamageSpan:span(sets.map(s=>s.damage.mean)),verified:false,applied:false};
}
function calibrationMatchReview(entries,source,conditions){
 if(!calibrationConditions(conditions)||typeof source!=='string'||!source)return {matches:0,status:'Context incomplete',applied:false};
 const matches=(entries||[]).filter(e=>calibrationContextMatch(e,source,conditions));
 return {matches:matches.length,status:matches.length===1?'One self-declared matching set; review only':matches.length>1?'Multiple matching sets; review required':'No matching set',applied:false};
}
function calibrationEntry(source,context,samples,assumed,conditions){
 if(typeof source!=='string'||!source.trim()||source.length>800||typeof context!=='string'||!context.trim()||context.length>180||!combatObservationStats(samples,assumed))return null;
 const bound=conditions===undefined||conditions===null?null:calibrationConditions(conditions);
 if(conditions!=null&&!bound)return null;
 return {source,context:context.trim(),samples:samples.map(x=>({time:x.time,damage:x.damage})),assumed:assumed===null?null:{interval:assumed.interval,damage:assumed.damage},...(bound?{conditions:bound}:{})};
}
function calibrationStorageState(raw){
 if(raw===null||raw==='')return {ok:true,entries:[]};
 if(typeof raw!=='string'||raw.length>500000)return {ok:false,entries:[]};
 try{const data=JSON.parse(raw);
 if(data?.schema!==1||!Array.isArray(data.entries)||data.entries.length>30)return {ok:false,entries:[]};
 const entries=data.entries.map(x=>x&&calibrationEntry(x.source,x.context,x.samples,x.assumed,x.conditions));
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
 return entries.length?entries.map((x,i)=>'<div class="army-card"><strong>'+esc(calibrationOptions.find(v=>v.id===x.source)?.label||'Source not in current plan')+'</strong><p>'+esc(x.context)+' · '+x.samples.length+' observations</p><small>'+esc(x.conditions?'Context-bound (self-declared): '+Object.values(x.conditions).join(' · '):'Unbound legacy observation')+' · not verified or applied to simulation.</small><p><button onclick="loadCalibrationEntry('+i+')">Load observations</button> <button onclick="deleteCalibrationEntry('+i+')">Delete</button></p></div>').join(''):'<p>No saved observation sets.</p>';
}
function calibrationFormConditions(){
 const keys=['character','loadout','target','difficulty','gameVersion','attackRank'];
 const raw=Object.fromEntries(keys.map(k=>[k,el('cal-'+k)?.value||'']));
 return Object.values(raw).every(v=>!v.trim())?undefined:raw;
}
function calibrationConditionsMarkup(){
 return '<details><summary>Bind observation to exact conditions (recommended)</summary><p>Enter all six fields, or leave all empty for legacy unbound evidence. These are self-declared labels, not automatically verified identities.</p>'+[['Character','character'],['Loadout identifier','loadout'],['Exact target identifier','target'],['Game version','gameVersion'],['Creature attack rank','attackRank']].map(([label,key])=>'<label>'+label+'<input id="cal-'+key+'" maxlength="180"></label>').join('')+'<label>Difficulty<select id="cal-difficulty"><option value="">Unknown</option>'+['Normal','Veteran','Elite','Ultimate'].map(v=>'<option>'+v+'</option>').join('')+'</select></label></details>';
}
function saveCalibrationEntry(){
 const n=el('calLibraryStatus');if(!n)return;
 const source=el('calSource')?.value||'',context=(el('calContext')?.value||'').trim(),samples=parseCombatObservations(el('calSamples')?.value||'');
 const i=el('calInterval')?.value||'',d=el('calDamage')?.value||'',assumed=i===''&&d===''?null:{interval:i===''?NaN:Number(i),damage:d===''?NaN:Number(d)};
 const entry=calibrationOptions.some(x=>x.id===source)?calibrationEntry(source,context,samples,assumed,calibrationFormConditions()):null;
 if(!entry){n.textContent='Select a unique current source, enter valid observations and complete all condition fields or leave them all blank.';return}
 const state=readCalibrationState();if(!state.ok){n.textContent='Stored observations are unreadable; save blocked to preserve existing data.';return}
 const entries=state.entries;
 if(entries.some(e=>calibrationTrialKey(e)===calibrationTrialKey(entry))){n.textContent='Identical observation trial already saved; duplicate not added.';return}
 if(!writeCalibrationLibrary([...entries,entry])){n.textContent='Save failed: storage unavailable or limit reached (30 sets / 500 KB). Existing entries retained.';return}
 n.textContent='Saved locally as unverified evidence.';el('calSaved').innerHTML=calibrationSavedMarkup();
}
function loadCalibrationEntry(i){
 const x=readCalibrationLibrary()[i],n=el('calLibraryStatus');if(!x||!n)return;
 el('calSource').value=calibrationOptions.some(v=>v.id===x.source)?x.source:'';
 for(const k of ['character','loadout','target','difficulty','gameVersion','attackRank']){const field=el('cal-'+k);if(field)field.value=x.conditions?.[k]??''}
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
 return '<details class="boss-settings"><summary>Observed combat calibration</summary><p>Record one isolated actor and attack, against one unchanged target, in seconds and landed hit damage. Exclude mixed attacks, missed hits, criticals or damage-over-time unless the sample intentionally represents those conditions. This is manual evidence, not a game telemetry feed.</p><label>Detected combat source<select id="calSource"><option value="">Select source for saving</option>'+calibrationOptions.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.label)+'</option>').join('')+'</select></label><label>Source / target / difficulty notes<input id="calContext" maxlength="180" placeholder="e.g. single Hellhound basic attack, target and difficulty"></label>'+calibrationConditionsMarkup()+'<label>Timestamp, damage — one landed hit per line<textarea id="calSamples" rows="5" maxlength="64000" placeholder="0.5, 100&#10;1.8, 110&#10;3.1, 105"></textarea></label><div class="boss-inputs"><label>Assumed interval (s, optional)<input id="calInterval" type="number" min="0.01" step="0.01"></label><label>Assumed hit damage (optional)<input id="calDamage" type="number" min="0" step="0.01"></label></div><button onclick="runCombatCalibration()">Analyse observations</button> <button onclick="saveCalibrationEntry()">Save evidence locally</button><div id="calResult" role="status"></div><p id="calLibraryStatus" role="status"></p><details><summary>Saved observation sets (this browser only)</summary><div id="calSaved">'+calibrationSavedMarkup()+'</div></details></details>';
}
function runCombatCalibration(){
 const n=el('calResult');if(!n)return;
 const context=(el('calContext')?.value||'').trim(),samples=parseCombatObservations(el('calSamples')?.value||'');
 const i=el('calInterval')?.value||'',d=el('calDamage')?.value||'';
 const assumed=i===''&&d===''?null:{interval:i===''?NaN:Number(i),damage:d===''?NaN:Number(d)};
 const x=context?combatObservationStats(samples,assumed):null;
 if(!x){n.textContent='Enter context, at least two strictly increasing timestamps with nonnegative damage, and either both assumptions or neither.';return}
 const fmt=v=>v.toLocaleString(undefined,{maximumFractionDigits:3});
 const state=readCalibrationState(),source=el('calSource')?.value||'',conditions=calibrationFormConditions(),review=calibrationMatchReview(state.entries,source,conditions),repeat=state.ok?calibrationRepeatability(state.entries,source,conditions):null;
 n.innerHTML='<p>'+esc(state.ok?review.status:'Stored observations unreadable')+' — no automatic application.</p>'+(repeat?'<p>Saved matching sets: '+repeat.sets+' · '+repeat.hits+' hits · per-set mean interval range '+fmt(repeat.meanIntervalSpan.min)+'–'+fmt(repeat.meanIntervalSpan.max)+' s · per-set mean damage range '+fmt(repeat.meanDamageSpan.min)+'–'+fmt(repeat.meanDamageSpan.max)+'. No cross-session gaps pooled.</p>':'')+'<h3>Observation summary</h3><p>'+esc(context)+' · '+x.count+' hits over '+fmt(x.elapsed)+' seconds</p><div class="boss-compare-grid">'+[['Landed-hit interval (s)',x.timing],['Landed hit damage',x.damage]].map(([label,v])=>'<section class="boss-side"><strong>'+label+'</strong><p>Mean '+fmt(v.mean)+' · median '+fmt(v.median)+'</p><p>Range '+fmt(v.min)+'–'+fmt(v.max)+'</p></section>').join('')+'</div>'+(assumed?'<p>Observed minus assumed mean: interval '+fmt(x.intervalError)+'% · damage '+(x.damageError===null?'undefined for zero baseline':fmt(x.damageError)+'%')+'</p>':'')+'<p class="muted">Self-entered observations only. Landed-hit gaps are not necessarily animation speed or cooldown. No automatic calibration or whole-kit DPS binding.</p>';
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
 return '<p>'+esc(bossSearchMessage||'Search a local enemy record-name fragment, such as warden or salazar.')+'</p>'+(rows?'<p>'+rows.length+' monster candidates from '+bossSearchResult.checked+' checked paths. Results are bounded; a missing result does not establish absence.</p>'+rows.map((m,i)=>'<details class="army-card"><summary>'+esc(m.name||m.record)+'</summary><p>'+esc(m.record)+'</p><p>Raw database values only — level, difficulty and boss classification unverified.</p><p>Raw health preview at assumed level '+bossPreviewLevel+': '+esc(String(bossCandidateEvidence(m,bossPreviewLevel)?.rawHealth??'Unknown'))+' · effective defences and difficulty scaling unknown.</p>'+bossLevelPanel(i)+Object.entries(m.fields).map(([k,v])=>'<p>'+esc(k)+': '+esc(String(v))+'</p>').join('')+'</details>').join(''):'');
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
let autoEncounterPlan=null,autoEncounterDisabled=[],autoEncounterTarget='salazar',autoEncounterDifficulty='',autoEncounterOverride=false,autoEncounterCharacter=null;
function encounterTargetPresets(){
 return [{label:'Salazar',query:'salazar'},{label:'Warden Krieg',query:'warden'},{label:'Custom record search',query:''}];
}
function chooseEncounterPreset(value){
 const input=el('autoEnemy');if(!input)return;
 if(value&&!encounterTargetPresets().some(p=>p.query===value))return;
 input.value=value;autoEncounterTarget=value;invalidateAutoEncounter();
 if(!value)input.focus();
}
function automaticConfigPanel(plan){
 const identity=JSON.stringify([S?.data?.character?.id??null,String(S?.data?.character?.name||'').trim().toLowerCase()]);
 if(identity!==autoEncounterCharacter){autoEncounterCharacter=identity;autoEncounterOverride=false;autoEncounterDifficulty='';autoEncounterTarget='salazar';autoEncounterDisabled=[];invalidateAutoEncounter()}
 autoEncounterPlan=plan;preparedProcCandidates=[];
 const reported=encounterDifficulty(reportDifficulty(S?.data?.character?.difficulty));
 const selectedFarmMode=farmAccess().difficulty;
 if(!autoEncounterOverride){const next=encounterDifficulty(selectedFarmMode)||(reported==='Normal'?'':reported);if(next!==autoEncounterDifficulty){autoEncounterDifficulty=next;invalidateAutoEncounter()}}
 const x=encounterAutoPlan(plan,autoEncounterDisabled,autoEncounterTarget,autoEncounterDifficulty);
 return '<section class="army-card"><h3>1. Choose encounter</h3><p>All supported combat categories are included by default. Prepare a candidate plan from the synced kit, not a verified prediction.</p><div class="encounter-presets">'+encounterTargetPresets().map(p=>'<button type="button" onclick="chooseEncounterPreset(\''+p.query+'\')">'+esc(p.label)+'</button>').join('')+'</div><div class="boss-inputs"><label>Enemy record-name fragment<input id="autoEnemy" maxlength="48" value="'+esc(autoEncounterTarget)+'" oninput="autoEncounterTarget=this.value;invalidateAutoEncounter()"></label><label>Difficulty ('+(autoEncounterOverride?'explicit encounter override':'following farming / report; session mode unverified')+')<select id="autoDifficulty" onchange="autoEncounterOverride=!!this.value;autoEncounterDifficulty=this.value;invalidateAutoEncounter();render()"><option value="" '+(!autoEncounterOverride?'selected':'')+'>Follow farming / report'+(!autoEncounterOverride&&autoEncounterDifficulty?' · '+esc(autoEncounterDifficulty):'')+'</option>'+['Normal','Veteran','Elite','Ultimate'].map(d=>'<option '+(autoEncounterOverride&&d===autoEncounterDifficulty?'selected':'')+'>'+d+'</option>').join('')+'</select></label></div><button class="boss-primary" onclick="prepareAutomaticEncounter()">Prepare encounter</button><div id="autoEncounterResult" role="status"><p class="muted">2. Prepare to inspect candidate sources and missing inputs.</p></div><details><summary>Optional combat categories (<span id="autoCategoryCount">'+x.categories.filter(c=>c.enabled).length+' / '+x.categories.length+' enabled</span>)</summary><p>Unchecked categories make this a partial-kit plan, not a complete character simulation.</p>'+x.categories.map(c=>'<label><input type="checkbox" '+(c.enabled?'checked':'')+' onchange="toggleAutoEncounterCategory(\''+c.id+'\',this.checked)"> '+esc(c.label)+(c.entries.length?' · '+c.entries.length+' candidates':' · effects to resolve')+'</label>').join('')+'<button onclick="resetAutoEncounterCategories()">Include all categories</button></details></section>';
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
function invalidateAutoEncounter(){preparedProcCandidates=[];unifiedPreparedPlan=null;summonArmyOptions=[];invalidateBossSearchEvidence();const n=el('autoEncounterResult');if(n)n.textContent='Target or difficulty changed. Prepare the encounter again.'}
function assumedCooldown(base,flat,percent){
 if(![base,flat,percent].every(Number.isFinite)||base<=0||base>3600||flat<0||flat>=base||percent<0||percent>=100)return null;
 const remaining=base-flat,result=remaining*(1-percent/100);
 return result>=.01?{base,flat,percent,remaining,result,verified:false}:null;
}
function assumedProcUptime(chance,interval,cooldown,horizon,duration){
 const summary=assumedProcExpectation(chance,interval,cooldown,horizon);
 if(!summary||!Number.isFinite(duration)||duration<0||duration>3600||duration>cooldown||cooldown<=0)return null;
 const success=new Float64Array(summary.events);let blocked=0,occupied=0;
 for(let i=0;i<summary.events;i++){
 if(i>=summary.spacing)blocked-=success[i-summary.spacing];
 const p=Math.max(0,Math.min(1,1-blocked))*chance/100;
 success[i]=p;blocked+=p;occupied+=p*Math.min(duration,Math.max(0,horizon-i*interval));
 }
 return {...summary,occupied,uptime:occupied/horizon,verified:false};
}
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
 return '<details class="boss-settings"><summary>Conditional activation sensitivity · '+preparedProcCandidates.length+' reported candidates</summary><p>Optional experiment, not automatic game behaviour. Assumes independent eligible events at a fixed interval, one cooldown, initially ready. No actual binding, damage or stacking inferred. Optional duration estimates nonoverlapping uptime only; cooldown modifiers use assumed flat-then-percent order, not verified game mechanics. Not added to pet totals.</p><div class="boss-inputs" oninput="clearProcExpectation()" onchange="clearProcExpectation()"><label>Reported candidate<select id="procCandidate">'+preparedProcCandidates.map((x,i)=>'<option value="'+i+'">'+esc(x.name)+' · '+esc(x.source||'')+' · '+esc(x.trigger)+' · '+x.chance+'%</option>').join('')+'</select></label><label>Assumed eligible event interval (s)<input id="procEventInterval" type="number" min=".05" step=".05" value="1"></label><label>Assumed cooldown (s)<input id="procCooldown" type="number" min="0" step=".1" placeholder="Required"></label><label>Window (s)<input id="procHorizon" type="number" min=".05" value="30"></label><label>Optional effect duration (s)<input id="procDuration" type="number" min="0" placeholder="Unknown"></label><label>Optional flat cooldown reduction (s)<input id="procFlat" type="number" min="0" value="0"></label><label>Optional cooldown reduction (%)<input id="procPercent" type="number" min="0" max="99" value="0"></label></div><button onclick="runProcExpectation()">Preview expected activations</button><div id="procExpectationResult" role="status"></div></details>';
}
function clearProcExpectation(){const n=el('procExpectationResult');if(n)n.textContent='Inputs changed; calculate again.'}
function runProcExpectation(){
 const n=el('procExpectationResult');if(!n)return;
 const read=id=>{const v=el(id)?.value;return typeof v==='string'&&v.trim()!==''?Number(v):NaN};
 const selected=read('procCandidate');const p=Number.isSafeInteger(selected)&&selected>=0?preparedProcCandidates[selected]:null;
 const base=read('procCooldown'),flat=read('procFlat'),percent=read('procPercent'),duration=read('procDuration');
 const cd=flat===0&&percent===0&&base===0?{result:0}:assumedCooldown(base,flat,percent);
 const x=p&&cd&&assumedProcExpectation(p.chance,read('procEventInterval'),cd.result,read('procHorizon'));
 const u=x&&Number.isFinite(duration)?assumedProcUptime(p.chance,read('procEventInterval'),cd.result,read('procHorizon'),duration):null;
 n.textContent=x?x.events+' assumed eligible events · '+x.expected.toFixed(3)+' expected activations · assumed cooldown '+cd.result.toFixed(3)+' s'+(u?' · expected uptime '+(u.uptime*100).toFixed(1)+'%':Number.isFinite(duration)?' · uptime withheld: overlapping or invalid duration':' · uptime unknown')+' · hypothetical only; not effective DPS.':'Invalid or missing assumptions.';
}
function encounterScheduleEvidence(sources){
 const counts=new Map();
 for(const x of sources||[])if(x&&typeof x.id==='string')counts.set(x.id,(counts.get(x.id)||0)+1);
 return (sources||[]).filter(x=>x?.kind==='pet attack').map(x=>{
 const timing=combatTimingConstraints(x.rawTiming),issues=[];
 if(!x.id||counts.get(x.id)!==1)issues.push('Source identity ambiguous');
 if(!x.record||!x.variant)issues.push('Exact attack or creature missing');
 if(!Array.isArray(x.components)||!x.components.length)issues.push('Raw damage missing');
 if(x.populationAmbiguous||!Number.isSafeInteger(x.reportedLimit)||x.reportedLimit<=0)issues.push('Population unresolved');
 if(timing.candidateCooldown===null)issues.push(timing.note);
 issues.push('Attack cadence, animation and AI not established');
 return {id:x.id,name:x.name,record:x.record,variant:x.variant,cooldown:timing.candidateCooldown,reportedLimit:x.reportedLimit??null,interval:null,first:null,issues,verified:false};
 });
}
function summonRotationActors(sources){
 const groups=new Map(),seen=new Map();
 for(const x of sources||[])if(x&&typeof x.id==='string')seen.set(x.id,(seen.get(x.id)||0)+1);
 for(const x of sources||[]){
 if(x?.kind!=='pet attack'||!x.variant||!x.record||!x.id||seen.get(x.id)!==1)continue;
 const key=JSON.stringify([String(x.name||'').trim().toLowerCase(),x.variant]);
 if(!groups.has(key))groups.set(key,{id:key,name:x.name,variant:x.variant,actions:[]});
 groups.get(key).actions.push({id:x.id,record:x.record,cooldown:combatTimingConstraints(x.rawTiming).candidateCooldown});
 }
 return [...groups.values()];
}
function summonRotationScenario(actor,inputs,horizon){
 if(!actor||!Array.isArray(actor.actions)||!Array.isArray(inputs)||!inputs.length||inputs.length!==actor.actions.length)return null;
 const available=new Map(actor.actions.map(a=>[a.id,a]));
 if(available.size!==actor.actions.length)return null;
 const actions=[];
 for(const v of inputs){
 const a=available.get(v.id);
 if(!a||!Number.isFinite(v.cooldown)||!Number.isFinite(v.lock)||!Number.isFinite(v.first))return null;
 actions.push({id:v.id,cooldown:v.cooldown,lock:v.lock,first:v.first});
 }
 const result=combatRotationPreview(actions,horizon);
 return result?{...result,actor:actor.id,verified:false,scope:'One creature only; explicit priority and timing assumptions'}:null;
}
let summonRotationOptions=[];
function summonRotationMarkup(plan){
 summonRotationOptions=summonRotationActors(plan.sources);
 return '<details><summary>Source-linked rotation preview (experimental)</summary><p>Choose one creature variant. Actions are ordered as listed; provide explicit cooldown, action lock and first activation for every action. Raw cooldown suggestions are not verified timing. This is not game AI or an army schedule.</p>'+(summonRotationOptions.length?'<label>Creature variant<select id="srActor" onchange="renderSummonRotationInputs()">'+summonRotationOptions.map((a,i)=>'<option value="'+i+'">'+esc(a.name+' · '+a.variant)+'</option>').join('')+'</select></label><div id="srInputs"></div><label>Window (seconds)<input id="srHorizon" type="number" min="0.01" max="3600" value="30" oninput="clearSummonRotation()"></label><button onclick="runSummonRotation()">Preview assumed rotation</button><div id="srResult"></div>':'<p>No uniquely identified creature attack records available.</p>')+'</details>';
}
function clearSummonRotation(){const n=el('srResult');if(n)n.textContent='Inputs changed; preview again.'}
function renderSummonRotationInputs(){
 const n=el('srInputs'),a=summonRotationOptions[Number(el('srActor')?.value)];
 if(!n||!a)return;
 n.innerHTML=a.actions.map((x,i)=>'<div class="army-card"><strong>'+esc(x.record)+'</strong><p>Raw cooldown candidate: '+esc(String(x.cooldown??'Unknown'))+'</p>'+[['Cooldown','cd'],['Action lock','lock'],['First activation','first']].map(([label,key])=>'<label>'+label+' (s)<input id="sr-'+i+'-'+key+'" type="number" step="any" min="0" max="3600" oninput="clearSummonRotation()"></label>').join('')+'</div>').join('');
 clearSummonRotation();
}
function runSummonRotation(){
 const n=el('srResult'),a=summonRotationOptions[Number(el('srActor')?.value)];if(!n||!a)return;
 const read=id=>{const v=el(id)?.value;return v==null||v.trim()===''?NaN:Number(v)};
 const inputs=a.actions.map((x,i)=>({id:x.id,cooldown:read('sr-'+i+'-cd'),lock:read('sr-'+i+'-lock'),first:read('sr-'+i+'-first')}));
 const r=summonRotationScenario(a,inputs,read('srHorizon'));
 n.innerHTML=r?'<p>Hypothetical single-creature starts: '+r.events.length+'</p>'+r.counts.map((x,i)=>'<p>'+esc(a.actions[i].record)+': '+x.count+'</p>').join('')+'<p>No damage, population, AI or survivability inferred.</p>':'<p>Preview blocked: complete valid timing assumptions are required.</p>';
}
function summonArmyGroups(sources){
 const actors=summonRotationActors(sources),groups=new Map();
 for(const x of sources||[]){
 if(!x||!['pet attack','summon'].includes(x.kind)||x.investmentUnknown)continue;
 const key=String(x.name||'').trim().toLowerCase();if(!key)continue;
 if(!groups.has(key))groups.set(key,{id:key,name:x.name,limits:[],unresolved:false,actors:[]});
 const g=groups.get(key);
 g.limits.push(x.reportedLimit);
 if(x.kind!=='pet attack'||x.populationAmbiguous||!x.variant||!x.record||!actors.some(a=>a.actions.some(v=>v.id===x.id)))g.unresolved=true;
 }
 for(const actor of actors){const key=String(actor.name||'').trim().toLowerCase();if(groups.has(key))groups.get(key).actors.push(actor)}
 return [...groups.values()].map(g=>({...g,reportedLimit:!g.unresolved&&g.limits.length&&g.limits.every(v=>Number.isSafeInteger(v)&&v>0&&v===g.limits[0])?g.limits[0]:null}));
}
function summonArmySchedule(groups,inputs,horizon){
 if(!Array.isArray(groups)||!Array.isArray(inputs)||!inputs.length||inputs.length>30||!Number.isFinite(horizon)||horizon<=0||horizon>3600)return null;
 const available=new Map(),totals=new Map(),seen=new Set(),rows=[];let starts=0,population=0;
 for(const g of groups){for(const a of g.actors){if(available.has(a.id))return null;available.set(a.id,{g,a})}}
 for(const v of inputs){
 const match=available.get(v.id);
 if(!match||seen.has(v.id)||!Number.isSafeInteger(v.count)||v.count<1||v.count>1000)return null;
 seen.add(v.id);
 const {g,a}=match,total=(totals.get(g.id)||0)+v.count;
 if(g.reportedLimit!==null&&total>g.reportedLimit)return null;
 totals.set(g.id,total);
 const r=summonRotationScenario(a,v.actions,horizon);
 if(!r)return null;
 const n=r.events.length*v.count;
 starts+=n;population+=v.count;
 if(starts>100000||population>1000)return null;
 rows.push({id:a.id,name:a.name,variant:a.variant,count:v.count,starts:n,actions:r.counts.map(x=>({id:x.id,starts:x.count*v.count})),limitKnown:g.reportedLimit!==null});
 }
 return {rows,starts,population,groups:groups.map(g=>({name:g.name,selected:totals.get(g.id)||0,reportedLimit:g.reportedLimit})),assumed:true,verified:false,damage:null,scope:'Synchronized copies of each selected variant, no live population or AI inference'};
}
let summonArmyOptions=[],unifiedPreparedPlan=null;
function encounterAssumptionSuggestions(groups,gear){
 const population=[],cooldowns=[];
 for(const g of groups||[]){
 if(g.actors.length===1&&Number.isSafeInteger(g.reportedLimit)&&g.reportedLimit>0&&g.reportedLimit<=1000)population.push({id:g.actors[0].id,value:g.reportedLimit,basis:'Assume full reported capacity of the single resolved variant'});
 for(const a of g.actors)for(const x of a.actions)if(Number.isFinite(x.cooldown)&&x.cooldown>0&&x.cooldown<=3600)cooldowns.push({actor:a.id,id:x.id,value:x.cooldown,basis:'Raw cooldown field, not observed attack cadence'});
 }
 const v=gear?.sums?.All;
 return {population,cooldowns,bonus:Number.isFinite(v)&&v>=0&&v<=10000?v:null,verified:false};
}
function populationSuggestionAllowed(value,touched){
 return value==='0'&&touched!==true;
}
function markSummonPopulationEdited(node){
 node.dataset.edited='1';clearSummonArmy();
}
function applyEncounterSuggestions(kind){
 if(!unifiedPreparedPlan)return;
 const x=encounterAssumptionSuggestions(summonArmyOptions,petReportEvidence().gear),actors=summonArmyOptions.flatMap(g=>g.actors);
 let count=0;
 const fill=(id,value)=>{const n=el(id);if(n&&n.value.trim()===''){n.value=String(value);count++}};
 if(kind==='population')for(const p of x.population){const i=actors.findIndex(a=>a.id===p.id),n=el('sa-'+i+'-count');if(n&&populationSuggestionAllowed(n.value,n.dataset.edited==='1')){n.value=String(p.value);n.dataset.edited='1';count++}}
 if(kind==='cooldown')for(const p of x.cooldowns){const i=actors.findIndex(a=>a.id===p.actor),j=actors[i]?.actions.findIndex(a=>a.id===p.id);fill('sa-'+i+'-'+j+'-cd',p.value)}
 if(kind==='bonus'&&x.bonus!==null)fill('us-bonus',x.bonus);
 clearSummonArmy();
 const n=el('usSuggestionStatus');if(n)n.textContent=count+' assumption fields filled. Review before calculation; no verified values inferred.';
}
function encounterSuggestionMarkup(){
 const x=encounterAssumptionSuggestions(summonArmyOptions,petReportEvidence().gear);
 return '<details><summary>Fill supported assumptions (optional)</summary><p>Explicit opt-in only. Existing nonblank timing and bonus fields are preserved. Population fill replaces only untouched initial zero counts for a single resolved variant with an unambiguous reported limit. Manually edited zero counts are preserved. No split across variants is inferred.</p><button type="button" onclick="applyEncounterSuggestions(\'population\')">Assume full single-variant capacity ('+x.population.length+')</button> <button type="button" onclick="applyEncounterSuggestions(\'cooldown\')">Copy raw cooldown candidates ('+x.cooldowns.length+')</button> <button type="button" onclick="applyEncounterSuggestions(\'bonus\')">Copy reported all-pet percentage ('+esc(String(x.bonus??'Unknown'))+')</button><p id="usSuggestionStatus" role="status"></p><p>Action lock, first activation, actual creature counts, survival and target defences still need explicit assumptions. Raw cooldown is not attack cadence.</p></details>';
}
function unifiedInputMarkup(){
 const fields=[['Target health','health'],['Target armour','armour'],['Armour absorption %','absorption']];
 const field=(label,id)=>'<label>'+label+'<input id="'+id+'" type="number" step="any" oninput="clearSummonArmy()"></label>';
 return '<details><summary>Optional unified damage scenario</summary><p>Uses the selected populations and timings above. Enter explicit survival and target assumptions. Raw direct pet attack ranges only; the percentage below is a hypothetical all-pet equipment bonus, not an automatic gear total. No player attacks, buffs, procs or healing.</p>'+fields.map(([l,k])=>field(l,'us-'+k)).join('')+field('Assumed all-pet damage bonus %','us-bonus')+['Physical','Pierce','Fire','Cold','Lightning','Poison','Life','Aether','Chaos'].map(type=>'<div class="boss-inputs">'+field(type+' resistance %','us-r-'+type)+field(type+' resistance reduction (points)','us-rr-'+type)+'</div>').join('')+'<p>Only damage types used by selected attacks require resistance inputs.</p><button type="button" onclick="runUnifiedPreparedScenario()">Calculate partial hypothetical damage</button><div id="usResult" role="status"></div></details>';
}
function summonArmyMarkup(plan){
 const groups=summonArmyGroups(plan.sources);summonArmyOptions=groups;unifiedPreparedPlan=plan;
 const actors=groups.flatMap(g=>g.actors);
 return '<details><summary>Simultaneous summon schedule (experimental)</summary><p>Specify counts for each variant and timing for all selected attacks. Copies of one variant start in sync. Shared reported limits constrain the combined population where unambiguous; unresolved limits do not verify eligibility. Excluded sources, including unlinked item grants, are not simulated.</p>'+(actors.length?groups.map(g=>'<section class="army-card"><strong>'+esc(g.name)+'</strong><p>Shared reported limit: '+esc(String(g.reportedLimit??'Unknown'))+'</p>'+g.actors.map(a=>{const i=actors.indexOf(a);return '<details><summary>'+esc(a.variant)+'</summary><label>Assumed population<input id="sa-'+i+'-count" type="number" min="0" max="1000" value="0" oninput="markSummonPopulationEdited(this)"></label><details><summary>Survival assumptions (for unified damage only)</summary>'+[['Pet health','health'],['Net incoming damage / s','incoming'],['Replacement delay (s)','respawn']].map(([label,key])=>'<label>'+label+'<input id="us-'+i+'-'+key+'" type="number" step="any" oninput="clearSummonArmy()"></label>').join('')+'</details>'+a.actions.map((x,j)=>'<p>'+esc(x.record)+' · raw cooldown '+esc(String(x.cooldown??'Unknown'))+'</p>'+[['Cooldown','cd'],['Action lock','lock'],['First activation','first']].map(([label,key])=>'<label>'+label+' (s)<input id="sa-'+i+'-'+j+'-'+key+'" type="number" step="any" min="0" max="3600" oninput="clearSummonArmy()"></label>').join('')).join('')+'</details>'}).join('')+'</section>').join('')+encounterSuggestionMarkup()+'<label>Window (s)<input id="saHorizon" type="number" min="0.01" max="3600" value="30" oninput="clearSummonArmy()"></label><button onclick="runSummonArmy()">Preview simultaneous starts</button><div id="saResult"></div>'+unifiedInputMarkup():'<p>No linked attack variants available.</p>')+'</details>';
}
function clearSummonArmy(){for(const id of ['saResult','usResult']){const n=el(id);if(n)n.textContent='Inputs changed; calculate again.'}}
function readSummonArmyInputs(read,modifiers){
 return summonArmyOptions.flatMap(g=>g.actors).map((a,i)=>({id:a.id,count:read('sa-'+i+'-count'),actions:a.actions.map((x,j)=>({id:x.id,cooldown:read('sa-'+i+'-'+j+'-cd'),lock:read('sa-'+i+'-'+j+'-lock'),first:read('sa-'+i+'-'+j+'-first'),modifiers}))})).filter(x=>x.count!==0);
}
function runUnifiedPreparedScenario(){
 const n=el('usResult');if(!n||!unifiedPreparedPlan)return;
 const read=id=>{const v=el(id)?.value;return v==null||v.trim()===''?NaN:Number(v)};
 const bonus=read('us-bonus');
 if(!Number.isFinite(bonus)||bonus<0||bonus>10000){n.textContent='Enter an explicit equipment bonus (zero is allowed).';return}
 const inputs=readSummonArmyInputs(read,bonus===0?[]:[{id:'assumed-all-pet',scope:'global pet',kind:'percent',type:'All',value:bonus}]);
 const actors=summonArmyOptions.flatMap(g=>g.actors);
 const lifecycle=inputs.map(v=>{const i=actors.findIndex(a=>a.id===v.id);return {id:v.id,health:read('us-'+i+'-health'),incoming:read('us-'+i+'-incoming'),respawn:read('us-'+i+'-respawn')}});
 const types=['Physical','Pierce','Fire','Cold','Lightning','Poison','Life','Aether','Chaos'];
 const defence={resists:Object.fromEntries(types.map(t=>[t,read('us-r-'+t)])),reduction:Object.fromEntries(types.map(t=>[t,read('us-rr-'+t)])),armour:read('us-armour'),absorption:read('us-absorption')};
 const x=unifiedSummonScenario(unifiedPreparedPlan,inputs,lifecycle,{horizon:read('saHorizon'),health:read('us-health'),defence});
 if(!x){n.textContent='Calculation blocked: check all selected attack ranges, timing, population, survival and required target inputs.';return}
 const y=x.result;
 n.innerHTML='<strong>Partial hypothetical result — not actual DPS</strong><p>Damage dealt: '+y.total.toFixed(1)+' · remaining health: '+y.remaining.toFixed(1)+' · kill time: '+(y.killTime===null?'Not reached':y.killTime.toFixed(2)+' s')+'</p><p>Scheduled starts while alive: '+x.scheduledStarts+' / '+x.baselineStarts+' (full window)</p>'+x.survival.map(v=>'<p>'+esc(v.name+' · '+v.variant)+': '+(v.uptime*100).toFixed(1)+'% assumed uptime</p>').join('')+'<p>'+esc(x.scope)+'</p>';
}
function runSummonArmy(){
 const n=el('saResult');if(!n)return;
 const read=id=>{const v=el(id)?.value;return v==null||v.trim()===''?NaN:Number(v)};
 const inputs=summonArmyOptions.flatMap(g=>g.actors).map((a,i)=>({id:a.id,count:read('sa-'+i+'-count'),actions:a.actions.map((x,j)=>({id:x.id,cooldown:read('sa-'+i+'-'+j+'-cd'),lock:read('sa-'+i+'-'+j+'-lock'),first:read('sa-'+i+'-'+j+'-first')}))})).filter(x=>x.count!==0);
 const r=summonArmySchedule(summonArmyOptions,inputs,read('saHorizon'));
 n.innerHTML=r?'<p>Assumed population: '+r.population+' · hypothetical action starts: '+r.starts+'</p>'+r.rows.map(x=>'<p>'+esc(x.name+' · '+x.variant)+': '+x.count+' creatures, '+x.starts+' starts'+(!x.limitKnown?' (limit unresolved)':'')+'</p>').join('')+'<p>Partial, synchronized schedule only. No damage or actual combat prediction.</p>':'<p>Preview blocked: check population totals, all timing fields and event limits.</p>';
}
function bossCandidateEvidence(model,level){
 if(!model||model.class!=='Monster'||model.effectiveStatsVerified!==false||typeof model.record!=='string'||!model.record)return null;
 const fields=bossLevelPreview(model.fields,level),health=rawEnemyHealthCandidate(model,level);
 return {record:model.record,level,rawHealth:health?.health??null,defenceFields:fields.filter(x=>/^defensive/.test(x.field)),effectiveHealth:null,effectiveDefence:null,difficulty:null,verified:false};
}
function summonAliveAt(at,lifetime,respawn){
 if(lifetime===null)return true;
 const period=lifetime+respawn,phase=at%period,eps=Math.min(lifetime/4,respawn/4,Number.EPSILON*32*Math.max(1,at,period));
 return phase<lifetime-eps||period-phase<=eps;
}
function assumedSummonLifecycle(horizon,health,incoming,respawn){
 // Constant net incoming damage, instantaneous full-health replacement, no healing.
 if(![horizon,health,incoming,respawn].every(Number.isFinite)||horizon<=0||horizon>3600||health<=0||health>1e12||incoming<0||incoming>1e12||respawn<0.01||respawn>3600)return null;
 const lifetime=incoming===0?Infinity:health/incoming,cycle=lifetime+respawn;
 const deaths=incoming===0||lifetime>=horizon?0:Math.ceil((horizon-lifetime)/cycle);
 const replacements=incoming===0?0:Math.max(0,Math.ceil(horizon/cycle)-1);
 const cycles=incoming===0?0:Math.floor(horizon/cycle);
 const aliveSeconds=incoming===0?horizon:cycles*lifetime+Math.min(lifetime,Math.max(0,horizon-cycles*cycle));
 return {lifetime:Number.isFinite(lifetime)?lifetime:null,deaths,replacements,aliveSeconds,uptime:aliveSeconds/horizon,verified:false,assumed:true};
}
function integratedSummonStarts(groups,inputs,horizon,lifecycle){
 const baseline=summonArmySchedule(groups,inputs,horizon);
 if(!baseline||!Array.isArray(lifecycle)||lifecycle.length!==inputs.length)return null;
 const life=new Map(lifecycle.map(x=>[x.id,x]));
 if(life.size!==inputs.length)return null;
 const actors=new Map(groups.flatMap(g=>g.actors).map(a=>[a.id,a]));
 const rows=[];let starts=0;
 for(const v of inputs){
 const l=life.get(v.id),a=actors.get(v.id);
 if(!l||!a)return null;
 const survival=assumedSummonLifecycle(horizon,l.health,l.incoming,l.respawn);
 const schedule=summonRotationScenario(a,v.actions,horizon);
 if(!survival||!schedule)return null;
 const cycle=survival.lifetime===null?null:survival.lifetime+l.respawn;
 const active=schedule.events.filter(e=>summonAliveAt(e.at,survival.lifetime,l.respawn)).length*v.count;
 starts+=active;
 rows.push({id:v.id,name:a.name,variant:a.variant,count:v.count,starts:active,deaths:survival.deaths*v.count,replacements:survival.replacements*v.count,uptime:survival.uptime});
 }
 return {rows,starts,baselineStarts:baseline.starts,damage:null,verified:false,assumed:true,scope:'Synchronized copies; clocks continue during downtime; constant net incoming damage and instantaneous replacements assumed'};
}
function lifecyclePreviewMarkup(){
 return '<details><summary>Survival and resummoning illustration (experimental)</summary><p>Single creature, constant net incoming damage after mitigation, no healing. Replacement occurs after an assumed delay and restores full health. Does not infer boss attacks or actual summon availability.</p>'+[['Health','health'],['Incoming damage per second','incoming'],['Replacement delay (s)','respawn'],['Window (s)','horizon']].map(([label,key])=>'<label>'+label+'<input id="sl-'+key+'" type="number" min="0" step="any" oninput="clearLifecyclePreview()"></label>').join('')+'<button onclick="runLifecyclePreview()">Calculate hypothetical survival</button><div id="slResult"></div></details>';
}
function clearLifecyclePreview(){const n=el('slResult');if(n)n.textContent='Inputs changed; calculate again.'}
function runLifecyclePreview(){
 const n=el('slResult');if(!n)return;
 const read=k=>{const v=el('sl-'+k)?.value;return v==null||v.trim()===''?NaN:Number(v)};
 const x=assumedSummonLifecycle(read('horizon'),read('health'),read('incoming'),read('respawn'));
 n.textContent=x?'Hypothetical deaths: '+x.deaths+' · replacements: '+x.replacements+' · active time: '+(x.uptime*100).toFixed(1)+'% (not observed)':'Enter valid explicit assumptions.';
}
function unifiedSummonScenario(plan,inputs,lifecycle,assumptions){
 if(!Array.isArray(plan?.sources)||!assumptions||!Array.isArray(inputs)||!Array.isArray(lifecycle))return null;
 const {horizon,health,defence}=assumptions;
 if(!defence||!defence.resists||!defence.reduction||!Number.isFinite(health)||health<=0||health>1e15)return null;
 const groups=summonArmyGroups(plan.sources),baseline=integratedSummonStarts(groups,inputs,horizon,lifecycle);
 if(!baseline)return null;
 const sources=[],sourceMap=new Map(),duplicates=new Set();
 for(const x of plan.sources){if(sourceMap.has(x.id))duplicates.add(x.id);else sourceMap.set(x.id,x)}
 const actors=new Map(groups.flatMap(g=>g.actors).map(a=>[a.id,a]));
 for(const v of inputs){
 const a=actors.get(v.id),l=lifecycle.find(x=>x.id===v.id);
 if(!a||!l)return null;
 const rotation=summonRotationScenario(a,v.actions,horizon),survival=assumedSummonLifecycle(horizon,l.health,l.incoming,l.respawn);
 if(!rotation||!survival)return null;
 const cycle=survival.lifetime===null?null:survival.lifetime+l.respawn;
 for(const action of a.actions){
 const raw=sourceMap.get(action.id),specified=v.actions.find(x=>x.id===action.id);
 if(!raw||duplicates.has(action.id)||!specified||!Array.isArray(raw.components)||!raw.components.length||!Array.isArray(specified.modifiers))return null;
 const damage=specified.modifiers.length?creatureEquipmentScenario(raw.components,specified.modifiers):combatComponentScenario(raw.components,[],[],{},0);
 if(!damage||!damage.components.length)return null;
 const schedule=rotation.events.filter(e=>e.id===action.id&&(summonAliveAt(e.at,survival.lifetime,l.respawn))).map(e=>e.at);
 sources.push({id:action.id,count:v.count,schedule,components:damage.components});
 if(sources.length>100)return null;
 }
 }
 const result=combatArmyScenario(sources,defence,horizon,health);
 if(!result||result.status!=='complete hypothetical scenario')return null;
 return {status:'partial hypothetical summon scenario',result,survival:baseline.rows,scheduledStarts:baseline.starts,baselineStarts:baseline.baselineStarts,verified:false,automaticWinner:null,scope:'Selected direct pet attacks only; explicit timing, equipment modifiers, target defences and constant incoming damage. No verified AI, player attacks, procs, healing or automatic buff application.'};
}
function encounterScheduleMarkup(plan){
 const rows=encounterScheduleEvidence(plan.sources),show=v=>v==null?'Unknown':esc(String(v));
 return '<details><summary>Automatic attack scheduling evidence ('+rows.length+')</summary><p>Raw skill cooldown is not attack cadence. Summon limits are not per-variant populations. No schedule or DPS is inferred.</p>'+(rows.length?'<div class="table-scroll"><table><thead><tr><th>Attack source</th><th>Raw cooldown (s)</th><th>Reported limit</th><th>Remaining inputs</th></tr></thead><tbody>'+rows.map(r=>'<tr><td>'+esc(r.name)+'<br><small>'+show(r.variant)+' · '+show(r.record)+'</small></td><td>'+show(r.cooldown)+'</td><td>'+show(r.reportedLimit)+'</td><td>'+esc(r.issues.join('; '))+'</td></tr>').join('')+'</tbody></table></div>':'<p>No eligible raw attack records yet. Resolve summon rank and creature links first.</p>')+'</details>';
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
 const group=el('bossRawLabGroup');if(group)group.open=true;
 const n=el('rawPetLock');if(n){n.closest('details').open=true;n.scrollIntoView({block:'center'});}
}
function prepareAutomaticEncounter(){
 const n=el('autoEncounterResult');if(!n||!autoEncounterPlan)return;
 autoEncounterTarget=el('autoEnemy')?.value||'';if(autoEncounterOverride)autoEncounterDifficulty=el('autoDifficulty')?.value||'';
 const x=encounterAutoPlan(autoEncounterPlan,autoEncounterDisabled,autoEncounterTarget,autoEncounterDifficulty);
 n.innerHTML='<div class="boss-notice"><strong>'+ (x.fullKit?'Full-kit candidate plan':'Partial-kit candidate plan')+'</strong><p>'+x.sources.length+' enabled candidate entries · '+x.eligible+' verified scheduling inputs</p><div class="boss-summary"><div><small>Raw damage ranges</small><strong>'+x.audit.rawDamage+'</strong></div><div><small>Raw timing fields</small><strong>'+x.audit.rawTiming+'</strong></div><div><small>Reported summon limits</small><strong>'+x.audit.reportedPopulation+'</strong></div></div><p>Counts represent candidate entries, not distinct summons or verified inputs.</p><p>Automatic calculation blocked:</p>'+x.blockers.map(b=>'<p>• '+esc(b)+'</p>').join('')+'</div>'+encounterReadinessMarkup(x)+'<details class="boss-settings"><summary>Experimental scheduling and survival tools</summary>'+encounterScheduleMarkup(x)+summonRotationMarkup(x)+summonArmyMarkup(x)+lifecyclePreviewMarkup()+'</details><div class="workspace-actions"><button onclick="openRawEncounterDiagnostics()">Inspect raw summon scenario</button><button onclick="switchBossView(1)">Compare hypothetical loadouts</button></div>'+'<details class="boss-settings"><summary>Experimental proc calculator</summary>'+procExpectationMarkup(x.sources)+'</details>';
 renderSummonRotationInputs();
 const query=el('bossRecordQuery');if(!mobileMode()&&query&&/^[a-zA-Z0-9_ -]{3,48}$/.test(autoEncounterTarget)&&autoEncounterTarget.trim().length>=3){query.value=autoEncounterTarget;query.closest('details').open=true;runBossRecordSearch()}
}
function bossWorkspace(models,evidence){
 const rows=petAutomaticCoverage(models,evidence.ranks),roster=petPopulationRoster(evidence.rows,evidence.kitSkills,evidence.summonGear,evidence.notes,evidence.skeleton),grants=petGrantCoverage(models,evidence.rows),kit=combatKitEvidence(evidence.ranks,evidence.devotions,skillDB,evidence.equipmentTriggers);
 const plan=automaticEncounterSources(rows,roster,grants,kit);
 const missing=['Effective attack timings and rotations','Validated damage scaling and buff activation','Actual boss stats and mitigation rules'];
 if(rows.some(r=>r.status!=='not invested'&&!r.status.startsWith('candidate rank')))missing.push('One or more mastery rank-to-creature mappings');
 if(grants.length)missing.push('Exact equipped item-to-summon linkage');
 if(kit.constellations.length)missing.push('Devotion proc bindings and uptime');
 const rankAudit=cabalistRankAudit(evidence.ranks),agreements=rankAudit.filter(r=>r.candidate!==null).length;
 const readiness='<div class="boss-notice"><strong>Automatic encounter not ready</strong><p>Automatic damage prediction unavailable. Use the synced kit to inspect your build. Encounter calculations are hypothetical, not verified DPS or kill times.</p><p>'+agreements+'/'+rankAudit.length+' rank candidate agreements · 0 independently verified effective ranks</p><details><summary>Why is prediction unavailable?</summary>'+missing.map(x=>'<p>• '+esc(x)+'</p>').join('')+'</details></div>';
 return '<section class="boss-workspace"><div class="boss-head"><div><h2>Boss Encounter</h2><p>Read-only combat evidence and experimental scenarios. No verified automatic DPS, boss kill time or equipment winner.</p></div><span class="boss-pill">Experimental</span></div><div class="boss-tabs" role="tablist" aria-label="Encounter views">'+['Encounter','Compare','Advanced lab'].map((label,i)=>'<button type="button" role="tab" id="bossTab'+i+'" aria-controls="bossView'+i+'" aria-selected="'+(i===0)+'" onclick="switchBossView('+i+')">'+label+'</button>').join('')+'</div><section id="bossView0" role="tabpanel" aria-labelledby="bossTab0"><div class="boss-summary"><div><small>Reported summons</small><strong>'+roster.length+'</strong></div><div><small>Mastery abilities</small><strong>'+kit.abilities.length+'</strong></div><div><small>Constellations</small><strong>'+kit.constellations.length+'</strong></div></div>'+automaticConfigPanel(plan)+readiness+'<h3>3. Inspect synced combat kit</h3><div class="boss-kit">'+roster.map(x=>'<div><strong>'+esc(x.name)+'</strong><small>'+esc(x.source)+(x.capacityUnresolved?' · raw skill limit '+(x.limit??'unknown')+' · '+(x.capacityCandidate?.value!=null?'conditional capacity '+x.capacityCandidate.value+' · ':'')+'final capacity unresolved': ' · reported limit '+(x.limit??'unknown'))+'</small></div>').join('')+'</div><details class="boss-settings"><summary>Summon and rank evidence</summary>'+summonModifierMarkup(roster,evidence.kitSkills,evidence.summonGear,evidence.notes)+combatModifierAuditMarkup(summonModifierLedger(roster,evidence.kitSkills,evidence.summonGear),evidence)+cabalistRankAuditMarkup(evidence.ranks)+ (roster.some(x=>skeletonPopulationNeedsResolution(x.name))?summonArithmeticMarkup(summonModifierLedger(roster,evidence.kitSkills,evidence.summonGear).rows.find(r=>skeletonPopulationNeedsResolution(r.name)),evidence.notes):'')+'</details><details class="boss-settings"><summary>Enemy and source evidence</summary>'+bossRecordPanel()+buildSection('Combat source details',automaticEncounterMarkup(plan))+calibrationCoverageMarkup(plan)+'</details><button class="boss-primary" onclick="switchBossView(1)">Try hypothetical comparison</button></section><section id="bossView1" role="tabpanel" aria-labelledby="bossTab1" hidden>'+bossComparePanel()+'</section><section id="bossView2" role="tabpanel" aria-labelledby="bossTab2" hidden><div class="boss-notice"><strong>Advanced simulation lab</strong><p>Manual assumptions and raw-record experiments only. Results are not verified character performance.</p></div><details class="boss-settings"><summary>Creature, equipment and skill evidence</summary>'+petAutomaticMarkup(models,evidence)+combatKitMarkup({...evidence,preparedKit:kit},skillDB)+petExtraEvidenceMarkup(evidence.extra)+'</details><details class="boss-settings"><summary>Damage and target mitigation calculators</summary>'+petScenarioLab()+bossDefenceLab()+armyEncounterLab()+'</details><details class="boss-settings"><summary>Rotation and multi-actor calculators</summary>'+combatRotationPanel()+rotationDamagePanel()+multiActorPanel()+'</details><details class="boss-settings" id="bossRawLabGroup"><summary>Raw summon scenarios</summary>'+rawPetRotationPanel(plan,evidence.gear,evidence.extra,summonModifierLedger(roster,evidence.kitSkills,evidence.summonGear),evidence.kitSkills)+'</details><details class="boss-settings"><summary>Calibration observations</summary>'+combatCalibrationPanel(plan)+'</details></section></section>';
}
let activeBossView=0;
function switchBossView(i){
 if(!Number.isInteger(i)||i<0||i>2)return;activeBossView=i;
 for(let j=0;j<3;j++){const p=el('bossView'+j),b=el('bossTab'+j);if(p)p.hidden=j!==i;if(b)b.setAttribute('aria-selected',String(j===i))}
 const raw=el('bossRawEvidence');if(raw)raw.hidden=i!==2;
}
function clearBossComparison(){const n=el('bcResult');if(n)n.textContent='Inputs changed; compare again.'}
function bossComparePanel(){
 const input=(id,label,value,min,max,step='1')=>'<label>'+label+'<input id="'+id+'" type="number" value="'+value+'" min="'+min+'" max="'+max+'" step="'+step+'" oninput="clearBossComparison()" onchange="clearBossComparison()"></label>';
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
