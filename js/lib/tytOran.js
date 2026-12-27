// TYT denemesinde konu oranları (12h-v77): ÖSYM'nin 2018–2026 TYT'lerinde Türkçe, Matematik ve Geometri'de
// hangi kazanımdan kaç soru geldiği; Fen ve Sosyal'inki aşağıda SAYIM_FEN_SOSYAL (docs/maarif/tyt-siklik.md ile aynı sayım, 22 Aralık 2026'da bankadan alındı).
// Yeni yılın soruları bankaya girince sayım yenilenir: kaynak 'osym-cikmis', sınav TYT, kaldırılanlar hariç, kazanim_id başına adet.
// Yalnız sayı durur, soru içeriği yok. Dosya SAF: testOlustur.js'e ağırlık verir, DOM'a dokunmaz.
const SAYIM = (
  "geo-mat-10-1-2:1 geo-mat-10-1-3:1 geo-mat-10-6-1:3 geo-mat-11-2-1:3 geo-mat-11-2-2:1 geo-mat-11-2-4:8 geo-mat-11-2-5:18 geo-mat-12-3-3:18 " +
  "geo-mat-9-3-1:18 geo-mat-9-4-5:17 mat-mat-10-3-1:5 mat-mat-10-3-3:11 mat-mat-10-4-1:3 mat-mat-10-5-1:13 mat-mat-11-3-7-2:3 mat-mat-11-3-8:4 " +
  "mat-mat-12-1-4:1 mat-mat-9-1-1:19 mat-mat-9-1-2:10 mat-mat-9-1-3:32 mat-mat-9-1-4:7 mat-mat-9-2-1:1 mat-mat-9-2-2:10 mat-mat-9-2-3:101 mat-mat-9-5-1:7 " +
  "mat-mat-9-5-3:6 mat-mat-9-6-1:17 mat-mat-9-7-2:9 tyt-tr-001:9 tyt-tr-002:8 tyt-tr-003:6 tyt-tr-004:6 tyt-tr-005:4 tyt-tr-008:26 tyt-tr-009:1 " +
  "tyt-tr-011:1 tyt-tr-015:12 tyt-tr-016:12 tyt-tr-018:20 tyt-tr-019:9 tyt-tr-020:9 tyt-tr-022:9 tyt-tr-023:156 tyt-tr-024:3 tyt-tr-027:1 tyt-tr-029:1 " +
  "tyt-tr-030:5 tyt-tr-031:1 tyt-tr-032:10 tyt-tr-033:1 tyt-tr-035:8 tyt-tr-036:6 tyt-tr-037:1 tyt-tr-038:2 tyt-tr-039:1 tyt-tr-042:2 tyt-tr-043:6 " +
  "tyt-tr-045:3 tyt-tr-047:2 tyt-tr-048:1 tyt-tr-055:5 tyt-tr-057:7 tyt-tr-058:2 tyt-tr-059:1 tyt-tr-060:2 tyt-tr-064:1 ").trim();
