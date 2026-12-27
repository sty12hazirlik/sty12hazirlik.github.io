// Uygulamada oluşturulan kâğıt denemenin (plan.cozum = "optik") optik formu ve okunması.
// Form: lib/omr.js (Denemeler'deki optik formla aynı düzen); numara = denemedeki soru sırası (kitapçıkla aynı).
// Okunan cevaplar hoca onayıyla öğrenci adına teslim edilir (api.odevTeslimHoca, migration 0027):
// net, karne ("Uygulama denemesi") ve defter öğrencinin kendi teslimindeki gibi işler. Yeniden okutulabilir.
import { simgeYazi } from "../core/simge.js";
import { esc, dersAdi, SIKLAR } from "../core/util.js";
import { toast, bos, pill, yukleniyor, $, $$ } from "../core/ui.js";
import { adres } from "../core/router.js";
import { pdfYap, indir, testGruplari } from "../lib/kitapcik.js";
import { sinifVerisi, tamOkunmadi, eksikOkumaHtml, eksikOkumaBagla, satiraGit } from "./ortak.js";
import { omrYukle, formKodu } from "./denemeler.js";

const EN_COK = 150; // optik formdaki en çok soru
// Formdaki bölümler: kitapçıktaki testler (numara her testte kitapçıktaki gibi)
const formBolumleri = o => testGruplari(o, "Sorular").map(g => ({ ad: g.ad, n: g.ids.length, ilk: g.ilkNo }));
// İki kişilik sayfa (plan.optik_duzen = "ikili", 20 Aralık'tan sonraki denemeler): yarım sayfa düzeni çizimde de okumada da
const ikiliMi = (o, omr, bolumler) => !!(o.plan && o.plan.optik_duzen === "ikili" && omr.ikiliSigar && omr.ikiliSigar(bolumler));
const dosyaAdi = o => o.ad.toLocaleLowerCase("tr-TR").replace(/[^a-z0-9çğıöşü]+/gi, "-").replace(/^-|-$/g, "");

// Her öğrenciye adlı optik form (okuturken yanlış öğrenci seçilirse uyarır)
export async function optikFormIndir(o, ogrenciler) {
  const n = (o.soru_idler || []).length;
  if (n > EN_COK) throw new Error(`Optik formda en çok ${EN_COK} soru olur; bu denemede ${n} soru var.`);
  const omr = await omrYukle();
  if (!omr) throw new Error("Optik form aracı henüz hazır değil.");
  const baslik = "STY 12 Hazırlık · Cevap Kâğıdı", bolumler = formBolumleri(o), ikili = ikiliMi(o, omr, bolumler);
  const ciz = x => omr.formCiz({ soruSayisi: n, bolumler, ikili, olcek: 2, baslik, denemeAdi: o.ad, ogrenciAdi: x ? x.ad : "", kod: formKodu(o, x || null) });
  if (ikili) {
    // Bir yatay A4'te iki öğrenci; tek sayıda öğrencide son sayfanın sağına adsız (boş) form
    const l = ogrenciler.length ? ogrenciler : [null, null], sayfalar = [];
    for (let i = 0; i < l.length; i += 2) sayfalar.push(omr.ikiliSayfa(ciz(l[i]), ciz(i + 1 < l.length ? l[i + 1] : null)));
    await indir(pdfYap(sayfalar, { yatay: true }), `optik-${dosyaAdi(o)}.pdf`);
    toast(`Optik form indi (${sayfalar.length} sayfa, sayfada iki öğrenci). Yatay A4'e gerçek boyutta yazdırın, ortadan kesip dağıtın.`, 6000);
    return;
  }
  const blob = ogrenciler.length
    ? pdfYap(ogrenciler.map(x => ciz(x)))
    : omr.formPdf({ soruSayisi: n, bolumler, baslik, denemeAdi: o.ad, kod: formKodu(o, null) });
  await indir(blob, `optik-${dosyaAdi(o)}.pdf`);
  toast(`Optik form indi (${ogrenciler.length || 1} sayfa). A4'e ölçeklemeden (gerçek boyut) yazdırın.`, 5000);
}

const O = { odev: null, ogr: null, mod: null, cevaplar: null, guven: null, uyarilar: [] };

