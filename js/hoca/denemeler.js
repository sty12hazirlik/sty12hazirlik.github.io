// Denemeler: liste, "Deneme yükle" sihirbazı ve "Optik oku" (kamera / elle giriş).
import { simgeYazi } from "../core/simge.js";
import { esc, f1, bugun, gunEkle, haftaBasi, trTarih, dersAdi, sirala, SIKLAR, DERSLER, DENEME_TURLERI, YONTEMLER } from "../core/util.js";
import { denemeSonucu } from "../core/net.js";
import { toast, pencere, onayla, bos, pill, yukleniyor, $, $$ } from "../core/ui.js";
import { yonlen, adres } from "../core/router.js";
import { dosyaYukle, tara, kirpmaAraci } from "../lib/tarama.js";
import { pdfYap, indir } from "../lib/kitapcik.js";
import { hocaOdevleri } from "../lib/serbest.js";
import { basariKoy, karneleriAc } from "./basari.js";
import { tamOkunmadi, eksikOkumaHtml, eksikOkumaBagla, satiraGit, sinifOdeviAlir, turAdi, secenekler, sayfaBaslik, ogrenciSecenekleri, DIS_TURLER, disTurAdi, disBloklar, disSeri, disYuzdelik, yuzdelikMetni, binlik, siraOku, netOku } from "./ortak.js";

const DURUM = { taslak: ["Taslak", "n"], acik: ["Açık", "g"], kapali: ["Kapalı", "a"] };

// Optik modülü başka oturumda yazılıyor; yoksa elle girişe düşülür.
let omrSoz = null;
export function omrYukle() {
  if (!omrSoz) omrSoz = import("../lib/omr.js").catch(e => { console.warn("Optik modülü yok:", e.message); omrSoz = null; return null; });
  return omrSoz;
}
// Optik form kodu: deneme 16 bit, öğrenci 8 bit (id'den kararlı özet)
export const ozet = (s, bit) => { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) % (2 ** bit); };
export const formKodu = (d, o) => ({ deneme: ozet(d.id, 16), ogrenci: o ? ozet(o.id, 8) : 0 });

// Üstteki iki sekme: sınıfın denemeleri (uygulama, kâğıt, KTS tek listede) / öğrencilerin girdiği yayın denemeleri.
// Ödevler ve konu analizi kendi sekmelerinde (Sonuçlar → Ödevler, Konular); yeni deneme "Ödev ya da deneme ver"den.
const denemeSekmeleri = aktif => `<div class="chips" role="tablist">
  <a class="chip" role="tab" href="${adres("denemeler")}" aria-pressed="${aktif === "okul"}">Sınıf denemeleri</a>
  <a class="chip" role="tab" href="${adres("denemeler", { sekme: "yayin" })}" aria-pressed="${aktif === "yayin"}">Yayın denemeleri</a></div>`;

