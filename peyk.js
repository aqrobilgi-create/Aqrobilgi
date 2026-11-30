// Peyk modulu: bütün adlar bu bağlamanın içindədir
const PEYK = (() => {
// WGS84 <-> UTM (Krüger sıraları) və sahə hesabı
const WGS_A = 6378137, WGS_F = 1 / 298.257223563, K0 = 0.9996;
const N3 = WGS_F / (2 - WGS_F);
const RECT = WGS_A / (1 + N3) * (1 + N3 ** 2 / 4 + N3 ** 4 / 64);
const ALPHA = [N3 / 2 - 2 * N3 ** 2 / 3 + 5 * N3 ** 3 / 16, 13 * N3 ** 2 / 48 - 3 * N3 ** 3 / 5, 61 * N3 ** 3 / 240];
const BETA = [N3 / 2 - 2 * N3 ** 2 / 3 + 37 * N3 ** 3 / 96, N3 ** 2 / 48 + N3 ** 3 / 15, 17 * N3 ** 3 / 480];
const DELTA = [2 * N3 - 2 * N3 ** 2 / 3 - 2 * N3 ** 3, 7 * N3 ** 2 / 3 - 8 * N3 ** 3 / 5, 56 * N3 ** 3 / 15];
const RAD = Math.PI / 180;
const zoneOf = lon => Math.min(60, Math.max(1, Math.floor((lon + 180) / 6) + 1));
const utmCrs = (lon, lat) => ({ zone: zoneOf(lon), south: lat < 0 });
function crsFromEpsg(code) {
  const n = Number(String(code).replace(/^EPSG:/i, ''));
  if (n > 32600 && n <= 32660) return { zone: n - 32600, south: false };
  if (n > 32700 && n <= 32760) return { zone: n - 32700, south: true };
  return null;
}
function toUTM([lon, lat], crs) {
  const phi = lat * RAD, lam = (lon - (crs.zone * 6 - 183)) * RAD, e = 2 * Math.sqrt(N3) / (1 + N3);
  const t = Math.sinh(Math.atanh(Math.sin(phi)) - e * Math.atanh(e * Math.sin(phi)));
  const xi = Math.atan2(t, Math.cos(lam)), eta = Math.atanh(Math.sin(lam) / Math.sqrt(1 + t * t));
  let x = eta, y = xi;
  ALPHA.forEach((a, i) => { const j = 2 * (i + 1); x += a * Math.cos(j * xi) * Math.sinh(j * eta); y += a * Math.sin(j * xi) * Math.cosh(j * eta); });
  return [500000 + K0 * RECT * x, (crs.south ? 1e7 : 0) + K0 * RECT * y];
}
function fromUTM([E, N], crs) {
  const xi = (N - (crs.south ? 1e7 : 0)) / (K0 * RECT), eta = (E - 500000) / (K0 * RECT);
  let x = xi, y = eta;
  BETA.forEach((b, i) => { const j = 2 * (i + 1); x -= b * Math.sin(j * xi) * Math.cosh(j * eta); y -= b * Math.cos(j * xi) * Math.sinh(j * eta); });
  const chi = Math.asin(Math.sin(x) / Math.cosh(y));
  let phi = chi; DELTA.forEach((d, i) => { phi += d * Math.sin(2 * (i + 1) * chi); });
  return [crs.zone * 6 - 183 + Math.atan2(Math.sinh(y), Math.cos(x)) / RAD, phi / RAD];
}
function centerOf(ring) {
  return [ring.reduce((a, p) => a + p[0], 0) / ring.length, ring.reduce((a, p) => a + p[1], 0) / ring.length];
}
// Sahə (m²) və perimetr (m). UTM miqyas xətası düzəldilir.
function measure(ring) {
  if (ring.length < 2) return { area: 0, perimeter: 0 };
  const c = centerOf(ring), crs = utmCrs(...c), p = ring.map(q => toUTM(q, crs));
  const dx = (toUTM(c, crs)[0] - 500000) / (K0 * WGS_A), scale = K0 * (1 + dx * dx / 2);
  let area = 0, perimeter = 0;
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length];
    area += (a[0] - p[0][0]) * (b[1] - p[0][1]) - (b[0] - p[0][0]) * (a[1] - p[0][1]);
    if (i < p.length - 1 || p.length > 2) perimeter += Math.hypot(b[0] - a[0], b[1] - a[1]);
  });
  return { area: ring.length > 2 ? Math.abs(area) / 2 / scale ** 2 : 0, perimeter: perimeter / scale };
}
function inside([x, y], poly) {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[i], [bx, by] = poly[j];
    if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) hit = !hit;
  }
  return hit;
}
function selfCrosses(ring) {
  const n = ring.length;
  if (n < 4) return false;
  const side = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
    if (i === 0 && j === n - 1) continue;
    const a = ring[i], b = ring[(i + 1) % n], c = ring[j], d = ring[(j + 1) % n];
    if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return true;
  }
  return false;
}

