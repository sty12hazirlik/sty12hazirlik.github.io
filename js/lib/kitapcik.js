// Kitapçık: soru görsellerini A4 sayfalara (iki sütun) dizer, sonda cevap/kaynak sayfası; PDF yapar.
// Sayfalar canvas'a çizildiği için Türkçe karakterler PDF'te sorunsuz çıkar.
// jsPDF 2.5.1 index.html'de cdnjs'den yüklenir (window.jspdf).

const W = 1240, H = 1754, M = 70, GAP = 40, CW = (W - 2 * M - GAP) / 2;
const kisalt = (t, n) => t.length > n ? t.slice(0, n - 1) + "…" : t;

// crossOrigin: başka sunucudaki resim tuvale çizilince PDF (toDataURL) bozulmasın. İzin vermeyen sunucunun
// resmi yüklenmez (null), yerine "görsel yok" yazılır.
function resimYukle(src) {
  return new Promise(res => {
    if (!src) return res(null);
    const im = new Image(); if (!/^(data|blob):/.test(src)) im.crossOrigin = "anonymous";
    im.onload = () => res(im); im.onerror = () => res(null); im.src = src;
  });
}

// Soru bankası sorusu (sayfa resmi + yüzde kutu, lib/soruGorsel.js) → kırpılmış tuval; olmazsa null
const _sayfaResmi = new Map();
export async function soruResmi(s) {
  if (!s || !s.sayfa_url) return null;
  if (!_sayfaResmi.has(s.sayfa_url)) _sayfaResmi.set(s.sayfa_url, resimYukle(s.sayfa_url));
  const im = await _sayfaResmi.get(s.sayfa_url);
  if (!im) return null;
  const k = s.kutu || {}, nw = im.naturalWidth, nh = im.naturalHeight;
  const sx = (Number(k.sol) || 0) / 100 * nw, sy = (Number(k.ust) || 0) / 100 * nh;
  const sw = (Number(k.gen) || 100) / 100 * nw, sh = (Number(k.yuk) || 100) / 100 * nh;
  if (sw < 2 || sh < 2) return null;
  const c = document.createElement("canvas"); c.width = Math.round(sw); c.height = Math.round(sh);
  const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(im, sx, sy, sw, sh, 0, 0, c.width, c.height);
  return c;
}

