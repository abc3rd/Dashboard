"""Allowlisted actions, bounded arithmetic, durable deduplication and result cache."""
from __future__ import annotations
import ast
import operator
import re
import sqlite3
import threading
from decimal import Decimal, localcontext, InvalidOperation
from pathlib import Path
from .core import *
RECEIVER_VERSION = '1.0.0'


def expand(template, params):
    # Only {identifier}; no attribute lookup, conversion, formatting, or code.
    need(len(template) <= 10000, 'Template too long')
    def replace(m):
        key = m.group(1)
        need(key in params, 'Missing template parameter: ' + key)
        v = params[key]
        return ('true' if v else 'false') if type(v) is bool else str(v)
    output = re.sub(r'\{([A-Za-z][A-Za-z0-9_]*)\}', replace, template)
    need(len(output) <= 50000, 'Expanded output too large')
    return output


def arithmetic(text):
    need(isinstance(text,str) and len(text) <= 200, 'Expression must be at most 200 characters')
    try: tree = ast.parse(text,mode='eval')
    except (SyntaxError, RecursionError) as e: raise UcpError('Invalid arithmetic expression') from e
    need(len(list(ast.walk(tree))) <= 80, 'Expression too complex')
    ops = {ast.Add:operator.add,ast.Sub:operator.sub,ast.Mult:operator.mul,ast.Div:operator.truediv,ast.FloorDiv:operator.floordiv,ast.Mod:operator.mod,ast.Pow:operator.pow}
    def walk(n, depth=0):
        need(depth <= 16, 'Arithmetic nesting too deep')
        if isinstance(n,ast.Constant) and type(n.value) in {int,float}:
            s = ast.get_source_segment(text,n)
            need(s is not None and bool(re.fullmatch(r'\d+(\.\d+)?',s)) and len(s) <= 30,'Invalid numeric literal')
            v = Decimal(s)
        elif isinstance(n,ast.UnaryOp) and type(n.op) in {ast.USub,ast.UAdd}:
            v = walk(n.operand,depth+1) * (-1 if isinstance(n.op,ast.USub) else 1)
        elif isinstance(n,ast.BinOp) and type(n.op) in ops:
            a,b = walk(n.left,depth+1),walk(n.right,depth+1)
            if isinstance(n.op,ast.Pow): need(b == int(b) and abs(b) <= 12,'Exponent must be integer -12 to 12')
            v = ops[type(n.op)](a,b)
        else: raise UcpError('Only numeric arithmetic is allowed')
        need(v.is_finite() and abs(v) <= Decimal('1e30'), 'Arithmetic result out of bounds')
        return v
    try:
        with localcontext() as ctx:
            ctx.prec = 34
            result = walk(tree.body)
            if result == 0: return '0'
            text = format(result,'f')
            return text.rstrip('0').rstrip('.') if '.' in text else text
    except (ArithmeticError, ValueError, OverflowError) as e: raise UcpError('Arithmetic failed: '+str(e)) from e


