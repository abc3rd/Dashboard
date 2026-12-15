#!/usr/bin/env python3
"""Omega Toolshed — detokenization proof v0.1.0
UCP dictionary + AI Router (script-first) + Runner + Translator (packet<->QR payload)
+ folder slice + semantic keyword slice. Deterministic: same input -> same output, zero LLM.
"""
import hashlib, json, os, sys, time, pathlib
ROOT=pathlib.Path(__file__).parent
DICT=json.loads((ROOT/"dictionary/ucp-dictionary.json").read_text())
def h(b): return hashlib.sha256(b if isinstance(b,bytes) else b.encode()).hexdigest()[:16]
def est_tokens(s): return max(1,(len(s)+3)//4)  # chars/4, labeled estimate
def router(code, payload_bytes, state_file):
    """AI Router: cheapest capable route. Unchanged -> NOOP (0 LLM tokens)."""
    spec=DICT["codes"].get(code)
    if not spec: return {"code":"UNKNOWN","route":"llm","reason":"not in dictionary"}
    cur=h(payload_bytes); prev=None
    p=ROOT/"state"/state_file
    if p.exists(): prev=json.loads(p.read_text()).get("hash")
    p.write_text(json.dumps({"code":code,"hash":cur,"ts":int(time.time())}))
    if prev==cur: return {"code":"NOOP","for":code,"route":"none","llm_tokens":0,"hash":cur}
    return {"code":code,"route":spec["route"],"wake_llm":spec["wake_llm_only_on"]!="never","hash":cur,"prev":prev}
def packet(code, diff_text):
    """Translator: diff -> tiny UCP packet + QR payload string (scan = instruction, no context reload)."""
    body=diff_text[:1200]
    pkt={"ucp":code,"hash":h(body),"diff":body}
    s=json.dumps(pkt,separators=(",",":"))
    return {"packet":pkt,"qr_payload":"UCP1:"+s,"est_tokens":est_tokens(s)}
def semantic_slice(text, query, k=3):
    """Semantic-lite slice: retrieve only matching lines (stand-in for pgvector 384/768 slice)."""
    q=set(query.lower().split()); lines=[l for l in text.splitlines() if l.strip()]
    scored=sorted(lines,key=lambda l:-len(q & set(l.lower().split())))
    return "\n".join(scored[:k])
if __name__=="__main__":
    cmd=sys.argv[1] if len(sys.argv)>1 else "demo"
    if cmd=="check":  # check CODE file statefile
        data=pathlib.Path(sys.argv[3]).read_bytes()
        print(json.dumps(router(sys.argv[2],data,sys.argv[4])))
    elif cmd=="packet":
        print(json.dumps(packet(sys.argv[2],sys.argv[3])))
