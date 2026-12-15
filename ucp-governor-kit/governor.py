#!/usr/bin/env python3
"""Local JSON-lines handshake/receipt controller; never invokes an AI model."""
import argparse
import secrets
import sys
from decimal import Decimal, InvalidOperation
from pathlib import Path
from ucp.core import UcpError, need, canonical, digest, loads, read_dictionary, execution
from ucp.receiver import Receiver
from ucp.replies import local_reply
VERSION='ucp-governor/1'

def token_cost(usage,rates):
    """Explicit provider measurements only; do not infer tokens from byte length."""
    if usage is None or rates is None:return {'status':'unknown','cost':None}
    need(isinstance(usage,dict) and set(usage)=={'input_tokens','cached_input_tokens','billable_output_tokens'},'Need input, cached input, and billable output counts')
    need(all(type(v) is int and v>=0 for v in usage.values()),'Counts must be nonnegative integers')
    total,cached,out=usage['input_tokens'],usage['cached_input_tokens'],usage['billable_output_tokens']
    need(cached<=total,'Cached input exceeds total input')
    need(isinstance(rates,dict) and set(rates)=={'input_per_million','cached_input_per_million','output_per_million','currency'},'Invalid rates')
    need(isinstance(rates['currency'],str) and rates['currency'],'Need currency')
    values=[]
    for k in ('input_per_million','cached_input_per_million','output_per_million'):
        need(isinstance(rates[k],str) and len(rates[k])<=40,'Rates must be decimal strings')
        try:v=Decimal(rates[k])
        except InvalidOperation as e:raise UcpError('Invalid rate') from e
        need(v.is_finite() and v>=0,'Invalid rate');values.append(v)
    cost=((total-cached)*values[0]+cached*values[1]+out*values[2])/Decimal(1000000)
    return {'status':'calculated_from_supplied_counts','currency':rates['currency'],'cost':format(cost,'f'),'uncached_input_tokens':total-cached,'cached_input_tokens':cached,'billable_output_tokens':out}

class Governor:
    def __init__(self,receiver):
        self.receiver=receiver;self.nonce=None;self.active=False;self.receipts={}
    def respond(self,msg):
        need(isinstance(msg,dict) and msg.get('protocol')==VERSION,'Unsupported governor frame')
        kind=msg.get('type')
        if kind=='hello':
            need(set(msg) in ({'protocol','type'},{'protocol','type','nonce'}),'Invalid hello frame')
            chosen=msg.get('nonce',secrets.token_hex(16))
            need(isinstance(chosen,str) and 1<=len(chosen)<=128,'Invalid nonce')
            self.nonce=chosen;self.active=False;self.receipts={}
            return {'protocol':VERSION,'type':'ready','nonce':self.nonce,'packet_protocol':'ucp-repeat/1','capabilities':['validated_local_execution','ai_prompt_preparation','persistent_request_deduplication','exact_saved_result','result_ack'],'model_calls':0}
        need(self.nonce is not None and msg.get('nonce')==self.nonce,'Handshake nonce missing or mismatched')
        if kind=='deactivate':
            need(set(msg)=={'protocol','type','nonce'},'Invalid deactivate frame')
            nonce=self.nonce
            self.active=False;self.nonce=None;self.receipts={}
            return {'protocol':VERSION,'type':'inactive','nonce':nonce,'model_calls':0}
        if kind=='accept':
            need(set(msg)=={'protocol','type','nonce'},'Invalid accept frame');self.active=True
            return {'protocol':VERSION,'type':'active','nonce':self.nonce,'model_calls':0,'message':'UCP controller is ready. AI connection is not established.'}
        need(self.active,'Complete hello/ready/accept/active before execution')
        if kind=='execute':
            need(set(msg)=={'protocol','type','nonce','request'},'Invalid execute frame')
            req=msg['request'];result=self.receiver.handle(req)
            body={k:v for k,v in result.items() if k!='redelivery'}
            receipt=digest(body);rid=req['request_id'];self.receipts[rid]=receipt
            translated=local_reply(result,rid)
            return {'protocol':VERSION,'type':'result','nonce':self.nonce,'request_id':rid,'result_digest':receipt,'result':result,'reply':translated,'usage':translated['usage']}
        if kind=='ack':
            need(set(msg)=={'protocol','type','nonce','request_id','result_digest'},'Invalid ACK')
            rid=msg['request_id'];need(rid in self.receipts and self.receipts[rid]==msg['result_digest'],'ACK does not match a delivered result')
            return {'protocol':VERSION,'type':'acknowledged','nonce':self.nonce,'request_id':rid,'receipt_only':True}
        if kind=='cost':
            need(set(msg)=={'protocol','type','nonce','usage','rates'},'Invalid cost frame')
            return {'protocol':VERSION,'type':'cost','nonce':self.nonce,**token_cost(msg['usage'],msg['rates'])}
        raise UcpError('Unknown governor frame type')

def make_receiver(home,dictionary):
    home=Path(home);home.mkdir(parents=True,exist_ok=True)
    r=Receiver(home/'dictionary.json',home/'state.sqlite',home/'notes')
    if dictionary:r.install(read_dictionary(dictionary))
    return r

def demo(home):
    here=Path(__file__).parent;r=make_receiver(home,here/'dictionary.json');g=Governor(r)
    hello={'protocol':VERSION,'type':'hello'};ready=g.respond(hello);nonce=ready['nonce']
    accept={'protocol':VERSION,'type':'accept','nonce':nonce};active=g.respond(accept)
    packet=loads((here/'echo-packet.json').read_text());req=execution(packet,confirmed=True)
    frame={'protocol':VERSION,'type':'execute','nonce':nonce,'request':req};result=g.respond(frame)
    ack={'protocol':VERSION,'type':'ack','nonce':nonce,'request_id':req['request_id'],'result_digest':result['result_digest']};received=g.respond(ack)
    repeated=g.respond(frame)
    for obj in (hello,ready,accept,active,frame,result,ack,received,repeated):print(canonical(obj))

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--home',type=Path,default=Path.home()/'.ucp-governor')
    p.add_argument('--dictionary',type=Path)
    p.add_argument('--demo',action='store_true')
    p.add_argument('--activate',action='store_true',help='Explicitly activate this local process immediately and emit its nonce')
    a=p.parse_args()
    if a.demo:demo(a.home);return
    g=Governor(make_receiver(a.home,a.dictionary))
    if a.activate:
        ready=g.respond({'protocol':VERSION,'type':'hello'})
        active=g.respond({'protocol':VERSION,'type':'accept','nonce':ready['nonce']})
        print(canonical(active),flush=True)
    while True:
        raw=sys.stdin.buffer.readline(65538)
        if not raw:break
        try:
            if len(raw)>65536:
                while raw and not raw.endswith(b'\n'):raw=sys.stdin.buffer.readline(65538)
                raise UcpError('Frame exceeds 64 KiB')
            output=g.respond(loads(raw.decode('utf-8')))
        except (ValueError,TypeError,OSError,UnicodeError) as e:output={'protocol':VERSION,'type':'error','message':str(e)}
        print(canonical(output),flush=True)
if __name__=='__main__':main()
