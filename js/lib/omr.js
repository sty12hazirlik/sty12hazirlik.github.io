/**
 * omr.js — STY 12 Hazırlık optik formu: üretim (canvas / PDF) ve telefon fotoğrafından okuma.
 *
 * Dış bağımlılık yok. PDF için window.jspdf (jsPDF 2.5.1, cdnjs) yüklenmiş olmalı.
 *
 * Form koordinatları: A4, 150 dpi → 1240 × 1754 piksel. Okuma tarafı aynı düzeni
 * (formDuzeni) kullanır; bu yüzden formun çizimi ile okunması her zaman uyumludur.
 *
 * Okuma adımları:
 *   1. Görüntü → gri ton (en uzun kenar ≤ 1600 px)
 *   2. Küçük kopyada uyarlamalı eşik + bağlı bileşenler → dolu kare adayları
 *   3. Boyut / şekil / dörtgen uyumuna göre 4 köşe işaretini seç
 *   4. Yön çubuğuna bakarak hangi köşenin sol üst olduğunu bul
 *   5. Homografi ile formu düz bir görüntüye aç (form ölçeğinin 0.6'sı)
 *   6. Yerel aydınlığa göre normalleştir (gölge düzeltme)
 *   7. Daire halkalarıyla küçük kayma düzeltmesi (genel + 5 soruluk grup başına)
 *   8. Her dairenin iç karanlığını ölç, sayfaya göre eşik belirle, şıkkı seç
 */

const GEN = 1240;
const YUK = 1754;
const ISARET_KENAR = 80;
// Saat yönünde: sol üst, sağ üst, sağ alt, sol alt (işaretlerin merkezleri)
const ISARETLER = [[90, 90], [1150, 90], [1150, 1664], [90, 1664]];
// Yalnız sol üst işaretin sağında bulunan dolu çubuk: kâğıdın yönünü belirler.
const YON = { x: 150, y: 75, g: 120, h: 30 };
// Form kodu: 24 veri biti (deneme 16 + öğrenci 8) + 8 bit CRC = 32 kare.
const KOD = { x: 300, y: 205, adim: 24, kenar: 18, bit: 32 };
const HARFLER = 'ABCDE';
const REKT_OLCEK = 0.6;

/* ------------------------------------------------------------------ */
/* Düzen                                                               */
/* ------------------------------------------------------------------ */

/**
 * Formdaki tüm öğelerin konumları (form pikseli, 1240×1754).
 * @returns {{genislik, yukseklik, n, sik, cap, adimX, adimY, sorular, kodHucreleri, isaretler, isaretKenar, yon}}
 */
export function formDuzeni({ soruSayisi = 120, sikSayisi = 5, bolumler = null, ikili = false } = {}) {
  if (Array.isArray(bolumler) && bolumler.some(b => b && Number(b.n) > 0)) return bolumluDuzen(bolumler, sikSayisi, ikili && ikiliSigar(bolumler, sikSayisi));
  const n = Math.max(1, Math.min(150, Math.floor(Number(soruSayisi) || 0)));
  const sik = Math.max(2, Math.min(5, Math.floor(Number(sikSayisi) || 5)));
  const satirMax = n > 125 ? 30 : 25;
  const sutun = Math.ceil(n / satirMax);
  const satir = Math.ceil(n / sutun);
  const alan = { x: 60, y: 300, g: 1120, y2: 1590 };
  const sutunG = Math.min(300, alan.g / sutun);
  const etiketG = 50;
  const adimX = Math.min(40, Math.floor((sutunG - etiketG - 12) / sik));
  const cap = Math.min(30, Math.round(adimX * 0.8));
  const grupBosluk = 14;
  const grupSayisi = Math.ceil(satir / 5);
  const adimY = Math.min(54, (alan.y2 - alan.y - (grupSayisi - 1) * grupBosluk) / satir);
  const x0 = alan.x + (alan.g - sutun * sutunG) / 2;

  const sorular = [];
  for (let i = 0; i < n; i++) {
    const c = Math.floor(i / satir);
    const r = i % satir;
    const y = alan.y + r * adimY + Math.floor(r / 5) * grupBosluk + adimY / 2;
    const xb = x0 + c * sutunG + etiketG;
    const siklar = [];
    for (let j = 0; j < sik; j++) siklar.push({ x: xb + adimX * (j + 0.5), y });
    // Satır sonu izi: son şıkkın sağındaki küçük dolu kare (yatay kaymayı yakalamak için)
    const iz = { x: siklar[sik - 1].x + cap / 2 + 10, y };
    sorular.push({ no: i + 1, grup: c * 100 + Math.floor(r / 5), etiketX: xb - 4, y, siklar, iz });
  }
  const kodHucreleri = [];
  for (let b = 0; b < KOD.bit; b++) {
    kodHucreleri.push({ x: KOD.x + b * KOD.adim + KOD.kenar / 2, y: KOD.y + KOD.kenar / 2 });
  }
  return {
    genislik: GEN, yukseklik: YUK, n, sik, cap, adimX, adimY, sorular, kodHucreleri,
    kodKenar: KOD.kenar,
    isaretler: ISARETLER.map(([x, y]) => ({ x, y })),
    isaretKenar: ISARET_KENAR,
    yon: { ...YON },
  };
}

/**
 * Bölümlü düzen (TYT cevap kâğıdı gibi): her test başlıklı bir blok, numara her testte `ilk`ten (varsayılan 1)
 * başlar. Sütunlar yukarıdan aşağı akar; başlık sütunun son satırına düşmez. Soru `no` sırası (1..n) okunan
 * cevapların sırasıdır (kitapçıktaki sırayla aynı); `etiket` kâğıtta yazan numaradır.
 * @param {{ad:string, n:number, ilk?:number}[]} bolumler
 */
// İki kişilik sayfa (hoca, 20 Aralık): yatay A4'ün her yarısına bir form; form aynen %70,7'ye küçülür (A5 dikey).
// Daireler küçülmesin diye en çok 4 sütun (tam sayfada 6). Sığmıyorsa (çok soru) tam sayfa form kalır.
const IKILI_SUTUN = 4;
export function ikiliSigar(bolumler, sikSayisi = 5) {
  return Array.isArray(bolumler) && bolumler.some(b => b && Number(b.n) > 0) && bolumluDuzen(bolumler, sikSayisi, true).sutun <= IKILI_SUTUN;
}