// ======================= Liste =======================
export async function denemelerEkrani(el, params, ctx) {
  if (params.sekme === "yayin") return yayinSekmesi(el, params, ctx);
  const { api } = ctx;
  const [denemeler, cevaplar, ogr, defter, odevler, odevSatir] = await Promise.all([api.denemeler(), api.cevaplar({}), api.kullanicilar({ rol: "ogrenci" }), api.defter({ kaynak: "deneme" }).catch(() => []),
    api.odevler().then(hocaOdevleri).catch(() => []), api.odevOgrencileri({}).catch(() => [])]);
  if (!ctx.gecerli()) return;
  // Uygulamada açılan denemeler (odev.tur "deneme"): öğrenci telefondan çözer ya da kâğıttaki şıklarını işaretler
  const uyg = sirala(odevler.filter(o => o.tur === "deneme"), o => o.baslangic || String(o.olusturma || "").slice(0, 10), true);
  const uygSatir = o => {
    const l = odevSatir.filter(s => s.odev_id === o.id), t = l.filter(s => s.teslim);
    const ort = t.length ? t.reduce((a, s) => a + (s.dogru || 0) - (s.yanlis || 0) / 4, 0) / t.length : null;
    const [da, dr] = DURUM[o.durum] || [o.durum, "n"];
    const etiket = o.plan && o.plan.tur === "kts" ? "Haftalık KTS · optik ya da telefon" : o.plan && o.plan.kagit ? "Kâğıt deneme, şıklar telefonda" : `Süreli · ${Number(o.sure_dk) || 40} dk`;
    return `<div class="task karneli"><a class="odev-satir" href="${adres("odev-detay", { id: o.id })}"><div class="t"><b>${esc(o.ad)}</b>
      <span class="small muted">${etiket} · ${(o.soru_idler || []).length} soru · ${trTarih(o.baslangic || o.olusturma)}${o.son_tarih ? ` · son gün ${trTarih(o.son_tarih)}` : ""}</span>
      <span class="small">${pill(da, dr)} ${pill(`${t.length}/${l.length} teslim`, t.length === l.length && l.length ? "g" : "m")}${ort != null ? ` · ort. <b>${f1(ort)}</b> net` : ""}</span></div><span class="muted" aria-hidden="true">›</span></a>${t.length ? `<button type="button" class="btn ghost sm" data-ukarne="${esc(o.id)}" aria-label="${esc(o.ad)}: karneler">Karneler</button>` : ""}</div>`;
  };
  const ogrenciler = ogr.filter(o => o.aktif !== false);
  const ogrAd = Object.fromEntries(ogr.map(o => [o.id, o.ad]));
  const defterD = {}; for (const f of defter) if (f.deneme_id) (defterD[f.deneme_id] = defterD[f.deneme_id] || []).push(f);
  // Kapalı deneme: kaç öğrenci yanlış/boşlarının nedenini yazdı; dikkat+işlem ile kaybedilen net (yanlış 1,25 · boş 1)
  const analizSatiri = (d, onayli) => {
    if (d.durum !== "kapali" || !onayli.length) return "";
    const fl = defterD[d.id] || [];
    let kayip = 0, nedenli = 0;
    const eksik = onayli.filter(c => {
      const l = fl.filter(f => f.ogrenci_id === c.ogrenci_id);
      for (const f of l) {
        if (f.neden) nedenli++;
        if (f.neden === "dikkat" || f.neden === "islem") kayip += c.cevaplar && c.cevaplar[String(f.no)] ? 1.25 : 1;
      }
      return l.some(f => !f.neden);
    });
    const tamam = onayli.length - eksik.length;
    return `<span class="small analiz-satir">Analiz: <b class="${eksik.length ? "" : "up"}">${tamam}/${onayli.length}</b> öğrenci tamamladı${eksik.length ? ` · <span class="muted">Yapmayan: ${eksik.map(c => esc(ogrAd[c.ogrenci_id] || "?")).join(", ")}</span>` : ""}${nedenli ? ` · dikkat+işlem ile kaybedilen ort. <b>${f1(kayip / onayli.length)}</b> net` : ""}</span>`;
  };
  const satir = d => {
    const c = cevaplar.filter(x => x.deneme_id === d.id);
    const onayli = c.filter(x => x.onayli), bekleyen = c.length - onayli.length;
    const ort = onayli.length ? onayli.reduce((a, x) => a + (x.toplam_net || 0), 0) / onayli.length : null;
    const [da, dr] = DURUM[d.durum] || [d.durum, "n"];
    const dugmeler = d.durum === "taslak"
      ? `<a class="btn sm" href="${adres("deneme-yukle", { id: d.id })}">Düzenle</a>`
      : `<a class="btn sm" href="${adres("optik", { id: d.id })}">${d.durum === "acik" ? "Optik oku / cevap gir" : "Sonuçlar"}</a>
         ${d.durum === "acik" ? `<button class="btn ghost sm" data-kapat="${d.id}">Kapat</button>` : `<button class="btn ghost sm" data-ac="${d.id}">Yeniden aç</button>`}
         <a class="btn ghost sm" href="${adres("deneme-yukle", { id: d.id })}">Düzenle</a>
         ${onayli.length ? `<button type="button" class="btn ghost sm" data-dkarne="${esc(d.id)}">Karneler</button>` : ""}
         ${d.durum === "kapali" && onayli.length && !ctx.salt ? `<button class="btn ghost sm" data-sbildir="${esc(d.id)}">Sonuçları bildir</button>` : ""}`;
    const sil = ctx.salt ? "" : `<button class="btn ghost sm" data-dsil="${esc(d.id)}" aria-label="${esc(d.ad)} denemesini sil">Sil</button>`;
    return `<div class="task"><div class="t"><b>${esc(d.ad)}</b>
      <span class="small muted">${esc(turAdi(d.tur))} · ${(d.sorular || []).length} soru · ${trTarih(d.tarih, true)}${d.yayin ? " · " + esc(d.yayin) : ""}</span>
      <span class="small">${pill(da, dr)} ${esc(YONTEMLER[d.yontem] || "")} · ${c.length}/${ogrenciler.length} cevap${bekleyen ? ` (${bekleyen} kapatınca onaylanacak)` : ""}${ort != null ? ` · ort. <b>${f1(ort)}</b> net` : ""}</span>${analizSatiri(d, onayli)}</div>
      <div class="row-gap">${dugmeler}${sil}</div></div>`;
  };
  // Tek liste (hoca, 20 Aralık: "bütün denemelerin neticeleri bir yerde"): uygulamada açılan (telefon, kâğıt, optik, KTS)
  // ve kendi kitapçığıyla girilen kâğıt denemeler tarih sırasıyla; taslaklar ayrı, en üstte.
  const taslak = denemeler.filter(d => d.durum === "taslak");
  const hepsi = sirala([
    ...uyg.map(o => ({ t: String(o.baslangic || o.olusturma || "").slice(0, 10), html: uygSatir(o) })),
    ...denemeler.filter(d => d.durum !== "taslak").map(d => ({ t: String(d.tarih || "").slice(0, 10), html: satir(d) })),
  ], "t", true);
  el.innerHTML = sayfaBaslik("Sonuçlar", ctx.salt ? "" : `<a class="btn ghost" href="${adres("olustur", { tur: "deneme" })}">+ Yeni deneme</a>`) + `
    ${denemeSekmeleri("okul")}
    ${taslak.length ? `<div class="panel"><div class="bar"><h2>Taslak</h2><span class="small muted">cevap anahtarı bekleyen</span></div><div class="tasks">${sirala(taslak, "tarih", true).map(satir).join("")}</div></div>` : ""}
    <div class="panel"><div class="bar"><h2>Denemeler</h2><span class="small muted">${hepsi.length} deneme · uygulama, kâğıt, KTS</span></div>
      ${hepsi.length ? `<div class="tasks">${hepsi.map(x => x.html).join("")}</div>` : bos("Henüz deneme yok. Üstteki turuncu düğmeden deneme verin ya da kendi kitapçığınızı girin.")}</div>`;
  $$("[data-ukarne]", el).forEach(b => b.onclick = () => karneleriAc(ctx, { odev: uyg.find(o => o.id === b.dataset.ukarne) }));
  $$("[data-dkarne]", el).forEach(b => b.onclick = () => karneleriAc(ctx, { deneme: denemeler.find(d => d.id === b.dataset.dkarne) }));
  $$("[data-kapat]", el).forEach(b => b.onclick = async () => {
    if (!await onayla("Deneme kapatılsın mı? Öğrenciler artık cevap gönderemez; gönderilen cevaplar onaylanır, netler ve yanlışlar öğrencilere açılır.", "Kapat")) return;
    try { const r = await api.denemeKapat(b.dataset.kapat); toast(`Deneme kapatıldı. ${r.onaylanan} öğrencinin cevabı onaylandı.`); denemelerEkrani(el, params, ctx); } catch (err) { toast(err.message); }
  });
  $$("[data-sbildir]", el).forEach(b => b.onclick = async () => {
    const d = denemeler.find(x => x.id === b.dataset.sbildir); if (!d) return;
    const onayli = cevaplar.filter(x => x.deneme_id === d.id && x.onayli);
    if (!await onayla(`“${d.ad}”: sonucu çıkan ${onayli.length} öğrenciye bildirim gitsin mi? Her öğrenci kendi netini görür; dokununca cevap anahtarı ve sonuçları açılır.`, "Gönder")) return;
    b.disabled = true;
    const { sonucBildir } = await import("./odev.js");
    const n = await sonucBildir(api, onayli.map(c => ({ ogrenci_id: c.ogrenci_id, net: c.toplam_net })), d.ad, "#/deneme?sonuc=" + encodeURIComponent(d.id));
    toast(`${n} öğrenciye bildirim gitti.`); b.textContent = "✓ Bildirildi";
  });
  $$("[data-ac]", el).forEach(b => b.onclick = async () => {
    try { await api.denemeKaydet({ id: b.dataset.ac, durum: "acik" }); toast("Deneme yeniden açıldı."); denemelerEkrani(el, params, ctx); } catch (err) { toast(err.message); }
  });
  $$("[data-dsil]", el).forEach(b => b.onclick = async () => {
    const d = denemeler.find(x => x.id === b.dataset.dsil); if (!d) return;
    const n = cevaplar.filter(x => x.deneme_id === d.id).length;
    if (!await onayla(`“${d.ad}” silinsin mi? ${n ? `Bu denemeye ait ${n} öğrencinin cevapları ve netleri de silinir.` : "Öğrencilerin bu denemedeki cevapları ve netleri de silinir."} Kesilen soru resimleri de gider. Bu işlem geri alınamaz.`, "Evet, sil")) return;
    try { await api.denemeSil(d.id); if (W && W.d && W.d.id === d.id) W = null; toast("Deneme silindi."); denemelerEkrani(el, params, ctx); } catch (err) { toast(err.message); }
  });
}

// ======================= Yayın (dış) denemeleri =======================
// Öğrencilerin girdiği (ya da hocanın onlar adına girdiği) yayın / Türkiye geneli deneme sonuçları.
// Aynı tarih ve aynı yayın = bir oturum. Mesul (ctx.salt) yalnız görür.
const Y = { tur: "", adet: 12 };
const yayinAnahtari = x => (x.tarih || "") + "|" + kucuk(x.yayin);
const blokKisa = ad => String(ad).replace(/^(TYT|AYT) /, "");
const disAlaninda = (tur, o) => tur === "ayt-say" ? o.alan === "SAY" : tur === "ayt-ea" ? o.alan === "EA" : true;

