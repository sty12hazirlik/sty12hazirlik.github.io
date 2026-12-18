// Haftalık değerlendirme: seçilen hafta (Pzt–Paz) için öğrenci başına kısa özet ve hoca notu.
// Mesul (ctx.salt) yalnız okur.
import { hocaOdevleri } from "../lib/serbest.js";
import { esc, f1, bugun, gunEkle, tarihten, haftaBasi, trTarih, sirala } from "../core/util.js";
import { kazanimDegisimi } from "../core/net.js";
import { toast, bos, pill, $, $$ } from "../core/ui.js";
import { yonlen, adres } from "../core/router.js";
import { sinifVerisi, netSerileri, turAdi, sayfaBaslik, disSeri, disTurAdi, binlik, siraOku } from "./ortak.js";

const S = { hafta: null };
const notAnahtari = (hafta, id) => `haftalik:${hafta}:${id}`;
const gecenHafta = () => haftaBasi(gunEkle(bugun(), -7));
// Deneme bu öğrencinin alanına mı? (AYT Sayısal yalnız SAY, AYT EA yalnız EA)
const alaninda = (d, o) => d.tur === "ayt-say" ? o.alan === "SAY" : d.tur === "ayt-ea" ? o.alan === "EA" : true;
const icinde = (t, bas, son) => !!t && t >= bas && t <= son;
const isaret = d => d > 0.05 ? `<span class="up">▲ +${f1(d)}</span>` : d < -0.05 ? `<span class="down">▼ ${f1(d)}</span>` : `<span class="flat">▬</span>`;

