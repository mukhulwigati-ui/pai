import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('AdSense verification uses only the approved Mukhul publisher, without active ads', () => {
  const ads = readFileSync(new URL('../public/ads.txt', import.meta.url), 'utf8');
  assert.equal(ads, 'google.com, pub-3697384512477626, DIRECT, f08c47fec0942fa0\n');
  const rootLayout = readFileSync(new URL('../app/layout.tsx', import.meta.url), 'utf8');
  assert.match(rootLayout, /const ADSENSE_CLIENT = "ca-pub-3697384512477626";/);
  assert.match(rootLayout, /"google-adsense-account": ADSENSE_CLIENT/);
  assert.doesNotMatch(rootLayout, /adsbygoogle|googlesyndication|5105838591382292/);
});
