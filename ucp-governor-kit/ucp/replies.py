"""Offline JSON reply translation, verified attachments and explicit result replay.

No model client, URL fetch, command execution or energy estimator is included.
"""
import base64
import hashlib
import json
import re
import sqlite3
from pathlib import Path
from .core import canonical, digest, loads, need, uuid_ok, UcpError

VERSION = 'ucp-governor/1'
STATUSES = {'ready', 'ok', 'error', 'needs_validation', 'needs_definition', 'ai_handoff', 'inactive'}
FIELDS = {'protocol', 'type', 'request_id', 'status', 'message', 'data', 'assets', 'usage'}
USAGE_FIELDS = {'source', 'model', 'model_calls', 'input_tokens', 'cached_input_tokens', 'output_tokens'}

def usage(source='unknown', model=None, model_calls=None, input_tokens=None, cached_input_tokens=None, output_tokens=None):
    return dict(source=source, model=model, model_calls=model_calls, input_tokens=input_tokens,
                cached_input_tokens=cached_input_tokens, output_tokens=output_tokens)

def reply(status, message, request_id=None, data=None, assets=None, counts=None):
    out = dict(protocol=VERSION, type='result', request_id=request_id, status=status,
               message=message, data=data, assets=assets or [], usage=counts or usage())
    validate_reply(out)
    return out

def startup():
    return reply('ready', 'Translator is ready. Import an AI reply to display it in English.\nAI/app connection has not been verified.')

def local_reply(result, request_id):
    status = result['status']
    status = status if status in STATUSES else 'error'
    message = result.get('label') or str(result.get('output', ''))
    return reply(status, message, request_id, result.get('output'), counts=usage('local', model_calls=0, input_tokens=0, cached_input_tokens=0, output_tokens=0))

def attachment(name, content, media_type='text/plain', encoding='utf-8'):
    raw = content.encode('utf-8') if encoding == 'utf-8' else content
    need(isinstance(raw, bytes), 'Attachment must be text or bytes')
    item = dict(name=name, media_type=media_type, encoding=encoding,
                content=content if encoding == 'utf-8' else base64.b64encode(raw).decode('ascii'),
                sha256=hashlib.sha256(raw).hexdigest())
    asset_bytes(item)
    return item

def asset_bytes(item):
    need(isinstance(item, dict) and set(item) == {'name','media_type','encoding','content','sha256'}, 'Invalid attachment fields')
    name = item['name']
    need(isinstance(name, str) and re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9._-]{0,79}', name) is not None and name not in {'.','..'}, 'Attachment name must be a safe basename')
    need(name.split('.')[0].upper() not in {'CON','PRN','AUX','NUL',*(f'COM{i}' for i in range(1,10)),*(f'LPT{i}' for i in range(1,10))}, 'Reserved attachment name')
    need(not name.endswith('.'), 'Attachment name cannot end in a dot')
    need(isinstance(item['media_type'], str) and re.fullmatch(r'[A-Za-z0-9.+-]+/[A-Za-z0-9.+-]+', item['media_type']) is not None, 'Invalid attachment media type')
    need(isinstance(item['content'], str), 'Attachment content must be a string')
    if item['encoding'] == 'utf-8': raw = item['content'].encode('utf-8')
    elif item['encoding'] == 'base64':
        try: raw = base64.b64decode(item['content'], validate=True)
        except (ValueError, UnicodeError) as e: raise UcpError('Invalid base64 attachment') from e
    else: raise UcpError('Attachment encoding must be utf-8 or base64')
    need(len(raw) <= 32768, 'Attachment exceeds 32 KiB; transfer large files separately')
    need(item['sha256'] is None or item['sha256'] == hashlib.sha256(raw).hexdigest(), 'Attachment checksum mismatch')
    return raw