async function yayinSekmesi(el, params, ctx) {
  const { api, salt } = ctx;
  const [kayitlar, ogr] = await Promise.all([api.disDenemeler({}), api.kullanicilar({ rol: "ogrenci" })]);
  if (!ctx.gecerli()) return;
  const ogrenciler = sirala(ogr.filter(o => o.aktif !== false), o => (o.alan || "") + o.ad);
  const om = Object.fromEntries(ogr.map(o => [o.id, o]));
  const seri = disSeri(kayitlar); // yeni → eski, her biri aynı türdeki öncekiyle
  const sm = Object.fromEntries(seri.map(r => [r.x.id, r]));
  const suz = seri.filter(r => !Y.tur || r.x.tur === Y.tur);
  // Oturumlar: tarih + yayın
  const gruplar = [];
  const gm = new Map();
  for (const r of suz) {
    const k = yayinAnahtari(r.x);
    if (!gm.has(k)) { const g = { k, tarih: r.x.tarih, yayin: r.x.yayin, l: [] }; gm.set(k, g); gruplar.push(g); }
    gm.get(k).l.push(r);
  }
  const satir = r => {
    const o = om[r.x.ogrenci_id], p = disYuzdelik(r.x);
    const bl = disBloklar(r.x.tur).filter(b => r.x.bloklar && r.x.bloklar[b.k]).map(b => { const v = r.x.bloklar[b.k]; return `${blokKisa(b.ad)} ${f1((Number(v.d) || 0) - (Number(v.y) || 0) / 4)}`; });
    return `<tr><td><b>${esc(o ? o.ad : "Öğrenci")}</b>${bl.length ? `<span class="small muted dis-blok">${esc(bl.join(" · "))}</span>` : ""}</td>
      <td data-l="">${esc(disTurAdi(r.x.tur))}</td>
      <td class="num" data-l="Net"><b>${f1(r.net)}</b> ${netOku(r.netFark)}</td>
      <td class="num" data-l="Sıra">${r.x.siralama ? binlik(r.x.siralama) + " " + siraOku(r.sirFark) : "–"}${p != null ? `<span class="small muted dis-yuzde">${yuzdelikMetni(p)}</span>` : ""}</td>
      <td class="num" data-l="Puan">${r.x.puan != null && r.x.puan !== "" ? f1(Number(r.x.puan)) : "–"}</td>
      ${salt ? "" : `<td class="num islem"><button class="btn ghost sm" data-xduz="${esc(r.x.id)}">Düzenle</button> <button class="btn ghost sm" data-xsil="${esc(r.x.id)}" aria-label="Sil">Sil</button></td>`}</tr>`;
  };
  const grupHtml = g => {
    const turler = [...new Set(g.l.map(r => r.x.tur))].sort();
    const ort = turler.map(t => { const l = g.l.filter(r => r.x.tur === t); return `${esc(disTurAdi(t))} <b>${f1(l.reduce((a, r) => a + r.net, 0) / l.length)}</b> net (${l.length} öğrenci)`; });
    const girmeyen = ogrenciler.filter(o => turler.some(t => disAlaninda(t, o)) && !g.l.some(r => r.x.ogrenci_id === o.id));
    const sirali = sirala(g.l, r => r.x.tur + String(1000 - r.net).padStart(8, "0"));
    return `<div class="dis-grup">
      <div class="bar"><div><b>${esc(g.yayin || "Yayın")}</b> <span class="small muted">${trTarih(g.tarih, true)}</span></div>
        <div class="row-gap">${turler.map(t => `<button class="btn ghost sm" data-xbasari="${esc(g.k)}" data-tur="${esc(t)}">Başarı listesi${turler.length > 1 ? " · " + esc(disTurAdi(t)) : ""}</button>`).join("")}${salt ? "" : `<button class="btn ghost sm" data-xekle="${esc(g.k)}">+ Bu denemeye sonuç ekle</button>`}</div></div>
      <div data-xyer></div>
      <p class="small">Sınıf ort.: ${ort.join(" · ")}</p>
      <div class="scroll"><table class="dis-tablo"><thead><tr><th>Öğrenci</th><th>Tür</th><th class="num">Net</th><th class="num">Sıralama</th><th class="num">Puan</th>${salt ? "" : `<th class="num" aria-label="İşlem"></th>`}</tr></thead>
        <tbody>${sirali.map(satir).join("")}</tbody></table></div>
      ${girmeyen.length ? `<p class="small muted">Sonucu girilmeyen: ${girmeyen.map(o => esc(o.ad)).join(", ")}</p>` : ""}</div>`;
  };
  const gos = gruplar.slice(0, Y.adet);
  el.innerHTML = sayfaBaslik("Sonuçlar", salt ? "" : `<button class="btn" id="xYeni">+ Sonuç ekle</button>`) + `
    ${salt ? "" : denemeSekmeleri("yayin")}
    <div class="panel">
      <div class="bar"><h2>Yayın denemeleri</h2><label class="f dis-tur-sec">Tür<select id="xtur"><option value="">Hepsi</option>${secenekler(Object.entries(DIS_TURLER), Y.tur)}</select></label></div>
      <p class="small muted">Öğrencinin dışarıda çözdüğü yayın denemeleri; o girer, siz de ekleyebilirsiniz. Aynı gün ve yayın tek deneme sayılır.</p>
      ${gos.length ? gos.map(grupHtml).join("") : bos(kayitlar.length ? "Bu türde yayın denemesi yok." : "Henüz yayın denemesi sonucu girilmemiş.")}
      ${gruplar.length > gos.length ? `<div class="bar"><span class="small muted">${gruplar.length} denemeden ${gos.length} tanesi gösteriliyor.</span><button class="btn ghost sm" id="xDaha">Daha eski</button></div>` : ""}
      <p class="small muted">▲▼: bir önceki aynı tür yayın denemesine göre. Sıralamada küçük sayı iyidir; “ilk %3” = Türkiye'de ilk yüzde 3.</p>
    </div>`;
  const tekrar = () => yayinSekmesi(el, params, ctx);
  $("#xtur", el).onchange = e => { Y.tur = e.target.value; Y.adet = 12; tekrar(); };
  $$("[data-xbasari]", el).forEach(b => b.onclick = () => {
    const yer = $("[data-xyer]", b.closest(".dis-grup")), acik = yer.dataset.tur === b.dataset.tur;
    yer.dataset.tur = acik ? "" : b.dataset.tur; yer.innerHTML = "";
    if (!acik) basariKoy(yer, ctx, { dis: gm.get(b.dataset.xbasari).l.filter(r => r.x.tur === b.dataset.tur).map(r => r.x) });
  });
  const dh = $("#xDaha", el); if (dh) dh.onclick = () => { Y.adet += 12; tekrar(); };
  if (salt) return;
  const yayinlar = [...new Set(kayitlar.map(x => x.yayin).filter(Boolean))].sort((a, b) => a.localeCompare(b, "tr"));
  const form = kayit => disFormu(ctx, kayit, ogrenciler, yayinlar, kayitlar, tekrar);
  $("#xYeni", el).onclick = () => form({ tarih: bugun(), tur: Y.tur || "tyt" });
  $$("[data-xekle]", el).forEach(b => b.onclick = () => { const g = gm.get(b.dataset.xekle); const t = g.l[0].x; form({ tarih: t.tarih, yayin: t.yayin, tur: t.tur }); });
  $$("[data-xduz]", el).forEach(b => b.onclick = () => { const r = sm[b.dataset.xduz]; if (r) form({ ...r.x }); });
  $$("[data-xsil]", el).forEach(b => b.onclick = async () => {
    const r = sm[b.dataset.xsil]; if (!r) return;
    const o = om[r.x.ogrenci_id];
    if (!await onayla(`${o ? o.ad : "Öğrenci"} · ${r.x.yayin} (${trTarih(r.x.tarih)}) sonucu silinsin mi? Geri alınamaz.`, "Evet, sil")) return;
    try { await api.disDenemeSil(r.x.id); toast("Sonuç silindi."); tekrar(); } catch (err) { toast(err.message); }
  });
}

