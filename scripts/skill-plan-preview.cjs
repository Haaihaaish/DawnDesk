// DawnDesk Batch 23.3/23.4 isolated evidence-gated planning engine.
// Synthetic test fixtures only. No game data, live UI, or save writes.
'use strict';
function skillPlanPreview(graph, snapshot, target, options={}) {
  // Caller MUST authenticate evidence and snapshot provenance before invocation.
  // This pure engine is intentionally not wired to raw discovery or live UI.
  const reject=(reason)=>({ok:false,reason,steps:[]});
  const int=(x,max=1000)=>Number.isSafeInteger(x)&&x>=0&&x<=max;
  const obj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
  const exactKeys=(x,ids)=>obj(x)&&Object.keys(x).length===ids.length&&ids.every(id=>Object.prototype.hasOwnProperty.call(x,id));
  const validId=id=>typeof id==="string"&&/^records\/skills\/[a-z0-9_./-]+\.dbr$/.test(id)&&!id.split("/").some(x=>x===".."||x==="."||!x);
  if(!graph||graph.schema!==1||graph.verified!==true||typeof graph.version!=="string"||!graph.version||!/^[a-f0-9]{64}$/.test(graph.evidenceHash||"")||!Array.isArray(graph.nodes)||graph.nodes.length<1||graph.nodes.length>400)return reject("Verified complete graph required");
  if(!snapshot||snapshot.verified!==true||snapshot.version!==graph.version||snapshot.evidenceHash!==graph.evidenceHash||typeof snapshot.revision!=="string"||!snapshot.revision||snapshot.revision!==options.revision||!int(snapshot.unspent)||!int(snapshot.refundFunds,Number.MAX_SAFE_INTEGER))return reject("Verified matching current hard-point snapshot required");
  if(!obj(target)||!Array.isArray(options.locked??[]))return reject("Invalid target or locks");
  const nodes=new Map();
  for(const n of graph.nodes){
    if(!n||!validId(n.id)||nodes.has(n.id)||!["training","skill"].includes(n.kind)||!int(n.cap,100)||n.cap===0||n.verified!==true||typeof n.refundable!=="boolean"||!Array.isArray(n.parents)||n.parents.length>32||!int(n.threshold,100))return reject("Incomplete or duplicate node");
    if(n.kind==="training"&&(n.training!==null||n.threshold!==0||n.parents.length!==0))return reject("Invalid mastery training node");
    if(n.kind==="skill"&&!validId(n.training))return reject("Missing mastery training identity");
    const parents=new Set();
    for(const p of n.parents){if(!p||!validId(p.id)||p.id===n.id||parents.has(p.id)||!int(p.rank,100)||p.rank===0)return reject("Invalid parent requirement");parents.add(p.id)}
    if(n.refundable&&(!Array.isArray(n.refundCosts)||n.refundCosts.length!==n.cap||!Array.from(n.refundCosts).every(c=>int(c,Number.MAX_SAFE_INTEGER))))return reject("Verified rank-specific refund costs required");
    nodes.set(n.id,n);
  }
  const ids=[...nodes.keys()].sort();
  for(const n of nodes.values()){
    if(n.kind==="skill"&&(nodes.get(n.training)?.kind!=="training"||n.threshold>nodes.get(n.training).cap))return reject("Invalid mastery threshold");
    for(const p of n.parents){const parent=nodes.get(p.id);if(!parent||parent.kind!=="skill"||parent.training!==n.training||p.rank>parent.cap)return reject("Unknown or invalid parent");}
  }
  const visiting=new Set(),done=new Set();
  function visit(id){if(visiting.has(id))return false;if(done.has(id))return true;visiting.add(id);for(const p of nodes.get(id).parents)if(!visit(p.id))return false;visiting.delete(id);done.add(id);return true}
  if(!ids.every(visit))return reject("Cyclic prerequisites");
  if(!exactKeys(snapshot.ranks,ids)||!ids.every(id=>int(snapshot.ranks[id],nodes.get(id).cap)))return reject("Complete explicit saved hard ranks required");
  if(Object.keys(target).some(id=>!nodes.has(id)||!int(target[id],nodes.get(id).cap)))return reject("Unknown or out-of-cap target");
  const locked=new Set(options.locked??[]);
  if([...locked].some(id=>!nodes.has(id)))return reject("Unknown protected skill");
  const start={...snapshot.ranks},desired={...start,...target},ranks={...start};
  if([...locked].some(id=>desired[id]!==start[id]))return reject("Protected skill would change");
  const legal=r=>ids.every(id=>{const n=nodes.get(id);return r[id]===0||n.kind==="training"||(r[n.training]>=n.threshold&&n.parents.every(p=>r[p.id]>=p.rank))});
  if(!legal(start))return reject("Current snapshot violates verified graph");
  if(!legal(desired))return reject("Target violates mastery or parent requirements");
  const sum=r=>ids.reduce((s,id)=>s+r[id],0);
  const total=sum(start)+snapshot.unspent;
  if(sum(desired)>total)return reject("Insufficient point budget");
  let budget=snapshot.unspent,funds=snapshot.refundFunds;const steps=[];
  const maxActions=options.maxActions??2000;
  if(!int(maxActions,2000))return reject("Invalid action limit");
  const refunds=ids.reduce((a,id)=>a+Math.max(0,start[id]-desired[id]),0);
  const spends=ids.reduce((a,id)=>a+Math.max(0,desired[id]-start[id]),0);
  if(refunds+spends>maxActions)return reject("Action limit exceeded");
  if(refunds&&options.allowRefund!==true)return reject("Refunds not authorised for preview");
  // Only an explicitly verified fixed schedule is supported, not escalating/global costs.
  if(refunds&&graph.refundCostModel!=="verified-fixed-per-rank")return reject("Refund cost model unresolved");
  while(ids.some(id=>ranks[id]>desired[id])){
    let moved=false;
    for(const id of ids){
      if(ranks[id]<=desired[id])continue;
      const n=nodes.get(id);
      if(!n.refundable||locked.has(id))continue;
      const before=ranks[id],cost=n.refundCosts[before-1];
      if(cost>funds)continue;
      ranks[id]--;
      if(!legal(ranks)){ranks[id]++;continue}
      funds-=cost;budget++;
      steps.push({action:"refund",id,before,after:ranks[id],cost,unspent:budget});moved=true;break;
    }
    if(!moved)return reject("No legal affordable refund sequence");
  }
  while(ids.some(id=>ranks[id]<desired[id])){
    let moved=false;
    for(const id of ids){
      if(ranks[id]>=desired[id]||budget===0||locked.has(id))continue;
      const before=ranks[id];ranks[id]++;
      if(!legal(ranks)){ranks[id]--;continue}
      budget--;steps.push({action:"invest",id,before,after:ranks[id],cost:0,unspent:budget});moved=true;break;
    }
    if(!moved)return reject("No legal investment sequence");
  }
  if(sum(ranks)+budget!==total||!ids.every(id=>ranks[id]===desired[id]))return reject("Internal point conservation failure");
  return {ok:true,revision:snapshot.revision,version:graph.version,evidenceHash:graph.evidenceHash,steps,finalRanks:ranks,unspent:budget,refundCost:snapshot.refundFunds-funds,remainingFunds:funds,comparison:"Explicit target only; no inferred damage or optimality"};
}
function skillPlanSelfTest(){
  let count=0;const check=(condition,label)=>{if(!condition)throw Error(label);count++};
  const t="records/skills/test/training.dbr",a="records/skills/test/a.dbr",b="records/skills/test/b.dbr",c="records/skills/test/c.dbr",hash="a".repeat(64);
  const node=(id,kind,cap,training,threshold,parents,refundable=true)=>({id,kind,cap,training,threshold,parents,refundable,verified:true,refundCosts:Array(cap).fill(10)});
  const graph={schema:1,verified:true,version:"synthetic-only",evidenceHash:hash,refundCostModel:"verified-fixed-per-rank",nodes:[node(t,"training",10,null,0,[],false),node(a,"skill",5,t,2,[]),node(b,"skill",5,t,4,[{id:a,rank:2}]),node(c,"skill",5,t,2,[])]};
  const snap={verified:true,version:graph.version,evidenceHash:hash,revision:"r1",unspent:5,refundFunds:100,ranks:{[t]:2,[a]:0,[b]:0,[c]:0}};
  const opt={revision:"r1"};
  const run=(target,opts=opt,g=graph,s=snap)=>skillPlanPreview(g,s,target,opts);
  let p=run({[t]:4,[a]:2,[b]:1});check(p.ok,"legal first ranks");check(p.steps.length===5,"five points");check(p.steps.at(-1).id===b,"parent before modifier");check(p.unspent===0,"budget conserved");check(snap.ranks[t]===2,"no mutation");
  check(!run({[a]:1,[b]:1}).ok,"threshold and parent");
  check(!run({[t]:4,[a]:1,[b]:1}).ok,"parent rank");
  check(!run({[a]:6}).ok,"cap");
  check(!run({[a]:5,[c]:1}).ok,"budget");
  check(!run({[a]:1},{revision:"old"}).ok,"stale revision");
  check(!run({[a]:1},opt,{...graph,verified:false}).ok,"unverified");
  check(!run({[a]:1},opt,graph,{...snap,version:"other"}).ok,"version");
  check(!run({[a]:1},opt,graph,{...snap,ranks:{[t]:2,[a]:0,[b]:0}}).ok,"missing hard rank");
  check(!run({[a]:1},{...opt,locked:[a]}).ok,"lock");
  check(!run({[a]:1},{...opt,maxActions:0}).ok,"action limit");
  check(!run({[a]:1},opt,{...graph,nodes:[...graph.nodes,graph.nodes[1]]}).ok,"duplicate");
  check(!run({[a]:1},opt,{...graph,nodes:graph.nodes.map(n=>n.id===a?{...n,refundCosts:Array(n.cap)}:n)}).ok,"sparse refund costs");
  check(!run({[a]:1},opt,{...graph,nodes:graph.nodes.map(n=>n.id===a?{...n,parents:[{id:b,rank:1}]}:n)}).ok,"cycle");
  const invested={...snap,unspent:0,ranks:{[t]:4,[a]:2,[b]:1,[c]:0}};
  p=run({[a]:0,[b]:0,[c]:3},{...opt,allowRefund:true},graph,invested);
  check(p.ok,"respec");check(p.steps[0].id===b,"dependent refund first");check(p.steps.filter(x=>x.action==="refund").length===3,"refund count");check(p.refundCost===30,"cost");check(p.unspent===0,"conservation");
  check(!run({[a]:0,[b]:0},opt,graph,invested).ok,"refund consent");
  check(!run({[a]:0,[b]:0},{...opt,allowRefund:true},graph,{...invested,refundFunds:9}).ok,"funds");
  check(!run({[a]:0,[b]:0},{...opt,allowRefund:true},{...graph,refundCostModel:"unknown"},invested).ok,"unknown costs");
  check(!run({[t]:3,[b]:0},{...opt,allowRefund:true},graph,invested).ok,"training refund forbidden");
  check(!run({[a]:0,[b]:0},{...opt,allowRefund:true,locked:[b]},graph,invested).ok,"protected refund");
  check(run({}).ok,"keep current");
  // Exhaustive small goal grid: every accepted intermediate state must remain legal and conserve points.
  for(let tr=2;tr<=5;tr++)for(let ar=0;ar<=3;ar++)for(let br=0;br<=2;br++)for(let cr=0;cr<=3;cr++){
    const desired={[t]:tr,[a]:ar,[b]:br,[c]:cr},result=run(desired);
    const expected=(br===0||(tr>=4&&ar>=2))&&tr+ar+br+cr<=7;
    check(result.ok===expected,"exhaustive reachability");
    if(result.ok){const ranks={...snap.ranks};let left=snap.unspent;for(const step of result.steps){ranks[step.id]=step.after;left--;check((ranks[b]===0||(ranks[t]>=4&&ranks[a]>=2))&&left>=0,"intermediate state");}check(left===result.unspent,"remaining points");}
  }
  return count;
}
module.exports={skillPlanPreview,skillPlanSelfTest};
if(require.main===module)console.log(skillPlanSelfTest()+' isolated skill planning assertions passed');
