// Sınıf (öğrenci kartları) ve öğrenci detayı.
import { hocaOdevleri, serbestOzetHtml, cikmisOzetHtml } from "../lib/serbest.js";
import { esc, f1, bugun, gunEkle, trTarih, dersAdi, sirala, grupla, DURUMLAR, NEDENLER, OKUL_DERSLERI } from "../core/util.js";
import { kazanimBasarisi, kazanimDegisimi, degisimMetni, basariRengi, projeksiyon, dersOrtalamalari, yilOrtalamasi, obp } from "../core/net.js";
import { bos, pill, kutucuk, cizgiGrafik, cubuklar, bolumSekmeleri, pencere, toast, $, $$ } from "../core/ui.js";
import { yonlen, adres } from "../core/router.js";
import { sinifVerisi, sonuclar, netSerileri, defterSayac, buHaftaninDenemeleri, uyarilar, uyariPilleri, akis, turAdi, alanAdi, sayfaBaslik, yaklasanYazililar, secenekler, dikkatListesi, hedefMerdiveni,
  disSeri, disTurAdi, disYuzdelik, yuzdelikMetni, binlik, siraOku, netOku, tabloEtiketle, gruplariGetir } from "./ortak.js";

function disPaneli(seri, salt) {
  if (!seri.length) return "";
  const sat = r => `<tr><td><b>${esc(r.x.yayin || "–")}</b> <span class="small muted">${trTarih(r.x.tarih)}</span></td><td data-l="">${esc(disTurAdi(r.x.tur))}</td>
    <td class="num" data-l="Net"><b>${f1(r.net)}</b> ${netOku(r.netFark)}</td>
    <td class="num" data-l="Sıra">${r.x.siralama ? binlik(r.x.siralama) + " " + siraOku(r.sirFark) : "–"}${disYuzdelik(r.x) != null ? `<span class="small muted dis-yuzde">${yuzdelikMetni(disYuzdelik(r.x))}</span>` : ""}</td>
    <td class="num" data-l="Puan">${r.x.puan != null && r.x.puan !== "" ? f1(Number(r.x.puan)) : "–"}</td></tr>`;
  return `<div class="panel"><div class="bar"><h2>Yayın denemeleri</h2>${salt ? "" : `<a class="btn ghost sm" href="${adres("denemeler", { sekme: "yayin" })}">Tümü</a>`}</div>
    <div class="scroll"><table class="dis-tablo"><thead><tr><th>Yayın</th><th>Tür</th><th class="num">Net</th><th class="num">Sıralama</th><th class="num">Puan</th></tr></thead><tbody>${seri.slice(0, 8).map(sat).join("")}</tbody></table></div>
    <p class="small muted">▲▼: aynı türdeki bir önceki yayın denemesine göre. Sıralamada küçük sayı daha iyidir.</p></div>`;
}
import { konuGruplari, konuIlgili, konuDurumu, konuAnahtari, buAy } from "./yol.js";
import { DURUM_RENK, HAZIR, BLOKLAR, hedefDersler } from "../core/hedef.js";
import { tytHedef, denemeKalemleri, konuGelisimi, gelisimPaneli } from "../core/gelisim.js";
import { halka } from "../core/gorunum.js";
import { soruKazanimlari } from "../core/konuBasari.js";
import { netGrafigi, grafikDegerleri, turEnCok, kaynakEtiketi } from "../core/sonuclar.js";
import { kullanimOgrenciPaneli, gunlukPaneli } from "./kullanim.js";

// Yol haritası: ayı geçmiş konulardan öğrencide kırmızı/izlenmemiş olanların sayısı {ogrenci_id: n}
export async function yolGeride(api, V) {
  const plan = await api.konuPlan().catch(() => []);
  const cur = buAy();
  const gecmis = plan.filter(p => p.ay && p.ay < cur);
  if (!gecmis.length) return {};
  const kaz = await api.kazanimlar().catch(() => []);
  const gMap = Object.fromEntries(konuGruplari(kaz).map(g => [g.a, g]));
  const vadeli = gecmis.map(p => gMap[konuAnahtari(p.ders, Number(p.sinif), p.konu)]).filter(Boolean);
  const cev = V.cevaplar.filter(c => c.onayli !== false), out = {};
  for (const o of V.ogrenciler) {
    const l = vadeli.filter(g => konuIlgili(g, o.alan)); if (!l.length) continue;
    const km = kazanimBasarisi(V.denemeler, cev.filter(c => c.ogrenci_id === o.id), (V.ek || []).filter(e => e.ogrenci_id === o.id));
    const n = l.filter(g => ["b", "n"].includes(konuDurumu(g, km).renk)).length;
    if (n) out[o.id] = n;
  }
  return out;
}

function dikkatPaneli(liste, salt) {
  const dikkat = liste.filter(x => x.dikkat), temiz = liste.filter(x => !x.dikkat);
  const satir = ({ o, nedenler }) => `<div class="dikkat-satir">
      <div class="dikkat-ad"><b>${esc(o.ad)}</b> ${pill(o.alan || "–", "a")}</div>
      <div class="chips">${nedenler.map(x => pill(x.metin, x.renk)).join("")}</div>
      <div class="row-gap dikkat-is"><a class="btn sm" href="${adres("ogrenci", { id: o.id })}">Aç</a>${salt ? "" : `<a class="btn ghost sm" href="${adres("odev", { sekme: "odevler" })}">Zayıflığa göre ödev</a><a class="btn ghost sm" href="${adres("bildirim", { ogr: o.id })}">Bildirim</a>`}</div></div>`;
  return `<div class="panel"><div class="bar"><h2>Bu hafta dikkat</h2><span class="small muted">${dikkat.length ? dikkat.length + " öğrenci" : ""}</span></div>
    ${dikkat.length ? `<div class="dikkat-liste">${dikkat.map(satir).join("")}</div>` : `<p>Bu hafta dikkat isteyen öğrenci yok.</p>`}
    ${temiz.length && dikkat.length ? `<p class="small">Bu hafta sorunsuz: ${temiz.map(x => esc(x.o.ad)).join(", ")}</p>` : ""}</div>`;
}

