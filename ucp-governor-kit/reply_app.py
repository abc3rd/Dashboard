#!/usr/bin/env python3
"""Offline human-facing reply translator. No AI, network, or pip needed."""
import argparse
import json
from pathlib import Path
from ucp.core import loads, canonical
from ucp.replies import ReplyStore, english, validate_reply, read_reply_frame, startup, comparison

from ucp.reply_desktop import launch

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--home',type=Path,default=Path.home()/'.ucp-replies');p.add_argument('--input',type=Path);p.add_argument('--task');p.add_argument('--context',default='');p.add_argument('--save',action='store_true');p.add_argument('--replay',action='store_true');p.add_argument('--deliver',action='store_true');p.add_argument('--export',type=Path);p.add_argument('--baseline',type=Path);a=p.parse_args()
    if not a.input and not a.replay:launch(a.home);return
    store=ReplyStore(a.home)
    if a.replay:
        result=store.replay(store.key(a.task,a.context));out=result['reply'];print(json.dumps(result['savings'],indent=2))
    else:
        with a.input.open('rb') as f:raw=f.read(65537)
        if len(raw)>65536:raise ValueError('Reply exceeds 64 KiB')
        out=read_reply_frame(loads(raw.decode('utf-8')))
    if a.save:store.save(out,store.key(a.task,a.context))
    print(english(out))
    if a.deliver:
        for path in store.deliver(out):print('Saved file: '+path)
    if a.export:a.export.write_text(canonical(out),encoding='utf-8')
    if a.baseline:
        with a.baseline.open('rb') as f:raw=f.read(65537)
        baseline=read_reply_frame(loads(raw.decode('utf-8')))
        print(json.dumps(comparison(baseline['usage'],out['usage']),indent=2))
if __name__=='__main__':main()
