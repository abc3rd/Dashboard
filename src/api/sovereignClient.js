
// Sovereign data layer: same surface the app already calls, backed by
// Brad's own Supabase project omega-team-room (nrvxfjnpfiuutuuepjxj).
// Migrated tables hold text columns with legacy_id as the row id; this
// layer maps id<->legacy_id and coerces number/boolean/array/object fields.
import { createClient } from '@supabase/supabase-js';
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'https://nrvxfjnpfiuutuuepjxj.supabase.co';
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const TABLE_MAP = {"QueryLog": "detdash_query_logs", "RouterPacket": "detdash_router_packets", "Subscription": "detdash_subscriptions"};
const COLUMNS = {"QueryLog": ["id", "created_date", "updated_date", "created_by", "created_by_id", "is_sample", "prompt", "answer", "chosen_model", "confidence", "latency_ms", "session_id", "tags"], "RouterPacket": ["id", "created_date", "updated_date", "created_by", "created_by_id", "is_sample", "ucp_version", "command_type", "schema", "models", "selection_policy", "signature"], "Subscription": ["id", "created_date", "updated_date", "created_by", "created_by_id", "is_sample", "user_email", "checkout_id", "subscription_id", "plan", "status"]};
const TYPES = {"QueryLog": {"confidence": "number", "latency_ms": "number", "tags": "array"}, "RouterPacket": {"schema": "object", "models": "array", "selection_policy": "object"}, "Subscription": {}};
const USERS_TABLE = 'detdash_users';
const BUCKET = 'detdash-vault';
const genId = () => Array.from(crypto.getRandomValues(new Uint8Array(12))).map(b=>b.toString(16).padStart(2,'0')).join('');
function decode(entity,row){ if(!row) return row; const out={...row,id:row.legacy_id}; delete out.legacy_id;
  for(const [k,t] of Object.entries(TYPES[entity]||{})){ const v=out[k]; if(v==null||v==='') continue;
    try{ if(t==='number') out[k]=Number(v); else if(t==='boolean') out[k]=(v===true||v==='true');
      else if(t==='array'||t==='object') out[k]=typeof v==='string'?JSON.parse(v):v; }catch{ if(t==='array') out[k]=[]; } }
  return out; }
function encode(entity,data){ const allowed=new Set(COLUMNS[entity]||[]); const out={};
  for(const [k,v] of Object.entries(data||{})){ if(!allowed.has(k)||k==='id'||v===undefined) continue;
    out[k]=(v!==null&&typeof v==='object')?JSON.stringify(v):(typeof v==='boolean'||typeof v==='number')?String(v):v; }
  return out; }
const applySort=(q,sort)=>{ const s=typeof sort==='string'&&sort?sort:'-created_date';
  return q.order(s.replace(/^-/,''),{ascending:!s.startsWith('-')}); };
const normArgs=(sort,limit)=> (sort&&typeof sort==='object')?{sort:sort.sort,limit:sort.limit??limit}:{sort,limit};
async function currentAuthUser(){ const {data}=await supabase.auth.getUser(); return data?.user||null; }
function applyCriteria(q,entity,criteria){ for(const [k,v] of Object.entries(criteria||{})){
    const col=k==='id'?'legacy_id':k;
    if(v&&typeof v==='object'&&!Array.isArray(v)){ for(const [op,val] of Object.entries(v)){
      if(op==='$gte')q=q.gte(col,val); else if(op==='$gt')q=q.gt(col,val);
      else if(op==='$lte')q=q.lte(col,val); else if(op==='$lt')q=q.lt(col,val);
      else if(op==='$in')q=q.in(col,val); else if(op==='$ne')q=q.neq(col,val); } }
    else q=q.eq(col,typeof v==='boolean'?String(v):v); } return q; }
