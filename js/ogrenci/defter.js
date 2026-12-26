// Soru defterim: durum / ders / kaynak süzgeçleri, soru kartları, neden çipleri, durum düğmeleri.
// Açılış (12h-v75): lacivert "Bugün tekrar" kutusu, ders ders çözülecekler, hocaya sorulanlar; dokununca liste açılır
// (#/defter?durum=…&ders=…). Tekrar günde en çok 10 soru (ortak.js bugunTekrar).
// Akış: yeniden → çözemedim → soruldu → anladım → (3, 10, 30 gün sonra tekrar) → kalıcı (geri dönüş serbest).
import { simge, simgeYazi } from "../core/simge.js";
import { esc, dersAdi, DURUMLAR, NEDENLER, trTarih } from "../core/util.js";
import { TEKRAR_GUN } from "../core/net.js";
import { toast, onayla, bos } from "../core/ui.js";
import { kazanimSozlugu, kazanimAdi, sayac, tekrarGunu, tekrarHazir, tekrarAdimi, tekrarDogru, tekrarYanlis, durumAlanlari, bugunTekrar } from "./ortak.js";
import { soruKirp, soruBuyutBagla } from "../lib/soruGorsel.js";

const GRUP = {
  tekrar: x => tekrarHazir(x),
  bekleyen: x => ["yeniden", "cozemedim"].includes(x.durum), soruldu: x => x.durum === "soruldu",
  anladim: x => x.durum === "anladim", kalici: x => x.durum === "kalici", hepsi: () => true,
};
const GRUP_AD = { tekrar: "Bugün tekrar", bekleyen: "Çözülecek", soruldu: "Hocaya sordum", anladim: "Anladım ✓", kalici: "Kalıcı ✓✓", hepsi: "Hepsi" };
const AKSIYON = {
  yeniden: [["anladim", "Şimdi çözdüm ✓", "good"], ["cozemedim", "Çözemedim", "ghost"]],
  cozemedim: [["soruldu", "Öğretmene sordum", ""], ["yeniden", "Bir daha deneyeceğim", "ghost"]],
  soruldu: [["anladim", "Anladım ✓", "good"], ["cozemedim", "Hâlâ anlamadım", "ghost"]],
  anladim: [["yeniden", "Yine zorlanıyorum", "ghost"]], // tekrar günü gelince "Doğru çözdüm / Yine yapamadım"
  kalici: [["anladim", "Geri al", "ghost"]],
};
const f = { durum: "bekleyen", ders: "", kaynak: "", adet: 10 };
let fazlaTekrar = false; // bugünkü 10 bitince "devam et" denirse bekleyenlerin hepsi
const cevapAcik = new Set();