// Hedef merdiveni tablosu (öğrenci detayı)
const HOCA_DURUM = { ileride: "İleride", planda: "Planda", geride: "Geride", "veri-yok": "Ölçülmedi" };
function hedefPaneli(o, V, salt) {
  const hm = hedefMerdiveni(o, V), h = hm.hedef;
  const hz = h.hazir && HAZIR.find(x => x.id === h.hazir);
  const ust = [h.bolum || (hz && hz.ad) || "", h.puan ? "≈" + h.puan + " puan" : "", h.obp ? "okul ort. " + h.obp : ""].filter(Boolean);
  if (!hm.varMi) return `<div class="panel"><div class="bar"><h2>Hedef</h2>${ust.length ? `<span class="small muted">${ust.map(esc).join(" · ")}</span>` : ""}</div>${bos("Ders ders net hedefi girilmemiş." + (salt ? "" : " Diğer → Hesaplar ve gruplar → Düzenle."))}</div>`;
  const sat = s => `<tr><td>${esc(s.ad)}</td><td class="num">${f1(s.simdi)}</td><td class="num">${f1(s.ara)}</td><td class="num"><b>${f1(s.hedef)}</b></td><td>${s.hedef == null ? "" : pill(HOCA_DURUM[s.durum], DURUM_RENK[s.durum])}</td></tr>`;
  return `<div class="panel"><div class="bar"><h2>Hedef</h2><span class="small">${esc(h.bolum || (hz && hz.ad) || "bölüm yazılmadı")}${h.puan ? " · ≈" + esc(h.puan) + " puan" : ""}${h.obp ? " · okul ort. " + esc(h.obp) : ""}</span></div>
    <div class="scroll"><table class="hedef-tablo kart-tablo"><thead><tr><th>Ders</th><th class="num">Şimdi</th><th class="num">Bu ay</th><th class="num">Hedef</th><th>Durum</th></tr></thead><tbody>${hm.satirlar.map(sat).join("")}</tbody></table></div>
    <p class="small muted">Şimdi: son 60 günün denemeleri. Bu ay: hedefe doğru bu ayın ara neti.</p></div>`;
}

// Öğrencinin kendi girdiği çalışma kayıtları: soru, doğru oranı, net (d − y/4)
function calToplam(l) {
  const t = { d: 0, y: 0, b: 0 };
  for (const c of l) { t.d += Number(c.dogru) || 0; t.y += Number(c.yanlis) || 0; t.b += Number(c.bos) || 0; }
  t.soru = t.d + t.y + t.b; t.oran = t.soru ? t.d / t.soru : null; t.net = t.d - t.y / 4;
  return t;
}
const calYuzde = o => o == null ? "–" : "%" + Math.round(o * 100);

function calismaPaneli(l) {
  const t7 = calToplam(l.filter(c => c.tarih >= gunEkle(bugun(), -6)));
  const s30 = l.filter(c => c.tarih >= gunEkle(bugun(), -29)), t30 = calToplam(s30);
  const dersler = sirala(Object.entries(grupla(s30, c => c.ders)).map(([ders, x]) => ({ ders, ...calToplam(x) })), "soru", true);
  const son = sirala(l, "tarih", true)[0];
  return `<div class="panel"><div class="bar"><h2>Çalışma (son 7 / 30 gün)</h2><span class="small muted">Öğrencinin kendi yazdığı</span></div>
    ${l.length ? `<div class="cal-ozet">
      ${kutucuk("Son 7 gün", t7.soru, t7.soru ? calYuzde(t7.oran) + " doğru" : "kayıt yok", "flat")}
      ${kutucuk("Son 30 gün", t30.soru, t30.soru ? calYuzde(t30.oran) + " doğru · net " + f1(t30.net) : "kayıt yok", "flat")}</div>
      ${dersler.length ? `<div class="scroll"><table class="kart-tablo"><thead><tr><th>Ders (30 gün)</th><th class="num">Soru</th><th class="num">Doğru</th><th class="num">Net</th></tr></thead><tbody>${dersler.map(r =>
        `<tr><td>${esc(dersAdi(r.ders))}</td><td class="num">${r.soru}</td><td class="num ${r.oran >= .75 ? "up" : r.oran < .5 ? "down" : ""}">${calYuzde(r.oran)}</td><td class="num">${f1(r.net)}</td></tr>`).join("")}</tbody></table></div>` : ""}
      ${son ? `<p class="small muted">Son kayıt: ${trTarih(son.tarih)} · ${esc(dersAdi(son.ders))}${son.konu ? " · " + esc(son.konu) : ""} · ${calToplam([son]).soru} soru</p>` : ""}`
      : bos("Son 60 günde çalışma kaydı yok.")}</div>`;
}

// Sınıf (hoca, 22 Aralık: "sınıfa giriyoruz çok fazla şey çıkıyor… sınıf sekmesi düzenlenmeli"). 12h-v73:
// Üstte sekmeler (TYT hazırlık grubu, 11. sınıf diğer, 10, 12); "Bu hafta dikkat" kapalı tek satır.
// TYT hazırlık sekmesi tek satırlık tablo: şimdi / hedef çubuğu, kalan net, gidiş, tek not (core/gelisim.js tytHedef).
// Diğer sekmeler eski kartlar (yalnız o sekmenin öğrencileri).
const SN = { sekme: "" };
export async function sinifEkrani(el, params, ctx) {
  const { api } = ctx;
  const [V, odevler, odevSatir, gruplar] = await Promise.all([
    sinifVerisi(api, ["denemeler", "cevaplar", "defter", "okul", "yazili", "calisma", "gunluk", "moral", "ek", "sonuclar"]),
    api.odevler().then(hocaOdevleri).catch(() => []), api.odevOgrencileri({}).catch(() => []), gruplariGetir(api),
  ]);
  if (!ctx.gecerli()) return;
  const yg = await yolGeride(api, V);
  if (!ctx.gecerli()) return;
  const grup = gruplar.find(g => /proje/i.test(g.ad)) || null;
  const gIds = new Set(grup ? grup.ogrenci_idler || [] : []);
  const sekmeler = [
    ["tyt", `TYT hazırlık`, V.ogrenciler.filter(o => gIds.has(o.id))],
    ["11", grup ? "11. sınıf diğer" : "11. sınıf", V.ogrenciler.filter(o => !gIds.has(o.id) && Number(o.sinif) === 11)],
    ["10", "10. sınıf", V.ogrenciler.filter(o => !gIds.has(o.id) && Number(o.sinif) === 10)],
    ["12", "12. sınıf", V.ogrenciler.filter(o => !gIds.has(o.id) && Number(o.sinif) === 12)],
    ["diger", "Diğer", V.ogrenciler.filter(o => !gIds.has(o.id) && ![10, 11, 12].includes(Number(o.sinif)))],
  ].filter(s => s[2].length);
  if (params.sekme && sekmeler.some(s => s[0] === params.sekme)) SN.sekme = params.sekme;
  if (!sekmeler.some(s => s[0] === SN.sekme)) SN.sekme = sekmeler.length ? sekmeler[0][0] : "";
  const sek = sekmeler.find(s => s[0] === SN.sekme);
  const liste = sek ? sek[2] : [];
  const ids = new Set(liste.map(o => o.id));
  const dikkat = dikkatListesi(V, { odevler, odevSatir, yolGeride: yg }).filter(x => ids.has(x.o.id));
  const dSay = dikkat.filter(x => x.dikkat).length;
  const buHafta = buHaftaninDenemeleri(V.denemeler);
  const bekleyen = buHafta.length ? liste.filter(o => !buHafta.every(d => V.cevaplar.some(x => x.deneme_id === d.id && x.ogrenci_id === o.id))).length : 0;
  const govde = !liste.length ? bos("Henüz öğrenci yok." + (ctx.salt ? "" : " Diğer → Hesaplar ve gruplar'dan hesap açın."))
    : SN.sekme === "tyt" ? tytListesi(liste, V, ctx.salt, dSay) : ogrenciListesi(liste, V, dikkat);
  el.innerHTML = sayfaBaslik("Öğrenciler", `<span class="small muted">${V.ogrenciler.length} öğrenci</span>`) + `
    <div class="chips sinif-sekme" role="group" aria-label="Öğrenci grubu">${sekmeler.map(([k, ad, l]) => `<button type="button" class="chip" data-ssekme="${k}" aria-pressed="${k === SN.sekme}">${esc(ad)} · ${l.length}</button>`).join("")}</div>
    ${SN.sekme === "tyt" ? govde : ""}
    ${liste.length ? `<details class="panel sinif-dikkat" id="dikkatKutu"><summary><span><b>${dSay ? `${dSay} öğrenci dikkat istiyor` : "Bu hafta dikkat isteyen öğrenci yok"}</b>${buHafta.length ? `<br><span class="small muted">Bu haftanın denemesine ${liste.length - bekleyen}/${liste.length} öğrenci girdi</span>` : ""}</span></summary>${dikkatPaneli(dikkat, ctx.salt)}</details>` : ""}
    ${SN.sekme === "tyt" ? "" : govde}`;
  const da = $("#dikkatAc", el); if (da) da.onclick = () => { const k = $("#dikkatKutu", el); k.open = true; k.scrollIntoView({ behavior: "smooth", block: "start" }); };
  $$("[data-ssekme]", el).forEach(b => b.onclick = () => { SN.sekme = b.dataset.ssekme; sinifEkrani(el, {}, ctx); });
  const hb = $("#hedefGir", el); if (hb) hb.onclick = () => hedefPenceresi(ctx, liste, () => sinifEkrani(el, {}, ctx));
}

