// Sınıf (öğrenci kartları) ve öğrenci detayı.
import { hocaOdevleri, serbestOzetHtml, cikmisOzetHtml } from "../lib/serbest.js";
import { esc, f1, bugun, gunEkle, trTarih, dersAdi, sirala, grupla, DURUMLAR, NEDENLER, OKUL_DERSLERI } from "../core/util.js";
import { kazanimBasarisi, kazanimDegisimi, degisimMetni, basariRengi, projeksiyon, dersOrtalamalari, yilOrtalamasi, obp } from "../core/net.js";
import { bos, pill, kutucuk, cizgiGrafik, cubuklar, bolumSekmeleri, $, $$ } from "../core/ui.js";
import { yonlen, adres } from "../core/router.js";
import { sinifVerisi, netSerileri, egilimOku, defterSayac, buHaftaninDenemeleri, uyarilar, uyariPilleri, akis, turAdi, alanAdi, sayfaBaslik, yaklasanYazililar, secenekler, dikkatListesi, hedefMerdiveni,
  disSeri, disTurAdi, disYuzdelik, yuzdelikMetni, binlik, siraOku, netOku, tabloEtiketle } from "./ortak.js";

// Son yayın denemesi kısa metni (kart): "TYT 78,5 ▲ +3 · 12.340. ▲"
const disKisa = r => `${esc(disTurAdi(r.x.tur))} ${f1(r.net)} ${netOku(r.netFark)}${r.x.siralama ? ` · sıra ${binlik(r.x.siralama)} ${siraOku(r.sirFark)}` : ""}`;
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
import { DURUM_RENK, HAZIR } from "../core/hedef.js";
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
  if (!hm.varMi) return `<div class="panel"><div class="bar"><h2>Hedef</h2>${ust.length ? `<span class="small muted">${ust.map(esc).join(" · ")}</span>` : ""}</div>${bos("Ders ders net hedefi girilmemiş." + (salt ? "" : " Daha → Öğrenciler → Düzenle."))}</div>`;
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

