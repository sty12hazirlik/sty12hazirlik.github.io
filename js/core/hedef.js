// Hedef merdiveni: bölüm → ders ders net hedefi → aylık ara hedef → "plandasın / gerideysin".
// Puan–net ilişkisi her yıl değişir; hazır hedefler 2025 taban puanlarına göre KABA tahmindir,
// hoca öğrenci başına düzeltebilir (kullanici.hedef.dersler).

// Sınavdaki bloklar: hangi dersler, kaç soru
export const BLOKLAR = {
  "tyt-tr":  { ad: "TYT Türkçe",  sinav: "TYT", dersler: ["tr"], soru: 40 },
  "tyt-sos": { ad: "TYT Sosyal",  sinav: "TYT", dersler: ["tar", "cog", "fel", "din"], soru: 20 },
  "tyt-mat": { ad: "TYT Matematik", sinav: "TYT", dersler: ["mat", "geo"], soru: 40 },
  "tyt-fen": { ad: "TYT Fen",     sinav: "TYT", dersler: ["fiz", "kim", "bio"], soru: 20 },
  "ayt-mat": { ad: "AYT Matematik", sinav: "AYT", dersler: ["mat", "geo"], soru: 40, alan: ["SAY", "EA"] },
  "ayt-fiz": { ad: "AYT Fizik",   sinav: "AYT", dersler: ["fiz"], soru: 14, alan: ["SAY"] },
  "ayt-kim": { ad: "AYT Kimya",   sinav: "AYT", dersler: ["kim"], soru: 13, alan: ["SAY"] },
  "ayt-bio": { ad: "AYT Biyoloji", sinav: "AYT", dersler: ["bio"], soru: 13, alan: ["SAY"] },
  "ayt-edb": { ad: "AYT Edebiyat", sinav: "AYT", dersler: ["edb"], soru: 24, alan: ["EA"] },
  "ayt-tar": { ad: "AYT Tarih-1", sinav: "AYT", dersler: ["tar"], soru: 10, alan: ["EA"] },
  "ayt-cog": { ad: "AYT Coğrafya-1", sinav: "AYT", dersler: ["cog"], soru: 6, alan: ["EA"] },
};
export const bloklar = alan => Object.entries(BLOKLAR).filter(([, b]) => !b.alan || b.alan.includes(alan)).map(([k, b]) => ({ k, ...b }));

// Hazır hedefler (2025 tabanlarına göre kaba; hoca düzeltebilir)
export const HAZIR = [
  { id: "tip-ust", ad: "Tıp (üst sıra devlet)", alan: "SAY", puan: 520, obp: 90,
    dersler: { "tyt-tr": 36, "tyt-sos": 17, "tyt-mat": 37, "tyt-fen": 18, "ayt-mat": 36, "ayt-fiz": 13, "ayt-kim": 12, "ayt-bio": 12 } },
  { id: "tip", ad: "Tıp (devlet)", alan: "SAY", puan: 500, obp: 85,
    dersler: { "tyt-tr": 34, "tyt-sos": 15, "tyt-mat": 34, "tyt-fen": 17, "ayt-mat": 32, "ayt-fiz": 12, "ayt-kim": 12, "ayt-bio": 12 } },
  { id: "dis-ecz", ad: "Diş hekimliği / Eczacılık", alan: "SAY", puan: 470, obp: 85,
    dersler: { "tyt-tr": 32, "tyt-sos": 14, "tyt-mat": 32, "tyt-fen": 16, "ayt-mat": 28, "ayt-fiz": 10, "ayt-kim": 10, "ayt-bio": 11 } },
  { id: "muh", ad: "Mühendislik (iyi üniversite)", alan: "SAY", puan: 440, obp: 80,
    dersler: { "tyt-tr": 30, "tyt-sos": 12, "tyt-mat": 30, "tyt-fen": 13, "ayt-mat": 27, "ayt-fiz": 9, "ayt-kim": 8, "ayt-bio": 6 } },
  { id: "hukuk", ad: "Hukuk (iyi üniversite)", alan: "EA", puan: 430, obp: 85,
    dersler: { "tyt-tr": 34, "tyt-sos": 16, "tyt-mat": 32, "tyt-fen": 12, "ayt-mat": 30, "ayt-edb": 20, "ayt-tar": 8, "ayt-cog": 5 } },
  { id: "ea-iyi", ad: "Psikoloji / İşletme / Öğretmenlik", alan: "EA", puan: 380, obp: 80,
    dersler: { "tyt-tr": 30, "tyt-sos": 14, "tyt-mat": 26, "tyt-fen": 10, "ayt-mat": 24, "ayt-edb": 17, "ayt-tar": 7, "ayt-cog": 4 } },
];

