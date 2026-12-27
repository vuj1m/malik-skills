export const $ = (s) => document.querySelector(s);
export function el(type, classes, txt) {
  const n = document.createElement(type);
  n.className = classes || '';
  if (txt !== undefined) n.textContent = txt;
  return n;
}
export function svg(key) {
  const n = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  n.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(n.namespaceURI, 'use');
  use.setAttribute('href', '/assets/icons.svg#' + key);
  n.append(use);
  return n;
}
export function button(label, icon, classes, fn) {
  const btn = el('button', classes);
  btn.type = 'button';
  btn.setAttribute('aria-label', label);
  btn.title = label;
  if (icon) btn.append(svg(icon));
  if (!classes.includes('icon-button')) btn.append(label);
  btn.addEventListener('click', fn);
  return btn;
}
export const sizeText = (b) =>
  b < 1024 ? b + ' B' : b < 1048576 ? (b / 1024).toFixed(1) + ' KB' : (b / 1048576).toFixed(1) + ' MB';
let timer;
export function toast(msg) {
  clearTimeout(timer);
  const area = $('.toast');
  area.textContent = msg;
  area.hidden = false;
  timer = setTimeout(() => (area.hidden = true), 2900);
}
export async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const field = el('textarea', 'offscreen');
    field.value = text;
    field.readOnly = true;
    (document.querySelector('dialog[open]') || document.body).append(field);
    field.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {}
    field.remove();
    return ok;
  }
}
export function cover(item) {
  const image = el('div', 'art');
  if (item.id === 'malik-web') {
    const img = el('img');
    img.alt = '';
    img.src = '/assets/images/browser.webp';
    img.width = 450;
    img.height = 378;
    image.append(img);
  } else {
    image.classList.add('alternative', 'tint' + (item.id.charCodeAt(0) % 4));
    const stamp = el('span', 'monogram', Array.from(item.name.trim())[0].toUpperCase());
    image.append(stamp, svg('spark'));
  }
  return image;
}
export async function getData(path, options = {}) {
  const resp = await fetch(path, { cache: 'no-store', credentials: 'same-origin', ...options });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    let msg =
      resp.status === 429
        ? 'محاولات كثيرة. انتظر دقيقة ثم جرّب مجددًا.'
        : data.error || 'تعذر إتمام الطلب. حاول مرة أخرى.';
    throw Object.assign(new Error(msg), { status: resp.status });
  }
  return data;
}
