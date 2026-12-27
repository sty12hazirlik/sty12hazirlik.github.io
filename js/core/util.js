// Ortak yardımcılar: kaçış, sayı biçimi, tarih, ders adları.

export const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const f1 = x => x == null || isNaN(x) ? "–" : (Math.round(x * 10) / 10).toLocaleString("tr-TR");
export const yuzde = x => x == null || isNaN(x) ? "–" : "%" + Math.round(x * 100);
export const SIKLAR = ["A", "B", "C", "D", "E"];

// Sabit tohumlu rastgele sayı (örnek veriler her seferinde aynı çıksın)
export function rng(seed) {
  return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

export function yeniId(on = "") {
  if (crypto.randomUUID) return on + crypto.randomUUID();
  return on + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

// ---- Tarih (yerel saat, ISO YYYY-MM-DD) ----
const iki = n => String(n).padStart(2, "0");
export const isoTarih = d => d.getFullYear() + "-" + iki(d.getMonth() + 1) + "-" + iki(d.getDate());
export const bugun = () => isoTarih(new Date());
// Son günden sonra teslim: sunucunun yazdığı teslim saati (internet geç gelse de) son günü geçtiyse geç sayılır
export const gecTeslim = (teslim, son) => !!(teslim && son && isoTarih(new Date(teslim)) > String(son).slice(0, 10));
export const tarihten = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
export const gunEkle = (s, n) => { const d = tarihten(s); d.setDate(d.getDate() + n); return isoTarih(d); };
// Haftanın Pazartesi günü
export const haftaBasi = (s = bugun()) => { const d = tarihten(s); const g = (d.getDay() + 6) % 7; d.setDate(d.getDate() - g); return isoTarih(d); };
export const GUNLER = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"];
export const AYLAR = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
export const gunAdi = s => GUNLER[(tarihten(s).getDay() + 6) % 7];
// Zaman damgası (ör. "2026-12-02T22:30:00Z") Türkiye saatine göre güne çevrilir; düz tarih olduğu gibi
export const trTarih = (s, yil = false) => { if (!s) return "–"; const d = String(s).length > 10 && String(s).includes("T") ? new Date(s) : tarihten(String(s).slice(0, 10)); return d.getDate() + " " + AYLAR[d.getMonth()] + (yil ? " " + d.getFullYear() : ""); };
export const gunFarki = (a, b) => Math.round((tarihten(b) - tarihten(a)) / 86400000);

// ---- Dersler ----
export const DERSLER = {
  tr: { ad: "Türkçe", kisa: "TR" },
  mat: { ad: "Matematik", kisa: "MAT" },
  geo: { ad: "Geometri", kisa: "GEO" },
  fiz: { ad: "Fizik", kisa: "FİZ" },
  kim: { ad: "Kimya", kisa: "KİM" },
  bio: { ad: "Biyoloji", kisa: "BİY" },
  tar: { ad: "Tarih", kisa: "TAR" },
  cog: { ad: "Coğrafya", kisa: "COĞ" },
  fel: { ad: "Felsefe", kisa: "FEL" },
  din: { ad: "Din Kültürü", kisa: "DİN" },
  edb: { ad: "Edebiyat", kisa: "EDB" },
};
export const dersAdi = k => (DERSLER[k] && DERSLER[k].ad) || k || "–";

// Akşam etüdü (okul dersleri) — SPEC 3. bölüm
export const ETUT = {
  SAY: ["mat", "fiz", "kim", "bio", "soru"],
  EA: ["mat", "edb", "tar", "cog", "soru"],
};
export const OKUL_DERSLERI = { SAY: ["mat", "fiz", "kim", "bio", "edb", "tar", "cog"], EA: ["mat", "edb", "tar", "cog", "fiz", "kim", "bio"] };

export const DENEME_TURLERI = {
  "tyt": { ad: "TYT (tam)", hedefSoru: 120 },
  "tyt-tr": { ad: "TYT Türkçe", hedefSoru: 40 },
  "tyt-mat": { ad: "TYT Matematik", hedefSoru: 40 },
  "tyt-karma": { ad: "TYT Karma", hedefSoru: 40 },
  "ayt-say": { ad: "AYT Sayısal", hedefSoru: 80 },
  "ayt-ea": { ad: "AYT Eşit Ağırlık", hedefSoru: 80 },
  "ayt-tarama": { ad: "AYT Tarama", hedefSoru: 40 },
  "brans": { ad: "Branş denemesi", hedefSoru: 20 },
};
export const YONTEMLER = { ogrenci: "Öğrenci girer", kamera: "Hoca kamerayla okutur", ikisi: "İkisi de" };

export const DURUMLAR = {
  yeniden: { ad: "Yeniden çöz", renk: "a" },
  cozemedim: { ad: "Çözemedim", renk: "b" },
  soruldu: { ad: "Öğretmene soruldu", renk: "m" },
  anladim: { ad: "Anladım ✓", renk: "g" },
  kalici: { ad: "Kalıcı ✓✓", renk: "g" },
};
export const NEDENLER = { bilgi: "Konu eksiği", islem: "İşlem hatası", dikkat: "Dikkat", sure: "Süre yetmedi", yorum: "Soruyu yanlış anladım" };

export function sirala(dizi, anahtar, ters = false) {
  const f = typeof anahtar === "function" ? anahtar : x => x[anahtar];
  return [...dizi].sort((a, b) => { const x = f(a), y = f(b); return (x < y ? -1 : x > y ? 1 : 0) * (ters ? -1 : 1); });
}
export const grupla = (dizi, f) => dizi.reduce((m, x) => { const k = f(x); (m[k] = m[k] || []).push(x); return m; }, {});
