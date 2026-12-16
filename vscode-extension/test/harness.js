"use strict";
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),{createRequire}=require('node:module');
const ROOT=path.resolve(__dirname,'..');
const cloud={kind:'cloud',url:'https://synthetic.invalid',deviceToken:'synthetic-device-token-0123456789012345'};
const runtime={kind:'runtime',url:'http://127.0.0.1:8788',controlToken:'synthetic-runtime-token-0123456789012345'};
const desktop={kind:'desktop',url:'http://127.0.0.1:6001',cookie:'atlas_session='+'a'.repeat(64)};
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
const flush=async(n=3)=>{for(let i=0;i<n;i++)await new Promise(setImmediate);};
const snapshot=()=>({activeCompanyId:'a',companies:[{id:'a',name:'Synthetic A',assistantId:'assistant-a'},{id:'b',name:'Synthetic B',assistantId:'assistant-b'}],offices:[{id:'oa',companyId:'a',name:'Office A',assistantId:'assistant-oa'}],departments:[],employees:[{id:'donna',kind:'assistant',name:'Donna',status:'active',companyId:null,officeId:null,departmentId:null},{id:'assistant-a',kind:'assistant',name:'Coordinator A',status:'active',companyId:'a',officeId:null,departmentId:null},{id:'e-a',kind:'specialist',name:'Worker A',role:'Reviewer',status:'active',companyId:'a',officeId:'oa',departmentId:null}],jobs:[],chatThreads:[],goals:[],decisionPanels:[],portfolio:{roadmap:[],groups:[]},authority:{grants:[]}});
function createExtension(options={}){
 const metrics={calls:{},timerCount:0,listenerCount:0,postAfterDispose:0,postCount:0,disposedStatusWrites:0};
 const calls=[],messages=[],registered=new Map(),timers=new Map();let provider,currentView,seq=0;
 const record=(type,...args)=>{metrics.calls[type]=(metrics.calls[type]||0)+1;if(options.captureCalls!==false){calls.push([type,...args]);if(calls.length>128)calls.shift();}};
 const state={secret:options.connection===null?undefined:JSON.stringify(options.connection||cloud)};
 const inputs=[...(options.inputs||[])];
 function emitter(){const listeners=new Set();return {on(fn){listeners.add(fn);metrics.listenerCount++;let disposed=false;return {dispose(){if(!disposed){disposed=true;if(listeners.delete(fn))metrics.listenerCount--;}}};},async fire(value){for(const fn of [...listeners])await fn(value);},clear(){metrics.listenerCount-=listeners.size;listeners.clear();},get size(){return listeners.size;}};}
 class Client{
  constructor(c){this.connection=c;record('client',c.kind,c.url);}
  async snapshot(){record('snapshot',this.connection.url);return options.snapshot?options.snapshot(this.connection):{snapshot:snapshot(),revision:7};}
  async chatHistory(id){record('history',id);return options.history?options.history(id,this.connection):{messages:[]};}
  async chat(id,content,requestId){record('chat',id,content,requestId,this.connection.url);return options.chat?options.chat(id,content,requestId,this.connection):{reply:'Synthetic response'};}
  async command(command){record('command',command);return options.command?options.command(command):{queued:true};}
  async creative(operation,input){record('creative',operation,input);return options.creative?options.creative(operation,input):{companyId:input.companyId,configured:false,tools:[],projects:[],eligibleEmployees:[],assignments:[],jobs:[],limits:{}};}
  dispose(){record('clientDispose');}
  static async connectCloud(url,raw){record('connectCloud',url);return options.connectCloud?options.connectCloud(url,raw):{...cloud,url};}
  static async connectDesktop(raw){record('connectDesktop');return options.connectDesktop?options.connectDesktop(raw):desktop;}
  static async connectRuntime(url,token){record('connectRuntime',url);return options.connectRuntime?options.connectRuntime(url,token):{kind:'runtime',url,controlToken:token};}
 }
 const noOp=()=>({dispose(){}});
 const vscode={StatusBarAlignment:{Left:0},ConfigurationTarget:{Global:1},Uri:{joinPath:(base,...parts)=>path.join(base,...parts),parse:v=>v},env:{openExternal:async value=>{record('external',value);return true;}},commands:{registerCommand:(id,fn)=>{registered.set(id,fn);return {dispose(){registered.delete(id);}};},executeCommand:async()=>{}},workspace:{isTrusted:options.trusted!==false,getConfiguration:()=>({get:()=>'',update:async()=>{}}),openTextDocument:async document=>{record('document',document);return options.openDocument?options.openDocument(document):document;}},window:{createStatusBarItem:()=>({show(){},dispose(){}}),registerWebviewViewProvider:(_id,value)=>{provider=value;return noOp();},showErrorMessage:message=>record('error',message),showInformationMessage:async message=>{record('information',message);return undefined;},showWarningMessage:async()=>undefined,showTextDocument:async document=>{record('showDocument',document);if(options.showDocument)await options.showDocument(document);},showQuickPick:options.pick|| (async()=>undefined),showInputBox:options.input|| (async()=>inputs.shift())}};
 const source=path.join(ROOT,'src/extension.js'),rq=createRequire(source);
 class RealClient extends rq('./client').AtlasClient {constructor(c){super(c,options.realFetch);record('client',c.kind,c.url);}dispose(){record('clientDispose');super.dispose();}}
 const sandbox={require:id=>id==='vscode'?vscode:id==='./client'?{...rq('./client'),AtlasClient:options.realFetch?RealClient:Client}:rq(id),module:{exports:{}},Buffer,AbortController,AbortSignal,setInterval:fn=>{const id=++seq;timers.set(id,fn);metrics.timerCount=timers.size;return id;},clearInterval:id=>{timers.delete(id);metrics.timerCount=timers.size;}};
 vm.runInNewContext(fs.readFileSync(source,'utf8'),sandbox,{filename:source,timeout:1000});
 const context={extensionUri:'/synthetic/extension',subscriptions:[],globalState:{get:()=> 'a',update:async()=>{}},secrets:{get:async()=>options.getSecret?options.getSecret():state.secret,store:async(_key,value)=>{record('store');if(options.store)await options.store(value);state.secret=value;},delete:async()=>{record('delete');if(options.deleteSecret)await options.deleteSecret();state.secret=undefined;}}};
 sandbox.module.exports.activate(context);
 function resolveView(){const received=emitter(),visibility=emitter(),disposeEvent=emitter();let disposed=false;
  const v={visible:true,onDidChangeVisibility:fn=>visibility.on(fn),onDidDispose:fn=>disposeEvent.on(fn),webview:{cspSource:'vscode-test',asWebviewUri:v=>v,onDidReceiveMessage:fn=>received.on(fn),postMessage:async m=>{metrics.postCount++;if(disposed)metrics.postAfterDispose++;if(options.captureMessages!==false){messages.push(m);if(messages.length>128)messages.shift();}return !disposed;}},send:m=>received.fire(m),async dispose(){disposed=true;await disposeEvent.fire();received.clear();visibility.clear();disposeEvent.clear();},get disposed(){return disposed;}};
  currentView=v;provider.resolveWebviewView(v);return v;
 }
 resolveView();
 return {metrics,calls,messages,registered,state,context,vscode,resolveView,get view(){return currentView;},send:m=>currentView.send(m),run:id=>registered.get(id)(),tick:async()=>{for(const fn of timers.values())fn();await flush();},async dispose(){await currentView.dispose();for(const item of context.subscriptions)item.dispose();},lastState:()=>messages.filter(m=>m.type==='state').at(-1)};
}
function createWebview(options={}){
 const elements=new Map(),metrics={created:0,innerHtmlAssignments:0,stateWrites:0},messages=[];let listener,lastState=options.saved||{};
 class Element{
  constructor(tag='div'){metrics.created++;this.tag=tag;this.children=[];this.value='';this.disabled=false;this.dataset={};this.textContent='';const classes=new Set();this.classList={contains:x=>classes.has(x),toggle:(x,on)=>on?classes.add(x):classes.delete(x)};}
  append(...children){this.children.push(...children);}replaceChildren(...children){this.children=children;}setAttribute(name,value){this[name]=value;}focus(){}requestSubmit(){return this.onsubmit?.({preventDefault(){}});}set innerHTML(v){metrics.innerHtmlAssignments++;throw new Error('Unexpected innerHTML write');}
 }
 const get=id=>{if(!elements.has(id))elements.set(id,new Element());return elements.get(id);};
 const document={getElementById:get,createElement:tag=>new Element(tag),querySelectorAll:selector=>selector.includes('form button')?[get('send'),get('panel'),get('manage-team'),get('creative-tools')]:[]};
 const source=path.join(ROOT,'media/office.js');
 vm.runInNewContext(fs.readFileSync(source,'utf8'),{document,window:{addEventListener:(_event,fn)=>{listener=fn;}},TextEncoder,TextDecoder,acquireVsCodeApi:()=>({postMessage:m=>{messages.push(m);if(messages.length>128)messages.shift();},getState:()=>lastState,setState:s=>{metrics.stateWrites++;lastState=JSON.parse(JSON.stringify(s));}})},{filename:source,timeout:1000});
 const receive=m=>listener({data:m});
 return {get,metrics,messages,receive,get saved(){return lastState;},state:(id='a',connection=cloud,ss=snapshot())=>receive({type:'state',connected:true,connection:{kind:connection.kind,url:connection.url},snapshot:ss,selectedCompany:id,ownership:[]}),treeCount(){const seen=new Set();function walk(e){if(!e||seen.has(e))return;seen.add(e);for(const c of e.children||[])walk(c);}for(const e of elements.values())walk(e);return seen.size;}};
}
module.exports={ROOT,cloud,runtime,desktop,deferred,flush,snapshot,createExtension,createWebview};