function bolumluDuzen(bolumler, sikSayisi = 5, ikili = false) {
  const sik = Math.max(2, Math.min(5, Math.floor(Number(sikSayisi) || 5)));
  const bl = [];
  let kalan = 150;
  for (const b of bolumler) { const k = Math.max(0, Math.min(kalan, Math.floor(Number(b.n) || 0))); if (k) { bl.push({ ad: String(b.ad || ''), n: k, ilk: Math.max(1, Math.floor(Number(b.ilk) || 1)) }); kalan -= k; } }
  // yeniSutun: her test yeni sütunda başlar (TYT kâğıdı gibi); taşan sütunda başlık tekrar eder
  const yerles = (satirMax, yeniSutun) => {
    const l = []; let c = 0, r = 0;
    bl.forEach((b, bi) => {
      if (bi && (yeniSutun ? r > 0 : r >= satirMax - 1)) { c++; r = 0; }
      l.push({ tur: 'baslik', c, r, ad: b.ad }); r++;
      for (let j = 0; j < b.n; j++) {
        if (r >= satirMax) { c++; r = 0; l.push({ tur: 'baslik', c, r, ad: b.ad }); r++; }
        l.push({ tur: 'soru', c, r, etiket: b.ilk + j, ad: b.ad }); r++;
      }
    });
    return { l, sutun: c + 1 };
  };
  let y = null, satirMax = 18;
  const enCok = ikili ? IKILI_SUTUN : 6;
  for (const yeni of [true, false]) {
    for (satirMax = 18; satirMax <= 30; satirMax++) { y = yerles(satirMax, yeni); if (y.sutun <= enCok) break; }
    if (y.sutun <= enCok) break;
  }
  const sutun = y.sutun, satir = satirMax;
  const alan = { x: 60, y: 300, g: 1120, y2: 1590 };
  const sutunG = Math.min(300, alan.g / sutun);
  const etiketG = 50;
  const adimX = Math.min(40, Math.floor((sutunG - etiketG - 12) / sik));
  const cap = Math.min(30, Math.round(adimX * 0.8));
  const grupBosluk = 14;
  const grupSayisi = Math.ceil(satir / 5);
  const adimY = Math.min(54, (alan.y2 - alan.y - (grupSayisi - 1) * grupBosluk) / satir);
  const x0 = alan.x + (alan.g - sutun * sutunG) / 2;
  const sorular = [], basliklar = [];
  let no = 0;
  for (const s of y.l) {
    const yy = alan.y + s.r * adimY + Math.floor(s.r / 5) * grupBosluk + adimY / 2;
    if (s.tur === 'baslik') { basliklar.push({ ad: s.ad, x: x0 + s.c * sutunG, y: yy, g: sutunG, h: adimY }); continue; }
    const xb = x0 + s.c * sutunG + etiketG;
    const siklar = [];
    for (let j = 0; j < sik; j++) siklar.push({ x: xb + adimX * (j + 0.5), y: yy });
    const iz = { x: siklar[sik - 1].x + cap / 2 + 10, y: yy };
    no++;
    sorular.push({ no, etiket: s.etiket, bolum: s.ad, grup: s.c * 100 + Math.floor(s.r / 5), etiketX: xb - 4, y: yy, siklar, iz });
  }
  const kodHucreleri = [];
  for (let b = 0; b < KOD.bit; b++) kodHucreleri.push({ x: KOD.x + b * KOD.adim + KOD.kenar / 2, y: KOD.y + KOD.kenar / 2 });
  return {
    genislik: GEN, yukseklik: YUK, n: no, sik, cap, adimX, adimY, sorular, basliklar, kodHucreleri, sutun,
    kodKenar: KOD.kenar,
    isaretler: ISARETLER.map(([x, y]) => ({ x, y })),
    isaretKenar: ISARET_KENAR,
    yon: { ...YON },
  };
}

/* ------------------------------------------------------------------ */
/* Form kodu                                                           */
/* ------------------------------------------------------------------ */

function crc8(baytlar) {
  let c = 0;
  for (const b of baytlar) {
    c ^= b;
    for (let i = 0; i < 8; i++) c = (c & 0x80) ? ((c << 1) ^ 0x07) & 0xff : (c << 1) & 0xff;
  }
  return c ^ 0x5a; // tamamen boş kare satırı geçerli kod sayılmasın
}

/** kod: {deneme: 0..65535, ogrenci: 0..255} veya 24 bitlik sayı. 32 bitlik dizi döner. */
export function kodBitleri(kod) {
  if (kod == null || kod === '') return null;
  let sayi;
  if (typeof kod === 'number') sayi = kod;
  else {
    const d = Math.floor(Number(kod.deneme) || 0);
    const o = Math.floor(Number(kod.ogrenci) || 0);
    if (d < 0 || d > 65535) throw new Error('Deneme numarası 0–65535 arasında olmalı.');
    if (o < 0 || o > 255) throw new Error('Öğrenci numarası 0–255 arasında olmalı.');
    sayi = d * 256 + o;
  }
  if (!(sayi >= 0 && sayi <= 0xffffff)) throw new Error('Form kodu 24 bite sığmalı.');
  const bayt = [(sayi >> 16) & 0xff, (sayi >> 8) & 0xff, sayi & 0xff];
  const tum = [...bayt, crc8(bayt)];
  const bitler = [];
  for (const b of tum) for (let i = 7; i >= 0; i--) bitler.push((b >> i) & 1);
  return bitler;
}

function bitlerdenKod(bitler) {
  const bayt = [0, 0, 0, 0];
  for (let i = 0; i < 32; i++) bayt[i >> 3] = (bayt[i >> 3] << 1) | bitler[i];
  if (crc8(bayt.slice(0, 3)) !== bayt[3]) return null;
  const sayi = (bayt[0] << 16) | (bayt[1] << 8) | bayt[2];
  return { deneme: sayi >> 8, ogrenci: sayi & 0xff, sayi };
}

export function kodMetni(kod) {
  if (!kod) return '';
  const d = typeof kod === 'number' ? kod >> 8 : kod.deneme;
  const o = typeof kod === 'number' ? kod & 0xff : kod.ogrenci;
  return `D${String(d).padStart(4, '0')}-Ö${String(o).padStart(3, '0')}`;
}

/* ------------------------------------------------------------------ */
/* Form çizimi                                                         */
/* ------------------------------------------------------------------ */

const YAZI = '"Segoe UI", Roboto, "Noto Sans", "Helvetica Neue", Arial, sans-serif';

/**
 * Basılabilir A4 optik form (1240×1754, 150 dpi).
 * @param {{soruSayisi:number, sikSayisi?:number, baslik?:string, ogrenciAdi?:string, denemeAdi?:string, kod?:{deneme:number, ogrenci:number}|number}} s
 * @returns {HTMLCanvasElement}
 */