export async function sinifEkrani(el, params, ctx) {
  const { api } = ctx;
  const [V, odevler, odevSatir] = await Promise.all([
    sinifVerisi(api, ["denemeler", "cevaplar", "defter", "okul", "yazili", "calisma", "gunluk", "moral", "ek", "sonuclar"]),
    api.odevler().then(hocaOdevleri).catch(() => []), api.odevOgrencileri({}).catch(() => []),
  ]);
  if (!ctx.gecerli()) return;
  const yg = await yolGeride(api, V);
  if (!ctx.gecerli()) return;
  const dikkat = dikkatListesi(V, { odevler, odevSatir, yolGeride: yg });
  const buHafta = buHaftaninDenemeleri(V.denemeler);
  const yediGun = gunEkle(bugun(), -6);
  // H3: kartlar aynı boyda (CSS .sinif-kartlar); dikkat isteyenler üstte, kendi sıralarıyla
  const dikkatSira = new Map(dikkat.filter(x => x.dikkat).map((x, i) => [x.o.id, i]));
  const sirali = [...V.ogrenciler].sort((a, b) => (dikkatSira.has(a.id) ? dikkatSira.get(a.id) : 1e6) - (dikkatSira.has(b.id) ? dikkatSira.get(b.id) : 1e6));
  const kartlar = sirali.map(o => {
    const s = netSerileri(o.id, V);
    const turler = sirala(Object.keys(s), t => s[t][s[t].length - 1].tarih, true).slice(0, 3);
    const c = defterSayac(V.defter.filter(f => f.ogrenci_id === o.id));
    const girdi = buHafta.length ? buHafta.every(d => V.cevaplar.some(x => x.deneme_id === d.id && x.ogrenci_id === o.id)) : null;
    const cal7 = calToplam(V.calisma.filter(x => x.ogrenci_id === o.id && x.tarih >= yediGun));
    const disR = disSeri(V.dis || [], o.id)[0];
    const netler = (turler.map(t => { const son = s[t][s[t].length - 1]; return `<span>${esc(turAdi(t))}</span><span>${f1(son.net)} ${egilimOku(s[t])}</span>`; }).join("") || `<span>Deneme</span><span>henüz yok</span>`)
      + (disR ? `<span>Yayın denemesi</span><span>${disKisa(disR)}</span>` : "");
    const u = uyarilar(o, V);
    // En çok iki uyarı; fazlası "+N" (kartlar aynı boyda kalsın; hepsi öğrencinin sayfasında)
    const uyariHtml = u.length ? u.slice(0, 2).map(x => pill(x.metin, x.renk)).join(" ") + (u.length > 2 ? " " + pill("+" + (u.length - 2), "n") : "") : pill("Yolunda", "g");
    return `<a class="card sinif-kart${dikkatSira.has(o.id) ? " dikkatli" : ""}" href="${adres("ogrenci", { id: o.id })}">
      <div class="top2"><b>${esc(o.ad)} ${pill(o.alan || "–", "a")}</b>${dikkatSira.has(o.id) ? pill("Dikkat", "b") : ""}</div>
      <div class="chips">${uyariHtml}</div>
      <div class="kv">${netler}
        <span>Çözemedim / soruldu</span><span>${c.cozemedim} / ${c.soruldu}</span>
        <span>Kalıcı öğrenilen</span><span>${c.kalici} ✓✓</span>
        <span>Çalışma (7 gün)</span><span>${cal7.soru ? `${cal7.soru} soru · ${calYuzde(cal7.oran)}` : "–"}</span>
        <span>Bu haftanın denemesi</span><span>${girdi == null ? "–" : girdi ? `<span class="up">Girildi</span>` : `<span class="down">Bekliyor</span>`}</span></div></a>`;
  }).join("");
  const bekleyen = buHafta.length ? V.ogrenciler.filter(o => !buHafta.every(d => V.cevaplar.some(x => x.deneme_id === d.id && x.ogrenci_id === o.id))).length : 0;
  const tumDefter = defterSayac(V.defter);
  el.innerHTML = sayfaBaslik("Sınıf", `<span class="small muted">${V.ogrenciler.length} öğrenci</span>`) + `
    ${V.ogrenciler.length ? dikkatPaneli(dikkat, ctx.salt) : ""}
    <div class="tiles">
      ${kutucuk("Bu haftanın denemesi", buHafta.length ? `${V.ogrenciler.length - bekleyen}/${V.ogrenciler.length}` : "–", buHafta.length ? esc(buHafta.map(d => d.ad).join(", ")) : "Açık deneme yok")}
      ${kutucuk("Çözülemeyen soru", tumDefter.cozemedim, "sınıf toplamı")}
      ${kutucuk("Öğretmene soruldu", tumDefter.soruldu)}
      ${kutucuk("Kalıcı öğrenilen", tumDefter.kalici, "✓✓", "up")}
    </div>
    <div class="panel"><div class="bar"><h2>Öğrenciler</h2><span class="small muted">Dikkat isteyenler başta · ayrıntı için karta dokunun</span></div>
      ${V.ogrenciler.length ? `<div class="cards sinif-kartlar">${kartlar}</div>` : bos("Henüz öğrenci yok." + (ctx.salt ? "" : " Daha → Öğrenciler'den hesap açın."))}
      <p class="small muted">▲ yükseliyor · ▬ sabit · ▼ düşüyor (son 5 denemenin eğilimi)</p></div>`;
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
  if (!o) { el.innerHTML = `<div class="panel">${bos("Öğrenci bulunamadı.")}<a class="btn ghost" href="${adres("sinif")}">‹ Sınıfa dön</a></div>`; return; }
  const gunlukGun = /^\d{4}-\d{2}-\d{2}$/.test(params.gun || "") ? params.gun : bugun();
  const [kazListe, serbestL, kullanimHtml, gunlukHtml, tumOdev, odevSatirO] = await Promise.all([api.kazanimlar({}), api.serbestCalismalar ? api.serbestCalismalar({ ogrenci_id: o.id }).catch(() => []) : [],
    kullanimOgrenciPaneli(api, o).catch(e => { console.warn(e); return ""; }),
    gunlukPaneli(api, o, gunlukGun, V.calisma || []).catch(e => { console.warn(e); return ""; }),
    api.odevler().then(hocaOdevleri).catch(() => []), api.odevOgrencileri({ ogrenci_id: o.id }).catch(() => [])]);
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
    deneme: `${sonNetler ? `<div class="tiles">${sonNetler}</div>` : ""}
      ${hedefPaneli(o, V, ctx.salt)}
      <div class="panel">${grafik}
        <p class="small muted">Kesikli çizgi: TYT ${esc(h.tyt_net ?? "–")} · AYT ${esc(h.ayt_net ?? "–")} net hedefi</p></div>
      ${disPaneli(disL, ctx.salt)}
      ${Number(o.sinif) === 12 ? cikmisOzetHtml(serbestL) : ""}
      <div class="panel"><div class="bar"><h2>Kazanım haritası</h2><div class="legend"><span class="kz g">%75+</span><span class="kz m">%50–75</span><span class="kz b">%50 altı</span><span class="kz n">az soru</span></div></div><div class="kmap">${harita}</div><p class="small muted">“%33 → %70 ▲”: öncesi → son 6 hafta (ikisinde de en az 3 soru varsa).</p></div>`,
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
    <div class="sayfa-baslik"><div class="row-gap"><a class="btn ghost sm" href="${adres("sinif")}">‹ Sınıf</a><h1>${esc(o.ad)}</h1></div><span>${pill(alanAdi(o.alan), "a")} ${pill((o.sinif || "–") + ". sınıf", "n")}${Number(o.sinif) === 12 ? " " + pill("YKS 2027 · eski program", "a") : ""}${o.aktif === false ? " " + pill("Pasif", "b") : ""}</span></div>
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
