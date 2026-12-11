// DawnDesk isolated explicit respec comparison against the no-refund baseline.
'use strict';
const {skillPlanPreview}=require('./skill-plan-preview.cjs');
const {goalPointPlan}=require('./skill-goal-plan.cjs');
function compareRespecTargets(graph,snapshot,model,targets,options={}){
 const fail=reason=>({ok:false,reason,candidates:[]});
 if(!Array.isArray(targets)||targets.length>100)return fail("At most 100 explicit respec targets required");
 if(options.allowRefund!==true)return fail("Explicit refund preview consent required");
 const baseline=goalPointPlan(graph,snapshot,model,options);
 if(!baseline.ok)return fail(baseline.reason);
 const maxRefunds=options.maxRefunds??20,maxCost=options.maxCost??snapshot.refundFunds;
 if(!Number.isSafeInteger(maxRefunds)||maxRefunds<0||maxRefunds>100||!Number.isSafeInteger(maxCost)||maxCost<0)return fail("Invalid refund limits");
 const seen=new Set(),out=[],ids=graph.nodes.map(n=>n.id).sort();
 const reject=(label,reason)=>out.push({label,ok:false,reason});
 for(const entry of targets){
   if(!entry||typeof entry.label!=="string"||!entry.label.trim()||entry.label.length>120||seen.has(entry.label)||!entry.ranks||typeof entry.ranks!=="object"||Array.isArray(entry.ranks))return fail("Invalid or duplicate target label");
   seen.add(entry.label);
   const plan=skillPlanPreview(graph,snapshot,entry.ranks,{revision:options.revision,locked:options.locked??[],allowRefund:true,maxActions:2*maxRefunds+options.horizon});
   if(!plan.ok){reject(entry.label,plan.reason);continue}
   const refundCount=plan.steps.filter(x=>x.action==="refund").length,investCount=plan.steps.length-refundCount;
   // Same net new-point budget as the no-refund comparator, plus recycled points.
   if(refundCount>maxRefunds||investCount>baseline.budget+refundCount||plan.refundCost>maxCost){reject(entry.label,"Requested preview budget exceeded");continue}
   const changes=ids.flatMap(id=>{const from=snapshot.ranks[id],to=plan.finalRanks[id];return from===to?[]:[{id,from,to,utilityDelta:model.curves[id].values[to]-model.curves[id].values[from],source:model.curves[id].source}]});
   const utilityDelta=changes.reduce((sum,x)=>sum+x.utilityDelta,0);
   out.push({label:entry.label,ok:true,utilityDelta,relativeToNoRefund:utilityDelta-baseline.utilityDelta,refundCount,investCount,refundCost:plan.refundCost,unspent:plan.unspent,changes,steps:plan.steps,finalRanks:plan.finalRanks});
 }
 const ranked=out.filter(x=>x.ok).sort((a,b)=>b.utilityDelta-a.utilityDelta||a.refundCost-b.refundCost||a.refundCount-b.refundCount||(a.label<b.label?-1:a.label>b.label?1:0));
 const top=ranked[0]??null;
 let verdict="No tested respec improves the no-refund baseline within the supplied model";
 if(top&&top.relativeToNoRefund>0)verdict=baseline.search.complete?"A tested respec exceeds the complete no-refund search within the supplied model":"A tested respec exceeds the bounded no-refund result; better no-refund plans may exist";
 return {ok:true,revision:snapshot.revision,goal:baseline.goal,modelHash:baseline.modelHash,horizon:baseline.horizon,baseline,candidates:out,rankedLabels:ranked.map(x=>x.label),bestTestedLabel:top&&top.relativeToNoRefund>0?top.label:null,verdict,scope:"Explicit submitted targets only, not a global respec search or actual combat prediction"};
}
function respecCompareSelfTest(){
 let count=0;const assert=(v,m)=>{if(!v)throw Error(m);count++};
 const t="records/skills/test/training.dbr",a="records/skills/test/a.dbr",b="records/skills/test/b.dbr",c="records/skills/test/c.dbr",hash="a".repeat(64);
 const n=(id,kind,cap,training,threshold,parents,refundable)=>({id,kind,cap,training,threshold,parents,refundable,verified:true,refundCosts:Array(cap).fill(10)});
 const g={schema:1,version:"fixture",verified:true,evidenceHash:hash,refundCostModel:"verified-fixed-per-rank",nodes:[n(t,"training",5,null,0,[],false),n(a,"skill",3,t,2,[],true),n(b,"skill",2,t,4,[{id:a,rank:2}],true),n(c,"skill",3,t,2,[],true)]};
 const s={verified:true,version:g.version,evidenceHash:hash,revision:"r1",unspent:1,refundFunds:100,ranks:{[t]:4,[a]:2,[b]:1,[c]:0}};
 const cv=values=>({verified:true,source:"synthetic utility fixture",values});
 const m={schema:1,verified:true,kind:"contextual-additive-utility",version:g.version,graphHash:hash,revision:s.revision,modelHash:"b".repeat(64),goal:"damage",context:"fixture only",curves:{[t]:cv([0,0,0,0,0,0]),[a]:cv([0,1,2,3]),[b]:cv([0,2,4]),[c]:cv([0,5,10,15])}};
 const o={goal:"damage",horizon:1,revision:"r1",allowRefund:true};
 const targets=[{label:"Swap army",ranks:{[a]:0,[b]:0,[c]:3}},{label:"Illegal",ranks:{[a]:0}},{label:"No change",ranks:{}},{label:"Spend only",ranks:{[c]:1}}];
 const run=(x=targets,opt=o,snap=s,model=m,graph=g)=>compareRespecTargets(graph,snap,model,x,opt);
 let p=run();assert(p.ok,"comparison");assert(p.baseline.utilityDelta===5,"no-refund baseline");assert(p.bestTestedLabel==="Swap army","candidate exceeds baseline");assert(p.candidates[0].utilityDelta===11,"net gain includes losses");assert(p.candidates[0].relativeToNoRefund===6,"relative gain");assert(p.candidates[0].refundCost===30,"cost");assert(p.candidates[0].steps[0].id===b,"dependent refund first");assert(p.candidates[0].unspent===1,"recycled budget");assert(!p.candidates[1].ok,"illegal target");assert(p.candidates[2].utilityDelta===0,"keep baseline");assert(p.candidates[3].relativeToNoRefund===0,"same as baseline");assert(s.ranks[b]===1,"immutable");
 assert(!run(targets,{...o,allowRefund:false}).ok,"refund consent");
 assert(!run(targets,{...o,revision:"stale"}).ok,"stale");
 assert(!run([...targets,targets[0]]).ok,"duplicate label");
 assert(!run(targets,{...o,maxRefunds:-1}).ok,"invalid bounds");
 assert(!run(targets,{...o,maxCost:20}).candidates[0].ok,"cost ceiling");
 assert(!run(targets,{...o,maxRefunds:2}).candidates[0].ok,"refund ceiling");
 assert(run(targets,{...o,maxRefunds:3}).candidates[0].ok,"exact refund ceiling allows recycled investments");
 assert(!run(targets,{...o,locked:[b]}).candidates[0].ok,"protected dependency");
 assert(run(targets,{...o,maxTransitions:1}).verdict.includes("bounded"),"bounded baseline caveat");
 assert(run(targets.slice(1)).bestTestedLabel===null,"no better candidate");
 assert(!run(targets,o,s,{...m,verified:false}).ok,"unverified utility");
 assert(!run(targets,o,{...s,refundFunds:9}).candidates[0].ok,"insufficient funds");
 assert(!run(targets,o,s,m,{...g,refundCostModel:"unknown"}).candidates[0].ok,"unverified cost");
 assert(run([],o).ok,"empty candidate set");
 assert(JSON.stringify(run())===JSON.stringify(run()),"determinism");
 return count;
}
module.exports={compareRespecTargets,respecCompareSelfTest};
if(require.main===module)console.log(respecCompareSelfTest()+' respec comparison assertions passed');
