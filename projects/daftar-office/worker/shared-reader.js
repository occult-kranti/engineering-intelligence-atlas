// Only public, untrusted reference data. No visitor inputs, credentials, chats
// or workspace identifiers are copied into the URL, headers or shared cache.
const atlasFilePath='projects/daftar-office/shared/atlas.json';
const atlasContentsUrl='https://api.github.com/repos/occult-kranti/engineering-intelligence-atlas/contents/'+atlasFilePath+'?ref=main';
const atlasByteLimit=256*1024;
let atlasCacheEntry=null,atlasPending=null;

function atlasValidateRows(value){
  if(!Array.isArray(value)||!value.length||value.length>1000)throw Error('Invalid reference count.');
  const limits={kind:32,name:180,summary:1200,url:2048,tags:500};
  const names=new Set();
  for(const row of value){
    if(!row||typeof row!=='object'||Array.isArray(row)||Object.keys(row).length!==5)
      throw Error('Invalid reference entry.');
    for(const k in limits){
      const str=row[k];
      if(!Object.hasOwn(row,k)||typeof str!=='string'||str.length>limits[k]||
         (k!=='tags'&&!str.trim())||/[\u0000-\u001f\u007f-\u009f]/.test(str))
        throw Error('Invalid reference field.');
    }
    if(!['Guide','Resource','Runtime tool','Skill'].includes(row.kind))throw Error('Invalid reference type.');
    // Retain legacy HTTP references as text only. Render links only for HTTPS.
    if(!/^https?:\/\/[^/]/.test(row.url)||/[\s\\]/.test(row.url))throw Error('Invalid reference URL.');
    const u=new URL(row.url);
    if(!u.hostname||u.username||u.password||!['https:','http:'].includes(u.protocol))throw Error('Invalid reference source.');
    const id=row.kind+'/'+row.name.trim().normalize('NFKC').toLowerCase();
    if(names.has(id))throw Error('Duplicate reference identity.');
    names.add(id);
    Object.freeze(row);
  }
  return Object.freeze(value);
}

// Git's blob identifier covers the object header and the exact UTF-8 file
// bytes, including any final newline. This checks identity, not authorship.
async function atlasDecodeFile(bytes,expectedSha){
  if(!bytes.length||bytes.length>atlasByteLimit)throw Error('Invalid reference size.');
  const header=new TextEncoder().encode('blob '+bytes.length+'\0');
  const blob=new Uint8Array(header.length+bytes.length);
  blob.set(header);
  blob.set(bytes,header.length);
  const digest=await crypto.subtle.digest('SHA-1',blob);
  const revision=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
  if(expectedSha!==undefined&&revision!==expectedSha)throw Error('Reference revision mismatch.');
  const rows=atlasValidateRows(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)));
  return {rows,revision};
}

async function atlasReadRemote(){
  const response=await fetch(atlasContentsUrl,{
    method:'GET',redirect:'error',credentials:'omit',signal:AbortSignal.timeout(4500),
    headers:{Accept:'application/vnd.github+json','User-Agent':'Daftar-Reference-Catalog'}
  });
  // Bound both the JSON envelope and the decoded file. A streamed response
  // might omit Content-Length or report only its compressed length.
  const maxEnvelope=400*1024;
  if(!response.ok||!response.body||Number(response.headers.get('content-length'))>maxEnvelope){
    await response.body?.cancel();
    throw Error('Reference source unavailable.');
  }
  const reader=response.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});
  let total=0,json='';
  try{
    for(;;){
      const {value,done}=await reader.read();
      if(done)break;
      total+=value.byteLength;
      if(total>maxEnvelope)throw Error('Reference response too large.');
      json+=decoder.decode(value,{stream:true});
    }
    json+=decoder.decode();
  }catch(error){
    await reader.cancel().catch(()=>{});
    throw error;
  }finally{reader.releaseLock()}
  const meta=JSON.parse(json);
  if(meta?.type!=='file'||meta.path!==atlasFilePath||meta.encoding!=='base64'||
     !Number.isInteger(meta.size)||meta.size<1||meta.size>atlasByteLimit||
     typeof meta.sha!=='string'||!/^([a-f0-9]{40})$/.test(meta.sha)||typeof meta.content!=='string')
    throw Error('Invalid reference metadata.');
  const encoded=meta.content.replace(/[\r\n]/g,'');
  if(encoded.length!==Math.ceil(meta.size/3)*4||!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded))
    throw Error('Invalid reference encoding.');
  const raw=atob(encoded);
  if(raw.length!==meta.size)throw Error('Reference length mismatch.');
  const bytes=new Uint8Array(raw.length);
  for(let i=0;i<bytes.length;i++)bytes[i]=raw.charCodeAt(i);
  return atlasDecodeFile(bytes,meta.sha);
}

async function atlasLoadReferences(){
  let source='github',file;
  try{
    file=await atlasReadRemote();
  }catch{
    source='bundled';
    try{
      const local=ASSETS['/shared/atlas.json'];
      if(typeof local!=='string'||local.length>atlasByteLimit)throw Error('Bundled references unavailable.');
      file=await atlasDecodeFile(new TextEncoder().encode(local));
    }catch{
      // Both copies failed. Never present an invalid catalog as a valid sync.
      file={rows:Object.freeze([]),revision:''};
    }
  }
  const saved=Date.now();
  const result=Object.freeze({...file,source,checkedAt:new Date(saved).toISOString()});
  atlasCacheEntry={result,expires:saved+(source==='github'?300000:30000)};
  return result;
}

async function sharedReferences(refresh=false){
  if(atlasPending)return atlasPending;
  if(refresh!==true&&atlasCacheEntry&&Date.now()<atlasCacheEntry.expires)return atlasCacheEntry.result;
  atlasPending=atlasLoadReferences().finally(()=>{atlasPending=null});
  return atlasPending;
}
