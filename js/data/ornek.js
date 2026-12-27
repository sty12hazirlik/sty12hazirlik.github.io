// Yerel mod için örnek veri. Gerçek öğrenci bilgisi DEĞİLDİR; adlar ve netler uydurmadır.
// Şifreler yalnız yerel deneme içindir (gerçek sunucuda hoca hesap açar).
import { rng, isoTarih, gunEkle, haftaBasi, bugun, SIKLAR } from "../core/util.js";

export const ORNEK_SIFRE = "123456";

// Gerçek kazanım listesi gelene kadar kullanılan küçük örnek liste
export const ORNEK_KAZANIM = [
  ["tr", "Sözcükte anlam", null], ["tr", "Cümlede anlam", null], ["tr", "Paragrafta ana düşünce", null], ["tr", "Paragrafta yardımcı düşünce", null],
  ["tr", "Paragraf yapısı", null], ["tr", "Ses bilgisi", null], ["tr", "Yazım kuralları", null], ["tr", "Noktalama", null],
  ["tr", "Sözcük türleri", null], ["tr", "Fiilimsi", null], ["tr", "Cümle ögeleri", null], ["tr", "Anlatım bozukluğu", null],
  ["mat", "Temel kavramlar", null], ["mat", "Sayı basamakları", null], ["mat", "Bölünebilme", null], ["mat", "EBOB-EKOK", null],
  ["mat", "Rasyonel sayılar", null], ["mat", "Üslü sayılar", null], ["mat", "Köklü sayılar", null], ["mat", "Problemler", null],
  ["mat", "Kümeler", null], ["mat", "Fonksiyonlar", null], ["mat", "Olasılık", null], ["mat", "Veri ve grafik", null],
].map(([ders, konu], i) => ({ id: `ornek-${ders}-${String(i + 1).padStart(2, "0")}`, sinav: "TYT", ders, sinif: 9, konu, alt: null, sira: i + 1, alan: "ortak", ornek: true }));

const OGRENCILER = [
  ["Ahmet", "SAY", 0.62], ["Mehmet", "SAY", 0.55], ["Yusuf", "SAY", 0.7], ["Ömer", "SAY", 0.48], ["Emre", "SAY", 0.58],
  ["Mustafa", "EA", 0.6], ["Burak", "EA", 0.5], ["Furkan", "EA", 0.66],
];
const ascii = s => s.toLocaleLowerCase("tr").replace(/ö/g, "o").replace(/ü/g, "u").replace(/ş/g, "s").replace(/ç/g, "c").replace(/ğ/g, "g").replace(/ı/g, "i");

