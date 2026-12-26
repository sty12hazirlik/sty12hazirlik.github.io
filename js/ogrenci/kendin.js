// Çalış (menüde; adresi #/kendin): öğrenci hocanın ödevi dışında kendine test açar. Ders → konu → zorluk → soru sayısı → (süre) → Başla.
// Dört görünüm, adresle açılır ki telefonun geri tuşu çalışsın: açılış (ders kutuları ve başarısı, deneme, defter, ödevler; 12h-v78), ?ders=<ders> (konu seç; zorluk/sayı/süre hazır gelir), ?mod=deneme (hazır denemeler),
// ?mod=ayar (denemeyi kendin ayarla). ?kaz=<kazanım> dersini açar, konuyu seçili getirir; ?konu=<ders|konu> konunun hepsini.
// Test lib/testOlustur.js ile seçilir. Daha önce verilmiş/defterdeki, kaldırılmış ve hocanın yayınlanmamış
// ödev/denemelerindeki sorular sunucudan "alınamaz" listesiyle gelir (api.serbestYasak; sunucu açarken yeniden süzer).
// Test bir ödev satırıdır (plan.tur = "serbest"); çözme ekranı, süre, internetsiz çözüm, hatalı soru düğmesi,
// teslimde deftere düşme, rutin/Çalışmam sayımı ve kazanım analizi Ödevler'deki gibi işler.
import { simge } from "../core/simge.js";
import { agHatasi } from "../lib/cevrimdisi.js";
import { esc, dersAdi, trTarih, bugun } from "../core/util.js";
import { toast, bos, pill, onayla } from "../core/ui.js";
import { yonlen, adres } from "../core/router.js";
import { kazanimBasarisi, ESIK } from "../core/net.js";
import { testOlustur, havuzGetir, SABLONLAR, OTO_SIRA, dersDagilimi, kalipDersDegis } from "../lib/testOlustur.js";
import { paragrafKazanimi, PARAGRAF_AD } from "../lib/paragraf.js";
import { tytAgirlik, paragrafKonusu, ORANLI_DERS, tytteCikan } from "../lib/tytOran.js";
import { denemeVerisi, kazanimSozlugu, kazanimAdi, sayac } from "./ortak.js";
import { eskiProgram } from "../core/hedef.js";

// 12. sınıf (eski programla YKS 2027): bağlam temelli (Maarif tipi) sorular ve okul kazanımları gelmez;
// ÖSYM çıkmış soruları da gelmez, onlar "Çıkmış sınavlar"da tam deneme olarak çözülür.
const eskiUygun = s => !s.baglam && s.kaynak !== "osym-cikmis";

import { serbestMi } from "../lib/serbest.js";
export { serbestMi };
const ZORLUK = [["karisik", "Karışık"], ["kolay", "Kolay"], ["orta", "Orta"], ["zor", "Zor"]];
const ADET = [10, 20, 30];
const SURE = [[0, "Süresiz"], [15, "15 dk"], [30, "30 dk"], [45, "45 dk"]];
// Seçimler sayfa açık kaldıkça hatırlanır
const S = { ders: null, kaz: new Set(), zorluk: "karisik", adet: 20, sure: 0 };
// Deneme: kendin dersleri ve soru sayısını seçersin; her dersin sayısı ve konuları kendiliğinden (hocanın otomatik denemesi gibi)
const AYAR = { sablon: "", dersler: [], toplam: 40, elle: null, kapsam: "islenen", sure: null };
const EN_COK = 160;

// Dersler arasında gezerken veri yeniden indirilmez; açılış her zaman yenisini alır, test başlayınca/silinince boşalır
let onbellek = null;
async function veriAl(ctx, taze) {
  const { api, ben } = ctx;
  if (!taze && onbellek && onbellek.id === ben.id && Date.now() - onbellek.t < 120000) return onbellek.v;
  const [KZ, dv, gecmis, plan, defter, odevler, odevSatir] = await Promise.all([kazanimSozlugu(api), denemeVerisi(api, ben.id).catch(() => null), api.serbestCalismalar({ ogrenci_id: ben.id }).catch(() => []), api.konuPlan().catch(() => []),
    api.defter({ ogrenci_id: ben.id }).catch(() => []), api.odevler().catch(() => []), api.odevOgrencileri({ ogrenci_id: ben.id }).catch(() => [])]);
  // Dersler: öğrencinin alanına göre (Sayısal: edebiyat/tarih/coğrafya AYT'si yok; EA: fen AYT'si yok); kazanımı olanlar
  const kazL = Object.values(KZ), eski = eskiProgram(ben);
  const alanUygun = k => (!eski || k.sinav !== "OKUL") && (!k.alan || k.alan === "ortak" || !ben.alan || String(k.alan).split(/[,\s]+/).includes(ben.alan));
  const dersler = [...new Set(kazL.filter(alanUygun).map(k => k.ders))].filter(Boolean).sort((a, b) => (DERS_SIRA[a] || 99) - (DERS_SIRA[b] || 99));
  const km = dv ? kazanimBasarisi(dv.denemeler, dv.cevaplar.filter(c => c.onayli), dv.ek) : {};
  // Yol haritası: bu aya kadar işlenen konular (ders|sınıf|konu)
  const ay = bugun().slice(0, 7) + "-01";
  const islenen = new Set(plan.filter(p => p.ay && p.ay <= ay).map(p => `${p.ders}|${Number(p.sinif)}|${p.konu}`));
  const c = sayac(defter), sm = new Map(odevSatir.map(s => [s.odev_id, s])), bg = bugun();
  const acikOdev = odevler.filter(x => sm.has(x.id) && !sm.get(x.id).teslim && x.durum === "acik" && !(x.baslangic && x.baslangic > bg) && !serbestMi(x)).length;
  const v = { KZ, kazL, dersler, km, gecmis, alanUygun, islenen, defterBekleyen: c.yeniden + c.cozemedim, acikOdev };
  onbellek = { id: ben.id, t: Date.now(), v };
  return v;
}
const DERS_SIRA = { tr: 1, mat: 2, geo: 3, fiz: 4, kim: 5, bio: 6, edb: 7, tar: 8, cog: 9, fel: 10, din: 11 };
const olculdu = r => r && r.soru >= ESIK.enAzSoru;
const yuzde = r => "%" + Math.round(r.oran * 100);

