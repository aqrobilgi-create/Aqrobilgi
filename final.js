// v2.0: haqqında və məxfilik, sistem yoxlaması, quraşdırma, xəta qeydi
const APP_VERSION = '2.4';

// ---------- gözlənilməz xətalar: yalnız yaddaşda saxlanır, heç yerə göndərilmir ----------
const errorLog = [];
function logError(text) {
  const line = `${new Date().toISOString().slice(0, 19)} ${String(text).slice(0, 200)}`;
  errorLog.push(line); if (errorLog.length > 10) errorLog.shift();
  if (errorLog.length === 1 && typeof toast === 'function' && document.getElementById('view'))
    toast('Gözlənilməz xəta baş verdi. “Sistem yoxlaması” bölməsində hesabatı görə bilərsiniz.');
}
addEventListener('error', e => { if (e.message) logError(`${e.message} @${String(e.filename || '').split('/').pop()}:${e.lineno}`); });
addEventListener('unhandledrejection', e => logError('Promise: ' + ((e.reason && e.reason.message) || e.reason)));

// ---------- tətbiq kimi quraşdırma (yalnız veb versiya) ----------
let installEvent = null;
const isInstalled = () => matchMedia('(display-mode: standalone)').matches;
const installCard = () => !window.ARTIFACT && installEvent && !isInstalled()
  ? `<div class="card remind"><h2>${L('Tətbiq kimi quraşdırın', 'Установите как приложение')}</h2><p>${L('Ana ekrandan bir toxunuşla açılacaq.', 'Открывается одним касанием с главного экрана.')}</p><button type="button" data-install>${L('Quraşdır', 'Установить')}</button></div>` : '';
const refreshInstall = () => { const p = location.hash.slice(1); if (['', 'home', 'system'].includes(p) && document.getElementById('view').firstElementChild) route(); };
addEventListener('beforeinstallprompt', e => { if (window.ARTIFACT) return; e.preventDefault(); installEvent = e; setTimeout(refreshInstall, 0); });
addEventListener('appinstalled', () => { installEvent = null; setTimeout(refreshInstall, 0); });
document.addEventListener('click', async e => {
  if (!e.target.closest('[data-install]') || !installEvent) return;
  const ev = installEvent; installEvent = null; ev.prompt();
  try { await ev.userChoice; } catch (x) {}
  refreshInstall();
});