export function ornekVeri() {
  const R = rng(20261130);
  const pick = a => a[Math.floor(R() * a.length)];
  const kullanici = [
    { id: "u-hoca", rol: "hoca", ad: "Hoca", kullanici_adi: "hoca", sifre: ORNEK_SIFRE, alan: null, sinif: null, hedef: null, aktif: true, veli_onay: true },
    { id: "u-mesul", rol: "mesul", ad: "Eğitim Mesulü", kullanici_adi: "mesul", sifre: ORNEK_SIFRE, alan: null, sinif: null, hedef: null, aktif: true, veli_onay: true },
    ...OGRENCILER.map(([ad, alan, guc]) => ({ id: "u-" + ascii(ad), rol: "ogrenci", ad, kullanici_adi: ascii(ad), sifre: ORNEK_SIFRE, alan, sinif: 11,
      hedef: { tyt_net: alan === "SAY" ? 85 : 80, ayt_net: alan === "SAY" ? 50 : 55, bolum: alan === "SAY" ? "Bilgisayar Mühendisliği" : "Hukuk", obp: 85 }, aktif: true, veli_onay: true, _guc: guc })),
  ];
  const ogrenciler = kullanici.filter(k => k.rol === "ogrenci");

  // Öğrencinin kazanıma göre yeteneği (bazı konular zayıf)
  const yet = {};
  for (const o of ogrenciler) { yet[o.id] = {}; for (const k of ORNEK_KAZANIM) yet[o.id][k.id] = Math.max(0.15, Math.min(0.95, o._guc + (R() - 0.5) * 0.6)); }

  // Denemeler: son 8 Pazar, Türkçe/Matematik dönüşümlü, + bu Pazar açık deneme
  const buPazar = gunEkle(haftaBasi(), 6);
  const trK = ORNEK_KAZANIM.filter(k => k.ders === "tr"), matK = ORNEK_KAZANIM.filter(k => k.ders === "mat");
  const deneme = [];
  for (let w = 8; w >= 0; w--) {
    const tur = w % 2 ? "tyt-tr" : "tyt-mat", ks = tur === "tyt-tr" ? trK : matK, ders = tur === "tyt-tr" ? "tr" : "mat";
    const sorular = Array.from({ length: 40 }, (_, i) => ({ no: i + 1, ders, ans: pick(SIKLAR), kazanim_id: ks[Math.floor(i * ks.length / 40)].id }));
    const hafta = 9 - w;
    deneme.push({ id: "d-" + hafta, ad: (tur === "tyt-tr" ? "TYT Türkçe" : "TYT Matematik") + " · " + hafta + ". hafta", yayin: "Örnek Yayın", tur,
      tarih: gunEkle(buPazar, -7 * w), sinif: 11, yontem: w === 0 ? "ikisi" : "ogrenci", durum: w === 0 ? "acik" : "kapali", sorular, ornek: true });
  }

  const deneme_cevap = [], defter = [];
  let did = 0;
  for (const dn of deneme.filter(d => d.durum === "kapali")) {
    const ilerleme = (Number(dn.id.slice(2)) - 1) * 0.015;
    for (const o of ogrenciler) {
      const cevaplar = {};
      for (const s of dn.sorular) {
        const p = Math.min(0.97, yet[o.id][s.kazanim_id] + ilerleme), r = R();
        cevaplar[s.no] = r < p ? s.ans : r < p + (1 - p) * 0.35 ? null : pick(SIKLAR.filter(x => x !== s.ans));
      }
      deneme_cevap.push({ deneme_id: dn.id, ogrenci_id: o.id, cevaplar, kaynak: "ogrenci", onayli: true, zaman: dn.tarih + "T11:30:00" });
      for (const s of dn.sorular) {
        if (cevaplar[s.no] === s.ans) continue;
        const yas = (new Date(bugun()) - new Date(dn.tarih)) / 86400000;
        const r = R();
        const durum = yas > 35 ? (r < 0.5 ? "kalici" : r < 0.8 ? "anladim" : "cozemedim") : yas > 14 ? (r < 0.4 ? "anladim" : r < 0.6 ? "soruldu" : r < 0.8 ? "cozemedim" : "yeniden") : (r < 0.6 ? "yeniden" : r < 0.85 ? "cozemedim" : "anladim");
        defter.push({ id: "f-" + (++did), ogrenci_id: o.id, kaynak: "deneme", deneme_id: dn.id, no: s.no, ders: s.ders, kazanim_id: s.kazanim_id, durum,
          neden: durum === "yeniden" ? null : pick(["bilgi", "islem", "dikkat", "bilgi", "yorum", "sure"]), dogru: s.ans, gorsel_yol: `ornek:${s.kazanim_id}:${s.no}`, not: "",
          olusturma: dn.tarih + "T12:00:00", guncelleme: dn.tarih + "T12:00:00", soruldu_tarih: null, anladim_tarih: null });
      }
    }
  }
  // Fotoğrafla eklenmiş birkaç soru
  for (const o of ogrenciler) for (let i = 0; i < 3; i++) {
    const k = pick(ORNEK_KAZANIM), t = gunEkle(bugun(), -Math.floor(R() * 10));
    defter.push({ id: "f-" + (++did), ogrenci_id: o.id, kaynak: "foto", deneme_id: null, no: null, ders: k.ders, kazanim_id: k.id, durum: "cozemedim",
      neden: null, dogru: pick(SIKLAR), gorsel_yol: `ornek:${k.id}:F${i + 1}`, not: "Kaynak kitap", olusturma: t + "T20:00:00", guncelleme: t + "T20:00:00", soruldu_tarih: null, anladim_tarih: null });
  }

  // Günlük takip: son 21 gün
  const gunluk = [];
  for (let i = 1; i <= 21; i++) {
    const t = gunEkle(bugun(), -i), g = new Date(t).getDay();
    if (g === 0 || g === 6) continue;
    for (const o of ogrenciler) gunluk.push({ ogrenci_id: o.id, tarih: t, sabah: R() < 0.85, ogle: R() < 0.8, etut: R() < 0.9, soru_sayisi: Math.round(40 + R() * 60), ayt_soru: R() < 0.7, not: "" });
  }
  const defter_kontrol = [];
  for (let w = 1; w <= 3; w++) for (const o of ogrenciler) defter_kontrol.push({ ogrenci_id: o.id, hafta: gunEkle(haftaBasi(), -7 * w), yd: pick(["tam", "tam", "eksik"]), ak: pick(["tam", "eksik", "yok"]) });

  // Okul notları (1. dönem yazılıları)
  const okul_not = []; let nid = 0;
  for (const o of ogrenciler) {
    const dersler = o.alan === "SAY" ? ["mat", "fiz", "kim", "bio", "edb", "tar"] : ["mat", "edb", "tar", "cog", "fiz"];
    for (const d of dersler) {
      okul_not.push({ id: "n-" + (++nid), ogrenci_id: o.id, ders: d, donem: 1, tur: "yazili", sira: 1, puan: Math.round(Math.min(100, 45 + o._guc * 60 + (R() - 0.5) * 30)), tarih: gunEkle(bugun(), -30 - Math.floor(R() * 10)) });
      okul_not.push({ id: "n-" + (++nid), ogrenci_id: o.id, ders: d, donem: 1, tur: "performans", sira: 1, puan: Math.round(Math.min(100, 70 + R() * 30)), tarih: gunEkle(bugun(), -20) });
    }
  }
  const yazili_takvim = [
    { id: "y-1", sinif: 11, ders: "mat", tarih: gunEkle(bugun(), 4), konu: "Trigonometri" },
    { id: "y-2", sinif: 11, ders: "fiz", tarih: gunEkle(bugun(), 7), konu: "Kuvvet ve hareket" },
    { id: "y-3", sinif: 11, ders: "edb", tarih: gunEkle(bugun(), 9), konu: "Tanzimat edebiyatı" },
    { id: "y-4", sinif: 11, ders: "tar", tarih: gunEkle(bugun(), 12), konu: "Osmanlı'da değişim" },
  ];
  const soz = ogrenciler.map(o => ({ ogrenci_id: o.id, hafta: haftaBasi(), hedef_metin: "Her akşam 15 AYT sorusu", tutuldu: null }));
  const moral = [];
  for (let i = 1; i <= 14; i += 3) for (const o of ogrenciler) moral.push({ ogrenci_id: o.id, tarih: gunEkle(bugun(), -i), puan: 2 + Math.floor(R() * 4), not: "" });
  const bildirim = [{ id: "b-1", alici_id: "*", baslik: "Pazar denemesi", metin: "Bu Pazar 10:00'da TYT Türkçe denemesi var. Kitapçığı Cumartesi alın.", tarih: bugun() + "T09:00:00", okundu_ids: [] }];
  const video = [
    { id: "v-1", ders: "mat", kazanim_id: "ornek-mat-15", baslik: "Bölünebilme kuralları", url: "https://www.youtube.com/results?search_query=b%C3%B6l%C3%BCnebilme+kurallar%C4%B1+tyt", kanal: "YouTube araması" },
    { id: "v-2", ders: "tr", kazanim_id: "ornek-tr-03", baslik: "Paragrafta ana düşünce", url: "https://www.youtube.com/results?search_query=paragrafta+ana+d%C3%BC%C5%9F%C3%BCnce+tyt", kanal: "YouTube araması" },
  ];
  for (const k of kullanici) delete k._guc;
  return { kullanici, deneme, deneme_cevap, deneme_gorsel: [], defter, gunluk, defter_kontrol, okul_not, yazili_takvim, soz, moral, bildirim, video,
    ...soruBankasiVerisi(), ayar: { sinif_duzeyi: 11, deneme_saati: "10:00" } };
}

