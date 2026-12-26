import {readFile,writeFile,mkdir,cp,rm} from 'node:fs/promises';
const assemble=async paths=>(await Promise.all(paths.map(p=>readFile(p,'utf8')))).join('\n');
const panelClient=await assemble(['web/panels.js','web/task-detail.js','web/roadmap.js','web/briefs.js','web/references.js']);
const assets={'/shared/atlas.json':await readFile('shared/atlas.json','utf8')};
for(const name of ['index.html','app.js','styles.css','yap.html','yap.js']){
  assets['/'+(name==='index.html'?'':name)]=await readFile('web/'+name,'utf8');
}
if (!assets['/app.js'].includes('wireChats();setupBoards();persist();render();')) throw Error('Cannot find office startup for panel controls.');
assets['/app.js'] = assets['/app.js'].replace('wireChats();setupBoards();persist();render();',()=>panelClient+'\nwireChats();setupBoards();persist();render();');
assets['/styles.css']+='\n'+await assemble(['web/panels.css','web/task-detail.css','web/roadmap.css','web/briefs.css']);
const bridgeSource=await readFile('bridge/donna-bridge.py','utf8');
const routes=await assemble(['worker/bridge.js','worker/panel-roster.js','worker/panel-engine.js','worker/shared-reader.js','worker/notes-server.js','worker/operations.js','worker/office-runs.js','worker/panels.js','worker/panel-api.js','worker/index.js']);
await rm('dist',{recursive:true,force:true});
await mkdir('dist/server',{recursive:true});
await mkdir('dist/.openai',{recursive:true});
await writeFile('dist/server/index.js','const ASSETS='+JSON.stringify(assets)+';\n'+'const BRIDGE_DOWNLOAD='+JSON.stringify(bridgeSource)+';\n'+routes);
await cp('.openai/hosting.json','dist/.openai/hosting.json');
await cp('drizzle','dist/drizzle',{recursive:true});
console.log('Built Worker, panel coordination, local assets and migrations.');