export const TYT_SIKLIK = new Map(SAYIM.split(/\s+/).map(x => { const i = x.lastIndexOf(":"); return [x.slice(0, i), Number(x.slice(i + 1))]; }));
// Konu başına yılda ortalama soru, bütün dersler (aynı tablo): öğrencinin "En çok net kazandıracaklar" sırası
export const KONU_YILLIK = {
  "tr|Paragraf": 25.2,
  "tr|Sözcükte Anlam": 3.7,
  "tr|Cümlede Anlam": 3.1,
  "tr|Yazım Kuralları": 2.0,
  "tr|Noktalama İşaretleri": 2.0,
  "tr|Cümlenin Ögeleri": 1.3,
  "tr|Sözcükte Yapı": 0.9,
  "tr|Sözcük Türleri": 0.7,
  "tr|Fiiller": 0.6,
  "tr|Ses Bilgisi": 0.4,
  "tr|Cümle Türleri": 0.1,
  "mat|Nicelikler ve Değişimler": 12.8,
  "mat|Sayılar": 9.3,
  "mat|İstatistiksel Araştırma Süreci": 1.9,
  "mat|Sayma, Algoritma ve Bilişim": 1.4,
  "mat|Veriden Olasılığa": 1.0,
  "mat|Algoritma ve Bilişim": 1.4,
  "mat|Nicelikler ve Değişimler (3)": 0.8,
  "mat|Nicelikler ve Değişimler (2)": 0.1,
  "geo|Geometrik Şekiller": 5.6,
  "geo|Geometrik Cisimler": 2.0,
  "geo|Eşlik ve Benzerlik": 1.9,
  "geo|Analitik İnceleme": 0.3,
  "fiz|Kuvvet ve Hareket": 1.2,
  "fiz|Optik": 1.2,
  "fiz|Enerji": 1.1,
  "fiz|Dalgalar": 0.8,
  "fiz|Akışkanlar": 0.8,
  "fiz|Elektrik": 0.4,
  "fiz|Elektrik ve Manyetizma": 0.2,
  "fiz|Fizik Bilimi ve Kariyer Keşfi": 0.1,
  "kim|Çeşitlilik": 3.4,
  "kim|Etkileşim": 2.4,
  "bio|Organizasyon": 1.6,
  "bio|Gen": 1.2,
  "bio|Üreme": 1.1,
  "bio|Yaşam": 1.2,
  "bio|Ekoloji": 0.8,
  "tar|Modern Türk Devletinin Doğuşu": 1.7,
  "tar|Türkistan’dan Türkiye’ye (1040-1299)": 1.0,
  "tar|Orta Çağ Medeniyetleri": 0.8,
  "tar|Beylikten Devlete Osmanlı (1299-1453)": 0.3,
  "tar|Cihan Devleti Osmanlı (1453-1683)": 0.3,
  "tar|Dönüşüm Sürecinde Osmanlı (1789-1908)": 0.3,
  "tar|Türk İnkılabı ve Atatürkçülük": 0.3,
  "tar|Eski Çağ Medeniyetleri": 0.2,
  "cog|Doğal Sistemler ve Süreçler": 1.8,
  "cog|Afetler ve Sürdürülebilir Çevre": 1.0,
  "cog|Beşerî Sistemler ve Süreçler": 1.0,
  "cog|Bölgeler, Ülkeler ve Küresel Bağlantılar": 0.6,
  "cog|Coğrafyanın Doğası": 0.3,
  "cog|Mekânsal Bilgi Teknolojileri": 0.1,
  "cog|Ekonomik Faaliyetler ve Etkileri": 0.1,
  "fel|Bilgi Felsefesi": 2.1,
  "fel|Varlık Felsefesi": 1.8,
  "fel|Felsefenin Doğası": 1.3,
  "fel|Ahlak Felsefesi": 1.6,
  "fel|Siyaset Felsefesi": 0.7,
  "fel|Din Felsefesi": 0.7,
  "fel|Bilim Felsefesi": 0.6,
  "fel|Estetik ve Sanat Felsefesi": 0.4,
  "fel|Akıl ve İnanç": 0.3,
  "fel|Teknoloji ve Hayat": 0.2,
  "fel|Felsefe, Mantık ve Argümantasyon": 0.2,
  "din|İslam'da Ahlak İlkeleri": 0.9,
  "din|Kur'an'a Göre Hz. Muhammed": 0.8,
  "din|İslam'da İnanç Esasları": 0.4,
  "din|Allah'ı Tanımak": 0.4,
  "din|Allah-İnsan İlişkisi": 0.6,
  "din|İslam'da İbadetler": 0.2,
  "din|İslam'ın Evrensel Mesajları": 0.2,
  "din|İslam Düşüncesinde İtikadi-Siyasi ve Fıkhi Yorumlar": 0.2,
  "din|İslam Düşüncesinde Tasavvufi Yorumlar": 0.2,
  "din|Din, Felsefe, Bilim ve Sanat": 0.1,
  "din|İslam'da Varlık ve Bilgi": 0.1,
  "din|İslam Medeniyeti ve Gönül Coğrafyamız": 0.1,
  "din|Din ve Aile": 0.1,
  "din|Güncel Dinî Meseleler": 0.1,
  "din|Kader, İrade ve Sorumluluk": 0.1,
};
export const ORANLI_DERS = ["tr", "mat", "geo", "fiz", "kim", "bio", "tar", "cog", "fel", "din"]; // Fen ve Sosyal 12h-v85'te eklendi
// Paragraf konu değil beceridir: yol haritasındaki ayı beklemez, TYT ve Türkçe denemesine hep girer
export const paragrafKonusu = k => !!k && k.ders === "tr" && k.konu === "Paragraf";
const toplam = f => [...TYT_SIKLIK].reduce((a, [id, n]) => a + (f(id) ? n : 0), 0);

