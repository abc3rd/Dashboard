import test from 'node:test';
import assert from 'node:assert/strict';
import { stripSpoken, stripPasted, strip, estimateTokens } from './strip.js';
import { chooseRoute, buildPrompt, buildReceipt } from './route.js';

test('spoken: wake phrase, fillers and stutters are removed', () => {
  assert.equal(stripSpoken('Hey Glytch, um, what what is the the weather uh today?'), 'what is the weather today?');
  assert.equal(stripSpoken('oye glytch este cuánto cuesta eh el heno'), 'cuánto cuesta el heno');
  assert.equal(stripSpoken('  remind   me to call the vet  '), 'remind me to call the vet');
});

test('spoken: real words that only look like fillers are kept', () => {
  assert.equal(stripSpoken('is the umbrella in the ahead lane'), 'is the umbrella in the ahead lane');
  assert.equal(stripSpoken('I had had enough'), 'I had enough');
});

test('pasted: scripts, tags and repeated lines are dropped', () => {
  const html = '<html><head><style>a{}</style><script>track()</script></head><body><nav>Home | Shop</nav><h1>Hay prices</h1><p>Coastal hay is $12 &amp; up.</p><p>Coastal hay is $12 &amp; up.</p><footer>© Store</footer></body></html>';
  assert.equal(stripPasted(html), 'Hay prices\nCoastal hay is $12 & up.');
});

test('pasted: plain text keeps its lines, loses blank and duplicate ones', () => {
  assert.equal(stripPasted('Line one\n\n\nLine   two\nline one\n'), 'Line one\nLine two');
});

test('strip: reports the saving', () => {
  const page = '<div><script>' + 'x'.repeat(400) + '</script><p>Open 8 to 5.</p></div>';
  const r = strip({ spoken: 'um when are they open', pasted: page });
  assert.equal(r.text, 'when are they open\n\nOpen 8 to 5.');
  assert.ok(r.before > r.after);
  assert.equal(r.saved, r.before - r.after);
  assert.ok(r.savedPct > 80);
  assert.equal(estimateTokens(''), 0);
});

test('route: under 100 characters is fast, 100 or more is smart', () => {
  assert.equal(chooseRoute('what time is it').model, 'fast_model');
  assert.equal(chooseRoute('a'.repeat(99)).model, 'fast_model');
  assert.equal(chooseRoute('a'.repeat(100)).model, 'smart_model');
});

test('prompt and receipt', () => {
  assert.match(buildPrompt({ question: 'hola', lang: 'es' }), /español/);
  assert.match(buildPrompt({ question: '', material: 'abc' }), /Summarize this\./);
  const stripped = strip({ spoken: 'um hello there' });
  const route = chooseRoute(stripped.text);
  const rec = buildReceipt({ heard: 'um hello there', stripped, route, answer: 'Hi.', model: 'm1', provider: 'p', startedAt: 1000, finishedAt: 2400 });
  assert.equal(rec.took_ms, 1400);
  assert.equal(rec.route, 'fast_model');
  assert.equal(rec.answered_by, 'p m1');
  assert.equal(rec.ok, true);
  const bad = buildReceipt({ heard: 'x', stripped, route, startedAt: 1, finishedAt: 2, error: 'no answer' });
  assert.equal(bad.ok, false);
});