// sorular: [{gorsel (url|null) ya da resim (tuval), ust: "Matematik · Bölünebilme", yedek: "görsel yoksa yazılacak metin",
//   cevapSatiri: "...", bolum: "Paragraf" (değişince sütunda bölüm başlığı)}]
// secenek: {baslik, sagUst, cevapBasligi, cevapSayfasi (false: öğrenciye dağıtılacak kitapçık, cevap yok),
//   yalnizCevap (true: soru sayfası yok, yalnız cevap listesi — hoca için cevap anahtarı)}
export async function sayfalariCiz(sorular, { baslik, sagUst = "", cevapBasligi = "Kaynaklar ve cevaplar", cevapSayfasi = true, yalnizCevap = false }) {
  const sayfalar = [];
  let ctx, col, y;
  const yeniSayfa = () => {
    const p = document.createElement("canvas"); p.width = W; p.height = H; ctx = p.getContext("2d");
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#12355b"; ctx.fillRect(0, 0, W, 110);
    ctx.fillStyle = "#fff"; ctx.font = "600 34px Inter, Arial, sans-serif"; ctx.textBaseline = "middle";
    ctx.fillText(kisalt("STY 12 Hazırlık · " + baslik, 48), M, 55);
    ctx.font = "26px Inter, Arial, sans-serif"; ctx.textAlign = "right"; ctx.fillText(sagUst, W - M, 55);
    ctx.textAlign = "left"; ctx.textBaseline = "top"; col = 0; y = 140; sayfalar.push(p);
  };
  yeniSayfa();
  const resimler = yalnizCevap ? [] : await Promise.all(sorular.map(s => s.resim ? Promise.resolve(s.resim) : resimYukle(s.gorsel)));
  // Uzun soru (paragraf) kesilmez: sütun boyunu aşarsa küçültülür
  const EN_UZUN = H - 80 - 140 - 90;
  let bolum = null;
  if (!yalnizCevap) sorular.forEach((s, i) => {
    const im = resimler[i], sc = im ? Math.min(CW / im.width, EN_UZUN / im.height) : 1, ih = im ? im.height * sc : 80;
    const yeniBolum = s.bolum && s.bolum !== bolum, bb = yeniBolum ? 50 : 0, gerek = bb + 44 + ih + 40;
    if (y + gerek > H - 80) { if (col === 0) { col = 1; y = 140; } else yeniSayfa(); }
    const cx = M + col * (CW + GAP);
    if (yeniBolum) {
      bolum = s.bolum;
      ctx.fillStyle = "#12355b"; ctx.fillRect(cx, y + 34, CW, 3);
      ctx.font = "600 26px Inter, Arial, sans-serif"; ctx.fillText(kisalt(bolum, 40), cx, y); y += bb;
    }
    ctx.fillStyle = "#12355b"; ctx.font = "600 24px Inter, Arial, sans-serif"; ctx.fillText("Soru " + (i + 1), cx, y);
    ctx.fillStyle = "#666"; ctx.font = "19px Inter, Arial, sans-serif"; ctx.fillText(kisalt(s.ust || "", 46), cx + 110, y + 3); y += 40;
    if (im) { const w = im.width * sc; ctx.drawImage(im, cx, y, w, ih); ctx.strokeStyle = "#ddd"; ctx.lineWidth = 2; ctx.strokeRect(cx, y, w, ih); y += ih; }
    else { ctx.fillStyle = "#333"; ctx.font = "22px Inter, Arial, sans-serif"; ctx.fillText(kisalt(s.yedek || "(görsel yok)", 44), cx, y + 20); y += 80; }
    y += 40;
  });
  if (!cevapSayfasi) {
    sayfalar.forEach((p, i) => { const c = p.getContext("2d"); c.fillStyle = "#888"; c.font = "20px Inter, Arial, sans-serif"; c.textAlign = "center"; c.textBaseline = "alphabetic"; c.fillText((i + 1) + " / " + sayfalar.length, W / 2, H - 50); });
    return sayfalar;
  }
  // Cevap / kaynak sayfası
  if (!yalnizCevap) yeniSayfa();
  ctx.fillStyle = "#12355b"; ctx.font = "600 30px Inter, Arial, sans-serif"; ctx.fillText(cevapBasligi, M, 150);
  y = 210; ctx.font = "22px Inter, Arial, sans-serif"; ctx.fillStyle = "#222";
  sorular.forEach((s, i) => {
    if (y > H - 80) { yeniSayfa(); y = 160; ctx.font = "22px Inter, Arial, sans-serif"; ctx.fillStyle = "#222"; }
    ctx.fillText(kisalt((i + 1) + ". " + (s.cevapSatiri || ""), 95), M, y); y += 36;
  });
  sayfalar.forEach((p, i) => { const c = p.getContext("2d"); c.fillStyle = "#888"; c.font = "20px Inter, Arial, sans-serif"; c.textAlign = "center"; c.textBaseline = "alphabetic"; c.fillText((i + 1) + " / " + sayfalar.length, W / 2, H - 50); });
  return sayfalar;
}

export function onizlemeler(sayfalar, genislik = 420) {
  return sayfalar.map(p => { const c = document.createElement("canvas"); c.width = genislik; c.height = Math.round(genislik * H / W); c.getContext("2d").drawImage(p, 0, 0, c.width, c.height); return c.toDataURL("image/jpeg", 0.8); });
}