function makeEntity(entity){ const table=TABLE_MAP[entity]; return {
  async list(sort,limit){ const a=normArgs(sort,limit); let q=applySort(supabase.from(table).select('*'),a.sort);
    if(a.limit)q=q.limit(a.limit); const {data,error}=await q; if(error)throw error;
    return (data||[]).map(r=>decode(entity,r)); },
  async filter(criteria={},sort,limit){ const a=normArgs(sort,limit);
    let q=applyCriteria(supabase.from(table).select('*'),entity,criteria); q=applySort(q,a.sort);
    if(a.limit)q=q.limit(a.limit); const {data,error}=await q; if(error)throw error;
    return (data||[]).map(r=>decode(entity,r)); },
  async get(id){ const {data,error}=await supabase.from(table).select('*').eq('legacy_id',id).single();
    if(error)throw error; return decode(entity,data); },
  async create(data){ const payload=encode(entity,data); const now=new Date().toISOString();
    payload.legacy_id=data?.id||genId(); payload.created_date=payload.created_date||now;
    payload.updated_date=now; payload.is_sample=payload.is_sample||'false';
    const u=await currentAuthUser(); if(u)payload.created_by_id=u.id;
    const {data:row,error}=await supabase.from(table).insert(payload).select().single();
    if(error)throw error; return decode(entity,row); },
  async bulkCreate(items){ const out=[]; for(const i of items||[])out.push(await this.create(i)); return out; },
  async update(id,data){ const payload=encode(entity,data); payload.updated_date=new Date().toISOString();
    const {data:row,error}=await supabase.from(table).update(payload).eq('legacy_id',id).select().single();
    if(error)throw error; return decode(entity,row); },
  async bulkUpdate(items){ const out=[]; for(const i of items||[]) if(i?.id)out.push(await this.update(i.id,i)); return out; },
  async delete(id){ const {error}=await supabase.from(table).delete().eq('legacy_id',id);
    if(error)throw error; return {id,deleted:true}; },
  async deleteMany(criteria={}){ let q=applyCriteria(supabase.from(table).delete(),entity,criteria);
    const {error}=await q; if(error)throw error; return {deleted:true}; },
  subscribe(callback){ const ch=supabase.channel(`${table}-${Math.random().toString(36).slice(2,9)}`)
    .on('postgres_changes',{event:'*',schema:'public',table},p=>{
      const row=p.new&&Object.keys(p.new).length?p.new:p.old;
      callback({type:{INSERT:'create',UPDATE:'update',DELETE:'delete'}[p.eventType]||'update',
        id:row?.legacy_id,data:decode(entity,p.new)}); }).subscribe();
    return ()=>{supabase.removeChannel(ch);}; },
}; }
const entities={}; for(const n of Object.keys(TABLE_MAP))entities[n]=makeEntity(n);
async function ensureProfile(u){ const {data:existing}=await supabase.from(USERS_TABLE).select('*').eq('email',u.email).maybeSingle();
  if(existing)return {id:u.id,email:u.email,full_name:existing.full_name||u.user_metadata?.full_name||'',role:existing.role||'user'};
  const now=new Date().toISOString();
  const {data,error}=await supabase.from(USERS_TABLE).insert({email:u.email,
    full_name:u.user_metadata?.full_name||u.user_metadata?.name||'',role:'user',status:'active',
    created_date:now,updated_date:now}).select().single();
  if(error)throw error; return {id:u.id,email:u.email,full_name:data.full_name,role:data.role}; }