// Kiçik Cloud-Optimized GeoTIFF oxuyucusu: yalnız lazım olan hissələri HTTP Range ilə yükləyir.
// Dəstək: klassik TIFF, plitəli, sıxılmamış və ya Deflate, predictor 1/2, 8 və 16 bit.
const TYPE_SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 12: 8 };
async function getRange(url, start, length) {
  const r = await fetch(url, { headers: { Range: `bytes=${start}-${start + length - 1}` } });
  if (r.status !== 206) throw new Error(r.ok ? 'Server faylın yalnız bir hissəsini vermədi' : 'Peyk faylı alınmadı: HTTP ' + r.status);
  return new Uint8Array(await r.arrayBuffer());
}
async function openCog(url) {
  const head = await getRange(url, 0, 65536);
  const bytes = async (at, len) => at + len <= head.length ? head.subarray(at, at + len) : getRange(url, at, len);
  const view = b => new DataView(b.buffer, b.byteOffset, b.byteLength);
  const le = head[0] === 0x49, h = view(head);
  if (h.getUint16(2, le) !== 42) throw new Error('Dəstəklənməyən TIFF formatı');
  const ifd = h.getUint32(4, le), count = view(await bytes(ifd, 2)).getUint16(0, le);
  const table = await bytes(ifd + 2, count * 12), tv = view(table), tags = {};
  for (let i = 0; i < count; i++) {
    const o = i * 12, tag = tv.getUint16(o, le), type = tv.getUint16(o + 2, le), n = tv.getUint32(o + 4, le);
    if (![256, 257, 258, 259, 277, 284, 317, 322, 323, 324, 325, 33550, 33922].includes(tag)) continue;
    const size = TYPE_SIZE[type]; if (!size) throw new Error('Dəstəklənməyən TIFF sahəsi');
    const data = n * size <= 4 ? table.subarray(o + 8, o + 12) : await bytes(tv.getUint32(o + 8, le), n * size), dv = view(data);
    tags[tag] = Array.from({ length: n }, (_, k) => type === 3 ? dv.getUint16(k * 2, le) : type === 4 ? dv.getUint32(k * 4, le) : type === 12 ? dv.getFloat64(k * 8, le) : data[k]);
  }
  const one = (t, d) => tags[t] ? tags[t][0] : d;
  const cog = { width: one(256), height: one(257), bits: one(258, 1), compression: one(259, 1), spp: one(277, 1), predictor: one(317, 1), tw: one(322), th: one(323) };
  if (!cog.tw || ![8, 16].includes(cog.bits) || ![1, 8, 32946].includes(cog.compression) || ![1, 2].includes(cog.predictor) || (cog.spp > 1 && one(284, 1) !== 1))
    throw new Error(`Dəstəklənməyən fayl quruluşu (sıxma ${cog.compression}, ${cog.bits} bit)`);
  if (!tags[33550] || !tags[33922]) throw new Error('Faylda coğrafi istinad yoxdur');
  const [sx, sy] = tags[33550], tie = tags[33922];
  cog.res = [sx, sy]; cog.origin = [tie[3] - tie[0] * sx, tie[4] + tie[1] * sy];
  cog.toPixel = ([E, N]) => [(E - cog.origin[0]) / sx, (cog.origin[1] - N) / sy];
  async function tile(index) {
    const Arr = cog.bits === 16 ? Uint16Array : Uint8Array, length = cog.tw * cog.th * cog.spp, size = tags[325][index];
    if (!size) return new Arr(length);
    let raw = await getRange(url, tags[324][index], size);
    if (cog.compression !== 1) raw = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
    if (raw.length < length * (cog.bits / 8)) throw new Error('Peyk plitəsi natamamdır');
    let out;
    if (cog.bits === 8) out = raw.slice(0, length);
    else { const dv = view(raw); out = new Uint16Array(length); for (let i = 0; i < length; i++) out[i] = dv.getUint16(i * 2, le); }
    if (cog.predictor === 2) { const row = cog.tw * cog.spp; for (let y = 0; y < cog.th; y++) for (let x = cog.spp; x < row; x++) out[y * row + x] += out[y * row + x - cog.spp]; }
    return out;
  }
  // Pəncərədən kənarda qalan piksellər 0 (məlumat yoxdur) olur
  cog.read = async (x0, y0, w, h2) => {
    if (w < 1 || h2 < 1 || w * h2 > 2000 * 2000) throw new Error('Seçilən hissə çox böyükdür');
    const out = new (cog.bits === 16 ? Uint16Array : Uint8Array)(w * h2 * cog.spp), across = Math.ceil(cog.width / cog.tw), jobs = [];
    const xa = Math.max(0, x0), ya = Math.max(0, y0), xb = Math.min(cog.width, x0 + w), yb = Math.min(cog.height, y0 + h2);
    if (xa >= xb || ya >= yb) return out;
    for (let ty = Math.floor(ya / cog.th); ty <= Math.floor((yb - 1) / cog.th); ty++)
      for (let tx = Math.floor(xa / cog.tw); tx <= Math.floor((xb - 1) / cog.tw); tx++) jobs.push(tile(ty * across + tx).then(data => {
        const left = Math.max(xa, tx * cog.tw), right = Math.min(xb, (tx + 1) * cog.tw);
        for (let y = Math.max(ya, ty * cog.th); y < Math.min(yb, (ty + 1) * cog.th); y++) {
          const from = ((y - ty * cog.th) * cog.tw + left - tx * cog.tw) * cog.spp;
          out.set(data.subarray(from, from + (right - left) * cog.spp), ((y - y0) * w + left - x0) * cog.spp);
        }
      }));
    await Promise.all(jobs);
    return out;
  };
  return cog;
}