export function formCiz(s = {}) {
  const d = formDuzeni(s);
  const olcek = Math.max(1, Math.min(3, Number(s.olcek) || 1)); // baskı için 2 (300 dpi); okuma düzeni aynı
  const cv = document.createElement('canvas');
  cv.width = GEN * olcek;
  cv.height = YUK * olcek;
  const c = cv.getContext('2d');
  c.scale(olcek, olcek);
  c.fillStyle = '#fff';
  c.fillRect(0, 0, GEN, YUK);
  c.fillStyle = '#000';

  // Köşe işaretleri ve yön çubuğu
  const yk = ISARET_KENAR / 2;
  for (const [x, y] of ISARETLER) c.fillRect(x - yk, y - yk, ISARET_KENAR, ISARET_KENAR);
  c.fillRect(YON.x, YON.y, YON.g, YON.h);

  // Başlık ve bilgiler (x 300–1060 arası; sağ üst işaretin altı boş kalır)
  c.textBaseline = 'middle';
  c.textAlign = 'left';
  c.font = `bold 34px ${YAZI}`;
  c.fillText(s.baslik || 'Optik Cevap Formu', 300, 82, 760);
  if (d.basliklar) {
    // Bilgi kutusu ve kitapçık türü (TYT cevap kâğıdı gibi); okuma alanlarının dışında
    c.strokeStyle = '#444'; c.lineWidth = 1.5;
    c.strokeRect(290, 108, 650, 78);
    c.strokeRect(960, 108, 100, 78);
    c.font = `bold 13px ${YAZI}`; c.fillStyle = '#222'; c.textAlign = 'center';
    c.fillText('KİTAPÇIK', 1010, 122); c.font = `bold 40px ${YAZI}`; c.fillText('A', 1010, 160);
    c.textAlign = 'left';
  }
  c.font = `22px ${YAZI}`;
  c.fillStyle = '#222';
  const ogr = s.ogrenciAdi ? s.ogrenciAdi : '................................';
  const den = s.denemeAdi ? s.denemeAdi : '................................';
  c.fillText(`Öğrenci: ${ogr}`, 300, 132, 760);
  c.fillText(`Deneme: ${den}`, 300, 168, 760);

  // Form kodu kareleri
  const bitler = kodBitleri(s.kod);
  c.font = `16px ${YAZI}`;
  c.fillStyle = '#444';
  c.fillText('Form kodu', 150, KOD.y + KOD.kenar / 2);
  for (let b = 0; b < KOD.bit; b++) {
    const x = KOD.x + b * KOD.adim;
    if (bitler && bitler[b]) {
      c.fillStyle = '#000';
      c.fillRect(x, KOD.y, KOD.kenar, KOD.kenar);
    } else {
      c.strokeStyle = '#aaa';
      c.lineWidth = 1;
      c.strokeRect(x + 0.5, KOD.y + 0.5, KOD.kenar - 1, KOD.kenar - 1);
    }
  }
  c.fillStyle = '#444';
  c.font = `15px ${YAZI}`;
  const kodYazi = bitler ? kodMetni(s.kod) : 'boş form';
  c.fillText(`${kodYazi} · ${d.n} soru · ${d.sik} şık`, 300, 246, 760);
  c.fillText('Yumuşak kurşun kalemle daireyi tamamen doldurun. Kareleri ve köşeleri boyamayın, kâğıdı katlamayın.', 150, 274, 910);

  // Bölüm (test) başlıkları: açık gri şerit, koyu yazı (köşe işareti sanılmasın diye siyah değil)
  if (d.basliklar) {
    c.strokeStyle = '#999'; c.lineWidth = 1;
    c.strokeRect(48, 288, GEN - 96, 1312);
    for (const b of d.basliklar) {
      c.fillStyle = '#e4e4e4';
      c.fillRect(b.x + 6, b.y - b.h / 2 + 3, b.g - 12, b.h - 6);
      c.fillStyle = '#111';
      c.textAlign = 'center';
      let fs = Math.round(Math.min(18, b.h * 0.42)), ad = b.ad;
      c.font = `bold ${fs}px ${YAZI}`;
      if (c.measureText(ad).width > b.g - 20) ad = ad.replace(/ TEST(İ)?$/u, '');
      while (fs > 10 && c.measureText(ad).width > b.g - 20) { fs--; c.font = `bold ${fs}px ${YAZI}`; }
      c.fillText(ad, b.x + b.g / 2, b.y + 1, b.g - 20);
    }
  }
  // Daireler
  const r = d.cap / 2;
  for (const q of d.sorular) {
    c.fillStyle = '#000';
    c.textAlign = 'right';
    c.font = `bold ${Math.round(Math.min(20, d.cap * 0.75))}px ${YAZI}`;
    c.fillText(String(q.etiket || q.no), q.etiketX, q.y + 1);
    c.textAlign = 'center';
    c.font = `${Math.round(d.cap * 0.52)}px ${YAZI}`;
    q.siklar.forEach((p, j) => {
      c.beginPath();
      c.arc(p.x, p.y, r - 1, 0, Math.PI * 2);
      c.strokeStyle = '#222';
      c.lineWidth = 2;
      c.stroke();
      c.fillStyle = '#9a9a9a';
      c.fillText(HARFLER[j], p.x, p.y + 1);
    });
    c.fillStyle = '#000';
    c.fillRect(q.iz.x - 5, q.iz.y - 5, 10, 10);
  }
  // Grup araları için ince kılavuz (okumayı etkilemeyecek kadar açık)
  c.textAlign = 'center';
  c.fillStyle = '#666';
  c.font = `16px ${YAZI}`;
  c.fillText('STY 12 Hazırlık — fotoğrafta 4 siyah kare de görünmeli', GEN / 2, 1664);
  return cv;
}

/**
 * İki formu (formCiz, olcek 2) yatay A4'e (3508×2480, 300 dpi) yan yana koyar; ortada kesim çizgisi.
 * Her yarım formun kendisidir (küçültülmüş), kesildikten sonra tek başına okunur. f2 yoksa sağ yarım boş kalır.
 */
export function ikiliSayfa(f1, f2) {
  const W = 3508, H = 2480, Y = W / 2;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d');
  c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
  c.drawImage(f1, 0, 0, Y, H);
  if (f2) c.drawImage(f2, Y, 0, Y, H);
  c.strokeStyle = '#999'; c.lineWidth = 3; c.setLineDash([26, 20]);
  c.beginPath(); c.moveTo(Y, 0); c.lineTo(Y, H); c.stroke(); c.setLineDash([]);
  c.save(); c.translate(Y, H / 2); c.rotate(-Math.PI / 2);
  c.fillStyle = '#fff'; c.fillRect(-170, -24, 340, 48);
  c.fillStyle = '#666'; c.font = `30px ${YAZI}`; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText('✂  buradan kesin', 0, 0); c.restore();
  return cv;
}

/**
 * Aynı formun PDF hâli (A4). jsPDF yoksa lib/kitapcik.js'in yükleyicisiyle (window.jspdfYukle) indirilir.
 * @returns {Promise<Blob>}
 */
export async function formPdf(secenekler = {}) {
  const jspdf = typeof window === 'undefined' ? null
    : window.jspdf || (window.jspdfYukle ? await window.jspdfYukle().catch(() => null) : null);
  if (!jspdf || !jspdf.jsPDF) throw new Error('PDF kütüphanesi (jsPDF) yüklenmemiş.');
  const cv = formCiz({ olcek: 2, ...secenekler });
  const doc = new jspdf.jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });
  doc.setProperties({ title: secenekler.baslik || 'Optik form' });
  doc.addImage(cv.toDataURL('image/png'), 'PNG', 0, 0, 210, 297, undefined, 'FAST');
  return doc.output('blob');
}