// Hedefin blok netleri. Eski kayıtlar (yalnız tyt_net/ayt_net) soru sayısına göre orantılanır.
export function hedefDersler(hedef, alan) {
  if (!hedef) return {};
  if (hedef.dersler && Object.keys(hedef.dersler).length) return hedef.dersler;
  const out = {};
  for (const b of bloklar(alan)) {
    const toplam = b.sinav === "TYT" ? hedef.tyt_net : hedef.ayt_net;
    if (toplam) out[b.k] = Math.round(toplam * b.soru / (b.sinav === "TYT" ? 120 : 80) * 10) / 10;
  }
  return out;
}

// Denemelerden blok başına güncel net tahmini (tam blok ölçeğinde: doğru oranı × blok soru sayısı).
// Son `gun` gün; en az `enAz` soru görülmüş bloklar. Dönüş: {blok: {net, soru, deneme}}
export function blokNetleri(denemeler, cevaplar, { gun = 60, enAz = 8, bugun = new Date() } = {}) {
  const dm = Object.fromEntries(denemeler.map(d => [d.id, d]));
  const kayitlar = [];
  for (const c of cevaplar) {
    const d = dm[c.deneme_id];
    if (!d || c.onayli === false || !d.sorular) continue;
    kayitlar.push({ id: d.id, tarih: d.tarih, bloklar: soruBloklari(d.sorular.map(s => ({ ders: s.ders, sinav: denemeSinavi(d.tur), ans: s.ans, v: c.cevaplar ? c.cevaplar[String(s.no)] : null }))) });
  }
  return kayitBlokNetleri(kayitlar, { gun, enAz, bugun });
}

// Kâğıt denemenin türünden sınav: "ayt-…" → AYT, gerisi TYT
export const denemeSinavi = tur => String(tur || "").startsWith("ayt") ? "AYT" : "TYT";
// Sınav + ders → blok anahtarı ("TYT" + "geo" → "tyt-mat"); yoksa null
export function blokAnahtari(sinav, ders) {
  const b = Object.entries(BLOKLAR).find(([, x]) => x.sinav === sinav && x.dersler.includes(ders));
  return b ? b[0] : null;
}
// Soru soru sonuçtan blok sayımları: sorular [{ders, sinav, ans, v (öğrencinin cevabı)}] → {blok: {d, y, b, soru}}
// Anahtarı olmayan soru sayılmaz.
export function soruBloklari(sorular) {
  const out = {};
  for (const s of sorular) {
    if (!s.ans) continue;
    const k = blokAnahtari(s.sinav, s.ders); if (!k) continue;
    const r = out[k] || (out[k] = { d: 0, y: 0, b: 0, soru: 0 });
    r.soru++;
    if (!s.v) r.b++; else if (s.v === s.ans) r.d++; else r.y++;
  }
  return out;
}
// Deneme kayıtlarından (kâğıt ya da uygulama içi) blok netleri: kayitlar [{id, tarih, bloklar: {blok: {d, y, soru}}}]
// Tam blok ölçeğinde: (d − y/4) / soru × blok soru sayısı. Son `gun` gün; en az `enAz` soru görülmüş bloklar.
export function kayitBlokNetleri(kayitlar, { gun = 60, enAz = 8, bugun = new Date() } = {}) {
  const sinir = new Date(bugun.getTime() - gun * 864e5).toISOString().slice(0, 10);
  const top = {};
  for (const x of kayitlar) {
    if ((x.tarih || "") < sinir || !x.bloklar) continue;
    for (const [k, b] of Object.entries(x.bloklar)) {
      if (!BLOKLAR[k] || !b || !b.soru) continue;
      const r = top[k] || (top[k] = { d: 0, y: 0, soru: 0, denemeler: new Set() });
      r.d += b.d || 0; r.y += b.y || 0; r.soru += b.soru; r.denemeler.add(x.id);
      if ((x.tarih || "") > (r.son || "")) r.son = x.tarih;
    }
  }
  const out = {};
  for (const [k, r] of Object.entries(top)) {
    if (r.soru < enAz) continue;
    out[k] = { net: Math.max(0, (r.d - r.y / 4) / r.soru * BLOKLAR[k].soru), soru: r.soru, deneme: r.denemeler.size, son: r.son || null };
  }
  return out;
}