// jsPDF (~360 KB) yalnız PDF gerekince iner (eskiden her açılışta index.html'den iniyordu).
// Hoca uygulaması açıldıktan birkaç saniye sonra arka planda, öğrenci "Kitapçık" sayfasını açınca önceden yüklenir:
// paylaş menüsü dokunuştan hemen sonra açılmalı, beklerken izin düşmesin. sw.js CDN dosyasını telefonda saklar.
const JSPDF_URL = "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js";
let _jspdf = null;
export function jspdfYukle() {
  if (window.jspdf && window.jspdf.jsPDF) return Promise.resolve(window.jspdf);
  return _jspdf || (_jspdf = new Promise((tamam, hata) => {
    const s = document.createElement("script");
    s.src = JSPDF_URL; s.async = true;
    s.onload = () => window.jspdf ? tamam(window.jspdf) : hata(new Error("PDF aracı yüklenemedi."));
    s.onerror = () => { _jspdf = null; s.remove(); hata(new Error("PDF aracı yüklenemedi. İnternet bağlantısını kontrol edin.")); };
    document.head.appendChild(s);
  }));
}
if (typeof window !== "undefined") window.jspdfYukle = jspdfYukle; // lib/omr.js formPdf de kullanır

export async function pdfYap(sayfalar) {
  await jspdfYukle();
  const pdf = new window.jspdf.jsPDF({ unit: "mm", format: "a4" });
  // 300 dpi sayfalar yüksek kaliteli JPEG; eski 150 dpi sayfalar aynı
  const q = sayfalar.some(p => p.width > 2000) ? 0.9 : 0.85;
  sayfalar.forEach((p, i) => { if (i) pdf.addPage(); pdf.addImage(p.toDataURL("image/jpeg", q), "JPEG", 0, 0, 210, 297, undefined, "FAST"); });
  return pdf.output("blob");
}

