// Soru bankası ve ödevler: ÖSYM çıkmış soruları süz, seç, ödev yap; ödev sonuçlarını öğrenci,
// soru ve kazanım bazında gör. Mesul (ctx.salt) yalnız görür: seçim ve ödev düğmeleri gizli.
import { hocaOdevleri } from "../lib/serbest.js";
import { gecTeslim, esc, f1, trTarih, dersAdi, sirala, bugun, gunEkle, DERSLER } from "../core/util.js";
import { BLOKLAR, blokAnahtari } from "../core/hedef.js";
import { basariRengi, kazanimBasarisi, ESIK } from "../core/net.js";
import { toast, pencere, onayla, bos, pill, yukleniyor, $, $$ } from "../core/ui.js";
import { yonlen, adres } from "../core/router.js";
import { soruKirp, soruBuyutBagla } from "../lib/soruGorsel.js";
import { soruResmi, pdfYap, indir, kitapcikCiz, cevapAnahtariCiz, testGruplari } from "../lib/kitapcik.js";
import { sinifVerisi, sayfaBaslik, secenekler, sinifOdeviAlir, ogrenciKutulari, ogrenciSinifEtiketi, tabloEtiketle, gruplariGetir, grupUyeleri } from "./ortak.js";
import { konuGruplari, konuIlgili, konuAnahtari, buAy, AYT_DERS } from "./yol.js";
import { paragrafTestiVer, paragrafGrafikPaneli } from "./paragraf.js";
import { turkceParcasi, paragrafOdeviMi } from "../lib/zamanliSecim.js";
import { optikFormIndir } from "./odevOptik.js";
import { basariKoy } from "./basari.js";
import { konuBasari, konuBasariTablosu } from "../core/konuBasari.js";
import { tytAgirlik, paragrafKonusu, ORANLI_DERS } from "../lib/tytOran.js";
import { eskiHavuz, eskiAgirlik } from "../lib/eskiMufredat.js";
import { testOlustur, testSec, tekSoruYenile, havuzGetir, soruDoldur, zorOf, zorlukHedefi, KARISIK_ORAN, SABLONLAR, OTO_SIRA, dersDagilimi, testDuzeni, kalipDersDegis, kalipSuresi } from "../lib/testOlustur.js";