// Bir dersin aday kazanımları → Map(kazanim_id → {konu, kw: konunun payı, zw: konu içinde kazanımın payı, u, zu: başlangıç kayması})
// Fen ve Sosyal'de ders başına 5–7 soru, konu ise ondan çok: kayma sabit olsa her denemeye hep aynı konular gelirdi.
// Rastgele kaymayla tek denemede de çok çıkan konu öndedir, az çıkanlar denemeden denemeye payı kadar sırayla girer.
// Paragrafın payı sabittir (ÖSYM'deki gibi 40'ta ~25); işlenmemiş dil bilgisinin payı işlenen öteki Türkçe konularına geçer.
// 9 yılda hiç gelmemiş konu ancak öbürlerinde soru kalmazsa alınır.
export function tytAgirlik(kazanimlar) {
  const say = k => TYT_SIKLIK.get(k.id) || FEN_SOSYAL.get(k.id) || 0, konu = k => `${k.ders}|${k.konu}`, kw = {};
  for (const k of kazanimlar) kw[konu(k)] = (kw[konu(k)] || 0) + say(k);
  const p = "tr|Paragraf";
  if (kw[p]) {
    const digerTop = toplam(id => id.startsWith("tyt-tr-")) - kw[p], diger = Object.keys(kw).filter(a => a.startsWith("tr|") && a !== p);
    const var_ = diger.reduce((a, b) => a + kw[b], 0);
    if (var_) for (const a of diger) kw[a] *= digerTop / var_;
  }
  const kayma = k => ["tr", "mat", "geo"].includes(k.ders) ? 0.5 : Math.random(), u = {};
  for (const k of kazanimlar) u[konu(k)] ??= kayma(k);
  return new Map(kazanimlar.map(k => [k.id, { konu: konu(k), kw: kw[konu(k)] || 0.01, zw: say(k) || 0.3, u: u[konu(k)], zu: kayma(k) }]));
}