export async function defterEkrani(el, params, ctx) {
  const { api, ben } = ctx;
  if (params.durum === "acik") params.durum = "bekleyen"; // eski adres
  const listede = !!(params.durum && GRUP[params.durum]);
  if (listede) Object.assign(f, { durum: params.durum, ders: params.ders || "", kaynak: "", adet: 10 });
  const [liste, KZ, denemeler, cevaplar, odevler, odevSatir] = await Promise.all([
    api.defter({ ogrenci_id: ben.id }), kazanimSozlugu(api), api.denemeler(), api.cevaplar({ ogrenci_id: ben.id }),
    api.odevler().catch(() => []), api.odevOgrencileri({ ogrenci_id: ben.id }).catch(() => []),
  ]);
  // Ödevden eklenen sorular: görsel soru bankasından (soru_id) kırpılır
  const soruIdler = [...new Set(liste.map(x => x.soru_id).filter(Boolean))];
  const SM = soruIdler.length ? Object.fromEntries((await api.sorular({ idler: soruIdler }).catch(() => [])).map(s => [s.id, s])) : {};
  if (!ctx.gecerli()) return;
  if (!listede) return girisCiz(el, liste);
  const dm = Object.fromEntries(denemeler.map(d => [d.id, d]));
  const cm = Object.fromEntries(cevaplar.map(c => [c.deneme_id, c.cevaplar || {}]));
  // Ödev sorusu hangi ödevden (en son teslim edilen) ve senin cevabın
  const osm = Object.fromEntries(odevSatir.filter(s => s.teslim).map(s => [s.odev_id, s]));
  const OM = {};
  for (const o of [...odevler].filter(o => osm[o.id]).sort((a, b) => osm[a.id].teslim < osm[b.id].teslim ? -1 : 1))
    for (const id of o.soru_idler || []) OM[id] = { odev: o, cevap: (osm[o.id].cevaplar || {})[id] || null };
  const v = { liste, KZ, dm, cm, SM, OM };

  el.innerHTML = `<div class="sayfa-baslik"><div class="row-gap"><a class="btn ghost sm" href="#/defter">‹ Defter</a><h1 id="listeAd"></h1></div></div>
  <div class="panel">
    <div class="filters">
      <div class="chips" role="group" aria-label="Durum">${Object.keys(GRUP).map(k => `<button class="chip" data-fd="${k}" aria-pressed="${f.durum === k}">${GRUP_AD[k]} <span class="sy" data-sy="${k}"></span></button>`).join("")}</div>
      <select id="fders" aria-label="Ders"></select>
      <select id="fkay" aria-label="Kaynak">${[["", "Bütün kaynaklar"], ["deneme", "Deneme yanlışları"], ["odev", "Ödev yanlışları"], ["foto", "Fotoğrafla eklediklerim"]].map(([k, a]) => `<option value="${k}" ${f.kaynak === k ? "selected" : ""}>${a}</option>`).join("")}</select>
    </div>
    <div id="liste" class="sqlist"></div>
  </div>`;

  el.querySelectorAll("[data-fd]").forEach(b => b.onclick = () => { f.durum = b.dataset.fd; f.adet = 10; el.querySelectorAll("[data-fd]").forEach(x => x.setAttribute("aria-pressed", String(x === b))); listeCiz(el, ctx, v); });
  el.querySelector("#fders").onchange = e => { f.ders = e.target.value; f.adet = 10; listeCiz(el, ctx, v); };
  el.querySelector("#fkay").onchange = e => { f.kaynak = e.target.value; f.adet = 10; listeCiz(el, ctx, v); };
  listeCiz(el, ctx, v);
}

// Defterin açılışı: bugünkü tekrar, ders ders çözülecekler, hocaya sorulanlar, öğrenilenler
function girisCiz(el, liste) {
  fazlaTekrar = false;
  const c = sayac(liste), T = bugunTekrar(liste);
  const git = (durum, ders) => "#/defter?" + new URLSearchParams({ durum, ...(ders ? { ders } : {}) });
  const bek = liste.filter(GRUP.bekleyen), ders = {};
  for (const x of bek) ders[x.ders || ""] = (ders[x.ders || ""] || 0) + 1;
  const satir = (href, ad, n) => `<a class="liste-git" href="${esc(href)}"><b>${esc(ad)}</b><span class="muted">${n} soru</span><span aria-hidden="true">›</span></a>`;
  const ust = T.liste.length ? `<section class="lacivert tekrar-kutu"><span>Bugün tekrar zamanı gelen</span><b class="buyuk">${T.liste.length} soru</b><a class="btn sicak" href="${git("tekrar")}">Tekrar et</a></section>`
    : T.biten ? `<section class="lacivert tekrar-kutu"><b class="buyuk">Bugünkü tekrarın tamam</b><span>${T.biten} soruyu tekrar ettin.</span></section>` : "";
  el.innerHTML = `<div class="sayfa-baslik"><h1>Soru defterim</h1></div>${ust}
    ${!liste.length ? `<div class="panel">${bos('Soru defterin boş. Yanlışların buraya kendiliğinden düşer; kitaptaki soruyu "Soru ekle" ile ekle.')}</div>` : `<div class="panel"><div class="bar"><h2>Çözülecekler</h2><span class="small muted">${bek.length} soru</span></div>
      ${bek.length ? `<div class="git-liste">${Object.entries(ders).sort((a, b) => b[1] - a[1]).map(([d, n]) => satir(git("bekleyen", d), d ? dersAdi(d) : "Diğer", n)).join("")}</div>` : `<p class="muted">Çözülecek soru kalmadı.</p>`}</div>
    <div class="panel"><div class="git-liste">${satir(git("soruldu"), "Hocaya sorduklarım", c.soruldu)}${satir(git("anladim"), "Anladıklarım", c.anladim)}${satir(git("kalici"), "Kalıcı öğrendiklerim", c.kalici)}</div></div>`}
    <a class="panel satir-git" href="#/ekle"><span class="row-gap">${simge("kamera")}<b>Soru ekle</b></span><span class="small muted">Fotoğraf çek</span></a>
    <p class="small muted">"Anladım" dediğin soru 3, 10 ve 30 gün sonra tekrar gelir; üçünde de doğru çözersen kalıcı olur.</p>`;
}