// Son iki denemenin farkı
const farkHtml = d => d == null ? "" : d > 0.05 ? `<span class="up">▲ ${f1(d)}</span>` : d < -0.05 ? `<span class="down">▼ ${f1(-d)}</span>` : `<span class="muted">● aynı</span>`;

// TYT hazırlık (12h-v75): üstte lacivert özet (hedefe ortalama uzaklık), altında öğrenci başına kart: kaç net kaldı.
// En uzaktaki üstte; hedefi girilmeyenler sonda.
function tytListesi(liste, V, salt, dSay) {
  const S = sonuclar(V);
  const r = liste.map(o => ({ o, t: tytHedef(o, S.filter(k => k.ogrenci_id === o.id)), u: uyarilar(o, V)[0] }))
    .map(x => ({ ...x, oran: x.t.hedefOlc ? x.t.simdiOlc / x.t.hedefOlc : null }))
    .sort((a, b) => (a.t.hedef == null) - (b.t.hedef == null) || (a.oran ?? 2) - (b.oran ?? 2) || a.o.ad.localeCompare(b.o.ad, "tr"));
  const hedefsiz = r.filter(x => x.t.hedef == null).length, olc = r.filter(x => x.t.hedefOlc);
  const ort = olc.length ? olc.reduce((a, x) => a + x.t.kalan, 0) / olc.length : null;
  const kart = ({ o, t, u, oran }) => `<a class="panel uzak-kart" href="${adres("ogrenci", { id: o.id, sekme: "deneme" })}">
      <span class="uzak-sol"><b>${esc(o.ad)}</b>
        <span class="small muted">${t.hedef == null ? "Hedef girilmedi" + (t.son ? ` · son deneme ${f1(t.son.net)}` : "") : t.hedefOlc ? `${f1(t.simdiOlc)} / ${f1(t.hedefOlc)} net` : `Hedef ${f1(t.hedef)} · henüz deneme yok`} ${farkHtml(t.fark)}</span>
        ${t.hedefOlc && t.olcmeyen.length ? `<span class="small muted">${esc(t.olcmeyen.join(", "))} ölçülmedi</span>` : ""}
        ${u ? `<span>${pill(u.metin, u.renk)}</span>` : ""}</span>
      ${t.hedefOlc ? `<span class="uzak-sag"><b class="${oran < 0.6 ? "down" : oran >= 0.85 ? "up" : ""}">${f1(t.kalan)}</b><span class="small muted">net kaldı</span></span>` : ""}</a>`;
  return `<section class="lacivert"><div class="lac-ust"><span>${ort == null ? "TYT hazırlık" : "Hedefe ortalama uzaklık"}</span>${dSay ? `<button type="button" class="lac-dugme" id="dikkatAc">${dSay} öğrenci dikkat ›</button>` : ""}</div>
      <b class="buyuk">${ort == null ? "Hedef bekleniyor" : f1(ort) + " net"}</b>
      ${hedefsiz ? `<span>${hedefsiz} öğrencinin hedefi girilmemiş</span>` : ""}
      ${salt ? "" : `<button type="button" class="btn ${hedefsiz ? "sicak" : "lac-ikincil"} sm" id="hedefGir">${hedefsiz ? "Hedefleri gir" : "Hedefleri düzenle"}</button>`}</section>
    <div class="uzak-liste">${r.map(kart).join("")}</div>
    <details class="daha-ac"><summary>Bu sayılar nasıl hesaplanıyor?</summary><p class="small muted">Şimdiki net, son 60 günün denemelerinden, ders ders tam TYT ölçeğine çevrilir (yarım denemede 20 sorudan 15 doğru = 40 soruda 30). Yalnız ölçülen dersler sayılır. Kalan net ders ders hesaplanır: bir derste hedefi geçmek öteki dersin eksiğini kapatmaz. ▲▼ aynı türdeki son iki denemenin farkıdır. Kalan net, hedefin %60'ının altındaysa kırmızı, %85'inin üstündeyse yeşildir.</p></details>`;
}

