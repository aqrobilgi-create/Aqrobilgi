const view = document.getElementById('view');
const WEB = !window.ARTIFACT;
const db = { fields: [], notes: [], soil: [], plants: [], plans: [], diags: [], tasks: [], stock: [], moves: [], passports: [], treelog: [], photos: [] };
let editing = null, query = '';
async function load() {
  for (const s of STORES) db[s] = (await DB.all(s)).sort((a, b) => a.id.localeCompare(b.id));
}
const TOAST_RU = { 'Yadda saxlanıldı': 'Сохранено', 'Əlavə edildi': 'Добавлено', 'Saxlamaq alınmadı.': 'Не удалось сохранить.', 'Silmək alınmadı.': 'Не удалось удалить.', 'Materialı seçin və ya miqdarı silin.': 'Выберите материал или уберите количество.', 'İşlənən miqdarı yazın.': 'Укажите расход.', 'Kopyalandı': 'Скопировано', 'Mətn seçildi. Əl ilə kopyalayın.': 'Текст выделен. Скопируйте вручную.', 'Anbarda bu qədər material yoxdur. Heç nə dəyişmədi.': 'На складе недостаточно материала. Ничего не изменено.', 'Yadda saxlamaq alınmadı. Telefonun boş yerini yoxlayın.': 'Не удалось сохранить. Проверьте свободное место.', 'GPS dəstəklənmir.': 'GPS не поддерживается.', 'Yer məlumatı alınmadı. İcazəni yoxlayın.': 'Не удалось определить место. Проверьте разрешение.' };
function toast(m) {
  if (typeof lang === 'function' && lang() === 'ru') m = TOAST_RU[m] || (m.startsWith('Növbəti tarix: ') ? 'Следующая дата: ' + m.slice(15) : m);
  const t = document.getElementById('toast'); t.textContent = m; t.hidden = false;
  clearTimeout(t._h); t._h = setTimeout(() => t.hidden = true, 3500);
}
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = x => (Math.round(x * 10) / 10).toLocaleString('az');
const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const inp = (name, label, type = 'number', val = '', req = true) =>
  `<label>${label}<input name="${name}" type="${type}" value="${esc(val)}" ${type === 'number' ? 'step="any" min="0" inputmode="decimal"' : ''} ${req ? 'required' : ''}></label>`;
const sel = (name, label, opts) => `<label>${label}<select name="${name}">${opts.map((o, i) => `<option value="${i}">${esc(o)}</option>`).join('')}</select></label>`;
const form = (body, btn) => `<form class="card">${body}<button>${btn}</button></form>`;
function onSubmit(fn) {
  view.querySelector('form').onsubmit = e => {
    e.preventDefault();
    fn(Object.fromEntries(new FormData(e.target)));
  };
}
const out = html => { const o = document.getElementById('out'); o.innerHTML = `<div class="card result">${html}</div>`; o.scrollIntoView({ behavior: 'smooth' }); };

const current = key => editing && editing.store === key ? db[key].find(x => x.id === editing.id) : null;
function list(key, render, source) {
  const T = ['fields', 'notes'].includes(key) ? L : az => az;
  const rows = (source || db[key]).slice().reverse();
  if (key === 'plants') rows.sort((a, b) => a.name.localeCompare(b.name, 'az'));
  if (!rows.length) return `<div class="empty"><b>${T('Hələ qeyd yoxdur', 'Записей пока нет')}</b>${key === 'diags' ? 'Foto diaqnozdan sonra “Tarixçəyə saxla” düyməsinə basın.' : T('İlk məlumatı yuxarıdakı formadan əlavə edin.', 'Добавьте первую запись в форме выше.')}</div>`;
  return `<input id="search" type="search" placeholder="${T('Axtar...', 'Поиск...')}" value="${esc(query)}" aria-label="${T('Axtar', 'Поиск')}"><div id="list">` +
    rows.map(x => `<div class="card item" data-s="${esc(SCHEMA[key].filter(k => k !== 'ring' && k !== 'ndvi').map(k => x[k]).join(' ').toLocaleLowerCase('az'))}">${render(x)}
    ${key === 'fields' ? `<button class="act" data-open="${esc(x.id)}">${T('Sahə səhifəsi', 'Страница участка')}</button> ` : ''}${key === 'notes' ? `<button class="act" data-repeat="${esc(x.id)}">${T('Təkrarla', 'Повторить')}</button> ` : ''}${key === 'diags' ? '' : `<button class="act" data-act="edit" data-k="${key}" data-id="${esc(x.id)}">${T('Redaktə et', 'Изменить')}</button> `}<button class="del" data-act="del" data-k="${key}" data-id="${esc(x.id)}">${T('Sil', 'Удалить')}</button></div>`).join('') +
    '</div><p id="none" class="muted" hidden>' + T('Heç nə tapılmadı.', 'Ничего не найдено.') + '</p>';
}
function filter() {
  const el = document.getElementById('search'); if (!el) return;
  query = el.value; const q = query.toLocaleLowerCase('az'); let n = 0;
  view.querySelectorAll('.item').forEach(c => { c.hidden = !c.dataset.s.includes(q); if (!c.hidden) n++; });
  document.getElementById('none').hidden = n > 0;
}
// Formanı redaktə rejiminə gətirir və yadda saxlamanı idarə edir
function bindRecord(key, check, save) {
  const f = view.querySelector('form'), rec = current(key);
  if (rec) {
    SCHEMA[key].forEach(k => { const el = f.elements[k]; if (el && !(k === 'type')) el.value = rec[k]; });
    if (key === 'notes') f.elements.type.value = Math.max(0, TYPES.indexOf(rec.type));
    f.querySelector('button:not([type=button])').textContent = L('Dəyişikliyi saxla', 'Сохранить изменения');
    f.insertAdjacentHTML('beforeend', '<button type="button" class="sec" id="cancel">' + L('Ləğv et', 'Отмена') + '</button>');
    document.getElementById('cancel').onclick = () => { editing = null; route(); };
  }
  let busy = false;
  onSubmit(async v => {
    if (busy || (check && !check(v))) return;
    busy = true;
    if (key === 'notes') v.type = TYPES[v.type];
    const r = clean(key, { ...rec, ...v, updatedAt: Date.now() });
    try { save ? await save(rec, r) : await DB.put(key, r); await load(); editing = null; route(); toast('Yadda saxlanıldı'); }
    catch (e) { busy = false; toast(e.message === 'stock' ? 'Anbarda bu qədər material yoxdur. Heç nə dəyişmədi.' : 'Yadda saxlamaq alınmadı. Telefonun boş yerini yoxlayın.'); }
  });
}
const TYPES = ['Gübrələmə','Dərmanlama','Suvarma','Aqronom qeydi','Xərc','Məhsul'];
const TYPES_RU = ['Удобрение','Обработка','Полив','Заметка агронома','Расход','Урожай'];
const typeName = t => L(t, TYPES_RU[TYPES.indexOf(t)] || t);
const fieldHints = () => `<datalist id="fieldnames">${db.fields.map(f => `<option value="${esc(f.name)}">`).join('')}</datalist>`;
function backupText() { return JSON.stringify({ app: 'aqrobilgi', version: 2, ...db }); }
async function restore(text) {
  const d = JSON.parse(text), data = {};
  if (!d || !['fields','notes','soil'].every(k => Array.isArray(d[k]))) throw new Error('format');
  STORES.forEach(s => { if (Array.isArray(d[s])) data[s] = d[s].map((x, i) => clean(s, x)); });
  if (data.stock && !data.moves) data.moves = [];
  await DB.replace(data); await load();
}

const fmt3 = x => (Math.round(x * 1000) / 1000).toLocaleString('az', { maximumFractionDigits: 3 });
const metrics = rows => `<div class="metrics">${rows.map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join('')}</div>`;
const positive = (v, keys) => keys.every(k => +v[k] > 0);

const AIKEY = 'aqrobilgi-ai';
const chat = [];
let chatField = '';
const aiConfig = () => { try { return JSON.parse(localStorage.getItem(AIKEY)) || {}; } catch (e) { return {}; } };
const bubble = (role, text) => `<div class="card msg ${role}"><p class="answer">${esc(text)}</p></div>`;
const AI_BASE = `Sən Aqrobilgi platformasının aqronom köməkçisisən. Yalnız kənd təsərrüfatı mövzularında, Azərbaycan dilində, qısa və aydın cavab ver.
Qaydalar: Bilmədiyini uydurma. Əmin deyilsənsə, bunu de və dəqiqləşdirici sual ver.
Pestisidlər üçün doza, qatılıq, gözləmə müddəti və ya qeydiyyat statusu yazma; istifadəçini rəsmi qeydiyyat siyahısına, preparat etiketinə və aqronoma yönləndir.
Gübrə normasını torpaq analizi olmadan dəqiq rəqəm kimi vermə.
İnsan və ya heyvan zəhərlənməsi barədə yazılıbsa, dərhal 103 təcili yardıma zəng etməyi və preparatın etiketini həkimə göstərməyi de.
Dəqiqlik: sual ümumidirsə və cavab bitkiyə, sorta, inkişaf mərhələsinə, regiona, torpağa və ya suvarmaya bağlıdırsa, əvvəl qısa ümumi cavab ver, sonra ən vacib 2-4 dəqiqləşdirici sual ver. Məlumat kifayətdirsə, ümumi sözlər əvəzinə bu vəziyyətə uyğun konkret, ardıcıl addımlar yaz. Birbaşa cavabla başla. Təsdiqlənmiş fakt ilə ehtimalı ayır. Mənbə və ya statistika uydurma.
Cavabı sadə mətnlə yaz, Markdown işarələri (**, #, cədvəl) işlətmə.`;
const AI_PHOTO = `Bitki fotosunu təhlil et. Bu başlıqlarla yaz:
1) Görünən əlamətlər
2) Ehtimal olunan səbəblər (ən çoxu 3; hər biri üçün ehtimal: aşağı, orta və ya yüksək). Xəstəlik, zərərverici, qida çatışmazlığı və hava zədəsini nəzərə al.
3) Dəqiqləşdirmək üçün nə yoxlanmalıdır
4) Təhlükəsiz ilkin tədbirlər və profilaktika
Foto bitkiyə aid deyilsə və ya keyfiyyəti kifayət etmirsə, diaqnoz qoyma və bunu de.`;
// Claude səhifəsində AI baxan şəxsin öz Claude hesabı ilə işləyir
let sampler;
const getSampler = () => sampler || (sampler = window.claude && window.claude.use ? window.claude.use('sample').catch(() => null) : Promise.resolve(null));
const AI_ERRORS = {
  not_granted: 'AI üçün icazə verilmədi. Səhifəni yeniləyib icazə verin.',
  rate_limited: 'Claude istifadə limiti dolub və ya sorğular çox tez göndərilib. Bir az sonra yoxlayın.',
  session_expired: 'Claude hesabına yenidən daxil olun.',
  sampling_disabled: 'Bu hesabda AI əlçatan deyil.',
  image_rejected: 'Bu foto qəbul edilmədi. Başqa foto seçin.',
  images_unavailable: 'Bu görünüşdə foto göndərmək mümkün deyil. Səhifəni brauzerdə açın.',
  refused: 'AI bu sorğuya cavab vermədi.'
};
async function askClaude(body, onText) {
  const sample = await getSampler();
  if (!sample) { toast('AI bu görünüşdə əlçatan deyil. Səhifəni Claude hesabınızla açın.'); return null; }
  const tier = ['quick', 'default', 'complex'].includes(body.tier) ? body.tier : 'default';
  let input, opts = { cache: false, modelTier: tier, onText: u => onText(u.text) };
  if (body.image) {
    opts.images = [body.image, ...(body.more || [])].map(d => new Blob([Uint8Array.from(atob(d.split(',')[1]), ch => ch.charCodeAt(0))], { type: 'image/jpeg' }));
    input = body.prompt ? AI_BASE + '\n' + body.prompt : AI_BASE + '\n' + AI_PHOTO + '\nBir neçə foto varsa, hamısı eyni bitki probleminə aiddir; onları birlikdə təhlil et. Fotolar fərqli bitkilərdirsə, bunu de.' + '\n\nİstifadəçinin qeydi: ' + (String(body.note || '').slice(0, 1500) || 'yoxdur');
  } else input = [{ role: 'user', content: AI_BASE }, ...body.messages];
  const r = await sample(input, opts);
  return r.text + (r.truncated ? '\n\n[Cavab uzun olduğu üçün yarımçıq kəsildi.]' : '');
}
const fieldPick = () => db.fields.length ? `<label>Sahə (istəyə görə). Seçsəniz, bitki məlumatı, son 5 jurnal qeydi və son torpaq analizi AI-yə göndərilir<select name="ctx"><option value="">Seçilməyib</option>${db.fields.map(f => `<option value="${esc(f.id)}">${esc(f.name)} · ${esc(f.crop)}</option>`).join('')}</select></label>` : '';
function fieldContext(id) {
  const f = db.fields.find(x => x.id === id);
  if (!f) return '';
  const byDate = (a, b) => a.date.localeCompare(b.date);
  const notes = db.notes.filter(n => n.field === f.name).sort(byDate).slice(-5);
  const soil = db.soil.filter(x => x.field === f.name).sort(byDate).pop();
  const cut = (t, n) => String(t).slice(0, n);
  return ['Seçilmiş sahənin qeydləri (istifadəçinin daxil etdiyi məlumat):',
    `Bitki: ${cut(f.crop, 60)}; sort: ${cut(f.variety || '-', 60)}; calaqaltı: ${cut(f.rootstock || '-', 40)}; sahə: ${cut(f.area, 12)} ha`,
    soil ? `Torpaq (${soil.date}): pH ${cut(soil.ph, 6)}, EC ${cut(soil.ec || '-', 8)}, üzvi maddə ${cut(soil.om || '-', 8)}, N ${cut(soil.n || '-', 10)}, P ${cut(soil.p || '-', 10)}, K ${cut(soil.k || '-', 10)} ${cut(soil.unit || '', 30)}; ${cut(soil.npk || '', 60)}` : '',
    ...notes.map(n => `${n.date} ${n.type}: ${cut(n.text, 90)}`)].filter(Boolean).join('\n').slice(0, 900);
}
const modeBox = () => WEB ? '' : '<label>Cavab rejimi<select name="tier"><option value="quick">Sürətli (qısa suallar)</option><option value="default" selected>Balanslı</option><option value="complex">Ətraflı (daha gec)</option></select></label>';
function aiReady() { return true; }
function settingsBox() {
  if (!WEB) return '';
  const c = aiConfig();
  return `<details class="card"${c.url ? '' : ' open'}><summary>AI ayarları</summary><label>Worker ünvanı<input id="aiurl" type="url" placeholder="https://..." value="${esc(c.url || '')}"></label>
    <label>Giriş kodu<input id="aikey" type="password" autocomplete="off" value="${esc(c.key || '')}"></label><button type="button" class="sec" id="aisave">Ayarları saxla</button></details>`;
}
function bindSettings() {
  if (!WEB) return;
  document.getElementById('aisave').onclick = () => {
    const url = document.getElementById('aiurl').value.trim(), key = document.getElementById('aikey').value.trim();
    if (!/^https:\/\/[^\s/]+/.test(url) || !key) return toast('https:// ilə başlayan ünvan və giriş kodu yazın.');
    try { localStorage.setItem(AIKEY, JSON.stringify({ url, key })); toast('Saxlanıldı'); } catch (e) { toast('Saxlamaq alınmadı.'); }
  };
}
let asking = false;
async function ask(body) {
  const c = aiConfig();
  if (WEB && (!c.url || !c.key)) { toast('Əvvəlcə AI ayarlarını doldurun.'); return null; }
  if (!navigator.onLine) { toast('AI üçün internet lazımdır.'); return null; }
  if (asking) { toast('Əvvəlki sorğu hələ davam edir.'); return null; }
  asking = true;
  const btn = view.querySelector('form button:not([type=button])'), label = btn.textContent, page = location.hash;
  btn.disabled = true; btn.textContent = 'Cavab hazırlanır...';
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 90000);
  try {
    if (!WEB) {
      const live = document.createElement('div'), started = Date.now();
      live.className = 'card msg live'; live.innerHTML = '<p class="answer" aria-live="polite">Düşünür...</p>';
      view.querySelector('form').after(live);
      const tick = setInterval(() => { if (!live.dataset.on) live.firstChild.textContent = `Düşünür... ${Math.round((Date.now() - started) / 1000)} san.`; }, 1000);
      live.scrollIntoView({ block: 'nearest' });
      try { const text = await askClaude(body, t => { live.dataset.on = 1; live.firstChild.textContent = t; }); return location.hash === page ? text : null; }
      catch (e) { toast(AI_ERRORS[e && e.code] || 'AI cavab vermədi. Bir az sonra yenidən yoxlayın.'); return null; }
      finally { clearInterval(tick); live.remove(); }
    }
    const r = await fetch(c.url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-App-Key': c.key }, body: JSON.stringify(body), signal: stop.signal });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || typeof d.text !== 'string') { toast(d.error || `Server xətası (${r.status}).`); return null; }
    return location.hash === page ? d.text + (d.cut ? '\n\n[Cavab uzun olduğu üçün yarımçıq kəsildi.]' : '') : null;
  } catch (e) { toast('Serverə qoşulmaq alınmadı. Ünvanı, ALLOWED_ORIGIN dəyərini və interneti yoxlayın.'); return null; }
  finally { clearTimeout(timer); asking = false; btn.disabled = false; btn.textContent = label; }
}
// Fotonu kiçildir; yenidən kodlaşdırma EXIF (məs. GPS) məlumatını çıxarır
function shrink(file) {
  return new Promise((ok, no) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1024 / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); ok(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => { URL.revokeObjectURL(url); no(new Error('image')); };
    img.src = url;
  });
}