/* ------------------------------------------------------------------ */
/* Görüntü yardımcıları                                                */
/* ------------------------------------------------------------------ */

function blobResim(blob) {
  return new Promise((coz, red) => {
    const url = URL.createObjectURL(blob);
    const im = new Image();
    im.onload = () => { URL.revokeObjectURL(url); coz(im); };
    im.onerror = () => { URL.revokeObjectURL(url); red(new Error('Görüntü açılamadı.')); };
    im.src = url;
  });
}

async function griGoruntu(goruntu, maks) {
  let kaynak = goruntu;
  let kapat = null;
  if (typeof Blob !== 'undefined' && goruntu instanceof Blob) {
    try {
      kaynak = await createImageBitmap(goruntu, { imageOrientation: 'from-image' });
      kapat = () => kaynak.close && kaynak.close();
    } catch {
      kaynak = await blobResim(goruntu);
    }
  } else if (typeof HTMLImageElement !== 'undefined' && goruntu instanceof HTMLImageElement) {
    if (!goruntu.complete || !goruntu.naturalWidth) await goruntu.decode();
  }
  const g0 = kaynak.naturalWidth || kaynak.videoWidth || kaynak.width;
  const y0 = kaynak.naturalHeight || kaynak.videoHeight || kaynak.height;
  if (!g0 || !y0) throw new Error('Görüntü okunamadı.');
  const o = Math.min(1, maks / Math.max(g0, y0));
  const g = Math.max(1, Math.round(g0 * o));
  const y = Math.max(1, Math.round(y0 * o));
  const cv = document.createElement('canvas');
  cv.width = g;
  cv.height = y;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(kaynak, 0, 0, g, y);
  if (kapat) kapat();
  const v = ctx.getImageData(0, 0, g, y).data;
  const gri = new Uint8Array(g * y);
  for (let i = 0, j = 0; i < gri.length; i++, j += 4) gri[i] = (v[j] * 77 + v[j + 1] * 150 + v[j + 2] * 29) >> 8;
  return { gri, g, y };
}

function kucult(gri, g, y, maks) {
  const f = Math.max(1, Math.ceil(Math.max(g, y) / maks));
  const kg = Math.floor(g / f);
  const ky = Math.floor(y / f);
  const k = new Uint8Array(kg * ky);
  const alan = f * f;
  for (let yy = 0; yy < ky; yy++) {
    for (let xx = 0; xx < kg; xx++) {
      let t = 0;
      for (let a = 0; a < f; a++) {
        const s = (yy * f + a) * g + xx * f;
        for (let b = 0; b < f; b++) t += gri[s + b];
      }
      k[yy * kg + xx] = t / alan;
    }
  }
  return { k, kg, ky, f };
}

/* ------------------------------------------------------------------ */
/* Köşe işaretleri                                                     */
/* ------------------------------------------------------------------ */

function esikle(k, g, y) {
  const G = g + 1;
  const ii = new Float64Array(G * (y + 1));
  for (let yy = 0; yy < y; yy++) {
    let satir = 0;
    for (let xx = 0; xx < g; xx++) {
      satir += k[yy * g + xx];
      ii[(yy + 1) * G + xx + 1] = ii[yy * G + xx + 1] + satir;
    }
  }
  const w = Math.max(6, Math.round(Math.min(g, y) / 10));
  const ikili = new Uint8Array(g * y);
  for (let yy = 0; yy < y; yy++) {
    const y0 = Math.max(0, yy - w), y1 = Math.min(y, yy + w + 1);
    for (let xx = 0; xx < g; xx++) {
      const x0 = Math.max(0, xx - w), x1 = Math.min(g, xx + w + 1);
      const top = ii[y1 * G + x1] - ii[y0 * G + x1] - ii[y1 * G + x0] + ii[y0 * G + x0];
      const ort = top / ((y1 - y0) * (x1 - x0));
      const v = k[yy * g + xx];
      if (v < ort * 0.72 && v < ort - 10) ikili[yy * g + xx] = 1;
    }
  }
  return ikili;
}

function bilesenler(ikili, g, y) {
  const N = g * y;
  const ata = new Int32Array(N);
  const bul = (i) => {
    while (ata[i] !== i) { ata[i] = ata[ata[i]]; i = ata[i]; }
    return i;
  };
  for (let yy = 0; yy < y; yy++) {
    for (let xx = 0; xx < g; xx++) {
      const i = yy * g + xx;
      if (!ikili[i]) continue;
      ata[i] = i;
      if (xx > 0 && ikili[i - 1]) {
        const a = bul(i - 1), b = bul(i);
        if (a !== b) ata[b] = a;
      }
      if (yy > 0 && ikili[i - g]) {
        const a = bul(i - g), b = bul(i);
        if (a !== b) ata[Math.max(a, b)] = Math.min(a, b);
      }
    }
  }
  const etiket = new Int32Array(N).fill(-1);
  const st = []; // [n, sx, sy, sxx, syy, sxy, minx, maxx, miny, maxy, kenar]
  for (let yy = 0; yy < y; yy++) {
    for (let xx = 0; xx < g; xx++) {
      const i = yy * g + xx;
      if (!ikili[i]) continue;
      const kok = bul(i);
      let e = etiket[kok];
      if (e < 0) { e = etiket[kok] = st.length; st.push([0, 0, 0, 0, 0, 0, xx, xx, yy, yy, 0]); }
      const s = st[e];
      s[0]++; s[1] += xx; s[2] += yy; s[3] += xx * xx; s[4] += yy * yy; s[5] += xx * yy;
      if (xx < s[6]) s[6] = xx; if (xx > s[7]) s[7] = xx;
      if (yy < s[8]) s[8] = yy; if (yy > s[9]) s[9] = yy;
      if (xx === 0 || yy === 0 || xx === g - 1 || yy === y - 1) s[10] = 1;
    }
  }
  return st;
}

function isaretAdaylari(st, g, y) {
  const minD = Math.min(g, y);
  const amin = (minD * 0.012) ** 2;
  const amax = (minD * 0.16) ** 2;
  const sonuc = [];
  for (const s of st) {
    const n = s[0];
    if (n < amin || n > amax || s[10]) continue;
    const cx = s[1] / n, cy = s[2] / n;
    const vxx = s[3] / n - cx * cx, vyy = s[4] / n - cy * cy, vxy = s[5] / n - cx * cy;
    const det = vxx * vyy - vxy * vxy;
    if (det <= 0) continue;
    const q = n / (12 * Math.sqrt(det));
    if (q < 0.8 || q > 1.2) continue;
    const tr = vxx + vyy;
    const disk = Math.sqrt(Math.max(0, tr * tr / 4 - det));
    const l1 = tr / 2 + disk, l2 = tr / 2 - disk;
    if (l2 <= 0 || l1 / l2 > 4) continue;
    const doluluk = n / ((s[7] - s[6] + 1) * (s[9] - s[8] + 1));
    if (doluluk < 0.45) continue;
    sonuc.push({ x: cx + 0.5, y: cy + 0.5, n });
  }
  return sonuc;
}