// Soru bankası tabloları (eski yerel veritabanına da sonradan eklenir)
export function soruBankasiVerisi() {
  const soru = [], soru_anahtar = {};
  for (const { cevap, ...s } of ornekSorular()) { soru.push(s); soru_anahtar[s.id] = cevap; }
  return { soru, soru_anahtar, odev: [], odev_ogrenci: [] };
}

// Soru bankası örneği: ÖSYM çıkmış soru sayfası (MEB'in herkese açık sayfa resmi) üzerinde kutular.
// Kutular ve cevaplar yerel deneme içindir; ilk sorunun cevabı (B) gerçektir, diğerleri temsilîdir.
const SAYFA = n => `https://ogm-small-cdn.eba.gov.tr/ogm-test-images/6abbe07510f5ec2735b6cda6/pages/${n}.webp`;
export function ornekSorular() {
  const satir = (id, sayfa, kutu, sira, konu, kazanim_id, cevap, ek = {}) => ({
    id, kaynak: "osym-cikmis", sinav: "AYT", ders: "mat", konu, kitap: "AYT Matematik Çıkmış Sorular (örnek)", sira,
    sayfa_url: SAYFA(sayfa), kutu, w: 1276, h: 1800, secenek: 5, video: null, kazanim_id, yil: null, cevap, ...ek,
  });
  const sol = { sol: 4.886, gen: 44.814 }, sag = { sol: 49.5, gen: 46 };
  // zorluk: 1 kolay · 2 orta · 3 zor · null girilmemiş (süzgeç ve deneme oluşturmayı denemek için)
  const temel = [
    satir("6abbe95f10f5ec2735b6ee1c", 11, { ...sol, ust: 12.737, yuk: 23.667 }, 1, "Temel Kavramlar", "mat-mat-9-1-4", "B", { yil: 2018, zorluk: 1, video: "https://www.youtube.com/results?search_query=ayt+temel+kavramlar+%C3%A7%C4%B1km%C4%B1%C5%9F+soru" }),
    satir("ornek-soru-02", 11, { ...sol, ust: 45.8, yuk: 34.5 }, 2, "Temel Kavramlar", "mat-mat-9-1-4", "D", { yil: 2018, zorluk: 2 }),
    satir("ornek-soru-03", 11, { ...sag, ust: 8.2, yuk: 49 }, 3, "Temel Kavramlar", "mat-mat-9-1-3", "A", { yil: 2018, zorluk: 3 }),
    satir("ornek-soru-04", 11, { ...sag, ust: 61.8, yuk: 25 }, 4, "Temel Kavramlar", "mat-mat-9-1-3", "E", { yil: 2019, zorluk: 2 }),
    satir("ornek-soru-05", 12, { ...sol, ust: 7.6, yuk: 27 }, 5, "Sayı Basamakları", "mat-mat-9-1-1", "C", { yil: 2019, zorluk: 1 }),
    satir("ornek-soru-06", 12, { ...sol, ust: 45.3, yuk: 41 }, 6, "Sayı Basamakları", "mat-mat-9-1-1", "B", { yil: 2019, secenek: 4, zorluk: 3 }),
    satir("ornek-soru-07", 12, { ...sag, ust: 7.6, yuk: 27 }, 7, "Sayı Basamakları", null, "A", { yil: 2019, zorluk: null }),
    satir("ornek-soru-08", 12, { ...sag, ust: 51.2, yuk: 26.5 }, 8, "Sayı Basamakları", "mat-mat-9-1-1", "D", { yil: 2019, zorluk: 2 }),
  ];
  // Örnek kazanımlara (ornek-mat-13…24) bağlı temsilî tarama soruları: örnek denemelerdeki zayıf
  // kazanımlar soru bankasında karşılık bulsun ("Zayıflığa göre ödev" denenebilsin). Görseller yukarıdakilerin tekrarı.
  const kutular = temel.map(s => [s.sayfa_url.match(/(\d+)\.webp$/)[1], s.kutu]);
  const tarama = ORNEK_KAZANIM.filter(k => k.ders === "mat").flatMap((k, i) => [0, 1].map(j => {
    const [sayfa, kutu] = kutular[(i * 2 + j) % kutular.length];
    return satir(`ornek-tarama-${k.id}-${j + 1}`, sayfa, kutu, i * 2 + j + 1, k.konu, k.id, SIKLAR[(i + j * 2) % 5],
      { kaynak: "mebi-tarama", sinav: "TYT", kitap: "MEB tarama testi (örnek)", zorluk: [1, 2, 3, 2, null][(i + j) % 5] });
  }));
  return [...temel, ...tarama];
}

