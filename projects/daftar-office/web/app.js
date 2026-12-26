const $ = (s, root=document)=>root.querySelector(s);
const $$ = (s, root=document)=>[...root.querySelectorAll(s)];
const paths={floor:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',layers:'m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5',queue:'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',chart:'M4 3v17h17M8 15l4-5 4 2 5-7',people:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M16 3a4 4 0 0 1 0 8M22 21v-2a4 4 0 0 0-3-3.87M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',plug:'M7 2v5M17 2v5M5 7h14v3a7 7 0 0 1-7 7v5M7 17h5',plus:'M12 5v14M5 12h14',down:'m8 10 4 4 4-4',search:'M21 21l-4.4-4.4M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z',bell:'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4',help:'M9.5 8a2.5 2.5 0 0 1 5 0c0 2-2.5 2-2.5 4M12 16h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z',settings:'M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8ZM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2',duplicate:'M9 9h12v12H9zM5 15H3V3h12v2',note:'M4 3h16v13l-5 5H4V3ZM14 21v-6h6M8 8h8M8 12h5',move:'M12 3v18M3 12h18m-13-5 4-4 4 4M8 17l4 4 4-4M7 8l-4 4 4 4M17 8l4 4-4 4',hand:'M8 13V7a2 2 0 0 1 4 0v5M12 9V5a2 2 0 0 1 4 0v7M16 9a2 2 0 0 1 4 0v7a6 6 0 0 1-6 6h-2a6 6 0 0 1-5-3l-4-6a2 2 0 0 1 3-2l2 2Z',cursor:'m4 3 6 17 3-7 7-3L4 3Z',fit:'M8 3H3v5M16 3h5v5M3 16v5h5M21 16v5h-5M8 8h8v8H8z',minus:'M5 12h14',lock:'M6 10h12v11H6zM8 10V6a4 4 0 0 1 8 0v4',unlock:'M6 10h12v11H6zM8 10V6a4 4 0 0 1 7-2',heat:'M12 3c3 4 1 5 4 8 1-1 2-3 2-3 4 5 2 13-5 13-8 0-12-9-6-14 0 4 3 4 5-4Z',eye:'M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',close:'m6 6 12 12M6 18 18 6',send:'m3 3 18 9-18 9 4-9-4-9ZM7 12h14',chat:'M21 11a9 9 0 0 1-9 9H4l-3 3V11a10 10 0 1 1 20 0Z',spark:'M9 4v4M7 6h4M17 13v6M14 16h6M3 17v4M1 19h4M17 3l1 3 3 1-3 1-1 3-1-3-3-1 3-1 1-3Z',check:'m5 12 4 4L19 6',external:'M15 3h6v6M10 14 21 3M21 14v7H3V3h7',download:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',upload:'M12 16V3m-5 5 5-5 5 5M4 16v5h16v-5',trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7',building:'M4 21V3h12v18M16 9h4v12M8 7h4M8 11h4M8 15h4M9 21v-3h3v3',agent:'M5 7h14v11H5zM9 3h6M12 3v4M9 11h.01M15 11h.01M9 15h6M2 10v5M22 10v5',clock:'M12 7v5l3 2M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z',bolt:'m13 2-9 12h7l-1 8 10-13h-7l1-7Z',cpu:'M7 7h10v10H7zM9 2v5M15 2v5M9 17v5M15 17v5M2 9h5M2 15h5M17 9h5M17 15h5',code:'m8 5-7 7 7 7M16 5l7 7-7 7M14 3l-4 18',menu:'M3 6h18M3 12h18M3 18h18',history:'M3 5v6h6M3 11a9 9 0 1 1 2 7M12 7v5l3 2',flag:'M4 22V3h15l-2 5 2 5H4',pause:'M8 4v16M16 4v16',play:'m7 3 14 9-14 9V3Z',shield:'m12 2 9 4v6c0 6-9 10-9 10S3 18 3 12V6l9-4ZM8 12l3 3 5-6',refresh:'M21 3v6h-6M3 21v-6h6M3 9a9 9 0 0 1 15-6l3 6M21 15a9 9 0 0 1-15 6l-3-6'};
function icon(n,size=20){return `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[n]||paths.floor}"/></svg>`}
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>crypto.randomUUID();
const STATUS={working:{label:'Working',color:'#94dfbb'},idle:{label:'Idle',color:'#9fb5c8'},review:{label:'Needs review',color:'#e9c278'},blocked:{label:'Blocked',color:'#e39394'},offline:{label:'Offline',color:'#70848e'}};
const SERVICES=['VSCode','Local GPU','Vast.ai','GitHub','Connected services'];
function seed(){const c=[
{id:'donna',name:'Donna HQ',code:'DH',color:'#9bd3b9',x:90,y:100,w:430,h:250,departments:[{id:'ops',name:'Operations',parent:''},{id:'research',name:'Research',parent:''}],owner:'You',restricted:false},
{id:'yuga',name:'Yuga',code:'YG',color:'#b5a6d6',x:560,y:100,w:490,h:340,departments:[{id:'game',name:'Game development',parent:''},{id:'world',name:'World & environment',parent:'game'}],owner:'You',restricted:false},
{id:'design',name:'Design & Tech',code:'DT',color:'#8abbd3',x:1090,y:100,w:340,h:340,departments:[{id:'product',name:'Product design',parent:''},{id:'engineering',name:'Engineering',parent:''}],owner:'You',restricted:false},
{id:'andolan',name:'Andolan',code:'AN',color:'#c9ae86',x:90,y:395,w:430,h:340,departments:[{id:'intelligence',name:'Intelligence',parent:''},{id:'evidence',name:'Evidence review',parent:'intelligence'}],owner:'You',restricted:false},
{id:'8ball',name:'8 Ball Esports',code:'8B',color:'#c19499',x:560,y:485,w:490,h:340,departments:[{id:'marketing',name:'Marketing',parent:''},{id:'gameplay',name:'Game systems',parent:''}],owner:'You',restricted:false},
{id:'restricted',name:'Private projects',code:'PR',color:'#73868b',x:1090,y:485,w:340,h:340,departments:[{id:'private',name:'Private workspace',parent:''}],owner:'You',restricted:true,mask:'grey'}];
const a=[['Donna','Director','donna','ops','working','Coordinate company priorities','Connected services'],['Atlas','Research lead','donna','research','working','Index engineering research','GitHub'],['Forge','Senior developer','yuga','game','working','Review hero ability system','VSCode'],['Pixel','Game artist','yuga','game','review','Review texture set','Local GPU'],['Terra','Environment artist','yuga','world','working','Build temple blockout','Local GPU'],['Rig','Technical artist','yuga','world','idle','Waiting for geometry','Vast.ai'],['Forma','Product designer','design','product','working','Refine dashboard components','VSCode'],['Circuit','Firmware engineer','design','engineering','blocked','Missing hardware specification','VSCode'],['Sutra','Research analyst','andolan','intelligence','working','Reconcile election sources','Connected services'],['Trace','Evidence reviewer','andolan','evidence','review','Validate source citations','GitHub'],['Prism','Data analyst','andolan','intelligence','idle','Awaiting new dataset','Local GPU'],['Echo','Campaign strategist','8ball','marketing','working','Draft ranked season campaign','Connected services'],['Cue','Game developer','8ball','gameplay','working','Review match reward balance','VSCode'],['Frame','Motion designer','8ball','marketing','offline','No current assignment','Vast.ai']].map((r,i)=>({id:'agent'+i,name:r[0],role:r[1],company:r[2],home:r[2],department:r[3],status:r[4],task:r[5],service:r[6],model:i%2?'Specialist model':'Auto · cheapest suitable',burn:[.62,.34,.81,.29,.76,.0,.48,.12,.55,.23,.0,.38,.28,.0][i],outputs:[14,21,18,7,9,0,12,2,17,11,0,8,16,0][i],visitor:false}));
return {id:uid(),name:'Headquarters',companies:c,agents:a,notes:[{id:'note1',title:'Before the next build',body:'Review Yuga’s texture set, then hand off the environment build.',color:'#e4d39b',x:1040,y:865,todos:[{id:'t1',text:'Approve texture set',done:false},{id:'t2',text:'Check GPU budget',done:true}],company:'yuga'},{id:'note2',title:'Source checks first',body:'Every public claim needs a traceable primary source.',color:'#b2c8be',x:155,y:660,todos:[],company:'andolan'}],members:[{id:'owner',name:'You',email:'Workspace owner',role:'Owner'},{id:'donna-role',name:'Donna',email:'Automation role · local roster',role:'Operator'}],commands:[],messages:[],activity:[{title:'Forge updated the ability system',detail:'Yuga · Game development',time:'2 min ago',icon:'code'},{title:'Pixel requested a texture review',detail:'Yuga · Needs review',time:'8 min ago',icon:'eye'},{title:'Atlas indexed 21 research outputs',detail:'Donna HQ · Research',time:'12 min ago',icon:'layers'}],budget:20,telemetry:{burn:[.1,.26,.2,.5,.36,.65,.44,.71,.56,.82,.69,.85],output:[4,7,6,10,12,10,15,14,18,17,24,20]},widgets:{agents:true,review:true,burn:true,output:true},sample:true,createdAt:new Date().toISOString()};}
const KEY='daftar-office-v1';let saved;try{saved=JSON.parse(localStorage.getItem(KEY)||'null')}catch{}
let state=saved?.version===1?saved:{version:1,current:null,workspaces:[seed()]};if(!state.current||!state.workspaces.some(w=>w.id===state.current))state.current=state.workspaces[0].id;
const ws=()=>state.workspaces.find(w=>w.id===state.current);let heatmap=false,editLayout=false,filter='all',selected=null,chatCollapsed=true,chatPosition=null,lastFocus=null,activeModal=null,searchText='',noteColor='#e4d39b';let view={x:0,y:0,zoom:1},resizeObserver;let saveTimer;function persist(){try{localStorage.setItem(KEY,JSON.stringify(state));$('#save-state')&&( $('#save-state').textContent='Saved on this browser')}catch{toast('Storage is full. Export a workspace backup.');$('#save-state')&&($('#save-state').textContent='Unsaved · export a backup')}}
function changed(text){if(text)log(text);persist();render();}
function log(title,detail='Workspace update'){ws().activity.unshift({title,detail,time:'Just now',icon:'history'});ws().activity=ws().activity.slice(0,50)}
function toast(s){$('#toast').textContent=s;$('#toast').classList.add('toast');clearTimeout(saveTimer);saveTimer=setTimeout(()=>$('#toast').classList.remove('toast'),3200)}
function cost(){return ws().agents.reduce((n,a)=>n+a.burn,0)}function outputs(){return ws().agents.reduce((n,a)=>n+a.outputs,0)}
function queueCount(){return ws().agents.filter(a=>['review','blocked'].includes(a.status)).length+ws().notes.reduce((n,x)=>n+x.todos.filter(t=>!t.done).length,0)+ws().commands.filter(c=>c.status==='Prepared').length}
function spark(color='#679c7e'){return `<svg class="metric-mini" viewBox="0 0 70 28"><path d="M2 23 9 20 16 22 23 14 30 18 37 12 44 15 51 7 58 10 68 3" fill="none" stroke="${color}" stroke-width="1.7"/></svg>`}
function render(){const w=ws();const nav=[['floor','Office floor','floor'],['layers','Agent panels','panels'],['people','Office managers','managers'],['spark','Yap Convertor','open-yap'],['layers','Tools & references','atlas-library'],['queue','Work queue','panel-work'],['chart','Insights','insights'],['people','People & access','access'],['plug','Connections','connections']];const visible=Object.values(w.widgets).filter(Boolean).length||1;const metrics=[['agents','Active agents','bolt',w.agents.filter(a=>a.status==='working').length,`${w.agents.length} total agents`],['review','Needs attention','flag',w.agents.filter(a=>['review','blocked'].includes(a.status)).length,'Review & unblock'],['burn','Agent burn','chart',`$${cost().toFixed(2)}`,`of $${Number(w.budget).toFixed(0)} budget`],['output','Outputs today','layers',outputs(),'Sample work completed']];
$('#app').innerHTML=`<div class="shell"><aside class="sidebar"><div class="brand"><span class="brand-mark"><svg width="21" height="21" viewBox="0 0 24 24" fill="none"><path d="M5 4h7a8 8 0 0 1 0 16H5V4Z" stroke="currentColor" stroke-width="2.5"/><path d="M10 8v8" stroke="currentColor" stroke-width="2"/></svg></span><span>daftar</span><span> /</span></div><button class="workspace-switch" data-action="workspaces"><span class="workspace-badge">${icon('building',16)}</span><div><strong>Donna workspace</strong><small>${esc(w.name)}</small></div>${icon('down')}</button><nav class="nav-list" aria-label="Main navigation">${nav.map(([ic,l,a])=>`<button class="nav-item ${a==='floor'?'active':''}" data-action="${a}">${icon(ic)}<span>${l}</span>${a==='queue'?`<b class="count">${queueCount()}</b>`:''}</button>`).join('')}</nav><div class="side-label">COMPANIES <button title="Add company" aria-label="Add company" data-action="add-company">${icon('plus',14)}</button></div><div class="company-nav">${w.companies.map(c=>`<button class="company-link" data-action="focus-company" data-id="${c.id}"><i class="company-dot" style="--c:${c.color}"></i>${c.parentCompanyId?'↳ ':''}${esc(c.name)}<small>${c.restricted?icon('lock',12):w.agents.filter(a=>a.company===c.id).length}</small></button>`).join('')}</div><div class="sidebar-bottom"><button class="budget-box" data-action="budget" style="display:block;width:100%;text-align:left"><div class="budget-title">Daily compute budget <strong>${w.sample?'SAMPLE':'MANUAL'}</strong></div><div class="budget-value">$${cost().toFixed(2)} <span>/ $${Number(w.budget).toFixed(2)}</span></div><div class="progress"><i style="width:${Math.min(cost()/w.budget*100,100)}%"></i></div><div class="budget-foot"><span>${Math.round(cost()/w.budget*100)}% used</span><span>Set budget</span></div></button><div class="side-footer">${icon('shield')}<span>Private workspace</span><button title="Workspace settings" aria-label="Workspace settings" data-action="settings">${icon('settings',16)}</button></div></div></aside><header class="topbar"><button class="icon-btn menu-mobile" data-action="mobile-nav" aria-label="Open navigation">${icon('menu')}</button><div class="breadcrumbs"><span>Workspace</span><span>/</span><strong>${esc(w.name)}</strong>${icon('down',12)}</div><div class="topbar-right"><button class="search-button" data-action="search">${icon('search')}<span>Search your workspace</span><span class="shortcut">⌘ K</span></button><button class="icon-btn notification" data-action="activity" title="Activity" aria-label="Activity">${icon('bell')}</button><button class="icon-btn" data-action="help" title="Help & shortcuts" aria-label="Help & shortcuts">${icon('help')}</button><button class="avatar" data-action="access" title="People & access" aria-label="People & access">YOU</button></div></header><main class="main"><div class="page-header"><div><h1>Office floor</h1><p>${w.companies.filter(c=>!c.parentCompanyId).length} companies · 5 managers · ${omReports(w).length} sub-managers</p></div><div class="header-actions"><span class="tag">${w.sample?'Sample workspace':'Custom workspace'}</span><button class="btn" data-action="managers">${icon('people')} Office managers</button><button class="btn" data-action="duplicate" title="Duplicate workspace" aria-label="Duplicate workspace">${icon('duplicate')}</button><button class="btn primary" data-action="add">${icon('plus')} Add to office</button></div></div><div class="metrics" style="grid-template-columns:repeat(${visible},1fr)">${metrics.filter(m=>w.widgets[m[0]]).map(([key,name,ic,value,sub])=>`<button class="metric" data-action="${key==='agents'?'agents':key==='review'?'queue':'insights'}"><div><div class="metric-name">${icon(ic)}${name}</div><div class="metric-value"><b>${value}</b><span class="${key==='agents'?'positive':''}">${sub}</span></div></div>${spark(key==='review'?'#c7ac78':'#6d9f83')}</button>`).join('')}</div><section class="floor-card" aria-label="Interactive office floor plan"><div class="canvas-header"><div class="segmented"><button data-action="mode-depth" class="${depth()?'active':''}">${icon('layers')} 2.5D</button><button data-action="mode-team" class="mode-team ${chart()?'active':''}">${icon('people')} Team</button><button data-action="mode-floor" class="${boardMode==='flat'&&!heatmap?'active':''}">${icon('floor')} Floorplan</button><button data-action="mode-heat" class="${heatmap?'active':''}">${icon('heat')} Heatmap</button></div><button class="dark-btn pn-floor-button" data-action="panels">${icon("layers",14)} Panels</button><div class="spacer"></div><select id="status-filter" aria-label="Filter agents by status"><option value="all">All statuses</option>${Object.entries(STATUS).map(([k,s])=>`<option value="${k}" ${filter===k?'selected':''}>${s.label}</option>`).join('')}</select><button class="dark-btn ${editLayout?'active':''}" data-action="layout">${icon('move',14)} ${editLayout?'Editing layout':'Edit layout'}</button><button class="icon-btn" data-action="dashboard" title="Customize dashboard" aria-label="Customize dashboard">${icon('settings')}</button></div><div class="canvas-view" tabindex="0" role="region" aria-label="Office canvas. Drag to pan, scroll to zoom, select a workstation for agent details."><svg id="floor-svg" xmlns="http://www.w3.org/2000/svg" aria-label="Office floor plan"></svg><div class="floor-tools"><button title="Select & move agents" aria-label="Select & move agents" data-action="select" class="${!editLayout?'active':''}">${icon('cursor')}</button><button title="Pan canvas" aria-label="Pan canvas" data-action="pan">${icon('hand')}</button><span class="tool-separator"></span><button title="Add sticky note" aria-label="Add sticky note" data-action="add-note">${icon('note')}</button><button title="Add agent" aria-label="Add agent" data-action="add-agent">${icon('agent')}</button><span class="tool-separator"></span><button title="Fit office to screen" aria-label="Fit office to screen" data-action="fit">${icon('fit')}</button></div><div class="canvas-help">${editLayout?'Drag offices to rearrange the floor':'Drag to explore · Select a desk to manage an agent'}</div><button class="sample-label" data-action="sample-info">${icon('layers')} ${w.sample?'Sample activity · local edits':'Manual activity · local edits'}</button><div class="canvas-coordinates">DAFTAR / ENGINEERING INTELLIGENCE ATLAS</div><button class="minimap" data-action="fit" aria-label="Fit entire office"><svg width="100%" height="100%" viewBox="0 0 1600 1000">${w.companies.map(c=>`<rect x="${c.x}" y="${c.y}" width="${c.w}" height="${c.h}" fill="${c.color}22" stroke="${c.color}" stroke-width="6"/>`).join('')}</svg><span class="mini-label">HEADQUARTERS</span></button><div class="map-actions"><button title="Zoom out" aria-label="Zoom out" data-action="zoom-out">${icon('minus')}</button><span class="zoom-number">${Math.round(view.zoom*100)}%</span><button title="Zoom in" aria-label="Zoom in" data-action="zoom-in">${icon('plus')}</button><button title="Fit office" aria-label="Fit office" data-action="fit">${icon('fit')}</button></div></div><div class="canvas-footer"><div class="legend">${Object.entries(STATUS).map(([k,s])=>`<span><i class="status-dot" style="--status:${s.color}"></i>${s.label}</span>`).join('')}</div><span class="scale-label">1 : 100 &nbsp; ━━━ 5 m</span><span class="notice-bar">${w.agents.length} agents · ${w.companies.length} offices</span></div></section><div class="below-canvas"><div>${icon('check')}<span id="save-state">Saved on this browser</span><span>·</span><span>Browser-local workspace</span></div><button data-action="export">Export workspace</button></div></main></div>${renderChat()}`;
renderScene();bindCanvas();bindChatDrag();resizeObserver?.disconnect();resizeObserver=new ResizeObserver(()=>drawTransform());resizeObserver.observe($('.canvas-view'));}
function renderChat(){return `<section class="chat ${chatCollapsed?'collapsed':''}" style="${chatPosition?`left:${chatPosition.x}px;top:${chatPosition.y}px;right:auto;bottom:auto;`:''}" aria-label="Movable Donna control panel"><div class="chat-header"><div class="donna-symbol">d</div><div><strong>${esc(personaName())}</strong><small><i class="status-dot" style="--status:#88b097"></i>Local handoff mode</small></div><button class="icon-btn" data-action="chat-toggle" aria-label="${chatCollapsed?'Expand':'Minimize'} Donna panel">${icon(chatCollapsed?'plus':'minus')}</button><button class="icon-btn" data-action="chat-history" aria-label="Command history" title="Command history">${icon('history')}</button></div><div class="chat-body"><div class="chat-content">${ws().messages.length?ws().messages.slice(-3).map(m=>`<div class="chat-message ${m.role==='user'?'user':''}">${esc(m.text)}</div>`).join(''):`<div class="chat-message"><strong>A little order. A lot of possibility.</strong><br>Your office is ready. Select an agent, leave a note, or prepare a task for any company.<div class="chat-time">External services aren’t connected yet.</div></div><div class="quick-actions"><button data-action="queue">Review queue ${icon('queue',11)}</button><button data-action="connections">Set up services ${icon('plug',11)}</button></div>`}</div><form id="chat-form" class="chat-compose"><textarea id="chat-input" aria-label="Task for Donna" placeholder="Give Donna a task…" maxlength="2000"></textarea><div class="compose-footer"><select id="chat-target" aria-label="Task target"><option value="Donna">Donna · all companies</option>${ws().companies.filter(c=>!c.restricted).map(c=>`<option>${esc(c.name)}</option>`).join('')}</select><span>Enter to prepare</span><button class="send-btn" title="Prepare task" aria-label="Prepare task">${icon('send')}</button></div></form></div></section>`}
function bounds(){let c=ws().companies;return {x:Math.min(...c.map(c=>c.x),40)-70,y:Math.min(...c.map(c=>c.y),60)-60,right:Math.max(...c.map(c=>c.x+c.w),1480)+70,bottom:Math.max(...c.map(c=>c.y+c.h),980)+30}}
function fit(){frameScene()}
function drawTransform(){const g=$('#world');if(g)g.setAttribute('transform',`translate(${view.x} ${view.y}) scale(${view.zoom})`);$('.zoom-number')&&($('.zoom-number').textContent=`${Math.round(view.zoom*100)}%`);const cv=$('.canvas-view');if(cv){cv.style.backgroundSize=`${25*view.zoom}px ${25*view.zoom}px`;cv.style.backgroundPosition=`${view.x}px ${view.y}px`}}
function zoom(mult,cx,cy){const cv=$('.canvas-view');cx??=cv.clientWidth/2;cy??=cv.clientHeight/2;const z=Math.max(.005,Math.min(3.5,view.zoom*mult));view.x=cx-(cx-view.x)*z/view.zoom;view.y=cy-(cy-view.y)*z/view.zoom;view.zoom=z;drawTransform()}
function plant(x,y){return `<g transform="translate(${x} ${y})"><rect x="-11" y="-11" width="22" height="22" rx="4" fill="#203d3c" stroke="#567d6a"/><ellipse cx="-5" cy="-4" rx="5" ry="9" transform="rotate(-38)" fill="#57836c"/><ellipse cx="4" cy="-3" rx="5" ry="9" transform="rotate(35)" fill="#739980"/><ellipse cx="0" cy="4" rx="5" ry="8" fill="#436f5d"/></g>`}
function depRects(c){const n=c.departments.length;const cols=c.w>=400&&n>1?2:1;let rows=Math.ceil(n/cols);const available=c.h-80;return c.departments.map((d,i)=>({...d,x:22+(i%cols)*(c.w-44)/cols,y:70+Math.floor(i/cols)*available/rows,w:(c.w-44)/cols,h:available/rows}));}
function positionAgent(a,c){if(a.position)return a.position;const deps=depRects(c);const d=deps.find(d=>d.id===a.department)||deps[0];const list=ws().agents.filter(x=>x.company===a.company&&x.department===a.department);const idx=list.findIndex(x=>x.id===a.id);const columns=d.w>=250?2:1;return {x:Math.min(c.w-112,d.x+18+(idx%columns)*125),y:Math.min(c.h-85,d.y+(depth()?58:40)+Math.floor(idx/columns)*102)}}
function agentSvg(a,c){if(depth())return station(a,c);const p=positionAgent(a,c),s=STATUS[a.status];const dim=filter!=='all'&&a.status!==filter;const w=106;return `<g class="agent" data-agent="${a.id}" tabindex="0" role="button" aria-label="${esc(a.name)}, ${s.label}, ${esc(c.name)}" transform="translate(${p.x} ${p.y})" opacity="${dim?.16:1}"><title>${esc(a.name)} · ${s.label} · Drag to move</title>${heatmap?`<ellipse cx="52" cy="26" rx="86" ry="66" fill="${s.color}" opacity="${a.status==='working'?.2:.07}" filter="url(#glow)"/>`:''}<rect class="desk-surface" x="0" y="0" width="${w}" height="45" rx="5" fill="#243e46" stroke="#6b888b" stroke-width="1.1"/><path d="M6 39h94" stroke="#354f56"/><rect x="31" y="6" width="43" height="24" rx="2" fill="#183139" stroke="${s.color}" stroke-opacity=".7"/><rect x="36" y="11" width="33" height="14" rx="1" fill="${s.color}" fill-opacity=".13"/><path d="M40 17h9m-9 4h18m-5-8h10" stroke="${s.color}" stroke-width="1" opacity=".6"/><path d="M48 30v4h10v-4" fill="none" stroke="#8ba8a5"/><rect x="37" y="36" width="31" height="5" rx="1" fill="#78918e" opacity=".6"/><circle cx="86" cy="17" r="4" fill="${s.color}"/><rect x="39" y="49" width="29" height="22" rx="9" fill="#25404a" stroke="${c.color}" stroke-opacity=".6"/><path d="M38 58h-4m35 0h4" stroke="${c.color}" stroke-opacity=".5"/><text x="52" y="87" text-anchor="middle" fill="#b4cac7" font-size="17" font-weight="500">${esc(a.name)}${a.visitor?' ◇':''}</text>${a.status==='review'?`<circle cx="99" cy="-3" r="8" fill="#dbc187"/><text x="99" y="1" text-anchor="middle" fill="#314147" font-size="12" font-weight="700">!</text>`:''}</g>`}
function officeSvg(c){const locked=c.restricted||ws().companies.some(o=>o.id===c.parentCompanyId&&o.restricted);const agents=ws().agents.filter(a=>a.company===c.id);const deps=depRects(c);return `<g class="office ${selected===c.id?'selected':''}" data-company="${c.id}" transform="translate(${c.x} ${c.y})" tabindex="0" role="button" aria-label="${esc(c.name)} office${locked?', restricted':''}"><title>${esc(c.name)} · ${locked?'Restricted visual area':'Click to manage office'}</title>${depth()?elevation(c):''}<rect x="0" y="0" width="${c.w}" height="${c.h}" rx="3" fill="${locked?(c.mask==='black'?'#0b171d':'#1d2d34'):'#20363e'}"/>${depth()?roomFloor(c):''}<path class="office-wall"  d="M${c.w-80} ${c.h}H0V0H${c.w}V${c.h}H${c.w-24}" fill="none" stroke="${locked?'#53666b':'#8caeb0'}" stroke-width="3"/><path d="M${c.w-80} ${c.h}v-55a55 55 0 0 1 55 55" fill="none" stroke="#5b7d81" stroke-width="1.2"/><path d="M0 52h${c.w}" stroke="#506e74" stroke-width="1"/><rect x="20" y="16" width="6" height="20" rx="1" fill="${c.color}"/><text x="38" y="32" fill="${locked?'#8a9b9e':'#c5dbd7'}" font-size="24" font-weight="600" letter-spacing=".2">${esc(firstLabel(c.name,Math.floor((c.w-144)/12)))}</text><text x="${c.w-24}"  y="31" text-anchor="end" fill="#76969a" font-family="monospace" font-size="12">${locked?'PRIVATE':`${agents.length} ${c.parentCompanyId?'· OFFICE':'AGENTS'}`}</text>${locked?`<rect x="15" y="65" width="${c.w-30}" height="${c.h-80}" fill="url(#hatch)" opacity=".4"/><g transform="translate(${c.w/2-12} ${c.h/2-8})" fill="none" stroke="#778b90" stroke-width="2"><rect x="0" y="8" width="24" height="20" rx="3"/><path d="M5 8V3a7 7 0 0 1 14 0v5"/></g><text x="${c.w/2}" y="${c.h/2+50}" text-anchor="middle" fill="#879b9e" font-size="15">Restricted area</text><text x="${c.w/2}" y="${c.h/2+73}" text-anchor="middle" fill="#5b747b" font-size="12">Manage office visibility</text>`:deps.map((d,i)=>`<g><text x="${d.x+6}" y="${d.y+11}" fill="#7e9ea1" font-size="15" font-family="ui-monospace,monospace" letter-spacing=".6">${d.parent?'↳ ':''}${esc(firstLabel(d.name.toUpperCase(),Math.floor(d.w/9)-2))}</text>${i&&d.x>22?`<path d="M${d.x-8} 70v${c.h-96}" stroke="#526f76" stroke-dasharray="4 6" opacity=".7"/>`:''}</g>`).join('')+agents.map(a=>agentSvg(a,c)).join('')+plant(c.w-25,c.h-30)}${editLayout?`<g fill="#8cafab" opacity=".7">${[0,1,2].map(i=>`<circle cx="${c.w-15}" cy="${14+i*6}" r="1.3"/>`).join('')}</g>`:''}</g>`}
function conferenceSvg(){return `<g transform="translate(90 785)" class="office" data-special="conference" tabindex="0" role="button" aria-label="Collaboration lounge"><path d="M0 0h430v165H0Z" fill="#1e353c" stroke="#607f85" stroke-width="2"/><text x="21" y="30" fill="#8aabaa" font-family="monospace" font-size="13" letter-spacing="1">COLLABORATION LOUNGE</text><g transform="translate(110 62)"><rect x="0" y="0" width="210" height="57" rx="28" fill="#2c454a" stroke="#88a59d"/><path d="M96 18h18v22H96z" fill="#4c6b65"/><text x="105" y="32" text-anchor="middle" fill="#9ebbb0" font-size="8">D</text>${[15,70,125,180].map((x,i)=>`<g fill="${ws().companies[i]?.color||'#91b3a4'}" fill-opacity=".15" stroke="${ws().companies[i]?.color||'#91b3a4'}" stroke-opacity=".6"><rect x="${x}" y="-21" width="26" height="16" rx="6"/><rect x="${x}" y="62" width="26" height="16" rx="6"/></g>`).join('')}</g>${plant(31,131)}<text x="399" y="146" text-anchor="end" fill="#6d8f8f" font-size="10">SHARED SPACE</text></g>`}
function renderScene(){const svg=$('#floor-svg');if(!svg)return;if(chart()){drawOrg();return}svg.innerHTML=`<defs><pattern id="tiles" width="46" height="46" patternUnits="userSpaceOnUse"><path d="M0 46V0H46" stroke="#72979c" stroke-opacity=".16" stroke-width="1.6" fill="none"/></pattern><pattern id="hatch" width="13" height="13" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V13" stroke="#50616b" stroke-width="2"/></pattern><filter id="glow" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="22"/></filter></defs><g id="world"><g transform="${depth()?'matrix(1 0 -.16 .82 86 0)':'translate(0 0)'}">${linkOffices()}<text x="90" y="49" fill="#66898e" font-size="13" font-family="monospace" letter-spacing="3">HEADQUARTERS</text><path d="M90 65H1430M67 100v850" stroke="#52787e" opacity=".5" stroke-width="1"/><path d="M90 59v12m1340-12v12M61 100h12M61 950h12" stroke="#52787e" opacity=".6"/><text x="760" y="60" fill="#54777d" font-family="monospace" font-size="10" text-anchor="middle" letter-spacing="1">${ws().companies.length} CONNECTED OFFICES</text><text x="540" y="471" fill="#54767b" font-family="monospace" font-size="10" letter-spacing="3">COMMON CORRIDOR</text>${ws().companies.map(officeSvg).join('')}${conferenceSvg()}${ws().notes.map(n=>`<g class="sticky" data-note="${n.id}" transform="translate(${n.x} ${n.y}) rotate(-3)" tabindex="0" role="button" aria-label="Sticky note: ${esc(n.title)}"><rect width="180" height="85" rx="2" fill="${n.color}" opacity=".95"/><path d="M156 85V62h24" fill="#142c3220"/><rect x="62" y="-5" width="50" height="12" rx="1" fill="#b8c6b97a"/><text x="13" y="29" fill="#4c513f" font-size="14" font-weight="550">${esc(n.title.slice(0,22))}</text><text x="13" y="51" fill="#5d624e" font-size="11">${n.todos.length?`${n.todos.filter(t=>!t.done).length} open todos`:'Click to read & edit'}</text></g>`).join('')}<text x="750" y="945" fill="#4a6c74" font-size="10" font-family="monospace" letter-spacing="2">SCROLL TO ZOOM · PAN IN ANY DIRECTION</text></g></g>`;drawTransform()}
let pointer=null,panOnly=false;
function point(e){const r=$('.canvas-view').getBoundingClientRect();return unproject((e.clientX-r.left-view.x)/view.zoom,(e.clientY-r.top-view.y)/view.zoom)}
function bindCanvas(){const cv=$('.canvas-view');
 const touches=new Map();let pinch;
 cv.addEventListener('pointerdown',e=>{
  if(e.pointerType!=='touch'||e.target.closest('button,select,.manager-node'))return;
  touches.set(e.pointerId,[e.clientX,e.clientY]);
  if(touches.size===2){
   const [a,b]=[...touches.values()],rect=cv.getBoundingClientRect();
   pinch={dist:Math.max(1,Math.hypot(a[0]-b[0],a[1]-b[1])),x:(a[0]+b[0])/2-rect.left,y:(a[1]+b[1])/2-rect.top,view:{...view}};
   pointer=null;cv.setPointerCapture(e.pointerId);e.stopImmediatePropagation();
  }
 },true);
 cv.addEventListener('pointermove',e=>{
  if(!touches.has(e.pointerId))return;
  touches.set(e.pointerId,[e.clientX,e.clientY]);if(!pinch||touches.size!==2)return;
  const [a,b]=[...touches.values()],rect=cv.getBoundingClientRect(),v=pinch.view;
  view.zoom=Math.max(.005,Math.min(3.5,v.zoom*Math.hypot(a[0]-b[0],a[1]-b[1])/pinch.dist));
  view.x=(a[0]+b[0])/2-rect.left-(pinch.x-v.x)*view.zoom/v.zoom;
  view.y=(a[1]+b[1])/2-rect.top-(pinch.y-v.y)*view.zoom/v.zoom;
  drawTransform();e.stopImmediatePropagation();
 },true);
 for(const type of ['pointerup','pointercancel'])cv.addEventListener(type,e=>{touches.delete(e.pointerId);if(touches.size<2)pinch=null},true);
 cv.addEventListener('wheel',e=>{e.preventDefault();const r=cv.getBoundingClientRect();if(e.ctrlKey||e.metaKey||!e.shiftKey)zoom(e.deltaY>0?.92:1.08,e.clientX-r.left,e.clientY-r.top);else{view.x-=e.deltaY;view.y-=e.deltaX;drawTransform()}},{passive:false});cv.addEventListener('pointerdown',e=>{if(pointer||e.button!==0||e.target.closest('button,select,.floor-tools,.map-actions,.sample-label,.manager-node'))return;const a=e.target.closest('[data-agent]'),c=e.target.closest('[data-company]'),n=e.target.closest('[data-note]');pointer={id:e.pointerId,startX:e.clientX,startY:e.clientY,prevX:e.clientX,prevY:e.clientY,moved:false,type:panOnly?'pan':a?'agent':n?(editLayout?'note':'click'):c?(editLayout?'company':'click'):'pan',target:a?.dataset.agent||n?.dataset.note||c?.dataset.company,company:c?.dataset.company,note:n?.dataset.note};if(pointer.type==='agent'){const agent=ws().agents.find(a=>a.id===pointer.target),co=ws().companies.find(c=>c.id===agent.company),p=positionAgent(agent,co);pointer.offset={x:point(e).x-co.x-p.x,y:point(e).y-co.y-p.y};pointer.original={...p};}cv.setPointerCapture(e.pointerId)});cv.addEventListener('pointermove',e=>{if(!pointer||pointer.id!==e.pointerId)return;const dx=e.clientX-pointer.prevX,dy=e.clientY-pointer.prevY;pointer.prevX=e.clientX;pointer.prevY=e.clientY;if(Math.hypot(e.clientX-pointer.startX,e.clientY-pointer.startY)>4)pointer.moved=true;if(!pointer.moved)return;if(pointer.type==='pan'||pointer.type==='click'){view.x+=dx;view.y+=dy;drawTransform()}else if(pointer.type==='company'){const c=ws().companies.find(c=>c.id===pointer.target);const v=unproject(dx+86,dy);c.x+=(depth()?v.x:dx)/view.zoom;c.y+=v.y/view.zoom;renderScene()}else if(pointer.type==='note'){const n=ws().notes.find(n=>n.id===pointer.target);const v=unproject(dx+86,dy);n.x+=(depth()?v.x:dx)/view.zoom;n.y+=v.y/view.zoom;renderScene()}else if(pointer.type==='agent'){const a=ws().agents.find(a=>a.id===pointer.target),c=ws().companies.find(c=>c.id===a.company),p=point(e);a.position={x:p.x-c.x-pointer.offset.x,y:p.y-c.y-pointer.offset.y};renderScene()}});cv.addEventListener('pointerup',e=>{if(!pointer||pointer.id!==e.pointerId)return;const p=pointer;pointer=null;if(p.moved){if(p.type==='agent'){const a=ws().agents.find(a=>a.id===p.target),pos=point(e),dest=ws().companies.find(c=>pos.x>=c.x&&pos.x<=c.x+c.w&&pos.y>=c.y&&pos.y<=c.y+c.h&&!c.restricted);if(dest){const origin=ws().companies.find(c=>c.id===a.company);const world={x:origin.x+a.position.x,y:origin.y+a.position.y};a.company=dest.id;a.department=(depRects(dest).find(d=>pos.x-dest.x>=d.x&&pos.x-dest.x<=d.x+d.w&&pos.y-dest.y>=d.y&&pos.y-dest.y<=d.y+d.h)||dest.departments[0]).id;a.visitor=a.home!==dest.id;a.position={x:Math.max(15,Math.min(dest.w-120,world.x-dest.x)),y:Math.max(95,Math.min(dest.h-95,world.y-dest.y))};log(`${a.name} ${a.visitor?'is visiting':'moved to'} ${dest.name}`);toast(`${a.name} ${a.visitor?'is visiting':'moved to'} ${dest.name}`)}else{a.position=p.original;toast('Drop a desk inside an accessible office.')}persist();render()}else if(['company','note'].includes(p.type)){persist();render()}return;}if(p.note)openNote(p.note);else if(p.type==='agent')openAgent(p.target);else if(p.company)openCompany(p.company);else if(e.target.closest('[data-special]'))openLounge()});cv.addEventListener('pointercancel',()=>{pointer=null});cv.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){const a=e.target.closest('[data-agent]'),c=e.target.closest('[data-company]'),n=e.target.closest('[data-note]');if(a||c||n){e.preventDefault();if(a)openAgent(a.dataset.agent);else if(n)openNote(n.dataset.note);else openCompany(c.dataset.company)}}});}