const auth={
  async me(){ const u=await currentAuthUser(); if(!u){const e=new Error('Not authenticated');e.status=401;throw e;} return ensureProfile(u); },
  async isAuthenticated(){ const {data}=await supabase.auth.getSession(); return !!data?.session; },
  async updateMe(data){ const u=await currentAuthUser(); if(!u){const e=new Error('Not authenticated');e.status=401;throw e;}
    await ensureProfile(u); const payload={}; if(data.full_name!==undefined)payload.full_name=data.full_name;
    payload.updated_date=new Date().toISOString();
    const {data:row,error}=await supabase.from(USERS_TABLE).update(payload).eq('email',u.email).select().single();
    if(error)throw error; return {id:u.id,...row}; },
  async signInWithMagicLink(email){ const {error}=await supabase.auth.signInWithOtp({email,
    options:{emailRedirectTo:window.location.origin+'/'}}); if(error)throw error; return true; },
  async loginViaEmailPassword(email,password){ const {data,error}=await supabase.auth.signInWithPassword({email,password});
    if(error)throw error; return data; },
  async register({email,password,...rest}){ const {data,error}=await supabase.auth.signUp({email,password,
    options:{emailRedirectTo:window.location.origin+'/',data:{full_name:rest.full_name||''}}});
    if(error)throw error; return data; },
  async resetPasswordRequest(email){ const {error}=await supabase.auth.resetPasswordForEmail(email,
    {redirectTo:window.location.origin+'/login'}); if(error)throw error; return true; },
  async logout(redirectUrl){ await supabase.auth.signOut(); if(redirectUrl)window.location.href=redirectUrl; },
  redirectToLogin(){ if(!window.location.pathname.startsWith('/login'))window.location.href='/login'; },
};
// Calls this app's own server as the signed-in person, or as a visitor.
export async function serverHeaders(){ const {data}=await supabase.auth.getSession(); const token=data?.session?.access_token;
  return {'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})}; }
async function askServer(path,body){ const r=await fetch(path,{method:'POST',headers:await serverHeaders(),body:JSON.stringify(body)});
  const data=await r.json().catch(()=>({}));
  if(!r.ok){ const e=new Error(data.message||data.error||'The service is unavailable. Please try again.'); e.status=r.status; e.data=data; throw e; }
  return data; }
async function invokeLLM(prompt,extra){ return (await askServer('/api/invoke-llm',{prompt,...extra})).output; }

const DEFAULT_PACKET={ucp_version:'1.0',command_type:'ai_router',
  schema:{inputs:['prompt'],outputs:['final_answer','chosen_model']},
  models:[{id:'fast_model',description:'Lightweight model optimized for speed and simple queries',maxTokens:512,costScore:1,qualityScore:7},
          {id:'smart_model',description:'Advanced model for complex reasoning and detailed responses',maxTokens:4096,costScore:5,qualityScore:9}],
  selection_policy:{rules:[{condition:{prompt_length_lt:100},choose_model:'fast_model'},
    {condition:{prompt_length_gte:100},choose_model:'smart_model'}],fallback_model:'smart_model'},
  signature:'dev-signature'};
function chooseModel(packet,prompt){ for(const rule of packet.selection_policy?.rules||[]){ const c=rule.condition||{}; let m=true;
    if(c.prompt_length_lt!==undefined&&c.prompt_length_lt!==null&&!(prompt.length<c.prompt_length_lt))m=false;
    if(c.prompt_length_gte!==undefined&&c.prompt_length_gte!==null&&!(prompt.length>=c.prompt_length_gte))m=false;
    if(c.contains_keywords?.length&&!c.contains_keywords.some(k=>prompt.toLowerCase().includes(k.toLowerCase())))m=false;
    if(m)return rule.choose_model; } return packet.selection_policy?.fallback_model||'smart_model'; }
async function currentPacket(){ try{ const p=await entities.RouterPacket.list('-created_date',1);
    return p?.[0]||DEFAULT_PACKET; }catch{ return DEFAULT_PACKET; } }
const functions={ async invoke(name,args={}){
  if(name==='ucpRouter'){ const {action,prompt,packet}=args;
    if(action==='getPacket')return {data:{success:true,packet:await currentPacket()}};
    if(action==='info')return {data:{success:true,service:'UCP Router (sovereign)',version:'1.0'}};
    if(action==='updatePacket'){ if(!packet?.ucp_version||!packet?.models||!packet?.selection_policy)
        throw new Error('Invalid packet structure: missing required fields');
      const existing=await entities.RouterPacket.list('-created_date',1).catch(()=>[]);
      const {id,created_date,updated_date,created_by,...rest}=packet;
      const saved=existing?.[0]?.id?await entities.RouterPacket.update(existing[0].id,rest)
        :await entities.RouterPacket.create(rest);
      return {data:{success:true,packet:saved}}; }
    if(action==='ask'){ if(!prompt||typeof prompt!=='string')throw new Error('Prompt is required');
      const pkt=await currentPacket(); const model=chooseModel(pkt,prompt); const t0=Date.now();
      const instruction=model==='fast_model'
        ?'Answer concisely in 1 to 3 sentences, no preamble.\n\nQuestion: '+prompt
        :'Provide a thorough, well-structured answer with reasoning and a concise conclusion.\n\nQuestion: '+prompt;
      const answer=await invokeLLM(instruction,{question:prompt,chosen_model:model}); const latency=Date.now()-t0;
      const confidence=model==='fast_model'?0.75:0.9;
      // The server has already counted and saved this question.
      return {data:{success:true,prompt,final_answer:answer,chosen_model:model,confidence,
        latency_ms:latency,ucp_version:'1.0',command_type:'qa',
        outputs:{answer,confidence},meta:{model_id:model,latency_ms:latency}}}; }
    throw new Error(`Unknown ucpRouter action: ${action}`); }
  if(name==='create-checkout')throw new Error('Checkout has not been migrated yet: payments run in phase two on a sovereign service. Nothing was charged.');
  if(name==='deleteAccount')return {data:await askServer('/api/delete-account',{})};
  throw new Error(`Function "${name}" has not been migrated yet: it runs in phase two on a sovereign service.`);
}};

const integrations={Core:{
  async UploadFile({file}){ const u=await currentAuthUser();
    const path=`${u?.id||'anon'}/${Date.now()}-${(file?.name||'file').replace(/[^a-zA-Z0-9._-]/g,'_')}`;
    const {error}=await supabase.storage.from(BUCKET).upload(path,file); if(error)throw error;
    const {data,error:e2}=await supabase.storage.from(BUCKET).createSignedUrl(path,60*60*24*365*10);
    if(e2)throw e2; return {file_url:data.signedUrl,file_path:path}; },
  async UploadPrivateFile({file}){ const u=await currentAuthUser();
    const path=`${u?.id||'anon'}/${Date.now()}-${(file?.name||'file').replace(/[^a-zA-Z0-9._-]/g,'_')}`;
    const {error}=await supabase.storage.from(BUCKET).upload(path,file); if(error)throw error;
    return {file_path:path}; },
  async CreateFileSignedUrl({file_path,expires_in}){ const {data,error}=await supabase.storage.from(BUCKET)
    .createSignedUrl(file_path,expires_in||60*60*24*365*10); if(error)throw error;
    return {signed_url:data.signedUrl}; },
  async SendEmail(){ throw new Error('SendEmail runs in phase two on a sovereign service with Brad own mail credentials. Nothing was sent.'); },
  async InvokeLLM({prompt}){ return invokeLLM(prompt); },
}};
const analytics={track(){}};
const appLogs={async logUserInApp(){}};
export const db={entities,auth,functions,integrations,analytics,appLogs};
