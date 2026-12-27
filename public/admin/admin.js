import { $, el, button, toast, cover, sizeText, getData } from '/common.js';

const login = $('#login'),
  form = $('#editor'),
  file = $('#file'),
  name = $('#name'),
  desc = $('#description'),
  board = $('#board'),
  progress = $('#progress'),
  msg = $('#progressLabel'),
  error = $('#editorError');
let csrf = '',
  selected = null,
  working = false,
  suggested = '';
const readable = (e) =>
  e instanceof TypeError ? 'تعذّر الاتصال بالمكتبة. تأكد من الإنترنت وحاول مجددًا.' : e.message;
const post = (url, body = {}, bin = false) =>
  getData(url, {
    method: 'POST',
    headers: {
      'Content-Type': bin ? 'application/octet-stream' : 'application/json',
      'X-Malik-Request': 'library',
      'X-Malik-CSRF': csrf,
    },
    body: bin ? body : JSON.stringify(body),
  });

function gate(message = '') {
  csrf = '';
  board.hidden = true;
  $('#mine').replaceChildren();
  $('#leave').hidden = true;
  $('#waiting').hidden = true;
  $('.login').hidden = false;
  $('#loginError').textContent = message;
  document.title = 'دخول المالك | Malik Skills';
}
async function refresh(checking = false) {
  try {
    const data = await getData(checking ? '/api/session' : '/api/manage');
    if (checking && data.authenticated === false) {
      gate();
      return false;
    }
    if (!data.csrf || !Array.isArray(data.items)) throw new Error('تعذّر فتح لوحة الإدارة.');
    csrf = data.csrf;
    $('#waiting').hidden = true;
    $('.login').hidden = true;
    board.hidden = false;
    $('#leave').hidden = false;
    $('#count').textContent = data.items.length;
    $('#mine').replaceChildren(...data.items.map(row));
    document.title = 'إدارة المهارات | Malik Skills';
    return true;
  } catch (e) {
    gate(e.status === 401 ? '' : readable(e));
    return false;
  }
}
login.onsubmit = async (e) => {
  e.preventDefault();
  const submit = login.querySelector('button');
  submit.disabled = true;
  $('#loginError').textContent = '';
  try {
    await post('/owner-signin', { key: $('#ownerKey').value.trim() });
    login.reset();
    if (!(await refresh()) && !$('#loginError').textContent)
      gate('تعذّر حفظ جلسة الدخول. تأكد من السماح بملفات الارتباط.');
  } catch (e) {
    gate(readable(e));
  } finally {
    submit.disabled = false;
  }
};
$('#leave').onclick = async () => {
  if (working) return;
  try {
    await post('/api/logout');
    edit();
    gate();
    toast('تم تسجيل الخروج');
  } catch (e) {
    if (e.status === 401) {
      edit();
      gate();
    } else toast('تعذّر تسجيل الخروج. أعد المحاولة.');
  }
};