// Sentinel-2 L2A: Element 84 Earth Search (açar tələb etmir, xidmətə zəmanət verilmir) və NDVI hesabı
const STAC = 'https://earth-search.aws.element84.com/v1/search';
async function searchScenes(geometry, days, maxCloud) {
  const end = new Date(), start = new Date(end - days * 864e5);
  const r = await fetch(STAC, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
    collections: ['sentinel-2-l2a'], intersects: geometry, datetime: `${start.toISOString()}/${end.toISOString()}`,
    query: { 'eo:cloud_cover': { lte: maxCloud } }, sortby: [{ field: 'properties.datetime', direction: 'desc' }], limit: 40 }) });
  if (!r.ok) throw new Error(r.status === 429 ? 'Sorğu limiti aşılıb. Bir az gözləyin.' : 'Peyk kataloqu cavab vermədi: HTTP ' + r.status);
  const j = await r.json();
  const found = j.features || [], list = found.map(sceneOf).filter(Boolean);
  if (found.length && !list.length) throw new Error('Peyk kataloqunun cavab quruluşu gözləniləndən fərqlidir. Bunun şəklini göndərin.');
  return list;
}
function sceneOf(f) {
  const p = f.properties || {}, a = f.assets || {}, crs = crsFromEpsg(p['proj:code'] || p['proj:epsg']);
  const safe = k => { try { const u = new URL(a[k].href); return u.protocol === 'https:' && u.hostname.endsWith('.amazonaws.com') ? u.href : null; } catch (e) { return null; } };
  const hrefs = { red: safe('red'), nir: safe('nir'), scl: safe('scl'), visual: safe('visual') };
  if (!crs || !p.datetime || Object.values(hrefs).some(v => !v)) return null;
  return { id: String(f.id), date: String(p.datetime).slice(0, 10), cloud: Number(p['eo:cloud_cover']), crs, hrefs,
    offsetApplied: p['earthsearch:boa_offset_applied'] === true, baseline: String(p['s2:processing_baseline'] || ''), bands: { red: a.red['raster:bands']?.[0] || {}, nir: a.nir['raster:bands']?.[0] || {} } };
}
// Düzəliş artıq fayla tətbiq olunubsa, metadata-dakı offset İKİNCİ DƏFƏ tətbiq edilmir
function calibration(scene, band) {
  const meta = scene.bands[band], scale = Number.isFinite(meta.scale) ? meta.scale : 0.0001;
  const declared = Number.isFinite(meta.offset) ? meta.offset : parseFloat(scene.baseline) >= 4 ? -0.1 : 0;
  return { scale, offset: scene.offsetApplied ? 0 : declared };
}
// SCL sinifləri: 4 bitki, 5 açıq torpaq, 6 su, 7 təsnif edilməyib. Bulud, kölgə, qar və boş piksellər atılır.
const GOOD_SCL = new Set([4, 5, 6, 7]);
const MIN_VALID_SHARE = 0.3;
async function computeNDVI(scene, ring) {
  const [red, nir, scl] = await Promise.all([openCog(scene.hrefs.red), openCog(scene.hrefs.nir), openCog(scene.hrefs.scl)]);
  const poly = ring.map(q => toUTM(q, scene.crs)), px = poly.map(red.toPixel);
  const x0 = Math.floor(Math.min(...px.map(p => p[0]))), y0 = Math.floor(Math.min(...px.map(p => p[1])));
  const w = Math.ceil(Math.max(...px.map(p => p[0]))) - x0, h = Math.ceil(Math.max(...px.map(p => p[1]))) - y0;
  if (x0 < 0 || y0 < 0 || x0 + w > red.width || y0 + h > red.height) throw new Error('Bu görüntü sahəni tam əhatə etmir. Başqa tarix və ya görüntü seçin.');
  if (w > 600 || h > 600) throw new Error('Sahə çox böyükdür (hər istiqamətdə ən çoxu 6 km).');
  if (nir.width !== red.width || nir.res[0] !== red.res[0]) throw new Error('Qırmızı və NIR lay ölçüləri uyğun deyil');
  const corner = [red.origin[0] + x0 * red.res[0], red.origin[1] - y0 * red.res[1]];
  const s0 = scl.toPixel(corner).map(Math.floor), sw = Math.ceil(w * red.res[0] / scl.res[0]) + 2, sh = Math.ceil(h * red.res[1] / scl.res[1]) + 2;
  const [R, N, S] = await Promise.all([red.read(x0, y0, w, h), nir.read(x0, y0, w, h), scl.read(s0[0], s0[1], sw, sh)]);
  const cr = calibration(scene, 'red'), cn = calibration(scene, 'nir'), values = new Float32Array(w * h).fill(NaN), good = [];
  let total = 0, negative = 0, clear = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const centre = [corner[0] + (x + 0.5) * red.res[0], corner[1] - (y + 0.5) * red.res[1]];
    if (!inside(centre, poly)) continue;
    total++;
    const i = y * w + x, [sx, sy] = scl.toPixel(centre).map(Math.floor), cls = S[(sy - s0[1]) * sw + (sx - s0[0])];
    if (!R[i] || !N[i] || !GOOD_SCL.has(cls)) continue;
    clear++;
    const r = R[i] * cr.scale + cr.offset, n = N[i] * cn.scale + cn.offset;
    if (r <= 0 || n <= 0) { negative++; continue; }
    const v = (n - r) / (n + r); values[i] = v; good.push(v);
  }
  if (!total) throw new Error('Sahə peyk pikselindən kiçikdir. Daha böyük sahə çəkin.');
  if (clear && negative / clear > 0.2) throw new Error('Bu görüntünün kalibrləmə məlumatı ziddiyyətlidir. Yanlış nəticə göstərməmək üçün hesablanmadı. Başqa tarix seçin.');
  const share = good.length / total, base = { scene: scene.id, date: scene.date, total, count: good.length, share, x0, y0, w, h, corner, res: red.res };
  if (share < MIN_VALID_SHARE || !good.length) return { ...base, usable: false };
  good.sort((a, b) => a - b);
  const bins = [0, 0, 0, 0]; good.forEach(v => bins[v < 0.2 ? 0 : v < 0.4 ? 1 : v < 0.6 ? 2 : 3]++);
  return { ...base, usable: true, values, mean: good.reduce((a, v) => a + v, 0) / good.length, median: good[Math.floor(good.length / 2)], min: good[0], max: good[good.length - 1], bins: bins.map(b => b / good.length) };
}
const RAMP = [[0, [140, 90, 50]], [0.2, [214, 150, 66]], [0.4, [240, 220, 90]], [0.6, [120, 190, 70]], [0.9, [10, 100, 45]]];
function ndviColor(v) {
  const t = Math.min(0.9, Math.max(0, v)), i = Math.max(1, RAMP.findIndex(s => s[0] >= t)), [a, ca] = RAMP[i - 1], [b, cb] = RAMP[i];
  return ca.map((c, k) => Math.round(c + (cb[k] - c) * (t - a) / (b - a)));
}

