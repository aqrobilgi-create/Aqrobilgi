// AgroMarket: çoxsatıcılı bazar. Bu versiyada YERLİ SINAQ REJİMİ: məlumat yalnız bu cihazda saxlanır.
// Bulud rejimi (Supabase) üçün sxem supabase-schema.sql faylındadır, amma bu versiyada qoşulmayıb.
const MARKET = (() => {
  'use strict';
  const REGIONS = ['Bakı', 'Abşeron', 'Xaçmaz', 'Quba', 'Qusar', 'Şabran', 'Siyəzən', 'Şamaxı', 'İsmayıllı', 'Qəbələ', 'Oğuz', 'Şəki', 'Zaqatala', 'Balakən', 'Qax', 'Gəncə', 'Göygöl', 'Tovuz', 'Qazax', 'Ağstafa', 'Mingəçevir', 'Yevlax', 'Bərdə', 'Ağdam', 'Ağcabədi', 'Göyçay', 'Ucar', 'Kürdəmir', 'Hacıqabul', 'Şirvan', 'Sabirabad', 'Saatlı', 'İmişli', 'Salyan', 'Neftçala', 'Lənkəran', 'Astara', 'Masallı', 'Lerik', 'Yardımlı', 'Cəlilabad', 'Naxçıvan', 'Digər'];
  const UNITS = ['kg', 'ton', 'l', 'pcs', 'pack', 'bag', 'service'];
  const TYPES = ['farmer', 'company', 'shop', 'individual', 'equipment'];
  const REASONS = ['fraud', 'wrong', 'banned', 'spam', 'other'];
  const DEFAULT_CATS = [['fert', '🧪'], ['prot', '🛡️'], ['seed', '🌱'], ['sapling', '🌳'], ['machinery', '🚜'], ['irrig', '💧'], ['parts', '⚙️'], ['fruit', '🍎'], ['veg', '🥕'], ['grain', '🌾'], ['nuts', '🥜'], ['services', '🤝'], ['other', '📦']];
  const LOCALE = { az: 'az-AZ', en: 'en-GB', tr: 'tr-TR', de: 'de-DE', ru: 'ru-RU', ar: 'ar-u-nu-latn', es: 'es-ES', fr: 'fr-FR' };
  const MAXIMG = 5;

  // ---------- yerli verilənlər bazası ----------
  const STORES = ['categories', 'sellers', 'products', 'favorites', 'reports', 'events', 'meta'];
  let h = null;
  const D = { categories: [], sellers: [], products: [], favorites: [], reports: [], events: [], cfg: { id: 'cfg', lang: '', admin: false } };
  const open = () => new Promise((ok, no) => {
    const q = indexedDB.open('aqromarket', 1);
    q.onupgradeneeded = () => STORES.forEach(s => { if (!q.result.objectStoreNames.contains(s)) q.result.createObjectStore(s, { keyPath: 'id' }); });
    q.onsuccess = () => { h = q.result; h.onversionchange = () => h.close(); ok(); };
    q.onerror = () => no(q.error); q.onblocked = () => no(new Error('blocked'));
  });
  const tx = (names, mode, fn) => new Promise((ok, no) => {
    const t = h.transaction(names, mode); let out;
    t.oncomplete = () => ok(out && out.result); t.onabort = t.onerror = () => no(t.error);
    out = fn(t);
  });
  const getAll = s => tx([s], 'readonly', t => t.objectStore(s).getAll());
  const put = (s, r) => tx([s], 'readwrite', t => { t.objectStore(s).put(r); });
  const remove = (s, id) => tx([s], 'readwrite', t => { t.objectStore(s).delete(id); });
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 10));

  async function load() {
    if (!h) await open();
    const [categories, sellers, products, favorites, reports, events, meta] = await Promise.all(STORES.map(getAll));
    Object.assign(D, { categories, sellers, products, favorites, reports, events });
    const cfg = meta.find(x => x.id === 'cfg'); if (cfg) D.cfg = { ...D.cfg, ...cfg };
    if (!meta.find(x => x.id === 'seeded')) await seed();
  }
  async function seed() {
    const cats = DEFAULT_CATS.map(([key, icon], i) => ({ id: 'cat-' + key, key, icon, name: '', order: i }));
    const now = Date.now(), day = 86400000;
    const store = (id, type, name, region, i) => ({ id, type, name, logo: '', desc: '', region, city: '', phone: '', whatsapp: '', status: 'approved', created: now - (20 + i) * day, sample: true });
    const sellers = [store('sample-s1', 'farmer', 'Nümunə fermer təsərrüfatı', 'Xaçmaz', 1), store('sample-s2', 'shop', 'Nümunə aqro-mağaza', 'Gəncə', 2), store('sample-s3', 'equipment', 'Nümunə texnika təchizatı', 'Bakı', 3)];
    const prod = (n, name, cat, price, unit, qty, region, sid, featured) => ({ id: 'sample-p' + n, sellerId: sid, name, cat: 'cat-' + cat, images: [], desc: 'Nümunə elan. Bu məlumat real deyil.', price, unit, qty: String(qty), region, city: '', phone: '', whatsapp: '', created: now - n * day, status: 'active', featured: !!featured, sample: true });
    const products = [
      prod(1, 'Nar (nümunə)', 'fruit', 2.5, 'kg', 800, 'Göyçay', 'sample-s1', true), prod(2, 'Qoz (nümunə)', 'nuts', 9, 'kg', 300, 'Xaçmaz', 'sample-s1', true),
      prod(3, 'Alma tingi (nümunə)', 'sapling', 4, 'pcs', 1200, 'Quba', 'sample-s1'), prod(4, 'Karbamid (nümunə)', 'fert', 55, 'bag', 100, 'Gəncə', 'sample-s2', true),
      prod(5, 'Pomidor toxumu (nümunə)', 'seed', 6, 'pack', 500, 'Gəncə', 'sample-s2'), prod(6, 'Damcı borusu (nümunə)', 'irrig', 0.8, 'pcs', 2000, 'Gəncə', 'sample-s2'),
      prod(7, 'Mini traktor (nümunə)', 'machinery', 14500, 'pcs', 2, 'Bakı', 'sample-s3'), prod(8, 'Buğda (nümunə)', 'grain', 0.55, 'kg', 20000, 'Bərdə', 'sample-s1')];
    await tx(['categories', 'sellers', 'products', 'meta'], 'readwrite', t => {
      cats.forEach(c => t.objectStore('categories').put(c)); sellers.forEach(s => t.objectStore('sellers').put(s)); products.forEach(p => t.objectStore('products').put(p)); t.objectStore('meta').put({ id: 'seeded' });
    });
    Object.assign(D, { categories: cats, sellers: [...D.sellers, ...sellers], products: [...D.products, ...products] });
  }
  const saveCfg = () => put('meta', D.cfg);

  // ---------- dil ----------
  const appLang = () => { try { return JSON.parse(localStorage.getItem('aqro-settings') || '{}').lang === 'ru' ? 'ru' : 'az'; } catch (e) { return 'az'; } };
  const lang = () => MARKET_LANGS.some(l => l[0] === D.cfg.lang) ? D.cfg.lang : appLang();
  const li = () => Math.max(0, MARKET_LANGS.findIndex(l => l[0] === lang()));
  const t = (k, v) => { const row = MARKET_I18N[k]; let s = row ? (row[li()] || row[1] || k) : k; if (v) for (const x in v) s = s.replace('{' + x + '}', v[x]); return s; };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = n => `${Number(n).toLocaleString(LOCALE[lang()], { maximumFractionDigits: 2 })} AZN`;
  const date = ts => new Date(ts).toLocaleDateString(LOCALE[lang()]);

  // ---------- köməkçilər ----------
  const digits = s => String(s || '').replace(/\D/g, '');
  function intl(s) {
    let d = digits(s); if (!d) return '';
    if (d.startsWith('00')) d = d.slice(2); else if (d.startsWith('0')) d = '994' + d.slice(1); else if (d.length === 9) d = '994' + d;
    return d.length >= 11 && d.length <= 15 ? d : '';
  }
  const catOf = id => D.categories.find(c => c.id === id);
  const catName = c => c ? (c.key ? t('c_' + c.key) : c.name) : '';
  const sellerOf = p => D.sellers.find(s => s.id === p.sellerId);
  const mine = () => D.sellers.find(s => s.id === 'me');
  const visible = p => { const s = sellerOf(p); return p.status === 'active' && !!s && s.status === 'approved'; };
  const ev = id => D.events.find(e => e.id === id) || { id, views: 0, calls: 0, wa: 0 };
  const isFav = id => D.favorites.some(f => f.id === id);
  async function bump(id, key) { const e = { ...ev(id) }; e[key]++; await put('events', e); D.events = [...D.events.filter(x => x.id !== id), e]; }
  async function shrink(file, max, q) {
    let bmp;
    try { bmp = await createImageBitmap(file); } catch (e) {
      bmp = await new Promise((ok, no) => { const i = new Image(), u = URL.createObjectURL(file); i.onload = () => { URL.revokeObjectURL(u); ok(i); }; i.onerror = () => { URL.revokeObjectURL(u); no(new Error('img')); }; i.src = u; });
    }
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height)), w = Math.max(1, Math.round(bmp.width * k)), hh = Math.max(1, Math.round(bmp.height * k));
    const c = document.createElement('canvas'); c.width = w; c.height = hh;
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, hh); x.drawImage(bmp, 0, 0, w, hh);
    if (bmp.close) bmp.close();
    return c.toDataURL('image/jpeg', q);
  }

  // ---------- vəziyyət ----------
  let root = null, bridge = null, F = null, busy = 0;
  const S = { view: 'home', param: '', stack: [], q: '', cat: '', region: '', min: '', max: '', sort: 'new', acct: 'products', adm: 'stats' };
  const TOP = ['home', 'stores', 'fav', 'account', 'admin'];
  function go(view, param) {
    if (TOP.includes(view)) S.stack = []; else { S.stack.push({ view: S.view, param: S.param, y: scrollY }); try { history.pushState({ mk: 1 }, ''); } catch (e) {} }
    S.view = view; S.param = param || ''; F = null; render(); scrollTo(0, 0);
  }
  function back() { if (S.stack.length) { const p = S.stack.pop(); S.view = p.view; S.param = p.param; F = null; render(); scrollTo(0, p.y || 0); } else go('home'); }
  addEventListener('popstate', e => {
    if (!root || !root.isConnected || location.hash !== '#market') return;
    if (S.stack.length) { const p = S.stack.pop(); S.view = p.view; S.param = p.param; F = null; render(); scrollTo(0, p.y || 0); }
  });

  // ---------- görünüşlər ----------
  const badge = st => `<span class="mk-badge ${esc(st)}">${esc(t('st_' + st))}</span>`;
  const sampleBadge = x => x.sample ? `<span class="mk-badge sample">${esc(t('sample'))}</span>` : '';
  function thumb(p) {
    const c = catOf(p.cat);
    return p.images[0] ? `<img src="${esc(p.images[0])}" alt="" loading="lazy">` : `<span class="mk-ph">${esc(c ? c.icon : '📦')}</span>`;
  }
  const card = (p, own) => {
    const s = sellerOf(p);
    return `<a class="mk-card" href="#market" data-a="item" data-id="${esc(p.id)}"><div class="mk-img">${thumb(p)}${p.featured ? '<span class="mk-star">★</span>' : ''}</div>
      <div class="mk-cb"><b>${esc(p.name)}</b><strong>${esc(money(p.price))} <small>/ ${esc(t('u_' + p.unit))}</small></strong><small>📍 ${esc(p.region)}${p.city ? ', ' + esc(p.city) : ''}</small>
      <span class="mk-row">${sampleBadge(p)}${own ? badge(p.status) : ''}${!own && s ? `<small>${esc(s.name)}</small>` : ''}</span></div></a>`;
  };
  const grid = (list, own) => list.length ? `<div class="mk-grid">${list.map(p => card(p, own)).join('')}</div>` : `<p class="mk-empty">${esc(t('no_results'))}</p>`;
  const opts = (list, sel, all) => (all ? `<option value="">${esc(all)}</option>` : '') + list.map(([v, l]) => `<option value="${esc(v)}"${v === sel ? ' selected' : ''}>${esc(l)}</option>`).join('');
  const catOpts = (sel, all) => opts(D.categories.slice().sort((a, b) => a.order - b.order).map(c => [c.id, `${c.icon} ${catName(c)}`]), sel, all);
  const regOpts = (sel, all) => opts(REGIONS.map(r => [r, r]), sel, all);
  const unitOpts = sel => opts(UNITS.map(u => [u, t('u_' + u)]), sel);
  const typeOpts = sel => opts(TYPES.map(x => [x, t('t_' + x)]), sel);

  function head() {
    const tabs = [['home', t('home')], ['stores', t('stores')], ['fav', `${t('favorites')}${D.favorites.length ? ' (' + D.favorites.length + ')' : ''}`], ['account', t('my_account')]];
    if (D.cfg.admin) tabs.push(['admin', t('admin')]);
    const detail = !TOP.includes(S.view);
    return `<div class="mk-top">${detail ? `<button type="button" class="mk-back" data-a="back" aria-label="${esc(t('back'))}">${root.dir === 'rtl' ? '›' : '‹'}</button>` : ''}<b class="mk-brand">AgroMarket</b>
      <select id="mk-lang" aria-label="${esc(t('language'))}">${MARKET_LANGS.map(([c, n]) => `<option value="${c}"${c === lang() ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></div>
      <div class="mk-tabs" role="tablist">${tabs.map(([v, l]) => `<a href="#market" data-a="tab" data-v="${v}" class="${S.view === v ? 'on' : ''}">${esc(l)}</a>`).join('')}</div>
      <div class="mk-demo"><b>${esc(t('demo_title'))}</b> ${esc(t('demo_text'))}</div>`;
  }
  const searchForm = () => `<form class="mk-search" data-form="search"><input name="q" value="${esc(S.q)}" placeholder="${esc(t('search_ph'))}" aria-label="${esc(t('search_ph'))}" enterkeyhint="search"><button type="submit">${esc(t('search'))}</button></form>`;
  const sec = (title, link, body) => `<div class="mk-sec"><h2>${esc(title)}</h2>${link || ''}</div>${body}`;
  const seeAll = (a, extra) => `<a href="#market" class="mk-more" data-a="${a}"${extra || ''}>${esc(t('see_all'))}</a>`;

  const VIEWS = {
    home() {
      const pub = D.products.filter(visible), newest = pub.slice().sort((a, b) => b.created - a.created);
      const counts = new Map(); pub.forEach(p => counts.set(p.region, (counts.get(p.region) || 0) + 1));
      const regs = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 10);
      const feat = pub.filter(p => p.featured).slice(0, 6), shops = D.sellers.filter(s => s.status === 'approved');
      return searchForm() +
        sec(t('categories'), '', `<div class="mk-cats">${D.categories.slice().sort((a, b) => a.order - b.order).map(c => `<a href="#market" class="mk-cat" data-a="cat" data-id="${esc(c.id)}"><i>${esc(c.icon)}</i><span>${esc(catName(c))}</span></a>`).join('')}</div>`) +
        (feat.length ? sec(t('featured'), '', `<div class="mk-hscroll">${feat.map(p => card(p)).join('')}</div>`) : '') +
        sec(t('latest'), seeAll('all'), grid(newest.slice(0, 6))) +
        (regs.length ? sec(t('regions'), '', `<div class="mk-chips">${regs.map(([r, n]) => `<a href="#market" class="mk-chip" data-a="region" data-id="${esc(r)}">${esc(r)} <small>${n}</small></a>`).join('')}</div>`) : '') +
        (shops.length ? sec(t('stores'), seeAll('tab', ' data-v="stores"'), `<div class="mk-shops">${shops.slice(0, 6).map(shopCard).join('')}</div>`) : '') +
        `<div class="mk-cta"><b>${esc(t('cta_title'))}</b><p>${esc(t('cta_text'))}</p><a href="#market" class="mk-btn" data-a="tab" data-v="account">${esc(mine() ? t('my_account') : t('become_seller'))}</a></div>`;
    },
    list() {
      const f = S, list = filtered();
      return `<form class="mk-filters" data-form="filter">${searchFormInner()}<div class="mk-two"><label>${esc(t('p_cat'))}<select name="cat">${catOpts(f.cat, t('cat_all'))}</select></label><label>${esc(t('region'))}<select name="region">${regOpts(f.region, t('region_all'))}</select></label>
        <label>${esc(t('price_from'))}<input name="min" inputmode="decimal" value="${esc(f.min)}"></label><label>${esc(t('price_to'))}<input name="max" inputmode="decimal" value="${esc(f.max)}"></label></div>
        <label>${esc(t('sort'))}<select name="sort">${opts([['new', t('newest')], ['asc', t('price_asc')], ['desc', t('price_desc')]], f.sort)}</select></label>
        <div class="mk-two"><button type="submit">${esc(t('apply'))}</button><button type="button" class="alt" data-a="clearf">${esc(t('clear'))}</button></div></form>
        <p class="mk-count">${esc(t('results', { n: list.length }))}</p>${grid(list)}`;
    },
    item() {
      const p = D.products.find(x => x.id === S.param); if (!p) return `<p class="mk-empty">${esc(t('no_results'))}</p>`;
      const s = sellerOf(p), c = catOf(p.cat), own = !!s && s.id === 'me', phone = intl(p.phone || (s && s.phone)), wa = intl(p.whatsapp || (s && s.whatsapp));
      const shown = p.images.length ? p.images : [];
      const contact = p.sample || !s || s.sample ? `<p class="mk-note">${esc(t('no_contact'))}</p>` : `<div class="mk-two">${phone ? `<a class="mk-btn" href="tel:+${phone}" data-a="tap" data-k="calls" data-id="${esc(p.id)}">📞 ${esc(t('call'))}</a>` : ''}${wa ? `<a class="mk-btn wa" href="https://wa.me/${wa}" target="_blank" rel="noopener" data-a="tap" data-k="wa" data-id="${esc(p.id)}">💬 ${esc(t('wa_write'))}</a>` : ''}</div>`;
      return `<div class="mk-gallery">${shown.length ? `<img id="mk-big" src="${esc(shown[0])}" alt="${esc(p.name)}">${shown.length > 1 ? `<div class="mk-thumbs">${shown.map((u, i) => `<button type="button" data-a="pic" data-i="${i}" aria-label="${i + 1}"><img src="${esc(u)}" alt=""></button>`).join('')}</div>` : ''}` : `<div class="mk-bigph">${esc(c ? c.icon : '📦')}</div>`}</div>
        <h2 class="mk-title">${esc(p.name)} ${sampleBadge(p)}${own ? badge(p.status) : ''}</h2><p class="mk-price">${esc(money(p.price))} <small>/ ${esc(t('u_' + p.unit))}</small></p>
        <dl class="mk-facts"><dt>${esc(t('p_cat'))}</dt><dd>${esc(c ? c.icon + ' ' + catName(c) : '')}</dd>${p.qty !== '' ? `<dt>${esc(t('p_qty'))}</dt><dd>${esc(p.qty)} ${esc(t('u_' + p.unit))}</dd>` : ''}<dt>${esc(t('region'))}</dt><dd>${esc(p.region)}${p.city ? ', ' + esc(p.city) : ''}</dd><dt>${esc(t('published'))}</dt><dd>${esc(date(p.created))}</dd></dl>
        ${p.desc ? `<p class="mk-desc">${esc(p.desc)}</p>` : ''}
        ${s ? `<a class="mk-seller" href="#market" data-a="store" data-id="${esc(s.id)}">${s.logo ? `<img src="${esc(s.logo)}" alt="">` : '<i>🏪</i>'}<span><small>${esc(t('seller'))}</small><b>${esc(s.name)}</b><small>${esc(t('t_' + s.type))} · ${esc(s.region)}</small></span><em>›</em></a>` : ''}
        ${contact}<p class="mk-note">${esc(t('direct_note'))}</p>
        <div class="mk-two"><button type="button" class="alt" data-a="fav" data-id="${esc(p.id)}">${isFav(p.id) ? '♥ ' + esc(t('fav_remove')) : '♡ ' + esc(t('fav_add'))}</button><button type="button" class="alt" data-a="share" data-id="${esc(p.id)}">⤴ ${esc(t('share'))}</button></div>
        ${own ? '' : `<details class="mk-report"><summary>⚑ ${esc(t('report'))}</summary><form data-form="report" data-id="${esc(p.id)}"><label>${esc(t('report_reason'))}<select name="reason">${opts(REASONS.map(r => [r, t('r_' + r)]), '')}</select></label><button type="submit">${esc(t('send'))}</button></form></details>`}`;
    },
    stores() { const list = D.sellers.filter(s => s.status === 'approved'); return sec(t('stores'), '', list.length ? `<div class="mk-shops col">${list.map(shopCard).join('')}</div>` : `<p class="mk-empty">${esc(t('no_results'))}</p>`); },
    store() {
      const s = D.sellers.find(x => x.id === S.param); if (!s) return `<p class="mk-empty">${esc(t('no_results'))}</p>`;
      const list = D.products.filter(p => p.sellerId === s.id && visible(p)), own = s.id === 'me', phone = intl(s.phone), wa = intl(s.whatsapp);
      return `<div class="mk-store">${s.logo ? `<img src="${esc(s.logo)}" alt="">` : '<i>🏪</i>'}<div><h2>${esc(s.name)} ${sampleBadge(s)}${own ? badge(s.status) : ''}</h2><small>${esc(t('t_' + s.type))} · 📍 ${esc(s.region)}${s.city ? ', ' + esc(s.city) : ''}</small><small>${esc(t('s_registered'))}: ${esc(date(s.created))}</small></div></div>
        ${s.desc ? `<p class="mk-desc">${esc(s.desc)}</p>` : ''}
        ${s.sample ? `<p class="mk-note">${esc(t('no_contact'))}</p>` : `<div class="mk-two">${phone ? `<a class="mk-btn" href="tel:+${phone}">📞 ${esc(t('call'))}</a>` : ''}${wa ? `<a class="mk-btn wa" href="https://wa.me/${wa}" target="_blank" rel="noopener">💬 ${esc(t('wa_write'))}</a>` : ''}</div>`}
        ${sec(t('listings'), '', grid(list))}`;
    },
    fav() { const list = D.favorites.map(f => D.products.find(p => p.id === f.id)).filter(p => p && visible(p)); return sec(t('favorites'), '', list.length ? grid(list) : `<p class="mk-empty">${esc(t('fav_empty'))}</p>`); },
    account() {
      const m = mine();
      const adminBox = `<div class="mk-card2"><label class="mk-check"><input type="checkbox" id="mk-admin"${D.cfg.admin ? ' checked' : ''}> <b>${esc(t('demo_admin'))}</b></label><p class="mk-note">${esc(t('demo_admin_note'))}</p></div>`;
      if (!m || m.status === 'rejected' && S.acct === 'profile') return `<h2 class="mk-title">${esc(t('become_seller'))}</h2>${m && m.status === 'rejected' ? `<p class="mk-warn">${esc(t('s_rejected_msg'))}</p>` : ''}${storeForm(m)}${adminBox}`;
      const msg = { pending: t('s_pending_msg'), rejected: t('s_rejected_msg'), suspended: t('s_suspended_msg') }[m.status];
      const tabs = [['products', t('my_products')], ['add', t('add_product')], ['stats', t('stats')], ['inq', t('inquiries')], ['profile', t('profile')]];
      const mineP = D.products.filter(p => p.sellerId === 'me').sort((a, b) => b.created - a.created);
      let body = '';
      if (S.acct === 'products') body = mineP.length ? `<div class="mk-list">${mineP.map(myRow).join('')}</div>` : `<p class="mk-empty">${esc(t('none_yet'))}</p>`;
      else if (S.acct === 'add') body = productForm(null, false);
      else if (S.acct === 'stats') {
        const sum = k => mineP.reduce((a, p) => a + ev(p.id)[k], 0), favs = mineP.reduce((a, p) => a + (isFav(p.id) ? 1 : 0), 0);
        body = `<div class="mk-stats"><div><b>${mineP.length}</b><span>${esc(t('listings'))}</span></div><div><b>${sum('views')}</b><span>${esc(t('views'))}</span></div><div><b>${sum('calls')}</b><span>${esc(t('calls'))}</span></div><div><b>${sum('wa')}</b><span>${esc(t('wa_taps'))}</span></div><div><b>${favs}</b><span>${esc(t('favorites'))}</span></div></div>
          ${mineP.length ? `<table class="mk-table"><tr><th></th><th>${esc(t('views'))}</th><th>${esc(t('calls'))}</th><th>WhatsApp</th></tr>${mineP.map(p => { const e = ev(p.id); return `<tr><td>${esc(p.name)}</td><td>${e.views}</td><td>${e.calls}</td><td>${e.wa}</td></tr>`; }).join('')}</table>` : ''}`;
      } else if (S.acct === 'inq') body = `<p class="mk-note">${esc(t('inq_note'))}</p>`;
      else body = storeForm(m);
      return `<div class="mk-store">${m.logo ? `<img src="${esc(m.logo)}" alt="">` : '<i>🏪</i>'}<div><h2>${esc(m.name)} ${badge(m.status)}</h2><small>${esc(t('t_' + m.type))} · 📍 ${esc(m.region)}</small><a href="#market" data-a="store" data-id="me">${esc(t('view_store'))} ›</a></div></div>
        ${msg ? `<p class="mk-warn">${esc(msg)}</p>` : ''}
        <div class="mk-tabs sub">${tabs.map(([v, l]) => `<a href="#market" data-a="acct" data-v="${v}" class="${S.acct === v ? 'on' : ''}">${esc(l)}</a>`).join('')}</div>${body}${adminBox}`;
    },
    pform() { const p = D.products.find(x => x.id === S.param); return `<h2 class="mk-title">${esc(t('edit'))}</h2>${p ? productForm(p, p.sellerId !== 'me') : ''}`; },
    admin() {
      if (!D.cfg.admin) return `<p class="mk-empty">${esc(t('admin'))}: ${esc(t('demo_admin'))}</p>`;
      const tabs = [['stats', t('stats')], ['sellers', t('sellers')], ['listings', t('listings')], ['cats', t('categories')], ['reports', t('reports_t')], ['users', t('users')]];
      const open = D.reports.filter(r => r.status === 'open');
      let body = '';
      if (S.adm === 'stats') {
        const c = (arr, f) => arr.filter(f).length;
        body = `<div class="mk-stats"><div><b>1</b><span>${esc(t('users'))}</span></div><div><b>${D.sellers.length}</b><span>${esc(t('sellers'))}</span></div><div><b>${c(D.sellers, s => s.status === 'pending')}</b><span>${esc(t('sellers'))} · ${esc(t('st_pending'))}</span></div><div><b>${D.products.length}</b><span>${esc(t('listings'))}</span></div><div><b>${c(D.products, p => p.status === 'pending')}</b><span>${esc(t('listings'))} · ${esc(t('st_pending'))}</span></div><div><b>${open.length}</b><span>${esc(t('reports_t'))}</span></div><div><b>${D.events.reduce((a, e) => a + e.views, 0)}</b><span>${esc(t('views'))}</span></div></div>
          <p class="mk-note">${esc(t('cloud_off'))}</p><button type="button" class="alt danger" data-a="reset">${esc(t('reset'))}</button>`;
      } else if (S.adm === 'sellers') body = `<div class="mk-list">${D.sellers.slice().sort((a, b) => (a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1)).map(s => `<div class="mk-item"><div><b>${esc(s.name)}</b> ${sampleBadge(s)}${badge(s.status)}<small>${esc(t('t_' + s.type))} · ${esc(s.region)}${s.phone ? ' · ' + esc(s.phone) : ''}</small></div><div class="mk-acts">
          ${s.status !== 'approved' && s.status !== 'suspended' ? `<button type="button" data-a="sst" data-id="${esc(s.id)}" data-v="approved">${esc(t('approve'))}</button>` : ''}${s.status === 'pending' ? `<button type="button" class="alt" data-a="sst" data-id="${esc(s.id)}" data-v="rejected">${esc(t('reject'))}</button>` : ''}
          ${s.status === 'approved' ? `<button type="button" class="alt" data-a="sst" data-id="${esc(s.id)}" data-v="suspended">${esc(t('suspend'))}</button>` : ''}${s.status === 'suspended' ? `<button type="button" data-a="sst" data-id="${esc(s.id)}" data-v="approved">${esc(t('restore'))}</button>` : ''}</div></div>`).join('') || `<p class="mk-empty">${esc(t('no_results'))}</p>`}</div>`;
      else if (S.adm === 'listings') body = `<div class="mk-list">${D.products.slice().sort((a, b) => (a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1) || b.created - a.created).map(p => adminRow(p)).join('') || `<p class="mk-empty">${esc(t('no_results'))}</p>`}</div>`;
      else if (S.adm === 'cats') body = `<div class="mk-list">${D.categories.slice().sort((a, b) => a.order - b.order).map(c => `<form class="mk-item" data-form="cat" data-id="${esc(c.id)}"><input name="icon" value="${esc(c.icon)}" class="ic" maxlength="4" aria-label="${esc(t('cat_icon'))}"><input name="name" value="${esc(catName(c))}" maxlength="60" aria-label="${esc(t('cat_name'))}"><div class="mk-acts"><button type="submit">${esc(t('save'))}</button><button type="button" class="alt" data-a="catdel" data-id="${esc(c.id)}">${esc(t('del'))}</button></div></form>`).join('')}</div>
          <form class="mk-item" data-form="cat" data-id=""><input name="icon" placeholder="🌿" class="ic" maxlength="4" aria-label="${esc(t('cat_icon'))}"><input name="name" placeholder="${esc(t('cat_name'))}" maxlength="60" aria-label="${esc(t('cat_name'))}"><div class="mk-acts"><button type="submit">${esc(t('add_cat'))}</button></div></form>`;
      else if (S.adm === 'reports') body = `<div class="mk-list">${open.map(r => { const p = D.products.find(x => x.id === r.productId); return `<div class="mk-item"><div><b>${esc(p ? p.name : '—')}</b><small>${esc(t('r_' + r.reason))} · ${esc(date(r.created))}</small></div><div class="mk-acts">${p ? `<button type="button" data-a="item" data-id="${esc(p.id)}">›</button><button type="button" class="alt" data-a="pst" data-id="${esc(p.id)}" data-v="rejected">${esc(t('reject'))}</button>` : ''}<button type="button" class="alt" data-a="rdis" data-id="${esc(r.id)}">${esc(t('dismiss'))}</button></div></div>`; }).join('') || `<p class="mk-empty">${esc(t('no_results'))}</p>`}</div>`;
      else body = `<p class="mk-note">${esc(t('users_note'))}</p>`;
      return `<div class="mk-tabs sub">${tabs.map(([v, l]) => `<a href="#market" data-a="adm" data-v="${v}" class="${S.adm === v ? 'on' : ''}">${esc(l)}${v === 'reports' && open.length ? ' (' + open.length + ')' : ''}</a>`).join('')}</div>${body}`;
    }
  };
  const searchFormInner = () => `<input name="q" value="${esc(S.q)}" placeholder="${esc(t('search_ph'))}" aria-label="${esc(t('search_ph'))}" enterkeyhint="search">`;
  const shopCard = s => `<a class="mk-shop" href="#market" data-a="store" data-id="${esc(s.id)}">${s.logo ? `<img src="${esc(s.logo)}" alt="">` : '<i>🏪</i>'}<span><b>${esc(s.name)}</b><small>${esc(t('t_' + s.type))} · ${esc(s.region)}</small></span></a>`;
  const myRow = p => `<div class="mk-item"><a href="#market" data-a="item" data-id="${esc(p.id)}" class="mk-mini">${thumb(p)}</a><div><b>${esc(p.name)}</b> ${badge(p.status)}<small>${esc(money(p.price))} / ${esc(t('u_' + p.unit))}</small></div><div class="mk-acts">
    <button type="button" data-a="pedit" data-id="${esc(p.id)}">${esc(t('edit'))}</button>${p.status === 'active' ? `<button type="button" class="alt" data-a="pst" data-id="${esc(p.id)}" data-v="inactive">${esc(t('deactivate'))}</button>` : ''}${p.status === 'inactive' ? `<button type="button" class="alt" data-a="pst" data-id="${esc(p.id)}" data-v="pending">${esc(t('activate'))}</button>` : ''}<button type="button" class="alt danger" data-a="pdel" data-id="${esc(p.id)}">${esc(t('del'))}</button></div></div>`;
  const adminRow = p => `<div class="mk-item"><a href="#market" data-a="item" data-id="${esc(p.id)}" class="mk-mini">${thumb(p)}</a><div><b>${esc(p.name)}</b> ${sampleBadge(p)}${badge(p.status)}<small>${esc(money(p.price))} · ${esc(p.region)}</small></div><div class="mk-acts">
    ${p.status !== 'active' ? `<button type="button" data-a="pst" data-id="${esc(p.id)}" data-v="active">${esc(t('approve'))}</button>` : ''}${p.status === 'pending' || p.status === 'active' ? `<button type="button" class="alt" data-a="pst" data-id="${esc(p.id)}" data-v="rejected">${esc(t('reject'))}</button>` : ''}
    <button type="button" class="alt" data-a="pfeat" data-id="${esc(p.id)}">${esc(p.featured ? t('unfeature') : t('feature'))}</button><button type="button" class="alt" data-a="pedit" data-id="${esc(p.id)}">${esc(t('edit'))}</button><button type="button" class="alt danger" data-a="pdel" data-id="${esc(p.id)}">${esc(t('del'))}</button></div></div>`;

  function storeForm(m) {
    m = m || {};
    return `<form class="mk-form" data-form="store" novalidate><label>${esc(t('s_type'))}<select name="type">${typeOpts(m.type || 'farmer')}</select></label>
      <label>${esc(t('s_name'))} *<input name="name" maxlength="80" value="${esc(m.name || '')}" required></label>
      <label>${esc(t('s_logo'))}<input type="file" id="mk-logo" accept="image/*"></label><div id="mk-logoprev">${m.logo ? `<img class="mk-logo" src="${esc(m.logo)}" alt="">` : ''}</div>
      <label>${esc(t('s_desc'))}<textarea name="desc" maxlength="600" rows="3">${esc(m.desc || '')}</textarea></label>
      <div class="mk-two"><label>${esc(t('region'))} *<select name="region">${regOpts(m.region || '', t('pick'))}</select></label><label>${esc(t('city'))}<input name="city" maxlength="60" value="${esc(m.city || '')}"></label></div>
      <div class="mk-two"><label>${esc(t('phone'))} *<input name="phone" type="tel" inputmode="tel" maxlength="24" placeholder="${esc(t('phone_hint'))}" value="${esc(m.phone || '')}"></label><label>${esc(t('whatsapp'))}<input name="whatsapp" type="tel" inputmode="tel" maxlength="24" placeholder="${esc(t('phone_hint'))}" value="${esc(m.whatsapp || '')}"></label></div>
      <button type="submit">${esc(m.id ? t('save') : t('s_register'))}</button></form>`;
  }
  function productForm(p, adminEdit) {
    if (!F || F.id !== (p ? p.id : '')) F = { id: p ? p.id : '', images: p ? p.images.slice() : [], admin: adminEdit };
    const x = p || {}, m = mine() || {};
    return `<form class="mk-form" data-form="product" novalidate><label>${esc(t('p_name'))} *<input name="name" maxlength="100" value="${esc(x.name || '')}" required></label>
      <label>${esc(t('p_cat'))} *<select name="cat">${catOpts(x.cat || '', t('pick'))}</select></label>
      <label>${esc(t('p_images'))}<input type="file" id="mk-imgs" accept="image/*" multiple></label><div id="mk-thumbs" class="mk-thumbs edit"></div>
      <label>${esc(t('p_desc'))}<textarea name="desc" maxlength="1500" rows="4">${esc(x.desc || '')}</textarea></label>
      <div class="mk-two"><label>${esc(t('p_price'))} *<input name="price" inputmode="decimal" value="${esc(x.price ?? '')}"></label><label>${esc(t('p_unit'))}<select name="unit">${unitOpts(x.unit || 'kg')}</select></label></div>
      <label>${esc(t('p_qty'))}<input name="qty" inputmode="decimal" maxlength="12" value="${esc(x.qty ?? '')}"></label>
      <div class="mk-two"><label>${esc(t('region'))} *<select name="region">${regOpts(x.region || m.region || '', t('pick'))}</select></label><label>${esc(t('city'))}<input name="city" maxlength="60" value="${esc(x.city ?? m.city ?? '')}"></label></div>
      <div class="mk-two"><label>${esc(t('phone'))}<input name="phone" type="tel" inputmode="tel" maxlength="24" placeholder="${esc(m.phone || t('phone_hint'))}" value="${esc(x.phone || '')}"></label><label>${esc(t('whatsapp'))}<input name="whatsapp" type="tel" inputmode="tel" maxlength="24" placeholder="${esc(m.whatsapp || t('phone_hint'))}" value="${esc(x.whatsapp || '')}"></label></div>
      <p class="mk-note">${esc(t('resubmit'))}</p><button type="submit">${esc(t('save'))}</button></form>`;
  }
  function filtered() {
    const q = S.q.trim().toLowerCase(), min = parseFloat(S.min), max = parseFloat(S.max);
    let list = D.products.filter(visible).filter(p => (!q || p.name.toLowerCase().includes(q) || (p.desc || '').toLowerCase().includes(q)) && (!S.cat || p.cat === S.cat) && (!S.region || p.region === S.region) && !(min >= 0 && p.price < min) && !(max >= 0 && p.price > max));
    list.sort(S.sort === 'asc' ? (a, b) => a.price - b.price : S.sort === 'desc' ? (a, b) => b.price - a.price : (a, b) => b.created - a.created);
    return list;
  }
  const drawThumbs = () => {
    const box = root.querySelector('#mk-thumbs'); if (!box || !F) return;
    box.innerHTML = F.images.map((u, i) => `<span><img src="${esc(u)}" alt=""><button type="button" data-a="imgdel" data-i="${i}" aria-label="${esc(t('del'))}">×</button></span>`).join('');
  };

  function render() {
    if (!root || !root.isConnected) return;
    root.dir = lang() === 'ar' ? 'rtl' : 'ltr'; root.lang = lang();
    root.innerHTML = head() + (VIEWS[S.view] || VIEWS.home)();
    drawThumbs();
  }

  // ---------- əməliyyatlar ----------
  const note = m => bridge && bridge.toast && bridge.toast(m);
  const guarded = async fn => { if (busy) return; busy = 1; try { await fn(); } catch (e) { note(t('save_fail')); } finally { busy = 0; } };
  const needSure = b => { if (b.dataset.sure) return true; b.dataset.sure = 1; b.textContent = t('confirm_delete'); return false; };
  async function savePut(store, rec, list) { await put(store, rec); D[list] = [...D[list].filter(x => x.id !== rec.id), rec]; }
  async function setProduct(id, patch) { const p = D.products.find(x => x.id === id); if (!p) return; await savePut('products', { ...p, ...patch }, 'products'); }

  async function onClick(e) {
    const a = e.target.closest('[data-a]'); if (!a || !root.contains(a)) return;
    const act = a.dataset.a, id = a.dataset.id, v = a.dataset.v;
    if (a.tagName === 'A' && act !== 'tap') e.preventDefault();
    if (act === 'tab') return go(v);
    if (act === 'back') return back();
    if (act === 'all') { S.cat = ''; S.region = ''; S.q = ''; return go('list'); }
    if (act === 'cat') { S.cat = id; S.region = ''; S.q = ''; return go('list'); }
    if (act === 'region') { S.region = id; S.cat = ''; S.q = ''; return go('list'); }
    if (act === 'clearf') { Object.assign(S, { q: '', cat: '', region: '', min: '', max: '', sort: 'new' }); return render(); }
    if (act === 'item') { if (!id) return; const p = D.products.find(x => x.id === id); go('item', id); if (p && p.sellerId !== 'me') bump(id, 'views').catch(() => {}); return; }
    if (act === 'store') return go('store', id);
    if (act === 'acct') { S.acct = v; F = null; return render(); }
    if (act === 'adm') { S.adm = v; return render(); }
    if (act === 'pic') { const big = root.querySelector('#mk-big'), p = D.products.find(x => x.id === S.param); if (big && p && p.images[+a.dataset.i]) big.src = p.images[+a.dataset.i]; return; }
    if (act === 'tap') { bump(id, a.dataset.k).catch(() => {}); return; }
    if (act === 'fav') return guarded(async () => { if (isFav(id)) { await remove('favorites', id); D.favorites = D.favorites.filter(f => f.id !== id); } else { const r = { id, created: Date.now() }; await savePut('favorites', r, 'favorites'); } render(); });
    if (act === 'share') {
      const p = D.products.find(x => x.id === id); if (!p) return;
      const text = `${t('share_text')}: ${p.name}, ${money(p.price)} / ${t('u_' + p.unit)}, ${p.region}`;
      try { if (navigator.share) { await navigator.share({ title: 'AgroMarket', text }); return; } } catch (z) { if (z && z.name === 'AbortError') return; }
      try { await navigator.clipboard.writeText(text); note(t('copied')); } catch (z) { note(text); } return;
    }
    if (act === 'imgdel') { F.images.splice(+a.dataset.i, 1); return drawThumbs(); }
    if (act === 'pedit') { S.acct = 'products'; return go('pform', id); }
    if (act === 'pdel') { if (!needSure(a)) return; return guarded(async () => { await remove('products', id); D.products = D.products.filter(p => p.id !== id); await remove('favorites', id); D.favorites = D.favorites.filter(f => f.id !== id); render(); }); }
    if (act === 'pst') return guarded(async () => { await setProduct(id, { status: v }); render(); });
    if (act === 'pfeat') return guarded(async () => { const p = D.products.find(x => x.id === id); await setProduct(id, { featured: !p.featured }); render(); });
    if (act === 'sst') return guarded(async () => { const s = D.sellers.find(x => x.id === id); if (s) await savePut('sellers', { ...s, status: v }, 'sellers'); render(); });
    if (act === 'rdis') return guarded(async () => { const r = D.reports.find(x => x.id === id); if (r) await savePut('reports', { ...r, status: 'dismissed' }, 'reports'); render(); });
    if (act === 'catdel') {
      if (D.products.some(p => p.cat === id)) return note(t('cat_used'));
      if (!needSure(a)) return;
      return guarded(async () => { await remove('categories', id); D.categories = D.categories.filter(c => c.id !== id); render(); });
    }
    if (act === 'reset') {
      if (!needSure(a)) return;
      return guarded(async () => { await tx(STORES, 'readwrite', tr => STORES.forEach(s => tr.objectStore(s).clear())); Object.assign(D, { categories: [], sellers: [], products: [], favorites: [], reports: [], events: [], cfg: { id: 'cfg', lang: D.cfg.lang, admin: false } }); await saveCfg(); await seed(); go('home'); });
    }
  }
  async function onSubmit(e) {
    const f = e.target.closest('form[data-form]'); if (!f) return;
    e.preventDefault(); const kind = f.dataset.form, d = Object.fromEntries(new FormData(f));
    if (kind === 'search') { Object.assign(S, { q: String(d.q || ''), cat: '', region: '', min: '', max: '', sort: 'new' }); return go('list'); }
    if (kind === 'filter') { Object.assign(S, { q: String(d.q || ''), cat: d.cat || '', region: d.region || '', min: d.min || '', max: d.max || '', sort: d.sort || 'new' }); return render(); }
    if (kind === 'report') return guarded(async () => { const r = { id: uid(), productId: f.dataset.id, reason: REASONS.includes(d.reason) ? d.reason : 'other', created: Date.now(), status: 'open' }; await savePut('reports', r, 'reports'); note(t('report_sent')); f.closest('details').open = false; });
    if (kind === 'cat') return guarded(async () => {
      const name = String(d.name || '').trim().slice(0, 60), icon = String(d.icon || '').trim().slice(0, 4) || '📦'; if (!name) return note(t('need_fields'));
      const old = D.categories.find(c => c.id === f.dataset.id);
      const rec = old ? { ...old, icon, name, key: old.key && name === catName(old) ? old.key : '' } : { id: 'cat-' + uid(), key: '', icon, name, order: Math.max(-1, ...D.categories.map(c => c.order)) + 1 };
      await savePut('categories', rec, 'categories'); note(t('saved')); render();
    });
    if (kind === 'store') return guarded(async () => {
      const name = String(d.name || '').trim(), phone = String(d.phone || '').trim(), wa = String(d.whatsapp || '').trim();
      if (!name || !d.region || !phone) return note(t('need_fields'));
      if (!intl(phone) || (wa && !intl(wa))) return note(t('bad_phone'));
      const old = mine(), logo = root.querySelector('#mk-logoprev img') ? root.querySelector('#mk-logoprev img').getAttribute('src') : '';
      const rec = { ...(old || {}), id: 'me', type: TYPES.includes(d.type) ? d.type : 'farmer', name: name.slice(0, 80), logo, desc: String(d.desc || '').slice(0, 600), region: d.region, city: String(d.city || '').slice(0, 60), phone: phone.slice(0, 24), whatsapp: wa.slice(0, 24), status: old && old.status === 'approved' ? 'approved' : old && old.status === 'suspended' ? 'suspended' : 'pending', created: old ? old.created : Date.now(), sample: false };
      await savePut('sellers', rec, 'sellers'); note(t('saved')); S.acct = 'products'; render();
    });
    if (kind === 'product') return guarded(async () => {
      const name = String(d.name || '').trim(), price = Number(String(d.price || '').replace(',', '.'));
      if (!name || !d.cat || !d.region) return note(t('need_fields'));
      if (!(price > 0 && price < 1e9)) return note(t('bad_price'));
      const phone = String(d.phone || '').trim(), wa = String(d.whatsapp || '').trim();
      if ((phone && !intl(phone)) || (wa && !intl(wa))) return note(t('bad_phone'));
      const old = F && F.id ? D.products.find(p => p.id === F.id) : null, admin = F && F.admin;
      const status = old ? (admin ? old.status : old.status === 'inactive' ? 'inactive' : 'pending') : 'pending';
      const rec = { ...(old || {}), id: old ? old.id : uid(), sellerId: old ? old.sellerId : 'me', name: name.slice(0, 100), cat: d.cat, images: F.images.slice(0, MAXIMG), desc: String(d.desc || '').slice(0, 1500), price: Math.round(price * 100) / 100, unit: UNITS.includes(d.unit) ? d.unit : 'kg', qty: String(d.qty || '').trim().slice(0, 12), region: d.region, city: String(d.city || '').slice(0, 60), phone: phone.slice(0, 24), whatsapp: wa.slice(0, 24), created: old ? old.created : Date.now(), status, featured: old ? !!old.featured : false, sample: old ? !!old.sample : false };
      await savePut('products', rec, 'products'); note(t('saved')); F = null;
      if (old) { S.acct = 'products'; return back(); }
      S.acct = 'products'; render();
    });
  }
  async function onChange(e) {
    const el = e.target;
    if (el.id === 'mk-lang') { D.cfg.lang = el.value; await saveCfg().catch(() => {}); return render(); }
    if (el.id === 'mk-admin') { D.cfg.admin = el.checked; await saveCfg().catch(() => {}); if (!el.checked && S.view === 'admin') S.view = 'home'; return render(); }
    if (el.form && el.form.dataset.form === 'filter') { const d = Object.fromEntries(new FormData(el.form)); Object.assign(S, { q: String(d.q || ''), cat: d.cat || '', region: d.region || '', min: d.min || '', max: d.max || '', sort: d.sort || 'new' }); return render(); }
    if (el.id === 'mk-imgs' || el.id === 'mk-logo') {
      const files = [...el.files]; el.value = ''; if (!files.length) return;
      try {
        if (el.id === 'mk-logo') { const u = await shrink(files[0], 240, 0.8); root.querySelector('#mk-logoprev').innerHTML = `<img class="mk-logo" src="${u}" alt="">`; return; }
        if (!F) return;
        for (const f of files) { if (F.images.length >= MAXIMG) { note(t('max_images')); break; } F.images.push(await shrink(f, 900, 0.72)); }
        drawThumbs();
      } catch (z) { note(t('photo_fail')); }
    }
  }

  async function mount(el, br) {
    root = el; bridge = br; root.className = 'mk'; root.innerHTML = '<p class="mk-empty">…</p>';
    if (!root.dataset.bound) { root.dataset.bound = 1; root.addEventListener('click', onClick); root.addEventListener('submit', onSubmit); root.addEventListener('change', onChange); }
    try { await load(); } catch (e) { root.innerHTML = '<p class="mk-empty">IndexedDB error</p>'; return; }
    render();
  }
  return { mount, intl, state: S, data: D, t };
})();