// Hedef girme penceresi: öğrenci başına TYT net hedefi ve bölüm. TYT blokları soru sayısına göre bölünür; AYT hedefi korunur.
function hedefPenceresi(ctx, liste, sonra) {
  const tytToplam = d => ["tyt-tr", "tyt-sos", "tyt-mat", "tyt-fen"].reduce((t, k) => t + (d[k] || 0), 0);
  const ornek = HAZIR.filter(h => h.alan === "SAY").map(h => `${h.ad} ≈ ${Math.round(tytToplam(h.dersler))}`).join(" · ");
  pencere(`<h2>TYT hedefleri</h2>
    <p class="small muted">TYT 120 soru. Örnek: ${esc(ornek)}.</p>
    <form id="hf"><div class="scroll"><table class="hedef-gir"><thead><tr><th>Öğrenci</th><th class="num">TYT net</th><th>Bölüm (isteğe bağlı)</th></tr></thead><tbody>
    ${liste.map(o => { const d = hedefDersler(o.hedef, o.alan), t = ["tyt-tr", "tyt-sos", "tyt-mat", "tyt-fen"].some(k => d[k] != null) ? Math.round(tytToplam(d) * 10) / 10 : ""; return `<tr><td>${esc(o.ad)}</td>
      <td class="num"><input type="number" name="n_${esc(o.id)}" min="0" max="120" step="0.5" value="${t}" inputmode="decimal" aria-label="${esc(o.ad)} TYT net hedefi" style="width:6em"></td>
      <td><input type="text" name="b_${esc(o.id)}" value="${esc((o.hedef && o.hedef.bolum) || "")}" maxlength="60" aria-label="${esc(o.ad)} hedef bölüm"></td></tr>`; }).join("")}
    </tbody></table></div>
    <div class="row-gap sona"><button type="button" class="btn ghost" data-v>Vazgeç</button><button class="btn">Kaydet</button></div></form>`, (p, kapat) => {
    $$("[data-v]", p).forEach(b => b.onclick = kapat);
    $("#hf", p).onsubmit = async e => {
      e.preventDefault();
      const f = e.target, isler = [];
      for (const o of liste) {
        const ham = f[`n_${o.id}`].value.trim(), bolum = f[`b_${o.id}`].value.trim();
        const h = o.hedef || {}, d = { ...hedefDersler(h, o.alan) };
        const eskiT = ["tyt-tr", "tyt-sos", "tyt-mat", "tyt-fen"].some(k => d[k] != null) ? Math.round(tytToplam(d) * 10) / 10 : null;
        const yeniT = ham === "" ? null : Math.max(0, Math.min(120, Number(ham.replace(",", "."))));
        if (yeniT != null && isNaN(yeniT)) { toast(`${o.ad}: TYT hedefi sayı olmalı.`); return; }
        if (yeniT === eskiT && bolum === (h.bolum || "")) continue;
        for (const k of ["tyt-tr", "tyt-sos", "tyt-mat", "tyt-fen"]) { if (yeniT == null) delete d[k]; else d[k] = Math.round(yeniT * BLOKLAR[k].soru / 120 * 10) / 10; }
        isler.push(api => api.kullaniciKaydet({ id: o.id, hedef: { ...h, bolum, dersler: d, tyt_net: yeniT } }));
      }
      if (!isler.length) { kapat(); return; }
      try { for (const i of isler) await i(ctx.api); kapat(); toast(`${isler.length} öğrencinin hedefi kaydedildi.`); sonra(); } catch (err) { toast(err.message); }
    };
  });
}

// TYT hazırlık dışındaki sekmeler (12h-v75): öğrenci başına tek kart; son net ve en önemli not. Ayrıntı öğrenci kartında.
function ogrenciListesi(liste, V, dikkat) {
  const S = sonuclar(V), dikkatSira = new Map(dikkat.filter(x => x.dikkat).map((x, i) => [x.o.id, i]));
  const sirali = [...liste].sort((a, b) => (dikkatSira.get(a.id) ?? 1e6) - (dikkatSira.get(b.id) ?? 1e6) || a.ad.localeCompare(b.ad, "tr"));
  const kart = o => {
    const { son, fark } = tytHedef(o, S.filter(k => k.ogrenci_id === o.id)), u = uyarilar(o, V);
    return `<a class="panel uzak-kart" href="${adres("ogrenci", { id: o.id })}">
      <span class="uzak-sol"><b>${esc(o.ad)} ${o.alan ? pill(o.alan, "a") : ""}</b>
        <span class="small muted">${son ? `${esc(turAdi(son.tur))} · ${trTarih(son.tarih)} ${farkHtml(fark)}` : "Henüz deneme yok"}</span>
        ${u.length ? `<span>${pill(u[0].metin, u[0].renk)}${u.length > 1 ? " " + pill("+" + (u.length - 1), "n") : ""}</span>` : ""}</span>
      ${son ? `<span class="uzak-sag"><b>${f1(son.net)}</b><span class="small muted">son net</span></span>` : ""}</a>`;
  };
  return `<div class="uzak-liste">${sirali.map(kart).join("")}</div>`;
}

