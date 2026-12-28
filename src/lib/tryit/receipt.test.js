import test from 'node:test';
import assert from 'node:assert/strict';
import { countsFromStripApi, countsFromText, buildTryReceipt, formatUsd, receiptText, estimateTokens } from './receipt.js';

const route = { model: 'smart_model', length: 240, threshold: 100 };

test('service counts: percent and modeled dollars match hand arithmetic', () => {
  // Numbers the Strip service returned for a small test page on 2026-12-27.
  const counts = countsFromStripApi({ rawTokens: 90, strippedTokens: 28, encoding: 'o200k_base', rateCard: { label: 'Claude Sonnet 5.5', inputPerM: 2, asOf: '2026-12-20' } });
  const r = buildTryReceipt({ counts, route });
  assert.equal(r.fewer, 62);
  assert.equal(r.fewerPct, 68.9); // 62 / 90 = 0.6888…
  assert.equal(r.modeledRawUsd, 0.00018); // 90 / 1,000,000 x $2
  assert.equal(r.modeledStrippedUsd, 0.000056);
  assert.equal(r.modeledSavedUsd, 0.000124);
  assert.equal(r.provenSavedUsd, 0);
  assert.equal(r.basis, 'counted');
});

test('raw + saved always add back up', () => {
  for (const [raw, stripped] of [[1000, 29], [12345, 678], [7, 7], [0, 0]]) {
    const r = buildTryReceipt({ counts: { raw, stripped, basis: 'counted', ratePerM: 3 }, route });
    assert.equal(r.stripped + r.fewer, r.raw);
    assert.ok(r.fewerPct >= 0 && r.fewerPct <= 100);
  }
});

test('1,000 → 29 tokens reads 97.1% fewer, not rounded up', () => {
  const r = buildTryReceipt({ counts: { raw: 1000, stripped: 29, basis: 'counted', ratePerM: null }, route });
  assert.equal(r.fewerPct, 97.1);
});

test('no rate card means no dollar figures at all', () => {
  const r = buildTryReceipt({ counts: countsFromText('a'.repeat(400), 'a'.repeat(40)), route });
  assert.equal(r.basis, 'estimated');
  assert.equal(r.raw, 100);
  assert.equal(r.stripped, 10);
  assert.equal(r.modeledSavedUsd, null);
  assert.ok(!receiptText(r, 'en').includes('Modeled cost'));
});

test('stripped can never exceed raw', () => {
  const r = buildTryReceipt({ counts: { raw: 10, stripped: 25, basis: 'estimated', ratePerM: null }, route });
  assert.equal(r.stripped, 10);
  assert.equal(r.fewerPct, 0);
});

test('bad service reply is refused', () => {
  assert.equal(countsFromStripApi(null), null);
  assert.equal(countsFromStripApi({ rawTokens: 'x' }), null);
});

test('small dollar amounts keep their digits', () => {
  assert.equal(formatUsd(0.00018), '$0.00018');
  assert.equal(formatUsd(0.000056), '$0.000056');
  assert.equal(formatUsd(0.0248), '$0.0248');
  assert.equal(formatUsd(1.5), '$1.50');
  assert.equal(formatUsd(0), '$0');
});

test('shared text says modeled and proven $0, in both languages', () => {
  const counts = countsFromStripApi({ rawTokens: 90, strippedTokens: 28, rateCard: { inputPerM: 2 } });
  const r = buildTryReceipt({ counts, route, sample: true });
  const en = receiptText(r, 'en', 'https://example.com/Try');
  assert.match(en, /90 → 28 tokens \(68\.9% fewer, counted\)/);
  assert.match(en, /Proven savings: \$0/);
  assert.match(en, /Modeled cost/);
  assert.match(en, /sample page/);
  const es = receiptText(r, 'es');
  assert.match(es, /Ahorro comprobado: \$0/);
  assert.match(es, /68\.9% menos/);
});

test('estimate is characters divided by four, rounded up', () => {
  assert.equal(estimateTokens('abcde'), 2);
  assert.equal(estimateTokens(''), 0);
});