// hedefOdev: {id, ad, soru_idler} — bankadan seçilen sorular yeni ödev yerine bu ödeve eklenir
const S = { sinif: "911", kaynak: "", ders: "mat", konu: "", kaz: "", zorluk: "", verilmemis: false, baglam: false, adet: 20, secili: [], hedefOdev: null, oncekiSecili: null };
const SORU_ONBELLEK = new Map(); // "mat" → [soru] (TYT + AYT)
// Sınıf süzgeci: soru, kazanımının Maarif sınıfına göre. "911" = 12. sınıfa geçene kadar görülenler.
const SINIFLAR = [["911", "9–10–11. sınıf"], ["9", "9. sınıf"], ["10", "10. sınıf"], ["11", "11. sınıf"], ["12", "12. sınıf"], ["hepsi", "Hepsi (9–12)"]];
const sinifUyar = (k, f) => f === "hepsi" ? true : !!k && (f === "911" ? k.sinif >= 9 && k.sinif <= 11 : k.sinif === Number(f));
const KAYNAKLAR = [["", "Hepsi"], ["osym-cikmis", "ÖSYM çıkmış"], ["mebi-tarama", "MEB tarama testi"], ["yayinevi", "Yayınevi kitapları"]];
const KAYNAK_AD = { "osym-cikmis": "ÖSYM", "mebi-tarama": "MEB tarama", "yayinevi": "Yayınevi" };
let KAZ = null;
const kazAdi = k => k ? k.konu + (k.alt ? " · " + k.alt : "") : "";
const yuzde = (d, n) => n ? Math.round(d / n * 100) : null;
const DURUM = { acik: ["Açık", "g"], kapali: ["Kapalı", "a"] };
// Zorluk: 1 kolay · 2 orta · 3 zor · null girilmemiş (yapay zekâ tahmini; hoca değiştirebilir)
const ZORLUK = { 1: "Kolay", 2: "Orta", 3: "Zor" };
const ZORLUKLAR = [["", "Hepsi"], ["1", "Kolay"], ["2", "Orta"], ["3", "Zor"], ["yok", "Girilmemiş"]];
const zorlukUyar = (s, f) => !f || (f === "yok" ? !s.zorluk : String(s.zorluk || "") === f);
const denemeEtiketi = o => o.plan && o.plan.tur === "kts" ? `Haftalık KTS · ${Number(o.sure_dk) || 40} dk` : `Deneme · ${Number(o.sure_dk) || 40} dk`;
const konuAdi = (s, kaz) => (kaz[s.kazanim_id] ? kaz[s.kazanim_id].sinif + ". sınıf · " + kaz[s.kazanim_id].konu : s.konu) || "";
const karistir = l => { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// Bir dersin bütün soruları (önbellekli)
async function dersSorulari(api, ders) {
  if (!SORU_ONBELLEK.has(ders)) SORU_ONBELLEK.set(ders, await api.sorular({ ders }));
  return SORU_ONBELLEK.get(ders);
}

// Kartta zorluk: hoca için dokununca Kolay → Orta → Zor → Kolay döner
function zorlukDugme(s, salt = false) {
  const ad = ZORLUK[s.zorluk];
  if (salt) return ad ? `<span class="zor-pill z${s.zorluk}">${ad}</span>` : "";
  return `<button type="button" class="zor-pill z${s.zorluk || 0}" data-zor="${esc(s.id)}" title="Zorluğu değiştir: dokun">${ad || "Zorluk ?"}</button>`;
}
function zorlukGoster(b, z) { b.className = `zor-pill z${z || 0}`; b.textContent = ZORLUK[z] || "Zorluk ?"; }

async function kazanimHaritasi(api) {
  if (!KAZ) KAZ = Object.fromEntries((await api.kazanimlar({})).map(k => [k.id, k]));
  return KAZ;
}

// Bir sorunun kazanımını değiştir (yalnız hoca). Kaydedince bütün önbellek kopyaları güncellenir, sonra() çağrılır.
async function kazanimPenceresi(ctx, s, sonra) {
  const kaz = await kazanimHaritasi(ctx.api);
  let l = Object.values(kaz).filter(k => k.ders === s.ders);
  if (!l.length) l = Object.values(kaz);
  l = [...l].sort((a, b) => (a.sinif || 0) - (b.sinif || 0)); // dosya sırası (müfredat) sınıf içinde korunur
  const gruplar = new Map();
  for (const k of l) { const g = `${k.sinif}. sınıf · ${k.konu}`; if (!gruplar.has(g)) gruplar.set(g, []); gruplar.get(g).push(k); }
  const simdiki = s.kazanim_id || "";
  const bilinmeyen = simdiki && !l.some(k => k.id === simdiki);
  pencere(`<h2>Kazanımı değiştir</h2>
    <p class="small muted">${esc(dersAdi(s.ders))} · ${esc(s.konu || "Soru")}${s.yil ? " · " + esc(s.yil) : ""}</p>
    <label class="f">Kazanım<select id="kzsec">
      <option value="" ${simdiki ? "" : "selected"}>Kazanım yok</option>
      ${bilinmeyen ? `<option value="${esc(simdiki)}" selected>Şimdiki kazanım (listede yok)</option>` : ""}
      ${[...gruplar].map(([g, ks]) => `<optgroup label="${esc(g)}">${ks.map(k => `<option value="${esc(k.id)}" ${k.id === simdiki ? "selected" : ""}>${esc(`${k.sinif}. sınıf · ${k.konu} · ${k.alt || "genel"}`)}</option>`).join("")}</optgroup>`).join("")}
    </select></label>
    <div class="row-gap sona"><button class="btn ghost" data-v>Vazgeç</button><button class="btn" data-y>Kaydet</button></div>`, (p, kapat) => {
    $("[data-v]", p).onclick = kapat;
    $("[data-y]", p).onclick = async e => {
      const yeni = $("#kzsec", p).value || null;
      if (yeni === (s.kazanim_id || null)) { kapat(); return; }
      e.target.disabled = true;
      try {
        await ctx.api.soruKazanimKaydet(s.id, yeni);
        s.kazanim_id = yeni;
        for (const liste of SORU_ONBELLEK.values()) for (const x of liste) if (x.id === s.id) x.kazanim_id = yeni;
        kapat(); toast("Kazanım kaydedildi."); if (sonra) sonra();
      } catch (err) { toast("Kazanım kaydedilemedi: " + err.message); e.target.disabled = false; }
    };
  });
}

// "Soru ekle" kipinden çık: önceki seçimi geri koy, ödeve dön
function hedeftenCik() {
  const h = S.hedefOdev;
  S.secili = S.oncekiSecili || []; S.oncekiSecili = null; S.hedefOdev = null;
  if (h) yonlen("odev-detay", { id: h.id, sorular: 1 }); // dönünce Sorular açık gelir
}

// Seçili soruları hedef ödeve ekle (kimse teslim etmediyse)
async function hedefeEkle(ctx) {
  const { api } = ctx, h = S.hedefOdev;
  const [o, satir] = await Promise.all([api.odev(h.id), api.odevOgrencileri({ odev_id: h.id })]);
  if (!o) { toast("Ödev bulunamadı."); S.hedefOdev = null; S.secili = S.oncekiSecili || []; S.oncekiSecili = null; yonlen("odev", { sekme: "odevler" }); return; }
  if (satir.some(s => s.teslim)) { toast("Bu ödevi teslim eden öğrenci var; artık soru eklenemez."); hedeftenCik(); return; }
  const eski = o.soru_idler || [], yeni = S.secili.filter(id => !eski.includes(id));
  if (yeni.length) { await api.odevKaydet({ id: o.id, soru_idler: [...eski, ...yeni] }); toast(`${yeni.length} soru ödeve eklendi.`); }
  hedeftenCik();
}

// AYT fen dersleri Sayısal, AYT edebiyat/tarih/coğrafya Eşit Ağırlık öğrencilerine; gerisi herkese
function uygunAlan(sorular) {
  const ayt = sorular.filter(s => s.sinav === "AYT");
  if (!sorular.length || ayt.length < sorular.length) return null;
  if (ayt.every(s => ["fiz", "kim", "bio"].includes(s.ders))) return "SAY";
  if (ayt.every(s => ["edb", "tar", "cog"].includes(s.ders))) return "EA";
  return null;
}

// Bir ödevin teslim satırından soru sonucu: "d" | "y" | "b" | null (anahtarsız ya da iptal)
// Teslim satırında anahtar varsa o geçerli; orada boş (null) olan soru iptal edilmiştir (plan.iptal), sayılmaz.
function soruSonucu(satir, id, anahtar) {
  const dogru = satir.anahtar && id in satir.anahtar ? satir.anahtar[id] : anahtar[id] || null;
  if (!dogru) return null;
  const v = satir.cevaplar ? satir.cevaplar[id] : null;
  return !v ? "b" : v === dogru ? "d" : "y";
}

// Soru bankası "Ödev ya da deneme ver" → "Bankadan elle seç"ten açılır (#/banka); verilen ödevler Sonuçlar → Ödevler'de
const sekmeler = () => ""; // dönüş düğmesini router koyar


// Matematik ve Geometri konularının okuldaki dönemi (12h-v70). Kaynak: MEB 2026-27 1. dönem konu-soru dağılım tablosu
// (matematik2.xlsx, docs/maarif/yazili-kapsam-2026-27.md). "4/5": o yazılının 5 senaryosundan 4'ünde soru var.
// r: pill rengi (a mavi: her senaryoda 1. dönem · m sarı: bir kısmı 1. dönem · n gri: 2. dönem); t: tahmin (tablo yok, ders saatinden).
// 9. sınıf 2. yazılı tablosu sınav kılavuzuyla yayımlanacak; çıkınca tahminler düzeltilmeli.
const OKUL_DONEMI = {
  "9|Sayılar": { e: "1. dönem · 1. yazılı", r: "a", s: "1. yazılı: 4/4 senaryo" },
  "9|Nicelikler ve Değişimler": { e: "1. dönem", r: "a", s: "1. yazılı: doğrusal fonksiyon 2/4; kalanı 2. yazılıya" },
  "9|Geometrik Şekiller": { e: "1. dönem (tahmin)", r: "a", t: 1, s: "2. yazılı tablosu yok · ders saatine göre" },
  "9|Eşlik ve Benzerlik": { e: "Çoğu 1. dönem (tahmin)", r: "m", t: 1, s: "2. yazılı tablosu yok · dönem sonuna denk geliyor" },
  "9|Algoritma ve Bilişim": { e: "2. dönem (tahmin)", r: "n", t: 1, s: "Ders saatine göre Şubat sonrası" },
  "9|İstatistiksel Araştırma Süreci": { e: "2. dönem (tahmin)", r: "n", t: 1, s: "Ders saatine göre Şubat sonrası" },
  "9|Veriden Olasılığa": { e: "2. dönem (tahmin)", r: "n", t: 1, s: "Programın son teması" },
  "10|Geometrik Şekiller": { e: "1. dönem · 1. yazılı", r: "a", s: "1. yazılı: 5/5 senaryo · 2. yazılı: 5/5" },
  "10|İstatistiksel Araştırma Süreci": { e: "1. dönem · 1. yazılı", r: "a", s: "1. yazılı: 3/5 · 2. yazılı: 3/5" },
  "10|Sayılar": { e: "1. dönem · 2. yazılı", r: "a", s: "2. yazılı: 5/5 senaryo" },
  "10|Nicelikler ve Değişimler": { e: "Başı 1. dönem", r: "m", s: "Fonksiyon şartları 4/5, karesel 2/5; karekök sorusuz; kalanı 2. dönem" },
  "10|Sayma, Algoritma ve Bilişim": { e: "2. dönem", r: "n", s: "1. dönem tablosunda yok" },
  "10|Analitik İnceleme": { e: "2. dönem", r: "n", s: "1. dönem tablosunda yok" },
  "10|Veriden Olasılığa": { e: "2. dönem", r: "n", s: "1. dönem tablosunda yok" },
  "11|İstatistiksel Araştırma Süreci": { e: "1. dönem · 1. yazılı", r: "a", s: "1. yazılı: 5/5 senaryo · 2. yazılı: 6/7" },
  "11|Geometrik Şekiller": { e: "1. dönem", r: "a", s: "1. yazılı: dörtgenler 5/5 · 2. yazılı: 7/7" },
  "11|Nicelikler ve Değişimler (1)": { e: "Başı 1. dönem", r: "m", s: "2. yazılı: trigonometrik fonksiyonlar 4/7; kalanı 2. dönem" },
  "11|Nicelikler ve Değişimler (2)": { e: "2. dönem", r: "n", s: "1. dönem tablosunda yok" },
  "11|Nicelikler ve Değişimler (3)": { e: "2. dönem", r: "n", s: "1. dönem tablosunda yok" },
};
export async function odevEkrani(el, params, ctx) {
  const sekme = params.sekme || "odevler";
  if (sekme === "odevler") return odevlerSekmesi(el, ctx, params);
  return bankaSekmesi(el, ctx);
}

// ======================= Soru bankası =======================
async function bankaSekmesi(el, ctx) {
  const { api } = ctx;
  const [kaz, odevler] = await Promise.all([kazanimHaritasi(api), api.odevler().then(hocaOdevleri)]);
  if (!SORU_ONBELLEK.has(S.ders)) el.innerHTML = sayfaBaslik("Soru bankası") + yukleniyor("Sorular yükleniyor…");
  const dersin = await dersSorulari(api, S.ders);
  if (!ctx.gecerli()) return;
  const tum = dersin.filter(s => sinifUyar(kaz[s.kazanim_id], S.sinif) && (!S.kaynak || s.kaynak === S.kaynak));
  const konuOf = s => konuAdi(s, kaz);
  const verilen = {};
  for (const o of odevler) for (const id of o.soru_idler || []) verilen[id] = (verilen[id] || 0) + 1;
  const konular = sirala([...new Set(tum.map(konuOf).filter(Boolean))], k => k.replace(/^(\d)\./, "0$1."));
  if (S.konu && !konular.includes(S.konu)) S.konu = "";
  const konuluk = tum.filter(s => !S.konu || konuOf(s) === S.konu);
  const kazIdler = [...new Set(konuluk.map(s => s.kazanim_id || "__yok"))];
  if (S.kaz && !kazIdler.includes(S.kaz)) S.kaz = "";
  const liste = konuluk.filter(s => (!S.kaz || (s.kazanim_id || "__yok") === S.kaz) && zorlukUyar(s, S.zorluk) && (!S.baglam || s.baglam) && (!S.verilmemis || !verilen[s.id]));
  const gos = liste.slice(0, S.adet);
  const secSet = new Set(S.secili);
  const hedef = ctx.salt ? null : S.hedefOdev, hedefte = new Set(hedef ? hedef.soru_idler : []);
  const kart = s => {
    const k = kaz[s.kazanim_id];
    return `<div class="soru-kart${secSet.has(s.id) ? " secili" : ""}">
      <div class="bar"><label class="row-gap small">${ctx.salt ? "" : `<input type="checkbox" data-sec="${esc(s.id)}" ${secSet.has(s.id) ? "checked" : ""} ${hedefte.has(s.id) ? "disabled" : ""} aria-label="Soruyu seç">`}<b>${esc(s.konu || "Konu yok")}</b>${k ? `<span class="muted">${k.sinif}. sınıf</span>` : ""}<span class="muted">${esc(KAYNAK_AD[s.kaynak] || "")} ${esc(s.sinav)}</span>${s.yil ? `<span class="muted">${esc(s.yil)}</span>` : ""}${s.baglam ? `<span class="muted">Bağlam temelli</span>` : ""}</label>
        <span class="row-gap kart-sag">${zorlukDugme(s, ctx.salt)}${hedefte.has(s.id) ? pill("Bu ödevde", "g") : verilen[s.id] ? pill(verilen[s.id] + " ödevde", "n") : ""}</span></div>
      ${soruKirp(s, { alt: `${s.konu || "Soru"} ${s.sira || ""}` })}
      <span class="small muted">${k ? esc(k.sinif + ". sınıf · " + kazAdi(k)) : "Kazanım girilmemiş"}${s.kitap ? " · " + esc(s.kitap) + (s.sira ? " #" + esc(s.sira) : "") : ""}${ctx.salt ? "" : ` <button type="button" class="kaz-link" data-kazd="${esc(s.id)}">Kazanımı değiştir</button>`}</span></div>`;
  };
  el.innerHTML = sayfaBaslik("Soru bankası", ctx.salt || hedef ? "" : `<button class="btn" id="denemeYap">Deneme oluştur</button>`) + `
    ${sekmeler("banka", ctx)}
    ${hedef ? `<div class="hedef-bant"><span>«<b>${esc(hedef.ad)}</b>» ödevine soru ekliyorsun. Soruları seç, sonra “Bitir”e bas.</span><span class="row-gap"><button class="btn sm" id="hedefBitir">Bitir</button><button class="btn ghost sm" id="hedefVazgec">Vazgeç</button></span></div>` : ""}
    <div class="panel">
      <div class="filters">
        <label class="f">Sınıf<select id="fsinif">${secenekler(SINIFLAR, S.sinif)}</select></label>
        <label class="f">Kaynak<select id="fkaynak">${secenekler(KAYNAKLAR, S.kaynak)}</select></label>
        <label class="f">Ders<select id="fders">${secenekler(Object.entries(DERSLER).map(([k, v]) => [k, v.ad]), S.ders)}</select></label>
        <label class="f">Konu<select id="fkonu"><option value="">Bütün konular (${konular.length})</option>${secenekler(konular.map(k => [k, k]), S.konu)}</select></label>
        <label class="f">Kazanım<select id="fkaz"><option value="">Bütün kazanımlar</option>${secenekler(sirala(kazIdler, id => id === "__yok" ? "zzz" : kazAdi(kaz[id]) || id).map(id => [id, id === "__yok" ? "Kazanımı girilmemiş" : kaz[id] ? kaz[id].sinif + ". sınıf · " + kazAdi(kaz[id]) : id]), S.kaz)}</select></label>
        <label class="f">Zorluk<select id="fzor">${secenekler(ZORLUKLAR, S.zorluk)}</select></label>
        <label class="row-gap small"><input type="checkbox" id="fbag" ${S.baglam ? "checked" : ""}> Yalnız bağlam temelli</label>
        <label class="row-gap small"><input type="checkbox" id="fver" ${S.verilmemis ? "checked" : ""}> Henüz ödev verilmemiş</label>
      </div>
      <div class="bar"><span class="small muted">${liste.length} soru${tum.length !== liste.length ? ` (bu sınıf ve derste ${tum.length})` : ""}. Görsele dokunursan büyür.</span>
        ${ctx.salt || !gos.length ? "" : `<button class="btn ghost sm" id="gorSec">Görünenleri seç</button>`}</div>
      ${gos.length ? `<div class="soru-liste">${gos.map(kart).join("")}</div>` : bos(tum.length ? "Bu süzgeçte soru yok." : "Bu ders ve sınıfta soru bankasında soru yok.")}
      ${liste.length > gos.length ? `<div class="bar"><span class="small muted">${liste.length} sorudan ${gos.length} tanesi gösteriliyor.</span><button class="btn ghost sm" id="daha">20 tane daha</button></div>` : ""}
      ${ctx.salt ? "" : `<div class="gonder-cubugu bar"><span id="secSay" class="small"></span><div class="row-gap"><button class="btn ghost sm" id="temizle">Seçimi temizle</button><button class="btn" id="odevYap">${hedef ? "Ödeve ekle" : "Ödev yap"}</button></div></div>`}
    </div>`;
  const tekrar = () => bankaSekmesi(el, ctx);
  const sifirla = () => { S.adet = 20; tekrar(); };
  $("#fsinif", el).onchange = e => { S.sinif = e.target.value; S.konu = ""; S.kaz = ""; sifirla(); };
  $("#fkaynak", el).onchange = e => { S.kaynak = e.target.value; S.konu = ""; S.kaz = ""; sifirla(); };
  $("#fders", el).onchange = e => { S.ders = e.target.value; S.konu = ""; S.kaz = ""; sifirla(); };
  $("#fkonu", el).onchange = e => { S.konu = e.target.value; S.kaz = ""; sifirla(); };
  $("#fkaz", el).onchange = e => { S.kaz = e.target.value; sifirla(); };
  $("#fver", el).onchange = e => { S.verilmemis = e.target.checked; sifirla(); };
  $("#fbag", el).onchange = e => { S.baglam = e.target.checked; sifirla(); };
  $("#fzor", el).onchange = e => { S.zorluk = e.target.value; sifirla(); };
  const dh = $("#daha", el); if (dh) dh.onclick = () => { S.adet += 20; tekrar(); };
  soruBuyutBagla(el, gos);
  if (ctx.salt) return;
  const dy = $("#denemeYap", el); if (dy) dy.onclick = () => testPenceresi(ctx, { tur: "deneme" });
  $$("[data-kazd]", el).forEach(b => b.onclick = () => { const s = dersin.find(x => x.id === b.dataset.kazd); if (s) kazanimPenceresi(ctx, s, () => { if (ctx.gecerli()) tekrar(); }); });
  const ekleIs = e => { if (e) e.target.disabled = true; hedefeEkle(ctx).catch(err => { toast(err.message); if (e) e.target.disabled = false; }); };
  if (hedef) {
    $("#hedefBitir", el).onclick = e => S.secili.length ? ekleIs(e) : hedeftenCik();
    $("#hedefVazgec", el).onclick = hedeftenCik;
  }
  $$("[data-zor]", el).forEach(b => b.onclick = async () => {
    const id = b.dataset.zor, s = dersin.find(x => x.id === id); if (!s) return;
    const eski = s.zorluk || null, yeni = eski ? (eski % 3) + 1 : 1;
    const yaz = z => { for (const l of SORU_ONBELLEK.values()) for (const x of l) if (x.id === id) x.zorluk = z; zorlukGoster(b, z); };
    yaz(yeni);
    try { await api.soruZorlukKaydet(id, yeni); } catch (err) { yaz(eski); toast("Zorluk kaydedilemedi: " + err.message); }
  });
  const sayYaz = () => {
    $("#secSay", el).textContent = S.secili.length ? `${S.secili.length} soru seçildi` : "Soru seçilmedi";
    $("#odevYap", el).disabled = !S.secili.length; $("#temizle", el).disabled = !S.secili.length;
  };
  const secimDegis = (id, secili) => {
    const i = S.secili.indexOf(id);
    if (secili && i < 0) S.secili.push(id); else if (!secili && i >= 0) S.secili.splice(i, 1);
    const k = $(`[data-sec="${CSS.escape(id)}"]`, el); if (k) { k.checked = secili; k.closest(".soru-kart").classList.toggle("secili", secili); }
  };
  $$("[data-sec]", el).forEach(c => c.onchange = () => { secimDegis(c.dataset.sec, c.checked); sayYaz(); });
  const gs = $("#gorSec", el); if (gs) gs.onclick = () => { for (const s of gos) if (!hedefte.has(s.id)) secimDegis(s.id, true); sayYaz(); };
  $("#temizle", el).onclick = () => { for (const id of [...S.secili]) secimDegis(id, false); S.secili = []; sayYaz(); };
  $("#odevYap", el).onclick = e => hedef ? ekleIs(e) : odevPenceresi(ctx);
  sayYaz();
}

// deneme: null (seçili sorulardan ödev) ya da {sorular, ad, sure_dk, notlar} (Deneme oluştur'dan)
// on: önceden doldurulacak alanlar {ad, aciklama, son, notlar[], sorular[]} (ör. Cuma testi; sorular verilirse seçim yerine onlar)
async function odevPenceresi(ctx, deneme = null, on = {}) {
  const { api } = ctx;
  let V, sirali;
  if (deneme) { V = await sinifVerisi(api); sirali = deneme.sorular; }
  else if (on.sorular) { V = await sinifVerisi(api); sirali = on.sorular; }
  else {
    let secilen; [V, secilen] = await Promise.all([sinifVerisi(api), api.sorular({ idler: S.secili })]);
    const sm = Object.fromEntries(secilen.map(s => [s.id, s]));
    sirali = S.secili.map(id => sm[id]).filter(Boolean);
  }
  if (!sirali.length) { toast("Seçili soru bulunamadı."); return; }
  const alan = uygunAlan(sirali);
  const dersler = [...new Set(sirali.map(s => s.ders))], konular = [...new Set(sirali.map(s => s.konu).filter(Boolean))];
  const onerilen = on.ad ? on.ad : deneme ? deneme.ad : `${dersler.map(dersAdi).join(" + ")} · ${konular.length === 1 ? konular[0] : "karma"} · ${trTarih(bugun())}`;
  const zs = [1, 2, 3].map(z => [z, sirali.filter(s => s.zorluk === z).length]).filter(([, n]) => n);
  pencere(`<h2>${deneme ? "Denemeyi ver" : "Ödev yap"}</h2>
    ${deneme ? `<p class="small">${pill(denemeEtiketi(deneme), "a")} <b>${sirali.length} soru</b> <span class="muted">${dersler.map(d => `${dersAdi(d)} ${sirali.filter(s => s.ders === d).length}`).join(" · ")}${zs.length ? " — " + zs.map(([z, n]) => `${n} ${ZORLUK[z].toLocaleLowerCase("tr")}`).join(", ") : ""}</span></p>
      ${deneme.notlar.length ? `<div class="deneme-not small">${deneme.notlar.map(n => `<p>${esc(n)}</p>`).join("")}</div>` : ""}
      <p class="small muted">Öğrenci “Başla”ya basınca süre başlar; süre bitince otomatik teslim edilir.</p>`
    : `<p class="small muted">${sirali.length} soru, seçtiğin sırayla. ${alan ? `Bu sorular ${alan === "SAY" ? "Sayısal" : "Eşit Ağırlık"} öğrencilerine uygun; onlar işaretli.` : ""}</p>`}
    ${on.notlar && on.notlar.length ? `<div class="deneme-not small">${on.notlar.map(n => `<p>${esc(n)}</p>`).join("")}</div>` : ""}
    <label class="f">${deneme ? "Deneme adı" : "Ödev adı"}<input type="text" id="oad" maxlength="100" value="${esc(onerilen)}"></label>
    <label class="f">Açıklama (isteğe bağlı)<textarea id="oacik" maxlength="400" placeholder="Ör. Cuma etüdünde çöz, takıldığını deftere ekle.">${esc(on.aciklama || "")}</textarea></label>
    <label class="f">Son tarih (isteğe bağlı)<input type="date" id="oson" min="${bugun()}" value="${esc(on.son || "")}"></label>
    ${ogrenciKutulari(V.ogrenciler, { alan })}
    <label class="row-gap small"><input type="checkbox" id="obildir" checked> Öğrencilere bildirim gönder</label>
    <div class="row-gap sona">${deneme ? `<button class="btn ghost" data-g>‹ Geri</button>` : ""}<button class="btn ghost" data-v>Vazgeç</button><button class="btn" data-y>${deneme ? "Denemeyi ver" : "Ödevi ver"}</button></div>`, (p, kapat) => {
    $("[data-v]", p).onclick = kapat;
    const g = $("[data-g]", p); if (g) g.onclick = () => { kapat(); testPenceresi(ctx, { tur: "deneme" }); };
    $("[data-y]", p).onclick = async e => {
      const ad = $("#oad", p).value.trim();
      const ogrIdler = $$("[data-ogr]", p).filter(c => c.checked).map(c => c.dataset.ogr);
      if (!ad) { toast("Ödev adını yazın."); return; }
      if (!ogrIdler.length) { toast("En az bir öğrenci seçin."); return; }
      e.target.disabled = true;
      try {
        const kayit = { ad, aciklama: $("#oacik", p).value.trim() || null, son_tarih: $("#oson", p).value || null, durum: "acik", soru_idler: sirali.map(s => s.id), ogrenci_idler: ogrIdler };
        if (deneme) Object.assign(kayit, { tur: "deneme", sure_dk: deneme.sure_dk });
        const o = await api.odevKaydet(kayit);
        if ($("#obildir", p).checked) {
          const b = deneme
            ? { baslik: "Yeni deneme: " + o.ad, metin: `${sirali.length} soru, ${deneme.sure_dk} dakika${o.son_tarih ? `, son gün ${trTarih(o.son_tarih)}` : ""}. “Denemeler” sayfasından aç; “Başla”ya basınca süre başlar.` }
            : { baslik: "Yeni ödev: " + o.ad, metin: `${sirali.length} soruluk ödev verildi${o.son_tarih ? `, son gün ${trTarih(o.son_tarih)}` : ""}. “Ödevler” sayfasından çöz.` };
          try {
            if (ogrIdler.length === V.ogrenciler.length) await api.bildirimGonder({ ...b, alici_id: "*" });
            else for (const id of ogrIdler) await api.bildirimGonder({ ...b, alici_id: id });
          } catch (err) { toast("Ödev verildi ama bildirim gönderilemedi: " + err.message); }
        }
        if (!deneme && !on.sorular) S.secili = [];
        kapat(); toast(`${deneme ? "Deneme" : "Ödev"} ${ogrIdler.length} öğrenciye verildi.`);
        yonlen("odev-detay", { id: o.id });
      } catch (err) { toast(err.message); e.target.disabled = false; }
    };
  });
}

// ======================= Tek pencere: Ödev ver / Deneme oluştur =======================
// Hoca yalnız seçer: ders → konular (işlenenler önceden işaretli) → zorluk → soru sayısı → kime → ne zaman.
// Test kendiliğinden oluşur (lib/testOlustur.js); önizlemede tek tek soru değiştirilebilir.
// Öteki yollar (kişiye özel tekrar, paragraf, Cuma, takvim, bankadan elle seç) aynı pencerede seçenek.
// on: {tur: "odev"|"deneme", takvim: "YYYY-MM-DD" (Pazar), grup: "SAY"|"EA", sure, sonra(), hazir: {T alanları}, onizle}
const ZOR_SEC = [["kolay", "Kolay"], ["orta", "Orta"], ["zor", "Zor"], ["karisik", "Karışık"]];
const T = { cozum: "telefon", oto: false, mufredat: "maarif", sablon: "", kapsam: "islenen", elle: null, kts: "", parAdet: 10, tur: "odev", dersler: ["mat"], secili: null, zorluk: "karisik", oran: { ...KARISIK_ORAN }, adet: 20, kime: "hepsi", sinifK: "11", ogr: null, zaman: "simdi", tarih: "", son: "", sure: 40, takvim: false, bildir: true, acik: new Set(), tumSinif: false };
export const sonrakiPazar = (t = bugun()) => { const d = new Date(t + "T12:00:00"); return gunEkle(t, (7 - d.getDay()) % 7 || 7); };
// Kime: seçilen grup, sınıf, alan ya da öğrenciler (cümle ekranı ve pencere aynı hesabı kullanır)
export function aliciSec({ kime, sinifK, ogr }, ogrenciler, gruplar) {
  const sinifta = o => sinifK === "12" ? Number(o.sinif) === 12 : sinifOdeviAlir(o) && (sinifK === "hepsi" || Number(o.sinif) === Number(sinifK));
  if (kime === "SAY" || kime === "EA") return ogrenciler.filter(o => sinifta(o) && (o.alan === kime || (!o.alan && Number(o.sinif) === 10)));
  if (kime === "sec") return ogrenciler.filter(o => (ogr || new Set()).has(o.id));
  if (kime.startsWith("g:")) { const g = gruplar.find(x => x.id === kime.slice(2)); if (g) return grupUyeleri(g, ogrenciler); }
  return ogrenciler.filter(sinifta);
}
const kazAd = k => k ? (k.alt || k.konu) : "";
// Haftalık KTS (kâğıt): kitapçık PDF olarak dağıtılır, öğrenci yalnız şıkları uygulamadan işaretler (plan.kagit).
// İçinde o haftanın sabah paragraf sorularından karma bölüm: en çok yanlış/boş bırakılanlar önce.
const cumaGunu = (t = bugun()) => gunEkle(t, (5 - new Date(t + "T12:00:00").getDay() + 7) % 7);
const odevGunu = o => o.baslangic || (o.olusturma ? String(new Date(o.olusturma).toLocaleDateString("sv-SE")) : "");
function haftaninParagraflari(odevler, satirlar, gun) {
  let pzt = gunEkle(gun, -((new Date(gun + "T12:00:00").getDay() + 6) % 7));
  const son = gun < bugun() ? gun : bugun();
  // KTS haftası henüz başlamadıysa (ör. Pazar günü gelecek Cuma'nın KTS'si hazırlanıyor) o haftanın paragrafı yok:
  // son 7 günün (geçen hafta) sabah paragrafları alınır. Eskiden tarih aralığı ters çıkıyordu ("21 Aralık–20 Aralık").
  const gecen = pzt > son;
  if (gecen) pzt = gunEkle(son, -6);
  const testler = odevler.filter(o => o.plan && o.plan.tur === "paragraf" && odevGunu(o) >= pzt && odevGunu(o) <= son);
  const tid = new Set(testler.map(o => o.id)), r = new Map(); // soru → {n, yanlis}
  for (const o of testler) for (const id of o.soru_idler || []) if (!r.has(id)) r.set(id, { n: 0, y: 0 });
  for (const s of satirlar) {
    if (!tid.has(s.odev_id) || !s.teslim || !s.anahtar) continue;
    for (const [id, a] of Object.entries(s.anahtar)) { const x = r.get(id); if (!x || !a) continue; x.n++; if ((s.cevaplar || {})[id] !== a) x.y++; }
  }
  const l = [...r.entries()].map(([id, x]) => ({ id, oran: x.n ? x.y / x.n : 0, k: Math.random() }));
  l.sort((a, b) => b.oran - a.oran || a.k - b.k);
  return { ids: l.map(x => x.id), test: testler.length, pzt, son, gecen };
}

// Pencerede bir adım: numara, tek tip başlık, sağda kısa durum (ör. "12 kazanım seçili"), altında içerik (H4)
const adim = (no, baslik, ek, icerik) => `<section class="tp-adim" aria-label="${esc(baslik)}"><h3>${esc(baslik)}${ek ? `<span class="adim-ek small muted">${esc(ek)}</span>` : ""}</h3>${icerik}</section>`;

function kalipKur(k) {
  const s = SABLONLAR[k]; T.sablon = k; T.elle = null;
  if (s) { T.dersler = Object.keys(s.d); T.adet = Object.values(s.d).reduce((a, x) => a + x, 0); T.sure = s.sure; T.kalipli = true; }
}
// Kalıptan kalan ders listesi ve sayılar temizlenir (elle seçim tek dersle başlar)
function kalipBirak() {
  if (T.kalipli) { T.dersler = ["mat"]; T.adet = 20; T.sure = 40; }
  T.kalipli = false; T.sablon = ""; T.elle = null;
}
export async function testPenceresi(ctx, on = {}) {
  const { api } = ctx;
  toast("Hazırlanıyor…", 1200);
  const [V, kazL, plan, tumOdevler, satirlar, ogrGruplari] = await Promise.all([sinifVerisi(api), api.kazanimlar({}), api.konuPlan().catch(() => []), api.odevler(), api.odevOgrencileri({}).catch(() => []), gruplariGetir(api)]);
  if (!V.ogrenciler.length) { toast("Öğrenci yok."); return; }
  const odevler = hocaOdevleri(tumOdevler);
  const kaz = Object.fromEntries(kazL.map(k => [k.id, k]));
  KAZ = KAZ || kaz;
  const grupSecili = () => T.kime.startsWith("g:") ? ogrGruplari.find(g => g.id === T.kime.slice(2)) || null : null;
  if (T.kime.startsWith("g:") && !grupSecili()) T.kime = "hepsi";
  // Her açılışta: deneme otomatik, ödev elle başlar; kalıptan kalan ders listesi temizlenir
  kalipBirak();
  T.oto = on.tur === "deneme" && !on.takvim; T.sablon = ""; T.elle = null; T.elleK = null;
  if (T.oto) kalipKur("tyt"); // Deneme oluştur hazır TYT taslağıyla açılır; Türkçe/Sosyal/Matematik/Fen çıkarılıp eklenir (12h-v77)
  T.mufredat = "maarif"; // "eski": 12. sınıf denemesi, yalnız ÖSYM çıkmış soruları (12h-v88)
  if (on.tur) T.tur = on.tur;
  // Oluştur → "Yalnız PDF": kimseye verilmez; Kime / Ne zaman adımları yok, önizlemede tek düğme PDF
  T.pdf = !!on.pdf; if (T.pdf) T.tur = "odev";
  if (on.takvim) { T.tur = "deneme"; T.takvim = true; T.tarih = on.takvim; T.kime = on.grup || "hepsi"; if (on.sure) T.sure = on.sure; }
  else T.takvim = false;
  if (on.ogrenci) { T.kime = "sec"; T.ogr = new Set([on.ogrenci]); }
  if (on.grup && !on.takvim) T.kime = on.grup; // TYT hazırlık: "g:<grup id>" (12h-v72)
  if (T.tur === "deneme" && !on.takvim && T.sure < 20) T.sure = 40;
  const ustSinif = Math.max(11, ...V.ogrenciler.filter(sinifOdeviAlir).map(o => Number(o.sinif) || 0));
  const sinifSecenek = [...new Set(V.ogrenciler.filter(sinifOdeviAlir).map(o => Number(o.sinif)))].sort((a, b) => a - b);
  if (T.sinifK !== "hepsi" && !sinifSecenek.includes(Number(T.sinifK))) T.sinifK = sinifSecenek.length === 1 ? String(sinifSecenek[0]) : "hepsi";
  const ay = buAy();
  const planMap = Object.fromEntries(plan.filter(p => p.ay).map(p => [konuAnahtari(p.ders, Number(p.sinif), p.konu), p.ay]));
  const islendi = g => { const a = planMap[g.a]; return !!a && a <= ay; };
  const gruplar = konuGruplari(kazL.filter(k => DERSLER[k.ders]));
  const gorunen = () => gruplar.filter(g => T.dersler.includes(g.ders) && (T.tumSinif || g.sinif <= ustSinif));
  const islenenIdler = () => gorunen().filter(islendi).flatMap(g => g.ids);
  // Otomatik: ders → soru sayısı; ders → kazanım listesi
  const dagilim = () => {
    const ds = OTO_SIRA.filter(d => T.dersler.includes(d));
    if (T.elle) return Object.fromEntries(ds.map(d => [d, Math.max(0, Number(T.elle[d]) || 0)]));
    return dersDagilimi(ds, T.adet, T.sablon);
  };
  // "Konuları ben seçerim"de ders başına soru sayısı (12h-v57): konusu seçili dersler; T.elleK yoksa toplam eşit bölünür
  const konuDersleri = () => [...new Set([...T.secili].filter(id => kaz[id] && T.dersler.includes(kaz[id].ders)).map(id => kaz[id].ders))]
    .sort((a, b) => (OTO_SIRA.indexOf(a) + 1 || 99) - (OTO_SIRA.indexOf(b) + 1 || 99));
  const konuDagilim = () => {
    const ds = konuDersleri();
    if (T.elleK) return Object.fromEntries(ds.map(d => [d, Math.max(0, Number(T.elleK[d] ?? 0) || 0)]));
    const taban = Math.floor(T.adet / Math.max(1, ds.length)), art = T.adet - taban * ds.length;
    return Object.fromEntries(ds.map((d, i) => [d, taban + (i < art ? 1 : 0)]));
  };
  // Kalıp (TYT / AYT) seçiliyse yalnız o sınavda soru beklenen kazanımlar (kazanim.yks; boşsa kazanim.sinav)
  const kazById = Object.fromEntries(kazL.map(k => [k.id, k]));
  const kalipSinavi = () => !T.sablon ? null : T.sablon === "tyt" ? "TYT" : "AYT";
  const sinavda = id => {
    const sv = kalipSinavi(), k = kazById[id]; if (!sv || !k) return true;
    return Array.isArray(k.yks) && k.yks.length ? k.yks.includes(sv) : k.sinav === sv;
  };
  const otoKonular = d => {
    const l = gruplar.filter(g => g.ders === d && (T.tumSinif || g.sinif <= ustSinif))
      .map(g => ({ ...g, ids: g.ids.filter(sinavda) })).filter(g => g.ids.length), par = g => T.sablon === "tyt" && g.ids.some(id => paragrafKonusu(kazById[id])), // TYT'de paragraf ayını beklemez
      isl = l.some(g => islendi(g) && !par(g)) ? l.filter(g => islendi(g) || par(g)) : [];
    const sec = T.kapsam === "islenen" && isl.length ? isl : l;
    return { ids: sec.flatMap(g => g.ids), konu: sec.length, islenenYok: T.kapsam === "islenen" && !isl.length && l.length > 0 };
  };
  if (!T.secili) T.secili = new Set(islenenIdler());
  // Konu anketinden: yalnız okulda biten kazanımlar seçili, dersleri açık (hoca/anket.js)
  if (on.secili) { T.secili = new Set(on.secili.filter(id => kaz[id])); T.dersler = [...new Set([...T.secili].map(id => kaz[id].ders))]; T.oto = false; }
  // Cümle ekranından (hoca/cumle.js): bütün seçimler hazır gelir; on.onizle ise doğrudan önizleme açılır
  if (on.hazir) Object.assign(T, on.hazir);
  // Önceki ödevlerde bu öğrencilere verilmiş sorular
  const om = Object.fromEntries(odevler.map(o => [o.id, o])), omTum = Object.fromEntries(tumOdevler.map(o => [o.id, o]));
  // 12. sınıf (eski müfredat) denemesi: yalnız kendiliğinden seçilen denemede ya da test PDF'inde
  const on2Var = V.ogrenciler.some(o => Number(o.sinif) === 12), eskiSecilir = () => T.oto && !on.takvim && (T.tur === "deneme" || T.pdf);
  const eskiMi = () => T.mufredat === "eski" && eskiSecilir();
  // Eski müfredat denemesi yalnız 12. sınıfa verilir; 9–11. sınıf Maarif'te kalır (hoca, 26 Aralık)
  const alicilar = () => eskiMi() ? aliciSec({ ...T, sinifK: "12" }, V.ogrenciler, ogrGruplari).filter(o => Number(o.sinif) === 12) : aliciSec(T, V.ogrenciler, ogrGruplari);
  const haric = () => {
    const ids = new Set(alicilar().map(o => o.id)), h = new Set();
    // Eski müfredatta öğrencinin kendi açtığı çıkmış sınavlar da sayılır: çözdüğü soru yeniden gelmez
    const m = eskiMi() ? omTum : om;
    for (const s of satirlar) if (ids.has(s.ogrenci_id) && m[s.odev_id]) for (const id of m[s.odev_id].soru_idler || []) h.add(id);
    return h;
  };
  let test = null; // {sorular, notlar}
  // Pencere 4 kısa adım (hoca, 20 Aralık): 1 ders ve konu · 2 kaç soru, ne zorlukta · 3 kime, ne zaman · 4 önizle ve ver.
  // Test PDF'inde 3. adım yok. 4. adım önizleme (onizleCiz); "‹ Geri" son seçim adımına döner.
  let A = 1;
  const SON = () => T.pdf ? 2 : 3;
  const ADIMLAR = ["Ders ve konu", "Kaç soru, ne zorlukta", "Kime, ne zaman", "Önizle ve ver"];
  const adimCubugu = no => { const l = T.pdf ? [0, 1, 3] : [0, 1, 2, 3], i = l.indexOf(no - 1);
    return `<div class="tp-adimlar" aria-label="Adım ${i + 1} / ${l.length}: ${ADIMLAR[no - 1]}">${l.map((k, j) => `<i class="${j <= i ? "on" : ""}"></i>`).join("")}</div><p class="small muted tp-adim-ad"><b>${i + 1} / ${l.length}</b> · ${ADIMLAR[no - 1]}</p>`; };

  pencere("", (p, kapat) => {
    p.classList.add("tk-pencere");
    const ciz = () => { const y = p.scrollTop; (test ? onizleCiz : formCiz)(); p.scrollTop = test ? 0 : y; };

    // ---------- 1. adım: seçimler ----------
    const formCiz = () => {
      const deneme = T.tur === "deneme";
      const kSay = [...T.secili].filter(id => kaz[id] && T.dersler.includes(kaz[id].ders)).length;
      // Matematik ve Geometri konusunun okuldaki dönemi (12h-v70): MEB 1. dönem konu-soru dağılım tablosu senaryolarından
      // (OKUL_DONEMI); tablosu olmayanlar ders saatinden tahmin. 12. sınıfta etiket yok. Eskiden (12h-v56) yol haritasının ayıydı.
      const donemOf = g => ["mat", "geo"].includes(g.ders) ? OKUL_DONEMI[`${g.sinif}|${g.konu}`] || null : null;
      // Konular sınıf sekmeleriyle (12h-v54): dersin altında 9 · 10 · 11 · 12. sınıf; tıklanan sınıfın konuları açılır.
      // Sekmedeki sayı o sınıftan seçili konu. Açılış: seçim varsa ilk seçimli sınıf, yoksa sınıfın kendi seviyesi.
      const dersBlok = d => {
        const hepsi = gruplar.filter(g => g.ders === d);
        const secili = g => g.ids.some(id => T.secili.has(id));
        const siniflar = [...new Set(hepsi.map(g => g.sinif))].sort((a, b) => a - b);
        if (!T.sekme) T.sekme = {};
        if (!siniflar.includes(T.sekme[d])) {
          const ilkSecili = siniflar.find(n => hepsi.some(g => g.sinif === n && secili(g)));
          const kendi = Math.max(0, ...sinifSecenek.filter(n => n <= 12));
          T.sekme[d] = ilkSecili || (siniflar.includes(kendi) ? kendi : [...siniflar].reverse().find(n => n <= kendi) || siniflar[0]);
        }
        const l = hepsi.filter(g => g.sinif === T.sekme[d]);
        const secG = hepsi.filter(secili).length;
        const sekmeler = siniflar.length > 1 ? `<div class="chips tp-sinif" role="group" aria-label="${esc(dersAdi(d))} sınıfı">${siniflar.map(n => {
          const c = hepsi.filter(g => g.sinif === n && secili(g)).length;
          return `<button type="button" class="chip" data-sekme="${esc(d)}|${n}" aria-pressed="${T.sekme[d] === n}">${n}. sınıf${c ? ` · ${c}` : ""}</button>`;
        }).join("")}</div>` : "";
        return `<details class="tp-ders" open><summary><b>${esc(dersAdi(d))}</b> <span class="small muted">${secG}/${hepsi.length} konu seçili</span></summary>
          ${sekmeler}<div class="tasks">${l.map(g => {
            const n = g.ids.filter(id => T.secili.has(id)).length, tam = n === g.ids.length;
            const ac = T.acik.has(g.a);
            const dn = donemOf(g);
            return `<div class="task dikey sik"><div class="bar"><label class="row-gap"><input type="checkbox" data-konu="${esc(g.a)}" ${n ? "checked" : ""} ${n && !tam ? 'data-yarim="1"' : ""}> <span>${esc(g.konu)}${dn ? ` <span class="pill ${dn.r}${dn.t ? " dn-tahmin" : ""}">${esc(dn.e)}</span>` : ""} <span class="small muted">${[islendi(g) ? "işlendi" : "", n && !tam ? `${n}/${g.ids.length} kazanım` : ""].filter(Boolean).join(" · ")}</span>${dn ? `<span class="small muted tp-donem">${esc(dn.s)}</span>` : ""}</span></label>
              ${g.ids.length > 1 ? `<button type="button" class="btn ghost sm" data-ac="${esc(g.a)}" aria-expanded="${ac}">${ac ? "Gizle" : "Kazanımlar"}</button>` : ""}</div>
              ${ac ? `<div class="ogr-sec small">${g.ids.map(id => `<label class="row-gap"><input type="checkbox" data-kaz="${esc(id)}" ${T.secili.has(id) ? "checked" : ""}> ${esc(kazAd(kaz[id]))}</label>`).join("")}</div>` : ""}</div>`;
          }).join("") || `<p class="small muted">Bu derste konu yok.</p>`}</div></details>`;
      };
      const zt = T.oran.kolay + T.oran.orta + T.oran.zor;
      const kts = T.tur === "kts";
      if (kts && !T.kts) T.kts = cumaGunu();
      p.innerHTML = `<div class="bar"><h2>${T.pdf ? "Test PDF'i (kimseye verilmez)" : kts ? "Haftalık KTS" : deneme ? "Deneme oluştur" : "Ödev ver"}</h2><button class="btn ghost sm" data-v>Kapat</button></div>
        ${adimCubugu(A)}
        ${A === 1 ? `
        ${T.pdf || (on.tur && !on.takvim) ? "" : on.takvim ? `<p class="small">${esc(trTarih(on.takvim, true))} Pazar denemesi${on.grup ? ` · ${on.grup === "SAY" ? "Sayısal" : "Eşit Ağırlık"}` : ""}</p>` : `<div class="chips tp-tur" role="group" aria-label="Tür">${[["odev", "Ödev"], ["deneme", "Süreli deneme"], ["kts", "Haftalık KTS (kâğıt)"]].map(([k, a]) => `<button type="button" class="chip" data-tur="${k}" aria-pressed="${T.tur === k}">${a}</button>`).join("")}</div>`}
        ${T.tur === "kts" ? `<p class="small muted">Deneme olarak kaydedilir (Sonuçlar, deneme analizi, karnede ayrı “Haftalık KTS” çizgisi). Kaydedince kitapçık PDF'i ve kişiye özel optik formlar iner; talebe şıkları optik forma ya da telefondan (Denemeler) işaretler, optikleri “Optik oku”dan okutursunuz.</p>` : ""}

        ${deneme && !on.takvim ? `<div class="chips tp-mod" role="group" aria-label="Nasıl çözülecek">${[["telefon", "Telefonda (süreli)"], ["kagit", "Kâğıtta, şıklar telefondan"], ["optik", "Kâğıtta, optik form"]].map(([k, a]) => `<button type="button" class="chip" data-cozum="${k}" aria-pressed="${T.cozum === k}">${a}</button>`).join("")}</div>
        <p class="small muted">${T.cozum === "telefon" ? "Talebe soruları telefonda görür, süre telefonda işler." : T.cozum === "kagit" ? "Kitapçık PDF'ini basıp dağıtırsınız; talebe kâğıtta çözer, şıkları telefondan işaretler." : "Kitapçık ve optik formu basıp dağıtırsınız; formları telefonla okutursunuz. Cevap anahtarı denemeden gelir."}</p>` : ""}
        <div class="chips tp-mod" role="group" aria-label="Hazırlama şekli">${[[true, "Otomatik: ders ve soru sayısı"], [false, "Konuları ben seçerim"]].map(([k, a]) => `<button type="button" class="chip" data-oto="${k}" aria-pressed="${T.oto === k}">${a}</button>`).join("")}</div>
        ${eskiSecilir() && on2Var ? `<div class="chips" role="group" aria-label="Müfredat">${[["maarif", "Maarif (9–11. sınıf)"], ["eski", "12. sınıf (eski müfredat)"]].map(([k, a]) => `<button type="button" class="chip" data-mufredat="${k}" aria-pressed="${T.mufredat === k}">${a}</button>`).join("")}</div>
        ${eskiMi() ? `<p class="small muted">Yalnız ÖSYM'nin 2018–2026 çıkmış sorularından, yıllar karışık, bütün konulardan seçilir. Öğrencinin daha önce aldığı soru gelmez.</p>` : ""}` : ""}
        ${T.oto ? `<div class="chips" role="group" aria-label="Hazır kalıp">${[...Object.entries(SABLONLAR).map(([k, s]) => [k, s.ad]), ["", "Serbest"]].map(([k, a]) => `<button type="button" class="chip" data-sablon="${k}" aria-pressed="${T.sablon === k}">${esc(a)}</button>`).join("")}</div>` : ""}
        ${T.oto && SABLONLAR[T.sablon] ? adim(1, "Testler", "çıkarmak ya da eklemek için dokunun", `<div class="tp-testler" role="group" aria-label="Testler">${SABLONLAR[T.sablon].testler.map(([, ds, ad], i) => {
          const dg = dagilim(), var_ = ds.filter(d => d in dg), n = ds.reduce((a, d) => a + (dg[d] || 0), 0);
          return `<button type="button" class="chip" data-blok="${i}" aria-pressed="${!!var_.length}"><b>${esc(ad)}</b><span>${var_.length ? `${n} soru${var_.length < ds.length ? ` · ${var_.length}/${ds.length} ders` : ""}` : "yok"}</span></button>`;
        }).join("")}</div>`) : ""}
        ${(ic => T.oto && SABLONLAR[T.sablon] ? `<details class="small daha-ac" id="tpDersler"${T.dersAcik ? " open" : ""}><summary>Dersleri tek tek çıkar ya da ekle</summary>${ic}</details>` : adim(1, "Ders", "", ic))(`<div class="chips" role="group" aria-label="Dersler">${Object.entries(DERSLER).map(([k, v]) => `<button type="button" class="chip" data-ders="${k}" aria-pressed="${T.dersler.includes(k)}">${esc(v.ad)}</button>`).join("")}</div>`)}

        ${T.oto ? adim(2, "Ders dağılımı", `${Object.values(dagilim()).reduce((a, b) => a + b, 0)} soru`, (() => { const dg = dagilim(), ds = Object.keys(dg); return `
        ${eskiMi() ? "" : `<div class="chips" role="group" aria-label="Konular">${[["islenen", "İşlenen konulardan"], ["tum", "Bütün konulardan"]].map(([k, a]) => `<button type="button" class="chip" data-kapsam="${k}" aria-pressed="${T.kapsam === k}">${a}</button>`).join("")}</div>`}
        ${ds.length ? `<div class="tasks">${ds.map(d => { const k = otoKonular(d); return `<div class="task"><div class="t"><b>${esc(dersAdi(d))}</b><span class="small muted">${eskiMi() ? "ÖSYM çıkmış soruları" : `${k.konu} konudan`}${!eskiMi() && k.islenenYok ? " (yol haritasında işlenen yok, bütün konular)" : ""}</span></div><input type="number" class="tp-adet" min="0" max="80" inputmode="numeric" data-dagil="${d}" value="${dg[d]}" aria-label="${esc(dersAdi(d))} soru sayısı"></div>`; }).join("")}</div>
        <p class="small muted">Sayılar ${T.sablon ? "ÖSYM dağılımına" : "derslere eşit"} göre kendiliğinden bölündü; isterseniz değiştirin. ${T.sablon === "tyt" ? "Bütün derslerde konular ÖSYM oranında gelir (Türkçe 40'ta yaklaşık 25 paragraf)." : "Konuları tek tek seçmeniz gerekmez."}</p>` : `<p class="small muted">Önce ders seçin.</p>`}
        ${eskiMi() ? "" : `<label class="row-gap small"><input type="checkbox" id="tpTum" ${T.tumSinif ? "checked" : ""}> 12. sınıf konularını da kat</label>`}`; })()) : ""}
        ${T.oto ? "" : adim(2, "Konular", `${kSay} kazanım seçili`, `<div class="row-gap"><button type="button" class="btn ghost sm" id="tpIslenen">İşlenen konular</button><button type="button" class="btn ghost sm" id="tpZayif">Zayıf kazanımlar</button><button type="button" class="btn ghost sm" id="tpTemizle">Seçimi temizle</button></div>
        ${islenenIdler().length ? "" : `<p class="small muted">Yol haritasında bu derslerde işlenen konu yok; konuları kendiniz işaretleyin.</p>`}
        <div id="tpKonular">${T.dersler.map(dersBlok).join("") || `<p class="small muted">Önce ders seçin.</p>`}</div>`)}

        ${on.takvim || T.pdf ? "" : `<details class="small tp-diger"><summary><b>Başka türlü ver</b> <span class="muted">(kişiye özel tekrar, paragraf testi, bankadan elle seç…)</span></summary>
          <div class="tasks">
            <button type="button" class="task" data-yol="karma"><div class="t"><b>Kişiye özel tekrar</b><span class="small muted">Her öğrenciye kendi yanlışlarından ve zayıf konularından ayrı ödev</span></div></button>
            <button type="button" class="task" data-yol="zayif"><div class="t"><b>Kişiye özel zayıf konular</b><span class="small muted">Her öğrencinin en zayıf 5 kazanımından kısa ödev</span></div></button>
            <button type="button" class="task" data-yol="paragraf"><div class="t"><b>Sabah paragraf testini şimdi ver</b><span class="small muted">20 paragraf sorusu, bütün sınıfa</span></div></button>
            <a class="task" href="${adres("etut")}"><div class="t"><b>Cuma testi</b><span class="small muted">Etüt planındaki haftanın konularından</span></div></a>
            <a class="task" href="${adres("takvim")}"><div class="t"><b>Pazar denemeleri takvimi</b><span class="small muted">Yıl boyu Pazar denemeleri</span></div></a>
            <a class="task" href="${adres("banka")}"><div class="t"><b>Bankadan elle seç</b><span class="small muted">Soruları tek tek görerek seçin</span></div></a>
          </div></details>`}
        ` : ""}
        ${A === 2 ? `
        ${adim(3, "Zorluk", "", `<div class="chips" role="group" aria-label="Zorluk">${ZOR_SEC.map(([k, a]) => `<button type="button" class="chip" data-zor="${k}" aria-pressed="${T.zorluk === k}">${a}</button>`).join("")}</div>
        ${T.zorluk === "karisik" ? `<details class="small"><summary>İnce ayar</summary><div class="filters">${[["kolay", "Kolay %"], ["orta", "Orta %"], ["zor", "Zor %"]].map(([k, a]) => `<label class="f">${a}<input type="number" inputmode="numeric" min="0" max="100" data-oran="${k}" value="${T.oran[k]}"></label>`).join("")}</div>
          <p class="small ${zt === 100 ? "muted" : "down"}">Toplam %${zt}${zt === 100 ? "" : " (oranlar yine de ölçeklenir)"}</p></details>` : ""}`)}

        ${adim(4, T.oto ? "Toplam soru" : "Soru sayısı", T.oto ? "" : `${Object.values(konuDagilim()).reduce((a, b) => a + b, 0) || T.adet} soru`, `<div class="row-gap"><div class="chips">${(T.oto && SABLONLAR[T.sablon] && T.dersler.length ? (tam => [Math.round(tam / 2), tam])(T.dersler.reduce((a, d) => a + (SABLONLAR[T.sablon].d[d] || 10), 0)) : [10, 15, 20, 30, 40]).map(n => `<button type="button" class="chip" data-adet="${n}" aria-pressed="${!T.elleK && T.adet === n}">${n}</button>`).join("")}</div>
          <input type="number" id="tpAdet" class="tp-adet" min="1" max="120" inputmode="numeric" value="${T.adet}" aria-label="Soru sayısı"></div>
          ${!T.oto && konuDersleri().length ? (() => { const dg = konuDagilim(); return `<p class="small ara-baslik"><b>Ders ders</b> <span class="muted">(toplam ${Object.values(dg).reduce((a, b) => a + b, 0)})</span></p>
          <div class="tasks">${Object.entries(dg).map(([dd, n]) => `<div class="task"><div class="t"><b>${esc(dersAdi(dd))}</b><span class="small muted">${[...T.secili].filter(id => kaz[id] && kaz[id].ders === dd).length} kazanımdan</span></div><input type="number" class="tp-adet" min="0" max="80" inputmode="numeric" data-dersadet="${esc(dd)}" value="${n}" aria-label="${esc(dersAdi(dd))} soru sayısı"></div>`).join("")}</div>
          <p class="small muted">Toplam derslere eşit bölündü; isterseniz ders ders değiştirin.</p>`; })() : ""}`)}

        ` : ""}
        ${A === 3 ? `
        ${T.pdf ? "" : adim(5, "Kime", `${alicilar().length} öğrenci`, `${!eskiMi() && sinifSecenek.length > 1 ? `<div class="chips" role="group" aria-label="Sınıf">${[...sinifSecenek.map(s => [String(s), s + ". sınıf"]), ["hepsi", "Hepsi"]].map(([k, a]) => `<button type="button" class="chip" data-sinifk="${k}" aria-pressed="${T.sinifK === k}">${a}</button>`).join("")}</div>` : ""}
        <div class="chips" role="group" aria-label="Kime">${[["hepsi", eskiMi() ? "Bütün 12. sınıf" : "Bütün sınıf"], ["SAY", "Sayısal"], ["EA", "Eşit Ağırlık"], ...(eskiMi() ? [] : ogrGruplari).map(g => ["g:" + g.id, g.ad]), ["sec", "Öğrenci seç"]].map(([k, a]) => `<button type="button" class="chip" data-kime="${k}" aria-pressed="${T.kime === k}">${a}</button>`).join("")}</div>
        ${T.kime === "sec" ? `<div class="ogr-sec">${V.ogrenciler.filter(o => !eskiMi() || Number(o.sinif) === 12).map(o => `<label class="row-gap"><input type="checkbox" data-ogr="${esc(o.id)}" ${(T.ogr || new Set()).has(o.id) ? "checked" : ""}> ${esc(o.ad)} <span class="muted">(${ogrenciSinifEtiketi(o)})</span></label>`).join("")}</div>` : ""}
        ${(l => !eskiMi() && l.length ? `<div class="deneme-not small"><p><b>${esc(l.map(o => o.ad).join(", "))}</b> 12. sınıf, YKS'ye eski müfredatla giriyor. Bu sorular Maarif konularından seçilir.</p>${eskiSecilir() ? `<button type="button" class="btn ghost sm" id="tpEski">12. sınıf (eski müfredat) denemesine geç</button>` : ""}</div>` : "")(alicilar().filter(o => Number(o.sinif) === 12))}`)}

        ${T.pdf ? "" : kts ? adim(6, "KTS günü ve paragraf", "", `<div class="filters"><label class="f">KTS günü<input type="date" id="tpKts" min="${bugun()}" value="${esc(T.kts)}"></label>
          <label class="f">Son işaretleme günü (isteğe bağlı)<input type="date" id="tpSon" min="${bugun()}" value="${esc(T.son)}"></label>
          <label class="f">Paragraf karma (soru)<input type="number" id="tpPar" min="0" max="40" inputmode="numeric" value="${T.parAdet}"></label>
          <label class="f">Süre (dakika)<input type="number" id="tpSure" min="5" max="300" step="5" value="${T.sure}"></label></div>
        <p class="small muted">Paragraf bölümü o haftanın sabah paragraflarından (hafta başlamadıysa son 7 günün), en çok yanlış yapılanlar önce (0: paragraf yok). Talebeler testi KTS günü görür.</p>`) : adim(6, "Ne zaman", "", `${deneme && !on.takvim && !eskiMi() ? `<label class="row-gap small"><input type="checkbox" id="tpTakvim" ${T.takvim ? "checked" : ""}> Pazar denemesi olarak takvime koy (${esc(trTarih(T.takvim && T.tarih ? T.tarih : sonrakiPazar()))})</label>` : ""}
        ${T.takvim ? `<p class="small muted">Öğrenciler denemeyi o Pazar görür; son teslim Pazartesi.</p>` : `<div class="chips" role="group" aria-label="Ne zaman">${[["simdi", "Şimdi"], ["tarih", "Başka gün"]].map(([k, a]) => `<button type="button" class="chip" data-zaman="${k}" aria-pressed="${T.zaman === k}">${a}</button>`).join("")}</div>
        <div class="filters">${T.zaman === "tarih" ? `<label class="f">Açılış günü<input type="date" id="tpTarih" min="${gunEkle(bugun(), 1)}" value="${esc(T.tarih)}"></label>` : ""}
          <label class="f">Son gün (isteğe bağlı)<input type="date" id="tpSon" min="${bugun()}" value="${esc(T.son)}"></label></div>`}
        ${deneme ? `<label class="f dar-alan">Süre (dakika)<input type="number" id="tpSure" min="5" max="300" step="5" value="${T.sure}"></label>` : ""}`)}

        ` : ""}
        <div class="row-gap sona yapiskan-alt">${A === 1 ? `<button class="btn ghost" data-v>Vazgeç</button>` : `<button class="btn ghost" id="tpOnce">‹ Geri</button>`}${A < SON() ? `<button class="btn" id="tpIleri">İleri ›</button>` : `<button class="btn" id="tpOlustur">Testi oluştur</button>`}</div>`;
      $$("[data-v]", p).forEach(b => b.onclick = kapat);
      $$("[data-tur]", p).forEach(b => b.onclick = () => { T.tur = b.dataset.tur; if (T.tur !== "deneme") T.takvim = false; ciz(); });
      $$("[data-cozum]", p).forEach(b => b.onclick = () => { T.cozum = b.dataset.cozum; ciz(); });
      $$("[data-oto]", p).forEach(b => b.onclick = () => { T.oto = b.dataset.oto === "true"; T.elle = null; if (!T.oto) kalipBirak(); else if (T.tur === "deneme" && !T.kalipli) kalipKur("tyt"); ciz(); });
      $$("[data-sablon]", p).forEach(b => b.onclick = () => {
        kalipKur(b.dataset.sablon);
        if (T.sablon && T.tur === "odev" && !T.pdf) T.tur = "deneme";
        ciz();
      });
      const kalipDegis = (ds, ekle) => { const y = kalipDersDegis({ sablon: T.sablon, dersler: T.dersler, toplam: T.adet, elle: T.elle }, ds, ekle); T.dersler = y.dersler; T.elle = y.elle; T.adet = Math.max(1, y.toplam); T.sure = y.sure; ciz(); };
      $$("[data-blok]", p).forEach(b => b.onclick = () => { const ds = SABLONLAR[T.sablon].testler[+b.dataset.blok][1]; kalipDegis(ds, !ds.some(d => T.dersler.includes(d))); });
      const td = $("#tpDersler", p); if (td) td.ontoggle = () => { T.dersAcik = td.open; };
      const eskiYap = k => { T.mufredat = k; if (k === "eski") { T.takvim = false; if (T.kime.startsWith("g:")) T.kime = "hepsi"; } };
      $$("[data-mufredat]", p).forEach(b => b.onclick = () => { eskiYap(b.dataset.mufredat); ciz(); });
      const es = $("#tpEski", p); if (es) es.onclick = () => { eskiYap("eski"); ciz(); };
      $$("[data-kapsam]", p).forEach(b => b.onclick = () => { T.kapsam = b.dataset.kapsam; ciz(); });
      $$("[data-dagil]", p).forEach(i => i.onchange = () => {
        const dg = dagilim(); dg[i.dataset.dagil] = Math.max(0, Math.min(80, parseInt(i.value, 10) || 0));
        T.elle = dg; T.adet = Math.max(1, Object.values(dg).reduce((a, x) => a + x, 0)); if (T.oto && T.sablon) T.sure = kalipSuresi(T.sablon, T.adet); ciz();
      });
      $$("[data-ders]", p).forEach(b => b.onclick = () => {
        const d = b.dataset.ders, ekle = !T.dersler.includes(d);
        if (T.oto && SABLONLAR[T.sablon]) { kalipDegis([d], ekle); return; }
        T.elle = null;
        T.dersler = ekle ? [...T.dersler, d] : T.dersler.filter(x => x !== d);
        if (ekle) for (const g of gorunen().filter(g => g.ders === d && islendi(g))) for (const id of g.ids) T.secili.add(id);
        ciz();
      });
      $$("[data-konu]", p).forEach(c => {
        if (c.dataset.yarim) c.indeterminate = true;
        c.onchange = () => { const g = gruplar.find(x => x.a === c.dataset.konu); for (const id of g.ids) c.checked ? T.secili.add(id) : T.secili.delete(id); ciz(); };
      });
      $$("[data-kaz]", p).forEach(c => c.onchange = () => { c.checked ? T.secili.add(c.dataset.kaz) : T.secili.delete(c.dataset.kaz); ciz(); });
      $$("[data-sekme]", p).forEach(b => b.onclick = () => { const [d, n] = b.dataset.sekme.split("|"); T.sekme[d] = Number(n); ciz(); });
      $$("[data-ac]", p).forEach(b => b.onclick = () => { const a = b.dataset.ac; T.acik.has(a) ? T.acik.delete(a) : T.acik.add(a); ciz(); });
      if ($("#tpIslenen", p)) $("#tpIslenen", p).onclick = () => { T.secili = new Set(islenenIdler()); if (!T.secili.size) toast("Yol haritasında işlenen konu yok."); ciz(); };
      if ($("#tpTemizle", p)) $("#tpTemizle", p).onclick = () => { T.secili = new Set(); ciz(); };
      if ($("#tpTum", p)) $("#tpTum", p).onchange = e => { T.tumSinif = e.target.checked; ciz(); };
      if ($("#tpZayif", p)) $("#tpZayif", p).onclick = async e => {
        e.target.disabled = true; e.target.textContent = "Bakılıyor…";
        try {
          const W = await sinifVerisi(api, ["denemeler", "cevaplar", "ek"]);
          const ids = new Set(alicilar().map(o => o.id));
          const kb = kazanimBasarisi(W.denemeler, W.cevaplar.filter(c => c.onayli !== false && ids.has(c.ogrenci_id)), W.ek.filter(x => ids.has(x.ogrenci_id)));
          const z = Object.entries(kb).filter(([k, r]) => r.soru >= ESIK.enAzSoru && r.oran < ESIK.iyi && kaz[k] && DERSLER[kaz[k].ders]);
          if (!z.length) { toast("Zayıf kazanım bulunamadı (yeterli sonuç yok)."); ciz(); return; }
          T.secili = new Set(z.map(([k]) => k));
          T.dersler = [...new Set([...T.dersler.filter(d => z.some(([k]) => kaz[k].ders === d)), ...z.map(([k]) => kaz[k].ders)])];
          toast(`${z.length} zayıf kazanım seçildi.`); ciz();
        } catch (err) { toast(err.message); ciz(); }
      };
      $$("[data-zor]", p).forEach(b => b.onclick = () => { T.zorluk = b.dataset.zor; ciz(); });
      $$("[data-oran]", p).forEach(i => i.onchange = () => { T.oran[i.dataset.oran] = Math.max(0, Math.min(100, parseInt(i.value, 10) || 0)); ciz(); });
      $$("[data-adet]", p).forEach(b => b.onclick = () => { T.adet = +b.dataset.adet; T.elle = null; T.elleK = null; if (T.oto && T.sablon) T.sure = kalipSuresi(T.sablon, T.adet); ciz(); });
      if ($("#tpAdet", p)) $("#tpAdet", p).onchange = e => { T.adet = Math.max(1, Math.min(160, parseInt(e.target.value, 10) || 20)); T.elle = null; T.elleK = null; if (T.oto && T.sablon) T.sure = kalipSuresi(T.sablon, T.adet); ciz(); };
      $$("[data-dersadet]", p).forEach(i => i.onchange = () => {
        const dg = konuDagilim(); dg[i.dataset.dersadet] = Math.max(0, Math.min(80, parseInt(i.value, 10) || 0));
        T.elleK = dg; T.adet = Math.max(1, Object.values(dg).reduce((a, x) => a + x, 0)); ciz();
      });
      $$("[data-sinifk]", p).forEach(b => b.onclick = () => { T.sinifK = b.dataset.sinifk; ciz(); });
      $$("[data-kime]", p).forEach(b => b.onclick = () => { T.kime = b.dataset.kime; if (T.kime === "sec" && !T.ogr) T.ogr = new Set(); ciz(); });
      $$("[data-ogr]", p).forEach(c => c.onchange = () => { c.checked ? T.ogr.add(c.dataset.ogr) : T.ogr.delete(c.dataset.ogr); ciz(); });
      $$("[data-zaman]", p).forEach(b => b.onclick = () => { T.zaman = b.dataset.zaman; ciz(); });
      const tt = $("#tpTarih", p); if (tt) tt.onchange = e => { T.tarih = e.target.value; };
      const ts = $("#tpSon", p); if (ts) ts.onchange = e => { T.son = e.target.value; };
      const su = $("#tpSure", p); if (su) su.onchange = e => { T.sure = Math.max(5, Math.min(300, parseInt(e.target.value, 10) || 40)); };
      const kg = $("#tpKts", p); if (kg) kg.onchange = e => { T.kts = e.target.value; };
      const pa = $("#tpPar", p); if (pa) pa.onchange = e => { T.parAdet = Math.max(0, Math.min(40, parseInt(e.target.value, 10) || 0)); };
      const tk = $("#tpTakvim", p); if (tk) tk.onchange = e => { T.takvim = e.target.checked; if (T.takvim) { T.tarih = sonrakiPazar(); if (T.sure < 60) T.sure = 100; } ciz(); };
      $$("[data-yol]", p).forEach(b => b.onclick = () => {
        kapat();
        const yen = on.sonra || null;
        if (b.dataset.yol === "karma") karmaOdevPenceresi(ctx, yen);
        else if (b.dataset.yol === "zayif") zayifOdevPenceresi(ctx, yen);
        else if (b.dataset.yol === "paragraf") paragrafTestiVer(ctx, yen);
      });
      const secilenKazanimlar = () => T.oto ? Object.entries(dagilim()).filter(([, n]) => n > 0).flatMap(([d]) => otoKonular(d).ids).map(id => kaz[id]).filter(Boolean)
        : [...T.secili].filter(id => kaz[id] && T.dersler.includes(kaz[id].ders)).map(id => kaz[id]);
      const ust = () => { const k = p.querySelector(".tp-adimlar"); if (k) k.scrollIntoView({ block: "start" }); else p.scrollTop = 0; };
      const il = $("#tpIleri", p); if (il) il.onclick = () => {
        if (A === 1 && !secilenKazanimlar().length) { toast(T.oto ? "Ders seçin." : "En az bir konu seçin."); return; }
        A++; formCiz(); ust();
      };
      const on_ = $("#tpOnce", p); if (on_) on_.onclick = () => { A--; formCiz(); ust(); };
      if ($("#tpOlustur", p)) $("#tpOlustur", p).onclick = e => uret(e.target, "Testi oluştur");
    };
    // Seçimlere göre soruları bankadan seçer ve önizlemeyi açar ("Testi oluştur", "Yeniden oluştur", cümle ekranı)
    const uret = async (dugme, yazi) => {
        const kazanimlar = T.oto ? Object.entries(dagilim()).filter(([, n]) => n > 0).flatMap(([d]) => otoKonular(d).ids).map(id => kaz[id]).filter(Boolean)
          : [...T.secili].filter(id => kaz[id] && T.dersler.includes(kaz[id].ders)).map(id => kaz[id]);
        if (!kazanimlar.length) { toast(T.oto ? "Ders ve soru sayısı seçin." : "En az bir konu seçin."); return; }
        if (!T.pdf && !alicilar().length) { toast("En az bir öğrenci seçin."); return; }
        if (!T.pdf && T.tur !== "kts" && !T.takvim && T.zaman === "tarih" && !T.tarih) { toast("Açılış gününü seçin."); return; }
        if (T.tur === "kts" && !T.kts) { toast("KTS gününü seçin."); return; }
        // Kazanımlar konu sırasıyla (ders içinde müfredat sırası)
        const sira = new Map(gruplar.flatMap(g => g.ids).map((id, i) => [id, i]));
        kazanimlar.sort((a, b) => (sira.get(a.id) ?? 1e9) - (sira.get(b.id) ?? 1e9));
        dugme.disabled = true; dugme.textContent = "Sorular seçiliyor…";
        const eskiAd = test ? test.ad : "";
        try {
          let havuz, r;
          if (eskiMi()) {
            // 12. sınıf: ders ders, ÖSYM çıkmış sorularından (lib/eskiMufredat.js); işlenen konu ve Maarif kazanımı aranmaz
            const dg = dagilim(), h = haric(), zor = T.zorluk === "karisik" ? T.oran : T.zorluk, tum = await eskiHavuz(api, kalipSinavi());
            r = { sorular: [], notlar: ["Yalnız ÖSYM 2018–2026 çıkmış soruları; konular ÖSYM oranında, yıllar karışık."], zorluk: { 1: 0, 2: 0, 3: 0 }, eksik: 0 }; havuz = [];
            for (const d of OTO_SIRA.filter(x => dg[x] > 0)) {
              const hv = tum.filter(s => s.ders === d), kz = [...new Set(hv.map(s => s.kazanim_id))].sort((a, b) => (sira.get(a) ?? 1e9) - (sira.get(b) ?? 1e9));
              const x = testSec(hv, { kazanimlar: kz, zorluk: zor, adet: dg[d], haric: h, agirlik: eskiAgirlik(hv) });
              r.sorular.push(...x.sorular); havuz.push(...hv); r.eksik += x.eksik;
              if (x.eksik) r.notlar.push(`${dersAdi(d)}: ${dg[d]} yerine ${x.sorular.length} soru (öğrencinin görmediği çıkmış soru yetmedi).`);
            }
            if (T.sablon.startsWith("ayt") && dg.mat) r.notlar.push("Bankada integral sorusu yok; bu denemede de çıkmaz.");
          } else if (T.oto || konuDersleri().length) {
            // Ders ders ayrı seçim: her derse kendi sayısı; bir dersin sorusu öbürüne geçmez (otomatik ve konuları ben seçerim)
            const dg = T.oto ? dagilim() : konuDagilim(), h = haric(), zor = T.zorluk === "karisik" ? T.oran : T.zorluk;
            const tytOranli = T.oto && T.sablon === "tyt"; // konular ÖSYM oranında (lib/tytOran.js)
            r = { sorular: [], notlar: tytOranli ? ["Sorular bütün derslerde ÖSYM'nin 2018–2026 TYT konu oranına göre dağıtıldı."] : [], zorluk: { 1: 0, 2: 0, 3: 0 }, eksik: 0 }; havuz = [];
            await havuzGetir(api, kazanimlar.filter(k => dg[k.ders] > 0)); // bütün dersler aynı anda iner; aşağıda önbellekten
            for (const d of Object.keys(dg).filter(x => dg[x] > 0).sort((a, b) => (OTO_SIRA.indexOf(a) + 1 || 99) - (OTO_SIRA.indexOf(b) + 1 || 99))) {
              const kz = kazanimlar.filter(k => k.ders === d);
              if (!kz.length) { r.notlar.push(`${dersAdi(d)}: bankada konu yok.`); r.eksik += dg[d]; continue; }
              const hv = await havuzGetir(api, kz);
              const x = await testOlustur(api, { kazanimlar: kz, zorluk: zor, adet: dg[d], haric: new Set([...h, ...r.sorular.map(s => s.id)]), havuz: hv, agirlik: tytOranli && ORANLI_DERS.includes(d) ? tytAgirlik(kz) : null });
              r.sorular.push(...x.sorular); havuz.push(...hv); r.eksik += x.eksik;
              for (const z of [1, 2, 3]) r.zorluk[z] += (x.zorluk && x.zorluk[z]) || 0;
              if (x.sorular.length < dg[d]) r.notlar.push(`${dersAdi(d)}: ${dg[d]} yerine ${x.sorular.length} soru (bankada yeni soru yetmedi).`);
            }
          } else {
            havuz = await havuzGetir(api, kazanimlar);
            r = await testOlustur(api, { kazanimlar, zorluk: T.zorluk === "karisik" ? T.oran : T.zorluk, adet: T.adet, haric: haric(), havuz });
          }
          if (!r.sorular.length) { toast("Bu konularda bankada yeni soru bulunamadı.", 4000); dugme.disabled = false; dugme.textContent = yazi; return; }
          await soruDoldur(api, r.sorular); // yalnız seçilenlerin resmi
          test = { ...r, kazanimlar: eskiMi() ? [...new Set(havuz.map(s => s.kazanim_id))].map(id => kaz[id]).filter(Boolean) : kazanimlar, havuz, eski: eskiMi(), ad: eskiAd, paragraf: [] };
          if (T.tur === "kts" && T.parAdet > 0) {
            const hp = haftaninParagraflari(odevler, satirlar, T.kts), konuIds = new Set(r.sorular.map(x => x.id));
            const sec = hp.ids.filter(id => !konuIds.has(id)).slice(0, T.parAdet);
            test.parAralik = `${hp.gecen ? "son 7 gün" : "bu hafta"}, ${trTarih(hp.pzt)}–${trTarih(hp.son)}`;
            test.paragraf = sec.length ? await api.sorular({ idler: sec }).then(l => { const m = Object.fromEntries(l.map(x => [x.id, x])); return sec.map(id => m[id]).filter(Boolean); }) : [];
            if (test.paragraf.length < T.parAdet) test.notlar = [...test.notlar, `${hp.gecen ? "KTS haftası henüz başlamadı; son 7 gün" : "Bu hafta"} (${trTarih(hp.pzt)}–${trTarih(hp.son)}) ${hp.test ? `${hp.test} sabah paragraf testinden ${test.paragraf.length} soru alınabildi.` : "sabah paragraf testi yok; paragraf bölümü boş."}`];
          }
          ciz();
        } catch (err) { toast(err.message); dugme.disabled = false; dugme.textContent = yazi; }
    };

    // ---------- 2. adım: önizleme ----------
    const onizleCiz = () => {
      const deneme = T.tur === "deneme", kts = T.tur === "kts", s = test.sorular, par = kts ? test.paragraf || [] : [];
      const dersler = [...new Set(s.map(x => x.ders))];
      const konular = [...new Set(test.kazanimlar.map(k => k.konu))];
      if (!test.ad && kts) test.ad = `Haftalık KTS · ${trTarih(T.kts)}`;
      if (!test.ad && T.oto && SABLONLAR[T.sablon] && !T.takvim) test.ad = `${SABLONLAR[T.sablon].ad}${(tl => tl.length < SABLONLAR[T.sablon].testler.length ? " " + tl.join(", ") : "")(SABLONLAR[T.sablon].testler.filter(([, ds]) => ds.some(d => T.dersler.includes(d))).map(x => x[2]))} denemesi${test.eski ? " (12. sınıf)" : ""} · ${trTarih(T.zaman === "tarih" && T.tarih ? T.tarih : bugun())}`;
      if (!test.ad) test.ad = T.takvim ? `Pazar denemesi · ${trTarih(T.tarih)}` : `${dersler.map(dersAdi).join(" + ")} · ${konular.length === 1 ? konular[0] : deneme ? "deneme" : "karma"} · ${trTarih(T.zaman === "tarih" && T.tarih ? T.tarih : bugun())}`;
      const z = { 1: 0, 2: 0, 3: 0 }; for (const x of s) z[zorOf(x)]++;
      const alan = uygunAlan(s);
      const kimler = alicilar().filter(o => !alan || o.alan === alan);
      p.innerHTML = `<div class="bar"><h2>Önizleme</h2><button class="btn ghost sm" data-v>Kapat</button></div>${on.onizle ? "" : adimCubugu(4)}
        <label class="f">${kts ? "KTS adı" : deneme ? "Deneme adı" : "Ödev adı"}<input type="text" id="tpAd" maxlength="100" value="${esc(test.ad)}"></label>
        ${kts ? `<p class="small"><b>${s.length + par.length} soru</b> · konu testi ${s.length}${par.length ? ` + paragraf karma ${par.length}` : ""}${(() => { const tr = s.filter(x => x.ders === "tr"), dl = tr.filter(x => turkceParcasi(kaz[x.kazanim_id]) === "dil").length, pr = tr.length - dl + par.length; return dl + pr ? ` · Türkçe: dil bilgisi ${dl}, paragraf ${pr}` : ""; })()} · KTS günü ${esc(trTarih(T.kts))}${T.son ? ` · son işaretleme ${esc(trTarih(T.son))}` : ""}</p>` : ""}
        <p class="small"><b>${s.length} soru</b> · ${dersler.map(d => `${esc(dersAdi(d))} ${s.filter(x => x.ders === d).length}`).join(" · ")} · ${[1, 2, 3].filter(k => z[k]).map(k => `${z[k]} ${ZORLUK[k].toLocaleLowerCase("tr")}`).join(", ")}${deneme ? ` · ${T.sure} dakika` : ""}</p>
        ${T.pdf ? `<p class="small muted">Kimseye verilmez; yalnız PDF iner (sorular, son sayfada cevap anahtarı).</p>` : ""}<p class="small muted"${T.pdf ? " hidden" : ""}>${kimler.length} öğrenciye${alan && kimler.length < alicilar().length ? ` (yalnız ${alan === "SAY" ? "Sayısal" : "Eşit Ağırlık"}: sorular bu alana ait)` : ""} · ${T.takvim ? `${trTarih(T.tarih)} Pazar açılır` : T.zaman === "tarih" ? `${trTarih(T.tarih)} açılır` : "hemen açılır"}${!T.takvim && T.son ? ` · son gün ${trTarih(T.son)}` : ""}</p>
        ${test.notlar.length ? `<div class="deneme-not small">${test.notlar.map(n => `<p>${esc(n)}</p>`).join("")}</div>` : ""}
        <div class="tk-sorular">${s.map((x, i) => `<div class="tk-soru"><div class="small"><b>${i + 1}.</b> ${esc(dersAdi(x.ders))} · ${esc(kazAd(kaz[x.kazanim_id]) || x.konu || "")} · ${test.eski ? `ÖSYM ${x.yil} · ` : ""}<span class="zor-pill z${zorOf(x)}">${ZORLUK[zorOf(x)]}</span></div>
          ${soruKirp(x, { alt: `Soru ${i + 1}` })}<button type="button" class="btn ghost sm" data-yenile="${esc(x.id)}">↻ Başka soru</button></div>`).join("")}</div>
        ${par.length ? `<h3>Paragraf karma · ${esc(test.parAralik || "bu haftanın soruları")}</h3><div class="tk-sorular">${par.map((x, i) => `<div class="tk-soru"><div class="small"><b>${s.length + i + 1}.</b> Paragraf</div>${soruKirp(x, { alt: `Soru ${s.length + i + 1}` })}</div>`).join("")}</div>` : ""}
        ${T.pdf || kts || T.takvim || T.zaman === "tarih" ? "" : `<label class="row-gap small"><input type="checkbox" id="tpBildir" ${T.bildir ? "checked" : ""}> Öğrencilere bildirim gönder</label>`}
        <div class="row-gap sona yapiskan-alt"><button class="btn ghost" id="tpGeri">‹ Geri</button><button class="btn ghost" id="tpYeniden">Yeniden oluştur</button><button class="btn${T.pdf ? "" : " ghost"}" id="tpPdf" title="Kimseye vermeden: sorular ve en sonda cevap anahtarı">${T.pdf ? "PDF indir" : "Yalnız PDF"}</button>${T.pdf ? "" : `<button class="btn" id="tpVer">${kts ? "KTS'yi kaydet" : deneme ? "Denemeyi ver" : "Ödevi ver"}</button>`}</div>`;
      soruBuyutBagla(p, [...s, ...par]);
      $$("[data-v]", p).forEach(b => b.onclick = kapat);
      $("#tpAd", p).oninput = e => { test.ad = e.target.value; };
      $("#tpGeri", p).onclick = () => { if (on.onizle) { kapat(); return; } test = null; ciz(); };
      $("#tpYeniden", p).onclick = e => uret(e.target, "Yeniden oluştur"); // ders dağılımı ve ÖSYM oranı korunur
      const bl = $("#tpBildir", p); if (bl) bl.onchange = e => { T.bildir = e.target.checked; };
      // Öğrenciye vermeden yalnız PDF: kitapçık düzeninde sorular, en sonda cevap anahtarı; hiçbir şey kaydedilmez
      $("#tpPdf", p).onclick = async e => {
        const b = e.target; b.disabled = true; b.textContent = "Hazırlanıyor…";
        try {
          const ad = ($("#tpAd", p).value || "").trim() || test.ad, tum = [...s, ...par];
          const sm = Object.fromEntries(tum.map(x => [x.id, x]));
          const bolumler = testDuzeni(dersler, T.oto ? T.sablon : "", dersAdi).flatMap(td => td.dersler.map(d => {
            const l = s.filter(x => x.ders === d).map(x => x.id); return { ad: dersAdi(d), ders: d, test: td.ad, soru_idler: l, adet: l.length };
          })).filter(x => x.adet);
          if (par.length) bolumler.push({ ad: "Paragraf", test: "PARAGRAF TESTİ", soru_idler: par.map(x => x.id), adet: par.length });
          const sanal = { soru_idler: bolumler.flatMap(x => x.soru_idler), plan: { bolumler } };
          const gruplar = testGruplari(sanal);
          const [anahtar, testler] = await Promise.all([api.soruAnahtari(sanal.soru_idler), Promise.all(gruplar.map(async g => ({
            ad: g.ad, sorular: await Promise.all(g.ids.map(async (id, i) => ({ no: g.ilkNo + i, ders: sm[id].ders, resim: await soruResmi(sm[id]), yedek: "(soru görseli alınamadı)", parca: (g.parcalar.find(x => x.ids.includes(id)) || {}).ad || "" })))
          })))]);
          const sayfa = await kitapcikCiz(testler, { baslik: ad, alt: deneme || kts ? "Deneme Sınavı" : "", sure: deneme ? T.sure : null, kapak: deneme || kts });
          const ca = cevapAnahtariCiz(gruplar.map(g => ({ ad: g.ad, satirlar: g.ids.map((id, i) => ({ no: g.ilkNo + i, cevap: anahtar[id] || "" })) })), { baslik: ad });
          await indir(pdfYap([...sayfa, ...ca]), `${ad.toLocaleLowerCase("tr-TR").replace(/[^a-z0-9çğıöşü]+/gi, "-").replace(/^-|-$/g, "") || "test"}.pdf`);
          const eksik = testler.reduce((a, x) => a + x.sorular.filter(q => !q.resim).length, 0), cevapsiz = sanal.soru_idler.filter(id => !anahtar[id]).length;
          toast(`PDF indi: ${sanal.soru_idler.length} soru, son sayfada cevap anahtarı. Kimseye verilmedi.${eksik ? ` ${eksik} sorunun görseli alınamadı.` : ""}${cevapsiz ? ` ${cevapsiz} sorunun cevabı yok (–).` : ""}`, 6000);
        } catch (err) { toast("PDF hazırlanamadı: " + err.message, 5000); }
        b.disabled = false; b.textContent = T.pdf ? "PDF indir" : "Yalnız PDF";
      };
      $$("[data-yenile]", p).forEach(b => b.onclick = async () => {
        const y = await tekSoruYenile(api, { sorular: test.sorular, id: b.dataset.yenile, ...(test.eski ? (e => ({ kazanimlar: test.kazanimlar.filter(k => k.ders === e.ders), havuz: test.havuz.filter(s => s.ders === e.ders), kalkan: new Set() }))(test.sorular.find(s => s.id === b.dataset.yenile)) : { kazanimlar: test.kazanimlar, havuz: test.havuz }), haric: haric() });
        if (!y) { toast("Yerine konacak yeni soru kalmadı."); return; }
        try { await soruDoldur(api, y); } catch (err) { toast(err.message); return; }
        const sc = p.scrollTop; test.sorular = y; onizleCiz(); p.scrollTop = sc; toast("Soru değişti.");
      });
      if ($("#tpVer", p)) $("#tpVer", p).onclick = async e => {
        const ad = ($("#tpAd", p).value || "").trim();
        if (!ad) { toast("Adı yazın."); return; }
        if (!kimler.length) { toast("Bu sorulara uygun öğrenci yok."); return; }
        e.target.disabled = true;
        const ids = s.map(x => x.id);
        const planBilgi = { ...(grupSecili() ? { ogrenci_grubu: grupSecili().ad } : {}), ...(T.oto ? { oto: { sablon: T.sablon || null, kapsam: test.eski ? "tum" : T.kapsam, ...(test.eski ? { mufredat: "eski" } : {}) } } : {}), tur: "test", kazanimlar: test.kazanimlar.map(k => k.id).slice(0, 300), zorluk: T.zorluk === "karisik" ? { ...T.oran } : T.zorluk };
        try {
          if (T.takvim) {
            // Pazar denemesi: takvim sayfası grup başına bir deneme bekler (plan.takvim + plan.grup + baslangic)
            const gruplar2 = [...new Set(kimler.map(o => o.alan).filter(a => a === "SAY" || a === "EA"))];
            let son = null;
            for (const g of gruplar2) {
              son = await api.odevKaydet({ ad: `Haftalık deneme · ${trTarih(T.tarih)} · ${g}`, aciklama: `Pazar denemesi: ${ids.length} soru, ${T.sure} dakika. Pazar günü aç; “Başla”ya basınca süre başlar. En geç Pazartesi teslim et.`,
                soru_idler: ids, son_tarih: gunEkle(T.tarih, 1), durum: "acik", tur: "deneme", sure_dk: T.sure, baslangic: T.tarih,
                plan: { ...planBilgi, grup: g, takvim: true, bolumler: [{ ad: ad, dersler, sinif: [], adet: ids.length, soru_idler: ids }] },
                ogrenci_idler: kimler.filter(o => o.alan === g).map(o => o.id) });
            }
            kapat(); toast(`${trTarih(T.tarih)} Pazar denemesi takvime kondu.`);
            T.takvim = false; T.secili = null;
            if (on.sonra) on.sonra(); else yonlen("takvim");
            return;
          }
          if (kts) {
            // Test test bölüm (plan.bolumler[].test; kitapçık ve öğrencinin işaret ekranı aynı sırada, numara her testte 1'den).
            // Türkçe tek test (12h-v53): kitapçıkta altında "Dil bilgisi" ve "Paragraf" başlıkları, işaret ekranında tek
            // Türkçe; sonuçta iki ayrı net. Haftanın sabah paragraflarından seçilenler Paragraf'a girer.
            const KZ = await kazanimHaritasi(api).catch(() => ({}));
            const trS = s.filter(x => x.ders === "tr"), sIds = new Set(s.map(x => x.id));
            const dil = trS.filter(x => turkceParcasi(KZ[x.kazanim_id]) === "dil").map(x => x.id);
            const prg = [...trS.filter(x => turkceParcasi(KZ[x.kazanim_id]) !== "dil").map(x => x.id), ...par.map(x => x.id).filter(id => !sIds.has(id))];
            const tr = dersAdi("tr");
            const bolumler = [
              { test: tr, ad: "Dil bilgisi", soru_idler: dil }, { test: tr, ad: "Paragraf", soru_idler: prg },
              // Geometri ayrı test değil, Matematik testinin içinde (hoca, 20 Aralık)
              ...dersler.filter(d => d !== "tr" && d !== "geo").flatMap(d => (d === "mat" ? ["mat", "geo"] : [d]).filter(x => dersler.includes(x)))
                .concat(dersler.includes("geo") && !dersler.includes("mat") ? ["geo"] : [])
                .map(d => ({ test: dersAdi(d === "geo" ? "mat" : d), ad: dersAdi(d), ders: d, soru_idler: s.filter(x => x.ders === d).map(x => x.id) })),
            ].filter(b => b.soru_idler.length).map(b => ({ ...b, adet: b.soru_idler.length }));
            // 12h-v57: KTS bir deneme (tur "deneme"): Sonuçlar, deneme analizi, karnede kendi çizgisi. Cevap optik formdan
            // (hoca okutur) ya da öğrencinin telefonundan (Denemeler); ikisi de olur (plan.cozum "kagit" + plan.optik).
            const k = { ad, aciklama: "Haftalık KTS: kitapçıkta çöz, cevaplarını optik forma işaretle; istersen şıkları buradan da işaretleyebilirsin. Soru numaraları kitapçıktakiyle aynı.",
              son_tarih: T.son || gunEkle(T.kts, 2), durum: "acik", tur: "deneme", sure_dk: T.sure, soru_idler: bolumler.flatMap(b => b.soru_idler), ogrenci_idler: kimler.map(o => o.id),
              plan: { ...planBilgi, tur: "kts", kagit: true, cozum: "kagit", optik: true, optik_duzen: "ikili", bolumler } };
            if (T.kts > bugun()) k.baslangic = T.kts;
            const o = await api.odevKaydet(k);
            kapat(); toast(`KTS kaydedildi (${k.soru_idler.length} soru, ${kimler.length} öğrenci).`, 4000);
            T.kts = ""; T.secili = null;
            if (on.sonra) on.sonra(o); else yonlen("odev-detay", { id: o.id, indir: "1" });
            return;
          }
          const kayit = { ad, aciklama: null, son_tarih: T.son || null, durum: "acik", soru_idler: ids, ogrenci_idler: kimler.map(o => o.id), plan: planBilgi };
          // Otomatik denemede sonuç ders ders görünsün
          if (T.oto && dersler.length > 1) kayit.plan = { ...planBilgi, bolumler: dersler.map(d => { const l = s.filter(x => x.ders === d).map(x => x.id); return { ad: dersAdi(d), soru_idler: l, adet: l.length }; }) };
          // Her deneme (telefonda da) TYT test düzeninde: kitapçık PDF'i test test, numara testte 1'den
          if (deneme) {
            const bolumler = testDuzeni(dersler, T.oto ? T.sablon : "", dersAdi).flatMap(td => td.dersler.map(d => {
              const l = s.filter(x => x.ders === d).map(x => x.id); return { ad: dersAdi(d), ders: d, test: td.ad, soru_idler: l, adet: l.length };
            })).filter(b => b.adet);
            if (bolumler.length) { kayit.soru_idler = bolumler.flatMap(b => b.soru_idler); kayit.plan = { ...kayit.plan, bolumler }; }
          }
          const kagitDn = deneme && T.cozum !== "telefon";
          if (kagitDn) {
            kayit.plan = { ...kayit.plan, kagit: true, cozum: T.cozum, ...(T.cozum === "optik" ? { optik_duzen: "ikili" } : {}) };
            kayit.aciklama = T.cozum === "optik" ? "Kâğıt deneme: kitapçıkta çöz, cevaplarını optik forma işaretle. Sonucun hocan formu okutunca burada görünür."
              : "Kâğıt deneme: kitapçıkta çöz, şıklarını buraya işaretle. Soru numaraları kitapçıktakiyle aynı.";
          }
          if (T.zaman === "tarih" && T.tarih) kayit.baslangic = T.tarih;
          if (deneme) Object.assign(kayit, { tur: "deneme", sure_dk: T.sure });
          const o = await api.odevKaydet(kayit);
          if (T.bildir && !kayit.baslangic && !(kagitDn && T.cozum === "optik")) {
            const dnSayfa = test.eski ? "Bugün" : "Denemeler"; // 12. sınıfta hocanın denemesi Bugün ve Testlerim'de çıkar
            const b = kagitDn ? { baslik: "Kâğıt deneme: " + o.ad, metin: `${ids.length} soru. Kitapçıkta çöz, şıklarını “${dnSayfa}” sayfasından işaretle.` }
              : deneme
              ? { baslik: "Yeni deneme: " + o.ad, metin: `${ids.length} soru, ${T.sure} dakika${o.son_tarih ? `, son gün ${trTarih(o.son_tarih)}` : ""}. “${dnSayfa}” sayfasından aç; “Başla”ya basınca süre başlar.` }
              : { baslik: "Yeni ödev: " + o.ad, metin: `${ids.length} soruluk ödev${o.son_tarih ? `, son gün ${trTarih(o.son_tarih)}` : ""}. “Ödevler” sayfasından çöz.` };
            try {
              if (kimler.length === V.ogrenciler.length) await api.bildirimGonder({ ...b, alici_id: "*" });
              else for (const x of kimler) await api.bildirimGonder({ ...b, alici_id: x.id });
            } catch (err) { toast("Verildi ama bildirim gönderilemedi: " + err.message); }
          }
          kapat(); toast(`${deneme ? "Deneme" : "Ödev"} ${kimler.length} öğrenciye verildi.`);
          if (on.sonra) on.sonra(o); else yonlen("odev-detay", { id: o.id });
        } catch (err) { toast(err.message); e.target.disabled = false; }
      };
    };
    if (on.onizle) {
      p.innerHTML = `<h2>Sorular seçiliyor…</h2><p class="muted">Bankadan sorular seçiliyor, birazdan açılır.</p>`;
      uret(document.createElement("button"), "").then(() => { if (!test) kapat(); });
    } else ciz();
  });
}

// ======================= Zayıflığa göre ödev =======================
// Her öğrenciye kendi zayıf kazanımlarından (deneme + ödev + çalışma) ayrı bir ödev.
export async function zayifOdevPenceresi(ctx, yenile) {
  const { api } = ctx;
  const V = await sinifVerisi(api);
  if (!V.ogrenciler.length) { toast("Öğrenci yok."); return; }
  pencere(`<h2>Zayıflığa göre ödev</h2>
    <p class="small muted">Her öğrenciye en zayıf 5 kazanımından (%70 altı, en az 3 soru) ayrı ödev; önceden verilen soru gelmez.</p>
    <div class="filters">
      <label class="f">Soru sayısı<select id="zadet">${secenekler([[10, "10 soru"], [15, "15 soru"], [20, "20 soru"]], 10)}</select></label>
      <label class="f">Sınıf<select id="zsinif">${secenekler(SINIFLAR, S.sinif)}</select></label>
      <label class="f">Son tarih (isteğe bağlı)<input type="date" id="zson" min="${bugun()}"></label>
    </div>
    ${ogrenciKutulari(V.ogrenciler)}
    <div id="zsonuc"></div>
    <label class="row-gap small"><input type="checkbox" id="zbildir" checked> Öğrencilere bildirim gönder</label>
    <div class="row-gap sona"><button class="btn ghost" data-v>Vazgeç</button><button class="btn" data-y>Hazırla</button></div>`, (p, kapat) => {
    let plan = null;
    const yBtn = $("[data-y]", p), sonuc = $("#zsonuc", p);
    const sifirla = () => { plan = null; sonuc.innerHTML = ""; yBtn.textContent = "Hazırla"; yBtn.disabled = false; };
    $$("select, [data-ogr]", p).forEach(x => x.addEventListener("change", sifirla));
    $("[data-v]", p).onclick = kapat;
    const hazirla = async () => {
      const adet = +$("#zadet", p).value, sinif = $("#zsinif", p).value;
      const secili = new Set($$("[data-ogr]", p).filter(c => c.checked).map(c => c.dataset.ogr));
      if (!secili.size) { toast("En az bir öğrenci seçin."); return; }
      yBtn.disabled = true; sonuc.innerHTML = yukleniyor("Öğrencilerin sonuçlarına bakılıyor…");
      const [W, kaz, odevler, satirlar] = await Promise.all([sinifVerisi(api, ["denemeler", "cevaplar", "ek"]), kazanimHaritasi(api), api.odevler().then(hocaOdevleri), api.odevOgrencileri({})]);
      const om = Object.fromEntries(odevler.map(o => [o.id, o]));
      const cevaplar = W.cevaplar.filter(c => c.onayli !== false);
      const ogrler = V.ogrenciler.filter(o => secili.has(o.id));
      // Önce herkesin zayıf kazanımları; sonra gereken derslerin soruları
      const ham = ogrler.map(o => {
        const kb = kazanimBasarisi(W.denemeler, cevaplar.filter(c => c.ogrenci_id === o.id), W.ek.filter(e => e.ogrenci_id === o.id));
        const veri = Object.values(kb).some(r => r.soru > 0);
        const zayif = sirala(Object.entries(kb).filter(([k, r]) => r.soru >= 3 && r.oran < 0.7 && kaz[k] && sinifUyar(kaz[k], sinif)), ([, r]) => r.oran);
        return { o, veri, zayif };
      });
      const dersler = [...new Set(ham.flatMap(h => h.zayif.map(([k]) => kaz[k].ders)).filter(d => DERSLER[d]))];
      try { await Promise.all(dersler.map(d => dersSorulari(api, d))); } catch (err) { sonuc.innerHTML = bos(err.message); yBtn.disabled = false; return; }
      const kazSorulari = {};
      for (const d of dersler) for (const s of SORU_ONBELLEK.get(d)) if (s.kazanim_id) (kazSorulari[s.kazanim_id] || (kazSorulari[s.kazanim_id] = [])).push(s);
      plan = ham.map(({ o, veri, zayif }) => {
        if (!veri) return { o, durum: "Henüz deneme, ödev ya da çalışma sonucu yok; atlandı." };
        if (!zayif.length) return { o, durum: "%70'in altında kazanımı yok (ya da yeterli veri yok); atlandı." };
        const onceki = new Set(satirlar.filter(s => s.ogrenci_id === o.id && om[s.odev_id]).flatMap(s => om[s.odev_id].soru_idler || []));
        const secilen = [];
        for (const [k, r] of zayif) {
          if (secilen.length >= 5) break;
          const sira = r.oran < 0.4 ? { 1: 0, 2: 1, 0: 2, 3: 3 } : { 2: 0, 3: 1, 0: 2, 1: 3 };
          const havuz = sirala(karistir((kazSorulari[k] || []).filter(s => !onceki.has(s.id))), s => sira[ZORLUK[s.zorluk] ? s.zorluk : 0]);
          if (havuz.length) secilen.push({ k, r, havuz });
        }
        const sorular = Object.fromEntries(secilen.map(x => [x.k, []]));
        let n = 0;
        while (n < adet && secilen.some(x => x.havuz.length)) for (const x of secilen) if (n < adet && x.havuz.length) { sorular[x.k].push(x.havuz.shift()); n++; }
        return { o, zayif: secilen.map(x => ({ k: x.k, r: x.r, n: sorular[x.k].length })), sorular: secilen.flatMap(x => sorular[x.k]),
          durum: secilen.length ? "" : "Zayıf kazanımları var ama bankada bu kazanımlardan yeni soru yok; atlandı." };
      });
      const verilecek = plan.filter(x => x.sorular && x.sorular.length);
      sonuc.innerHTML = `<div class="zayif-plan">${plan.map(x => `<div class="zayif-ogr">
        <div class="bar"><b>${esc(x.o.ad)}</b>${x.sorular && x.sorular.length ? pill(`${x.sorular.length} soru bulundu`, x.sorular.length < adet ? "m" : "g") : pill("Atlanacak", "n")}</div>
        ${x.durum ? `<span class="small muted">${esc(x.durum)}</span>` : `<ul class="small">${x.zayif.map(z => `<li>${esc(kazAdi(kaz[z.k]) || "Konu")} <span class="muted">· ${esc(dersAdi(kaz[z.k].ders))} · %${Math.round(z.r.oran * 100)} · ${z.n} soru</span></li>`).join("")}</ul>
          ${x.sorular.length < adet ? `<span class="small muted">${adet} soru istendi; bankada bu kazanımlardan ${x.sorular.length} yeni soru var.</span>` : ""}`}
      </div>`).join("")}</div>`;
      yBtn.disabled = !verilecek.length;
      yBtn.textContent = verilecek.length ? `Ödevleri ver (${verilecek.length} öğrenci)` : "Verilecek ödev yok";
    };
    const ver = async () => {
      const verilecek = plan.filter(x => x.sorular && x.sorular.length);
      const son_tarih = $("#zson", p).value || null, bildir = $("#zbildir", p).checked;
      yBtn.disabled = true; let tamam = 0;
      try {
        for (const x of verilecek) {
          const aciklama = ("Zayıf kazanımların: " + x.zayif.map(z => `${kazAdi(KAZ[z.k]) || "Konu"} (%${Math.round(z.r.oran * 100)})`).join(", ")).slice(0, 400);
          const o = await api.odevKaydet({ ad: `Kişisel · ${x.o.ad} · zayıf konular · ${trTarih(bugun())}`.slice(0, 100), aciklama, son_tarih, durum: "acik", soru_idler: x.sorular.map(s => s.id), ogrenci_idler: [x.o.id] });
          tamam++;
          if (bildir) await api.bildirimGonder({ alici_id: x.o.id, baslik: "Sana özel ödev", metin: `Zayıf konularından ${x.sorular.length} soruluk ödev${o.son_tarih ? `, son gün ${trTarih(o.son_tarih)}` : ""}. “Ödevler” sayfasından çöz.` }).catch(() => {});
        }
        kapat(); toast(`${tamam} öğrenciye kişisel ödev verildi.`); if (yenile) yenile();
      } catch (err) { toast((tamam ? `${tamam} ödev verildi, sonra hata: ` : "") + err.message, 4000); if (tamam) { kapat(); if (yenile) yenile(); } else yBtn.disabled = false; }
    };
    yBtn.onclick = () => (plan ? ver() : hazirla()).catch(err => { toast(err.message); yBtn.disabled = false; });
  });
}

// ======================= Karma tekrar ödevi =======================
// Her öğrenciye derslerin karıştığı bir tekrar ödevi: (a) son 60 günde yanlış yaptığı kazanımlar
// (deneme + ödev), (b) en zayıf kazanımları (en az 3 soru, %70 altı), (c) yol haritasında ayı geçmiş
// konular. O öğrenciye önceden verilmiş sorular seçilmez. Zorluk karışımı: %30 kolay, %50 orta, %20 zor.
const KAYNAK_PAY = [["a", 0.4], ["b", 0.35], ["c", 0.25]];
const KAYNAK_ETIKET = { a: "Son yanlışlar", b: "Zayıf kazanımlar", c: "Geçmiş konular" };
const ZOR_PAY = { 1: 0.3, 2: 0.5, 3: 0.2 };
const DERS_SIRA = Object.keys(DERSLER);
const karmaSure = n => Math.max(5, Math.round(n * 1.3));

// Kazanımları derslere göre sırayla dizer (mat, tr, fiz, mat, tr, …): ödevde dersler karışsın
function derseGoreKaristir(l, ders) {
  const g = new Map();
  for (const x of l) { const d = ders(x); if (!g.has(d)) g.set(d, []); g.get(d).push(x); }
  const kuyruklar = karistir([...g.values()]), out = [];
  while (kuyruklar.some(q => q.length)) for (const q of kuyruklar) if (q.length) out.push(q.shift());
  return out;
}

// Bir öğrenci için soru seçimi. kaynaklar: {a: [kazanim_id], b: [...], c: [...]} (öncelik sırasıyla)
function karmaSec(adet, kaynaklar, kazSorulari, onceki, uygun) {
  const alinan = new Set(), secilen = [], zSay = { 1: 0, 2: 0, 3: 0 };
  const kazSay = {}; // kazanım başına alınan soru
  const kazDers = {};
  const soruAl = k => {
    const h = (kazSorulari[k] || []).filter(s => !onceki.has(s.id) && !alinan.has(s.id) && uygun(s));
    if (!h.length) return null;
    // En çok eksiği olan zorluk; yoksa zorluğu girilmemiş; yoksa herhangi biri
    const n = secilen.length + 1;
    const sira = [1, 2, 3].sort((x, y) => (zSay[x] - ZOR_PAY[x] * n) - (zSay[y] - ZOR_PAY[y] * n));
    let s = null;
    for (const z of sira) { s = h.find(q => q.zorluk === z); if (s) break; }
    if (!s) s = h.find(q => !ZORLUK[q.zorluk]) || h[0];
    alinan.add(s.id); if (ZORLUK[s.zorluk]) zSay[s.zorluk]++;
    return s;
  };
  // Kota: kaynak payı; bir kaynakta soru kalmazsa kalanı diğerlerine geçer
  const kota = {}; let dag = 0;
  for (const [k, p] of KAYNAK_PAY) { kota[k] = Math.round(adet * p); dag += kota[k]; }
  kota.a += adet - dag;
  const kaynakSay = { a: 0, b: 0, c: 0 };
  const tur = (k, enCok) => {
    // Kazanım başına en çok `enCok` soru, dersleri karıştırarak tur tur
    const l = kaynaklar[k].filter(id => (kazSay[id] || 0) < enCok);
    let eklendi = 0;
    for (const id of l) {
      if (kaynakSay[k] >= kota[k] || secilen.length >= adet) break;
      const s = soruAl(id); if (!s) continue;
      secilen.push({ s, kaynak: k, kaz: id }); kazSay[id] = (kazSay[id] || 0) + 1; kazDers[id] = s.ders; kaynakSay[k]++; eklendi++;
    }
    return eklendi;
  };
  for (let enCok = 1; enCok <= 3; enCok++) for (const [k] of KAYNAK_PAY) { while (kaynakSay[k] < kota[k] && tur(k, enCok)) { /* tur tur doldur */ } }
  // Hâlâ eksikse kotalar kalkar (bir kaynak yetmediyse ötekilerden)
  if (secilen.length < adet) for (const [k] of KAYNAK_PAY) { kota[k] = adet; for (let enCok = 1; enCok <= 4 && secilen.length < adet; enCok++) while (secilen.length < adet && tur(k, enCok)) { /* doldur */ } }
  return secilen;
}

export async function karmaOdevPenceresi(ctx, yenile) {
  const { api } = ctx;
  const V = await sinifVerisi(api);
  if (!V.ogrenciler.length) { toast("Öğrenci yok."); return; }
  pencere(`<h2>Karma tekrar ödevi</h2>
    <p class="small muted">Her öğrenciye karışık tekrar ödevi: son 60 günün yanlışları, zayıf kazanımları (%70 altı) ve ayı geçmiş konular. Önceden verilen soru gelmez; zorluk %30 kolay, %50 orta, %20 zor.</p>
    <div class="filters">
      <label class="f">Soru sayısı<select id="kadet">${secenekler([[20, "20 soru"], [30, "30 soru"], [40, "40 soru"]], 20)}</select></label>
      <label class="f">Sınıf<select id="ksinif">${secenekler(SINIFLAR, S.sinif)}</select></label>
      <label class="f">Son tarih (isteğe bağlı)<input type="date" id="kson" min="${bugun()}"></label>
    </div>
    <label class="row-gap small"><input type="checkbox" id="kdeneme"> Süreli deneme olarak ver <span class="muted" id="ksure"></span></label>
    ${ogrenciKutulari(V.ogrenciler)}
    <div id="ksonuc"></div>
    <label class="row-gap small"><input type="checkbox" id="kbildir" checked> Öğrencilere bildirim gönder</label>
    <div class="row-gap sona"><button class="btn ghost" data-v>Vazgeç</button><button class="btn" data-y>Hazırla</button></div>`, (p, kapat) => {
    let plan = null;
    const yBtn = $("[data-y]", p), sonuc = $("#ksonuc", p);
    const sureYaz = () => { $("#ksure", p).textContent = `(${karmaSure(+$("#kadet", p).value)} dakika)`; };
    const sifirla = () => { plan = null; sonuc.innerHTML = ""; yBtn.textContent = "Hazırla"; yBtn.disabled = false; sureYaz(); };
    $$("#kadet, #ksinif, [data-ogr]", p).forEach(x => x.addEventListener("change", sifirla));
    $("#kdeneme", p).onchange = sureYaz;
    sureYaz();
    $("[data-v]", p).onclick = kapat;
    const hazirla = async () => {
      const adet = +$("#kadet", p).value, sinif = $("#ksinif", p).value;
      const secili = new Set($$("[data-ogr]", p).filter(c => c.checked).map(c => c.dataset.ogr));
      if (!secili.size) { toast("En az bir öğrenci seçin."); return; }
      yBtn.disabled = true; sonuc.innerHTML = yukleniyor("Öğrencilerin sonuçlarına bakılıyor…");
      const [W, kaz, odevler, satirlar, plan0] = await Promise.all([sinifVerisi(api, ["denemeler", "cevaplar", "ek"]), kazanimHaritasi(api), api.odevler().then(hocaOdevleri), api.odevOgrencileri({}), api.konuPlan().catch(() => [])]);
      const om = Object.fromEntries(odevler.map(o => [o.id, o]));
      const sinir = gunEkle(bugun(), -60);
      const cevaplar = W.cevaplar.filter(c => c.onayli !== false);
      const dm = Object.fromEntries(W.denemeler.map(d => [d.id, d]));
      const kazUygun = k => kaz[k] && DERSLER[kaz[k].ders] && sinifUyar(kaz[k], sinif);
      // Yol haritası: ayı geçmiş konuların kazanımları
      const ay = buAy(), gMap = Object.fromEntries(konuGruplari(Object.values(kaz)).map(g => [g.a, g]));
      const gecmisGruplar = plan0.filter(x => x.ay && x.ay < ay).map(x => gMap[konuAnahtari(x.ders, Number(x.sinif), x.konu)]).filter(Boolean);
      const ogrler = V.ogrenciler.filter(o => secili.has(o.id));
      const ham = ogrler.map(o => {
        const cev = cevaplar.filter(c => c.ogrenci_id === o.id), ek = W.ek.filter(e => e.ogrenci_id === o.id);
        // (a) son 60 günde yanlış: deneme cevapları + ödev teslimleri
        const yanlis = {};
        for (const c of cev) {
          const d = dm[c.deneme_id]; if (!d || (d.tarih || "") < sinir) continue;
          for (const s of d.sorular || []) {
            const v = c.cevaplar ? c.cevaplar[String(s.no)] : null;
            if (s.kazanim_id && s.ans && v && v !== s.ans) yanlis[s.kazanim_id] = (yanlis[s.kazanim_id] || 0) + 1;
          }
        }
        for (const e of ek) if (e.kaynak === "odev" && e.yanlis && (e.tarih || "") >= sinir) yanlis[e.kazanim_id] = (yanlis[e.kazanim_id] || 0) + e.yanlis;
        const kb = kazanimBasarisi(W.denemeler, cev, ek);
        const a = sirala(Object.keys(yanlis).filter(kazUygun), k => yanlis[k], true);
        // (b) en zayıf kazanımlar
        const b = sirala(Object.entries(kb).filter(([k, r]) => r.soru >= ESIK.enAzSoru && r.oran < ESIK.iyi && kazUygun(k)), ([, r]) => r.oran).map(([k]) => k);
        // (c) ayı geçmiş konular (bu alandaki öğrenci için; iyi bildiği kazanımlar hariç)
        const iyi = k => kb[k] && kb[k].soru >= ESIK.enAzSoru && kb[k].oran >= ESIK.iyi;
        const c = karistir([...new Set(gecmisGruplar.filter(g => konuIlgili(g, o.alan)).flatMap(g => g.ids))].filter(k => kazUygun(k) && !iyi(k)));
        return { o, a, b, c, veri: Object.values(kb).some(r => r.soru > 0) };
      });
      const dersler = [...new Set(ham.flatMap(h => [...h.a, ...h.b, ...h.c].map(k => kaz[k].ders)))];
      try { await Promise.all(dersler.map(d => dersSorulari(api, d))); } catch (err) { sonuc.innerHTML = bos(err.message); yBtn.disabled = false; return; }
      const kazSorulari = {};
      for (const d of dersler) for (const s of SORU_ONBELLEK.get(d)) if (s.kazanim_id) (kazSorulari[s.kazanim_id] || (kazSorulari[s.kazanim_id] = [])).push(s);
      for (const k in kazSorulari) kazSorulari[k] = karistir(kazSorulari[k]);
      plan = ham.map(({ o, a, b, c, veri }) => {
        if (!a.length && !b.length && !c.length) return { o, durum: veri ? "Yanlışı, zayıf kazanımı ya da ayı geçmiş konusu yok; atlandı." : "Henüz sonuç yok ve yol haritasında ayı geçmiş konu yok; atlandı." };
        const onceki = new Set(satirlar.filter(s => s.ogrenci_id === o.id && om[s.odev_id]).flatMap(s => om[s.odev_id].soru_idler || []));
        // AYT sorusu yalnız öğrencinin alanındaki derslerden
        const uygun = s => s.sinav !== "AYT" || (AYT_DERS[o.alan] || AYT_DERS.SAY).includes(s.ders);
        // Kaynaklar çakışmasın: a önce, sonra b, sonra c; her biri dersleri karıştırarak
        const goruldu = new Set();
        const tekil = l => l.filter(k => !goruldu.has(k) && goruldu.add(k));
        const kaynaklar = { a: derseGoreKaristir(tekil(a), k => kaz[k].ders), b: derseGoreKaristir(tekil(b), k => kaz[k].ders), c: derseGoreKaristir(tekil(c), k => kaz[k].ders) };
        const sec = karmaSec(adet, kaynaklar, kazSorulari, onceki, uygun);
        if (!sec.length) return { o, durum: "Bu kazanımlardan bankada yeni soru yok; atlandı." };
        return { o, sec };
      });
      const verilecek = plan.filter(x => x.sec && x.sec.length);
      const ozetSatir = x => {
        const say = f => { const m = {}; for (const r of x.sec) { const k = f(r); m[k] = (m[k] || 0) + 1; } return m; };
        const kay = say(r => r.kaynak), drs = say(r => r.s.ders), zr = say(r => ZORLUK[r.s.zorluk] ? r.s.zorluk : 0);
        const kazl = [...new Set(x.sec.map(r => r.kaz))];
        return `<span class="small">${KAYNAK_PAY.filter(([k]) => kay[k]).map(([k]) => `${KAYNAK_ETIKET[k]} <b>${kay[k]}</b>`).join(" · ")}</span>
          <span class="small muted">${sirala(Object.entries(drs), ([d]) => DERS_SIRA.indexOf(d)).map(([d, n]) => `${esc(dersAdi(d))} ${n}`).join(" · ")}</span>
          <span class="small muted">${[1, 2, 3, 0].filter(z => zr[z]).map(z => `${zr[z]} ${z ? ZORLUK[z].toLocaleLowerCase("tr") : "zorluğu girilmemiş"}`).join(", ")}</span>
          <details class="small"><summary>${kazl.length} kazanım</summary><ul>${kazl.map(k => `<li>${esc(kazAdi(kaz[k]) || "Konu")} <span class="muted">· ${esc(dersAdi(kaz[k].ders))}</span></li>`).join("")}</ul></details>
          ${x.sec.length < adet ? `<span class="small muted">${adet} soru istendi; uygun ${x.sec.length} yeni soru bulundu.</span>` : ""}`;
      };
      sonuc.innerHTML = `<div class="zayif-plan">${plan.map(x => `<div class="zayif-ogr">
        <div class="bar"><b>${esc(x.o.ad)}</b>${x.sec ? pill(`${x.sec.length} soru`, x.sec.length < adet ? "m" : "g") : pill("Atlanacak", "n")}</div>
        ${x.durum ? `<span class="small muted">${esc(x.durum)}</span>` : ozetSatir(x)}</div>`).join("")}</div>`;
      yBtn.disabled = !verilecek.length;
      yBtn.textContent = verilecek.length ? `Ödevleri ver (${verilecek.length} öğrenci)` : "Verilecek ödev yok";
    };
    const ver = async () => {
      const verilecek = plan.filter(x => x.sec && x.sec.length);
      const son_tarih = $("#kson", p).value || null, bildir = $("#kbildir", p).checked, deneme = $("#kdeneme", p).checked;
      yBtn.disabled = true; let tamam = 0;
      try {
        for (const x of verilecek) {
          const sorular = deneme ? sirala(x.sec.map(r => r.s), s => DERS_SIRA.indexOf(s.ders)) : karistir(x.sec.map(r => r.s));
          const kay = {}; for (const r of x.sec) kay[r.kaynak] = (kay[r.kaynak] || 0) + 1;
          const aciklama = `Karma tekrar: ${KAYNAK_PAY.filter(([k]) => kay[k]).map(([k]) => `${KAYNAK_ETIKET[k].toLocaleLowerCase("tr")} ${kay[k]}`).join(", ")}. Dersler karışık; takıldığını deftere ekle.`;
          const kayit = { ad: `Karma tekrar · ${x.o.ad} · ${trTarih(bugun())}`.slice(0, 100), aciklama, son_tarih, durum: "acik", soru_idler: sorular.map(s => s.id), ogrenci_idler: [x.o.id] };
          if (deneme) Object.assign(kayit, { tur: "deneme", sure_dk: karmaSure(sorular.length) });
          const o = await api.odevKaydet(kayit);
          tamam++;
          if (bildir) await api.bildirimGonder({ alici_id: x.o.id, baslik: deneme ? "Sana özel deneme" : "Sana özel tekrar ödevi", metin: `${sorular.length} soruluk karma tekrar${deneme ? `, ${kayit.sure_dk} dakika` : ""}${o.son_tarih ? `, son gün ${trTarih(o.son_tarih)}` : ""}. “${deneme ? "Denemeler" : "Ödevler"}” sayfasından aç.` }).catch(() => {});
        }
        kapat(); toast(`${tamam} öğrenciye karma tekrar ${deneme ? "denemesi" : "ödevi"} verildi.`); if (yenile) yenile();
      } catch (err) { toast((tamam ? `${tamam} ödev verildi, sonra hata: ` : "") + err.message, 4000); if (tamam) { kapat(); if (yenile) yenile(); } else yBtn.disabled = false; }
    };
    yBtn.onclick = () => (plan ? ver() : hazirla()).catch(err => { toast(err.message); yBtn.disabled = false; });
  });
}

// ======================= Ödevler (liste + sınıf özeti) =======================
async function odevlerSekmesi(el, ctx, params = {}) {
  const { api } = ctx;
  const [V, tumu, satirlar, kaz] = await Promise.all([sinifVerisi(api), api.odevler().then(hocaOdevleri), api.odevOgrencileri({}), kazanimHaritasi(api)]);
  if (!ctx.gecerli()) return;
  // Denemeler Sonuçlar sayfasında (hoca/denemeler.js); mesulün o sayfası olmadığı için onda burada kalır
  const odevler = tumu.filter(o => o.tur !== "deneme");
  const ad = Object.fromEntries(V.ogrenciler.map(o => [o.id, o.ad]));
  const om = Object.fromEntries(odevler.map(o => [o.id, o]));
  // Sabah paragraf testleri listeyi doldurmasın (hoca, 20 Aralık): hepsi tek satırda, Paragraf raporuna gider
  const paragraf = odevler.filter(paragrafOdeviMi), liste = odevler.filter(o => !paragrafOdeviMi(o));
  const parSatir = (() => {
    if (!paragraf.length) return "";
    const ids = new Set(paragraf.map(o => o.id)), l = satirlar.filter(s => ids.has(s.odev_id) && s.teslim);
    const d = l.reduce((a, s) => a + (s.dogru || 0), 0), n = l.reduce((a, s) => a + (s.dogru || 0) + (s.yanlis || 0) + (s.bos || 0), 0);
    const son = sirala(paragraf.filter(o => !(o.baslangic && o.baslangic > bugun())), o => o.baslangic || String(o.olusturma || ""), true)[0];
    const st = son ? satirlar.filter(s => s.odev_id === son.id) : [];
    return `<a class="task odev-satir" href="${adres("paragraf-rapor")}"><div class="t"><b>Sabah paragrafı</b>
      <span class="small muted">${paragraf.length} test${son ? ` · son: ${esc(son.ad.replace(/^Sabah paragraf\s*[–-]\s*/, ""))} (${st.filter(s => s.teslim).length}/${st.length} teslim)` : ""}</span>
      <span class="small">${pill("Her gün kendiliğinden", "a")}${n ? ` · ortalama <b>%${yuzde(d, n)}</b> doğru` : ""}</span></div><span class="muted" aria-hidden="true">›</span></a>`;
  })();

  const satir = o => {
    const l = satirlar.filter(s => s.odev_id === o.id), t = l.filter(s => s.teslim);
    const d = t.reduce((a, s) => a + (s.dogru || 0), 0), n = t.reduce((a, s) => a + (s.dogru || 0) + (s.yanlis || 0) + (s.bos || 0), 0);
    const [da, dr] = DURUM[o.durum] || [o.durum, "n"];
    const gec = o.son_tarih && o.son_tarih < bugun() && o.durum === "acik";
    return `<a class="task odev-satir" href="${adres("odev-detay", { id: o.id })}"><div class="t"><b>${esc(o.ad)}${o.plan && o.plan.ogrenci_grubu ? " " + pill(o.plan.ogrenci_grubu, "a") : ""}</b>
      <span class="small muted">${(o.soru_idler || []).length} soru · ${trTarih(o.olusturma)}${o.son_tarih ? ` · son gün ${trTarih(o.son_tarih)}` : ""}</span>
      <span class="small">${o.tur === "deneme" ? pill(denemeEtiketi(o), "a") + " " : ""}${pill(da, dr)} ${pill(`${t.length}/${l.length} teslim`, t.length === l.length && l.length ? "g" : gec ? "b" : "m")}${n ? ` · ortalama <b>%${yuzde(d, n)}</b> doğru` : ""}</span></div><span class="muted" aria-hidden="true">›</span></a>`;
  };
  const ozet = V.ogrenciler.map(ogr => {
    const l = satirlar.filter(s => s.ogrenci_id === ogr.id && om[s.odev_id]), t = l.filter(s => s.teslim);
    const d = t.reduce((a, s) => a + (s.dogru || 0), 0), n = t.reduce((a, s) => a + (s.dogru || 0) + (s.yanlis || 0) + (s.bos || 0), 0);
    const geciken = l.filter(s => !s.teslim && om[s.odev_id].son_tarih && om[s.odev_id].son_tarih < bugun()).length;
    const gecT = t.filter(s => gecTeslim(s.teslim, om[s.odev_id].son_tarih)).length;
    const p = yuzde(d, n);
    return `<tr><td><b>${esc(ogr.ad)}</b></td><td class="num">${t.length}/${l.length}</td><td class="num">${p == null ? "–" : `<span class="kz ${basariRengi({ soru: n, oran: d / n })}">%${p}</span>`}</td><td class="num">${geciken || gecT ? [geciken ? pill(geciken + " gecikti", "b") : "", gecT ? pill(gecT + " geç teslim", "a") : ""].join(" ") : "–"}</td></tr>`;
  }).join("");

  // H4: Ödev / Süreli deneme / Haftalık KTS aynı pencereyi (testPenceresi) açar; kişiye özel, paragraf, bankadan seçme "Başka türlü ver" altında
  el.innerHTML = sayfaBaslik("Ödevler", ctx.salt ? "" : `<a class="btn ghost" href="${adres("olustur", { tur: "odev" })}">+ Yeni ödev</a>`) + `
    <div class="panel">
      ${odevler.length ? `<div class="tasks">${parSatir}${liste.map(satir).join("")}</div>` : bos("Henüz ödev yok. Üstteki turuncu düğmeden ödev verin.")}
      <p class="small muted" style="margin-top:8px">Ödevlerin konu ve kazanım analizi <a href="${adres("konular", {})}">Konular</a> sekmesinde.</p></div>
    <div class="panel"><h2>Öğrenciye göre</h2>
      ${V.ogrenciler.length ? `<div class="scroll"><table class="kart-tablo"><thead><tr><th>Öğrenci</th><th class="num">Teslim</th><th class="num">Doğru</th><th class="num">Geciken</th></tr></thead><tbody>${ozet}</tbody></table></div>` : bos("Öğrenci yok.")}</div>
    <details class="panel"><summary><b>Sabah paragrafı grafiği</b></summary><div id="paragrafGrafik"></div></details>`;
  tabloEtiketle(el);
  paragrafGrafikPaneli($("#paragrafGrafik", el), ctx).catch(err => console.error(err));
  if (!ctx.salt && ["odev", "deneme", "kts"].includes(params.ver)) testPenceresi(ctx, { tur: params.ver });
}

// ======================= Süre analizi (ödev / deneme ayrıntısı) =======================
// satir.sureler: {soru_id: saniye} — öğrenci uygulamada çözerken her soruda geçen süre.
// ÖSYM temposu: TYT ≈ 1,35 dk/soru (165 dk / 120), AYT ≈ 1,1 dk/soru.
const OSYM_SN = { TYT: 81, AYT: 66 };
const sureMetni = sn => { sn = Math.round(sn); if (sn < 60) return sn + " sn"; if (sn >= 3600) { const sa = Math.floor(sn / 3600), d = Math.round(sn % 3600 / 60); return d ? `${sa} sa ${d} dk` : `${sa} sa`; } const d = Math.floor(sn / 60), k = sn % 60; return k ? `${d} dk ${k} sn` : `${d} dk`; };
const tempoMetni = (sn, hedef) => {
  if (!hedef) return "";
  const f = sn / hedef - 1;
  return Math.abs(f) < 0.1 ? `<span class="flat">ÖSYM temposunda</span>` : f > 0 ? `<span class="down">%${Math.round(f * 100)} yavaş</span>` : `<span class="up">%${Math.round(-f * 100)} hızlı</span>`;
};
function sureAnalizi(idler, satirlar, sm, soruR, kaz, ad) {
  const ids = new Set(idler);
  const sureli = satirlar.map(s => {
    const l = Object.entries(s.sureler || {}).filter(([id, sn]) => ids.has(id) && Number(sn) > 0);
    return { s, l, top: l.reduce((t, [, sn]) => t + Number(sn), 0) };
  }).filter(x => x.l.length);
  if (!sureli.length) return { html: "", soruOrt: {} };
  const tempo = id => OSYM_SN[sm[id] && sm[id].sinav] || OSYM_SN.TYT;
  // Soru başına sınıf ortalaması
  const soruOrt = {};
  for (const id of idler) {
    const v = sureli.map(x => Number((x.s.sureler || {})[id]) || 0).filter(sn => sn > 0);
    if (v.length) soruOrt[id] = { ort: v.reduce((a, b) => a + b, 0) / v.length, n: v.length };
  }
  const ogr = sirala(sureli, x => -x.top / x.l.length).map(x => {
    const ort = x.top / x.l.length, hedef = x.l.reduce((t, [id]) => t + tempo(id), 0) / x.l.length;
    return `<tr><td><b>${esc(ad[x.s.ogrenci_id] || "Öğrenci")}</b>${x.l.length < idler.length ? `<span class="small muted dis-yuzde">${x.l.length}/${idler.length} soruda süre var</span>` : ""}</td>
      <td class="num">${sureMetni(x.top)}</td><td class="num">${sureMetni(ort)}</td><td class="num small">${tempoMetni(ort, hedef)}</td></tr>`;
  }).join("");
  const tumSn = sureli.reduce((t, x) => t + x.top, 0), tumN = sureli.reduce((t, x) => t + x.l.length, 0);
  const sinifOrt = tumSn / tumN;
  const sinifHedef = sureli.reduce((t, x) => t + x.l.reduce((a, [id]) => a + tempo(id), 0), 0) / tumN;
  const rm = Object.fromEntries(soruR.map(r => [r.id, r]));
  const yavas = sirala(Object.entries(soruOrt), ([, r]) => -r.ort).slice(0, 5).map(([id, r]) => {
    const q = rm[id], s = sm[id], n = q ? q.d + q.y + q.b : 0;
    return `<tr><td><b>${q ? q.no : "?"}.</b> ${esc(s && kaz[s.kazanim_id] ? kazAdi(kaz[s.kazanim_id]) : (s && s.konu) || "Kazanım yok")}${s && ZORLUK[s.zorluk] ? ` <span class="small muted">· ${ZORLUK[s.zorluk]}</span>` : ""}</td>
      <td class="num">${sureMetni(r.ort)}</td><td class="num">${n ? `<span class="kz ${basariRengi({ soru: n, oran: q.d / n })}">%${Math.round(q.d / n * 100)}</span>` : "–"}</td></tr>`;
  }).join("");
  const sinavlar = [...new Set(idler.map(id => sm[id] && sm[id].sinav).filter(Boolean))];
  const html = `<details class="panel"><summary><h2>Süre analizi <span class="small muted">${sureli.length} öğrenci</span></h2></summary>
    <p class="sure-tempo">Sınıf ortalaması soru başına <b>${sureMetni(sinifOrt)}</b> · ÖSYM temposu ${sureMetni(sinifHedef)} → ${tempoMetni(sinifOrt, sinifHedef)}</p>
    <p class="small muted">ÖSYM temposu soru başına: ${[!sinavlar.length || sinavlar.includes("TYT") ? "TYT ≈ 1,35 dk" : "", sinavlar.includes("AYT") ? "AYT ≈ 1,1 dk" : ""].filter(Boolean).join(", ")}. Süre, öğrenci uygulamada çözerken ölçülür.</p>
    <div class="scroll"><table class="kart-tablo"><thead><tr><th>Öğrenci</th><th class="num">Toplam</th><th class="num">Soru başına</th><th class="num">Tempo</th></tr></thead><tbody>${ogr}</tbody></table></div>
    <h3>En uzun süren sorular</h3>
    <div class="scroll"><table><thead><tr><th>Soru · kazanım</th><th class="num">Ort. süre</th><th class="num">Doğru</th></tr></thead><tbody>${yavas}</tbody></table></div>
    <p class="small muted">Uzun süren ve az doğru yapılan soru, konunun yeniden anlatılmasını gerektirebilir.</p></details>`;
  return { html, soruOrt };
}

// ======================= Kopya izi =======================
// Öğrencinin uygulamada ölçülen süresi ve test açıkken uygulamadan çıkması (ogrenci/odev.js sureOlcer):
// sureler._cikis = kaç kez çıktı, sureler._disari = dışarıda geçen saniye. Kesin kanıt değil, hocaya ipucu:
// ekran kapanması da çıkış sayılır; hızlı çözen gerçekten iyi olabilir.
const KOPYA = { hizliSn: 20, enAzSoru: 5, cikisCok: 3, disariCokSn: 120 };
export function kopyaIzi(s, idler) {
  const su = s.sureler || {}, ids = new Set(idler), l = Object.entries(su).filter(([id, sn]) => ids.has(id) && Number(sn) > 0);
  const top = l.reduce((t, [, sn]) => t + Number(sn), 0), n = (s.dogru || 0) + (s.yanlis || 0) + (s.bos || 0);
  const r = [];
  if (s.teslim && l.length >= KOPYA.enAzSoru && top / l.length < KOPYA.hizliSn && n && (s.dogru || 0) / n >= 0.5) {
    r.push(pill(`Çok hızlı: soru başına ${Math.round(top / l.length)} sn`, "b"));
  }
  const c = Number(su._cikis) || 0, d = Number(su._disari) || 0;
  if (c) r.push(pill(`Testten ${c} kez çıktı · ${sureMetni(d)} dışarıda`, c >= KOPYA.cikisCok || d >= KOPYA.disariCokSn ? "b" : "a"));
  return r;
}

// ======================= Ödev ayrıntısı =======================
// "Sonuçları bildir" çubuğu (hoca, 20 Aralık 2026): sonucu çıkan öğrencilere cevap anahtarı ve sonuçları açıldı bildirimi.
// Uygulama denemesinde ve ödevde (bu sayfa; sabah paragrafı hariç) ve kâğıt denemede (Sonuçlar listesi, hoca/denemeler.js).
// Başlık "Deneme sonucun:" / "Ödev sonucun:"; öğrenci uygulamayı açınca okunmamışsa sonuç sayfası kendiliğinden açılır (ogrenci/index.js).
export const sonucBildirCubugu = (n, son) => `<div class="panel sonuc-bildir"><div class="t"><b>Sonuçları bildir</b>
  <span class="small muted">Sonucu çıkan ${n} öğrenciye: “Cevap anahtarı ve sonuçların açıldı”, kendi sonucuyla. Öğrenci uygulamayı açınca sonuç sayfası kendiliğinden açılır.${son ? ` Son gönderim: ${esc(trTarih(String(son).slice(0, 10)))}.` : ""}</span></div>
  <button class="btn sm" id="sonucBildir">${son ? "Yeniden gönder" : "Bildirim gönder"}</button></div>`;
export async function sonucBildir(api, kisiler, ad, adresi, odev = false) {
  let n = 0;
  for (const k of kisiler) {
    const dyb = k.d != null ? `${k.d || 0} doğru, ${k.y || 0} yanlış, ${k.b || 0} boş` : "";
    const ozet = odev ? `${dyb || "Sonucun hazır"}` : `Netin ${k.net == null ? "–" : f1(k.net)}${dyb ? ` (${dyb})` : ""}`;
    try {
      await api.bildirimGonder({ alici_id: k.ogrenci_id, baslik: (odev ? "Ödev sonucun: " : "Deneme sonucun: ") + ad, adres: adresi,
        metin: `${ozet}. Cevap anahtarı ve sonuçların açıldı; yanlışlarına bak, nedenini seç.` });
      n++;
    } catch (e) { console.warn("Bildirim gönderilemedi", e); }
  }
  return n;
}

export async function odevDetayEkrani(el, params, ctx) {
  const { api } = ctx;
  const o = await api.odev(params.id);
  if (!ctx.gecerli()) return;
  const geri = o && o.tur === "deneme" && !ctx.salt ? `<a class="btn ghost sm" href="${adres("denemeler")}">‹ Sonuçlar</a>`
    : `<a class="btn ghost sm" href="${adres("odev", { sekme: "odevler" })}">‹ Ödevler</a>`;
  if (!o) { el.innerHTML = `<div class="sayfa-baslik">${geri}</div><div class="panel">${bos("Ödev bulunamadı.")}</div>`; return; }
  const idler = o.soru_idler || [];
  const [V, satirlar, sorular, anahtar, kaz] = await Promise.all([sinifVerisi(api), api.odevOgrencileri({ odev_id: o.id }), api.sorular({ idler }), api.soruAnahtari(idler), kazanimHaritasi(api)]);
  if (!ctx.gecerli()) return;
  const sm = Object.fromEntries(sorular.map(s => [s.id, s]));
  const ad = Object.fromEntries(V.ogrenciler.map(x => [x.id, x.ad]));
  const teslimli = satirlar.filter(s => s.teslim);
  const gec = o.son_tarih && o.son_tarih < bugun();
  const [da, dr] = DURUM[o.durum] || [o.durum, "n"];
  const deneme = o.tur === "deneme", sure = Number(o.sure_dk) || 40;
  // Teslim eden (ya da denemeye başlayan) varsa sorular değişmez: sonuçlar bozulmasın
  const kilit = teslimli.length ? "teslim" : deneme && satirlar.some(s => s.basla) ? "basla" : null;
  const duzen = !ctx.salt;

  // Denemede öğrenci başına net, ders (blok) netleri ve kazanımlar
  const sinavOf = x => String(x || "").toUpperCase() === "TYT" ? "TYT" : "AYT"; // core/sonuclar.js ile aynı
  const grupOf = s => { if (!s) return "Diğer"; const k = blokAnahtari(sinavOf(s.sinav), s.ders); return k ? BLOKLAR[k].ad.replace(/^(TYT|AYT) /, "") : dersAdi(s.ders); };
  // KTS (plan.bolumler[].test): sütunlar bölüm bölüm (Türkçe "Dil bilgisi" / "Paragraf", öteki dersler)
  const ktsB = o.plan && o.plan.tur === "kts" && Array.isArray(o.plan.bolumler) && o.plan.bolumler.some(b => b && b.test) ? o.plan.bolumler : null;
  const bolumOf = new Map((ktsB || []).flatMap(b => (b.soru_idler || []).map(id => [id, b.ad || b.test])));
  const netli = deneme || !!ktsB;
  const grupAd = id => ktsB ? bolumOf.get(id) || "Diğer" : grupOf(sm[id]);
  const netGrup = netli ? [...new Set(idler.map(grupAd))] : [];
  const ogrDeneme = {};
  if (netli) for (const t of teslimli) {
    const g = {}, kz = {};
    for (const id of idler) {
      const x = soruSonucu(t, id, anahtar); if (!x) continue;
      const s = sm[id], ga = grupAd(id), gr = g[ga] || (g[ga] = { d: 0, y: 0 });
      if (x === "d") gr.d++; else if (x === "y") gr.y++;
      const k = (s && s.kazanim_id) || "__yok", r = kz[k] || (kz[k] = { soru: 0, d: 0, y: 0, b: 0, no: [] });
      r.soru++; r[x]++; if (x !== "d") r.no.push(idler.indexOf(id) + 1);
    }
    ogrDeneme[t.ogrenci_id] = { net: (t.dogru || 0) - (t.yanlis || 0) / 4, g, kz };
  }
  // Denemede teslim gelince üstte sınıfın başarı listesi (hoca/basari.js); öğrenci tablosu "Teslim durumu"na iner, netler tekrar yazılmaz
  const basari = netli && teslimli.length > 0, netTablo = netli && !basari;
  const netHucre = n => `<td class="num">${n == null ? "–" : f1(n)}</td>`;

  // Öğrenci tablosu
  let dikkatSay = 0;
  const ogrSatir = sirala(satirlar, s => (s.teslim ? 0 : 1) + (ad[s.ogrenci_id] || "")).map(s => {
    const iz = kopyaIzi(s, idler); if (iz.length) dikkatSay++;
    const n = (s.dogru || 0) + (s.yanlis || 0) + (s.bos || 0), p = yuzde(s.dogru || 0, n);
    const dur = s.teslim ? (gecTeslim(s.teslim, o.son_tarih) ? pill("Geç teslim · " + trTarih(s.teslim), "a") : pill("Teslim · " + trTarih(s.teslim), "g"))
      : deneme && s.basla ? (Date.parse(s.basla) + sure * 60000 < Date.now() ? pill("Süre doldu, teslim etmedi", "b") : pill("Çözüyor", "a"))
      : pill(gec ? "Gecikti" : "Bekliyor", gec ? "b" : "m");
    const od = ogrDeneme[s.ogrenci_id];
    const netler = netTablo ? netHucre(od && od.net) + netGrup.map(g => netHucre(od ? (od.g[g] ? od.g[g].d - od.g[g].y / 4 : 0) : null)).join("") : "";
    return `<tr><td><b>${od ? `<a href="#kz-${esc(s.ogrenci_id)}" data-kz="${esc(s.ogrenci_id)}">${esc(ad[s.ogrenci_id] || "Öğrenci")}</a>` : esc(ad[s.ogrenci_id] || "Öğrenci")}</b>${iz.length ? `<div class="row-gap small">${iz.join(" ")}</div>` : ""}</td><td>${dur}</td>${netler}
      <td class="num">${s.teslim ? s.dogru : "–"}</td><td class="num">${s.teslim ? s.yanlis : "–"}</td><td class="num">${s.teslim ? s.bos : "–"}</td><td class="num">${p == null ? "–" : `<span class="kz ${basariRengi({ soru: n, oran: p / 100 })}">%${p}</span>`}</td>${duzen ? `<td class="num">${s.teslim ? "" : `<button class="btn ghost sm" data-ogrcik="${esc(s.ogrenci_id)}">Çıkar</button>`}</td>` : ""}</tr>`;
  }).join("");

  // Soru ve kazanım bazında. İptal edilen soru (plan.iptal, migration 0030) sayılmaz.
  const IPTAL = new Set((o.plan && o.plan.iptal) || []);
  const soruR = idler.map((id, i) => {
    const r = { id, no: i + 1, s: sm[id], d: 0, y: 0, b: 0, yanlislar: [], iptal: IPTAL.has(id) };
    for (const t of teslimli) {
      const x = soruSonucu(t, id, anahtar);
      if (x === "d") r.d++; else if (x === "y") { r.y++; r.yanlislar.push(`${ad[t.ogrenci_id] || "?"}: ${t.cevaplar[id]}`); } else if (x === "b") { r.b++; r.yanlislar.push(`${ad[t.ogrenci_id] || "?"}: boş`); }
    }
    return r;
  });
  const kazR = {};
  for (const r of soruR) {
    if (r.iptal) continue;
    const k = (r.s && r.s.kazanim_id) || "__yok";
    const x = kazR[k] || (kazR[k] = { soru: 0, dogru: 0, sorular: 0 }); x.sorular++; x.soru += r.d + r.y + r.b; x.dogru += r.d;
  }
  for (const k in kazR) kazR[k].oran = kazR[k].soru ? kazR[k].dogru / kazR[k].soru : null;
  const kazSatir = sirala(Object.entries(kazR), ([, r]) => r.oran == null ? 2 : r.oran).map(([id, r]) => `<tr><td>${id === "__yok" ? `<span class="muted">Kazanımı girilmemiş</span>` : esc(kazAdi(kaz[id]) || "Konu")}</td><td class="num">${r.sorular}</td><td class="num">${r.oran == null ? "–" : `<span class="kz ${basariRengi(r)}" title="${r.soru} cevaptan ${r.dogru} doğru">%${Math.round(r.oran * 100)}</span>`}</td></tr>`).join("");
  // Konu başlığı altında kazanımlar (karma testte her kazanımda tek soru olur; konu toplamı asıl bilgi)
  const konuTablo = konuBasariTablosu(konuBasari(soruR.filter(r => !r.iptal && r.d + r.y + r.b).map(r => ({ kazanim_id: r.s && r.s.kazanim_id, d: r.d, y: r.y, b: r.b })), kaz), { dersGoster: new Set(soruR.map(r => r.s && r.s.ders).filter(Boolean)).size > 1 });
  const sa = sureAnalizi(idler, satirlar, sm, soruR, kaz, ad);
  const soruKart = r => {
    const s = r.s, dogru = anahtar[r.id], i = r.no - 1;
    const arac = !duzen ? "" : `<div class="soru-arac"><span class="small muted no">${r.no}. soru</span>${kilit ? "" : `<button class="btn ghost sm" data-yukari="${i}" ${i === 0 ? "disabled" : ""} aria-label="Yukarı taşı" title="Yukarı taşı">↑</button><button class="btn ghost sm" data-asagi="${i}" ${i === idler.length - 1 ? "disabled" : ""} aria-label="Aşağı taşı" title="Aşağı taşı">↓</button><button class="btn ghost sm" data-socik="${i}" title="Bu soruyu ödevden çıkar">✕ Çıkar</button>`}${s ? `<button type="button" class="kaz-link" data-kazd="${esc(r.id)}">Kazanımı değiştir</button>` : ""}</div>`;
    return `<div class="odev-soru">${arac}<details class="sonuc"><summary><span class="ad"><b>${r.no}. ${esc(s ? s.konu || "Soru" : "Soru bulunamadı")}</b><span class="small muted">${s && kaz[s.kazanim_id] ? esc(kazAdi(kaz[s.kazanim_id])) : "Kazanım yok"}${s && ZORLUK[s.zorluk] ? " · " + ZORLUK[s.zorluk] : ""} · doğru cevap: ${esc(dogru || "–")}${sa.soruOrt[r.id] ? ` · ort. ${sureMetni(sa.soruOrt[r.id].ort)}` : ""}</span></span>
      <span class="small num">${r.iptal ? `<span class="muted">iptal</span>` : teslimli.length ? `<span class="up">${r.d}✓</span> <span class="down">${r.y}✗</span> <span class="muted">${r.b} boş</span>` : ""}</span></summary>
      ${s ? soruKirp(s, { alt: `Soru ${r.no}` }) : ""}
      ${r.iptal ? `<p class="small muted"><b>İptal edildi:</b> bu soru netlere ve deftere sayılmaz.</p>` : r.yanlislar.length ? `<p class="small"><b>Yanlış / boş:</b> ${r.yanlislar.map(esc).join(" · ")}</p>` : teslimli.length ? `<p class="small up">Herkes doğru yaptı.</p>` : ""}
      ${s && s.video ? `<a class="small vlink" href="${esc(s.video)}" target="_blank" rel="noopener noreferrer">▶ Çözüm videosu</a>` : ""}</details></div>`;
  };
  const eksikOgr = V.ogrenciler.filter(x => !satirlar.some(s => s.ogrenci_id === x.id));

  // H4: üstte durum ve bütün düğmeler (KTS PDF dahil), altında öğrenciler; kazanım/süre/sorular katlanır
  // Yeni kaydedilen KTS (12h-v57): çıktılar hemen indirilsin
  const indirPanel = params.indir && !ctx.salt && o.plan && o.plan.optik ? `<div class="panel kts-indir"><h2>KTS hazır: çıktıları indirin</h2>
      <p class="small">Önce kitapçığı, sonra kişiye özel optik formları (${satirlar.length} öğrenci, her öğrenciye adı ve kare kodu basılı bir form) indirip yazdırın. Optik formları ölçeklemeden, gerçek boyutta yazdırın.</p>
      <div class="row-gap"><button class="btn" type="button" data-tikla="ktsPdf">1. Kitapçık PDF</button><button class="btn" type="button" data-tikla="optikForm">2. Optik formlar</button></div></div>` : "";
  el.innerHTML = `<div class="sayfa-baslik"><div class="row-gap">${geri}<h1>${esc(o.ad)}</h1></div></div>
    ${indirPanel}
    <div class="panel odev-ust">
      <div class="row-gap small">${deneme ? pill(denemeEtiketi(o), "a") : ""} ${o.plan && o.plan.ogrenci_grubu ? pill("Grup: " + o.plan.ogrenci_grubu, "a") : ""} ${pill(da, dr)} ${pill(`${teslimli.length}/${satirlar.length} teslim`, teslimli.length === satirlar.length && satirlar.length ? "g" : "m")} <span class="muted">${idler.length} soru${IPTAL.size ? ` (${IPTAL.size} iptal)` : ""} · ${deneme ? `${sure} dakika · ` : ""}${trTarih(o.olusturma, true)}${o.son_tarih ? ` · son gün ${trTarih(o.son_tarih)}` : ""}</span></div>
      ${o.aciklama ? `<p class="small">${esc(o.aciklama)}</p>` : ""}
      ${o.plan && o.plan.kagit || deneme || !ctx.salt ? `<div class="row-gap odev-dugmeler">${o.plan && o.plan.kagit || deneme ? `<button class="btn sm" id="ktsPdf">Kitapçık PDF (talebeye)</button><button class="btn ghost sm" id="ktsCevap">Cevap anahtarı PDF (hoca)</button>` : ""}${o.plan && (o.plan.cozum === "optik" || o.plan.optik) ? `<button class="btn ghost sm" id="optikForm">Optik form PDF</button>${ctx.salt ? "" : `<a class="btn sm" href="${adres("odev-optik", { id: o.id })}">Optik oku</a>`}` : ""}${ctx.salt ? "" : `<button class="btn ${o.plan && o.plan.kagit ? "ghost " : ""}sm" id="duzenle">Düzenle</button>${o.durum === "acik" ? `<button class="btn ghost sm" id="kapat">Ödevi kapat</button>` : `<button class="btn ghost sm" id="ac">Yeniden aç</button>`}${eksikOgr.length ? `<button class="btn ghost sm" id="ekle">Öğrenci ekle</button>` : ""}<button class="btn ghost sm" id="sil">Sil</button>`}</div>` : ""}
      ${o.plan && o.plan.optik ? `<p class="small muted">Kitapçığı ve optik formları basıp dağıtın; dolu formları “Optik oku”dan telefonla okutun. Talebe isterse şıkları telefondan (Denemeler) da işaretler; optik okutulursa o geçerli olur.</p>` : o.plan && o.plan.cozum === "optik" ? `<p class="small muted">Optik formları basıp dağıtın; dolu formları “Optik oku”dan telefonla okutun.</p>` : o.plan && o.plan.kagit ? `<p class="small muted">Talebeler şıkları “${deneme ? "Denemeler" : "Ödevler"}”den işaretler${o.baslangic && o.baslangic > bugun() ? `; ${esc(trTarih(o.baslangic))} günü görünür` : ""}.</p>` : ""}
    </div>
    ${teslimli.length && !ctx.salt && !paragrafOdeviMi(o) ? sonucBildirCubugu(teslimli.length, o.plan && o.plan.sonuc_bildirim) : ""}
    ${basari ? `<div id="basariYer"></div>` : ""}
    <${basari ? "details" : "div"} class="panel"${basari && dikkatSay ? " open" : ""}>${basari ? `<summary><h2>Teslim durumu <span class="small muted">${teslimli.length}/${satirlar.length}</span></h2></summary>` : "<h2>Öğrenciler</h2>"}
      ${dikkatSay ? `<p class="small"><b>Dikkat:</b> ${dikkatSay} öğrencide kopya izi olabilir (çok hızlı çözdü ya da test açıkken uygulamadan çıktı). Kesin değil, ekran kapanması da çıkış sayılır; öğrenciyle konuşun.</p>` : ""}
      ${satirlar.length ? `<div class="scroll"><table class="kart-tablo"><thead><tr><th>Öğrenci</th><th>Durum</th>${netTablo ? `<th class="num">Net</th>${netGrup.map(g => `<th class="num">${esc(g)}</th>`).join("")}` : ""}<th class="num">D</th><th class="num">Y</th><th class="num">B</th><th class="num">%</th>${duzen ? `<th class="num" aria-label="İşlem"></th>` : ""}</tr></thead><tbody>${ogrSatir}</tbody></table></div>` : bos("Bu ödev kimseye verilmemiş.")}
      ${duzen && satirlar.some(s => s.teslim) && satirlar.some(s => !s.teslim) ? `<p class="small muted">Teslim etmiş öğrenci çıkarılamaz.</p>` : ""}</${basari ? "details" : "div"}>
    ${netli && teslimli.length ? `<div class="panel"><h2>Öğrenci öğrenci kazanımlar</h2>
      <p class="small muted">Öğrencinin adına dokunun; ${deneme ? "bu denemedeki" : "bu testteki"} kazanımları en zayıftan başlayarak açılır.</p>
      ${sirala(teslimli, t => ad[t.ogrenci_id] || "").map(t => {
        const od = ogrDeneme[t.ogrenci_id];
        const l = sirala(Object.entries(od.kz), ([, r]) => r.d / r.soru);
        const zayif = l.filter(([, r]) => r.d < r.soru).length;
        return `<details class="kz-ogr" id="kz-${esc(t.ogrenci_id)}"><summary><b>${esc(ad[t.ogrenci_id] || "Öğrenci")}</b> <span class="small muted">${f1(od.net)} net · ${zayif} kazanımda eksik</span></summary>
          <div class="scroll"><table><thead><tr><th>Kazanım</th><th class="num">Soru</th><th class="num">D</th><th class="num">Y</th><th class="num">B</th><th>Kaçırdığı soru</th></tr></thead><tbody>
          ${l.map(([id, r]) => `<tr><td>${id === "__yok" ? `<span class="muted">Kazanımı girilmemiş</span>` : `${esc(kazAdi(kaz[id]) || "Konu")} <span class="small muted">${esc(kaz[id] ? dersAdi(kaz[id].ders) : "")}</span>`}</td><td class="num">${r.soru}</td><td class="num"><span class="kz ${basariRengi({ soru: r.soru, oran: r.d / r.soru })}">${r.d}</span></td><td class="num">${r.y}</td><td class="num">${r.b}</td><td class="small">${r.no.join(", ") || "–"}</td></tr>`).join("")}
          </tbody></table></div></details>`;
      }).join("")}</div>` : ""}
    <details class="panel"${teslimli.length ? " open" : ""}><summary><h2>${deneme ? "Sınıfın konuları ve kazanımları" : "Konular ve kazanımlar"}</h2></summary>
      ${!teslimli.length ? bos("Teslim gelince kazanım analizi burada görünür.") : konuTablo ? `<p class="small muted">En zayıf konu en üstte; D/Y/B bütün teslimlerin toplamı.</p>${konuTablo}` : `<div class="scroll"><table><thead><tr><th>Kazanım</th><th class="num">Soru</th><th class="num">Doğru</th></tr></thead><tbody>${kazSatir}</tbody></table></div>`}</details>
    ${sa.html}
    <details class="panel" id="sorularPanel"${params.sorular ? " open" : ""}><summary><h2>Sorular <span class="small muted">${idler.length}</span></h2></summary>
      ${duzen && !kilit ? `<div class="row-gap sona alt-8"><button class="btn ghost sm" id="soruEkle">+ Soru ekle</button></div>` : ""}
      ${duzen && kilit ? `<p class="small muted">${kilit === "teslim" ? "Bu ödevi teslim eden öğrenci var" : "Denemeye başlayan öğrenci var"}; sonuçlar bozulmasın diye sorular artık eklenemez, çıkarılamaz, sırası değişmez.</p>` : ""}
      <div class="sonuclar">${soruR.map(soruKart).join("")}</div></details>`;
  tabloEtiketle(el);
  soruBuyutBagla(el, sorular);
  if (basari) basariKoy($("#basariYer", el), ctx, { odev: o });
  $$("[data-kz]", el).forEach(a => a.onclick = e => {
    e.preventDefault();
    const k = document.getElementById("kz-" + a.dataset.kz); if (!k) return;
    k.open = true; k.scrollIntoView({ block: "start", behavior: "smooth" });
  });
  // Kitapçık (talebeye, TYT düzeni) ve cevap anahtarı: testler ödevdeki sırayla (lib/kitapcik.js testGruplari)
  const yedekAd = [...new Set(idler.map(id => sm[id] && sm[id].ders).filter(Boolean))].map(dersAdi).join(" + ") || "Sorular";
  const gruplar = testGruplari(o, yedekAd);
  const kp0 = $("#ktsPdf", el); if (kp0) kp0.onclick = async e => {
    const b = e.target; b.disabled = true; b.textContent = "Hazırlanıyor…";
    try {
      const testler = await Promise.all(gruplar.map(async g => {
        const parcaOf = id => (g.parcalar.find(x => x.ids.includes(id)) || {}).ad || "";
        return { ad: g.ad, sorular: await Promise.all(g.ids.map(async (id, i) => { const s = sm[id]; return { no: g.ilkNo + i, ders: s && s.ders, resim: s ? await soruResmi(s) : null, yedek: "(soru görseli alınamadı)", parca: parcaOf(id) }; })) };
      }));
      const eksik = testler.reduce((a, x) => a + x.sorular.filter(q => !q.resim).length, 0);
      const cozum = o.plan && o.plan.cozum;
      const isaretYeri = cozum === "optik" ? "cevap kâğıdına (optik form)" : o.plan && o.plan.kagit ? "uygulamadaki işaret ekranına (Ödevler)" : "cevap kâğıdına";
      const sablon = o.plan && o.plan.oto && SABLONLAR[o.plan.oto.sablon];
      const sayfa = await kitapcikCiz(testler, { baslik: o.ad, alt: sablon ? `${sablon.ad} Deneme Sınavı` : (deneme ? "Deneme Sınavı" : ""), sure: deneme ? sure : null, isaretYeri });
      await indir(pdfYap(sayfa), `${o.ad.toLocaleLowerCase("tr-TR").replace(/[^a-z0-9çğıöşü]+/gi, "-").replace(/^-|-$/g, "")}.pdf`);
      toast(eksik ? `Kitapçık indi; ${eksik} sorunun görseli alınamadı (yerinde not var).` : `Kitapçık indi: ${idler.length} soru, ${sayfa.length} sayfa.`, 5000);
    } catch (err) { toast("Kitapçık hazırlanamadı: " + err.message, 5000); }
    b.disabled = false; b.textContent = "Kitapçık PDF (talebeye)";
  };
  $$("[data-tikla]", el).forEach(b => b.onclick = () => { const h = $("#" + b.dataset.tikla, el); if (h) { h.click(); b.textContent = "✓ " + b.textContent.replace(/^✓ /, ""); } });
  const of0 = $("#optikForm", el); if (of0) of0.onclick = async e => {
    const b = e.target; b.disabled = true;
    try { await optikFormIndir(o, satirlar.map(s => V.ogrenciler.find(x => x.id === s.ogrenci_id)).filter(Boolean)); }
    catch (err) { toast(err.message); }
    b.disabled = false;
  };
  const kc0 = $("#ktsCevap", el); if (kc0) kc0.onclick = async () => {
    try {
      const sayfa = cevapAnahtariCiz(gruplar.map(g => ({ ad: g.ad, satirlar: g.ids.map((id, i) => ({ no: g.ilkNo + i, cevap: anahtar[id] || "" })) })), { baslik: o.ad });
      await indir(pdfYap(sayfa), "cevap-anahtari.pdf");
    } catch (err) { toast(err.message); }
  };
  if (ctx.salt) return;
  // Yeniden çizimde katlanır Sorular paneli açıksa açık kalsın (soru taşıma, çıkarma)
  const tekrar = () => odevDetayEkrani(el, { ...params, sorular: $("#sorularPanel", el)?.open ? 1 : "" }, ctx);
  // Sonuçları bildir: teslim eden her öğrenciye kendi neti; dokununca sonucu, cevap anahtarı ve yanlışları açılır
  const sb = $("#sonucBildir", el); if (sb) sb.onclick = async () => {
    if (!await onayla(`Teslim eden ${teslimli.length} öğrenciye bildirim gitsin mi? Her öğrenci kendi netini görür; dokununca cevap anahtarı ve sonuçları açılır.`, "Gönder")) return;
    sb.disabled = true;
    const gonderilen = await sonucBildir(api, teslimli.map(s => ({ ogrenci_id: s.ogrenci_id, net: ogrDeneme[s.ogrenci_id] ? ogrDeneme[s.ogrenci_id].net : (s.dogru || 0) - (s.yanlis || 0) / 4, d: s.dogru, y: s.yanlis, b: s.bos })),
      o.ad, "#/odev?id=" + encodeURIComponent(o.id), !deneme);
    try { await api.odevKaydet({ id: o.id, plan: { ...(o.plan || {}), sonuc_bildirim: new Date().toISOString() } }); } catch { /* kayıt olmasa da bildirim gitti */ }
    toast(`${gonderilen} öğrenciye bildirim gitti.`); tekrar();
  };
  const kp = $("#kapat", el); if (kp) kp.onclick = async () => {
    if (!await onayla("Ödev kapatılsın mı? Teslim etmeyen öğrenciler artık teslim edemez.", "Kapat")) return;
    try { await api.odevKaydet({ id: o.id, durum: "kapali" }); toast("Ödev kapatıldı."); tekrar(); } catch (err) { toast(err.message); }
  };
  const ac = $("#ac", el); if (ac) ac.onclick = async () => {
    try { await api.odevKaydet({ id: o.id, durum: "acik" }); toast("Ödev yeniden açıldı."); tekrar(); } catch (err) { toast(err.message); }
  };
  $("#duzenle", el).onclick = () => pencere(`<h2>${deneme ? "Denemeyi" : "Ödevi"} düzenle</h2>
    <label class="f">Ad<input type="text" id="dzad" maxlength="100" value="${esc(o.ad)}"></label>
    <label class="f">Açıklama (isteğe bağlı)<textarea id="dzacik" maxlength="400">${esc(o.aciklama || "")}</textarea></label>
    <div class="filters">
      <label class="f">Son tarih (isteğe bağlı)<input type="date" id="dzson" value="${esc(o.son_tarih || "")}"></label>
      <label class="f">Durum<select id="dzdurum">${secenekler([["acik", "Açık (teslim alınır)"], ["kapali", "Kapalı (teslim alınmaz)"]], o.durum)}</select></label>
      ${deneme ? `<label class="f">Süre (dakika)<input type="number" id="dzsure" min="5" max="300" step="5" value="${sure}"></label>` : ""}
    </div>
    ${deneme && satirlar.some(s => s.basla) ? `<p class="small muted">Süre değişikliği, çözmeye başlamış öğrencilerin kalan süresini de değiştirir.</p>` : ""}
    <div class="row-gap sona"><button class="btn ghost" data-v>Vazgeç</button><button class="btn" data-y>Kaydet</button></div>`, (p, kapat) => {
    $("[data-v]", p).onclick = kapat;
    $("[data-y]", p).onclick = async e => {
      const yeni = { ad: $("#dzad", p).value.trim(), aciklama: $("#dzacik", p).value.trim() || null, son_tarih: $("#dzson", p).value || null, durum: $("#dzdurum", p).value };
      if (!yeni.ad) { toast("Adı yazın."); return; }
      if (deneme) {
        yeni.sure_dk = parseInt($("#dzsure", p).value, 10) || 0;
        if (yeni.sure_dk < 5 || yeni.sure_dk > 300) { toast("Süre 5 ile 300 dakika arasında olsun."); return; }
      }
      const eski = { ad: o.ad, aciklama: o.aciklama || null, son_tarih: o.son_tarih || null, durum: o.durum, sure_dk: sure };
      const degisen = Object.fromEntries(Object.entries(yeni).filter(([k, v]) => v !== eski[k]));
      if (!Object.keys(degisen).length) { kapat(); return; }
      e.target.disabled = true;
      try { await api.odevKaydet({ id: o.id, ...degisen }); kapat(); toast("Kaydedildi."); tekrar(); } catch (err) { toast(err.message); e.target.disabled = false; }
    };
  });
  // Sorular: sıra, çıkar, ekle (kimse teslim etmediyse), kazanım (her zaman)
  const sorulariKaydet = async (yeni, mesaj) => {
    try {
      const st = await api.odevOgrencileri({ odev_id: o.id });
      if (st.some(s => s.teslim || (deneme && s.basla))) { toast("Bu arada teslim eden oldu; sorular artık değiştirilemez."); tekrar(); return; }
      await api.odevKaydet({ id: o.id, soru_idler: yeni }); if (mesaj) toast(mesaj); tekrar();
    } catch (err) { toast(err.message); }
  };
  const tasi = (i, j) => { const l = [...idler]; [l[i], l[j]] = [l[j], l[i]]; sorulariKaydet(l); };
  $$("[data-yukari]", el).forEach(b => b.onclick = () => { b.disabled = true; tasi(+b.dataset.yukari, +b.dataset.yukari - 1); });
  $$("[data-asagi]", el).forEach(b => b.onclick = () => { b.disabled = true; tasi(+b.dataset.asagi, +b.dataset.asagi + 1); });
  $$("[data-socik]", el).forEach(b => b.onclick = async () => {
    const i = +b.dataset.socik;
    if (idler.length < 2) { toast("Ödevde en az bir soru kalmalı. Ödevi kaldırmak için “Sil”e bas."); return; }
    if (!await onayla(`${i + 1}. soru bu ödevden çıkarılsın mı? (Soru bankada kalır.)`, "Çıkar")) return;
    sorulariKaydet(idler.filter((_, k) => k !== i), "Soru çıkarıldı.");
  });
  const se = $("#soruEkle", el); if (se) se.onclick = () => {
    if (!S.hedefOdev) S.oncekiSecili = S.secili;
    S.secili = []; S.hedefOdev = { id: o.id, ad: o.ad, soru_idler: [...idler] };
    const ders = sorular[0] && sorular[0].ders;
    if (ders && DERSLER[ders] && ders !== S.ders) { S.ders = ders; S.konu = ""; S.kaz = ""; }
    S.adet = 20;
    yonlen("banka");
  };
  $$("[data-kazd]", el).forEach(b => b.onclick = () => { const s = sm[b.dataset.kazd]; if (s) kazanimPenceresi(ctx, s, () => { if (ctx.gecerli()) tekrar(); }); });
  // Öğrenci çıkar (teslim etmemişse)
  $$("[data-ogrcik]", el).forEach(b => b.onclick = async () => {
    const id = b.dataset.ogrcik, s = satirlar.find(x => x.ogrenci_id === id);
    const basladi = deneme && s && s.basla;
    if (!await onayla(`${ad[id] || "Öğrenci"} bu ${deneme ? "denemeden" : "ödevden"} çıkarılsın mı?${basladi ? " Çözmeye başlamıştı; cevapları silinir." : ""} İstersen sonra “Öğrenci ekle” ile geri ekleyebilirsin.`, "Çıkar")) return;
    try { await api.odevOgrenciCikar(o.id, id); toast("Öğrenci çıkarıldı."); tekrar(); } catch (err) { toast(err.message); }
  });
  $("#sil", el).onclick = async () => {
    if (!await onayla(`“${o.ad}” silinsin mi? ${teslimli.length ? `${teslimli.length} öğrencinin teslim ettiği sonuçlar da silinir.` : "Öğrencilerin bu ödevdeki kayıtları da silinir."} Geri alınamaz. (Deftere eklenen sorular kalır.)`, "Sil")) return;
    try { await api.odevSil(o.id); toast("Ödev silindi."); yonlen("odev", { sekme: "odevler" }); } catch (err) { toast(err.message); }
  };
  const ek = $("#ekle", el); if (ek) ek.onclick = () => pencere(`<h2>Öğrenci ekle</h2>
    <div class="ogr-sec">${eksikOgr.map(x => `<label class="row-gap"><input type="checkbox" data-ogr="${esc(x.id)}" checked> ${esc(x.ad)} <span class="muted">(${esc(x.alan || "–")})</span></label>`).join("")}</div>
    <div class="row-gap sona"><button class="btn ghost" data-v>Vazgeç</button><button class="btn" data-y>Ekle</button></div>`, (p, kapat) => {
    $("[data-v]", p).onclick = kapat;
    $("[data-y]", p).onclick = async () => {
      const l = $$("[data-ogr]", p).filter(c => c.checked).map(c => c.dataset.ogr);
      if (!l.length) { kapat(); return; }
      try { await api.odevKaydet({ id: o.id, ogrenci_idler: l }); kapat(); toast(`${l.length} öğrenci eklendi.`); tekrar(); } catch (err) { toast(err.message); }
    };
  });
}

// ======================= Cuma testi (etüt planı) =======================
// Haftanın 4 dersinin kazanımlarından karışık test: ders başına en çok CUMA_ADET soru, kazanımlara
// sırayla dağıtılır; daha önce verilmiş sorular seçilmez. Sonra her zamanki "Ödev yap" penceresi açılır.
const CUMA_ADET = 8;
export async function cumaTestiPenceresi(ctx, plan, no) {
  const { api } = ctx;
  const h = plan.haftalar[no]; if (!h) return;
  const dersler = (plan.gunler || ["mat", "fiz", "kim", "bio"]).filter(d => h[d] && h[d].kaz && h[d].kaz.length);
  toast("Sorular seçiliyor…");
  const [odevler, ...gruplar] = await Promise.all([api.odevler().then(hocaOdevleri).catch(() => []),
    // Ders başına tek istek (bütün kazanımlar birden), sonra kazanım kazanım ayrılır (12h-v49)
    ...dersler.map(d => api.sorular({ kazanim_idler: h[d].kaz }).catch(() => [])
      .then(l => h[d].kaz.map(k => l.filter(s => s.kazanim_id === k))))]);
  const verilen = new Set(odevler.flatMap(o => o.soru_idler || []));
  const secilen = [], notlar = [];
  dersler.forEach((d, i) => {
    const havuzlar = gruplar[i].map(l => karistir(l.filter(s => !verilen.has(s.id))));
    const dersSec = [];
    // kazanımlara sırayla birer soru
    for (let tur = 0; dersSec.length < CUMA_ADET && havuzlar.some(x => x.length); tur++)
      for (const x of havuzlar) { if (dersSec.length >= CUMA_ADET) break; const s = x.shift(); if (s) dersSec.push(s); }
    secilen.push(...dersSec);
    const eksik = h[d].kaz.filter((k, j) => !gruplar[i][j].length);
    if (!dersSec.length) notlar.push(`${dersAdi(d)}: bu haftanın konularında bankada hiç soru yok. Bu dersin sorularını kâğıttan verin.`);
    else if (dersSec.length < CUMA_ADET) notlar.push(`${dersAdi(d)}: bankada yalnız ${dersSec.length} uygun soru var (${CUMA_ADET} istenmişti). Eksiği kâğıttan ekleyin.`);
    else if (eksik.length) notlar.push(`${dersAdi(d)}: ${eksik.length} kazanımın bankada hiç sorusu yok; o konudan kâğıttan soru ekleyin.`);
  });
  if (!secilen.length) { toast("Bu haftanın konularında bankada soru bulunamadı."); return; }
  const cuma = gunEkle(plan.baslangic, no * 7 + 4);
  await odevPenceresi(ctx, null, {
    ad: `Cuma testi · ${no + 1}. hafta (${plan.ad})`,
    aciklama: "Cuma etüdünde çöz. Yanlış ve boşların soru defterine düşer; sonra kendi eksik kazanımını çalış.",
    son: cuma >= bugun() ? cuma : "", notlar, sorular: secilen,
  });
}