// Sonuç ekle / düzenle penceresi. k: mevcut kayıt (id varsa düzenleme) ya da ön dolu alanlar
function disFormu(ctx, k, ogrenciler, yayinlar, kayitlar, sonra) {
  const { api } = ctx;
  const duz = !!k.id;
  const bl = { ...(k.bloklar || {}) };
  const sayi = v => v === "" || v == null ? null : Number(v);
  pencere(`<h2>${duz ? "Yayın denemesi sonucunu düzenle" : "Yayın denemesi sonucu ekle"}</h2>
    <div class="grid2">
      <label class="f">Öğrenci<select id="xo" ${duz ? "disabled" : ""}>${ogrenciSecenekleri(ogrenciler, k.ogrenci_id, duz ? null : "Öğrenci seç")}</select></label>
      <label class="f">Tarih<input type="date" id="xt" value="${esc(k.tarih || bugun())}" max="${bugun()}"></label>
      <label class="f">Yayın<input type="text" id="xy" list="xyl" maxlength="80" value="${esc(k.yayin || "")}" placeholder="Ör. Özdebir, 3D, Limit"><datalist id="xyl">${yayinlar.map(y => `<option value="${esc(y)}">`).join("")}</datalist></label>
      <label class="f">Tür<select id="xtr">${secenekler(Object.entries(DIS_TURLER), k.tur || "tyt")}</select></label>
    </div>
    <div id="xbl" class="dis-bloklar"></div>
    <p class="small" id="xnet"></p>
    <div class="dis-sira">
      <label class="f">Puan<input type="number" id="xp" min="0" max="600" step="0.01" inputmode="decimal" value="${esc(k.puan ?? "")}"></label>
      <label class="f">Türkiye sıralaması<input type="number" id="xs" min="1" step="1" inputmode="numeric" value="${esc(k.siralama ?? "")}"></label>
      <label class="f">Katılımcı<input type="number" id="xk" min="1" step="1" inputmode="numeric" value="${esc(k.katilimci ?? "")}"></label>
    </div>
    <label class="f">Not (isteğe bağlı)<input type="text" id="xn" maxlength="200" value="${esc(k.not || "")}"></label>
    <div class="row-gap sona"><button class="btn ghost" data-v>Vazgeç</button><button class="btn" data-y>Kaydet</button></div>`, (p, kapat) => {
    const oku = () => { for (const i of $$("[data-bd]", p)) { const b = i.dataset.bd, f = i.dataset.f; (bl[b] = bl[b] || { d: 0, y: 0 })[f] = Math.max(0, parseInt(i.value, 10) || 0); } };
    const netYaz = () => {
      const tur = $("#xtr", p).value; let t = 0, hata = "";
      for (const b of disBloklar(tur)) {
        const v = bl[b.k] || { d: 0, y: 0 }; t += v.d - v.y / 4;
        const s = $(`[data-bnet="${b.k}"]`, p);
        if (s) s.textContent = v.d + v.y > b.soru ? `en çok ${b.soru} soru` : `net ${f1(v.d - v.y / 4)}`;
        if (s) s.classList.toggle("down", v.d + v.y > b.soru);
        if (v.d + v.y > b.soru) hata = b.ad;
      }
      $("#xnet", p).innerHTML = `Toplam <b>${f1(t)}</b> net${hata ? ` · <span class="down">${esc(hata)}: doğru + yanlış soru sayısını geçemez</span>` : ""}`;
      return { t, hata };
    };
    const ciz = () => {
      const tur = $("#xtr", p).value;
      $("#xbl", p).innerHTML = `<div class="dis-blok-bas small muted"><span>Ders</span><span>Doğru</span><span>Yanlış</span><span></span></div>` + disBloklar(tur).map(b => {
        const v = bl[b.k] || {};
        return `<div class="dis-blok-satir"><span class="small"><b>${esc(blokKisa(b.ad))}</b> <span class="muted">${b.soru} soru</span></span>
          <input type="number" min="0" max="${b.soru}" step="1" inputmode="numeric" data-bd="${b.k}" data-f="d" value="${esc(v.d ?? "")}" aria-label="${esc(b.ad)} doğru">
          <input type="number" min="0" max="${b.soru}" step="1" inputmode="numeric" data-bd="${b.k}" data-f="y" value="${esc(v.y ?? "")}" aria-label="${esc(b.ad)} yanlış">
          <span class="small muted" data-bnet="${b.k}"></span></div>`;
      }).join("");
      $$("[data-bd]", p).forEach(i => i.oninput = () => { oku(); netYaz(); });
      netYaz();
    };
    $("#xtr", p).onchange = ciz;
    const xo = $("#xo", p);
    if (!duz) xo.onchange = () => { const o = ogrenciler.find(x => x.id === xo.value); const tr = $("#xtr", p); if (o && tr.value.startsWith("ayt")) { tr.value = o.alan === "EA" ? "ayt-ea" : "ayt-say"; ciz(); } };
    ciz();
    $("[data-v]", p).onclick = kapat;
    $("[data-y]", p).onclick = async e => {
      oku();
      const ogrenci_id = duz ? k.ogrenci_id : xo.value, tur = $("#xtr", p).value, yayin = $("#xy", p).value.trim(), tarih = $("#xt", p).value;
      if (!ogrenci_id) { toast("Öğrenci seçin."); return; }
      if (!yayin) { toast("Yayın adını yazın."); $("#xy", p).focus(); return; }
      if (!tarih) { toast("Tarihi seçin."); return; }
      const { t, hata } = netYaz();
      if (hata) { toast(`${hata}: doğru + yanlış soru sayısını geçemez.`); return; }
      const bloklar = {};
      for (const b of disBloklar(tur)) { const v = bl[b.k]; if (v && (v.d || v.y)) bloklar[b.k] = { d: v.d, y: v.y }; }
      if (!Object.keys(bloklar).length) { toast("En az bir dersin doğru / yanlışını girin."); return; }
      const puan = sayi($("#xp", p).value), siralama = sayi($("#xs", p).value), katilimci = sayi($("#xk", p).value);
      if (siralama != null && (!Number.isInteger(siralama) || siralama < 1)) { toast("Sıralama 1 ya da daha büyük tam sayı olmalı."); return; }
      if (katilimci != null && (!Number.isInteger(katilimci) || katilimci < 1)) { toast("Katılımcı 1 ya da daha büyük tam sayı olmalı."); return; }
      if (siralama != null && katilimci != null && siralama > katilimci) { toast("Sıralama, katılımcı sayısından büyük olamaz."); return; }
      if (puan != null && (puan < 0 || puan > 600)) { toast("Puan 0 ile 600 arasında olmalı."); return; }
      const ayni = kayitlar.find(x => x.id !== k.id && x.ogrenci_id === ogrenci_id && x.tarih === tarih && x.tur === tur && kucuk(x.yayin) === kucuk(yayin));
      if (ayni && !await onayla("Bu öğrencinin aynı gün, aynı yayın ve türde sonucu zaten var. Yine de eklensin mi?", "Ekle")) return;
      e.target.disabled = true;
      try {
        const kayit = { ...(duz ? k : {}), ogrenci_id, tarih, yayin, tur, bloklar, toplam_net: Math.round(t * 100) / 100, puan, siralama, katilimci, not: $("#xn", p).value.trim() || null };
        await api.disDenemeKaydet(kayit);
        kapat(); toast(duz ? "Sonuç güncellendi." : "Sonuç eklendi."); sonra();
      } catch (err) { toast(err.message); e.target.disabled = false; }
    };
  });
}

export function bosFormPenceresi(denemeler, ogrenciler) {
  const uygun = sirala(denemeler.filter(d => d.durum !== "kapali" && (d.sorular || []).length), "tarih", true);
  pencere(`<h2>Boş optik form</h2>
    <label class="f">Deneme<select id="fd"><option value="">Denemesiz (soru sayısını seç)</option>${secenekler(uygun.map(d => [d.id, d.ad]), uygun[0] && uygun[0].id)}</select></label>
    <label class="f">Soru sayısı<input type="number" id="fn" min="10" max="150" value="${uygun[0] ? uygun[0].sorular.length : 120}"></label>
    <label class="row-gap small"><input type="checkbox" id="fo" checked> Her öğrenciye adlı form (okuturken yanlış öğrenci seçilirse uyarır)</label>
    <p class="small muted">Formu A4 kâğıda, ölçeklemeden (gerçek boyut) yazdırın.</p>
    <div class="row-gap sona"><button class="btn ghost" data-v>Vazgeç</button><button class="btn" data-y>PDF indir</button></div>`, (p, kapat) => {
    const fd = $("#fd", p), fn = $("#fn", p);
    fd.onchange = () => { const d = uygun.find(x => x.id === fd.value); if (d) fn.value = d.sorular.length; };
    $("[data-v]", p).onclick = kapat;
    $("[data-y]", p).onclick = async e => {
      e.target.disabled = true;
      try {
        const omr = await omrYukle();
        if (!omr) throw new Error("Optik form aracı henüz hazır değil.");
        const d = uygun.find(x => x.id === fd.value) || null, n = Math.max(10, Math.min(150, Number(fn.value) || 120));
        const ad = d ? d.ad : "STY 12 Hazırlık";
        let blob;
        if ($("#fo", p).checked && ogrenciler.length) blob = pdfYap(ogrenciler.map(o => omr.formCiz({ soruSayisi: n, baslik: "STY 12 Hazırlık optik form", denemeAdi: ad, ogrenciAdi: o.ad, kod: d ? formKodu(d, o) : null })));
        else blob = omr.formPdf({ soruSayisi: n, baslik: "STY 12 Hazırlık optik form", denemeAdi: ad, kod: d ? formKodu(d, null) : null });
        await indir(blob, `optik-form-${n}.pdf`); kapat();
      } catch (err) { toast(err.message); e.target.disabled = false; }
    };
  });
}

