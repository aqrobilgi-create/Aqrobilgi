// Saf hesablama funksiyaları
const Calc = {
  // need: kq/ha (N, P2O5, K2O); f: gübrənin faizi [N,P2O5,K2O]
  // Ardıcıllıq: DAP/MAP (P), sonra K, sonra qalan N karbamidlə
  fert(need, area, p, k, n) {
    const P = p[1] > 0 ? need.p / (p[1] / 100) : 0;
    const K = k[2] > 0 ? need.k / (k[2] / 100) : 0;
    const gotN = P * p[0] / 100 + K * k[0] / 100;
    const N = n[0] > 0 ? Math.max(0, need.n - gotN) / (n[0] / 100) : 0;
    return { p: P * area, k: K * area, n: N * area, extraN: Math.max(0, gotN - need.n) * area };
  },
  // ET0 mm/gün, Kc, sahə ha, səmərəlilik 0-1, yağış mm, interval gün, sistem sərfi m3/saat
  water(et0, kc, area, eff, rain, days, flow) {
    const net = Math.max(0, et0 * kc * days - rain);
    const gross = net / eff;
    const m3 = gross * area * 10; // 1 mm/ha = 10 m3
    return { net, gross, m3, hours: flow > 0 ? m3 / flow : null };
  },
  // element: q/ha, preparatdakı element faizi (w/w)
  micro(grams, pct, area) { const perHa = grams / (pct / 100); return { perHa, total: perHa * area }; },
  // dose: preparat kq və ya L/ha; water: L/ha; tank: L
  foliar(dose, water, tank, area) {
    const totalWater = water * area;
    return { perTank: dose * tank / water, total: dose * area, tanks: totalWater / tank, per100: dose * 100 / water,
      lastWater: totalWater % tank > 1e-9 ? totalWater % tank : Math.min(tank, totalWater) };
  },
  // total: kq/ha (dövr), times: verilmə sayı, m3: bir suvarmada bütün sahəyə su, stock: ana məhlul tankı L
  fertigation(total, times, area, m3, stock) {
    const each = total * area / times;
    return { each, conc: each / m3, stockGL: stock > 0 ? each * 1000 / stock : null };
  },
  // row, spacing: m; lines: cərgədə xətt sayı; q: L/saat; mm: veriləcək su
  drip(area, row, spacing, lines, q, mm) {
    const perHa = 10000 / (row * spacing) * lines, rate = perHa * q / 10000;
    return { emitters: perHa * area, flow: perHa * area * q / 1000, rate, hours: mm / rate };
  },
  schedule(start, every, count) {
    const [y, m, d] = start.split('-').map(Number);
    return Array.from({ length: count }, (_, i) => new Date(Date.UTC(y, m - 1, d + i * every)).toISOString().slice(0, 10));
  },
  // teqlər: Ca, P, S, Mg, M (xelatsız mikroelement), Cl
  compat(a, b) {
    const pair = (x, y) => (a.includes(x) && b.includes(y)) || (b.includes(x) && a.includes(y)), out = [];
    if (pair('Ca', 'P')) out.push(['bad', 'Kalsium və fosfat həll olmayan çöküntü yarada bilər. Eyni tankda qarışdırmayın.']);
    if (pair('Ca', 'S')) out.push(['bad', 'Kalsium və sulfat az həll olan kalsium sulfat (gips) yarada bilər. Eyni tankda qarışdırmayın.']);
    if (pair('Mg', 'P')) out.push(['warn', 'Maqnezium və fosfat çöküntü yarada bilər, xüsusən pH 5-dən yuxarı olduqda.']);
    if (pair('M', 'P')) out.push(['warn', 'Xelatlaşdırılmamış mikroelementlər fosfatla çökə bilər.']);
    if (pair('Ca', 'Cl')) out.push(['warn', 'Bəzi cədvəllərdə kalsium nitrat və kalium xlorid uyğunsuz göstərilir.']);
    return out;
  },
  trees(areaHa, row, inRow) { return Math.floor(areaHa * 10000 / (row * inRow)); }
};
if (typeof module !== 'undefined') module.exports = Calc;