export async function kendinEkrani(el, params, ctx) {
  const altSayfa = !!(params.ders || params.kaz || params.konu || params.mod === "deneme" || params.mod === "ayar");
  let v = null;
  try { if (navigator.onLine) v = await veriAl(ctx, !altSayfa); }
  catch (e) { if (!agHatasi(e)) throw e; }
  if (!v) {
    if (ctx.gecerli()) el.innerHTML = `${baslik("Çalış")}<div class="panel"><p>İnternet yok. Test hazırlamak için internet gerekir; daha önce açtığın ödevleri çözebilirsin.</p><a class="btn" href="${adres("odev")}">Ödevlerime git</a></div>`;
    return;
  }
  if (!ctx.gecerli()) return;
  // Durumum'daki net listesi soru sayısını da söyler (?adet=)
  const adet = ADET.includes(Number(params.adet)) ? Number(params.adet) : 0;
  if (adet) S.adet = adet;
  const kz = params.kaz && v.KZ[params.kaz];
  if (kz && v.dersler.includes(kz.ders)) { S.ders = kz.ders; S.kaz = new Set([kz.id]); return dersCiz(el, ctx, v); }
  if (params.konu) {
    const l = v.kazL.filter(k => `${k.ders}|${k.konu}` === params.konu && v.dersler.includes(k.ders) && v.alanUygun(k)), tyt = l.filter(k => k.sinav !== "AYT");
    // Net listesinden gelince konunun yalnız TYT'de çıkan ve sınıfına kadar olan kazanımları seçilir
    if (adet) {
      const c = tyt.filter(k => tytteCikan(k.id) && (!k.sinif || Number(k.sinif) <= Number(ctx.ben.sinif || 12)));
      if (c.length) { S.ders = c[0].ders; S.kaz = new Set(c.map(k => k.id)); return dersCiz(el, ctx, v); }
    }
    if (l.length) { S.ders = l[0].ders; S.kaz = new Set((tyt.length ? tyt : l).map(k => k.id)); return dersCiz(el, ctx, v); }
  }
  if (params.ders && v.dersler.includes(params.ders)) {
    if (S.ders !== params.ders) { S.ders = params.ders; S.kaz.clear(); }
    return dersCiz(el, ctx, v);
  }
  if (params.mod === "deneme") return denemeCiz(el, ctx, v);
  if (params.mod === "ayar") return ayarCiz(el, ctx, v);
  girisCiz(el, ctx, v);
}

const baslik = (ad, geri, geriAd) => `<div class="sayfa-baslik"><div class="row-gap">${geri ? `<a class="btn ghost sm" href="${esc(geri)}">‹ ${esc(geriAd)}</a>` : ""}<h1>${esc(ad)}</h1></div></div>`;
const chip = (ad, deger, secili, veri) => `<button type="button" class="chip" data-${veri}="${esc(deger)}" aria-pressed="${secili}">${esc(ad)}</button>`;

