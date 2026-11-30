// Ağacın rəqəmsal pasportu. Vəziyyət rəngini yalnız istifadəçi seçir; AI rəng və kəsim qərarı vermir.
const STATUS = { '': ['Qeyd olunmayıb', '·'], ok: ['Problem qeyd olunmayıb', '✓'], check: ['Yoxlanmalıdır', '?'], urgent: ['Təcili baxılmalıdır', '!'] };
const LOG_TYPES = ['Müşahidə', 'Budama', 'Dərmanlama', 'Gübrələmə', 'Aqronom rəyi', 'Məhsul'];
const STAGES = ['Budamadan əvvəl', 'Budamadan sonra', 'Qış', 'Yaz', 'Yay', 'Payız', 'Problemli yer (yaxın plan)'];
const MAX_TREES = 1000, MAX_PHOTOS_PER_TREE = 12, MAX_PHOTOS = 300;
const orchard = { field: '', tree: '', status: 'all', compare: [] };
const statusKey = t => Object.hasOwn(STATUS, t.status) ? t.status : '';
const treeCode = t => `${t.row}-${t.num}`;
const fieldNameOf = t => db.fields.find(f => f.id === t.fieldId)?.name || 'Silinmiş sahə';
const treeName = t => `${fieldNameOf(t)}, ${t.row}${ordinal(+t.row)} cərgə, ${t.num}${ordinal(+t.num)} ağac`;
// 1-ci, 3-cü, 6-cı, 10-cu kimi şəkilçilər
function ordinal(n) {
  const last = n % 10, tens = n % 100;
  if (last) return '-' + ['', 'ci', 'ci', 'cü', 'cü', 'ci', 'cı', 'ci', 'ci', 'cu'][last];
  if (tens) return '-' + ({ 10: 'cu', 20: 'ci', 30: 'cu', 40: 'cı', 50: 'ci', 60: 'cı', 70: 'ci', 80: 'ci', 90: 'cı' })[tens];
  return n % 1000 ? '-cü' : '-ci';
}
const byAddress = (a, b) => a.row - b.row || a.num - b.num;
const safePhoto = d => /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(d);
const treeLog = id => db.treelog.filter(e => e.tree === id).sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt - a.updatedAt);
const treePhotos = id => db.photos.filter(p => p.tree === id && safePhoto(p.data)).sort((a, b) => a.date.localeCompare(b.date) || a.updatedAt - b.updatedAt);
function yields(id) {
  const sum = {};
  db.treelog.filter(e => e.tree === id && e.type === 'Məhsul' && e.kg !== '').forEach(e => { const y = e.date.slice(0, 4); sum[y] = (sum[y] || 0) + (+e.kg || 0); });
  return sum;
}
async function makeTrees(fieldId, fromRow, toRow, perRow) {
  const have = new Set(db.passports.filter(t => t.fieldId === fieldId).map(treeCode)), add = [];
  for (let row = fromRow; row <= toRow; row++) for (let num = 1; num <= perRow; num++)
    if (!have.has(`${row}-${num}`)) add.push(clean('passports', { fieldId, row, num, status: '' }));
  if (db.passports.length + add.length > MAX_TREES) throw new Error('limit');
  await DB.tx(['passports'], 'readwrite', t => add.forEach(r => t.objectStore('passports').put(r)));
  return add.length;
}
async function removeTrees(ids) {
  const gone = new Set(ids), logs = db.treelog.filter(e => gone.has(e.tree)), pics = db.photos.filter(p => gone.has(p.tree));
  await DB.tx(['passports', 'treelog', 'photos'], 'readwrite', t => {
    gone.forEach(id => t.objectStore('passports').delete(id));
    logs.forEach(e => t.objectStore('treelog').delete(e.id));
    pics.forEach(p => t.objectStore('photos').delete(p.id));
  });
}
function smallPhoto(file) {
  return new Promise((ok, no) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1024 / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); ok(c.toDataURL('image/jpeg', 0.72));
    };
    img.onerror = () => { URL.revokeObjectURL(url); no(new Error('image')); };
    img.src = url;
  });
}
// İki dəfə basma ilə təsdiq
const sure = (button, text) => { if (button.dataset.sure) return true; button.dataset.sure = 1; button.textContent = text; return false; };
const comparePrompt = (a, b, tree) => `İki foto eyni ağaca aid olaraq istifadəçi tərəfindən seçilib. 1-ci foto: ${a.date}, ${a.stage}. 2-ci foto: ${b.date}, ${b.stage}. Ağacın sortu: ${tree.variety || 'göstərilməyib'}.
Bu başlıqlarla yaz:
1) Müqayisənin etibarlılığı (çəkiliş bucağı, məsafə, işıq, fəsil; eyni ağac olub-olmadığına əmin deyilsənsə, bunu de)
2) Gözə çarpan fərqlər (yalnız fotoda görünənlər)
3) Yerində yoxlanmalı məqamlar
4) Növbəti dəfə müqayisəli foto üçün necə çəkməli
Fəsil fərqini problem kimi göstərmə. Hansı budağın kəsilməli olduğunu və kəsim yerini göstərmə; bunun üçün aqronoma yönləndir. Qəti diaqnoz qoyma.`;