// ---------------- Öğrenci detayı ----------------
// Üstte özet, altında sekmeler (H3). #/ogrenci?id=…&sekme=deneme|odev|defter|okul; gun= günlük gezintisi (Günlük sekmesi).
const OGR_SEKME = [["gunluk", "Günlük"], ["deneme", "Denemeler"], ["odev", "Ödevler"], ["defter", "Defter"], ["okul", "Okul"]];
const durumSecimi = {};
export async function ogrenciEkrani(el, params, ctx) {
  const { api } = ctx;
  const id = params.id;
  const V = await sinifVerisi(api, ["denemeler", "cevaplar", "defter", "okul", "yazili", "gunluk", "moral", "ek", "calisma", "sonuclar"]);
  const o = V.ogrenciler.find(x => x.id === id) || V.pasifler.find(x => x.id === id);
  if (!ctx.gecerli()) return;
  if (!o) { el.innerHTML = `<div class="panel">${bos("Öğrenci bulunamadı.")}<a class="btn ghost" href="${adres("sinif")}">‹ Öğrencilere dön</a></div>`; return; }
  const gunlukGun = /^\d{4}-\d{2}-\d{2}$/.test(params.gun || "") ? params.gun : bugun();
  const [kazListe, serbestL, kullanimHtml, gunlukHtml, tumOdev, odevSatirO] = await Promise.all([api.kazanimlar({}), api.serbestCalismalar ? api.serbestCalismalar({ ogrenci_id: o.id }).catch(() => []) : [],
    kullanimOgrenciPaneli(api, o).catch(e => { console.warn(e); return ""; }),
    gunlukPaneli(api, o, gunlukGun, V.calisma || []).catch(e => { console.warn(e); return ""; }),
    api.odevler().then(hocaOdevleri).catch(() => []), api.odevOgrencileri({ ogrenci_id: o.id }).catch(() => [])]);
  if (!ctx.gecerli()) return;
  // Konu gelişimi (12h-v73): öğrencinin girdiği denemeler, aynı denemeye girenlerin ortalamasıyla
  let gelisimHtml = "";
  try {
    const dIds = new Set(tumOdev.filter(x => x.tur === "deneme").map(x => x.id));
    const dSatir = odevSatirO.some(s => dIds.has(s.odev_id) && s.teslim) || V.cevaplar.some(c => c.ogrenci_id === o.id)
      ? (await api.odevOgrencileri({})).filter(s => s.teslim && s.anahtar && dIds.has(s.odev_id)) : [];
    const soruKaz = await soruKazanimlari(api, dSatir);
    const dk = denemeKalemleri({ odevler: tumOdev, satirlar: dSatir, soruKaz, denemeler: V.denemeler, cevaplar: V.cevaplar });
    gelisimHtml = gelisimPaneli(konuGelisimi(o.id, dk, Object.fromEntries(kazListe.map(k => [k.id, k]))));
  } catch (e) { console.warn(e); }
  if (!ctx.gecerli()) return;
  const kazAd = Object.fromEntries(kazListe.map(k => [k.id, k]));
  const seriler = netSerileri(o.id, V);
  const turler = sirala(Object.keys(seriler), t => seriler[t][seriler[t].length - 1].tarih, true);
  const tur = params.tur && seriler[params.tur] ? params.tur : turler[0];
  const kendiDefter = V.defter.filter(f => f.ogrenci_id === o.id);
  const c = defterSayac(kendiDefter);
  const u = uyarilar(o, V);

  // Netler grafiği ve projeksiyon
  let grafik = bos("Henüz deneme sonucu yok.");
  if (tur) {
    const s = seriler[tur], hd = o.hedef || {};
    const hedef = tur === "tyt" ? hd.tyt_net ?? null : (tur === "ayt-say" || tur === "ayt-ea") ? hd.ayt_net ?? null : null;
    grafik = `<div class="bar"><h3>Net gelişimi</h3><select id="turSec" aria-label="Deneme türü">${secenekler(turler.map(t => [t, turAdi(t)]), tur)}</select></div>`
      + netGrafigi([{ ad: turAdi(tur), renk: "var(--accent)", degerler: grafikDegerleri(s) }], { hedef, enCok: turEnCok(tur, s), yuk: 190 });
    const p = projeksiyon(s.map(x => x.net), 10, turEnCok(tur, s));
    if (p) grafik += `<div class="callout"><span class="small muted">Ne olabilir? · ${esc(turAdi(tur))}</span><span>Haftada ortalama <b>${p.haftalik >= 0 ? "+" : ""}${f1(p.haftalik)} net</b> değişim. Bu hızla 10 hafta sonra yaklaşık <b class="big">${f1(p.tahmin)}</b> net.</span><span class="small muted">Tahmin yön göstergesidir, kesin sonuç değildir.</span></div>`;
  }
  // Deneme listesi (en yeni üstte): çözdükleri (kâğıt, uygulama, KTS, yayın) + verilip girilmeyen uygulama denemeleri
  const denemeListe = denemeListesiHtml(o, V);
  const disL = disSeri(V.dis || [], o.id), disR = disL[0];
  const sonNetler = turler.slice(0, 4).map(t => { const s = seriler[t], l = s[s.length - 1], p = s[s.length - 2], d = p ? l.net - p.net : 0; return kutucuk("Son " + turAdi(t), f1(l.net), (p ? `${d > 0 ? "▲ +" : d < 0 ? "▼ " : ""}${f1(d)} net · ` : "") + esc(kaynakEtiketi(l)) + " " + trTarih(l.tarih), d > 0.5 ? "up" : d < -0.5 ? "down" : "flat"); }).join("")
    + (disR ? kutucuk(`Yayın · ${disTurAdi(disR.x.tur)}`, `${f1(disR.net)} <small class="dis-fark">${netOku(disR.netFark)}</small>`,
      `${esc(disR.x.yayin || "")} · ${trTarih(disR.x.tarih)}${disR.x.siralama ? ` · sıra ${binlik(disR.x.siralama)} ${siraOku(disR.sirFark)}${disYuzdelik(disR.x) != null ? " (" + yuzdelikMetni(disYuzdelik(disR.x)) + ")" : ""}` : ""}`) : "");

  // Kazanım haritası
  const kCev = V.cevaplar.filter(x => x.ogrenci_id === o.id && x.onayli !== false), kEk = (V.ek || []).filter(x => x.ogrenci_id === o.id);
  const km = kazanimBasarisi(V.denemeler, kCev, kEk);
  const kd = kazanimDegisimi(V.denemeler, kCev, kEk, { gun: 42 });
  const dgHtml = id => { const t = degisimMetni(kd[id]); if (!t) return ""; const f = kd[id].fark; return ` <span class="kz-dg ${f > 0.05 ? "up" : f < -0.05 ? "down" : ""}" title="Son 6 hafta ile öncesi">${esc(t)}</span>`; };
  const kazGrup = grupla(Object.keys(km).map(k => ({ id: k, k: kazAd[k], r: km[k] })), x => x.k ? x.k.ders : "diger");
  const harita = Object.keys(kazGrup).length ? Object.entries(kazGrup).map(([ders, l]) => `<h3>${esc(dersAdi(ders))}</h3><div class="row">${sirala(l, x => x.r.oran ?? 1).map(x => `<span class="kz ${basariRengi(x.r)}" title="${x.r.soru} sorudan ${x.r.dogru} doğru">${esc(x.k ? x.k.konu + (x.k.alt ? " · " + x.k.alt : "") : x.id)}${x.r.soru ? " · %" + Math.round(x.r.oran * 100) : ""}${dgHtml(x.id)}</span>`).join("")}</div>`).join("") : bos("Kazanım verisi için deneme gerekir.");

  // Yanlış nedenleri
  const ned = {}; for (const k in NEDENLER) ned[k] = 0; kendiDefter.forEach(f => { if (f.neden && ned[f.neden] != null) ned[f.neden]++; });
  const nmax = Math.max(1, ...Object.values(ned));

  // Defter listesi (durum süzgeci)
  const ds = durumSecimi[o.id] || "bekleyen";
  const suz = ds === "bekleyen" ? kendiDefter.filter(f => ["yeniden", "cozemedim", "soruldu"].includes(f.durum)) : ds === "tum" ? kendiDefter : kendiDefter.filter(f => f.durum === ds);
  const dmap = Object.fromEntries(V.denemeler.map(d => [d.id, d]));
  const kac = durumSecimi[o.id + ":n"] || 12;
  const defterHtml = suz.slice(0, kac).map(f => {
    const k = kazAd[f.kazanim_id], d = DURUMLAR[f.durum] || { ad: f.durum, renk: "n" };
    const baslik = f.kaynak === "foto" ? "Fotoğraf" + (f.not ? " · " + f.not : "") : f.kaynak === "odev" ? "Ödev sorusu" : (dmap[f.deneme_id] ? dmap[f.deneme_id].ad : "Deneme") + " · soru " + f.no;
    return `<div class="sq ${esc(f.durum)}"><div class="h"><b class="small">${esc(baslik)}</b>${pill(d.ad, d.renk)}</div>
      <span class="small muted">${esc(dersAdi(f.ders))}${k ? " · " + esc(k.konu) : ""}${f.neden ? " · " + esc(NEDENLER[f.neden] || f.neden) : ""}${f.dogru ? " · doğru: " + esc(f.dogru) : ""}</span>
      ${f.gorsel_yol ? `<img data-yol="${esc(f.gorsel_yol)}" alt="Soru görseli" loading="lazy" hidden>` : `<span class="small muted">${f.kaynak === "odev" ? "Soru bankası sorusu (ödev sonucunda görünür)" : "Görsel yok" + (f.no ? " — kâğıt kitapçıkta soru " + f.no : "")}.</span>`}</div>`;
  }).join("");

  // Okul notları
  const notlar = V.okul.filter(n => n.ogrenci_id === o.id);
  const ort = dersOrtalamalari(notlar), yil = yilOrtalamasi(ort);
  const dersler = [...new Set([...(OKUL_DERSLERI[o.alan] || []), ...notlar.map(n => n.ders)])].filter(d => notlar.some(n => n.ders === d));
  const notTablo = dersler.length ? `<div class="scroll"><table class="kart-tablo"><thead><tr><th>Ders</th><th>Notlar</th><th>1. dönem</th><th>2. dönem</th></tr></thead><tbody>${dersler.map(d => {
    const l = sirala(notlar.filter(n => n.ders === d), "tarih");
    const r = ort[d] || {};
    const renk = v => v == null ? "" : v < 50 ? "down" : v < 70 ? "" : "up";
    return `<tr><td>${esc(dersAdi(d))}</td><td class="small">${l.map(n => `${n.tur === "yazili" ? "Y" : n.tur === "performans" ? "P" : "Pr"}${n.sira || ""}: <b>${esc(n.puan)}</b>`).join(" · ")}</td><td class="num ${renk(r[1])}">${f1(r[1])}</td><td class="num ${renk(r[2])}">${f1(r[2])}</td></tr>`;
  }).join("")}</tbody></table></div>` : bos("Okul notu girilmemiş.");
  const yak = yaklasanYazililar(o, V.yazili, 21);

  // Moral ve devam
  const mor = sirala(V.moral.filter(m => m.ogrenci_id === o.id), "tarih").slice(-12);
  const morGrafik = mor.length >= 2 ? cizgiGrafik([{ ad: "Moral", renk: "var(--warm)", degerler: mor.map(m => ({ x: trTarih(m.tarih), y: m.puan })) }], { yuk: 140, enCok: 5 }) : bos("Moral kaydı az.");
  const gun = V.gunluk.filter(g => g.ogrenci_id === o.id && g.tarih >= gunEkle(bugun(), -14));
  const oran = k => gun.length ? gun.filter(g => g[k]).length / gun.length : 0;
  const devam = gun.length ? cubuklar([
    { ad: "Sabah 45 dk", deger: oran("sabah"), metin: `${gun.filter(g => g.sabah).length}/${gun.length}` },
    { ad: "Öğle 45 dk", deger: oran("ogle"), metin: `${gun.filter(g => g.ogle).length}/${gun.length}` },
    { ad: "Akşam etüdü", deger: oran("etut"), metin: `${gun.filter(g => g.etut).length}/${gun.length}` },
    { ad: "AYT sorusu", deger: oran("ayt_soru"), metin: `${gun.filter(g => g.ayt_soru).length}/${gun.length}` },
  ]) + `<p class="small muted">Son 14 günde ortalama ${Math.round(gun.reduce((a, g) => a + (Number(g.soru_sayisi) || 0), 0) / gun.length)} soru/gün.</p>` : bos("Son 14 günde günlük takip girilmemiş.");

  // Ödevler (bu öğrencinin): yeniden eskiye
  const omO = Object.fromEntries(tumOdev.map(x => [x.id, x]));
  const ogrOdev = sirala(odevSatirO.filter(x => x.ogrenci_id === o.id && omO[x.odev_id]), x => omO[x.odev_id].olusturma || "", true);
  const odevTeslim = ogrOdev.filter(x => x.teslim).length;
  const odevGec = ogrOdev.filter(x => !x.teslim && omO[x.odev_id].son_tarih && omO[x.odev_id].son_tarih < bugun()).length;
  const odevSatirHtml = x => {
    const od = omO[x.odev_id], n = (x.dogru || 0) + (x.yanlis || 0) + (x.bos || 0);
    const gec = !x.teslim && od.son_tarih && od.son_tarih < bugun();
    const dur = x.teslim ? pill("Teslim · " + trTarih(x.teslim), "g") : pill(gec ? "Gecikti" : "Bekliyor", gec ? "b" : "m");
    return `<a class="task" href="${adres("odev-detay", { id: od.id })}"><div class="t"><b>${esc(od.ad)}</b>
      <span class="small muted">${(od.soru_idler || []).length} soru · ${trTarih(od.olusturma)}${od.son_tarih ? ` · son gün ${trTarih(od.son_tarih)}` : ""}</span></div>
      <span class="row-gap">${dur}${x.teslim && n ? `<span class="kz ${basariRengi({ soru: n, oran: (x.dogru || 0) / n })}">%${Math.round((x.dogru || 0) / n * 100)}</span>` : ""}</span></a>`;
  };
  // Son günlük (yoklama kaydı)
  const sonGun = sirala(V.gunluk.filter(g => g.ogrenci_id === o.id), "tarih", true)[0];
  const eksikVakit = g => ["sabah", "ogle", "etut"].filter(k => !g[k]).map(k => ({ sabah: "sabah", ogle: "öğle", etut: "etüt" })[k]);

  // Üstte özet (H3): son net, ödev, son günlük, defter
  const t0 = turler[0], s0 = t0 ? seriler[t0] : null, l0 = s0 ? s0[s0.length - 1] : null, p0 = s0 ? s0[s0.length - 2] : null, d0 = l0 && p0 ? l0.net - p0.net : 0;
  const ozet = `<div class="tiles ogr-ozet">
    ${kutucuk(t0 ? "Son " + turAdi(t0) : "Son net", l0 ? f1(l0.net) : "–", l0 ? (p0 ? `${d0 > 0 ? "▲ +" : d0 < 0 ? "▼ " : ""}${f1(d0)} net · ` : "") + trTarih(l0.tarih) : "deneme yok", d0 > 0.5 ? "up" : d0 < -0.5 ? "down" : "flat")}
    ${kutucuk("Ödev", ogrOdev.length ? `${odevTeslim}/${ogrOdev.length}` : "–", ogrOdev.length ? (odevGec ? `${odevGec} gecikti` : "teslim edildi") : "ödev yok", odevGec ? "down" : "flat")}
    ${kutucuk("Son günlük", sonGun ? (sonGun.soru_sayisi != null ? `${sonGun.soru_sayisi} soru` : "kayıtlı") : "–", sonGun ? trTarih(sonGun.tarih) + (eksikVakit(sonGun).length ? " · gelmedi: " + eksikVakit(sonGun).join(", ") : " · tam") : "yoklama yok", sonGun && eksikVakit(sonGun).length ? "down" : "flat")}
    ${kutucuk("Soru defteri", c.cozemedim, `çözemedim · ${c.soruldu} soruldu`)}</div>`;

  // Sekmeler (H3): var olan bütün paneller beşe dağıtılır; hiçbiri silinmez
  const h = o.hedef || {};
  const bolme = {
    gunluk: `${gunlukHtml}
      ${kullanimHtml}
      ${calismaPaneli((V.calisma || []).filter(x => x.ogrenci_id === o.id))}
      <div class="panel"><h2>Moral eğilimi</h2>${morGrafik}<h3>Devam (son 14 gün)</h3>${devam}</div>`,
    deneme: `${tytOzet(o, V)}
      ${gelisimHtml}
      <div class="panel">${grafik}
        <p class="small muted">Kesikli çizgi: TYT ${esc(h.tyt_net ?? "–")} · AYT ${esc(h.ayt_net ?? "–")} net hedefi</p></div>
      ${denemeListe}
      <details class="karne-ayrinti"><summary class="panel satir-git"><b>Daha fazla ayrıntı</b><span class="small muted">ders ders hedef, yayın, kazanım haritası</span></summary><div class="karne-ic">
      ${sonNetler ? `<div class="tiles">${sonNetler}</div>` : ""}
      ${hedefPaneli(o, V, ctx.salt)}
      ${disPaneli(disL, ctx.salt)}
      ${Number(o.sinif) === 12 ? cikmisOzetHtml(serbestL) : ""}
      <div class="panel"><div class="bar"><h2>Kazanım haritası</h2><div class="legend"><span class="kz g">%75+</span><span class="kz m">%50–75</span><span class="kz b">%50 altı</span><span class="kz n">az soru</span></div></div><div class="kmap">${harita}</div><p class="small muted">“%33 → %70 ▲”: öncesi → son 6 hafta (ikisinde de en az 3 soru varsa).</p></div></div></details>`,
    odev: `<div class="panel"><div class="bar"><h2>Ödevler</h2><span class="small muted">${ogrOdev.length ? `${odevTeslim}/${ogrOdev.length} teslim${odevGec ? ` · ${odevGec} gecikti` : ""}` : ""}</span></div>
        ${ogrOdev.length ? `<div class="tasks">${ogrOdev.map(odevSatirHtml).join("")}</div>` : bos("Bu öğrenciye henüz ödev verilmemiş.")}</div>
      ${serbestOzetHtml(serbestL, kazAd)}`,
    defter: `<div class="panel"><h2>Soru defteri</h2>${akis(c)}
      <div class="chips" role="group" aria-label="Defter süzgeci">${[["bekleyen", "Bekleyen"], ["yeniden", "Yeniden çöz"], ["cozemedim", "Çözemedim"], ["soruldu", "Soruldu"], ["anladim", "Anladım"], ["kalici", "Kalıcı"], ["tum", "Tümü"]].map(([k, a]) => `<button class="chip" data-ds="${k}" aria-pressed="${ds === k}">${a}</button>`).join("")}</div>
      ${suz.length ? `<div class="cards hoca-defter">${defterHtml}</div>${suz.length > kac ? `<div class="row-gap"><button class="btn ghost sm" id="dahaFazla">Daha fazla göster</button><span class="small muted">${kac} / ${suz.length}</span></div>` : ""}` : bos("Bu süzgeçte soru yok.")}
      <h3>Yanlış nedenleri</h3>${cubuklar(Object.entries(NEDENLER).map(([k, a]) => ({ ad: a, deger: ned[k] / nmax, metin: String(ned[k]) })))}</div>`,
    okul: `<div class="panel"><div class="bar"><h2>Okul notları</h2><span class="small muted">Yıl ort. <b>${f1(yil)}</b> · OBP ≈ <b>${f1(obp(yil))}</b></span></div>${notTablo}
        ${yak.length ? `<p class="small"><b>Yaklaşan yazılılar:</b> ${yak.map(y => esc(dersAdi(y.ders) + " · " + trTarih(y.tarih) + (y.konu ? " (" + y.konu + ")" : ""))).join(", ")}</p>` : ""}</div>`,
  };
  const sekme = OGR_SEKME.some(([k]) => k === params.sekme) ? params.sekme : "gunluk";
  el.innerHTML = `
    <div class="sayfa-baslik"><div class="row-gap"><a class="btn ghost sm" href="${adres("sinif")}">‹ Öğrenciler</a><h1>${esc(o.ad)}</h1></div><span>${pill(alanAdi(o.alan), "a")} ${pill((o.sinif || "–") + ". sınıf", "n")}${Number(o.sinif) === 12 ? " " + pill("YKS 2027 · eski program", "a") : ""}${o.aktif === false ? " " + pill("Pasif", "b") : ""}</span></div>
    <div class="chips">${uyariPilleri(u)}</div>
    ${ozet}
    <div class="ogr-sekmeler">${bolumSekmeleri(OGR_SEKME.map(([k, ad]) => ({ k, ad })), sekme, { etiket: o.ad + " sekmeleri" })}</div>
    ${OGR_SEKME.map(([k]) => `<div class="ogr-bolme" data-bolme="${k}" role="tabpanel"${k === sekme ? "" : " hidden"}>${bolme[k]}</div>`).join("")}`;
  tabloEtiketle(el);
  // Sekme değişince sayfa yeniden yüklenmez; adres güncellenir (yenileyince aynı sekme açılır, geri tuşu sayfadan çıkar)
  $$("[data-sekme]", el).forEach(b => b.onclick = () => {
    const k = b.dataset.sekme;
    $$("[data-sekme]", el).forEach(x => x.setAttribute("aria-selected", String(x === b)));
    $$("[data-bolme]", el).forEach(x => { x.hidden = x.dataset.bolme !== k; });
    const p2 = { ...params, sekme: k }; if (k === "gunluk") delete p2.sekme;
    history.replaceState(null, "", adres("ogrenci", p2));
  });

  const ts = $("#turSec", el); if (ts) ts.onchange = () => yonlen("ogrenci", { id: o.id, tur: ts.value, sekme: "deneme" });
  $$("[data-ds]", el).forEach(b => b.onclick = () => { durumSecimi[o.id] = b.dataset.ds; durumSecimi[o.id + ":n"] = 12; ogrenciEkrani(el, { ...params, sekme: "defter" }, ctx); });
  const df = $("#dahaFazla", el); if (df) df.onclick = () => { const y = window.scrollY; durumSecimi[o.id + ":n"] = kac + 12; ogrenciEkrani(el, { ...params, sekme: "defter" }, ctx).then(() => window.scrollTo(0, y)); };
  for (const im of $$("img[data-yol]", el)) {
    api.gorselUrl(im.dataset.yol).then(u2 => { if (u2) { im.src = u2; im.hidden = false; } }).catch(() => {});
  }
}