// ======================= Deneme yükle sihirbazı =======================
const DAGILIM = {
  "tyt": [["tr", 40], ["tar", 5], ["cog", 5], ["fel", 5], ["din", 5], ["mat", 30], ["geo", 10], ["fiz", 7], ["kim", 7], ["bio", 6]],
  "tyt-tr": [["tr", 40]], "tyt-mat": [["mat", 30], ["geo", 10]], "tyt-karma": [["tr", 20], ["mat", 20]],
  "ayt-say": [["mat", 30], ["geo", 10], ["fiz", 14], ["kim", 13], ["bio", 13]],
  "ayt-ea": [["mat", 30], ["geo", 10], ["edb", 24], ["tar", 10], ["cog", 6]],
  "ayt-tarama": [["mat", 40]], "brans": [["mat", 20]],
};
function soruUret(tur, n, eski = []) {
  const dersler = (DAGILIM[tur] || [["mat", n]]).flatMap(([d, k]) => Array(k).fill(d));
  return Array.from({ length: n }, (_, i) => eski[i] ? { ...eski[i], no: i + 1 } : { no: i + 1, ders: dersler[i] || dersler[dersler.length - 1] || "mat", ans: null, kazanim_id: null });
}
// Maarif listesinde "yks" alanı hangi testte soru beklendiğini söyler (yoksa birincil "sinav"a bakılır)
const yksde = (k, s) => k.sinav === s || (k.yks || []).includes(s);
const sinavUygun = (tur, k) => tur === "brans" || tur === "ayt-tarama" ? true : tur.startsWith("tyt") ? yksde(k, "TYT") : yksde(k, "AYT");
const kazAdi = k => k ? k.konu + (k.alt ? " · " + k.alt : "") : "";
const kucuk = s => String(s || "").toLocaleLowerCase("tr").trim();

let W = null, KAZ = null;
const pazar = () => gunEkle(haftaBasi(), 6);

export async function yukleEkrani(el, params, ctx) {
  const { api } = ctx;
  if (!KAZ) KAZ = await api.kazanimlar({});
  if (params.id && (!W || W.d.id !== params.id)) {
    const d = await api.deneme(params.id);
    if (!ctx.gecerli()) return;
    if (!d) { el.innerHTML = `<div class="panel">${bos("Deneme bulunamadı.")}</div>`; return; }
    W = { adim: 1, d, kesim: {}, kesNo: 1, kaynak: null };
    // Daha önce kesilmiş görselleri bul (görsel listesi API'de yok; yol sabit olduğu için tek tek sorulur)
    await Promise.all((d.sorular || []).map(async s => { try { const u = await api.gorselUrl(`deneme/${d.id}/${s.no}.jpg`); if (u) W.kesim[s.no] = u; } catch { /* yok */ } }));
  } else if (!params.id && (params.yeni || !W)) {
    W = { adim: 1, yeni: true, d: { ad: "", yayin: "", tur: "tyt-mat", tarih: pazar(), yontem: "ikisi", sorular: [] }, kesim: {}, kesNo: 1, kaynak: null };
  }
  if (!ctx.gecerli()) return;
  ciz(el, ctx);
}

function ciz(el, ctx) {
  const d = W.d;
  const adimlar = ["Bilgiler", "Cevap anahtarı", "Soruları kes", "Aç"];
  const ust = `<div class="sayfa-baslik"><div class="row-gap"><a class="btn ghost sm" href="${adres("denemeler")}">‹ Sonuçlar</a><h1>${W.yeni ? "Kâğıt deneme" : "Denemeyi düzenle"}</h1></div></div>
    <div class="steps3">${adimlar.map((a, i) => `<span class="${W.adim === i + 1 ? "on" : ""}">${i + 1} ${a}</span>`).join("")}</div>`;
  const alt = (ileri = "Devam") => `<div class="row-gap">${W.adim > 1 ? `<button class="btn ghost" id="geri">Geri</button>` : ""}<button class="btn" id="ileri">${ileri}</button></div>`;
  let govde = "";
  if (W.adim === 1) {
    const n = (d.sorular || []).length || DENEME_TURLERI[d.tur].hedefSoru;
    govde = `<div class="panel">
      <div class="grid2"><label class="f">Deneme adı<input type="text" id="ad" value="${esc(d.ad)}" placeholder="Ör. TYT Matematik · 10. hafta"></label>
        <label class="f">Yayın<input type="text" id="yayin" value="${esc(d.yayin || "")}" placeholder="Ör. Örnek Yayın"></label>
        <label class="f">Tür<select id="tur">${secenekler(Object.entries(DENEME_TURLERI).map(([k, v]) => [k, v.ad]), d.tur)}</select></label>
        <label class="f">Soru sayısı<input type="number" id="n" min="1" max="150" value="${n}"></label>
        <label class="f">Tarih<input type="date" id="tarih" value="${esc(d.tarih || pazar())}"></label></div>
      <h3>Optik nasıl okunacak?</h3>
      <div class="chips">${Object.entries(YONTEMLER).map(([k, a]) => `<button class="chip" data-yon="${k}" aria-pressed="${d.yontem === k}">${a}</button>`).join("")}</div>
      <p class="small muted">“Öğrenci girer”: şıkları telefondan işaretler. “Hoca kamerayla okutur”: optik formun fotoğrafını çekersiniz. “İkisi de”: hangisi önce gelirse.</p>
      ${alt()}</div>`;
  } else if (W.adim === 2) {
    const eksik = d.sorular.filter(s => !s.ans).length, kazsiz = d.sorular.filter(s => !s.kazanim_id).length;
    const kazMap = Object.fromEntries(KAZ.map(k => [k.id, k]));
    govde = `<div class="panel">
      <h2>Cevap anahtarını yapıştırın</h2>
      <p class="small muted">Cevap anahtarını yapıştırın: tek satır harf (ABCDE…) ya da her satıra “soru no; şık; konu” (Excel'den de olur).</p>
      <textarea id="yapistir" rows="5" placeholder="ABCDEABCDE…&#10;ya da&#10;1;C;Bölünebilme&#10;2;A;Üslü sayılar"></textarea>
      <div class="row-gap"><button class="btn" id="ayristir">Aktar</button><span class="small muted" id="ymsg"></span></div>
      <div class="row-gap small">${eksik ? pill(eksik + " sorunun cevabı yok", "m") : pill("Cevap anahtarı tam", "g")} ${kazsiz ? pill(kazsiz + " soruda konu yok", "m") : pill("Konular tam", "g")}</div>
      <details class="anahtar-ayrinti" ${W.ayrinti ? "open" : ""}><summary><b>Ayrıntı: soru soru düzenle</b> <span class="small muted">(ders, şık, konu)</span></summary>
      <div class="scroll"><table class="anahtar"><thead><tr><th>No</th><th>Ders</th><th>Şık</th><th>Konu</th></tr></thead><tbody>${d.sorular.map((s, i) => `<tr>
        <td class="num">${s.no}</td>
        <td><select data-ders="${i}" aria-label="Soru ${s.no} ders">${secenekler(Object.entries(DERSLER).map(([k, v]) => [k, v.kisa]), s.ders)}</select></td>
        <td><select data-ans="${i}" aria-label="Soru ${s.no} doğru şık"><option value="">–</option>${SIKLAR.map(o => `<option ${s.ans === o ? "selected" : ""}>${o}</option>`).join("")}</select></td>
        <td><button class="btn ghost sm kzsec" data-kz="${i}" title="${esc(kazAdi(kazMap[s.kazanim_id]))}">${s.kazanim_id ? esc(kazAdi(kazMap[s.kazanim_id]) || "Konu seçildi") : "Konu seç"}</button></td></tr>`).join("")}</tbody></table></div></details>
      ${alt()}</div>`;
  } else if (W.adim === 3) {
    const kesilen = Object.keys(W.kesim).length;
    govde = `<div class="panel">
      <p class="small">Kitapçık sayfasını yükleyin, soruya çerçeve çizip numarasını seçin ve “Kes”e basın. Öğrenci yalnız kendi yanlış ve boşlarının resmini görür.</p>
      <div class="row-gap"><span class="btn ghost filebtn">Kitapçık sayfası yükle<input type="file" id="sayfa" accept="image/*"></span>${pill(`${kesilen} / ${d.sorular.length} soru kesildi`, kesilen === d.sorular.length ? "g" : "m")}</div>
      <div id="kirp"></div>
      <div class="row-gap" id="kesSatir" ${W.kaynak ? "" : "hidden"}><label class="f yatay">Soru no <select id="kesNo">${d.sorular.map(s => `<option ${s.no === W.kesNo ? "selected" : ""}>${s.no}</option>`).join("")}</select></label><button class="btn" id="kes">Kes</button><button class="btn ghost sm" id="temizle">Çerçeveyi sil</button></div>
      ${kesilen ? `<div class="thumbs">${Object.entries(W.kesim).sort((a, b) => a[0] - b[0]).map(([no, u]) => `<figure><img src="${esc(u)}" alt="Soru ${no}"><figcaption>Soru ${no}</figcaption></figure>`).join("")}</div>` : ""}
      <p class="small muted">Kesmek zorunlu değil; kesilmeyen soruda öğrenci “kâğıt kitapçıkta soru 23” görür.</p>
      ${alt()}</div>`;
  } else {
    const kesilen = Object.keys(W.kesim).length, eksik = d.sorular.filter(s => !s.ans).length;
    govde = `<div class="panel">
      <div class="kv dar"><span>Deneme</span><span>${esc(d.ad)}</span><span>Tür</span><span>${esc(turAdi(d.tur))}</span><span>Tarih</span><span>${trTarih(d.tarih, true)}</span><span>Optik</span><span>${esc(YONTEMLER[d.yontem])}</span><span>Soru</span><span>${d.sorular.length}</span><span>Kesilen soru</span><span>${kesilen} / ${d.sorular.length}</span><span>Durum</span><span>${esc((DURUM[d.durum] || [d.durum])[0])}</span></div>
      ${eksik ? `<div class="note">${eksik} sorunun doğru şıkkı girilmedi. Açmadan önce 2. adımda tamamlayın.</div>` : ""}
      ${d.durum === "acik" ? "" : `<label class="row-gap small"><input type="checkbox" id="bildir" checked> Öğrencilere bildirim gönder</label>`}
      <div class="row-gap"><button class="btn ghost" id="geri">Geri</button>${d.durum === "acik" || d.durum === "kapali" ? `<button class="btn" id="kaydetBit">Kaydet</button>` : `<button class="btn ghost" id="taslakBit">Taslak olarak bırak</button><button class="btn good" id="ac" ${eksik ? "disabled" : ""}>Öğrencilere aç</button>`}</div></div>`;
  }
  el.innerHTML = ust + govde;
  baglaSihirbaz(el, ctx);
}

