import { randomUUID, randomBytes, timingSafeEqual } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { Readable } from 'node:stream';
import { STEP, Notice, ensure, hash, details, fileInfo, checkPackage } from './validation.mjs';

export const starter = {
  id: 'malik-web',
  name: 'Malik Web',
  description:
    'صمّم مواقع عربية وإنجليزية مع ChatGPT. أرسل رابطًا يعجبك واشرح فكرتك، لتبني واجهة بهويتك مع حركات سلسة وتأثيرات ثلاثية الأبعاد تتكيّف مع الجوال والكمبيوتر.',
  bytes: 6707085,
  ext: 'zip',
  file: 'bundled',
  visible: true,
  digest: 'b40fbcd2db301ebdfb17f8921b72a4df5ab39806970a1cb65a793dcb950714c4',
};
const sessionName = '__Host-malik';
const lifetime = 12 * 3600;
const storeKey = 'catalog-v1';
const privateHeaders = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};
const json = (data, status = 200, headers = {}) =>
  Response.json(data, { status, headers: { ...privateHeaders, ...headers } });
const uid = () => randomBytes(32).toString('base64url');
const validID = (s) => typeof s === 'string' && /^[a-f0-9-]{36}$/.test(s);
function cookie(value, seconds) {
  return `${sessionName}=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${seconds}`;
}
function equal(a, b) {
  return (
    typeof a === 'string' &&
    typeof b === 'string' &&
    a.length === b.length &&
    Buffer.byteLength(a) === Buffer.byteLength(b) &&
    timingSafeEqual(Buffer.from(a), Buffer.from(b))
  );
}
function csrfFor(id) {
  return hash('form-v1:' + id);
}
function authorizeOrigin(req) {
  const here = new URL(req.url);
  ensure(
    req.headers.get('origin') === here.origin &&
      req.headers.get('x-malik-request') === 'library' &&
      ['same-origin', null].includes(req.headers.get('sec-fetch-site')),
    'افتح لوحة الإدارة من رابط الموقع مباشرة.',
    403
  );
}
async function body(req) {
  ensure(
    req.headers.get('content-type')?.split(';')[0] === 'application/json',
    'صيغة الطلب غير صحيحة.',
    415
  );
  const raw = await req.text();
  ensure(raw.length <= 5000, 'البيانات النصية طويلة جدًا.', 413);
  let value;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new Notice(400, 'بيانات غير صالحة.');
  }
  ensure(value && typeof value === 'object' && !Array.isArray(value), 'بيانات غير صالحة.');
  return value;
}
async function login(req, store, digest) {
  authorizeOrigin(req);
  const { key } = await body(req);
  ensure(/^[a-f0-9]{64}$/.test(digest || ''), 'مفتاح المالك غير مهيأ على الاستضافة.', 503);
  ensure(
    typeof key === 'string' && key.length <= 150 && equal(hash(key.trim()), digest),
    'مفتاح الدخول غير صحيح.',
    401
  );
  const token = uid(),
    sessionKey = 'sessions/' + hash(token);
  await store.setJSON(sessionKey, { until: Date.now() + lifetime * 1000, owner: digest });
  return json({ csrf: csrfFor(token) }, 200, { 'Set-Cookie': cookie(token, lifetime) });
}
async function verify(req, store, digest) {
  const token = (req.headers.get('cookie') || '')
    .split(';')
    .map((v) => v.trim())
    .find((v) => v.startsWith(sessionName + '='))
    ?.slice(sessionName.length + 1);
  ensure(token && /^[A-Za-z0-9_-]{43}$/.test(token), 'أدخل مفتاح المالك.', 401);
  const key = 'sessions/' + hash(token);
  const info = await store.get(key, { type: 'json' });
  ensure(
    info && info.until > Date.now() && equal(digest, info.owner),
    'انتهت الجلسة. سجّل الدخول من جديد.',
    401
  );
  if (req.method !== 'GET') {
    authorizeOrigin(req);
    ensure(equal(req.headers.get('x-malik-csrf'), csrfFor(token)), 'حدّث الصفحة وحاول مرة أخرى.', 403);
  }
  return { key, csrf: csrfFor(token) };
}
async function catalog(store) {
  const result = await store.getWithMetadata(storeKey, { type: 'json' });
  if (!result) return { items: [{ ...starter }], etag: null };
  ensure(Array.isArray(result.data?.items) && result.etag, 'تعذّر قراءة المكتبة.', 503);
  return { items: result.data.items, etag: result.etag };
}
async function save(store, snapshot, items) {
  const rule = snapshot.etag ? { onlyIfMatch: snapshot.etag } : { onlyIfNew: true };
  const result = await store.setJSON(storeKey, { items }, rule);
  ensure(result.modified, 'تغيّرت المكتبة في نافذة أخرى. حدّث الصفحة ثم حاول مرة أخرى.', 409);
}
const clean = ({ id, name, description, bytes, ext, visible }) => ({
  id,
  name,
  description,
  bytes,
  ext,
  visible,
});
async function download(store, id) {
  const { items } = await catalog(store);
  const item = items.find((v) => v.id === id && v.visible);
  ensure(item, 'هذه المهارة غير متاحة الآن.', 404);
  const stream =
    item.file === 'bundled'
      ? Readable.toWeb(createReadStream('bundled/malik_web.zip'))
      : await store.get('files/' + item.file, { type: 'stream' });
  ensure(stream, 'تعذّر العثور على الملف.', 404);
  const safeName = item.name
    .replace(/[^a-z0-9_-]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 58);
  const name =
    item.ext === 'md'
      ? 'SKILL.md'
      : item.id === 'malik-web'
        ? 'malik_web.zip'
        : (safeName || 'skill') + '.zip';
  return new Response(stream, {
    headers: {
      ...privateHeaders,
      'Content-Type': item.ext === 'zip' ? 'application/zip' : 'application/octet-stream',
      'Content-Disposition': 'attachment; filename="' + name + '"',
      'Content-Length': String(item.bytes),
      'Content-Security-Policy': "default-src 'none'; sandbox",
    },
  });
}
async function edit(store, data) {
  const snapshot = await catalog(store);
  const found = snapshot.items.find((t) => t.id === data.id);
  ensure(found, 'المهارة غير موجودة.', 404);
  if (data.action === 'toggle') {
    ensure(typeof data.visible === 'boolean', 'حالة النشر غير صحيحة.');
    found.visible = data.visible;
  } else {
    const meta = details(data);
    ensure(
      !snapshot.items.some(
        (row) => row.id !== found.id && row.name.toLowerCase() === meta.name.toLowerCase()
      ),
      'الاسم مستخدم بالفعل.',
      409
    );
    Object.assign(found, meta);
  }
  await save(store, snapshot, snapshot.items);
  return json({ item: clean(found) });
}
async function start(store, data, session) {
  const info = fileInfo(data);
  const meta = details(data);
  const upload = randomUUID();
  const id = data.id || randomUUID();
  const { items } = await catalog(store);
  if (data.id)
    ensure(
      items.some((row) => row.id === id),
      'لم تعد المهارة موجودة.',
      404
    );
  ensure(
    !items.some((row) => row.id !== id && row.name.toLowerCase() === meta.name.toLowerCase()),
    'الاسم مستخدم. عدّل المهارة الموجودة أو اختر اسمًا آخر.',
    409
  );
  const prefix = 'stage/' + upload + '/';
  await store.setJSON(prefix + 'info', {
    ...meta,
    ...info,
    id,
    session: session.key,
    until: Date.now() + 3600000,
  });
  return json({ upload, count: info.count, step: STEP });
}
async function eraseParts(store, prefix, info) {
  await Promise.allSettled(
    ['info', ...Array.from({ length: info.count }, (_, i) => String(i))].map((i) =>
      store.delete(prefix + i)
    )
  );
}
async function upload(req, store, op, upload, index, session, after) {
  ensure(validID(upload), 'رقم الرفع غير صحيح.');
  const prefix = 'stage/' + upload + '/';
  const info = await store.get(prefix + 'info', { type: 'json' });
  ensure(
    info && info.session === session.key && info.until > Date.now(),
    'انتهت مهلة الرفع. اختر الملف مرة أخرى.',
    410
  );
  if (op === 'cancel') {
    await eraseParts(store, prefix, info);
    return json({ ok: true });
  }
  if (op === 'chunk') {
    const i = Number(index);
    ensure(Number.isInteger(i) && i >= 0 && i < info.count, 'جزء غير معروف.');
    const part = await req.arrayBuffer();
    ensure(part.byteLength === Math.min(STEP, info.bytes - i * STEP), 'لم يصل جزء من الملف كاملًا.');
    await store.set(prefix + i, part);
    return json({ ok: true });
  }
  const parts = await Promise.all(
    Array.from({ length: info.count }, (_, i) => store.get(prefix + i, { type: 'arrayBuffer' }))
  );
  ensure(parts.every(Boolean), 'بعض أجزاء الملف لم تصل. أعد المحاولة.', 409);
  const blob = Buffer.concat(parts.map((p) => Buffer.from(p)));
  ensure(
    blob.length === info.bytes && equal(hash(blob), info.digest),
    'لم يصل الملف كاملًا. أعد الرفع.',
    422
  );
  await checkPackage(blob, info.ext);
  const snapshot = await catalog(store);
  const previous = snapshot.items.find((t) => t.id === info.id);
  ensure(
    !snapshot.items.some((t) => t.id !== info.id && t.name.toLowerCase() === info.name.toLowerCase()),
    'هذا الاسم مستخدم بالفعل.',
    409
  );
  const item = {
    ...details(info),
    id: info.id,
    bytes: info.bytes,
    ext: info.ext,
    file: upload,
    digest: info.digest,
    visible: previous?.visible ?? true,
  };
  const rows = previous
    ? snapshot.items.map((t) => (t === previous ? item : t))
    : [item, ...snapshot.items];
  await store.set('files/' + upload, new Uint8Array(blob).buffer);
  await save(store, snapshot, rows);
  if (previous?.file && validID(previous.file) && previous.file !== upload) {
    after(store.delete('files/' + previous.file).catch(() => {}));
  }
  after(eraseParts(store, prefix, info));
  return json({ item: clean(item) }, 201);
}