// ---- Öğrencinin net listesi (Proje grubu, Durumum; 12h-v81) ----
// Fen ve Sosyal'in kazanım sayımı (aynı kaynak, 23 Aralık 2026). 12h-v85'ten beri TYT denemesinin konu oranında da kullanılır.
const SAYIM_FEN_SOSYAL = (
  "bio-biy-10-2-3:5 bio-biy-10-2-5:1 bio-biy-10-2-8:1 bio-biy-12-1-2:1 bio-biy-12-1-3:7 bio-biy-12-1-6:2 bio-biy-12-2-1:2 bio-biy-12-2-5:1 " +
  "bio-biy-12-2-7:8 bio-biy-9-1-2:1 bio-biy-9-1-4:1 bio-biy-9-1-5:4 bio-biy-9-1-6:4 bio-biy-9-1-7:1 bio-biy-9-2-2:4 bio-biy-9-2-5:8 bio-biy-9-2-6:2 " +
  "cog-cog-10-3-1:1 cog-cog-10-3-2:2 cog-cog-10-3-3:1 cog-cog-10-5-1:1 cog-cog-10-6-3:1 cog-cog-11-3-1:1 cog-cog-12-3-3:3 cog-cog-9-1-1:3 cog-cog-9-2-1:1 " +
  "cog-cog-9-3-2:3 cog-cog-9-3-3:5 cog-cog-9-4-1:1 cog-cog-9-4-2:3 cog-cog-9-4-3:4 cog-cog-9-4-4:1 cog-cog-9-6-2:7 cog-cog-9-6-3:1 cog-cog-9-7-1:5 " +
  "din-dkab-10-1-3:1 din-dkab-10-2-1:2 din-dkab-10-2-2:1 din-dkab-10-2-3:1 din-dkab-10-3-2:2 din-dkab-10-5-1:2 din-dkab-11-1-2:1 din-dkab-11-2-1:1 " +
  "din-dkab-11-3-2:1 din-dkab-12-2-3:1 din-dkab-12-3-1:1 din-dkab-12-4-3:2 din-dkab-9-1-1:2 din-dkab-9-1-2:1 din-dkab-9-1-3:1 din-dkab-9-1-4:1 " +
  "din-dkab-9-2-1:2 din-dkab-9-2-2:2 din-dkab-9-3-3:2 din-dkab-9-4-1:1 din-dkab-9-4-3:7 din-dkab-9-5-1:2 din-dkab-9-5-2:5 fel-fel-10-1-1:12 " +
  "fel-fel-10-2-1:1 fel-fel-10-2-2:1 fel-fel-10-3-1:16 fel-fel-10-4-1:19 fel-fel-10-5-1:14 fel-fel-10-6-1:4 fel-fel-10-7-1:6 fel-fel-10-8-1:6 " +
  "fel-fel-10-9-1:5 fel-fel-11-2-1:2 fel-fel-11-3-1:2 fel-fel-11-3-2:1 fiz-fiz-10-1-1:1 fiz-fiz-10-2-2:3 fiz-fiz-10-3-3:1 fiz-fiz-10-3-4:3 " +
  "fiz-fiz-10-4-2:2 fiz-fiz-10-4-3:1 fiz-fiz-10-4-4:1 fiz-fiz-10-4-5:2 fiz-fiz-11-1-4:3 fiz-fiz-11-1-6:1 fiz-fiz-11-2-1:2 fiz-fiz-11-3-1:3 " +
  "fiz-fiz-11-3-10:2 fiz-fiz-11-3-2:2 fiz-fiz-11-3-3:2 fiz-fiz-11-3-5:1 fiz-fiz-11-3-6:1 fiz-fiz-12-3-6:1 fiz-fiz-9-1-1:1 fiz-fiz-9-2-1:1 fiz-fiz-9-2-3:1 " +
  "fiz-fiz-9-2-6:4 fiz-fiz-9-3-1:1 fiz-fiz-9-3-4:1 fiz-fiz-9-3-6:4 fiz-fiz-9-3-7:1 fiz-fiz-9-4-2:2 fiz-fiz-9-4-4:2 fiz-fiz-9-4-5:1 fiz-fiz-9-4-6:2 " +
  "kim-kim-10-1-1:1 kim-kim-10-1-5:2 kim-kim-10-1-7:3 kim-kim-10-2-2:1 kim-kim-10-2-7:3 kim-kim-10-2-8:3 kim-kim-11-2-10:2 kim-kim-11-2-6:1 " +
  "kim-kim-11-2-7:1 kim-kim-11-2-8:1 kim-kim-12-1-2:3 kim-kim-9-1-1:2 kim-kim-9-1-2:1 kim-kim-9-1-3:3 kim-kim-9-1-6:3 kim-kim-9-1-7:1 kim-kim-9-1-8:3 " +
  "kim-kim-9-2-1:1 kim-kim-9-2-10:1 kim-kim-9-2-11:3 kim-kim-9-2-2:1 kim-kim-9-2-3:1 kim-kim-9-2-4:2 kim-kim-9-2-5:1 kim-kim-9-2-6:2 kim-kim-9-2-7:3 " +
  "kim-kim-9-2-9:4 tar-ita-12-1-2:6 tar-ita-12-1-3:7 tar-ita-12-1-4:2 tar-ita-12-2-4:2 tar-ita-12-2-5:1 tar-tar-10-1-1:3 tar-tar-10-1-2:4 " +
  "tar-tar-10-1-3:1 tar-tar-10-1-4:1 tar-tar-10-2-1:1 tar-tar-10-2-2:1 tar-tar-10-2-5:1 tar-tar-10-3-1:1 tar-tar-10-3-2:2 tar-tar-11-2-2:2 " +
  "tar-tar-11-2-4:1 tar-tar-9-2-3:1 tar-tar-9-2-5:1 tar-tar-9-3-1:2 tar-tar-9-3-2:3 tar-tar-9-3-3:1 tar-tar-9-3-4:1 ").trim();