function adim1Oku(el) {
  const d = W.d;
  d.ad = $("#ad", el).value.trim(); d.yayin = $("#yayin", el).value.trim(); d.tarih = $("#tarih", el).value || pazar();
  const tur = $("#tur", el).value, n = Math.max(1, Math.min(150, Math.round(Number($("#n", el).value) || DENEME_TURLERI[tur].hedefSoru)));
  if (tur !== d.tur || !d.sorular.length) d.sorular = soruUret(tur, n, tur === d.tur ? d.sorular : []);
  else if (n !== d.sorular.length) d.sorular = soruUret(tur, n, d.sorular);
  d.tur = tur;
}

function baglaSihirbaz(el, ctx) {
  const { api } = ctx, d = W.d;
  const yeniden = () => ciz(el, ctx);
  const kaydet = async (ek = {}) => { const k = await api.denemeKaydet(Object.assign({}, W.d, ek)); W.d = k; return k; };
  const geri = $("#geri", el); if (geri) geri.onclick = () => { W.adim--; W.kaynak = null; yeniden(); };
  if (W.adim === 1) {
    $("#tur", el).onchange = e => { const t = e.target.value; $("#n", el).value = DENEME_TURLERI[t].hedefSoru; if (!$("#ad", el).value.trim()) $("#ad", el).value = DENEME_TURLERI[t].ad; };
    $$("[data-yon]", el).forEach(b => b.onclick = () => { d.yontem = b.dataset.yon; $$("[data-yon]", el).forEach(x => x.setAttribute("aria-pressed", String(x === b))); });
    $("#ileri", el).onclick = async e => {
      adim1Oku(el);
      if (!d.ad) { toast("Deneme adını yazın."); $("#ad", el).focus(); return; }
      e.target.disabled = true;
      try { await kaydet(); W.adim = 2; yeniden(); } catch (err) { toast(err.message); e.target.disabled = false; }
    };
  }
  if (W.adim === 2) {
    const ay = $(".anahtar-ayrinti", el); if (ay) ay.ontoggle = () => { W.ayrinti = ay.open; };
    $$("[data-ders]", el).forEach(s => s.onchange = () => { const q = d.sorular[+s.dataset.ders]; q.ders = s.value; const k = KAZ.find(x => x.id === q.kazanim_id); if (k && k.ders !== q.ders) q.kazanim_id = null; yeniden(); });
    $$("[data-ans]", el).forEach(s => s.onchange = () => { d.sorular[+s.dataset.ans].ans = s.value || null; });
    $$("[data-kz]", el).forEach(b => b.onclick = () => kazanimSecici(d.sorular[+b.dataset.kz], (k, sonrakiler) => {
      const i = +b.dataset.kz;
      for (let j = i; j < d.sorular.length && j <= i + sonrakiler; j++) if (d.sorular[j].ders === d.sorular[i].ders) d.sorular[j].kazanim_id = k ? k.id : null;
      yeniden();
    }));
    $("#ayristir", el).onclick = () => {
      const r = yapistirAyristir($("#yapistir", el).value, d);
      yeniden();
      const m = $("#ymsg", el); if (m) m.textContent = `${r.tamam} soru aktarıldı${r.hata.length ? `, ${r.hata.length} satır tanınmadı: ${r.hata.slice(0, 5).join(", ")}${r.hata.length > 5 ? "…" : ""}` : ""}.`;
    };
    $("#ileri", el).onclick = async e => {
      e.target.disabled = true;
      try { await kaydet(); W.adim = 3; yeniden(); } catch (err) { toast(err.message); e.target.disabled = false; }
    };
  }
  if (W.adim === 3) {
    let arac = null;
    if (W.kaynak) arac = kirpmaAraci($("#kirp", el), W.kaynak, null);
    $("#sayfa", el).onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      try { W.kaynak = await dosyaYukle(f, 1400); yeniden(); }
      catch (err) { toast(err.message); }
    };
    const kn = $("#kesNo", el); if (kn) kn.onchange = () => { W.kesNo = +kn.value; };
    const tm = $("#temizle", el); if (tm) tm.onclick = () => arac && arac.temizle();
    const kes = $("#kes", el); if (kes) kes.onclick = async () => {
      const sec = arac && arac.secim();
      if (!sec) { toast("Önce sorunun etrafına çerçeve çizin."); return; }
      kes.disabled = true;
      try {
        const { blob, url } = await tara(W.kaynak, sec);
        await api.denemeGorselYukle(d.id, W.kesNo, blob);
        W.kesim[W.kesNo] = url;
        toast(`Soru ${W.kesNo} kesildi.`);
        const sonraki = d.sorular.find(s => s.no > W.kesNo && !W.kesim[s.no]);
        W.kesNo = sonraki ? sonraki.no : Math.min(d.sorular.length, W.kesNo + 1);
        yeniden();
      } catch (err) { toast(err.message); kes.disabled = false; }
    };
    $("#ileri", el).onclick = () => { W.adim = 4; W.kaynak = null; yeniden(); };
  }
  if (W.adim === 4) {
    const bitir = async (ek, mesaj) => {
      try {
        const bildir = $("#bildir", el)?.checked;
        const k = await kaydet(ek);
        if (ek.durum === "acik" && bildir) {
          const b = { baslik: "Yeni deneme: " + k.ad, metin: `${trTarih(k.tarih)} tarihli “${k.ad}” açıldı. ${k.yontem === "kamera" ? "Optiğini hocana ver." : "Cevaplarını uygulamadan gönder."}` };
          // 12. sınıf öğrencisi sınıfın kâğıt denemelerine girmez; varsa bildirim yalnız ötekilere
          const ogr = await api.kullanicilar({ rol: "ogrenci" }).catch(() => []);
          const alan = ogr.filter(o => o.aktif !== false && sinifOdeviAlir(o));
          if (alan.length === ogr.filter(o => o.aktif !== false).length) await api.bildirimGonder({ ...b, alici_id: "*" });
          else for (const o of alan) await api.bildirimGonder({ ...b, alici_id: o.id });
        }
        W = null; toast(mesaj); yonlen("denemeler");
      } catch (err) { toast(err.message); }
    };
    const ac = $("#ac", el); if (ac) ac.onclick = () => bitir({ durum: "acik" }, "Deneme öğrencilere açıldı.");
    const ts = $("#taslakBit", el); if (ts) ts.onclick = () => bitir({}, "Taslak kaydedildi.");
    const kb = $("#kaydetBit", el); if (kb) kb.onclick = () => bitir({}, "Deneme kaydedildi.");
  }
}