// ---------- Açılış ----------
// Ders kutuları: başarı, öğrencinin bütün sonuçlarından. Fen ve Sosyal tek kutu; dokununca dersleri açılır.
const KUTULAR = [["Türkçe", ["tr"]], ["Paragraf", "tr|Paragraf"], ["Matematik", ["mat"]], ["Geometri", ["geo"]], ["Fen", ["fiz", "kim", "bio"]], ["Edebiyat", ["edb"]], ["Sosyal", ["tar", "cog", "fel", "din"]]];
function girisCiz(el, ctx, v) {
  const { km, dersler, gecmis } = v;
  const basari = f => { let s = 0, d = 0; for (const k of v.kazL) if (km[k.id] && f(k)) { s += km[k.id].soru; d += km[k.id].dogru; } return s >= 5 ? d / s : null; };
  const cubuk = o => o == null ? `<span class="small muted">henüz ölçülmedi</span>` : `<span class="small muted">başarın %${Math.round(o * 100)}</span><span class="ders-cubuk" aria-hidden="true"><i class="${o < ESIK.zayif ? "zayif" : ""}" style="width:${Math.round(o * 100)}%"></i></span>`;
  const kutu = ([ad, ds]) => {
    if (typeof ds === "string") return v.kazL.some(k => paragrafKonusu(k)) && dersler.includes("tr") ? `<a class="panel ders-kart" href="${adres("kendin", { konu: ds })}"><b>${ad}</b>${cubuk(basari(paragrafKonusu))}</a>` : "";
    const l = ds.filter(d => dersler.includes(d)); if (!l.length) return "";
    const o = basari(k => l.includes(k.ders) && !(ad === "Türkçe" && paragrafKonusu(k)));
    return l.length === 1 ? `<a class="panel ders-kart" href="${adres("kendin", { ders: l[0] })}"><b>${esc(ds.length === 1 ? ad : dersAdi(l[0]))}</b>${cubuk(o)}</a>`
      : `<button type="button" class="panel ders-kart" data-grup="${ad}" aria-expanded="false"><b>${ad} <span class="muted" aria-hidden="true">▾</span></b>${cubuk(o)}</button>
        <div class="ders-alt" data-alt="${ad}" hidden>${l.map(d => `<a class="chip" href="${adres("kendin", { ders: d })}">${esc(dersAdi(d))}</a>`).join("")}</div>`;
  };
  const acik = gecmis.filter(x => !x.teslim), biten = gecmis.filter(x => x.teslim).slice(0, 5), eski = eskiProgram(ctx.ben);
  const git = (yol, ad, sag) => `<a class="liste-git" href="${adres(yol)}"><span>${esc(ad)}</span><span class="small muted">${esc(sag)}</span><span class="muted" aria-hidden="true">›</span></a>`;
  const yarim = x => `<div class="yarim-test"><span class="t"><b>${esc(x.ad.replace(/^Kendin çalış · /, ""))}</b><span class="small muted">${x.soru} soru · ${esc(trTarih(x.tarih))}</span></span>
      <button type="button" class="btn ghost sm" data-sil="${esc(x.odev_id)}" aria-label="Sil: ${esc(x.ad)}">Sil</button><a class="btn sm" href="${adres("odev", { id: x.odev_id })}">Devam et</a></div>`;
  el.innerHTML = `<div class="sayfa-baslik calis-bas"><h1>Ne çalışmak istersin?</h1><p class="small muted">Derse dokun, konu seç, başla.</p></div>
    <div class="ders-kartlar">${KUTULAR.map(kutu).join("")}</div>
    <a class="lacivert calis-kart" href="${adres("kendin", { mod: "deneme" })}"><b>Deneme çöz</b><span>Tam TYT, yarım TYT, tek ders</span></a>
    <a class="panel calis-kart" href="${adres("defter")}"><b>Yanlış sorularım</b><span class="small muted">${v.defterBekleyen ? `${v.defterBekleyen} soru seni bekliyor` : "Bekleyen soru yok"}</span></a>
    ${acik.length ? `<div class="panel"><h2>Yarım kalan testin</h2>${yarim(acik[0])}
      ${acik.length > 1 ? `<details class="daha-ac"><summary>${acik.length - 1} test daha</summary>${acik.slice(1).map(yarim).join("")}</details>` : ""}</div>` : ""}
    <div class="panel git-liste">
      ${eski ? git("cikmis", "Çıkmış sınavlar", "ÖSYM TYT ve AYT") + git("hazir", "Hazır denemeler", "yayınevlerinden") : ""}
      ${git("odev", eski ? "Testlerim" : "Ödevlerim", eski ? "" : v.acikOdev ? `${v.acikOdev} açık` : "açık ödev yok")}
      ${git("ekle", "Soru ekle", "fotoğraf çek")}
      ${git("calisma", "Kitaptan çözdüklerim", "yaz")}
      ${git("kitapcik", "Kitapçık", "yanlışlarını yazdır")}</div>
    ${biten.length ? `<details class="daha-ac"><summary>Son çözdüklerin</summary><div class="panel"><div class="tasks">${biten.map(x => `<a class="task" href="${adres("odev", { id: x.odev_id })}"><div class="t"><b>${esc(x.ad)}</b>
      <span class="small muted">${esc(trTarih(x.teslim))} · ${x.soru} soru</span><span class="small">${pill(`${x.dogru || 0} doğru · ${x.yanlis || 0} yanlış · ${x.bos || 0} boş`, (x.yanlis || 0) + (x.bos || 0) ? "a" : "g")}</span></div><span class="muted" aria-hidden="true">›</span></a>`).join("")}</div></div></details>` : ""}
    <p class="small muted">Çözdüğün soru tekrar gelmez, yanlışların deftere düşer.${eski ? " Yeni model ve ÖSYM soruları konu testlerinde yok; ÖSYM'yi Çıkmış sınavlar'da çöz." : ""}</p>`;
  el.querySelectorAll("[data-grup]").forEach(b => b.onclick = () => {
    const a = el.querySelector(`[data-alt="${b.dataset.grup}"]`); a.hidden = !a.hidden; b.setAttribute("aria-expanded", String(!a.hidden));
  });
  el.querySelectorAll("[data-sil]").forEach(b => b.onclick = async () => {
    if (!await onayla("Bu test silinsin mi? İşaretlerin de silinir.", "Evet, sil", "Vazgeç")) return;
    try { await ctx.api.serbestTestSil(b.dataset.sil); onbellek = null; v.gecmis = v.gecmis.filter(x => x.odev_id !== b.dataset.sil); toast("Test silindi."); girisCiz(el, ctx, v); }
    catch (e) { toast(e.message); }
  });
}

