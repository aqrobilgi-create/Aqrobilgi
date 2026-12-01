// IndexedDB qatı. Hər qeydin unikal id və yenilənmə vaxtı var (gələcək sinxronizasiya üçün).
const SCHEMA = {
  fields: ['name', 'area', 'crop', 'gps', 'variety', 'rootstock', 'trees', 'budget', 'ring', 'ndvi'],
  notes: ['date', 'field', 'type', 'text', 'cost', 'qty', 'income', 'stock', 'used', 'unit'],
  diags: ['date', 'plant', 'field', 'text'],
  soil: ['date', 'field', 'ph', 'ec', 'om', 'npk', 'n', 'p', 'k', 'unit'],
  tasks: ['date', 'field', 'text', 'done', 'every', 'child'],
  stock: ['name', 'kind', 'unit', 'qty', 'min', 'price'],
  moves: ['date', 'item', 'amount', 'reason'],
  passports: ['fieldId', 'row', 'num', 'status', 'variety', 'note'],
  treelog: ['tree', 'date', 'type', 'text', 'kg'],
  photos: ['tree', 'date', 'stage', 'data'],
  plants: ['name', 'latin', 'group', 'info'],
  plans: ['date', 'field', 'm3', 'done']
};
const STORES = Object.keys(SCHEMA);
const newId = () => Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
// Foto sıxılmış mətn kimi saxlanır, ona görə limiti böyükdür
const limitFor = (store, k) => store === 'fields' && k === 'ndvi' ? 200000 : store === 'fields' && k === 'ring' ? 40000 : store === 'photos' && k === 'data' ? 1500000 : (store === 'diags' || store === 'treelog') && k === 'text' ? 20000 : 2000;
// Yalnız tanınan sahələri mətn kimi saxlayır
function clean(store, x) {
  if (!x || typeof x !== 'object' || Array.isArray(x)) throw new Error('bad record');
  const r = { id: typeof x.id === 'string' && x.id ? x.id : newId(), updatedAt: Number(x.updatedAt) || Date.now() };
  SCHEMA[store].forEach(k => r[k] = String(x[k] ?? '').slice(0, limitFor(store, k)));
  return r;
}
const DB = {
  h: null,
  open() {
    return new Promise((ok, no) => {
      const q = indexedDB.open('aqrobilgi', 7);
      q.onupgradeneeded = () => [...STORES, 'meta'].forEach(s => { if (!q.result.objectStoreNames.contains(s)) q.result.createObjectStore(s, { keyPath: 'id' }); });
      q.onblocked = () => no(new Error('blocked'));
      q.onsuccess = () => { DB.h = q.result; DB.h.onversionchange = () => DB.h.close(); ok(); };
      q.onerror = () => no(q.error);
    });
  },
  // Əməliyyat yalnız tranzaksiya tam bitdikdə uğurlu sayılır
  tx(stores, mode, fn) {
    return new Promise((ok, no) => {
      const t = DB.h.transaction(stores, mode); let out;
      t.oncomplete = () => ok(out && out.result);
      t.onabort = t.onerror = () => no(t.error);
      out = fn(t);
    });
  },
  all: s => DB.tx([s], 'readonly', t => t.objectStore(s).getAll()),
  put: (s, r) => DB.tx([s], 'readwrite', t => { t.objectStore(s).put(r); }),
  remove: (s, id) => DB.tx([s], 'readwrite', t => { t.objectStore(s).delete(id); }),
  replace(data, flag) {
    const names = Object.keys(data);
    return DB.tx([...names, 'meta'], 'readwrite', t => {
      names.forEach(s => { const o = t.objectStore(s); o.clear(); data[s].forEach(r => o.put(r)); });
      if (flag) t.objectStore('meta').put({ id: flag });
    });
  },
  // v0.1-v0.3 localStorage məlumatlarını bir dəfə köçürür; köhnə nüsxə silinmir
  async migrate() {
    if (await DB.tx(['meta'], 'readonly', t => t.objectStore('meta').get('migrated'))) return;
    let old = null;
    try { old = JSON.parse(localStorage.getItem('aqrobilgi-v1')); } catch (e) {}
    const data = {};
    ['fields', 'notes', 'soil'].forEach(s => {
      if (old && Array.isArray(old[s])) data[s] = old[s].filter(x => x && typeof x === 'object').map((x, i) => clean(s, { ...x, updatedAt: Date.now() + i }));
    });
    await DB.replace(data, 'migrated');
  }
};
// Başlanğıc kataloq: yalnız ad, latın adı və qrup
const STARTER = [
  ['Alma','Malus domestica','Meyvə'],['Armud','Pyrus communis','Meyvə'],['Nar','Punica granatum','Meyvə'],['Xurma (Şərq xurması)','Diospyros kaki','Meyvə'],
  ['Şaftalı','Prunus persica','Meyvə'],['Ərik','Prunus armeniaca','Meyvə'],['Gilas','Prunus avium','Meyvə'],['Fındıq','Corylus avellana','Çərəz'],
  ['Qoz','Juglans regia','Çərəz'],['Badam','Prunus dulcis','Çərəz'],['Üzüm','Vitis vinifera','Üzümçülük'],['Zeytun','Olea europaea','Meyvə'],
  ['Pomidor','Solanum lycopersicum','Tərəvəz'],['Xiyar','Cucumis sativus','Tərəvəz'],['Kartof','Solanum tuberosum','Tərəvəz'],['Soğan','Allium cepa','Tərəvəz'],
  ['Buğda (yumşaq)','Triticum aestivum','Taxıl'],['Arpa','Hordeum vulgare','Taxıl'],['Qarğıdalı','Zea mays','Taxıl'],['Pambıq','Gossypium hirsutum','Texniki']
].map(([name, latin, group], i) => ({ id: 'start-' + i, updatedAt: 0, name, latin, group, info: '' }));
