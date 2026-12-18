// Zamanlı (otomatik) işlerin tarayıcı tarafı: ayar şeması, Türkiye saati, sabah paragraf seçimi
// (elle düğme) ve kişisel ödev taslağının onayı. DOM'a, ui.js'e, api'ye dokunmaz; "bugün" parametre olarak gelir.
//
// İşlerin kendisi sunucuda, tamamen veritabanında çalışır (pg_cron + SQL fonksiyonları):
// supabase/migrations/0012–0014 (zamanli_paragraf, zamanli_cuma, zamanli_takvim, zamanli_kisisel, zamanli_calistir).
// Buradaki paragraf kuralları değişirse 0012'deki zamanli_sec / zamanli_paragraf da değişmeli.
import { gunEkle, tarihten, trTarih } from "../core/util.js";
const karistir = l => { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// ===========================================================================
// Türkiye saati (Türkiye 2016'dan beri yıl boyu UTC+3; yine de Intl ile hesaplanır)
// ===========================================================================
const TR_SAAT = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
export const haftaGunu = t => ((tarihten(t).getDay() + 6) % 7) + 1; // 1 = Pazartesi … 7 = Pazar
export function trSimdi(d = new Date()) {
  const p = Object.fromEntries(TR_SAAT.formatToParts(d).map(x => [x.type, x.value]));
  const gun = `${p.year}-${p.month}-${p.day}`;
  return { gun, saat: `${p.hour}:${p.minute}`, hg: haftaGunu(gun) };
}
export const GUN_KISA = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"]; // index: hg - 1

// ===========================================================================
// Otomatik iş ayarları (ayar tablosu). Ayar yoksa hepsi KAPALI.
// ===========================================================================
export const OTO_VARSAYILAN = {
  sabah_paragraf: { acik: false, saat: "07:00", gunler: [1, 2, 3, 4, 5, 6], kapali_gunler: [] },
  paragraf_hatirlat: { acik: false, saatler: ["07:15", "08:15"] }, // o günün paragraf testini teslim etmeyenlere (0031)
  paragraf_ozet: { acik: false, saatler: ["08:00", "09:00", "15:30"] }, // hocaya paragraf özeti, dokununca rapor (0032)
  cuma_testi_oto: { acik: false },
  takvim_oto: { acik: false },
  kisisel_odev: { acik: false, gun: 6, adet: 15 },
};
export const OTO_ANAHTARLAR = Object.keys(OTO_VARSAYILAN);
const tamSayi = (x, a, b, v) => { const n = Math.round(Number(x)); return n >= a && n <= b ? n : v; };
export function otoAyar(anahtar, deger) {
  const v = JSON.parse(JSON.stringify(OTO_VARSAYILAN[anahtar]));
  let d = deger;
  if (typeof d === "string") { try { d = JSON.parse(d); } catch { d = null; } }
  if (!d || typeof d !== "object") return v;
  const a = { ...v, ...d, acik: d.acik === true };
  if (anahtar === "sabah_paragraf") {
    a.saat = /^\d{2}:\d{2}$/.test(d.saat || "") ? d.saat : v.saat;
    a.gunler = Array.isArray(d.gunler) ? [...new Set(d.gunler.map(Number).filter(g => g >= 1 && g <= 7))].sort((x, y) => x - y) : v.gunler;
    a.kapali_gunler = Array.isArray(d.kapali_gunler) ? [...new Set(d.kapali_gunler.filter(x => /^\d{4}-\d{2}-\d{2}$/.test(String(x))))].sort() : [];
  }
  if (anahtar === "paragraf_hatirlat") {
    const s = Array.isArray(d.saatler) ? d.saatler : [];
    a.saatler = [0, 1].map(i => /^([01]\d|2[0-3]):[0-5]\d$/.test(s[i] || "") ? s[i] : v.saatler[i]);
  }
  if (anahtar === "paragraf_ozet") {
    const s = Array.isArray(d.saatler) ? d.saatler : [];
    a.saatler = [0, 1, 2].map(i => /^([01]\d|2[0-3]):[0-5]\d$/.test(s[i] || "") ? s[i] : v.saatler[i]);
  }
  if (anahtar === "kisisel_odev") { a.gun = tamSayi(d.gun, 1, 7, v.gun); a.adet = tamSayi(d.adet, 5, 40, v.adet); }
  return a;
}

// Sabah paragraf: t günü test verilir mi? → {ver, neden}
export function sabahGunu(a, t) {
  if (!a.acik) return { ver: false, neden: "Çalar saat kapalı." };
  if (a.kapali_gunler.includes(t)) return { ver: false, kapali: true, neden: "Bu gün kapatıldı." };
  if (!a.gunler.includes(haftaGunu(t))) return { ver: false, neden: "Seçili günlerden değil." };
  return { ver: true, neden: "" };
}
// Önümüzdeki n gün (bugün dahil): ayar takvimi için
export const onumuzdekiGunler = (a, t, n = 14) => Array.from({ length: n }, (_, i) => {
  const gun = gunEkle(t, i), hg = haftaGunu(gun);
  return { gun, hg, secili: a.gunler.includes(hg), kapali: a.kapali_gunler.includes(gun), ver: sabahGunu({ ...a, acik: true }, gun).ver };
});
// Geçmiş kapalı günleri at (ayar şişmesin)
export const kapaliTemizle = (a, t) => ({ ...a, kapali_gunler: a.kapali_gunler.filter(g => g >= t) });

// Zamanlı işlerin saatleri (Türkiye). Sunucu her 5 dakikada bir bakar; saat geldiyse ve o gün/hafta
// yapılmamışsa çalıştırır. SON: o saatten sonra artık yapılmaz (ör. öğlen paragraf testi anlamsız).
export const ZAMANLAR = {
  paragraf: { son: "11:00" },                 // saat: ayar.sabah_paragraf.saat
  paragraf_h1: { sure: 45 }, paragraf_h2: { sure: 45 }, // saat: ayar.paragraf_hatirlat.saatler; saatinden sonra 45 dk içinde
  cuma: { hg: 4, saat: "20:00", son: "23:59" },  // Perşembe akşamı, Cuma testi
  takvim: { hg: 1, saat: "06:00", son: "23:59" },// Pazartesi sabahı, takvime bir sonraki Pazar
  kisisel: { saat: "09:00", son: "23:59" },      // gün: ayar.kisisel_odev.gun (varsayılan Cumartesi)
  hatirlat: { saat: "19:30", son: "22:00" },     // her gün: yarın son günü olan ödev
  ozet: { hg: 1, saat: "07:30", son: "12:00" },  // Pazartesi: hocaya haftalık özet
  veli: { ayGunu: 1, saat: "08:00", son: "20:00" },// ayın 1'i: hocaya veli raporları
};

// ===========================================================================
// Sabah paragraf testi (eskiden lib/paragraf.js'te; orası buradan yeniden dışa verir)
// Test, `odev.plan = {tur: "paragraf", gun: "YYYY-MM-DD"}` ile (yedek: adı "Sabah paragraf" ile başlayan ödev) tanınır.
// Çalar saatin verdiği testte ayrıca plan.oto = true.
// ===========================================================================
export const PARAGRAF_AD = "Türkçe – Paragraf"; // TYT/AYT yazılmaz
export const PARAGRAF_ADET = 20;
const PARAGRAF_KAZ_NO = /^tyt-tr-0(1[4-9]|2[0-3])$/; // tyt-tr-014 … 023
export const paragrafKazanimi = k => !!k && k.ders === "tr" && (PARAGRAF_KAZ_NO.test(k.id) || (k.sinav === "TYT" && k.konu === "Paragraf"));
export const paragrafKazanimId = id => PARAGRAF_KAZ_NO.test(id || "");
// Türkçe sorusu dil bilgisi mi paragraf mı (KTS'de iki başlık, 12h-v53). Paragraf: TYT sözcükte anlam, cümlede anlam,
// paragraf (tyt-tr-001…023); okul (Maarif) kazanımlarında "Dil bilgisi:" ile başlamayan her şey (okuma, anlam kurma).
// Kazanımı bilinmeyen soru paragraf sayılır (Türkçe bankası çoğunlukla paragraf kitapları). → "dil" | "paragraf"
export function turkceParcasi(k) {
  if (!k) return "paragraf";
  const m = /^tyt-tr-(\d{3})$/.exec(k.id || "");
  if (m) return Number(m[1]) <= 23 ? "paragraf" : "dil";
  if (k.sinav === "TYT") return /^(paragraf|cümlede anlam|sözcükte anlam)/.test(String(k.konu || "").toLocaleLowerCase("tr-TR")) ? "paragraf" : "dil";
  return /^Dil bilgisi/i.test(k.alt || "") ? "dil" : "paragraf";
}
export const paragrafOdeviMi = o => !!o && ((o.plan && o.plan.tur === "paragraf") || /^Sabah paragraf/.test(o.ad || ""));
export const odevGunu = o => (o.plan && o.plan.gun) || String(o.olusturma || "").slice(0, 10);

// Ortak metin grupları. Banka tablosunda ortak metin kolonu YOK. Önce açık grup alanı (`ortak_grup` / `grup`);
// yoksa yayınevi sorularında sezgi: aynı kitap + aynı test (konu) + ardışık sıra + `baglam` → en çok 4 soruluk grup.
// ÖSYM soruları (her soru kendi paragrafı) tek başınadır. (lib/testOlustur.js ortakBirimler ile aynı kural.)
const GRUP_ENCOK = 4;
export function ortakGruplar(sorular) {
  const gruplar = [], tekler = [], acik = new Map(), adaylar = [];
  for (const s of sorular) {
    const a = s.ortak_grup || s.grup;
    if (a) { if (!acik.has(a)) acik.set(a, []); acik.get(a).push(s); }
    else if (s.kaynak === "yayinevi" && s.baglam) adaylar.push(s);
    else tekler.push(s);
  }
  for (const g of acik.values()) gruplar.push(g.sort((x, y) => (x.sira || 0) - (y.sira || 0)));
  adaylar.sort((x, y) => (x.kitap || "").localeCompare(y.kitap || "") || (x.konu || "").localeCompare(y.konu || "") || (x.sira || 0) - (y.sira || 0));
  let zincir = [];
  const kapat = () => { if (zincir.length > 1) gruplar.push(zincir); else tekler.push(...zincir); zincir = []; };
  for (const s of adaylar) {
    const son = zincir[zincir.length - 1];
    if (son && (son.kitap !== s.kitap || son.konu !== s.konu || (s.sira || 0) - (son.sira || 0) !== 1 || zincir.length >= GRUP_ENCOK)) kapat();
    zincir.push(s);
  }
  kapat();
  return { gruplar, tekler };
}

// havuz: paragraf kazanımlarının bütün soruları; verilen: daha önce bir ödevde verilmiş soru id'leri (Set)
// Kurallar: verilmiş soru seçilmez; ortak metin grubu ya bütün girer ya hiç (bir üyesi verilmişse grup atlanır);
// kazanımlara dengeli (her turda en az soru alınmış kazanımdan); toplam `adet`e tamamlanır.
export function paragrafSec(havuz, verilen, adet = PARAGRAF_ADET) {
  const notlar = [];
  const { gruplar, tekler } = ortakGruplar(havuz);
  const birimler = [];
  let atilan = 0;
  for (const s of tekler) if (!verilen.has(s.id)) birimler.push([s]);
  for (const g of gruplar) { if (g.some(s => verilen.has(s.id))) { atilan++; continue; } birimler.push(g); }
  if (atilan) notlar.push(`${atilan} ortak metin grubu, bir sorusu daha önce verildiği için atlandı.`);
  const kovalar = new Map();
  for (const b of karistir(birimler)) { const k = b[0].kazanim_id || "?"; if (!kovalar.has(k)) kovalar.set(k, []); kovalar.get(k).push(b); }
  const kazSay = Object.fromEntries([...kovalar.keys()].map(k => [k, 0]));
  const secilen = [];
  let n = 0, degisti = true;
  while (n < adet && degisti) {
    degisti = false;
    for (const k of karistir([...kovalar.keys()]).sort((a, b) => kazSay[a] - kazSay[b])) {
      if (n >= adet) break;
      const kova = kovalar.get(k), i = kova.findIndex(b => b.length <= adet - n);
      if (i < 0) continue;
      const [b] = kova.splice(i, 1);
      secilen.push(b); n += b.length; kazSay[k] += b.length; degisti = true;
    }
  }
  if (n < adet) notlar.unshift(`Bankada bu kazanımlardan yeni (daha önce verilmemiş) soru yetmedi: ${adet} yerine ${n} soru verildi.`);
  return { sorular: karistir(secilen).flat(), notlar, kazSay, gruplu: secilen.filter(b => b.length > 1).length };
}

// Paragraf ödevinin kaydı (elle düğme; sunucudaki zamanli_paragraf aynı biçimi yazar)
export const paragrafOdevi = (t, sorular, ogrenciIdler, { sira = 0, oto = false } = {}) => ({
  ad: `Sabah paragraf – ${trTarih(t)}${sira ? ` (${sira + 1})` : ""}`,
  aciklama: `${PARAGRAF_AD} · ${sorular.length} soru. Oku, işaretle; yanlış ve boşların soru defterine düşer.`,
  soru_idler: sorular.map(s => s.id), son_tarih: t, durum: "acik", plan: { tur: "paragraf", gun: t, ...(oto ? { oto: true } : {}) },
  ogrenci_idler: ogrenciIdler,
});

// ===========================================================================
// Haftalık kişisel ödev TASLAĞI (sunucu yazar: odev.durum = "taslak", plan.tur = "kisisel",
// öğrenci plan.ogrenci_idler'de, odev_ogrenci satırı YOK). Hoca onaylayınca: api.odevKaydet(kisiselOnayKaydi(o)).
// ===========================================================================
export const kisiselTaslakMi = o => !!o && o.durum === "taslak" && !!o.plan && o.plan.tur === "kisisel";
export const kisiselOnayKaydi = (o, son_tarih = null) => ({
  id: o.id, durum: "acik", son_tarih: son_tarih || o.son_tarih || null,
  plan: { ...o.plan, taslak: false, onay: new Date().toISOString() }, ogrenci_idler: (o.plan && o.plan.ogrenci_idler) || [],
});