function listeCiz(el, ctx, v) {
  const { liste, KZ } = v;
  const T = bugunTekrar(liste), bugunku = new Set(T.liste.map(x => x.id)), sinirli = f.durum === "tekrar" && !fazlaTekrar;
  el.querySelector("#listeAd").textContent = GRUP_AD[f.durum] + (f.ders ? " · " + dersAdi(f.ders) : "");
  const dersler = [...new Set(liste.map(x => x.ders).filter(Boolean))];
  if (f.ders && !dersler.includes(f.ders)) f.ders = "";
  el.querySelector("#fders").innerHTML = `<option value="">Bütün dersler</option>` + dersler.map(d => `<option value="${esc(d)}" ${f.ders === d ? "selected" : ""}>${esc(dersAdi(d))}</option>`).join("");
  const suz = x => (!f.ders || x.ders === f.ders) && (!f.kaynak || x.kaynak === f.kaynak);
  for (const k in GRUP) { const s = el.querySelector(`[data-sy="${k}"]`); if (s) s.textContent = "(" + liste.filter(x => GRUP[k](x) && suz(x)).length + ")"; }
  const l = liste.filter(x => GRUP[f.durum](x) && suz(x) && (!sinirli || bugunku.has(x.id)))
    .sort(f.durum === "tekrar" || f.durum === "anladim" ? (a, b) => (tekrarGunu(a) || "").localeCompare(tekrarGunu(b) || "") || (a.no || 0) - (b.no || 0)
      : (a, b) => (a.olusturma < b.olusturma ? 1 : a.olusturma > b.olusturma ? -1 : 0) || (a.no || 0) - (b.no || 0));
  const gos = l.slice(0, f.adet);
  const kap = el.querySelector("#liste");
  kap.innerHTML = gos.length ? gos.map(x => kartHtml(x, v)).join("")
    + (l.length > gos.length ? `<div class="bar"><span class="small muted">${l.length} sorudan ${gos.length} tanesi gösteriliyor.</span><button class="btn ghost sm" id="dahaFazla">10 tane daha göster</button></div>` : "")
    : sinirli && T.biten && T.hepsi.length ? `<div class="empty"><b>Bugünkü tekrarın bitti.</b><span>Kalan ${T.hepsi.length} soru sonraki günlerde gelecek.</span><button type="button" class="btn ghost sm" id="fazlaTekrar">Devam etmek istiyorum</button></div>`
    : bos(f.durum === "tekrar" && liste.length ? "Bugün tekrar zamanı gelen soru yok. Anladıkların 3, 10 ve 30 gün sonra burada çıkar." : liste.length ? "Bu süzgeçte soru yok." : "Soru defterin boş. Yanlışların buraya kendiliğinden düşer; kitaptaki soruyu \"Soru ekle\" ile ekle.");
  const ft = kap.querySelector("#fazlaTekrar"); if (ft) ft.onclick = () => { fazlaTekrar = true; listeCiz(el, ctx, v); };
  const df = kap.querySelector("#dahaFazla"); if (df) df.onclick = () => { f.adet += 10; listeCiz(el, ctx, v); };
  soruBuyutBagla(kap, v.SM);
  // Görseller (geçici, imzalı adresler) sonradan yüklenir
  kap.querySelectorAll("[data-yol]").forEach(async g => {
    try { const u = await ctx.api.gorselUrl(g.dataset.yol); if (u) g.outerHTML = `<img src="${esc(u)}" alt="${esc(g.dataset.alt)}" loading="lazy">`; else g.textContent = "Görsel bulunamadı."; }
    catch { g.textContent = "Görsel yüklenemedi."; }
  });
  const bul = id => liste.find(x => x.id === id);
  const guncelle = async (x, alanlar, mesaj) => {
    try { Object.assign(x, await ctx.api.defterGuncelle(x.id, alanlar)); if (mesaj) toast(mesaj); listeCiz(el, ctx, v); }
    catch (e) { toast(e.message); }
  };
  kap.querySelectorAll("[data-git]").forEach(b => b.onclick = () => {
    const x = bul(b.dataset.id), to = b.dataset.git;
    guncelle(x, durumAlanlari(x, to), to === "anladim" ? `Harika! ${TEKRAR_GUN[1]} gün sonra tekrar soracağım.` : `"${DURUMLAR[to].ad}" olarak işaretlendi.`);
  });
  kap.querySelectorAll("[data-tkr]").forEach(b => b.onclick = () => {
    const x = bul(b.dataset.id);
    if (b.dataset.tkr === "dogru") {
      const a = tekrarDogru(x);
      guncelle(x, a, a.durum === "kalici" ? "Üç tekrarda da çözdün: kalıcı öğrenildi ✓✓" : `Süper! Sıradaki tekrar ${trTarih(a.tekrar_tarih)}.`);
    } else guncelle(x, tekrarYanlis(), "Sorun değil, \"Yeniden çöz\"e geri koydum. Bir daha bak, sonra öğretmene sor.");
  });
  kap.querySelectorAll("[data-ned]").forEach(b => b.onclick = () => { const x = bul(b.dataset.id); guncelle(x, { neden: x.neden === b.dataset.ned ? null : b.dataset.ned }); });
  kap.querySelectorAll("[data-cvp]").forEach(b => b.onclick = () => { const id = b.dataset.cvp; if (cevapAcik.has(id)) cevapAcik.delete(id); else cevapAcik.add(id); const x = bul(id); b.setAttribute("aria-pressed", String(cevapAcik.has(id))); b.textContent = cevapAcik.has(id) ? "Doğru cevap: " + x.dogru : "Cevabı göster"; });
  kap.querySelectorAll("[data-sil]").forEach(b => b.onclick = async () => {
    if (!await onayla("Bu soru defterinden silinsin mi? Geri alınamaz.", "Sil")) return;
    try { await ctx.api.defterSil(b.dataset.sil); v.liste.splice(v.liste.findIndex(x => x.id === b.dataset.sil), 1); toast("Soru silindi."); listeCiz(el, ctx, v); } catch (e) { toast(e.message); }
  });
}

