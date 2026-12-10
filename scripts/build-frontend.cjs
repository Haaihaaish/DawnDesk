// Assemble the legacy-compatible single-file distribution from source files.
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const shell=read('frontend/shell.html'),css=read('frontend/styles.css'),core=read('frontend/core.js'),combat=read('frontend/combat.js'),farm=read('frontend/farming.js');
const marker='/*__DAWNDESK_COMBAT_SOURCE__*/';
if(core.split(marker).length!==2)throw Error('Invalid combat source marker');
const farmMarker='/*__DAWNDESK_FARM_SOURCE__*/';
if(core.split(farmMarker).length!==2)throw Error('Invalid farming source marker');
const js=core.replace(marker,()=>combat).replace(farmMarker,()=>farm);
for(const marker of ['<!--DAWNDESK_CSS-->','<!--DAWNDESK_JS-->'])if(shell.split(marker).length!==2)throw Error('Invalid shell marker '+marker);
new Function(js);
const html=shell.replace('<!--DAWNDESK_CSS-->',()=>css).replace('<!--DAWNDESK_JS-->',()=>js);
if(Buffer.byteLength(html)>500000)throw Error('Legacy updater compatibility limit exceeded; migrate local updater first');
const target=path.join(root,'index.html');
if(process.argv.includes('--check')){if(fs.readFileSync(target,'utf8')!==html)throw Error('Bundle is stale; run node scripts/build-frontend.cjs');console.log('Frontend bundle matches sources exactly.');}
else{fs.writeFileSync(target,html);console.log('Built frontend bundle.');}