// Öğrenci kartı → Denemeler sekmesi: her deneme bir satır; dokununca o denemenin sonuç sayfası açılır
function denemeListesiHtml(o, V) {
  const kay = sonuclar(V).filter(k => k.ogrenci_id === o.id).map(k => ({ k, tarih: k.tarih || "" }));
  const om = Object.fromEntries((V.odevler || []).filter(x => x.tur === "deneme").map(x => [x.id, x]));
  const girmedi = (V.odevSatir || []).filter(x => x.ogrenci_id === o.id && !x.teslim && om[x.odev_id] && om[x.odev_id].durum !== "taslak"
    && !(om[x.odev_id].baslangic && om[x.odev_id].baslangic > bugun()))
    .map(x => ({ g: om[x.odev_id], tarih: (om[x.odev_id].son_tarih || om[x.odev_id].baslangic || String(om[x.odev_id].olusturma || "").slice(0, 10)) }));
  const l = sirala([...kay, ...girmedi], "tarih", true);
  const href = k => k.kaynak === "uygulama" ? adres("odev-detay", { id: k.odev.id }) : k.kaynak === "kagit" ? adres("optik", { id: k.deneme.id }) : adres("denemeler", { sekme: "yayin" });
  const satir = x => {
    if (x.g) {
      const od = x.g, bekler = od.durum === "acik" && !(od.son_tarih && od.son_tarih < bugun());
      return `<a class="task" href="${adres("odev-detay", { id: od.id })}"><div class="t"><b>${esc(od.ad)}</b>
        <span class="small muted">${x.tarih ? trTarih(x.tarih, true) + " · " : ""}${(od.soru_idler || []).length} soru</span></div>
        <span class="row-gap">${bekler ? pill("Bekliyor", "m") : pill("Girmedi", "b")}</span></a>`;
    }
    const k = x.k, dyb = k.d != null ? `${k.d} D · ${k.y} Y${k.b != null ? ` · ${k.b} B` : ""}` : "";
    return `<a class="task" href="${href(k)}"><div class="t"><b>${esc(k.ad)}</b>
      <span class="small muted">${trTarih(k.tarih, true)} · ${esc(kaynakEtiketi(k))}${dyb ? " · " + dyb : ""}</span></div>
      <span class="row-gap"><b>${f1(k.net)}</b><span class="small muted">net</span></span></a>`;
  };
  const say = kay.length, gir = girmedi.length;
  return `<div class="panel"><div class="bar"><h2>Denemeler</h2><span class="small muted">${say} çözdü${gir ? ` · ${gir} girmedi/bekliyor` : ""}</span></div>
    ${l.length ? `<div class="tasks">${l.slice(0, 5).map(satir).join("")}</div>${l.length > 5 ? `<details class="daha-ac"><summary>${l.length - 5} deneme daha</summary><div class="tasks">${l.slice(5).map(satir).join("")}</div></details>` : ""}` : bos("Bu öğrenciye henüz deneme verilmemiş, sonucu da girilmemiş.")}</div>`;
}