function aciyaGoreSirala(p) {
  const mx = (p[0].x + p[1].x + p[2].x + p[3].x) / 4;
  const my = (p[0].y + p[1].y + p[2].y + p[3].y) / 4;
  return p.slice().sort((a, b) => Math.atan2(a.y - my, a.x - mx) - Math.atan2(b.y - my, b.x - mx));
}

function dortluSec(adaylar) {
  const ad = adaylar.slice().sort((a, b) => b.n - a.n).slice(0, 14);
  const sonuc = [];
  const L = ad.length;
  const uz = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  for (let a = 0; a < L; a++) for (let b = a + 1; b < L; b++) for (let c = b + 1; c < L; c++) for (let d = c + 1; d < L; d++) {
    const dort = [ad[a], ad[b], ad[c], ad[d]];
    let mn = Infinity, mx = 0, top = 0;
    for (const p of dort) { mn = Math.min(mn, p.n); mx = Math.max(mx, p.n); top += p.n; }
    if (mx > 4 * mn) continue;
    const s = aciyaGoreSirala(dort);
    // dışbükeylik ve alan
    let alan = 0, isaret = 0, iyi = true;
    for (let i = 0; i < 4; i++) {
      const p = s[i], q = s[(i + 1) % 4], r = s[(i + 2) % 4];
      const cr = (q.x - p.x) * (r.y - q.y) - (q.y - p.y) * (r.x - q.x);
      const sg = Math.sign(cr);
      if (!isaret) isaret = sg; else if (sg !== isaret) { iyi = false; break; }
      alan += p.x * q.y - q.x * p.y;
    }
    if (!iyi) continue;
    alan = Math.abs(alan) / 2;
    const oranBoyut = Math.sqrt(top / 4 / alan);
    if (oranBoyut < 0.03 || oranBoyut > 0.14) continue;
    const k1 = uz(s[0], s[1]) + uz(s[2], s[3]);
    const k2 = uz(s[1], s[2]) + uz(s[3], s[0]);
    const oran = Math.max(k1, k2) / Math.min(k1, k2);
    if (oran < 1.1 || oran > 2.3) continue;
    const skor = alan * Math.sqrt(mn / mx);
    sonuc.push({ skor, s });
  }
  return sonuc.sort((a, b) => b.skor - a.skor).slice(0, 6).map((x) => x.s);
}

/* ------------------------------------------------------------------ */
/* Homografi                                                           */
/* ------------------------------------------------------------------ */

/** kaynak[i] → hedef[i] (4 nokta) eşleyen 3×3 homografi (dizi, h8 = 1). */
export function homografi(kaynak, hedef) {
  const A = [];
  for (let i = 0; i < 4; i++) {
    const { x, y } = kaynak[i];
    const X = hedef[i].x, Y = hedef[i].y;
    A.push([x, y, 1, 0, 0, 0, -x * X, -y * X, X]);
    A.push([0, 0, 0, x, y, 1, -x * Y, -y * Y, Y]);
  }
  for (let c = 0; c < 8; c++) {
    let p = c;
    for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    if (Math.abs(A[p][c]) < 1e-12) throw new Error('Homografi çözülemedi.');
    [A[c], A[p]] = [A[p], A[c]];
    for (let r = 0; r < 8; r++) {
      if (r === c) continue;
      const f = A[r][c] / A[c][c];
      if (!f) continue;
      for (let k = c; k < 9; k++) A[r][k] -= f * A[c][k];
    }
  }
  const h = [];
  for (let i = 0; i < 8; i++) h.push(A[i][8] / A[i][i]);
  h.push(1);
  return h;
}

export function noktaUygula(h, x, y) {
  const w = h[6] * x + h[7] * y + h[8];
  return { x: (h[0] * x + h[1] * y + h[2]) / w, y: (h[3] * x + h[4] * y + h[5]) / w };
}

/** Sürekli koordinatta (piksel merkezi = i + 0.5) çift doğrusal örnek; dışarısı beyaz. */
function ornekle(gri, g, y, X, Y) {
  const fx = X - 0.5, fy = Y - 0.5;
  const x0 = Math.floor(fx), y0 = Math.floor(fy);
  if (x0 < 0 || y0 < 0 || x0 >= g - 1 || y0 >= y - 1) return 255;
  const ax = fx - x0, ay = fy - y0;
  const i = y0 * g + x0;
  return (gri[i] * (1 - ax) + gri[i + 1] * ax) * (1 - ay) + (gri[i + g] * (1 - ax) + gri[i + g + 1] * ax) * ay;
}

/* ------------------------------------------------------------------ */
/* Düzleştirme ve normalleştirme                                       */
/* ------------------------------------------------------------------ */

function duzlestir(gri, g, y, H, k) {
  const RG = Math.round(GEN * k), RY = Math.round(YUK * k);
  const r = new Float32Array(RG * RY);
  const [a, b, c, d, e, f, gg, hh, ii] = H;
  for (let v = 0; v < RY; v++) {
    const fy = (v + 0.5) / k;
    for (let u = 0; u < RG; u++) {
      const fx = (u + 0.5) / k;
      const w = gg * fx + hh * fy + ii;
      r[v * RG + u] = ornekle(gri, g, y, (a * fx + b * fy + c) / w, (d * fx + e * fy + f) / w);
    }
  }
  return { r, RG, RY };
}