function validRing(r) { return Array.isArray(r) && r.length >= 3 && r.length <= 500 && r.every(p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 84); }
// bazadakı mətn sahələrini yoxlayaraq oxuyur
function parseRing(text) { try { const r = JSON.parse(text); return validRing(r) ? r.map(p => [p[0], p[1]]) : null; } catch (e) { return null; } }
function parseHistory(text) { try { return JSON.parse(text).filter(h => h && /^\d{4}-\d\d-\d\d$/.test(h.date) && ['mean', 'min', 'max', 'share'].every(k => Number.isFinite(h[k]))).map(h => ({ date: h.date, scene: String(h.scene || '').slice(0, 80), mean: h.mean, min: h.min, max: h.max, share: h.share })).slice(-150); } catch (e) { return []; } }
const MARKUP = `
  <section class="card net">
    <h2>1. Yeri tapın</h2>
    <div class="buttons"><button type="button" data-region="xacmaz">Xaçmaz</button><button type="button" data-region="sabran">Şabran</button><button type="button" id="pk-here">📍 Mənim yerim</button></div>
    <div class="join"><input id="pk-coord" placeholder="41.4630, 48.8060" aria-label="Koordinat"><button type="button" id="pk-gocoord">Get</button></div>
    <div class="two"><label>Müddət<select id="pk-days"><option value="30">Son 30 gün</option><option value="90" selected>Son 90 gün</option><option value="365">Son 1 il</option></select></label>
    <label>Səhnə buludluluğu<select id="pk-cloud"><option value="20">20%-dək</option><option value="60" selected>60%-dək</option><option value="100">Hamısı</option></select></label></div>
    <button type="button" id="pk-search" class="main">🛰 Peyk görüntüsünü gətir</button>
    <div id="pk-scenebox" hidden><label>Görüntünün tarixi<select id="pk-scene"></select></label></div>
  </section>
  <p class="status" id="pk-status" role="status">Rayonu seçin.</p>
  <div class="mapbox"><canvas id="pk-map" aria-label="Peyk xəritəsi"></canvas><div class="zoom"><button type="button" id="pk-zin" aria-label="Yaxınlaşdır">+</button><button type="button" id="pk-zout" aria-label="Uzaqlaşdır">−</button></div></div>
  <button type="button" class="net" id="pk-reload">Şəkli bu yer üçün yenidən yüklə</button>
  <section class="card">
    <h2>2. Sahəni nişanlayın və ölçün</h2>
    <div class="buttons"><button type="button" class="net" id="pk-draw">✎ Sahəni nişanla</button><button type="button" id="pk-undo">↶ Geri al</button><button type="button" id="pk-clear">Təmizlə</button></div>
    <button type="button" class="net" id="pk-gpspoint">🚶 Durduğum yeri nöqtə kimi əlavə et</button>
    <p class="muted net">İki üsul: nişanlamanı açıb xəritədə künclərə toxunun, ya da sahənin kənarı ilə gəzib hər küncdə GPS düyməsini basın. Peyk pikseli 10 m-dir, ona görə kiçik sahədə xəritədə nişanlama xətası böyük olur. Telefon GPS-inin də xətası var.</p>
    <details><summary>Künc koordinatlarını yazaraq ölçmək</summary><p class="muted">Google Xəritələrdə küncü basıb saxlayın, çıxan koordinatı kopyalayın. Hər sətrə bir künc yazın (əvvəl en, sonra uzunluq), küncləri sahənin ətrafı boyunca sıra ilə. Onluq hissəni nöqtə ilə yazın.</p><textarea id="pk-corners" rows="5" placeholder="41.46300, 48.80600&#10;41.46300, 48.80800&#10;41.46450, 48.80800" aria-label="Künc koordinatları"></textarea><button type="button" id="pk-fromtext">Koordinatlardan ölç</button></details>
    <div id="pk-size"></div>
    <label>Hansı sahənin sərhədidir?<select id="pk-link"></select></label>
    <label id="pk-areabox" hidden><input type="checkbox" id="pk-usearea"> <span id="pk-areatext"></span></label>
    <div class="join"><input id="pk-fname" maxlength="80" placeholder="Sahənin adı" aria-label="Sahənin adı"><button type="button" id="pk-save">Yadda saxla</button></div>
    <button type="button" id="pk-export">Bu sahəni fayl kimi yüklə</button>
  </section>
  <button type="button" id="pk-ndvi" class="main net">🌿 NDVI hesabla</button>
  <div id="pk-result"></div>
  <section class="card"><h2>Sərhədi olan sahələrim</h2><div id="pk-fields"></div><button type="button" id="pk-exportall">Hamısının ehtiyat nüsxəsini yüklə</button><label>Sahə faylından bərpa<input type="file" id="pk-import" accept=".geojson,.json,application/json,application/geo+json"></label><p class="muted">Bu sahələr “Sahələrim” siyahısı ilə ortaqdır və tətbiqin ehtiyat nüsxəsinə daxildir.</p></section>
  <section class="card net"><h2>NDVI tarixçəsi</h2><div id="pk-history"></div></section>
  <section class="card net"><h2>Bağlantı yoxlaması</h2><p class="muted">Real peyk xidmətlərinin sizin telefonda işləyib-işləmədiyini yoxlayır.</p><button type="button" id="pk-selftest">Yoxlamanı başlat</button><ul id="pk-testlog"></ul></section>
  <p class="muted net">Peyk xidməti pulsuzdur və açar tələb etmir, amma fasiləsiz işinə zəmanət verilmir. Axtarış zamanı seçdiyiniz yerin koordinatları və ya sahə sərhədi peyk kataloqu xidmətinə göndərilir.</p>
`;
function mount(root, bridge, online, focusId) {
root.innerHTML = MARKUP;
root.classList.toggle('local', !online);
const $ = id => root.querySelector('#pk-' + id);
const num = (v, d = 2) => v.toLocaleString('az', { maximumFractionDigits: d });
const REGIONS = { xacmaz: [48.8060, 41.4630], sabran: [48.9950, 41.2150] };
const state = { center: REGIONS.xacmaz, crs: utmCrs(...REGIONS.xacmaz), mpp: 6, ring: [], drawing: false, scenes: [], scene: null, base: null, ndvi: null, overlay: null, opacity: 0.85, fieldId: '', busy: 0, calc: 0 };
function validRing(r) { return Array.isArray(r) && r.length >= 3 && r.length <= 500 && r.every(p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 84); }
let fields = bridge.list();
function note(text, bad) { const el = $('status'); el.textContent = text; el.className = bad ? 'bad' : ''; }
const explainError = e => e instanceof TypeError && /fetch|network|load failed/i.test(e.message) ? 'Serverə qoşulmaq alınmadı. İnterneti yoxlayın. Səhifə HTTPS ünvanında açılmalıdır.' : e.message;

// ---------- xəritə: görüntünün UTM koordinatlarında kətan ----------
const canvas = $('map'), ctx = canvas.getContext('2d');
const toScreen = lonlat => { const p = toUTM(lonlat, state.crs), c = toUTM(state.center, state.crs); return [canvas.clientWidth / 2 + (p[0] - c[0]) / state.mpp, canvas.clientHeight / 2 - (p[1] - c[1]) / state.mpp]; };
const toWorld = (x, y) => { const c = toUTM(state.center, state.crs); return fromUTM([c[0] + (x - canvas.clientWidth / 2) * state.mpp, c[1] - (y - canvas.clientHeight / 2) * state.mpp], state.crs); };
function layer(img) {
  if (!img || img.crs.zone !== state.crs.zone || img.crs.south !== state.crs.south) return;
  const c = toUTM(state.center, state.crs);
  ctx.drawImage(img.canvas, canvas.clientWidth / 2 + (img.corner[0] - c[0]) / state.mpp, canvas.clientHeight / 2 - (img.corner[1] - c[1]) / state.mpp, img.canvas.width * img.res[0] / state.mpp, img.canvas.height * img.res[1] / state.mpp);
}
function draw() {
  const ratio = window.devicePixelRatio || 1, W = canvas.clientWidth, H = canvas.clientHeight;
  if (canvas.width !== Math.round(W * ratio) || canvas.height !== Math.round(H * ratio)) { canvas.width = Math.round(W * ratio); canvas.height = Math.round(H * ratio); }
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0); ctx.fillStyle = '#18241d'; ctx.fillRect(0, 0, W, H); ctx.imageSmoothingEnabled = false;
  layer(state.base);
  if (state.overlay) { ctx.globalAlpha = state.opacity; layer(state.overlay); ctx.globalAlpha = 1; }
  const pts = state.ring.map(toScreen);
  if (pts.length) {
    ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(...p) : ctx.moveTo(...p)); if (pts.length > 2) ctx.closePath();
    if (!state.overlay) { ctx.fillStyle = 'rgba(80,230,130,.18)'; ctx.fill(); }
    ctx.lineWidth = 2.5; ctx.strokeStyle = '#fff'; ctx.stroke();
    pts.forEach((p, i) => { ctx.beginPath(); ctx.arc(...p, 5, 0, 7); ctx.fillStyle = i === pts.length - 1 ? '#ffcc33' : '#35d07f'; ctx.fill(); ctx.lineWidth = 1.5; ctx.stroke(); });
  }
  // miqyas xətti
  const step = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000].find(s => s / state.mpp >= 60) || 10000;
  ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(8, H - 34, step / state.mpp + 16, 26); ctx.fillStyle = '#fff'; ctx.fillRect(16, H - 16, step / state.mpp, 3);
  ctx.font = '12px system-ui'; ctx.fillText(step >= 1000 ? step / 1000 + ' km' : step + ' m', 16, H - 21);
}
function moveTo(lonlat) { state.center = lonlat; if (!state.base) state.crs = utmCrs(...lonlat); draw(); }
function zoom(k) { state.mpp = Math.min(60, Math.max(0.8, state.mpp * k)); draw(); }
const pointers = new Map();
let gesture = null;
canvas.addEventListener('pointerdown', e => {
  try { canvas.setPointerCapture(e.pointerId); } catch (x) {}
  pointers.set(e.pointerId, [e.offsetX, e.offsetY]);
  if (pointers.size === 1) gesture = { x: e.offsetX, y: e.offsetY, moved: false, pinched: false };
  else if (gesture) gesture.pinched = true;
});
canvas.addEventListener('pointermove', e => {
  const old = pointers.get(e.pointerId); if (!old || !gesture) return;
  const before = [...pointers.values()];
  pointers.set(e.pointerId, [e.offsetX, e.offsetY]);
  if (pointers.size === 2) {
    const after = [...pointers.values()], d = a => Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]);
    if (d(after) > 10) zoom(d(before) / d(after));
    return;
  }
  if (!gesture.moved && Math.hypot(e.offsetX - gesture.x, e.offsetY - gesture.y) < 8) { pointers.set(e.pointerId, old); return; }
  gesture.moved = true;
  moveTo(toWorld(canvas.clientWidth / 2 - (e.offsetX - old[0]), canvas.clientHeight / 2 - (e.offsetY - old[1])));
});
function release(e) {
  if (!pointers.delete(e.pointerId) || pointers.size) return;
  if (e.type === 'pointerup' && gesture && !gesture.moved && !gesture.pinched && state.drawing && online) addPoint(toWorld(e.offsetX, e.offsetY));
  gesture = null;
}
canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', release);
canvas.addEventListener('wheel', e => { e.preventDefault(); zoom(e.deltaY > 0 ? 1.2 : 1 / 1.2); }, { passive: false });