// ---------- Bir dersin konuları ----------
function dersCiz(el, ctx, v) {
  const { KZ, km } = v;
  const dersKaz = v.kazL.filter(k => k.ders === S.ders && v.alanUygun(k)).sort((a, b) => (a.sinav === "AYT") - (b.sinav === "AYT") || (a.sinif || 0) - (b.sinif || 0) || (a.sira || 0) - (b.sira || 0));
  for (const id of [...S.kaz]) if (!KZ[id] || KZ[id].ders !== S.ders) S.kaz.delete(id);
  const cozulen = dersKaz.filter(k => olculdu(km[k.id])).sort((a, b) => km[a.id].oran - km[b.id].oran);
  const grupAd = k => k.sinav === "AYT" ? "AYT" : k.sinif ? `${k.sinif}. sınıf` : (k.sinav || "Konular");
  const gruplar = [];
  for (const k of dersKaz) if (!cozulen.includes(k)) { const g = grupAd(k); let x = gruplar.find(y => y.ad === g); if (!x) gruplar.push(x = { ad: g, l: [] }); x.l.push(k); }
  const satir = k => { const r = km[k.id]; return `<button type="button" class="konu-sec" data-kaz="${esc(k.id)}" aria-pressed="${S.kaz.has(k.id)}"><span class="kutucuk" aria-hidden="true"></span><span>${esc(kazanimAdi(k))}</span>
    <span class="small ${olculdu(r) ? (r.oran >= ESIK.iyi ? "up" : r.oran < ESIK.zayif ? "down" : "") : "muted"}">${olculdu(r) ? yuzde(r) : ""}</span></button>`; };
  const ILK = 6, secili = l => l.some(k => S.kaz.has(k.id));
  // Hiç çözülmemişse öğrencinin kendi sınıfının (yoksa ilk) grubu açık gelir
  const acikGrup = cozulen.length ? null : (gruplar.find(g => g.ad === `${ctx.ben.sinif}. sınıf`) || gruplar[0] || {}).ad;
  el.innerHTML = `${baslik(dersAdi(S.ders), adres("kendin"), "Çalış")}
    ${!dersKaz.length ? bos("Bu derste konu yok.") : `<p class="small muted">Bir ya da birkaç konu seç.</p>`}
    ${cozulen.length ? `<div class="panel"><div class="bar"><h2>Çözdüğün konular</h2><span class="small muted">zayıf olan üstte</span></div><div>${cozulen.slice(0, ILK).map(satir).join("")}</div>
      ${cozulen.length > ILK ? `<details class="daha-ac"${secili(cozulen.slice(ILK)) ? " open" : ""}><summary>${cozulen.length - ILK} konu daha</summary>${cozulen.slice(ILK).map(satir).join("")}</details>` : ""}</div>` : ""}
    ${gruplar.length ? `<div class="panel">${cozulen.length ? "<h2>Öteki konular</h2>" : ""}${gruplar.map(g => `<details class="daha-ac"${g.ad === acikGrup || secili(g.l) ? " open" : ""}><summary>${esc(g.ad)} · ${g.l.length} konu</summary>${g.l.map(satir).join("")}</details>`).join("")}</div>` : ""}
    <section class="lacivert test-cubuk" id="testCubuk" aria-live="polite"></section>`;
  const cubuk = el.querySelector("#testCubuk");
  const cubukCiz = ayarAcik => {
    cubuk.hidden = !S.kaz.size;
    const zor = ZORLUK.find(z => z[0] === S.zorluk)[1];
    const ad = S.kaz.size === 1 ? kazanimAdi(KZ[[...S.kaz][0]]) : `${S.kaz.size} konu`;
    cubuk.innerHTML = `<div class="lac-ust"><b>${esc(ad)}</b><button type="button" class="lac-dugme" id="ayarAc" aria-expanded="${!!ayarAcik}">${ayarAcik ? "Kapat" : "Değiştir"}</button></div>
      <span>${S.adet} soru · ${esc(zor.toLocaleLowerCase("tr"))} · ${S.sure ? S.sure + " dk" : "süresiz"}</span>
      ${ayarAcik ? `<div class="chips" role="group" aria-label="Soru sayısı">${ADET.map(n => chip(n + " soru", n, S.adet === n, "adet")).join("")}</div>
      <div class="chips" role="group" aria-label="Zorluk">${ZORLUK.map(([k, a]) => chip(a, k, S.zorluk === k, "zor")).join("")}</div>
      <div class="chips" role="group" aria-label="Süre">${SURE.map(([n, a]) => chip(a, n, S.sure === n, "sure")).join("")}</div>` : ""}
      <button type="button" class="btn sicak" id="basla">Başla</button>`;
    cubuk.querySelector("#ayarAc").onclick = () => cubukCiz(!ayarAcik);
    cubuk.querySelectorAll("[data-adet]").forEach(b => b.onclick = () => { S.adet = +b.dataset.adet; cubukCiz(true); });
    cubuk.querySelectorAll("[data-zor]").forEach(b => b.onclick = () => { S.zorluk = b.dataset.zor; cubukCiz(true); });
    cubuk.querySelectorAll("[data-sure]").forEach(b => b.onclick = () => { S.sure = +b.dataset.sure; cubukCiz(true); });
    cubuk.querySelector("#basla").onclick = e => basla(e.currentTarget, ctx, { zorluk: S.zorluk, adet: S.adet, sure: S.sure, kazanimlar: [...S.kaz].map(id => KZ[id]).filter(Boolean) });
  };
  el.querySelectorAll("[data-kaz]").forEach(b => b.onclick = () => {
    const id = b.dataset.kaz; if (S.kaz.has(id)) S.kaz.delete(id); else S.kaz.add(id);
    b.setAttribute("aria-pressed", S.kaz.has(id)); cubukCiz(false);
  });
  cubukCiz(false);
}

