// Tek test oluşturucu: hoca konu (kazanım) ve zorluk seçer, test kendiliğinden oluşur.
// Ödev, deneme, Pazar denemesi ve (sunucuda) otomatik testler aynı kuralları kullanır.
// Bu dosya SAF kalır: DOM'a, ui.js'e dokunmaz (sunucudaki zamanlı işler de aynı kuralları uygular;
// Edge Function bu dosyayı içe alamıyorsa kuralları aynen yazar ve buraya işaret eder).
//
// Kurallar:
//  1. Daha önce verilmiş (haric) ve kaldırılmış soru (api.kaldirilanSorular() ya da s.kaldirildi) gelmez.
//  2. Sorular seçilen kazanımlara dengeli dağılır (her turda en az soru almış kazanımdan).
//  3. Zorluk: "kolay" | "orta" | "zor" | "karisik" | {kolay, orta, zor} (oran; toplamı ne olursa olsun adet'e ölçeklenir).
//     Zorluğu girilmemiş soru "orta" sayılır. Bir zorlukta soru yetmezse yanındakinden alınır.
//  4. Ortak metinli sorular (aynı paragraf/şekil) ya hep birlikte girer ya hiç; testte yan yana durur.
//     agirlik verilirse (lib/tytOran.js; TYT denemesi) sorular konulara eşit değil ÖSYM oranında dağılır.
//  5. Sıra: ders ders (DERS_SIRA), ders içinde kazanım sırası; grup üyeleri kendi sırasıyla.
//
// testOlustur(api, {kazanimlar, zorluk, adet, haric, havuz?}) → {sorular, notlar, eksik}
// tekSoruYenile(api, {sorular, id, kazanimlar, zorluk, haric, havuz?}) → yeni soru listesi | null

import { osymParcaGrubu } from "./osymParca.js";

export const ZORLUK_ADI = { 1: "Kolay", 2: "Orta", 3: "Zor" };
export const KARISIK_ORAN = { kolay: 30, orta: 50, zor: 20 };
const DERS_SIRA = ["tr", "mat", "geo", "fiz", "kim", "bio", "edb", "tar", "cog", "fel", "din"];
const KOMSU = { 1: [2, 3], 2: [1, 3], 3: [2, 1] };

export const zorOf = s => [1, 2, 3].includes(Number(s && s.zorluk)) ? Number(s.zorluk) : 2;
export const kaldirildiMi = s => !!(s && s.kaldirildi);

// Kaldırılmış soru id'leri (api.sorular() kaldirildi kolonunu getirmez; bu yüzden ayrıca sorulur).
export async function kaldirilanlar(api) {
  try { return new Set(api.kaldirilanSorular ? await api.kaldirilanSorular() : []); } catch { return new Set(); }
}
const birlestir = (a, b) => { const s = new Set(a || []); for (const x of b) s.add(x); return s; };