// ---------- sahə çəkmək və ölçmək ----------
function changed() { state.ndvi = state.overlay = null; state.calc++; $('result').innerHTML = ''; showSize(); draw(); }
function addPoint(p) {
  if (!state.drawing && !state.ring.length) setDrawing(true);
  if (state.ring.length >= 500) return note('Ən çoxu 500 nöqtə.', true);
  state.ring.push(p); changed();
}
function dropImagery() { state.busy++; state.base = state.overlay = state.scene = null; state.scenes = []; $('scenebox').hidden = true; }
function setDrawing(on) { state.drawing = on; $('draw').classList.toggle('on', on); $('draw').textContent = on ? '✓ Nişanlama açıqdır' : '✎ Sahəni nişanla'; }
function showSize() {
  delete $('save').dataset.sure; $('save').textContent = 'Yadda saxla';
  const m = measure(state.ring), crossed = selfCrosses(state.ring);
  $('size').innerHTML = state.ring.length < 3 ? `<p>Nöqtə: <b>${state.ring.length}</b>. Ölçü üçün ən azı 3 nöqtə qoyun.</p>` : crossed ? '<p class="bad">Sərhəd xətləri kəsişir. Nöqtələri sahənin ətrafı boyunca sıra ilə qoyun.</p>' :
    `<div class="stats"><div><span>Hektar</span><b>${num(m.area / 1e4, 3)}</b></div><div><span>Sot</span><b>${num(m.area / 100, 1)}</b></div><div><span>m²</span><b>${num(m.area, 0)}</b></div><div><span>Perimetr, m</span><b>${num(m.perimeter, 0)}</b></div></div><p class="muted">Təxmini ölçüdür, nöqtələrin dəqiqliyindən asılıdır. Rəsmi torpaq ölçməsi və ya kadastr sənədi deyil.</p>`;
  $('save').disabled = $('ndvi').disabled = $('export').disabled = state.ring.length < 3 || crossed;
  drawLinks();
}
$('draw').onclick = () => setDrawing(!state.drawing);
$('undo').onclick = () => { state.ring.pop(); changed(); };
$('clear').onclick = () => { state.ring = []; state.fieldId = ''; $('fname').value = ''; changed(); drawHistory(); };
$('gpspoint').onclick = () => locate(pos => {
  const acc = pos.coords.accuracy;
  if (acc > 30) return note(`GPS dəqiqliyi zəifdir (±${Math.round(acc)} m). Açıq yerdə bir az gözləyib yenidən basın.`, true);
  const p = [pos.coords.longitude, pos.coords.latitude]; addPoint(p); moveTo(p); note(`Durduğunuz nöqtə əlavə edildi (±${Math.round(acc)} m).`);
});
function locate(done) {
  if (!navigator.geolocation) return note('Bu brauzer GPS dəstəkləmir.', true);
  note('GPS axtarılır...');
  navigator.geolocation.getCurrentPosition(done, e => note(e.code === 1 ? 'Yer məlumatına icazə verilməyib.' : 'GPS nöqtəsi alınmadı.', true), { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
}

// ---------- yadda saxlanmış sahələr ----------
function drawLinks() {
  $('link').innerHTML = '<option value="">Yeni sahə</option>' + bridge.all().map(f => `<option value="${esc(f.id)}">${esc(f.name)}${f.area ? ' · ' + esc(f.area) + ' ha' : ''}</option>`).join('');
  $('link').value = bridge.all().some(f => f.id === state.fieldId) ? state.fieldId : '';
  const f = bridge.all().find(x => x.id === $('link').value);
  $('fname').readOnly = !!f; if (f) $('fname').value = f.name;
  const offer = !!f && +f.area > 0 && state.ring.length > 2 && Math.abs(+f.area - measure(state.ring).area / 1e4) >= 0.001;
  $('areabox').hidden = !offer;
  if (offer) $('areatext').textContent = `Sahədəki ${f.area} ha rəqəmini ölçülən ${num(measure(state.ring).area / 1e4, 3)} ha ilə əvəz et`;
}
function drawFields() {
  $('fields').innerHTML = fields.length ? fields.map(f => `<div class="row"><button type="button" class="pick${f.id === state.fieldId ? ' on' : ''}" data-pk-open="${esc(f.id)}"><b>${esc(f.name)}</b><small>${num(measure(f.ring).area / 1e4, 3)} ha</small></button><button type="button" class="remove" data-pk-remove="${esc(f.id)}">Sərhədi sil</button></div>`).join('') : '<p class="muted">Hələ yadda saxlanmış sahə yoxdur.</p>';
}
$('save').onclick = async () => {
  const linked = bridge.all().find(x => x.id === $('link').value), name = $('fname').value.trim();
  if (!linked && !name) { $('fname').focus(); return note('Sahənin adını yazın.', true); }
  if (!linked && bridge.all().some(x => x.name === name)) return note('Bu adda sahə var. Siyahıdan onu seçin və ya başqa ad yazın.', true);
  if (state.ring.length < 3 || selfCrosses(state.ring)) return;
  const stored = linked && fields.find(x => x.id === linked.id);
  if (stored && JSON.stringify(stored.ring) !== JSON.stringify(state.ring.map(p => [+p[0].toFixed(7), +p[1].toFixed(7)])) && !$('save').dataset.sure) {
    $('save').dataset.sure = 1; $('save').textContent = 'Əvəz et'; return note('Bu sahənin sərhədi var. Əvəz etsəniz, NDVI tarixçəsi silinəcək. Razısınızsa, “Əvəz et” basın.', true);
  }
  const ring = state.ring.map(p => [+p[0].toFixed(7), +p[1].toFixed(7)]), c = centerOf(ring);
  $('save').disabled = true;
  try {
    const had = linked && fields.find(x => x.id === linked.id), moved = had && JSON.stringify(had.ring) !== JSON.stringify(ring);
    state.fieldId = await bridge.save({ id: linked ? linked.id : '', name, ring, ha: String(+(measure(ring).area / 1e4).toFixed(3)), gps: `${c[1].toFixed(6)}, ${c[0].toFixed(6)}`, useArea: !linked || !(+linked.area > 0) || $('usearea').checked });
    state.ring = ring; fields = bridge.list(); $('usearea').checked = false; setDrawing(false);
    note(moved ? 'Sərhəd yeniləndi. Köhnə sərhədin NDVI tarixçəsi silindi.' : 'Sahə yadda saxlanıldı.');
  } catch (e) { note('Yadda saxlamaq alınmadı.', true); }
  showSize(); drawFields(); drawHistory();
};
function openField(id) {
  const f = fields.find(x => x.id === id);
  state.fieldId = id; $('usearea').checked = false;
  if (!f) { const base = bridge.all().find(x => x.id === id); state.ring = []; changed(); $('fname').value = base ? base.name : ''; drawFields(); drawHistory(); return; }
  state.ring = f.ring.map(p => [...p]); $('fname').value = f.name; setDrawing(false); dropImagery(); changed(); fit(); drawFields(); drawHistory();
  note(online ? 'Sahə açıldı. Peyk görüntüsünü gətirin.' : 'Sahə açıldı.');
}
$('fields').onclick = async e => {
  const open = e.target.closest('[data-pk-open]'), del = e.target.closest('[data-pk-remove]');
  if (open) { openField(open.dataset.pkOpen); canvas.scrollIntoView({ block: 'nearest' }); }
  if (del) {
    if (!del.dataset.sure) { del.dataset.sure = 1; del.textContent = 'Təsdiqlə'; return; }
    try { await bridge.removeBoundary(del.dataset.pkRemove); } catch (x) { return note('Silmək alınmadı.', true); }
    fields = bridge.list(); if (state.fieldId === del.dataset.pkRemove) { state.fieldId = ''; $('fname').value = ''; state.ring = []; changed(); }
    drawFields(); drawHistory(); note('Sərhəd silindi. Sahənin özü və jurnalı qalır.');
  }
};
$('link').onchange = () => {
  delete $('save').dataset.sure; $('save').textContent = 'Yadda saxla';
  const id = $('link').value;
  if (!id) { state.fieldId = ''; $('fname').value = ''; $('fname').readOnly = false; $('areabox').hidden = true; return drawFields(); }
  // yeni çəkilmiş sərhəd itməsin: yalnız boş xəritədə saxlanmış sərhəd açılır
  if (!state.ring.length) return openField(id);
  state.fieldId = id; drawFields(); drawHistory();
};
$('fromtext').onclick = () => {
  const lines = $('corners').value.split('\n').map(s => s.trim()).filter(Boolean);
  const ring = lines.map(s => { const m = s.match(/^\(?\s*(-?\d+\.\d+)\s*[,; ]\s*(-?\d+\.\d+)\s*\)?$/); return m && Math.abs(+m[1]) <= 84 && Math.abs(+m[2]) <= 180 ? [+m[2], +m[1]] : null; });
  if (ring.some(p => !p)) return note(`${ring.findIndex(p => !p) + 1}-ci sətir oxunmadı. Nümunə: 41.46300, 48.80600`, true);
  if (ring.length < 3 || ring.length > 500) return note('3-dən 500-ə qədər künc yazın.', true);
  const c = centerOf(ring);
  if (ring.some(p => Math.abs(p[0] - c[0]) > 0.2 || Math.abs(p[1] - c[1]) > 0.2)) return note('Künclər bir-birindən çox uzaqdır. Rəqəmləri yoxlayın.', true);
  dropImagery(); state.ring = ring; setDrawing(false); changed(); fit(); note('Koordinatlar oxundu. Ölçü aşağıdadır.');
};
function fit() {
  const c = centerOf(state.ring); if (!state.base) state.crs = utmCrs(...c);
  const p = state.ring.map(q => toUTM(q, state.crs)), span = k => Math.max(...p.map(q => q[k])) - Math.min(...p.map(q => q[k]));
  state.mpp = Math.min(60, Math.max(0.8, Math.max(span(0) / (canvas.clientWidth * 0.7), span(1) / (canvas.clientHeight * 0.7)))); moveTo(c);
}
const download = (name, text) => bridge.saveFile(name, text);
const geojson = list => JSON.stringify({ type: 'FeatureCollection', features: list.map(f => ({ type: 'Feature', properties: { name: f.name, id: f.id, area_ha: +(measure(f.ring).area / 1e4).toFixed(4), history: f.history }, geometry: { type: 'Polygon', coordinates: [[...f.ring, f.ring[0]]] } })) });
$('export').onclick = () => download('sahe-xerite.json', geojson([fields.find(x => x.id === state.fieldId) || { id: '', name: $('fname').value || 'Sahə', ring: state.ring, history: [] }]));
$('exportall').onclick = () => fields.length ? download('saheler-xerite.json', geojson(fields)) : note('Saxlanmış sahə yoxdur.', true);
$('import').onchange = async e => {
  const file = e.target.files[0]; if (!file) return;
  try {
    const list = JSON.parse(await file.text()).features;
    let done = 0, skipped = 0;
    for (const x of list) {
      if (x.geometry.type !== 'Polygon') continue;
      const ring = x.geometry.coordinates[0].slice(0, -1);
      if (!validRing(ring) || selfCrosses(ring)) continue;
      const name = String(x.properties?.name || 'Sahə').slice(0, 80);
      // mövcud sahənin üzərinə yazılmır
      if (bridge.all().some(f => f.name === name)) { skipped++; continue; }
      const c = centerOf(ring);
      await bridge.save({ id: '', name, ring: ring.map(p => [p[0], p[1]]), ha: String(+(measure(ring).area / 1e4).toFixed(3)), gps: `${c[1].toFixed(6)}, ${c[0].toFixed(6)}`, useArea: true });
      done++;
    }
    if (!done && !skipped) throw new Error('empty');
    fields = bridge.list(); drawFields(); drawLinks(); note(`${done} sahə əlavə edildi.${skipped ? ` ${skipped} sahə eyni adlı olduğu üçün keçildi.` : ''}`);
  } catch (x) { note('Fayl oxunmadı. GeoJSON formatında sahə faylı seçin.', true); }
  e.target.value = '';
};

// ---------- peyk görüntüsü ----------
async function findScenes() {
  const token = ++state.busy; note('Peyk kataloqunda axtarılır...');
  const ring = state.ring.length >= 3 ? state.ring : null;
  const where = ring ? { type: 'Polygon', coordinates: [[...ring, ring[0]]] } : { type: 'Point', coordinates: state.center };
  try {
    const list = await searchScenes(where, +$('days').value, +$('cloud').value);
    if (token !== state.busy) return;
    state.scenes = list;
    $('scene').innerHTML = list.map((s, i) => `<option value="${i}">${esc(s.date)} · bulud ${Math.round(s.cloud)}% · ${esc(s.id.split('_')[1] || '')}</option>`).join('');
    $('scenebox').hidden = !list.length;
    if (!list.length) { state.scene = state.base = state.overlay = state.ndvi = null; $('result').innerHTML = ''; draw(); return note('Bu dövr üçün uyğun görüntü tapılmadı. Müddəti və ya buludluluq həddini artırın.', true); }
    await showScene(0);
  } catch (e) { if (token === state.busy) note(explainError(e), true); }
}
async function showScene(i) {
  const scene = state.scenes[i], token = ++state.busy;
  state.scene = scene; state.calc++; state.ndvi = state.overlay = null; $('result').innerHTML = '';
  note(`${scene.date}: peyk şəkli yüklənir (bir neçə MB ola bilər)...`);
  try {
    const tci = await openCog(scene.hrefs.visual);
    const focus = state.ring.length >= 3 ? centerOf(state.ring) : state.center, c = tci.toPixel(toUTM(focus, scene.crs)), side = 600;
    const x0 = Math.round(c[0] - side / 2), y0 = Math.round(c[1] - side / 2), data = await tci.read(x0, y0, side, side);
    if (token !== state.busy) return;
    if (tci.spp < 3) throw new Error('Rəngli görüntü formatı gözlənilən kimi deyil');
    const img = new ImageData(side, side); let seen = 0;
    for (let p = 0; p < side * side; p++) { const s = p * tci.spp, any = data[s] | data[s + 1] | data[s + 2]; img.data.set([data[s], data[s + 1], data[s + 2], any ? 255 : 0], p * 4); if (any) seen++; }
    const cv = document.createElement('canvas'); cv.width = cv.height = side; cv.getContext('2d').putImageData(img, 0, 0);
    state.crs = scene.crs; state.base = { canvas: cv, crs: scene.crs, res: tci.res, corner: [tci.origin[0] + x0 * tci.res[0], tci.origin[1] - y0 * tci.res[1]] };
    draw();
    note(seen ? `Görüntünün tarixi: ${scene.date}. Bu, canlı görüntü deyil.` : 'Bu səhnənin seçilmiş hissəsində məlumat yoxdur. Başqa görüntü seçin.', !seen);
  } catch (e) { if (token === state.busy) { state.base = null; draw(); note(explainError(e), true); } }
}
$('search').onclick = findScenes;
$('scene').onchange = e => showScene(+e.target.value);
$('reload').onclick = () => { if (!state.scene) return; const saved = state.ring; if (saved.length >= 3) fit(); showScene(+$('scene').value); };
root.querySelectorAll('[data-region]').forEach(b => b.onclick = () => { dropImagery(); state.ring = []; state.fieldId = ''; $('fname').value = ''; changed(); state.mpp = 6; moveTo(REGIONS[b.dataset.region]); drawHistory(); drawFields(); findScenes(); });
$('here').onclick = () => locate(pos => { dropImagery(); moveTo([pos.coords.longitude, pos.coords.latitude]); findScenes(); });
$('gocoord').onclick = () => {
  const m = $('coord').value.trim().match(/^(-?\d+(?:\.\d+)?)\s*[,; ]\s*(-?\d+(?:\.\d+)?)$/);
  if (!m || Math.abs(+m[1]) > 84 || Math.abs(+m[2]) > 180) return note('Nümunə: 41.4630, 48.8060 (əvvəl en, sonra uzunluq)', true);
  dropImagery(); moveTo([+m[2], +m[1]]); findScenes();
};
$('zin').onclick = () => zoom(1 / 1.5); $('zout').onclick = () => zoom(1.5);

// ---------- NDVI ----------
const meaning = v => v < 0.2 ? 'Orta göstərici aşağıdır: açıq torpaq, çox seyrək bitki, yarpaqsız dövr, su və ya zəif vegetasiya ola bilər.' : v < 0.4 ? 'Orta göstərici zəif-orta vegetasiyaya uyğundur. Bağlarda cərgəarası torpaq bu rəqəmi aşağı sala bilər.' : v < 0.6 ? 'Orta göstərici orta sıxlıqda yaşıl örtüyə uyğundur.' : 'Orta göstərici sıx yaşıl örtüyə uyğundur. Alaq və cərgəarası ot da bu rəqəmi artıra bilər.';
$('ndvi').onclick = async () => {
  if (!state.scene) { await findScenes(); if (!state.scene) return; }
  const token = ++state.calc, ring = state.ring.map(p => [...p]); $('ndvi').disabled = true; note('Real peyk lentləri yüklənir və NDVI hesablanır...');
  try {
    const r = await computeNDVI(state.scene, ring);
    if (token !== state.calc) return;
    state.ndvi = r;
    if (!r.usable) { state.overlay = null; $('result').innerHTML = `<div class="card"><h2>${esc(r.date)}: nəticə göstərilmir</h2><p class="bad">Sahənin yalnız ${Math.round(r.share * 100)}%-i təmiz görünür (bulud, kölgə, qar və ya məlumat yoxluğu). Başqa tarix seçin.</p></div>`; draw(); return note('Keyfiyyət filtri bu görüntünü qəbul etmədi.', true); }
    const img = new ImageData(r.w, r.h);
    r.values.forEach((v, i) => { if (!Number.isNaN(v)) img.data.set([...ndviColor(v), 255], i * 4); });
    const cv = document.createElement('canvas'); cv.width = r.w; cv.height = r.h; cv.getContext('2d').putImageData(img, 0, 0);
    state.overlay = { canvas: cv, crs: state.scene.crs, corner: r.corner, res: r.res }; draw();
    const reliability = r.share >= 0.8 && r.count >= 100 ? 'yaxşı' : r.share >= 0.6 && r.count >= 30 ? 'orta' : 'aşağı';
    const f = fields.find(x => x.id === state.fieldId);
    const owner = f && JSON.stringify(f.ring) === JSON.stringify(ring.map(p => [+p[0].toFixed(7), +p[1].toFixed(7)])) ? f : null;
    if (owner) {
      try { await bridge.history(owner.id, { date: r.date, scene: r.scene, mean: r.mean, min: r.min, max: r.max, share: r.share }); fields = bridge.list(); } catch (x) { bridge.toast('NDVI tarixçəyə yazılmadı.'); }
      if (token !== state.calc) return;
    }
    $('result').innerHTML = `<div class="card"><h2>NDVI · ${esc(r.date)}</h2><div class="stats"><div><span>Orta</span><b>${num(r.mean)}</b></div><div><span>Median</span><b>${num(r.median)}</b></div><div><span>Minimum</span><b>${num(r.min)}</b></div><div><span>Maksimum</span><b>${num(r.max)}</b></div></div>
      <div class="ramp"></div><div class="scale"><span>0</span><span>0,2</span><span>0,4</span><span>0,6</span><span>0,9+</span></div>
      <ul>${['0,2-dən aşağı', '0,2 – 0,4', '0,4 – 0,6', '0,6 və yuxarı'].map((t, i) => `<li>${t}: ${Math.round(r.bins[i] * 100)}%</li>`).join('')}</ul>
      ${owner ? '<button type="button" class="main" id="pk-journal">📒 Nəticəni jurnala yaz</button>' : '<p class="muted">Tarixçə və jurnal üçün əvvəlcə sahəni yadda saxlayın, sonra NDVI-ni yenidən hesablayın.</p>'}
      <label>NDVI qatının görünməsi<input id="pk-opacity" type="range" min="0" max="100" value="${state.opacity * 100}"></label>
      <p>${meaning(r.mean)}</p><p><b>Məlumat keyfiyyəti: ${reliability}</b> (təmiz piksel: ${r.count} / ${r.total}). Bu, aqronomik nəticənin dəqiqlik zəmanəti deyil.</p>
      <p class="warn">NDVI xəstəliyi, zərərvericini və ya su çatışmazlığını müəyyən etmir. Şübhəli yerə gedib yoxlayın və aqronomla məsləhətləşin. Piksel 10 m-dir; sərhəd pikselləri qonşu ərazidən təsirlənə bilər, buludlar bəzən filtrdən keçə bilər.</p>
      <p class="muted">Mənbə: Copernicus Sentinel-2 L2A (dəyişdirilmiş məlumat, ${esc(r.date.slice(0, 4))}), Element 84 Earth Search. Səhnə: ${esc(r.scene)}</p></div>`;
    if (owner) $('journal').onclick = async () => {
      $('journal').disabled = true;
      const text = `Peyk NDVI (görüntü ${r.date}): orta ${num(r.mean)}, min ${num(r.min)}, maks ${num(r.max)}, təmiz piksel ${Math.round(r.share * 100)}%. Diaqnoz deyil, sahədə yoxlanmalıdır.`;
      try { const added = await bridge.journal(owner.name, text); $('journal').textContent = added ? '✓ Jurnala yazıldı' : 'Bu nəticə artıq jurnaldadır'; }
      catch (x) { $('journal').disabled = false; bridge.toast('Jurnala yazmaq alınmadı.'); }
    };
    $('opacity').oninput = e => { state.opacity = e.target.value / 100; draw(); };
    note('NDVI hazırdır.'); drawHistory();
  } catch (e) { if (token === state.calc) note(explainError(e), true); }
  finally { showSize(); }
};
function drawHistory() {
  const f = fields.find(x => x.id === state.fieldId);
  $('history').innerHTML = !f || !f.history.length ? '<p class="muted">Sahəni yadda saxlayıb NDVI hesabladıqca tarixçə burada yığılacaq.</p>' :
    `<table><thead><tr><th>Tarix</th><th>Orta</th><th>Dəyişmə</th><th>Təmiz</th></tr></thead><tbody>${f.history.map((h, i) => { const prev = f.history[i - 1]; return `<tr><td>${h.date}</td><td>${num(h.mean)}</td><td>${prev ? (h.mean >= prev.mean ? '+' : '') + num(h.mean - prev.mean) + (prev.mean >= 0.2 ? ` (${num((h.mean - prev.mean) / prev.mean * 100, 0)}%)` : '') : '–'}</td><td>${Math.round(h.share * 100)}%</td></tr>`; }).join('')}</tbody></table><p class="muted">Fərq mövsüm, yığım, ot biçini, bulud qalığı və atmosferdən də yarana bilər.</p>`;
}

// ---------- bağlantı yoxlaması ----------
$('selftest').onclick = async () => {
  const out = $('testlog'); out.innerHTML = '';
  const line = (ok, text) => out.insertAdjacentHTML('beforeend', `<li class="${ok ? 'good' : 'bad'}">${ok ? '✓' : '✗'} ${esc(text)}</li>`);
  let step = 'Brauzer sıxılmış peyk faylını aça bilir';
  try {
    if (typeof DecompressionStream === 'undefined') throw new Error('brauzeri yeniləyin');
    line(true, step);
    step = 'Peyk kataloqu cavab verir';
    const list = await searchScenes({ type: 'Point', coordinates: REGIONS.xacmaz }, 90, 80);
    if (!list.length) throw new Error('Xaçmaz üçün görüntü tapılmadı');
    line(true, `${step}: ${list.length} görüntü, ən yenisi ${list[0].date}`);
    for (const [key, title] of [['visual', 'Rəngli şəkil'], ['red', 'Qırmızı lent'], ['nir', 'NIR lenti'], ['scl', 'Bulud təsnifatı']]) {
      step = title + ' oxunur';
      const cog = await openCog(list[0].hrefs[key]), c = cog.toPixel(toUTM(REGIONS.xacmaz, list[0].crs)).map(Math.round);
      const data = await cog.read(c[0], c[1], 8, 8);
      line(true, `${step}: ${cog.res[0]} m piksel${data.some(v => v) ? '' : ' (bu nöqtədə məlumat yoxdur)'}`);
    }
    step = 'Sınaq sahəsində NDVI hesablanır';
    const [E, N] = toUTM(REGIONS.xacmaz, list[0].crs);
    const square = [[-100, -100], [100, -100], [100, 100], [-100, 100]].map(([x, y]) => fromUTM([E + x, N + y], list[0].crs));
    const r = await computeNDVI(list[0], square);
    line(true, `${step}: ${r.usable ? 'orta ' + num(r.mean) : 'son görüntü buludludur, filtr işlədi'}`);
    line(true, 'Bütün yoxlamalar tamamlandı. Bu ekranın şəklini göndərin.');
  } catch (e) { line(false, `${step}: ${explainError(e)}`); }
};
const resized = () => canvas.isConnected ? draw() : removeEventListener('resize', resized);
addEventListener('resize', resized);
showSize(); drawFields(); drawHistory(); draw();
if (!online) note('Burada yalnız ölçmə və saxlama işləyir. Peyk görüntüsü və NDVI üçün veb versiya lazımdır.');
if (!online) {
  [...root.querySelectorAll('h2')].find(h => h.textContent.startsWith('2.')).textContent = 'Sahəni ölçün';
  root.querySelector('details').open = true;
}
if (focusId) openField(focusId);
}
// sistem yoxlaması: kataloq və bir peyk faylının başlığı
async function probe() {
  const list = await searchScenes({ type: 'Point', coordinates: [48.806, 41.463] }, 90, 80);
  if (!list.length) throw new Error('Kataloq cavab verdi, amma görüntü tapılmadı');
  await openCog(list[0].hrefs.red);
  return `kataloq və peyk faylı oxunur, son görüntü ${list[0].date}`;
}
return { mount, parseRing, parseHistory, measure, probe };
})();