// Aynı anda tek hazırlık; düğmenin yazısı "Hazırlanıyor…" olur, bitince geri gelir
let hazirlaniyor = false;
function mesgul(b) {
  const h = b.innerHTML; hazirlaniyor = true; b.disabled = true; b.textContent = "Hazırlanıyor…";
  return () => { hazirlaniyor = false; b.disabled = false; b.innerHTML = h; };
}

async function basla(b, ctx, { kazanimlar, zorluk, adet, sure }) {
  const { api } = ctx;
  if (hazirlaniyor || !kazanimlar.length) return;
  if (!navigator.onLine) { toast("Test hazırlamak için internet gerekir. Hazırlanan testi sonra internetsiz çözebilirsin.", 4500); return; }
  const birak = mesgul(b);
  try {
    const havuz = (await havuzGetir(api, kazanimlar)).filter(s => !eskiProgram(ctx.ben) || eskiUygun(s));
    const yasak = new Set(havuz.length ? await api.serbestYasak(havuz.map(s => s.id)) : []);
    const t = await testOlustur(api, { kazanimlar, zorluk, adet, haric: yasak, havuz });
    if (!t.sorular.length) { toast("Bu konuda sana uygun yeni soru kalmadı. Başka konu seç.", 4500); return; }
    const paragraf = kazanimlar.some(paragrafKazanimi), ders = kazanimlar[0].ders;
    const konu = kazanimlar.length === 1 ? kazanimAdi(kazanimlar[0]) : `${kazanimlar.length} konu`;
    const ad = `Kendin çalış · ${paragraf ? PARAGRAF_AD : dersAdi(ders)} · ${konu}`;
    const id = await api.serbestTestBaslat({ ad, soru_idler: t.sorular.map(s => s.id), sure_dk: sure || null,
      plan: { ders, kazanimlar: kazanimlar.map(k => k.id), zorluk } });
    onbellek = null;
    if (t.eksik > 0) toast(`${t.sorular.length} yeni soru bulundu; test ${t.sorular.length} soruluk.`, 4000);
    if (ctx.gecerli()) yonlen("odev", { id: typeof id === "object" && id ? id.id || id : id });
  } catch (e) { toast(e.message || "Test hazırlanamadı.", 4500); }
  finally { birak(); }
}

// ---------- Hazır denemeler ----------
const yuvarla5 = n => Math.round(n / 5) * 5;
function denemeCiz(el, ctx, v) {
  const hazir = [];
  for (const k of kaliplar(ctx.ben)) {
    const s = SABLONLAR[k], top = Object.values(s.d).reduce((a, b) => a + b, 0), dersler = Object.keys(s.d).filter(d => v.dersler.includes(d));
    const D = { sablon: k, dersler, elle: null, kapsam: "islenen", zorluk: "karisik" };
    if (k === "tyt") hazir.push({ ad: "Tam TYT", D: { ...D, toplam: top, sure: s.sure } }, { ad: "Yarım TYT", D: { ...D, toplam: top / 2, sure: yuvarla5(s.sure / 2) } });
    else hazir.push({ ad: s.ad, D: { ...D, toplam: top, sure: s.sure } });
  }
  const tek = d => ({ ad: dersAdi(d) + " denemesi", D: { sablon: "", dersler: [d], toplam: 40, elle: null, kapsam: "islenen", zorluk: "karisik", sure: 60 } });
  el.innerHTML = `${baslik("Deneme çöz", adres("kendin"), "Çalış")}
    <p class="small muted">Paragraf ve işlediğin konulardan hazırlanır. Başlayınca süre işler.</p>
    <div class="kutu-dort">${hazir.map((h, i) => `<button type="button" class="panel kutu-git" data-hazir="${i}"><b>${esc(h.ad)}</b><span class="small muted">${h.D.toplam} soru · ${h.D.sure} dk</span></button>`).join("")}</div>
    <div class="panel"><div class="bar"><h2>Tek ders</h2><span class="small muted">40 soru · 60 dk</span></div><div class="chips">${v.dersler.map(d => `<button type="button" class="chip" data-tek="${esc(d)}">${esc(dersAdi(d))}</button>`).join("")}</div></div>
    <a class="panel satir-git" href="${adres("kendin", { mod: "ayar" })}"><b>Kendin ayarla</b><span class="small muted">Ders, sayı, zorluk, süre</span></a>`;
  const ac = async (b, h) => {
    if (hazirlaniyor || !await onayla(`${h.ad} hazırlansın mı? ${h.D.toplam} soru, ${h.D.sure} dakika.`, "Başla", "Vazgeç")) return;
    denemeBaslat(b, ctx, v, h.D);
  };
  el.querySelectorAll("[data-hazir]").forEach(b => b.onclick = () => ac(b, hazir[+b.dataset.hazir]));
  el.querySelectorAll("[data-tek]").forEach(b => b.onclick = () => ac(b, tek(b.dataset.tek)));
}