// Öğrenci kartı: TYT hedefi, şimdi, kalan (core/gelisim.js tytHedef). Hedef yoksa tek satır.
function tytOzet(o, V) {
  const t = tytHedef(o, sonuclar(V).filter(k => k.ogrenci_id === o.id));
  if (t.hedef == null) return `<div class="panel"><div class="bar"><h2>TYT hedefi</h2></div><p class="small muted">Hedef girilmemiş. Öğrenciler → TYT hazırlık → Hedefleri gir.</p></div>`;
  const kutu = `<section class="lacivert hedef-kutu">${t.hedefOlc ? halka(t.simdiOlc, t.hedefOlc) : ""}<div class="lac-yazi"><b>${t.hedefOlc ? f1(t.kalan) + " net kaldı" : "Henüz deneme yok"}</b>
      <span>TYT hedefi ${f1(t.hedef)} net${o.hedef && o.hedef.bolum ? ` · ${esc(o.hedef.bolum)}` : ""}</span>
      ${t.fark == null ? "" : `<span>Son denemede ${t.fark > 0.05 ? `<b class="artis">▲ ${f1(t.fark)}</b>` : t.fark < -0.05 ? `▼ ${f1(-t.fark)}` : "aynı"}</span>`}
      ${t.hedefOlc && t.olcmeyen.length ? `<span>${esc(t.olcmeyen.join(", "))} ölçülmedi; kalan, ölçülen derslerin</span>` : ""}</div></section>`;
  const sat = b => `<tr><td>${esc(b.ad)}</td><td class="num">${b.simdi == null ? "–" : f1(b.simdi)}</td><td class="num">${b.hedef == null ? "–" : f1(b.hedef)}</td><td class="num">${b.simdi == null || b.hedef == null ? `<span class="small muted">ölçülmedi</span>` : `<b>${f1(Math.max(0, b.hedef - b.simdi))}</b>`}</td></tr>`;
  return `${kutu}<div class="panel"><h2>Ders ders</h2>
    <div class="scroll"><table class="kart-tablo"><thead><tr><th>Ders</th><th class="num">Şimdi</th><th class="num">Hedef</th><th class="num">Kalan</th></tr></thead><tbody>${t.bloklar.map(sat).join("")}</tbody></table></div>
    <p class="small muted">Şimdi: son 60 günün denemeleri, tam TYT ölçeğine çevrilmiş.</p></div>`;
}