// Örnek soru görseli (gerçek yayın sorusu DEĞİL): konu adı ve uydurma şıklarla çizilir.
export function ornekSoruGorseli(kazanimAdi, etiket) {
  const c = document.createElement("canvas"); c.width = 900; c.height = 420;
  const x = c.getContext("2d");
  x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
  x.fillStyle = "#111"; x.font = "600 30px Arial, sans-serif"; x.fillText(String(etiket).replace(/^F/, "Foto ") + ".", 30, 56);
  x.font = "26px Arial, sans-serif"; x.fillStyle = "#222";
  x.fillText("Örnek soru · " + kazanimAdi, 90, 56);
  x.fillStyle = "#555"; x.font = "22px Arial, sans-serif";
  ["Bu görsel yerel deneme modunda üretilmiş", "temsilî bir sorudur. Gerçek uygulamada", "burada kesilen soru resmi görünür."].forEach((t, i) => x.fillText(t, 90, 120 + i * 36));
  SIKLAR.forEach((s, i) => { x.fillStyle = "#111"; x.font = "600 24px Arial, sans-serif"; x.fillText(s + ")", 90 + i * 150, 330); x.font = "24px Arial, sans-serif"; x.fillText(String(10 + i * 7), 125 + i * 150, 330); });
  return c.toDataURL("image/jpeg", 0.8);
}