// "no;şık;kazanım" satırlarını ya da düz cevap anahtarını aktarır
export function yapistirAyristir(metin, d, kazListe = KAZ || []) {
  let tamam = 0; const hata = [];
  const satirlar = String(metin || "").split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  // Yalnız harflerden oluşan tek satır: cevap anahtarı (ABCDE…)
  if (satirlar.length === 1 && /^[A-Ea-e\s-]+$/.test(satirlar[0]) && satirlar[0].replace(/\s/g, "").length > 3) {
    [...satirlar[0].replace(/\s/g, "").toUpperCase()].forEach((c, i) => { if (d.sorular[i]) { d.sorular[i].ans = c === "-" ? null : c; tamam++; } });
    return { tamam, hata };
  }
  for (const satir of satirlar) {
    const p = satir.split(/[;\t]/).map(v => v.trim());
    const no = parseInt(p[0], 10), q = d.sorular.find(s => s.no === no);
    if (!q) { hata.push(satir.slice(0, 20)); continue; }
    const sik = (p[1] || "").toUpperCase();
    if (sik && !SIKLAR.includes(sik)) { hata.push(satir.slice(0, 20)); continue; }
    const kz = kucuk(p[2]);
    let k = null;
    if (kz) {
      const uyan = l => l.find(x => kucuk(x.id) === kz || (x.kod && kucuk(x.kod) === kz)) || l.find(x => kucuk(x.alt) === kz) || l.find(x => !x.alt && kucuk(x.konu) === kz) || l.find(x => kucuk(x.konu) === kz);
      k = uyan(kazListe.filter(x => x.ders === q.ders)) || uyan(kazListe);
      if (!k) { hata.push(satir.slice(0, 20)); continue; }
    }
    if (sik) q.ans = sik;
    if (k) { q.kazanim_id = k.id; if (k.ders !== q.ders) q.ders = k.ders; }
    tamam++;
  }
  return { tamam, hata };
}

function kazanimSecici(soru, sec) {
  const liste = KAZ.filter(k => k.ders === soru.ders && sinavUygun(W.d.tur, k));
  const tumu = liste.length ? liste : KAZ.filter(k => k.ders === soru.ders);
  pencere(`<div class="bar"><h2>Soru ${soru.no} · ${esc(dersAdi(soru.ders))}</h2><button class="btn ghost sm" data-k>Kapat</button></div>
    <input type="text" id="ara" placeholder="Kazanım ara…" aria-label="Kazanım ara" style="width:100%">
    <label class="row-gap small">Sonraki <select id="sonraki">${[0, 1, 2, 3, 4, 5, 9].map(n => `<option value="${n}">${n}</option>`).join("")}</select> soruya da uygula (aynı ders)</label>
    <div id="kl" class="tasks kaydir"></div>
    <div><button class="btn ghost sm" data-sil>Kazanımı kaldır</button></div>`, (p, kapat) => {
    const yaz = q => {
      const l = tumu.filter(k => !q || kucuk(kazAdi(k)).includes(kucuk(q)) || kucuk(k.id).includes(kucuk(q))).slice(0, 80);
      $("#kl", p).innerHTML = l.length ? l.map(k => `<button class="card" data-id="${esc(k.id)}" style="padding:8px 10px;gap:2px" aria-pressed="${k.id === soru.kazanim_id}"><span class="small"><b>${esc(k.konu)}</b>${k.alt ? " · " + esc(k.alt) : ""}</span><span class="small muted">${esc(k.sinav)} · ${esc(k.sinif)}. sınıf</span></button>`).join("") : bos("Bu derste kazanım bulunamadı.");
      $$("[data-id]", p).forEach(b => b.onclick = () => { sec(KAZ.find(k => k.id === b.dataset.id), +$("#sonraki", p).value); kapat(); });
    };
    yaz("");
    $("#ara", p).oninput = e => yaz(e.target.value);
    $("[data-k]", p).onclick = kapat;
    $("[data-sil]", p).onclick = () => { sec(null, 0); kapat(); };
  });
}

// ======================= Optik oku =======================
const O = { deneme: null, ogr: null, mod: null, cevaplar: null, guven: null, uyarilar: [] };

export async function optikEkrani(el, params, ctx) {
  const { api } = ctx;
  const [denemeler, ogr] = await Promise.all([api.denemeler(), api.kullanicilar({ rol: "ogrenci" })]);
  if (!ctx.gecerli()) return;
  const adaylar = sirala(denemeler.filter(d => d.durum !== "taslak"), "tarih", true);
  if (!adaylar.length) { el.innerHTML = sayfaBaslik("Optik oku") + `<div class="panel">${bos("Açık deneme yok. Önce “Kâğıt deneme” ile deneme açın.")}</div>`; return; }
  const d = adaylar.find(x => x.id === params.id) || adaylar.find(x => x.durum === "acik") || adaylar[0];
  if (O.deneme !== d.id) Object.assign(O, { deneme: d.id, ogr: null, mod: null, cevaplar: null, guven: null, uyarilar: [] });
  const ogrenciler = sirala(ogr.filter(o => o.aktif !== false), o => (o.alan || "") + o.ad);
  const cevaplar = await api.cevaplar({ deneme_id: d.id });
  if (!ctx.gecerli()) return;
  const n = (d.sorular || []).length;
  const tekrar = () => optikEkrani(el, { id: d.id }, ctx);
  const satirlar = ogrenciler.map(o => {
    const c = cevaplar.find(x => x.ogrenci_id === o.id);
    return `<tr${O.ogr === o.id ? ` class="secili"` : ""}><td><b>${esc(o.ad)}</b> ${pill(o.alan || "–", "a")}</td>
      <td>${c ? `${pill((c.kaynak === "kamera" ? "Hoca girdi" : "Öğrenci gönderdi") + " · " + f1(c.toplam_net) + " net", "g")}` : pill("Bekliyor", "m")}</td>
      <td class="islem"><button class="btn sm" data-oku="${o.id}">${c ? "Yeniden okut" : "Optiği okut"}</button> <button class="btn ghost sm" data-elle="${o.id}">${c ? "Düzelt" : "Elle gir"}</button></td></tr>`;
  }).join("");
  const sec = ogrenciler.find(o => o.id === O.ogr);
  el.innerHTML = `<div class="sayfa-baslik"><div class="row-gap"><a class="btn ghost sm" href="${adres("denemeler")}">‹ Sonuçlar</a><h1>Optik oku</h1></div></div>
    <div class="panel">
      <div class="bar"><select id="dsec" aria-label="Deneme">${secenekler(adaylar.map(x => [x.id, `${x.ad} (${(DURUM[x.durum] || [x.durum])[0]})`]), d.id)}</select><span class="small muted">${n} soru · ${esc(YONTEMLER[d.yontem] || "")}</span></div>
      <p class="small muted">Optik formun fotoğrafını çekin, okunanı kontrol edip onaylayın; yanlış ve boşlar deftere düşer.</p>
      <div class="scroll"><table class="optik-liste"><thead><tr><th>Öğrenci</th><th>Durum</th><th></th></tr></thead><tbody>${satirlar || `<tr><td colspan="3">${bos("Öğrenci yok.")}</td></tr>`}</tbody></table></div>
      <p class="small">${cevaplar.length}/${ogrenciler.length} öğrencinin cevabı geldi${cevaplar.length ? ` · sınıf ortalaması <b>${f1(cevaplar.reduce((a, c) => a + (c.toplam_net || 0), 0) / cevaplar.length)}</b> net` : ""}.</p>
    </div>
    ${!sec && cevaplar.some(c => c.onayli) ? `<div id="basariYer"></div>` : ""}
    ${sec ? `<div class="panel" id="okumaPanel"><div class="bar"><h2>${esc(sec.ad)} · ${esc(d.ad)}</h2><button class="btn ghost sm" id="kapat">Kapat</button></div><div id="okumaGovde"></div></div>` : ""}`;

  const by = $("#basariYer", el); if (by) basariKoy(by, ctx, { deneme: d });
  $("#dsec", el).onchange = e => yonlen("optik", { id: e.target.value });
  const ac = (id, mod) => {
    const c = cevaplar.find(x => x.ogrenci_id === id);
    Object.assign(O, { ogr: id, mod, cevaplar: mod === "elle" ? (c ? { ...c.cevaplar } : {}) : null, guven: null, uyarilar: [] });
    tekrar().then(() => { const p = $("#okumaPanel", el); if (p) p.scrollIntoView({ behavior: "smooth", block: "start" }); });
  };
  $$("[data-oku]", el).forEach(b => b.onclick = () => ac(b.dataset.oku, "kamera"));
  $$("[data-elle]", el).forEach(b => b.onclick = () => ac(b.dataset.elle, "elle"));
  const kp = $("#kapat", el); if (kp) kp.onclick = () => { O.ogr = null; tekrar(); };
  if (sec) okumaCiz($("#okumaGovde", el), ctx, d, sec, ogrenciler, tekrar);
}

