// DawnDesk isolated goal-based skill investment prototype. No live game integration.
'use strict';
const {skillPlanPreview}=require('./skill-plan-preview.cjs');
function goalPointPlan(graph,snapshot,model,options={},validate=skillPlanPreview){
 const fail=reason=>({ok:false,reason,steps:[]});
 const horizons=[1,3,10,20],goals=["army-size","damage","survival","balanced","bossing","clear-speed"];
 const {goal,horizon,revision}=options;
 if(!horizons.includes(horizon)||!goals.includes(goal))return fail("Unsupported goal or horizon");
 if(typeof validate!=="function")return fail("Legality validator unavailable");
 const locked=options.locked??[];
 const check=validate(graph,snapshot,{}, {revision,locked});
 if(!check.ok)return fail(check.reason);
 // Authentication belongs to the future trusted caller, never an imported verified flag alone.
 if(!model||model.schema!==1||model.verified!==true||model.kind!=="contextual-additive-utility"||model.version!==graph.version||model.graphHash!==graph.evidenceHash||model.revision!==snapshot.revision||!(/^[a-f0-9]{64}$/).test(model.modelHash||"")||model.goal!==goal||typeof model.context!=="string"||!model.context.trim()||model.context.length>500)return fail("Verified contextual utility model required");
 const nodes=[...graph.nodes].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
 const ids=nodes.map(n=>n.id),indices=new Map(ids.map((id,i)=>[id,i])),blocked=new Set(locked);
 if(!model.curves||typeof model.curves!=="object"||Array.isArray(model.curves)||Object.keys(model.curves).length!==ids.length)return fail("Complete explicit utility coverage required");
 const curves=[];
 for(const n of nodes){
   const c=Object.prototype.hasOwnProperty.call(model.curves,n.id)?model.curves[n.id]:null;
   if(!c||c.verified!==true||typeof c.source!=="string"||!c.source.trim()||c.source.length>300||!Array.isArray(c.values)||c.values.length!==n.cap+1)return fail("Missing or incomplete rank utility: "+n.id);
   for(let i=0;i<c.values.length;i++){if(!Object.prototype.hasOwnProperty.call(c.values,i)||!Number.isSafeInteger(c.values[i])||Math.abs(c.values[i])>1000000)return fail("Invalid rank utility: "+n.id);}
   curves.push(c.values);
 }
 const beam=options.beamWidth??64,limit=options.maxTransitions??20000;
 if(!Number.isInteger(beam)||beam<1||beam>128||!Number.isInteger(limit)||limit<1||limit>100000)return fail("Invalid search bounds");
 const cap=Math.min(horizon,snapshot.unspent),start=ids.map(id=>snapshot.ranks[id]);
 const rules=nodes.map(n=>({training:n.kind==="skill"?indices.get(n.training):null,threshold:n.threshold,parents:n.parents.map(p=>[indices.get(p.id),p.rank])}));
 const key=r=>r.join(","),origin={r:start,score:0,spent:0,key:key(start)};
 const better=(a,b)=>b.score-a.score||a.spent-b.spent||(a.key<b.key?-1:a.key>b.key?1:0);
 let frontier=[origin],best=origin,pruned=false,truncated=false,transitions=0,states=1,depthReached=0;
 const checkpoints=[];
 for(let depth=1;depth<=cap;depth++){
   const next=new Map();let stop=false;
   for(const state of frontier){
     for(let i=0;i<nodes.length;i++){
       if(blocked.has(ids[i])||state.r[i]>=nodes[i].cap)continue;
       const rule=rules[i];
       if(rule.training!==null&&(state.r[rule.training]<rule.threshold||rule.parents.some(([j,min])=>state.r[j]<min)))continue;
       if(transitions>=limit){truncated=true;stop=true;break}
       transitions++;
       const r=state.r.slice(),before=r[i];r[i]++;
       const k=key(r);
       if(next.has(k))continue;
       const candidate={r,score:state.score+curves[i][before+1]-curves[i][before],spent:depth,key:k};
       next.set(k,candidate);
       if(better(candidate,best)<0)best=candidate;
     }
     if(stop)break;
   }
   states+=next.size;
   if(!next.size)break;
   const sorted=[...next.values()].sort(better);
   if(sorted.length>beam)pruned=true;
   frontier=sorted.slice(0,beam);
   depthReached=depth;
   checkpoints.push({points:depth,bestUtility:sorted[0].score,states:next.size,partial:pruned||truncated});
   if(stop)break;
 }
 const target=Object.fromEntries(ids.flatMap((id,i)=>best.r[i]!==start[i]?[[id,best.r[i]]]:[]));
 const plan=validate(graph,snapshot,target,{revision,locked,maxActions:cap});
 if(!plan.ok)return fail("Independent final legality check: "+plan.reason);
 const changes=ids.flatMap((id,i)=>best.r[i]!==start[i]?[{id,from:start[i],to:best.r[i],utilityDelta:curves[i][best.r[i]]-curves[i][start[i]],source:model.curves[id].source}]:[]);
 const sum=changes.reduce((s,x)=>s+x.utilityDelta,0);
 if(sum!==best.score||plan.steps.length!==best.spent||plan.steps.some(s=>s.action!=="invest"))return fail("Internal score or point conservation failure");
 return {ok:true,revision,version:graph.version,graphHash:graph.evidenceHash,modelHash:model.modelHash,goal,horizon,available:snapshot.unspent,budget:cap,spent:best.spent,utilityDelta:sum,changes,steps:plan.steps,finalRanks:plan.finalRanks,unspent:plan.unspent,context:model.context,search:{complete:!pruned&&!truncated,pruned,truncated,transitions,states,depthReached,checkpoints},comparison:"Additive utility within supplied verified model only; not DPS, effective stats, or a global game optimum"};
}
function goalPointSelfTest(){
 let count=0;const assert=(v,msg)=>{if(!v)throw Error(msg);count++};
 const t="records/skills/test/training.dbr",a="records/skills/test/a.dbr",b="records/skills/test/b.dbr",c="records/skills/test/c.dbr",hash="a".repeat(64);
 const node=(id,kind,cap,training,threshold,parents)=>({id,kind,cap,training,threshold,parents,refundable:false,verified:true});
 const g={schema:1,version:"fixture",verified:true,evidenceHash:hash,nodes:[node(t,"training",5,null,0,[]),node(a,"skill",3,t,2,[]),node(b,"skill",2,t,4,[{id:a,rank:2}]),node(c,"skill",3,t,2,[])]};
 const s={verified:true,version:g.version,evidenceHash:hash,revision:"r1",unspent:7,refundFunds:0,ranks:{[t]:2,[a]:0,[b]:0,[c]:0}};
 const curve=values=>({verified:true,source:"synthetic utility fixture",values});
 const m={schema:1,verified:true,kind:"contextual-additive-utility",version:g.version,graphHash:hash,revision:s.revision,modelHash:"b".repeat(64),goal:"army-size",context:"synthetic additive fixture",curves:{[t]:curve([0,0,0,0,0,0]),[a]:curve([0,0,0,0]),[b]:curve([0,30,35]),[c]:curve([0,2,4,6])}};
 const o={goal:"army-size",horizon:10,revision:"r1",beamWidth:128};
 const run=(opts=o,model=m,snapshot=s,graph=g)=>goalPointPlan(graph,snapshot,model,opts);
 let p=run();assert(p.ok&&p.search.complete,"complete fixture");assert(p.utilityDelta===37,"unlock route plus secondary investment");assert(p.spent===7&&p.budget===7,"available-point cap");assert(p.steps.filter(x=>x.id===t).length===2,"mastery threshold");assert(p.steps.findIndex(x=>x.id===b)>p.steps.findLastIndex(x=>x.id===a),"parents before child");assert(s.ranks[a]===0,"no mutation");
 p=run({...o,horizon:1});assert(p.ok&&p.utilityDelta===2&&p.changes[0].id===c,"one-point goal");
 p=run({...o,horizon:3});assert(p.ok&&p.utilityDelta===6,"three-point goal");
 p=run({...o,horizon:20});assert(p.ok&&p.budget===7,"twenty-point bound");
 assert(!run({...o,revision:"stale"}).ok,"stale snapshot");
 assert(!run(o,{...m,revision:"stale"}).ok,"stale model");
 assert(!run(o,{...m,verified:false}).ok,"unverified model");
 assert(!run(o,{...m,goal:"damage"}).ok,"wrong goal");
 assert(!run(o,{...m,graphHash:"c".repeat(64)}).ok,"graph mismatch");
 assert(!run(o,{...m,curves:{...m.curves,[a]:curve([0,0,0])}}).ok,"missing rank");
 const sparse=[0,,0,0];assert(!run(o,{...m,curves:{...m.curves,[a]:curve(sparse)}}).ok,"sparse curve");
 assert(!run(o,{...m,curves:{...m.curves,[a]:curve([0,Infinity,0,0])}}).ok,"nonfinite");
 assert(!run({...o,locked:["unknown"]}).ok,"invalid lock");
 p=run({...o,locked:[a]});assert(p.ok&&p.utilityDelta===6&&!p.changes.some(x=>x.id===a||x.id===b),"protected prerequisite");
 p=run({...o,beamWidth:1});assert(p.ok&&p.search.pruned&&!p.search.complete,"beam disclosure");
 p=run({...o,maxTransitions:1});assert(p.ok&&p.search.truncated&&!p.search.complete,"limit disclosure");
 p=run(o,m,{...s,unspent:0});assert(p.ok&&p.spent===0&&p.utilityDelta===0,"zero points");
 const neg={...m,curves:{...m.curves,[b]:curve([0,-1,-2]),[c]:curve([0,-1,-2,-3])}};
 p=run(o,neg);assert(p.ok&&p.spent===0,"keep build if no positive utility");
 assert(JSON.stringify(run())===JSON.stringify(run()),"determinism");
 // Independent exhaustive enumeration of all final ranks on small fixtures.
 for(let seed=0;seed<30;seed++){
   const curves=Object.fromEntries(g.nodes.map((n,j)=>[n.id,curve(Array.from({length:n.cap+1},(_,k)=>k===0?0:((seed+3)*(j+2)*(k+7)%19)-9))]));
   const model={...m,curves};
   for(const horizon of [1,3,10,20]){
     let best=0,minSpent=0;const max=Math.min(horizon,s.unspent);
     for(let tr=2;tr<=5;tr++)for(let ar=0;ar<=3;ar++)for(let br=0;br<=2;br++)for(let cr=0;cr<=3;cr++){
       const used=tr-2+ar+br+cr;if(used>max||br>0&&(tr<4||ar<2))continue;
       const value=curves[t].values[tr]-curves[t].values[2]+curves[a].values[ar]+curves[b].values[br]+curves[c].values[cr];
       if(value>best||value===best&&used<minSpent){best=value;minSpent=used}
     }
     const r=run({...o,horizon},model);
     assert(r.ok&&r.search.complete&&r.utilityDelta===best&&r.spent===minSpent,"exhaustive optimum under model");
   }
 }
 return count;
}
module.exports={goalPointPlan,goalPointSelfTest};
if(require.main===module)console.log(goalPointSelfTest()+' goal-planning assertions passed');
