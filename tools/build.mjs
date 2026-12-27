import { readFile, access } from 'node:fs/promises';
import { starter } from '../server/api.mjs';
import { hash, checkPackage } from '../server/validation.mjs';
const payload = await readFile('bundled/malik_web.zip');
if (payload.length !== starter.bytes || hash(payload) !== starter.digest)
  throw Error('Original package changed. Update the seed before deploying.');
await checkPackage(payload, 'zip');
for (const file of [
  'index.html',
  'style.css',
  'assets/mark.svg',
  'assets/icons.svg',
  'assets/images/folder.webp',
  'assets/images/browser.webp',
  'library.js',
  'common.js',
  'admin/index.html',
  'admin/admin.js',
  'admin/admin.css',
])
  await access('public/' + file);
console.log('Malik Skills: static pages, admin and original skill verified.');
