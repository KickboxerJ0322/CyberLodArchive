import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createApp } from '../src/server.js';

test('CodeAudit proof serves only its exact public path before expiry', async t => {
  const server = createApp({repository: {}, sourcesLoader: async () => []}).listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = 'http://127.0.0.1:' + server.address().port;
  const proof = await readFile(new URL('../config/codeaudit-verification.txt', import.meta.url), 'utf8');
  const r = await fetch(base + '/.well-known/codeaudit-verification.txt');
  if (Date.now() < Date.parse('2026-11-29T23:00:00Z')) {
    assert.equal(r.status, 200);
    assert.match(r.headers.get('content-type'), /text\/plain/);
    assert.equal(r.headers.get('cache-control'), 'no-store');
    assert.ok((await r.text()) === proof);
  } else {
    assert.equal(r.status, 404);
  }
  assert.equal((await fetch(base + '/config/codeaudit-verification.txt')).status, 404);
  assert.equal((await fetch(base + '/.well-known/codeaudit-verification.txt', {method:'POST'})).status, 404);
});
