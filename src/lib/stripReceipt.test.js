import test from 'node:test'; import assert from 'node:assert';
import { stripForRoute } from './stripReceipt.js';
test('strips html and receipt arithmetic',()=>{const r=stripForRoute('<script>x()</script><h1>Price $10</h1><p>Price $10</p>');assert.ok(!r.clean.includes('x()'));assert.equal(r.receipt.incoming,r.receipt.sent+r.receipt.saved);});
test('plain prompt unchanged',()=>{const r=stripForRoute('What is 2+2?');assert.equal(r.clean,'What is 2+2?');assert.equal(r.receipt.saved,0);});
test('a plain question with less-than and greater-than signs is sent word for word',()=>{for(const q of ['if a < b and c > d then x','if a<b and c>d then x']){const r=stripForRoute(q);assert.equal(r.clean,q);assert.equal(r.receipt.saved,0);}});
test('a plain list keeps its repeated lines and blank lines',()=>{const q='Order:\n\n2 bags\n2 bags\n1 bucket';assert.equal(stripForRoute(q).clean,q);});
test('a pasted page keeps text that uses less-than and greater-than signs',()=>{const r=stripForRoute('<nav>x</nav><p>Safe when 5 < 6 and 9 > 7 today</p>');assert.ok(r.clean.includes('Safe when 5 < 6 and 9 > 7 today'));});
