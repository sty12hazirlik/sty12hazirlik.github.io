// Soru fotoğrafı: yükle → kâğıdı bul → kırp → tara (gri, kontrast) → küçük JPEG.
// SPEC 9: en fazla 900 px, kalite 0.7, hedef ≤ 60 KB.

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const TARAMA_GENISLIK = 900, TARAMA_KALITE = 0.7;

// Dosyayı canvas'a yükler (en fazla 1400 px genişlik; EXIF yönünü tarayıcı uygular)
export async function dosyaYukle(dosya, enCok = 1400) {
  const url = URL.createObjectURL(dosya);
  try {
    const im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("Fotoğraf açılamadı.")); i.src = url; });
    const sc = Math.min(1, enCok / im.naturalWidth);
    const c = document.createElement("canvas"); c.width = Math.round(im.naturalWidth * sc); c.height = Math.round(im.naturalHeight * sc);
    c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
    return c;
  } finally { URL.revokeObjectURL(url); }
}

// Fotoğrafta açık renkli kâğıdı bulur; {x,y,w,h} ya da null
export function kagidiBul(c) {
  const w = c.width, h = c.height, d = c.getContext("2d").getImageData(0, 0, w, h).data, st = 4;
  const lum = (x, y) => { const i = (y * w + x) * 4; return 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; };
  const rows = [], cols = [];
  for (let y = 0; y < h; y += st) { let b = 0, n = 0; for (let x = 0; x < w; x += st) { n++; if (lum(x, y) > 175) b++; } if (b / n > 0.45) rows.push(y); }
  for (let x = 0; x < w; x += st) { let b = 0, n = 0; for (let y = 0; y < h; y += st) { n++; if (lum(x, y) > 175) b++; } if (b / n > 0.45) cols.push(x); }
  if (rows.length < 5 || cols.length < 5) return null;
  const x0 = cols[0], x1 = cols[cols.length - 1], y0 = rows[0], y1 = rows[rows.length - 1], ix = (x1 - x0) * 0.02, iy = (y1 - y0) * 0.02;
  const sel = { x: x0 + ix, y: y0 + iy, w: x1 - x0 - 2 * ix, h: y1 - y0 - 2 * iy };
  if (sel.w * sel.h > w * h * 0.93 || sel.w < 60 || sel.h < 60) return null;
  return sel;
}

// Seçili alanı tarar; {canvas, blob, url}
export async function tara(kaynak, sec, { genislik = TARAMA_GENISLIK, kalite = TARAMA_KALITE } = {}) {
  const sx = sec ? sec.x : 0, sy = sec ? sec.y : 0, sw = sec ? sec.w : kaynak.width, sh = sec ? sec.h : kaynak.height;
  const sc = Math.min(1, genislik / sw);
  const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(sw * sc)); c.height = Math.max(1, Math.round(sh * sc));
  const x = c.getContext("2d"); x.drawImage(kaynak, sx, sy, sw, sh, 0, 0, c.width, c.height);
  const d = x.getImageData(0, 0, c.width, c.height), p = d.data, hist = new Array(256).fill(0), n = p.length / 4;
  for (let i = 0; i < p.length; i += 4) { const g = Math.round(0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2]); p[i] = g; hist[g]++; }
  let acc = 0, lo = 0, hi = 255;
  for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc > n * 0.02) { lo = v; break; } }
  acc = 0; for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc > n * 0.6) { hi = v; break; } }
  // Neredeyse boş (çok az yazılı) sayfada aralık çok dar olur; germek görüntüyü karartır → atla
  const span = hi - lo;
  if (span >= 40) for (let i = 0; i < p.length; i += 4) { let v = (p[i] - lo) / span * 255; v = v > 200 ? 255 : clamp(v, 0, 255); p[i] = p[i + 1] = p[i + 2] = v; }
  else for (let i = 0; i < p.length; i += 4) { p[i + 1] = p[i + 2] = p[i]; }
  x.putImageData(d, 0, 0);
  const blob = await new Promise(r => c.toBlob(r, "image/jpeg", kalite));
  return { canvas: c, blob, url: URL.createObjectURL(blob) };
}

// Kırpma aracı: kap içine canvas koyar; parmak/fareyle çerçeve çizilir.
// Dönen nesne: {secim() → {x,y,w,h}|null, ayarla(sec), temizle()}
export function kirpmaAraci(kap, kaynak, baslangic = null) {
  kap.classList.add("cropwrap");
  kap.innerHTML = "";
  const cv = document.createElement("canvas"); cv.width = kaynak.width; cv.height = kaynak.height;
  cv.setAttribute("aria-label", "Soruyu seçmek için parmağınla ya da fareyle çerçeve çiz");
  kap.appendChild(cv);
  const ctx = cv.getContext("2d");
  let sec = baslangic, st = null;
  const ciz = () => {
    ctx.drawImage(kaynak, 0, 0);
    const s = sec; if (!(s && s.w > 4 && s.h > 4)) return;
    ctx.fillStyle = "rgba(0,0,0,.45)";
    ctx.fillRect(0, 0, cv.width, s.y); ctx.fillRect(0, s.y + s.h, cv.width, cv.height - s.y - s.h);
    ctx.fillRect(0, s.y, s.x, s.h); ctx.fillRect(s.x + s.w, s.y, cv.width - s.x - s.w, s.h);
    ctx.strokeStyle = "#f0b47a"; ctx.lineWidth = Math.max(3, cv.width / 250); ctx.strokeRect(s.x, s.y, s.w, s.h);
  };
  const pt = e => { const r = cv.getBoundingClientRect(); return { x: clamp((e.clientX - r.left) * cv.width / r.width, 0, cv.width), y: clamp((e.clientY - r.top) * cv.height / r.height, 0, cv.height) }; };
  cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); st = pt(e); sec = { x: st.x, y: st.y, w: 0, h: 0 }; ciz(); };
  cv.onpointermove = e => { if (!st) return; const p = pt(e); sec = { x: Math.min(st.x, p.x), y: Math.min(st.y, p.y), w: Math.abs(p.x - st.x), h: Math.abs(p.y - st.y) }; ciz(); };
  cv.onpointerup = () => { st = null; if (sec && (sec.w < 20 || sec.h < 20)) sec = null; ciz(); };
  ciz();
  return { secim: () => sec, ayarla: s => { sec = s; ciz(); }, temizle: () => { sec = null; ciz(); } };
}
