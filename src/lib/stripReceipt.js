// Strip first. Route second. Receipt proves it.
// Pure, no network, no key. Estimates tokens chars/4, labeled estimated.
export function estimateTokens(text){return Math.ceil((text||'').length/4)}
export function stripForRoute(input){
  const raw=String(input||'');
  let clean=raw
    .replace(/<script[\s\S]*?<\/script>/gi,' ')
    .replace(/<style[\s\S]*?<\/style>/gi,' ')
    .replace(/<!--[\s\S]*?-->/g,' ')
    .replace(/<\/(p|h1|h2|h3|li|div|tr)>/gi,'\n').replace(/<br\s*\/?>/gi,'\n').replace(/<[^>]+>/g,' ')
    .replace(/&nbsp;/gi,' ').replace(/&amp;/gi,'&').replace(/&lt;/gi,'<').replace(/&gt;/gi,'>');
  const seen=new Set(); const lines=[];
  for(const line of clean.split(/\n+/)){
    const t=line.replace(/\s+/g,' ').trim();
    if(!t) continue;
    const k=t.toLowerCase();
    if(seen.has(k)) continue;
    seen.add(k); lines.push(t);
  }
  clean=lines.join('\n');
  // Coverage guard: never return empty when raw had visible text
  if(!clean && raw.trim()) clean=raw.replace(/\s+/g,' ').trim();
  const incoming=estimateTokens(raw), sent=estimateTokens(clean);
  const saved=Math.max(0,incoming-sent);
  return {clean,receipt:{incoming,sent,saved,percent:incoming?Math.round(saved/incoming*1000)/10:0,estimated:true,modeledDollars:Math.round(saved/1e6*3*10000)/10000,provenDollars:0}};
}
