"""Versioned offline UCP protocol, deterministic scoring, and packet validation."""
from __future__ import annotations
import hashlib
import json
import math
import re
import unicodedata
import uuid
from decimal import Decimal, InvalidOperation
from pathlib import Path

PROTOCOL = 'ucp-repeat/1'
MAX_PACKET = 1800
MAX_JSON = 65536
ACTIONS = {'echo', 'template', 'arithmetic', 'note_save', 'cache_get', 'ai_prompt'}
class UcpError(ValueError): pass

def need(condition, message):
    if not condition: raise UcpError(message)

def uuid_ok(value):
    try: return isinstance(value, str) and str(uuid.UUID(value)) == value
    except (ValueError, TypeError, AttributeError): return False

def _check_json(value, depth=0):
    need(depth <= 24, 'JSON nesting limit exceeded')
    if value is None or isinstance(value, (str, bool)): return
    if isinstance(value, int):
        need(abs(value) <= 9007199254740991, 'Integer out of interoperable range'); return
    if isinstance(value, list):
        for x in value: _check_json(x, depth + 1)
        return
    if isinstance(value, dict):
        need(all(isinstance(k, str) for k in value), 'JSON keys must be strings')
        for x in value.values(): _check_json(x, depth + 1)
        return
    raise UcpError('Only integers, strings, booleans, null, arrays and objects are allowed; use decimal strings for fractional parameters')

def canonical(value):
    _check_json(value)
    return json.dumps(value, sort_keys=True, ensure_ascii=False, separators=(',', ':'), allow_nan=False)

def digest(value): return hashlib.sha256(canonical(value).encode('utf-8')).hexdigest()

def loads(text):
    need(len(text.encode('utf-8')) <= MAX_JSON, 'JSON too large')
    def pairs(items):
        result = {}
        for k, v in items:
            need(k not in result, 'Duplicate JSON key'); result[k] = v
        return result
    try:
        value = json.loads(text, object_pairs_hook=pairs, parse_constant=lambda _: (_ for _ in ()).throw(UcpError('Non-finite number')))
        _check_json(value)
        return value
    except (json.JSONDecodeError, RecursionError, UnicodeError) as e: raise UcpError('Invalid JSON') from e

def normalize(text):
    text = ''.join(c for c in unicodedata.normalize('NFKD', text) if unicodedata.category(c)[0] != 'M').lower()
    text = ''.join(c if unicodedata.category(c)[0] in 'LN' else ' ' for c in text)
    return ' '.join(text.split())

