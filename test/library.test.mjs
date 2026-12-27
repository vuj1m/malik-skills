import test from 'node:test';
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { BlobsServer } from '@netlify/blobs/server';
import { getStore } from '@netlify/blobs';
import { randomUUID } from 'node:crypto';
import { route, starter } from '../server/api.mjs';
import { hash, checkPackage } from '../server/validation.mjs';
test('anonymous browsing, owner session, CSRF, multi-part upload, editing, hiding, restoration and logout', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'malik-test-'));
  const backend = new BlobsServer({ directory, logger: () => {} });
  const { address } = await backend.start();
  t.after(async () => {
    await backend.stop();
    await rm(directory, { recursive: true, force: true });
  });
  const origin = 'https://library.example';
  const store = getStore({
    name: 'test',
    consistency: 'strong',
    siteID: 'test',
    token: 'local-only',
    apiURL: address,
  });
  const key = randomUUID();
  const digest = hash(key);
  const headers = { 'Content-Type': 'application/json', origin, 'x-malik-request': 'library' };
  const jobs = [];
  const send = async (path, status, body, extra = {}, method = body !== undefined ? 'POST' : 'GET') => {
    const req = new Request(origin + path, {
      method,
      headers: { ...headers, ...extra },
      body: Buffer.isBuffer(body) ? body : JSON.stringify(body),
    });
    const res = await route(req, { store, digest, after: (p) => jobs.push(p) });
    if (res.status !== status)
      assert.fail(path + ' ' + res.status + ' expected ' + status + ' ' + (await res.text()).slice(0, 100));
    return res;
  };
  const pub = async () => (await (await send('/api/skills', 200)).json()).items;
  assert.equal((await pub()).length, 1);
  const file = Buffer.from(await (await send('/api/download/malik-web', 200)).arrayBuffer());
  assert.equal(hash(file), starter.digest);
  assert.deepEqual(await (await send('/api/session', 200)).json(), { authenticated: false });
  await send('/api/manage', 401);
  await send('/api/begin', 401, {});
  await send('/api/edit', 401, {});
  await send('/owner-signin', 401, { key: 'not-a-key' });
  await send('/owner-signin', 403, { key }, { origin: 'https://other.example' });
  const login = await send('/owner-signin', 200, { key });
  const cookie = login.headers.get('set-cookie');
  for (const flag of ['HttpOnly', 'Secure', 'SameSite=Strict']) assert(cookie.includes(flag));
  headers.cookie = cookie.split(';')[0];
  await send('/api/edit', 403, {});
  const state = await (await send('/api/manage', 200)).json();
  assert.equal((await (await send('/api/session', 200)).json()).authenticated, true);
  headers['x-malik-csrf'] = state.csrf;
  const data = {
    name: 'Test Upload',
    description: 'اختبار رفع محلي',
    bytes: file.length,
    ext: 'zip',
    digest: hash(file),
  };
  await send('/api/begin', 400, { ...data, bytes: 19 * 1024 ** 2 });
  const { upload, count, step } = await (await send('/api/begin', 200, data)).json();
  assert.equal(count, 4);
  await send('/api/finish/' + upload, 409, {});
  assert.equal((await pub()).length, 1);
  for (let i = 0; i < count; i++)
    await send('/api/chunk/' + upload + '/' + i, 200, file.subarray(i * step, (i + 1) * step), {
      'Content-Type': 'application/octet-stream',
    });
  const { item } = await (await send('/api/finish/' + upload, 201, {})).json();
  assert.equal((await pub())[0].name, 'Test Upload');
  const again = await send('/api/download/' + item.id, 200);
  assert.equal(hash(Buffer.from(await again.arrayBuffer())), data.digest);
  await send('/api/edit', 409, { id: item.id, name: starter.name, description: 'test' });
  await send('/api/edit', 200, { id: item.id, name: 'my file', description: 'تعديل' });
  assert.equal((await pub())[0].description, 'تعديل');
  await send('/api/edit', 200, { id: item.id, action: 'toggle', visible: false });
  assert.equal((await pub()).length, 1);
  await send('/api/download/' + item.id, 404);
  await send('/api/edit', 200, { id: item.id, action: 'toggle', visible: true });
  assert.equal((await pub()).length, 2);
  const markdown = Buffer.from('---\nname: demo\ndescription: Test\n---\nHello');
  const replace = {
    id: item.id,
    name: 'Demo',
    description: 'تجربة',
    bytes: markdown.length,
    digest: hash(markdown),
    ext: 'md',
  };
  const prepare = async () => (await (await send('/api/begin', 200, replace)).json()).upload;
  const canceled = await prepare();
  await send('/api/cancel/' + canceled, 200, {});
  await send('/api/finish/' + canceled, 410, {});
  const replacement = await prepare();
  await send('/api/chunk/' + replacement + '/0', 200, markdown, {
    'Content-Type': 'application/octet-stream',
  });
  await send('/api/finish/' + replacement, 201, {});
  assert.equal((await pub()).length, 2);
  const updated = await send('/api/download/' + item.id, 200);
  assert.equal(await updated.text(), markdown.toString());
  await send('/api/logout', 200, {});
  await send('/api/manage', 401);
  await send('/api/edit', 401, {});
  await Promise.all(jobs);
});
test('check the Markdown and zip format', async () => {
  await checkPackage(Buffer.from('---\nname: example\ndescription: Test\n---\nTest'), 'md');
  await assert.rejects(checkPackage(Buffer.from('plain text'), 'md'));
  await assert.rejects(checkPackage(Buffer.from('plain text'), 'zip'));
  await checkPackage(await readFile('bundled/malik_web.zip'), 'zip');
});