/** Yerel kâğıt beyazına göre karanlık (0 = kâğıt, 1 = siyah). Gölgeyi büyük ölçüde siler. */
function karanlikHaritasi(r, RG, RY) {
  const B = 16;
  const bg = Math.ceil(RG / B), by = Math.ceil(RY / B);
  const blok = new Float32Array(bg * by);
  const hist = new Uint32Array(256);
  for (let j = 0; j < by; j++) {
    for (let i = 0; i < bg; i++) {
      hist.fill(0);
      let say = 0;
      const y1 = Math.min(RY, (j + 1) * B), x1 = Math.min(RG, (i + 1) * B);
      for (let yy = j * B; yy < y1; yy++) for (let xx = i * B; xx < x1; xx++) { hist[r[yy * RG + xx] | 0]++; say++; }
      const hedef = say * 0.9;
      let t = 0, v = 255;
      for (let h = 0; h < 256; h++) { t += hist[h]; if (t >= hedef) { v = h; break; } }
      blok[j * bg + i] = v;
    }
  }
  const gen = new Float32Array(bg * by);
  for (let j = 0; j < by; j++) for (let i = 0; i < bg; i++) {
    let m = 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const jj = j + dj, ii = i + di;
      if (jj >= 0 && ii >= 0 && jj < by && ii < bg) m = Math.max(m, blok[jj * bg + ii]);
    }
    gen[j * bg + i] = m;
  }
  const yum = new Float32Array(bg * by);
  for (let j = 0; j < by; j++) for (let i = 0; i < bg; i++) {
    let t = 0, s = 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const jj = j + dj, ii = i + di;
      if (jj >= 0 && ii >= 0 && jj < by && ii < bg) { t += gen[jj * bg + ii]; s++; }
    }
    yum[j * bg + i] = Math.max(20, t / s);
  }
  const kar = new Float32Array(RG * RY);
  for (let v = 0; v < RY; v++) {
    const fy = Math.min(by - 1, Math.max(0, (v + 0.5) / B - 0.5));
    const j0 = Math.min(by - 2, Math.floor(fy)), ay = by > 1 ? fy - j0 : 0;
    for (let u = 0; u < RG; u++) {
      const fx = Math.min(bg - 1, Math.max(0, (u + 0.5) / B - 0.5));
      const i0 = Math.min(bg - 2, Math.floor(fx)), ax = bg > 1 ? fx - i0 : 0;
      const p = j0 * bg + i0;
      const arka = (yum[p] * (1 - ax) + yum[p + 1] * ax) * (1 - ay) + (yum[p + bg] * (1 - ax) + yum[p + bg + 1] * ax) * ay;
      const x = 1 - r[v * RG + u] / arka;
      kar[v * RG + u] = x < 0 ? 0 : x > 1 ? 1 : x;
    }
  }
  return kar;
}

/* ------------------------------------------------------------------ */
/* Okuma                                                               */
/* ------------------------------------------------------------------ */

function daireNoktalari(r) {
  const ic = [];
  const ri = r * 0.55;
  const R = Math.ceil(ri);
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) if (dx * dx + dy * dy <= ri * ri) ic.push([dx, dy]);
  const halka = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    halka.push([Math.round(Math.cos(a) * (r - 0.6)), Math.round(Math.sin(a) * (r - 0.6))]);
  }
  const dis = [];
  for (const merkez of [Math.PI / 2, -Math.PI / 2]) {
    for (let i = -2; i <= 2; i++) {
      const a = merkez + i * 0.25;
      dis.push([Math.round(Math.cos(a) * r * 1.6), Math.round(Math.sin(a) * r * 1.6)]);
    }
  }
  return { ic, halka, dis };
}

function ortalama(kar, RG, RY, cx, cy, noktalar) {
  let t = 0, s = 0;
  for (const [dx, dy] of noktalar) {
    const x = cx + dx, y = cy + dy;
    if (x < 0 || y < 0 || x >= RG || y >= RY) continue;
    t += kar[y * RG + x];
    s++;
  }
  return s ? t / s : 0;
}

/**
 * Fotoğraftan optik formu okur.
 * @param {File|Blob|HTMLImageElement|HTMLCanvasElement|ImageBitmap} goruntu
 * @param {{soruSayisi:number, sikSayisi?:number}} secenekler
 * @returns {Promise<{cevaplar:Object<string,string|null>, guven:Object<string,number>, kod:{deneme:number, ogrenci:number}|null, uyarilar:string[], hataAyiklama:HTMLCanvasElement, sure:number}>}
 */
