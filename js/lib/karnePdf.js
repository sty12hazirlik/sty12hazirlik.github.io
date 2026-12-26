// Deneme karnesinin ve sınıfın başarı listesinin PDF sayfaları (12h-v82). Hesap lib/denemeKarnesi.js'te.
// Sayfalar tek tek çizilip PDF'e eklenir ve bırakılır (akitPdf): bütün sınıfın karnesinde telefonun belleği dolmasın.
import { f1, bugun, trTarih, dersAdi } from "../core/util.js";
import { GRAFIK_RENKLERI } from "../core/ui.js";
import { jspdfYukle } from "./kitapcik.js";
import { f2, oneri, kazancBasligi, heryilDurum, karneBaslikAlti } from "./denemeKarnesi.js";

const W = 1240, H = 1754, M = 66, OLCEK = 1.5, YAZI = "Inter, 'Segoe UI', Arial, sans-serif";
const R = { ink: "#1b2533", muted: "#5a6575", line: "#e1e6ed", soft: "#eef1f5", accent: "#2563a6", mavi: "#eaf2fb", good: "#1b7442", mid: "#855a00", bad: "#b3312a", yan: "#fcebe9", bos: "#fcf3dc" };

function sayfa(gen = W, yuk = H) {
  const p = document.createElement("canvas"); p.width = gen * OLCEK; p.height = yuk * OLCEK;
  const c = p.getContext("2d"); c.scale(OLCEK, OLCEK); c.fillStyle = "#fff"; c.fillRect(0, 0, gen, yuk); c.textBaseline = "alphabetic";
  return c;
}
const font = (c, px, kalin) => { c.font = `${kalin ? 600 : 400} ${px}px ${YAZI}`; };
function sigdir(c, t, en) { t = String(t); if (c.measureText(t).width <= en) return t; while (t.length > 1 && c.measureText(t + "…").width > en) t = t.slice(0, -1); return t.trimEnd() + "…"; }
// Tek satır yazı; sığmazsa "…" ile kısalır. Dönüş: yazının genişliği
function yaz(c, t, x, y, { px = 19, kalin = false, renk = R.ink, hiza = "left", en = 0 } = {}) {
  font(c, px, kalin); c.fillStyle = renk; c.textAlign = hiza;
  const s = en ? sigdir(c, t, en) : String(t); c.fillText(s, x, y); const g = c.measureText(s).width; c.textAlign = "left"; return g;
}
function bol(c, t, en) { const l = []; let s = ""; for (const w of String(t).split(/\s+/)) { const d = s ? s + " " + w : w; if (c.measureText(d).width > en && s) { l.push(s); s = w; } else s = d; } if (s) l.push(s); return l; }
function kutu(c, x, y, w, h, { dolgu = null, cizgi = R.line, r = 12 } = {}) {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  if (dolgu) { c.fillStyle = dolgu; c.fill(); } if (cizgi) { c.strokeStyle = cizgi; c.lineWidth = 1.5; c.stroke(); }
}
const hat = (c, x1, y1, x2, y2, renk = R.line, k = 1.5) => { c.strokeStyle = renk; c.lineWidth = k; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); };
const farkYazi = x => x == null ? ["–", R.muted] : x > 0.005 ? ["▲ +" + f2(x), R.good] : x < -0.005 ? ["▼ −" + f2(-x), R.bad] : ["aynı", R.muted];
const ogrAlt = K => [/sınıf/i.test(K.tytGrup || "") ? "" : `${K.sinif}. sınıf`, K.tytGrup ? (/grup/i.test(K.tytGrup) ? K.tytGrup : K.tytGrup + " grubu") : "", "STY 12 Hazırlık"].filter(Boolean).join(" · ");