function ayarCiz(el, ctx, v) {
  // İlk açılışta hazır TYT taslağı; dersler çıkarılıp eklenir
  if (!AYAR.acildi && !AYAR.sablon && !AYAR.dersler.length) Object.assign(AYAR, { sablon: "tyt", dersler: Object.keys(SABLONLAR.tyt.d).filter(x => v.dersler.includes(x)), toplam: 120 });
  AYAR.acildi = true;
  el.innerHTML = baslik("Denemeni ayarla", adres("kendin", { mod: "deneme" }), "Deneme çöz") + denemePaneli(ctx, v);
  denemeOlaylari(el, ctx, v, () => ayarCiz(el, ctx, v));
}

// ---------- Deneme oluştur ----------
// Öğrencinin kalıpları: TYT ve kendi alanının AYT'si (alan yoksa ikisi de)
const kaliplar = ben => ["tyt", ...(ben.alan === "SAY" ? ["ayt-say"] : ben.alan === "EA" ? ["ayt-ea"] : ["ayt-say", "ayt-ea"])];
const dnDagilim = (v, DN = AYAR) => {
  const ds = OTO_SIRA.filter(d => DN.dersler.includes(d) && v.dersler.includes(d));
  if (DN.elle) return Object.fromEntries(ds.map(d => [d, Math.max(0, Number(DN.elle[d]) || 0)]));
  return dersDagilimi(ds, DN.toplam, DN.sablon);
};
const kalipSinavi = DN => !DN.sablon ? null : DN.sablon === "tyt" ? "TYT" : "AYT";
// ÖSYM konu oranı: TYT'de Türkçe, Matematik, Geometri; Türkçe her denemede (tek ders ve serbest dahil)
const oranli = (DN, d) => d === "tr" || (DN.sablon === "tyt" && ORANLI_DERS.includes(d));
// Bir dersin konuları: işlenenler (yoksa bütün konular) ya da bütün konular; kendi sınıfına kadar
function dnKonular(ctx, v, d, DN = AYAR) {
  const sinif = Number(ctx.ben.sinif) || 12;
  let l = v.kazL.filter(k => k.ders === d && v.alanUygun(k) && (!k.sinif || Number(k.sinif) <= sinif));
  // Hazır TYT/AYT: yalnız o sınavın konuları (dersin o sınavda konusu yoksa hepsi)
  const sv = kalipSinavi(DN), sinavda = k => Array.isArray(k.yks) && k.yks.length ? k.yks.includes(sv) : k.sinav === sv;
  if (sv && l.some(sinavda)) l = l.filter(sinavda);
  const islendi = k => v.islenen.has(`${k.ders}|${Number(k.sinif)}|${k.konu}`);
  // Paragraf hep girer; başka işlenen konu yoksa bütün konular (yoksa deneme yalnız paragraf olurdu)
  const isl = l.some(k => islendi(k) && !paragrafKonusu(k)) ? l.filter(k => islendi(k) || paragrafKonusu(k)) : [];
  const islenenYok = DN.kapsam === "islenen" && !isl.length && l.length > 0;
  return { l: DN.kapsam === "islenen" && isl.length ? isl : l, islenenYok };
}
// Önerilen süre: kalıpta soru başına kalıbın süresi; serbestte soru başına 1,5 dk (5'e yuvarlı)
const onerilenSure = (top, DN = AYAR) => {
  const s = SABLONLAR[DN.sablon], n = Object.values(s ? s.d : {}).reduce((a, b) => a + b, 0);
  const dk = s && n ? s.sure * top / n : top * 1.5;
  return Math.max(10, Math.min(300, Math.round(dk / 5) * 5));
};

