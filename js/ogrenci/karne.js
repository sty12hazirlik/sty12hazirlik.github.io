// Karnem: (öğrencinin "Bugün" kartı artık ayrı açılış sayfasında: ogrenci/bugun.js) "Geçen hafta" özeti, "Hedefim" merdiveni (hedefe ne kadar uzağım), kutucuklar, defter akışı, net grafiği + hedef, Neredeyim / Nereye gidiyorum / Ne olabilirim,
// en zayıf 3 kazanım, hata nedenleri, kazanım haritası (önce → son değişimiyle), "Geçen hafta" özeti. 11. sınıfta TYT ana + AYT "canlı tut";
// 12. sınıfta TYT ve alana göre AYT ayrı bölümler.
import { simgeYazi } from "../core/simge.js";
import { esc, f1, clamp, gunFarki, tarihten, haftaBasi, bugun, gunEkle, trTarih, dersAdi, NEDENLER, sirala, grupla, DENEME_TURLERI, gunAdi } from "../core/util.js";
import { kazanimBasarisi, kazanimDegisimi, degisimMetni, basariRengi, egilim, ESIK } from "../core/net.js";
import { bloklar, hedefDersler, araHedef, blokDurumu, DURUM_AD, DURUM_RENK, yksyeKalanGun, disTurAdi, ilkYuzde } from "../core/hedef.js";
import { sonucVerisi, hedefNetleri, sonucTurAdi, netGrafigi, grafikDegerleri, turEnCok, kaynakEtiketi } from "../core/sonuclar.js";
import { cubuklar, bos } from "../core/ui.js";
import { ogrenciGelisimi } from "../core/gelisim.js";
import { netYolu } from "../core/gorunum.js";
import { KONU_YILLIK, netListesi } from "../lib/tytOran.js";
import { adres } from "../core/router.js";
import { paragrafVerisi, paragrafAnalizi, paragrafPaneli } from "../lib/paragraf.js";
import { denemeVerisi, kazanimSozlugu, kazanimAdi, turHedefi, haftaGorevleri, sayac, akisCubugu, gorevSatiri, gorevBagla, haftaYapilanlar, gunNo, sinifDuzeyi, alanAdi, analizBekleyen, tytHazirlikta } from "./ortak.js";

const secili = {}; // bölüm → seçili deneme türü (sayfa açık kaldıkça hatırlanır)
const kisaTarih = s => { const d = tarihten(s); return d.getDate() + "." + String(d.getMonth() + 1).padStart(2, "0"); };

// o: karnesi gösterilen öğrenci (öğrenci kendisi; hoca ekranı başka öğrenci verebilir)
export async function karneEkrani(el, params, ctx, o = ctx.ben) {
  const { api } = ctx, kendi = o.id === ctx.ben.id;
  const gecen = [gunEkle(haftaBasi(), -7), gunEkle(haftaBasi(), -1)];
  const [dv, defter, KZ, videolar, sinif, gunluk, yapilan, odevler, odevSatir, gecenCalisma, disHam, hazirlik] = await Promise.all([
    denemeVerisi(api, o.id), api.defter({ ogrenci_id: o.id }), kazanimSozlugu(api), api.videolar({}).catch(() => []),
    sinifDuzeyi(ctx, o), api.gunluk({ ogrenci_id: o.id, aralik: [haftaBasi(), bugun()] }).catch(() => []),
    haftaYapilanlar(api, o.id),
    api.odevler().catch(() => []), api.odevOgrencileri({ ogrenci_id: o.id }).catch(() => []),
    kendi ? api.calisma({ ogrenci_id: o.id, aralik: gecen }).catch(() => []) : [],
    api.disDenemeler({ ogrenci_id: o.id }).catch(() => []),
    kendi ? tytHazirlikta(api, o.id) : false,
  ]);
  if (ctx.gecerli && !ctx.gecerli()) return;
  // Yayın denemeleri: eskiden yeniye
  const dis = [...(disHam || [])].filter(x => x && x.tarih).sort((a, b) => a.tarih < b.tarih ? -1 : a.tarih > b.tarih ? 1 : 0);
  // Bütün denemeler tek seride: kâğıt + Pazar (uygulama içi) + yayın (core/sonuclar.js)
  const { kayitlar } = await sonucVerisi(api, { ogrenci_id: o.id, denemeler: dv.denemeler, cevaplar: dv.cevaplar, odevler, odevSatir, dis });
  if (ctx.gecerli && !ctx.gecerli()) return;
  // Konu gelişimi kutuları (yalnız öğrencinin kendisi; hocanın kartında hoca/sinif.js çizer)
  const kg = kendi ? await ogrenciGelisimi(api, o, { odevler, satirlar: odevSatir, denemeler: dv.denemeler, cevaplar: dv.cevaplar, KZ }) : null;
  if (ctx.gecerli && !ctx.gecerli()) return;
  const ciz = () => karneCiz(el, ctx, o, { dv, kayitlar, defter, KZ, videolar, sinif, gunluk, kendi, yapilan, odevler, odevSatir, gecen, gecenCalisma, dis, kg, hazirlik });
  ciz();
}

