// Strip first. Route second. Receipt proves it.
// Pure, no network, no key. Estimates tokens chars/4, labeled estimated.
export function estimateTokens(text){return Math.ceil((text||'').length/4)}
// A pasted page has a closing HTML tag, a comment, a doctype or a <br>. "a<b and c>d" has none of these.
const MARKUP=/<!doctype\b|<!--[\s\S]*?-->|<br\s*\/?>|<\/(?:html|head|body|script|style|title|nav|header|footer|main|section|article|aside|div|span|p|a|b|i|em|strong|ul|ol|li|h[1-6]|table|thead|tbody|tr|td|th|form|button|label|select|svg|iframe|noscript)\s*>/i;
export function stripForRoute(input){
  const raw=String(input||'');
  // Plain text goes through word for word.
  let clean=!MARKUP.test(raw)?raw:stripMarkup(raw);
  // Coverage guard: never return empty when raw had visible text
  if(!clean && raw.trim()) clean=raw.replace(/\s+/g,' ').trim();
  const incoming=estimateTokens(raw), sent=estimateTokens(clean);
  const saved=Math.max(0,incoming-sent);
  return {clean,receipt:{incoming,sent,saved,percent:incoming?Math.round(saved/incoming*1000)/10:0,estimated:true,modeledDollars:Math.round(saved/1e6*3*10000)/10000,provenDollars:0}};
}
function stripMarkup(raw){
  const clean=raw
    .replace(/<script[\s\S]*?<\/script>/gi,' ')
    .replace(/<style[\s\S]*?<\/style>/gi,' ')
    .replace(/<!--[\s\S]*?-->/g,' ')
    .replace(/<\/(p|h1|h2|h3|li|div|tr)>/gi,'\n').replace(/<br\s*\/?>/gi,'\n').replace(/<[\/!]?[a-z][^>]*>/gi,' ')
    .replace(/&nbsp;/gi,' ').replace(/&amp;/gi,'&').replace(/&lt;/gi,'<').replace(/&gt;/gi,'>');
  const seen=new Set(); const lines=[];
  for(const line of clean.split(/\n+/)){
    const t=line.replace(/\s+/g,' ').trim();
    if(!t) continue;
    const k=t.toLowerCase();
    if(seen.has(k)) continue;
    seen.add(k); lines.push(t);
  }
  return lines.join('\n');
}