function okumaCiz(kap, ctx, d, o, ogrenciler, tekrar) {
  const n = d.sorular.length;
  if (O.mod === "kamera" && !O.cevaplar) {
    kap.innerHTML = `<div class="row-gap"><span class="btn filebtn">${simgeYazi("kamera")}Optiğin fotoğrafını çek<input type="file" id="foto" accept="image/*" capture="environment"></span><span class="btn ghost filebtn">Dosyadan seç<input type="file" id="dosya" accept="image/*"></span><button class="btn ghost" id="elleGec">Elle gir</button></div>
      <p class="small muted">Kâğıt düz ve aydınlık yerde, dört köşe karesi görünsün. Fotoğraf saklanmaz, yalnız cevaplar kaydedilir.</p><div id="okuDurum"></div>`;
    const oku = async f => {
      if (!f) return;
      const durum = $("#okuDurum", kap); durum.innerHTML = yukleniyor("Optik okunuyor…");
      const omr = await omrYukle();
      if (!omr) { durum.innerHTML = `<div class="note">Optik okuma aracı henüz hazır değil. Cevapları elle girebilirsiniz.</div>`; return; }
      try {
        const r = await omr.oku(f, { soruSayisi: n });
        const cev = {}; for (let i = 1; i <= n; i++) cev[i] = r.cevaplar[i] ?? r.cevaplar[String(i)] ?? null;
        const uy = [...(r.uyarilar || [])];
        if (r.kod) {
          const beklenen = formKodu(d, o);
          if (r.kod.deneme && r.kod.deneme !== beklenen.deneme) uy.push("Bu form başka bir denemeye ait görünüyor.");
          if (r.kod.ogrenci && r.kod.ogrenci !== beklenen.ogrenci) { const asil = ogrenciler.find(x => formKodu(d, x).ogrenci === r.kod.ogrenci); uy.push(asil ? `Bu form ${asil.ad} adına basılmış görünüyor. Doğru öğrenciyi seçtiğinizden emin olun.` : "Form kodu bu öğrenciyle uyuşmuyor."); }
        }
        Object.assign(O, { cevaplar: cev, guven: r.guven || {}, uyarilar: uy, onayli: new Set() });
        okumaCiz(kap, ctx, d, o, ogrenciler, tekrar);
      } catch (err) {
        console.warn(err);
        durum.innerHTML = `<div class="note">${esc(err.message || "Optik okunamadı.")} Yeniden çekin ya da elle girin.</div>`;
      }
    };
    $("#foto", kap).onchange = e => oku(e.target.files[0]);
    $("#dosya", kap).onchange = e => oku(e.target.files[0]);
    $("#elleGec", kap).onclick = () => { O.mod = "elle"; O.cevaplar = {}; okumaCiz(kap, ctx, d, o, ogrenciler, tekrar); };
    return;
  }
  // Düzenlenebilir balon ızgarası
  const cev = O.cevaplar || (O.cevaplar = {});
  const dusuk = no => tamOkunmadi(O, cev, no);
  const eksik = () => d.sorular.map(s => s.no).filter(dusuk);
  const eksikCiz = () => { const k = $("#eksikOkuma", kap); if (!k) return; k.innerHTML = O.mod === "kamera" ? eksikOkumaHtml(eksik(), no => "Soru " + no) : ""; eksikOkumaBagla(kap); };
  const sonuc = () => { const r = denemeSonucu(d, cev); return `<b>${r.d}</b> doğru · <b>${r.y}</b> yanlış · <b>${r.b}</b> boş = <b>${f1(r.toplam_net)} net</b> · ${r.y + r.b} soru defterine düşecek`; };
  kap.innerHTML = `${O.uyarilar.length ? `<div class="note">${O.uyarilar.map(esc).join("<br>")}</div>` : ""}
    ${O.mod === "kamera" ? `<p class="small"><b>Okunan cevaplar.</b> Yanlış okunan varsa düzeltin. Turuncu çerçeveli “?” sorular tam okunamadı.</p>` : `<p class="small"><b>Elle giriş.</b> Optikteki şıkları işaretleyin.</p>`}
    <div id="eksikOkuma"></div>
    <div class="bubbles two hoca-izgara">${d.sorular.map(s => { const v = cev[s.no] ?? null; return `<div class="brow${dusuk(s.no) ? " dusuk" : ""}${v === "*" ? " cift" : ""}" data-row="${s.no}" ${v === "*" ? `title="Çift işaret: yanlış sayılır, doğru şıkkı seçin"` : ""}><span class="no">${s.no}</span><div class="opts">${SIKLAR.map(x => `<button class="opt" data-no="${s.no}" data-o="${x}" aria-pressed="${v === x}" aria-label="Soru ${s.no} ${x}">${x}</button>`).join("")}<button class="opt blank" data-no="${s.no}" data-o="" aria-pressed="${!v}">Boş</button></div></div>`; }).join("")}</div>
    ${d.sorular.some(s => cev[s.no] === "*") ? `<p class="small"><span class="cift-ornek">Kırmızı numara</span>: çift işaretli soru. Doğru şıkkı seçmezseniz yanlış sayılır.</p>` : ""}
    <p class="small" id="ozet">${sonuc()}</p>
    <div class="row-gap"><button class="btn good" id="onay">Onayla ve gönder</button>${O.mod === "kamera" ? `<button class="btn ghost" id="yeniden">Yeniden çek</button>` : ""}</div>`;
  $$("button[data-no]", kap).forEach(b => b.onclick = () => {
    const no = b.dataset.no; cev[no] = b.dataset.o || null;
    $$(`button[data-no="${no}"]`, kap).forEach(x => x.setAttribute("aria-pressed", String((x.dataset.o || null) === cev[no])));
    const row = $(`[data-row="${no}"]`, kap); if (row) { row.classList.remove("dusuk", "cift"); row.removeAttribute("title"); }
    if (O.guven) O.guven[no] = 1;
    (O.onayli || (O.onayli = new Set())).add(String(no));
    $("#ozet", kap).innerHTML = sonuc(); eksikCiz();
  });
  eksikCiz();
  const yd = $("#yeniden", kap); if (yd) yd.onclick = () => { O.cevaplar = null; O.guven = null; O.uyarilar = []; okumaCiz(kap, ctx, d, o, ogrenciler, tekrar); };
  $("#onay", kap).onclick = async e => {
    const ek = eksik();
    if (ek.length) { toast(`Önce tam okunamayan ${ek.length} soruyu düzeltin (turuncu).`, 3500); satiraGit(kap, ek[0]); return; }
    if (Object.values(cev).includes("*") && !await onayla("Bazı sorularda çift işaret var; bunlar yanlış sayılacak. Devam edilsin mi?", "Devam")) return;
    e.target.disabled = true;
    try {
      const temiz = {}; for (const s of d.sorular) temiz[s.no] = cev[s.no] || null;
      const r = await ctx.api.cevapKaydet({ deneme_id: d.id, ogrenci_id: o.id, cevaplar: temiz, kaynak: "kamera", onayli: true });
      const s = denemeSonucu(d, temiz);
      toast(`${o.ad}: ${f1(r.toplam_net)} net. ${s.y + s.b} soru defterine düştü.`, 4000);
      Object.assign(O, { ogr: null, mod: null, cevaplar: null, guven: null, uyarilar: [] });
      tekrar();
    } catch (err) { toast(err.message); e.target.disabled = false; }
  };
}