export async function haftalikEkrani(el, params, ctx) {
  const { api, salt } = ctx;
  const buHafta = haftaBasi();
  let bas = params.hafta && /^\d{4}-\d{2}-\d{2}$/.test(params.hafta) ? haftaBasi(params.hafta) : (S.hafta || gecenHafta());
  if (bas > buHafta) bas = buHafta;
  S.hafta = bas;
  const son = gunEkle(bas, 6), bg = bugun();
  const [V, kaz, gunluk, calisma, moral, sozler, odevler, odevSatir] = await Promise.all([
    sinifVerisi(api, ["denemeler", "cevaplar", "defter", "ek"]),
    api.kazanimlar({}).catch(() => []),
    api.gunluk({ aralik: [bas, son] }).catch(() => []),
    api.calisma({ aralik: [bas, son] }).catch(() => []),
    api.moral({ aralik: [bas, son] }).catch(() => []),
    api.soz({ hafta: bas }).catch(() => []),
    api.odevler().then(hocaOdevleri).catch(() => []),
    api.odevOgrencileri({}).catch(() => []),
  ]);
  if (!ctx.gecerli()) return;
  const notlar = await Promise.all(V.ogrenciler.map(o => api.ayar(notAnahtari(bas, o.id)).catch(() => null)));
  if (!ctx.gecerli()) return;
  const kazAd = Object.fromEntries(kaz.map(k => [k.id, k.konu + (k.alt ? " · " + k.alt : "")]));
  const dm = Object.fromEntries(V.denemeler.map(d => [d.id, d]));
  const haftaDenemeleri = sirala(V.denemeler.filter(d => d.durum !== "taslak" && icinde(d.tarih, bas, son)), "tarih");
  const om = Object.fromEntries(odevler.map(x => [x.id, x]));
  const odevGunu = x => x ? (x.son_tarih || String(x.olusturma || "").slice(0, 10)) : null;
  const tekrarSinir = son < bg ? son : bg;
  const kdBugun = new Date(tarihten(son).getTime() + 12 * 36e5);

  const ozet = V.ogrenciler.map((o, i) => {
    // Denemeler: bu haftaki net, aynı türdeki bir önceki denemeye göre
    const seriler = netSerileri(o.id, V);
    const denemeler = haftaDenemeleri.filter(d => alaninda(d, o)).map(d => {
      const c = V.cevaplar.find(x => x.deneme_id === d.id && x.ogrenci_id === o.id);
      if (!c) return { d, durum: d.tarih > bg ? "gelecek" : "girmedi" };
      if (c.onayli === false || c.toplam_net == null) return { d, durum: "bekliyor" };
      const s = seriler[d.tur] || [], j = s.findIndex(x => x.deneme.id === d.id);
      return { d, durum: "var", net: c.toplam_net, fark: j > 0 ? c.toplam_net - s[j - 1].net : null };
    });
    // Yayın (dış) denemeleri: bu hafta girilenler, aynı türdeki bir öncekine göre
    const dis = disSeri(V.dis || [], o.id).filter(r => icinde(r.x.tarih, bas, son)).reverse();
    // Çözülen soru: çalışma kaydı + ödev teslimi + günlük takip
    const cal = calisma.filter(c => c.ogrenci_id === o.id).reduce((t, c) => t + (Number(c.dogru) || 0) + (Number(c.yanlis) || 0) + (Number(c.bos) || 0), 0);
    const kendiOdev = odevSatir.filter(s => s.ogrenci_id === o.id);
    const odv = kendiOdev.filter(s => s.teslim && icinde(String(s.teslim).slice(0, 10), bas, son)).reduce((t, s) => t + (Number(s.dogru) || 0) + (Number(s.yanlis) || 0) + (Number(s.bos) || 0), 0);
    const gun = gunluk.filter(g => g.ogrenci_id === o.id).reduce((t, g) => t + (Number(g.soru_sayisi) || 0), 0);
    // Ödev: son günü bu haftada olanlar
    const verilen = kendiOdev.filter(s => om[s.odev_id] && om[s.odev_id].durum !== "taslak" && icinde(odevGunu(om[s.odev_id]), bas, son));
    const teslim = verilen.filter(s => s.teslim).length;
    // Soru defteri
    const kendi = V.defter.filter(f => f.ogrenci_id === o.id);
    const yeni = kendi.filter(f => icinde(String(f.olusturma || "").slice(0, 10), bas, son)).length;
    const anladim = kendi.filter(f => icinde(f.anladim_tarih, bas, son)).length;
    const kalici = kendi.filter(f => f.durum === "kalici" && icinde(String(f.guncelleme || "").slice(0, 10), bas, son)).length;
    const tekrar = kendi.filter(f => f.tekrar_tarih && f.durum !== "kalici" && f.tekrar_tarih <= tekrarSinir).length;
    // Deneme analizi: bu haftanın kapalı denemelerinde bütün yanlış/boşlara neden yazılmış mı
    const kapali = new Set(denemeler.filter(x => x.durum === "var" && x.d.durum === "kapali").map(x => x.d.id));
    const analizSatir = kendi.filter(f => f.deneme_id && kapali.has(f.deneme_id));
    const analiz = !kapali.size ? null : { toplam: analizSatir.length, eksik: analizSatir.filter(f => !f.neden).length };
    // Kazanım değişimi (hafta sonuna göre: son 6 hafta / öncesi)
    const cev = V.cevaplar.filter(c => c.ogrenci_id === o.id && c.onayli !== false && dm[c.deneme_id] && dm[c.deneme_id].tarih <= son);
    const ek = (V.ek || []).filter(e => e.ogrenci_id === o.id && (e.tarih || "") <= son);
    const kd = kazanimDegisimi(V.denemeler, cev, ek, { gun: 42, bugun: kdBugun });
    const kl = Object.entries(kd).filter(([, r]) => r.fark != null);
    const gelisen = sirala(kl.filter(([, r]) => r.fark > 0.05), ([, r]) => r.fark, true);
    const geriler = sirala(kl.filter(([, r]) => r.fark < -0.05), ([, r]) => r.fark);
    // Moral ve söz
    const mor = moral.filter(m => m.ogrenci_id === o.id && m.puan != null).map(m => Number(m.puan));
    const soz = sozler.find(s => s.ogrenci_id === o.id) || null;
    return { o, denemeler, dis, soru: { cal, odv, gun, top: cal + odv + gun }, odev: { verilen: verilen.length, teslim }, defter: { yeni, anladim, kalici, tekrar }, analiz,
      gelisen, geriler, moral: mor.length ? mor.reduce((a, b) => a + b, 0) / mor.length : null, soz, not: notlar[i] || "" };
  });

  // Sınıf özeti
  const n = ozet.length;
  const dnTop = ozet.reduce((t, x) => t + x.denemeler.filter(d => d.durum !== "gelecek").length, 0), dnGir = ozet.reduce((t, x) => t + x.denemeler.filter(d => d.durum !== "girmedi" && d.durum !== "gelecek").length, 0);
  const soruTop = ozet.reduce((t, x) => t + x.soru.top, 0);
  const odVer = ozet.reduce((t, x) => t + x.odev.verilen, 0), odTes = ozet.reduce((t, x) => t + x.odev.teslim, 0);
  const anl = ozet.filter(x => x.analiz), anlTam = anl.filter(x => x.analiz.eksik === 0).length;
  const yeniTop = ozet.reduce((t, x) => t + x.defter.yeni, 0), anlTop = ozet.reduce((t, x) => t + x.defter.anladim + x.defter.kalici, 0);
  const morL = ozet.filter(x => x.moral != null), morOrt = morL.length ? morL.reduce((t, x) => t + x.moral, 0) / morL.length : null;
  const sozL = ozet.filter(x => x.soz && x.soz.tutuldu != null), sozTut = sozL.filter(x => x.soz.tutuldu).length;
  const disTop = ozet.reduce((t, x) => t + x.dis.length, 0), disOgr = ozet.filter(x => x.dis.length).length;
  const parca = [
    dnTop ? `Deneme: <b>${dnGir}/${dnTop}</b> katılım` : haftaDenemeleri.length ? "Deneme henüz yapılmadı" : disTop ? "" : "Bu hafta deneme yok",
    disTop ? `Yayın denemesi: <b>${disTop}</b> sonuç (${disOgr} öğrenci)` : "",
    `<b>${soruTop}</b> soru çözüldü (öğrenci başı ${n ? Math.round(soruTop / n) : 0})`,
    odVer ? `Ödev: <b>${odTes}/${odVer}</b> teslim` : "",
    anl.length ? `Deneme analizi: <b>${anlTam}/${anl.length}</b> öğrenci tamam` : "",
    `Defter: <b>${yeniTop}</b> yeni soru, <b>${anlTop}</b> öğrenildi`,
    morOrt != null ? `Moral ort. <b>${f1(morOrt)}</b>/5` : "",
    sozL.length ? `Söz: <b>${sozTut}/${sozL.length}</b> tuttu` : "",
  ].filter(Boolean);

  const ileriYok = bas >= buHafta;
  const etiket = `${trTarih(bas)} – ${trTarih(son, true)}`;
  const kart = x => {
    const { o } = x;
    const disHtml = x.dis.map(r => `<span title="${esc(r.x.yayin || "")}">Yayın · ${esc(disTurAdi(r.x.tur))} <span class="muted">${esc(trTarih(r.x.tarih))}</span></span><span class="dis-deger">${f1(r.net)} ${r.netFark == null ? `<span class="muted small">ilk</span>` : isaret(r.netFark)}${r.x.siralama ? ` <span class="muted small">·</span> sıra ${binlik(r.x.siralama)} ${siraOku(r.sirFark)}` : ""}</span>`).join("");
    const dnHtml = x.denemeler.length || x.dis.length ? x.denemeler.map(d => `<span>${esc(turAdi(d.d.tur))} <span class="muted">${esc(trTarih(d.d.tarih))}</span></span><span>${d.durum === "girmedi" ? `<span class="down">Girmedi</span>` : d.durum === "gelecek" ? `<span class="muted">henüz yapılmadı</span>` : d.durum === "bekliyor" ? `<span class="muted">onay bekliyor</span>` : `${f1(d.net)} ${d.fark == null ? `<span class="muted small">ilk</span>` : isaret(d.fark)}`}</span>`).join("") + disHtml : `<span>Deneme</span><span class="muted">bu hafta yok</span>`;
    const sTitle = `çalışma ${x.soru.cal} · ödev ${x.soru.odv} · günlük ${x.soru.gun}`;
    const analizHtml = x.analiz == null ? `<span class="muted">–</span>` : x.analiz.eksik === 0 ? `<span class="up">Tamam ✓</span>` : `<span class="down">${x.analiz.eksik}/${x.analiz.toplam} soruda neden yok</span>`;
    const kzL = (l, cls) => l.slice(0, 3).map(([k, r]) => `<li class="${cls}">${esc(kazAd[k] || "Konu")} <span class="nowrap">%${Math.round(r.once.oran * 100)} → %${Math.round(r.son.oran * 100)}</span></li>`).join("");
    const kazHtml = x.gelisen.length || x.geriler.length ? `<span class="up">▲ ${x.gelisen.length}</span> · <span class="down">▼ ${x.geriler.length}</span>` : `<span class="muted">değişim yok</span>`;
    const sozHtml = !x.soz ? `<span class="muted">–</span>` : x.soz.tutuldu === true ? `<span class="up">Tuttu ✓</span>` : x.soz.tutuldu === false ? `<span class="down">Tutmadı</span>` : `<span class="muted">belirsiz</span>`;
    const notHtml = salt
      ? (x.not ? `<div class="hft-not"><span class="small muted">Hoca notu</span><p>${esc(x.not)}</p></div>` : "")
      : `<label class="f hft-not">Hoca notu (bu hafta)<textarea data-not="${esc(o.id)}" rows="2" maxlength="600" placeholder="Ör. Denemede dikkat hataları azaldı; ödevleri zamanında.">${esc(x.not)}</textarea></label>
         <div class="hft-not-yazi">${x.not ? `<b>Hoca notu:</b> ${esc(x.not)}` : ""}</div>
         <div class="row-gap hft-not-is"><button class="btn ghost sm" data-kaydet="${esc(o.id)}">Notu kaydet</button><span class="small muted" data-durum="${esc(o.id)}"></span></div>`;
    return `<div class="hft-kart">
      <div class="hft-bas"><a href="${adres("ogrenci", { id: o.id })}"><b>${esc(o.ad)}</b></a> ${pill(o.alan || "–", "a")}</div>
      <div class="kv">${dnHtml}
        <span>Çözülen soru</span><span title="${esc(sTitle)}">${x.soru.top}</span>
        <span>Ödev</span><span>${x.odev.verilen ? `<span class="${x.odev.teslim < x.odev.verilen ? "down" : "up"}">${x.odev.teslim}/${x.odev.verilen}</span> teslim` : `<span class="muted">verilmedi</span>`}</span>
        <span>Defter: yeni soru</span><span>${x.defter.yeni}</span>
        <span>Anladım / kalıcı oldu</span><span>${x.defter.anladim} / ${x.defter.kalici}</span>
        <span>Tekrarı gecikmiş</span><span>${x.defter.tekrar ? `<span class="down">${x.defter.tekrar}</span>` : "0"}</span>
        <span>Deneme analizi</span><span>${analizHtml}</span>
        <span>Kazanım (6 hafta)</span><span>${kazHtml}</span>
        <span>Moral</span><span>${x.moral == null ? `<span class="muted">–</span>` : f1(x.moral) + "/5"}</span>
        <span>Söz${x.soz && x.soz.hedef_metin ? `: <i>${esc(x.soz.hedef_metin)}</i>` : ""}</span><span>${sozHtml}</span></div>
      <div class="small muted hft-soru">${esc(sTitle)}</div>
      ${x.gelisen.length || x.geriler.length ? `<ul class="hft-kaz small">${kzL(x.gelisen, "up")}${kzL(x.geriler, "down")}</ul>` : ""}
      ${notHtml}</div>`;
  };

  el.innerHTML = sayfaBaslik("Haftalık değerlendirme", `<button class="btn ghost sm" id="yazdir">Yazdır</button>`) + `
    <div class="panel hft-ust">
      <div class="hft-hafta" role="group" aria-label="Hafta seçimi">
        <button class="btn ghost sm" id="geri" aria-label="Önceki hafta">‹</button>
        <b class="hft-etiket">${etiket}</b>
        <button class="btn ghost sm" id="ileri" aria-label="Sonraki hafta" ${ileriYok ? "disabled" : ""}>›</button>
        ${bas !== gecenHafta() ? `<button class="btn ghost sm" id="gecen">Geçen hafta</button>` : ""}
        ${bas === buHafta ? `<span class="small muted">Bu hafta henüz bitmedi.</span>` : ""}
      </div>
      <p class="hft-ozet">${parca.join(" · ")}</p>
    </div>
    ${n ? `<div class="hft-liste">${ozet.map(kart).join("")}</div>` : bos("Henüz öğrenci yok.")}
    <p class="small muted">▲▼: bir önceki aynı tür denemeye göre (yayında ▲ sıralama yükseldi). Kazanım: son 6 hafta ile öncesi. Tekrarı gecikmiş: günü gelmiş, çözülmemiş defter soruları.</p>`;

  const git = h => yonlen("haftalik", { hafta: h });
  $("#geri", el).onclick = () => git(gunEkle(bas, -7));
  $("#ileri", el).onclick = () => { if (!ileriYok) git(gunEkle(bas, 7)); };
  const gc = $("#gecen", el); if (gc) gc.onclick = () => git(gecenHafta());
  $("#yazdir", el).onclick = () => window.print();
  if (salt) return;
  const kayitli = Object.fromEntries(ozet.map(x => [x.o.id, x.not]));
  const kaydet = async id => {
    const ta = $(`textarea[data-not="${CSS.escape(id)}"]`, el), d = $(`[data-durum="${CSS.escape(id)}"]`, el);
    const metin = ta.value.trim();
    if (metin === kayitli[id]) { d.textContent = "Kaydedildi."; return; }
    try {
      await api.ayarKaydet(notAnahtari(bas, id), metin);
      kayitli[id] = metin; d.textContent = "Kaydedildi.";
      const y = ta.closest(".hft-kart").querySelector(".hft-not-yazi"); if (y) y.innerHTML = metin ? `<b>Hoca notu:</b> ${esc(metin)}` : "";
    } catch (err) { toast(err.message); }
  };
  $$("[data-kaydet]", el).forEach(b => b.onclick = () => kaydet(b.dataset.kaydet));
  $$("textarea[data-not]", el).forEach(ta => {
    ta.onchange = () => kaydet(ta.dataset.not);
    ta.oninput = () => { const d = $(`[data-durum="${CSS.escape(ta.dataset.not)}"]`, el); if (d) d.textContent = ta.value.trim() === kayitli[ta.dataset.not] ? "" : "Kaydedilmedi"; };
  });
}