function karneCiz(el, ctx, o, v) {
  const { dv, kayitlar, defter, KZ, videolar, sinif, gunluk, kendi, yapilan, dis } = v;
  const c = sayac(defter);
  // Bölüm: TYT / AYT türleri kendi bölümünde; Pazar (uygulama) denemesi içeriğine göre (karışıksa 11. sınıfta ana bölümde)
  const bolumu = k => k.tur === "kts" ? "kts" : k.tur.startsWith("tyt") ? "tyt" : k.tur.startsWith("ayt") ? "ayt"
    : k.kaynak === "uygulama" ? (k.sinav === "TYT" ? "tyt" : k.sinav === "AYT" ? "ayt" : sinif < 12 ? "tyt" : "diger") : "diger";
  const tyt = kayitlar.filter(k => bolumu(k) === "tyt");
  const aytTurleri = o.alan === "EA" ? ["ayt-ea", "ayt-tarama"] : ["ayt-say", "ayt-tarama"];
  const ayt = kayitlar.filter(k => bolumu(k) === "ayt" && (sinif < 12 || k.kaynak === "uygulama" || aytTurleri.includes(k.tur)));
  const diger = kayitlar.filter(k => bolumu(k) === "diger");

  // Kutucuklar: en son deneme (hangi kaynaktan olursa) ve aynı türdeki bir öncekiyle fark
  const son = kayitlar[kayitlar.length - 1];
  let degisim = null;
  if (son) { const ayni = kayitlar.filter(k => k.tur === son.tur); if (ayni.length > 1) degisim = son.net - ayni[ayni.length - 2].net; }
  const dSinif = degisim == null ? "flat" : degisim > 0.5 ? "up" : degisim < -0.5 ? "down" : "flat";
  const bekleyen = c.yeniden + c.cozemedim + c.soruldu;

  const aytDis = o.alan === "EA" ? "ayt-ea" : "ayt-say";
  const bolumler = sinif >= 12
    ? [{ k: "tyt", ad: "TYT", liste: tyt, disTur: "tyt" }, { k: "ayt", ad: "AYT · " + alanAdi(o.alan), liste: ayt, disTur: aytDis }]
    : [{ k: "tyt", ad: tyt.some(k => !k.tur.startsWith("tyt")) ? "Denemelerim" : "TYT", liste: tyt, disTur: "tyt" }];
  const siraTile = siralamaTile(dis, kendi);
  if (diger.length) bolumler.push({ k: "diger", ad: "Branş denemeleri", liste: diger });
  const ktsL = kayitlar.filter(k => bolumu(k) === "kts");
  if (ktsL.length) bolumler.push({ k: "kts", ad: "Haftalık KTS", liste: ktsL });

  const zayif = haftaGorevleri(dv);
  // Kazanım değişimi: son 6 hafta ile öncesi
  const degisim6 = kazanimDegisimi(dv.denemeler, dv.cevaplar.filter(x => x.onayli), dv.ek, { gun: 42 });
  const ned = Object.fromEntries(Object.keys(NEDENLER).map(n => [n, 0]));
  for (const f of defter) if (f.neden && ned[f.neden] != null) ned[f.neden]++;
  const nmax = Math.max(1, ...Object.values(ned)), nToplam = Object.values(ned).reduce((a, b) => a + b, 0);

  const zayifPanel = baslik => `<div class="panel"><div class="bar"><h2>${baslik}</h2>${kendi ? `<a class="btn ghost sm" href="#/konularim">Bütün konularım</a>` : ""}</div>
        ${zayif.length ? `<div class="tasks">${zayif.map(r => gorevSatiri({ k: KZ[r.id], r, oid: o.id, videolar, salt: !kendi, yapilan })).join("")}</div>`
          : bos("En az 3 sorusu çıkmış kazanım olunca burada en zayıf üçü görünecek.")}
      </div>`;
  // Öğrencinin kendi sayfası: Durumum (12h-v78). Üstte son denemenin cümlesi ve net çizgisi, sonra en çok net
  // kazandıracak 3 konu (yılda sorulan × yapamadığı oran), sonra öteki sonuç sayfaları. Hedef merdiveni, grafikler,
  // geçen hafta ve AYT "Ayrıntılı karnem"de kapalı durur. Hocanın öğrenci sayfasındaki karne tam kalır.
  if (kendi) {
    const ana = kayitlar.filter(k => k.tur !== "kts"), sonAna = ana[ana.length - 1];
    const ayni = sonAna ? ana.filter(k => k.tur === sonAna.tur && k.net != null) : [], fark = ayni.length > 1 ? ayni[ayni.length - 1].net - ayni[ayni.length - 2].net : null;
    const an = analizBekleyen(dv, defter, v.odevler, v.odevSatir);
    const bas = !sonAna ? "Durumum" : fark == null ? `İlk denemende ${f1(sonAna.net)} net yaptın` : fark > 0.05 ? `Son denemede ${f1(fark)} net arttın` : fark < -0.05 ? `Son denemede ${f1(-fark)} net düştün` : "Son denemede netin aynı kaldı";
    const net = v.hazirlik && sinif < 12 ? netListesi(kazanimBasarisi(dv.denemeler, dv.cevaplar.filter(x => x.onayli), dv.ek), KZ, sinif) : null;
    const kz = net ? [] : kazandiran(dv, KZ), gel = (v.kg || []).filter(k => k.nokta.length > 1), art = gel.filter(k => k.yon === "up").length, dus = gel.filter(k => k.yon === "down").length;
    const git = (yol, ad, sag) => `<a class="liste-git" href="${adres(yol)}"><span>${esc(ad)}</span><span class="small muted">${esc(sag)}</span><span class="muted" aria-hidden="true">›</span></a>`;
    const acik = el.querySelector("#karneAyrinti")?.open;
    el.innerHTML = `
    <div class="sayfa-baslik durum-bas"><h1>${bas}</h1>${sonAna ? `<p class="small muted">${esc(sonucTurAdi(sonAna.tur))}, ${esc(trTarih(sonAna.tarih))}</p>` : ""}</div>
    ${sonAna ? `<div class="panel">${netYolu(ayni, turHedefi(sonAna.tur, o.hedef))}${an ? `<a href="${esc(an.href)}">Yanlışlarının nedenine bak ›</a>` : ""}</div>` : `<div class="panel">${bos("İlk denemenden sonra netlerin burada görünecek.")}</div>`}
    ${net ? netOnce(net) + `<div class="panel" id="netListe"></div>` : ""}
    ${kz.length ? `<div class="panel"><h2>${kz[0].yil ? "Sana en çok net kazandıracaklar" : "En zayıf konuların"}</h2><div>${kz.map(x => `<a class="kazan" href="${adres("kendin", { konu: x.a })}"><span><b>${esc(x.ad)}</b><span class="small muted">${esc(dersAdi(x.ders))} · başarın %${Math.round(x.oran * 100)}${x.yil ? ` · TYT'de yılda ${yilda(x.yil)} soru` : ` · ${x.s} sorudan ${x.d} doğru`}</span></span><span class="coz">Çöz ›</span></a>`).join("")}</div></div>` : ""}
    <div class="panel git-liste">
      ${git("konularim", "Konularım", gel.length ? `${art} gelişti · ${dus} geriledi` : "konu konu başarın")}
      ${git("deneme", "Denemelerim", ana.length ? `${ana.length} deneme` : "")}
      ${git("odev-sonuc", "Ödev sonuçlarım", "")}
      ${git("okul", "Okulum", "yazılılar ve notlar")}</div>
    <details class="karne-ayrinti" id="karneAyrinti"${acik ? " open" : ""}><summary class="panel satir-git"><b>Ayrıntılı karnem</b><span class="small muted">hedef, grafikler, geçen hafta</span></summary>
      <div class="karne-ic">${hedefHtml(o, dv, kayitlar)}
      ${bolumler.map(b => bolumHtml(b, o, kendi)).join("")}
      ${haftaOzetiHtml(v, degisim6)}
      ${sinif < 12 ? aytCanliHtml(ayt.filter(k => k.kaynak !== "yayin"), gunluk, dis.filter(x => x.tur === aytDis)) : ""}
      <div id="paragrafKutu"></div></div></details>`;
    if (net) netListeCiz(el.querySelector("#netListe"), net);
  } else el.innerHTML = `
    ${hedefHtml(o, dv, kayitlar)}
    <div id="paragrafKutu"></div>
    <div class="panel">
      <div class="bar"><h2>${kendi ? "Son durumum" : esc(o.ad) + " · karne"}</h2>
        <span class="pill a">${esc(alanAdi(o.alan))} · ${sinif}. sınıf</span></div>
      <div class="tiles${siraTile ? " bes" : ""}">
        <div class="tile"><span class="k">Son deneme netim</span><span class="v">${son ? f1(son.net) : "–"}</span><span class="d flat">${son ? esc(sonucTurAdi(son.tur)) + (son.kaynak === "yayin" ? " · yayın" : "") + " · " + esc(kisaTarih(son.tarih)) : "henüz deneme yok"}</span></div>
        <div class="tile"><span class="k">Değişim (aynı tür)</span><span class="v ${dSinif}">${degisim == null ? "–" : (degisim > 0 ? "+" : "") + f1(degisim)}</span><span class="d ${dSinif}">${degisim == null ? "karşılaştırma yok" : degisim > 0.5 ? "▲ yükseliş" : degisim < -0.5 ? "▼ düşüş" : "▬ sabit"}</span></div>
        <div class="tile"><span class="k">Çözülemeyen soru</span><span class="v">${bekleyen}</span><span class="d flat">defterde bekliyor</span></div>
        <div class="tile"><span class="k">Kalıcı öğrenilen</span><span class="v">${c.kalici}</span><span class="d up">✓✓ tekrarda çözüldü</span></div>
        ${siraTile}
      </div>
    </div>
    <div class="panel"><div class="bar"><h2>Soru defteri durumu</h2>${kendi ? `<a class="btn ghost sm" href="#/defter">Defterime git</a>` : ""}</div>${akisCubugu(c)}</div>
    ${bolumler.map(b => bolumHtml(b, o, kendi)).join("")}
    ${sinif < 12 ? aytCanliHtml(ayt.filter(k => k.kaynak !== "yayin"), gunluk, dis.filter(x => x.tur === aytDis)) : ""}
    <div class="grid2">
      ${zayifPanel("Bu hafta kapatılacak 3 kazanım")}
      <div class="panel"><h2>Yanlışlarımın nedenleri</h2>
        ${nToplam ? cubuklar(Object.entries(NEDENLER).map(([k, ad]) => ({ ad, deger: ned[k] / nmax, metin: String(ned[k]), renk: k === "bilgi" ? "var(--bad)" : k === "yorum" ? "var(--warm)" : "var(--accent)" })))
          + `<p class="small muted">Soru defterinde her soruya "Neden?" seçtikçe bu çubuklar dolar.</p>`
          : bos("Henüz neden seçilmemiş. Soru defterinde yanlışlarına neden seç.")}
      </div>
    </div>
    ${haritaHtml(dv, KZ, degisim6)}`;

  el.querySelectorAll("select[data-bolum]").forEach(s => s.onchange = () => { secili[s.dataset.bolum] = s.value; karneCiz(el, ctx, o, v); });
  gorevBagla(el, () => karneCiz(el, ctx, o, v));
  paragrafKarneCiz(el.querySelector("#paragrafKutu"), ctx, o);
}

// En çok net kazandıracak konular: TYT'de yılda sorulan (lib/tytOran.js KONU_YILLIK) × yapamadığı oran.
// En az 3 sorusu ölçülmüş ve henüz oturmamış konular; hocanın TYT hazırlık sırasıyla aynı mantık.
// 12. sınıfın eski program konuları tabloda yok: o zaman en düşük başarılı 3 konu (yil 0).
const yilda = n => n < 1 ? "1'den az" : String(Math.round(n));
function kazandiran(dv, KZ) {
  const km = kazanimBasarisi(dv.denemeler, dv.cevaplar.filter(c => c.onayli), dv.ek), m = new Map();
  for (const [id, r] of Object.entries(km)) {
    const k = KZ[id]; if (!k) continue;
    const a = `${k.ders}|${k.konu}`;
    const x = m.get(a) || m.set(a, { a, ders: k.ders, ad: k.konu, s: 0, d: 0, yil: KONU_YILLIK[a] || 0 }).get(a);
    x.s += r.soru; x.d += r.dogru;
  }
  const l = [...m.values()].map(x => ({ ...x, oran: x.s ? x.d / x.s : 0 })).filter(x => x.s >= ESIK.enAzSoru && x.oran < ESIK.iyi), sik = l.filter(x => x.yil);
  return (sik.length ? sik.sort((a, b) => b.yil * (1 - b.oran) - a.yil * (1 - a.oran)) : l.sort((a, b) => a.oran - b.oran)).slice(0, 3);
}

// ---- Net listesi (yalnız Proje grubu, 12h-v81): üstte 3 konu, altta ders ders bütün konular (lib/tytOran.js netListesi) ----
let netDers = null; // açık ders; sayfa açık kaldıkça hatırlanır
const bilgiSatiri = (x, ders) => `${ders ? esc(dersAdi(x.ders)) + " · " : ""}yılda ${yilda(x.yil)} soru${x.olculdu ? ` · <span class="nowrap">başarın %${Math.round(x.oran * 100)}</span>` : ""}`;
const kucuk = s => s.toLocaleLowerCase("tr");
const asilSatiri = x => x.asil && kucuk(x.asil.alt) !== kucuk(x.ad) ? `<span class="small">Asıl eksiğin: ${esc(x.asil.alt)}</span>` : "";
const calisAdresi = x => x.asil ? adres("kendin", { kaz: x.asil.id, adet: 20 }) : adres("kendin", { konu: x.a, adet: 20 });
function netOnce(net) {
  if (!net.once.length) return "";
  return `<div class="panel"><div><h2>Önce bunlar</h2><p class="small muted">Sana en çok net kazandıracak ${net.once.length} konu</p></div><div>${net.once.map(x => `<div class="net-satir"><span class="t"><b>${esc(x.ad)}</b>
    <span class="small muted">${bilgiSatiri(x, true)}</span>${asilSatiri(x)}</span><a class="btn" href="${calisAdresi(x)}" aria-label="Çalış: ${esc(x.ad)}">Çalış</a></div>`).join("")}</div></div>`;
}
function netListeCiz(kutu, net) {
  const d = net.dersler.find(x => x.k === netDers) || [...net.dersler].sort((a, b) => b.kayip - a.kayip)[0];
  const sayi = n => n < 0.5 ? "1’den az" : String(Math.round(n));
  kutu.innerHTML = `<div><h2>Bütün konuların</h2><p class="small muted">Derse dokun. Sayı: TYT'de yaklaşık kaç soru kaçırdığın.</p></div>
    <div class="net-dersler" role="group" aria-label="Ders">${net.dersler.map(x => `<button type="button" data-net="${x.k}" aria-pressed="${x === d}"><span>${x.ad}</span><b>${!x.l.length ? "–" : x.kayip < 0.5 ? "0" : Math.round(x.kayip)}</b></button>`).join("")}</div>
    ${d.l.length ? `<div>${d.l.map(x => `<a class="net-satir" href="${calisAdresi(x)}"><span class="t"><b>${esc(x.ad)}</b><span class="small muted">${bilgiSatiri(x, d.cok)}</span>${asilSatiri(x)}
      <span class="ders-cubuk" aria-hidden="true"><i class="${x.oran < ESIK.zayif ? "zayif" : ""}" style="width:${Math.round(x.oran * 100)}%"></i></span></span>
      <span class="kac small muted">yaklaşık<b class="${x.kayip < 0.5 ? "az" : ""}">${sayi(x.kayip)}</b>soru kaçıyor</span></a>`).join("")}</div>` : `<p class="muted">Bu derste henüz yeterli sonucun yok.</p>`}
    ${d.yeni.length ? `<div><h3>Henüz ölçülmedi</h3><p class="small muted">TYT'de sık çıkıyor ama yeterince soru çözmedin.</p>${d.yeni.map(x => `<div class="net-satir"><span class="t"><b>${esc(x.ad)}</b><span class="small muted">${bilgiSatiri(x, d.cok)}</span></span>
      <a class="btn ghost" href="${adres("kendin", { konu: x.a, adet: 10 })}" aria-label="10 soru çöz: ${esc(x.ad)}">10 soru çöz</a></div>`).join("")}</div>` : ""}
    ${d.ileri.length ? `<p class="small muted">Üst sınıfta işleyeceksin: ${d.ileri.map(x => esc(x.ad)).join(", ")}.</p>` : ""}`;
  kutu.querySelectorAll("[data-net]").forEach(b => b.onclick = () => { netDers = b.dataset.net; netListeCiz(kutu, net); kutu.querySelector(`[data-net="${netDers}"]`).focus(); });
}

// ---- Sabah paragraf: gün gün net, kazanım %, soru süresi (veri yoksa panel hiç görünmez) ----
let PARAGRAF_ONBELLEK = null; // karne yeniden çizilince tekrar indirmesin
async function paragrafKarneCiz(kutu, ctx, o) {
  if (!kutu) return;
  try {
    if (!PARAGRAF_ONBELLEK || PARAGRAF_ONBELLEK.id !== o.id || Date.now() - PARAGRAF_ONBELLEK.t > 60000) PARAGRAF_ONBELLEK = { id: o.id, t: Date.now(), P: await paragrafVerisi(ctx.api, o.id) };
    const P = PARAGRAF_ONBELLEK.P;
    if (ctx.gecerli && !ctx.gecerli()) return;
    if (!P.odevler.length) return; // hiç sabah paragraf testi verilmemiş
    kutu.innerHTML = paragrafPaneli(paragrafAnalizi(P.odevler, P.satirlar, P.sm, o.id), P.kaz, { ogrenci: "Ben", sinifYok: true });
  } catch (err) { console.error(err); }
}

// ---- Hedefim: bölüm → ders ders hedef net → bu ayın ara hedefi → plandasın / gerideysin ----
const BULUNMA = { "tyt-tr": "TYT Türkçede", "tyt-sos": "TYT Sosyalde", "tyt-mat": "TYT Matematikte", "tyt-fen": "TYT Fende", "ayt-mat": "AYT Matematikte",
  "ayt-fiz": "AYT Fizikte", "ayt-kim": "AYT Kimyada", "ayt-bio": "AYT Biyolojide", "ayt-edb": "AYT Edebiyatta", "ayt-tar": "AYT Tarihte", "ayt-cog": "AYT Coğrafyada" };

function hedefHtml(o, dv, kayitlar = []) {
  const km = kazanimBasarisi(dv.denemeler, dv.cevaplar.filter(c => c.onayli), dv.ek);
  const oturan = Object.values(km).filter(r => r.soru >= ESIK.enAzSoru && r.oran >= ESIK.iyi).length;
  const oturanCip = `<span class="pill g" title="En az ${ESIK.enAzSoru} sorusu çıkmış ve %${Math.round(ESIK.iyi * 100)} ve üstü doğru">Oturan kazanım: ${oturan}</span>`;
  const hedef = hedefDersler(o.hedef, o.alan);
  const bl = bloklar(o.alan).filter(b => hedef[b.k] != null);
  if (!bl.length) return `<div class="panel"><div class="bar"><h2>Hedefim</h2>${oturanCip}</div>
    <p>Hedefini hocan belirleyecek. O zamana kadar her deneme, nereden başladığını gösteriyor.</p></div>`;
  // Şimdi: son 60 günün bütün denemeleri (kâğıt, Pazar, yayın). Başlangıç: ilk 60 gün.
  const { simdi, bas } = hedefNetleri(kayitlar);
  const dis = kayitlar.filter(k => k.kaynak === "yayin"), pazar = kayitlar.filter(k => k.kaynak === "uygulama");
  const satirlar = bl.map(b => {
    const t = hedef[b.k], n = simdi[b.k] ? simdi[b.k].net : null, b0 = bas[b.k] ? bas[b.k].net : null;
    const ara = araHedef(t, b0), durum = blokDurumu(n, ara);
    return { ...b, t, n, b0, ara, durum };
  });
  const geride = satirlar.filter(x => x.durum === "geride").sort((a, b) => (b.ara - b.n) - (a.ara - a.n));
  const olculen = satirlar.filter(x => x.durum !== "veri-yok");
  const ozet = geride.length
    ? `${geride.slice(0, 2).map(x => `${BULUNMA[x.k] || x.ad + "'de"} ${f1(x.ara - x.n)} net`).join(", ")} gerideysin — bu hafta önce ${geride.length > 1 ? "bunlar" : "bu"}.`
    : !olculen.length ? "Deneme çözdükçe her dersin burada ölçülecek."
    : olculen.length < satirlar.length ? "Ölçülen derslerde bu ay plandasın" : "Bu ay plandasın";
  const yuzde = (x, t) => Math.round(clamp(x / t, 0, 1) * 100);
  const satir = x => x.durum === "veri-yok" ? `<div class="hm-satir"><div class="hm-ust"><b>${esc(x.ad)}</b><span class="small muted hm-sag">hedef ${f1(x.t)} · <span class="pill n">${esc(DURUM_AD[x.durum])}</span></span></div></div>` : `<div class="hm-satir">
      <div class="hm-ust"><b>${esc(x.ad)}</b><span class="pill ${DURUM_RENK[x.durum]}">${esc(DURUM_AD[x.durum])}</span></div>
      <div class="hm-cubuk" role="img" aria-label="${esc(x.ad)}: şimdi ${f1(x.n)}, bu ay ${f1(x.ara)}, hedef ${f1(x.t)} net">${x.n != null ? `<span class="dolu ${DURUM_RENK[x.durum]}" style="width:${yuzde(x.n, x.t)}%"></span>` : ""}<i style="left:${yuzde(x.ara, x.t)}%" title="Bu ayın hedefi"></i></div>
      <div class="hm-sayi small"><span>Şimdi <b>${x.n == null ? "–" : f1(x.n)}</b>${x.n != null && x.b0 != null && x.n - x.b0 >= 0.5 ? ` <span class="up">▲ ${f1(x.n - x.b0)}</span>` : ""}</span><span>Bu ay <b>${f1(x.ara)}</b></span><span>Hedef <b>${f1(x.t)}</b></span></div>
    </div>`;
  const h = o.hedef || {};
  return `<div class="panel hedefim"><div class="bar"><h2>Hedefim${h.bolum ? ": " + esc(h.bolum) : ""}</h2>${oturanCip}</div>
    ${h.puan ? `<p class="small muted">Yaklaşık puan ${esc(h.puan)}</p>` : ""}
    <p class="hm-ozet${geride.length ? " geride" : ""}">${esc(ozet)}</p>
    <div class="hm-liste">${[...olculen, ...satirlar.filter(x => x.durum === "veri-yok")].map(satir).join("")}</div>
    <p class="small muted">Netler son 60 günün denemelerinden${[pazar.length ? "Pazar denemelerin" : "", dis.length ? "yayın denemelerin" : ""].filter(Boolean).length ? " (" + [pazar.length ? "Pazar denemelerin" : "", dis.length ? "yayın denemelerin" : ""].filter(Boolean).join(" ve ") + " dahil)" : ""}; ▲ ilk denemelerine göre artış, dikey çizgi bu ayın ara hedefi. Hedefler yaklaşıktır.</p></div>`;
}

// Bölüm grafiği: seçili türün bütün denemeleri (kâğıt, Pazar, yayın) tek çizgide; nokta şekli kaynağı gösterir.
function bolumHtml(b, o, kendi = false) {
  const turler = [...new Set(b.liste.map(k => k.tur))];
  if (!turler.length) return `<div class="panel"><h2>${esc(b.ad)} · Nereye gidiyorum?</h2>${bos(`Henüz ${b.ad === "Denemelerim" ? "" : b.ad + " "}denemesi çözülmedi. İlk denemeden sonra grafik burada çıkar.`)}${kendi && b.disTur ? `<a class="btn ghost sm yd-ekle-bag" href="#/deneme?dis=ekle">+ Yayın denemesi ekle</a>` : ""}</div>`;
  // Varsayılan: en son çözülen denemenin türü
  if (!turler.includes(secili[b.k])) secili[b.k] = b.liste[b.liste.length - 1].tur;
  const tur = secili[b.k], pts = b.liste.filter(k => k.tur === tur);
  const enCok = turEnCok(tur, pts);
  const hedef = turHedefi(tur, o.hedef);
  const grafik = netGrafigi([{ ad: sonucTurAdi(tur) + " neti", renk: "var(--accent)", degerler: grafikDegerleri(pts) }], { hedef, enCok, yuk: 200 });
  const yayinVar = pts.some(k => k.kaynak === "yayin" || k.siralama);
  return `<div class="panel">
    <div class="bar"><h2>${esc(b.ad)} · netlerim</h2>
      ${turler.length > 1 ? `<select data-bolum="${b.k}" aria-label="Deneme türü">${turler.map(t => `<option value="${t}" ${t === tur ? "selected" : ""}>${esc(sonucTurAdi(t))}</option>`).join("")}</select>` : `<span class="pill n">${esc(sonucTurAdi(tur))}</span>`}</div>
    ${grafik}
    ${hedef != null ? `<p class="small muted">Kesikli çizgi: hedefin (${o.hedef && o.hedef.bolum ? esc(o.hedef.bolum) + ", " : ""}${f1(hedef)} net bu deneme türünde).</p>` : ""}
    ${yayinVar ? `<p class="small muted">Noktanın üzerine gelince ya da dokununca hangi deneme olduğu${pts.some(k => k.siralama) ? " ve sıralaman" : ""} görünür.</p>` : kendi && tur === b.disTur ? `<p class="small muted">Dışarıda yayın denemesi çözdüysen <a href="#/deneme?dis=ekle">ekle</a>; grafikte burada görünür.</p>` : ""}
    ${tahminHtml(pts, hedef, enCok)}
  </div>`;
}

// "Türkiye sıralaman" kutucuğu: son sıralama, yüzdelik, aynı türdeki bir öncekine göre değişim (küçük sayı daha iyi)
function siralamaTile(dis, kendi) {
  const l = dis.filter(x => Number(x.siralama) > 0);
  const son = l[l.length - 1];
  if (!son) return kendi ? `<div class="tile sira-tile"><span class="k">Türkiye sıralaman</span><span class="v">–</span><a class="d" href="#/deneme?dis=ekle">Yayın denemesi ekle ›</a></div>` : "";
  const ayni = l.filter(x => x.tur === son.tur), onceki = ayni.length > 1 ? ayni[ayni.length - 2] : null;
  const fark = onceki ? Number(onceki.siralama) - Number(son.siralama) : null;
  const yz = ilkYuzde(son.siralama, son.katilimci), sayi = x => Number(x).toLocaleString("tr-TR");
  const deg = fark == null ? `<span class="d flat">${esc(disTurAdi(son.tur))} · ${esc(son.yayin)}</span>`
    : fark > 0 ? `<span class="d up">▲ ${sayi(fark)} sıra yükseldin</span>` : fark < 0 ? `<span class="d down">▼ ${sayi(-fark)} sıra</span>` : `<span class="d flat">▬ aynı sıra</span>`;
  return `<div class="tile sira-tile" title="${esc(son.yayin)} · ${esc(trTarih(son.tarih))} · ${esc(disTurAdi(son.tur))}${onceki ? ` · önceki ${sayi(onceki.siralama)}` : ""}"><span class="k">Türkiye sıralaman · ${esc(disTurAdi(son.tur))}</span><span class="v">${sayi(son.siralama)}</span>${yz ? `<span class="d flat">${esc(yz)}</span>` : ""}${deg}</div>`;
}

// Neredeyim / Nereye gidiyorum / Ne olabilirim (x ekseni hafta: denemeler arası gerçek süre)
function tahminHtml(pts, hedef, enCok) {
  const son = pts[pts.length - 1];
  const ilk = pts[0].tarih;
  const xy = pts.map(p => ({ x: gunFarki(ilk, p.tarih) / 7, y: p.net })).slice(-8);
  const son3 = pts.slice(-3), ort3 = son3.reduce((a, p) => a + p.net, 0) / son3.length;
  const nerede = `<div class="callout"><span class="small muted">Neredeyim?</span><span>Son denemede <b class="big">${f1(son.net)}</b> net</span>
    <span class="small">Son ${son3.length} denemenin ortalaması ${f1(ort3)} net${hedef != null ? ` · hedefe ${son.net >= hedef ? "ulaştın" : f1(hedef - son.net) + " net kaldı"}` : ""}</span></div>`;
  const e = xy.length >= 2 ? egilim(xy) : null;
  if (!e || xy.length < 3) return `<div class="tahmin">${nerede}<div class="callout"><span class="small muted">Nereye gidiyorum?</span><span>Gidişatı görmek için bu türde en az 3 deneme gerekir.</span></div></div>`;
  const sonX = xy[xy.length - 1].x;
  const sd = Math.sqrt(xy.reduce((a, p) => a + (p.y - (e.a + e.b * p.x)) ** 2, 0) / Math.max(1, xy.length - 2));
  const orta = clamp(e.a + e.b * (sonX + 10), 0, enCok), alt = clamp(orta - sd, 0, enCok), ust = clamp(orta + sd, 0, enCok);
  const kac = hedef != null && e.b > 0.05 && son.net < hedef ? Math.ceil((hedef - son.net) / e.b) : null;
  const yon = e.b > 0.1 ? "yükseliyor ▲" : e.b < -0.1 ? "düşüyor ▼" : "yerinde sayıyor ▬";
  return `<div class="tahmin">${nerede}
    <div class="callout"><span class="small muted">Nereye gidiyorum?</span><span>Netin <b>${yon}</b>: haftada ortalama <b>${e.b >= 0 ? "+" : ""}${f1(e.b)}</b> net.</span>
      <span class="small">${hedef == null ? "" : son.net >= hedef ? "Hedefi geçtin. Şimdi kalıcı hâle getirme zamanı." : kac ? `Bu hızla hedefe yaklaşık <b>${kac} haftada</b> ulaşırsın.` : "Şu an hedefe doğru yükselmiyorsun. Aşağıdaki zayıf kazanımlardan başla."}</span></div>
    <div class="callout"><span class="small muted">Ne olabilirim? · 10 hafta sonra</span><span>Bu hızla: <b class="big">${f1(alt)} – ${f1(ust)}</b> net</span>
      <span class="small muted">Tahmin son denemelerin eğilimine bakar; kesin sonuç değil, yön göstergesidir.</span></div>
  </div>`;
}

function aytCanliHtml(ayt, gunluk, aytDis = []) {
  const aytGun = gunluk.filter(g => g.ayt_soru).length, isGunu = Math.min(5, Math.max(1, ((tarihten(bugun()).getDay() + 6) % 7) + 1));
  const son = ayt[ayt.length - 1], sonDis = aytDis[aytDis.length - 1];
  return `<div class="panel ayt-canli"><div class="bar"><h2>AYT'yi canlı tut</h2><span class="pill m">11. sınıf</span></div>
    <p class="small">Şimdilik ana hedef TYT. Okul derslerin AYT konusu; akşam etüdünde birkaç AYT sorusuyla taze tut.</p>
    <div class="kv"><span>Bu hafta AYT sorusu çözdüğün gün</span><span>${aytGun} / ${isGunu}</span>
      <span>Son AYT denemesi</span><span>${son ? esc(son.ad) + " · " + f1(son.net) + " net" : "henüz yok"}</span>
      ${sonDis ? `<span>Son yayın AYT denemesi</span><span>${esc(sonDis.yayin)} · ${f1(sonDis.toplam_net)} net${sonDis.siralama ? " · " + Number(sonDis.siralama).toLocaleString("tr-TR") + ". sıra" : ""}</span>` : ""}</div>
  </div>`;
}

// ---- Geçen hafta: Pazartesi–Pazar özeti. Pzt–Çar açık ve öne çıkar; sonra küçük ve kapalı ----
function haftaOzetiHtml(v, degisim6) {
  const { kayitlar, defter, KZ, odevSatir, gecen, gecenCalisma } = v;
  const [bas, son] = gecen, icinde = t => !!t && String(t).slice(0, 10) >= bas && String(t).slice(0, 10) <= son;
  const sat = [];
  // Denemeler (kâğıt, Pazar, yayın): aynı türdeki bir önceki denemeyle karşılaştır; tür rekoru
  const hafta = kayitlar.filter(s => icinde(s.tarih));
  for (const s of hafta) {
    const ayni = kayitlar.filter(x => x.tur === s.tur), i = ayni.indexOf(s), onceki = i > 0 ? ayni[i - 1] : null;
    const fark = onceki ? s.net - onceki.net : null;
    const rekor = ayni.length > 1 && ayni.every(x => x === s || x.net < s.net);
    const fs = fark == null ? "" : fark > 0.05 ? `<span class="up">▲ +${f1(fark)}</span>` : fark < -0.05 ? `<span class="down">▼ ${f1(fark)}</span>` : `<span class="muted">= aynı</span>`;
    sat.push(`<li>${simgeYazi("deneme")}<b>${esc(sonucTurAdi(s.tur))}${s.kaynak === "yayin" ? " (yayın)" : ""}: ${f1(s.net)} net</b> ${fs}${onceki ? ` <span class="small muted">(önceki ${f1(onceki.net)})</span>` : ""}${rekor ? ` <span class="pill g">Bu türde en iyi netin!</span>` : ""}</li>`);
  }
  if (hafta.some(s => { const ayni = kayitlar.filter(x => x.tur === s.tur), i = ayni.indexOf(s); return i > 0 && s.net < ayni[i - 1].net - 0.5; }))
    sat.push(`<li class="small muted">Düşüş de olur; denemeyi analiz ettiysen neden düştüğünü biliyorsun, gerisi tekrar.</li>`);
  // Çözülen soru: çalışma kaydı + teslim edilen ödevler
  const cal = gecenCalisma.reduce((a, x) => a + (x.dogru || 0) + (x.yanlis || 0) + (x.bos || 0), 0);
  const odv = odevSatir.filter(x => x.teslim && icinde(x.teslim)).reduce((a, x) => a + (x.dogru || 0) + (x.yanlis || 0) + (x.bos || 0), 0);
  if (cal + odv) sat.push(`<li>${simgeYazi("kalem")}<b>${cal + odv} soru çözdün</b> <span class="small muted">(${[cal ? cal + " çalışma" : "", odv ? odv + " ödev" : ""].filter(Boolean).join(" + ")})</span></li>`);
  // Defter: anladım / kalıcı olanlar
  const anl = defter.filter(x => (x.durum === "anladim" || x.durum === "kalici") && icinde(x.anladim_tarih)).length;
  const kal = defter.filter(x => x.durum === "kalici" && icinde(x.guncelleme)).length;
  if (anl || kal) sat.push(`<li>${simgeYazi("defter")}<b>${[anl ? anl + " soru anladım" : "", kal ? kal + " soru kalıcı ✓✓" : ""].filter(Boolean).join(", ")}</b> oldu</li>`);
  // Gelişen kazanımlar (son 6 hafta öncesine göre)
  const gel = Object.entries(degisim6).filter(([, r]) => r.fark != null && r.fark > 0.1).sort((a, b) => b[1].fark - a[1].fark).slice(0, 3);
  if (gel.length) sat.push(`<li>${simgeYazi("yukselis")}<b>Gelişen kazanımlar</b><ul class="hf-kz">${gel.map(([id, r]) => `<li>${esc(kazanimAdi(KZ[id]))} <span class="up">${esc(degisimMetni(r))}</span></li>`).join("")}</ul></li>`);
  const acik = gunNo() <= 2;
  const bos_ = `<p class="small muted">Geçen hafta kayıtlı çalışma yok. Bu hafta küçük bir adımla başla: bir deneme analizi ya da 20 soru.</p>`;
  const ozet = !sat.length ? "kayıt yok" : [hafta.length ? hafta.length + " deneme" : "", cal + odv ? cal + odv + " soru" : "", gel.length ? gel.length + " kazanım ▲" : ""].filter(Boolean).join(" · ") || "özet";
  return `<details class="panel hafta-ozet${acik ? " one" : ""}"${acik ? " open" : ""}>
    <summary><h2>Geçen hafta</h2><span class="small muted">${trTarih(bas)} – ${trTarih(son)} · ${esc(ozet)}</span></summary>
    ${sat.length ? `<ul class="hf-liste">${sat.join("")}</ul>` : bos_}
  </details>`;
}

function haritaHtml(dv, KZ, degisim6 = {}) {
  const km = kazanimBasarisi(dv.denemeler, dv.cevaplar.filter(c => c.onayli), dv.ek);
  const ids = Object.keys(km);
  const y = x => Math.round(x * 100);
  const lejant = `<div class="legend"><span class="kz g">Oturdu %${y(ESIK.iyi)}+</span><span class="kz m">Yarım %${y(ESIK.zayif)}–${y(ESIK.iyi)}</span><span class="kz b">Eksik %${y(ESIK.zayif)} altı</span><span class="kz n">Henüz az soru</span></div>`;
  if (!ids.length) return `<div class="panel"><div class="bar"><h2>Kazanım haritam</h2>${lejant}</div>${bos("Deneme çözdükçe kazanımların burada renklenecek.")}</div>`;
  const dersler = grupla(ids, id => (KZ[id] && KZ[id].ders) || "diger");
  return `<div class="panel"><div class="bar"><h2>Kazanım haritam</h2>${lejant}</div>
    <div class="kmap">${Object.entries(dersler).map(([d, l]) => `<h3>${esc(dersAdi(d))}</h3><div class="row">${sirala(l, id => KZ[id] ? KZ[id].sira : 999).map(id => {
      const r = km[id], dm = degisimMetni(degisim6[id]), yon = !dm ? "" : degisim6[id].fark > 0.05 ? "up" : degisim6[id].fark < -0.05 ? "down" : "flat";
      return `<span class="kz ${basariRengi(r)}" title="${r.soru} sorudan ${r.dogru} doğru (%${Math.round((r.oran || 0) * 100)})${dm ? " · 6 hafta önce → şimdi: " + esc(dm) : ""}">${esc(kazanimAdi(KZ[id]))}${dm ? ` · <span class="kz-deg ${yon}">${esc(dm)}</span>` : r.soru ? " · %" + Math.round(r.oran * 100) : ""}</span>`;
    }).join("")}</div>`).join("")}</div>
    <p class="small muted">Oklu yüzde: önceki haftalardaki başarın → son 6 haftadaki başarın.</p></div>`;
}