function row(item) {
  const n = el('article', 'entry'),
    head = el('div', 'entry-head'),
    info = el('div'),
    title = el('h3', '', item.name);
  title.dir = 'auto';
  const meta = el('small', '', item.ext.toUpperCase() + ' • ' + sizeText(item.bytes));
  meta.dir = 'ltr';
  info.append(title, meta);
  head.append(
    cover(item),
    info,
    el('span', 'tag' + (item.visible ? '' : ' muted'), item.visible ? 'منشورة' : 'مخفية')
  );
  const tools = el('div', 'entry-actions');
  const change = button('تعديل', 'edit', 'button', () => {
    if (working) return;
    edit(item);
    $('#editTitle').scrollIntoView({ block: 'center' });
    name.focus({ preventScroll: true });
  });
  const toggle = button(item.visible ? 'إخفاء' : 'إعادة النشر', null, 'button', async () => {
    if (working) return;
    if (item.visible && !window.confirm('إخفاء «' + item.name + '» وإيقاف رابط التحميل حتى تعيد نشرها؟'))
      return;
    toggle.disabled = true;
    try {
      await post('/api/edit', { id: item.id, action: 'toggle', visible: !item.visible });
      await refresh();
      toast(item.visible ? 'تم إخفاء المهارة' : 'أُعيد نشر المهارة');
    } catch (e) {
      if (e.status === 401) gate(e.message);
      else toast(readable(e));
    } finally {
      toggle.disabled = false;
    }
  });
  tools.append(change, toggle);
  if (item.visible) {
    const link = el('a', 'button', 'معاينة');
    link.href = '/#skill-' + item.id;
    link.target = '_blank';
    link.rel = 'noopener';
    tools.append(link);
  }
  n.append(head, tools);
  return n;
}
const count = () => ($('#counter').textContent = desc.value.length + ' / 600');
function edit(item = null) {
  selected = item;
  suggested = '';
  form.reset();
  file.required = !item;
  name.value = item?.name || '';
  desc.value = item?.description || '';
  count();
  $('#editTitle').textContent = item ? 'تعديل المهارة' : 'إضافة مهارة';
  $('#publish span').textContent = item ? 'حفظ التعديلات' : 'رفع ونشر المهارة';
  $('#cancelEdit').hidden = !item;
  progress.hidden = true;
  msg.textContent = '';
  error.textContent = '';
  $('#fileLabel').textContent = item ? 'استبدال الملف (اختياري)' : 'اختر ملف المهارة أو اسحبه هنا';
  $('#fileHint').textContent = item
    ? 'اتركه فارغًا للاحتفاظ بالملف الحالي.'
    : 'حزمة ZIP حتى 18 ميجابايت أو ملف SKILL.md حتى 1 ميجابايت';
}
desc.oninput = count;
$('#cancelEdit').onclick = () => {
  if (!working) edit();
};
file.onchange = async () => {
  const f = file.files[0];
  error.textContent = '';
  if (!f) {
    $('#fileLabel').textContent = selected ? 'استبدال الملف (اختياري)' : 'اختر ملف المهارة';
    return;
  }
  $('#fileLabel').textContent = f.name;
  $('#fileHint').textContent = sizeText(f.size);
  if (!selected && (!name.value.trim() || name.value === suggested)) {
    suggested = f.name
      .replace(/\.(zip|md)$/i, '')
      .replace(/[_-]+/g, ' ')
      .trim()
      .slice(0, 70);
    name.value = suggested.toLowerCase() === 'skill' ? '' : suggested;
    if (!name.value && /[.]md$/i.test(f.name)) {
      try {
        const front = (await f.slice(0, 65536).text()).trimStart().split(/^---[ \t]*\r?$/m)[1] || '';
        const match = front.match(/^name:[ \t]*["']?([^"'\r\n]+)["']?[ \t]*$/m);
        if (match && file.files[0] === f && !name.value && !selected) {
          suggested = match[1].replace(/[_-]+/g, ' ').trim().slice(0, 70);
          name.value = suggested;
        }
      } catch {
        /* Keep the name editable if a device cannot preview Markdown. */
      }
    }
  }
};
function busy(on) {
  working = on;
  for (const node of [...form.elements, $('#leave'), ...document.querySelectorAll('#mine button')])
    node.disabled = on;
  form.setAttribute('aria-busy', String(on));
}
async function publish(f, data) {
  const ext = f.name.split('.').pop().toLowerCase();
  if (!['zip', 'md'].includes(ext)) throw new Error('ارفع ملف ZIP أو ملف SKILL.md.');
  if (!f.size || f.size > (ext === 'md' ? 1 : 18) * 1048576)
    throw new Error('راجع حجم الملف. الحد 18 ميجابايت للحزمة وميجابايت واحد لملف التعريف.');
  progress.hidden = false;
  progress.value = 4;
  msg.textContent = 'جارٍ التحقق من الملف…';
  const signature = await crypto.subtle.digest('SHA-256', await f.arrayBuffer());
  const digest = Array.from(new Uint8Array(signature), (x) => x.toString(16).padStart(2, '0')).join('');
  const { upload, step, count } = await post('/api/begin', { ...data, bytes: f.size, digest, ext });
  let finishing = false;
  try {
    for (let i = 0; i < count; i++) {
      const chunk = f.slice(i * step, (i + 1) * step);
      msg.textContent = 'جارٍ الرفع، الجزء ' + (i + 1) + ' من ' + count;
      for (let attempt = 0; ; attempt++) {
        try {
          await post('/api/chunk/' + upload + '/' + i, chunk, true);
          break;
        } catch (e) {
          if (attempt >= 2 || (e.status && e.status < 500)) throw e;
          msg.textContent = 'انقطع الاتصال. نعيد رفع الجزء الحالي…';
          await new Promise((r) => setTimeout(r, 900 * (attempt + 1)));
        }
      }
      progress.value = Math.round(6 + (80 * (i + 1)) / count);
    }
    msg.textContent = 'جارٍ التحقق من الحزمة وحفظ المهارة…';
    finishing = true;
    const result = await post('/api/finish/' + upload);
    progress.value = 100;
    return result;
  } catch (e) {
    if (!finishing || e.status === 400 || e.status === 422) post('/api/cancel/' + upload).catch(() => {});
    if (finishing && (!e.status || e.status >= 500))
      throw new Error('تعذّر تأكيد الحفظ. حدّث المكتبة قبل تكرار الرفع.');
    throw e;
  }
}
form.onsubmit = async (e) => {
  e.preventDefault();
  if (working) return;
  const data = { name: name.value.trim(), description: desc.value.trim(), id: selected?.id };
  if (!data.name || !data.description) {
    error.textContent = 'اكتب الاسم والوصف.';
    return;
  }
  const f = file.files[0];
  if (!f && !selected) {
    error.textContent = 'اختر ملف المهارة أولًا.';
    return;
  }
  busy(true);
  error.textContent = '';
  msg.textContent = 'جارٍ الحفظ…';
  try {
    const result = f ? await publish(f, data) : await post('/api/edit', data);
    if (!result.item) throw new Error('تعذّر تأكيد حفظ المهارة.');
    const feedback = selected ? 'تم حفظ التعديلات' : 'تم نشر المهارة في المكتبة';
    edit();
    toast(feedback);
    await refresh();
  } catch (e) {
    if (e.status === 401) gate(e.message);
    else error.textContent = readable(e);
    msg.textContent = '';
    progress.hidden = true;
  } finally {
    busy(false);
  }
};
window.addEventListener('beforeunload', (e) => {
  if (working) {
    e.preventDefault();
    e.returnValue = true;
  }
});
window.addEventListener('pageshow', (e) => {
  if (e.persisted) {
    board.hidden = true;
    refresh(true);
  }
});
refresh(true);
