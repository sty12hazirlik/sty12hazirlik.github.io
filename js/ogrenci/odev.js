// Ödevler: hocanın soru bankasından verdiği ödevler. Sorular tek tek çözülür (A–E + boş),
// işaretler bu telefonda saklanır (internet gitse de kaybolmaz); "Teslim et" ile bir kez gönderilir.
// Teslimden sonra doğru cevaplar, çözüm videosu ve bölüm netleri açılır; yanlış ve boşlar kendiliğinden deftere düşer.
import { eskiProgram } from "../core/hedef.js";
import { esc, trTarih, dersAdi, SIKLAR, bugun, isoTarih, gecTeslim } from "../core/util.js";
import { onayla, toast, bos, pill, kutucuk } from "../core/ui.js";
import { simge } from "../core/simge.js";
import { yonlen, adres, yenile } from "../core/router.js";
import { soruKirp, soruBuyutBagla } from "../lib/soruGorsel.js";
import { soruDersAdi } from "../lib/paragraf.js";
import { testGruplari } from "../lib/kitapcik.js";
import { konuBasari, konuBasariTablosu } from "../core/konuBasari.js";
import { kazanimSozlugu, kazanimAdi, odevAnalizi, odevNeti, analizDk } from "./ortak.js";
import { serbestMi } from "./kendin.js";
import { isaretSay } from "../core/kullanim.js";
import { karneKoy } from "./denemeKarne.js";
import { DURUM_METNI, agHatasi, paketYaz, paketOku, listeYaz, listeOku, resimleriIndir, resimleriYerlestir,
  yerelBasla, yerelBaslaYaz, siraya, siradaki, siraListesi, siraGonder, teslimDenendi, ilkTeslim } from "../lib/cevrimdisi.js";

// "Bu soru hatalı" düğmesi (lib/hatali.js, hatali-soru oturumu). Dosya yoksa düğme hiç çıkmaz, hata vermez.
let HATALI = null;
const hataliYukle = () => HATALI || (HATALI = import("../lib/hatali.js").catch(() => null));
async function hataliKoy(el, ctx, s, o, yer) {
  const H = await hataliYukle();
  const kutu = yer && el.querySelector(yer);
  if (!H || !kutu || !kutu.isConnected || typeof H.hataliDugmesi !== "function") return;
  try {
    kutu.innerHTML = H.hataliDugmesi(s);
    if (typeof H.hataliBagla === "function") H.hataliBagla(kutu, { ...ctx, soru: s, odev: o, odev_id: o && o.id });
  } catch (e) { console.warn(e); }
}

const TASLAK = (oid, id) => `12h-odev-taslak|${oid}|${id}`;
function taslakOku(oid, id) { try { return JSON.parse(localStorage.getItem(TASLAK(oid, id))) || { c: {}, i: 0 }; } catch { return { c: {}, i: 0 }; } }
function taslakYaz(oid, id, t) { try { localStorage.setItem(TASLAK(oid, id), JSON.stringify(t)); } catch { /* yer yok */ } }
function taslakSil(oid, id) { try { localStorage.removeItem(TASLAK(oid, id)); } catch { /* yok */ } }
const SONUC_AD = { d: ["Doğru", "g"], y: ["Yanlış", "b"], b: ["Boş", "n"] };
// "geri" bağlantısının (‹ Ödevler / ‹ Kendin çalış / ‹ Çıkmış sınavlar) adresi ve adı: çözme ekranının üstündeki kısa geri düğmesi için
const geriAdresi = g => ((/href="([^"]*)"/.exec(g) || [])[1] || "#/odev").replace(/&amp;/g, "&");
const geriAdi = g => ((/>‹\s*([^<]*)</.exec(g) || [])[1] || "Ödevler").trim();
// Ö3 sonuç başı: önce Doğru / Yanlış / Boş ve net
const dybHtml = (d, y, b, net) => `<div class="dyb-sonuc">
    <div class="d"><b>${d ?? "–"}</b><span>Doğru</span></div><div class="y"><b>${y ?? "–"}</b><span>Yanlış</span></div>
    <div class="b"><b>${b ?? "–"}</b><span>Boş</span></div><div class="net"><b>${net}</b><span>Net</span></div></div>`;
const filtre = { yalnizYanlis: null };