def score(query, alias, weight=1000):
    q, a = normalize(query).split(), normalize(alias).split()
    if q == a and q: return 10000
    if not q or not a: return 0
    common, union = len(set(q) & set(a)), len(set(q) | set(a))
    longest = 0
    for i in range(len(q)):
        for j in range(len(a)):
            n = 0
            while i+n < len(q) and j+n < len(a) and q[i+n] == a[j+n]: n += 1
            longest = max(longest, n)
    # Integer arithmetic is identical across Kotlin/Python; scores are basis points.
    base = 6000 * common // union + 4000 * longest // max(len(q), len(a))
    return min(9999, base * weight // 1000)

def validate_definition(d):
    need(isinstance(d, dict), 'Definition must be an object')
    keys = {'id', 'revision', 'name', 'description', 'aliases', 'weight', 'enabled', 'cacheable', 'policy', 'params', 'action', 'template'}
    need(set(d) == keys, 'Unexpected or missing definition fields')
    need(uuid_ok(d['id']), 'Definition ID must be a canonical UUID')
    need(type(d['revision']) is int and 1 <= d['revision'] <= 2147483647, 'Invalid revision')
    need(isinstance(d['name'], str) and 0 < len(d['name']) <= 80, 'Invalid command name')
    need(isinstance(d['description'], str) and len(d['description']) <= 2000, 'Invalid description')
    need(isinstance(d['aliases'], list) and 0 < len(d['aliases']) <= 50, 'Need 1–50 aliases')
    need(all(isinstance(a, str) and 0 < len(a) <= 200 and normalize(a) for a in d['aliases']), 'Invalid alias')
    need(type(d['weight']) is int and 100 <= d['weight'] <= 2000, 'Weight must be integer 100–2000 (1000 = 1x)')
    need(type(d['enabled']) is bool and type(d['cacheable']) is bool, 'Flags must be boolean')
    need(d['policy'] in {'confirm', 'local'}, 'Policy must be confirm or local')
    need(d['action'] in ACTIONS, 'Action not in allowlist')
    need(not d['cacheable'] or d['action'] in {'echo','template','arithmetic','ai_prompt'}, 'Side-effect and lookup actions cannot be cached')
    need(isinstance(d['template'], str) and len(d['template']) <= 10000, 'Invalid template')
    need(isinstance(d['params'], dict) and len(d['params']) <= 30, 'Invalid parameter schema')
    for name, schema in d['params'].items():
        need(bool(re.fullmatch(r'[A-Za-z][A-Za-z0-9_]{0,39}', name)), 'Invalid parameter name')
        need(isinstance(schema, dict) and set(schema) <= {'type','required','default','choices','min','max'}, 'Invalid parameter fields')
        need(schema.get('type') in {'string','integer','decimal','boolean'}, 'Unsupported parameter type')
        need(type(schema.get('required', False)) is bool, 'Required flag must be boolean')
        if 'choices' in schema: need(isinstance(schema['choices'], list) and len(schema['choices']) <= 100, 'Invalid choices')
        if 'default' in schema: validate_value(schema['default'], schema)
    canonical(d)
    return d

def decimal_text(value):
    need(isinstance(value, str) and len(value) <= 80 and bool(re.fullmatch(r'-?\d+(\.\d+)?', value)), 'Decimal must be a string such as "1.25"')
    number = Decimal(value)
    out = format(number, 'f')
    if '.' in out: out = out.rstrip('0').rstrip('.')
    return '0' if number == 0 else out.lstrip('0') if number > 0 and number >= 1 else ('-' + out[1:].lstrip('0') if number <= -1 else out)

def validate_value(value, schema):
    t = schema['type']
    if t == 'string': need(isinstance(value, str) and len(value) <= 10000, 'Expected string')
    elif t == 'integer': need(type(value) is int and abs(value) <= 9007199254740991, 'Expected interoperable integer')
    elif t == 'boolean': need(type(value) is bool, 'Expected boolean')
    elif t == 'decimal': value = decimal_text(value)
    if 'choices' in schema: need(any(canonical(value) == canonical(c) for c in schema['choices']), 'Value outside allowed choices')
    for field in ('min','max'):
        if field in schema:
            bound = schema[field]
            if t == 'string': actual, limit = len(value), int(bound)
            elif t in {'integer','decimal'}: actual, limit = Decimal(str(value)), Decimal(str(bound))
            else: raise UcpError('Boolean does not support bounds')
            need(actual >= limit if field == 'min' else actual <= limit, 'Parameter outside ' + field)
    return value

def validate_params(d, supplied):
    need(isinstance(supplied, dict), 'Parameters must be an object')
    need(set(supplied) <= set(d['params']), 'Unknown parameter')
    out = {}
    for k, s in d['params'].items():
        if k in supplied: value = supplied[k]
        elif 'default' in s: value = s['default']
        else:
            need(not s.get('required', False), 'Missing required parameter: ' + k); continue
        out[k] = validate_value(value, s)
    return out

def definition(name, aliases, action='ai_prompt', template='', params=None, **options):
    d = dict(id=str(uuid.uuid4()), revision=1, name=name, description='', aliases=aliases, weight=1000, enabled=True, cacheable=False, policy='confirm', params=params or {}, action=action, template=template)
    d.update(options)
    return validate_definition(d)

def validate_dictionary(db):
    need(isinstance(db, dict) and set(db) == {'protocol','definitions'} and db['protocol'] == PROTOCOL, 'Unsupported dictionary')
    need(isinstance(db['definitions'], list) and len(db['definitions']) <= 5000, 'Invalid dictionary size')
    need(len(canonical(db).encode('utf-8')) <= MAX_JSON, 'Dictionary exceeds 64 KiB; export/split definitions before adding more')
    ids, aliases = set(), {}
    for d in db['definitions']:
        validate_definition(d); need(d['id'] not in ids, 'Duplicate command ID'); ids.add(d['id'])
        if d['enabled']:
            for a in d['aliases']:
                n = normalize(a)
                need(n not in aliases or aliases[n] == d['id'], 'Conflicting normalized alias: ' + a)
                aliases[n] = d['id']
    return db

def read_dictionary(path):
    if not Path(path).exists(): return {'protocol':PROTOCOL, 'definitions':[]}
    return validate_dictionary(loads(Path(path).read_text(encoding='utf-8')))

def atomic_json(path, value):
    path = Path(path); path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_name(path.name + '.' + uuid.uuid4().hex + '.tmp')
    try:
        temp.write_text(canonical(value)+'\n', encoding='utf-8'); temp.replace(path)
    finally: temp.unlink(missing_ok=True)

def upsert(db, d):
    validate_definition(d)
    old = next((x for x in db['definitions'] if x['id'] == d['id']), None)
    if old and digest(old) != digest(d): need(d['revision'] > old['revision'], 'Edits must increase revision')
    result = {'protocol':PROTOCOL,'definitions':[x for x in db['definitions'] if x['id'] != d['id']] + [d]}
    return validate_dictionary(result)

def rank(db, phrase):
    need(isinstance(phrase, str) and 0 < len(phrase) <= 2000 and normalize(phrase), 'Enter a phrase, up to 2000 characters')
    rows = [(max(score(phrase,a,d['weight']) for a in d['aliases']), d) for d in db['definitions'] if d['enabled']]
    return sorted(rows, key=lambda r:(-r[0],r[1]['id']))

def match(db, phrase):
    rows = rank(db,phrase)
    need(rows and rows[0][0] >= 8500, 'No strong match. Teach a phrase or select a command.')
    need(len(rows) < 2 or rows[0][0]-rows[1][0] >= 500, 'Ambiguous match. Select a command explicitly.')
    return rows[0][1], rows[0][0]

def make_packet(d, params=None, compact=False):
    validate_definition(d); need(d['enabled'], 'Command is disabled')
    body = {'protocol':PROTOCOL,'type':'compact' if compact else 'portable','definition_digest':digest(d),'params':validate_params(d,params or {})}
    if compact: body.update(id=d['id'],revision=d['revision'])
    else: body['definition']=d
    return {**body,'digest':digest(body)}

def parse_packet(packet, db):
    need(isinstance(packet,dict), 'Packet must be an object')
    kind = packet.get('type')
    expected = {'protocol','type','definition_digest','params','digest'} | ({'definition'} if kind == 'portable' else {'id','revision'})
    need(set(packet) == expected and packet.get('protocol') == PROTOCOL and kind in {'portable','compact'}, 'Invalid packet fields/version')
    body = {k:v for k,v in packet.items() if k != 'digest'}
    need(digest(body) == packet['digest'], 'Packet checksum mismatch')
    if kind == 'portable': d = validate_definition(packet['definition'])
    else:
        d = next((x for x in db['definitions'] if x['id'] == packet['id']), None)
        need(d is not None and d['revision'] == packet['revision'], 'Unknown command or revision mismatch')
    need(digest(d) == packet['definition_digest'], 'Definition digest mismatch')
    need(d['enabled'], 'Command disabled')
    params = validate_params(d, packet['params'])
    need(params == packet['params'], 'Packet parameters must include defaults in canonical form')
    return d, params

def execution(packet, mode='run', confirmed=False):
    need(mode in {'run','saved'}, 'Invalid execution mode')
    return dict(protocol=PROTOCOL,type='execution_request',request_id=str(uuid.uuid4()),packet=packet,mode=mode,confirmed=confirmed)

def export_qr(packet, base):
    text = canonical(packet)
    need(len(text.encode('utf-8')) <= MAX_PACKET, 'QR payload exceeds 1800 bytes. Use a compact QR or shorten content.')
    import qrcode
    from qrcode.image.svg import SvgPathFillImage
    base = Path(base)
    if base.suffix in {'.json','.png','.svg'}: base = base.with_suffix('')
    base.parent.mkdir(parents=True,exist_ok=True)
    qr = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M,box_size=8,border=4)
    qr.add_data(text.encode('utf-8'), optimize=0); qr.make(fit=True)
    qr.make_image(fill_color='black',back_color='white').save(str(base)+'.png')
    qr.make_image(image_factory=SvgPathFillImage).save(str(base)+'.svg')
    Path(str(base)+'.json').write_text(text+'\n',encoding='utf-8')
    return [str(base)+s for s in ('.json','.png','.svg')]

def decode_qr(path):
    from PIL import Image
    import zxingcpp
    try:
        with Image.open(path) as image:
            need(image.width * image.height <= 25000000, 'Image too large')
            result = zxingcpp.read_barcode(image.convert('RGB'), formats=zxingcpp.BarcodeFormat.QRCode)
    except (OSError, ValueError) as e: raise UcpError('Unreadable QR image: ' + str(e)) from e
    need(result is not None and result.valid, 'Optical QR decoding failed. No JSON fallback was used.')
    return loads(result.bytes.decode('utf-8'))