const FEN_SOSYAL = new Map(SAYIM_FEN_SOSYAL.split(/\s+/).map(x => { const i = x.lastIndexOf(":"); return [x.slice(0, i), Number(x.slice(i + 1))]; }));
const YIL = 9; // 2018–2026
export const tytteCikan = id => (TYT_SIKLIK.get(id) || FEN_SOSYAL.get(id) || 0) / YIL; // kazanımdan yılda ortalama soru
// 9 yılın en az 7'sinde çıkan konular (hocanın TYT hazırlık listesiyle aynı sınır)
const COGU_YIL = [
  "tr|Paragraf",
  "tr|Sözcükte Anlam",
  "tr|Cümlede Anlam",
  "tr|Yazım Kuralları",
  "tr|Noktalama İşaretleri",
  "tr|Cümlenin Ögeleri",
  "mat|Nicelikler ve Değişimler",
  "mat|Sayılar",
  "mat|İstatistiksel Araştırma Süreci",
  "mat|Sayma, Algoritma ve Bilişim",
  "mat|Veriden Olasılığa",
  "mat|Algoritma ve Bilişim",
  "geo|Geometrik Şekiller",
  "geo|Geometrik Cisimler",
  "geo|Eşlik ve Benzerlik",
  "fiz|Kuvvet ve Hareket",
  "fiz|Optik",
  "fiz|Enerji",
  "fiz|Dalgalar",
  "kim|Çeşitlilik",
  "kim|Etkileşim",
  "bio|Organizasyon",
  "bio|Gen",
  "bio|Üreme",
  "bio|Yaşam",
  "bio|Ekoloji",
  "tar|Modern Türk Devletinin Doğuşu",
  "tar|Türkistan’dan Türkiye’ye (1040-1299)",
  "tar|Orta Çağ Medeniyetleri",
  "cog|Doğal Sistemler ve Süreçler",
  "cog|Afetler ve Sürdürülebilir Çevre",
  "cog|Beşerî Sistemler ve Süreçler",
  "fel|Bilgi Felsefesi",
  "fel|Varlık Felsefesi",
  "fel|Felsefenin Doğası",
  "fel|Ahlak Felsefesi",
  "din|İslam'da Ahlak İlkeleri",
];
export const NET_DERSLER = [["tr", "Türkçe", ["tr"]], ["mat", "Matematik", ["mat"]], ["geo", "Geometri", ["geo"]], ["fen", "Fen", ["fiz", "kim", "bio"]], ["sos", "Sosyal", ["tar", "cog", "fel", "din"]]];
const OLCUM = 5; // bundan az cevaplı konu "henüz ölçülmedi"
// km: {kazanim_id: {soru, dogru}} (core/net.js kazanimBasarisi). Kayıp = yılda gelen soru × yapamadığı oran.
// → {once: en çok kaybettiren 3 konu, dersler: [{k, ad, l: ölçülenler (kayba göre), yeni: ölçülmeyenler, ileri: üst sınıfın konuları, kayip}]}
export function netListesi(km, KZ, sinif = 11) {
  const m = new Map(COGU_YIL.map(a => [a, { a, ders: a.split("|")[0], ad: a.slice(a.indexOf("|") + 1), yil: KONU_YILLIK[a] || 0, s: 0, d: 0, kaz: [] }]));
  for (const k of Object.values(KZ)) { const x = m.get(`${k.ders}|${k.konu}`); if (x) x.kaz.push(k); }
  for (const x of m.values()) {
    for (const k of x.kaz) if (km[k.id]) { x.s += km[k.id].soru; x.d += km[k.id].dogru; }
    x.olculdu = x.s >= OLCUM; x.oran = x.s ? x.d / x.s : 0; x.kayip = x.olculdu ? x.yil * (1 - x.oran) : 0;
    // Asıl eksik: konunun TYT'de çıkan kazanımlarından en çok kaybettiren (en az 3 cevap, %70 altı)
    const e = k => tytteCikan(k.id) * (1 - km[k.id].dogru / km[k.id].soru);
    x.asil = x.kaz.filter(k => k.alt && tytteCikan(k.id) && km[k.id] && km[k.id].soru >= 3 && km[k.id].dogru / km[k.id].soru < 0.7).sort((p, q) => e(q) - e(p))[0] || null;
    x.ileri = !x.olculdu && !x.kaz.some(k => tytteCikan(k.id) && (!k.sinif || Number(k.sinif) <= sinif));
  }
  const hep = [...m.values()].filter(x => x.kaz.length), sirali = l => l.filter(x => x.olculdu).sort((p, q) => q.kayip - p.kayip || q.yil - p.yil);
  return { once: sirali(hep).filter(x => x.kayip >= 0.5).slice(0, 3),
    dersler: NET_DERSLER.map(([k, ad, ds]) => {
      const b = hep.filter(x => ds.includes(x.ders)), l = sirali(b), y = b.filter(x => !x.olculdu).sort((p, q) => q.yil - p.yil);
      return { k, ad, cok: ds.length > 1, l, yeni: y.filter(x => !x.ileri), ileri: y.filter(x => x.ileri), kayip: l.reduce((t, x) => t + x.kayip, 0) };
    }) };
}