// Hər alət üçün ayrıca ikon (24x24)
const ICONS = {
  about:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  system:'<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M9.500 12l2 2 3.500-4"/>',
  peyk:'<path d="M13 7l4 4M5 9l4-4 4 4-4 4zM15 11l4-4M11 15l4 4 4-4-4-4zM9 13l-3 3M4 16a4 4 0 0 0 4 4"/>',
  orchard:'<path d="M12 21v-6M12 15c-4 0-7-2.500-7-6a4 4 0 0 1 3-4 4 4 0 0 1 8 0 4 4 0 0 1 3 4c0 3.500-3 6-7 6zM12 15l-2.500-3M12 13l3-3"/>',
  passport:'<path d="M12 21v-6M12 15c-4 0-7-2.500-7-6a4 4 0 0 1 3-4 4 4 0 0 1 8 0 4 4 0 0 1 3 4c0 3.500-3 6-7 6z"/>',
  home:'<path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>',
  tools:'<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
  farm:'<path d="M3 20V10l5-5 5 5v10M3 20h18M13 12h8v8M6 20v-5h4v5M16 15h2"/>',
  data:'<ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v12c0 1.700 3.100 3 7 3s7-1.300 7-3V6M5 12c0 1.700 3.100 3 7 3s7-1.300 7-3"/>',
  ai:'<path d="M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2zM19 3v4M17 5h4M5 17v3M3.500 18.500h3"/>',
  diag:'<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.500"/>',
  fert:'<path d="M8 4h8l-2 3c3 2 5 5 5 9 0 3-2 4-7 4s-7-1-7-4c0-4 2-7 5-9zM12 17v-5M12 14c-2 0-3-1-3-3 2 0 3 1 3 3zM12 13c0-2 1-3 3-3 0 2-1 3-3 3z"/>',
  water:'<path d="M12 3s6.500 7 6.500 11.500a6.500 6.500 0 0 1-13 0C5.500 10 12 3 12 3zM9 15a3 3 0 0 0 3 3"/>',
  trees:'<path d="M12 3a5 5 0 0 1 5 5 4 4 0 0 1-1 8H8a4 4 0 0 1-1-8 5 5 0 0 1 5-5zM12 11v10M12 15l3-3M8 21h8"/>',
  micro:'<circle cx="12" cy="12" r="2"/><ellipse cx="12" cy="12" rx="9" ry="3.800"/><ellipse cx="12" cy="12" rx="9" ry="3.800" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="9" ry="3.800" transform="rotate(120 12 12)"/>',
  foliar:'<path d="M20 4C10 4 5 9 5 15c0 2 1 4 1 4s2 1 4 1c7 0 10-7 10-16zM4 21c3-6 7-9 11-11"/>',
  fertigation:'<path d="M9 3h6M10 3v6L5 18a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M8 15h8"/>',
  drip:'<path d="M3 6h18M7 6v3M17 6v3M7 12s2 2.500 2 4a2 2 0 0 1-4 0c0-1.500 2-4 2-4zM17 12s2 2.500 2 4a2 2 0 0 1-4 0c0-1.500 2-4 2-4z"/>',
  compat:'<path d="M4 7h13l-3-3M20 17H7l3 3"/><circle cx="6" cy="14" r="1.500"/><circle cx="18" cy="10" r="1.500"/>',
  calendar:'<rect x="4" y="5" width="16" height="16" rx="3"/><path d="M4 10h16M8 3v4M16 3v4M9 15l2 2 4-4"/>',
  fields:'<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14"/>',
  notes:'<path d="M7 3h12v18H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM5 17h14M9 8h6M9 12h4"/>',
  soil:'<path d="M3 13l9 4 9-4M3 17l9 4 9-4M12 11V5M12 8C9 8 8 6 8 3c3 0 4 2 4 5zM12 9c0-3 1-5 4-5 0 3-1 5-4 5z"/>',
  convert:'<path d="M5 8h13l-3-3M19 16H6l3 3"/>',
  shortcuts:'<path d="M12 4l2.500 5 5.500.800-4 3.900 1 5.500-5-2.600-5 2.600 1-5.500-4-3.900 5.500-.800z"/>',
  month:'<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M8 3v4M16 3v4M8 14h2M14 14h2M8 17h2"/>',
  stock:'<path d="M3 8l9-5 9 5v8l-9 5-9-5zM3 8l9 5 9-5M12 13v8"/>',
  guide:'<circle cx="12" cy="12" r="9"/><path d="M15.5 8.500l-2 5-5 2 2-5z"/>',
  search:'<circle cx="11" cy="11" r="7"/><path d="M16 16l5 5"/>',
  market:'<path d="M4 9h16l-1.200 10a2 2 0 0 1-2 1.800H7.200a2 2 0 0 1-2-1.800zM8 9V7a4 4 0 0 1 8 0v2M9 13v2M15 13v2"/>',
  settings:'<circle cx="12" cy="12" r="3.200"/><path d="M12 2.500l1.600 2.700 3.100-.600.600 3.100 2.700 1.600-1.600 2.700 1.600 2.700-2.700 1.600-.600 3.100-3.100-.600L12 21.500l-1.600-2.700-3.100.600-.600-3.100L4 14.700 5.600 12 4 9.300l2.700-1.600.6-3.100 3.100.600z"/>',
  weather:'<circle cx="8" cy="8" r="3"/><path d="M8 2v1M2 8h1M3.800 3.800l.700.700M12.200 3.800l-.700.700M10 20h8a3.500 3.500 0 0 0 0-7 5 5 0 0 0-9.500 1A3 3 0 0 0 10 20z"/>',
  tasks:'<path d="M4 6l2 2 3-4M4 13l2 2 3-4M4 20l2 1 3-3M12 6h8M12 13h8M12 20h8"/>',
  field:'<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14"/>',
  academy:'<path d="M2 9l10-5 10 5-10 5zM6 11v5c3 3 9 3 12 0v-5M22 9v6"/>',
  reports:'<path d="M4 4v16h16M8 16v-5M12 16V8M16 16v-3"/>',
  diags:'<path d="M12 4a8 8 0 1 1-7.500 5M4 4v5h5M12 8v5l3 2"/>',
  plants:'<path d="M12 21v-9M12 13C7 13 4 10 4 5c5 0 8 3 8 8zM12 12c0-5 3-8 8-8 0 5-3 8-8 8zM7 21h10"/>'
};
const svg = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[k]}</svg>`;
const NAMES = { market: 'AgroMarket', about: 'Haqqında və məxfilik', system: 'Sistem yoxlaması', peyk: 'Peyk və ölçmə', orchard: 'Ağac pasportu', passport: 'Ağac', convert: 'Çevirici', shortcuts: 'Qısayollar', month: 'İş təqvimi', stock: 'Anbar', guide: 'Bələdçi', search: 'Axtarış', settings: 'Ayarlar', weather: 'Hava', tasks: 'Tapşırıqlar', field: 'Sahə səhifəsi', academy: 'Akademiya', reports: 'Hesabatlar', diags: 'Diaqnoz tarixçəsi', fert: 'Gübrə', water: 'Suvarma', trees: 'Ağac sayı', micro: 'Mikroelement', foliar: 'Yarpaq gübrəsi', fertigation: 'Fertiqasiya', drip: 'Damcı sistemi', compat: 'Uyğunluq', calendar: 'Təqvim', fields: 'Sahələrim', notes: 'Jurnal', soil: 'Torpaq', plants: 'Bitki bazası', data: 'Məlumatlarım' };
const SUB = { market: 'Alın, satın, birbaşa danışın', about: 'Versiya, məlumat, mənbələr', system: 'Telefonda nə işləyir', peyk: 'Sahəni nişanlayın, ölçün', orchard: 'Hər ağacın tarixçəsi', passport: 'Ağacın tarixçəsi', convert: 'Sahə, çəki, həcm', shortcuts: 'Əsas səhifəni uyğunlaşdırın', month: 'Ayın işləri', stock: 'Material qalığı', guide: 'Proqramdan necə istifadə etməli', search: 'Hər şeyi bir yerdən tapın', settings: 'Ad, görünüş, yazı ölçüsü', weather: 'Proqnoz və risklər', tasks: 'Görüləcək işlər', academy: 'Dərslər və testlər', reports: 'Xərc və məhsuldarlıq', diags: 'Saxlanmış nəticələr', fields: 'Sahə reyestri', notes: 'İşlər və xərclər', soil: 'pH, EC, qida elementləri', plants: 'Kataloq və qeydlər', data: 'Nüsxə və bərpa', calendar: 'Suvarma planı' };
const lang = () => readStore('aqro-settings').lang === 'ru' ? 'ru' : 'az';
const L = (az, ru) => lang() === 'ru' ? ru : az;
const title = k => L(NAMES[k], RU[k]?.[0] || NAMES[k]);
const RU = {
  market: ['AgroMarket', 'Покупайте и продавайте напрямую'],
  about: ['О программе', 'Версия и конфиденциальность'], system: ['Проверка системы', 'Что работает на телефоне'],
  peyk: ['Спутник и замер', 'Отметьте и измерьте участок'],
  orchard: ['Паспорт деревьев', 'История каждого дерева'],
  convert: ['Конвертер', 'Площадь, вес, объём'], shortcuts: ['Ярлыки', 'Настройте главную'],
  fields: ['Участки', 'Поля, площадь, культуры'], notes: ['Журнал', 'Работы и расходы'], tasks: ['Задачи', 'Что нужно сделать'], month: ['Календарь работ', 'Дела на месяц'],
  stock: ['Склад', 'Остатки материалов'], weather: ['Погода', 'Прогноз и риски'], reports: ['Отчёты', 'Расходы и урожайность'], academy: ['Академия', 'Уроки и тесты'],
  soil: ['Анализ почвы', 'pH, EC и элементы'], calendar: ['График полива', 'Даты и объёмы воды'], diags: ['История диагнозов', 'Сохранённые результаты'], plants: ['Растения', 'Каталог культур'],
  data: ['Мои данные', 'Копия и восстановление'], settings: ['Настройки', 'Имя, вид, язык'], guide: ['Инструкция', 'Как пользоваться'], search: ['Поиск', 'Всё в одном месте'],
  fert: ['Удобрения', ''], water: ['Полив', ''], fertigation: ['Фертигация', ''], foliar: ['Листовая подкормка', ''], micro: ['Микроэлементы', ''], drip: ['Капельный полив', ''], compat: ['Совместимость', ''], trees: ['Число деревьев', ''],
  ai: ['AI Агроном', ''], diag: ['Диагностика по фото', ''], tools: ['Инструменты', ''], farm: ['Хозяйство', '']
};
const NAV = { home: ['Əsas', 'Главная'], market: ['Bazar', 'Рынок'], tools: ['Alətlər', 'Расчёты'], ai: ['AI', 'AI'], farm: ['Təsərrüfat', 'Хозяйство'], data: ['Məlumat', 'Данные'] };
const paintNav = () => document.querySelectorAll('nav a').forEach(a => { const n = NAV[a.hash.slice(1)]; if (n) a.querySelector('span').textContent = L(...n); });
const CALCS = ['fert', 'water', 'fertigation', 'foliar', 'micro', 'drip', 'compat', 'trees'];
const app = k => `<a class="app" href="#${k}"><i>${svg(k)}</i><span>${title(k)}</span></a>`;
const row = k => `<a class="line" href="#${k}"><i>${svg(k)}</i><span><b>${title(k)}</b><small>${L(SUB[k], RU[k]?.[1] || SUB[k])}</small></span><em>›</em></a>`;
const head = (t, link, label) => `<div class="sec-head"><h2>${t}</h2>${link ? `<a href="#${link}">${label}</a>` : ''}</div>`;
const ART = {
  chat: '<svg viewBox="0 0 120 100" aria-hidden="true"><circle cx="82" cy="46" r="40" fill="#fff" opacity=".14"/><path d="M44 28h54a12 12 0 0 1 12 12v22a12 12 0 0 1-12 12H74L60 87V74H44a12 12 0 0 1-12-12V40a12 12 0 0 1 12-12z" fill="#fff"/><path d="M71 66V48M71 54c-9 0-14-5-14-13 9 0 14 5 14 13zM71 50c0-8 5-13 14-13 0 8-5 13-14 13z" fill="#7be06f" stroke="#17824a" stroke-width="3" stroke-linejoin="round"/><path d="M20 12l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" fill="#ffe066"/></svg>',
  scan: '<svg viewBox="0 0 120 100" aria-hidden="true"><circle cx="70" cy="50" r="40" fill="#fff" opacity=".14"/><path d="M98 22C55 20 38 45 44 76c32 8 58-14 54-54z" fill="#a8ee72"/><path d="M40 84C54 60 70 45 86 34" stroke="#17703c" stroke-width="3" fill="none" stroke-linecap="round"/><circle cx="73" cy="55" r="6" fill="#e0952b"/><circle cx="61" cy="45" r="3.500" fill="#c9781a"/><path d="M28 30V16h14M96 16h14v14M110 74v14H96M42 88H28V74" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round"/></svg>'
};

const KINDS = ['Gübrə', 'Preparat', 'Toxum və ting', 'Digər'], UNITS = ['kq', 'l', 'ədəd'];
const lowStock = () => db.stock.filter(x => +x.min > 0 && +x.qty <= +x.min);
const options = rows => rows.map(o => `<option>${o}</option>`).join('');
const round3 = x => Math.round(x * 1000) / 1000;
const moveRecord = (item, amount, reason) => clean('moves', { date: today(), item, amount: String(amount), reason });
// Qeyd və anbar bir tranzaksiyada yazılır: ya hamısı, ya heç biri. next=null silmək deməkdir.
async function saveNote(old, next) {
  const delta = new Map(), add = (id, n) => id && n && delta.set(id, round3((delta.get(id) || 0) + n));
  if (old) add(old.stock, +old.used || 0);
  if (next) add(next.stock, -(+next.used || 0));
  const items = [], moves = [];
  for (const [id, n] of delta) {
    const x = db.stock.find(r => r.id === id);
    if (!x || !n) continue;
    const qty = round3((+x.qty || 0) + n);
    if (qty < 0) throw new Error('stock');
    items.push({ ...x, qty: String(qty), updatedAt: Date.now() });
    moves.push(moveRecord(id, n, !next ? 'Jurnal qeydi silindi' : old ? 'Jurnal düzəlişi' : 'Jurnal: ' + next.type + ', ' + next.field));
  }
  await DB.tx(['notes', 'stock', 'moves'], 'readwrite', t => {
    next ? t.objectStore('notes').put(next) : t.objectStore('notes').delete(old.id);
    items.forEach(x => t.objectStore('stock').put(x));
    moves.forEach(m => t.objectStore('moves').put(m));
  });
}
async function saveStock(old, next) {
  const change = round3((+next.qty || 0) - (old ? +old.qty || 0 : 0));
  await DB.tx(['stock', 'moves'], 'readwrite', t => {
    t.objectStore('stock').put(next);
    if (change) t.objectStore('moves').put(moveRecord(next.id, change, old ? 'Qalıq düzəlişi' : 'İlkin qalıq'));
  });
}
async function removeStock(id) {
  const gone = db.moves.filter(m => m.item === id);
  await DB.tx(['stock', 'moves'], 'readwrite', t => { t.objectStore('stock').delete(id); gone.forEach(m => t.objectStore('moves').delete(m.id)); });
}
function history(x) {
  const rows = db.moves.filter(m => m.item === x.id).sort((a, b) => b.updatedAt - a.updatedAt || b.id.localeCompare(a.id));
  if (!rows.length) return '';
  return `<details><summary>Tarixçə (${rows.length})</summary>${rows.slice(0, 30).map(m => `<p class="hist"><b class="${+m.amount < 0 ? 'neg' : 'pos'}">${+m.amount > 0 ? '+' : ''}${fmt3(+m.amount)} ${esc(x.unit)}</b><span>${esc(m.date)} · ${esc(m.reason)}</span></p>`).join('')}${rows.length > 30 ? '<p class="muted">Son 30 hərəkət göstərilir.</p>' : ''}</details>`;
}
// 3: aylıq təqvim
const FULL_MONTHS = ['Yanvar','Fevral','Mart','Aprel','May','İyun','İyul','Avqust','Sentyabr','Oktyabr','Noyabr','Dekabr'];
let monthAt = '', dayAt = '';
const dayItems = date => [
  ...db.tasks.filter(t => t.date === date).map(t => ({ kind: 'task', done: !!t.done, t })),
  ...db.plans.filter(p => p.date === date).map(p => ({ kind: 'plan', done: !!p.done, p }))
];
// 4: nüsxə xatırlatması
const BACKUP_DAYS = 14;
const markBackup = () => writeStore('aqro-backup', { at: Date.now() });
function backupDue() {
  const hasData = ['fields', 'notes', 'soil', 'tasks', 'stock', 'diags', 'plans', 'passports'].some(k => db[k].length);
  const c = readStore('aqro-backup');
  return hasData && !(Date.now() < c.snooze) && !(Date.now() - c.at < BACKUP_DAYS * 864e5);
}
// Fayl saxlamaq: veb versiyada adi yükləmə, Claude səhifəsində downloads imkanı
let saver = null, mic = null, micNoAz = false;
const claudeUse = name => !WEB && window.claude && window.claude.use ? window.claude.use(name).catch(() => null) : Promise.resolve(null);
async function saveFile(name, data) {
  if (WEB) {
    const a = document.createElement('a'), url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data]));
    a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  }
  if (!saver) { toast('Bu görünüşdə fayl saxlamaq mümkün deyil. Mətni kopyalayın.'); return false; }
  try { await saver.save({ filename: name, data }); toast('Fayl saxlanıldı'); return true; }
  catch (e) {
    toast(e.code === 'declined' ? 'Saxlama ləğv edildi.' : e.code === 'host_unavailable' ? 'Bu tətbiqdə fayl saxlanmır. Səhifəni brauzerdə açın.' : e.code === 'rate_limited' ? 'Bir az gözləyib yenidən cəhd edin.' : 'Fayl saxlanmadı.');
    return false;
  }
}
const savePdf = (name, title, text) => {
  try { return saveFile(name, makePdf(title, text)); } catch (e) { toast('PDF hazırlanmadı.'); return false; }
};
const soilText = x => [`Sahə: ${x.field}`, `Analiz tarixi: ${x.date}`, '', `pH: ${x.ph}`, `EC (dS/m): ${x.ec || '-'}`, `Üzvi maddə (%): ${x.om || '-'}`, `Azot N: ${x.n || '-'}`, `Fosfor P: ${x.p || '-'}`, `Kalium K: ${x.k || '-'}`, `N, P, K vahidi: ${x.unit || '-'}`, `Əlavə qeyd: ${x.npk || '-'}`, '', 'Bu sənəd laboratoriya protokolunu əvəz etmir.'].join('\n');
// Səsli sual (yalnız dəstəklənən brauzerdə görünür)
function bindMic() {
  const b = document.getElementById('mic'); if (!b || !mic) return;
  b.hidden = false;
  b.onclick = () => {
    if (mic.active()) { mic.stop().catch(() => {}); return; }
    mic.start(micNoAz ? undefined : { language: 'az' }).catch(e => {
      if (e.code === 'unavailable' && !micNoAz) { micNoAz = true; toast('Azərbaycan dili alınmadı. Telefonun öz dili ilə sınamaq üçün yenidən basın.'); }
      else if (e.code === 'unavailable') { b.hidden = true; mic = null; toast('Səslə yazmaq bu hesabda əlçatan deyil.'); }
      else if (e.code === 'not_granted') toast('Mikrofona icazə verilməyib.');
      else if (e.code !== 'stopped' && e.code !== 'dismissed') toast('Səs yazıla bilmədi. Yenidən cəhd edin.');
    });
  };
}
function setupMic(api) {
  mic = api; if (!mic) return;
  mic.onFinal(({ text }) => { const t = document.querySelector('textarea[name=q]'); if (t) t.value = (t.value + (t.value ? text : text.trimStart())).slice(0, 2000); });
  mic.onPartial(({ text }) => { const el = document.getElementById('heard'); if (el) el.textContent = text; });
  mic.onState(({ state }) => { const b = document.getElementById('mic'); if (b) b.textContent = state === 'idle' ? '🎤 Səslə yaz' : '■ Dayandır'; });
  bindMic();
}
// Jurnal: filtr, yeni qeydi əvvəlcədən doldurma, cədvəl kopyası
const noteFilter = { field: '', type: '', from: '', to: '' };
let prefill = null;
const filteredNotes = () => db.notes.filter(n => (!noteFilter.field || n.field === noteFilter.field) && (!noteFilter.type || n.type === noteFilter.type) &&
  (!noteFilter.from || n.date >= noteFilter.from) && (!noteFilter.to || n.date <= noteFilter.to));
// Cədvəl proqramı mətni düstur kimi icra etməsin
const cell = v => { const t = String(v ?? '').replace(/[\t\r\n]+/g, ' '); return /^\s*[=+\-@]/.test(t) ? "'" + t : t; };
function tableText(rows) {
  const stockName = n => n.stock ? db.stock.find(x => x.id === n.stock)?.name || 'silinmiş material' : '';
  return [['Tarix', 'Sahə', 'Növ', 'Qeyd', 'Xərc AZN', 'Məhsul kq', 'Gəlir AZN', 'Material', 'Miqdar', 'Vahid'],
    ...rows.slice().sort((a, b) => a.date.localeCompare(b.date)).map(n => [n.date, n.field, n.type, n.text, n.cost, n.qty, n.income, stockName(n), n.used, n.unit])]
    .map(r => r.map(cell).join('\t')).join('\n');
}
// Mətni göstərir və kopyalayır; kopyalama alınmasa, mətn seçili qalır
function copyBox(holder, text) {
  holder.innerHTML = '<div class="card"><label>' + L('Mətn', 'Текст') + '<textarea rows="8" readonly></textarea></label><button type="button">' + L('Mətni kopyala', 'Копировать текст') + '</button></div>';
  const area = holder.querySelector('textarea'); area.value = text;
  holder.querySelector('button').onclick = () => {
    const manual = () => { area.focus(); area.select(); toast('Mətn seçildi. Əl ilə kopyalayın.'); };
    navigator.clipboard ? navigator.clipboard.writeText(area.value).then(() => toast('Kopyalandı'), manual) : manual();
  };
}
// İllik yekun, müqayisə və hesabat mətni
function totals(year) {
  const rows = db.notes.filter(n => n.date.startsWith(year)), crop = rows.filter(n => n.type === 'Məhsul');
  const add = (list, k) => list.reduce((a, n) => a + (+n[k] || 0), 0);
  return { rows, count: rows.length, spent: add(rows, 'cost'), earned: add(crop, 'income'), kg: add(crop, 'qty') };
}
function yearCompare(year) {
  const prev = String(Number(year) - 1), a = totals(year), b = totals(prev);
  if (!b.count) return `<div class="empty">${esc(prev)}-ci il üçün qeyd yoxdur.</div>`;
  const line = (name, x, y, unit) => `<tr><th>${name}</th><td>${fmt(y)}</td><td>${fmt(x)}</td><td>${x - y > 0 ? '+' : ''}${fmt(x - y)} ${unit}</td></tr>`;
  return `<div class="card"><table class="years"><thead><tr><th></th><td>${esc(prev)}</td><td>${esc(year)}</td><td>Dəyişmə</td></tr></thead><tbody>${line('Xərc', a.spent, b.spent, 'AZN')}${line('Gəlir', a.earned, b.earned, 'AZN')}${line('Məhsul', a.kg, b.kg, 'kq')}</tbody></table>${year === today().slice(0, 4) ? '<p class="muted">Cari il hələ bitməyib, müqayisə tam deyil.</p>' : ''}</div>`;
}
function yearText(year) {
  const t = totals(year);
  const by = [...new Set(t.rows.map(n => n.field))].map(name => {
    const mine = t.rows.filter(n => n.field === name);
    return `${name}: xərc ${fmt(mine.reduce((a, n) => a + (+n.cost || 0), 0))} AZN, gəlir ${fmt(mine.reduce((a, n) => a + (n.type === 'Məhsul' ? +n.income || 0 : 0), 0))} AZN`;
  });
  return [`AQROBİLGİ · ${year}-Cİ İL HESABATI`, `Hazırlanma tarixi: ${today()}`, `Qeyd sayı: ${t.count}`, `Xərc: ${fmt(t.spent)} AZN`, `Satış gəliri: ${fmt(t.earned)} AZN`, `Gəlir minus yazılmış xərclər: ${fmt(t.earned - t.spent)} AZN`, `Yığılan məhsul: ${fmt(t.kg)} kq`, '', 'Sahələr üzrə:', ...(by.length ? by : ['Qeyd yoxdur'])].join('\n');
}
// Sahə üzrə illik xərc büdcəsi
function budgetCard(f) {
  const budget = +f.budget;
  if (!(budget > 0)) return '';
  const year = today().slice(0, 4), spent = db.notes.filter(n => n.field === f.name && n.date.startsWith(year)).reduce((a, n) => a + (+n.cost || 0), 0), over = spent > budget;
  return `<div class="card budget${over ? ' over' : ''}"><h2>${esc(year)} büdcəsi</h2><div class="bar"><div><span>Xərclənib: ${fmt(spent)} AZN</span><b>${fmt(budget)} AZN</b></div><i><u style="width:${Math.min(100, spent / budget * 100).toFixed(1)}%"></u></i></div><p class="${over ? 'warn' : 'muted'}">${over ? 'Büdcə ' + fmt(spent - budget) + ' AZN aşılıb' : 'Qalıq: ' + fmt(budget - spent) + ' AZN'}</p></div>`;
}
const stockValue = () => db.stock.reduce((a, x) => a + (+x.price > 0 ? (+x.qty || 0) * +x.price : 0), 0);
// Vahid çevirici: hər qrupda əsas vahidə nisbət
const MEASURES = [
  ['Sahə', [['hektar (ha)', 10000], ['sot', 100], ['kvadrat metr (m²)', 1]]],
  ['Çəki', [['ton', 1000], ['sentner', 100], ['kiloqram (kq)', 1], ['qram', 0.001]]],
  ['Həcm', [['kubmetr (m³)', 1000], ['litr', 1], ['millilitr', 0.001]]]
];
const MAX_PICKS = 8;
const PICKABLE = ['peyk', 'orchard', 'fields', 'notes', 'tasks', 'month', 'stock', 'weather', 'reports', 'soil', 'calendar', 'plants', 'academy', 'diags', 'fert', 'water', 'drip', 'fertigation', 'foliar', 'micro', 'compat', 'trees', 'convert'];
const picks = () => { const p = readStore('aqro-settings').picks; return Array.isArray(p) ? p.filter(k => PICKABLE.includes(k)).slice(0, MAX_PICKS) : []; };
// 2 təkrarlanan tapşırıqlar
const addDays = (date, n) => { const d = new Date(date + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const repeatDays = t => { const n = Number(t.every); return Number.isInteger(n) && n > 0 && n <= 365 ? n : 0; };
async function toggleTask(t) {
  const done = t.done ? '' : '1', next = { ...t, done, updatedAt: Date.now() };
  let add = null, drop = '';
  if (done && repeatDays(t) && !db.tasks.some(x => x.id === t.child)) {
    const from = t.date > today() ? t.date : today();
    add = clean('tasks', { date: addDays(from, repeatDays(t)), field: t.field, text: t.text, every: t.every, done: '' });
    next.child = add.id;
  } else if (!done && db.tasks.some(x => x.id === t.child && !x.done)) { drop = t.child; next.child = ''; }
  await DB.tx(['tasks'], 'readwrite', tx => { const o = tx.objectStore('tasks'); o.put(next); if (add) o.put(add); if (drop) o.delete(drop); });
  return add;
}
// 3 aylıq qrafik
const MONTHS = ['Yan','Fev','Mar','Apr','May','İyn','İyl','Avq','Sen','Okt','Noy','Dek'];
function monthChart(notes) {
  const rows = MONTHS.map((name, i) => {
    const mine = notes.filter(n => Number(n.date.slice(5, 7)) === i + 1);
    return { name, spent: mine.reduce((a, n) => a + (+n.cost || 0), 0), earned: mine.reduce((a, n) => a + (n.type === 'Məhsul' ? +n.income || 0 : 0), 0) };
  }).filter(r => r.spent > 0 || r.earned > 0);
  if (!rows.length) return '<div class="empty">Bu il üçün məbləğ yazılmayıb.</div>';
  const max = Math.max(...rows.flatMap(r => [r.spent, r.earned]));
  const bar = (r, key, label) => `<div class="mbar ${key}" title="${r.name}: ${label} ${fmt(r[key])} AZN"><i><u style="width:${(r[key] / max * 100).toFixed(1)}%"></u></i><b>${fmt(r[key])}</b></div>`;
  return `<div class="card chart"><p class="legend"><span class="spent">Xərc</span><span class="earned">Gəlir</span><small>AZN</small></p>${rows.map(r => `<div class="mrow"><span>${r.name}</span><div>${bar(r, 'spent', 'xərc')}${bar(r, 'earned', 'gəlir')}</div></div>`).join('')}</div>`;
}
// 4 sahələrin müqayisəsi
function compareFields(notes) {
  const names = [...new Set(notes.map(n => n.field))];
  const rows = names.map(name => {
    const mine = notes.filter(n => n.field === name), match = db.fields.filter(f => f.name === name);
    const spent = mine.reduce((a, n) => a + (+n.cost || 0), 0), earned = mine.reduce((a, n) => a + (n.type === 'Məhsul' ? +n.income || 0 : 0), 0);
    const area = match.length === 1 ? +match[0].area : 0;
    return { name, spent, earned, net: earned - spent, area };
  }).filter(r => r.spent || r.earned).sort((a, b) => b.net - a.net);
  if (!rows.length) return '<div class="empty">Bu il üçün məbləğ yazılmayıb.</div>';
  return rows.map(r => `<div class="card cmp"><h2>${esc(r.name || 'Adsız')}</h2><dl><div><dt>Xərc</dt><dd>${fmt(r.spent)}</dd></div><div><dt>Gəlir</dt><dd>${fmt(r.earned)}</dd></div><div><dt>Fərq</dt><dd class="${r.net < 0 ? 'neg' : ''}">${fmt(r.net)}</dd></div></dl><p class="muted">AZN${r.area > 0 ? ` · 1 hektara fərq: ${fmt(r.net / r.area)} AZN` : ''}</p></div>`).join('');
}
let fieldId = '', weatherPlace = null, weatherRun = 0;
const dueTasks = () => db.tasks.filter(t => !t.done && t.date <= today()).sort((a, b) => a.date.localeCompare(b.date));
const taskRow = t => `<div class="line task${t.done ? ' done' : ''}"><button type="button" class="tick" data-task="${esc(t.id)}" aria-label="${t.done ? 'Geri qaytar' : 'Yerinə yetirildi'}">${t.done ? '✓' : ''}</button><span><b>${esc(t.text)}</b><small>${esc(t.date)}${t.field ? ' · ' + esc(t.field) : ''}${!t.done && t.date < today() ? L(' · gecikib', ' · просрочено') : ''}${repeatDays(t) ? L(' · hər ' + repeatDays(t) + ' gündən bir', ' · каждые ' + repeatDays(t) + ' дн.') : ''}</small></span>${t.done ? `<button type="button" class="tolog" data-log="${esc(t.id)}">${L('Jurnala yaz', 'В журнал')}</button>` : ''}</div>`;
async function getForecast(lat, lon) {
  const url = `https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}`;
  let old = null;
  try { old = JSON.parse(localStorage.getItem('aqro-weather') || 'null'); } catch (e) {}
  if (old && old.url === url && Date.now() < old.expires) return old;
  try {
    const r = await fetch(url);
    if (!r.ok) throw new Error(r.status);
    const json = await r.json();
    const fresh = { url, at: Date.now(), expires: Date.parse(r.headers.get('Expires')) || Date.now() + 3600000, series: json.properties.timeseries };
    try { localStorage.setItem('aqro-weather', JSON.stringify(fresh)); } catch (e) {}
    return fresh;
  } catch (e) {
    if (old && old.url === url) return { ...old, stale: true };
    throw e;
  }
}
// ---------- ana səhifədə avtomatik hava ----------
const WXKEY = 'aqro-weather-home';
// mode: '' hələ seçilməyib, 'gps', 'place', 'off'
const homeWeather = () => { const c = readStore(WXKEY); return ['gps', 'place', 'off'].includes(c.mode) ? c : { mode: '' }; };
const validPlace = p => Array.isArray(p) && typeof p[0] === 'string' && Number.isFinite(p[1]) && Number.isFinite(p[2]) && Math.abs(p[1]) <= 90 && Math.abs(p[2]) <= 180;
const placeFromGps = pos => {
  // təxminən 1 km-ə yuvarlaqlaşdırılır: proqnoz üçün kifayətdir və dəqiq ünvan göndərilmir
  const lat = +pos.coords.latitude.toFixed(2), lon = +pos.coords.longitude.toFixed(2), near = nearPlace(lat, lon, PLACES);
  return [near ? `Olduğunuz yer (${near} yaxınlığı)` : `Olduğunuz yer (${lat}, ${lon})`, lat, lon];
};
const gpsPosition = () => new Promise((ok, no) => navigator.geolocation ? navigator.geolocation.getCurrentPosition(ok, no, { enableHighAccuracy: false, timeout: 12000, maximumAge: 600000 }) : no(new Error('nogps')));
async function gpsAllowed() {
  try { return (await navigator.permissions.query({ name: 'geolocation' })).state; } catch (e) { return 'unknown'; }
}
let homeRun = 0, homeAsked = 0;
function weatherCard() {
  const c = homeWeather();
  if (c.mode === 'off') return '';
  if (!WEB) return `<a class="line gap" href="#weather"><i>${svg('weather')}</i><span><b>${L('Hava proqnozu', 'Прогноз погоды')}</b><small>${L('Avtomatik hava veb versiyada görünür', 'Автопрогноз работает в веб-версии')}</small></span><em>›</em></a>`;
  return `<div id="homewx" class="homewx"><div class="wxbox"><b>${L('Hava proqnozu', 'Прогноз погоды')}</b><p>${L('Yüklənir...', 'Загрузка...')}</p></div></div>`;
}
const wxMessage = (title, text, button) => `<div class="wxbox"><b>${title}</b><p>${text}</p>${button ? '<button type="button" id="wxgps">📍 Yerimə görə göstər</button>' : ''}<a href="#settings">Yeri ayarlarda seç</a></div>`;
async function fillHomeWeather(askNow) {
  const box = document.getElementById('homewx'), run = ++homeRun;
  if (!box) return;
  const live = () => run === homeRun && box.isConnected;
  const set = html => { box.innerHTML = html; const b = box.querySelector('#wxgps'); if (b) b.onclick = () => fillHomeWeather(true); };
  const c = homeWeather();
  let place = c.mode === 'place' && validPlace(c.place) ? c.place : null, old = '';
  if (!place) {
    const permission = askNow ? 'granted' : await gpsAllowed();
    if (!live()) return;
    // icazə pəncərəsi yalnız düyməyə basanda açılır; icazə verildikdən sonra hər şey avtomatikdir
    if (askNow || permission === 'granted' || (permission === 'unknown' && c.mode === 'gps' && Date.now() - homeAsked > 600000)) {
      homeAsked = Date.now();
      try {
        place = placeFromGps(await gpsPosition());
        writeStore(WXKEY, { mode: 'gps', place });
      } catch (e) {
        if (!live()) return;
        if (validPlace(c.place)) { place = c.place; old = 'Yeriniz indi təyin olunmadı. Son bilinən yer göstərilir.'; }
        else return set(wxMessage('Yeriniz təyin olunmadı', e.code === 1 ? 'Brauzer ayarlarında bu sayta yer icazəsi verin.' : 'GPS-i yandırıb yenidən cəhd edin.', true));
      }
      if (!live()) return;
    } else if (c.mode === 'gps' && validPlace(c.place)) { place = c.place; old = 'Son bilinən yer göstərilir.'; }
    else return set(wxMessage('Hava proqnozu', permission === 'denied' ? 'Yer icazəsi bağlıdır. Brauzer ayarlarından açın və ya yeri özünüz seçin.' : 'Yerinizə bir dəfə icazə verin, sonra hava hər açılışda avtomatik görünəcək.', true));
  }
  try {
    const [name, lat, lon] = place, f = await getForecast(lat, lon);
    if (!live()) return;
    const days = dailyForecast(f.series.filter(x => Date.parse(x.time) >= Date.now() - 3600000)).slice(0, 4);
    if (!days.length) throw new Error('empty');
    const now = nowWeather(f.series, Date.now()), first = days[0], alerts = [...new Set(days.slice(0, 2).flatMap(d => dayWarnings(d)))].slice(0, 3);
    const dayName = d => ['B.', 'B.e.', 'Ç.a.', 'Ç.', 'C.a.', 'C.', 'Ş.'][new Date(d + 'T12:00:00').getDay()];
    set(`<a class="wxcard" href="#weather">
      <span class="wxplace">📍 ${esc(name)}</span>
      <span class="wxnow"><i>${weatherIcon(now ? now.code : first.code)}</i><b>${now ? Math.round(now.temp) + '°' : Math.round(first.max) + '°'}</b><span>${now ? `Külək ${fmt(now.wind)} m/s · rütubət ${Math.round(now.humidity)}%` : 'Hazırkı saat üçün məlumat yoxdur'}<br>${first.date === today() ? 'Bu gün qalan saatlar' : esc(first.date)}: ${Math.round(first.min)}°…${Math.round(first.max)}°, yağıntı ${fmt(first.rain)} mm</span></span>
      <span class="wxdays">${days.slice(1).map(d => `<span><small>${dayName(d.date)}</small><i>${weatherIcon(d.code)}</i><b>${Math.round(d.max)}° <small>${Math.round(d.min)}°</small></b></span>`).join('')}</span>
      ${alerts.map(t => `<span class="wxalert">⚠ ${t}</span>`).join('')}
    </a>
    ${f.stale || old ? `<p class="warn">${f.stale ? 'Yeni proqnoz alınmadı, köhnə məlumat göstərilir. ' : ''}${old}</p>` : ''}
    <p class="muted wxsource">Model proqnozudur, faktiki hava fərqlənə bilər. Yüklənib: ${esc(new Date(f.at).toLocaleString('en-GB', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }))} · <a href="https://api.met.no/" target="_blank" rel="noopener">MET Norway</a>, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a></p>`);
  } catch (e) {
    if (live()) { set('<div class="wxbox"><b>Proqnoz alınmadı</b><p>İnterneti yoxlayın.</p><button type="button" id="wxretry">Yenidən cəhd et</button></div>'); box.querySelector('#wxretry').onclick = () => fillHomeWeather(false); }
  }
}
// tətbiqə qayıdanda ana səhifədəki hava yenilənir
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') fillHomeWeather(false); });
async function showForecast(place) {
  const box = document.getElementById('forecast'), run = ++weatherRun;
  if (!box) return;
  const [name, lat, lon] = place;
  const link = `<a class="line gap" href="https://www.yr.no/en/forecast/daily-table/${lat.toFixed(4)},${lon.toFixed(4)}" target="_blank" rel="noopener"><i>${svg('weather')}</i><span><b>${esc(name)}: proqnozu yr.no saytında aç</b><small>İngilis dilində, internet lazımdır</small></span><em>›</em></a>`;
  if (!WEB) { box.innerHTML = link + '<p class="muted">Claude səhifəsi canlı hava məlumatını özü yükləyə bilmir. Tətbiqin veb versiyasında proqnoz burada göstərilir.</p>'; return; }
  box.innerHTML = '<div class="empty">Proqnoz yüklənir...</div>';
  try {
    const f = await getForecast(lat, lon);
    if (run !== weatherRun || !box.isConnected) return;
    const days = dailyForecast(f.series.filter(x => Date.parse(x.time) >= Date.now() - 3600000)).slice(0, 7);
    if (!days.length) throw new Error('empty');
    box.innerHTML = `<h2 class="place">${esc(name)}</h2>${f.stale ? '<p class="warn">Yeni məlumat alınmadı. Aşağıdakı proqnoz köhnədir.</p>' : ''}<p class="muted">Yüklənib: ${esc(new Date(f.at).toLocaleString('en-GB'))}</p>` +
      days.map((x, i) => {
        const w = dayWarnings(x);
        return `<div class="card day"><div class="wx"><span>${weatherIcon(x.code)}</span><div><b>${i === 0 && x.date === today() ? 'Bu gün (qalan saatlar)' : esc(x.date)}</b><small>Yağıntı ${fmt(x.rain)} mm · külək ən çox ${fmt(x.wind)} m/s</small></div><strong>${Math.round(x.max)}°<small>${Math.round(x.min)}°</small></strong></div>${w.map(t => `<p class="alert">${t}</p>`).join('')}</div>`;
      }).join('') +
      `<p class="muted">Məlumat: <a href="https://api.met.no/" target="_blank" rel="noopener">MET Norway</a>, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>. Gündəlik göstəricilər və xəbərdarlıqlar Aqrobilgi tərəfindən sadə qaydalarla hesablanıb. Bunlar rəsmi xəbərdarlıq deyil və dolu proqnozlaşdırılmır. Uzaq günlərdə dəqiqlik azalır; son sutka natamam ola bilər.</p>` + link;
  } catch (e) {
    if (run === weatherRun && box.isConnected) box.innerHTML = '<div class="empty"><b>Proqnoz alınmadı</b>İnterneti yoxlayıb yenidən cəhd edin.</div>' + link;
  }
}
const BASICS = [
  ['pH 5,0 olan torpaq necədir?', ['Turş', 'Neytral', 'Qələvi'], 0, 'pH 7-dən aşağıdırsa, mühit turşdur.'],
  ['100 kq karbamiddə (46-0-0) təxminən nə qədər azot var?', ['23 kq', '46 kq', '92 kq'], 1, '46% o deməkdir ki, 100 kq gübrədə 46 kq N var.'],
  ['1 hektara 1 mm su neçə kubmetrdir?', ['1 m³', '10 m³', '100 m³'], 1, '10 000 m² × 0,001 m = 10 m³.'],
  ['EC göstəricisi torpaqda əsasən nəyi qiymətləndirmək üçündür?', ['Duzluluğu', 'Rəngi', 'Temperaturu'], 0, 'Elektrik keçiriciliyi həll olmuş duzların miqdarı ilə əlaqəlidir.'],
  ['Dəmir çatışmazlığında damarlararası saralma adətən əvvəl harada görünür?', ['Cavan yarpaqlarda', 'Ən qoca yarpaqlarda', 'Yalnız köklərdə'], 0, 'Dəmir bitkidə zəif hərəkət edir. Oxşar əlamətlərin başqa səbəbi də ola bilər.'],
  ['Azot çatışmazlığında saralma adətən əvvəl harada başlayır?', ['Uc zoğlarda', 'Aşağıdakı qoca yarpaqlarda', 'Çiçəklərdə'], 1, 'Azot qoca yarpaqlardan cavan hissələrə daşına bilir.'],
  ['Torpaq analizi üçün nümunəni necə götürmək daha düzgündür?', ['Bir nöqtədən', 'Oxşar sahənin bir neçə nöqtəsindən götürüb qarışdırmaq', 'Yalnız yol kənarından'], 1, 'Qarışıq nümunə sahəni daha yaxşı təmsil edir. Dərinlik üçün laboratoriya təlimatına baxın.'],
  ['Kalsium nitratı hansı gübrə ilə eyni qatı ana məhlulda qarışdırmaq olmaz?', ['Maqnezium sulfat', 'Kalium nitrat', 'Heç biri ilə problem yoxdur'], 0, 'Kalsium sulfatla az həll olan çöküntü yarada bilər.']
];
const TOPICS = {
  'Əsaslar': BASICS,
  'Suvarma': [
    ['ET₀ nəyi göstərir?', ['İstinad bitki örtüyünün buxarlanma-transpirasiyasını', 'Torpağın pH-ını', 'Yağıntının duzluluğunu'], 0, 'ET₀ hava şəraitinə görə istinad su sərfini ifadə edir.'],
    ['Bitkinin su sərfi ETc adətən necə hesablanır?', ['ET₀ + pH', 'ET₀ × Kc', 'Kc ÷ sahə'], 1, 'Kc bitkinin növünü və inkişaf mərhələsini nəzərə alan əmsaldır.'],
    ['2 hektara 5 mm su neçə kubmetrdir?', ['10 m³', '100 m³', '1000 m³'], 1, '2 ha × 5 mm × 10 = 100 m³.'],
    ['Eyni şəraitdə qumlu torpaq gilli torpaqla müqayisədə adətən necədir?', ['Daha az su saxlayır', 'Daha çox su saxlayır', 'Heç su keçirmir'], 0, 'Ona görə qumlu torpaqda daha tez-tez və kiçik normalarla suvarma tələb oluna bilər.'],
    ['Damcı sistemində tıxanmanın qarşısını almaq üçün nə vacibdir?', ['Filtrləmə və sistemin yuyulması', 'Təzyiqi nəzarətsiz artırmaq', 'Damcıladıcıları bağlamaq'], 0, 'Filtr suyun keyfiyyətinə uyğun seçilməli və təmizlənməlidir.']
  ],
  'Təhlükəsizlik': [
    ['Preparatdan istifadədən əvvəl ilk növbədə nə edilməlidir?', ['Etiketi oxumaq', 'Dozanı iki dəfə artırmaq', 'Başqa preparatla yoxlamadan qarışdırmaq'], 0, 'Etiketdə istifadə sahəsi, norma və təhlükəsizlik tələbləri göstərilir.'],
    ['Son dərmanlama ilə yığım arasında gözlənilməli müddət haradan götürülür?', ['Təxminlə', 'Preparatın etiketindən və rəsmi tələblərdən', 'Meyvənin rəngindən'], 1, 'Gözləmə müddəti preparat və bitkiyə görə dəyişir.'],
    ['Boş pestisid qabı ilə nə etmək olmaz?', ['İçməli su və ya qida üçün istifadə etmək', 'Qaydaya uyğun təhvil vermək', 'Uşaqlardan uzaq saxlamaq'], 0, 'Boş qab yenidən qida və ya su üçün işlədilməməlidir.'],
    ['Pestisid zəhərlənməsi şübhəsi olanda nə edilməlidir?', ['Sabahı gözləmək', 'Dərhal 103-ə zəng edib etiketi həkimə göstərmək', 'İşə davam etmək'], 1, 'Təcili tibbi yardım vacibdir.'],
    ['Eyni təsir mexanizmli preparatı dalbadal təkrar etmək nəyə səbəb ola bilər?', ['Davamlılığın (rezistentliyin) yaranmasına', 'Torpaq sahəsinin artmasına', 'Suvarma ehtiyacının yox olmasına'], 0, 'Təsir mexanizmlərinin düzgün növbələnməsi davamlılıq riskini azaltmağa kömək edir.']
  ]
};
let quiz = null, searchText = '';
const readStore = key => { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch (e) { return {}; } };
const writeStore = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; } };
const hostTheme = document.documentElement.getAttribute('data-theme');
let themed = false;
function applySettings() {
  const c = readStore('aqro-settings'), root = document.documentElement;
  if (c.theme === 'light' || c.theme === 'dark') { root.setAttribute('data-theme', c.theme); themed = true; }
  else if (themed) { hostTheme ? root.setAttribute('data-theme', hostTheme) : root.removeAttribute('data-theme'); themed = false; }
  root.classList.toggle('big', !!c.big);
  paintNav();
}
function fieldReport(f) {
  const mine = rows => rows.filter(x => x.field === f.name).sort((a, b) => a.date.localeCompare(b.date));
  const notes = mine(db.notes), soil = mine(db.soil).pop();
  const total = key => fmt(notes.reduce((a, n) => a + (+n[key] || 0), 0));
  const ring = PEYK.parseRing(f.ring), history = PEYK.parseHistory(f.ndvi);
  // hər göstəricinin ən son nəticəsi
  const latest = PEYK.indexKeys().map(k => history.filter(h => h.ix === k).pop()).filter(Boolean);
  const sat = [ring ? `Nişanlanmış sərhəd: təxminən ${fmt3(PEYK.measure(ring).area / 1e4)} ha (kadastr ölçməsi deyil)` : '', ...latest.map(h => `Son hesablanmış ${PEYK.indexName(h.ix)} (görüntü ${h.date}): orta ${fmt3(h.mean)}. Diaqnoz deyil.`)].filter(Boolean);
  return [`AQROBİLGİ · SAHƏ HESABATI (${today()})`, `Sahə: ${f.name}`, `Bitki: ${f.crop}${f.variety ? ', sort: ' + f.variety : ''}${f.rootstock ? ', calaqaltı: ' + f.rootstock : ''}`,
    `Ölçü: ${f.area} ha${f.trees ? ', ağac: ' + f.trees : ''}`, ...sat, `Cəmi xərc: ${total('cost')} AZN`, `Yığılan məhsul: ${total('qty')} kq`, `Satış gəliri: ${total('income')} AZN`,
    soil ? `Son torpaq analizi (${soil.date}): pH ${soil.ph}; EC ${soil.ec || '-'}; N ${soil.n || '-'}, P ${soil.p || '-'}, K ${soil.k || '-'} ${soil.unit || ''}` : 'Torpaq analizi: yoxdur',
    '', 'İşlər:', ...(notes.length ? notes.map(n => `${n.date} · ${n.type}: ${n.text}`) : ['Qeyd yoxdur'])].join('\n');
}
// 2) ümumi axtarış
function findAll(text) {
  const q = text.trim().toLocaleLowerCase('az');
  if (q.length < 2) return [];
  const hit = (...parts) => parts.join(' ').toLocaleLowerCase('az').includes(q);
  return [
    ...Object.keys(NAMES).filter(k => !['field'].includes(k) && hit(NAMES[k])).map(k => ({ page: k, icon: k, title: NAMES[k], sub: 'Bölmə' })),
    ...db.fields.filter(f => hit(f.name, f.crop, f.variety, f.rootstock)).map(f => ({ page: 'field', id: f.id, icon: 'fields', title: f.name, sub: 'Sahə · ' + f.crop })),
    ...db.notes.filter(n => hit(n.date, n.field, n.type, n.text)).map(n => ({ page: 'notes', icon: 'notes', title: n.type + ' · ' + n.field, sub: n.date + ' · ' + n.text })),
    ...db.tasks.filter(t => hit(t.date, t.field, t.text)).map(t => ({ page: 'tasks', icon: 'tasks', title: t.text, sub: 'Tapşırıq · ' + t.date })),
    ...db.soil.filter(x => hit(x.date, x.field, x.npk)).map(x => ({ page: 'soil', icon: 'soil', title: x.field, sub: 'Torpaq analizi · ' + x.date })),
    ...db.plants.filter(x => hit(x.name, x.latin, x.group, x.info)).map(x => ({ page: 'plants', icon: 'plants', title: x.name, sub: 'Bitki · ' + x.latin })),
    ...db.stock.filter(x => hit(x.name, x.kind)).map(x => ({ page: 'stock', icon: 'stock', title: x.name, sub: 'Anbar · ' + x.qty + ' ' + x.unit })),
    ...db.passports.filter(t => hit(treeCode(t), fieldNameOf(t), t.variety, t.note)).slice(0, 10).map(t => ({ page: 'passport', tree: t.id, icon: 'orchard', title: 'Ağac ' + treeCode(t), sub: fieldNameOf(t) + (t.variety ? ' · ' + t.variety : '') })),
    ...db.diags.filter(x => hit(x.date, x.plant, x.field, x.text)).map(x => ({ page: 'diags', icon: 'diags', title: x.plant || 'Diaqnoz', sub: 'Diaqnoz · ' + x.date }))
  ].slice(0, 40);
}

// ---------- peyk modulu ilə tətbiq arasında körpü ----------
let peykField = '';
const fieldById = id => db.fields.find(f => f.id === id);
async function putField(record) { await DB.put('fields', record); await load(); }
const peykBridge = {
  all: () => db.fields.map(f => ({ id: f.id, name: f.name, area: f.area })),
  list: () => db.fields.map(f => ({ id: f.id, name: f.name, ring: PEYK.parseRing(f.ring), history: PEYK.parseHistory(f.ndvi) })).filter(f => f.ring),
  async save({ id, name, ring, ha, gps, useArea }) {
    const old = id ? fieldById(id) : null;
    if (id && !old) throw new Error('missing');
    const text = JSON.stringify(ring), moved = !old || old.ring !== text;
    const record = clean('fields', { ...(old || { name, crop: '' }), ring: text, ndvi: moved ? '' : old.ndvi, gps: moved || !old.gps ? gps : old.gps, area: useArea ? ha : old.area, updatedAt: Date.now() });
    await putField(record);
    return record.id;
  },
  async removeBoundary(id) { const f = fieldById(id); if (f) await putField(clean('fields', { ...f, ring: '', ndvi: '', updatedAt: Date.now() })); },
  async history(id, entries) {
    const f = fieldById(id); if (!f) return;
    const list = [...PEYK.parseHistory(f.ndvi).filter(h => !entries.some(n => n.date === h.date && n.ix === h.ix)), ...entries].sort((a, b) => a.date.localeCompare(b.date)).slice(-480);
    await putField(clean('fields', { ...f, ndvi: JSON.stringify(list), updatedAt: Date.now() }));
  },
  async journal(name, text) {
    if (db.notes.some(n => n.field === name && n.text === text)) return false;
    await DB.put('notes', clean('notes', { date: today(), field: name, type: 'Aqronom qeydi', text })); await load();
    return true;
  },
  saveFile: (name, text) => saveFile(name, text),
  toast
};
const pages = {
  market() {
    view.innerHTML = '<div id="marketroot"></div>';
    MARKET.mount(document.getElementById('marketroot'), { toast });
  },
  peyk() {
    view.innerHTML = '<h1>Peyk və ölçmə</h1><p class="muted">Sahənizi ölçün və sərhədini yadda saxlayın.</p>' +
      (WEB ? '' : '<div class="card remind"><h2>Peyk görüntüsü burada işləmir</h2><p>Claude linki kənar peyk serverlərinə qoşula bilmir. Burada künc koordinatları ilə ölçmək və sərhədi saxlamaq olar. Peyk görüntüsü, GPS və NDVI veb versiyadadır.</p></div>') + '<div id="peykroot" class="peyk"></div>';
    const focus = peykField; peykField = '';
    PEYK.mount(document.getElementById('peykroot'), peykBridge, WEB, focus);
  },
  home() {
    const hour = new Date().getHours();
    const hello = hour < 5 ? L('Gecəniz xeyir', 'Доброй ночи') : hour < 12 ? L('Sabahınız xeyir', 'Доброе утро') : hour < 18 ? L('Günortanız xeyir', 'Добрый день') : L('Axşamınız xeyir', 'Добрый вечер');
    const month = ['yanvar','fevral','mart','aprel','may','iyun','iyul','avqust','sentyabr','oktyabr','noyabr','dekabr'][new Date().getMonth()];
    const monthRu = ['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'][new Date().getMonth()];
    const open = db.plans.filter(p => !p.done).sort((a, b) => a.date.localeCompare(b.date));
    const next = open[0];
    const task = next
      ? `<a class="today" href="#calendar"><i>${svg('water')}</i><span><small>${next.date < today() ? L('Vaxtı keçmiş suvarma', 'Просроченный полив') : next.date === today() ? L('Bu gün suvarma', 'Полив сегодня') : L('Növbəti suvarma', 'Следующий полив')}</small><b>${esc(next.field)}</b><small>${esc(next.date)}${next.m3 ? ' · ' + esc(next.m3) + ' m³' : ''}</small></span><em>›</em></a>`
      : `<a class="today" href="${db.fields.length ? '#calendar' : '#fields'}"><i>${svg(db.fields.length ? 'calendar' : 'fields')}</i><span><small>${L('Başlayaq', 'Начнём')}</small><b>${db.fields.length ? L('Suvarma planı yaradın', 'Создайте план полива') : L('İlk sahənizi əlavə edin', 'Добавьте первый участок')}</b><small>${db.fields.length ? L('Tarixləri bir dəfəyə planlaşdırın', 'Запланируйте все даты сразу') : L('Hektar, bitki və sort', 'Гектары, культура и сорт')}</small></span><em>›</em></a>`;
    const last = db.notes.slice(-3).reverse();
    view.innerHTML = `<div class="hello"><small>${new Date().getDate()} ${L(month, monthRu)}</small><h1 class="plain">${hello}${readStore('aqro-settings').name ? ', ' + esc(readStore('aqro-settings').name) : ''} 👋</h1></div>
    ${weatherCard()}
    <a class="today market-card" href="#market"><i>${svg('market')}</i><span><b>AgroMarket</b><small>${L('Alın, satın, birbaşa danışın', 'Покупайте и продавайте напрямую')}</small></span><em>›</em></a>
    <a class="searchbar" href="#search">${svg('search')}<span>${L('Sahə, qeyd və ya alət axtar', 'Поиск участков, записей, разделов')}</span></a>
    <section class="hero"><svg class="land" viewBox="0 0 400 160" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><circle class="halo" cx="326" cy="42" r="34" fill="#ffd84d" opacity=".28"/><circle cx="326" cy="42" r="21" fill="#ffd84d"/><g transform="translate(235 38) scale(0.9)"><path class="cloud" d="M8 20a10 10 0 0 1 2-19 15 15 0 0 1 28-1 11 11 0 0 1 6 20z" fill="#fff" opacity=".85"/></g><g transform="translate(130 48) scale(0.6)"><path class="cloud two" d="M8 20a10 10 0 0 1 2-19 15 15 0 0 1 28-1 11 11 0 0 1 6 20z" fill="#fff" opacity=".85"/></g><path d="M0 104Q90 58 190 94T400 78V160H0Z" fill="#59c26a"/><path d="M0 124Q130 86 250 118T400 112V160H0Z" fill="#2f9a50"/><path d="M0 144Q120 114 230 136T400 134V160H0Z" fill="#1d7540"/><g class="furrow" fill="none" stroke="#d8f77a" stroke-width="2.5" stroke-dasharray="7 9" opacity=".75"><path d="M205 133Q160 145 70 162M220 135Q200 148 165 162M236 136Q240 150 250 162M252 135Q285 148 335 162"/></g><g transform="translate(34 136) scale(1)"><g class="sway" style="animation-delay:-0s"><path d="M0 0V-26" stroke="#c8f7a8" stroke-width="3" fill="none"/><path d="M0-14C-14-14-18-24-18-29C-6-29 0-23 0-14ZM0-22C0-34 9-39 19-39C19-28 11-22 0-22Z" fill="#a6ec6e"/></g></g><g transform="translate(62 142) scale(0.7)"><g class="sway" style="animation-delay:-1.2s"><path d="M0 0V-26" stroke="#c8f7a8" stroke-width="3" fill="none"/><path d="M0-14C-14-14-18-24-18-29C-6-29 0-23 0-14ZM0-22C0-34 9-39 19-39C19-28 11-22 0-22Z" fill="#a6ec6e"/></g></g><g transform="translate(366 138) scale(0.95)"><g class="sway" style="animation-delay:-0.6s"><path d="M0 0V-26" stroke="#c8f7a8" stroke-width="3" fill="none"/><path d="M0-14C-14-14-18-24-18-29C-6-29 0-23 0-14ZM0-22C0-34 9-39 19-39C19-28 11-22 0-22Z" fill="#a6ec6e"/></g></g><g transform="translate(338 134) scale(0.65)"><g class="sway" style="animation-delay:-1.8s"><path d="M0 0V-26" stroke="#c8f7a8" stroke-width="3" fill="none"/><path d="M0-14C-14-14-18-24-18-29C-6-29 0-23 0-14ZM0-22C0-34 9-39 19-39C19-28 11-22 0-22Z" fill="#a6ec6e"/></g></g></svg><div class="htext"><p>Aqrobilgi</p><h2>${L('Təsərrüfatınız ovcunuzun içində', 'Ваше хозяйство на ладони')}</h2></div></section>
    <div class="stats"><a href="#fields"><b>${db.fields.length}</b><span>${L('Sahə', 'Участки')}</span></a><a href="#fields"><b>${fmt(db.fields.reduce((s, f) => s + (+f.area || 0), 0))}</b><span>${L('Hektar', 'Гектары')}</span></a><a href="#calendar"><b>${open.length}</b><span>${L('Açıq plan', 'Планы')}</span></a></div>
    ${installCard()}
    ${!db.fields.length && !readStore('aqro-guide').hidden ? `<div class="card welcome"><h2>${L('İlk dəfədir?', 'Вы здесь впервые?')}</h2><p>${L('Proqramdan 5 addımda necə istifadə edəcəyinizə baxın.', 'Посмотрите, как пользоваться приложением, за 5 шагов.')}</p><a class="go" href="#guide">${L('Bələdçini aç', 'Открыть инструкцию')}</a><button type="button" class="sec" id="hideguide">${L('Gizlət', 'Скрыть')}</button></div>` : ''}
    ${backupDue() ? `<div class="card remind"><h2>${L('Ehtiyat nüsxə götürün', 'Сделайте резервную копию')}</h2><p>${L('Son 14 gündə nüsxə qeydə alınmayıb. Məlumatlar yalnız bu brauzerdədir.', 'За последние 14 дней копия не отмечена. Данные хранятся только в этом браузере.')}</p><a class="go" href="#data">${L('Nüsxə götür', 'Сделать копию')}</a><button type="button" class="sec" id="snooze">${L('3 gün sonra xatırlat', 'Напомнить через 3 дня')}</button></div>` : ''}
    ${task}
    ${picks().length ? head(L('Qısayollarım', 'Мои ярлыки'), 'shortcuts', L('Dəyiş', 'Изменить')) + '<div class="apps card">' + picks().map(app).join('') + '</div>' : `<a class="line gap" href="#shortcuts"><i>${svg('shortcuts')}</i><span><b>${L('Qısayollarınızı seçin', 'Выберите ярлыки')}</b><small>${L('Əsas səhifəni özünüzə uyğunlaşdırın', 'Настройте главную под себя')}</small></span><em>›</em></a>`}
    ${lowStock().length ? `<a class="line gap low" href="#stock"><i>${svg('stock')}</i><span><b>${L('Anbarda az qalıb', 'Мало на складе')}: ${lowStock().length}</b><small>${esc(lowStock().map(x => x.name).join(', '))}</small></span><em>›</em></a>` : ''}
    ${head(L('Bugünkü işlər', 'Дела на сегодня'), 'tasks', L('Hamısı', 'Все'))}
    ${dueTasks().length ? '<div class="lines">' + dueTasks().slice(0, 4).map(taskRow).join('') + '</div>' : `<a class="line" href="#tasks"><i>${svg('tasks')}</i><span><b>${L('Bu gün üçün iş yoxdur', 'На сегодня дел нет')}</b><small>${L('Tapşırıq əlavə edin', 'Добавьте задачу')}</small></span><em>›</em></a>`}
    <a class="line gap" href="#month"><i>${svg('month')}</i><span><b>${L('İş təqvimi', 'Календарь работ')}</b><small>${L('Aya bir baxışda', 'Весь месяц сразу')}</small></span><em>›</em></a>
    ${head(L('Süni intellekt', 'Искусственный интеллект'))}
    <div class="ai-cards"><a class="ai-card violet" href="#ai">${ART.chat}<b>${L('AI Aqronom', 'AI Агроном')}</b><small>${L('Sualınızı yazın', 'Задайте вопрос')}</small></a><a class="ai-card coral" href="#diag">${ART.scan}<b>${L('Foto diaqnoz', 'Фотодиагностика')}</b><small>${L('Bitkini yoxlayın', 'Проверьте растение')}</small></a></div>
    ${readStore('aqro-settings').simple ? '' : `
    ${head(L('Hesablayıcılar', 'Калькуляторы'), 'tools', L('Hamısı', 'Все'))}
    <div class="apps">${CALCS.map(app).join('')}</div>
    ${head(L('Təsərrüfatım', 'Моё хозяйство'), 'farm', L('Hamısı', 'Все'))}
    <div class="lines">${['fields', 'peyk', 'orchard', 'notes', 'stock', 'reports', 'academy'].map(row).join('')}</div>
    `}
    ${last.length ? head(L('Son qeydlər', 'Последние записи'), 'notes', L('Jurnal', 'Журнал')) + '<div class="lines">' + last.map(n => `<a class="line" href="#notes"><i>${svg('notes')}</i><span><b>${esc(n.type)} · ${esc(n.field)}</b><small>${esc(n.date)} · ${esc(n.text)}</small></span></a>`).join('') + '</div>' : ''}`;
    fillHomeWeather(false);
    const snooze = document.getElementById('snooze');
    if (snooze) snooze.onclick = () => { writeStore('aqro-backup', { ...readStore('aqro-backup'), snooze: Date.now() + 3 * 864e5 }); snooze.parentElement.remove(); };
    const hide = document.getElementById('hideguide');
    if (hide) hide.onclick = () => { writeStore('aqro-guide', { hidden: true }); hide.parentElement.remove(); };
  },
  diags() {
    view.innerHTML = '<h1>Diaqnoz tarixçəsi</h1><p class="muted">Saxlanmış AI nəticələri. Bunlar ehtimaldır, təsdiqlənmiş diaqnoz deyil. Fotolar saxlanılmır.</p>' +
      list('diags', x => `<h2>${esc(x.date)} · ${esc(x.plant || 'Bitki göstərilməyib')}</h2>${x.field ? `<p class="muted">${esc(x.field)}</p>` : ''}<details><summary>Nəticəni aç</summary><p class="answer">${esc(x.text)}</p></details>`);
  },
  reports() {
    const year = view.dataset.year || today().slice(0, 4);
    const years = [...new Set([today().slice(0, 4), ...db.notes.map(n => n.date.slice(0, 4)).filter(Boolean)])].sort().reverse();
    const notes = db.notes.filter(n => n.date.startsWith(year));
    const sum = (rows, key, val) => rows.reduce((m, n) => m.set(n[key], (m.get(n[key]) || 0) + val(n)), new Map());
    const bars = (map, unit) => {
      const rows = [...map].filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]), max = rows.length ? rows[0][1] : 1;
      return rows.length ? `<div class="card">${rows.map(([k, v]) => `<div class="bar"><div><span>${esc(k || 'Adsız')}</span><b>${fmt(v)} ${unit}</b></div><i><u style="width:${(v / max * 100).toFixed(1)}%"></u></i></div>`).join('')}</div>` : '<div class="empty">Bu il üçün məlumat yoxdur.</div>';
    };
    const cost = n => +n.cost || 0, crop = notes.filter(n => n.type === 'Məhsul'), kg = n => +n.qty || 0;
    const perField = sum(crop, 'field', kg);
    const yields = new Map([...perField].map(([name, total]) => {
      const match = db.fields.filter(f => f.name === name);
      return match.length === 1 && +match[0].area > 0 ? [name, total / 1000 / +match[0].area] : null;
    }).filter(Boolean));
    view.innerHTML = `<h1>Hesabatlar</h1><p class="muted">Jurnal qeydlərinizə əsasən. Hektara məhsuldarlıq sahənin ümumi hektarına bölünür.</p>
      <label>İl<select id="year">${years.map(y => `<option${y === year ? ' selected' : ''}>${esc(y)}</option>`).join('')}</select></label>
      <div class="stats flat"><a href="#notes"><b>${fmt(notes.reduce((a, n) => a + cost(n), 0))}</b><span>Xərc, AZN</span></a><a href="#notes"><b>${fmt(crop.reduce((a, n) => a + kg(n), 0))}</b><span>Məhsul, kq</span></a><a href="#notes"><b>${notes.length}</b><span>Qeyd</span></a></div>
      ${(() => { const spent = notes.reduce((a, n) => a + cost(n), 0), earned = crop.reduce((a, n) => a + (+n.income || 0), 0), net = earned - spent;
        return `<div class="card result"><div class="metrics"><div><span>Satış gəliri</span><b>${fmt(earned)} AZN</b></div><div><span>Gəlir minus yazılmış xərclər</span><b>${fmt(net)} AZN</b></div></div><p class="muted">Yalnız jurnala yazdığınız məbləğlər nəzərə alınır. Bu, mühasibat və ya vergi hesabatı deyil.</p></div>`; })()}
      <button type="button" class="sec" id="yearreport">İllik hesabatı mətn kimi hazırla</button><div id="yearbox"></div>
      ${head('Əvvəlki illə müqayisə')}${yearCompare(year)}
      ${head('Aylar üzrə xərc və gəlir')}${monthChart(notes)}
      ${head('Sahələrin müqayisəsi')}${compareFields(notes)}
      ${head('Xərc: iş növü üzrə')}${bars(sum(notes, 'type', cost), 'AZN')}
      ${head('Yığılan məhsul')}${bars(perField, 'kq')}${head('Məhsuldarlıq')}${bars(yields, 't/ha')}`;
    document.getElementById('yearreport').onclick = () => {
      const box = document.getElementById('yearbox'); copyBox(box, yearText(year));
      box.querySelector('.card').insertAdjacentHTML('beforeend', '<button type="button" class="sec" id="yearpdf">PDF kimi saxla</button>');
      document.getElementById('yearpdf').onclick = () => savePdf(`hesabat-${year}.pdf`, year + ' · illik hesabat', yearText(year));
    };
    document.getElementById('year').onchange = e => { view.dataset.year = e.target.value; route(); };
  },
  weather() {
    view.innerHTML = '<h1>Hava proqnozu</h1><p class="muted">Rayonu və ya GPS-i qeyd olunmuş sahəni seçin. Veb versiyada seçilən koordinat MET Norway xidmətinə göndərilir.</p>';
    const home = homeWeather(), mine = home.mode !== 'off' && validPlace(home.place) ? home.place : null;
    const options = [...(home.mode === 'gps' && mine ? [mine] : []), ...db.fields.map(f => [f.name, parseCoords(f.gps)]).filter(x => x[1]).map(x => [x[0], ...x[1]]), ...PLACES];
    if (!weatherPlace && mine) weatherPlace = mine;
    view.insertAdjacentHTML('beforeend', form(sel('place', 'Yer', options.map(x => x[0])) + '<label>və ya koordinat (enlik, uzunluq)<input name="coords" placeholder="40.4100, 49.8700"></label>', 'Proqnozu göstər') + '<div id="forecast"></div>');
    if (weatherPlace) { const i = options.findIndex(x => x[0] === weatherPlace[0]); if (i >= 0) view.querySelector('[name=place]').value = i; }
    onSubmit(v => {
      let place = options[v.place];
      if (v.coords.trim()) { const c = parseCoords(v.coords); if (!c) return toast('Koordinatı belə yazın: 40.41, 49.87'); place = ['Seçilmiş nöqtə', ...c]; }
      weatherPlace = place; showForecast(place);
    });
    if (weatherPlace) showForecast(weatherPlace);
  },
  tasks() {
    view.innerHTML = `<h1>${L('Tapşırıqlar', 'Задачи')}</h1><p class="muted">${L('Görüləcək işlər ana səhifədə vaxtı çatanda görünür. Telefon bildirişi göndərilmir.', 'Задачи появляются на главной, когда наступает срок. Уведомления на телефон не отправляются.')}</p>` +
      form(inp('text',L('Nə etmək lazımdır', 'Что нужно сделать'),'text') + inp('date',L('Tarix', 'Дата'),'date',today()) + inp('field',L('Sahə', 'Участок'),'text','',false).replace('<input', '<input list="fieldnames"') + fieldHints() + inp('every',L('Neçə gündən bir təkrarlansın? (boşdursa, bir dəfəlik)', 'Повторять каждые сколько дней? (пусто — один раз)'),'number','',false).replace('step="any" min="0" inputmode="decimal"','step="1" min="1" max="365" inputmode="numeric"'), L('Əlavə et', 'Добавить')) +
      (db.tasks.length ? '<div class="lines">' + db.tasks.slice().sort((a, b) => a.done.localeCompare(b.done) || a.date.localeCompare(b.date)).map(t => taskRow(t) + `<button class="del" data-act="del" data-k="tasks" data-id="${esc(t.id)}">${L('Sil', 'Удалить')}</button>`).join('') + '</div>' : `<div class="empty"><b>${L('Tapşırıq yoxdur', 'Задач нет')}</b>${L('İlk işinizi yuxarıdan əlavə edin.', 'Добавьте первую задачу выше.')}</div>`);
    let busy = false;
    onSubmit(async v => {
      if (busy || !v.text.trim()) return; busy = true;
      try { await DB.put('tasks', clean('tasks', { ...v, done: '' })); await load(); route(); toast('Əlavə edildi'); }
      catch (e) { busy = false; toast('Saxlamaq alınmadı.'); }
    });
  },
  field() {
    const f = db.fields.find(x => x.id === fieldId);
    if (!f) { view.innerHTML = '<h1>Sahə səhifəsi</h1><div class="empty"><b>Sahə seçilməyib</b><a href="#fields">Sahələr siyahısından seçin</a></div>'; return; }
    const mine = rows => rows.filter(x => x.field === f.name).sort((a, b) => b.date.localeCompare(a.date));
    const notes = mine(db.notes), soil = mine(db.soil)[0], plans = mine(db.plans).filter(p => !p.done).reverse(), tasks = mine(db.tasks).filter(t => !t.done).reverse();
    const same = db.fields.filter(x => x.name === f.name).length > 1, gps = parseCoords(f.gps);
    const items = (rows, text, empty) => rows.length ? '<div class="card">' + rows.map(x => `<p>${text(x)}</p>`).join('') + '</div>' : `<p class="muted">${empty}</p>`;
    view.innerHTML = `<h1>${esc(f.name)}</h1><p class="muted">${esc(f.crop)}${f.variety ? ' · ' + esc(f.variety) : ''}${f.rootstock ? ' · ' + esc(f.rootstock) : ''}</p>
      ${same ? '<p class="warn">Eyni adlı bir neçə sahə var, qeydlər qarışa bilər. Adları fərqləndirin.</p>' : ''}
      <div class="stats flat"><a href="#fields"><b>${esc(f.area)}</b><span>Hektar</span></a><a href="#fields"><b>${esc(f.trees || '—')}</b><span>Ağac</span></a><a href="#notes"><b>${fmt(notes.reduce((a, n) => a + (+n.cost || 0), 0))}</b><span>Xərc, AZN</span></a></div>
      ${budgetCard(f)}
      <button type="button" id="openpeyk">${PEYK.parseRing(f.ring) ? '🛰 Sərhədi peykdə aç' : '🛰 Sərhədi nişanla və ölç'}</button>
      <button type="button" id="treemap">Ağac xəritəsi${db.passports.some(t => t.fieldId === f.id) ? ' (' + db.passports.filter(t => t.fieldId === f.id).length + ')' : ''}</button>
      <button type="button" class="sec" id="makereport">Sahə hesabatı hazırla</button><div id="reportbox"></div>
      ${gps ? `<button type="button" id="fieldweather">Bu sahənin hava proqnozu</button>` : ''}
      ${head('Açıq tapşırıqlar', 'tasks', 'Əlavə et')}${tasks.length ? '<div class="lines">' + tasks.map(taskRow).join('') + '</div>' : '<p class="muted">Açıq tapşırıq yoxdur.</p>'}
      ${head('Suvarma planı', 'calendar', 'Təqvim')}${items(plans.slice(0, 5), p => `${esc(p.date)}${p.m3 ? ' · ' + esc(p.m3) + ' m³' : ''}`, 'Plan yoxdur.')}
      ${head('Son torpaq analizi', 'soil', 'Analizlər')}${items(soil ? [soil] : [], x => `${esc(x.date)} · pH ${esc(x.ph)} · N ${esc(x.n || '—')} · P ${esc(x.p || '—')} · K ${esc(x.k || '—')} ${esc(x.unit)}`, 'Analiz yoxdur.')}
      ${head('İş tarixçəsi', 'notes', 'Jurnal')}${items(notes.slice(0, 10), n => `<b>${esc(n.date)} · ${esc(n.type)}</b><br>${esc(n.text)}`, 'Qeyd yoxdur.')}`;
    document.getElementById('openpeyk').onclick = () => { peykField = f.id; location.hash = 'peyk'; };
    document.getElementById('treemap').onclick = () => { orchard.field = f.id; orchard.status = 'all'; location.hash = 'orchard'; };
    document.getElementById('makereport').onclick = () => {
      document.getElementById('reportbox').innerHTML = '<div class="card"><label>Hesabat mətni<textarea id="report" rows="10" readonly></textarea></label><button type="button" id="copyreport">Mətni kopyala</button><button type="button" class="sec" id="pdfreport">PDF kimi saxla</button></div>';
      const area = document.getElementById('report'); area.value = fieldReport(f);
      document.getElementById('pdfreport').onclick = () => savePdf(`sahe-hesabati-${today()}.pdf`, 'Sahə hesabatı', area.value);
      document.getElementById('copyreport').onclick = () => {
        const manual = () => { area.focus(); area.select(); toast('Mətn seçildi. Əl ilə kopyalayın.'); };
        navigator.clipboard ? navigator.clipboard.writeText(area.value).then(() => toast('Kopyalandı'), manual) : manual();
      };
    };
    if (gps) document.getElementById('fieldweather').onclick = () => { weatherPlace = [f.name, ...gps]; location.hash = 'weather'; };
  },
  academy() {
    const best = readStore('aqro-quiz');
    if (!quiz) {
      view.innerHTML = '<h1>Akademiya</h1><p class="muted">Qısa dərslər və testlər.</p>' + head('Dərslər') +
        LESSONS.map(([name, points]) => `<details class="card lesson"><summary>${name}</summary><ul>${points.map(p => `<li>${p}</li>`).join('')}</ul></details>`).join('') +
        '<p class="muted">Dərslər ümumi tanışlıq üçündür və rəsmi mənbələrlə yoxlanmayıb.</p>' + head('Testlər') + '<div class="lines">' + Object.keys(TOPICS).map(t => `<button type="button" class="line topic" data-topic="${t}"><i>${svg('academy')}</i><span><b>${t}</b><small>${TOPICS[t].length} sual${best[t] === undefined ? '' : ' · ən yaxşı nəticə ' + Number(best[t])}</small></span><em>›</em></button>`).join('') + '</div>';
      view.querySelectorAll('.topic').forEach(b => b.onclick = () => { quiz = { topic: b.dataset.topic, at: 0, score: 0, picked: null }; route(); });
      return;
    }
    const QUIZ = TOPICS[quiz.topic];
    const done = quiz.at >= QUIZ.length;
    view.innerHTML = '<h1>Aqronomiya testi</h1><p class="muted">Əsas biliklər üçün qısa sınaq.</p>';
    if (done) {
      view.insertAdjacentHTML('beforeend', `<div class="card result"><div class="metrics"><div><span>Nəticəniz</span><b>${quiz.score} / ${QUIZ.length}</b></div></div><button type="button" id="again">Yenidən başla</button></div>`);
      if (best[quiz.topic] === undefined || quiz.score > best[quiz.topic]) writeStore('aqro-quiz', { ...best, [quiz.topic]: quiz.score });
      view.insertAdjacentHTML('beforeend', '<button type="button" class="sec" id="topics">Mövzulara qayıt</button>');
      document.getElementById('again').onclick = () => { quiz = { topic: quiz.topic, at: 0, score: 0, picked: null }; route(); };
      document.getElementById('topics').onclick = () => { quiz = null; route(); };
      return;
    }
    const [q, options, right, why] = QUIZ[quiz.at], picked = quiz.picked;
    view.insertAdjacentHTML('beforeend', `<div class="card"><p class="muted">Sual ${quiz.at + 1} / ${QUIZ.length}</p><h2>${q}</h2>${options.map((o, i) => `<button type="button" class="option${picked === null ? '' : i === right ? ' right' : i === picked ? ' wrong' : ''}" data-i="${i}"${picked === null ? '' : ' disabled'}>${o}</button>`).join('')}
      ${picked === null ? '' : `<p><b>${picked === right ? 'Düzgündür.' : 'Səhvdir.'}</b> ${why}</p><button type="button" id="next">Növbəti</button>`}</div>`);
    view.querySelectorAll('.option').forEach(b => b.onclick = () => { quiz.picked = +b.dataset.i; if (quiz.picked === right) quiz.score++; route(); });
    if (picked !== null) document.getElementById('next').onclick = () => { quiz.at++; quiz.picked = null; route(); };
  },
  search() {
    view.innerHTML = '<h1>Axtarış</h1><p class="muted">Bölmələr, sahələr, qeydlər, tapşırıqlar, analizlər və bitkilər üzrə.</p><input id="global" type="search" aria-label="Axtarış" placeholder="Ən azı 2 hərf yazın"><div id="found" class="lines"></div>';
    const input = document.getElementById('global');
    const draw = () => {
      searchText = input.value;
      const rows = findAll(searchText);
      document.getElementById('found').innerHTML = rows.length ? rows.map(r => `<a class="line" href="#${r.page}"${r.id ? ` data-open="${esc(r.id)}"` : ''}${r.tree ? ` data-passport="${esc(r.tree)}"` : ''}><i>${svg(r.icon)}</i><span><b>${esc(r.title)}</b><small>${esc(r.sub)}</small></span><em>›</em></a>`).join('') : searchText.trim().length < 2 ? '' : '<div class="empty">Heç nə tapılmadı.</div>';
    };
    input.value = searchText; input.oninput = draw; draw();
  },
  settings() {
    const c = readStore('aqro-settings');
    view.innerHTML = '<h1>Ayarlar</h1><p class="muted">Bu, hesab deyil. Ayarlar yalnız bu brauzerdə saxlanır.</p>' +
      form('<label>Adınız (salamlamada görünəcək)<input name="name" maxlength="30" autocomplete="off"></label><label>Görünüş<select name="theme"><option value="">Avtomatik</option><option value="light">Açıq</option><option value="dark">Tünd</option></select></label><label class="check"><input type="checkbox" name="big"> Böyük yazı</label><label>Dil / Язык<select name="lang"><option value="az">Azərbaycan</option><option value="ru">Русский (частично)</option></select></label><p class="muted">Rus dili menyu, əsas səhifə, sahələr, jurnal və tapşırıqlar üçündür. Digər səhifələr azərbaycancadır.</p>', 'Yadda saxla');
    const wx = homeWeather(), towns = PLACES.map(p => p[0]);
    const withGps = db.fields.map(x => [x.name, parseCoords(x.gps)]).filter(x => x[1]).map(x => [x[0], ...x[1]]);
    const spots = [...withGps, ...PLACES], current = wx.mode === 'place' && validPlace(wx.place) ? spots.findIndex(p => p[0] === wx.place[0]) : -1;
    view.insertAdjacentHTML('beforeend', `<div class="card"><h2>Ana səhifədə hava</h2><label>Hansı yerin havası?<select id="wxmode"><option value="auto">Avtomatik: olduğum yer (GPS)</option>${spots.map((p, i) => `<option value="${i}">${esc(p[0])}${i < withGps.length ? ' (sahəm)' : ''}</option>`).join('')}<option value="off">Göstərmə</option></select></label><p class="muted">Avtomatik rejimdə yeriniz təxminən 1 km dəqiqliklə yuvarlaqlaşdırılıb MET Norway xidmətinə göndərilir.</p></div>
      <div class="lines">${[['shortcuts', 'Qısayollar', 'Ana səhifəni özünüzə uyğunlaşdırın'], ['data', 'Ehtiyat nüsxə', 'Məlumatları saxla və bərpa et'], ['system', 'Sistem yoxlaması', 'Telefonda nə işləyir'], ['about', 'Haqqında və məxfilik', 'Versiya və mənbələr']].map(([page, title, text]) => `<a class="line" href="#${page}"><i>${svg(page)}</i><span><b>${title}</b><small>${text}</small></span><em>›</em></a>`).join('')}</div>`);
    const mode = document.getElementById('wxmode');
    mode.value = wx.mode === 'off' ? 'off' : current >= 0 ? String(current) : 'auto';
    mode.onchange = () => {
      const old = homeWeather();
      const next = mode.value === 'off' ? { mode: 'off' } : mode.value === 'auto' ? { mode: old.mode === 'gps' ? 'gps' : '', place: old.mode === 'gps' ? old.place : undefined } : { mode: 'place', place: spots[+mode.value] };
      toast(writeStore(WXKEY, next) ? 'Saxlanıldı' : 'Saxlamaq alınmadı.');
    };
    const f = view.querySelector('form');
    f.elements.name.value = c.name || ''; f.elements.theme.value = c.theme || ''; f.elements.big.checked = !!c.big; f.elements.lang.value = c.lang === 'ru' ? 'ru' : 'az';
    onSubmit(v => {
      if (!writeStore('aqro-settings', { ...readStore('aqro-settings'), name: v.name.trim(), theme: v.theme, big: !!v.big, lang: v.lang })) return toast('Saxlamaq alınmadı.');
      applySettings(); toast('Saxlanıldı');
    });
  },
  stock() {
    view.innerHTML = '<h1>Anbar</h1><p class="muted">Gübrə, preparat və digər materialların qalığı.</p>' +
      form(inp('name','Adı','text') + `<label>Növ<select name="kind">${options(KINDS)}</select></label><label>Ölçü vahidi<select name="unit">${options(UNITS)}</select></label>` + inp('qty','Hazırkı qalıq') + inp('min','Xəbərdarlıq həddi (istəyə görə)','number','',false) + inp('price','1 vahidin alış qiyməti, AZN (istəyə görə)','number','',false), 'Yadda saxla') +
      (stockValue() > 0 ? `<div class="card result">Qiyməti yazılmış qalığın təxmini dəyəri: <b>${fmt(stockValue())} AZN</b><p class="muted">Qalıq × sizin yazdığınız cari qiymət. Müxtəlif qiymətli alışlar ayrıca hesablanmır.</p></div>` : '') +
      list('stock', x => { const low = +x.min > 0 && +x.qty <= +x.min; return `<h2>${esc(x.name)}</h2><p class="muted">${esc(x.kind)}</p><p class="qty"><b>${fmt3(+x.qty || 0)}</b> ${esc(x.unit)}</p>${+x.price > 0 ? `<p class="muted">${fmt3(+x.price)} AZN / ${esc(x.unit)} · dəyər ${fmt((+x.qty || 0) * +x.price)} AZN</p>` : ''}${low ? `<p class="warn">Az qalıb (hədd: ${fmt3(+x.min)} ${esc(x.unit)})</p>` : ''}
        <div class="move"><input type="number" min="0" step="any" inputmode="decimal" placeholder="Miqdar" aria-label="Miqdar"><button type="button" data-move="-1" data-id="${esc(x.id)}">İşlətdim</button><button type="button" data-move="1" data-id="${esc(x.id)}">Aldım</button></div>${history(x)}`; });
    bindRecord('stock', v => {
      const old = current('stock');
      if (old && old.unit !== v.unit && db.notes.some(n => n.stock === old.id)) { toast('Bu material jurnalda istifadə olunub. Vahidi dəyişmək olmaz.'); return false; }
      return true;
    }, saveStock);
  },
  guide() {
    const steps = [['fields', 'Sahənizi əlavə edin', 'Ad, hektar və bitkini yazın.'], ['notes', 'İşləri jurnala yazın', 'Xərc, məhsul və satış gəliri hesabatlara düşür.'], ['tasks', 'Tapşırıq yaradın', 'İstəsəniz, bir neçə gündən bir təkrarlansın.'], ['stock', 'Anbarı doldurun', 'Qalıq azalanda ana səhifədə görəcəksiniz.'], ['data', 'Ehtiyat nüsxə saxlayın', 'Məlumatlar yalnız bu brauzerdədir.']];
    view.innerHTML = '<h1>İstifadə bələdçisi</h1><p class="muted">5 sadə addım.</p><div class="lines">' + steps.map(([page, title, text], i) => `<a class="line" href="#${page}"><i>${svg(page)}</i><span><b>${i + 1}. ${title}</b><small>${text}</small></span><em>›</em></a>`).join('') + '</div>';
  },
  month() {
    monthAt = monthAt || today().slice(0, 7);
    if (!dayAt.startsWith(monthAt)) dayAt = today().startsWith(monthAt) ? today() : monthAt + '-01';
    const [y, m] = monthAt.split('-').map(Number);
    const count = new Date(Date.UTC(y, m, 0)).getUTCDate(), skip = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
    const cells = Array.from({ length: count }, (_, i) => {
      const date = `${monthAt}-${String(i + 1).padStart(2, '0')}`, items = dayItems(date), open = items.filter(x => !x.done);
      const dots = ['task', 'plan'].filter(k => open.some(x => x.kind === k)).map(k => `<u class="${k}"></u>`).join('') + (items.length && !open.length ? '<u class="ok"></u>' : '');
      return `<button type="button" class="day${date === dayAt ? ' on' : ''}${date === today() ? ' now' : ''}" data-day="${date}" aria-label="${i + 1} ${FULL_MONTHS[m - 1]}, ${items.length} iş">${i + 1}<span>${dots}</span></button>`;
    }).join('');
    const items = dayItems(dayAt);
    view.innerHTML = `<h1>İş təqvimi</h1><p class="muted">Tapşırıqlar və suvarma planları bir yerdə.</p>
      <div class="card"><div class="mnav"><button type="button" data-month="-1" aria-label="Əvvəlki ay">‹</button><b>${FULL_MONTHS[m - 1]} ${y}</b><button type="button" data-month="1" aria-label="Növbəti ay">›</button></div>
      <div class="grid7">${['B.e','Ç.a','Ç','C.a','C','Ş','B'].map(w => `<small>${w}</small>`).join('')}${'<i></i>'.repeat(skip)}${cells}</div>
      <p class="keys"><span class="task">Tapşırıq</span><span class="plan">Suvarma</span><span class="ok">Hamısı bitib</span></p></div>
      ${head(Number(dayAt.slice(8)) + ' ' + FULL_MONTHS[m - 1], 'tasks', 'Tapşırıq əlavə et')}
      ${items.length ? '<div class="lines">' + items.map(x => x.kind === 'task' ? taskRow(x.t) : `<a class="line${x.done ? ' done' : ''}" href="#calendar"><i>${svg('water')}</i><span><b>Suvarma: ${esc(x.p.field)}</b><small>${x.p.m3 ? esc(x.p.m3) + ' m³' : 'Plan'}${x.done ? ' · bitib' : ''}</small></span><em>›</em></a>`).join('') + '</div>' : '<div class="empty">Bu gün üçün iş yoxdur.</div>'}`;
    view.querySelectorAll('[data-day]').forEach(b => b.onclick = () => { dayAt = b.dataset.day; route(); });
    view.querySelectorAll('[data-month]').forEach(b => b.onclick = () => {
      monthAt = new Date(Date.UTC(y, m - 1 + Number(b.dataset.month), 1)).toISOString().slice(0, 7); dayAt = ''; route();
    });
  },
  convert() {
    view.innerHTML = '<h1>Vahid çevirici</h1><p class="muted">Sahə, çəki və həcm vahidləri.</p><div class="card">' +
      sel('group', 'Nəyi çevirirsiniz?', MEASURES.map(m => m[0])) + inp('amount', 'Miqdar', 'number', '1', false) + '<label>Hansı vahiddən<select name="from"></select></label><div id="converted" class="converted"></div></div>';
    const q = name => view.querySelector(`[name=${name}]`);
    const show = () => {
      const units = MEASURES[q('group').value][1], base = units[q('from').value], amount = Number(q('amount').value);
      document.getElementById('converted').innerHTML = q('amount').value !== '' && amount >= 0 && Number.isFinite(amount) ?
        metrics(units.filter(u => u !== base).map(u => [u[0], (amount * base[1] / u[1]).toLocaleString('az', { maximumSignificantDigits: 10 })])) : '<p class="muted">Miqdarı yazın.</p>';
    };
    const fillUnits = () => { q('from').innerHTML = MEASURES[q('group').value][1].map((u, i) => `<option value="${i}">${u[0]}</option>`).join(''); show(); };
    q('group').onchange = fillUnits; q('from').onchange = show; q('amount').oninput = show; fillUnits();
  },
  shortcuts() {
    const chosen = picks();
    view.innerHTML = '<h1>Qısayollar</h1><p class="muted">Əsas səhifənin yuxarısında görünəcək bölmələri seçin (ən çoxu 8).</p>' +
      form(PICKABLE.map(k => `<label class="check"><input type="checkbox" name="${k}"${chosen.includes(k) ? ' checked' : ''}> ${NAMES[k]}</label>`).join('') +
        `<label class="check"><input type="checkbox" name="simple"${readStore('aqro-settings').simple ? ' checked' : ''}> Sadə əsas səhifə (hesablayıcılar və təsərrüfat siyahısı gizlənsin)</label>`, 'Yadda saxla');
    onSubmit(v => {
      const next = PICKABLE.filter(k => v[k]);
      if (next.length > MAX_PICKS) return toast('Ən çoxu 8 bölmə seçin.');
      if (!writeStore('aqro-settings', { ...readStore('aqro-settings'), picks: next, simple: !!v.simple })) return toast('Saxlamaq alınmadı.');
      toast('Saxlanıldı');
    });
  },
  tools() {
    view.innerHTML = `<h1>Alətlər</h1><p class="muted">Hesablamalar internetsiz də aparılır.</p>${head('Qidalanma')}<div class="apps card">${['fert','fertigation','foliar','micro','compat'].map(app).join('')}</div>${head('Suvarma və əkin')}<div class="apps card">${['water','drip','calendar','trees','convert'].map(app).join('')}</div>`;
  },
  farm() {
    view.innerHTML = `<h1>Təsərrüfat</h1><p class="muted">Sahələr, qeydlər və məlumatlarınız.</p><div class="lines">${['fields','peyk','orchard','tasks','month','stock','weather','notes','reports','academy','soil','calendar','diags','plants','data','settings','shortcuts','guide'].map(row).join('')}</div>`;
  },
  fert() {
    const P = [['DAP 18-46-0', [18,46,0]], ['MAP 12-61-0', [12,61,0]], ['Sadə superfosfat 0-20-0', [0,20,0]]];
    const K = [['Kalium sulfat 0-0-50', [0,0,50]], ['Kalium nitrat 13-0-46', [13,0,46]], ['Kalium xlorid 0-0-60', [0,0,60]]];
    const N = [['Karbamid 46-0-0', [46,0,0]], ['Ammonium şorası 34-0-0', [34,0,0]], ['Ammonium sulfat 21-0-0', [21,0,0]]];
    view.innerHTML = `<h1>Gübrə hesablayıcı</h1><p class="muted">Normanı torpaq analizinə və aqronom tövsiyəsinə əsasən daxil edin (təsiredici maddə, kq/ha).</p>` +
      form(inp('area','Sahə (ha)') + inp('n','Azot N (kq/ha)') + inp('p','Fosfor P₂O₅ (kq/ha)') + inp('k','Kalium K₂O (kq/ha)') +
        sel('fp','Fosfor mənbəyi',P.map(x=>x[0])) + sel('fk','Kalium mənbəyi',K.map(x=>x[0])) + sel('fn','Azot mənbəyi',N.map(x=>x[0])), 'Hesabla') + '<div id="out"></div>';
    onSubmit(v => {
      const r = Calc.fert({ n:+v.n, p:+v.p, k:+v.k }, +v.area, P[v.fp][1], K[v.fk][1], N[v.fn][1]);
      out(`<h2>Bütün sahə üçün</h2><div class="metrics"><div><span>${P[v.fp][0]}</span><b>${fmt(r.p)} kq</b></div><div><span>${K[v.fk][0]}</span><b>${fmt(r.k)} kq</b></div><div><span>${N[v.fn][0]}</span><b>${fmt(r.n)} kq</b></div></div>
      ${r.extraN > 0 ? `<p class="warn">⚠️ P və K gübrələri azot normasını ${fmt(r.extraN)} kq aşır.</p>` : ''}
      <p class="muted">Bu, illik/mövsümi ümumi miqdardır; verilmə vaxtına görə bölün. Gübrələri qarışdırmazdan əvvəl uyğunluğunu yoxlayın. Xlora həssas bitkilərdə kalium xloriddən ehtiyatlı olun.</p>`);
    });
  },
  water() {
    view.innerHTML = `<h1>Suvarma hesablayıcı</h1><p class="muted">ET₀ dəyərini yerli meteoroloji məlumatdan, Kc-ni bitkinin inkişaf mərhələsinə uyğun cədvəldən (FAO-56) götürün. Damcı suvarmada cərgə arası açıq olan gənc bağlarda nəticə artıq ola bilər.</p>` +
      form(inp('area','Sahə (ha)') + inp('et0','ET₀ (mm/gün)') + inp('kc','Bitki əmsalı Kc') + inp('days','Suvarma intervalı (gün)') +
        inp('rain','Bu müddətdə effektiv yağış (mm)','number',0) + inp('eff','Sistemin səmərəliliyi (%): damcı ≈90, yağmurlama ≈75','number',90) +
        inp('flow','Sistemin ümumi sərfi (m³/saat), istəyə görə','number','',false), 'Hesabla') + '<div id="out"></div>';
    onSubmit(v => {
      if (+v.eff <= 0 || +v.eff > 100) return toast('Səmərəlilik 1-100 arasında olmalıdır.');
      const r = Calc.water(+v.et0, +v.kc, +v.area, v.eff / 100, +v.rain, +v.days, +v.flow);
      out(`<div class="metrics"><div><span>Ümumi su</span><b>${fmt(r.m3)} m³</b></div><div><span>Xalis ehtiyac</span><b>${fmt(r.net)} mm</b></div><div><span>İtki ilə birlikdə</span><b>${fmt(r.gross)} mm</b></div>${r.hours === null ? '' : `<div><span>Suvarma müddəti</span><b>${fmt(r.hours)} saat</b></div>`}</div>`);
    });
  },
  trees() {
    view.innerHTML = '<h1>Ağac sayı</h1>' + form(inp('area','Sahə (ha)') + inp('row','Cərgə arası (m)') + inp('inrow','Ağac arası (m)'), 'Hesabla') + '<div id="out"></div>';
    onSubmit(v => {
      if (+v.row <= 0 || +v.inrow <= 0) return toast('Məsafə 0-dan böyük olmalıdır.');
      out(`<p>Təxminən <b>${fmt(Calc.trees(+v.area, +v.row, +v.inrow))}</b> ağac</p><p class="muted">Yol və kənar zolaqlar nəzərə alınmayıb.</p>`);
    });
  },
  micro() {
    view.innerHTML = '<h1>Mikroelement</h1><p class="muted">Element normasını analiz və aqronom tövsiyəsindən, faizi preparatın etiketindən götürün. Faiz kütlə üzrə (w/w) olmalıdır; oksid (məs. B₂O₃) və element faizini qarışdırmayın.</p>' +
      form(inp('area','Sahə (ha)') + inp('grams','Element norması (q/ha)') + inp('pct','Preparatda element (%)'), 'Hesabla') + '<div id="out"></div>';
    onSubmit(v => {
      if (!positive(v, ['area','pct']) || +v.pct > 100) return toast('Sahə 0-dan böyük, faiz 0-100 arasında olmalıdır.');
      const r = Calc.micro(+v.grams, +v.pct, +v.area);
      out(metrics([['1 hektara preparat', fmt3(r.perHa / 1000) + ' kq'], ['Bütün sahəyə preparat', fmt3(r.total / 1000) + ' kq']]) + '<p class="muted">Mikroelementlərdə artıq doza bitkiyə zərər verə bilər. Etiket normasını aşmayın.</p>');
    });
  },
  foliar() {
    view.innerHTML = '<h1>Yarpaqdan qidalanma</h1><p class="muted">Preparat dozasını etiketdən götürün (kq/ha və ya L/ha). Etiket 100 litrə norma verirsə, onu hektara su sərfinə görə çevirin.</p>' +
      form(inp('area','Sahə (ha)') + inp('dose','Preparat dozası (kq və ya L / ha)') + inp('water','İşçi məhlul (L/ha)') + inp('tank','Çiləyici tankı (L)'), 'Hesabla') + '<div id="out"></div>';
    onSubmit(v => {
      if (!positive(v, ['area','water','tank'])) return toast('Sahə, su və tank 0-dan böyük olmalıdır.');
      const r = Calc.foliar(+v.dose, +v.water, +v.tank, +v.area);
      const last = r.lastWater < +v.tank - 1e-9;
      out(metrics([['1 dolu tanka preparat (kq və ya L)', fmt3(r.perTank)], ['Tank sayı', fmt3(r.tanks)], ...(last ? [['Sonuncu natamam tank', `${fmt3(r.lastWater)} L suya ${fmt3(+v.dose * r.lastWater / +v.water)}`]] : []), ['Cəmi preparat (kq və ya L)', fmt3(r.total)], ['100 L suya', fmt3(r.per100)]]) +
        '<p class="muted">Əvvəl çiləyicini kalibrləyin. Yarpaq yanığı riskinə görə kiçik sahədə sınaq edin və etiketdəki qatılığı aşmayın.</p>');
    });
  },
  fertigation() {
    view.innerHTML = '<h1>Damcı ilə gübrələmə</h1><p class="muted">Gübrənin (preparatın) mövsümi və ya dövr üzrə normasını verilmə sayına bölür.</p>' +
      form(inp('area','Sahə (ha)') + inp('total','Gübrə norması (kq/ha, bütün dövr)') + inp('times','Verilmə sayı') + inp('m3','Bir suvarmada bütün sahəyə su (m³)') + inp('stock','Ana məhlul tankı (L), istəyə görə','number','',false), 'Hesabla') + '<div id="out"></div>';
    onSubmit(v => {
      if (!positive(v, ['area','times','m3']) || !Number.isInteger(+v.times)) return toast('Dəyərlər 0-dan böyük, verilmə sayı tam ədəd olmalıdır.');
      const r = Calc.fertigation(+v.total, +v.times, +v.area, +v.m3, +v.stock);
      out(metrics([['Hər verilmədə gübrə', fmt3(r.each) + ' kq'], ['Suvarma suyunda orta qatılıq', fmt3(r.conc) + ' q/L'], ...(r.stockGL === null ? [] : [['Ana məhlulun qatılığı', fmt3(r.stockGL) + ' q/L']])]) +
        '<p class="muted">Orta qatılıq o halda doğrudur ki, gübrə bütün suya bərabər qarışsın. Qısa inyeksiyada xəttdəki qatılıq daha yüksək olur. Həllolma həddini etiketdən yoxlayın, suyun EC və pH-ını ölçün. Adətən əvvəl təmiz su, sonra gübrə, sonda yuma suyu verilir.</p>');
    });
  },
  drip() {
    view.innerHTML = '<h1>Damcı sistemi</h1><p class="muted">Bərabər paylanmış damcıladıcılar üçün. Lazım olan su (mm) kimi suvarma hesablayıcısındakı “İtki ilə birlikdə” dəyərini yazın. Mm bütün sahə üzrə hesablanır.</p>' +
      form(inp('area','Sahə (ha)') + inp('row','Cərgə arası (m)') + inp('spacing','Damcıladıcı arası (m)') + inp('lines','Hər cərgədə damcı xətti sayı','number',1) + inp('q','Bir damcıladıcının sərfi (L/saat)') + inp('mm','Veriləcək su (mm)'), 'Hesabla') + '<div id="out"></div>';
    onSubmit(v => {
      if (!positive(v, ['area','row','spacing','lines','q'])) return toast('Dəyərlər 0-dan böyük olmalıdır.');
      const r = Calc.drip(+v.area, +v.row, +v.spacing, +v.lines, +v.q, +v.mm);
      out(metrics([['Suvarma müddəti', fmt3(r.hours) + ' saat'], ['Sistemin tələb etdiyi sərf', fmt3(r.flow) + ' m³/saat'], ['Verilmə intensivliyi', fmt3(r.rate) + ' mm/saat'], ['Damcıladıcı sayı (təxmini)', fmt(r.emitters)]]) + '<p class="muted">Nasos bu sərfi vermirsə, sahəni növbələrə bölün.</p>');
    });
  },
  compat() {
    const L = [['Karbamid',[]],['Ammonium şorası',[]],['Ammonium sulfat',['S']],['Kalium nitrat',[]],['Kalium sulfat',['S']],['Kalium xlorid',['Cl']],['Kalsium nitrat',['Ca']],['Maqnezium nitrat',['Mg']],['Maqnezium sulfat',['Mg','S']],['MAP',['P']],['DAP',['P']],['MKP (monokalium fosfat)',['P']],['Fosfor turşusu',['P']],['Dəmir/sink/manqan/mis sulfat',['S','M']]];
    view.innerHTML = '<h1>Qarışdırma uyğunluğu</h1><p class="muted">Yalnız gübrələrin qatı ana məhlulları üçün ilkin yoxlama. Pestisidlərə aid deyil.</p>' +
      form(sel('a','Birinci gübrə',L.map(x => x[0])) + sel('b','İkinci gübrə',L.map(x => x[0])), 'Yoxla') + '<div id="out"></div>';
    onSubmit(v => {
      if (v.a === v.b) return toast('İki fərqli gübrə seçin.');
      const r = Calc.compat(L[v.a][1], L[v.b][1]);
      const head = r.some(x => x[0] === 'bad') ? 'Qarışdırmayın' : r.length ? 'Ehtiyatlı olun' : 'Bu qaydalarda ziddiyyət tapılmadı';
      out(`<h2>${head}</h2>${r.map(x => `<p>${x[1]}</p>`).join('')}<p class="muted">Bu, uyğunluğa zəmanət deyil. Suyunuzla və istifadə edəcəyiniz qatılıqda banka sınağı edin: qarışdırın, bir gecə saxlayın, bulanıqlıq və ya çöküntü varsa istifadə etməyin. Sərt, bikarbonatlı və ya pH-ı yüksək su əlavə risk yaradır. Etiket və təhlükəsizlik vərəqi əsasdır; turşularla mühafizə vasitələrindən istifadə edin.</p>`);
    });
  },
  calendar() {
    view.innerHTML = '<h1>Suvarma təqvimi</h1><p class="muted">Sabit intervallı plan yaradır. Yağış, hava və torpaq nəmliyinə görə tarixləri özünüz dəyişin. Telefon bildirişi göndərmir.</p>' +
      form(inp('field','Sahə','text').replace('<input', '<input list="fieldnames"') + fieldHints() + inp('start','İlk suvarma','date',today()) + inp('every','Neçə gündən bir') + inp('count','Suvarma sayı (ən çox 60)') + inp('m3','Hər suvarmada su (m³), istəyə görə','number','',false), 'Plan yarat') +
      (db.plans.length ? db.plans.slice().sort((a, b) => a.date.localeCompare(b.date)).map(p => `<div class="card${p.done ? ' done' : ''}"><h2>${esc(p.date)} · ${esc(p.field)}</h2><p class="${!p.done && p.date < today() ? 'warn' : 'muted'}">${p.done ? 'Suvarılıb' : p.date < today() ? 'Vaxtı keçib' : 'Planlaşdırılıb'}${p.m3 ? ' · ' + esc(p.m3) + ' m³' : ''}</p>
        <label>Tarixi dəyiş<input type="date" data-date="${esc(p.id)}" value="${esc(p.date)}"></label>
        ${p.done ? '' : `<button class="act" data-done="${esc(p.id)}">Suvarıldı</button> `}<button class="del" data-act="del" data-k="plans" data-id="${esc(p.id)}">Sil</button></div>`).join('') : '<div class="empty"><b>Plan yoxdur</b>Yuxarıdakı formadan suvarma planı yaradın.</div>');
    let busy = false;
    onSubmit(async v => {
      const every = +v.every, count = +v.count;
      if (!Number.isInteger(every) || !Number.isInteger(count) || every < 1 || every > 365 || count < 1 || count > 60) return toast('İnterval 1-365, say 1-60 arasında tam ədəd olmalıdır.');
      if (busy) return; busy = true;
      const rows = Calc.schedule(v.start, every, count).map(date => clean('plans', { date, field: v.field, m3: v.m3, done: '' }));
      try { await DB.tx(['plans'], 'readwrite', t => { rows.forEach(r => t.objectStore('plans').put(r)); }); await load(); route(); toast('Plan yaradıldı'); }
      catch (e) { busy = false; toast('Planı saxlamaq alınmadı.'); }
    });
    view.querySelectorAll('[data-done]').forEach(b => b.onclick = async () => {
      const p = db.plans.find(x => x.id === b.dataset.done); if (!p || p.done) return;
      b.disabled = true;
      const note = clean('notes', { date: today(), field: p.field, type: 'Suvarma', text: `Plan üzrə suvarma (${p.date})${p.m3 ? ', ' + p.m3 + ' m³' : ''}` });
      try {
        await DB.tx(['plans','notes'], 'readwrite', t => { t.objectStore('plans').put({ ...p, done: '1', updatedAt: Date.now() }); t.objectStore('notes').put(note); });
        await load(); route(); toast('Jurnala əlavə edildi');
      } catch (e) { b.disabled = false; toast('Saxlamaq alınmadı.'); }
    });
    view.querySelectorAll('[data-date]').forEach(el => el.onchange = async () => {
      const p = db.plans.find(x => x.id === el.dataset.date); if (!p || !el.value) return;
      try { await DB.put('plans', { ...p, date: el.value, updatedAt: Date.now() }); await load(); route(); }
      catch (e) { toast('Saxlamaq alınmadı.'); }
    });
  },
  ai() {
    if (!aiReady()) return;
    view.innerHTML = `<h1>AI Aqronom</h1><p class="muted">AI səhv edə bilər. Mühüm qərardan əvvəl aqronomla yoxlayın. Sual ${WEB ? 'Cloudflare AI xidmətinə' : 'Claude-a'} göndərilir; şəxsi məlumat yazmayın.</p>` +
      `<div id="chat">${chat.map(m => bubble(m.role, m.content)).join('')}</div>` +
      form('<label>Sualınız<textarea name="q" rows="3" maxlength="2000" placeholder="Bitki, sort, region, mərhələ və gördüyünüz əlamətləri yazın" required></textarea></label><button type="button" class="sec" id="mic" hidden>🎤 Səslə yaz</button><p class="muted" id="heard" aria-live="polite"></p>' + fieldPick() + modeBox(), 'Göndər') +
      '<button id="clear" class="sec">Söhbəti təmizlə</button>' + settingsBox();
    if (!chat.length) {
      document.getElementById('chat').innerHTML = `<div class="welcome">${ART.chat}<b>Nə ilə kömək edim?</b><div class="chips">${['Alma yarpaqları saralır, nəyi yoxlayım?', 'Damcı suvarmada vaxtı necə seçim?', 'Torpaq analizi üçün nümunə necə götürülür?'].map(q => `<button type="button" class="chip">${q}</button>`).join('')}</div></div>`;
      view.querySelectorAll('.chip').forEach(b => b.onclick = () => { const t = view.querySelector('[name=q]'); t.value = b.textContent; t.focus(); });
    }
    bindSettings();
    bindMic();
    document.getElementById('clear').onclick = () => { chat.length = 0; route(); };
    const pick = view.querySelector('[name=ctx]');
    if (pick) { pick.value = db.fields.some(f => f.id === chatField) ? chatField : ''; pick.onchange = () => chatField = pick.value; }
    onSubmit(async v => {
      if (mic && mic.active()) mic.stop().catch(() => {});
      const q = v.q.trim(); if (!q) return;
      const ctx = fieldContext(v.ctx);
      const mine = [...chat, { role: 'user', content: q }];
      const outgoing = mine.slice(-7).map(m => ({ role: m.role, content: m.content.slice(0, 2000) }));
      if (ctx) outgoing[outgoing.length - 1].content = (ctx + '\n\nSual: ' + q.slice(0, 1050)).slice(0, 2000);
      const text = await ask({ tier: v.tier, messages: outgoing });
      if (text === null) return;
      chat.push({ role: 'user', content: q }, { role: 'assistant', content: text });
      if (location.hash === '#ai') route();
    });
  },
  diag() {
    if (!aiReady()) return;
    view.innerHTML = `<h1>Foto diaqnostika</h1><p class="muted">Nəticə yalnız ehtimaldır və laboratoriya diaqnozunu əvəz etmir. Foto ${WEB ? 'Cloudflare AI xidmətinə' : 'Claude-a'} göndərilir; insan, sənəd və ünvan görünməsin.</p>` +
      form('<label>Bitkinin fotosu (işıqlı və aydın, yaxın plan)<input id="photo" type="file" accept="image/*"' + (WEB ? '' : ' multiple') + '></label>' + (WEB ? '' : '<p class="muted">3-ə qədər foto seçə bilərsiniz: ümumi görünüş, zədənin yaxın planı, yarpağın alt tərəfi.</p>') + '<div id="thumbs"></div>' + fieldPick() +
        inp('plant','Bitki və sort','text','',false) + inp('region','Rayon, açıq sahə və ya istixana','text','',false) + inp('when','Əlamət nə vaxt başlayıb və necə yayılır','text','',false) + inp('done','Son suvarma, gübrələmə, dərmanlama və hava','text','',false) + inp('note','Əlavə müşahidə','text','',false) + modeBox(), 'Təhlil et') + '<div id="out"></div>' + settingsBox();
    bindSettings();
    view.insertAdjacentHTML('beforeend', `<a class="line" href="#diags"><i>${svg('notes')}</i><span><b>Diaqnoz tarixçəsi</b><small>${db.diags.length} saxlanmış nəticə</small></span><em>›</em></a>`);
    let images = [], seq = 0;
    document.getElementById('photo').onchange = async e => {
      const files = [...e.target.files], mine = ++seq, box = document.getElementById('thumbs');
      images = []; box.innerHTML = ''; document.getElementById('out').innerHTML = '';
      if (!files.length) return;
      try {
        let max = 1;
        if (!WEB) { const sample = await getSampler(), lim = sample && await sample.limits().catch(() => null); max = Math.min(3, (lim && lim.images && lim.images.maxCount) || 1); }
        const data = await Promise.all(files.slice(0, max).map(shrink));
        if (mine !== seq) return;
        images = data; box.innerHTML = data.map(d => `<img class="preview" alt="Seçilmiş foto" src="${d}">`).join('');
        if (files.length > max) toast(`Yalnız ilk ${max} foto götürüldü.`);
      } catch (x) { toast('Foto açılmadı. JPG formatında başqa foto seçin.'); }
    };
    onSubmit(async v => {
      if (!images.length) return toast('Əvvəlcə foto seçin.');
      const sent = images, mine = seq;
      const info = [['Bitki', v.plant], ['Yer', v.region], ['Başlanma və yayılma', v.when], ['Son işlər və hava', v.done], ['Müşahidə', v.note]].filter(x => x[1]).map(x => x.join(': ')).join('\n');
      document.getElementById('out').innerHTML = '';
      const text = await ask({ image: sent[0], more: sent.slice(1), tier: v.tier, note: [info.slice(0, 600), fieldContext(v.ctx)].filter(Boolean).join('\n\n').slice(0, WEB ? 1000 : 1500) });
      if (text !== null && mine === seq && document.getElementById('out')) out(`<p class="answer">${esc(text)}</p><p class="muted">Ehtimal səviyyəsi AI-nin öz qiymətləndirməsidir, ölçülmüş dəqiqlik göstəricisi deyil. Dərmanlamadan əvvəl aqronomla təsdiqləyin.</p><button type="button" id="keep">Tarixçəyə saxla</button>`);
      const field = db.fields.find(f => f.id === v.ctx), keep = text !== null && document.getElementById('keep');
      if (keep) keep.onclick = async () => {
        keep.disabled = true;
        try { await DB.put('diags', clean('diags', { date: today(), plant: v.plant || (field ? field.crop : ''), field: field ? field.name : '', text })); await load(); keep.textContent = 'Saxlanıldı'; const count = view.querySelector('a[href="#diags"] small'); if (count) count.textContent = `${db.diags.length} saxlanmış nəticə`; }
        catch (e) { keep.disabled = false; toast('Saxlamaq alınmadı.'); }
      };
    });
  },
  fields() {
    view.innerHTML = `<h1>${L('Sahələrim', 'Мои участки')}</h1>` + form(inp('name',L('Sahənin adı', 'Название участка'),'text') + inp('area',L('Sahə (ha)', 'Площадь (га)')) + inp('crop',L('Bitki', 'Культура'),'text') + inp('variety',L('Sort', 'Сорт'),'text','',false) + inp('rootstock',L('Calaqaltı', 'Подвой'),'text','',false) + inp('trees',L('Ağac sayı', 'Число деревьев'),'number','',false) + inp('budget',L('İllik xərc büdcəsi, AZN (istəyə görə)', 'Годовой бюджет расходов, AZN (необязательно)'),'number','',false) +
      inp('gps',L('GPS nöqtəsi', 'Точка GPS'),'text','',false) + (WEB ? '<button type="button" class="sec" id="gps">' + L('Yerimi götür', 'Моё местоположение') + '</button>' : ''), L('Əlavə et', 'Добавить')) +
      list('fields', f => `<h2>${esc(f.name)}</h2><p>${esc(f.area)} ${L('ha', 'га')} · ${esc(f.crop)}</p>${f.variety || f.rootstock || f.trees ? `<p>${[f.variety && L('Sort: ', 'Сорт: ') + esc(f.variety), f.rootstock && L('Calaqaltı: ', 'Подвой: ') + esc(f.rootstock), f.trees && esc(f.trees) + L(' ağac', ' деревьев')].filter(Boolean).join(' · ')}</p>` : ''}<p class="muted">${esc(f.gps)}</p>`);
    if (WEB) document.getElementById('gps').onclick = () => {
      if (!navigator.geolocation) return toast('GPS dəstəklənmir.');
      const el = view.querySelector('[name=gps]');
      navigator.geolocation.getCurrentPosition(p => el.value = `${p.coords.latitude.toFixed(6)}, ${p.coords.longitude.toFixed(6)}`,
        () => toast('Yer məlumatı alınmadı. İcazəni yoxlayın.'), { enableHighAccuracy: true, timeout: 20000 });
    };
    bindRecord('fields');
  },
  notes() {
    const rec = current('notes'), orphan = rec && rec.stock && !db.stock.some(x => x.id === rec.stock);
    const stockPick = db.stock.length || orphan ? `<label>${L('Anbardan işlənən material (istəyə görə)', 'Материал со склада (необязательно)')}<select name="stock"><option value="">${L('Seçilməyib', 'Не выбрано')}</option>${db.stock.map(x => `<option value="${esc(x.id)}">${esc(x.name)} (${L('qalıq', 'остаток')} ${fmt3(+x.qty || 0)} ${esc(x.unit)})</option>`).join('')}${orphan ? `<option value="${esc(rec.stock)}">${L('Silinmiş material', 'Удалённый материал')}</option>` : ''}</select></label>` + inp('used',L('İşlənən miqdar (materialın ölçü vahidi ilə)', 'Расход (в единицах материала)'),'number','',false) : '';
    const names = [...new Set(db.notes.map(n => n.field))].sort((a, b) => a.localeCompare(b, 'az'));
    if (noteFilter.field && !names.includes(noteFilter.field)) noteFilter.field = '';
    const choose = (key, label, rows) => `<label>${label}<select data-filter="${key}"><option value="">${L('Hamısı', 'Все')}</option>${rows.map(([v, t]) => `<option value="${esc(v)}"${noteFilter[key] === v ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
    const when = (key, label) => `<label>${label}<input type="date" data-filter="${key}" value="${esc(noteFilter[key])}"></label>`;
    view.innerHTML = `<h1>${L('Aqro jurnal', 'Агрожурнал')}</h1>` + form(inp('date',L('Tarix', 'Дата'),'date',today()) + inp('field',L('Sahə', 'Участок'),'text').replace('<input', '<input list="fieldnames"') + fieldHints() +
      sel('type',L('Növ', 'Тип'),TYPES.map(typeName)) +
      inp('text',L('Qeyd (preparat, norma və s.)', 'Заметка (препарат, норма и т. д.)'),'text') + inp('cost',L('Xərc (AZN)', 'Расход (AZN)'),'number','',false) + stockPick + inp('qty',L('Yığılan məhsul (kq), yalnız “Məhsul” növü üçün', 'Урожай (кг), только для типа «Урожай»'),'number','',false) + inp('income',L('Satış gəliri (AZN), yalnız “Məhsul” növü üçün', 'Доход от продажи (AZN), только для типа «Урожай»'),'number','',false), L('Yadda saxla', 'Сохранить')) +
      (db.notes.length ? `<details class="card filters"${Object.values(noteFilter).some(Boolean) ? ' open' : ''}><summary>${L('Filtr və cədvəl', 'Фильтр и таблица')}</summary>${choose('field', L('Sahə', 'Участок'), names.map(n => [n, n]))}${choose('type', L('Növ', 'Тип'), TYPES.map(t => [t, typeName(t)]))}${when('from', L('Bu tarixdən', 'С даты'))}${when('to', L('Bu tarixədək', 'По дату'))}<button type="button" class="sec" id="clearfilter">${L('Filtri təmizlə', 'Сбросить фильтр')}</button><button type="button" class="sec" id="totable">${L('Cədvəl üçün hazırla', 'Подготовить для таблицы')}</button><div id="tablebox"></div></details>` : '') +
      '<div id="notesum"></div><div id="notelist"></div>';
    const draw = () => {
      const rows = filteredNotes(), narrowed = Object.values(noteFilter).some(Boolean);
      document.getElementById('notesum').innerHTML = `<div class="card result">${narrowed ? L('Seçilmiş qeydlər', 'Выбранные записи') + `: <b>${rows.length}</b> · ` : ''}${L('Ümumi xərc', 'Общий расход')}: <b>${fmt(rows.reduce((a, n) => a + (+n.cost || 0), 0))} AZN</b></div>`;
      document.getElementById('notelist').innerHTML = narrowed && !rows.length ? `<div class="empty">${L('Bu filtrə uyğun qeyd yoxdur.', 'Нет записей по этому фильтру.')}</div>` :
        list('notes', n => `<h2>${esc(typeName(n.type))} · ${esc(n.date)}</h2><p><b>${esc(n.field)}</b>: ${esc(n.text)}</p>${n.cost ? `<p>${esc(n.cost)} AZN</p>` : ''}${n.type === 'Məhsul' && n.qty ? `<p>${L('Məhsul', 'Урожай')}: ${esc(n.qty)} ${L('kq', 'кг')}</p>` : ''}${n.type === 'Məhsul' && n.income ? `<p>${L('Gəlir', 'Доход')}: ${esc(n.income)} AZN</p>` : ''}${n.stock && +n.used ? `<p>${L('Anbardan', 'Со склада')}: ${esc(db.stock.find(x => x.id === n.stock)?.name || L('silinmiş material', 'удалённый материал'))}, ${esc(n.used)} ${esc(n.unit)}</p>` : ''}`, rows);
      filter();
    };
    draw();
    const table = document.getElementById('totable');
    if (table) {
      view.querySelectorAll('[data-filter]').forEach(el => el.onchange = () => { noteFilter[el.dataset.filter] = el.value; document.getElementById('tablebox').innerHTML = ''; draw(); });
      document.getElementById('clearfilter').onclick = () => {
        Object.keys(noteFilter).forEach(k => noteFilter[k] = ''); view.querySelectorAll('[data-filter]').forEach(el => el.value = '');
        document.getElementById('tablebox').innerHTML = ''; draw();
      };
      table.onclick = () => {
        const box = document.getElementById('tablebox'); copyBox(box, tableText(filteredNotes()));
        box.insertAdjacentHTML('beforeend', `<p class="muted">${L('Kopyalayıb Google Sheets və ya Excel-də birinci xanaya yapışdırın.', 'Скопируйте и вставьте в первую ячейку Google Sheets или Excel.')}</p>`);
      };
    }
    bindRecord('notes', v => {
      if (TYPES[v.type] !== 'Məhsul') v.qty = v.income = '';
      v.stock = v.stock || ''; v.used = v.used || '';
      if (!v.stock && v.used) { toast('Materialı seçin və ya miqdarı silin.'); return false; }
      if (v.stock && !(+v.used > 0)) { toast('İşlənən miqdarı yazın.'); return false; }
      const item = db.stock.find(x => x.id === v.stock);
      v.unit = item ? item.unit : v.stock && rec ? rec.unit : '';
      return true;
    }, saveNote);
    if (prefill && !rec) {
      const f = view.querySelector('form');
      f.elements.field.value = prefill.field; f.elements.text.value = prefill.text;
      if (prefill.type) f.elements.type.value = Math.max(0, TYPES.indexOf(prefill.type));
      f.elements.cost.value = prefill.cost || '';
      f.insertAdjacentHTML('afterbegin', `<p class="warn">${L('Forma əvvəlcədən doldurulub. Yoxlayın və “Yadda saxla” düyməsinə basın. Anbar materialı seçilməyib.', 'Форма заполнена заранее. Проверьте и нажмите «Сохранить». Материал со склада не выбран.')}</p>`);
    }
    prefill = null;
  },
  soil() {
    view.innerHTML = `<h1>Torpaq analizi</h1><p class="muted">N, P, K üçün laboratoriyanın vahidini də yazın.</p>` +
      form(inp('date','Tarix','date',today()) + inp('field','Sahə','text').replace('<input', '<input list="fieldnames"') + fieldHints() + inp('ph','pH') + inp('ec','EC (dS/m)','number','',false) +
      inp('om','Üzvi maddə (%)','number','',false) + inp('n','Azot N','number','',false) + inp('p','Fosfor P','number','',false) + inp('k','Kalium K','number','',false) + inp('unit','N, P, K vahidi və forması (hesabatdakı kimi, məs. mg/kg P₂O₅)','text','',false) + inp('npk','Əlavə qeyd (metod, laboratoriya)','text','',false), 'Yadda saxla') +
      list('soil', s => { const ph = +s.ph;
        const t = ph < 5.5 ? 'güclü turş' : ph < 6.5 ? 'zəif turş' : ph <= 7.5 ? 'neytrala yaxın' : ph <= 8.5 ? 'qələvi' : 'güclü qələvi';
        return `<h2>${esc(s.field)} · ${esc(s.date)}</h2><p>pH ${esc(s.ph)} (${t}) · EC ${esc(s.ec || '—')} · Üzvi maddə ${esc(s.om || '—')}%</p>${s.n || s.p || s.k ? `<p>N ${esc(s.n || '—')} · P ${esc(s.p || '—')} · K ${esc(s.k || '—')} ${esc(s.unit)}</p>` : ''}<p>${esc(s.npk)}</p><button type="button" class="act" data-soilpdf="${esc(s.id)}">PDF</button> `; });
    bindRecord('soil', v => { if (+v.ph > 14) return toast('pH 0-14 arasında olmalıdır.'), false; if ((v.n || v.p || v.k) && !v.unit.trim()) return toast('N, P, K üçün vahidi yazın.'), false; return true; });
  },
  plants() {
    view.innerHTML = '<h1>Bitki bazası</h1><p class="muted">Başlanğıc siyahıda ad, latın adı və qrup var. Sort və qeydləri özünüz əlavə edin.</p>' +
      form(inp('name','Bitkinin adı','text') + inp('latin','Latın adı','text','',false) + inp('group','Qrup','text','',false) + inp('info','Sort və qeydlər','text','',false), 'Yadda saxla') +
      list('plants', p => `<h2>${esc(p.name)}</h2><p class="muted"><em>${esc(p.latin)}</em>${p.group ? ' · ' + esc(p.group) : ''}</p>${p.info ? `<p>${esc(p.info)}</p>` : ''}`);
    bindRecord('plants');
  },
  data() {
    view.innerHTML = `<h1>Məlumatlarım</h1><div class="card"><p>${db.fields.length} sahə · ${db.notes.length} jurnal qeydi · ${db.soil.length} analiz · ${db.plants.length} bitki · ${db.plans.length} plan · ${db.diags.length} diaqnoz · ${db.tasks.length} tapşırıq · ${db.stock.length} anbar mövqeyi · ${db.passports.length} ağac pasportu · ${db.photos.length} ağac fotosu</p><p class="muted">Məlumatlar yalnız bu cihazın brauzer bazasında saxlanır. Brauzer məlumatlarını silsəniz, itəcək.</p><p class="muted" id="persist"></p></div>
    <div class="card"><h2>Ehtiyat nüsxə</h2>${db.photos.length ? '<p class="muted">Nüsxə ağac fotolarını da əhatə edir və böyük ola bilər. Mətn kopyalamaq əvəzinə fayl kimi yükləyin.</p>' : ''}<button type="button" id="exp">Fayl kimi yüklə</button><button id="copy" class="sec">Nüsxəni mətn kimi kopyala</button><p class="muted" id="lastcopy">${readStore('aqro-backup').at ? 'Sonuncu nüsxə əməliyyatı: ' + new Date(readStore('aqro-backup').at - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10) : 'Hələ nüsxə qeydə alınmayıb.'}</p><button type="button" class="sec" id="saved">Nüsxəni əl ilə saxladım</button></div>
    <div class="card"><h2>Bərpa</h2><p class="muted">Bərpa nüsxədə olan bölmələrdəki hazırkı məlumatları əvəz edir.</p><label>Nüsxə faylı<input id="imp" type="file" accept=".json,application/json"></label>
    <label>və ya nüsxə mətni<textarea id="paste" rows="4"></textarea></label><button id="restore" class="sec">Bərpa et</button></div><div class="lines">${['system', 'about'].map(row).join('')}</div>`;
    const $ = id => document.getElementById(id);
    if (navigator.storage && navigator.storage.persisted) navigator.storage.persisted().then(p => { const el = $('persist'); if (el) el.textContent = p ? 'Brauzer bu yaddaşı qoruyur.' : 'Brauzer yer azalanda məlumatı silə bilər. Nüsxə saxlayın.'; });
    $('exp').onclick = async () => { if (await saveFile(`aqrobilgi-${today()}.json`, backupText())) { markBackup(); const el = $('lastcopy'); if (el) el.textContent = 'Sonuncu nüsxə əməliyyatı: ' + today(); } };
    $('imp').onchange = async e => { const f = e.target.files[0]; if (f) { $('paste').value = await f.text(); toast('Fayl oxundu. “Bərpa et” düyməsinə basın.'); } };
    $('saved').onclick = () => { markBackup(); route(); toast('Qeyd edildi'); };
    $('copy').onclick = () => {
      const fallback = () => { $('paste').value = backupText(); $('paste').select(); toast('Mətni seçib əl ilə kopyalayın.'); };
      navigator.clipboard ? navigator.clipboard.writeText(backupText()).then(() => { markBackup(); toast('Kopyalandı. Mətni etibarlı yerə yapışdırıb saxlayın.'); }, fallback) : fallback();
    };
    $('restore').onclick = async e => {
      const b = e.target;
      if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Əvəz etməyi təsdiqlə'; return; }
      try { await restore($('paste').value); route(); toast('Bərpa edildi'); }
      catch (x) { delete b.dataset.sure; b.textContent = 'Bərpa et'; toast('Nüsxə düzgün deyil. Heç nə dəyişmədi.'); }
    };
  }
};
view.addEventListener('input', e => { if (e.target.id === 'search') filter(); });
view.addEventListener('click', async e => {
  const found = e.target.closest('[data-passport]');
  if (found) { orchard.tree = found.dataset.passport; orchard.compare = []; return; }
  const open = e.target.closest('[data-open]');
  if (open) { fieldId = open.dataset.open; location.hash = 'field'; return; }
  const done = e.target.closest('[data-task]');
  if (done) {
    const t = db.tasks.find(x => x.id === done.dataset.task); if (!t) return;
    done.disabled = true;
    try { const added = await toggleTask(t); await load(); route(); if (added) toast('Növbəti tarix: ' + added.date); }
    catch (x) { done.disabled = false; toast('Saxlamaq alınmadı.'); }
    return;
  }
  const repeat = e.target.closest('[data-repeat]'), log = e.target.closest('[data-log]');
  if (repeat) {
    const n = db.notes.find(x => x.id === repeat.dataset.repeat); if (!n) return;
    prefill = { field: n.field, text: n.text, type: n.type, cost: n.cost }; editing = null; route(); scrollTo(0, 0); return;
  }
  if (log) {
    const t = db.tasks.find(x => x.id === log.dataset.log); if (!t) return;
    prefill = { field: t.field, text: t.text, type: 'Aqronom qeydi' }; location.hash = 'notes'; return;
  }
  const pdf = e.target.closest('[data-soilpdf]');
  if (pdf) { const x = db.soil.find(r => r.id === pdf.dataset.soilpdf); if (x) savePdf(`torpaq-analizi-${x.date}.pdf`, 'Torpaq analizi', soilText(x)); return; }
  const move = e.target.closest('[data-move]');
  if (move) {
    const x = db.stock.find(r => r.id === move.dataset.id), box = move.parentElement.querySelector('input'), amount = Number(box.value);
    if (!x) return;
    if (!(amount > 0 && Number.isFinite(amount))) return toast('Miqdarı yazın.');
    const qty = round3((+x.qty || 0) + amount * Number(move.dataset.move));
    if (qty < 0) return toast('Anbarda bu qədər yoxdur.');
    move.parentElement.querySelectorAll('button').forEach(k => k.disabled = true);
    try {
      await DB.tx(['stock', 'moves'], 'readwrite', t => { t.objectStore('stock').put({ ...x, qty: String(qty), updatedAt: Date.now() }); t.objectStore('moves').put(moveRecord(x.id, round3(amount * Number(move.dataset.move)), Number(move.dataset.move) > 0 ? 'Alış' : 'İstifadə')); });
      await load(); route(); toast('Qalıq yeniləndi'); }
    catch (z) { route(); toast('Saxlamaq alınmadı.'); }
    return;
  }
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const { k, id, act } = b.dataset;
  if (act === 'edit') { editing = { store: k, id }; route(); scrollTo(0, 0); return; }
  if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = ['fields', 'notes', 'tasks'].includes(k) ? L('Silməyi təsdiqlə', 'Подтвердить удаление') : 'Silməyi təsdiqlə'; return; }
  if (k === 'fields' && db.passports.some(t => t.fieldId === id)) { delete b.dataset.sure; b.textContent = L('Sil', 'Удалить'); return toast('Bu sahədə ağac pasportları var. Əvvəlcə “Ağac pasportu”nda ağacları silin.'); }
  try {
    const note = k === 'notes' && db.notes.find(n => n.id === id);
    if (note) await saveNote(note, null); else if (k === 'stock') await removeStock(id); else await DB.remove(k, id);
    await load(); editing = null; route();
  }
  catch (x) { toast('Silmək alınmadı.'); }
});
const GROUP = { about: 'data', system: 'data', peyk: 'farm', orchard: 'farm', passport: 'orchard', convert: 'tools', shortcuts: 'farm', month: 'farm', stock: 'farm', guide: 'farm', fert: 'tools', water: 'tools', trees: 'tools', micro: 'tools', foliar: 'tools', fertigation: 'tools', drip: 'tools', compat: 'tools', calendar: 'tools', fields: 'farm', notes: 'farm', soil: 'farm', plants: 'farm', tasks: 'farm', field: 'farm', academy: 'farm', reports: 'farm', diags: 'farm', diag: 'ai' };
// Bölmənin rəngli başlıq kartı
Object.assign(pages, ORCHARD_PAGES);
Object.assign(pages, FINAL_PAGES);
// Bölmənin rəngli başlıq kartı
function decorate(p) {
  const h = view.querySelector(':scope > h1');
  if (!h || p === 'home') return;
  const box = document.createElement('div'), text = document.createElement('div'), note = h.nextElementSibling;
  box.className = 'phead'; box.dataset.page = p;
  const back = GROUP[p] && GROUP[p] !== 'ai' ? GROUP[p] : 'home';
  box.innerHTML = `<a class="back" href="#${back}" aria-label="Geri">‹</a><i>${svg(p)}</i>`;
  h.before(box); text.append(h);
  if (note && note.matches('p.muted')) text.append(note);
  box.append(text);
}
function route() {
  const raw = location.hash.slice(1), p = Object.hasOwn(pages, raw) ? raw : 'home';
  pages[p]();
  decorate(p);
  filter();
  const tab = GROUP[p] || p;
  document.querySelectorAll('nav a').forEach(a => a.classList.toggle('on', a.hash === '#' + tab));
}
addEventListener('hashchange', () => { if (mic && mic.active()) mic.stop().catch(() => {}); editing = null; query = ''; if (location.hash !== '#notes') prefill = null; route(); scrollTo(0, 0); });
const net = () => document.getElementById('net').textContent = navigator.onLine ? '● Onlayn' : '○ Oflayn';
addEventListener('online', net); addEventListener('offline', net); net();
applySettings();
claudeUse('downloads').then(api => saver = api);
claudeUse('dictation').then(setupMic);
(async () => {
  try {
    await DB.open(); await DB.migrate();
    const seeded = await DB.tx(['meta'], 'readonly', t => t.objectStore('meta').get('seeded'));
    if (!seeded) await DB.replace({ plants: STARTER }, 'seeded');
    await load(); route();
  } catch (e) {
    view.innerHTML = '<div class="empty"><b>Məlumat bazası açılmadı</b>Gizli pəncərədən çıxın, boş yeri yoxlayın və səhifəni yeniləyin.</div>';
    return;
  }
  if (WEB && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
})();
if (WEB && 'serviceWorker' in navigator) {
  const had = !!navigator.serviceWorker.controller;
  let asked = false;
  navigator.serviceWorker.register('sw.js').then(reg => {
    const offer = () => {
      if (!reg.waiting || !had) return;
      const b = document.getElementById('update'); b.hidden = false;
      b.onclick = () => { asked = true; reg.waiting.postMessage('update'); };
    };
    offer();
    reg.addEventListener('updatefound', () => { const w = reg.installing; w.addEventListener('statechange', () => w.state === 'installed' && offer()); });
  }).catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => asked && location.reload());
}
