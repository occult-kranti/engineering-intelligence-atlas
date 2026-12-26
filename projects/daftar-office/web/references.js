// Read a shared, public guide only while the reference picker is in use.
// The search, prompt draft and private workspace never travel to Git.
function openAtlasLibrary(){
 modal('Tools & references','Shared guides from the Daftar repository. Check a reference before adding it to a draft.',
 `<div class="atlas-filters"><input aria-label="Search resources" type="search" id="atlas-q" placeholder="Search Blender, design, testing…"><select id="atlas-kind" aria-label="Entry type"><option value="">All entries</option><option>Skill</option><option>Resource</option><option>Runtime tool</option><option>Guide</option></select></div>
 <div class="pn-btns"><button id="atlas-refresh" class="btn small">Sync from GitHub</button><a class="btn small" href="https://github.com/occult-kranti/engineering-intelligence-atlas/commits/main/projects/daftar-office/shared/atlas.json" target="_blank" rel="noopener noreferrer">Version history</a></div>
 <p class="helper" id="atlas-version" role="status"></p><p class="helper" id="atlas-count"></p><div id="atlas-results"></div>
 <div class="pn-btns"><button class="btn" id="atlas-prev" disabled>Previous</button><button class="btn" id="atlas-next" disabled>Next</button></div>`,
 `<button class="btn" data-action="managers">Office managers</button><button class="btn primary" data-action="close">Done</button>`,'wide');
 const search=$('#atlas-q'),kind=$('#atlas-kind'),refresh=$('#atlas-refresh'),status=$('#atlas-version'),area=$('#atlas-results'),prev=$('#atlas-prev'),next=$('#atlas-next'),count=$('#atlas-count');
 const size=30;
 let data=[],page=0,revision='',index=[];
 function draw(){
  const terms=search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches=index.filter(({record,haystack})=>(!kind.value||record.kind===kind.value)&&terms.every(v=>haystack.includes(v)));
  page=Math.min(Math.max(0,page),Math.max(0,Math.ceil(matches.length/size)-1));
  const start=page*size;
  prev.disabled=!page;next.disabled=start+size>=matches.length;
  count.textContent=matches.length?`${start+1}–${Math.min(matches.length,start+size)} of ${matches.length} references`:'No matching entries';
  area.innerHTML=matches.slice(start,start+size).map(({record:x,id})=>`<details class="atlas-entry"><summary><span>${esc(x.name)}</span><small>${esc(x.kind)}</small></summary><p>${esc(x.summary)}</p><small>${esc(x.tags)}</small>
    <div class="inline-actions">${x.url.startsWith('https://')?`<a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer" class="btn small">Open source</a>`:`<small>${esc(x.url)}</small>`}<button class="btn small" data-atlas="${id}">Add to ${esc(personaName())} draft</button></div></details>`).join('')||'<p class="empty-state">Try fewer words or change the filter.</p>';
 }
 async function load(force){
  refresh.disabled=true;
  status.textContent='Checking the reference revision…';
  try{
   const result=await apiCall('/api/references'+(force?'?refresh=1':''));
   if(!status.isConnected)return;
   if(!result.revision||!result.rows?.length)throw Error('Reference directory unavailable.');
   if(revision!==result.revision){
    data=result.rows;
    const urls=new Map();
    index=data.map((record,id)=>{
     if(!urls.has(record.url))urls.set(record.url,record.url);
     record.url=urls.get(record.url);
     return {id,record,haystack:[record.name,record.tags,record.summary].join(' ').toLowerCase()}
    });
    page=0;revision=result.revision;draw()
   }
   status.textContent=(result.source==='github'?'GitHub main':'Bundled fallback')+' · '+revision.slice(0,10)+' · '+new Date(result.checkedAt).toLocaleString();
  }catch{status.textContent=data.length?'Sync unavailable. Keeping this open version.':'Could not load references. Retry when connected.'}
  finally{refresh.disabled=false}
 }
 search.oninput=kind.onchange=()=>{page=0;draw()};
 prev.onclick=()=>{page--;draw();search.scrollIntoView({block:'nearest'})};
 next.onclick=()=>{page++;draw();search.scrollIntoView({block:'nearest'})};
 refresh.onclick=()=>load(true);
 area.onclick=e=>{
  const button=e.target.closest('button[data-atlas]');
  if(!button||!area.contains(button))return;
  const x=data[Number(button.dataset.atlas)];if(!x||session().pending)return;
  const line='Reference to check ['+revision.slice(0,10)+'] — '+x.name+' · '+x.summary.slice(0,420)+' '+x.url;
  if(session().draft.split('\n').includes(line))return toast('Already in this draft.');
  const draft=(session().draft+'\n'+line).trim();
  if(draft.length>8000)return toast('Shorten the current message before adding a reference.');
  session().draft=draft;close();render();openFullChat()
 };
 load(false)
}
actions['atlas-library']=openAtlasLibrary;