// ---------- sistem yoxlaması ----------
const within = (promise, ms) => Promise.race([promise, new Promise((ok, no) => setTimeout(() => no(new Error('cavab gecikdi')), ms))]);
// nəticə: true = işləyir, false = problem, null = məlumat
async function localChecks() {
  const out = [], add = (ok, name, detail) => out.push({ ok, name, detail });
  try { await DB.tx(['meta'], 'readonly', t => t.objectStore('meta').get('seeded')); add(true, 'Məlumat bazası', 'açılır'); }
  catch (e) { add(false, 'Məlumat bazası', 'oxunmadı'); }
  try { localStorage.setItem('aqro-probe', '1'); localStorage.removeItem('aqro-probe'); add(true, 'Ayarların saxlanması', 'işləyir'); }
  catch (e) { add(false, 'Ayarların saxlanması', 'brauzer icazə vermir'); }
  if (navigator.storage && navigator.storage.persisted) {
    try { const kept = await navigator.storage.persisted(); add(kept ? true : null, 'Yaddaşın qorunması', kept ? 'brauzer qoruyur' : 'zəmanət yoxdur, ehtiyat nüsxə saxlayın'); } catch (e) {}
  }
  if (navigator.storage && navigator.storage.estimate) {
    try { const s = await navigator.storage.estimate(); add(null, 'İstifadə olunan yaddaş', `${fmt((s.usage || 0) / 1048576)} MB`); } catch (e) {}
  }
  if (window.ARTIFACT) { add(null, 'Versiya növü', 'Claude linki: GPS, peyk görüntüsü və oflayn açılış yoxdur'); return out; }
  const https = location.protocol === 'https:';
  add(https, 'Təhlükəsiz ünvan (HTTPS)', https ? 'bəli' : 'xeyr: quraşdırma və oflayn açılış işləməyəcək');
  let cached = false;
  try { cached = 'serviceWorker' in navigator && !!navigator.serviceWorker.controller && (await caches.keys()).some(k => k.startsWith('aqro-v')); } catch (e) {}
  add(cached, 'İnternetsiz açılış', cached ? 'hazırdır' : 'hazır deyil (HTTPS-də səhifəni bir dəfə yeniləyin)');
  add(null, 'Tətbiq kimi quraşdırma', isInstalled() ? 'quraşdırılıb və tətbiq kimi açılıb' : installEvent ? 'quraşdırmaq mümkündür' : 'brauzer menyusunda “Ana ekrana əlavə et” seçiminə baxın');
  const gps = window.isSecureContext && 'geolocation' in navigator;
  add(gps, 'GPS', gps ? 'brauzer dəstəkləyir (icazə istifadə zamanı soruşulur)' : 'bu ünvanda işləmir');
  const zip = typeof DecompressionStream !== 'undefined';
  add(zip, 'Peyk fayllarını açmaq', zip ? 'brauzer dəstəkləyir' : 'brauzeri yeniləyin');
  const ai = !!aiConfig().url;
  add(null, 'AI Aqronom', ai ? 'ünvan yazılıb (bu yoxlama AI-yə sorğu göndərmir)' : 'qurulmayıb: “AI ayarları” boşdur');
  return out;
}
async function onlineChecks() {
  const out = [], add = (ok, name, detail) => out.push({ ok, name, detail });
  // Xaçmazın sabit koordinatı: istifadəçinin yeri göndərilmir
  try {
    const r = await within(fetch('https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=41.4630&lon=48.8060'), 15000);
    add(r.ok, 'Hava xidməti', r.ok ? 'cavab verir' : 'HTTP ' + r.status);
  } catch (e) { add(false, 'Hava xidməti', 'qoşulmaq alınmadı'); }
  try { const text = await within(PEYK.probe(), 40000); add(true, 'Peyk xidməti', text); }
  catch (e) { add(false, 'Peyk xidməti', String(e.message || 'qoşulmaq alınmadı').slice(0, 160)); }
  return out;
}
const mark = ok => ok === true ? '✓' : ok === false ? '✗' : '•';
// hesabata sahə, koordinat, açar və qeydlər daxil edilmir
const systemText = rows => [`AQROBİLGİ v${APP_VERSION} · sistem yoxlaması · ${today()}`, ...rows.map(r => `${mark(r.ok)} ${r.name}: ${r.detail}`), `Brauzer: ${navigator.userAgent}`, errorLog.length ? 'Xətalar:\n' + errorLog.join('\n') : 'Bu açılışda qeydə alınmış xəta yoxdur'].join('\n');