export async function oku(goruntu, secenekler = {}) {
  const t0 = performance.now();
  const d = formDuzeni(secenekler);
  const uyarilar = [];

  // 1) Gri ton
  const { gri, g, y } = await griGoruntu(goruntu, 1600);

  // 2–3) Köşe işaretleri (küçük kopyada)
  const { k, kg, ky, f } = kucult(gri, g, y, 800);
  const ikili = esikle(k, kg, ky);
  const adaylar = isaretAdaylari(bilesenler(ikili, kg, ky), kg, ky);
  const dortluler = dortluSec(adaylar);
  const hataVer = (mesaj) => {
    const hata = new Error(mesaj);
    hata.hataAyiklama = ikiliTuval(ikili, kg, ky, adaylar);
    return hata;
  };
  if (!dortluler.length) {
    throw hataVer('Köşe işaretleri bulunamadı. Kâğıdın tamamı ve 4 siyah kare görünecek şekilde, düz ve aydınlık bir yerde yeniden çekin.');
  }

  // 4) Yön: dört olası köşe sırasından yön çubuğu en koyu olanı. Yön çubuğu net
  //    görünmüyorsa seçilen dörtlü büyük olasılıkla yanlıştır → sıradaki aday denenir.
  const formK = ISARETLER.map(([x, yy]) => ({ x, y: yy }));
  const yonBul = (noktalar) => {
    let enH = null, enK = -Infinity, ikinciK = -Infinity, enDonus = 0;
    for (let s = 0; s < 4; s++) {
      const hedef = [0, 1, 2, 3].map((i) => noktalar[(i + s) % 4]);
      const H = homografi(formK, hedef);
      let cubuk = 0, cs = 0, beyaz = 0, bs = 0;
      for (let i = 0; i < 8; i++) {
        const fx = YON.x + 10 + (i * (YON.g - 20)) / 7;
        for (const fy of [YON.y + 8, YON.y + 15, YON.y + 22]) {
          const p = noktaUygula(H, fx, fy);
          cubuk += ornekle(gri, g, y, p.x, p.y); cs++;
        }
        for (const fy of [YON.y - 15, YON.y + YON.h + 13]) {
          const p = noktaUygula(H, fx, fy);
          beyaz += ornekle(gri, g, y, p.x, p.y); bs++;
        }
      }
      const kontrast = 1 - (cubuk / cs) / Math.max(1, beyaz / bs);
      if (kontrast > enK) { ikinciK = enK; enK = kontrast; enH = H; enDonus = s; }
      else if (kontrast > ikinciK) ikinciK = kontrast;
    }
    return { enH, enK, ikinciK, enDonus };
  };
  let yon = null;
  for (const dort of dortluler) {
    const aday = yonBul(dort.map((p) => ({ x: p.x * f, y: p.y * f })));
    if (aday.enK >= 0.3 && aday.enK - aday.ikinciK >= 0.15) { yon = aday; break; }
  }
  if (!yon) {
    throw hataVer('Köşe işaretleri doğrulanamadı (bir köşe kadraj dışında ya da kapalı olabilir). 4 siyah kare de görünecek şekilde yeniden çekin.');
  }
  const { enH, enK, enDonus } = yon;

  // 5–6) Düzleştir + normalleştir
  const kO = REKT_OLCEK;
  const { r: rekt, RG, RY } = duzlestir(gri, g, y, enH, kO);
  const kar = karanlikHaritasi(rekt, RG, RY);

  // 7) Kayma düzeltmesi
  const yar = (d.cap / 2) * kO;
  const nk = daireNoktalari(yar);
  const merkez = (p) => [Math.round(p.x * kO - 0.5), Math.round(p.y * kO - 0.5)];
  // Hız için: ofsetler düz dizin; kayma ±SINIR ile sınırlı, daireler kenardan yeterince uzak.
  const SINIR = Math.round(22 * kO * 2);
  const halkaO = Int32Array.from(nk.halka.map(([dx, dy]) => dy * RG + dx));
  const disO = Int32Array.from(nk.dis.map(([dx, dy]) => dy * RG + dx));
  const sinirla = (v) => Math.max(-SINIR, Math.min(SINIR, v));
  const idx = (p) => { const [cx, cy] = merkez(p); return cy * RG + cx; };
  const halkaFark = (b) => {
    let h = 0, s = 0;
    for (let i = 0; i < halkaO.length; i++) h += kar[b + halkaO[i]];
    for (let i = 0; i < disO.length; i++) s += kar[b + disO[i]];
    return h / halkaO.length - s / disO.length;
  };
  const uyum = (liste, dx, dy) => {
    const k = sinirla(dy) * RG + sinirla(dx);
    let t = 0;
    for (let i = 0; i < liste.length; i++) t += halkaFark(liste[i] + k);
    return t / liste.length;
  };
  // Kaba (2 px adım) + ince (±1) arama
  const enIyiKayma = (liste, x0, y0, A, ceza) => {
    let bx = x0, by = y0, bEn = -Infinity, ham = 0;
    const dene = (x, y) => {
      const h = uyum(liste, x, y);
      const u = h - ceza * ((x - x0) ** 2 + (y - y0) ** 2);
      if (u > bEn) { bEn = u; bx = x; by = y; ham = h; }
    };
    for (let dy = -A; dy <= A; dy += 2) for (let dx = -A; dx <= A; dx += 2) dene(x0 + dx, y0 + dy);
    const [cx, cy] = [bx, by];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) dene(cx + dx, cy + dy);
    return [sinirla(bx), sinirla(by), ham];
  };
  const tumSiklar = [];
  d.sorular.forEach((q, i) => { if (i % 2 === 0) tumSiklar.push(...q.siklar.map(idx)); });
  const S = Math.max(3, Math.round(12 * kO));
  const [gdx, gdy, gEn] = enIyiKayma(tumSiklar, 0, 0, S, 0.0005);
  if (gEn < 0.04) throw hataVer('Daire ızgarası bulunamadı. Fotoğraf çok bulanık ya da karanlık olabilir; yeniden çekin.');
  if (gEn < 0.08) uyarilar.push('Daire ızgarası net seçilemedi (bulanık ya da karanlık fotoğraf olabilir).');
  const gruplar = new Map();
  for (const q of d.sorular) {
    if (!gruplar.has(q.grup)) gruplar.set(q.grup, []);
    gruplar.get(q.grup).push(q);
  }
  // Kâğıt tam düz değilse (kıvrık) kayma yerden yere değişir: 5 soruluk grup başına arama,
  // sütun boyunca yukarıdan aşağı komşu grubun kayması tohum olur; sonra her satıra ince ayar.
  const GA = Math.min(8, Math.floor(d.adimX * kO * 0.42));
  const grupKayma = new Map();
  for (const grup of [...gruplar.keys()].sort((a, b) => a - b)) {
    const liste = gruplar.get(grup).flatMap((q) => q.siklar.map(idx));
    const tohumlar = [[gdx, gdy]];
    for (const komsu of [grup - 1, grup - 100]) {
      const k = grupKayma.get(komsu);
      if (k && (k[0] !== gdx || k[1] !== gdy)) tohumlar.push(k);
    }
    let en = null;
    for (const [tx, ty] of tohumlar) {
      const k = enIyiKayma(liste, tx, ty, GA, 0.0008);
      if (!en || k[2] > en[2] + 0.005) en = k;
    }
    grupKayma.set(grup, en);
  }
  const kayma = new Map();
  for (const q of d.sorular) {
    const [gx, gy] = grupKayma.get(q.grup);
    kayma.set(q.no, enIyiKayma(q.siklar.map(idx), gx, gy, 2, 0.004));
  }
  // Güvenlik: doğru hizada her şık konumunda bir halka vardır. Bir uçtaki konumda halka
  // yoksa ızgara bir şık kaymış olabilir → o grubun sorularını "emin değil" say.
  const supheliGrup = new Set();
  for (const [grup, qs] of gruplar) {
    const konum = new Array(d.sik).fill(0);
    for (const q of qs) {
      const [dx, dy] = kayma.get(q.no);
      q.siklar.forEach((p, j) => { konum[j] += halkaFark(idx(p) + dy * RG + dx) / qs.length; });
    }
    const mx = Math.max(...konum), mn = Math.min(...konum);
    let iz = 0;
    for (const q of qs) {
      const [dx, dy] = kayma.get(q.no);
      const b = idx(q.iz) + dy * RG + dx;
      for (let yy = -1; yy <= 1; yy++) for (let xx = -1; xx <= 1; xx++) iz += kar[b + yy * RG + xx] / (9 * qs.length);
    }
    if ((mx > 0.08 && mn < 0.4 * mx) || iz < 0.3) supheliGrup.add(grup);
  }

  // 8) Puanlar
  const puanlar = d.sorular.map((q) => {
    const [dx, dy] = kayma.get(q.no);
    return q.siklar.map((p) => {
      const [cx, cy] = merkez(p);
      return ortalama(kar, RG, RY, cx + dx, cy + dy, nk.ic);
    });
  });
  const hepsi = puanlar.flat().sort((a, b) => a - b);
  const E = hepsi[Math.floor(hepsi.length * 0.5)];
  const enler = puanlar.map((p) => Math.max(...p)).filter((m) => m > E + 0.2).sort((a, b) => a - b);
  const F = enler.length >= 3 ? enler[Math.floor(enler.length / 2)] : null;
  let T = F != null ? (E + F) / 2 : E + 0.3;
  T = Math.min(E + 0.5, Math.max(E + 0.12, T));
  const pay = F != null ? Math.max(0.06, 0.3 * (F - E)) : 0.1;

  const cevaplar = {}, guven = {}, belirsiz = [];
  d.sorular.forEach((q, i) => {
    const p = puanlar[i];
    const sira = p.map((v, j) => [v, j]).sort((a, b) => b[0] - a[0]);
    const t1 = sira[0][0], t2 = sira.length > 1 ? sira[1][0] : 0;
    const alt = Math.max(T, 0.6 * t1);
    const dolu = sira.filter(([v]) => v > T && v >= 0.6 * t1);
    let cevap, fark;
    if (dolu.length === 0) { cevap = null; fark = T - t1; }
    else if (dolu.length === 1) { cevap = HARFLER[sira[0][1]]; fark = Math.min(t1 - T, alt - t2); }
    else { cevap = '*'; fark = dolu[dolu.length - 1][0] - alt; }
    let gv = Math.max(0, Math.min(1, 0.5 + (0.5 * fark) / pay));
    if (supheliGrup.has(q.grup)) gv = Math.min(gv, 0.2);
    // Boş okunan satırda bir şık ötekilerden belirgin koyuysa silik (açık kalem) ya da silinmiş işaret olabilir:
    // boş sayılır ama "emin değil" (hoca, 20 Aralık 2026: "optik tam okunması lazım").
    if (cevap === null && t1 - E > 0.25 * (T - E) && t1 - t2 > 0.2 * (T - E)) gv = Math.min(gv, 0.4);
    cevaplar[q.no] = cevap;
    guven[q.no] = Math.round(gv * 100) / 100;
    if (gv < 0.7) belirsiz.push(q.no);
  });
  if (supheliGrup.size) uyarilar.push('Kâğıt kıvrık ya da bükük görünüyor; bazı satırlar kaymış okunmuş olabilir. Kâğıdı düz bir zemine koyup yeniden çekin.');
  const ad = no => { const q = d.sorular[no - 1]; return q && q.etiket ? `${q.bolum ? q.bolum.replace(/ TESTİ$/, '') + ' ' : ''}${q.etiket}` : String(no); };
  if (belirsiz.length) uyarilar.push(`Emin olunamayan sorular: ${belirsiz.map(ad).join(', ')}`);
  const cift = d.sorular.filter((q) => cevaplar[q.no] === '*').map((q) => q.no);
  if (cift.length) uyarilar.push(`Birden fazla şık işaretli: ${cift.map(ad).join(', ')}`);

  // Form kodu
  // Kayma: x'e en yakın sütunun ilk satırından başla, sonra kareleri en net ayıran kaymayı ara.
  const kodN = daireNoktalari((d.kodKenar / 2) * kO).ic;
  const ilkSatir = d.sorular.filter((q) => q.grup % 100 === 0 && (d.sorular[q.no - 2]?.grup !== q.grup));
  const kodTaban = d.kodHucreleri.map((p) => {
    let en = null;
    for (const q of ilkSatir) if (!en || Math.abs(q.siklar[2 % d.sik].x - p.x) < Math.abs(en.siklar[2 % d.sik].x - p.x)) en = q;
    return en ? kayma.get(en.no) : [gdx, gdy];
  });
  const kodDeger = (ex, ey) => d.kodHucreleri.map((p, i) => {
    const [cx, cy] = merkez(p);
    return ortalama(kar, RG, RY, cx + kodTaban[i][0] + ex, cy + kodTaban[i][1] + ey, kodN);
  });
  let kodEn = null, kodSkor = -Infinity, kodK = [0, 0];
  for (let ey = -5; ey <= 5; ey++) for (let ex = -5; ex <= 5; ex++) {
    const dg = kodDeger(ex, ey);
    const s = dg.reduce((t, v) => t + Math.abs(v - 0.45), 0) - 0.01 * (ex * ex + ey * ey);
    if (s > kodSkor) { kodSkor = s; kodEn = dg; kodK = [ex, ey]; }
  }
  const bitler = kodEn.map((v) => (v > 0.45 ? 1 : 0));
  const kodKayma = kodTaban.map(([x, y]) => [x + kodK[0], y + kodK[1]]);
  let kod = null;
  if (bitler.some((b) => b)) {
    kod = bitlerdenKod(bitler);
    if (!kod) uyarilar.push('Form kodu okunamadı; öğrenciyi ve denemeyi elle seçin.');
  }

  // Hata ayıklama görüntüsü
  const hataAyiklama = hataTuvali(rekt, RG, RY, d, kO, kayma, puanlar, cevaplar, guven, bitler, kodKayma);
  const sure = Math.round(performance.now() - t0);
  return { cevaplar, guven, kod, uyarilar, hataAyiklama, sure, esik: { bos: E, dolu: F, esik: T }, donus: enDonus, yonKontrast: Math.round(enK * 100) / 100, izgaraUyum: Math.round(gEn * 100) / 100 };
}