function baslik(c, K) {
  yaz(c, "Deneme karnesi", M, 92, { px: 36, kalin: true });
  yaz(c, `${K.ad} · ${karneBaslikAlti(K)}`, M, 124, { renk: R.muted, en: 600 });
  yaz(c, K.ogrenci.ad, W - M, 92, { px: 25, kalin: true, hiza: "right", en: 520 });
  yaz(c, ogrAlt(K), W - M, 124, { renk: R.muted, hiza: "right", en: 480 });
  hat(c, M, 142, W - M, 142, R.ink, 3);
  return 164;
}
function altlik(c, no, top, gen = W, yuk = H) {
  yaz(c, `STY 12 Hazırlık · ${trTarih(bugun(), true)} tarihinde hazırlandı`, M, yuk - 42, { px: 16, renk: R.muted });
  if (no) yaz(c, `${no} / ${top}`, gen - M, yuk - 42, { px: 16, renk: R.muted, hiza: "right" });
}
function kutucuklar(c, K, y) {
  const g = [340, 0, 0, 0], ara = 16; g[1] = g[2] = g[3] = (W - 2 * M - g[0] - 3 * ara) / 3;
  const fk = farkYazi(K.fark), l = [
    ["Toplam net", f2(K.net), K.fark == null ? ["", R.muted] : fk, 50],
    ["Doğru · yanlış · boş", `${K.d} · ${K.y} · ${K.b}`, [`${K.soru} soru`, R.muted], 34],
    ["Grup ortalaması", K.grup ? f2(K.grup.net) : "–", K.grup ? (K.net >= K.grup.net ? [`${f2(K.net - K.grup.net)} net üstündesin`, R.good] : [`${f2(K.grup.net - K.net)} net altındasın`, R.mid]) : ["hesaplanamadı", R.muted], 34],
    ["Hedef", K.hedef == null ? "–" : f1(K.hedef), K.hedef == null ? ["hedef girilmemiş", R.muted] : K.net < K.hedef ? [`${f2(K.hedef - K.net)} net kaldı`, R.muted] : ["hedefini geçtin", R.good], 34]];
  let x = M;
  l.forEach(([ust, buyuk, [alt, renk], px], i) => {
    kutu(c, x, y, g[i], 128, i ? {} : { dolgu: R.mavi, cizgi: R.mavi });
    yaz(c, ust, x + 20, y + 32, { renk: R.muted }); yaz(c, buyuk, x + 20, y + 80, { px, kalin: true, renk: i ? R.ink : R.accent });
    if (alt) { const w = yaz(c, alt, x + 20, y + 112, { renk, en: g[i] - 30 }); if (!i) yaz(c, "geçen denemeye göre", x + 28 + w, y + 112, { renk: R.muted }); }
    x += g[i] + ara;
  });
  return y + 128 + 18;
}
function dersTablosu(c, K, y) {
  const l = K.dersler.slice(0, 12), h = 38, yuk = 88 + l.length * h + 8, sag = [400, 480, 562, 632, 712, 850, 950];
  kutu(c, M, y, W - 2 * M, yuk); yaz(c, "Ders ders", M + 20, y + 36, { px: 23, kalin: true });
  const bx = 985, bw = W - M - 20 - bx; let yy = y + 70;
  ["Soru", "Doğru", "Yanlış", "Boş", "Net", "Geçene göre", "Grup ort."].forEach((t, i) => yaz(c, t, sag[i], yy, { px: 17, renk: R.muted, hiza: "right" }));
  yaz(c, "Ders", M + 20, yy, { px: 17, renk: R.muted }); if (K.grup) yaz(c, "çizgi: grup", bx, yy, { px: 17, renk: R.muted });
  hat(c, M + 20, yy + 10, W - M - 20, yy + 10, "#cbd3de"); yy += 38;
  for (const r of l) {
    yaz(c, r.ad, M + 20, yy, { kalin: true, en: 250 });
    [r.soru, r.d, r.y, r.b].forEach((v, i) => yaz(c, v, sag[i], yy, { hiza: "right" }));
    yaz(c, f2(r.net), sag[4], yy, { hiza: "right", kalin: true });
    const [t, renk] = farkYazi(r.fark); yaz(c, t, sag[5], yy, { hiza: "right", renk }); yaz(c, r.grup == null ? "–" : f2(r.grup), sag[6], yy, { hiza: "right" });
    const o = v => Math.max(0, Math.min(1, v / r.soru)) * bw;
    c.fillStyle = R.soft; c.fillRect(bx, yy - 13, bw, 13); c.fillStyle = R.accent; c.fillRect(bx, yy - 13, o(r.net), 13);
    if (r.grup != null) { c.fillStyle = R.ink; c.fillRect(bx + o(r.grup) - 1.5, yy - 17, 3, 21); }
    yy += h; if (r !== l[l.length - 1]) hat(c, M + 20, yy - 26, W - M - 20, yy - 26);
  }
  return y + yuk + 18;
}
function gidis(c, K, x, y, w, h) {
  kutu(c, x, y, w, h); yaz(c, "Netin gidişi", x + 20, y + 36, { px: 23, kalin: true });
  const s = K.seri, d = s.map(p => p.net), hedef = K.hedef;
  if (s.length < 2) { font(c, 19); bol(c, "Çizgi, aynı uzunlukta ikinci denemeden sonra burada görünecek.", w - 40).forEach((t, i) => yaz(c, t, x + 20, y + 76 + i * 28, { renk: R.muted })); return; }
  const ust = Math.max(...d, hedef ?? -99), alt = Math.min(...d), y1 = y + 86, y2 = y + h - 62;
  const X = i => x + 50 + i * ((w - 100) / (s.length - 1)), Y = v => y2 - (v - alt) / Math.max(1, ust - alt) * (y2 - y1);
  if (hedef != null) { c.setLineDash([9, 6]); hat(c, x + 20, Y(hedef), x + w - 20, Y(hedef), R.muted, 2); c.setLineDash([]); yaz(c, "Hedef " + f1(hedef), x + 20, Y(hedef) - 8, { px: 17, renk: R.muted }); }
  c.strokeStyle = R.accent; c.lineWidth = 4; c.lineJoin = "round"; c.beginPath(); d.forEach((v, i) => i ? c.lineTo(X(i), Y(v)) : c.moveTo(X(i), Y(v))); c.stroke();
  d.forEach((v, i) => {
    const son = i === d.length - 1; c.fillStyle = R.accent; c.beginPath(); c.arc(X(i), Y(v), son ? 9 : 6, 0, 7); c.fill();
    const asagi = hedef != null && Y(v) - Y(hedef) < 34;
    yaz(c, f2(v), X(i), Y(v) + (asagi ? 32 : -16), { px: son ? 21 : 18, kalin: son, hiza: "center" });
    yaz(c, trTarih(s[i].tarih), X(i), y + h - 16, { px: 16, renk: R.muted, hiza: "center" });
  });
}
const NEDEN_RENK = { bilgi: GRAFIK_RENKLERI[0], dikkat: R.bad, sure: "#d79a1c", islem: R.good, yorum: "#8a95a5" };
function nedenler(c, K, x, y, w, h) {
  const l = K.neden.l, top = l.reduce((a, n) => a + n.soru, 0);
  kutu(c, x, y, w, h); yaz(c, `${K.y + K.b} soruyu neden kaçırdın?`, x + 20, y + 36, { px: 23, kalin: true });
  if (!l.length) { font(c, 19); bol(c, K.y + K.b ? "Nedenler henüz işaretlenmedi. Uygulamada deneme sonucundaki “Analiz et” ile her yanlışın nedenini seç; burası dolar." : "Yanlışın ya da boşun yok. Tebrikler!", w - 40).forEach((t, i) => yaz(c, t, x + 20, y + 76 + i * 28, { renk: R.muted })); return; }
  let bx = x + 20; for (const n of l) { const g = (w - 40) * n.soru / top; c.fillStyle = NEDEN_RENK[n.k]; c.fillRect(bx, y + 58, Math.max(2, g - 3), 20); bx += g; }
  let yy = y + 112; for (const n of l) { c.fillStyle = NEDEN_RENK[n.k]; c.fillRect(x + 20, yy - 14, 16, 16); yaz(c, n.ad, x + 46, yy); yaz(c, `${n.soru} soru`, x + w - 20, yy, { kalin: true, hiza: "right" }); yy += 31; }
  if (K.neden.eksik) yaz(c, `${K.neden.eksik} soru işaretlenmedi.`, x + 20, y + h - 16, { px: 17, renk: R.muted });
}
function konular(c, K, x, y, w, h) {
  kutu(c, x, y, w, h); yaz(c, "En çok net kaybettiren konular", x + 20, y + 36, { px: 23, kalin: true });
  const s = [x + w - 238, x + w - 166, x + w - 110, x + w - 20]; let yy = y + 68;
  ["Soru", "Yanlış", "Boş", "Kayıp net"].forEach((t, i) => yaz(c, t, s[i], yy, { px: 16, renk: R.muted, hiza: "right" })); hat(c, x + 20, yy + 10, x + w - 20, yy + 10, "#cbd3de"); yy += 34;
  for (const k of K.konular.slice(0, 8)) {
    yaz(c, k.ad, x + 20, yy, { kalin: true, px: 18, en: w - 300 }); yaz(c, dersAdi(k.ders), x + 20, yy + 21, { px: 15, renk: R.muted });
    [k.soru, k.y, k.b].forEach((v, i) => yaz(c, v, s[i], yy + 8, { px: 18, hiza: "right" })); yaz(c, "−" + f2(k.kayip), s[3], yy + 8, { px: 18, kalin: true, renk: R.bad, hiza: "right" });
    hat(c, x + 20, yy + 31, x + w - 20, yy + 31); yy += 53;
  }
  if (!K.konular.length) yaz(c, "Kaybettiren konun yok. Tebrikler!", x + 20, yy, { renk: R.good });
}
function haftalik(c, K, x, y, w, h) {
  kutu(c, x, y, w, h); yaz(c, "Bu hafta ne yapacaksın?", x + 20, y + 36, { px: 23, kalin: true });
  let yy = y + 76;
  K.yapilacak.forEach((k, i) => {
    c.fillStyle = R.accent; c.beginPath(); c.arc(x + 36, yy + 4, 16, 0, 7); c.fill(); yaz(c, i + 1, x + 36, yy + 11, { kalin: true, renk: "#fff", hiza: "center" });
    yaz(c, k.ad, x + 64, yy, { kalin: true, en: w - 210 }); yaz(c, `+${f2(k.kayip)} net`, x + w - 20, yy, { kalin: true, renk: R.good, hiza: "right" });
    font(c, 17); const l = bol(c, oneri(k), w - 90).slice(0, 2); l.forEach((t, j) => yaz(c, t, x + 64, yy + 25 + j * 23, { px: 17, renk: R.muted, en: w - 84 })); yy += 48 + l.length * 23;
  });
  if (K.yapilacak.length) { yaz(c, `${K.yapilacak.length > 1 ? `${K.yapilacak.length} konu birlikte` : "Bu konu"} bu denemede ${f2(K.yapilacak.reduce((a, k) => a + k.kayip, 0))} net götürdü.`, x + 20, yy, { px: 17, renk: R.muted, en: w - 40 }); yy += 42; }
  if (K.tam.length) { yaz(c, "Tam yaptığın konular", x + 20, yy + 4, { px: 23, kalin: true }); font(c, 18); yy += 34;
    const l = bol(c, K.tam.slice(0, 10).map(k => `${k.ad} ${k.soru}/${k.soru}`).join(" · "), w - 40), s = Math.max(1, Math.floor((y + h - 12 - yy) / 26) + 1); l.slice(0, s).forEach((t, i) => yaz(c, i === s - 1 && l.length > s ? t + " …" : t, x + 20, yy + i * 26, { px: 18, renk: R.good })); }
}
function ozetSayfasi(K, no, top) {
  const c = sayfa(); let y = dersTablosu(c, K, kutucuklar(c, K, baslik(c, K)));
  const w = (W - 2 * M - 18) / 2, h = 300;
  gidis(c, K, M, y, w, h);
  if (K.sorular.length) {
    nedenler(c, K, M + w + 18, y, w, h); y += h + 18;
    const kalan = Math.min(540, H - 78 - y); konular(c, K, M, y, w, kalan); haftalik(c, K, M + w + 18, y, w, kalan);
  }
  altlik(c, no, top); return c.canvas;
}
function heryilSayfasi(K, no, top) {
  const c = sayfa(), hy = K.heryil; let y = baslik(c, K);
  kutu(c, M, y, W - 2 * M, 118, { dolgu: R.mavi, cizgi: R.mavi });
  const bw = yaz(c, kazancBasligi(K), M + 24, y + 74, { px: 42, kalin: true, renk: R.accent }), tx = M + 24 + bw + 32;
  font(c, 20, true); bol(c, `Her yıl çıkan ${hy.ilk.length} konuda kaçırdığın soruların yarısını düzeltirsen${K.tamTyt ? "" : " 120 soruluk TYT'de"} yaklaşık +${Math.round(hy.artis) || f1(hy.artis)} net.`, W - M - 24 - tx).slice(0, 2).forEach((t, i, l) => yaz(c, t, tx, y + (l.length > 1 ? 38 : 54) + i * 27, { px: 20, kalin: true }));
  yaz(c, "Bu konular 2018–2026 arasında 9 yılın 9'unda da TYT'de çıktı.", tx, y + 94, { px: 18, renk: R.muted, en: W - M - 24 - tx }); y += 136;
  const h = 58, yuk = 86 + hy.ilk.length * h; kutu(c, M, y, W - 2 * M, yuk); yaz(c, "Önce bunları çalış", M + 20, y + 36, { px: 23, kalin: true });
  let yy = y + 68; const X0 = 578, s = [970, 1062, W - M - 20];
  for (let i = 0; i < 9; i++) yaz(c, "'" + (18 + i), X0 + i * 39, yy, { px: 16, renk: R.muted, hiza: "center" });
  ["Yılda", "Başarın", "Kazancın"].forEach((t, i) => yaz(c, t, s[i], yy, { px: 16, renk: R.muted, hiza: "right" })); hat(c, M + 20, yy + 10, W - M - 20, yy + 10, "#cbd3de"); yy += 34;
  hy.ilk.forEach((k, i) => {
    yaz(c, i + 1, M + 20, yy + 8, { renk: R.muted }); yaz(c, k.ad, M + 54, yy, { kalin: true, en: 420 }); yaz(c, dersAdi(k.ders) + (k.alt ? " · " + k.alt : ""), M + 54, yy + 22, { px: 16, renk: R.muted, en: 430 });
    k.yl.forEach((v, j) => yaz(c, v, X0 + j * 39, yy + 8, { px: 18, hiza: "center" }));
    yaz(c, f1(k.yil), s[0], yy + 8, { hiza: "right" }); yaz(c, "%" + Math.round(k.oran * 100), s[1], yy + 8, { hiza: "right" }); yaz(c, `+${f1(k.kazanc)} net`, s[2], yy + 8, { hiza: "right", kalin: true, renk: R.good });
    yy += h; if (i < hy.ilk.length - 1) hat(c, M + 20, yy - 26, W - M - 20, yy - 26);
  });
  y += yuk + 18;
  const n = Math.ceil(hy.diger.length / 2), yk = 62 + n * 38, w = (W - 2 * M - 70) / 2; kutu(c, M, y, W - 2 * M, yk); yaz(c, "Her yıl çıkan öbür konular", M + 20, y + 36, { px: 23, kalin: true });
  hy.diger.forEach((k, i) => {
    const x = M + 20 + (i % 2) * (w + 30), q = y + 74 + Math.floor(i / 2) * 38;
    yaz(c, k.ad, x, q, { px: 17, kalin: true, en: w - 270 }); yaz(c, `${f1(k.yil)} soru`, x + w - 180, q, { px: 17, renk: R.muted, hiza: "right" });
    yaz(c, heryilDurum(k), x + w, q, { px: 17, renk: !k.olculdu ? R.muted : k.oran >= 0.7 ? R.good : R.mid, hiza: "right", en: 172 }); hat(c, x, q + 12, x + w, q + 12, R.soft);
  });
  y += yk + 32; font(c, 17);
  bol(c, "Yıl sütunları o yıl çıkan soru sayısıdır (ÖSYM çıkmış soruları). Kazanç = yılda gelen soru × kaçırdığın oran ÷ 2; tahmindir, kesin değildir. Başarın bütün deneme, ödev ve çalışma kayıtlarından hesaplanır.", W - 2 * M).forEach((t, i) => yaz(c, t, M, y + i * 25, { px: 17, renk: R.muted }));
  altlik(c, no, top); return c.canvas;
}
// Soru soru: 3 sütun; sütun dolunca öbürüne, sayfa dolunca yeni sayfaya geçer (başlık satırı sütun dibinde yalnız kalmaz)
function soruYerlesimi(K) {
  const SAT = 32, BAS = 44, UST = 216, ALT = H - 80, sayfalar = [[]]; let s = 0, y = UST;
  const yer = h => { if (y + h > ALT) { y = UST; if (++s > 2) { s = 0; sayfalar.push([]); } } };
  for (const g of K.sorular) {
    yer(BAS + 2 * SAT); sayfalar[sayfalar.length - 1].push({ s, y, g }); y += BAS;
    for (const q of g.l) { yer(SAT); sayfalar[sayfalar.length - 1].push({ s, y, q }); y += SAT; }
    y += 10;
  }
  return sayfalar;
}
function soruSayfasi(K, l, no, top) {
  const c = sayfa(); baslik(c, K); yaz(c, "Soru soru", M, 192, { px: 23, kalin: true }); yaz(c, "No, konu, senin cevabın, doğru cevap. Kırmızı yanlış, sarı boş.", W - M, 192, { px: 17, renk: R.muted, hiza: "right" });
  const w = (W - 2 * M - 40) / 3;
  for (const { s, y, g, q } of l) {
    const x = M + s * (w + 20);
    if (g) { kutu(c, x, y + 4, w, 32, { dolgu: R.ink, cizgi: null, r: 6 }); yaz(c, `${g.ad} · ${f2(g.net)} net`, x + 12, y + 27, { px: 18, kalin: true, renk: "#fff", en: w - 24 }); continue; }
    if (q.r !== "d") { c.fillStyle = q.r === "y" ? R.yan : R.bos; c.fillRect(x, y, w, 31); }
    yaz(c, q.no, x + 28, y + 22, { px: 16, renk: R.muted, hiza: "right" }); yaz(c, q.konu, x + 38, y + 22, { px: 16, en: w - 142 });
    yaz(c, q.v || "–", x + w - 82, y + 22, { px: 17, hiza: "center" }); yaz(c, q.ans, x + w - 50, y + 22, { px: 17, kalin: true, hiza: "center" });
    yaz(c, q.r === "d" ? "✓" : q.r === "y" ? "✗" : "○", x + w - 18, y + 22, { px: 17, hiza: "center", renk: q.r === "d" ? R.good : q.r === "y" ? R.bad : R.mid });
    hat(c, x, y + 31.5, x + w, y + 31.5, R.soft, 1);
  }
  altlik(c, no, top); return c.canvas;
}
// Bir öğrencinin karnesi, sayfa sayfa
export function* karneSayfalari(K) {
  const soru = K.sorular.length ? soruYerlesimi(K) : [], top = 1 + (K.heryil ? 1 : 0) + soru.length; let no = 1;
  yield ozetSayfasi(K, no++, top);
  if (K.heryil) yield heryilSayfasi(K, no++, top);
  for (const l of soru) yield soruSayfasi(K, l, no++, top);
}