const FINAL_PAGES = {
  system() {
    view.innerHTML = `<h1>Sistem yoxlaması</h1><p class="muted">Bu telefonda nəyin işlədiyini göstərir. Problem olsa, hesabatı kopyalayıb göndərin.</p>${installCard()}
      <div class="card"><ul class="checks" id="syslist"><li>Yoxlanılır...</li></ul>
      ${window.ARTIFACT ? '' : '<button type="button" id="sysonline">İnternet xidmətlərini yoxla</button><p class="muted">Hava və peyk xidmətlərinə Xaçmazın sabit koordinatı ilə sınaq sorğusu gedir. Peyk yoxlaması mobil internet sərf edir.</p><button type="button" class="sec" id="syspersist">Yaddaşın qorunmasını istə</button>'}</div>
      <div class="card"><label>Hesabat<textarea id="sysreport" rows="8" readonly></textarea></label><button type="button" class="sec" id="syscopy">Hesabatı kopyala</button><p class="muted">Hesabatda sahələriniz, koordinatlarınız, qeydləriniz və giriş kodu yoxdur. Göndərməzdən əvvəl oxuya bilərsiniz.</p></div>`;
    const list = document.getElementById('syslist'), report = document.getElementById('sysreport');
    let local = [], online = [];
    const show = () => {
      if (!list.isConnected) return;
      const rows = [...local, ...online];
      list.innerHTML = rows.map(r => `<li class="${r.ok === true ? 'yes' : r.ok === false ? 'no' : ''}"><i>${mark(r.ok)}</i><span><b>${esc(r.name)}</b><small>${esc(r.detail)}</small></span></li>`).join('');
      report.value = systemText(rows);
    };
    const refresh = async () => { local = await localChecks(); show(); };
    refresh();
    document.getElementById('syscopy').onclick = () => {
      const fallback = () => { report.select(); toast('Mətni seçib əl ilə kopyalayın.'); };
      navigator.clipboard ? navigator.clipboard.writeText(report.value).then(() => toast('Kopyalandı'), fallback) : fallback();
    };
    if (window.ARTIFACT) return;
    document.getElementById('sysonline').onclick = async e => {
      const b = e.currentTarget; b.disabled = true; b.textContent = 'Yoxlanılır, gözləyin...';
      online = await onlineChecks(); show(); b.disabled = false; b.textContent = 'İnternet xidmətlərini yoxla';
    };
    document.getElementById('syspersist').onclick = async () => {
      let ok = false; try { ok = !!(navigator.storage && navigator.storage.persist && await navigator.storage.persist()); } catch (e) {}
      toast(ok ? 'Brauzer yaddaşı qoruyacaq.' : 'Brauzer zəmanət vermədi. Ehtiyat nüsxə saxlayın.'); refresh();
    };
  },
  about() {
    const card = (h, items) => `<div class="card"><h2>${h}</h2><ul class="plainlist">${items.map(x => `<li>${x}</li>`).join('')}</ul></div>`;
    view.innerHTML = `<h1>Haqqında və məxfilik</h1><p class="muted">Aqrobilgi Digital Global · versiya ${APP_VERSION}</p>` +
      card('Məlumatlarınız harada qalır', ['Sahələr, jurnal, analizlər, ağac pasportları və fotolar bu brauzerin yaddaşında saxlanır.', 'Hesab sistemi və bulud sinxronizasiyası yoxdur. Brauzer məlumatını silsəniz və ya telefon itsə, nüsxəniz yoxdursa məlumat bərpa olunmur.', 'Proqrama reklam və ya istifadəçi izləmə kodu əlavə edilməyib.']) +
      card('İnternetə nə göndərilir', window.ARTIFACT ? ['AI funksiyasından istifadə edəndə yazdığınız sual, seçdiyiniz foto və cavab üçün lazım olan məlumat Claude-a göndərilir.', 'Mikrofonla sual verəndə səs brauzerin və ya Claude tətbiqinin nitqi tanıma xidməti ilə mətnə çevrilir.', 'Bu linkdə hava və peyk xidmətlərinə sorğu göndərilmir.'] :
        ['<b>Hava proqnozu:</b> seçilən yerin koordinatı MET Norway xidmətinə gedir. Ana səhifədə avtomatik hava üçün icazə versəniz, yeriniz təxminən 1 km dəqiqliklə yuvarlaqlaşdırılıb göndərilir. Ayarlardan söndürmək olar.', '<b>Peyk xəritəsinin fonu:</b> baxdığınız ərazinin xəritə hissələri EOX serverlərindən yüklənir, yəni server baxdığınız ərazini görə bilər.', '<b>Peyk:</b> axtarılan yer və ya sahə sərhədi Element 84 kataloquna, şəkil sorğuları isə Amazon (AWS) serverlərinə gedir.', '<b>AI:</b> yalnız özünüz AI ayarlarını yazandan sonra sual və fotolar sizin göstərdiyiniz Worker ünvanına, oradan isə Worker-də qurulmuş AI xidmətinə gedir.', 'Hər internet xidməti adi qaydada IP ünvanınızı da görə bilər.']) +
      card('Bilməli olduqlarınız', ['Hesablamalar və AI cavabları köməkçi məlumatdır, aqronom rəyini əvəz etmir. AI diaqnozu yalnız ehtimaldır.', 'Dərmanlamadan əvvəl preparatın rəsmi etiketini oxuyun və mütəxəssislə məsləhətləşin. Zəhərlənmə zamanı 103-ə zəng edin.', 'Peyklə ölçmə təxminidir və kadastr sənədi deyil. NDVI və digər peyk göstəriciləri xəstəlik və ya zərərverici diaqnozu qoymur.', 'Dərslərin mətni mütəxəssis tərəfindən yoxlanmayıb.']) +
      card('Mənbələr', ['Hava məlumatı: MET Norway.', 'AgroMarket (bu versiyada sınaq rejimi): elanlar, mağaza və sevimlilər yalnız bu telefonun brauzerində saxlanır və heç yerə göndərilmir. Şəkillər telefonda kiçildilir.', 'Peyk məlumatı: Copernicus Sentinel-2 (Element 84 Earth Search).', 'Xəritə fonu: Sentinel-2 cloudless – s2maps.eu by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016 &amp; 2017), CC BY 4.0.']) +
      '<a class="line" href="#system"><span><b>Sistem yoxlaması</b><small>Bu telefonda nə işləyir</small></span><em>›</em></a>';
  }
};
