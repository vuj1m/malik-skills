import { $, el, svg, button, sizeText, toast, copy, cover, getData } from './common.js';
const items = $('#items'),
  search = $('#query'),
  sort = $('#sort'),
  menu = $('#menu'),
  burger = $('.menu-toggle');
const clean = (s) =>
  s
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670ـ\s._-]/gu, '')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي');
let library = [],
  loaded = false;
const prompt =
  '@malik-web صمّم لي موقعًا عربيًا لمقهى في صنعاء. استخدم ألوان البن والحليب، واعرض المشروبات بأسعارها وصورها. أضف حركات ناعمة وتأكد أن الموقع يعمل على الجوال والكمبيوتر.';
const shareBox = $('#shareDialog');
async function share(item) {
  const url = new URL('/', location.origin);
  if (item) url.hash = 'skill-' + item.id;
  const title = item ? item.name + ' | مهارات مالك' : 'مكتبة مهارات مالك';
  if (navigator.share) {
    try {
      await navigator.share({ title, url: url.toString() });
      return;
    } catch (e) {
      if (e.name === 'AbortError') return;
    }
  }
  $('#shareTitle').textContent = item ? 'مشاركة المهارة' : 'مشاركة المكتبة';
  $('#manualCopy').textContent = '';
  $('#linkField').value = url.toString();
  shareBox.showModal();
}
$('#share').onclick = () => share();
$('#copyLink').onclick = async () => {
  if (await copy($('#linkField').value)) {
    shareBox.close();
    toast('نُسخ الرابط');
  } else {
    $('#linkField').select();
    $('#manualCopy').textContent = 'حدّدنا الرابط لك. انسخه يدويًا.';
  }
};
shareBox.querySelector('.icon-button').onclick = () => shareBox.close();
function card(item) {
  const article = el('article', 'skill');
  article.id = 'skill-' + item.id;
  const main = el('div', 'skill-main'),
    copyBlock = el('div', 'skill-copy'),
    heading = el('div', 'skill-heading');
  const name = el('h3', '', item.name);
  name.dir = 'auto';
  const kind = el('span', 'tag', item.id === 'malik-web' ? 'تصميم الويب' : item.ext.toUpperCase());
  heading.append(name, kind);
  const description = el('p', '', item.description);
  description.dir = 'auto';
  copyBlock.append(heading, description);
  if (item.id === 'malik-web') {
    const extra = el('details', 'example');
    const summary = el('summary');
    summary.append(svg('spark'), 'مثال للاستخدام', svg('chev'));
    const text = el('p');
    text.append(el('bdi', '', '@malik-web'), prompt.slice(10));
    const exampleBody = el('div', 'example-body');
    const copyButton = button('نسخ المثال', 'copy', 'example-copy', async () => {
      if (await copy(prompt)) toast('تم نسخ المثال');
      else {
        window.getSelection().selectAllChildren(text);
        toast('انسخ النص المحدد');
      }
    });
    exampleBody.append(text, copyButton);
    extra.append(summary, exampleBody);
    copyBlock.append(extra);
  }
  const buttons = el('div', 'download-block'),
    tools = el('div', 'tools');
  const a = el('a', 'button primary');
  a.href = '/api/download/' + item.id;
  a.setAttribute('download', '');
  a.setAttribute('aria-label', 'تحميل مهارة ' + item.name);
  a.append(svg('download'), 'تحميل المهارة');
  const link = button('مشاركة رابط ' + item.name, 'link', 'icon-button detail-share', () => share(item));
  const info = el('div', 'info');
  info.dir = 'ltr';
  info.append(svg('file'), item.ext.toUpperCase(), el('span', 'dot'), sizeText(item.bytes));
  tools.append(a, link);
  buttons.append(tools, info);
  main.append(cover(item), copyBlock, buttons);
  article.append(main);
  return article;
}
function empty(label, buttonLabel, action) {
  const area = el('div', 'empty');
  area.append(svg('search'), el('p', '', label), button(buttonLabel, null, 'button', action));
  return area;
}
function display() {
  const q = clean(search.value);
  $('#clear').hidden = !search.value;
  $('.searchbox kbd').hidden = Boolean(search.value);
  if (!loaded) return;
  const filtered = library.filter((it) =>
    clean(
      [
        it.name,
        it.description,
        it.id === 'malik-web' ? 'مالك ويب مالك ويب برمجة تصميم مواقع web code 3d' : '',
        it.ext,
      ].join(' ')
    ).includes(q)
  );
  if (sort.value === 'old') filtered.reverse();
  if (sort.value === 'small') filtered.sort((a, b) => a.bytes - b.bytes);
  $('#sectionTitle span').textContent = q ? 'نتائج البحث' : 'المهارات المتاحة';
  if (!library.length) {
    items.replaceChildren(empty('لا توجد مهارات منشورة حاليًا.', 'تحديث', loadLibrary));
    return;
  }
  if (!filtered.length) {
    items.replaceChildren(empty('ما لقينا مهارة بهذا الاسم. جرّب كلمة أخرى.', 'عرض كل المهارات', reset));
    return;
  }
  items.replaceChildren(...filtered.map(card));
}
function locate() {
  if (location.hash.startsWith('#skill-')) {
    const t = document.getElementById(location.hash.slice(1));
    if (t) t.scrollIntoView({ block: 'center' });
    else if (loaded) toast('المهارة غير متاحة في المكتبة حاليًا.');
  }
}
async function loadLibrary() {
  items.setAttribute('aria-busy', 'true');
  try {
    const result = await getData('/api/skills');
    if (!Array.isArray(result.items)) throw Error();
    library = result.items;
    loaded = true;
    display();
    locate();
  } catch {
    loaded = false;
    items.replaceChildren(
      empty('ما قدرنا نفتح المكتبة. تأكد من اتصالك بالإنترنت.', 'إعادة المحاولة', loadLibrary)
    );
  } finally {
    items.setAttribute('aria-busy', 'false');
  }
}
function reset() {
  search.value = '';
  display();
  search.focus();
}
search.addEventListener('input', display);
sort.onchange = display;
$('#clear').onclick = reset;
function showMenu(show) {
  menu.classList.toggle('open', show);
  burger.setAttribute('aria-expanded', String(show));
  burger.replaceChildren(svg(show ? 'close' : 'menu'));
}
burger.onclick = () => showMenu(!menu.classList.contains('open'));
document.addEventListener('click', (e) => {
  if (!e.composedPath().includes(burger) && menu.classList.contains('open')) showMenu(false);
});
document.addEventListener('keydown', (e) => {
  if (shareBox.open || e.altKey || e.metaKey || e.ctrlKey) return;
  if (e.key === '/' && document.activeElement !== search) {
    e.preventDefault();
    search.focus();
  }
  if (e.key === 'Escape') {
    if (menu.classList.contains('open')) {
      showMenu(false);
      burger.focus();
    } else if (document.activeElement === search) reset();
  }
});
const nav = Array.from(menu.querySelectorAll('a'));
const active = () => {
  const atEnd = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 8;
  let active = atEnd ? 2 : $('#guide').getBoundingClientRect().top < innerHeight * 0.45 ? 1 : 0;
  nav.forEach((a, i) => {
    if (i === active) a.setAttribute('aria-current', 'location');
    else a.removeAttribute('aria-current');
  });
};
window.addEventListener('scroll', active, { passive: true });
window.addEventListener('hashchange', locate);
window.addEventListener('pageshow', (e) => {
  if (e.persisted) loadLibrary();
});
loadLibrary();
