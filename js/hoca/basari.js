// Sınıfın başarı listesi ve öğrenci karneleri (12h-v82; hoca, 26 Aralık: "her denemede sınıfın başarı listesini ben
// göreyim, pdf olarak da indirebileyim"). Bir denemenin sonuç sayfasında durur: uygulama/kâğıt/KTS (odev-detay),
// hocanın kâğıt denemesi (optik) ve yayın denemeleri. Sıralama yalnız hoca ve mesulde; öğrenci grup ortalamasını görür.
import { esc, trTarih } from "../core/util.js";
import { kazanimBasarisi } from "../core/net.js";
import { sonucVerisi, sonucKayitlari } from "../core/sonuclar.js";
import { soruBilgileri } from "../core/etkinlik.js";
import { ekVeri } from "../core/analiz.js";
import { toast, pencere, yukleniyor, $, $$ } from "../core/ui.js";
import { jspdfYukle, indir, onizlemeler } from "../lib/kitapcik.js";
import { basariListesi, karneKur, grupToplami, farkHtml, f2 } from "../lib/denemeKarnesi.js";
import { kazanimSozlugu, tytGrubu, denemeAnalizi, odevAnalizi } from "../ogrenci/ortak.js";
import { tabloEtiketle, sinifOdeviAlir } from "./ortak.js";

const pdfModulu = () => import("../lib/karnePdf.js");

// kap: panelin duracağı yer · sec: {odev} | {deneme} | {dis: [yayın denemesi kayıtları]} (hepsi aynı oturum ve tür)
export async function basariKoy(kap, ctx, sec) {
  const { api } = ctx;
  kap.innerHTML = `<div class="panel">${yukleniyor("Başarı listesi hazırlanıyor…")}</div>`;
  try {
    const [ogr, S] = await Promise.all([api.kullanicilar({ rol: "ogrenci" }), sonucVerisi(api)]);
    const bilgi = await soruBilgileri(api, []);
    if (!ctx.gecerli()) return;
    // Bu denemenin kayıtları tek kaynaktan kurulur: ikizi (kâğıt + yayın) olduğu için seriden düşen de listede kalsın
    const kay = sonucKayitlari(sec.odev ? { odevler: [{ ...sec.odev, tur: "deneme" }], odevSatir: S.odevSatir, sorular: bilgi }
      : sec.deneme ? { denemeler: [sec.deneme], cevaplar: S.cevaplar } : { dis: sec.dis });
    const om = Object.fromEntries(ogr.map(o => [o.id, o])), L = basariListesi(kay, S.kayitlar, om, bilgi);
    if (!L.satir.length) { kap.innerHTML = ""; return; }
    const k0 = L.satir[0].k, var_ = new Set(L.satir.map(r => r.o.id));
    const beklenen = sec.odev ? S.odevSatir.filter(s => s.odev_id === sec.odev.id).map(s => om[s.ogrenci_id]) : ogr.filter(o => o.aktif !== false && sinifOdeviAlir(o) && !(k0.tur === "ayt-say" && o.alan !== "SAY") && !(k0.tur === "ayt-ea" && o.alan !== "EA"));
    const oturum = { ad: k0.ad, tarih: sec.odev ? sec.odev.baslangic || String(sec.odev.olusturma || k0.tarih).slice(0, 10) : k0.tarih, soru: k0.soru, girmeyen: beklenen.filter(o => o && !var_.has(o.id)).map(o => o.ad).sort((a, b) => a.localeCompare(b, "tr")) };
    ciz(kap, ctx, { L, oturum, kay, S, bilgi });
  } catch (e) { console.warn(e); if (ctx.gecerli()) kap.innerHTML = `<div class="panel"><p class="muted">Başarı listesi hazırlanamadı: ${esc(e.message || e)}</p></div>`; }
}