const ORCHARD_PAGES = {
  orchard() {
    view.innerHTML = '<h1>Ağac pasportu</h1><p class="muted">Hər ağacın ünvanı, vəziyyəti və tarixçəsi.</p>';
    const orphan = db.passports.some(t => !db.fields.some(f => f.id === t.fieldId));
    const choices = [...db.fields.map(f => [f.id, f.name]), ...(orphan ? [['?', 'Sahəsi silinmiş ağaclar']] : [])];
    if (!choices.length) { view.insertAdjacentHTML('beforeend', '<div class="empty"><b>Əvvəlcə sahə əlavə edin</b><a href="#fields">Sahələrim bölməsinə keçin</a></div>'); return; }
    if (!choices.some(c => c[0] === orchard.field)) orchard.field = (choices.find(c => db.passports.some(t => t.fieldId === c[0])) || choices[0])[0];
    const mine = db.passports.filter(t => orchard.field === '?' ? !db.fields.some(f => f.id === t.fieldId) : t.fieldId === orchard.field).sort(byAddress);
    const count = k => mine.filter(t => statusKey(t) === k).length;
    const rows = [...new Set(mine.map(t => +t.row))];
    const shown = t => orchard.status === 'all' || statusKey(t) === orchard.status;
    const map = rows.map(r => {
      const trees = mine.filter(t => +t.row === r && shown(t));
      return trees.length ? `<div class="treerow"><b>${r}${ordinal(r)} cərgə</b><div>${trees.map(t => `<button type="button" class="dot s-${statusKey(t) || 'none'}" data-tree="${esc(t.id)}" aria-label="${esc(treeCode(t))}: ${STATUS[statusKey(t)][0]}"><span>${esc(t.num)}</span><i>${STATUS[statusKey(t)][1]}</i></button>`).join('')}</div></div>` : '';
    }).join('');
    // Ağacın nəticəsi: yalnız məhsulu yazılmış ağaclar müqayisə olunur
    const withYield = mine.map(t => [t, yields(t.id)]);
    const years = [...new Set(withYield.flatMap(x => Object.keys(x[1])))].sort().reverse(), year = years[0];
    let ranking = '';
    if (year) {
      const data = withYield.filter(x => x[1][year] !== undefined).map(x => [x[0], x[1][year]]).sort((a, b) => a[1] - b[1]);
      const average = data.reduce((a, x) => a + x[1], 0) / data.length, low = data.filter(x => x[1] < average).slice(0, 5);
      ranking = head(`${year}: məhsul nəticəsi`) + `<div class="card"><p>Məhsulu yazılmış ağac: <b>${data.length}</b> / ${mine.length}. Onların orta göstəricisi: <b>${fmt(average)} kq</b></p>${low.length ? '<p class="muted">Ortadan az olanlar (ən çoxu 5):</p>' + low.map(x => `<button type="button" class="act" data-tree="${esc(x[0].id)}">${esc(treeCode(x[0]))}: ${fmt(x[1])} kq</button> `).join('') : '<p class="muted">Müqayisə üçün ortadan az nəticə yoxdur.</p>'}<p class="muted">Az məhsul özü problem demək deyil: yaş, sort və yığımın tam yazılmaması da təsir edir.</p></div>`;
    }
    view.insertAdjacentHTML('beforeend', `<div class="card"><label>Sahə<select id="ofield">${choices.map(c => `<option value="${esc(c[0])}"${c[0] === orchard.field ? ' selected' : ''}>${esc(c[1])}</option>`).join('')}</select></label>
      ${mine.length ? `<label>Ağacı nömrə ilə tap (cərgə-ağac)<input id="find" inputmode="text" placeholder="3-12"></label><button type="button" class="sec" id="gofind">Aç</button>` : ''}</div>
      ${mine.length ? `<div class="chips filterchips">${[['all', 'Hamısı', mine.length], ...['urgent', 'check', 'ok', ''].map(k => [k, STATUS[k][0], count(k)])].map(([k, n, c]) => `<button type="button" class="chip${orchard.status === k ? ' on' : ''}" data-status="${k}">${k === 'all' ? '' : STATUS[k][1] + ' '}${n}: ${c}</button>`).join('')}</div>
      <div class="card map">${map || '<p class="muted">Bu vəziyyətdə ağac yoxdur.</p>'}</div>${ranking}` : '<div class="empty"><b>Hələ ağac yoxdur</b>Aşağıdan cərgələri yaradın.</div>'}
      ${orchard.field === '?' ? '' : `<details class="card maker"${mine.length ? '' : ' open'}><summary>Ağac əlavə et</summary><form>${inp('from', 'Başlanğıc cərgə nömrəsi', 'number', '1') + inp('to', 'Son cərgə nömrəsi', 'number', '1') + inp('per', 'Hər cərgədə ağac sayı', 'number', '10')}<button>Xəritəni yarat</button><p class="muted">Mövcud ağaclar təkrar yaradılmır. Bir cərgədə say fərqlidirsə, cərgələri ayrıca əlavə edin. Cəmi limit: ${MAX_TREES} ağac.</p></form></details>`}
      ${mine.length ? '<button type="button" class="del" id="wipe">Bu sahənin bütün ağaclarını sil</button>' : ''}`);
    const $ = id => document.getElementById(id);
    $('ofield').onchange = e => { orchard.field = e.target.value; orchard.status = 'all'; route(); };
    view.querySelectorAll('[data-status]').forEach(b => b.onclick = () => { orchard.status = b.dataset.status; route(); });
    view.querySelectorAll('[data-tree]').forEach(b => b.onclick = () => { orchard.tree = b.dataset.tree; orchard.compare = []; location.hash = 'passport'; });
    if ($('gofind')) $('gofind').onclick = () => {
      const m = $('find').value.trim().match(/^(\d+)\s*[-., ]\s*(\d+)$/), t = m && mine.find(x => +x.row === +m[1] && +x.num === +m[2]);
      if (!t) return toast('Bu nömrəli ağac tapılmadı. Nümunə: 3-12');
      orchard.tree = t.id; orchard.compare = []; location.hash = 'passport';
    };
    if (view.querySelector('form')) onSubmit(async v => {
      const [from, to, per] = [+v.from, +v.to, +v.per];
      if (![from, to, per].every(n => Number.isInteger(n) && n >= 1 && n <= 1000) || to < from || per > 200 || to - from >= 100) return toast('Cərgələri yoxlayın: bir dəfəyə ən çoxu 100 cərgə, cərgədə 200 ağac.');
      const button = view.querySelector('form button'); button.disabled = true;
      try { const n = await makeTrees(orchard.field, from, to, per); await load(); orchard.status = 'all'; route(); toast(n ? `${n} ağac əlavə edildi` : 'Bu ağaclar artıq var'); }
      catch (e) { button.disabled = false; toast(e.message === 'limit' ? `Cəmi ${MAX_TREES} ağac limiti aşılır.` : 'Saxlamaq alınmadı.'); }
    });
    if ($('wipe')) $('wipe').onclick = async e => {
      if (!sure(e.target, `${mine.length} ağacı, tarixçə və fotoları ilə silməyi təsdiqlə`)) return;
      try { await removeTrees(mine.map(t => t.id)); await load(); route(); toast('Silindi'); } catch (x) { toast('Silmək alınmadı.'); }
    };
  },
  passport() {
    const t = db.passports.find(x => x.id === orchard.tree);
    if (!t) { view.innerHTML = '<h1>Ağac</h1><div class="empty"><b>Ağac seçilməyib</b><a href="#orchard">Xəritədən seçin</a></div>'; return; }
    const log = treeLog(t.id), photos = treePhotos(t.id), result = Object.entries(yields(t.id)).sort((a, b) => b[0].localeCompare(a[0]));
    const row = db.passports.filter(x => x.fieldId === t.fieldId).sort(byAddress), at = row.findIndex(x => x.id === t.id);
    orchard.compare = orchard.compare.filter(id => photos.some(p => p.id === id));
    view.innerHTML = `<h1>Ağac ${esc(treeCode(t))}</h1><p class="muted">${esc(treeName(t))}</p>
      <div class="pager"><button type="button" class="sec" data-go="${at > 0 ? esc(row[at - 1].id) : ''}"${at > 0 ? '' : ' disabled'}>‹ Əvvəlki</button><a class="act" href="#orchard">Xəritə</a><button type="button" class="sec" data-go="${at < row.length - 1 ? esc(row[at + 1].id) : ''}"${at < row.length - 1 ? '' : ' disabled'}>Sonrakı ›</button></div>
      <div class="card"><h2>Vəziyyət</h2><div class="states">${Object.keys(STATUS).map(k => `<button type="button" class="state s-${k || 'none'}${statusKey(t) === k ? ' on' : ''}" data-set="${k}" aria-pressed="${statusKey(t) === k}"><i>${STATUS[k][1]}</i>${STATUS[k][0]}</button>`).join('')}</div><p class="muted">Rəngi siz və ya aqronom seçirsiniz. AI onu dəyişmir.</p></div>
      <details class="card"><summary>Sort və daimi qeyd${t.variety ? ': ' + esc(t.variety) : ''}</summary><label>Sort<input id="tvariety" maxlength="100" value="${esc(t.variety)}"></label><label>Daimi qeyd (əkilmə ili, calaqaltı və s.)<input id="tnote" maxlength="500" value="${esc(t.note)}"></label><button type="button" id="saveinfo">Yadda saxla</button></details>
      ${head('Foto tarixçəsi')}<div class="card"><label>Mərhələ<select id="stage">${STAGES.map(s => `<option>${s}</option>`).join('')}</select></label><label>Fotonun çəkildiyi tarix<input id="pdate" type="date" value="${today()}"></label><label>Foto əlavə et<input id="pfile" type="file" accept="image/*"></label><p class="muted">Eyni yerdən, eyni bucaqdan və tam ağac görünəcək şəkildə çəkin. ${photos.length} / ${MAX_PHOTOS_PER_TREE} foto.</p></div>
      ${photos.length ? `<div class="gallery">${photos.map(p => `<figure class="${orchard.compare.includes(p.id) ? 'picked' : ''}"><img src="${p.data}" alt="${esc(p.stage)}, ${esc(p.date)}"><figcaption><b>${esc(p.stage)}</b><small>${esc(p.date)}</small>${WEB ? '' : `<button type="button" class="act" data-pick="${esc(p.id)}">${orchard.compare.includes(p.id) ? '✓ Seçilib' : 'Müqayisəyə seç'}</button>`}<button type="button" class="del" data-drop="${esc(p.id)}">Sil</button></figcaption></figure>`).join('')}</div>` : '<div class="empty">Hələ foto yoxdur.</div>'}
      ${WEB ? '<p class="muted">AI foto müqayisəsi yalnız Claude versiyasında var.</p>' : `<button type="button" id="compare"${orchard.compare.length === 2 ? '' : ' disabled'}>AI ilə müqayisə et (${orchard.compare.length}/2)</button><p class="muted">Seçilən 2 foto, çəkiliş tarixi və sort Claude-a göndərilir. AI səhv edə bilər; kəsim qərarı vermir.</p><div id="aiout"></div>`}
      ${head('Ağacın nəticəsi')}<div class="card">${result.length ? result.map(([y, kg]) => `<p><b>${esc(y)}:</b> ${fmt(kg)} kq</p>`).join('') : '<p class="muted">Məhsul yazılmayıb. Aşağıda “Məhsul” növü ilə kq əlavə edin.</p>'}</div>
      ${head('Tarixçəyə əlavə et')}<form class="card">${inp('date', 'Tarix', 'date', today()) + `<label>Növ<select name="type">${LOG_TYPES.map(x => `<option>${x}</option>`).join('')}</select></label>` + inp('text', 'Qeyd', 'text', '', false) + inp('kg', 'Məhsul (kq), yalnız “Məhsul” növü üçün', 'number', '', false)}<button>Əlavə et</button></form>
      ${head('Tarixçə')}${log.length ? log.map(e => `<div class="card"><h2>${esc(e.date)} · ${esc(e.type)}</h2>${e.type === 'Məhsul' && e.kg !== '' ? `<p><b>${esc(e.kg)} kq</b></p>` : ''}${e.type === 'AI müqayisəsi' ? `<details><summary>Nəticəni aç</summary><p class="answer">${esc(e.text)}</p></details>` : e.text ? `<p>${esc(e.text)}</p>` : ''}<button type="button" class="del" data-unlog="${esc(e.id)}">Sil</button></div>`).join('') : '<div class="empty">Tarixçə boşdur.</div>'}
      <button type="button" class="sec" id="treepdf">Pasportu PDF kimi saxla</button><button type="button" class="del" id="droptree">Ağacı sil</button>`;
    const $ = id => document.getElementById(id);
    const save = async (store, record, message) => {
      try { await DB.put(store, record); await load(); route(); if (message) toast(message); return true; }
      catch (e) { toast('Saxlamaq alınmadı. Yaddaşda boş yeri yoxlayın.'); return false; }
    };
    view.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { if (b.dataset.go) { orchard.tree = b.dataset.go; orchard.compare = []; route(); } });
    view.querySelectorAll('[data-set]').forEach(b => b.onclick = () => {
      if (b.dataset.set === statusKey(t)) return;
      const entry = clean('treelog', { tree: t.id, date: today(), type: 'Vəziyyət', text: STATUS[b.dataset.set][0] });
      DB.tx(['passports', 'treelog'], 'readwrite', x => { x.objectStore('passports').put({ ...t, status: b.dataset.set, updatedAt: Date.now() }); x.objectStore('treelog').put(entry); })
        .then(load).then(route, () => toast('Saxlamaq alınmadı.'));
    });
    $('saveinfo').onclick = () => save('passports', clean('passports', { ...t, variety: $('tvariety').value.trim(), note: $('tnote').value.trim(), updatedAt: Date.now() }), 'Saxlanıldı');
    $('pfile').onchange = async e => {
      const file = e.target.files[0]; if (!file) return;
      if (photos.length >= MAX_PHOTOS_PER_TREE || db.photos.length >= MAX_PHOTOS) return toast(`Foto limiti dolub (ağacda ${MAX_PHOTOS_PER_TREE}, cəmi ${MAX_PHOTOS}). Köhnə fotonu silin.`);
      const stage = $('stage').value, date = $('pdate').value || today(); e.target.disabled = true;
      let data;
      try { data = await smallPhoto(file); } catch (x) { e.target.disabled = false; return toast('Foto açılmadı. JPG formatında başqa foto seçin.'); }
      if (!await save('photos', clean('photos', { tree: t.id, date, stage, data }), 'Foto əlavə edildi')) e.target.disabled = false;
    };
    view.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => {
      const id = b.dataset.pick;
      orchard.compare = orchard.compare.includes(id) ? orchard.compare.filter(x => x !== id) : [...orchard.compare, id].slice(-2);
      const y = scrollY; route(); scrollTo(0, y);
    });
    view.querySelectorAll('[data-drop]').forEach(b => b.onclick = async () => {
      if (!sure(b, 'Silməyi təsdiqlə')) return;
      try { await DB.remove('photos', b.dataset.drop); await load(); route(); } catch (x) { toast('Silmək alınmadı.'); }
    });
    view.querySelectorAll('[data-unlog]').forEach(b => b.onclick = async () => {
      if (!sure(b, 'Silməyi təsdiqlə')) return;
      try { await DB.remove('treelog', b.dataset.unlog); await load(); route(); } catch (x) { toast('Silmək alınmadı.'); }
    });
    if ($('compare')) $('compare').onclick = async e => {
      const pair = photos.filter(p => orchard.compare.includes(p.id)); if (pair.length !== 2) return;
      e.target.disabled = true;
      const box = () => orchard.tree === t.id ? $('aiout') : null;
      box().innerHTML = '<div class="card"><p class="answer" id="aitext">AI fotolara baxır...</p></div>';
      let text = null;
      try {
        text = await askClaude({ tier: 'default', prompt: comparePrompt(pair[0], pair[1], t), image: pair[0].data, more: [pair[1].data] }, partial => { const el = box() && $('aitext'); if (el) el.textContent = partial; });
      } catch (x) { toast(AI_ERRORS[x.code] || 'AI cavabı alınmadı. Yenidən cəhd edin.'); }
      if (text === null) { if (box()) { box().innerHTML = ''; e.target.disabled = false; } return; }
      if (!db.passports.some(x => x.id === t.id)) return;
      const entry = clean('treelog', { tree: t.id, date: today(), type: 'AI müqayisəsi', text: `Müqayisə: ${pair[0].date} (${pair[0].stage}) və ${pair[1].date} (${pair[1].stage}). AI ehtimalıdır, yoxlanmayıb.\n\n${text}` });
      try { await DB.put('treelog', entry); await load(); } catch (x) { return toast('Nəticə saxlanmadı. Mətni kopyalayın.'); }
      if (box() && location.hash === '#passport') { route(); const el = view.querySelector('[data-unlog="' + entry.id + '"]'); if (el) { const d = el.parentElement.querySelector('details'); d.open = true; el.parentElement.scrollIntoView(); } }
      toast('Müqayisə tarixçəyə yazıldı');
    };
    onSubmit(v => {
      if (v.type !== 'Məhsul') v.kg = '';
      if (v.type === 'Məhsul' && v.kg === '') return toast('Məhsulun miqdarını (kq) yazın.');
      if (v.type !== 'Məhsul' && !v.text.trim()) return toast('Qeydi yazın.');
      view.querySelector('form button').disabled = true;
      save('treelog', clean('treelog', { ...v, tree: t.id }), 'Tarixçəyə əlavə edildi');
    });
    $('treepdf').onclick = () => savePdf(`agac-${t.row}-${t.num}.pdf`, 'Ağac pasportu ' + treeCode(t), [treeName(t), `Sort: ${t.variety || '-'}`, `Daimi qeyd: ${t.note || '-'}`, `Vəziyyət (istifadəçi qeydi): ${STATUS[statusKey(t)][0]}`, `Foto sayı: ${photos.length} (fotolar bu sənədə daxil deyil)`, '', 'Məhsul:', ...(result.length ? result.map(([y, kg]) => `${y}: ${fmt(kg)} kq`) : ['yazılmayıb']), '', 'Tarixçə:', ...(log.length ? log.map(e => `${e.date} · ${e.type}${e.kg !== '' ? ' · ' + e.kg + ' kq' : ''}: ${e.text}`) : ['boşdur'])].join('\n'));
    $('droptree').onclick = async e => {
      if (!sure(e.target, 'Ağacı tarixçəsi və fotoları ilə silməyi təsdiqlə')) return;
      try { await removeTrees([t.id]); await load(); location.hash = 'orchard'; toast('Ağac silindi'); } catch (x) { toast('Silmək alınmadı.'); }
    };
  }
};
