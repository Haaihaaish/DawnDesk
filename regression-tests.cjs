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
