// Sadə PDF: mətn A4 səhifə şəklinə çəkilir (Azərbaycan hərfləri üçün şrift faylı lazım olmur)
function wrapLines(ctx, text, width) {
  const out = [];
  String(text).split('\n').forEach(row => {
    let line = '';
    row.split(/\s+/).forEach(word => {
      const test = line ? line + ' ' + word : word;
      if (ctx.measureText(test).width <= width) { line = test; return; }
      if (line) out.push(line);
      line = '';
      for (const ch of word) { if (ctx.measureText(line + ch).width > width) { out.push(line); line = ''; } line += ch; }
    });
    out.push(line);
  });
  return out;
}
function renderPages(title, text) {
  const W = 1240, H = 1754, M = 100, STEP = 38, FONT = '26px system-ui, sans-serif';
  const probe = document.createElement('canvas').getContext('2d'); probe.font = FONT;
  const lines = wrapLines(probe, text, W - 2 * M), per = Math.floor((H - 360) / STEP);
  const count = Math.max(1, Math.ceil(lines.length / per)), pages = [];
  for (let n = 0; n < count; n++) {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
    x.fillStyle = '#14452f'; x.fillRect(0, 0, W, 24);
    x.font = 'bold 40px system-ui, sans-serif'; x.fillText(title, M, 140, W - 2 * M);
    x.fillStyle = '#14231b'; x.font = FONT;
    lines.slice(n * per, (n + 1) * per).forEach((l, i) => x.fillText(l, M, 220 + i * STEP));
    x.fillStyle = '#66756c'; x.font = '20px system-ui, sans-serif';
    x.fillText('Aqrobilgi · istifadəçinin daxil etdiyi məlumatlar əsasında hazırlanıb', M, H - 70, W - 2 * M - 120);
    x.fillText(`${n + 1} / ${count}`, W - M - 60, H - 70);
    pages.push(c);
  }
  return pages;
}
function pdfBytes(canvases) {
  const enc = new TextEncoder(), parts = [], offsets = [];
  let size = 0;
  const push = v => { const b = typeof v === 'string' ? enc.encode(v) : v; parts.push(b); size += b.length; };
  const obj = (id, head, stream) => {
    offsets[id] = size; push(`${id} 0 obj\n${head}\n`);
    if (stream) { push('stream\n'); push(stream); push('\nendstream\n'); }
    push('endobj\n');
  };
  push('%PDF-1.4\n');
  const ids = canvases.map((_, i) => 3 + i * 3);
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, `<< /Type /Pages /Count ${ids.length} /Kids [${ids.map(i => i + ' 0 R').join(' ')}] >>`);
  canvases.forEach((c, i) => {
    const page = ids[i], jpg = Uint8Array.from(atob(c.toDataURL('image/jpeg', 0.9).split(',')[1]), ch => ch.charCodeAt(0));
    const draw = enc.encode('q 595 0 0 842 0 0 cm /Im0 Do Q');
    obj(page, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im0 ${page + 2} 0 R >> >> /Contents ${page + 1} 0 R >>`);
    obj(page + 1, `<< /Length ${draw.length} >>`, draw);
    obj(page + 2, `<< /Type /XObject /Subtype /Image /Width ${c.width} /Height ${c.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>`, jpg);
  });
  const total = 3 + canvases.length * 3, xref = size;
  push(`xref\n0 ${total}\n0000000000 65535 f \n`);
  for (let id = 1; id < total; id++) push(String(offsets[id]).padStart(10, '0') + ' 00000 n \n');
  push(`trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
  const all = new Uint8Array(size); let at = 0;
  parts.forEach(b => { all.set(b, at); at += b.length; });
  return all;
}
const makePdf = (title, text) => new Blob([pdfBytes(renderPages(title, text))], { type: 'application/pdf' });