// Runs only after a successful owner sign-in. No background cron or public cleanup endpoint.
async function housekeeping(store) {
  for (const prefix of ['stage/', 'sessions/']) {
    const { blobs } = await store.list({ prefix });
    for (const { key } of blobs
      .filter((o) => prefix === 'sessions/' || o.key.endsWith('/info'))
      .slice(0, 60)) {
      const meta = await store.get(key, { type: 'json' });
      if (!meta || meta.until > Date.now()) continue;
      if (prefix === 'stage/') await eraseParts(store, key.slice(0, -4), meta);
      else await store.delete(key);
    }
  }
}
export async function route(req, { store, digest, after = (p) => p.catch(() => {}) }) {
  try {
    const path = new URL(req.url).pathname.replace(/\/+$/, '');
    const method = req.method;
    if (method === 'GET' && path === '/api/skills') {
      const { items } = await catalog(store);
      return json({ items: items.filter((t) => t.visible).map(clean) });
    }
    if (method === 'GET' && path.startsWith('/api/download/')) return await download(store, path.slice(14));
    if (method === 'POST' && path === '/owner-signin') {
      const res = await login(req, store, digest);
      after(housekeeping(store).catch(() => {}));
      return res;
    }
    const checking = method === 'GET' && path === '/api/session';
    let session;
    try {
      session = await verify(req, store, digest);
    } catch (e) {
      if (checking && e instanceof Notice && e.status === 401) return json({ authenticated: false });
      throw e;
    }
    if (checking || (method === 'GET' && path === '/api/manage')) {
      return json({
        authenticated: true,
        items: (await catalog(store)).items.map(clean),
        csrf: session.csrf,
      });
    }
    if (method === 'POST' && path === '/api/logout') {
      await store.delete(session.key);
      return json({ ok: true }, 200, { 'Set-Cookie': cookie('', 0) });
    }
    if (method === 'POST' && path === '/api/edit') return await edit(store, await body(req));
    if (method === 'POST' && path === '/api/begin') return await start(store, await body(req), session);
    const match = path.match(/^\/api\/(chunk|finish|cancel)\/([a-f0-9-]+)(?:\/(\d+))?$/);
    if (match && method === 'POST')
      return await upload(req, store, match[1], match[2], match[3], session, after);
    return json({ error: 'عنوان غير موجود.' }, 404);
  } catch (err) {
    if (err instanceof Notice) return json({ error: err.message }, err.status);
    console.error('library service', err.name, err.status || 'internal');
    return json({ error: 'تعذّر الاتصال بالتخزين. حاول بعد لحظات.' }, 503);
  }
}