function baslik(x, dm, SM = {}, OM = {}) {
  if (x.kaynak === "foto") return "Fotoğraf · " + (x.not || "kaynak yazılmadı");
  if (x.kaynak === "odev") {
    const s = SM[x.soru_id], om = OM[x.soru_id], o = om && om.odev;
    const ad = o ? o.ad + " · soru " + ((o.soru_idler || []).indexOf(x.soru_id) + 1) : "Ödev sorusu";
    return ad + (s && s.konu ? " · " + s.konu : "") + (s && s.yil ? " · " + s.yil : "");
  }
  const d = dm[x.deneme_id];
  return (d ? d.ad : "Deneme") + " · soru " + x.no;
}

function kartHtml(x, { KZ, dm, cm, SM, OM = {} }) {
  const D = DURUMLAR[x.durum] || { ad: x.durum, renk: "n" }, k = KZ[x.kazanim_id], b = baslik(x, dm, SM, OM), soru = x.soru_id ? SM[x.soru_id] : null;
  const hazir = tekrarHazir(x);
  const verdigi = x.kaynak === "deneme" && cm[x.deneme_id] ? cm[x.deneme_id][String(x.no)] : x.kaynak === "odev" && OM[x.soru_id] ? OM[x.soru_id].cevap : undefined;
  return `<div class="sq ${esc(x.durum)}">
    <div class="h"><b class="small">${esc(b)}</b><span class="pill ${D.renk}">${esc(D.ad)}</span></div>
    ${soru ? soruKirp(soru, { alt: b }) : x.gorsel_yol ? `<div class="gorsel-yer" data-yol="${esc(x.gorsel_yol)}" data-alt="${esc(b)} soru görseli">Görsel yükleniyor…</div>` : `<div class="empty small">Görsel yok.${x.no ? ` Kâğıt kitapçıkta soru ${x.no}.` : ""}</div>`}
    <div class="row-gap small"><span class="pill n">${esc(dersAdi(x.ders))}</span><span class="pill n">${esc(kazanimAdi(k))}</span>
      ${verdigi !== undefined ? `<span class="muted">Senin cevabın: <b>${verdigi ? esc(verdigi) : "boş"}</b></span>` : ""}
      ${soru && soru.video ? `<a class="vlink" href="${esc(soru.video)}" target="_blank" rel="noopener noreferrer">▶ Çözüm videosu</a>` : ""}
      ${x.dogru ? `<button class="chip" data-cvp="${esc(x.id)}" aria-pressed="${cevapAcik.has(x.id)}">${cevapAcik.has(x.id) ? "Doğru cevap: " + esc(x.dogru) : "Cevabı göster"}</button>` : ""}</div>
    ${x.durum !== "kalici" ? `<div class="chips" role="group" aria-label="Yanlış nedeni"><span class="small muted">Neden?</span>${Object.entries(NEDENLER).map(([n, ad]) => `<button class="chip" data-id="${esc(x.id)}" data-ned="${n}" aria-pressed="${x.neden === n}">${esc(ad)}</button>`).join("")}</div>` : ""}
    ${hazir ? `<p class="small tekrar-not">${simgeYazi("tekrar")}Tekrar ${tekrarAdimi(x)}/3 · Cevaba bakmadan yeniden çöz.</p>` : ""}
    <div class="bar"><div class="row-gap">${hazir
      ? `<button class="btn sm good" data-id="${esc(x.id)}" data-tkr="dogru">Doğru çözdüm ✓</button><button class="btn sm ghost" data-id="${esc(x.id)}" data-tkr="yanlis">Yine yapamadım</button>`
      : (AKSIYON[x.durum] || []).map(([to, ad, cl]) => `<button class="btn sm ${cl}" data-id="${esc(x.id)}" data-git="${to}">${ad}</button>`).join("")}</div>
      <span class="small muted">${x.soruldu_tarih && x.durum === "soruldu" ? "Soruldu: " + trTarih(x.soruldu_tarih) : x.durum === "anladim" && !hazir ? `Tekrar ${tekrarAdimi(x)}/3: ${trTarih(tekrarGunu(x))}` : x.anladim_tarih && x.durum === "anladim" ? "Anladım: " + trTarih(x.anladim_tarih) : trTarih(x.olusturma)}${x.kaynak === "foto" ? ` · <button class="linkbtn" data-sil="${esc(x.id)}">Sil</button>` : ""}</span></div>
  </div>`;
}
