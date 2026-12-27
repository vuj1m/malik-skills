import yauzl from 'yauzl';
import { createHash } from 'node:crypto';
import { text as readText } from 'node:stream/consumers';

export const MAX_FILE = 18 * 1024 * 1024;
export const STEP = 2 * 1024 * 1024;
export const hash = (data) => createHash('sha256').update(data).digest('hex');

export class Notice extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
export function ensure(condition, message, status = 400) {
  if (!condition) throw new Notice(status, message);
}
export function details(raw) {
  const clean = (x) =>
    typeof x === 'string'
      ? x
          .trim()
          .normalize('NFC')
          .replace(/[\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '')
      : '';
  const name = clean(raw?.name).replace(/\s+/g, ' ');
  const description = clean(raw?.description);
  ensure(name.length >= 1 && name.length <= 70, 'اكتب اسم المهارة في 70 حرفًا أو أقل.');
  ensure(description.length >= 1 && description.length <= 600, 'اكتب وصفًا للمهارة في 600 حرف أو أقل.');
  return { name, description };
}

export function fileInfo(raw) {
  const bytes = raw?.bytes;
  const ext = raw?.ext;
  ensure(ext === 'zip' || ext === 'md', 'اختر ملف ZIP أو ملف SKILL.md.');
  ensure(
    Number.isSafeInteger(bytes) && bytes > 0 && bytes <= MAX_FILE,
    'حجم الملف يتجاوز 18 ميجابايت أو أن الملف فارغ.'
  );
  ensure(ext !== 'md' || bytes <= 1024 * 1024, 'الحد الأقصى لملف Markdown هو ميجابايت واحد.');
  ensure(
    typeof raw.digest === 'string' && /^[a-f0-9]{64}$/.test(raw.digest),
    'تعذّر قراءة بصمة الملف. أعد اختياره.'
  );
  return { bytes, ext, digest: raw.digest, count: Math.ceil(bytes / STEP) };
}

function assertSkill(source) {
  const front = source.trimStart().match(/^---\s*\r?\n([\s\S]{1,65536}?)\r?\n---[ \t]*(?:\r?\n|$)/);
  ensure(
    !source.includes('\0') &&
      front &&
      /^name:[ \t]*\S+/m.test(front[1]) &&
      /^description:[ \t]*\S+/m.test(front[1]),
    'يجب أن يبدأ SKILL.md بترويسة فيها name وdescription بين سطرين من ثلاث شرطات.'
  );
}

// Read the archive directory and the skill manifest only. Nothing is extracted or executed.
export async function checkPackage(buffer, ext) {
  if (ext === 'md') {
    try {
      return assertSkill(new TextDecoder('utf-8', { fatal: true }).decode(buffer));
    } catch (err) {
      if (err instanceof Notice) throw err;
      throw new Notice(400, 'احفظ ملف SKILL.md بترميز UTF-8.');
    }
  }
  let zip;
  try {
    zip = await new Promise((resolve, reject) =>
      yauzl.fromBuffer(
        buffer,
        { lazyEntries: true, strictFileNames: true, validateEntrySizes: true },
        (err, file) => (err ? reject(err) : resolve(file))
      )
    );
    ensure(
      zip.entryCount > 0 && zip.entryCount <= 1600,
      'الملف المضغوط فارغ أو يحتوي على أكثر من 1600 ملف.'
    );
    let total = 0,
      manifest = null;
    const names = new Set();
    await new Promise((resolve, reject) => {
      zip.on('error', reject);
      zip.on('end', resolve);
      zip.on('entry', (entry) => {
        try {
          const n = entry.fileName;
          total += entry.uncompressedSize;
          ensure(total <= 128 * 1024 * 1024, 'الحجم بعد فك الضغط يتجاوز 128 ميجابايت.');
          ensure(
            !entry.isEncrypted() &&
              ((entry.externalFileAttributes >>> 16) & 0xf000) !== 0xa000 &&
              !n.includes('\0') &&
              !n.split('/').includes('..') &&
              !names.has(n),
            'ملف مضغوط غير مدعوم. راجع الأسماء والتشفير والروابط الرمزية.'
          );
          names.add(n);
          if (/^(?:[^/]+\/)?SKILL\.md$/.test(n) && !n.startsWith('__MACOSX/')) {
            ensure(
              !manifest && entry.uncompressedSize <= 1024 * 1024,
              'اختر حزمة لمهارة واحدة بملف تعريف صغير.'
            );
            manifest = entry;
          }
          zip.readEntry();
        } catch (err) {
          reject(err);
        }
      });
      zip.readEntry();
    });
    ensure(manifest, 'ضع ملف SKILL.md في جذر حزمة ZIP أو داخل مجلد المهارة مباشرة.');
    const stream = await new Promise((resolve, reject) =>
      zip.openReadStream(manifest, (err, s) => (err ? reject(err) : resolve(s)))
    );
    assertSkill(await readText(stream));
  } catch (e) {
    if (e instanceof Notice) throw e;
    throw new Notice(400, 'تعذّر قراءة الحزمة. استخدم ملف ZIP سليمًا وغير مشفّر.');
  } finally {
    zip?.close();
  }
}
