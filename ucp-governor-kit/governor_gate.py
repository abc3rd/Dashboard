#!/usr/bin/env python3
"""Gate-before-wake: UCP Governor kit + toolshed hash router.
Unchanged watcher input -> NOOP, 0 LLM tokens, logged for 15m token watch.
Changed -> WAKE with tiny UCP packet only (diff slice, not full context).
Deterministic, stdlib only, no network, no model call in gate."""
import hashlib, json, pathlib, sys, time
ROOT = pathlib.Path(__file__).parent
STATE = ROOT / "state"; STATE.mkdir(exist_ok=True)
NOOP_LOG = ROOT / "state" / "governor-noop-log.jsonl"

def gate(code: str, payload: bytes) -> dict:
    cur = hashlib.sha256(payload).hexdigest()
    sf = STATE / f"gate-{code}.json"
    prev = json.loads(sf.read_text()).get("hash") if sf.exists() else None
    sf.write_text(json.dumps({"code": code, "hash": cur, "ts": int(time.time())}))
    if prev == cur:
        rec = {"ts": int(time.time()), "code": code, "result": "NOOP", "llm_tokens": 0, "model_calls": 0}
        with NOOP_LOG.open("a") as f: f.write(json.dumps(rec) + "\n")
        return rec
    pkt = {"ucp": code, "hash": cur[:16], "prev": (prev or "")[:16]}
    return {"ts": int(time.time()), "code": code, "result": "WAKE", "packet": pkt,
            "qr_payload": "UCP1:" + json.dumps(pkt, separators=(",", ":"))}

if __name__ == "__main__":
    # usage: governor_gate.py CODE file
    data = pathlib.Path(sys.argv[2]).read_bytes()
    print(json.dumps(gate(sys.argv[1], data)))