class Receiver:
    def __init__(self, dictionary_path, state_path, notes_dir):
        self.dictionary_path, self.state_path, self.notes_dir = Path(dictionary_path),Path(state_path),Path(notes_dir)
        self.state_path.parent.mkdir(parents=True,exist_ok=True)
        self.notes_dir.mkdir(parents=True,exist_ok=True)
        self.lock = threading.RLock()
        with self.connect() as c:
            c.executescript('''CREATE TABLE IF NOT EXISTS requests(id TEXT PRIMARY KEY, digest TEXT NOT NULL, status TEXT NOT NULL, result TEXT);
            CREATE TABLE IF NOT EXISTS cache(key TEXT PRIMARY KEY, definition_digest TEXT NOT NULL, result TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS history(seq INTEGER PRIMARY KEY AUTOINCREMENT, request_id TEXT NOT NULL, result TEXT NOT NULL);''')
    def connect(self): return sqlite3.connect(self.state_path,timeout=10)
    def cached(self,key):
        with self.connect() as c:
            row = c.execute('SELECT result FROM cache WHERE key=?',(key,)).fetchone()
        return loads(row[0]) if row else None
    def history(self):
        with self.connect() as c:
            return [dict(request_id=r[0],**loads(r[1])) for r in c.execute('SELECT request_id,result FROM history ORDER BY seq DESC LIMIT 200')]
    def cache_list(self):
        with self.connect() as c:
            return [dict(key=r[0],definition_digest=r[1],output=loads(r[2])) for r in c.execute('SELECT key,definition_digest,result FROM cache')]
    def cache_delete(self,key=None):
        with self.connect() as c:
            if key: c.execute('DELETE FROM cache WHERE key=?',(key,))
            else: c.execute('DELETE FROM cache')
    def install(self,db):
        validate_dictionary(db)
        with self.lock:
            current = read_dictionary(self.dictionary_path)
            # Import merges; updates require newer revisions. Identical imports are idempotent.
            for d in db['definitions']: current=upsert(current,d)
            atomic_json(self.dictionary_path,current)
            live = {digest(d) for d in current['definitions'] if d['enabled']}
            with self.connect() as c:
                for key,dd in c.execute('SELECT key,definition_digest FROM cache').fetchall():
                    if dd not in live: c.execute('DELETE FROM cache WHERE key=?',(key,))
            return current
    def handle(self,request):
        need(isinstance(request,dict) and set(request)=={'protocol','type','request_id','packet','mode','confirmed'},'Invalid execution request')
        need(request['protocol']==PROTOCOL and request['type']=='execution_request','Unsupported request')
        need(uuid_ok(request['request_id']),'Request ID must be UUID')
        need(type(request['confirmed']) is bool and request['mode'] in {'run','saved'},'Invalid request policy')
        request_digest = digest(request); rid=request['request_id']
        with self.lock:
            db=read_dictionary(self.dictionary_path)
            d,params=parse_packet(request['packet'],db)
            installed=next((x for x in db['definitions'] if x['id']==d['id']),None)
            need(installed is not None and installed['enabled'] and digest(installed)==digest(d),'Receiver must have this exact enabled definition installed; review/import it first')
            need(d['policy']=='local' or request['confirmed'],'Action requires explicit confirmation')
            # Claim transaction provides cross-process exclusion too; pending never auto-reexecutes.
            with self.connect() as c:
                c.execute('BEGIN IMMEDIATE')
                row=c.execute('SELECT digest,status,result FROM requests WHERE id=?',(rid,)).fetchone()
                if row:
                    need(row[0]==request_digest,'Request ID reused with different content')
                    if row[1]=='done': return {**loads(row[2]),'redelivery':True}
                    return dict(status='indeterminate',output='Previous execution is pending or was interrupted. Inspect history/notes before deliberately retrying.',saved_result=False,redelivery=True)
                c.execute('INSERT INTO requests VALUES(?,?,?,NULL)',(rid,request_digest,'pending'))
            key=digest(dict(definition_digest=digest(d),params=params,receiver_version=RECEIVER_VERSION))
            try:
                if request['mode']=='saved':
                    need(d['cacheable'],'This action is not cacheable')
                    cached=self.cached(key); need(cached is not None,'No saved result for these exact inputs')
                    res=dict(status='ok',output=cached,saved_result=True,label='Returned saved result — no model call.',cache_key=key)
                else:
                    out=self.run_action(d,params,rid)
                    handoff=d['action']=='ai_prompt'
                    res=dict(status='ai_handoff' if handoff else 'ok',output=out,saved_result=False,label='Prepared AI handoff — model usage depends on the receiver.' if handoff else 'Executed locally — no model call.',cache_key=key if d['cacheable'] else None)
                    if d['cacheable']:
                        with self.connect() as c: c.execute('INSERT OR REPLACE INTO cache VALUES(?,?,?)',(key,digest(d),canonical(out)))
            except (UcpError,OSError,ArithmeticError) as e:
                res=dict(status='error',output=str(e),saved_result=False)
            with self.connect() as c:
                c.execute('UPDATE requests SET status=?,result=? WHERE id=?',('done',canonical(res),rid))
                c.execute('INSERT INTO history(request_id,result) VALUES(?,?)',(rid,canonical(res)))
            return res
    def run_action(self,d,params,rid):
        a=d['action']
        if a=='echo': return str(params.get('text',''))
        if a in {'template','ai_prompt'}: return expand(d['template'],params)
        if a=='arithmetic': return arithmetic(params.get('expression',''))
        if a=='note_save':
            text=params.get('text'); need(isinstance(text,str) and text.strip(),'Empty note')
            path=self.notes_dir/('note-'+rid+'.txt')
            # Exclusive, no-follow prevents overwrites or symlink traversal.
            import os
            fd=os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL|getattr(os,'O_NOFOLLOW',0),0o600)
            with os.fdopen(fd,'w',encoding='utf-8') as f: f.write(text); f.flush(); os.fsync(f.fileno())
            return 'Saved note: '+path.name
        if a=='cache_get':
            key=params.get('key'); need(isinstance(key,str) and bool(re.fullmatch(r'[0-9a-f]{64}',key)),'Invalid cache key')
            out=self.cached(key); need(out is not None,'No saved result for key'); return out
        raise UcpError('Unknown action')