// Dosyayı indirir (telefonda paylaş menüsü varsa onu dener)
export async function indir(blob, dosyaAdi) {
  blob = await blob; // pdfYap / formPdf Promise döndürür
  try {
    const f = new File([blob], dosyaAdi, { type: blob.type });
    if (navigator.canShare && navigator.canShare({ files: [f] }) && /Android|iPhone|iPad/i.test(navigator.userAgent)) { await navigator.share({ files: [f], title: dosyaAdi }); return; }
  } catch (e) { if (e && e.name === "AbortError") return; }
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = dosyaAdi;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

// ======================================================================
// Deneme kitapçığı (TYT düzeni) — 300 dpi
// Kapak (aday bilgileri, test tablosu, açıklamalar), her test yeni sayfada başlar, test başında kutulu
// başlık ve açıklama, iki sütun arasında çizgi, numara her testte 1'den başlar (yeni düzen), altta sayfa
// numarası ve "Diğer sayfaya geçiniz." / "TEST BİTTİ." Cevap anahtarı ayrı PDF, test test tablo.
// ======================================================================
const OLCEK = 2;                       // 1240×1754 çizim birimi → 2480×3508 piksel (300 dpi)
const SERIF = '"Times New Roman", "Noto Serif", "Liberation Serif", Georgia, serif';
const SANS = 'Arial, "Helvetica Neue", "Segoe UI", sans-serif';
const KM = 64, KORTA = W / 2, KCW = (W - 2 * KM - 50) / 2; // kenar, orta çizgi, sütun genişliği
const NUMARA = 44;                     // soru numarası sütunu
const SAYISAL = new Set(["mat", "geo", "fiz", "kim", "bio"]);
const MUSVEDDE = 180;                  // sayısal sorunun altında en az ≈ 3 cm müsvedde

// Ödevin sorularını testlere ayırır. Yeni düzende (plan.bolumler[].test) art arda aynı testteki dersler bir
// test olur ve numara her testte 1'den başlar; eski düzende (KTS) her bölüm ayrı başlık, numara sürekli.
// → [{ad, ids, parcalar: [{ad, ids}], ilkNo}]
export function testGruplari(o, yedekAd = "Sorular") {
  const tum = (o && o.soru_idler) || [], var_ = new Set(tum);
  const pb = o && o.plan && Array.isArray(o.plan.bolumler) ? o.plan.bolumler : [];
  const yeni = pb.some(b => b && b.test);
  const gr = [], kullan = new Set();
  let son = null, sayac = 0, i = 0;
  for (const b of pb) {
    const adet = Math.max(0, Number(b.adet) || 0);
    const ids = (Array.isArray(b.soru_idler) && b.soru_idler.length ? b.soru_idler : tum.slice(i, i + adet)).filter(id => var_.has(id) && !kullan.has(id));
    i += adet || ids.length;
    if (!ids.length) continue;
    ids.forEach(id => kullan.add(id));
    const ad = yeni ? (b.test || b.ad || "Test") : (b.ad || `Bölüm ${gr.length + 1}`);
    if (!(yeni && son && son.ad === ad)) { son = { ad, ids: [], parcalar: [], ilkNo: yeni ? 1 : sayac + 1 }; gr.push(son); }
    son.ids.push(...ids); son.parcalar.push({ ad: b.ad || "", ids }); sayac += ids.length;
  }
  const kalan = tum.filter(id => !kullan.has(id));
  if (kalan.length) gr.push({ ad: gr.length ? "Diğer sorular" : yedekAd, ids: kalan, parcalar: [{ ad: "", ids: kalan }], ilkNo: yeni ? 1 : sayac + 1 });
  return gr;
}

const buyuk = t => String(t || "").toLocaleUpperCase("tr-TR");

// Kaynak kitaptan kırpılan resmin solundaki kitabın kendi soru numarasını (ve dikey süs çizgisini) atar;
// kitapçıkta yalnız bizim numaramız kalsın. Soldan sağa sütun sütun bakılır: yalnız üst bantta koyu olan
// sütunlar numara, boyunca koyu ince sütunlar çizgi sayılır; içeriğin başladığı sütundan önce beyaz boşluk
// varsa ve numara bulunduysa oradan kesilir. Emin olunmazsa resim olduğu gibi kalır.
export function numarayiAt(im) {
  try {
    const w = im.width, h = im.height;
    if (!w || !h || w < 120) return im;
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    const g = c.getContext("2d"); g.drawImage(im, 0, 0);
    const v = g.getImageData(0, 0, Math.min(w, Math.ceil(w * 0.22)), h).data, vw = Math.min(w, Math.ceil(w * 0.22));
    const bant = Math.min(h, Math.max(h * 0.2, w * 0.07));
    let numara = false, cizgi = 0, beyaz = 0, kes = -1;
    for (let x = 0; x < vw; x++) {
      let ust = 0, alt = 0;
      for (let y = 0; y < h; y++) {
        const i = (y * vw + x) * 4, l = 0.3 * v[i] + 0.59 * v[i + 1] + 0.11 * v[i + 2];
        if (l < 150) { if (y < bant) ust++; else alt++; }
      }
      const koyu = ust + alt;
      if (!koyu) { beyaz++; continue; }
      if (koyu > h * 0.6) { cizgi++; beyaz = 0; continue; }          // dikey süs çizgisi
      if (!alt || alt < h * 0.004) { numara = true; beyaz = 0; continue; } // yalnız üst bantta: numara
      // İçerik başladı
      if (numara && beyaz >= Math.max(3, w * 0.008)) kes = x - Math.floor(beyaz / 2);
      break;
    }
    if (kes <= 0) return im;
    const k = document.createElement("canvas"); k.width = w - kes; k.height = h;
    const kg = k.getContext("2d"); kg.fillStyle = "#fff"; kg.fillRect(0, 0, k.width, h); kg.drawImage(c, kes, 0, w - kes, h, 0, 0, w - kes, h);
    return k;
  } catch { return im; }
}
const testBasligi = ad => { const b = buyuk(ad); return /TEST(İ)?$/.test(b) ? b : b + " TESTİ"; };
// "TÜRKÇE TESTİ" → "Türkçe Testi" (açıklama cümlesinde)
const baslikHarf = t => String(t).toLocaleLowerCase("tr-TR").replace(/(^|[\s(–-])(\p{L})/gu, (m, a, h) => a + h.toLocaleUpperCase("tr-TR"));

function tuvalAc(sayfalar) {
  const p = document.createElement("canvas"); p.width = W * OLCEK; p.height = H * OLCEK;
  const c = p.getContext("2d"); c.scale(OLCEK, OLCEK);
  c.fillStyle = "#fff"; c.fillRect(0, 0, W, H); c.fillStyle = "#000"; c.strokeStyle = "#000";
  c.imageSmoothingEnabled = true; c.imageSmoothingQuality = "high";
  c.textBaseline = "alphabetic"; c.textAlign = "left";
  sayfalar.push(p); return c;
}
const cizgi = (c, x1, y1, x2, y2, k = 1.5) => { c.lineWidth = k; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); };
const yaziSigdir = (c, t, en) => { let s = String(t); while (s.length > 3 && c.measureText(s).width > en) s = s.slice(0, -2); return s === String(t) ? s : s + "…"; };
// Satırlara böl (açıklamalar)
function satirla(c, t, en) {
  const k = String(t).split(/\s+/), l = []; let s = "";
  for (const w of k) { const d = s ? s + " " + w : w; if (c.measureText(d).width > en && s) { l.push(s); s = w; } else s = d; }
  if (s) l.push(s); return l;
}

// Sayfa üstü: solda kurum, sağda kitapçık türü; ortada test adı; çift çizgi
function ustBilgi(c, { kurum, baslik, test }) {
  c.font = `bold 19px ${SANS}`; c.textAlign = "left"; c.fillText(buyuk(kurum), KM, 52);
  c.textAlign = "right"; c.font = `19px ${SANS}`; c.fillText(yaziSigdir(c, baslik, 420), W - KM - 70, 52);
  c.strokeRect(W - KM - 52, 26, 52, 36); c.font = `bold 24px ${SANS}`; c.textAlign = "center"; c.fillText("A", W - KM - 26, 53);
  if (test) { c.font = `bold 26px ${SERIF}`; c.fillText(yaziSigdir(c, testBasligi(test), W - 2 * KM - 40), W / 2, 98); }
  cizgi(c, KM, 112, W - KM, 112, 2.5); cizgi(c, KM, 118, W - KM, 118, 1);
}
function altBilgi(c, no, metin, bitti) {
  cizgi(c, KM, H - 92, W - KM, H - 92, 1);
  c.textAlign = "center"; c.font = `bold 22px ${SERIF}`;
  c.strokeRect(W / 2 - 30, H - 78, 60, 38); c.fillText(String(no), W / 2, H - 51);
  c.font = bitti ? `bold 20px ${SANS}` : `italic 21px ${SERIF}`; c.textAlign = "right";
  c.fillText(metin, W - KM, H - 51);
}

// Kapak
function kapakCiz(c, { kurum, baslik, alt, sure, testler, isaretYeri }) {
  const N = testler.reduce((a, t) => a + t.sorular.length, 0);
  c.lineWidth = 3; c.strokeRect(KM - 10, KM - 10, W - 2 * KM + 20, H - 2 * KM + 20);
  c.lineWidth = 1; c.strokeRect(KM - 2, KM - 2, W - 2 * KM + 4, H - 2 * KM + 4);
  c.textAlign = "center"; c.font = `bold 30px ${SANS}`; c.fillText(buyuk(kurum), W / 2, 150);
  c.font = `bold 52px ${SERIF}`;
  const bl = satirla(c, buyuk(baslik), W - 2 * KM - 80); bl.slice(0, 2).forEach((s, i) => c.fillText(s, W / 2, 245 + i * 62));
  let y = 245 + Math.min(2, bl.length) * 62 + 6;
  if (alt) { c.font = `26px ${SERIF}`; c.fillText(alt, W / 2, y); y += 40; }
  cizgi(c, W / 2 - 220, y, W / 2 + 220, y, 2); y += 40;
  // Kitapçık türü
  c.lineWidth = 3; c.strokeRect(W - KM - 170, 110, 120, 120); c.font = `bold 84px ${SANS}`; c.fillText("A", W - KM - 110, 202);
  c.font = `bold 15px ${SANS}`; c.fillText("KİTAPÇIK TÜRÜ", W - KM - 110, 252);
  // Aday bilgileri
  const bx = KM + 40, bw = W - 2 * KM - 80;
  c.lineWidth = 2; c.strokeRect(bx, y, bw, 190);
  c.textAlign = "left"; c.font = `bold 22px ${SANS}`; c.fillText("ADAYIN", bx + 20, y + 38);
  c.font = `22px ${SANS}`;
  [["Adı Soyadı", 84], ["Numarası", 130], ["Sınıfı / Şubesi", 176]].forEach(([e, dy]) => {
    c.fillText(e + " :", bx + 20, y + dy); c.setLineDash([3, 5]); cizgi(c, bx + 210, y + dy + 4, bx + bw - 260, y + dy + 4, 1.2); c.setLineDash([]);
  });
  c.fillText("İmza :", bx + bw - 230, y + 84); c.strokeRect(bx + bw - 230, y + 100, 200, 76);
  y += 240;
  // Test tablosu
  const tx = KM + 160, tw = W - 2 * KM - 320, sat = 46;
  c.font = `bold 22px ${SANS}`; c.fillStyle = "#e6e6e6"; c.fillRect(tx, y, tw, sat); c.fillStyle = "#000";
  c.lineWidth = 1.5; c.strokeRect(tx, y, tw, sat * (testler.length + 2));
  c.fillText("TESTLER", tx + 20, y + 31); c.textAlign = "right"; c.fillText("SORU SAYISI", tx + tw - 20, y + 31);
  testler.forEach((t, i) => {
    const yy = y + sat * (i + 1); cizgi(c, tx, yy, tx + tw, yy, 1);
    c.textAlign = "left"; c.font = `22px ${SERIF}`; c.fillText(yaziSigdir(c, `${i + 1}. ${testBasligi(t.ad)}`, tw - 200), tx + 20, yy + 31);
    c.textAlign = "right"; c.fillText(String(t.sorular.length), tx + tw - 20, yy + 31);
  });
  const ty = y + sat * (testler.length + 1); cizgi(c, tx, ty, tx + tw, ty, 2);
  c.font = `bold 22px ${SANS}`; c.textAlign = "left"; c.fillText("TOPLAM", tx + 20, ty + 31); c.textAlign = "right"; c.fillText(String(N), tx + tw - 20, ty + 31);
  y = ty + sat + 40;
  if (sure) { c.textAlign = "center"; c.font = `bold 26px ${SERIF}`; c.fillText(`Sınav süresi: ${sure} dakikadır.`, W / 2, y); y += 50; }
  // Açıklamalar
  c.textAlign = "left"; c.font = `bold 24px ${SANS}`; c.fillText("AÇIKLAMALAR", bx, y); y += 14; cizgi(c, bx, y, bx + 200, y, 2); y += 36;
  const ac = [
    `Bu kitapçıkta ${testler.length > 1 ? `${testler.length} test ve ` : ""}toplam ${N} soru vardır. Testler ve soru sayıları yukarıdaki tabloda yazılıdır.`,
    `Cevaplarınızı ${isaretYeri}, kitapçıktaki test ve soru numarasıyla işaretleyiniz.`,
    "Her sorunun yalnız bir doğru cevabı vardır. Birden fazla şık işaretlenen soru yanlış sayılır.",
    "Dört yanlış cevap bir doğru cevabı götürür; boş bırakılan soru puanı etkilemez.",
    "Kitapçıktaki boş yerleri müsvedde için kullanabilirsiniz.",
    "Süre bitince kalemlerinizi bırakınız; kitapçığı ve cevap kâğıdını görevliye teslim ediniz.",
  ];
  c.font = `22px ${SERIF}`;
  ac.forEach((t, i) => { satirla(c, t, bw - 50).forEach((s, j) => { if (!j) c.fillText(`${i + 1}.`, bx, y); c.fillText(s, bx + 36, y); y += 32; }); y += 6; });
  // Alt uyarı
  c.lineWidth = 2.5; c.strokeRect(bx, H - KM - 110, bw, 70);
  c.textAlign = "center"; c.font = `bold 26px ${SANS}`; c.fillText("SINAV BAŞLAMADAN BU KİTAPÇIĞI AÇMAYINIZ.", W / 2, H - KM - 64);
}

// testler: [{ad, sorular: [{no, resim (tuval/resim) | gorsel (url), yedek, parca}]}]
// secenek: {baslik, kurum, alt, sure, isaretYeri, kapak}
export async function kitapcikCiz(testler, { baslik, kurum = "STY 12 Hazırlık", alt = "", sure = null, isaretYeri = "cevap kâğıdına", kapak = true } = {}) {
  const sayfalar = [];
  testler = testler.filter(t => t.sorular.length);
  if (kapak) kapakCiz(tuvalAc(sayfalar), { kurum, baslik, alt, sure, testler, isaretYeri });
  const ilkIc = sayfalar.length;
  const resimler = await Promise.all(testler.map(t => Promise.all(t.sorular.map(async s => { const im = s.resim || await resimYukle(s.gorsel); return im ? numarayiAt(im) : null; }))));
  const ALT = H - 112, IW = KCW - NUMARA; // içerik alt sınırı, resim genişliği
  const sonlar = []; // [{sayfa, test, bitti}]
  testler.forEach((t, ti) => {
    let c = tuvalAc(sayfalar), col = 0, y0, y, parca = null;
    ustBilgi(c, { kurum, baslik, test: "" });
    // Test başı kutusu
    c.lineWidth = 2; c.strokeRect(KM, 136, W - 2 * KM, 118);
    c.textAlign = "center"; c.font = `bold 30px ${SERIF}`; c.fillText(yaziSigdir(c, testBasligi(t.ad), W - 2 * KM - 40), W / 2, 176);
    c.font = `21px ${SERIF}`;
    c.fillText(`1. Bu testte ${t.sorular.length} soru vardır.`, W / 2, 210);
    c.fillText(`2. Cevaplarınızı, cevap kâğıdının ${baslikHarf(testBasligi(t.ad))} için ayrılan kısmına işaretleyiniz.`, W / 2, 240);
    y0 = 284; y = y0;
    const sutunCizgisi = (cc, ust) => cizgi(cc, KORTA, ust - 10, KORTA, ALT, 1);
    sutunCizgisi(c, y0);
    const sayfaKapa = bitti => sonlar.push({ c, bitti });
    // 1) Yerleşim: sorular sütunlara en küçük aralıkla dizilir. Sayısal sorunun altında müsvedde boşluğu
    // (TYT kitapçığı gibi) en az MUSVEDDE kadar kalır; sözel soruda kısa aralık.
    const sutunlar = []; // [{c, col, y0, ogeler: [{s, im, sc, ih, ph, bosluk}]}]
    let sut = { c, col: 0, y0, ogeler: [] }; sutunlar.push(sut);
    t.sorular.forEach((s, si) => {
      const im = resimler[ti][si];
      const enUzun = ALT - 150 - 30;
      const sc = im ? Math.min(IW / im.width, enUzun / im.height, 1.6) : 1;
      const ih = im ? im.height * sc : 70;
      const yeniParca = s.parca && s.parca !== parca && t.sorular.some(x => x.parca && x.parca !== s.parca);
      const ph = yeniParca ? 46 : 0;
      const bosluk = SAYISAL.has(s.ders) ? MUSVEDDE : 34;
      if (sut.ogeler.length && y + ph + ih > ALT) {
        if (col === 0) { col = 1; y = y0; }
        else { sayfaKapa(false); c = tuvalAc(sayfalar); ustBilgi(c, { kurum, baslik, test: t.ad }); y0 = 150; y = y0; col = 0; sutunCizgisi(c, y0); }
        sut = { c, col, y0, ogeler: [] }; sutunlar.push(sut);
      }
      if (yeniParca) parca = s.parca;
      sut.ogeler.push({ s, im, sc, ih, ph, parca: yeniParca ? parca : null, bosluk });
      y += ph + ih + bosluk;
    });
    // 2) Çizim: sütundaki artan yer soruların altına eşit dağıtılır (sorular sütuna yayılır)
    for (const k of sutunlar) {
      const icerik = k.ogeler.reduce((a, o) => a + o.ph + o.ih, 0);
      const enAz = k.ogeler.reduce((a, o, i) => a + (i < k.ogeler.length - 1 ? o.bosluk : 0), 0);
      const artan = Math.max(0, ALT - k.y0 - icerik - enAz);
      const ek = k.ogeler.length ? Math.min(artan / k.ogeler.length, 420) : 0;
      const cx = KM + k.col * (KCW + 50);
      let yy = k.y0;
      for (const o of k.ogeler) {
        const cc = k.c;
        if (o.parca) {
          cc.fillStyle = "#ececec"; cc.fillRect(cx, yy, KCW, 34); cc.fillStyle = "#000";
          cc.textAlign = "left"; cc.font = `bold 20px ${SANS}`; cc.fillText(yaziSigdir(cc, buyuk(o.parca), KCW - 20), cx + 10, yy + 24); yy += o.ph;
        }
        cc.textAlign = "left"; cc.font = `bold 25px ${SERIF}`; cc.fillText(`${o.s.no}.`, cx, yy + 24);
        if (o.im) cc.drawImage(o.im, cx + NUMARA, yy, o.im.width * o.sc, o.ih);
        else { cc.font = `italic 21px ${SERIF}`; cc.fillText(yaziSigdir(cc, o.s.yedek || "(soru görseli alınamadı)", IW), cx + NUMARA, yy + 24); }
        yy += o.ih + o.bosluk + ek;
      }
    }
    sayfaKapa(true);
    void ti;
  });
  // Alt bilgiler (sayfa numarası kapaktan sonra 1'den)
  sonlar.forEach(({ c, bitti }, i) => altBilgi(c, i + 1, bitti ? "TEST BİTTİ. Cevaplarınızı kontrol ediniz." : "Diğer sayfaya geçiniz.", bitti));
  void ilkIc;
  return sayfalar;
}

// Cevap anahtarı (hoca): testler: [{ad, satirlar: [{no, cevap}]}]
export function cevapAnahtariCiz(testler, { baslik, kurum = "STY 12 Hazırlık" } = {}) {
  const sayfalar = [];
  let c = tuvalAc(sayfalar), y;
  const bas = () => {
    c.textAlign = "left"; c.font = `bold 19px ${SANS}`; c.fillText(buyuk(kurum), KM, 52);
    c.textAlign = "right"; c.font = `19px ${SANS}`; c.fillText(yaziSigdir(c, baslik, 600), W - KM, 52);
    c.textAlign = "center"; c.font = `bold 32px ${SERIF}`; c.fillText("CEVAP ANAHTARI", W / 2, 104);
    cizgi(c, KM, 120, W - KM, 120, 2.5); y = 160;
  };
  bas();
  const SUT = 5, HG = (W - 2 * KM) / SUT, SAT = 40;
  for (const t of testler) {
    const satir = Math.ceil(t.satirlar.length / SUT);
    if (y + 60 + Math.min(satir, 4) * SAT > H - 80) { c = tuvalAc(sayfalar); bas(); }
    c.fillStyle = "#e6e6e6"; c.fillRect(KM, y, W - 2 * KM, 44); c.fillStyle = "#000";
    c.textAlign = "left"; c.font = `bold 23px ${SANS}`; c.fillText(testBasligi(t.ad), KM + 14, y + 30);
    c.textAlign = "right"; c.font = `20px ${SANS}`; c.fillText(`${t.satirlar.length} soru`, W - KM - 14, y + 30);
    y += 56;
    // Sütun sütun yukarıdan aşağı (1–10 ilk sütun …)
    const boy = Math.ceil(t.satirlar.length / SUT);
    for (let r = 0; r < boy; r++) {
      if (y + SAT > H - 80) { c = tuvalAc(sayfalar); bas(); }
      for (let k = 0; k < SUT; k++) {
        const x = t.satirlar[k * boy + r]; if (!x) continue;
        const hx = KM + k * HG;
        c.textAlign = "right"; c.font = `22px ${SERIF}`; c.fillText(`${x.no}.`, hx + 60, y + 28);
        c.textAlign = "left"; c.font = `bold 24px ${SANS}`; c.fillText(x.cevap || "–", hx + 76, y + 28);
      }
      cizgi(c, KM, y + SAT, W - KM, y + SAT, 0.5); y += SAT;
    }
    y += 30;
  }
  sayfalar.forEach((p, i) => { const g = p.getContext("2d"); g.textAlign = "center"; g.font = `18px ${SANS}`; g.fillStyle = "#555"; g.fillText(`${i + 1} / ${sayfalar.length}`, W / 2, H - 46); });
  return sayfalar;
}
