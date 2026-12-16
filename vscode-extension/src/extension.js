'use strict';
const vscode = require('vscode');
const crypto = require('node:crypto');
const { AtlasClient, origin, studioUrl } = require('./client');
const { OPERATIONS, scopeRecords, managementCommand, ownershipSummary } = require('./management');
const {askCreativeAction,inventoryText} = require('./creative');
const SECRET_KEY = 'atlas.office.connection.v1';
const GUIDE = 'https://github.com/occult-kranti/engineering-intelligence-atlas/blob/main/project/EDITOR_AND_CLOUD.md';

function activate(context) {
  let view;
  let connection = null;
  let selectedCompany = context.globalState.get('atlas.company', '');
  let current = null;
  let refreshing = null;
  let refreshAgain = false;
  let epoch = 0;
  let backendEpoch = 0;
  let activeAction = null;
  let restoreStoredConnection = true;
  let disposed = false;
  let viewSubscriptions = [];
  let pairingVersion = 0;
  let pairingController = null;
  let secretWrites = Promise.resolve();
  let companyWrites = Promise.resolve();
  const clients = new Set();
  const status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 20);
  status.command = 'atlas.openOffice'; status.text = '$(organization) Daftar'; status.tooltip = 'Open Daftar Office'; status.show();
  context.subscriptions.push(status);
  const post = message => { if (!disposed && view) void view.webview.postMessage(message); };
  const client = () => { if (disposed || !connection) throw new Error('Connect to a desktop, signed-in website or headless runtime first.'); const c=new AtlasClient(connection);clients.add(c);return c; };
  const releaseClient = c => { if(c){clients.delete(c);c.dispose?.();} };
  const usingClient = async operation => { const c=client();try{return await operation(c);}finally{releaseClient(c);} };
  const requireTrust = () => { if (!vscode.workspace.isTrusted) throw new Error('Trust this VS Code workspace before controlling Daftar.'); };
  const serializeSecret = operation => { const next=secretWrites.then(operation,operation);secretWrites=next.catch(()=>{});return next; };
  const pairingCurrent = attempt => !disposed && attempt.id===pairingVersion && attempt.epoch===epoch && !attempt.controller.signal.aborted;
  const assertPairing = attempt => { requireTrust();if(!pairingCurrent(attempt))throw new Error('The editor connection changed. Pair again from the current workspace.'); };
  const beginPairing = () => { requireTrust();pairingController?.abort();const attempt={id:++pairingVersion,epoch,controller:new AbortController()};pairingController=attempt.controller;return attempt; };
  const invalidateWork = () => { const pendingAction=Boolean(activeAction);epoch++;backendEpoch++;current=null;activeAction=null;for(const c of clients)releaseClient(c);post({type:'busy',value:false});if(pendingAction)post({type:'notice',message:'Editor requests stopped locally. Work already submitted may still be saved; inspect its original receipt before retrying.'}); };
  const releaseView = () => { const subscriptions=viewSubscriptions;viewSubscriptions=[];view=undefined;for(const subscription of subscriptions)subscription.dispose(); };

  async function refresh() {
    if (disposed) return;
    if (refreshing) { refreshAgain = true; return refreshing; }
    const version = epoch;
    const requestedCompany = selectedCompany;
    refreshing = (async () => {
      let c;
      try {
        if (!connection && restoreStoredConnection) {
          restoreStoredConnection = false;
          const stored = await context.secrets.get(SECRET_KEY);
          if (version !== epoch) return;
          if (stored && stored.length <= 18000) connection = JSON.parse(stored);
        }
        if (!connection) { post({type:'state',connected:false,connection:null}); return; }
        requireTrust();
        c=client();
        const result = await c.snapshot();
        if (version !== epoch || requestedCompany !== selectedCompany) { refreshAgain = true; return; }
        const next=result.snapshot;
        if (!Array.isArray(next?.companies) || next.companies.some(row=>!row||typeof row.id!=='string')) throw new Error('This workspace has not received a valid desktop snapshot yet. Sync the desktop first.');
        const nextCompany=next.companies.some(row=>row.id===selectedCompany)?selectedCompany:next.companies.some(row=>row.id===next.activeCompanyId)?next.activeCompanyId:next.companies[0]?.id || '';
        const ownership=nextCompany?ownershipSummary(next,nextCompany):[];
        current=next;selectedCompany=nextCompany;
        post({type:'state',connected:true,connection:{kind:connection.kind,url:connection.url},snapshot:current,selectedCompany,revision:result.revision,updatedAt:result.updatedAt,ownership});
        if(connection.kind==='cloud') {
          const historyCompany=selectedCompany;
          try { const history=await c.chatHistory(historyCompany); if(version===epoch && historyCompany===selectedCompany)post({type:'chatHistory',companyId:historyCompany,messages:history.messages || []}); }
          catch { if(version===epoch)post({type:'notice',message:'Workspace loaded. Chat history is temporarily unavailable.'}); }
        }
        if(connection.kind==='runtime'&&selectedCompany) {
          const creativeCompany=selectedCompany;
          try {const inventory=await c.creative('snapshot',{companyId:creativeCompany});if(version===epoch&&creativeCompany===selectedCompany)post({type:'creativeState',companyId:creativeCompany,inventory});}
          catch(error){if(version===epoch&&creativeCompany===selectedCompany)post({type:'creativeState',companyId:creativeCompany,error:safeMessage(error)});}
        }
        if(!disposed&&version===epoch&&connection){status.text='$(organization) Daftar'; status.tooltip=`Daftar ${connection.kind}: ${connection.url}`;}
      } catch (error) { if(!disposed&&version===epoch){post({type:'error',message:safeMessage(error)}); status.text='$(warning) Daftar offline';} }
      finally { releaseClient(c); }
    })().finally(()=>{refreshing=null;if(!disposed&&refreshAgain){refreshAgain=false;void refresh();}});
    return refreshing;
  }
  async function saveConnection(next, attempt) {
    assertPairing(attempt);
    const committed=await serializeSecret(async()=>{
      assertPairing(attempt);
      const previous=await context.secrets.get(SECRET_KEY);
      assertPairing(attempt);
      await context.secrets.store(SECRET_KEY, JSON.stringify(next));
      if(!pairingCurrent(attempt)) {
        // A queued disconnect/new pairing must not inherit this stale write.
        if(previous===undefined)await context.secrets.delete(SECRET_KEY);else await context.secrets.store(SECRET_KEY,previous);
        assertPairing(attempt);
      }
      invalidateWork();restoreStoredConnection=false;connection=next;pairingController=null;
      return epoch;
    });
    await refresh();
    if(disposed||epoch!==committed)throw new Error('The editor connection changed before pairing finished.');
  }
  async function connectDesktop() {
    const attempt=beginPairing();
    const link=await vscode.window.showInputBox({title:'Connect Daftar desktop',prompt:'In Daftar desktop Settings, click Pair VS Code. Paste the fresh five-minute link here.',password:true,ignoreFocusOut:true});
    if(!link)return;
    assertPairing(attempt);
    await saveConnection(await AtlasClient.connectDesktop(link,undefined,{signal:attempt.controller.signal}),attempt);
    void vscode.window.showInformationMessage('Daftar desktop paired. Session expires in 12 hours or when the desktop closes.');
  }
  async function connectCloud() {
    const attempt=beginPairing();
    const configured=vscode.workspace.getConfiguration('atlas').get('websiteUrl','');
    const raw=await vscode.window.showInputBox({title:'Daftar private website',prompt:'HTTPS origin of your signed-in Daftar website',value:configured,ignoreFocusOut:true});
    if(!raw)return;
    assertPairing(attempt);
    const url=origin(raw);
    const token=await vscode.window.showInputBox({title:'Pair Daftar website',prompt:'Sign in on the website, create an editor device and paste its pairing JSON. Provider API keys stay on the server.',password:true,ignoreFocusOut:true});
    if(!token)return;
    assertPairing(attempt);
    await saveConnection(await AtlasClient.connectCloud(url,token,undefined,{signal:attempt.controller.signal}),attempt);
    await vscode.workspace.getConfiguration('atlas').update('websiteUrl',url,vscode.ConfigurationTarget.Global);
    void vscode.window.showInformationMessage('Daftar website paired. Office commands wait for explicit desktop sync.');
  }
  async function connectRuntime() {
    const attempt=beginPairing();
    const raw=await vscode.window.showInputBox({title:'Connect Daftar runtime',prompt:'HTTPS origin of your configured runtime, or a local SSH forward. This replaces the current editor connection.',value:'http://127.0.0.1:8788',ignoreFocusOut:true});
    if(!raw)return;
    assertPairing(attempt);
    const token=await vscode.window.showInputBox({title:'Runtime owner credential',prompt:'Paste this runtime’s owner control token. It is stored only in VS Code SecretStorage.',password:true,ignoreFocusOut:true});
    if(!token)return;
    assertPairing(attempt);
    const next=await AtlasClient.connectRuntime(raw,token,undefined,{signal:attempt.controller.signal});
    await saveConnection(next,attempt);
    void vscode.window.showInformationMessage('Daftar runtime connected. Creative tool readiness is discovered for the selected company.');
  }
  async function disconnect() {
    pairingVersion++;pairingController?.abort();pairingController=null;invalidateWork();restoreStoredConnection=false;connection=null;
    status.text='$(organization) Daftar'; post({type:'state',connected:false,connection:null});
    await serializeSecret(()=>context.secrets.delete(SECRET_KEY));
  }
  async function selectCompany(id) {
    if(typeof id!=='string'||!current?.companies.some(row=>row.id===id))throw new Error('Unknown company.');
    const version=++epoch;selectedCompany=id;
    const write=()=>context.globalState.update('atlas.company',id);
    const pending=companyWrites.then(write,write);companyWrites=pending.catch(()=>{});await pending;
    if(!disposed&&version===epoch)return refresh();
  }
  async function chooseCompany() {
    requireTrust();
    const version=epoch;
    const companies=(current?.companies||[]).filter(row=>row&&typeof row.id==='string'&&row.id.length<=200);
    if(!companies.length)throw new Error('Refresh a connected workspace before choosing a company.');
    const picked=await vscode.window.showQuickPick(companies.map(row=>({label:String(row.name||row.id).slice(0,200),description:row.id,id:row.id})),{title:'Find a Daftar company',ignoreFocusOut:true,matchOnDescription:true});
    if(!picked)return;
    if(disposed||version!==epoch)throw new Error('The selected workspace changed. Choose the company again.');
    return selectCompany(picked.id);
  }
  async function command(data) {
    requireTrust();
    return usingClient(async c=>{
    const companyId=selectedCompany, version=epoch;
    const snapshot=(await c.snapshot()).snapshot;
    if(version!==epoch || companyId!==selectedCompany)throw new Error('The selected workspace changed. Review the action in its company again.');
    if(!snapshot?.companies?.some(company=>company.id===companyId))throw new Error('Choose an existing company.');
    let action;
    if(data.type==='employee') {
      if(!['pause','resume'].includes(data.operation))throw new Error('Choose a supported employee action.');
      action=managementCommand(snapshot,companyId,{action:data.operation==='pause'?'pause_employee':'resume_employee',employeeId:data.id});
    } else if(data.type==='job') {
      const job=snapshot.jobs.find(j=>j.id===data.id && j.companyId===companyId);
      if(!job || !['pause','resume'].includes(data.operation))throw new Error('Job action is outside this company.');
      action={action:data.operation==='pause'?'pause_job':'resume_job',jobId:job.id};
    } else if(data.type==='panel') {
      if(typeof data.task!=='string'||!data.task.trim()||Buffer.byteLength(data.task)>12000)throw new Error('Write a panel question under 12 KB.');
      if(!['software','design','research','data'].includes(data.focus))throw new Error('Choose a supported panel focus.');
      action={action:'convene_panel',companyId,scope:{kind:'company',id:companyId},title:data.task.slice(0,160),task:data.task,focus:data.focus,maxRounds:1,maxUsd:2,maxTokens:60000,maxMinutes:10};
    } else if(data.type==='manageTeam') {
      const input=await askManagement(snapshot,companyId);
      if(!input)return;
      action=managementCommand(snapshot,companyId,input);
    } else throw new Error('Unsupported editor action.');
    if(version!==epoch || companyId!==selectedCompany)throw new Error('The selected workspace changed. Review the action in its company again.');
    const result=await c.command(action);
    if(version!==epoch || companyId!==selectedCompany)return;
    post({type:'notice',message:result.queued?'Waiting for desktop: command saved. Use Sync now in the installed app.':connection.kind==='runtime'?'Applied in the connected runtime.':'Saved in the desktop workspace.'});
    await refresh();
    });
  }
  async function onMessage(message) {
    const backend=backendEpoch;
    try {
      if(disposed||!message||typeof message!=='object'||Array.isArray(message))return;
      if(message.type==='ready'||message.type==='refresh')return refresh();
      if(message.type==='connectDesktop')return await connectDesktop();
      if(message.type==='connectCloud')return await connectCloud();
      if(message.type==='connectRuntime')return await connectRuntime();
      if(message.type==='disconnect')return await disconnect();
      if(message.type==='openWebsite')return await openWebsite();
      if(message.type==='chooseCompany')return await chooseCompany();
      if(message.type==='openStudio') {
        requireTrust();
        if(connection?.kind!=='cloud')throw new Error('Connect this editor to your private website to open its studio views.');
        if(!current?.companies.some(c=>c.id===selectedCompany))throw new Error('Choose an existing company.');
        return await vscode.env.openExternal(vscode.Uri.parse(studioUrl(connection.url,selectedCompany,message.view)));
      }
      if(message.type==='company') {
        return await selectCompany(message.id);
      }
      if(message.type==='reviewOwnership')return await reviewOwnership();
      if(['chat','employee','job','panel','manageTeam','creativeTools'].includes(message.type)) {
        if(activeAction)throw new Error('Wait for the current action to finish before sending another.');
        if(message.companyId!==undefined && message.companyId!==selectedCompany)throw new Error('The selected company changed. Review the action in its company again.');
        const actionToken={epoch};activeAction=actionToken;post({type:'busy',value:true});
        try {
          if(message.type==='creativeTools')return await creativeTools();
          if(message.type!=='chat')return await command(message);
          requireTrust();
          const companyId=selectedCompany,version=epoch;
          if(!current?.companies.some(c=>c.id===companyId))throw new Error('Choose a company first.');
          const result=await usingClient(c=>c.chat(companyId,message.content,crypto.randomUUID()));
          if(version!==epoch || companyId!==selectedCompany)return;
          post({type:'chatSent',companyId,content:message.content,reply:result.reply ?? result.message?.content ?? null,usage:result.usage,budget:result.budget,saved:result.saved});
          if(result.saved)post({type:'notice',message:connection.kind==='runtime'?'Brief saved in the runtime. This saved message does not start provider work.':'Brief saved locally. Open Donna in the desktop to create and authorize a bounded provider goal.'});
          return await refresh();
        } finally { if(activeAction===actionToken){activeAction=null;post({type:'busy',value:false});} }
      }
    } catch(error) { if(!disposed&&backend===backendEpoch){post({type:'error',message:safeMessage(error)});post({type:'busy',value:Boolean(activeAction)});} }
  }
  async function reviewOwnership() {
    requireTrust();
    const companyId=selectedCompany,version=epoch;
    const snapshot=(await usingClient(c=>c.snapshot())).snapshot;
    if(version!==epoch || companyId!==selectedCompany)return;
    const rows=ownershipSummary(snapshot,companyId);
    const lines=['Donna and assistant ownership', '', 'Owner commands are validated by the native backend. Displayed grant counts are current direct grant records, not a determination of effective delegated authority.', ''];
    for(const row of rows)lines.push(`${row.kind}: ${row.name}`, `Assistant: ${row.assistantName} (${row.assistantId || 'unassigned'}) · ${row.status}`, `Ownership record: ${row.validOwner?'consistent':'needs repair'} · ${row.grantCount} current direct grant(s) at ${row.grantScope.kind} ${row.grantScope.id}`, '');
    const document=await vscode.workspace.openTextDocument({content:lines.join('\n'),language:'plaintext'});
    if(disposed||version!==epoch||companyId!==selectedCompany)return;
    await vscode.window.showTextDocument(document,{preview:true});
  }
  async function creativeTools() {
    requireTrust();
    if(connection?.kind!=='runtime') {
      const choice=await vscode.window.showInformationMessage('Creative execution is available through a configured headless runtime. Connecting replaces this editor’s active backend.','Connect runtime');
      if(choice==='Connect runtime')await connectRuntime();
      return;
    }
    return usingClient(async c=>{
    const companyId=selectedCompany,version=epoch;
    const assertCurrent=()=>{requireTrust();if(version!==epoch||companyId!==selectedCompany)throw new Error('The selected workspace changed. Review the creative action in its company again.');};
    const snapshot=(await c.snapshot()).snapshot;assertCurrent();
    const company=snapshot.companies?.find(row=>row.id===companyId);if(!company)throw new Error('Choose an existing company.');
    const inventory=await c.creative('snapshot',{companyId});assertCurrent();
    post({type:'creativeState',companyId,inventory});
    const action=await askCreativeAction(vscode.window,inventory,company.name,assertCurrent);assertCurrent();if(!action)return;
    if(action.kind==='report') {
      const document=await vscode.workspace.openTextDocument({language:'plaintext',content:inventoryText(inventory)});assertCurrent();
      await vscode.window.showTextDocument(document,{preview:true});return;
    }
    const {kind,...fields}=action;
    const input={companyId,...fields,...(kind==='job'?{}:{id:crypto.randomUUID()})};
    const result=await c.creative(kind,input);if(version!==epoch||companyId!==selectedCompany)return;
    if(result.receiptOnly){post({type:'notice',message:`Creative request ${result.id} was saved. Read creative tasks for its current result; do not start it again with a new id.`});await refresh();return;}
    if(kind==='assign')post({type:'notice',message:'Creative assignment saved. Native authority is checked when a task starts.'});
    else {
      const job=result.job;
      const remotePending=job.operation.startsWith('adobe.')&&(kind==='cancel'||job.result?.cleanup==='pending'||job.result?.state==='outcome_unconfirmed');
      post({type:'notice',message:`Creative task ${job.id}: ${job.status}. ${kind==='run'?'Acceptance is not completion; use Creative tools to check the result.':kind==='cancel'?'Cancellation status reflects the runtime response.':''}${remotePending?' Local state does not confirm Adobe stopped or uploaded assets were removed; inspect remote outcome and cleanup before another request.':''}`});
      const document=await vscode.workspace.openTextDocument({language:'json',content:JSON.stringify(job,null,2)});assertCurrent();
      await vscode.window.showTextDocument(document,{preview:true});
    }
    await refresh();
    });
  }
  async function openWebsite() {
    if(connection?.kind==='cloud')await vscode.env.openExternal(vscode.Uri.parse(origin(connection.url)));
    else await vscode.env.openExternal(vscode.Uri.parse('https://occult-kranti.github.io/engineering-intelligence-atlas/'));
  }
  const provider = { resolveWebviewView(resolved) {
    if(disposed)return;
    releaseView();
    view=resolved; view.webview.options={enableScripts:true,localResourceRoots:[vscode.Uri.joinPath(context.extensionUri,'media')]};
    view.webview.html=html(view.webview,context.extensionUri);
    viewSubscriptions.push(view.webview.onDidReceiveMessage(message=>{if(view===resolved)return onMessage(message);}),view.onDidChangeVisibility(()=>{if(view===resolved&&view.visible)void refresh();}));
    if(typeof resolved.onDidDispose==='function')viewSubscriptions.push(resolved.onDidDispose(()=>{if(view===resolved)releaseView();}));
    void refresh();
  }};
  context.subscriptions.push(vscode.window.registerWebviewViewProvider('atlas.office',provider));
  for(const [id,fn] of Object.entries({
    'atlas.openOffice':()=>vscode.commands.executeCommand('atlas.office.focus'),
    'atlas.connectDesktop':connectDesktop,'atlas.connectCloud':connectCloud,'atlas.connectRuntime':connectRuntime,'atlas.disconnect':disconnect,
    'atlas.refresh':refresh,'atlas.selectCompany':chooseCompany,'atlas.manageTeam':()=>onMessage({type:'manageTeam'}),'atlas.reviewOwnership':reviewOwnership,'atlas.creativeTools':()=>onMessage({type:'creativeTools'}),'atlas.openWebsite':openWebsite,'atlas.openMcpGuide':()=>vscode.env.openExternal(vscode.Uri.parse(GUID))
  }))context.subscriptions.push(vscode.commands.registerCommand(id,async()=>{const backend=backendEpoch;try{await fn();}catch(error){if(!disposed&&backend===backendEpoch)void vscode.window.showErrorMessage(safeMessage(error));}}));
  const timer=setInterval(()=>{if(view?.visible&&connection)void refresh();},30000);
  context.subscriptions.push({dispose(){disposed=true;pairingVersion++;pairingController?.abort();invalidateWork();refreshAgain=false;restoreStoredConnection=false;clearInterval(timer);connection=null;releaseView();}});
}
async function askManagement(snapshot, companyId) {
  const records=scopeRecords(snapshot,companyId);
  const choose=async(rows,title)=>vscode.window.showQuickPick(rows.map(row=>({label:row.name,description:row.role||row.status,record:row})),{title,ignoreFocusOut:true});
  const prompt=async(title,value='',maximum=150)=>vscode.window.showInputBox({title,value,ignoreFocusOut:true,validateInput:value=>!value.trim()||Buffer.byteLength(value.trim())>maximum?'Enter nonempty text within '+maximum+' bytes.':undefined});
  const operation=await vscode.window.showQuickPick(OPERATIONS.map(([action,label])=>({action,label})),{title:`Manage ${records.company.name}`,ignoreFocusOut:true});
  if(!operation)return;
  const action=operation.action;
  if(action==='create_office'){const name=await prompt('Office name');return name===undefined?undefined:{action,name};}
  if(['rename_office','create_department','hire_employee'].includes(action)) {
    const office=(await choose(records.offices,'Choose an office'))?.record;if(!office)return;
    if(action!=='hire_employee'){const name=await prompt(action==='rename_office'?'Office name':'Department name',action==='rename_office'?office.name:'');return name===undefined?undefined:{action,officeId:office.id,name};}
    const target=await choose([{id:null,name:'Office staff'},...records.departments.filter(row=>row.officeId===office.id)],'Choose an employee department');if(!target)return;
    const name=await prompt('Permanent employee name');if(name===undefined)return;
    const role=await prompt('Role definition (responsibility, not access permissions)','',200);if(role===undefined)return;
    return {action,companyId,officeId:office.id,departmentId:target.record.id,name,role,skillPaths:[]};
  }
  if(['update_employee','fire_employee'].includes(action)) {
    const people=records.employees.filter(row=>row.status!=='fired'&&(action!=='fire_employee'||row.kind==='specialist'&&row.id!=='donna'));
    const person=(await choose(people,'Choose an employee'))?.record;if(!person)return;
    if(action==='fire_employee') {
      const confirmed=await vscode.window.showWarningMessage(`Retire ${person.name}? Work is cancelled and history is retained. A retired definition cannot be resumed.`,{modal:true},'Retire specialist');
      return confirmed==='Retire specialist'?{action,employeeId:person.id}:undefined;
    }
    const field=await vscode.window.showQuickPick([{label:'Name',key:'name'},{label:'Role definition',key:'role'},{label:'Repository skill paths',key:'skillPaths'}],{title:`Edit ${person.name}`,ignoreFocusOut:true});if(!field)return;
    if(field.key==='skillPaths') {
      const raw=await vscode.window.showInputBox({title:'Skill paths, separated by commas; blank removes skill bindings',value:(person.skillPaths||[]).join(', '),ignoreFocusOut:true});
      return raw===undefined?undefined:{action,employeeId:person.id,skillPaths:raw.trim()?raw.split(',').map(value=>value.trim()):[]};
    }
    const value=await prompt(field.label,person[field.key],field.key==='role'?200:150);return value===undefined?undefined:{action,employeeId:person.id,[field.key]:value};
  }
  const department=(await choose(records.departments,'Choose a department'))?.record;if(!department)return;
  if(action==='rename_department'){const name=await prompt('Department name',department.name);return name===undefined?undefined:{action,departmentId:department.id,name};}
  if(action==='set_department_parent') {
    const parent=await choose([{id:null,name:'Top level in this office'},...records.departments.filter(row=>row.officeId===department.officeId&&row.id!==department.id)],'Choose parent department');
    return parent?{action,departmentId:department.id,parentDepartmentId:parent.record.id}:undefined;
  }
  return {action,departmentId:department.id};
}
function safeMessage(error) {
  const raw=error&&typeof error.message==='string'?error.message:'Daftar operation failed. Local saved work is preserved.';
  return raw.replace(/(?:sk-ant-|sk-proj-|sk-|github_pat_|gh[pousr]_)[A-Za-z0-9_-]+/g,'[credential removed]').replace(/Bearer\s+[A-Za-z0-9._~-]+/gi,'Bearer [credential removed]').replace(/atlas_session=[a-f0-9]+/gi,'atlas_session=[credential removed]').slice(0,500);
}
function html(webview,root) {
  const nonce=crypto.randomBytes(20).toString('hex');
  const css=webview.asWebviewUri(vscode.Uri.joinPath(root,'media','office.css'));
  const js=webview.asWebviewUri(vscode.Uri.joinPath(root,'media','office.js'));
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource}; script-src 'nonce-${nonce}'; img-src ${webview.cspSource}; connect-src 'none'; form-action 'none'; base-uri 'none';"><link rel="stylesheet" href="${css}"><title>Daftar Office</title></head><body>
  <header><div class="brand">DAFTAR <span>Command Studio</span></div><button id="refresh" title="Refresh workspace">Refresh</button></header>
  <p id="connection" class="muted">Pair your workspace to begin.</p>
  <section id="connect"><h1>Your office, beside your code.</h1><p>One Donna conversation, permanent teams, and a roadmap tied to their work.</p><button id="connect-runtime" class="primary">Connect runtime</button><button id="connect-desktop">Connect desktop</button><button id="connect-cloud">Connect signed-in website</button><p class="muted">Choose one active backend. Execution and provider keys stay in the connected runtime, desktop or website.</p></section>
  <div id="notice" role="status" aria-live="polite"></div>
  <main id="workspace" hidden><label for="company">Company</label><select id="company"></select><button id="find-company" class="minor">Find company</button>
  <div id="budget" class="budget"></div>
  <section aria-labelledby="creative-heading"><h2 id="creative-heading">Creative tools</h2><p id="creative-state" class="muted">Connect a headless runtime to discover tools and approved projects.</p><button id="creative-tools">Creative tools · assignments and tasks</button></section>
  <div id="studio-links" class="studio-links" hidden><p class="muted">Open this company in the connected studio</p><div><button data-studio="blueprint">Blueprint</button><button data-studio="softboard">Ownership</button><button data-studio="timeline">Roadmap</button><button data-studio="whiteboard">Whiteboard</button></div></div>
  <nav aria-label="Workspace views"><button data-tab="chat" aria-pressed="true">Donna</button><button data-tab="team" aria-pressed="false">Team</button><button data-tab="roadmap" aria-pressed="false">Roadmap</button></nav>
  <section id="tab-chat"><h2>Donna's desk</h2><p id="chat-mode" class="muted"></p><div id="messages" aria-live="polite"></div><form id="chat-form"><label for="brief">What should we work on?</label><textarea id="brief" rows="4" maxlength="12000" placeholder="Describe a decision, goal, or improvement…" required></textarea><button type="submit" class="primary" id="send">Send brief</button></form><details><summary>Convene a decision panel</summary><p>Donna reuses experts or fills missing roles. This creates a draft; execution is reviewed in Daftar.</p><label for="panel-focus">Expertise</label><select id="panel-focus"><option value="software">Software and architecture</option><option value="design">Design and experience</option><option value="research">Research · Newton · Tesla · skeptic</option><option value="data">Data and caching</option></select><button id="panel">Use current brief for a panel</button><p class="muted">One round · $2 panel ceiling · 60,000 token allowance per request. The allowance includes context and is not a consumption target.</p></details><div id="panels"></div></section>
  <section id="tab-team" hidden><h2>People and ownership</h2><p class="muted">Employee definitions persist between tasks. Job states below show actual execution. Role text and skill bindings do not grant access.</p><div class="team-actions"><button id="manage-team" class="primary">Manage team</button><button id="review-ownership">Review Donna ownership</button></div><div id="ownership"></div><div id="team"></div><h2>Work queue</h2><div id="jobs"></div></section>
  <section id="tab-roadmap" hidden><h2>Roadmap and ownership</h2><div id="roadmap"></div><h2>Goals</h2><div id="goals"></div></section>
  <footer><button id="open-website">Open website</button><button id="disconnect">Disconnect editor</button></footer></main>
  <script nonce="${nonce}" src="${js}"></script></body></html>`;
}
module.exports={activate,safeMessage};
