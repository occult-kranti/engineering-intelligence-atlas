import {readFile,writeFile,mkdir,cp,rm} from 'node:fs/promises';
const assets={};for(const name of ['index.html','app.js','styles.css','yap.html','yap.js'])assets['/'+(name==='index.html'?'':name)]=await readFile('web/'+name,'utf8');
const bridgeSource=await readFile('bridge/donna-bridge.py','utf8');
await rm('dist',{recursive:true,force:true});await mkdir('dist/server',{recursive:true});await mkdir('dist/.openai',{recursive:true});
await writeFile('dist/server/index.js','const ASSETS='+JSON.stringify(assets)+';\n'+'const BRIDGE_DOWNLOAD='+JSON.stringify(bridgeSource)+';\n'+await readFile('worker/bridge.js','utf8')+'\n'+await readFile('worker/index.js','utf8'));
await cp('.openai/hosting.json','dist/.openai/hosting.json');await cp('drizzle','dist/drizzle',{recursive:true});console.log('Built Worker, local assets, and database migrations.');