// Sınıfın başarı listesi. L: basariListesi() · bilgi: {ad, tarih, soru, girmeyen: [ad]}. Ders çoksa sayfa yatay.
export function* basariSayfalari(L, bilgi) {
  const yatay = L.dersler.length > 5, G = yatay ? H : W, Y = yatay ? W : H, SAT = 36, l = L.satir, n = L.dersler.length;
  const sagda = [G - M - 14, G - M - 104, G - M - 156, G - M - 208, G - M - 292], dersEn = Math.min(120, (sagda[4] - 90 - (M + 330)) / Math.max(1, n)), ds = i => sagda[4] - 96 - (n - 1 - i) * dersEn;
  const adEn = ds(0) - dersEn - (M + 56), ilkUst = 300, sig = Math.floor((Y - 90 - ilkUst) / SAT), parca = [];
  for (let i = 0; i < l.length; i += sig) parca.push(l.slice(i, i + sig));
  if (parca[parca.length - 1].length > sig - 3) parca.push([]); // ortalama ve girmeyenler için yer
  for (let p = 0; p < parca.length; p++) {
    const c = sayfa(G, Y);
    yaz(c, "Sınıfın başarı listesi", M, 92, { px: 36, kalin: true }); yaz(c, `${bilgi.ad} · ${karneBaslikAlti(bilgi)}`, M, 126, { px: 20, renk: R.muted, en: G - 2 * M });
    hat(c, M, 146, G - M, 146, R.ink, 3);
    yaz(c, `${l.length} öğrenci girdi · ortalama ${f2(L.ort.net)} net · en yüksek ${f2(l[0].net)}${l.some(r => r.fark != null) ? " · fark: geçen denemeye göre" : ""}`, M, 186, { px: 21, kalin: true });
    let y = 250; const th = (t, x, en) => yaz(c, t, x, y, { px: 17, renk: R.muted, hiza: "right", en });
    yaz(c, "Sıra", M, y, { px: 17, renk: R.muted }); yaz(c, "Öğrenci", M + 56, y, { px: 17, renk: R.muted });
    L.dersler.forEach((d, i) => th(d, ds(i), dersEn - 4)); ["Fark", "B", "Y", "D", "Net"].forEach((t, i) => th(t, sagda[i], 110));
    hat(c, M, y + 14, G - M, y + 14, "#cbd3de", 2); y += SAT + 4;
    for (const r of parca[p]) {
      if (r.sira <= 3) { c.fillStyle = R.mavi; c.fillRect(M, y - 25, G - 2 * M, SAT - 1); }
      yaz(c, r.sira + ".", M + 8, y, { kalin: r.sira <= 3, renk: r.sira <= 3 ? R.accent : R.muted }); let px = 20; for (font(c, px, true); px > 15 && c.measureText(r.o.ad).width > adEn; font(c, --px, true)); yaz(c, r.o.ad, M + 56, y, { px, kalin: true, en: adEn });
      L.dersler.forEach((d, i) => yaz(c, r.ders[d] ? f2(r.ders[d].net) : "–", ds(i), y, { hiza: "right" }));
      const [t, renk] = farkYazi(r.fark); yaz(c, t, sagda[0], y, { hiza: "right", renk, px: 18 }); [r.b, r.y, r.d].forEach((v, i) => yaz(c, v ?? "–", sagda[i + 1], y, { hiza: "right" }));
      yaz(c, f2(r.net), sagda[4], y, { px: 21, kalin: true, hiza: "right" }); y += SAT; hat(c, M, y - 25, G - M, y - 25);
    }
    if (p === parca.length - 1) {
      c.fillStyle = R.soft; c.fillRect(M, y - 24, G - 2 * M, SAT - 1); yaz(c, "Ortalama", M + 56, y, { px: 20, kalin: true });
      L.dersler.forEach((d, i) => yaz(c, f2(L.ort.ders[d]), ds(i), y, { hiza: "right", kalin: true })); [L.ort.b, L.ort.y, L.ort.d].forEach((v, i) => yaz(c, v == null ? "–" : f1(v), sagda[i + 1], y, { hiza: "right", px: 17 })); yaz(c, f2(L.ort.net), sagda[4], y, { px: 21, kalin: true, hiza: "right" });
      if (bilgi.girmeyen && bilgi.girmeyen.length) { font(c, 18); bol(c, `Sonucu olmayan ${bilgi.girmeyen.length} öğrenci: ${bilgi.girmeyen.join(", ")}`, G - 2 * M).slice(0, 2).forEach((t, i) => yaz(c, t, M, y + 46 + i * 26, { px: 18, renk: R.muted })); }
    }
    altlik(c, p + 1, parca.length, G, Y); yield c.canvas;
  }
}

// Sayfaları sırayla PDF'e ekler → Blob. Her sayfa çizilince bırakılır; ekran donmasın diye araya nefes girer.
export async function akitPdf(sayfalar) {
  await jspdfYukle();
  try { await Promise.all([document.fonts.load(`400 20px Inter`), document.fonts.load(`600 20px Inter`)]); } catch { /* yazı tipi yoksa Arial */ }
  let pdf = null;
  for (const p of sayfalar) {
    const yatay = p.width > p.height, yon = yatay ? "landscape" : "portrait";
    if (!pdf) pdf = new window.jspdf.jsPDF({ unit: "mm", format: "a4", orientation: yon }); else pdf.addPage("a4", yon);
    pdf.addImage(p.toDataURL("image/jpeg", 0.88), "JPEG", 0, 0, yatay ? 297 : 210, yatay ? 210 : 297, undefined, "FAST");
    p.width = p.height = 0; await new Promise(r => setTimeout(r, 0));
  }
  return pdf.output("blob");
}
export const dosyaAdi = (...l) => l.map(t => String(t || "").toLocaleLowerCase("tr-TR").replace(/[^a-z0-9çğıöşü]+/gi, "-").replace(/^-|-$/g, "")).filter(Boolean).join("-") + ".pdf";
