"use strict";
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {AtlasClient}=require('../src/client');
const H=require('./harness');
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json'}});
async function extension(options,fn){const h=H.createExtension(options);await H.flush();try{await fn(h);}finally{await h.dispose();await H.flush();}}

for(const [status,type] of [[401,'application/json'],[403,'application/json'],[409,'application/json'],[200,'text/html']])test('rejected HTTP '+status+' '+type+' cancels its unread body',async()=>{
 let cancelled=0;const body=new ReadableStream({cancel(){cancelled++;}});
 await assert.rejects(new AtlasClient(H.cloud,async()=>new Response(body,{status,headers:{'content-type':type}})).snapshot());
 assert.equal(cancelled,1);assert.equal(body.locked,false);
});
test('desktop pairing cancels unused success and failure bodies',async()=>{
 for(const status of [200,401]){let cancelled=0;const body=new ReadableStream({cancel(){cancelled++;}});const attempt=AtlasClient.connectDesktop('http://127.0.0.1:6001/#session='+'a'.repeat(64),async()=>new Response(body,{status,headers:{'set-cookie':'atlas_session='+'b'.repeat(64)}}));if(status===200)await attempt;else await assert.rejects(attempt);assert.equal(cancelled,1);}
});
test('response cancellation never waits indefinitely for an uncooperative stream',async()=>{
 let cancelled=0;const body=new ReadableStream({cancel(){cancelled++;return new Promise(()=>{});}});
 const request=new AtlasClient(H.cloud,async()=>new Response(body,{status:401,headers:{'content-type':'application/json'}})).snapshot();
 let timer;try{await Promise.race([assert.rejects(request,/expired/),new Promise((_resolve,reject)=>{timer=setTimeout(()=>reject(new Error('Cancellation blocked rejection')),250);})]);}finally{clearTimeout(timer);}assert.equal(cancelled,1);
});
test('decoded credential echoes are removed from JSON keys, arrays, and errors',async()=>{
 const token=H.runtime.controlToken,encoded=token.split('').map(c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0')).join('');
 const c=new AtlasClient(H.runtime,async()=>new Response('{"'+encoded+'":{"items":["'+encoded+'"]}}',{headers:{'content-type':'application/json'}}));
 const result=await c.request('/v1/status');assert.equal(JSON.stringify(result).includes(token),false);assert.match(JSON.stringify(result),/credential omitted/);
 await assert.rejects(new AtlasClient(H.runtime,async()=>new Response('{"error":"'+encoded+'"}',{status:403,headers:{'content-type':'application/json'}})).request('/v1/status'),error=>!error.message.includes(token)&&error.message.includes('credential omitted'));
});
test('disposing a client aborts a pending request and prevents further fetches',async()=>{
 let calls=0,aborted=0;
 const c=new AtlasClient(H.cloud,async(_url,init)=>{calls++;return new Promise((_resolve,reject)=>init.signal.addEventListener('abort',()=>{aborted++;reject(init.signal.reason);},{once:true}));});
 const pending=c.snapshot();await H.flush();c.dispose();await assert.rejects(pending,/may already be saved/);await assert.rejects(c.snapshot(),/cancelled locally/);assert.equal(aborted,1);assert.equal(calls,1);
});
for(const kind of ['cloud','desktop'])test('late '+kind+' pairing cannot reconnect after disconnect',async()=>{
 const gate=H.deferred();const options=kind==='cloud'?{inputs:['https://new.invalid','synthetic-pairing'],connectCloud:()=>gate.promise}:{inputs:['http://127.0.0.1:6001/#session='+'a'.repeat(64)],connectDesktop:()=>gate.promise};
 await extension(options,async h=>{const pending=h.run(kind==='cloud'?'atlas.connectCloud':'atlas.connectDesktop');await H.flush();await h.run('atlas.disconnect');gate.resolve(kind==='cloud'?{...H.cloud,url:'https://new.invalid'}:H.desktop);await pending;await H.flush();assert.equal(h.lastState().connected,false);assert.equal(h.state.secret,undefined);});
});
test('serialized SecretStorage writes cannot resurrect a disconnected editor',async()=>{
 const gate=H.deferred();await extension({inputs:[H.runtime.url,H.runtime.controlToken],store:()=>gate.promise},async h=>{const attempt=h.run('atlas.connectRuntime');await H.flush();const disconnect=h.run('atlas.disconnect');await H.flush();gate.resolve();await Promise.all([attempt,disconnect]);assert.equal(h.lastState().connected,false);assert.equal(h.state.secret,undefined);});
});
test('a stale store during extension disposal restores the previously stored connection',async()=>{
 const gate=H.deferred(),h=H.createExtension({inputs:[H.runtime.url,H.runtime.controlToken],store:()=>gate.promise});await H.flush();const previous=h.state.secret;const attempt=h.run('atlas.connectRuntime');await H.flush();await h.dispose();gate.resolve();await attempt;await H.flush();assert.equal(h.state.secret,previous);assert.equal(h.metrics.postAfterDispose,0);
});
test('out-of-order pairing verification respects the latest user intent',async()=>{
 const gate=H.deferred();await extension({inputs:['https://older.invalid','old','https://newer.invalid','new'],connectCloud:url=>url.includes('older')?gate.promise:{...H.cloud,url}},async h=>{const first=h.run('atlas.connectCloud');await H.flush();await h.run('atlas.connectCloud');gate.resolve({...H.cloud,url:'https://older.invalid'});await first;assert.equal(h.lastState().connection.url,'https://newer.invalid');assert.equal(JSON.parse(h.state.secret).url,'https://newer.invalid');});
});
test('a superseded store completes before the latest connection write and cannot overwrite it',async()=>{
 const gate=H.deferred();let stores=0;await extension({inputs:['https://older.invalid','old','https://newer.invalid','new'],store:()=>++stores===1?gate.promise:undefined},async h=>{const first=h.run('atlas.connectCloud');await H.flush();const second=h.run('atlas.connectCloud');await H.flush();gate.resolve();await Promise.all([first,second]);assert.equal(h.lastState().connection.url,'https://newer.invalid');assert.equal(JSON.parse(h.state.secret).url,'https://newer.invalid');});
});
test('disposed views and extension contexts receive no late refresh messages',async()=>{
 const gate=H.deferred(),h=H.createExtension({snapshot:()=>gate.promise});await H.flush();await h.dispose();gate.resolve({snapshot:H.snapshot(),revision:7});await H.flush();assert.equal(h.metrics.postAfterDispose,0);assert.equal(h.metrics.timerCount,0);assert.equal(h.metrics.listenerCount,0);
});
test('view replacements keep context registrations and active listeners bounded',async()=>{
 const h=H.createExtension({captureMessages:false,captureCalls:false});await H.flush();const before=h.context.subscriptions.length;for(let i=0;i<80;i++){await h.view.dispose();h.resolveView();await H.flush(1);}await H.flush();assert.equal(h.context.subscriptions.length,before);assert.equal(h.metrics.listenerCount,3);await h.dispose();assert.equal(h.metrics.listenerCount,0);
});
test('a late prior-backend completion cannot unlock a new active request',async()=>{
 const first=H.deferred(),second=H.deferred();let chats=0;await extension({inputs:[H.runtime.url,H.runtime.controlToken],chat:()=>++chats===1?first.promise:second.promise},async h=>{const old=h.send({type:'chat',companyId:'a',content:'Old backend'});await H.flush();await h.run('atlas.disconnect');await h.run('atlas.connectRuntime');const current=h.send({type:'chat',companyId:'a',content:'New backend'});await H.flush();assert.equal(chats,2);first.resolve({reply:'Old response'});await old;assert.equal(h.messages.filter(m=>m.type==='busy').at(-1).value,true);assert.equal(h.messages.some(m=>m.type==='chatSent'&&m.reply==='Old response'),false);second.resolve({saved:true});await current;assert.equal(h.messages.filter(m=>m.type==='busy').at(-1).value,false);});
});
test('disconnect aborts actual client waiting without publishing a stale error into the new state',async()=>{
 let aborts=0;await extension({realFetch:async(url,init)=>url.endsWith('/api/chat')&&init.method==='POST'?new Promise((_resolve,reject)=>init.signal.addEventListener('abort',()=>{aborts++;reject(init.signal.reason);},{once:true})):url.endsWith('/workspace')?json({revision:7,snapshot:H.snapshot()}):json({messages:[]})},async h=>{const action=h.send({type:'chat',companyId:'a',content:'Synthetic pending'});await H.flush();const errorCount=h.messages.filter(m=>m.type==='error').length;await h.run('atlas.disconnect');await action;assert.equal(aborts,1);assert.equal(h.messages.filter(m=>m.type==='error').length,errorCount);assert.equal(h.lastState().connected,false);});
});
test('ownership documents are not shown after their company changes while document creation waits',async()=>{
 const gate=H.deferred();await extension({openDocument:()=>gate.promise},async h=>{const review=h.run('atlas.reviewOwnership');await H.flush();await h.send({type:'company',id:'b'});gate.resolve({content:'Synthetic A ownership'});await review;assert.equal(h.metrics.calls.showDocument||0,0);});
});
test('native company finder includes records outside the bounded webview dropdown',async()=>{
 const s=H.snapshot();s.companies=Array.from({length:600},(_,i)=>({id:'c'+i,name:'Company '+i}));let offered=0;await extension({snapshot:()=>({snapshot:s,revision:7}),pick:async rows=>{offered=rows.length;return rows.at(-1);}},async h=>{await h.run('atlas.selectCompany');assert.equal(offered,600);assert.equal(h.lastState().selectedCompany,'c599');});
});
test('changing company during a native company picker cannot reapply stale selection',async()=>{
 const gate=H.deferred();await extension({pick:()=>gate.promise},async h=>{const pending=h.run('atlas.selectCompany');await H.flush();await h.send({type:'company',id:'b'});gate.resolve({id:'a',label:'Synthetic A'});await pending;assert.equal(h.lastState().selectedCompany,'b');});
});
test('malformed renderer messages cannot crash or erase the last valid snapshot',()=>{
 const w=H.createWebview();w.state();const before=w.get('team').children;for(const m of [null,undefined,false,1,'state',[],{}])assert.doesNotThrow(()=>w.receive(m));w.state('a',H.cloud,{...H.snapshot(),employees:null});assert.equal(w.get('team').children,before);assert.match(w.get('notice').textContent,/invalid display data/);for(const patch of [{departments:[null]},{jobs:[null]},{chatThreads:[{}]},{portfolio:{roadmap:[{}]}},{decisionPanels:[{companyId:'a'}]}])assert.doesNotThrow(()=>w.state('a',H.cloud,{...H.snapshot(),...patch}));
});
test('Unicode brief byte limits match host limits and preserve rejected drafts',()=>{
 for(const [text,allowed] of [['界'.repeat(4000),true],['界'.repeat(4001),false],['🙂'.repeat(3000),true],['🙂'.repeat(3001),false]]){const w=H.createWebview();w.state();w.get('brief').value=text;w.get('chat-form').requestSubmit();assert.equal(w.messages.some(m=>m.type==='chat'),allowed);if(!allowed){assert.equal(w.get('brief').value,text);assert.equal(w.get('send').disabled,false);assert.match(w.get('notice').textContent,/12 KB/);}}
});
test('large company lists retain the selected company and expose the complete native finder',()=>{
 const w=H.createWebview(),s=H.snapshot();s.companies=Array.from({length:1000},(_,i)=>({id:'c'+i,name:'Company '+i}));w.state('c999',H.cloud,s);assert.equal(w.get('company').children.length,200);assert.ok(w.get('company').children.some(c=>c.value==='c999'));assert.match(w.get('notice').textContent,/200 of 1000/);w.get('find-company').onclick();assert.equal(w.messages.at(-1).type,'chooseCompany');w.state();assert.doesNotMatch(w.get('notice').textContent,/200 of 1000/);
});
test('external HTML-shaped content uses literal text and the page has restrictive CSP',async()=>{
 await extension({},async h=>{assert.match(h.view.webview.html,/connect-src 'none'/);assert.match(h.view.webview.html,/script-src 'nonce-[a-f0-9]{40}'/);});const w=H.createWebview();w.state();w.receive({type:'chatHistory',companyId:'a',messages:[{role:'assistant',content:'<svg onload=synthetic()>'}]});assert.equal(w.metrics.innerHtmlAssignments,0);assert.equal(w.get('messages').children[0].children[1].textContent,'<svg onload=synthetic()>');
});
