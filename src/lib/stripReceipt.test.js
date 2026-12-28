import test from 'node:test'; import assert from 'node:assert';
import { stripForRoute } from './stripReceipt.js';
test('strips html and receipt arithmetic',()=>{const r=stripForRoute('<script>x()</script><h1>Price $10</h1><p>Price $10</p>');assert.ok(!r.clean.includes('x()'));assert.equal(r.receipt.incoming,r.receipt.sent+r.receipt.saved);});
test('plain prompt unchanged',()=>{const r=stripForRoute('What is 2+2?');assert.equal(r.clean,'What is 2+2?');assert.equal(r.receipt.saved,0);});