export async function odevOptikEkrani(el, params, ctx) {
  const { api } = ctx;
  const o = await api.odev(params.id);
  if (!ctx.gecerli()) return;
  const geri = `<a class="btn ghost sm" href="${adres("odev-detay", { id: params.id })}">‹ Deneme</a>`;
  if (!o) { el.innerHTML = `<div class="sayfa-baslik">${geri}</div><div class="panel">${bos("Deneme bulunamadı.")}</div>`; return; }
  const idler = o.soru_idler || [], n = idler.length;
  const [V, satirlar, sorular, anahtar] = await Promise.all([sinifVerisi(api), api.odevOgrencileri({ odev_id: o.id }), api.sorular({ idler }), api.soruAnahtari(idler)]);
  if (!ctx.gecerli()) return;
  if (O.odev !== o.id) Object.assign(O, { odev: o.id, ogr: null, mod: null, cevaplar: null, guven: null, uyarilar: [] });
  const sm = Object.fromEntries(sorular.map(s => [s.id, s]));
  const ogrenciler = satirlar.map(s => V.ogrenciler.find(x => x.id === s.ogrenci_id)).filter(Boolean).sort((a, b) => a.ad.localeCompare(b.ad, "tr"));
  const satirOf = id => satirlar.find(s => s.ogrenci_id === id);
  const tekrar = () => odevOptikEkrani(el, params, ctx);
  const teslimli = satirlar.filter(s => s.teslim);
  const net = s => (s.dogru || 0) - (s.yanlis || 0) / 4;
  const sec = ogrenciler.find(x => x.id === O.ogr);
  el.innerHTML = `<div class="sayfa-baslik"><div class="row-gap">${geri}<h1>Optik oku</h1></div></div>
    <div class="panel">
      <div class="bar"><b>${esc(o.ad)}</b><span class="small muted">${n} soru</span></div>
      <p class="small muted">Formun fotoğrafını çekin, okunanı kontrol edip onaylayın. Sonuç öğrencinin karnesine, yanlış ve boşları defterine düşer. Fotoğraf saklanmaz.</p>
      <div class="row-gap"><button class="btn ghost sm" id="formIndir">${simgeYazi("yazici")}Optik form PDF</button></div>
      <div class="scroll"><table class="optik-liste"><thead><tr><th>Öğrenci</th><th>Durum</th><th></th></tr></thead><tbody>${ogrenciler.map(x => {
        const s = satirOf(x.id);
        return `<tr${O.ogr === x.id ? ` class="secili"` : ""}><td><b>${esc(x.ad)}</b></td>
          <td>${s && s.teslim ? pill(`${s.dogru || 0} D · ${s.yanlis || 0} Y · ${s.bos || 0} B · ${(Math.round(net(s) * 100) / 100).toLocaleString("tr-TR")} net`, "g") : pill("Bekliyor", "m")}</td>
          <td class="islem"><button class="btn sm" data-oku="${x.id}">${s && s.teslim ? "Yeniden okut" : "Optiği okut"}</button> <button class="btn ghost sm" data-elle="${x.id}">${s && s.teslim ? "Düzelt" : "Elle gir"}</button></td></tr>`;
      }).join("") || `<tr><td colspan="3">${bos("Bu denemede öğrenci yok.")}</td></tr>`}</tbody></table></div>
      <p class="small">${teslimli.length}/${satirlar.length} öğrencinin sonucu girildi${teslimli.length ? ` · sınıf ortalaması <b>${(Math.round(teslimli.reduce((a, s) => a + net(s), 0) / teslimli.length * 100) / 100).toLocaleString("tr-TR")}</b> net` : ""}.</p>
    </div>
    ${sec ? `<div class="panel" id="okumaPanel"><div class="bar"><h2>${esc(sec.ad)}</h2><button class="btn ghost sm" id="kapat">Kapat</button></div><div id="okumaGovde"></div></div>` : ""}`;

  $("#formIndir", el).onclick = async e => { e.target.disabled = true; try { await optikFormIndir(o, ogrenciler); } catch (err) { toast(err.message); } e.target.disabled = false; };
  const ac = (id, mod) => {
    const s = satirOf(id);
    const eski = {}; if (mod === "elle" && s && s.cevaplar) idler.forEach((sid, i) => { if (s.cevaplar[sid]) eski[i + 1] = s.cevaplar[sid]; });
    Object.assign(O, { ogr: id, mod, cevaplar: mod === "elle" ? eski : null, guven: null, uyarilar: [] });
    tekrar().then(() => { const p = $("#okumaPanel", el); if (p) p.scrollIntoView({ behavior: "smooth", block: "start" }); });
  };
  $$("[data-oku]", el).forEach(b => b.onclick = () => ac(b.dataset.oku, "kamera"));
  $$("[data-elle]", el).forEach(b => b.onclick = () => ac(b.dataset.elle, "elle"));
  const kp = $("#kapat", el); if (kp) kp.onclick = () => { O.ogr = null; tekrar(); };
  if (sec) okumaCiz($("#okumaGovde", el), ctx, { o, idler, sm, anahtar, ogrenciler, sec, tekrar });
}