def validate_reply(out):
    need(isinstance(out, dict) and set(out) == FIELDS, 'Reply must contain exactly protocol, type, request_id, status, message, data, assets, usage')
    need(out['protocol'] == VERSION and out['type'] == 'result', 'Unsupported reply protocol/type')
    need(isinstance(out['status'],str) and out['status'] in STATUSES, 'Unknown reply status')
    need(out['request_id'] is None or uuid_ok(out['request_id']), 'Reply request_id must be UUID or null')
    need(out['status'] != 'ok' or uuid_ok(out['request_id']), 'Completed result requires a UUID request_id')
    need(isinstance(out['message'], str) and 1 <= len(out['message']) <= 8000, 'Reply needs a bounded human message')
    need(isinstance(out['assets'], list) and len(out['assets']) <= 8, 'At most eight inline attachments')
    names=set(); total=0
    for item in out['assets']:
        raw=asset_bytes(item); total += len(raw)
        name=item['name'].casefold();need(name not in names, 'Duplicate attachment names');names.add(name)
    need(total <= 49152, 'Attachments exceed 48 KiB combined')
    u=out['usage']
    need(isinstance(u,dict) and set(u)==USAGE_FIELDS, 'Invalid usage fields')
    need(isinstance(u['source'],str) and u['source'] in {'unknown','local','user_supplied','provider_reported'}, 'Invalid usage source')
    need(u['model'] is None or isinstance(u['model'],str) and 1 <= len(u['model']) <= 200, 'Invalid model identifier')
    for k in ('model_calls','input_tokens','cached_input_tokens','output_tokens'):
        need(u[k] is None or type(u[k]) is int and 0 <= u[k] <= 9007199254740991, 'Usage must be nonnegative integer counts or null')
    need(u['cached_input_tokens'] is None or u['input_tokens'] is not None and u['cached_input_tokens'] <= u['input_tokens'], 'Cached input exceeds or lacks total input')
    if u['source']=='unknown': need(all(u[k] is None for k in USAGE_FIELDS-{'source'}), 'Unknown usage cannot contain claimed measurements')
    if u['source']=='local': need(u == usage('local', model_calls=0,input_tokens=0,cached_input_tokens=0,output_tokens=0), 'Local usage must report zero model calls and tokens')
    need(len(canonical(out).encode('utf-8')) <= 65536, 'Reply exceeds 64 KiB; transfer large files separately')
    return out

def read_reply_frame(out):
    # The controller's authenticated-session delivery wrapper keeps its receipt fields.
    if isinstance(out,dict) and out.get('protocol')==VERSION and out.get('type')=='result' and 'reply' in out:
        return validate_reply(out['reply'])
    return validate_reply(out)

def english(out):
    validate_reply(out)
    lines=[out['message']]
    def render(value, prefix=''):
        if isinstance(value,dict):
            for k,v in value.items(): render(v,prefix+k.replace('_',' ') + ': ')
        elif isinstance(value,list):
            for i,v in enumerate(value,1): render(v,prefix+str(i)+'. ')
        elif value is not None: lines.append(prefix + (('yes' if value else 'no') if type(value) is bool else str(value)))
    if out['data'] is not None and out['data'] != out['message']: render(out['data'])
    if out['assets']: lines.append('Files: '+', '.join(a['name'] for a in out['assets']))
    return '\n'.join(lines)

def comparison(original, current, replay=False):
    """Counts are supplied by the import source, not verified by this offline app."""
    def total(u):
        return u['input_tokens']+u['output_tokens'] if u['input_tokens'] is not None and u['output_tokens'] is not None else None
    b,c=total(original),total(current)
    comparable=replay or original['model'] is not None and original['model']==current['model']
    avoided=b-c if comparable and b is not None and c is not None else None
    return dict(baseline_tokens=b, current_tokens=c, tokens_avoided=avoided,
                baseline_source=original['source'], current_source=current['source'],
                model_calls=current['model_calls'], comparison='saved_result_replay' if replay else 'same_model_supplied_counts' if comparable else 'unknown',
                energy_saved='unknown', note='Counts in imported JSON are supplied claims; this app does not authenticate provider usage. '+('Replay comparison assumes a repeat would otherwise use the recorded baseline.' if replay else 'Compare the same task and settings. Differing or unknown model IDs cannot establish a same-model comparison.'))