// Dış (yayın) denemelerinden blok netleri: son `gun` gündeki denemelerin blok netlerinin ortalaması.
// Dönüş: {blok: {net, soru (blok soru × deneme), deneme, son (en yeni tarih)}}
// Öğrencinin hiç girmediği blok (D ve Y boş) sayılmaz.
export function disDenemeBlokNetleri(disDenemeler, { gun = 60, bugun = new Date() } = {}) {
  const sinir = new Date(bugun.getTime() - gun * 864e5).toISOString().slice(0, 10);
  const top = {};
  for (const x of disDenemeler || []) {
    if ((x.tarih || "") < sinir || !x.bloklar) continue;
    for (const [k, r] of Object.entries(x.bloklar)) {
      if (!BLOKLAR[k] || !r || (r.d == null && r.y == null)) continue;
      const d = Number(r.d) || 0, y = Number(r.y) || 0;
      const t = top[k] || (top[k] = { net: 0, n: 0, son: "" });
      t.net += d - y / 4; t.n++;
      if ((x.tarih || "") > t.son) t.son = x.tarih;
    }
  }
  const out = {};
  for (const [k, t] of Object.entries(top)) out[k] = { net: Math.max(0, t.net / t.n), soru: BLOKLAR[k].soru * t.n, deneme: t.n, son: t.son || null };
  return out;
}
export { disDenemeBlokNetleri as dışDenemeBlokNetleri };

// Dış deneme türleri ve blokları (AYT: türün alanının blokları)
export const DIS_TURLER = { "tyt": "TYT", "ayt-say": "AYT Sayısal", "ayt-ea": "AYT Eşit Ağırlık" };
export const disTurAdi = t => DIS_TURLER[t] || t;
export const disBloklari = tur => tur === "tyt" ? bloklar("SAY").filter(b => b.sinav === "TYT") : bloklar(tur === "ayt-ea" ? "EA" : "SAY").filter(b => b.sinav === "AYT");
// Türkiye sıralaması yüzdesi: 1.250 / 50.000 → "ilk %2,5"
export function ilkYuzde(siralama, katilimci) {
  const s = Number(siralama), k = Number(katilimci);
  if (!s || !k || s > k) return "";
  const p = s / k * 100, r = p < 1 ? Math.round(p * 100) / 100 : p < 10 ? Math.round(p * 10) / 10 : Math.round(p);
  return "ilk %" + Math.max(r, 0.01).toLocaleString("tr-TR");
}

