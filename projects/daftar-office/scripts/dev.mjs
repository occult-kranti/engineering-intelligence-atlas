import http from 'node:http';
import {readFileSync,mkdirSync,readdirSync,statSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {database} from './d1-local.mjs';
mkdirSync('.sites-runtime',{recursive:true});
const DB=database('.sites-runtime/preview.sqlite');
const tables=['workspaces','bridge_jobs','panel_boards','office_runs'];
const applyMigrations=()=>readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort().forEach((path,i)=>{
 if(!DB._db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(tables[i]))DB._db.exec(readFileSync('drizzle/'+path,'utf8'));
});
applyMigrations();
const server=http.createServer(async(req,res)=>{try{
 const bundle=process.cwd()+'/dist/server/index.js';
 const current=await import(pathToFileURL(bundle).href+'?v='+statSync(bundle).mtimeMs);
 const chunks=[];for await(const c of req)chunks.push(c);
 const headers=new Headers(req.headers);
 headers.set('oai-authenticated-user-id','preview-owner');
 headers.set('oai-authenticated-user-email','preview@sites.test');
 const origin='http://'+req.headers.host;
 const request=new Request(origin+req.url,{method:req.method,headers,body:['GET','HEAD'].includes(req.method)?undefined:Buffer.concat(chunks)});
 const response=await current.default.fetch(request,{DB},{});
 res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()))
}catch{res.writeHead(500);res.end('{"error":"Preview server error. Build before previewing."}') }});
server.listen(Number(process.argv[process.argv.indexOf('--port')+1])||Number(process.env.PORT)||3000,'0.0.0.0');