function bindChatDrag(){const h=$('.chat-header');h.addEventListener('pointerdown',e=>{if(e.target.closest('button'))return;const chat=$('.chat'),r=chat.getBoundingClientRect(),dx=e.clientX-r.left,dy=e.clientY-r.top;h.setPointerCapture(e.pointerId);const move=e=>{chatPosition={x:Math.max(8,Math.min(innerWidth-chat.offsetWidth-8,e.clientX-dx)),y:Math.max(8,Math.min(innerHeight-chat.offsetHeight-8,e.clientY-dy))};Object.assign(chat.style,{left:chatPosition.x+'px',top:chatPosition.y+'px',right:'auto',bottom:'auto'})};const end=()=>{h.removeEventListener('pointermove',move);h.removeEventListener('pointerup',end)};h.addEventListener('pointermove',move);h.addEventListener('pointerup',end)})}
function modal(title,subtitle,body,footer='',size=''){lastFocus=document.activeElement;activeModal=title;$('#modal-root').innerHTML=`<div class="modal-backdrop"><section class="modal ${size}" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div class="modal-header"><div><h2 id="modal-title">${esc(title)}</h2>${subtitle?`<p>${esc(subtitle)}</p>`:''}</div><button class="icon-btn" data-action="close" aria-label="Close dialog">${icon('close')}</button></div><div class="modal-content">${body}</div>${footer?`<div class="modal-footer">${footer}</div>`:''}</section></div>`;setTimeout(()=>$('.modal input:not([type=checkbox]), .modal textarea, .modal select, .modal button')?.focus(),20)}
function close(){activeModal=null;$('#modal-root').innerHTML='';lastFocus?.isConnected&&lastFocus.focus()}
function field(label,html,helper=''){return `<div class="field"><label>${label}</label>${html.replace(/aria-label="[^"]*"/,`aria-label="${esc(label)}"`)}${helper?`<small>${helper}</small>`:''}</div>`}function input(name,value='',extra=''){return `<input name="${name}" aria-label="${name}" value="${esc(value)}" ${extra}>`}
function companyOptions(id,restricted=false){return ws().companies.filter(c=>restricted||!c.restricted).map(c=>`<option value="${c.id}" ${c.id===id?'selected':''}>${esc(c.name)}</option>`).join('')}
function depOptions(company,id){return (ws().companies.find(c=>c.id===company)?.departments||[]).map(d=>`<option value="${d.id}" ${d.id===id?'selected':''}>${d.parent?'↳ ':''}${esc(d.name)}</option>`).join('')}
function addMenu(){modal('Make room for more','Build your office around the way you work.',`<div class="add-grid">${[['building','Company','Add a company to your floor.','add-company'],['floor','Office','A separate office within a company.','add-office'],['people','Sub-manager','Choose a manager, then add a direct report.','managers'],['layers','Department','Organize a team or specialty.','add-department'],['agent','Agent or employee','Give someone a desk.','add-agent'],['note','Sticky note & todos','Keep context close to the work.','add-note']].map(([ic,t,s,a])=>`<button class="add-card" data-action="${a}">${icon(ic)}<div><strong>${t}</strong><small>${s}</small></div></button>`).join('')}</div>`)}
function openAddCompany(){modal('Add a company','Create a new office. You can move it in Edit layout.',`<form id="company-form">${field('Company name',input('name','','required maxlength="45" placeholder="e.g. Research Studio"'))}<div class="fields-row">${field('First department',input('department','General','required maxlength="40"'))}${field('Office accent','<input type="color" name="color" aria-label="Office accent" value="#8abbd3" style="height:42px">')}</div>${field('Office owner',input('owner','You','required maxlength="80"'))}<label class="checkline"><input type="checkbox" name="restricted"> Restricted visual area</label><p class="helper">Restriction controls the floorplan display. Site access is managed separately.</p></form>`,`<button class="btn" data-action="add">Back</button><button class="btn primary" type="submit" form="company-form">Create office</button>`)}
function openAddDepartment(company){company=company||ws().companies.find(c=>!c.restricted)?.id;modal('Add a department','Give every team a clear place in the office.',`<form id="department-form">${field('Company',`<select name="company" id="department-company" aria-label="Company">${companyOptions(company,true)}</select>`)}${field('Department name',input('name','','required maxlength="40" placeholder="e.g. Agent systems"'))}${field('Parent department',`<select name="parent" id="parent-department" aria-label="Parent department"><option value="">No parent · top level</option>${depOptions(company)}</select>`,'Choose a parent to create a sub-department.')}</form>`,`<button class="btn" data-action="close">Cancel</button><button class="btn primary" form="department-form">Add department</button>`)}
function openAddAgent(company){company=company||ws().companies.find(c=>!c.restricted)?.id;modal('Give an agent a desk','Add an agent, a sub-Donna, or a visiting employee.',`<form id="agent-form"><div class="fields-row">${field('Name',input('name','','required maxlength="28" placeholder="Agent name"'))}${field('Role',input('role','Specialist','required maxlength="55"'))}</div><div class="fields-row">${field('Office',`<select name="company" id="agent-company" aria-label="Office">${companyOptions(company)}</select>`)}${field('Department',`<select name="department" id="agent-department" aria-label="Department">${depOptions(company)}</select>`)}</div><div class="fields-row">${field('Status',`<select name="status" aria-label="Status">${Object.entries(STATUS).map(([k,s])=>`<option value="${k}" ${k==='idle'?'selected':''}>${s.label}</option>`).join('')}</select>`)}${field('Environment',`<select name="service" aria-label="Environment">${SERVICES.map(s=>`<option>${s}</option>`).join('')}</select>`)}</div>${field('Current task',input('task','','maxlength="200" placeholder="What will they work on?"'))}<label class="checkline"><input type="checkbox" name="visitor"> Visiting employee</label><div class="inline-note">This creates an agent persona and workspace record. Choose the persona in Donna chat, or use your execution bridge to run a process.</div></form>`,`<button class="btn" data-action="close">Cancel</button><button class="btn primary" form="agent-form">Add agent</button>`)}
function openAgent(id){const a=ws().agents.find(a=>a.id===id);if(!a)return;const c=ws().companies.find(c=>c.id===a.company);modal(a.name,'Agent details & workspace controls',`<div class="agent-detail-top"><div class="avatar">${esc(a.name.slice(0,2).toUpperCase())}</div><div><h3>${esc(a.role)}</h3><p>${esc(c.name)} · ${esc(c.departments.find(d=>d.id===a.department)?.name||'Visitors')}</p></div>${a.visitor?'<span class="visiting">Visiting</span>':''}</div><div class="detail-stats"><div>Sample burn<b>$${a.burn.toFixed(2)}</b></div><div>Sample outputs<b>${a.outputs}</b></div><div>Environment<b style="font-size:12px">${esc(a.service)}</b></div></div><div class="field"><label>Workspace status</label><div class="status-select-list">${Object.entries(STATUS).map(([k,s])=>`<button class="${a.status===k?'active':''}" data-action="set-status" data-id="${id}" data-status="${k}"><i class="status-dot" style="--status:${s.color}"></i>${s.label}</button>`).join('')}</div></div><form id="agent-edit" data-id="${id}">${field('Task',`<textarea name="task" aria-label="Task" maxlength="2000">${esc(a.task)}</textarea>`)}<div class="fields-row">${field('Office',`<select name="company" id="agent-company" aria-label="Office">${companyOptions(a.company)}</select>`)}${field('Department',`<select name="department" id="agent-department" aria-label="Department">${depOptions(a.company,a.department)}</select>`)}</div><label class="checkline"><input type="checkbox" name="visitor" ${a.visitor?'checked':''}> Visit this office · keep home office</label><div class="fields-row">${field('Environment',`<select name="service" aria-label="Environment">${SERVICES.map(s=>`<option ${a.service===s?'selected':''}>${s}</option>`).join('')}</select>`)}${field('Model preference',input('model',a.model,'maxlength="120"'))}</div><p class="helper">Status and assignments are local records. Saving does not start or stop a process.</p></form>`,`<button class="btn danger small" data-action="remove-agent" data-id="${id}">${icon('trash')} Remove</button><span class="left"></span><button class="btn" data-action="agent-handoff" data-id="${id}">Prepare handoff</button><button class="btn primary" form="agent-edit">Save changes</button>`)}
function openCompany(id){const c=ws().companies.find(c=>c.id===id);if(!c)return;selected=id;renderScene();modal(c.name,`${c.departments.length} departments · ${ws().agents.filter(a=>a.company===id).length} agents`,`${c.restricted?'<div class="inline-note warn">This office is visually restricted. Actual access to the app follows the private Site’s sharing policy.</div>':''}${c.restricted?"":pnBtn("office","Open office panel",c.id,"people")}<form id="company-edit" data-id="${id}"><div class="fields-row">${field('Company name',input('name',c.name,'required maxlength="45"'))}${field('Office owner',input('owner',c.owner,'required maxlength="80"'))}</div><div class="fields-row">${field('Accent color',`<input type="color" name="color" aria-label="Accent color" value="${c.color}" style="height:42px">`)}${field('Display treatment',`<select name="mask" aria-label="Display treatment"><option value="open" ${!c.restricted?'selected':''}>Open office</option><option value="grey" ${c.restricted&&c.mask!=='black'?'selected':''}>Restricted · greyed out</option><option value="black" ${c.restricted&&c.mask==='black'?'selected':''}>Restricted · blacked out</option></select>`)}</div></form><div class="section-heading">Departments<button class="btn small" data-action="add-department" data-id="${id}">${icon('plus')} Add</button></div>${c.departments.map(d=>`<div class="list-row"><span style="color:#7f9b88">${icon('layers',16)}</span><div class="row-main"><strong>${d.parent?'↳ ':''}${esc(d.name)}</strong><small>${ws().agents.filter(a=>a.department===d.id).length} agents${d.parent?' · Sub-department':''}</small></div><button class="icon-btn" data-action="edit-department" data-company="${id}" data-id="${d.id}" aria-label="Edit ${esc(d.name)}">${icon('settings',15)}</button></div>`).join('')}<div class="divider"></div><div class="section-heading">People & agents<button class="btn small" data-action="add-agent" data-id="${id}">${icon('plus')} Add agent</button></div>${ws().agents.filter(a=>a.company===id).map(a=>agentRow(a)).join('')||'<p class="empty-agents">No desks occupied yet. Add an agent to get started.</p>'}`,`<button class="btn small" data-action="duplicate-company" data-id="${id}">${icon('duplicate')} Duplicate office</button><span class="left"></span><button class="btn primary" form="company-edit">Save office</button>`,'wide')}
function agentRow(a){const s=STATUS[a.status];return `<div class="list-row"><div class="avatar">${esc(a.name.slice(0,2).toUpperCase())}</div><div class="row-main"><strong>${esc(a.name)} ${a.visitor?'<span class="visiting">Visiting</span>':''}</strong><small>${esc(a.role)} · ${esc(ws().companies.find(c=>c.id===a.company)?.name)}</small></div><span class="status-pill" style="color:${a.status==='review'?'#ab8949':a.status==='blocked'?'#b77878':'#61816a'}"><i class="status-dot" style="--status:${s.color}"></i>${s.label}</span><button class="btn small" data-action="agent" data-id="${a.id}">Open</button></div>`}
function openEditDepartment(company,id){const c=ws().companies.find(c=>c.id===company),d=c.departments.find(d=>d.id===id);modal('Edit department',c.name,`<form id="department-edit" data-company="${company}" data-id="${id}">${field('Department name',input('name',d.name,'required maxlength="40"'))}${field('Parent department',`<select name="parent" aria-label="Parent department"><option value="">No parent · top level</option>${c.departments.filter(x=>x.id!==d.id&&!x.parent).map(x=>`<option value="${x.id}" ${d.parent===x.id?'selected':''}>${esc(x.name)}</option>`).join('')}</select>`)}</form>`,`<button class="btn" data-action="company" data-id="${company}">Back to office</button><button class="btn primary" form="department-edit">Save department</button>`)}
function openAgents(){modal('Your agents','Select an agent to change status, move offices, or prepare a handoff.',`${ws().agents.map(agentRow).join('')||'<div class="empty-state">Add an agent to give your first team member a desk.</div>'}`,`<button class="btn primary" data-action="add-agent">${icon('plus')} Add agent</button>`,'wide')}
function openAddNote(){noteColor='#e4d39b';modal('Leave a sticky note','Attach a note and todos to any company.',`<form id="note-form">${field('Title',input('title','','required maxlength="70" placeholder="What should the team remember?"'))}${field('Note',`<textarea name="body" aria-label="Note" maxlength="5000" placeholder="Context, ideas, links, next steps…"></textarea>`)}${field('Attach to company',`<select name="company" aria-label="Attach to company">${companyOptions('donna',true)}</select>`)}${field('Color',`<div class="note-colors">${['#e4d39b','#b2c8be','#a8c4d2','#d3aab0'].map(c=>`<button type="button" class="note-color ${c===noteColor?'active':''}" data-action="note-color" data-color="${c}" style="background:${c}" aria-label="${c}"></button>`).join('')}</div>`)}${field('First todo (optional)',input('todo','','maxlength="250" placeholder="An actionable next step"'))}</form>`,`<button class="btn" data-action="close">Cancel</button><button class="btn primary" form="note-form">Add note</button>`)}
function openNote(id){const n=ws().notes.find(n=>n.id===id);if(!n)return;noteColor=n.color;modal('Sticky note',ws().companies.find(c=>c.id===n.company)?.name||'Workspace note',`<form id="note-edit" data-id="${id}">${field('Title',input('title',n.title,'required maxlength="70"'))}${field('Note',`<textarea name="body" aria-label="Note" maxlength="5000">${esc(n.body)}</textarea>`)}${field('Attached to',`<select name="company" aria-label="Attached to">${companyOptions(n.company,true)}</select>`)}</form><h4>Todos</h4>${n.todos.map(t=>`<label class="todo-row ${t.done?'done':''}"><input class="task-check" type="checkbox" data-todo="${t.id}" data-note="${id}" ${t.done?'checked':''}><span>${esc(t.text)}</span><button class="icon-btn" data-action="remove-todo" data-id="${t.id}" data-note="${id}" aria-label="Remove todo">${icon('close',13)}</button></label>`).join('')}<form id="todo-form" data-note="${id}" style="display:flex;gap:8px;margin-top:12px"><input name="text" aria-label="New todo" placeholder="Add a todo…" required maxlength="250"><button class="btn small">${icon('plus')} Add</button></form>`,`<button class="btn danger small" data-action="remove-note" data-id="${id}">${icon('trash')} Delete note</button><span class="left"></span><button class="btn primary" form="note-edit">Save note</button>`)}
function openQueue(tab='attention'){const w=ws();modal('Work queue','Reviews, blockers, todos, and prepared handoffs in one place.',`<button class="btn" data-action="panel-work">Panel work queue</button><div class="tabs"><button data-action="queue-tab" data-tab="attention" class="${tab==='attention'?'active':''}">Needs attention</button><button data-action="queue-tab" data-tab="todos" class="${tab==='todos'?'active':''}">Todos</button><button data-action="queue-tab" data-tab="commands" class="${tab==='commands'?'active':''}">Handoffs</button></div>${tab==='attention'?(w.agents.filter(a=>['review','blocked'].includes(a.status)).map(a=>`<div class="list-row"><div class="activity-icon">${icon(a.status==='blocked'?'flag':'eye')}</div><div class="row-main"><strong>${esc(a.task)}</strong><small>${esc(a.name)} · ${STATUS[a.status].label}</small></div><button class="btn small" data-action="agent" data-id="${a.id}">Review</button></div>`).join('')||'<div class="empty-state">No reviews or blockers. Your floor is in good shape.</div>'):tab==='todos'?(w.notes.flatMap(n=>n.todos.map(t=>`<div class="list-row"><input type="checkbox" class="task-check" data-todo="${t.id}" data-note="${n.id}" ${t.done?'checked':''}><div class="row-main"><strong style="${t.done?'text-decoration:line-through;color:#a0ada3':''}">${esc(t.text)}</strong><small>${esc(n.title)} · ${esc(w.companies.find(c=>c.id===n.company)?.name||'Workspace')}</small></div><button class="btn small" data-action="note" data-id="${n.id}">Open note</button></div>`)).join('')||'<div class="empty-state">Add a todo to a sticky note to keep track of next steps.</div>'):`<div class="inline-note">Prepared handoffs are saved locally. Export them for Donna or your execution environment. No external command has run.</div>${w.commands.slice().reverse().map(c=>`<div class="recent-command"><strong>${esc(c.text)}</strong><small>${esc(c.target)} · ${esc(c.status)} · ${new Date(c.createdAt).toLocaleString()}</small><div class="inline-actions" style="margin-top:10px"><button class="btn small" data-action="export-command" data-id="${c.id}">${icon('download')} Export handoff</button><button class="btn small" data-action="command-done" data-id="${c.id}">${icon('check')} ${c.status==='Done'?'Reopen':'Mark done'}</button></div></div>`).join('')||'<div class="empty-state">Prepare a task in the Donna panel to create your first handoff.</div>'}`}`,'','wide')}
function plot(values,color,bar=false){const max=Math.max(...values)*1.2||1;const width=340,height=135;const pts=values.map((v,i)=>[22+i*(width-42)/(values.length-1),height-18-v/max*(height-35)]);return `<svg viewBox="0 0 350 160" role="img" aria-label="${bar?'Sample output counts':'Sample compute spend'} chart">${[25,65,105,142].map(y=>`<path d="M20 ${y}h310" stroke="#e8eeea" stroke-width="1" stroke-dasharray="3 4"/>`).join('')}${bar?pts.map(([x,y])=>`<rect x="${x-6}" y="${y}" width="12" height="${142-y}" rx="3" fill="${color}" opacity=".75"/>`).join(''):`<path d="M${pts.map(p=>p.join(' ')).join('L')}L${pts.at(-1)[0]} 142L${pts[0][0]} 142Z" fill="${color}" opacity=".08"/><path d="M${pts.map(p=>p.join(' ')).join('L')}" fill="none" stroke="${color}" stroke-width="2.2"/>`}<text x="20" y="158" fill="#a2afa5" font-size="10">00:00</text><text x="154" y="158" fill="#a2afa5" font-size="10">12:00</text><text x="301" y="158" fill="#a2afa5" font-size="10">24:00</text></svg>`}
function openInsights(){const w=ws();modal('Workspace insights','A clear view of compute, output, and where work happens.',`<div class="inline-note">${w.sample?'Sample telemetry':'Manually entered telemetry'} · Charts and totals are editable workspace data. Connect an execution service to replace them with live metrics.</div><div class="insight-summary"><div>Agent burn<b>$${cost().toFixed(2)}</b></div><div>Outputs recorded<b>${outputs()}</b></div><div>Budget remaining<b>$${Math.max(0,w.budget-cost()).toFixed(2)}</b></div></div><div class="chart-grid"><div class="chart-card"><h3>Compute burn over the day</h3><p>Hourly spend · USD</p>${plot(w.telemetry.burn,'#679f80')}<div class="chart-legend"><span><i style="background:#679f80"></i>Manual / sample series</span></div></div><div class="chart-card"><h3>Agent output</h3><p>Completed outputs · each 2-hour interval</p>${plot(w.telemetry.output,'#8aaea9',true)}<div class="chart-legend"><span><i style="background:#8aaea9"></i>Recorded outputs</span></div></div></div><div class="divider"></div><h3 class="section-heading">By company</h3>${w.companies.filter(c=>!c.restricted).map(c=>{const agents=w.agents.filter(a=>a.company===c.id);return `<div class="list-row"><i class="company-dot" style="--c:${c.color}"></i><div class="row-main"><strong>${esc(c.name)}</strong><small>${agents.filter(a=>a.status==='working').length} working · ${agents.length} agents</small></div><span style="font-size:13px;color:#6b8b75">${agents.reduce((s,a)=>s+a.outputs,0)} outputs</span><b style="font-size:13px;margin-left:15px;font-weight:550">$${agents.reduce((s,a)=>s+a.burn,0).toFixed(2)}</b></div>`}).join('')}`,`<button class="btn" data-action="dashboard">${icon('settings')} Dashboard widgets</button><button class="btn primary" data-action="telemetry">Edit metrics</button>`,'wide')}
function openTelemetry(){modal('Edit workspace metrics','Record real values manually or keep the sample series.',`<form id="telemetry-form"><div class="inline-note">Values are manual. Saving them does not establish a live service connection.</div>${field('Compute spend · 12 comma-separated USD values',input('burn',ws().telemetry.burn.join(', '),'required'))}${field('Outputs · 12 comma-separated counts',input('output',ws().telemetry.output.join(', '),'required'))}<h4>Agent totals</h4>${ws().agents.map(a=>`<div class="list-row"><div class="row-main"><strong>${esc(a.name)}</strong></div><input type="number" name="burn-${a.id}" aria-label="${esc(a.name)} burn" min="0" max="100000" step="0.01" value="${a.burn}" style="width:95px"><input type="number" name="outputs-${a.id}" aria-label="${esc(a.name)} outputs" min="0" max="1000000" step="1" value="${a.outputs}" style="width:95px"></div>`).join('')}<div id="metrics-error" class="form-error"></div></form>`,`<button class="btn" data-action="insights">Back</button><button class="btn primary" form="telemetry-form">Save manual metrics</button>`,'wide')}
function openDashboard(){modal('Make this dashboard yours','Choose the information that stays visible above the floor.',`<form id="dashboard-form">${[['agents','Active agents'],['review','Needs attention'],['burn','Agent burn'],['output','Outputs today']].map(([k,t])=>`<label class="toggle-row">${t}<input type="checkbox" name="${k}" ${ws().widgets[k]?'checked':''}></label>`).join('')}<p class="helper">Keep at least one widget enabled. Charts and company summaries are always available under Insights.</p></form>`,`<button class="btn" data-action="close">Cancel</button><button class="btn primary" form="dashboard-form">Save dashboard</button>`)}
function openAccess(){modal('People & access','Define office roles and shared ownership in your workspace.',`<div class="inline-note warn">This roster is stored in your browser. It does not send invitations or grant Site access. The published Site remains private; use Sites sharing to invite collaborators.</div><div class="section-heading">Workspace roster<button class="btn small" data-action="add-member">${icon('plus')} Add person</button></div>${ws().members.map(m=>`<div class="list-row"><div class="avatar">${esc(m.name.slice(0,2).toUpperCase())}</div><div class="row-main"><strong>${esc(m.name)}</strong><small>${esc(m.email)}</small></div>${m.id==='owner'?'<span class="tag mint">Owner</span>':`<select class="member-role" data-member="${m.id}" aria-label="Role for ${esc(m.name)}">${['Co-owner','Editor','Operator','Viewer'].map(r=>`<option ${m.role===r?'selected':''}>${r}</option>`).join('')}</select><button class="icon-btn" data-action="remove-member" data-id="${m.id}" aria-label="Remove ${esc(m.name)}">${icon('close',14)}</button>`}</div>`).join('')}<div class="divider"></div><h3 class="section-heading">Role reference</h3><table class="access-table"><thead><tr><th>Role</th><th>Edit office</th><th>Assign work</th><th>Manage roles</th></tr></thead><tbody>${[['Owner / Co-owner',1,1,1],['Editor',1,1,0],['Operator',0,1,0],['Viewer',0,0,0]].map(r=>`<tr><td>${r[0]}</td>${r.slice(1).map(v=>`<td class="${v?'ok':'no'}">${v?'✓':'—'}</td>`).join('')}</tr>`).join('')}</tbody></table><div class="divider"></div><div class="section-heading">Shared office ownership</div>${ws().companies.map(c=>`<div class="list-row"><i class="company-dot" style="--c:${c.color}"></i><div class="row-main"><strong>${esc(c.name)}</strong><small>Owner: ${esc(c.owner)}</small></div><button class="btn small" data-action="company" data-id="${c.id}">Manage</button></div>`).join('')}`,'','wide')}
function openAddMember(){modal('Add a person','Create a local collaborator record. No invitation will be sent.',`<form id="member-form">${field('Name',input('name','','required maxlength="60"'))}${field('Email',input('email','','type="email" required maxlength="180"'))}${field('Workspace role',`<select name="role" aria-label="Workspace role">${['Editor','Co-owner','Operator','Viewer'].map(r=>`<option>${r}</option>`).join('')}</select>`)}</form>`,`<button class="btn" data-action="access">Back</button><button class="btn primary" form="member-form">Add to roster</button>`)}
function openConnections(){modal('Execution & connected services','Keep the control center close to where your agents work.',`<div class="inline-note">Service handoffs are available. Live execution and telemetry are not connected. No credentials are requested or stored in this app.</div><div class="connection-grid">${[['code','VSCode','Open your local editor and hand a task to Donna or a sub-Donna.'],['cpu','Local GPU','Prepare workloads for Blender, Unreal, or your local models.'],['bolt','Vast.ai','Track GPU work and export a job handoff for your existing setup.'],['layers','GitHub','Open Engineering-Intelligence-Atlas and coordinate repository work.'],['plug','Connected services','Review the connection requirements for a future live bridge.']].map(([ic,name,desc])=>`<div class="connection-card"><div class="connection-head"><span class="connection-type">${icon(ic)}</span>${name}<span class="tag">Not connected</span></div><p>${desc}</p><button class="btn small" data-action="connection" data-service="${name}">${name==='GitHub'?'Open repository':name==='VSCode'?'Open editor & handoff':'Prepare a handoff'}</button></div>`).join('')}</div>`,'','wide')}
function openConnection(service){const links={GitHub:'https://github.com/occult-kranti/engineering-intelligence-atlas',VSCode:'vscode://'};modal(service,'Execution service · not connected',`<div class="inline-note">A live bridge needs an authenticated backend that can safely reach this service. This app can export tasks now; it cannot execute them or observe remote status.</div>${links[service]?`<a class="btn" href="${links[service]}" ${service==='GitHub'?'target="_blank" rel="noopener noreferrer"':''}>${icon('external')} ${service==='GitHub'?'Open Engineering-Intelligence-Atlas':'Open VSCode'}</a><div class="divider"></div>`:''}<form id="handoff-form"><input type="hidden" name="target" value="${esc(service)}">${field('Task for this environment',`<textarea name="text" aria-label="Task for this environment" required maxlength="2000" placeholder="Describe the task, expected output, and constraints…"></textarea>`)}</form><h4>Handoff includes</h4><p class="helper">Target environment, task text, workspace, creation time, and an explicit “not executed” status. Review and run it in your existing Donna setup.</p>`,`<button class="btn" data-action="connections">Back</button><button class="btn primary" form="handoff-form">Prepare handoff</button>`)}
function openWorkspaces(){modal('Your workspaces','Keep separate copies for experiments, clients, or teams.',`${state.workspaces.map(w=>`<div class="workspace-row ${state.current===w.id?'active':''}"><span class="workspace-badge">${icon('building',16)}</span><div class="row-main"><strong>${esc(w.name)}</strong><small>${esc(w.id.slice(-7))} · ${pnCoverage(w)}${state.current===w.id?' · Current':''}</small></div>${state.current!==w.id?`<button class="btn small" data-action="switch-workspace" data-id="${w.id}">Open</button>`:'<span class="tag mint">Active</span>'}</div>`).join('')}`,`<button class="btn" data-action="import">${icon('upload')} Import</button><button class="btn" data-action="new-workspace">${icon('plus')} New blank</button><button class="btn primary" data-action="duplicate">${icon('duplicate')} Duplicate current</button>`,'wide')}
function openDuplicate(){modal('Duplicate this workspace','Create an independent copy of the entire office.',`<form id="duplicate-form">${field('Copy name',input('name',ws().name+' · Copy','required maxlength="80"'))}<div class="inline-note">Companies, departments, agents, roles, notes, metrics, and handoffs are copied. Changes in the copy will not affect the original.</div></form>`,`<button class="btn" data-action="close">Cancel</button><button class="btn primary" form="duplicate-form">Create copy</button>`)}
function openNew(){modal('Start a fresh workspace','A clean floor with a Donna office, ready for your team.',`<form id="new-form">${field('Workspace name',input('name','','required maxlength="80" placeholder="e.g. Yuga production"'))}</form>`,`<button class="btn" data-action="workspaces">Back</button><button class="btn primary" form="new-form">Create workspace</button>`)}
function openSettings(){modal('Workspace settings','Give this office a name, a budget, and a reliable backup.',`<form id="settings-form">${field('Workspace name',input('name',ws().name,'required maxlength="80"'))}${field('Daily budget · USD',input('budget',ws().budget,'required type="number" min="0.01" max="1000000" step="0.01"'),'A planning reference. This app does not enforce provider spending limits.')}</form><div class="divider"></div><h3 class="section-heading">Keep your office portable</h3><div class="inline-actions"><button class="btn" data-action="export">${icon('download')} Export JSON</button><button class="btn" data-action="import">${icon('upload')} Import a copy</button></div><p class="helper">The cloud stores the workspace after sign-in. A browser cache supports recovery during connection failures. Exports provide an independent backup.</p><div class="divider"></div><button class="btn" data-action="dashboard">${icon('settings')} Customize dashboard</button>`,`<button class="btn" data-action="close">Cancel</button><button class="btn primary" form="settings-form">Save settings</button>`)}
function openBudget(){modal('Compute budget','Plan agent spend across your office.',`<div class="insight-summary"><div>Recorded spend<b>$${cost().toFixed(2)}</b></div><div>Planning budget<b>$${Number(ws().budget).toFixed(2)}</b></div><div>Remaining<b>$${Math.max(0,ws().budget-cost()).toFixed(2)}</b></div></div><form id="budget-form">${field('Daily budget · USD',input('budget',ws().budget,'required type="number" min="0.01" max="1000000" step="0.01"'))}<div class="inline-note warn">This is a planning budget, based on sample or manually entered costs. It does not set a spending cap in Vast.ai or any model provider.</div></form>`,`<button class="btn" data-action="insights">View insights</button><button class="btn primary" form="budget-form">Save budget</button>`,'wide')}
function openActivity(){modal('Office activity','Recent updates in this browser’s workspace.',`<div class="inline-note">${ws().sample?'Initial events are examples. New edits appear here as you work.':'Workspace actions recorded in this browser.'}</div><div class="activity-list">${ws().activity.map(a=>`<div class="list-row"><div class="activity-icon">${icon(a.icon||'history')}</div><div class="row-main"><strong>${esc(a.title)}</strong><small>${esc(a.detail)} · ${esc(a.time)}</small></div></div>`).join('')||'<div class="empty-state">Your next workspace update will appear here.</div>'}</div>`,'','wide')}
function openLounge(){modal('Collaboration lounge','A shared meeting space across your companies.',`<div class="inline-note">The chairs around the table represent companies. Send a visiting employee to another office from their agent details, or drag their desk between rooms.</div><h3 class="section-heading">Companies at the table</h3>${ws().companies.filter(c=>!c.restricted).map(c=>`<div class="list-row"><i class="company-dot" style="--c:${c.color}"></i><div class="row-main"><strong>${esc(c.name)}</strong><small>${ws().agents.filter(a=>a.company===c.id&&a.visitor).length} visiting employees</small></div><button class="btn small" data-action="company" data-id="${c.id}">Open office</button></div>`).join('')}`,`<button class="btn primary" data-action="agents">Move an employee</button>`)}
function openSearch(){searchText='';modal('Find your way','Search agents, companies, departments, notes, or commands.',`<input class="popup-search" id="workspace-search" aria-label="Search workspace" placeholder="Search your workspace…" autocomplete="off"><div id="search-results"></div>`,'','wide');searchResults('')}
function searchResults(q){const w=ws();const items=[...w.companies.map(c=>({name:c.name,sub:'Company office',action:'company',id:c.id,icon:'building'})),...w.agents.map(a=>({name:a.name,sub:a.role+' · '+w.companies.find(c=>c.id===a.company)?.name,action:'agent',id:a.id,icon:'agent'})),...w.notes.map(n=>({name:n.title,sub:'Sticky note · '+n.body,action:'note',id:n.id,icon:'note'})),...w.companies.flatMap(c=>c.departments.map(d=>({name:d.name,sub:'Department · '+c.name,action:'company',id:c.id,icon:'layers'}))),...['Insights','Connections','Work queue','People & access','Settings'].map((name,i)=>({name,sub:'Workspace tools',action:['insights','connections','queue','access','settings'][i],icon:['chart','plug','queue','people','settings'][i]}))];const match=items.filter(i=>(i.name+' '+i.sub).toLowerCase().includes(q.toLowerCase()));$('#search-results').innerHTML=match.slice(0,16).map(i=>`<button class="search-result" data-action="${i.action}" data-id="${i.id||''}">${icon(i.icon)}<div><strong>${esc(i.name)}</strong><small>${esc(i.sub.slice(0,100))}</small></div></button>`).join('')||'<div class="empty-state">No matches. Try another name or department.</div>'}
function openHelp(){modal('A little guidance','Built for a few clicks, with room to explore.',`<h4>Move around the floor</h4><ul><li>Drag empty canvas to pan in any direction.</li><li>Scroll to zoom. Use Fit to bring every office back into view.</li><li>Select a desk for agent details; drag it into another office to visit.</li><li>Enable Edit layout to move entire offices and sticky notes.</li></ul><h4>Make the workspace yours</h4><ul><li>Add companies, departments, agents, or notes from Add to office.</li><li>Duplicate creates an independent copy of this workspace.</li><li>Use Insights to edit sample telemetry and dashboard widgets.</li><li>Use Export to back up the current workspace.</li></ul><h4>Keyboard</h4><div class="list-row"><div class="row-main">Search workspace</div><span class="kbd">⌘ / Ctrl K</span></div><div class="list-row"><div class="row-main">Close popup</div><span class="kbd">Esc</span></div><div class="list-row"><div class="row-main">Prepare a Donna handoff</div><span class="kbd">Enter</span></div><div class="divider"></div><p class="helper">Workspaces sync to your signed-in account. Connect your API keys to use Donna chat, saved memory, and provider services. Desktop and local GPU execution use a Donna bridge.</p>`,'','wide')}
function exportFile(name,data){const blob=new Blob([typeof data==='string'?data:JSON.stringify(data,null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
function exportWorkspace(){const w=structuredClone(ws());exportFile('daftar-'+w.name.toLowerCase().replace(/[^a-z0-9]+/g,'-')+'.json',{format:'daftar-workspace',version:1,exportedAt:new Date().toISOString(),workspace:w});toast('Workspace exported as JSON.')}
function prepareTask(text,target='Donna'){const c={id:uid(),text,target,status:'Prepared',executed:false,createdAt:new Date().toISOString(),workspace:ws().name};ws().commands.push(c);ws().messages.push({role:'user',text});ws().messages.push({role:'assistant',text:`Handoff prepared for ${target}. It’s saved in Work queue → Handoffs. Export it for your Donna setup; no external command has run.`});log(`Prepared a handoff for ${target}`,text.slice(0,90));persist();render();toast('Handoff saved. No external command has run.');return c}
function confirmRemove(kind,id){modal(`Remove ${kind}?`,'This only changes the current workspace copy.',`<p style="font-size:14px;color:#7c8e80">${kind==='agent'?'The desk and local agent record will be removed. Running processes in external services are unaffected.':'The note and its todos will be removed from this workspace.'}</p>`,`<button class="btn" data-action="close">Keep ${kind}</button><button class="btn danger" data-action="confirm-remove" data-kind="${kind}" data-id="${id}">Remove ${kind}</button>`)}
const actions={floor:()=>{close();fit()},add:addMenu,'add-company':openAddCompany,'add-agent':id=>openAddAgent(id),'add-department':id=>openAddDepartment(id),'add-note':openAddNote,company:openCompany,agent:openAgent,note:openNote,agents:openAgents,queue:()=>openQueue(),insights:openInsights,telemetry:openTelemetry,access:openAccess,'add-member':openAddMember,connections:openConnections,workspaces:openWorkspaces,duplicate:openDuplicate,'new-workspace':openNew,settings:openSettings,dashboard:openDashboard,budget:openBudget,activity:openActivity,help:openHelp,search:openSearch,close,export:exportWorkspace,import:()=>$('#import-file').click(),fit:()=>{close();fit()},'mode-floor':()=>{heatmap=false;render()},'mode-heat':()=>{heatmap=true;render();toast('Heatmap shows recorded agent statuses, not live utilization.')},layout:()=>{editLayout=!editLayout;panOnly=false;render()},select:()=>{editLayout=false;panOnly=false;render()},pan:()=>{panOnly=!panOnly;toast(panOnly?'Pan mode. Drag anywhere to move the canvas.':'Select mode restored.')},'zoom-in':()=>zoom(1.2),'zoom-out':()=>zoom(1/1.2),'chat-toggle':()=>{chatCollapsed=!chatCollapsed;chatPosition=null;render()},'chat-history':()=>openQueue('commands'),'sample-info':()=>modal('Your editable office','A working workspace with transparent data sources.','<div class="inline-note">The initial agents, tasks, costs, outputs, and activity are sample records. Edit them freely or create a blank workspace for your own team.</div><p class="helper">Workspaces sync to cloud storage after sign-in. Workspace roles control cloud edits; restricted zones are visual treatments. Connect APIs for Donna chat and provider actions. Desktop execution requires a Donna bridge.</p>',`<button class="btn" data-action="new-workspace">Start blank</button><button class="btn primary" data-action="close">Got it</button>`),'mobile-nav':()=>modal('Your workspace','Choose a destination.',`<div class="nav-list">${[['floor','Office floor','floor'],['layers','Agent panels','panels'],['people','Office managers','managers'],['spark','Yap Convertor','open-yap'],['layers','Tools & references','atlas-library'],['queue','Work queue','panel-work'],['chart','Insights','insights'],['people','People & access','access'],['plug','Connections','connections'],['building','Workspaces','workspaces'],['settings','Settings','settings']].map(([i,t,a])=>`<button class="nav-item" data-action="${a}">${icon(i)}${t}</button>`).join('')}</div>`)};
document.addEventListener('click',e=>{const b=e.target.closest('[data-action]');if(!b)return;const a=b.dataset.action,id=b.dataset.id;if(actions[a]){actions[a](id);return;}if(a==='focus-company'){if(panelUI.active)pnFloor();const c=ws().companies.find(c=>c.id===id);close();if(chart())setBoard("depth");selected=id;const cv=$('.canvas-view');view.zoom=Math.min(1.15,Math.min((cv.clientWidth-100)/c.w,(cv.clientHeight-70)/c.h));const cp=project(c.x+c.w/2,c.y+c.h/2);view.x=cv.clientWidth/2-cp.x*view.zoom;view.y=cv.clientHeight/2-cp.y*view.zoom;renderScene();return;}if(a==='set-status'){const ag=ws().agents.find(a=>a.id===id);ag.status=b.dataset.status;changed(`${ag.name} marked ${STATUS[ag.status].label.toLowerCase()}`);openAgent(id)}else if(a==='queue-tab')openQueue(b.dataset.tab);else if(a==='connection')openConnection(b.dataset.service);else if(a==='edit-department')openEditDepartment(b.dataset.company,id);else if(a==='note-color'){noteColor=b.dataset.color;$$('.note-color').forEach(x=>x.classList.toggle('active',x.dataset.color===noteColor))}else if(a==='remove-agent')confirmRemove('agent',id);else if(a==='remove-note')confirmRemove('note',id);else if(a==='confirm-remove'){if(b.dataset.kind==='agent')ws().agents=ws().agents.filter(a=>a.id!==id);else ws().notes=ws().notes.filter(n=>n.id!==id);close();changed(`Removed a ${b.dataset.kind}`);toast(`${b.dataset.kind==='agent'?'Agent':'Note'} removed.`)}else if(a==='remove-todo'){const n=ws().notes.find(n=>n.id===b.dataset.note);n.todos=n.todos.filter(t=>t.id!==id);persist();openNote(n.id);render()}else if(a==='remove-member'){ws().members=ws().members.filter(m=>m.id!==id);changed('Updated collaborator roster');openAccess()}else if(a==='switch-workspace'){state.current=id;selected=null;close();persist();render();fit();toast(`Opened ${ws().name}`)}else if(a==='duplicate-company'){const c=structuredClone(ws().companies.find(c=>c.id===id)),oldid=c.id;const depMap={};c.id=uid();c.name+=' · Copy';c.x=bounds().right+35;c.y=100;c.departments.forEach(d=>{depMap[d.id]=uid()});c.departments.forEach(d=>{d.id=depMap[d.id];d.parent=depMap[d.parent]||''});ws().companies.push(c);ws().agents.filter(a=>a.company===oldid).forEach(a=>{const n=structuredClone(a);n.id=uid();n.name+=' copy';n.company=c.id;n.home=c.id;n.department=depMap[a.department];n.visitor=false;ws().agents.push(n)});close();changed(`Duplicated ${c.name}`);fit();toast('Independent office copy created.')}else if(a==='export-command'){const c=ws().commands.find(c=>c.id===id);exportFile('donna-handoff-'+id.slice(0,8)+'.json',c);toast('Handoff exported.')}else if(a==='command-done'){const c=ws().commands.find(c=>c.id===id);c.status=c.status==='Done'?'Prepared':'Done';changed(`Handoff marked ${c.status.toLowerCase()}`);openQueue('commands')}else if(a==='agent-handoff'){const ag=ws().agents.find(a=>a.id===id);const task=$('[name=task]', $('#agent-edit'))?.value||ag.task;const c=prepareTask(task||`Review work for ${ag.name}`,`${ag.name} · ${ag.service}`);close();openQueue('commands')}});
document.addEventListener('input',e=>{if(e.target.id==='workspace-search')searchResults(e.target.value)});
document.addEventListener('change',e=>{const t=e.target;if(t.id==='status-filter'){filter=t.value;renderScene()}if(t.id==='agent-company')$('#agent-department').innerHTML=depOptions(t.value);if(t.id==='department-company')$('#parent-department').innerHTML='<option value="">No parent · top level</option>'+depOptions(t.value);if(t.dataset.todo){const n=ws().notes.find(n=>n.id===t.dataset.note);n.todos.find(d=>d.id===t.dataset.todo).done=t.checked;persist();render();if(activeModal==='Sticky note')openNote(n.id);else openQueue('todos')}if(t.dataset.member){ws().members.find(m=>m.id===t.dataset.member).role=t.value;changed('Updated a workspace role');toast('Local role updated. Site sharing is unchanged.')}});
document.addEventListener('submit',e=>{e.preventDefault();const f=e.target,d=Object.fromEntries(new FormData(f));if(f.id==='chat-form'){const text=$('#chat-input').value.trim();if(text)prepareTask(text,$('#chat-target').value);return;}if(f.id==='company-form'){if(ws().companies.length>=80)return toast('This workspace has reached 80 office locations.');if(!d.name.trim()||!d.department.trim())return toast('Enter a company and department name.');const c={id:uid(),parentCompanyId:d.parentCompanyId||'',name:d.name.trim(),code:d.name.slice(0,2).toUpperCase(),color:d.color,...nextOfficePoint(),w:430,h:330,owner:d.owner,departments:[{id:uid(),name:d.department,parent:''}],restricted:d.restricted==='on',mask:'grey'};ws().companies.push(c);close();if(chart())boardMode='depth';changed(`Created ${c.name}`);fit();toast('Office created. Select it to add agents.')}else if(f.id==='department-form'){const c=ws().companies.find(c=>c.id===d.company);c.departments.push({id:uid(),name:d.name.trim(),parent:d.parent});const count=c.departments.length;const oldH=c.h;c.h=Math.max(c.h,80+Math.ceil(count/(c.w>=400?2:1))*200);ws().companies.filter(o=>o.id!==c.id&&o.y>=c.y+oldH&&o.x<c.x+c.w&&o.x+o.w>c.x).forEach(o=>o.y+=c.h-oldH);close();changed(`Added ${d.name} to ${c.name}`);fit();toast('Department added.')}else if(f.id==='agent-form'){ws().agents.push({id:uid(),name:d.name.trim(),role:d.role,company:d.company,home:d.company,department:d.department,status:d.status,task:d.task,service:d.service,model:'Auto · cheapest suitable',burn:0,outputs:0,visitor:d.visitor==='on'});close();changed(`Added ${d.name}`);toast('Agent added to the office.')}else if(f.id==='agent-edit'){const a=ws().agents.find(a=>a.id===f.dataset.id);a.task=d.task;a.company=d.company;a.department=d.department;a.service=d.service;a.model=d.model;a.visitor=d.visitor==='on';if(!a.visitor)a.home=d.company;delete a.position;close();changed(`Updated ${a.name}`);toast('Agent details saved.')}else if(f.id==='company-edit'){const c=ws().companies.find(c=>c.id===f.dataset.id);c.name=d.name;c.owner=d.owner;c.color=d.color;c.restricted=d.mask!=='open';c.mask=d.mask;close();changed(`Updated ${c.name}`);toast('Office settings saved.')}else if(f.id==='department-edit'){const c=ws().companies.find(c=>c.id===f.dataset.company),dep=c.departments.find(dep=>dep.id===f.dataset.id);if(d.parent===dep.id)return;dep.name=d.name;dep.parent=d.parent;changed('Updated department');openCompany(c.id);toast('Department saved.')}else if(f.id==='note-form'){const co=ws().companies.find(c=>c.id===d.company);ws().notes.push({id:uid(),title:d.title,body:d.body,company:d.company,color:noteColor,x:co.x+co.w-165,y:co.y+co.h-40,todos:d.todo?.trim()?[{id:uid(),text:d.todo,done:false}]:[]});close();changed(`Added note: ${d.title}`);toast('Sticky note added.')}else if(f.id==='note-edit'){const n=ws().notes.find(n=>n.id===f.dataset.id);n.title=d.title;n.body=d.body;n.company=d.company;close();changed('Updated sticky note');toast('Note saved.')}else if(f.id==='todo-form'){const n=ws().notes.find(n=>n.id===f.dataset.note);if(!d.text.trim())return;n.todos.push({id:uid(),text:d.text,done:false});persist();render();openNote(n.id)}else if(f.id==='member-form'){ws().members.push({id:uid(),name:d.name,email:d.email,role:d.role});changed(`Added ${d.name} to local roster`);openAccess();toast('Person added to the local roster.')}else if(f.id==='duplicate-form'){const copy=structuredClone(ws());copy.id=uid();copy.name=d.name;copy.createdAt=new Date().toISOString();state.workspaces.push(copy);state.current=copy.id;selected=null;close();changed('Workspace duplicated');fit();toast('Independent workspace copy created.')}else if(f.id==='new-form'){const w=seed();w.name=d.name;w.companies=w.companies.slice(0,1);w.agents=[];w.notes=[];w.activity=[];w.telemetry={burn:Array(12).fill(0),output:Array(12).fill(0)};w.sample=false;state.workspaces.push(w);state.current=w.id;selected=null;close();changed('Created a fresh workspace');fit()}else if(f.id==='settings-form'){ws().name=d.name;ws().budget=+d.budget;close();changed('Saved workspace settings');toast('Settings saved.')}else if(f.id==='budget-form'){ws().budget=+d.budget;close();changed('Updated planning budget');toast('Planning budget saved.')}else if(f.id==='dashboard-form'){const widgets=Object.fromEntries(Object.keys(ws().widgets).map(k=>[k,d[k]==='on']));if(!Object.values(widgets).some(Boolean)){toast('Keep at least one widget enabled.');return;}ws().widgets=widgets;close();changed('Customized dashboard');toast('Dashboard updated.')}else if(f.id==='telemetry-form'){const burn=d.burn.split(',').map(s=>Number(s.trim())),output=d.output.split(',').map(s=>Number(s.trim()));if(burn.length!==12||output.length!==12||[...burn,...output].some(n=>!Number.isFinite(n)||n<0)||output.some(n=>!Number.isInteger(n))){$('#metrics-error').textContent='Enter exactly 12 non-negative values for each series. Outputs must be whole numbers.';return;}ws().telemetry={burn,output};ws().agents.forEach(a=>{a.burn=+d['burn-'+a.id];a.outputs=+d['outputs-'+a.id]});ws().sample=false;changed('Updated manual telemetry');openInsights();toast('Manual metrics saved.')}else if(f.id==='handoff-form'){prepareTask(d.text,d.target);openQueue('commands')}});
document.addEventListener('keydown',e=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();openSearch()}if(e.key==='Escape'&&activeModal)close();if(e.key==='Enter'&&e.target.id==='chat-input'&&!e.shiftKey){e.preventDefault();$('#chat-form').requestSubmit()}if(e.key==='Tab'&&activeModal){const focus=$$('button:not([disabled]),input:not([type=hidden]),select,textarea,a[href]', $('.modal'));const first=focus[0],last=focus.at(-1);if(e.shiftKey&&document.activeElement===first){last.focus();e.preventDefault()}else if(!e.shiftKey&&document.activeElement===last){first.focus();e.preventDefault()}}});
$('#modal-root').addEventListener('click',e=>{if(e.target.classList.contains('modal-backdrop'))close()});
function validateImport(data){const safeID=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(v);if(data.format!=='daftar-workspace'||data.version!==1||!data.workspace)throw Error('Choose a Daftar workspace export (version 1).');const w=data.workspace;if(!w.name||!Array.isArray(w.companies)||!w.companies.length||w.companies.length>80||!Array.isArray(w.agents)||w.agents.length>500||!Array.isArray(w.notes)||w.notes.length>500)throw Error('This file is not a valid workspace.');const ids=new Set();for(const c of w.companies){if(!safeID(c.id)||ids.has(c.id)||!c.name||!/^#[0-9a-f]{6}$/i.test(c.color)||![c.x,c.y,c.w,c.h].every(Number.isFinite)||c.w<250||c.h<180||!Array.isArray(c.departments)||!c.departments.length)throw Error('An office has invalid data.');ids.add(c.id);for(const dep of c.departments)if(!safeID(dep.id)||typeof dep.name!=='string')throw Error('Invalid department.')}for(const a of w.agents)if(!safeID(a.id)||!ids.has(a.company)||!STATUS[a.status]||typeof a.name!=='string'||![a.burn,a.outputs].every(n=>Number.isFinite(n)&&n>=0)||a.position&&![a.position.x,a.position.y].every(Number.isFinite))throw Error('An agent has invalid data.');for(const n of w.notes)if(!safeID(n.id)||typeof n.title!=='string'||!/^#[0-9a-f]{6}$/i.test(n.color)||![n.x,n.y].every(Number.isFinite)||!Array.isArray(n.todos)||n.todos.some(t=>!safeID(t.id)||typeof t.text!=='string'))throw Error('Invalid sticky note.');if(!Number.isFinite(w.budget)||w.budget<=0||!w.telemetry||!['burn','output'].every(k=>Array.isArray(w.telemetry[k])&&w.telemetry[k].length===12&&w.telemetry[k].every(n=>Number.isFinite(n)&&n>=0)))throw Error('Invalid metrics.');for(const k of ['members','commands','messages','activity'])if(!Array.isArray(w[k]))throw Error('Workspace metadata is missing.');if(w.commands.some(c=>!safeID(c.id))||w.members.some(m=>!safeID(m.id)))throw Error('Invalid workspace record ID.');checkTree(w); validateManagerAssignments(w);w.widgets={agents:true,review:true,burn:true,output:true,...w.widgets};return w}
$('#import-file').addEventListener('change',async e=>{const file=e.target.files[0];if(!file)return;try{if(file.size>4*1024*1024)throw Error('Choose a workspace smaller than 4 MB.');const w=validateImport(JSON.parse(await file.text()));w.id=uid();w.name+=' · Imported';state.workspaces.push(w);state.current=w.id;close();changed('Imported a workspace copy');fit();toast('Workspace imported as a new copy.')}catch(err){toast(err.message||'Could not import this file.')}e.target.value=''});


// Hosted services: identity, encrypted credentials, saved conversations and memory.
const cloud={ready:false,status:'Connecting…',credentials:[],user:null,dirty:new Set(state.pendingSync||[]),saving:false,blocked:false,pending:false,messages:[],conversationId:null,workspaceId:state.current,conversations:[],memories:[],vaultReady:false};
let syncTimer,selectedCredential=state.credentialId||'',selectedPersona='Donna';
async function apiCall(path,{method='GET',body}={}){const r=await fetch(path,{method,headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined,credentials:'same-origin'});let data;try{data=await r.json()}catch{throw Error('Cloud service is not reachable. Your browser copy is preserved.')}if(!r.ok){const e=Error(data.error||'The request could not complete.');e.status=r.status;throw e}return data}
const localPersist=persist;
persist=function(){if(cloud.ready&&!cloud.blocked){cloud.dirty.add(state.current);state.pendingSync=[...cloud.dirty];clearTimeout(syncTimer);syncTimer=setTimeout(flushCloud,550)}localPersist();updateCloudLabel()};
function updateCloudLabel(){const e=$('#save-state');if(e)e.textContent=cloud.status;}
async function flushCloud(){if(!cloud.ready||cloud.saving||cloud.blocked)return;cloud.saving=true;let activeId;try{while(cloud.dirty.size){const id=cloud.dirty.values().next().value;activeId=id;cloud.dirty.delete(id);const w=state.workspaces.find(w=>w.id===id);if(!w)continue;if(w._role&&['Viewer','Operator'].includes(w._role)){cloud.status='Read only · edits are local';updateCloudLabel();continue;}const snapshot=JSON.stringify(w);cloud.status='Saving to cloud…';updateCloudLabel();const result=await apiCall('/api/workspaces/'+id,{method:'PUT',body:{workspace:w,revision:w._revision||0}});const wasChanged=JSON.stringify(w)!==snapshot;w._revision=result.revision;w._role=result.role;w._ownerId=result.ownerId;if(wasChanged)cloud.dirty.add(id);state.pendingSync=[...cloud.dirty];localPersist();}cloud.status='Saved to cloud';}catch(e){if(activeId)cloud.dirty.add(activeId);state.pendingSync=[...cloud.dirty];localPersist();cloud.status=e.status===409?'Conflict · export local copy':'Cloud save failed · browser copy kept';if(e.status===409||e.status===403)cloud.blocked=true;toast(e.message)}finally{cloud.saving=false;updateCloudLabel()}}
async function refreshCloud(){if(cloud.ready&&cloud.dirty.size&&!cloud.blocked){await flushCloud();if(cloud.dirty.size)return;}try{const d=await apiCall('/api/bootstrap');cloud.ready=true;cloud.user=d.user;cloud.directory=d.directory||[];cloud.credentials=d.credentials;cloud.vaultReady=d.vaultReady;cloud.blocked=false;if(d.workspaces.length){const merged=d.workspaces;for(const id of cloud.dirty){const local=state.workspaces.find(w=>w.id===id),i=merged.findIndex(w=>w.id===id);if(!local)continue;if(i>=0&&local._revision!==merged[i]._revision){cloud.blocked=true;cloud.status='Conflict · export local copy';render();return;}if(i>=0)merged[i]=local;else merged.push(local);}state.workspaces=merged;if(!merged.some(w=>w.id===state.current))state.current=merged[0].id;}else{for(const w of state.workspaces)cloud.dirty.add(w.id)}cloud.status='Cloud connected';if(!cloud.credentials.some(c=>c.id===selectedCredential))selectedCredential=cloud.credentials.find(c=>['openai','anthropic','custom'].includes(c.provider))?.id||'';localPersist();render();if(cloud.dirty.size)await flushCloud();}catch(e){cloud.ready=false;cloud.status=e.status===401?'Sign in to sync':'Browser copy · cloud unavailable';render();}}
const baseRender=render;
render=function(){if(cloud.workspaceId!==state.current){cloud.workspaceId=state.current;selectedPersona='Donna';pointer=null;}if(selectedPersona!=='Donna'&&!currentManager()&&!ws().agents.some(x=>x.id===selectedPersona))selectedPersona='Donna';baseRender();refreshRecipient();const nav=$('.nav-list');nav?.insertAdjacentHTML('beforeend',`<button class="nav-item" data-action="memory">${icon('layers')}<span>Donna memory</span></button>`);const foot=$('.below-canvas div');if(foot)foot.innerHTML=`${icon(cloud.ready?'check':'clock')}<span id="save-state">${esc(cloud.status)}</span><span>·</span><button data-action="sync">${cloud.ready?'Refresh cloud':'Connect cloud'}</button>`;const buttons=$$('.nav-item');buttons.forEach(b=>b.title=b.textContent.trim());};
function providerOptions(){return `<option value="">Choose a model connection</option>${cloud.credentials.filter(c=>['openai','anthropic','custom'].includes(c.provider)).map(c=>`<option value="${c.id}" ${selectedCredential===c.id?'selected':''}>${esc(c.label)} · ${esc(c.model)}</option>`).join('')}`}
function cloudMessage(m){const result=m.result;const content=m.role==='assistant'?result?.reply||m.text||m.content:m.text||m.content;return `<div class="chat-message ${m.role==='user'?'user':''}" style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(content)}${result?.actions?.length?`<div class="chat-time">${result.actions.length} proposed workspace edits</div><button class="btn small" data-action="review-actions" data-message="${esc(m.id||'latest')}">Review proposals</button>`:''}${result?.usage?`<div class="chat-time">${esc(result.model)} · ${result.usage.total_tokens||((result.usage.input_tokens||0)+(result.usage.output_tokens||0))||result.usage.completion_tokens||0} tokens</div>`:''}</div>`}
renderChat=function(){const c=cloud.credentials.find(c=>c.id===selectedCredential);return `<section class="chat ${chatCollapsed?'collapsed':''}" style="${chatPosition?`left:${chatPosition.x}px;top:${chatPosition.y}px;right:auto;bottom:auto;`:''}" aria-label="Movable Donna control panel"><div class="chat-header"><div class="donna-symbol">d</div><div><strong>${esc(personaName())}</strong><small><i class="status-dot" style="--status:${c?'#78ad8c':'#c6ae7a'}"></i>${c?esc(c.label+' · '+c.model):'Office chat'}</small></div><button class="icon-btn" data-action="chat-toggle" aria-label="${chatCollapsed?'Expand':'Minimize'} Donna panel">${icon(chatCollapsed?'plus':'minus')}</button><button class="icon-btn" data-action="chat-history" aria-label="Chat history & full conversation" title="Chat history & full conversation">${icon('history')}</button></div><div class="chat-body"><div class="mini-person"><select id="quick-persona" aria-label="Chat recipient">${peopleMenu()}</select><button class="btn" data-action="managers">Team</button></div><div class="chat-content">${cloud.messages.length?cloud.messages.slice(-4).map(cloudMessage).join(''):`<div class="chat-message"><strong>${esc(activeScope())}</strong><br>${esc(currentManager()?.task||currentManager()?.role||"Choose a manager or ask Donna to coordinate the work.")}</div><div class="quick-actions"><button data-action="connections">${icon('plug',12)} Connect API</button><button data-action="memory">${icon('layers',12)} Memory</button><button data-action="queue">Queue</button></div>`}${cloud.pending?`<div class="chat-message">${esc(personaName())} is thinking…</div>`:''}</div><form id="chat-form" class="chat-compose"><textarea id="chat-input" aria-label="Task for Donna" placeholder="Talk to ${esc(personaName())}…" maxlength="8000" ${cloud.pending?'disabled':''}></textarea><div class="compose-footer"><select id="model-connection" aria-label="Model connection">${providerOptions()}</select><button type="button" class="icon-btn" data-action="chat-settings" title="Donna & sub-Donna settings" aria-label="Donna & sub-Donna settings">${icon('settings',12)}</button><button class="send-btn" title="Send to ${esc(personaName())}" aria-label="Send to ${esc(personaName())}" ${cloud.pending?'disabled':''}>${icon('send')}</button></div></form><div style="font-size:9px;color:#9aa79c;padding:0 13px 10px">${c?'Sends the selected context to your model.':'API keys stay in the server vault.'}</div></div></section>`};
async function sendDonna(message){return dispatchDonna(message)}
async function openCloudConnections(){if(!cloud.ready){modal('Connect your workspace','Cloud storage and API credentials use your signed-in account.',`<div class="inline-note">${esc(cloud.status)}. Refresh cloud to check the connection.</div><a class="btn primary" href="/signin-with-chatgpt?return_to=/" target="_top">Sign in with ChatGPT</a><p class="helper">The local preview uses a test identity and disables credential storage. Use the published Site for real API keys.</p>`,`<button class="btn" data-action="sync">Refresh cloud</button>`);return;}try{cloud.credentials=(await apiCall('/api/credentials')).credentials}catch(e){toast(e.message);return;}modal('Connections & API vault','Your credentials, encrypted on the server and scoped to your account.',`${!cloud.vaultReady?'<div class="inline-note warn">Credential storage is unavailable in this preview. Add real API keys only on the published Site.</div>':'<div class="inline-note">Paste a provider API key once. The server encrypts it before storage. Keys never enter workspace exports, browser storage, or Donna’s model context.</div>'}<div class="connection-grid">${[['openai','OpenAI / Codex API','Use an OpenAI platform API key and a model your account supports.'],['anthropic','Claude API','Use a Claude API key. Choose the exact model ID in your account.'],['vast','Vast.ai','List existing GPU instances and explicitly start or stop them.'],['custom','Custom model API','Connect an OpenAI-compatible HTTPS API, including a hosted local model.'],['bridge','Donna execution bridge','Send jobs to an authenticated HTTPS bridge on your VPS or GPU host.']].map(([p,t,desc])=>`<div class="connection-card"><div class="connection-head">${icon(p==='vast'?'cpu':p==='bridge'?'plug':'code')}<span>${t}</span><span class="tag">${cloud.credentials.filter(c=>c.provider===p).length} saved</span></div><p>${desc}</p><button class="btn small" data-action="vault-add" data-provider="${p}" ${!cloud.vaultReady&&p!=='bridge'?'disabled':''}>${icon('plus')} ${p==='bridge'?'Connect VPS':'Add credential'}</button></div>`).join('')}</div><div class="divider"></div><h3 class="section-heading">Saved connections</h3>${cloud.credentials.map(c=>`<div class="list-row"><div class="row-main"><strong>${esc(c.label)}</strong><small>${esc(c.provider)} · •••• ${esc(c.last_four)} ${c.model?'· '+esc(c.model):''}</small></div><button class="btn small" data-action="vault-config" data-id="${c.id}">Settings</button><button class="btn small" data-action="vault-test" data-id="${c.id}">Test</button>${c.provider==='vast'?`<button class="btn small" data-action="vast-instances" data-id="${c.id}">Instances</button>`:c.provider==='bridge'?`<button class="btn small" data-action="bridge-history" data-id="${c.id}">Jobs</button><button class="btn small" data-action="bridge-job" data-id="${c.id}">Send job</button>`:''}<button class="icon-btn" data-action="vault-remove" data-id="${c.id}" aria-label="Remove ${esc(c.label)}">${icon('trash',15)}</button></div>`).join('')||'<div class="empty-state">Your office is ready for its first API connection.</div>'}<p class="helper">OpenAI and Claude subscriptions do not replace provider API billing. ChatGPT or Claude browser session tokens are not supported here. The native bridge queues model jobs. Desktop tools need a compatible host runner.</p>`,`<button class="btn" data-action="bridge-help">VPS setup</button><button class="btn primary" data-action="close">Done</button>`,'wide')}
function openVaultAdd(provider){if(provider==='bridge')return bridgeHelp();if(!cloud.ready||!cloud.vaultReady){openCloudConnections();return;}const names={openai:'OpenAI / Codex API',anthropic:'Claude API',vast:'Vast.ai',custom:'Custom model API',bridge:'Donna execution bridge'};modal('Add '+names[provider],'Keys are encrypted at rest and never shown again.',`<form id="vault-form" data-provider="${provider}" autocomplete="off">${field('Connection label',input('label',names[provider],'required maxlength="80"'))}${field('API token',`<input type="password" name="token" aria-label="API token" required minlength="8" maxlength="10000" autocomplete="new-password" spellcheck="false" placeholder="Paste your API key here">`)}${['custom','bridge'].includes(provider)?field('HTTPS base URL',input('baseUrl','','type="url" required placeholder="https://your-service.example.com/v1"'),'Use /v1 for compatible models. Use your bridge root URL for execution. Only public HTTPS endpoints are supported.'):''}${['openai','anthropic','custom'].includes(provider)?`<div class="fields-row">${field('Model ID',input('model',provider==='anthropic'?'claude-sonnet-5-5':provider==='openai'?'gpt-5':'','required maxlength="100"'))}${field('Max output tokens',input('maxTokens','2048','type="number" min="256" max="8192" required'))}</div>`:''}${provider==='anthropic'?field('Anthropic workspace ID · optional',input('workspaceId','','maxlength="100"'),'Only needed if your API key can act on multiple workspaces.'):''}<div class="inline-note">Saving stores this token in your private server vault. Test checks the provider connection without generating a chat response. Provider usage is billed by that provider.</div><div id="vault-error" class="form-error"></div></form>`,`<button class="btn" data-action="connections">Cancel</button><button class="btn primary" id="vault-submit" form="vault-form">${icon('lock')} Save encrypted token</button>`)}
async function testCredential(id){toast('Testing provider connection…');try{const r=await apiCall('/api/credentials/'+id+'/test',{method:'POST',body:{workspaceId:ws().id}});if(r.bridge)return bridgeVerified(id,r.bridge);modal('Connection verified','The provider accepted your saved credential.',`<div class="inline-note">The API test succeeded. ${r.models?.length?'Available model IDs are listed below.':'Chat and job execution have not run.'}</div>${r.models?.length?`<pre style="font-size:12px;white-space:pre-wrap;max-height:260px;overflow:auto">${esc(r.models.join('\n'))}</pre>`:''}`,`<button class="btn primary" data-action="connections">Back to connections</button>`)}catch(e){toast(e.message)}}
function removeCredential(id){const c=cloud.credentials.find(c=>c.id===id);modal('Remove saved credential?',c?.label||'API vault',`<div class="inline-note">${c?.provider==='bridge'?'This deletes your saved bridge token and local job receipts from Daftar. Jobs and artifacts on the host are unchanged. Revoke access separately on your VPS.':'This removes the encrypted credential from Daftar. To revoke the underlying API key, use the provider’s console. Existing chat history is preserved.'}</div>`,`<button class="btn" data-action="connections">Keep credential</button><button class="btn danger" data-action="vault-remove-confirm" data-id="${id}">Remove from vault</button>`)}
async function openConversations(){if(!cloud.ready){openCloudConnections();return;}try{cloud.conversations=(await apiCall('/api/conversations?workspace='+ws().id)).conversations;const nameById=new Map(managerRoster(ws()).map(m=>[m.id,m.name]));modal('Donna conversations','Private chat history, saved to your account for this workspace.',`<div class="inline-actions" style="margin-bottom:18px"><button class="btn primary" data-action="new-chat">${icon('plus')} New conversation</button><button class="btn" data-action="full-chat">Open current chat</button><button class="btn" data-action="memory">${icon('layers')} Memory</button></div>${cloud.conversations.map(c=>`<div class="list-row"><span style="color:#729880">${icon('chat',18)}</span><div class="row-main"><strong>${esc(c.title)}</strong><small>${esc(nameById.get(c.managerId)||'Donna')} · ${new Date(c.created_at).toLocaleString()}</small></div><button class="btn small" data-action="load-chat" data-id="${c.id}">Open</button></div>`).join('')||'<div class="empty-state">Connect a model and send a message to start your first saved conversation.</div>'}`,'','wide')}catch(e){toast(e.message)}}
async function loadConversation(id){const key=ws().id;try{const d=await apiCall('/api/conversations/'+encodeURIComponent(id));if(ws().id!==key)return;const target=d.conversation.managerId||'Donna';if(session(target).pending)return toast('That conversation has a request in progress.');if(!assignPersona(target))return;cloud.conversationId=id;cloud.messages=d.messages;openFullChat();render()}catch(e){toast(e.message)}}
function openFullChat(){const host=cloud.credentials.find(c=>c.provider==='bridge'&&(!c.extra.workspaceId||c.extra.workspaceId===ws().id));modal(personaName()+' · Conversation',activeScope(),`<div class="fields-row"><div class="field"><label>Model connection</label><select id="full-model" aria-label="Model connection">${providerOptions()}</select></div><div class="field"><label>Persona</label><select id="full-persona" aria-label="Persona">${peopleMenu()}</select></div></div><div class="full-chat-log">${cloud.messages.map(cloudMessage).join('')||`<div class="empty-state">${esc(currentManager()?.task||currentManager()?.role||"Ask Donna about your managers or hand off a brief.")}</div>`}${cloud.pending?`<div class="chat-message">${esc(personaName())} is thinking…</div>`:''}</div><form id="full-chat-form">${field('Message',`<textarea name="message" aria-label="Message" required maxlength="8000" placeholder="What should ${esc(personaName())} work on?" ${cloud.pending?'disabled':''}>${esc(session().draft)}</textarea>`)}<p class="helper">${chatCopy()}</p></form>`,`<button class="btn" data-action="managers">Managers</button><button class="btn" data-action="chat-history">History</button><button class="btn" data-action="new-chat">New</button>${currentManager()&&session().messages.some(m=>m.role==='assistant')?'<button class="btn" data-action="manager-draft">Brief Donna</button>':''}<button class="btn" data-action="export-chat">${icon('download')} Export chat</button>${host?`<button class="btn" data-action="bridge-draft" data-id="${host.id}">Review VPS job</button>`:''}<button class="btn primary" form="full-chat-form" ${cloud.pending?'disabled':''}>Send to ${esc(personaName())}</button>`,'wide');const log=$('.full-chat-log');if(log)log.scrollTop=log.scrollHeight}
async function openMemory(){if(!cloud.ready){openCloudConnections();return;}try{cloud.memories=(await apiCall('/api/memories?workspace='+ws().id)).memories;modal('Donna memory','Persistent context for you and your sub-Donnas.',`<div class="inline-note">Memories belong to your account and this workspace. The 30 most recent entries are included in model requests. Save project decisions and preferences here, not credentials.</div><form id="memory-form">${field('Memory title',input('title','','required maxlength="100" placeholder="e.g. Yuga rendering requirements"'))}${field('What should Donna remember?',`<textarea name="content" aria-label="What should Donna remember?" required maxlength="5000"></textarea>`)}<button class="btn primary">${icon('plus')} Save memory</button></form><div class="divider"></div>${cloud.memories.map(m=>`<div class="recent-command"><strong>${esc(m.title)}</strong><p style="font-size:13px;white-space:pre-wrap;line-height:1.7;color:#7c8f81">${esc(m.content)}</p><small>${new Date(m.created_at).toLocaleString()}</small><button class="btn small" style="margin-top:10px" data-action="forget-memory" data-id="${m.id}">${icon('trash')} Forget</button></div>`).join('')||'<div class="empty-state">Save a memory to carry project context into future conversations.</div>'}`,'','wide')}catch(e){toast(e.message)}}
function reviewActions(id){const m=cloud.messages.find(m=>m.id===id)||cloud.messages.at(-1);if(!m?.result?.actions)return;modal('Review Donna’s proposals','These changes have not been applied yet.',`${m.result.actions.map((a,i)=>`<div class="recent-command"><strong>${esc(String(a.type||'Proposed edit').replaceAll('_',' '))}</strong><pre style="white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px;line-height:1.7;color:#7a8d7f">${esc(JSON.stringify(a,null,2))}</pre><button class="btn primary small" data-action="apply-proposal" data-message="${m.id}" data-index="${i}">${a._applied?'Applied':'Apply this change'}</button></div>`).join('')}`,'','wide')}
async function applyProposal(id,index){const m=cloud.messages.find(m=>m.id===id),a=m?.result?.actions[index];if(!a||a._applied)return;await flushCloud();try{const d=await apiCall('/api/actions',{method:'POST',body:{workspaceId:ws().id,action:a,requestId:uid()}});if(d.workspace){const i=state.workspaces.findIndex(w=>w.id===d.workspace.id);state.workspaces[i]=d.workspace;localPersist();}a._applied=true;render();reviewActions(id);toast(a.type==='remember'?'Memory saved.':'Donna’s workspace edit was applied.')}catch(e){toast(e.message)}}
async function openVast(id){toast('Loading Vast.ai instances…');try{const d=await apiCall('/api/vast/instances',{method:'POST',body:{credentialId:id}});modal('Vast.ai instances','Live API results · only your existing instances.',`${d.instances.map(i=>`<div class="recent-command"><div style="display:flex;align-items:center;justify-content:space-between"><strong>${esc(i.label||'Instance '+i.id)}</strong><span class="tag">${esc(i.actual_status||'unknown')}</span></div><small>#${i.id} · ${esc(i.gpu_name)} × ${i.num_gpus||1} · ${i.dph_total!=null?'$'+Number(i.dph_total).toFixed(3)+'/hr':'Rate unavailable'}</small>${i.ssh_host?`<small>SSH ${esc(i.ssh_host)}:${esc(i.ssh_port)}</small>`:''}<div class="inline-actions" style="margin-top:12px"><button class="btn small" data-action="vast-confirm" data-id="${id}" data-instance="${i.id}" data-state="${i.actual_status==='running'?'stopped':'running'}">${i.actual_status==='running'?'Stop instance':'Start instance'}</button></div></div>`).join('')||'<div class="empty-state">The API returned no instances for this account.</div>'}${d.hasMore?'<p class="helper">Showing the first 100 instances. More are available in the Vast.ai console.</p>':''}<div class="inline-note warn">Starting an instance can incur GPU charges. Stopping preserves disk and may continue storage charges. No instance creation, destruction, or arbitrary shell execution is exposed here.</div>`,`<button class="btn" data-action="connections">Connections</button><button class="btn primary" data-action="vast-instances" data-id="${id}">${icon('refresh')} Refresh</button>`,'wide')}catch(e){toast(e.message)}}
function confirmVast(id,instance,state){modal(state==='running'?'Start this GPU instance?':'Stop this GPU instance?',`Vast.ai instance #${instance}`,`<div class="inline-note warn">${state==='running'?'Starting this existing instance may resume GPU billing at its provider rate.':'Stopping interrupts running processes. Disk data is preserved, and storage charges may continue.'}</div><p class="helper">This sends a real request using your saved Vast.ai API key. Refresh instances after acceptance to verify actual status.</p>`,`<button class="btn" data-action="vast-instances" data-id="${id}">Cancel</button><button class="btn primary" data-action="vast-run" data-id="${id}" data-instance="${instance}" data-state="${state}">Confirm ${state==='running'?'start':'stop'}</button>`)}
function bridgeHelp(){
  if(!cloud.ready)return openCloudConnections();
  const workspace=ws();
  if(!/^[a-zA-Z0-9_-]{1,100}$/.test(workspace.id))return toast('Save your workspace first.');
  const disabled=!cloud.vaultReady||workspace._role==='Viewer';
  modal('Connect a Donna VPS',workspace.name+' · '+workspace.id,`
    <div class="vps-setup">
      <section class="vps-step"><span>1</span><div>
        <h3>Start the bridge on your VPS</h3>
        <p>Transfer the file to the host running Atlas on port 8788. Run the commands there with Python 3.10+ as the runtime account.</p>
        <div class="vps-actions"><a class="btn small" href="/api/bridge/download" download="donna-bridge.py">${icon('download',15)} donna-bridge.py</a>
        <button class="btn small" data-action="bridge-copy">${icon('duplicate',15)} Copy commands</button></div>
        <pre class="bridge-code" id="bridge-commands">python3 donna-bridge.py --setup --workspace-id ${esc(workspace.id)} &amp;&amp;\n  python3 donna-bridge.py</pre>
        <details><summary>Host configuration and HTTPS</summary><p>Choose an office, employee and model in the terminal. Keep the native control token on that machine. Save the separate bridge token shown during setup. Leave the bridge running under a service manager for persistent access.</p>
          <p>Route a dedicated HTTPS hostname to the bridge at 127.0.0.1:8765. Forward the Authorization and Idempotency-Key headers. Keep 8788 and 8765 off the public network. For an existing Caddy proxy, adapt this site block.</p>
          <pre class="bridge-code">donna.example.com {
    reverse_proxy 127.0.0.1:8765
}</pre>
          <p>Custom bridges must support authenticated GET /health with {"status":"ok"}, POST /jobs with a task, workspace and requestId, and GET /jobs/{jobId} for status.</p>
        </details>
      </div></section>
      <section class="vps-step"><span>2</span><div>
        <h3>Verify and save the connection</h3>
        <p>The check reads host status without queuing a job or enabling workers.</p>
        ${disabled?`<div class="inline-note warn">${workspace._role==='Viewer'?'An operator or editor role is required.':'Use the published site to save credentials. Preview storage is disabled.'}</div>`:''}
        <form id="vps-pair" autocomplete="off"><fieldset ${disabled?'disabled':''}>
          <div class="fields-row">${field('HTTPS bridge URL',input('baseUrl','','type="url" required placeholder="https://donna.example.com"'))}
          ${field('Connection name',input('label','Donna VPS','required maxlength="80"'))}</div>
          ${field('Bridge token',`<input type="password" name="token" aria-label="Bridge token" autocomplete="new-password" spellcheck="false" required minlength="32" maxlength="512" placeholder="Paste the dedicated token from setup">`,'Use only the dedicated bridge token. Your SSH key and runtime control token stay on the VPS.')}
          <div class="form-error" id="pair-error" role="alert"></div>
        </fieldset></form>
      </div></section>
    </div>`,`<button class="btn" data-action="connections">Connections</button><button class="btn primary" form="vps-pair" ${disabled?'disabled':''}>${icon('lock',15)} Verify & save</button>`,'wide');
}
function bridgeSummary(h){
  const worker=h.workersEnabled===true?'Workers enabled':h.workersEnabled===false?'Workers paused':'Worker state unavailable';
  const label=h.mode==='native'?'Atlas runtime':h.mode==='runner'?'Host runner':'Custom bridge';
  const route=[h.companyId,h.officeId,h.employeeId].filter(Boolean).join(' / ');
  const limits=[h.maxTokens?h.maxTokens.toLocaleString()+' tokens':'',h.maxMinutes?h.maxMinutes+' min':'',h.maxUsd!=null?'$'+h.maxUsd:''].filter(Boolean).join(' · ');
  const model=[h.provider,h.model].filter(Boolean).join(' · ');
  return `<div class="vps-summary"><strong>${esc(label)} · ${esc(worker)}</strong>
    ${route?`<div>${esc(route)}</div>`:''}${model?`<div>${esc(model)}</div>`:''}
    ${limits?`<div>Per job · ${esc(limits)}</div>`:''}
    ${h.maxUsd>0&&h.inputRate!=null&&h.outputRate!=null?`<div>Host rates per million tokens · $${esc(h.inputRate)} input · $${esc(h.outputRate)} output</div>`:''}
    ${h.workersEnabled===false?'<div>New jobs wait in the queue until an operator enables workers on the VPS.</div>':''}
    ${!h.workspaceId?'<div>This host did not report a workspace binding. Check its access policy before sending any work.</div>':''}</div>`;
}
function bridgeVerified(id,h){
  const c=cloud.credentials.find(c=>c.id===id);
  modal('Donna bridge verified',c?.label+' · '+ws().name,`${bridgeSummary(h)}<p class="helper">${esc(c?.base_url)}</p><p class="helper">The host accepted your token and reported its status. No job was sent.</p>`,
    `<button class="btn" data-action="connections">Connections</button><button class="btn" data-action="bridge-history" data-id="${id}">Jobs</button><button class="btn primary" data-action="bridge-job" data-id="${id}">Send job</button>`);
}
function bridgeApi(path,credentialId,data={}){
  return apiCall('/api/bridge/'+path,{method:'POST',body:{workspaceId:ws().id,credentialId,...data}});
}
async function openBridgeJob(id,draft=''){
  const c=cloud.credentials.find(c=>c.id===id);
  if(!c)return bridgeHelp();
  const origin=$('.modal');
  try{
    toast('Checking the Donna host…');
    const {bridge:h}=await apiCall('/api/credentials/'+id+'/test',{method:'POST',body:{workspaceId:ws().id}});
    if(origin!==$('.modal'))return;
    modal('Send a job to Donna',c.label+' · '+ws().name,`${bridgeSummary(h)}<form id="bridge-job-form" data-id="${id}" data-policy="${esc(h.policy)}" data-request="${uid()}">
    ${field('Task',`<textarea name="task" aria-label="Task" required maxlength="8000" placeholder="Describe the work and constraints…">${esc(draft)}</textarea>`,'Only your task and workspace ID and name go to the bridge. Chat history, memory and API keys stay here.')}
    <div class="inline-note warn">This sends work to ${esc(c.base_url)}. The host may use paid services under its own policy.</div>
    <label class="checkline"><input type="checkbox" name="confirmed" required> I approve this job on the selected host</label><div id="bridge-error" role="alert" class="form-error"></div></form>`,
    `<button class="btn" data-action="bridge-history" data-id="${id}">Job history</button><button class="btn primary" form="bridge-job-form">Send job</button>`);
  }catch(e){toast(e.message)}
}
async function bridgeHistory(id){
  try{
    const {jobs}=await bridgeApi('history',id);
    modal('VPS jobs',ws().name+' · '+(cloud.credentials.find(c=>c.id===id)?.label||'Donna'),`
      <p class="helper">Your latest 50 receipts. Check a job to read its current status from the VPS.</p>
      ${jobs.map(j=>`<div class="list-row vps-job"><div class="row-main"><strong>${esc(j.title)}</strong><small>${esc(j.status)} · ${esc(new Date(j.createdAt).toLocaleString())}</small><small>${esc(j.jobId)}</small></div><button class="btn small" data-action="bridge-check" data-id="${id}" data-request="${j.requestId}">Check status</button></div>`).join('')||'<div class="empty-state">No jobs have been sent from this workspace.</div>'}`,
      `<button class="btn" data-action="connections">Connections</button><button class="btn primary" data-action="bridge-job" data-id="${id}">Send job</button>`,'wide');
  }catch(e){toast(e.message)}
}
function bridgeDetails(id,r){
  const usage=Object.entries(r.usage||{}).map(([key,value])=>key+' '+value).join(' · ');
  modal('Donna job · '+r.status,r.title,`${r.notice?`<div class="inline-note warn">${esc(r.notice)}</div>`:''}
    <div class="vps-summary">${r.checkedAt?'Host report · '+esc(new Date(r.checkedAt).toLocaleString()):'Awaiting a verified host receipt'}
    ${r.nativeId?`<div>Atlas ID · ${esc(r.nativeId)}</div>`:''}
    ${usage?`<div>${esc(usage)}</div>`:''}</div>
    ${r.output?`<pre class="bridge-code">${esc(r.output)}</pre>`:'<p class="helper">No output text was returned. Native Atlas artifacts stay on the VPS.</p>'}
    <p class="helper vps-id">Job ID · ${esc(r.jobId)}<br>Request ID · ${esc(r.requestId)}</p>`,
    `<button class="btn" data-action="bridge-history" data-id="${id}">Job history</button><button class="btn primary" data-action="bridge-check" data-id="${id}" data-request="${r.requestId}">${icon('refresh',15)} Check status</button>`,'wide');
}
document.addEventListener('click',async e=>{
  const el=e.target.closest('[data-action]');
  if(!el)return;
  const {action,id,request}=el.dataset;
  if(action==='bridge-copy'){
    try{await navigator.clipboard.writeText($('#bridge-commands').textContent);toast('Setup commands copied.')}
    catch{const s=window.getSelection();s.selectAllChildren($('#bridge-commands'));toast('Copy the selected commands.')}
  }
  if(action==='bridge-history')await bridgeHistory(id);
  if(action==='bridge-check'){
    el.disabled=true;
    try{const job=await bridgeApi('status',id,{requestId:request});if(el.isConnected)bridgeDetails(id,job)}
    catch(err){toast(err.message)}finally{el.disabled=false}
  }
  if(action==='bridge-draft'){
    const draft=$('#full-chat-form textarea').value;
    await openBridgeJob(id,draft);
  }
});
document.addEventListener('submit',async e=>{
  const f=e.target;
  if(!['vps-pair','bridge-job-form'].includes(f.id))return;
  e.preventDefault();e.stopImmediatePropagation();
  const d=Object.fromEntries(new FormData(f)), pairing=f.id==='vps-pair';
  const button=$('.modal-footer .primary'),error=$(pairing?'#pair-error':'#bridge-error');
  const label=button.innerHTML;
  if(button.disabled)return;
  button.disabled=true;button.textContent=pairing?'Checking host…':'Submitting…';error.textContent='';
  try{
    if(pairing){
      await flushCloud();
      if(cloud.blocked||cloud.saving)throw Error('Wait for workspace sync before pairing.');
      const result=await apiCall('/api/credentials',{method:'POST',body:{...d,provider:'bridge',workspaceId:ws().id}});
      f.reset();cloud.credentials=result.credentials;
      if(f.isConnected)bridgeVerified(result.credentialId,result.bridge);
    }else{
      const result=await bridgeApi('jobs',f.dataset.id,{task:d.task,requestId:f.dataset.request,confirmed:d.confirmed==='on',policy:f.dataset.policy});
      if(f.isConnected)bridgeDetails(f.dataset.id,result);
    }
  }catch(err){error.textContent=err.message+(pairing?'':' Check job history before sending again.');button.disabled=false;button.innerHTML=label;}
},true);

const baseAccess=openAccess;openAccess=function(){baseAccess();const n=$('.modal .inline-note');if(n)n.innerHTML=cloud.ready?'Workspace roles are enforced on cloud saves. Owners and co-owners manage roles; editors change the office. Each collaborator must also have access through Sites sharing. No email invitation is sent here.':'Cloud is unavailable. Roster changes stay in this browser until a successful cloud save.';};
const baseHelp=openHelp;openHelp=function(){baseHelp();const p=$$('.modal-content .helper').at(-1);if(p)p.textContent='Cloud storage saves workspaces, chat history, and memory to your signed-in account. API keys are encrypted separately. Visual restricted zones affect the floorplan; workspace roles and Sites sharing control access. Local GPU and desktop execution use your Donna HTTPS bridge.'};
Object.assign(actions,{access:openAccess,help:openHelp,connections:openCloudConnections,connection:openCloudConnections,'chat-history':openConversations,memory:openMemory,'chat-settings':()=>{openFullChat()},'full-chat':openFullChat,'new-chat':()=>{if(session().pending)return toast('Wait for the current reply.');if(session().draft.trim()&&!confirm('Discard this unsent draft and start a new chat?'))return;
 if(assignPersona(selectedPersona,true)){render();openFullChat()}},'bridge-help':bridgeHelp,sync:async()=>{if(cloud.blocked){modal('Load the cloud version?','Keep a backup of your local edits before refreshing.',`<p class="helper">Another session changed the saved workspace. Export this browser’s copy, then load the current cloud state. Your exported copy can be imported later.</p>`,`<button class="btn" data-action="export">Export local copy</button><button class="btn primary" data-action="reload-cloud">Load cloud version</button>`);return;}await flushCloud();await refreshCloud();toast(cloud.status)},'reload-cloud':async()=>{close();cloud.dirty.clear();state.pendingSync=[];cloud.blocked=false;await refreshCloud()},'export-chat':()=>exportFile('donna-chat-history.json',{workspace:ws().name,conversationId:cloud.conversationId,messages:cloud.messages,exportedAt:new Date().toISOString()})});
document.addEventListener('click',async e=>{const b=e.target.closest('[data-action]');if(!b)return;const a=b.dataset.action,id=b.dataset.id;const relevant=['vault-add','vault-config','vault-test','vault-remove','vault-remove-confirm','load-chat','review-actions','apply-proposal','forget-memory','vast-instances','vast-confirm','vast-run','bridge-job'];if(!relevant.includes(a))return;e.stopImmediatePropagation();if(a==='vault-add')openVaultAdd(b.dataset.provider);if(a==='vault-config')openVaultConfig(id);if(a==='vault-test')await testCredential(id);if(a==='vault-remove')removeCredential(id);if(a==='vault-remove-confirm'){try{await apiCall('/api/credentials/'+id,{method:'DELETE',body:{}});cloud.credentials=cloud.credentials.filter(c=>c.id!==id);if(selectedCredential===id)selectedCredential='';render();await openCloudConnections();toast('Credential removed from the vault.')}catch(e){toast(e.message)}}if(a==='load-chat')await loadConversation(id);if(a==='review-actions')reviewActions(b.dataset.message);if(a==='apply-proposal'){b.disabled=true;await applyProposal(b.dataset.message,+b.dataset.index)}if(a==='forget-memory'){try{await apiCall('/api/memories/'+id,{method:'DELETE',body:{}});await openMemory();toast('Memory removed.')}catch(e){toast(e.message)}}if(a==='vast-instances')await openVast(id);if(a==='vast-confirm')confirmVast(id,b.dataset.instance,b.dataset.state);if(a==='vast-run'){b.disabled=true;try{const d=await apiCall('/api/vast/control',{method:'POST',body:{credentialId:id,instanceId:+b.dataset.instance,state:b.dataset.state,confirmed:true,requestId:uid()}});toast(d.message);await openVast(id)}catch(e){toast(e.message);b.disabled=false}}if(a==='bridge-job')openBridgeJob(id);},true);
document.addEventListener('change',e=>{if(['model-connection','full-model'].includes(e.target.id)){selectedCredential=e.target.value;state.credentialId=selectedCredential;localPersist();if(e.target.id==='model-connection')render()}if(e.target.id==='full-persona'){assignPersona(e.target.value);render();openFullChat()}});
document.addEventListener('submit',async e=>{const f=e.target;if(!['chat-form','full-chat-form','vault-form','vault-config-form','memory-form'].includes(f.id))return;e.preventDefault();e.stopImmediatePropagation();const d=Object.fromEntries(new FormData(f));if(f.id==='chat-form'){const msg=$('#chat-input').value.trim();if(msg)await sendDonna(msg)}if(f.id==='full-chat-form'){if(!selectedCredential){openCloudConnections();return;}const msg=d.message.trim();if(msg){const live=session();const request=sendDonna(msg);openFullChat();await request;if(live===session()&&$('#full-chat-form'))openFullChat()}}if(f.id==='vault-config-form'){try{cloud.credentials=(await apiCall('/api/credentials/'+f.dataset.id,{method:'PUT',body:d})).credentials;render();await openCloudConnections();toast('Connection settings saved.')}catch(e){toast(e.message)}}if(f.id==='vault-form'){const btn=$('#vault-submit');btn.disabled=true;btn.textContent='Encrypting & saving…';try{const r=await apiCall('/api/credentials',{method:'POST',body:{...d,provider:f.dataset.provider}});f.reset();cloud.credentials=r.credentials;if(!selectedCredential)selectedCredential=cloud.credentials.find(c=>['openai','anthropic','custom'].includes(c.provider))?.id||'';render();await openCloudConnections();toast('API token saved in the encrypted vault.')}catch(err){$('#vault-error').textContent=err.message;btn.disabled=false;btn.textContent='Save encrypted token'}}if(f.id==='memory-form'){try{await apiCall('/api/memories',{method:'POST',body:{workspaceId:ws().id,title:d.title,content:d.content}});await openMemory();toast('Memory saved to your account.')}catch(e){toast(e.message)}}},true);
window.addEventListener('online',()=>{if(!cloud.blocked){if(cloud.dirty.size)flushCloud();else refreshCloud()}});


function openVaultConfig(id){const c=cloud.credentials.find(c=>c.id===id);if(!c)return;modal('Connection settings',c.label,`<form id="vault-config-form" data-id="${id}">${field('Connection label',input('label',c.label,'required maxlength="80"'))}${['openai','anthropic','custom'].includes(c.provider)?`${field('Model ID',input('model',c.model,'required maxlength="100"'))}${field('Max output tokens',input('maxTokens',c.extra.maxTokens||2048,'type="number" min="256" max="8192" required'))}`:''}${c.provider==='anthropic'?field('Anthropic workspace ID',input('workspaceId',c.extra.workspaceId||'','maxlength="100"')):''}<div class="inline-note">The encrypted token remains unchanged. To replace a token or endpoint, add a new credential and remove the old entry.</div><p class="helper">Endpoint: ${esc(c.base_url)} · Token •••• ${esc(c.last_four)}</p></form>`,`<button class="btn" data-action="connections">Cancel</button><button class="btn primary" form="vault-config-form">Save settings</button>`)}


// Codes are stable across renamed and duplicated workspaces.
const managerProfiles = [
 ['om-yap','Yap Convertor','Turn rough ideas into V1 and V2 prompts with five definitions.'],
 ['om-art','Design & Art','Lead visual design, art direction, modeling and motion reviews.'],
 ['om-code','Code & UI/UX','Own implementation, interface behavior and accessibility.'],
 ['om-research','Research & Evidence','Check sources, references, tool support and open questions.'],
 ['om-ops','Operations & QA','Track dependencies, verify results and coordinate delivery.']
];
function managerTeam(w) {
 return managerProfiles.map(([id,name,role])=>{
  const a=(w.officeManagers||[]).find(x=>x.id===id);
  const m={id,name,role,project:a?a.project:id==='om-yap'?'Yap Convertor':'',company:a?.company||'',department:a?.department||'',task:a?.task||''};
  return {...m,scope:managerScopeText(w,m)};
 });
}
function managerScopeText(w,m){
 const c=w.companies.find(c=>c.id===m.company),d=c?.departments.find(d=>d.id===m.department);
 if(!m.company)return 'All accessible offices';
 if(!c||c.restricted||(m.department&&!d))return 'Unavailable';
 return c.name+(d?' / '+d.name:'');
}
function managerRoster(w) {
 const team=managerTeam(w);
 return team.concat((w.subManagers||[]).map(a=>{
  const lead=team.find(x=>x.id===a.managerId);
  return {id:a.id,managerId:a.managerId,name:a.name,role:'Report to '+(lead?.name||'manager')+'. '+(lead?.role||''),company:a.company,department:a.department,project:a.project,task:a.task,scope:managerScopeText(w,a)};
 }));
}
function teamProfile(id){return managerProfiles.find(p=>p[0]===id)}



function checkTree(w){
 function invalid(s){if(typeof fail==='function')fail(400,s);throw new Error(s)}
 for(const co of w.companies){
  if(co.parentCompanyId&&!w.companies.some(p=>p.id===co.parentCompanyId&&p.id!==co.id&&!p.parentCompanyId))invalid('Choose a parent company for this office.');
  const parents=new Map(co.departments.map(d=>[d.id,d.parent]));
  if(parents.size!==co.departments.length)invalid('Duplicate department ID.');
  for(const d of co.departments){
   const seen=new Set([d.id]);
   for(let p=d.parent;p;p=parents.get(p)){
    if(!parents.has(p)||seen.has(p))invalid('A department must have an acyclic parent in its own office.');
    seen.add(p);
   }
  }
 }
 for(const a of w.agents)if(!w.companies.find(c=>c.id===a.company)?.departments.some(d=>d.id===a.department))invalid('A workstation must belong to its own office.');
}


const managerDuties = {
  'om-yap': 'Convert the draft. Include the intent, V1, V2 and five terms in the reply. Never propose actions.',
  'om-art': 'Direct visual design. Provide concrete art direction, asset requirements and visual review checks.',
  'om-code': 'Direct engineering. Identify implementation steps, tests, risks and what still needs to be verified.',
  'om-research': 'Lead research. Separate evidence from hypotheses, identify uncertainty and never invent sources.',
  'om-ops': 'Coordinate operations. Identify owners, dependencies and blockers. Flag work that needs approval.'
};
const subManagerKey = /^sm-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
function validManagerScope(w, row) {
  if (!row.company) return !row.department;
  const office = w.companies.find(c => c.id === row.company && !c.restricted && !w.companies.some(x=>x.id===c.parentCompanyId&&x.restricted));
  return !!office && (!row.department || office.departments.some(d => d.id === row.department));
}
function managerDepartments(office, root) {
  const ids = new Set(office.departments.filter(d => !root || d.id === root).map(d => d.id));
  if (root && ids.size) {
    // A visited set keeps cyclic or out-of-order department data bounded.
    for (const parent of ids) for (const d of office.departments) if (d.parent === parent) ids.add(d.id);
  }
  return ids;
}
function parentAssignment(w, parentId) {
  return w?.officeManagers?.find(m => m.id === parentId) || {company:'',department:''};
}
function activeAssignment(w, row) {
  if (!validManagerScope(w,row)) return false;
  if (!row.managerId) return true;
  if (!Object.hasOwn(managerDuties,row.managerId)) return false;
  const parent = parentAssignment(w,row.managerId);
  if (!validManagerScope(w,parent) || (parent.company && parent.company !== row.company && (parent.department || !w.companies.some(o=>o.id===row.company && o.parentCompanyId===parent.company)))) return false;
  if (!parent.department) return true;
  const office = w.companies.find(c => c.id === parent.company);
  return managerDepartments(office,parent.department).has(row.department);
}
function validateManagerAssignments(w, previous) {
  const roots = w.officeManagers === undefined ? [] : w.officeManagers;
  const children = w.subManagers === undefined ? [] : w.subManagers;
  if (!Array.isArray(roots) || roots.length > 5) omInvalid(400,'Use up to five office manager assignments.');
  if (!Array.isArray(children) || children.length > 100) omInvalid(400,'Use up to 100 sub-managers.');
  const seen = new Set();
  const sameScope = (a,b) => a && b && a.company === b.company && a.department === b.department;
  for (const [rows, child] of [[roots,false],[children,true]]) {
    const fields = ['id','company','department','project','task'];
    if (child) fields.push('name','managerId');
    for (const row of rows) {
      if (!row || fields.some(k => typeof row[k] !== 'string') || Object.keys(row).some(k => !fields.includes(k)) ||
          seen.has(row.id.toLowerCase()) || row.project.length > 100 || row.task.length > 500 ||
          (child ? (!subManagerKey.test(row.id) || !row.name.trim() || row.name.length > 60 || !Object.hasOwn(managerDuties,row.managerId))
                 : !Object.hasOwn(managerDuties,row.id)))
        omInvalid(400,'Invalid or duplicate manager assignment.');
      seen.add(row.id.toLowerCase());
      if (activeAssignment(w,row)) continue;
      // Existing scopes can become unavailable after an office is locked,
      // removed, or reorganized. Never widen such an assignment automatically.
      const old = previous?.[child ? 'subManagers' : 'officeManagers']?.find(m => m.id === row.id);
      if (!sameScope(row,old) || (child && (old.managerId !== row.managerId ||
          !sameScope(parentAssignment(previous,row.managerId),parentAssignment(w,row.managerId)))))
        omInvalid(400,'Choose an accessible company and department inside the parent scope.');
    }
  }
}


function omInvalid(code,msg){throw Error(msg)}

// Donna's control desk. Opening the desk never materializes default assignments.
const omRoutes = {
  'om-yap': ['spark', 'Turn rough notes into technical prompts and explain unfamiliar terms.'],
  'om-art': ['layers', 'Set the art direction and review visuals, models and animation.'],
  'om-code': ['code', 'Build features, refine interfaces and fix implementation issues.'],
  'om-research': ['search', 'Trace claims to sources, compare evidence and flag gaps.'],
  'om-ops': ['shield', 'Coordinate handoffs, verify results and track release blockers.']
};
function omCanEdit(w) {
  return !w._role || ['Owner','Co-owner','Editor'].includes(w._role);
}
function omRecords(w) {
  return Array.isArray(w.officeManagers) ? w.officeManagers : [];
}
function omIssue(w, route) {
  if (!route.company) return route.department ? 'Department unavailable' : '';
  const c = w.companies.find(x => x.id === route.company);
  if (!c) return 'Office unavailable';
  if (c.restricted||w.companies.some(x=>x.id===c.parentCompanyId&&x.restricted)) return 'Restricted office';
  if (route.department && !c.departments.some(d => d.id === route.department)) return 'Department unavailable';
  return '';
}
function omBlocked(w, m) {
  const saved = omRecords(w).find(x => x?.id === m.id);
  return (saved && omIssue(w, saved)) || omIssue(w, m);
}
function omLeads(w) {
  return managerTeam(w).filter(m => Object.hasOwn(omRoutes,m.id));
}
function omReports(w, parentId) {
  return (Array.isArray(w.subManagers) ? w.subManagers : []).filter(x => x && (!parentId || x.managerId === parentId));
}
function omDepartmentTrail(c,id) {
  const path = [], seen = new Set();
  while (id && !seen.has(id)) {
    seen.add(id);
    const dep = c.departments.find(d => d.id === id);
    if (!dep) break;
    path.unshift(dep);
    id = dep.parent;
  }
  return path;
}
function omContains(w,parent,row) {
  if (!parent || omIssue(w,parent) || omIssue(w,row)) return false;
  if (parent.company && parent.company !== row.company && (parent.department||!w.companies.some(c=>c.id===row.company&&c.parentCompanyId===parent.company))) return false;
  if (!parent.department) return true;
  const c = w.companies.find(c => c.id === row.company);
  return !!c && omDepartmentTrail(c,row.department).some(d => d.id === parent.department);
}
function omReportIssue(w,parent,row) {
  if (!parent) return 'Supervisor unavailable';
  return omBlocked(w,parent) || omIssue(w,row) || (omContains(w,parent,row) ? '' : 'Outside supervisor scope');
}
function omScopeName(w,row) {
  if (!row.company) return 'All accessible companies';
  const c = w.companies.find(c => c.id === row.company);
  if (!c || c.restricted) return 'Office unavailable';
  return [c.name,...omDepartmentTrail(c,row.department).map(d => d.name)].join(' / ');
}
function omReportTable(w,parent,reason,editable,viewer) {
  const rows = omReports(w,parent.id);
  if (!rows.length && (!editable || reason)) return '';
  const body = rows.map(row => {
    const issue = omReportIssue(w,parent,row), label = issue ? 'Sub-manager' : row.name;
    return `<tr><td><strong>${esc(label)}</strong>
      ${issue ? '' : `<p>${esc(row.project || 'No project assigned')}</p>${row.task ? `<p class="om-report-task">${esc(row.task)}</p>` : ''}`}
      </td><td>${issue ? `<span class="om-issue">${esc(issue)}</span>` : esc(omScopeName(w,row))}</td>
      <td><div class="om-report-actions">
        ${editable ? `<button type="button" class="btn" data-action="om-child-edit" data-id="${esc(row.id)}" aria-label="Edit ${esc(label)}">${issue ? 'Reassign' : 'Edit'}</button>` : ''}
        <button type="button" class="btn" data-action="om-chat" data-id="${esc(row.id)}" aria-label="Chat with ${esc(label)}" ${viewer || issue ? 'disabled' : ''}>${icon('chat')} Chat</button>
      </div></td></tr>`;
  }).join('');
  return `<div class="om-reports">
    ${body ? `<table aria-label="Sub-managers for ${esc(parent.name)}"><thead><tr><th scope="col">Sub-manager</th><th scope="col">Office</th><th scope="col">Actions</th></tr></thead><tbody>${body}</tbody></table>` : ''}
    ${editable && !reason ? `<button type="button" class="om-add-report" data-action="om-child-add" data-id="${esc(parent.id)}" aria-label="Add sub-manager under ${esc(parent.name)}">${icon('plus')} Add sub-manager</button>` : ''}
  </div>`;
}
function openManagers() {
  const w = ws(), team = omLeads(w), editable = omCanEdit(w), viewer = w._role === 'Viewer';
  const note = editable ? 'Edit an assignment or open a dedicated conversation.' :
    viewer ? 'Viewer access. You can review assignments. Chat and editing are disabled.' :
    'Operator access. You can chat with managers. An editor can change assignments.';
  const rows = team.map(m => {
    const [symbol, fallback] = omRoutes[m.id], reason = omBlocked(w,m);
    const description = String(m.role || '').trim();
    const action = reason ? 'Reassign' : 'Edit';
    return `<article class="om-member" data-manager="${esc(m.id)}">
      <span class="om-mark">${icon(symbol)}</span>
      <div class="om-route"><h3>${esc(m.name)}</h3>
        <p>${esc(description.length >= 32 ? description : fallback)}</p>
      </div>
      <div class="om-scope">${reason
        ? `<span class="om-issue">${icon('lock')}${esc(reason)}</span><p>Reassign to resume chat.</p>`
        : `<strong>${esc(m.project || 'No project assigned')}</strong><p>${icon('building')}${esc(m.scope || 'All accessible companies')}</p>`}</div>
      <div class="om-controls">
        ${editable ? `<button type="button" class="btn" data-action="om-edit" data-id="${esc(m.id)}" aria-label="${action} ${esc(m.name)}">${action}</button>` : ''}
        <button type="button" class="btn primary" data-action="om-chat" data-id="${esc(m.id)}" aria-label="Chat with ${esc(m.name)}" ${reason || viewer ? 'disabled' : ''}>${icon('chat')} Chat</button>
      </div>
      ${!reason && m.task ? `<p class="om-task"><b>Task</b> ${esc(m.task)}</p>` : ''}
      ${omReportTable(w,m,reason,editable,viewer)}
    </article>`;
  }).join('');
  modal('Office managers', note, `
    <div class="om-team" data-workspace="${esc(w.id)}">
      <div class="om-lead">
        <span class="donna-symbol" aria-hidden="true">d</span>
        <div><strong>Donna <span>· Director</span></strong><p>${esc(w.name)} · ${team.length} managers</p></div>
        <button type="button" class="btn" data-action="panels">Team panels</button><button type="button" class="btn" data-action="om-translator">${icon('spark')} Open Yap Convertor</button>
      </div>
      ${rows}
    </div>`, '', 'wide om-desk');
}
function omDepartmentOptions(w, company, value='', parent=null) {
  const c = w.companies.find(x => x.id === company && !x.restricted);
  return (parent?.department ? '' : '<option value="">All departments</option>') + (c?.departments || []).map(d => {
    const trail = omDepartmentTrail(c,d.id);
    if (parent?.department && !trail.some(x => x.id === parent.department)) return '';
    return `<option value="${esc(d.id)}" ${d.id === value ? 'selected' : ''}>${esc(trail.map(x=>x.name).join(' / '))}</option>`;
  }).join('');
}
function omOpenEditor(w,m) {
  const reason = omBlocked(w,m), company = reason ? '' : m.company;
  const options = w.companies.filter(c => !c.restricted).map(c =>
    `<option value="${esc(c.id)}" ${c.id === company ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
  modal(m.name, 'Manager assignment · ' + w.name, `
    <form id="om-edit-form">
      ${reason ? `<div class="inline-note warn">${esc(reason)}. Saving replaces the previous assignment.</div>` : ''}
      <div class="field"><label for="om-project">Project</label>
        <input name="project" id="om-project" maxlength="100" placeholder="Project name" value="${esc(reason ? '' : m.project)}"></div>
      <div class="fields-row">
        <div class="field"><label for="om-company">Company</label>
          <select name="company" id="om-company"><option value="">All accessible companies</option>${options}</select></div>
        <div class="field"><label for="om-dept">Department</label>
          <select name="department" id="om-dept" ${company ? '' : 'disabled'}>${omDepartmentOptions(w, company, m.department)}</select></div>
      </div>
      <div class="field"><label for="om-task">Task summary</label>
        <textarea name="task" id="om-task" rows="4" maxlength="500" placeholder="What should this manager focus on?">${esc(reason ? '' : m.task)}</textarea>
        <small>Workspace members can read this assignment. Saving it won’t send a message or start work.</small></div>
      <div class="form-error" role="alert"></div>
    </form>`, `<button class="btn" type="button" data-action="managers">Cancel</button>
      <button class="btn primary" type="submit" form="om-edit-form">Save assignment</button>`, 'om-editor');
  const form = $('#om-edit-form'), dept = $('#om-dept',form);
  $('#om-company',form).addEventListener('change', e => {
    dept.innerHTML = omDepartmentOptions(w, e.target.value);
    dept.disabled = !e.target.value;
  });
  form.addEventListener('submit', e => {
    e.preventDefault();
    e.stopPropagation();
    const error = $('.form-error', form);
    if (ws() !== w || !omCanEdit(w)) {
      error.textContent = 'Workspace or permissions changed. Reopen the assignment.';
      return;
    }
    const data = new FormData(form);
    const record = {id:m.id, company:data.get('company') || '', department:data.get('department') || '',
      project:data.get('project').trim(), task:data.get('task').trim()};
    const issue = omIssue(w, record);
    if (issue) { error.textContent = issue + '. Choose another assignment.'; return; }
    const outside = omReports(w,m.id).filter(row => !omContains(w,record,row));
    if (outside.length && (record.company !== m.company || record.department !== m.department || reason)) {
      error.textContent = outside.length + (outside.length === 1 ? ' sub-manager would fall' : ' sub-managers would fall') +
        ' outside this scope. Reassign them first, or choose a wider scope. No assignments have changed.';
      return;
    }
    w.officeManagers = [...omRecords(w).filter(x => x && x.id !== m.id), record];
    changed('Updated the assignment for ' + m.name);
    omReturnToDesk(m.id,'om-edit');
    toast(m.name + ' assignment updated.');
  });
}
function openSubManager(parentId,childId) {
  const w = ws(), leads = omLeads(w), original = leads.find(m => m.id===parentId);
  if (!omCanEdit(w) || !original) return openManagers();
  const row = childId ? omReports(w,parentId).find(r => r.id===childId) : null;
  if (childId && !row) return openManagers();
  const available = leads.filter(m => !omBlocked(w,m));
  const issue = row ? omReportIssue(w,original,row) : omBlocked(w,original);
  if (!row && issue) return toast('Choose an accessible supervisor first.');
  const hidden = !!row && !!(omIssue(w,row) || omBlocked(w,original));
  const current = hidden ? null : row;
  const supervisor = available.find(m => m.id===parentId);
  const selectSupervisor = available.map(m =>
    `<option value="${esc(m.id)}" ${m.id===parentId?'selected':''}>${esc(m.name)}</option>`).join('');
  const title = row ? 'Edit sub-manager' : 'Add sub-manager';
  modal(title, original.name + ' · ' + w.name, `
    <form id="om-report-form">
      ${issue ? `<div class="inline-note warn">${esc(issue)}. ${hidden
        ? 'Unlock the office to keep the original details. Reassigning here replaces the hidden name, project and task.'
        : 'Choose a scope covered by the supervisor.'}</div>` : ''}
      <div class="field"><label for="om-name">Name</label>
        <input id="om-name" name="name" required maxlength="60" placeholder="Sub-manager name" value="${esc(current?.name || '')}"></div>
      <div class="field"><label for="om-parent">Office manager</label>
        <select id="om-parent" name="managerId" required>${supervisor?'':'<option value="" selected disabled>Choose supervisor</option>'}${selectSupervisor}</select></div>
      <div class="fields-row">
        <div class="field"><label for="om-company">Company</label><select id="om-company" name="company"></select></div>
        <div class="field"><label for="om-dept">Department</label><select id="om-dept" name="department"></select></div>
      </div>
      <div class="field"><label for="om-project">Project</label>
        <input id="om-project" name="project" maxlength="100" placeholder="Project name" value="${esc(current?.project ?? (row ? '' : original.project))}"></div>
      <div class="field"><label for="om-task">Task summary</label>
        <textarea id="om-task" name="task" rows="3" maxlength="500" placeholder="What should this person handle?">${esc(current?.task || '')}</textarea>
        <small>Only offices and departments within the selected manager’s scope are available. Assignments are shared with workspace members.</small></div>
      <div class="form-error" role="alert"></div>
      ${row ? `<div id="om-remove-confirm" class="om-removal" hidden>
        <p>Remove this sub-manager and their assignment? The supervisor and other employees will stay in place.</p>
        <button type="button" id="om-keep" class="btn">Keep</button>
        <button type="button" id="om-remove" class="btn danger">Confirm removal</button>
      </div>` : ''}
    </form>`, `
      ${row ? '<button type="button" id="om-request-remove" class="btn danger">Remove</button>' : ''}
      <button type="button" class="btn" data-action="managers">Cancel</button>
      <button type="submit" id="om-save" class="btn primary" form="om-report-form" ${!available.length?'disabled':''}>${row?'Save changes':'Add sub-manager'}</button>`, 'om-editor');
  const form = $('#om-report-form'), parent = $('#om-parent',form), company = $('#om-company',form),
    dept = $('#om-dept',form), error = $('.form-error',form);
  const selected = () => available.find(m => m.id === parent.value);
  function loadDepartments(value) {
    dept.innerHTML = omDepartmentOptions(w,company.value,value,selected());
    dept.disabled = !company.value;
  }
  function loadCompanies(preferred) {
    const lead = selected();
    if (!lead) {
      company.innerHTML = dept.innerHTML = '';
      company.disabled = dept.disabled = true;
      return;
    }
    const scope = preferred && omContains(w,lead,preferred) ? preferred : lead;
    company.disabled = false;
    company.innerHTML = (lead.company ? '' : '<option value="">All accessible companies</option>') +
      w.companies.filter(c => !c.restricted && (!lead.company || c.id === lead.company || (!lead.department&&c.parentCompanyId===lead.company))).map(c =>
        `<option value="${esc(c.id)}" ${c.id === scope.company?'selected':''}>${esc(c.name)}</option>`).join('');
    loadDepartments(scope.department);
  }
  loadCompanies(current);
  parent.addEventListener('change', () => {
    const before = {company:company.value, department:dept.value};
    loadCompanies(before);
    error.textContent = before.company !== company.value || before.department !== dept.value
      ? 'Scope now follows the new supervisor. Review the company and department before saving.' : '';
  });
  company.addEventListener('change', () => loadDepartments(''));
  function editable() {
    if (ws() !== w || !omCanEdit(w) || (row && !omReports(w,parentId).includes(row))) {
      error.textContent = 'Workspace or permissions changed. Reopen the assignment.';
      return false;
    }
    return true;
  }
  if (row) {
    const confirm = $('#om-remove-confirm',form), ask = $('#om-request-remove'), save = $('#om-save');
    ask.addEventListener('click', () => {
      confirm.hidden=false; ask.disabled=save.disabled=true; $('#om-keep',form).focus();
    });
    $('#om-keep',form).addEventListener('click', () => {
      confirm.hidden=true; ask.disabled=false; save.disabled=!available.length; ask.focus();
    });
    $('#om-remove',form).addEventListener('click', () => {
      if (!editable() || confirm.hidden) return;
      w.subManagers = w.subManagers.filter(r => r !== row);
      changed('Removed a sub-manager from ' + original.name);
      omReturnToDesk(parentId,'om-child-add');
      toast('Sub-manager removed.');
    });
  }
  form.addEventListener('submit', e => {
    e.preventDefault(); e.stopPropagation();
    if (!editable() || $('#om-save').disabled) return;
    const d = new FormData(form), value = key => String(d.get(key) || '').trim();
    const lead = omLeads(w).find(m => m.id === value('managerId'));
    const record = {id:row ? row.id : 'sm-'+crypto.randomUUID(), name:value('name'), managerId:value('managerId'),
      company:value('company'), department:value('department'), project:value('project'), task:value('task')};
    if (!record.name || record.name.length>60 || record.project.length>100 || record.task.length>500) {
      error.textContent='Enter a name and keep the assignment within the field limits.'; return;
    }
    const reason = omReportIssue(w, lead, record);
    if (reason) { error.textContent=reason+'. Review the selected supervisor and scope.'; return; }
    if (row) w.subManagers = w.subManagers.map(r => r===row ? record : r);
    else w.subManagers = [...omReports(w),record];
    changed((row?'Updated a sub-manager under ':'Added a sub-manager under ') + lead.name);
    omReturnToDesk(record.id,'om-child-edit');
    toast(row?'Sub-manager updated.':'Sub-manager added.');
  });
}
function omReturnToDesk(id,action) {
  openManagers();
  setTimeout(() => {
    const b = Array.from(document.querySelectorAll('.om-team [data-action]')).find(b => b.dataset.action===action && b.dataset.id===id);
    b?.focus();
  },30);
}
function omSelect(id, intent) {
  const w = ws();
  if ($('.om-team')?.dataset.workspace !== w.id) return openManagers();
  const row = omReports(w).find(r => r.id === id);
  const m = omLeads(w).find(x => x.id === (row ? row.managerId : id));
  if (!m) return openManagers();
  const blocked = row ? omReportIssue(w,m,row) : omBlocked(w,m);
  if (intent === 'chat' && w._role !== 'Viewer' && !blocked) return managerChat(id);
  if (omCanEdit(w)) {
    if (intent==='add' && !row && !blocked) return openSubManager(id);
    if (intent==='edit') return row ? openSubManager(m.id,id) : omOpenEditor(w,m);
  }
  openManagers();
}
Object.assign(actions, {
  managers:openManagers, 'om-translator':() => managerTranslator(),
  'om-chat':id => omSelect(id,'chat'), 'om-edit':id => omSelect(id,'edit'),
  'om-child-add':id => omSelect(id,'add'), 'om-child-edit':id => omSelect(id,'edit')
});


// Separate in-memory chats per workspace and assigned person. Saved threads
// live in D1 and are restored explicitly from History.
const sessions=new Map();
function sessionKey(id=selectedPersona,w=ws()){
 const m=managerRoster(w).find(x=>x.id===id);
 return JSON.stringify([w.id,id,m?.managerId,m?.company,m?.department,m?.project]);
}
function session(id=selectedPersona,w=ws()){
 const k=sessionKey(id,w);
 if(!sessions.has(k))sessions.set(k,{draft:'',messages:[],conversationId:null,pending:false});
 return sessions.get(k);
}
function currentManager(){return managerRoster(ws()).find(x=>x.id===selectedPersona)}
function personaName(){return currentManager()?.name||ws().agents.find(a=>a.id===selectedPersona)?.name||'Donna'}
function assignPersona(id,fresh=false){
 if(!id)id='Donna';
 const w=ws(),person=managerRoster(w).find(m=>m.id===id);
 if(person){
  const parent=managerTeam(w).find(x=>x.id===person.managerId);
  if(w._role==='Viewer'||(person.managerId?(!parent||omReportIssue(w,parent,person)):omBlocked(w,person))){toast('Choose an accessible assignment first.');return false}
 }
 if(!person&&id!=='Donna'&&!w.agents.some(x=>x.id===id))return false;
 selectedPersona=id;
 if(fresh&&!session().pending)sessions.delete(sessionKey());
 return true;
}
function managerChat(id){if(!assignPersona(id))return;render();openFullChat()}
async function managerTranslator(){await flushCloud();if(cloud.ready&&(cloud.blocked||cloud.saving||cloud.dirty.has(ws().id)))return toast('Finish syncing the workspace before opening Yap Convertor.');location.assign('/yap.html?workspace='+encodeURIComponent(ws().id))}
function peopleMenu(){
 const w=ws(),team=managerTeam(w),managerIds=new Set(managerRoster(w).map(m=>m.id));
 let out='<option value="Donna">Donna · Director</option>';
 for(const m of team){
  const group=[m,...omReports(w,m.id)];
  for(const p of group){
   const bad=p===m?omBlocked(w,m):omReportIssue(w,m,p);
   out+='<option value="'+esc(p.id)+'" '+(p.id===selectedPersona?'selected ':'')+(bad||w._role==='Viewer'?'disabled':'')+'>'+esc((p===m?'':'↳ ')+p.name+(bad?' · Unavailable':''))+'</option>';
  }
 }
 return out+w.agents.filter(a=>!(a.name==='Donna'&&a.role==='Director')&&!w.companies.find(c=>c.id===a.company)?.restricted&&!managerIds.has(a.id)).map(a=>'<option value="'+esc(a.id)+'" '+(selectedPersona===a.id?'selected':'')+'>'+esc(a.name+' · '+a.role)+'</option>').join('');
}
function activeScope(){const m=currentManager();return m?[m.scope,m.project].filter(Boolean).join(' · '):ws().name}
function chatCopy(){return currentManager()?'Uses this assignment’s office context and this conversation only. Proposals require review.':'Sends office context, recent conversation and saved memory to your model. Proposals require review.'}
function refreshRecipient(){
 if(selectedPersona!=='Donna'&&!currentManager()&&!ws().agents.some(x=>x.id===selectedPersona))selectedPersona='Donna';
 const el=$('#chat-input');if(el)el.value=session().draft;
}
function wireChats(){
 for(const k of ['messages','conversationId','pending'])Object.defineProperty(cloud,k,{enumerable:true,configurable:true,get(){return session()[k]},set(v){session()[k]=v}});
 document.addEventListener('input',e=>{
  if(e.target.matches('#chat-input, #full-chat-form textarea')){
   const s=session();s.draft=e.target.value;
   const mini=$('#chat-input');if(mini&&mini!==e.target)mini.value=s.draft;
  }
 });
 document.addEventListener('change',e=>{if(e.target.id==='quick-persona'){assignPersona(e.target.value);render()}});
 Object.assign(actions,{
  'manager-draft':()=>{const c=session().messages.filter(m=>m.role==='assistant').at(-1);const from=personaName();
   const text=c?.result?.reply||c?.content||c?.text;if(!text)return toast('Choose a manager conversation with a reply first.');
   if(session('Donna').pending)return toast('Wait for Donna to finish her current reply.');
   if(session('Donna').draft.trim()&&!confirm('Replace the unsent draft in Donna’s chat?'))return;
   const value='Review this handoff from '+from+' for '+activeScope()+'.\n\n'+text;
   if(value.length>8000)return toast('The handoff exceeds 8,000 characters. Select the relevant part and paste it in Donna chat.');
   session('Donna').draft=value;managerChat('Donna');
  },
  'quick-manager':id=>managerChat(id),
  'manager-delegate':id=>openSubManager(id),
  'open-yap':managerTranslator
 });
}
async function dispatchDonna(message){
 const w=ws(),assistant=selectedPersona,manager=currentManager(),s=session(),credentialId=selectedCredential;
 if(s.pending)return;
 s.draft=message;
 if(!cloud.ready){toast('Connect to cloud before using provider chat.');return}
 if(!credentialId){openCloudConnections();return}
 if(manager&&!assignPersona(assistant))return;
 s.pending=true;
 try{
  await flushCloud();
  if(cloud.blocked||cloud.saving||cloud.dirty.has(w.id)||ws().id!==w.id){toast('Finish syncing this workspace before sending.');return}
  s.draft='';s.messages.push({id:uid(),role:'user',text:message});render();
  const result=await apiCall('/api/chat',{method:'POST',body:{workspaceId:w.id,credentialId,conversationId:s.conversationId,message,managerId:manager?.id||'',agentId:manager||assistant==='Donna'?null:assistant,requestId:uid()}});
  s.conversationId=result.conversationId;s.messages.push({id:uid(),role:'assistant',result});
 }catch(e){
  s.messages.push({id:uid(),role:'assistant',text:e.message+' No automatic retry was sent.'});if(e.status===409)s.draft=message;
  if(session()===s)toast(e.message);
 }finally{
  s.pending=false;
  if(session()===s){render();const area=$('.chat-content');if(area)area.scrollTop=area.scrollHeight}
  else if(ws().id===w.id)toast((manager?.name||'Donna')+' · Conversation updated');
 }
}
function acceptDraft(payload){
 if(!payload||typeof payload.text!=='string'||!payload.text.trim()||payload.text.length>8000||!['Donna',...managerProfiles.map(p=>p[0])].includes(payload.id))return false;
 if(payload.workspace&&payload.workspace!==ws().id){toast('Open the original workspace before importing this draft.');return false}
 if(session(payload.id).draft&&!confirm('Replace the unsent draft in this conversation?'))return false;
 if(session(payload.id).pending||!assignPersona(payload.id))return false;
 session().draft=payload.text;render();openFullChat();return true;
}
function setupDraft(){
 const url=new URL(location.href);
 if(url.searchParams.get('setup')!=='yap')return;
 url.searchParams.delete('setup');history.replaceState({},'',url);
 try{const p=JSON.parse(sessionStorage.getItem('yap-handoff'));if(p&&acceptDraft(p)){sessionStorage.removeItem('yap-handoff');return}}catch{}
 const source=window.opener,origin='https://translator.example.com';
 if(!source){openManagers();return}
 let expiry;
 const listener=e=>{
  if(e.origin!==origin||e.source!==source||e.data?.type!=='yap:draft')return;
  clearTimeout(expiry);window.removeEventListener('message',listener);
  if(acceptDraft(e.data))source.postMessage('yap:received',origin);
 };
 window.addEventListener('message',listener);source.postMessage('yap:ready',origin);
 expiry=setTimeout(()=>window.removeEventListener('message',listener),45000);
}



// Oblique projection, fixed elevation, with a matching inverse for hit testing.
let boardMode='depth';
try{const stored=localStorage.getItem('daftar.boardMode');if(['depth','flat','team'].includes(stored))boardMode=stored}catch{}
function depth(){return boardMode==='depth'}
function chart(){return boardMode==='team'}
function project(x,y){return depth()?{x:x-.16*y+86,y:.82*y}:{x,y}}
function unproject(x,y){return depth()?{x:x+.16*y/.82-86,y:y/.82}:{x,y}}
function firstLabel(s,n){return String(s||'').length>n?String(s).slice(0,n-1)+'…':String(s||'')}
function nextOfficePoint(){
 const boxes=ws().companies;
 for(let i=0;i<5000;i++){
  const x=90+(i%5)*535,y=100+Math.floor(i/5)*405;
  if((x<530&&y<950&&y+330>770)||boxes.some(b=>x<b.x+b.w+36&&x+466>b.x&&y<b.y+b.h+36&&y+366>b.y))continue;
  return {x,y}
 }
 return {x:bounds().right+20,y:100}
}
function sceneBounds(){
 if(chart()){
  const n=Math.max(0,...managerTeam(ws()).map(m=>omReports(ws(),m.id).length));
  return {x:-30,y:-20,right:1550,bottom:420+110*n}
 }
 const b=bounds(),notes=ws().notes,lo=Math.min(b.y,...notes.map(n=>n.y-12)),hi=Math.max(b.bottom,...notes.map(n=>n.y+100));
 const left=Math.min(b.x,...notes.map(n=>n.x-30)),right=Math.max(b.right,...notes.map(n=>n.x+210));
 return {x:project(left,hi).x,y:project(left,lo).y-10,right:project(right,lo).x+12,bottom:project(right,hi).y+28}
}
function frameScene(){
 const cv=$('.canvas-view');if(!cv)return;
 if(chart()&&cv.clientWidth<620){view.zoom=Math.min(1.1,(cv.clientWidth-34)/365);view.x=24;view.y=10;drawTransform();return}
 const b=sceneBounds(),dx=b.right-b.x,dy=b.bottom-b.y,small=cv.clientWidth<600;
 const pad=small?18:68,top=small?44:16;
 view.zoom=Math.max(.005,Math.min(1.25,(cv.clientWidth-pad-15)/dx,(cv.clientHeight-top-20)/dy));
 view.x=pad+(cv.clientWidth-pad-15-dx*view.zoom)/2-b.x*view.zoom;
 view.y=top+(cv.clientHeight-top-20-dy*view.zoom)/2-b.y*view.zoom;
 if(chart()&&view.zoom<.38){view.zoom=Math.max(.38,(cv.clientWidth-88)/1580);view.y=16;view.x=60} drawTransform();
}
function setBoard(mode){boardMode=mode;pointer=null;editLayout=false;heatmap=false;panOnly=false;
 try{localStorage.setItem('daftar.boardMode',mode)}catch{}close();render();frameScene()}
function elevation(c){
 const w=c.w,h=c.h,col=c.restricted?'#44565d':c.color;
 return `<rect x="9" y="18" width="${w}" height="${h}" rx="4" fill="#061317" opacity=".54"/><path d="M0 ${h}l3 14h${w}l-3-14Z" fill="#324950" stroke="#536b70"/><path d="M${w} 0l3 14v${h}l-3-14Z" fill="#0b2027"/><path d="M3 ${h+9}H${w}" stroke="${col}" stroke-opacity=".5" stroke-width="2"/>`
}
function roomFloor(c){
 if(c.restricted)return '';
 return `<rect width="${c.w}" height="${c.h}" fill="url(#tiles)"/><path d="M0 ${c.h}V0H${c.w}l-3 -10H-3v${c.h}Z" fill="#47616a" stroke="#769a9e"/><rect width="${c.w}" height="53" fill="${c.color}" fill-opacity=".115"/><path d="M4 54v${c.h-60}" stroke="#15292f" stroke-width="7"/><path d="M0 -7H${c.w-3}" stroke="${c.color}" stroke-width="3"/>`;
}
function station(a,c){
 const p=positionAgent(a,c),col=STATUS[a.status].color;
 return `<g class="agent station" data-agent="${esc(a.id)}" transform="translate(${p.x} ${p.y})" tabindex="0" role="button" aria-label="${esc(a.name+' · '+STATUS[a.status].label)}" opacity="${filter==='all'||a.status===filter?1:.18}">
 <title>${esc(a.name+' · '+a.role+' · '+STATUS[a.status].label)}</title>
 <ellipse cx="52" cy="42" rx="65" ry="31" fill="#09191d" opacity=".42"/>
 <path d="M1 28v18h8V31h88v15h9V28" stroke="#0b2329" stroke-width="3" fill="#425a60"/>
 <rect y="5" width="106" height="35" rx="4" fill="#11232b" stroke="#4b666e"/>
 <rect class="desk-surface" y="-1" width="106" height="35" rx="4" fill="#3c5961" stroke="#849fa2" stroke-width="1.7"/>
 <path d="M38 10h26m-13-1v-11" fill="none" stroke="#152d32" stroke-width="5"/>
 <g transform="skewX(9)"><rect x="21" y="-32" width="59" height="39" rx="4" fill="#0c222c" stroke="#729098" stroke-width="2"/>
 <rect x="25" y="-28" width="51" height="31" fill="${col}" opacity=".25"/><path d="M31-21h24m-24 6h37m-37 6h16" stroke="${col}" stroke-width="2"/>
 <rect x="34" y="17" width="36" height="10" rx="2" fill="#83999a"/><rect x="77" y="17" width="7" height="10" rx="3" fill="#91a5a5"/></g>
 <circle cx="94" cy="9" r="9" fill="${col}" opacity=".14"/><circle cx="94" cy="9" r="5.8" fill="${col}"/>
 <rect x="32" y="39" width="41" height="23" rx="10" fill="#172e35" stroke="${c.color}"/><rect x="34" y="36" width="37" height="14" rx="6" fill="#405d63" stroke="#77989b"/>
 <text x="55" y="84" font-size="20" font-weight="600" text-anchor="middle" fill="#d1e6e4">${esc(firstLabel(a.name,12))}${a.visitor?' ◇':''}</text></g>`;
}
const accents=['#ffc751','#cdb1ff','#8acaff','#85dfce','#ffa990'];
function orgNode(x,y,w,m,i,kind='manager'){
 const hue=i<0?'#abf4d6':accents[i],lead=kind==='manager',root=kind==='director',h=lead?139:82;
 const label=root?'DIRECTOR':lead?'OFFICE MANAGER':'SUB-MANAGER',total=lead?omReports(ws(),m.id).length:0;
 const detail=lead?firstLabel(m.project&&m.project!==m.name?m.project:m.scope,26):firstLabel(m.project||m.scope||'Office director',20);
 const blocked=!!m.blocked,sub=ws()._role==='Viewer'||blocked;
 return `<g transform="translate(${x} ${y})" class="manager-node">
 <g tabindex="0" role="button" data-action="${sub?'managers':'quick-manager'}" data-id="${esc(m.id)}" aria-label="${esc('Open '+m.name)}">
 <title>${esc(m.name+' · '+(blocked?'Reassign to resume':m.scope))}</title>
 <rect x="0" y="9" width="${w}" height="${h}" rx="17" fill="#0a1d23"/>
 <rect class="org-bg" width="${w}" height="${h}" rx="16" fill="#203f47" stroke="${hue}" stroke-width="2"/>
 <path d="M20 1h50" stroke="${hue}" stroke-width="5" stroke-linecap="round"/>
 <circle cx="36" cy="42" r="21" fill="${hue}" fill-opacity=".19" stroke="${hue}"/>
 <text x="36" y="50" font-size="23" text-anchor="middle" font-weight="700" fill="${hue}">${esc(m.name[0])}</text>
 <text x="70" y="31" fill="${hue}" font-family="monospace" font-size="13.5" letter-spacing=".7">${label}</text>
 <text x="70" y="58" font-weight="650" font-size="${lead?18.8:20}" fill="#f1fbfa">${esc(firstLabel(m.name,lead?20:17))}</text>
 ${lead?`<text x="18" y="88" fill="#afc9cb" font-size="16">${esc(blocked?'Reassign to resume':detail)}</text>`:''}
 </g>${lead?`<g data-action="${sub?'managers':'manager-delegate'}" data-id="${m.id}" role="button" tabindex="0" aria-label="${esc((sub?'Manage ':'Add sub-manager under ')+m.name)}"><rect x="10" y="101" width="${w-20}" height="31" rx="8" fill="${hue}" fill-opacity=".11"/><text x="${w/2}" y="122" text-anchor="middle" font-size="15" font-weight="600" fill="${hue}">${sub?'Review assignment':'+ Sub-manager'} · ${total}</text></g>`:''}
 </g>`
}
function drawOrg(){
 const w=ws(),team=managerTeam(w),svg=$('#floor-svg');
 if($('.canvas-view').clientWidth<620){
  let y=135;const nodes=[orgNode(47,20,300,{id:'Donna',name:'Donna',scope:w.name},-1,'director')];
  for(const [i,m] of team.entries()){
   nodes.push(`<path d="M31 ${y+60}h30" stroke="${accents[i]}" stroke-width="3"/>`,orgNode(61,y,285,{...m,blocked:omBlocked(w,m)},i));y+=164;
   for(const r of omReports(w,m.id)){
    const blocked=omReportIssue(w,m,r);
    nodes.push(`<path d="M81 ${y-25}v67h18" stroke="${accents[i]}" stroke-width="3" fill="none"/>`,orgNode(99,y,260,{...r,blocked,name:blocked?'Unavailable':r.name},i,'sub'));y+=106;
   }
  }
  svg.innerHTML=`<g id="world"><path d="M47 60H31V${y-104}" stroke="#6da3a2" stroke-width="3" fill="none"/>${nodes.join('')}</g>`;drawTransform();return;
 }
 const cards=[orgNode(610,24,300,{id:'Donna',name:'Donna',scope:w.name},-1,'director')];
 let paths='<path d="M760 114V160M160 160H1360" stroke="#75b8b5" stroke-width="3" fill="none"/>';
 team.forEach((m,i)=>{
  let center=160+i*300;
  paths+=`<path d="M${center} 160v48" stroke="${accents[i]}" stroke-width="3"/><circle cx="${center}" cy="160" r="5" fill="${accents[i]}"/>`;
  cards.push(orgNode(center-138,208,276,{...m,blocked:omBlocked(w,m)},i));
  const children=omReports(w,m.id);
  if(children.length)paths+=`<path d="M${center} 347v${110*children.length}" stroke="${accents[i]}" stroke-width="3" stroke-dasharray="5 5"/>`;
  children.forEach((a,j)=>{const blocked=omReportIssue(w,m,a);cards.push(orgNode(center-132,380+j*110,264,{...a,blocked,name:blocked?'Unavailable':a.name},i,'sub'))})
 });
 svg.innerHTML=`<g id="world">${paths}${cards.join('')}</g>`;drawTransform()
}
function linkOffices(){
 return ws().companies.filter(c=>c.parentCompanyId).map(c=>{
  const p=ws().companies.find(o=>o.id===c.parentCompanyId);
  if(!p||p.restricted||c.restricted)return '';
  return `<path d="M${p.x+p.w/2} ${p.y+p.h/2}H${c.x+c.w/2}V${c.y+c.h/2}" fill="none" stroke="${p.color}" stroke-width="3" stroke-dasharray="7 6"/>`;
 }).join('')
}
function openOffice(){
 if(!ws().companies.some(c=>!c.parentCompanyId&&!c.restricted)){toast('Add an accessible company first.');return}
 openAddCompany();
 const form=$('#company-form');
 $('#modal-title').textContent='Add an office';
 form.insertAdjacentHTML('afterbegin',field('Parent company',`<select name="parentCompanyId" aria-label="Parent company">${ws().companies.filter(c=>!c.parentCompanyId&&!c.restricted).map(c=>`<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select>`));
 const n=$('input[name="name"]',form);n.closest('div').querySelector('label').textContent='Office name';n.setAttribute('aria-label','Office name');n.placeholder='e.g. Mumbai studio';
}
function setupBoards(){
 Object.assign(actions,{'mode-depth':()=>setBoard('depth'),'mode-team':()=>setBoard('team'),'add-office':openOffice,'mode-floor':()=>setBoard('flat'),'mode-heat':()=>{if(chart())setBoard('flat');heatmap=!heatmap;render()}});
 document.addEventListener('keydown',e=>{const node=e.target.closest('.manager-node [data-action]');if(node&&['Enter',' '].includes(e.key)){e.preventDefault();actions[node.dataset.action]?.(node.dataset.id)}});
}



wireChats();setupBoards();persist();render();requestAnimationFrame(fit);
let lastSmall=innerWidth<720;
window.addEventListener('resize',()=>{if((innerWidth<720)!==lastSmall){lastSmall=innerWidth<720;chatPosition=null;render();fit()}});
refreshCloud().then(()=>{fit();if(new URL(location.href).searchParams.get('setup')==='vps')bridgeHelp();else if(new URL(location.href).searchParams.get("setup")==="yap")setupDraft();else if(cloud.ready){const tab=new URL(location.href).searchParams.get('view');openPanels(Object.hasOwn(pnTabs,tab)?tab:'teams')}});