function denemePaneli(ctx, v) {
  const chip = (ad, deger, secili, veri) => `<button type="button" class="chip" data-${veri}="${esc(deger)}" aria-pressed="${secili}">${esc(ad)}</button>`;
  const dg = dnDagilim(v), ds = Object.keys(dg), top = Object.values(dg).reduce((a, b) => a + b, 0);
  const oner = onerilenSure(top || AYAR.toplam), sure = AYAR.sure == null ? oner : AYAR.sure;
  return `<div class="panel kendin">
    <p class="small muted">Dersleri ve soru sayısını seç; her dersten kaç soru geleceği ve konular kendiliğinden ayarlanır.</p>
    <h3>1. Kalıp</h3>
    <div class="chips" role="group" aria-label="Kalıp">${[...kaliplar(ctx.ben).map(k => [k, SABLONLAR[k].ad]), ["", "Serbest"]].map(([k, a]) => chip(a, k, AYAR.sablon === k, "kalip")).join("")}</div>
    <h3>2. Dersler</h3>
    <div class="chips" role="group" aria-label="Dersler">${v.dersler.map(d => chip(dersAdi(d), d, AYAR.dersler.includes(d), "dders")).join("")}</div>
    <h3>3. Soru sayısı <span class="small muted">en çok ${EN_COK}</span></h3>
    <div class="row-gap"><div class="chips" role="group" aria-label="Toplam soru">${[20, 40, 80, 120].map(n => chip(String(n), n, !AYAR.elle && AYAR.toplam === n, "dtop")).join("")}</div>
      <input type="number" id="dTop" class="tp-adet" min="1" max="${EN_COK}" inputmode="numeric" value="${top || AYAR.toplam}" aria-label="Toplam soru"></div>
    ${ds.length ? `<div class="tasks">${ds.map(d => { const k = dnKonular(ctx, v, d); return `<div class="task"><div class="t"><b>${esc(dersAdi(d))}</b><span class="small muted">${k.islenenYok ? "işlenen konu yok, bütün konulardan" : AYAR.kapsam === "islenen" ? (d === "tr" ? "paragraf ve işlenen konulardan" : "işlenen konulardan") : "bütün konulardan"}</span></div>
      <input type="number" class="tp-adet" min="0" max="80" inputmode="numeric" data-dsay="${d}" value="${dg[d]}" aria-label="${esc(dersAdi(d))} soru sayısı"></div>`; }).join("")}</div>
      <p class="small muted">Sayıları istersen değiştir.</p>` : `<p class="small muted">Ders seç.</p>`}
    <h3>4. Konular</h3>
    <div class="chips" role="group" aria-label="Konular">${[["islenen", "İşlenen konulardan"], ["tum", "Bütün konulardan"]].map(([k, a]) => chip(a, k, AYAR.kapsam === k, "kapsam")).join("")}</div>
    <h3>5. Zorluk</h3>
    <div class="chips" role="group" aria-label="Zorluk">${ZORLUK.map(([k, a]) => chip(a, k, S.zorluk === k, "zor")).join("")}</div>
    <h3>6. Süre</h3>
    <div class="row-gap"><div class="chips" role="group" aria-label="Süre">${chip("Süresiz", 0, sure === 0, "dsure")}${chip(`${oner} dk (önerilen)`, oner, sure === oner && AYAR.sure == null, "dsure")}</div>
      <input type="number" id="dSure" class="tp-adet" min="0" max="300" step="5" inputmode="numeric" value="${sure}" aria-label="Süre (dakika)"></div>
    <div class="bar ust-12"><span class="small muted">${top ? `${top} soru · ${ds.length} ders${sure ? " · " + sure + " dk" : ""}` : "Önce ders seç"}</span>
      <button class="btn" id="dBasla" ${top ? "" : "disabled"}>Denemeyi başlat</button></div>
  </div>`;
}