function ciz(kap, ctx, v) {
  const { L, oturum } = v, sayi = x => x == null ? "–" : f2(x), farkVar = L.satir.some(r => r.fark != null);
  kap.innerHTML = `<section class="panel basari"><div class="bar"><h2>Sınıfın başarı listesi</h2><div class="row-gap"><button type="button" class="btn sm" data-liste-pdf>Listeyi PDF indir</button><button type="button" class="btn ghost sm" data-karneler>Bütün karneleri PDF indir</button></div></div>
    <p class="small muted">${L.satir.length} öğrenci · ortalama <b>${f2(L.ort.net)}</b> net · en yüksek ${f2(L.satir[0].net)}${farkVar ? " · ▲▼ geçen denemeye göre" : ""}</p>
    <div class="scroll"><table class="kart-tablo"><thead><tr><th>Öğrenci</th><th class="num">Net</th>${farkVar ? `<th class="num">Fark</th>` : ""}${L.dersler.map(d => `<th class="num">${esc(d)}</th>`).join("")}<th class="num">D</th><th class="num">Y</th><th class="num">B</th><th class="num" aria-label="Karne"></th></tr></thead><tbody>
    ${L.satir.map((r, i) => `<tr><td>${r.sira}. <b>${esc(r.o.ad)}</b></td><td class="num"><b>${f2(r.net)}</b></td>${farkVar ? `<td class="num">${farkHtml(r.fark) || "–"}</td>` : ""}${L.dersler.map(d => `<td class="num">${r.ders[d] ? f2(r.ders[d].net) : "–"}</td>`).join("")}<td class="num">${r.d ?? "–"}</td><td class="num">${r.y ?? "–"}</td><td class="num">${r.b ?? "–"}</td><td class="num">${r.b == null ? "" : `<button type="button" class="btn ghost sm" data-karne="${i}" aria-label="${esc(r.o.ad)} karnesi">Karne</button>`}</td></tr>`).join("")}
    <tr class="toplam"><td><b>Ortalama</b></td><td class="num"><b>${f2(L.ort.net)}</b></td>${farkVar ? "<td></td>" : ""}${L.dersler.map(d => `<td class="num">${sayi(L.ort.ders[d])}</td>`).join("")}<td class="num">${sayi(L.ort.d)}</td><td class="num">${sayi(L.ort.y)}</td><td class="num">${sayi(L.ort.b)}</td><td></td></tr></tbody></table></div>
    ${oturum.girmeyen.length ? `<p class="small muted">Sonucu olmayan: ${oturum.girmeyen.map(esc).join(", ")}</p>` : ""}</section>`;
  tabloEtiketle(kap);
  jspdfYukle().catch(() => {});
  const calistir = async (b, is) => { const t = b.textContent; b.disabled = true; b.textContent = "Hazırlanıyor…"; try { await is(b); } catch (e) { console.warn(e); toast("PDF hazırlanamadı: " + (e.message || e), 5000); } b.disabled = false; b.textContent = t; };
  $("[data-liste-pdf]", kap).onclick = e => calistir(e.currentTarget, async () => { const P = await pdfModulu(); await indir(P.akitPdf(P.basariSayfalari(L, oturum)), P.dosyaAdi("basari-listesi", oturum.ad, oturum.tarih)); });
  $("[data-karneler]", kap).onclick = e => calistir(e.currentTarget, async b => {
    const P = await pdfModulu(), kur = await karneHazirla(ctx, v), l = L.satir.filter(r => r.b != null); let i = 0;
    const hepsi = function* () { for (const r of l) { b.textContent = `Hazırlanıyor… ${++i}/${l.length}`; yield* P.karneSayfalari(kur(r)); } };
    await indir(P.akitPdf(hepsi()), P.dosyaAdi("karneler", oturum.ad, oturum.tarih)); toast(`${l.length} öğrencinin karnesi tek PDF'te.`);
  });
  $$("[data-karne]", kap).forEach(b => b.onclick = () => calistir(b, async () => {
    const P = await pdfModulu(), kur = await karneHazirla(ctx, v), r = L.satir[+b.dataset.karne], K = kur(r);
    try { await document.fonts.load("600 20px Inter"); } catch { /* Arial */ }
    const res = []; for (const p of P.karneSayfalari(K)) { res.push(onizlemeler([p], 900)[0]); p.width = p.height = 0; }
    pencere(`<div class="bar"><h2>${esc(r.o.ad)}</h2><div class="row-gap"><button type="button" class="btn sm" data-indir>PDF indir</button><button type="button" class="btn ghost sm" data-k>Kapat</button></div></div>
      <div class="rapor-onizleme">${res.map((s, i) => `<img src="${s}" alt="${esc(r.o.ad)} karnesi, sayfa ${i + 1}">`).join("")}</div>`, (p, kapat) => {
      $("[data-k]", p).onclick = kapat;
      $("[data-indir]", p).onclick = e => calistir(e.currentTarget, () => indir(P.akitPdf(P.karneSayfalari(K)), P.dosyaAdi("deneme-karnesi", r.o.ad, r.k.tarih)));
    });
  }));
}

// Karne için gereken geri kalan veri (defterdeki nedenler, bütün ödev/çalışma sonuçları) ilk istekte bir kez okunur
async function karneHazirla(ctx, v) {
  if (v.kur) return v.kur;
  const { api } = ctx, { kay, S, bilgi } = v;
  const [defter, ek, KZ, g, duzey] = await Promise.all([api.defter({}).catch(() => []), ekVeri(api).catch(() => []), kazanimSozlugu(api), tytGrubu(api), api.ayar("sinif_duzeyi").catch(() => null)]);
  const grup = grupToplami(kay, bilgi);
  return v.kur = ({ k, o }) => {
    const df = defter.filter(x => x.ogrenci_id === o.id);
    const neden = k.kaynak === "uygulama" ? odevAnalizi(df, k.odev, k.satir) : k.kaynak === "kagit" ? denemeAnalizi(df, k.deneme.id, k.cevap.cevaplar) : null;
    return karneKur({ k, kayitlar: S.kayitlar.filter(x => x.ogrenci_id === o.id), o, KZ, bilgi, grup, neden, sinif: Number(o.sinif) || Number(duzey) || 11,
      km: kazanimBasarisi(S.denemeler, S.cevaplar.filter(c => c.ogrenci_id === o.id && c.onayli), ek.filter(e => e.ogrenci_id === o.id)), tytGrup: g && (g.ogrenci_idler || []).includes(o.id) ? g.ad || "Proje" : null });
  };
}