const karistir = l => { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// zorluk → {1: n, 2: n, 3: n} (toplam = adet)
export function zorlukHedefi(adet, zorluk = "karisik") {
  let o;
  if (zorluk === "kolay" || zorluk === 1) o = { kolay: 1, orta: 0, zor: 0 };
  else if (zorluk === "orta" || zorluk === 2) o = { kolay: 0, orta: 1, zor: 0 };
  else if (zorluk === "zor" || zorluk === 3) o = { kolay: 0, orta: 0, zor: 1 };
  else if (zorluk && typeof zorluk === "object") o = { kolay: +zorluk.kolay || 0, orta: +zorluk.orta || 0, zor: +zorluk.zor || 0 };
  else o = KARISIK_ORAN;
  const top = o.kolay + o.orta + o.zor || 1;
  const n1 = Math.round(adet * o.kolay / top), n3 = Math.round(adet * o.zor / top);
  return { 1: n1, 2: Math.max(0, adet - n1 - n3), 3: n3 };
}

// Ortak metin grupları. Soruda açık grup alanı (ortak_grup / grup) varsa o; yoksa yayınevi sorularında
// sezgi: aynı kitap + aynı test + ardışık sıra + baglam işaretli → en çok 4 soruluk grup.
// (lib/paragraf.js ortakGruplar ile aynı kural; orası arayüz modülü içe aldığı için burada kopyası var.)
const GRUP_ENCOK = 4;
export function ortakBirimler(sorular) {
  const birimler = [], acik = new Map(), adaylar = [];
  for (const s of sorular) {
    const a = s.ortak_grup || s.grup;
    if (a) { if (!acik.has(a)) acik.set(a, []); acik.get(a).push(s); }
    else if (s.kaynak === "yayinevi" && s.baglam) adaylar.push(s);
    else birimler.push([s]);
  }
  for (const g of acik.values()) birimler.push(g.sort((x, y) => (x.sira || 0) - (y.sira || 0)));
  adaylar.sort((x, y) => (x.kitap || "").localeCompare(y.kitap || "") || (x.konu || "").localeCompare(y.konu || "") || (x.sira || 0) - (y.sira || 0));
  let z = [];
  const kapat = () => { if (z.length > 1) birimler.push(z); else for (const s of z) birimler.push([s]); z = []; };
  for (const s of adaylar) {
    const son = z[z.length - 1];
    if (son && (son.kitap !== s.kitap || son.konu !== s.konu || (s.sira || 0) - (son.sira || 0) !== 1 || z.length >= GRUP_ENCOK)) kapat();
    z.push(s);
  }
  kapat();
  return birimler;
}

// Soru havuzu: kazanımların soruları (önbellekli), hepsi tek seferde. Hafiftir: resim ve kutu bilgisi yoktur
// (binlerce soru); gösterilecek sorular seçildikten sonra soruDoldur çağrılır (12h-v80).
const ONBELLEK = new Map(); // kazanim_id → [soru]
export async function havuzGetir(api, kazanimlar) {
  const ids = [...new Set((kazanimlar || []).map(k => typeof k === "string" ? k : k.id).filter(Boolean))];
  const yok = ids.filter(id => !ONBELLEK.has(id));
  if (yok.length) {
    const m = new Map(yok.map(id => [id, []]));
    for (const s of await api.soruHavuzu(yok)) if (m.has(s.kazanim_id)) { const g = osymParcaGrubu(s.id); if (g) s.ortak_grup = g; m.get(s.kazanim_id).push(s); }
    for (const [id, x] of m) ONBELLEK.set(id, x);
  }
  return ids.flatMap(id => ONBELLEK.get(id) || []);
}
// Seçilen soruların resim ve kutu bilgisi (aynı nesnelerin üstüne yazılır; dolu olan yeniden istenmez)
export async function soruDoldur(api, sorular) {
  const bos = sorular.filter(s => !s.sayfa_url);
  if (!bos.length) return sorular;
  const m = new Map((await api.sorular({ idler: bos.map(s => s.id) })).map(s => [s.id, s]));
  for (const s of bos) if (m.has(s.id)) Object.assign(s, m.get(s.id));
  return sorular;
}
export const havuzuUnut = () => ONBELLEK.clear();

// Birimlerin (tek soru ya da grup) zorluğu: üyelerin çoğunluğu
const birimZor = b => { const c = { 1: 0, 2: 0, 3: 0 }; for (const s of b) c[zorOf(s)]++; return [2, 1, 3].sort((x, y) => c[y] - c[x])[0]; };

// Saf seçim (havuz elde): {sorular, notlar, eksik}
export function testSec(havuz, { kazanimlar = [], zorluk = "karisik", adet = 20, haric = new Set(), agirlik = null } = {}) {
  const sira = new Map((kazanimlar || []).map((k, i) => [typeof k === "string" ? k : k.id, i]));
  const notlar = [];
  const uygun = havuz.filter(s => sira.has(s.kazanim_id) && !kaldirildiMi(s));
  // Tekilleştir (aynı soru iki kez gelmesin)
  const tek = [...new Map(uygun.map(s => [s.id, s])).values()];
  let atilanGrup = 0;
  const birimler = ortakBirimler(tek).filter(b => {
    if (b.some(s => haric.has(s.id))) { if (b.length > 1) atilanGrup++; return false; }
    return true;
  });
  // Kazanım kovaları (birimin kazanımı: ilk üyesinin)
  const kova = new Map();
  for (const b of karistir(birimler)) { const k = b[0].kazanim_id; if (!kova.has(k)) kova.set(k, []); kova.get(k).push(b); }
  const hedef = zorlukHedefi(adet, zorluk), al = { 1: 0, 2: 0, 3: 0 };
  const kazSay = Object.fromEntries([...kova.keys()].map(k => [k, 0]));
  const secilen = [];
  let n = 0;
  // Zorluk tercihi: en çok eksiği olan önce. 1. aşama: yalnız eksiği olan zorluklar (hedefe sadık);
  // 2. aşama (o zorlukta soru bitti): yakın zorluklar da alınır.
  const tercih = serbest => [1, 2, 3].filter(z => serbest || al[z] < hedef[z]).sort((x, y) => (al[x] - hedef[x]) - (al[y] - hedef[y]) || Math.abs(x - 2) - Math.abs(y - 2));
  const al1 = (k, serbest) => {
    const l = kova.get(k);
    for (const z of tercih(serbest)) {
      const i = l.findIndex(b => birimZor(b) === z && b.length <= adet - n);
      if (i < 0) continue;
      const [b] = l.splice(i, 1);
      secilen.push(b); n += b.length; kazSay[k] += b.length;
      for (const s of b) al[zorOf(s)]++;
      return b.length;
    }
    return 0;
  };
  if (agirlik) {
    // Oranlı seçim: her adımda payına göre en geride kalan konu, içinde en geride kalan kazanım. Oran zorluktan önce gelir:
    // konuda istenen zorluk yoksa yakın zorluk alınır, konu değişmez.
    const konular = new Map();
    for (const k of karistir([...kova.keys()])) { const a = agirlik.get(k) || { konu: k, kw: 0.01, zw: 1, u: 0.5, zu: 0.5 }; if (!konular.has(a.konu)) konular.set(a.konu, { kw: a.kw, u: a.u, n: 0, l: [] }); konular.get(a.konu).l.push({ k, zw: a.zw, zu: a.zu }); }
    while (n < adet) {
      let m = 0;
      for (const g of [...konular.values()].sort((a, b) => (a.n + a.u) / a.kw - (b.n + b.u) / b.kw)) {
        const l = [...g.l].sort((a, b) => (kazSay[a.k] + a.zu) / a.zw - (kazSay[b.k] + b.zu) / b.zw);
        for (const serbest of [false, true]) { for (const x of l) if ((m = al1(x.k, serbest))) break; if (m) break; }
        if (m) { g.n += m; break; }
      }
      if (!m) break;
    }
  } else for (const serbest of [false, true]) for (let degisti = true; n < adet && degisti;) {
    degisti = false;
    for (const k of karistir([...kova.keys()]).sort((a, b) => kazSay[a] - kazSay[b])) {
      if (n >= adet) break;
      if (al1(k, serbest)) degisti = true;
    }
  }
  // Zorluk sapması notu
  const sapma = [1, 2, 3].filter(z => hedef[z] && al[z] < hedef[z]);
  if (sapma.length && n) notlar.push(`Yeterince ${sapma.map(z => ZORLUK_ADI[z].toLocaleLowerCase("tr")).join(" ve ")} soru yoktu; yerine yakın zorlukta soru kondu.`);
  if (atilanGrup) notlar.push(`${atilanGrup} ortak metinli soru grubu, bir sorusu daha önce verildiği için alınmadı.`);
  const bos = [...sira.keys()].filter(k => !kova.has(k));
  if (bos.length && bos.length < sira.size) notlar.push(`${bos.length} kazanımda bankada yeni soru yok.`);
  if (n < adet) notlar.unshift(`Bankada bu konulardan yeni soru yetmedi: ${adet} yerine ${n} soru.`);
  // Sıra: ders, kazanım sırası; grup içi sıra korunur
  secilen.sort((a, b) => (DERS_SIRA.indexOf(a[0].ders) - DERS_SIRA.indexOf(b[0].ders)) || (sira.get(a[0].kazanim_id) - sira.get(b[0].kazanim_id)));
  return { sorular: secilen.flat(), notlar, eksik: adet - n, zorluk: al };
}

export async function testOlustur(api, { kazanimlar = [], zorluk = "karisik", adet = 20, haric = new Set(), havuz = null, agirlik = null } = {}) {
  if (!kazanimlar.length) return { sorular: [], notlar: ["Konu seçilmedi."], eksik: adet, zorluk: { 1: 0, 2: 0, 3: 0 } };
  const h = havuz || await havuzGetir(api, kazanimlar);
  return testSec(h, { kazanimlar, zorluk, adet, haric: birlestir(haric, await kaldirilanlar(api)), agirlik });
}

// Tek soruyu yenile: aynı kazanımdan (yoksa seçili öteki kazanımlardan), mümkünse aynı zorlukta, testte olmayan bir soru.
// Soru ortak metinli bir grubun üyesiyse grup bütün olarak değişir (yerine aynı ya da daha az soruluk birim).
export async function tekSoruYenile(api, { sorular, id, kazanimlar = [], haric = new Set(), havuz = null, kalkan = null }) {
  const eski = sorular.find(s => s.id === id); if (!eski) return null;
  haric = birlestir(haric, kalkan || await kaldirilanlar(api)); // kalkan: havuz zaten ayıklanmışsa boş küme (lib/eskiMufredat.js)
  const h = (havuz || await havuzGetir(api, kazanimlar)).filter(s => !kaldirildiMi(s));
  const icinde = new Set(sorular.map(s => s.id));
  // Eski sorunun birimi (testteki gruplardan)
  const grup = ortakBirimler(sorular).find(b => b.some(s => s.id === id)) || [eski];
  const kSet = new Set(kazanimlar.map(k => typeof k === "string" ? k : k.id));
  const adaylar = ortakBirimler([...new Map(h.filter(s => kSet.has(s.kazanim_id)).map(s => [s.id, s])).values()])
    .filter(b => b.length <= grup.length && !b.some(s => icinde.has(s.id) || haric.has(s.id)));
  if (!adaylar.length) return null;
  // Önce aynı kazanım, sonra aynı zorluk, sonra boyu tutan birim; grup yerine daha küçük birim gelirse kalan yer tek sorularla dolar
  const puan = b => (b[0].kazanim_id === eski.kazanim_id ? 0 : 2) + (birimZor(b) === zorOf(eski) ? 0 : 1) + (grup.length - b.length) * 0.1;
  const sec = [];
  let kalanYer = grup.length, aday = adaylar;
  while (kalanYer > 0) {
    aday = aday.filter(b => b.length <= kalanYer && !b.some(s => sec.includes(s)));
    if (!aday.length) break;
    const enIyi = Math.min(...aday.map(puan));
    const b = karistir(aday.filter(x => puan(x) === enIyi))[0];
    sec.push(...b); kalanYer -= b.length;
  }
  const i = sorular.findIndex(s => grup.includes(s));
  const kalan = sorular.filter(s => !grup.includes(s));
  kalan.splice(i, 0, ...sec);
  return kalan;
}

// ---------- Otomatik deneme (hoca "Deneme oluştur" ve öğrenci "Kendin çalış → Deneme" ortak) ----------
// Hazır kalıp: ÖSYM soru dağılımı ve süresi. Toplam soru derslere bu oranla bölünür.
export const SABLONLAR = {
  tyt: { ad: "TYT", sure: 165, d: { tr: 40, mat: 30, geo: 10, tar: 5, cog: 5, fel: 5, din: 5, fiz: 7, kim: 7, bio: 6 },
    testler: [["TÜRKÇE TESTİ", ["tr"], "Türkçe"], ["SOSYAL BİLİMLER TESTİ", ["tar", "cog", "fel", "din"], "Sosyal"], ["TEMEL MATEMATİK TESTİ", ["mat", "geo"], "Matematik"], ["FEN BİLİMLERİ TESTİ", ["fiz", "kim", "bio"], "Fen"]] },
  "ayt-say": { ad: "AYT Sayısal", sure: 180, d: { mat: 30, geo: 10, fiz: 14, kim: 13, bio: 13 },
    testler: [["MATEMATİK TESTİ", ["mat", "geo"], "Matematik"], ["FEN BİLİMLERİ TESTİ", ["fiz", "kim", "bio"], "Fen"]] },
  "ayt-ea": { ad: "AYT Eşit Ağırlık", sure: 180, d: { mat: 30, geo: 10, edb: 24, tar: 10, cog: 6 },
    testler: [["TÜRK DİLİ VE EDEBİYATI-SOSYAL BİLİMLER-1 TESTİ", ["edb", "tar", "cog"], "Edebiyat-Sosyal"], ["MATEMATİK TESTİ", ["mat", "geo"], "Matematik"]] },
};
export const OTO_SIRA = ["tr", "mat", "geo", "fiz", "kim", "bio", "edb", "tar", "cog", "fel", "din"];
// Toplamı ağırlıklara göre tam sayılara böler (en büyük kalan yöntemi)
export function oranlaBol(toplam, agirlik) {
  const ks = Object.keys(agirlik), w = ks.reduce((a, k) => a + agirlik[k], 0) || 1;
  const ham = ks.map(k => ({ k, v: toplam * agirlik[k] / w })), out = Object.fromEntries(ham.map(x => [x.k, Math.floor(x.v)]));
  let kalan = toplam - Object.values(out).reduce((a, b) => a + b, 0);
  for (const x of [...ham].sort((a, b) => (b.v % 1) - (a.v % 1))) { if (kalan <= 0) break; out[x.k]++; kalan--; }
  return out;
}
// Dersler ve toplamdan ders → soru sayısı (kalıp varsa onun oranı, kalıpta olmayan derse ortalama; yoksa eşit)
export function dersDagilimi(dersler, toplam, sablon) {
  const ds = OTO_SIRA.filter(d => dersler.includes(d)), s = SABLONLAR[sablon];
  if (!ds.length) return {};
  const ort = s ? Object.values(s.d).reduce((a, b) => a + b, 0) / Object.keys(s.d).length : 1;
  return oranlaBol(toplam, Object.fromEntries(ds.map(d => [d, s ? (s.d[d] || ort) : 1])));
}
// Kalıba ders ekle/çıkar (12h-v77): öteki derslerin sayısı değişmez, toplam ve süre ona göre artar/azalır
// (TYT'den Fen çıkınca 120 → 100 soru). Hoca toplamı küçülttüyse eklenen ders de aynı oranda küçük gelir.
// d: {sablon, dersler, toplam, elle} → {dersler, toplam, elle, sure}
export function kalipDersDegis(d, degisen, ekle) {
  const s = SABLONLAR[d.sablon], ag = x => (s && s.d[x]) || 10;
  const simdi = d.elle || dersDagilimi(d.dersler, d.toplam, d.sablon);
  const top = l => Object.values(l).reduce((a, b) => a + b, 0);
  const tam = d.dersler.reduce((a, x) => a + ag(x), 0), oran = tam && top(simdi) ? top(simdi) / tam : 1;
  const dersler = OTO_SIRA.filter(x => degisen.includes(x) ? ekle : x in simdi);
  const elle = Object.fromEntries(dersler.map(x => [x, x in simdi ? simdi[x] : Math.max(1, Math.round(ag(x) * oran))]));
  return { dersler, elle, toplam: top(elle), sure: kalipSuresi(d.sablon, top(elle)) };
}
export function kalipSuresi(sablon, toplam) {
  const s = SABLONLAR[sablon]; if (!s) return null;
  return Math.max(10, Math.round(s.sure * toplam / Object.values(s.d).reduce((a, b) => a + b, 0) / 5) * 5);
}
// Kâğıt denemenin testleri (kitapçık, optik form ve öğrencinin işaret ekranı aynı sırada): kalıp varsa ÖSYM
// test sırası (TYT: Türkçe, Sosyal, Temel Matematik, Fen); yoksa her ders ayrı test, yalnız Geometri
// Matematik testinin içindedir (hoca, 20 Aralık: kitapçıkta ve optikte ayrı test olmasın). → [{ad, dersler}]
export function testDuzeni(dersler, sablon, dersAdi = d => d) {
  const s = SABLONLAR[sablon], kalan = OTO_SIRA.filter(d => dersler.includes(d)), l = [];
  if (s && s.testler) for (const [ad, ds] of s.testler) {
    const var_ = ds.filter(d => kalan.includes(d));
    if (var_.length) { l.push({ ad, dersler: var_ }); var_.forEach(d => kalan.splice(kalan.indexOf(d), 1)); }
  }
  const mg = kalan.filter(d => d === "mat" || d === "geo");
  for (const d of kalan) {
    if (d === "geo" && mg.includes("mat")) continue;
    if (d === "mat" || d === "geo") l.push({ ad: String(dersAdi("mat")).toLocaleUpperCase("tr-TR") + " TESTİ", dersler: mg });
    else l.push({ ad: String(dersAdi(d)).toLocaleUpperCase("tr-TR") + " TESTİ", dersler: [d] });
  }
  return l;
}