function ikiliTuval(ikili, g, y, adaylar) {
  const cv = document.createElement('canvas');
  cv.width = g; cv.height = y;
  const c = cv.getContext('2d');
  const im = c.createImageData(g, y);
  for (let i = 0; i < ikili.length; i++) {
    const v = ikili[i] ? 0 : 255;
    im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v;
    im.data[i * 4 + 3] = 255;
  }
  c.putImageData(im, 0, 0);
  c.strokeStyle = '#e00';
  c.lineWidth = 2;
  for (const a of adaylar) {
    const r = Math.sqrt(a.n) / 2 + 3;
    c.strokeRect(a.x - r, a.y - r, 2 * r, 2 * r);
  }
  return cv;
}

function hataTuvali(rekt, RG, RY, d, kO, kayma, puanlar, cevaplar, guven, bitler, kodKayma) {
  const cv = document.createElement('canvas');
  cv.width = RG; cv.height = RY;
  const c = cv.getContext('2d');
  const im = c.createImageData(RG, RY);
  for (let i = 0; i < rekt.length; i++) {
    const v = rekt[i];
    im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v;
    im.data[i * 4 + 3] = 255;
  }
  c.putImageData(im, 0, 0);
  const r = (d.cap / 2) * kO;
  c.lineWidth = 2;
  d.sorular.forEach((q, i) => {
    const [dx, dy] = kayma.get(q.no);
    const cvp = cevaplar[q.no];
    const dusuk = guven[q.no] < 0.7;
    q.siklar.forEach((p, j) => {
      const x = p.x * kO + dx, y = p.y * kO + dy;
      const secili = cvp === HARFLER[j] || (cvp === '*' && puanlar[i][j] > 0.3);
      c.beginPath();
      c.arc(x, y, r + 1.5, 0, Math.PI * 2);
      if (secili) { c.strokeStyle = cvp === '*' ? '#e0161b' : '#11a84a'; c.stroke(); }
      else { c.strokeStyle = 'rgba(40,110,255,0.35)'; c.lineWidth = 1; c.stroke(); c.lineWidth = 2; }
    });
    if (dusuk || cvp === null) {
      const p = q.siklar[0];
      c.fillStyle = dusuk ? '#ff8c00' : 'rgba(120,120,120,0.6)';
      c.beginPath();
      c.arc(p.x * kO + dx - r * 2.2, p.y * kO + dy, 3, 0, Math.PI * 2);
      c.fill();
    }
  });
  const kk = (d.kodKenar / 2) * kO;
  d.kodHucreleri.forEach((p, i) => {
    c.strokeStyle = bitler[i] ? '#11a84a' : 'rgba(40,110,255,0.5)';
    c.lineWidth = 1.5;
    c.strokeRect(p.x * kO + kodKayma[i][0] - kk - 1, p.y * kO + kodKayma[i][1] - kk - 1, 2 * kk + 2, 2 * kk + 2);
  });
  return cv;
}
