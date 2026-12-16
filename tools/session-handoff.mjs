/** Immutable, reviewable Git handoffs. No credentials, automatic staging or push. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
const ID=/^[A-Za-z0-9][A-Za-z0-9_.-]{0,99}$/;
const sha=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const redact=value=>value.replace(/(?:sk-ant-|sk-proj-|sk-|gh[pousr]_|github_pat_)[A-Za-z0-9_-]{8,}|\bBearer\s+\S+/gi,'[credential omitted]').replace(/(?:["']\b(?:token|secret|password|api[_-]?key)["']|\b(?:token|secret|password|api[_-]?key))\s*[:=]\s*(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[^\s,;]+)/gi,'[credential omitted]');
const text=(value,max)=>{if(typeof value!=='string'||Buffer.byteLength(value)>max||/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(value))throw new Error('Invalid handoff text');return redact(value);};
const html=value=>value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const identifier=value=>{if(typeof value!=='string'||!ID.test(value)||redact(value)!==value)throw new Error('Invalid handoff identity');return value;};
function directory(parent,name){const target=path.join(parent,name);try{fs.mkdirSync(target,{mode:0o700});}catch(e){if(e.code!=='EEXIST')throw e;}const s=fs.lstatSync(target);if(!s.isDirectory()||s.isSymbolicLink()||fs.realpathSync(target)!==target)throw new Error('Handoff directories cannot contain aliases');return target;}
function matches(file,expected){let fd;try{fd=fs.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);const s=fs.fstatSync(fd);if(!s.isFile()||s.nlink!==1||s.size!==expected.length)return false;const b=Buffer.alloc(expected.length+1),n=fs.readSync(fd,b,0,b.length,0);return n===expected.length&&sha(b.subarray(0,n))===sha(expected);}catch{return false;}finally{if(fd!==undefined)fs.closeSync(fd);}}
export function exportSessionHandoff(repositoryRoot,session){
  const root=path.resolve(repositoryRoot);if(fs.realpathSync(root)!==root||!fs.lstatSync(root).isDirectory())throw new Error('Use the canonical repository root');
  const id=identifier(session?.id);if(!Number.isSafeInteger(session.revision)||session.revision<1||!Array.isArray(session.checkpoints)||!session.checkpoints.length)throw new Error('A saved verified session handoff is required');
  const current=session.checkpoints.at(-1),checkpoint={id:identifier(current.id),sessionId:id,summary:text(current.summary,4000)};
  if(current.sessionId!==id)throw new Error('Handoff belongs to another session');
  for(const key of ['completed','nextSteps','blockers','evidence']){if(!Array.isArray(current[key])||current[key].length>24)throw new Error('Invalid handoff list');checkpoint[key]=current[key].map(value=>text(value,1000));}
  const version=session.version;
  if(!version||!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(version.commit)||!/^[a-f0-9]{64}$/.test(version.skillsSha256)||!/^[a-f0-9]{64}$/.test(version.toolsSha256)||typeof version.dirty!=='boolean')throw new Error('Invalid handoff version pins');
  const commands=(session.commands||[]).map(c=>{if(!['pending','applied','uncertain'].includes(c.state))throw new Error('Invalid command receipt');return{id:identifier(c.id),nativeCommandId:identifier(c.nativeCommandId),jobId:c.jobId===null?null:identifier(c.jobId),state:c.state};});if(commands.length>500)throw new Error('Too many command receipts');
  if(![session.maxTotalUsd,session.reservedUsd].every(x=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=10000)||session.reservedUsd>session.maxTotalUsd)throw new Error('Invalid session budget');
  const payload={schema:'donna-session-handoff/v1',session:{id,revision:session.revision,state:text(session.state,16),companyId:identifier(session.companyId),departmentId:identifier(session.departmentId),client:text(session.client,16),runtime:text(session.runtime,16),repository:text(session.repository,201)},version:{commit:version.commit,branch:text(version.branch,200),skillsSha256:version.skillsSha256,toolsSha256:version.toolsSha256,dirty:version.dirty},budget:{maxTotalUsd:session.maxTotalUsd,reservedUsd:session.reservedUsd},checkpoint,commands,reviewRequiredBeforePublication:true};
  const sections=[['Completed',checkpoint.completed],['Next steps',checkpoint.nextSteps],['Blockers and unverified work',checkpoint.blockers],['Evidence',checkpoint.evidence]];
  const markdown=['# Donna session handoff','',html(checkpoint.summary),'',`Session: ${id} · revision ${session.revision} · ${html(payload.session.state)}`,`Scope: ${payload.session.companyId} / ${payload.session.departmentId}`,`Repository: ${html(payload.session.repository)}`,`Code: ${version.commit} (${html(payload.version.branch)})`,`Skills SHA-256: ${version.skillsSha256}`,`Tools SHA-256: ${version.toolsSha256}`,`Checkout contains uncommitted changes: ${version.dirty}`,'',...sections.flatMap(([title,items])=>['## '+title,'',...(items.length?items.map(s=>'- '+html(s).replaceAll('\n','\n  ')):['None recorded.']),'']),'## Resume contract','','Read the current runtime session and receipts before continuing. Pending or uncertain commands require reconciliation with their original ids. A Git handoff does not grant access, approve work, verify a backup, or prove that hardware stopped.','Review this export for confidential project content before committing or publishing it.',''].join('\n');
  const files={'handoff.json':Buffer.from(JSON.stringify(payload,null,2)+'\n'),'handoff.md':Buffer.from(markdown)};
  if(Object.values(files).some(b=>b.length>512*1024))throw new Error('Handoff export exceeds its bound');
  const parent=directory(directory(directory(root,'.donna'),'handoffs'),id),destination=path.join(parent,`${checkpoint.id}-r${session.revision}`);
  let replayed=false;
  try{fs.mkdirSync(destination,{mode:0o700});}
  catch(e){if(e.code!=='EEXIST')throw e;const st=fs.lstatSync(destination);if(!st.isDirectory()||st.isSymbolicLink()||fs.realpathSync(destination)!==destination||fs.readdirSync(destination).length!==2||!Object.entries(files).every(([name,data])=>matches(path.join(destination,name),data)))throw new Error('An existing or incomplete handoff export is preserved; choose a new saved revision after review');replayed=true;}
  if(!replayed)for(const [name,data]of Object.entries(files)){const fd=fs.openSync(path.join(destination,name),'wx',0o600);try{fs.writeFileSync(fd,data);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}}
  if(!replayed&&process.platform!=='win32')for(const dir of [destination,parent]){const fd=fs.openSync(dir,'r');try{fs.fsyncSync(fd);}finally{fs.closeSync(fd);}}
  return{ok:true,replayed,reviewRequiredBeforePublication:true,files:Object.entries(files).map(([name,data])=>({path:path.relative(root,path.join(destination,name)).split(path.sep).join('/'),bytes:data.length,sha256:sha(data)}))};
}
