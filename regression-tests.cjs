const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const js=html.slice(html.indexOf('<script>')+8,html.lastIndexOf('</script>'));
new Function(js);
function extract(name,next){const a=js.indexOf('function '+name+'('),b=js.indexOf('function '+next+'(',a+1);assert(a>=0&&b>a,name);return js.slice(a,b)}
const portable=new Function(extract('portablePlans','portableCurrentPlans')+'return portablePlans')();
assert.deepEqual(portable({skills:{A:2,B:-1,C:1000},devotions:{X:1,goals:{X:true,Y:true}},farm:{difficulty:'bad',Normal:{Town:true,Fake:true}}},['A','B','C'],['X'],['Town']),{skills:{A:2},devotions:{X:1,goals:{X:true}},farm:{difficulty:'Normal',Normal:{Town:true},Elite:{},Ultimate:{}}});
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