// Uygulama içi (blokNetleri) ve dış deneme (disDenemeBlokNetleri) netlerini birleştirir.
// Biri belirgin biçimde daha yeniyse (≥ `yeniGun` gün) o alınır; değilse soru sayısıyla ağırlıklı ortalama
// (büyük örneklem daha çok söz sahibi). Dönüş: {blok: {net, soru, deneme, son, kaynak: "ic"|"dis"|"ikisi"}}
export function birlesikBlokNetleri(ic = {}, dis = {}, { yeniGun = 21 } = {}) {
  const out = {};
  for (const k of new Set([...Object.keys(ic), ...Object.keys(dis)])) {
    const a = ic[k], b = dis[k];
    if (!a || !b) { out[k] = { ...(a || b), kaynak: a ? "ic" : "dis" }; continue; }
    const fark = a.son && b.son ? (new Date(a.son) - new Date(b.son)) / 864e5 : 0;
    if (fark >= yeniGun) { out[k] = { ...a, kaynak: "ic" }; continue; }
    if (-fark >= yeniGun) { out[k] = { ...b, kaynak: "dis" }; continue; }
    const soru = a.soru + b.soru;
    out[k] = { net: (a.net * a.soru + b.net * b.soru) / soru, soru, deneme: a.deneme + b.deneme, son: a.son > b.son ? a.son : b.son, kaynak: "ikisi" };
  }
  return out;
}

// Aylık ara hedef: başlangıç (ilk ölçüm ya da hedefin %40'ı) → hedef, YKS'den bir ay öncesine kadar doğrusal.
export const YKS_TARIHI = "2028-06-17";
export const PLAN_BASI = "2026-12-01";
function ayFarki(a, b) { const x = new Date(a), y = new Date(b); return (y.getFullYear() - x.getFullYear()) * 12 + (y.getMonth() - x.getMonth()); }
export function araHedef(hedefNet, baslangic, bugun = new Date()) {
  if (hedefNet == null) return null;
  const bas = baslangic != null ? Math.min(baslangic, hedefNet) : hedefNet * 0.4;
  const toplamAy = ayFarki(PLAN_BASI, "2028-05-01");
  const gecen = Math.max(0, Math.min(toplamAy, ayFarki(PLAN_BASI, bugun)));
  return Math.round((bas + (hedefNet - bas) * gecen / toplamAy) * 10) / 10;
}

// Blok durumu: "ileride" | "planda" | "geride" | "veri-yok"
export function blokDurumu(simdi, araNet) {
  if (simdi == null || araNet == null) return "veri-yok";
  if (simdi >= araNet + 1) return "ileride";
  if (simdi >= araNet - 1.5) return "planda";
  return "geride";
}
export const DURUM_AD = { ileride: "İleridesin", planda: "Plandasın", geride: "Geridesin", "veri-yok": "Henüz ölçülmedi" };
export const DURUM_RENK = { ileride: "g", planda: "g", geride: "b", "veri-yok": "n" };

// Kalan süre (gün) YKS'ye
// 12. sınıf hesabı (kullanici.sinif = 12) eski programla YKS 2027'ye girer (19–20 Haziran 2027)
export const YKS_2027 = "2027-06-19";
// eskiProgram: bu öğrenci sınıfın ödev/deneme düzeninde değil; kendi çalışır (Kendin çalış + Çıkmış sınavlar)
export const eskiProgram = kisi => !!kisi && Number(kisi.sinif) === 12;
// 10. sınıf (ara sınıf) YKS 2029'a girer; ÖSYM tarihi açıklanmadı, Haziran ortası varsayıldı.
export const YKS_2029 = "2029-06-16";
export const yksTarihi = kisi => eskiProgram(kisi) ? YKS_2027 : kisi && Number(kisi.sinif) === 10 ? YKS_2029 : YKS_TARIHI;
export const yksyeKalanGun = (bugun = new Date(), kisi = null) => Math.max(0, Math.ceil((new Date(yksTarihi(kisi)) - bugun) / 864e5));