// ---- Her yıl çıkan konular (deneme karnesi, 12h-v82): 9 yılın 9'unda da soru gelen konular ----
// Yıl yıl soru sayısı 2018…2026 (docs/maarif/tyt-siklik.md tablosu); üçüncü alan konunun kısa açıklaması.
const HER_YIL = [
  ["tr|Paragraf", [23, 22, 26, 26, 26, 26, 26, 26, 26]],
  ["tr|Sözcükte Anlam", [3, 3, 4, 4, 4, 3, 4, 4, 4]],
  ["tr|Cümlede Anlam", [3, 3, 3, 3, 3, 4, 3, 3, 3]],
  ["tr|Yazım Kuralları", [2, 2, 2, 2, 2, 2, 2, 2, 2]],
  ["tr|Noktalama İşaretleri", [2, 2, 2, 2, 2, 2, 2, 2, 2]],
  ["tr|Cümlenin Ögeleri", [3, 2, 1, 1, 1, 1, 1, 1, 1]],
  ["mat|Nicelikler ve Değişimler", [14, 15, 17, 13, 13, 11, 11, 11, 10], "problemler, denklem, mutlak değer"],
  ["mat|Sayılar", [10, 10, 7, 9, 10, 10, 8, 9, 11], "sayı kümeleri, üslü-köklü, bölünebilme"],
  ["mat|İstatistiksel Araştırma Süreci", [2, 2, 2, 1, 2, 2, 2, 2, 2]],
  ["mat|Sayma, Algoritma ve Bilişim", [1, 1, 1, 3, 1, 1, 3, 1, 1]],
  ["mat|Veriden Olasılığa", [1, 1, 1, 1, 1, 1, 1, 1, 1]],
  ["geo|Geometrik Şekiller", [4, 4, 6, 7, 5, 6, 6, 6, 6], "üçgenler, çokgenler, dörtgenler"],
  ["geo|Geometrik Cisimler", [2, 2, 2, 2, 2, 2, 2, 2, 2]],
  ["geo|Eşlik ve Benzerlik", [2, 1, 2, 1, 3, 2, 2, 2, 2], "eşlik ve benzerlik problemleri"],
  ["fiz|Kuvvet ve Hareket", [1, 1, 2, 1, 1, 1, 1, 2, 1]],
  ["fiz|Optik", [2, 1, 1, 1, 1, 2, 1, 1, 1]],
  ["kim|Çeşitlilik", [3, 2, 4, 5, 4, 3, 4, 3, 3], "bağlar, sıvılar, çözeltiler, asit-baz"],
  ["kim|Etkileşim", [1, 4, 3, 2, 2, 3, 2, 2, 3], "atom, periyodik tablo, mol, tepkime"],
  ["bio|Organizasyon", [1, 1, 1, 2, 1, 2, 2, 1, 3]],
  ["bio|Gen", [1, 2, 2, 1, 1, 1, 1, 1, 1]],
  ["bio|Üreme", [1, 1, 1, 1, 2, 1, 1, 1, 1]],
  ["tar|Modern Türk Devletinin Doğuşu", [1, 1, 2, 2, 1, 2, 2, 2, 2]],
  ["tar|Türkistan’dan Türkiye’ye (1040-1299)", [1, 1, 1, 1, 1, 1, 1, 1, 1]],
  ["cog|Doğal Sistemler ve Süreçler", [2, 1, 2, 2, 1, 2, 2, 2, 2]],
  ["cog|Afetler ve Sürdürülebilir Çevre", [1, 1, 1, 1, 1, 1, 1, 1, 1]],
  ["fel|Bilgi Felsefesi", [1, 2, 2, 2, 2, 2, 3, 3, 2]],
];
// Kazanç = yılda gelen soru × kaçırdığı oran ÷ 2 (kaçırdıklarının yarısını düzeltirse); 120 soruluk TYT ölçeğinde, tahmindir.
// → {ilk: önce çalışılacak en çok 10 konu, diger: öbürleri, artis: ilk'in toplam kazancı}
export function herYilListesi(km, KZ, sinif = 11) {
  const kaz = new Map(HER_YIL.map(([a]) => [a, []]));
  for (const k of Object.values(KZ)) { const l = kaz.get(`${k.ders}|${k.konu}`); if (l) l.push(k); }
  const l = HER_YIL.map(([a, yl, alt]) => {
    const kl = kaz.get(a); let s = 0, d = 0;
    for (const k of kl) if (km[k.id]) { s += km[k.id].soru; d += km[k.id].dogru; }
    const cikan = kl.filter(k => tytteCikan(k.id)).map(k => Number(k.sinif) || 0), yil = yl.reduce((p, q) => p + q, 0) / YIL, olculdu = s >= OLCUM, oran = olculdu ? d / s : null;
    const ilkSinif = cikan.length ? Math.min(...cikan) : 0;
    return { a, ders: a.split("|")[0], ad: a.slice(a.indexOf("|") + 1), alt: alt || "", yl, yil, olculdu, oran, kazanc: olculdu ? yil * (1 - oran) / 2 : 0, ileri: !olculdu && ilkSinif > sinif ? ilkSinif : 0 };
  }).sort((p, q) => q.kazanc - p.kazanc || q.yil - p.yil);
  const ilk = l.filter(x => x.kazanc >= 0.05).slice(0, 10);
  return { ilk, diger: l.filter(x => !ilk.includes(x)), artis: ilk.reduce((t, x) => t + x.kazanc, 0) };
}