// İnternet gelip sıradaki teslim gidince: taslağı sil, açık ekran o ödevse ya da listeyse yeniden çiz
addEventListener("12h-sira", e => {
  const d = (e && e.detail) || {};
  if (!d.gitti || !d.gitti.length) return;
  for (const id of d.gitti) taslakSil(d.oid, id);
  const h = location.hash;
  if (d.gitti.some(id => h === adres("odev", { id })) || /^#\/(odev|bugun)?$/.test(h) || h === "") yenile();
});

// Deneme modu: süre, sunucunun tuttuğu ilk açılış (basla) + sure_dk; sayfa yenilense de doğru kalır.
const denemeSure = o => Math.max(1, Number(o.sure_dk) || 40);
// Süreli çözülenler: deneme ve süre seçilmiş "Kendin çalış" testi
const sureli = o => !(o.plan && o.plan.kagit) && (o.tur === "deneme" || (serbestMi(o) && Number(o.sure_dk) > 0));
const bitisZamani = (basla, dk) => Math.min(Date.parse(basla) + dk * 60000, Date.now() + dk * 60000);
const sureYaz = ms => {
  const t = Math.max(0, Math.ceil(ms / 1000)), s = Math.floor(t / 3600), d = Math.floor(t / 60) % 60, n = t % 60;
  return (s ? s + ":" + String(d).padStart(2, "0") : d) + ":" + String(n).padStart(2, "0");
};

// ---- Soru başına süre ----
// Yalnız sayfa görünürken sayılır; aynı soruya dönünce üstüne eklenir; tek oturuşta en çok 10 dk sayılır.
// Bu telefonda da saklanır (çökme/İnternet kesintisi), 60 sn'de bir ve teslimde sunucuya yazılır.
const SURE = (oid, id) => `12h-odev-sure|${oid}|${id}`;
function sureOku(oid, id) { try { return JSON.parse(localStorage.getItem(SURE(oid, id))) || {}; } catch { return {}; } }
function sureYazYerel(oid, id, s) { try { localStorage.setItem(SURE(oid, id), JSON.stringify(s)); } catch { /* yer yok */ } }
function sureSilYerel(oid, id) { try { localStorage.removeItem(SURE(oid, id)); } catch { /* yok */ } }
const PARCA_SINIR = 600, GONDER_ARALIK = 60000;
// Test açıkken uygulamadan çıkma (başka uygulamaya geçme, ekranı kapatma): sureler içinde "_cikis" (kaç kez) ve
// "_disari" (dışarıda geçen toplam saniye) anahtarlarıyla tutulur. Soru id'si olmadıkları için süre hesaplarına
// girmezler; hoca ödev ayrıntısında görür (hoca/odev.js kopyaIzi).
// Birden çok kaynağı birleştir: her soru için en büyük değer (sunucu birleştirerek yazar, toplamı gönderiyoruz)
const sureBirlestir = (...l) => { const r = {}; for (const s of l) for (const [k, v] of Object.entries(s || {})) { const n = Math.round(Number(v) || 0); if (n > 0 && n > (r[k] || 0)) r[k] = n; } return r; };
const bekle = ms => new Promise(r => setTimeout(r, ms));

function sureOlcer(ctx, el, o, ilk) {
  const oid = ctx.ben.id, sn = sureBirlestir(ilk, sureOku(oid, o.id));
  let soru = null, bas = 0, eklenen = 0, kirli = false, sonGonder = Date.now(), durdu = false, gizlendi = 0;
  const isle = () => {
    if (!soru || !bas) return;
    const p = Math.min(PARCA_SINIR, (Date.now() - bas) / 1000), ek = p - eklenen;
    if (ek > 0) { sn[soru] = (sn[soru] || 0) + ek; eklenen = p; kirli = true; }
  };
  const bitir = () => { isle(); bas = 0; eklenen = 0; };
  const baslat = () => { eklenen = 0; bas = !durdu && soru && document.visibilityState === "visible" ? Date.now() : 0; };
  const tam = () => sureBirlestir(sn);
  const yerelYaz = () => { isle(); sureYazYerel(oid, o.id, tam()); };
  const gonder = () => {
    yerelYaz(); kirli = false; sonGonder = Date.now();
    try { return Promise.resolve(ctx.api.odevSureKaydet(o.id, tam())).catch(() => { kirli = true; }); } catch { kirli = true; return Promise.resolve(); }
  };
  const gorunurluk = () => {
    if (document.visibilityState === "visible") {
      if (gizlendi && !durdu) {
        sn._disari = (sn._disari || 0) + Math.max(1, Math.round((Date.now() - gizlendi) / 1000)); kirli = true;
        toast("Testten çıktın. Test açıkken uygulamadan çıkmak hocanın ekranında görünür.", 5000);
      }
      gizlendi = 0;
      baslat();
    } else {
      bitir();
      if (!durdu && soru) { sn._cikis = (sn._cikis || 0) + 1; gizlendi = Date.now(); kirli = true; }
      yerelYaz(); if (kirli) gonder();
    }
  };
  const ayrilma = () => yerelYaz();
  const tik = () => {
    if (!el.isConnected || !ctx.gecerli()) { durdur(); return; }
    yerelYaz();
    if (kirli && Date.now() - sonGonder >= GONDER_ARALIK) gonder();
  };
  const zaman = setInterval(tik, 15000);
  document.addEventListener("visibilitychange", gorunurluk);
  window.addEventListener("pagehide", ayrilma);
  function durdur() {
    if (durdu) return Promise.resolve();
    bitir(); durdu = true; clearInterval(zaman);
    document.removeEventListener("visibilitychange", gorunurluk);
    window.removeEventListener("pagehide", ayrilma);
    return kirli ? gonder() : Promise.resolve();
  }
  return {
    soruAc(id) { if (durdu || (id === soru && bas)) return; bitir(); soru = id; baslat(); },
    gonder, durdur,
  };
}

// Tohuma göre hep aynı sonucu veren karıştırma (öğrenci + ödev): sayfa yenilense de sıra değişmez
function karisikSira(l, tohum) {
  let h = 2166136261;
  for (const c of String(tohum)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const r = () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
  const a = l.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

const sureMetni = s => {
  s = Math.round(s || 0);
  if (s < 60) return s + " sn";
  const sa = Math.floor(s / 3600), dk = Math.floor(s / 60) % 60, n = s % 60;
  return sa ? `${sa} sa ${dk} dk` : n ? `${dk} dk ${n} sn` : `${dk} dk`;
};
const dk2 = x => (Math.round(x * 100) / 100).toLocaleString("tr-TR", { maximumFractionDigits: 2 });
// ÖSYM temposu (dk/soru): TYT 165 dk / 120 soru, AYT 180 dk / 160 soru
const OSYM_TEMPO = { TYT: 165 / 120, AYT: 180 / 160 };

// params.liste === "biten": Sonuçlarım → Ödevler (teslim edilenler ve kapananlar). Yoksa Çöz → Ödevler: yalnız
// çözülecekler; hocanın açtığı denemeler de burada (hoca, 20 Aralık: çözülecekler bir yerde, sonuçlar bir yerde).
export async function sonucOdevleriEkrani(el, params, ctx) { return odevlerimEkrani(el, { ...params, liste: "biten" }, ctx); }
export async function odevlerimEkrani(el, params, ctx) {
  if (params.id) return odevAc(el, params, ctx);
  const sonucMu = params.liste === "biten";
  const { api, ben } = ctx;
  if (navigator.onLine) await siraGonder(api, ben.id).catch(() => {});
  let odevler, satirlar, eski = null;
  try {
    [odevler, satirlar] = await Promise.all([api.odevler(), api.odevOgrencileri({ ogrenci_id: ben.id })]);
    listeYaz(ben.id, odevler, satirlar);
  } catch (e) {
    const L = agHatasi(e) ? await listeOku(ben.id) : null;
    if (!L) throw e;
    ({ odevler, satirlar } = L); eski = L.t;
  }
  if (!ctx.gecerli()) return;
  const sira = Object.fromEntries((await siraListesi(ben.id)).map(x => [x.odev_id, x]));
  if (!ctx.gecerli()) return;
  const sm = Object.fromEntries(satirlar.map(s => [s.odev_id, s]));
  // Kendi testleri "Kendin çalış" sayfasında; hocanın açtığı denemeler "Denemeler" sayfasında (12. sınıfta burada kalır)
  const denemeAyri = !eskiProgram(ben);
  const benim = odevler.filter(o => sm[o.id] && !serbestMi(o) && !(denemeAyri && o.tur === "deneme"));
  const acikDeneme = denemeAyri ? odevler.filter(o => sm[o.id] && !serbestMi(o) && o.tur === "deneme" && !sm[o.id].teslim && o.durum === "acik" && !(o.baslangic && o.baslangic > bugun())) : [];
  // Kâğıt deneme (hocanın kendi kitapçığı): cevabını girmediğin açık deneme; giriş Denemeler sayfasında
  const kagitAcik = denemeAyri && !sonucMu ? await kagitBekleyen(api, ben.id).catch(() => 0) : 0;
  if (!ctx.gecerli()) return;
  // Önceden hazırlanan sabah paragraf testi (0024) günü gelene kadar listede görünmez; telefona iner
  const bekleyen = [...acikDeneme, ...benim.filter(o => !sm[o.id].teslim && o.durum === "acik" && !(o.baslangic && o.baslangic > bugun()))]
    .sort((a, b) => (b.tur === "deneme") - (a.tur === "deneme") || (a.son_tarih || "9999").localeCompare(b.son_tarih || "9999")); // önce deneme, sonra son günü yakın olan
  const biten = benim.filter(o => sm[o.id].teslim);
  const kacan = benim.filter(o => !sm[o.id].teslim && o.durum !== "acik");
  const satir = o => {
    const s = sm[o.id], n = (o.soru_idler || []).length;
    let alt;
    if (s.teslim) {
      const oz = bolumOzeti(o, s);
      alt = `${gecTeslim(s.teslim, o.son_tarih) ? pill("Geç teslim", "a") + " " : ""}${o.tur === "deneme" ? `<b>${f2(odevNeti(s))} net</b> ` : ""}${pill(`${s.dogru} doğru · ${s.yanlis} yanlış · ${s.bos} boş`, s.yanlis + s.bos ? "a" : "g")}${oz ? `<span class="odev-bolum-ozet small muted">${oz}</span>` : ""}`;
    }
    else if (sira[o.id]) alt = sira[o.id].red ? pill("Teslim gönderilemedi, aç ve bak", "b") : pill("Teslim telefonda, internet gelince gidecek", "m");
    else if (o.durum !== "acik") alt = pill("Kapandı, teslim edilmedi", "n");
    else {
      const t = taslakOku(ben.id, o.id), dolu = o.soru_idler.filter(id => t.c[id] !== undefined).length;
      const gec = o.son_tarih && o.son_tarih < bugun();
      const dn = o.tur === "deneme" && s.basla ? (Date.parse(s.basla) + denemeSure(o) * 60000 > Date.now() ? pill("Başladın, süre işliyor", "a") : pill("Süre doldu, aç ve teslim et", "b")) : "";
      alt = `${dn}${o.son_tarih ? pill((gec ? "Gecikti · " : "Son gün ") + trTarih(o.son_tarih), gec ? "b" : "m") : ""} ${dolu ? `<span class="muted">${dolu}/${n} işaretli</span>` : ""}`;
    }
    return `<a class="task odev-satir" href="${adres("odev", { id: o.id })}"><div class="t"><b>${esc(o.ad)}</b>
      <span class="small muted">${o.tur === "deneme" ? `<b class="deneme-etiket">${o.plan && o.plan.kagit ? "Kâğıt deneme" : `Deneme · ${denemeSure(o)} dk`}</b> · ` : ""}${n} soru · ${trTarih(o.olusturma)}</span><span class="small">${alt}</span></div><span class="muted" aria-hidden="true">›</span></a>`;
  };
  // İlk iş büyük kart: tek düğme
  const ilkIs = o => {
    const s = sm[o.id], basladi = s.basla || o.soru_idler.some(id => taslakOku(ben.id, o.id).c[id] !== undefined);
    return `<section class="panel simdi-kart">${satir(o).replace('class="task odev-satir"', 'class="ilk-is"').replace('<span class="muted" aria-hidden="true">›</span>', "")}
      <a class="btn simdi-dugme" href="${adres("odev", { id: o.id })}">${sira[o.id] ? "Aç" : basladi ? "Devam et" : "Başla"}</a></section>`;
  };
  el.innerHTML = `${eski ? `<div class="cevrimdisi-durum">İnternet yok. Liste en son ${esc(trTarih(new Date(eski).toISOString()))} günündeki hâli; daha önce açtığın ödevleri internetsiz çözebilirsin.</div>` : ""}
    ${sonucMu ? `<div class="panel"><div class="bar"><h2>Teslim ettiklerim</h2><span class="small muted">${biten.length} ödev</span></div>
      ${biten.length ? `<div class="tasks">${biten.map(satir).join("")}</div>` : bos("Henüz teslim ettiğin ödev yok.")}</div>
    ${kacan.length ? `<div class="panel"><h2>Kapanan ödevler</h2><div class="tasks">${kacan.map(satir).join("")}</div></div>` : ""}` : `
    ${kagitAcik ? `<a class="note" href="${adres("deneme")}"><span><b>${kagitAcik === 1 ? "Kâğıt deneme" : kagitAcik + " kâğıt deneme"}</b>: cevaplarını gir →</span></a>` : ""}
    <h2 class="bolum-bas">${eskiProgram(ben) ? "Yarım kalan testlerin" : "Hocandan gelenler"}</h2>
    ${bekleyen.length ? ilkIs(bekleyen[0]) + (bekleyen.length > 1 ? `<div class="panel"><div class="tasks">${bekleyen.slice(1).map(satir).join("")}</div></div>` : "")
      : `<div class="panel">${bos(eskiProgram(ben) ? "Bekleyen testin yok." : "Bekleyen ödevin yok. Hocan ödev verince burada görünür.")}</div>`}
    
    ${biten.length || kacan.length ? `<p class="small muted"><a href="${adres("odev-sonuc")}">Teslim ettiklerin ve sonuçların ›</a></p>` : ""}`}`;
}

// İnternet varken açık ödevlerin hepsi (sabah paragraf testi dahil) sorularıyla ve resimleriyle telefona iner;
// öğrenci açmamış olsa da sonra internetsiz çözebilir. Uygulama açılınca, internet gelince ve sayfaya dönünce
// çağrılır; 10 dakikada en çok bir kez (internet gelince hemen).
let _paketIsi = null, _paketSon = 0;
export function paketleriHazirla(ctx, hemen = false) {
  if (_paketIsi || !navigator.onLine || !ctx || !ctx.ben || ctx.ben.rol !== "ogrenci") return _paketIsi;
  if (!hemen && Date.now() - _paketSon < 10 * 60000) return null;
  const { api, ben } = ctx;
  _paketIsi = (async () => {
    const [odevler, satirlar] = await Promise.all([api.odevler(), api.odevOgrencileri({ ogrenci_id: ben.id })]);
    listeYaz(ben.id, odevler, satirlar);
    const sm = new Map(satirlar.map(s => [s.odev_id, s]));
    const acik = odevler.filter(o => sm.has(o.id) && !sm.get(o.id).teslim && o.durum === "acik" && (o.soru_idler || []).length);
    let KZ = null;
    for (const o of acik) {
      const p = await paketOku(ben.id, o.id);
      if (p && p.t > Date.now() - 6 * 3600e3 && (p.o.soru_idler || []).length === o.soru_idler.length) continue; // yakın zamanda indi
      const sorular = await api.sorular({ idler: o.soru_idler });
      if (!sorular.length) continue;
      if (!KZ) KZ = await kazanimSozlugu(api).catch(() => ({}));
      await paketYaz(ben.id, o, sm.get(o.id), sorular, KZ);
      await resimleriIndir(sorular).catch(() => {});
    }
    _paketSon = Date.now();
  })().catch(e => console.warn("Ödevler telefona indirilemedi", e)).finally(() => { _paketIsi = null; });
  return _paketIsi;
}

// Ödevi aç. İnternet varsa sunucudan okunur ve cihaza paketlenir (sorular + resimler); yoksa paketten açılır.
async function odevAc(el, params, ctx) {
  const { api, ben } = ctx;
  // 12. sınıfta bu sayfanın menüdeki adı "Testlerim" (ogrenci/index.js eskiProgramSayfalari)
  let geri = `<a class="btn ghost sm" href="${adres("odev")}">‹ ${eskiProgram(ben) ? "Testlerim" : "Ödevler"}</a>`;
  if (navigator.onLine) await siraGonder(api, ben.id).catch(() => {});
  let o, satir, sorular, KZ;
  try {
    const [o_, satirlar] = await Promise.all([api.odev(params.id), api.odevOgrencileri({ ogrenci_id: ben.id })]);
    o = o_; satir = o && satirlar.find(s => s.odev_id === o.id);
    if (o && satir) {
      [sorular, KZ] = await Promise.all([api.sorular({ idler: o.soru_idler }), kazanimSozlugu(api).catch(() => ({}))]);
      if (!satir.teslim && o.durum === "acik") {
        paketYaz(ben.id, o, satir, sorular, KZ);
        resimleriIndir(sorular).catch(() => {}); // arka planda: internet giderse resimler telefonda
      }
    }
  } catch (e) {
    const p = agHatasi(e) ? await paketOku(ben.id, params.id) : null;
    if (!ctx.gecerli()) return;
    if (!p) {
      if (!agHatasi(e)) throw e;
      el.innerHTML = `<div class="sayfa-baslik">${geri}</div><div class="panel">${bos("İnternet yok. Bu ödevi internet varken bir kez aç, sonra internetsiz de çözersin.")}</div>`;
      return;
    }
    ({ o, satir, sorular } = p); KZ = p.kz || {};
  }
  if (!ctx.gecerli()) return;
  if (!o || !satir) { el.innerHTML = `<div class="sayfa-baslik">${geri}</div><div class="panel">${bos("Ödev bulunamadı.")}</div>`; return; }
  if (eskiProgram(ben) && o.plan && o.plan.hazir) geri = `<a class="btn ghost sm" href="${adres("hazir")}">‹ Hazır denemeler</a>`;
  else if (o.tur === "deneme" && !serbestMi(o) && !eskiProgram(ben)) geri = `<a class="btn ghost sm" href="${adres("deneme")}">‹ Denemeler</a>`;
  else if (serbestMi(o)) geri = o.plan && o.plan.cikmis ? `<a class="btn ghost sm" href="${adres("cikmis")}">‹ Çıkmış sınavlar</a>` : `<a class="btn ghost sm" href="${adres("kendin")}">‹ Çalış</a>`;
  // Teslimi telefonda bekliyorsa: çözme ekranı yerine bekleme ekranı
  if (!satir.teslim) {
    const sx = await siradaki(ben.id, o.id);
    if (!ctx.gecerli()) return;
    if (sx) return bekleyenCiz(el, ctx, o, sx, geri);
  }
  if (!satir.teslim) sorular = await resimleriYerlestir(sorular); // telefondaki resimler (imza bitse de görünür)
  if (!ctx.gecerli()) return;
  const sm = Object.fromEntries(sorular.map(s => [s.id, s]));
  const liste = o.soru_idler.map(id => sm[id] || { id, konu: "Soru bulunamadı", secenek: 5 });
  if (satir.teslim && !satir.anahtar && paragrafMi(o)) {
    // Sabah paragrafı 10:00'dan önce teslim edildi: cevaplar gizli. Vakti geçtiyse aç (0025 paragraf_cevap_ac).
    if (Date.now() >= cevapAcilisi(o).getTime() && navigator.onLine) {
      try {
        await api.paragrafCevapAc();
        satir = (await api.odevOgrencileri({ ogrenci_id: ben.id })).find(s => s.odev_id === o.id) || satir;
      } catch (e) { console.warn(e); }
      if (!ctx.gecerli()) return;
    }
    if (!satir.anahtar) return cevapBekleCiz(el, o, satir, geri);
  }
  if (satir.teslim) return sonucCiz(el, ctx, o, satir, liste, KZ, geri);
  if (o.durum !== "acik") { el.innerHTML = `<div class="sayfa-baslik"><div class="row-gap">${geri}<h1>${esc(o.ad)}</h1></div></div><div class="panel">${bos("Bu ödev kapandı; artık teslim alınmıyor.")}</div>`; return; }
  if (o.baslangic && o.baslangic > bugun()) {
    el.innerHTML = `<div class="sayfa-baslik"><div class="row-gap">${geri}<h1>${esc(o.ad)}</h1></div></div><div class="panel">${bos(`Bu test ${esc(trTarih(o.baslangic))} günü açılır. Telefonuna indi; o gün internet olmasa da çözebilirsin.`)}</div>`;
    return;
  }
  if (o.plan && o.plan.cozum === "optik") {
    el.innerHTML = `<div class="sayfa-baslik"><div class="row-gap">${geri}<h1>${esc(o.ad)}</h1></div></div><div class="panel"><span class="deneme-etiket">Kâğıt deneme</span>
      <p>${liste.length} soru. Kitapçıkta çöz, cevaplarını optik forma işaretle ve formu hocana ver.</p><p class="small muted">Sonucun hocan formu okutunca burada ve karnende görünür; yanlışların deftere düşer.</p></div>`;
    return;
  }
  if (sureli(o)) return denemeAc(el, ctx, o, satir, liste, KZ, geri);
  cozCiz(el, ctx, o, liste, KZ, geri, null, satir);
}

// ---------------- Deneme: başlangıç ekranı ----------------
function denemeAc(el, ctx, o, satir, liste, KZ, geri) {
  const dk = denemeSure(o), yb = yerelBasla(ctx.ben.id, o.id);
  // Süre cihaz saatine göre işler; internetsiz başlatıldıysa başlangıç telefonda tutulur
  const basla0 = [satir.basla, yb].filter(Boolean).sort()[0];
  if (basla0) return cozCiz(el, ctx, o, liste, KZ, geri, bitisZamani(basla0, dk), satir);
  el.innerHTML = `<div class="sayfa-baslik"><div class="row-gap">${geri}<h1>${esc(o.ad)}</h1></div></div>
    <div class="panel deneme-basla">
      <span class="deneme-etiket">${serbestMi(o) ? "Süreli test" : "Deneme"}</span>
      <p class="buyuk"><b>${dk} dakika</b>, <b>${liste.length} soru</b></p>
      ${o.aciklama ? `<p class="small">${esc(o.aciklama)}</p>` : ""}
      <ul class="small">
        <li>“Başla”ya basınca süre başlar; çıksan da durmaz.</li>
        <li>Süre bitince işaretlerin otomatik teslim edilir.</li>
        <li>Son 5 dakikada uyarılırsın.</li>
      </ul>
      <button class="btn" id="basla">Başla</button>
    </div>`;
  el.querySelector("#basla").onclick = async e => {
    const b = e.target; b.disabled = true; b.textContent = "Başlıyor…";
    try {
      const r = await ctx.api.odevBasla(o.id);
      if (!ctx.gecerli()) return;
      const basla = typeof r === "string" ? r : (r && r.basla) || new Date().toISOString();
      cozCiz(el, ctx, o, liste, KZ, geri, bitisZamani(basla, dk), satir);
    } catch (err) {
      if (!agHatasi(err)) { toast(err.message, 4000); b.disabled = false; b.textContent = "Başla"; return; }
      // İnternet yok: süre telefonun saatiyle başlar; internet gelince sunucuya da bildirilir
      const basla = yerelBaslaYaz(ctx.ben.id, o.id);
      toast("İnternet yok; deneme telefonda başladı. Cevapların telefonda saklanıyor.", 4000);
      if (ctx.gecerli()) cozCiz(el, ctx, o, liste, KZ, geri, bitisZamani(basla, dk), satir);
    }
  };
}

// ---------------- Çözme: bir seferde bir soru ----------------
// bitis: deneme modunda bitiş zamanı (ms); null ise süresiz normal ödev
function cozCiz(el, ctx, o, liste, KZ, geri, bitis = null, satir = null) {
  // Paragraf testinde her öğrencinin soru sırası farklı (hep aynı karışım): "3. soru C" diye cevap söylenemesin
  if (o.plan && o.plan.tur === "paragraf") liste = karisikSira(liste, ctx.ben.id + o.id);
  const oid = ctx.ben.id, t = taslakOku(oid, o.id), n = liste.length;
  // Yarım test sunucuda (başka telefon ya da uygulama silinmiş): işaretleri al, ilk boş sorudan devam et
  const sunucuC = (satir && !satir.teslim && satir.cevaplar) || {};
  const yerelBos = !Object.keys(t.c).length;
  let alindi = 0;
  for (const s of liste) if (sunucuC[s.id] && t.c[s.id] === undefined) { t.c[s.id] = sunucuC[s.id]; alindi++; }
  if (alindi && yerelBos) { const ilk = liste.findIndex(s => t.c[s.id] === undefined); t.i = ilk < 0 ? n - 1 : ilk; }
  if (alindi) { taslakYaz(oid, o.id, t); toast(`Kaldığın yerden devam: ${Object.values(t.c).filter(Boolean).length} soru işaretliydi.`, 3500); }
  t.i = Math.max(0, Math.min(n - 1, t.i || 0));
  // İşaretler birkaç saniyede bir sunucuya da yazılır (internet yoksa telefonda kalır)
  let taslakZaman = null, taslakSon = JSON.stringify(Object.fromEntries(liste.filter(s => sunucuC[s.id]).map(s => [s.id, sunucuC[s.id]])));
  const taslakGonder = () => {
    clearTimeout(taslakZaman); taslakZaman = null;
    if (!navigator.onLine || ctx.ben.rol !== "ogrenci") return;
    const h = Object.fromEntries(liste.filter(s => t.c[s.id]).map(s => [s.id, t.c[s.id]])), j = JSON.stringify(h);
    if (j === taslakSon) return;
    Promise.resolve().then(() => ctx.api.odevTaslakKaydet(o.id, h)).then(() => { taslakSon = j; }).catch(e => console.warn("Yarım test kaydedilemedi", e));
  };
  const taslakIleride = () => { clearTimeout(taslakZaman); taslakZaman = setTimeout(taslakGonder, 3000); };
  const taslakGorunurluk = () => {
    if (!el.isConnected) { document.removeEventListener("visibilitychange", taslakGorunurluk); removeEventListener("online", taslakGonder); return; }
    if (document.visibilityState === "hidden") taslakGonder();
  };
  document.addEventListener("visibilitychange", taslakGorunurluk);
  addEventListener("online", taslakGonder);
  let bitti = false, gonderiliyor = false, uyarildi = false, zamanlayici = null;
  const olcer = sureOlcer(ctx, el, o, satir && satir.sureler);
  const sayacHtml = () => { const k = bitis - Date.now(); return `<span class="deneme-sayac coz-sure${k <= 300000 ? " az" : ""}" id="sayac" role="timer" aria-label="Kalan süre">${simge("saat")}<b>${sureYaz(k)}</b></span>`; };
  const say = () => { const isaretli = liste.filter(s => t.c[s.id]).length, bosS = liste.filter(s => t.c[s.id] === "").length; return { isaretli, bosS, dokunulmadi: n - isaretli - bosS }; };
  const sayMetni = c => `${c.isaretli} işaretli · ${c.bosS} boş · ${c.dokunulmadi} dokunulmadı`;
  // Ö3: çözerken üstte yalnız geri, soru numarası (kâğıt testte işaret sayısı), kalan süre ve ilerleme çubuğu
  const ustHtml = (etiket, c) => `<div class="coz-ust">
      <div class="coz-ust-satir"><a class="coz-geri" href="${esc(geriAdresi(geri))}" aria-label="Geri: ${esc(geriAdi(geri))}" title="${esc(geriAdi(geri))}">${simge("ok")}</a>
        <b class="coz-no" id="cozNo">${etiket}</b>${bitis ? sayacHtml() : ""}</div>
      <progress class="coz-ilerleme" id="cozIlerleme" max="${n}" value="${c.isaretli + c.bosS}" aria-label="İşaretlenen soru: ${c.isaretli + c.bosS} / ${n}"></progress>
    </div>
    <div class="cevrimdisi-durum" id="cdDurum" role="status"${navigator.onLine ? " hidden" : ""}>${esc(DURUM_METNI)}</div>`;
  const aciklamaHtml = () => o.aciklama ? `<details class="coz-aciklama"><summary>Hocanın notu</summary><p class="small">${esc(o.aciklama)}</p></details>` : "";
  // Kâğıt test (Haftalık KTS, plan.kagit): soru telefonda gösterilmez; kitapçıktaki numarayla yalnız şık işaretlenir
  const kagit = !!(o.plan && o.plan.kagit);
  const kagitCiz = () => {
    // Testler kitapçıktaki gibi: yeni düzende numara her testte 1'den başlar (lib/kitapcik.js testGruplari)
    const tg = o.plan && Array.isArray(o.plan.bolumler) && o.plan.bolumler.length ? testGruplari(o).filter(g => g.ids.length) : null;
    const c = say(), sm = new Map(liste.map(s => [s.id, s]));
    const no = tg ? new Map(tg.flatMap(g => g.ids.map((id, i) => [id, g.ilkNo + i]))) : new Map(liste.map((s, i) => [s.id, i + 1]));
    const basliklar = tg ? tg.map(g => ({ ad: g.ad, ids: g.ids.filter(id => sm.has(id)) })) : bolumAyir(o, liste, KZ);
    const satirHtml = id => {
      const s = sm.get(id), v = t.c[id], siklar = SIKLAR.slice(0, Math.max(2, Math.min(5, (s && s.secenek) || 5)));
      return `<div class="brow"><span class="no">${no.get(id)}</span><div class="opts coz-siklar">${siklar.map(x => `<button class="opt" data-s="${esc(id)}" data-o="${x}" aria-pressed="${v === x}" aria-label="Soru ${no.get(id)} ${x}">${x}</button>`).join("")}<button class="opt blank" data-s="${esc(id)}" data-o="" aria-pressed="${v === ""}" aria-label="Soru ${no.get(id)} boş">Boş</button></div></div>`;
    };
    const kagitEtiket = c => `${c.isaretli + c.bosS} / ${n} işaretli`;
    el.innerHTML = `${ustHtml(kagitEtiket(c), c)}
      <div class="panel kagit-coz">
        <p class="coz-meta"><b>${esc(o.ad)}</b> · Kitapçıktaki numarayla işaretle.</p>
        ${aciklamaHtml()}
        ${basliklar.map(b => `<h3 class="ders-bas">${esc(b.ad)}</h3><div class="bubbles two">${b.ids.map(satirHtml).join("")}</div>`).join("")}
      </div>
      <div class="gonder-cubugu bar"><span class="small muted" id="kSayac">${sayMetni(c)}</span><button class="btn" id="teslim">Teslim et</button></div>`;
    el.querySelectorAll(".opt[data-s]").forEach(b => b.onclick = () => {
      if (bitti) { toast("Süre doldu; işaret değiştirilemez."); return; }
      const id = b.dataset.s, x = b.dataset.o;
      if (t.c[id] === x) delete t.c[id]; else { if (x) isaretSay(`${o.id}:${id}`); t.c[id] = x; }
      taslakYaz(oid, o.id, t); taslakIleride();
      el.querySelectorAll(`.opt[data-s="${CSS.escape(id)}"]`).forEach(y => y.setAttribute("aria-pressed", String(t.c[id] === y.dataset.o)));
      const k = say(), sy = el.querySelector("#kSayac"); if (sy) sy.textContent = sayMetni(k);
      const no_ = el.querySelector("#cozNo"); if (no_) no_.textContent = kagitEtiket(k);
      const il = el.querySelector("#cozIlerleme"); if (il) { il.value = k.isaretli + k.bosS; il.setAttribute("aria-label", `İşaretlenen soru: ${k.isaretli + k.bosS} / ${n}`); }
    });
    el.querySelector("#teslim").onclick = () => teslim(false);
  };
  const ciz = () => {
    if (kagit) return kagitCiz();
    const s = liste[t.i], v = t.c[s.id], k = KZ[s.kazanim_id], c = say();
    if (!bitti) olcer.soruAc(s.id);
    const siklar = SIKLAR.slice(0, Math.max(2, Math.min(5, s.secenek || 5)));
    el.innerHTML = `${ustHtml(`Soru ${t.i + 1} <span>/ ${n}</span>`, c)}
      <div class="panel odev-coz">
        <div class="bar coz-meta-bar"><span class="coz-meta">${esc(soruDersAdi(s, dersAdi))}${s.konu ? " · " + esc(s.konu) : ""}${s.yil ? " · " + esc(s.yil) : ""}</span><span id="hataliYer"></span></div>
        ${aciklamaHtml()}
        ${soruKirp(s, { alt: `Soru ${t.i + 1}` })}
        <div class="opts odev-siklar coz-siklar" role="group" aria-label="Soru ${t.i + 1} cevabı">${siklar.map(x => `<button class="opt" data-o="${x}" aria-pressed="${v === x}">${x}</button>`).join("")}<button class="opt blank" data-o="" aria-pressed="${v === ""}">Boş</button></div>
        <div class="coz-gezin"><button class="btn ghost" id="onceki" ${t.i === 0 ? "disabled" : ""}>‹ Önceki</button><button class="btn ${t.i === n - 1 ? "ghost" : ""}" id="sonraki" ${t.i === n - 1 ? "disabled" : ""}>Sonraki ›</button></div>
        <div class="odev-ilerleme" role="group" aria-label="Sorular">${liste.map((x, i) => `<button class="nokta${t.c[x.id] ? " dolu" : t.c[x.id] === "" ? " bosb" : ""}" data-git="${i}" aria-current="${i === t.i}" aria-label="Soru ${i + 1}${t.c[x.id] ? ", işaretli" : t.c[x.id] === "" ? ", boş" : ""}">${i + 1}</button>`).join("")}</div>
        ${k ? `<p class="small muted coz-kazanim">${esc(kazanimAdi(k))}</p>` : ""}
        <p class="small muted">${bitis ? "Süre bitince kendiliğinden teslim edilir. " : ""}Test açıkken uygulamadan çıkma; hocan görür.</p>
      </div>
      <div class="gonder-cubugu bar"><span class="small muted">${sayMetni(c)}</span><button class="btn" id="teslim">Teslim et</button></div>`;
    soruBuyutBagla(el, [s]);
    hataliKoy(el, ctx, s, o, "#hataliYer");
    el.querySelectorAll(".odev-siklar .opt").forEach(b => b.onclick = () => {
      if (bitti) { toast("Süre doldu; işaret değiştirilemez."); return; }
      const x = b.dataset.o;
      if (t.c[s.id] === x) delete t.c[s.id]; else { if (x) isaretSay(`${o.id}:${s.id}`); t.c[s.id] = x; }
      taslakYaz(oid, o.id, t); taslakIleride();
      ciz();
    });
    el.querySelectorAll("[data-git]").forEach(b => b.onclick = () => { t.i = +b.dataset.git; taslakYaz(oid, o.id, t); taslakGonder(); ciz(); });
    el.querySelector("#onceki").onclick = () => { t.i--; taslakYaz(oid, o.id, t); ciz(); };
    el.querySelector("#sonraki").onclick = () => { t.i++; taslakYaz(oid, o.id, t); ciz(); };
    el.querySelector("#teslim").onclick = () => teslim(false);
  };
  // oto: süre doldu, sormadan teslim et
  const teslim = async (oto) => {
    if (gonderiliyor) return;
    const c = say(), bosToplam = c.bosS + c.dokunulmadi;
    if (!oto && !await onayla(`${c.isaretli} soru işaretli${bosToplam ? `, ${bosToplam} soru boş sayılacak` : ""}. Teslim ettikten sonra değiştiremezsin. Teslim edilsin mi?`, "Evet, teslim et", "Vazgeç")) return;
    if (gonderiliyor) return;
    gonderiliyor = true;
    if (oto) { document.querySelectorAll(".perde").forEach(x => x.remove()); toast("Süre doldu. Deneme teslim ediliyor…", 4000); }
    const b = el.querySelector("#teslim"); if (b) { b.disabled = true; b.textContent = "Gönderiliyor…"; }
    teslimDenendi(oid, o.id); // ilk teslim denemesinin zamanı (cihaz saati)
    const cevaplar = Object.fromEntries(liste.map(s => [s.id, t.c[s.id] || null]));
    clearTimeout(taslakZaman); taslakZaman = null;
    // İnternet yoksa hiç denemeden sıraya al
    if (!navigator.onLine) return siraya_(cevaplar, oto);
    // Süreler teslimle birlikte gönderilir; hata ya da gecikme teslimi asla bekletmez/bozmaz
    const sureSozu = olcer.gonder();
    try {
      await ctx.api.odevTeslim(o.id, cevaplar);
      taslakSil(oid, o.id);
      clearInterval(zamanlayici);
      await Promise.race([Promise.all([sureSozu, olcer.durdur()]), bekle(2500)]).catch(() => {});
      toast(oto ? "Süre doldu; denemen teslim edildi." : bitis ? "Denemen teslim edildi." : "Ödevin teslim edildi.", 3500);
      filtre.yalnizYanlis = null;
      if (location.hash === adres("odev", { id: o.id })) odevlerimEkrani(el, { id: o.id }, ctx); else if (ctx.gecerli()) yonlen("odev", { id: o.id });
    } catch (e) {
      if (agHatasi(e)) return siraya_(cevaplar, oto);
      gonderiliyor = false;
      toast((oto ? "Süre doldu ama teslim edilemedi: " : "") + e.message, 5000);
      const b2 = el.querySelector("#teslim"); if (b2) { b2.disabled = false; b2.textContent = "Teslim et"; }
    }
  };
  // İnternet yok: cevaplar ve süreler telefonda sıraya girer, internet gelince kendiliğinden gider
  const siraya_ = async (cevaplar, oto) => {
    bitti = true; clearInterval(zamanlayici);
    await olcer.durdur().catch(() => {});
    await siraya(oid, o, cevaplar, sureOku(oid, o.id));
    toast(oto ? "Süre doldu. Denemen telefonda; internet gelince gönderilecek." : "Teslimin telefonda; internet gelince kendiliğinden gönderilecek.", 4500);
    if (!ctx.gecerli() || !el.isConnected) return;
    const sx = await siradaki(oid, o.id);
    if (sx && ctx.gecerli()) bekleyenCiz(el, ctx, o, sx, geri);
  };
  // Durum satırı: internet gidince / gelince
  const agDegisti = () => {
    if (!el.isConnected) { removeEventListener("online", agDegisti); removeEventListener("offline", agDegisti); return; }
    const d = el.querySelector("#cdDurum"); if (d) d.hidden = navigator.onLine;
  };
  addEventListener("online", agDegisti); addEventListener("offline", agDegisti);
  ciz();
  if (bitis) {
    const tik = () => {
      if (!ctx.gecerli() || !el.isConnected) { clearInterval(zamanlayici); return; }
      const k = bitis - Date.now(), s = el.querySelector("#sayac");
      if (s) { s.querySelector("b").textContent = sureYaz(k); s.classList.toggle("az", k <= 300000); }
      if (k <= 0) { clearInterval(zamanlayici); if (!bitti) { bitti = true; olcer.durdur(); teslim(true); } return; }
      if (k <= 300000 && !uyarildi) { uyarildi = true; toast(`Son ${Math.ceil(k / 60000)} dakika! İşaretlerini kontrol et.`, 4000); }
    };
    zamanlayici = setInterval(tik, 1000);
    tik();
  }
}

// ---------------- Sabah paragrafı: cevaplar 10:00'da açılır ----------------
// Kopya önlemi (hoca, 8 Aralık 2026): erken bitiren doğru cevapları sonrakilere söyleyemesin. Sunucu (0025)
// testin günü 10:00'dan önce teslim edenin satırına anahtarı yazmaz; yanlışlar deftere 10:00'da düşer.
const paragrafMi = o => !!(o.plan && o.plan.tur === "paragraf");
const CEVAP_SAATI = "10:00";
function cevapAcilisi(o) {
  const gun = o.baslangic || isoTarih(new Date(o.olusturma));
  return new Date(`${gun}T${CEVAP_SAATI}:00+03:00`);
}
function cevapBekleCiz(el, o, satir, geri) {
  const n = (satir.dogru || 0) + (satir.yanlis || 0) + (satir.bos || 0), a = cevapAcilisi(o);
  const ne = isoTarih(a) === bugun() ? `bugün saat ${CEVAP_SAATI}'da` : `${trTarih(isoTarih(a))} saat ${CEVAP_SAATI}'da`;
  el.innerHTML = `<div class="sayfa-baslik"><div class="row-gap">${geri}<h1>${esc(o.ad)}</h1></div></div>
    <section class="panel sonuc-ust"><span class="small muted">Teslim ettin${n ? ` · başarı %${Math.round((satir.dogru || 0) / n * 100)}` : ""}</span>
      ${dybHtml(satir.dogru, satir.yanlis, satir.bos, satir.dogru == null ? "–" : f2(odevNeti(satir)))}
      <p class="sonuc-defter">${simge("saat")}<span>Doğru cevaplar <b>${ne}</b> açılır; yanlış ve boşların o zaman deftere eklenir.</span></p></section>`;
}

// ---------------- Sonuç ----------------
async function sonucCiz(el, ctx, o, satir, liste, KZ, geri) {
  // Teslimde yanlış ve boşlar deftere kendiliğinden düşer; burada yalnız durumu gösteriyoruz
  const defter = await ctx.api.defter({ ogrenci_id: ctx.ben.id }).catch(() => []);
  if (!ctx.gecerli()) return;
  const defterde = new Set(defter.map(f => f.soru_id).filter(Boolean));
  const sonuc = s => { const d = satir.anahtar && satir.anahtar[s.id], v = satir.cevaplar[s.id]; return !d ? null : !v ? "b" : v === d ? "d" : "y"; };
  const yanlisVar = liste.some(s => ["y", "b"].includes(sonuc(s)));
  if (filtre.yalnizYanlis === null) filtre.yalnizYanlis = yanlisVar;
  const sureHtml = sureBolumu(ctx, o, satir, liste, sonuc);
  const bolumHtml = bolumTablosu(o, satir, liste, KZ, sureBirlestir(satir.sureler, sureOku(ctx.ben.id, o.id)));
  // Konu ve kazanım başarısı (karma testte hangi konu iyi, hangisi zayıf); iptal edilen ve anahtarı olmayan soru sayılmaz
  const iptal = new Set((o.plan && o.plan.iptal) || []);
  const konuTablo = konuBasariTablosu(konuBasari(liste.filter(s => !iptal.has(s.id) && sonuc(s)).map(s => { const r = sonuc(s); return { kazanim_id: s.kazanim_id, d: +(r === "d"), y: +(r === "y"), b: +(r === "b") }; }), KZ), { dersGoster: new Set(liste.map(s => s.ders)).size > 1 });
  const konuHtml = konuTablo ? `<div class="panel"><div class="bar"><h2>Konular ve kazanımlar</h2></div><p class="small muted">En zayıf konu en üstte. Yeşil %70 ve üstü, kırmızı %50'nin altı (en az 3 soru).</p>${konuTablo}</div>` : "";
  // Denemede üstte karne (12h-v82): net, ders ders, çalışılacak konular, PDF. Hazır olana kadar (ya da kurulamazsa) eski kutular durur.
  let karne = null;
  if (o.tur === "deneme") {
    const kap = document.createElement("div"); kap.className = "karne-kap";
    karneKoy(kap, ctx, "u:" + o.id, { soruSoru: false }).then(oldu => { if (oldu) { karne = kap; ciz(); } }).catch(e => console.warn(e));
  }
  const ciz = () => {
    const gos = liste.map((s, i) => ({ s, i, r: sonuc(s) })).filter(x => !filtre.yalnizYanlis || x.r === "y" || x.r === "b");
    const n = (satir.dogru || 0) + (satir.yanlis || 0) + (satir.bos || 0);
    const yb = liste.filter(s => ["y", "b"].includes(sonuc(s)));
    const eksik = yb.filter(s => !defterde.has(s.id)).length;
    // Ö3: önce D/Y/B ve net, altında "yanlışların deftere eklendi · Deftere git"
    const dd = yb.length - eksik;
    const defterSatiri = !yb.length ? `<p class="sonuc-defter iyi">${simge("tamam")}<span>Yanlışın ya da boşun yok. Tebrikler!</span></p>`
      : dd ? `<p class="sonuc-defter">${simge("defter")}<span>${dd === yb.length ? "Yanlış ve boşların" : `${dd} yanlış/boş sorun`} deftere eklendi · <a href="#/defter">Deftere git</a></span></p>`
      : `<p class="sonuc-defter">${simge("defter")}<span>Yanlış ve boşların henüz defterde değil; aşağıdan tek tek ekleyebilirsin.</span></p>`;
    let alt = "";
    if (o.tur === "deneme") {
      const A = odevAnalizi(defter, o, satir);
      if (A.liste.length) alt = `<div class="row-gap">${A.tamam ? `<a class="btn ghost sm" href="#/deneme?odev=${encodeURIComponent(o.id)}">Analizi gör</a>` : `<a class="btn sm" href="#/deneme?odev=${encodeURIComponent(o.id)}">Analiz et · ${analizDk(A.eksik)} dk</a>`}</div>`;
    } else if (yb.length) alt = `<p class="small muted">Önce kendin yeniden çöz, çözemezsen hocana sor.</p>`;
    el.innerHTML = `<div class="sayfa-baslik"><div class="row-gap">${geri}<h1>${esc(o.ad)}</h1></div></div>
      <section class="panel sonuc-ust"><span class="small muted">${teslimMetni(ctx, o, satir)}${o.tur !== "deneme" && n ? ` · başarı %${Math.round(satir.dogru / n * 100)}` : ""}</span>
        ${karne ? "" : dybHtml(satir.dogru, satir.yanlis, satir.bos, f2(odevNeti(satir)))}
        ${defterSatiri}${alt}</section>
      ${karne ? `<div id="karneYer"></div>${konuTablo ? `<details class="panel"><summary><h2>Bütün konular ve kazanımlar</h2></summary>${konuTablo}</details>` : ""}` : bolumHtml + konuHtml}
      ${sureHtml}
      <div class="panel"><div class="bar"><h2>Sorular</h2><div class="chips"><button class="chip" data-f="1" aria-pressed="${filtre.yalnizYanlis}">Yanlış ve boşlar</button><button class="chip" data-f="0" aria-pressed="${!filtre.yalnizYanlis}">Hepsi</button></div></div>
        ${gos.length ? `<div class="sqlist">${gos.map(({ s, i, r }) => {
          const [ra, rr] = SONUC_AD[r] || ["Sayılmadı", "n"], v = satir.cevaplar[s.id], d = satir.anahtar && satir.anahtar[s.id], k = KZ[s.kazanim_id];
          return `<div class="sq ${r === "d" ? "anladim" : r === "y" ? "cozemedim" : "yeniden"}">
            <div class="h"><b class="small">Soru ${i + 1}${s.konu ? " · " + esc(s.konu) : ""}</b><span class="row-gap"><span data-hatali-yer="${esc(s.id)}"></span>${pill(ra, rr)}</span></div>
            ${soruKirp(s, { alt: `Soru ${i + 1}` })}
            <div class="row-gap small"><span>Senin cevabın: <b>${v ? esc(v) : "boş"}</b></span><span>Doğru cevap: <b>${esc(d || "–")}</b></span>${k ? `<span class="pill n">${esc(kazanimAdi(k))}</span>` : ""}</div>
            <div class="bar">${s.video ? `<a class="small vlink" href="${esc(s.video)}" target="_blank" rel="noopener noreferrer">▶ Çözüm videosu</a>` : `<span></span>`}
              ${r === "y" || r === "b" ? (defterde.has(s.id) ? `<a class="btn ghost sm defterde" href="#/defter">Defterde ✓</a>` : `<button class="btn sm ghost" data-defter="${esc(s.id)}" title="Bu soru defterine düşmemiş">Deftere ekle</button>`) : ""}</div></div>`;
        }).join("")}</div>` : bos("Yanlışın ya da boşun yok. Tebrikler!")}
      </div>`;
    if (karne) el.querySelector("#karneYer").replaceWith(karne);
    soruBuyutBagla(el, liste);
    for (const x of gos) hataliKoy(el, ctx, x.s, o, `[data-hatali-yer="${CSS.escape(x.s.id)}"]`);
    el.querySelectorAll("[data-f]").forEach(b => b.onclick = () => { filtre.yalnizYanlis = b.dataset.f === "1"; ciz(); });
    el.querySelectorAll("[data-defter]").forEach(b => b.onclick = async () => {
      b.disabled = true;
      try { await ctx.api.odevDeftereEkle(o.id, b.dataset.defter); defterde.add(b.dataset.defter); toast("Soru defterine eklendi."); ciz(); }
      catch (e) { toast(e.message); b.disabled = false; }
    });
  };
  ciz();
}

// ---- Bölüm sonuçları ----
// plan.bolumler varsa onlar (soru_idler yoksa sırayla adet kadar); yoksa ders + kazanım sınıfına göre gruplar.
// liste (soru kayıtları) yoksa yalnız plan kullanılır. → [{ad, ids}]
function bolumAyir(o, liste, KZ = {}) {
  const tum = o.soru_idler || [];
  const pb = o.plan && Array.isArray(o.plan.bolumler) ? o.plan.bolumler : [];
  if (pb.length) {
    const var_ = new Set(tum), kullan = new Set();
    let i = 0;
    const r = pb.map((b, j) => {
      const adet = Math.max(0, Number(b.adet) || 0);
      const ids = (Array.isArray(b.soru_idler) && b.soru_idler.length ? b.soru_idler : tum.slice(i, i + adet)).filter(id => var_.has(id) && !kullan.has(id));
      i += adet || ids.length;
      ids.forEach(id => kullan.add(id));
      const ad = (b.test && b.ad && b.test !== b.ad ? `${b.test} · ${b.ad}` : b.ad) || [(b.dersler || []).map(dersAdi).join(" + "), b.sinif ? b.sinif + ". sınıf" : ""].filter(Boolean).join(" · ") || `Bölüm ${j + 1}`;
      return { ad, ids };
    });
    const kalan = tum.filter(id => !kullan.has(id));
    if (kalan.length) r.push({ ad: "Diğer", ids: kalan });
    return r.filter(b => b.ids.length);
  }
  if (!liste) return [];
  const g = new Map();
  for (const s of liste) {
    const k = KZ[s.kazanim_id], sin = k && k.sinif;
    const key = (s.ders || "") + "|" + (sin || s.sinav || "");
    if (!g.has(key)) g.set(key, { ad: dersAdi(s.ders) + (sin ? ` · ${sin}. sınıf` : s.sinav ? " · " + s.sinav : ""), ids: [] });
    g.get(key).ids.push(s.id);
  }
  return g.size > 1 ? [...g.values()] : [];
}
const f2 = x => (Math.round(x * 100) / 100).toLocaleString("tr-TR", { maximumFractionDigits: 2 });
function bolumSay(b, satir, sureler = {}) {
  const r = { ad: b.ad, d: 0, y: 0, b: 0, sn: 0, n: b.ids.length };
  const a = satir.anahtar || {}, c = satir.cevaplar || {};
  for (const id of b.ids) {
    r.sn += sureler[id] || 0;
    if (!a[id]) continue; else if (!c[id]) r.b++; else if (c[id] === a[id]) r.d++; else r.y++;
  }
  r.net = r.d - r.y / 4;
  return r;
}
// Liste satırı için kısa özet: "TYT Matematik 15,5 · Fizik 6,25"
function bolumOzeti(o, satir) {
  if (!satir.anahtar) return "";
  const l = bolumAyir(o, null).map(b => bolumSay(b, satir));
  return l.length > 1 ? l.map(r => `${esc(r.ad)} <b>${f2(r.net)}</b>`).join(" · ") : "";
}
function bolumTablosu(o, satir, liste, KZ, sureler) {
  const l = bolumAyir(o, liste, KZ).map(b => bolumSay(b, satir, sureler));
  if (l.length < 2) return "";
  const sureVar = l.some(r => r.sn > 0);
  const t = l.reduce((a, r) => ({ d: a.d + r.d, y: a.y + r.y, b: a.b + r.b, sn: a.sn + r.sn }), { d: 0, y: 0, b: 0, sn: 0 });
  return `<div class="panel odev-bolum"><div class="bar"><h2>Bölümler</h2></div>
    <div class="scroll"><table><thead><tr><th>Bölüm</th><th class="num">Doğru</th><th class="num">Yanlış</th><th class="num">Boş</th><th class="num">Net</th>${sureVar ? `<th class="num">Süre</th>` : ""}</tr></thead><tbody>
    ${l.map(r => `<tr><td>${esc(r.ad)} <span class="muted small">${r.n}</span></td><td class="num">${r.d}</td><td class="num">${r.y}</td><td class="num">${r.b}</td><td class="num"><b>${f2(r.net)}</b></td>${sureVar ? `<td class="num">${r.sn ? sureMetni(r.sn) : "–"}</td>` : ""}</tr>`).join("")}
    <tr class="toplam"><td><b>Toplam</b></td><td class="num">${t.d}</td><td class="num">${t.y}</td><td class="num">${t.b}</td><td class="num"><b>${f2(t.d - t.y / 4)}</b></td>${sureVar ? `<td class="num">${sureMetni(t.sn)}</td>` : ""}</tr></tbody></table></div></div>`;
}

// Teslimden sonra: süre özeti (toplam, ortalama, en uzun 3 soru, ÖSYM temposu)
function sureBolumu(ctx, o, satir, liste, sonuc) {
  const oid = ctx.ben.id, yerel = sureOku(oid, o.id);
  const sureler = sureBirlestir(satir.sureler, yerel);
  // Telefonda kalan ama sunucuya ulaşmamış süre varsa sessizce yeniden dene
  const eksik = Object.keys(yerel).some(k => (yerel[k] || 0) > ((satir.sureler || {})[k] || 0));
  if (Object.keys(yerel).length) {
    if (!eksik) sureSilYerel(oid, o.id);
    else if (ctx.ben.rol === "ogrenci") Promise.resolve().then(() => ctx.api.odevSureKaydet(o.id, sureler)).then(() => sureSilYerel(oid, o.id)).catch(() => {});
  }
  const toplam = liste.reduce((t, s) => t + (sureler[s.id] || 0), 0);
  if (!toplam) return "";
  const n = liste.length, ort = toplam / n / 60;
  const tyt = liste.filter(s => String(s.sinav || "TYT").toUpperCase() !== "AYT").length;
  const ref = liste.reduce((t, s) => t + (String(s.sinav || "TYT").toUpperCase() === "AYT" ? OSYM_TEMPO.AYT : OSYM_TEMPO.TYT), 0) / n;
  const refAd = tyt === n ? "TYT (165 dk / 120 soru)" : tyt === 0 ? "AYT (180 dk / 160 soru)" : "TYT ve AYT karışık";
  const oran = ort / ref;
  const tempo = oran <= 1 ? ["ÖSYM temposundasın. Böyle devam!", "g"]
    : oran <= 1.25 ? ["Tempoya yakınsın; biraz hızlanman yeter.", "m"]
    : ["Tempo yavaş. Takıldığın soruyu işaretleyip geç, sona bırak.", "b"];
  const enUzun = liste.map((s, i) => ({ s, i, sn: sureler[s.id] || 0, r: sonuc(s) })).filter(x => x.sn > 0).sort((a, b) => b.sn - a.sn).slice(0, 3);
  return `<div class="panel odev-sure"><div class="bar"><h2>Süren</h2><span class="small muted">Sayfa açıkken geçen süre</span></div>
    <div class="tiles">${kutucuk("Toplam", sureMetni(toplam), "", "flat")}${kutucuk("Soru başına", dk2(ort) + " dk", "ortalama", "flat")}</div>
    <div class="callout small odev-tempo ${tempo[1]}"><span>ÖSYM temposu, ${refAd}: ≈ <b>${dk2(ref)} dk/soru</b>, senin ortalaman <b>${dk2(ort)} dk/soru</b>. ${tempo[0]}</span></div>
    ${enUzun.length ? `<b class="small">En uzun süren sorular</b><div class="odev-yavas">${enUzun.map(x => { const [ra, rr] = SONUC_AD[x.r] || ["Sayılmadı", "n"];
      return `<div class="bar"><span class="small">Soru ${x.i + 1}${x.s.konu ? ` <span class="muted">· ${esc(x.s.konu)}</span>` : ""}</span><span class="row-gap"><b class="small">${sureMetni(x.sn)}</b>${pill(ra, rr)}</span></div>`; }).join("")}</div>` : ""}
  </div>`;
}

// ---------------- Teslim telefonda bekliyor ----------------
function bekleyenCiz(el, ctx, o, sx, geri) {
  const oid = ctx.ben.id, c = sx.cevaplar || {}, n = (o.soru_idler || []).length, isaretli = Object.values(c).filter(Boolean).length;
  const saat = d => new Date(d).toLocaleString("tr-TR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
  el.innerHTML = `<div class="sayfa-baslik"><div class="row-gap">${geri}<h1>${esc(o.ad)}</h1></div></div>
    <div class="panel">
      ${sx.red
        ? `<div class="cevrimdisi-durum">Teslimin gönderilemedi: ${esc(sx.red)}</div>
           <p class="small">Cevapların bu telefonda duruyor. Hocana söyle; ödevi yeniden açarsa “Yeniden gönder”e bas.</p>
           <div class="row-gap"><button class="btn" id="yenidenGonder">Yeniden gönder</button></div>`
        : `<div class="cevrimdisi-durum" role="status">${esc(DURUM_METNI)}</div>
           <p class="small">Teslim ettin: <b>${saat(sx.ilk)}</b> · ${isaretli}/${n} soru işaretli. Kapatabilirsin; internet gelince gönderilir, doğru cevaplar o zaman açılır.</p>
           <div class="row-gap"><button class="btn ghost" id="yenidenGonder">Şimdi dene</button></div>`}
    </div>`;
  el.querySelector("#yenidenGonder").onclick = async e => {
    const b = e.target; b.disabled = true; b.textContent = "Gönderiliyor…";
    if (sx.red) { await siraya(oid, o, sx.cevaplar, sx.sureler); }
    const r = await siraGonder(ctx.api, oid).catch(() => []);
    if (!ctx.gecerli()) return;
    const bu = r.find(x => x.odev_id === o.id);
    if (bu && bu.durum === "gitti") return; // olay dinleyicisi sayfayı yeniden çizer
    if (!navigator.onLine || !bu || bu.durum === "bekliyor") toast("Hâlâ internet yok. Cevapların telefonda duruyor.", 3500);
    const yeni = await siradaki(oid, o.id);
    if (yeni && ctx.gecerli()) bekleyenCiz(el, ctx, o, yeni, geri); else if (ctx.gecerli()) yenile();
  };
}

// Sonuç ekranındaki teslim satırı. Sunucu teslimi kendi saatiyle yazar; internetsiz teslim edildiyse
// öğrencinin gerçek teslim anı (telefon saati) de gösterilir.
function teslimMetni(ctx, o, satir) {
  const ilk = ilkTeslim(ctx.ben.id, o.id);
  const fark = ilk && satir.teslim ? Date.parse(satir.teslim) - Date.parse(ilk) : 0;
  if (!(fark > 2 * 60000)) return `Teslim: ${trTarih(satir.teslim)}`;
  const saat = d => new Date(d).toLocaleString("tr-TR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
  return `Teslim ettin: ${saat(ilk)} · internet gelince gönderildi: ${saat(satir.teslim)}`;
}

// Hocanın kendi kitapçığıyla açtığı kâğıt denemelerden cevabı henüz girilmemiş açık olanların sayısı (12. sınıf girmez)
async function kagitBekleyen(api, ogrenci_id) {
  const [denemeler, cevaplar] = await Promise.all([api.denemeler(), api.cevaplar({ ogrenci_id })]);
  const girdi = new Set(cevaplar.map(c => c.deneme_id));
  return denemeler.filter(d => d.durum === "acik" && !girdi.has(d.id)).length;
}