function denemeOlaylari(el, ctx, v, yeniden) {
  const q = s => el.querySelectorAll(s);
  q("[data-kalip]").forEach(b => b.onclick = () => {
    AYAR.sablon = b.dataset.kalip; AYAR.elle = null; AYAR.sure = null;
    const s = SABLONLAR[AYAR.sablon];
    if (s) { AYAR.dersler = Object.keys(s.d).filter(d => v.dersler.includes(d)); AYAR.toplam = Object.values(s.d).reduce((a, x) => a + x, 0); }
    yeniden();
  });
  q("[data-dders]").forEach(b => b.onclick = () => {
    const d = b.dataset.dders;
    if (SABLONLAR[AYAR.sablon]) { const y = kalipDersDegis(AYAR, [d], !AYAR.dersler.includes(d)); Object.assign(AYAR, { dersler: y.dersler, elle: y.elle, toplam: Math.max(1, y.toplam), sure: null }); yeniden(); return; }
    AYAR.dersler = AYAR.dersler.includes(d) ? AYAR.dersler.filter(x => x !== d) : [...AYAR.dersler, d]; AYAR.elle = null; yeniden();
  });
  q("[data-dtop]").forEach(b => b.onclick = () => { AYAR.toplam = +b.dataset.dtop; AYAR.elle = null; yeniden(); });
  const tp = el.querySelector("#dTop"); if (tp) tp.onchange = () => { AYAR.toplam = Math.max(1, Math.min(EN_COK, parseInt(tp.value, 10) || 40)); AYAR.elle = null; yeniden(); };
  q("[data-dsay]").forEach(i => i.onchange = () => {
    const dg = dnDagilim(v); dg[i.dataset.dsay] = Math.max(0, Math.min(80, parseInt(i.value, 10) || 0));
    const top = Object.values(dg).reduce((a, x) => a + x, 0);
    if (top > EN_COK) { toast(`Bir denemede en çok ${EN_COK} soru olur.`); yeniden(); return; }
    AYAR.elle = dg; AYAR.toplam = Math.max(1, top); yeniden();
  });
  q("[data-kapsam]").forEach(b => b.onclick = () => { AYAR.kapsam = b.dataset.kapsam; yeniden(); });
  q("[data-zor]").forEach(b => b.onclick = () => { S.zorluk = b.dataset.zor; yeniden(); });
  q("[data-dsure]").forEach(b => b.onclick = () => { AYAR.sure = +b.dataset.dsure === 0 ? 0 : null; yeniden(); });
  const su = el.querySelector("#dSure"); if (su) su.onchange = () => { AYAR.sure = Math.max(0, Math.min(300, parseInt(su.value, 10) || 0)); yeniden(); };
  const bt = el.querySelector("#dBasla"); if (bt) bt.onclick = () => denemeBaslat(bt, ctx, v, { ...AYAR, zorluk: S.zorluk });
}

// DN: hazır deneme ya da AYAR'daki seçimler
async function denemeBaslat(b, ctx, v, DN) {
  const { api } = ctx;
  if (hazirlaniyor) return;
  if (!navigator.onLine) { toast("Deneme hazırlamak için internet gerekir. Hazırlanan denemeyi sonra internetsiz çözebilirsin.", 4500); return; }
  const dg = dnDagilim(v, DN), ds = OTO_SIRA.filter(d => dg[d] > 0);
  const top = ds.reduce((a, d) => a + dg[d], 0);
  if (!top) { toast("Ders ve soru sayısı seç."); return; }
  if (top > EN_COK) { toast(`Bir denemede en çok ${EN_COK} soru olur.`); return; }
  const birak = mesgul(b);
  try {
    const eski = eskiProgram(ctx.ben), secilen = [], bolumler = [], eksik = [];
    await havuzGetir(api, ds.flatMap(d => dnKonular(ctx, v, d, DN).l)); // bütün dersler aynı anda iner; aşağıda önbellekten
    for (const d of ds) {
      const kazanimlar = dnKonular(ctx, v, d, DN).l;
      if (!kazanimlar.length) { eksik.push(`${dersAdi(d)} 0/${dg[d]}`); continue; }
      const havuz = (await havuzGetir(api, kazanimlar)).filter(s => (!eski || eskiUygun(s)) && !(DN.sablon === "tyt" && s.sinav === "AYT"));
      const yasak = new Set(havuz.length ? await api.serbestYasak(havuz.map(s => s.id)) : []);
      for (const s of secilen) yasak.add(s.id);
      const t = await testOlustur(api, { kazanimlar, zorluk: DN.zorluk, adet: dg[d], haric: yasak, havuz, agirlik: oranli(DN, d) ? tytAgirlik(kazanimlar) : null });
      if (t.sorular.length) { secilen.push(...t.sorular); bolumler.push({ ad: dersAdi(d), soru_idler: t.sorular.map(s => s.id), adet: t.sorular.length }); }
      if (t.sorular.length < dg[d]) eksik.push(`${dersAdi(d)} ${t.sorular.length}/${dg[d]}`);
    }
    if (!secilen.length) { toast("Bu derslerde sana uygun yeni soru kalmadı. Başka ders seç.", 4500); return; }
    // Banka yetmediyse süre de soru sayısı oranında kısalır
    const sure = DN.sure == null ? onerilenSure(secilen.length, DN) : secilen.length < top ? Math.max(DN.sure && 5, yuvarla5(DN.sure * secilen.length / top)) : DN.sure;
    const kalip = SABLONLAR[DN.sablon];
    const ad = `Kendi denemem · ${kalip ? kalip.ad : ds.map(d => dersAdi(d)).join(" + ").slice(0, 60)} · ${trTarih(bugun())}`;
    const id = await api.serbestTestBaslat({ ad, soru_idler: secilen.map(s => s.id), sure_dk: sure || null,
      plan: { deneme: true, oto: { sablon: DN.sablon || null, kapsam: DN.kapsam }, dersler: ds, zorluk: DN.zorluk, ...(bolumler.length > 1 ? { bolumler } : {}) } });
    onbellek = null;
    if (eksik.length) toast(`Bankada yetmeyen dersler: ${eksik.join(", ")}. Deneme ${secilen.length} soruluk.`, 5000);
    if (ctx.gecerli()) yonlen("odev", { id: typeof id === "object" && id ? id.id || id : id });
  } catch (e) { toast(e.message || "Deneme hazırlanamadı.", 4500); }
  finally { birak(); }
}