def usage_english(report):
    def value(k):return 'unknown' if report.get(k) is None else str(report[k])
    if 'tokens_avoided' in report:
        return (('Saved-result replay: 0 model calls' if report['comparison']=='saved_result_replay' else 'Comparison: '+report['comparison'])+'\nRecorded baseline tokens: '+value('baseline_tokens')+
                '\nCurrent tokens: '+value('current_tokens')+'\nTokens avoided versus recorded baseline: '+value('tokens_avoided')+
                '\nCount source: '+value('baseline_source')+'\nEnergy savings: unknown\n'+report['note'])
    return ('Model calls: '+value('model_calls')+'\nInput tokens: '+value('input_tokens')+
            '\nOutput tokens: '+value('output_tokens')+'\nCount source: '+value('source'))

class ReplyStore:
    def __init__(self, home):
        self.home=Path(home);self.home.mkdir(parents=True,exist_ok=True)
        self.path=self.home/'replies.sqlite'
        with self.connect() as c:
            c.executescript('CREATE TABLE IF NOT EXISTS replies(id TEXT PRIMARY KEY,digest TEXT NOT NULL,body TEXT NOT NULL);CREATE TABLE IF NOT EXISTS bindings(key TEXT PRIMARY KEY,id TEXT NOT NULL);')
    def connect(self): return sqlite3.connect(self.path,timeout=10)
    @staticmethod
    def key(task, context=''):
        need(isinstance(task,str) and task.strip() and len(task)<=16000, 'Enter the exact task to bind this result')
        need(isinstance(context,str) and len(context)<=16000, 'Context must be text up to 16000 characters')
        return digest(dict(task=task, context=context))
    def save(self, out, key):
        validate_reply(out)
        need(out['status']=='ok', 'Only completed successful replies may be saved for replay')
        need(isinstance(key,str) and re.fullmatch('[0-9a-f]{64}',key) is not None, 'Invalid task/context key')
        rid=out['request_id']; dd=digest(out)
        with self.connect() as c:
            c.execute('BEGIN IMMEDIATE')
            old=c.execute('SELECT digest FROM replies WHERE id=?',(rid,)).fetchone()
            need(old is None or old[0]==dd, 'Request ID already contains a different result')
            oldkey=c.execute('SELECT id FROM bindings WHERE key=?',(key,)).fetchone()
            need(oldkey is None or oldkey[0]==rid, 'Task/context already has a saved result; clear it before replacing')
            c.execute('INSERT OR IGNORE INTO replies VALUES(?,?,?)',(rid,dd,canonical(out)))
            c.execute('INSERT OR IGNORE INTO bindings VALUES(?,?)',(key,rid))
        return key
    def replay(self, key):
        with self.connect() as c:
            row=c.execute('SELECT body FROM replies JOIN bindings ON replies.id=bindings.id WHERE key=?',(key,)).fetchone()
        need(row is not None, 'No saved reply for this exact task and context')
        original=validate_reply(loads(row[0]));out=loads(canonical(original))
        out['message']=('Returned saved result. '+original['message'])[:8000]
        out['usage']=usage('local',model_calls=0,input_tokens=0,cached_input_tokens=0,output_tokens=0)
        return dict(reply=out,saved_result=True,baseline_usage=original['usage'],savings=comparison(original['usage'],out['usage'],True))
    def clear(self):
        with self.connect() as c:c.execute('DELETE FROM bindings');c.execute('DELETE FROM replies')
    def deliver(self, out):
        validate_reply(out)
        # Validate ALL attachments before writing any. Never open or execute files.
        decoded=[(a['name'],asset_bytes(a)) for a in out['assets']]
        folder=self.home/'assets'/digest(out)
        need(not folder.is_symlink() and not (self.home/'assets').is_symlink(), 'Symlink attachment folder refused')
        if decoded:folder.mkdir(parents=True,exist_ok=True)
        paths=[]
        for name, raw in decoded:
            path=folder/name
            if path.exists(): need(not path.is_symlink() and path.read_bytes()==raw, 'Existing attachment differs')
            else:
                import os
                fd=os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL|getattr(os,'O_NOFOLLOW',0),0o600)
                with os.fdopen(fd,'wb') as f:f.write(raw)
            paths.append(str(path))
        return paths
