// Only the D1 user who paired the host can read their receipts. Task output
// stays on the host and is fetched on demand. No background job replays.
async function bridgeHash(value) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2, '0')).join('');
}
async function bridgeRequest(c, path, payload) {
  let r;
  try {
    const h = headers(c);
    if (payload) h['Idempotency-Key'] = payload.requestId;
    r = await fetch(c.base_url + path, {
      method: payload ? 'POST' : 'GET', headers: h, redirect: 'error',
      body: payload ? JSON.stringify(payload) : undefined, signal: AbortSignal.timeout(payload ? 30000 : 14000)
    });
  } catch {
    fail(502, 'Could not reach Donna. Check the HTTPS address, certificate and reverse proxy.');
  }
  if (r.status === 401 || r.status === 403) fail(502, 'Bridge access denied. Check the dedicated bridge token and workspace.');
  if (r.status === 404) fail(502, path.startsWith('/jobs/') ? 'No receipt found on this host. Check the VPS before sending another job.' : 'Bridge endpoint missing. Check the HTTPS root URL.');
  if (r.status === 503) fail(502, 'The bridge is unavailable. Check the native runtime and control token on your VPS.');
  if (!r.ok) fail(502, 'Donna bridge returned HTTP ' + r.status + '. Inspect the VPS logs.');
  let data;
  try {
    const raw = await r.text();
    if (raw.length > 500000) throw Error();
    data = JSON.parse(raw);
    if (JSON.stringify(data).includes(c.token)) throw Error();
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error();
  } catch { fail(502, 'The host did not return a valid Donna bridge response.'); }
  return data;
}
async function bridgeHealth(c, workspaceId) {
  if (c.provider !== 'bridge') fail(400,'Choose a Donna bridge.');
  if (c.extra?.workspaceId && c.extra.workspaceId !== workspaceId) fail(409,'Open the workspace paired with this host.');
  const data = await bridgeRequest(c, '/health');
  if (data.status !== 'ok' || data.error || data.success === false) fail(502,'The Donna bridge did not report a healthy runtime.');
  const mode = ['native','runner'].includes(data.mode) ? data.mode : 'custom';
  if (data.workspaceId && data.workspaceId !== workspaceId) fail(409,'This bridge is paired to another office. Switch to that workspace.');
  if (mode === 'native' && (!data.workspaceId || !data.provider || !data.model || !Number.isFinite(data.maxUsd) || !Number.isFinite(data.maxTokens) || !Number.isFinite(data.maxMinutes) || typeof data.workersEnabled !== 'boolean' || !data.companyId || !data.officeId || !data.employeeId)) fail(502,'Incomplete native binding or job limits. Use the latest adapter and run setup on your host.');
  const numeric = v => Number.isFinite(v) && v >= 0 ? v : null;
  const health = {
    mode, workspaceId: data.workspaceId || null,
    workersEnabled: typeof data.workersEnabled === 'boolean' ? data.workersEnabled : null,
    provider: text(data.provider,60), model: text(data.model,120),
    maxUsd:numeric(data.maxUsd), maxTokens:numeric(data.maxTokens), maxMinutes:numeric(data.maxMinutes),
    inputRate:numeric(data.priceRates?.inputUsdPerMillion),outputRate:numeric(data.priceRates?.outputUsdPerMillion),
    companyId:text(data.companyId,100), officeId:text(data.officeId,100), employeeId:text(data.employeeId,100)
  };
  return {...health, policy:await bridgeHash(JSON.stringify(health))};
}
function bridgeReceipt(row) {
  return {requestId:row.request_id, jobId:row.job_id, title:row.title, status:row.status,
    createdAt:row.created_at, checkedAt:row.checked_at};
}
const bridgeSelect = 'SELECT * FROM bridge_jobs WHERE user_id=? AND workspace_id=? AND credential_id=?';
async function bridgeJobs(env,user,b,operation) {
  const w = await access(env,user,b.workspaceId,'operate');
  if (!isID(b.credentialId)) fail(400,'Choose a connection.');
  const c = await getCredential(env,user,b.credentialId);
  if (c.provider !== 'bridge') fail(400,'Choose a Donna bridge.');
  if (c.extra.workspaceId && c.extra.workspaceId !== w.id) fail(409,'Open the workspace paired with this host.');
  const scope = [user.id,w.id,c.id];
  if (operation === 'history') {
    const rows = await env.DB.prepare(bridgeSelect+' ORDER BY created_at DESC LIMIT 50').bind(...scope).all();
    return {jobs:rows.results.map(bridgeReceipt)};
  }
  const id = b.requestId;
  if (typeof id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)) fail(400,'A job UUID is required.');
  const lookup = () => env.DB.prepare(bridgeSelect+' AND request_id=?').bind(...scope,id).first();
  let row = await lookup();
  if (operation === 'status' && !row) fail(404,'No job in this workspace.');
  const task = typeof b.task === 'string' ? b.task.trim() : '';
  if (operation === 'submit') {
    if (!task || task.length > 8000 || new TextEncoder().encode(task).length > 20000 || b.confirmed !== true) fail(400,'Confirm a valid task of up to 8,000 characters and 20,000 bytes.');
    const digest = await bridgeHash(task);
    if (row) {
      if (row.task_hash !== digest) fail(409,'A different task already used this request ID.');
      return bridgeReceipt(row);
    }
    const health = await bridgeHealth(c,w.id);
    if (b.policy !== health.policy) fail(409,'Host settings changed. Reopen Send job to review the current limits.');
    const predicted = await bridgeHash(id);
    const inserted = await env.DB.prepare('INSERT OR IGNORE INTO bridge_jobs(user_id,workspace_id,credential_id,request_id,task_hash,title,job_id,status,created_at) VALUES(?,?,?,?,?,?,?,?,?)')
      .bind(...scope,id,digest,task.slice(0,140),predicted,'unconfirmed',now()).run();
    row = await lookup();
    if (!row || row.task_hash !== digest) fail(409,'This request ID has already been used.');
    if (!inserted.meta.changes) return bridgeReceipt(row);
  }
  const submitting = operation === 'submit';
  let result,jobId,status;
  try {
    result = submitting
      ? await bridgeRequest(c,'/jobs',{task,workspace:{id:w.id,name:w.data.name},requestId:id})
      : await bridgeRequest(c,'/jobs/'+row.job_id);
    jobId = result.jobId || result.id;
    status = result.status;
    if (!isID(jobId) || (!submitting && jobId !== row.job_id) || typeof status !== 'string' || !/^[A-Za-z][A-Za-z0-9_ -]{0,47}$/.test(status) || result.success === false) fail(502,'The bridge returned an invalid receipt.');
  } catch (e) {
    if (!submitting) throw e;
    return {...bridgeReceipt(row), notice:'Delivery unconfirmed. Check status or inspect the host before submitting again. '+(e instanceof HttpError ? e.message : '')};
  }
  const checked = now();
  await env.DB.prepare('UPDATE bridge_jobs SET job_id=?,status=?,checked_at=? WHERE user_id=? AND request_id=? AND checked_at IS ?')
    .bind(jobId,status,checked,user.id,id,row.checked_at).run();
  const clean = (value,len) => text(value,len).replaceAll(c.token,'[redacted]');
  const usage = Object.fromEntries(Object.entries(result.usage || {}).filter(([key,v])=>/^[a-zA-Z_]{1,40}$/.test(key) && Number.isFinite(v)).slice(0,16));
  return {...bridgeReceipt(await lookup()),nativeId:clean(result.nativeId,100),usage,output:clean(result.output,40000),
    notice:result.error ? 'The host reported a job error. Inspect the runtime logs on your VPS.' : ''};
}