function okumaCiz(kap, ctx, v) {
  const { o, idler, sm, anahtar, ogrenciler, sec, tekrar } = v, n = idler.length;
  if (O.mod === "kamera" && !O.cevaplar) {
    kap.innerHTML = `<div class="row-gap"><span class="btn filebtn">${simgeYazi("kamera")}Optiğin fotoğrafını çek<input type="file" id="foto" accept="image/*" capture="environment"></span><span class="btn ghost filebtn">Dosyadan seç<input type="file" id="dosya" accept="image/*"></span><button class="btn ghost" id="elleGec">Elle gir</button></div>
      <p class="small muted">Kâğıt düz ve aydınlık yerde, dört köşe karesi görünsün.${o.plan && o.plan.optik_duzen === "ikili" ? " İki kişilik sayfayı önce ortadan kesin; fotoğrafta tek öğrencinin formu olsun." : ""}</p><div id="okuDurum"></div>`;
    const oku = async f => {
      if (!f) return;
      const durum = $("#okuDurum", kap); durum.innerHTML = yukleniyor("Optik okunuyor…");
      const omr = await omrYukle();
      if (!omr) { durum.innerHTML = `<div class="note">Optik okuma aracı henüz hazır değil. Cevapları elle girebilirsiniz.</div>`; return; }
      try {
        const bolumler = formBolumleri(o);
        const r = await omr.oku(f, { soruSayisi: n, bolumler, ikili: ikiliMi(o, omr, bolumler) });
        const cev = {}; for (let i = 1; i <= n; i++) cev[i] = r.cevaplar[i] ?? r.cevaplar[String(i)] ?? null;
        const uy = [...(r.uyarilar || [])];
        if (r.kod) {
          const bek = formKodu(o, sec);
          if (r.kod.deneme && r.kod.deneme !== bek.deneme) uy.push("Bu form başka bir denemeye ait görünüyor.");
          if (r.kod.ogrenci && r.kod.ogrenci !== bek.ogrenci) {
            const asil = ogrenciler.find(x => formKodu(o, x).ogrenci === r.kod.ogrenci);
            uy.push(asil ? `Bu form ${asil.ad} adına basılmış görünüyor. Doğru öğrenciyi seçtiğinizden emin olun.` : "Bu form başka bir öğrenci adına basılmış görünüyor.");
          }
        }
        Object.assign(O, { cevaplar: cev, guven: r.guven || {}, uyarilar: uy, onayli: new Set() });
        okumaCiz(kap, ctx, v);
      } catch (err) {
        console.warn(err);
        durum.innerHTML = `<div class="note">${esc(err.message || "Optik okunamadı.")} Yeniden çekin ya da elle girin.</div>`;
      }
    };
    $("#foto", kap).onchange = e => oku(e.target.files[0]);
    $("#dosya", kap).onchange = e => oku(e.target.files[0]);
    $("#elleGec", kap).onclick = () => { O.mod = "elle"; O.cevaplar = {}; okumaCiz(kap, ctx, v); };
    return;
  }
  const cev = O.cevaplar || (O.cevaplar = {});
  const dusuk = no => tamOkunmadi(O, cev, no);
  const eksik = () => idler.map((_, i) => i + 1).filter(dusuk);
  const tg = testGruplari(o, "Sorular"), etiket = new Map(), testOf = new Map();
  tg.forEach(g => g.ids.forEach((id, i) => { etiket.set(id, g.ilkNo + i); testOf.set(id, g.ad); }));
  const bolumAd = id => testOf.get(id) || dersAdi(sm[id] && sm[id].ders);
  const soruAdi = no => { const id = idler[no - 1], b = bolumAd(id), k = etiket.get(id) || no; return !b || b === "Sorular" ? `Soru ${k}` : `${b} ${k}`; };
  const eksikCiz = () => { const k = $("#eksikOkuma", kap); if (!k) return; k.innerHTML = O.mod === "kamera" ? eksikOkumaHtml(eksik(), soruAdi) : ""; eksikOkumaBagla(kap); };
  const sonuc = () => {
    let d = 0, y = 0, b = 0;
    idler.forEach((id, i) => { const a = anahtar[id], c = cev[i + 1]; if (!a) return; if (!c) b++; else if (c === a) d++; else y++; });
    return `<b>${d}</b> doğru · <b>${y}</b> yanlış · <b>${b}</b> boş = <b>${(Math.round((d - y / 4) * 100) / 100).toLocaleString("tr-TR")} net</b> · ${y + b} soru defterine düşecek`;
  };
  // Bölüm başlıklarıyla balon ızgarası (numara = kitapçıktaki numara)
  let html = "", son = null;
  idler.forEach((id, i) => {
    const no = i + 1, bd = bolumAd(id), sk = SIKLAR.slice(0, Math.max(2, Math.min(5, (sm[id] && sm[id].secenek) || 5)));
    if (bd !== son) { if (son !== null) html += `</div>`; html += `<h3 class="ders-bas">${esc(bd)}</h3><div class="bubbles two hoca-izgara">`; son = bd; }
    const c = cev[no] ?? null;
    html += `<div class="brow${dusuk(no) ? " dusuk" : ""}${c === "*" ? " cift" : ""}" data-row="${no}"><span class="no">${etiket.get(id) || no}</span><div class="opts">${sk.map(x => `<button type="button" class="opt" data-no="${no}" data-o="${x}" aria-pressed="${c === x}" aria-label="Soru ${no} ${x}">${x}</button>`).join("")}<button type="button" class="opt blank" data-no="${no}" data-o="" aria-pressed="${!c}" aria-label="Soru ${no} boş">–</button></div></div>`;
  });
  if (son !== null) html += `</div>`;
  kap.innerHTML = `${O.uyarilar.length ? `<div class="note">${O.uyarilar.map(esc).join("<br>")}</div>` : ""}
    ${O.mod === "kamera" ? `<p class="small"><b>Okunan cevaplar.</b> Yanlış okunan varsa düzeltin. Turuncu çerçeveli “?” sorular tam okunamadı.</p>` : `<p class="small"><b>Elle giriş.</b> Optikteki şıkları işaretleyin; boş bırakılan soru boş sayılır.</p>`}
    <div id="eksikOkuma"></div>
    ${html}
    <p class="small" id="ozet">${sonuc()}</p>
    <div class="row-gap"><button class="btn good" id="onay">Onayla ve kaydet</button>${O.mod === "kamera" ? `<button class="btn ghost" id="yeniden">Yeniden çek</button>` : ""}</div>`;
  $$("button[data-no]", kap).forEach(b => b.onclick = () => {
    const no = b.dataset.no; cev[no] = b.dataset.o || null;
    $$(`button[data-no="${no}"]`, kap).forEach(x => x.setAttribute("aria-pressed", String((x.dataset.o || null) === cev[no])));
    (O.onayli || (O.onayli = new Set())).add(String(no));
    const row = $(`[data-row="${no}"]`, kap); if (row) row.classList.remove("dusuk", "cift");
    $("#ozet", kap).innerHTML = sonuc(); eksikCiz();
  });
  eksikCiz();
  const yc = $("#yeniden", kap); if (yc) yc.onclick = () => { O.cevaplar = null; okumaCiz(kap, ctx, v); };
  $("#onay", kap).onclick = async e => {
    const ek = eksik();
    if (ek.length) { toast(`Önce tam okunamayan ${ek.length} soruyu düzeltin (turuncu).`, 3500); satiraGit(kap, ek[0]); return; }
    e.target.disabled = true;
    const gonder = {}; idler.forEach((id, i) => { const c = cev[i + 1]; gonder[id] = c && c !== "*" ? c : null; });
    try {
      await ctx.api.odevTeslimHoca(o.id, sec.id, gonder);
      toast(`${sec.ad}: sonuç kaydedildi.`);
      const sira = ogrenciler.findIndex(x => x.id === sec.id);
      Object.assign(O, { ogr: null, mod: null, cevaplar: null, guven: null, uyarilar: [] });
      await tekrar();
      void sira;
    } catch (err) { toast(err.message, 4500); e.target.disabled = false; }
  };
}
