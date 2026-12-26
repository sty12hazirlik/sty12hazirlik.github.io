// Deneme: açık denemeye şık girişi (balon ızgara), kamera yöntemi notu, sonuç listesi ve ders bazında net,
// deneme sonrası analiz (yanlış/boş soruya tek dokunuşla neden → neden başına kaybedilen net).
// Yayın denemelerim: okul/dershane/evde çözülen yayın denemelerinin ders ders D/Y'si, puanı ve Türkiye sıralaması.
import { simgeYazi } from "../core/simge.js";
import { esc, f1, trTarih, dersAdi, SIKLAR, gunAdi, NEDENLER, bugun } from "../core/util.js";
import { onayla, toast, bos, pill } from "../core/ui.js";
import { yonlen, adres } from "../core/router.js";
import { isaretSay } from "../core/kullanim.js";
import { karneKoy } from "./denemeKarne.js";
import { agHatasi, listeOku } from "../lib/cevrimdisi.js";
import { serbestMi } from "../lib/serbest.js";
import { soruKirp, soruBuyutBagla } from "../lib/soruGorsel.js";
import { disTurAdi, disBloklari, ilkYuzde, eskiProgram } from "../core/hedef.js";
import { denemeVerisi, turAdi, denemeAnalizi, odevAnalizi, odevDenemeleri, odevNeti, analizBekleyen, analizDk, kazanimSozlugu, kazanimAdi } from "./ortak.js";

const TASLAK = (oid, did) => `12h-ogr-taslak|${oid}|${did}`;
function taslakOku(oid, did) { try { return JSON.parse(localStorage.getItem(TASLAK(oid, did))) || {}; } catch { return {}; } }
function taslakYaz(oid, did, t) { try { localStorage.setItem(TASLAK(oid, did), JSON.stringify(t)); } catch { /* yer yok */ } }
function taslakSil(oid, did) { try { localStorage.removeItem(TASLAK(oid, did)); } catch { /* yok */ } }

// Hocanın uygulamada açtığı, öğrencinin henüz teslim etmediği denemeler (odev.tur "deneme"); 12. sınıfta "Testlerim"de kalır
function uygBekleyen(odevler = [], satirlar = [], ben) {
  if (eskiProgram(ben)) return [];
  const sm = Object.fromEntries(satirlar.map(s => [s.odev_id, s]));
  return odevler.filter(o => o.tur === "deneme" && !serbestMi(o) && sm[o.id] && !sm[o.id].teslim && o.durum === "acik" && !(o.baslangic && o.baslangic > bugun()))
    .map(o => ({ o, s: sm[o.id] }));
}
function uygSatirHtml({ o, s }) {
  const kagit = o.plan && o.plan.kagit, gec = o.son_tarih && o.son_tarih < bugun();
  const durum = s.basla && !kagit ? pill("Başladın", "a") : o.son_tarih ? pill((gec ? "Gecikti · " : "Son gün ") + trTarih(o.son_tarih), gec ? "b" : "m") : "";
  return `<a class="task odev-satir" href="${adres("odev", { id: o.id })}"><div class="t"><b>${esc(o.ad)}</b>
    <span class="small muted"><b class="deneme-etiket">${o.plan && o.plan.tur === "kts" ? "Haftalık KTS" : kagit ? "Kâğıt deneme" : `Deneme · ${Number(o.sure_dk) || 40} dk`}</b> · ${(o.soru_idler || []).length} soru</span>
    <span class="small">${durum} ${o.plan && o.plan.optik ? "Optik forma işaretle; istersen şıkları burada da işaretleyebilirsin." : kagit ? "Kitapçıkta çöz, şıklarını burada işaretle." : "Açınca “Başla”ya bas, süre başlar."}</span></div><span class="muted" aria-hidden="true">›</span></a>`;
}

// Uzun sonuç listesi: ilk 5 açık, kalanı "N deneme daha" altında (12h-v75)
const kisaltHtml = (l, n = 5) => l.slice(0, n).join("") + (l.length > n ? `<details class="daha-ac"><summary>${l.length - n} deneme daha</summary>${l.slice(n).join("")}</details>` : "");

export async function denemeEkrani(el, params, ctx) {
  const { api, ben } = ctx;
  let dv, defter, saat, KZ, disListe, odevler, odevSatir;
  try {
    [dv, defter, saat, KZ, disListe, odevler, odevSatir] = await Promise.all([denemeVerisi(api, ben.id), api.defter({ ogrenci_id: ben.id }), api.ayar("deneme_saati").catch(() => null), kazanimSozlugu(api),
      api.disDenemeler({ ogrenci_id: ben.id }).catch(() => []), api.odevler().catch(() => []), api.odevOgrencileri({ ogrenci_id: ben.id }).catch(() => [])]);
  } catch (e) {
    // İnternet yoksa: Ödevler listesinin telefondaki kopyasından açık denemeler (çözme ekranı internetsiz de açılır)
    const L = agHatasi(e) ? await listeOku(ben.id) : null;
    if (!L) throw e;
    if (!ctx.gecerli()) return;
    const l = uygBekleyen(L.odevler, L.satirlar, ben);
    el.innerHTML = `<div class="cevrimdisi-durum">İnternet yok. Sonuçların internet gelince görünür.</div>
      <div class="panel"><div class="bar"><h2>Açık deneme</h2></div>${l.length ? `<div class="tasks">${l.map(uygSatirHtml).join("")}</div>` : bos("Telefonda açık deneme yok.")}</div>`;
    return;
  }
  if (!ctx.gecerli()) return;
  const uygB = uygBekleyen(odevler, odevSatir, ben);
  // Karnem'den "Yayın denemesi ekle" ile gelindi (#/deneme?dis=ekle): form açık gelir; adres sadeleşir
  const disAc = params.dis === "ekle";
  Object.assign(DF, { acik: disAc, duz: null, tur: null });
  if (disAc) {
    delete params.dis;
    try { history.replaceState(null, "", "#/deneme"); } catch { /* yok */ }
  }
  const cevapMap = Object.fromEntries(dv.cevaplar.map(c => [c.deneme_id, c]));
  const aciklar = dv.denemeler.filter(d => d.durum === "acik");
  // 12. sınıf (eski program) sınıfın kâğıt denemelerine girmez; yayın denemelerini ve ÖSYM sınavlarını kendisi çözer
  const eski = eskiProgram(ben);
  const bekleyen = eski ? [] : aciklar.filter(d => !cevapMap[d.id]);
  const saatMetni = d => `${gunAdi(d.tarih)} ${trTarih(d.tarih)}${saat ? " · " + esc(saat) : ""}`;
  const defterSay = did => defter.filter(f => f.deneme_id === did).length;
  const analiz = s => denemeAnalizi(defter, s.deneme.id, s.cevap.cevaplar);

  // Az önce gönderilen denemenin sonucu
  let ust = "";
  if (params.sonuc && cevapMap[params.sonuc] && !cevapMap[params.sonuc].onayli) {
    const d = dv.dm[params.sonuc];
    ust = `<div class="result"><span class="small">${esc(d.ad)}</span><span class="big">Gönderildi ✓</span>
      <span>Netin ve yanlışların, hocan denemeyi kapatınca burada ve soru defterinde görünecek. Herkes bitirmeden cevap anahtarı açılmaz.</span></div>`;
  } else if (params.sonuc && cevapMap[params.sonuc]) {
    const c = cevapMap[params.sonuc], d = dv.dm[params.sonuc], t = toplamlar(c);
    ust = `<div class="result"><span class="small">${esc(d.ad)} · gönderildi</span><span class="big">${f1(c.toplam_net)} net</span>
      <span>${t.d} doğru · ${t.y} yanlış · ${t.b} boş</span>
      <span><b>${defterSay(d.id)} soru</b> soru defterine düştü. Önce her birine neden seç (${analizDk(defterSay(d.id))} dk), sonra defterde yeniden çöz.</span>
      <div class="row-gap">${(() => { const A = denemeAnalizi(defter, d.id, c.cevaplar); return A.eksik ? analizBtn(d, A) : ""; })()}<a class="btn sm ghost" href="#/defter">Soru defterime git</a></div></div>`;
  }
  // Karne (12h-v82): sonucu çıkan kâğıt denemede kendiliğinden, listedeki "Karne" düğmesinden (k:/y: kaydı) istenince
  const karneId = params.karne || (params.sonuc && cevapMap[params.sonuc] && cevapMap[params.sonuc].onayli ? "k:" + params.sonuc : null);
  if (params.karne) ust = `<p class="muted">Karnen hazırlanıyor…</p>`;
  // Deneme sonrası analiz
  // Uygulamada çözülen denemeler (ödev türü "deneme"): sorular soru_id ile defterde
  const odevD = odevDenemeleri(odevler, odevSatir);
  const analizS = params.analiz ? dv.sonuclar.find(s => s.deneme.id === params.analiz) : null;
  const analizO = !analizS && params.odev ? odevD.find(x => x.odev.id === params.odev) : null;
  if (analizS || analizO) ust = `<div class="panel analiz" id="analiz"></div>`;
  // Uygulama denemesinde sorunun görseli soru bankasından gelir
  let SM = {};
  if (analizO) {
    SM = Object.fromEntries((await api.sorular({ idler: analizO.odev.soru_idler }).catch(() => [])).map(s => [s.id, s]));
    if (!ctx.gecerli()) return;
  }
  else if (!ust) {
    // En yeni deneme (hocanın girdiği ya da uygulamada çözülen) analiz bekliyorsa üstte hatırlat
    const an = analizBekleyen(dv, defter, odevler, odevSatir);
    if (an) ust = `<div class="note analiz-hatirlat"><span><b>${esc(gunAdi(an.tarih))} denemeni analiz et.</b> ${an.eksik === an.adet ? `${an.adet} yanlış/boş sorunun` : `${an.adet} yanlış/boştan ${an.eksik} sorunun`} her birine tek dokunuşla neden seç; nerede net kaybettiğini gör.</span><a class="btn sm" href="${esc(an.href)}">Analiz et · ${analizDk(an.eksik)} dk</a></div>`;
  }

  const secilen = bekleyen.find(d => d.id === params.id) || null;
  let acikHtml;
  if (!bekleyen.length) acikHtml = uygB.length ? "" : eski ? `<p class="small muted">ÖSYM'nin çıkmış sınavlarını <a href="${adres("cikmis")}">Çıkmış sınavlar</a>'da süreli çöz. Yayın denemesi sonucunu aşağıdan gir.</p>`
    : bos("Şu an cevap bekleyen açık deneme yok. Hocan yeni denemeyi açınca burada görünecek.");
  else acikHtml = bekleyen.map(d => {
    if (d.yontem === "kamera") return `<div class="deneme-acik"><div class="bar"><h3>${esc(d.ad)}</h3>${pill(saatMetni(d), "m")}</div>
      <div class="note">Bu denemenin optiğini <b>hocan okutacak</b>: kâğıtta çöz, optik formunu <b>Pazartesi hocana ver</b>. Yanlış ve boşların sonra deftere düşer.</div></div>`;
    if (secilen && secilen.id === d.id) return girisHtml(d, ben.id, saatMetni(d));
    const dolu = Object.keys(taslakOku(ben.id, d.id)).length;
    return `<div class="deneme-acik"><div class="bar"><h3>${esc(d.ad)}</h3>${pill(saatMetni(d), "m")}</div>
      <div class="bar"><span class="small muted">${d.sorular.length} soru${dolu ? ` · ${dolu} işaretli (kaydedildi)` : ""}</span><button class="btn sm" data-ac="${esc(d.id)}">Cevaplarımı gir</button></div></div>`;
  }).join("");

  // Sonuç listesi (en yeni üstte)
  const sonuclar = [...dv.sonuclar].reverse();
  const bekleyenOnay = dv.cevaplar.filter(c => !c.onayli && dv.dm[c.deneme_id]);
  el.innerHTML = `<div id="ustKap" class="karne-kap">${ust}</div>
    <div class="panel"><div class="bar"><h2>Açık deneme</h2></div>${uygB.length ? `<div class="tasks">${uygB.map(uygSatirHtml).join("")}</div>` : ""}${acikHtml}</div>
    <div class="panel"><div class="bar"><h2>Sonuçlarım</h2><span class="small muted">${sonuclar.length + odevD.length} deneme</span></div>
      ${bekleyenOnay.map(c => `<div class="note">${esc(dv.dm[c.deneme_id].ad)}: cevapların alındı. Sonucun, hocan denemeyi kapatınca gelecek.</div>`).join("")}
      ${odevD.length ? `<h3 class="ders-bas">Uygulamada çözdüklerim</h3><div class="sonuclar">${kisaltHtml(odevD.map(x => odevSonucHtml(x, odevAnalizi(defter, x.odev, x.satir))))}</div>` : ""}
      ${sonuclar.length ? `${odevD.length ? `<h3 class="ders-bas">Kâğıtta çözdüklerim</h3>` : ""}<div class="sonuclar">${kisaltHtml(sonuclar.map(s => sonucHtml(s, defterSay(s.deneme.id), analiz(s))))}</div>` : odevD.length ? "" : bos("Henüz sonuçlanan denemen yok.")}
    </div>
    <div class="panel yd-panel" id="disKap"></div>`;

  if (karneId && !analizS && !analizO) {
    const kap = el.querySelector("#ustKap"), n = karneId.startsWith("k:") ? defterSay(karneId.slice(2)) : 0;
    karneKoy(kap, ctx, karneId, { ek: n ? `<p class="small">Yanlış ve boşlarından ${n} soru <a href="#/defter">defterinde</a>.</p>` : "" })
      .then(oldu => { if (!oldu && params.karne && ctx.gecerli()) kap.innerHTML = `<p class="muted">Bu denemenin karnesi yok.</p>`; })
      .catch(e => { console.warn(e); if (params.karne && ctx.gecerli()) kap.innerHTML = `<p class="muted">Karne hazırlanamadı. Sayfayı yenileyip yeniden dene.</p>`; });
  }
  const disKap = el.querySelector("#disKap");
  disCiz(disKap, ctx, disListe);
  if (disAc) disKap.scrollIntoView({ block: "start" });
  el.querySelectorAll("[data-ac]").forEach(b => b.onclick = () => yonlen("deneme", { id: b.dataset.ac }));
  if (analizS) analizBagla(el.querySelector("#analiz"), denemeKaynagi(analizS, defter), defter, KZ, ctx);
  else if (analizO) analizBagla(el.querySelector("#analiz"), odevKaynagi(analizO, defter, SM), defter, KZ, ctx);
  if (secilen && secilen.yontem !== "kamera") girisBagla(el, secilen, ctx);
}

function toplamlar(c) {
  const t = { d: 0, y: 0, b: 0 };
  for (const k in c.net || {}) { t.d += c.net[k].d; t.y += c.net[k].y; t.b += c.net[k].b; }
  return t;
}

const analizBtn = (d, A, cl = "") => `<a class="btn sm ${cl}" href="#/deneme?analiz=${encodeURIComponent(d.id)}">Analiz et · ${analizDk(A.eksik)} dk</a>`;

function sonucHtml(s, defterAdet, A) {
  const c = s.cevap, t = toplamlar(c);
  const durum = !A.liste.length ? "" : A.tamam ? `<span class="pill g">Analiz ✓</span>` : `<span class="pill m">Analiz bekliyor</span>`;
  return `<details class="sonuc"><summary><span class="ad"><b>${esc(s.deneme.ad)}</b><span class="small muted">${trTarih(s.deneme.tarih, true)} · ${esc(turAdi(s.deneme.tur))}</span>${durum}</span><span class="net">${f1(s.net)}<small> net</small></span></summary>
    <div class="scroll"><table><thead><tr><th>Ders</th><th class="num">Doğru</th><th class="num">Yanlış</th><th class="num">Boş</th><th class="num">Net</th></tr></thead><tbody>
      ${Object.entries(c.net || {}).map(([d, r]) => `<tr><td>${esc(dersAdi(d))}</td><td class="num">${r.d}</td><td class="num">${r.y}</td><td class="num">${r.b}</td><td class="num"><b>${f1(r.net)}</b></td></tr>`).join("")}
      <tr><td><b>Toplam</b></td><td class="num">${t.d}</td><td class="num">${t.y}</td><td class="num">${t.b}</td><td class="num"><b>${f1(s.net)}</b></td></tr></tbody></table></div>
    <div class="bar"><span class="small muted">${c.kaynak === "kamera" ? "Optiğin hocan tarafından okutuldu." : "Cevaplarını sen girdin."} Soru defterine ${defterAdet} soru düştü.</span><span class="row-gap"><a class="btn sm" href="${adres("deneme", { karne: "k:" + s.deneme.id })}">Karne</a>${A.liste.length ? (A.tamam ? `<a class="btn ghost sm" href="#/deneme?analiz=${encodeURIComponent(s.deneme.id)}">Analizi gör</a>` : analizBtn(s.deneme, A)) : ""}<a class="btn ghost sm" href="#/defter">Defterde aç</a></span></div>
  </details>`;
}

// ---- Deneme sonrası analiz: yanlış/boş sorulara neden, neden başına kaybedilen net ----
const f2 = x => (Math.round(x * 100) / 100).toLocaleString("tr-TR");
const NEDEN_IPUCU = {
  bilgi: "→ defterde; konu videosu izle, öğretmene sor",
  sure: "→ denemede önce kolayları çöz, takıldığını işaretleyip geç",
  yorum: "→ soru kökünü iki kez oku, olumsuz ifadenin altını çiz",
};
function ozetHtml(A, s) { // s: {net}
  const N = A.neden, sat = [];
  const kolay = ["dikkat", "islem"].filter(k => N[k]);
  const kolayNet = kolay.reduce((a, k) => a + N[k].net, 0);
  if (kolay.length) {
    const ad = kolay.map(k => k === "dikkat" ? "dikkat" : "işlem").join(" ve ");
    sat.push(`<li class="kolay"><b>${esc(ad[0].toLocaleUpperCase("tr-TR") + ad.slice(1))} hatasından ${f2(kolayNet)} net kaybettin</b> (kolay kazanılır!)</li>`);
  }
  for (const k of ["bilgi", "sure", "yorum"]) if (N[k]) sat.push(`<li><b>${esc(NEDENLER[k])}: ${N[k].soru} soru</b> <span class="muted">(${f2(N[k].net)} net)</span> ${esc(NEDEN_IPUCU[k])}</li>`);
  if (A.eksik) sat.push(`<li class="muted">${A.eksik} soru daha neden bekliyor.</li>`);
  const tamam = A.tamam ? `<p class="analiz-tamam">Analiz tamam ✓ ${kolayNet ? `Dikkat ve işlemi toparlasan bu denemede netin <b>${f2(s.net)} → ${f2(s.net + kolayNet)}</b> olurdu.` : "Bütün yanlışların defterinde; şimdi yeniden çözme zamanı."}</p>` : "";
  return `<p class="small muted">Bu denemede yanlış ve boşlardan toplam <b>${f2(A.toplam)} net</b> kaybın var (yanlış 1,25 · boş 1 net).</p>
    ${sat.length ? `<ul class="analiz-ozet">${sat.join("")}</ul>` : ""}${tamam}`;
}

// Analiz kaynağı: hocanın girdiği deneme (deneme_id + soru no) ya da uygulamada çözülen deneme (ödev, soru_id)
function denemeKaynagi(s, defter) {
  const d = s.deneme, cev = s.cevap.cevaplar || {};
  const sq = Object.fromEntries((d.sorular || []).map(q => [q.no, q]));
  return { ad: d.ad, net: s.net, hesapla: () => denemeAnalizi(defter, d.id, cev), dogru: x => x.dogru || (sq[x.no] && sq[x.no].ans) || "?", SM: {} };
}
function odevKaynagi({ odev, satir }, defter, SM = {}) {
  const a = satir.anahtar || {};
  return { ad: odev.ad, net: odevNeti(satir), hesapla: () => odevAnalizi(defter, odev, satir), dogru: x => a[x.soru_id] || x.dogru || "?", SM, odevId: odev.id };
}

function analizBagla(kap, K, defter, KZ, ctx) {
  const ciz = () => {
    const A = K.hesapla();
    if (!A.liste.length) { kap.innerHTML = `<div class="bar"><h2>Analiz: ${esc(K.ad)}</h2></div>${bos("Bu denemede yanlış ya da boş sorun yok. Tebrikler!")}`; return; }
    kap.innerHTML = `<div class="bar"><h2>Analiz: ${esc(K.ad)}</h2><span class="pill ${A.tamam ? "g" : "m"}">${A.liste.length - A.eksik} / ${A.liste.length}</span></div>
      <p class="small">Her soru için <b>neden</b> yanlış ya da boş olduğunu seç. Dürüst ol; bu yalnız senin için.</p>
      <div class="analiz-ozet-kap">${ozetHtml(A, K)}</div>
      <div class="analiz-liste">${A.liste.map(x => {
        const no = A.no(x), v = A.cevap(x), dogru = esc(K.dogru(x)), soru = x.soru_id && K.SM[x.soru_id];
        return `<div class="an-satir${x.neden ? " tamam" : ""}">
          <div class="an-ust"><b>Soru ${no}</b><span class="pill n">${esc(dersAdi(x.ders))}</span>
            <span class="pill ${v ? "b" : "n"}">${v ? `Yanlış · sen ${esc(v)}, doğru ${dogru}` : `Boş · doğru ${dogru}`}</span>
            <span class="an-kayip">−${f2(A.kayip(x))} net</span></div>
          <span class="small muted">${esc(kazanimAdi(KZ[x.kazanim_id]))}</span>
          ${soru ? `<details class="an-gorsel"><summary class="small">Soruyu gör</summary>${soruKirp(soru, { alt: `Soru ${no}` })}</details>`
            : x.gorsel_yol ? `<details class="an-gorsel"><summary class="small">Soruyu gör</summary><div data-yol="${esc(x.gorsel_yol)}" class="small muted">Yükleniyor…</div></details>` : ""}
          <div class="chips" role="group" aria-label="Soru ${no} nedeni">${Object.entries(NEDENLER).map(([n, ad]) => `<button class="chip" data-id="${esc(x.id)}" data-ned="${n}" aria-pressed="${x.neden === n}">${esc(ad)}</button>`).join("")}</div>
        </div>`;
      }).join("")}</div>
      <div class="bar"><a class="btn ghost sm" href="${K.odevId ? adres("odev", { id: K.odevId }) : "#/deneme"}">${K.odevId ? "‹ Sonuca dön" : "Kapat"}</a>${A.tamam ? `<a class="btn sm" href="#/defter?durum=acik">Defterde yeniden çöz</a>` : ""}</div>`;
    if (Object.keys(K.SM).length) soruBuyutBagla(kap, Object.values(K.SM));
    kap.querySelectorAll("[data-ned]").forEach(b => b.onclick = async () => {
      const x = defter.find(y => y.id === b.dataset.id), ned = x.neden === b.dataset.ned ? null : b.dataset.ned;
      const once = K.hesapla().tamam;
      try {
        Object.assign(x, await ctx.api.defterGuncelle(x.id, { neden: ned }));
        // Yeniden çizimde sayfa zıplamasın: dokunulan düğme aynı yerde kalsın
        const y0 = b.getBoundingClientRect().top; ciz();
        const yeni = kap.querySelector(`[data-id="${CSS.escape(x.id)}"][data-ned="${b.dataset.ned}"]`);
        if (yeni) window.scrollBy(0, yeni.getBoundingClientRect().top - y0);
        if (!once && K.hesapla().tamam) toast("Analiz tamam ✓ Netini nerede kaybettiğini artık biliyorsun.");
      } catch (e) { toast(e.message); }
    });
    kap.querySelectorAll(".an-gorsel").forEach(g => g.addEventListener("toggle", async () => {
      const yer = g.querySelector("[data-yol]"); if (!g.open || !yer) return;
      try { const u = await ctx.api.gorselUrl(yer.dataset.yol); if (u) yer.outerHTML = `<img src="${esc(u)}" alt="Soru ${esc(String(g.closest(".an-satir").querySelector("b").textContent))} görseli" loading="lazy">`; else yer.textContent = "Görsel bulunamadı."; }
      catch { yer.textContent = "Görsel yüklenemedi."; }
    }));
  };
  ciz();
  kap.scrollIntoView({ block: "start" });
}

// Uygulamada çözülen deneme satırı (Sonuçlarım)
function odevSonucHtml({ odev, satir }, A) {
  const durum = !A.liste.length ? "" : A.tamam ? `<span class="pill g">Analiz ✓</span>` : `<span class="pill m">Analiz bekliyor</span>`;
  const href = "#/deneme?odev=" + encodeURIComponent(odev.id);
  return `<div class="sonuc odev-sonuc"><div class="bar"><span class="ad"><b>${esc(odev.ad)}</b><span class="small muted">${trTarih(satir.teslim, true)} · ${satir.dogru || 0} D · ${satir.yanlis || 0} Y · ${satir.bos || 0} B</span>${durum}</span><span class="net">${f2(odevNeti(satir))}<small> net</small></span></div>
    <div class="row-gap"><a class="btn ghost sm" href="${adres("odev", { id: odev.id })}">Karneyi ve soruları aç</a>${A.liste.length ? (A.tamam ? `<a class="btn ghost sm" href="${href}">Analizi gör</a>` : `<a class="btn sm" href="${href}">Analiz et · ${analizDk(A.eksik)} dk</a>`) : ""}</div></div>`;
}

function girisHtml(d, oid, saatMetni) {
  const t = taslakOku(oid, d.id);
  let onceki = null, satirlar = "";
  for (const s of d.sorular) {
    if (s.ders !== onceki) { if (onceki !== null) satirlar += `</div>`; satirlar += `<h3 class="ders-bas">${esc(dersAdi(s.ders))}</h3><div class="bubbles two">`; onceki = s.ders; }
    const v = t[s.no];
    satirlar += `<div class="brow"><span class="no">${s.no}</span><div class="opts">${SIKLAR.map(o => `<button class="opt" data-no="${s.no}" data-o="${o}" aria-pressed="${v === o}" aria-label="Soru ${s.no} ${o}">${o}</button>`).join("")}<button class="opt blank" data-no="${s.no}" data-o="" aria-pressed="${v === ""}" aria-label="Soru ${s.no} boş">Boş</button></div></div>`;
  }
  if (onceki !== null) satirlar += `</div>`;
  return `<div class="deneme-acik"><div class="bar"><h3>${esc(d.ad)}</h3>${pill(saatMetni, "m")}</div>
    <p class="small muted">Kâğıtta çöz, şıklarını buraya işaretle. Gönderene kadar yalnız bu telefonda durur; gönderdikten sonra değiştiremezsin.${d.yontem === "ikisi" ? " İstersen optiğini Pazartesi hocana da verebilirsin." : ""}</p>
    ${satirlar}
    <div class="gonder-cubugu bar"><span class="muted" id="sayac"></span><button class="btn" id="gonder">Gönder</button></div></div>`;
}

function girisBagla(el, d, ctx) {
  const oid = ctx.ben.id, t = taslakOku(oid, d.id);
  const sayacYaz = () => {
    const isaretli = d.sorular.filter(s => t[s.no]).length, bosS = d.sorular.filter(s => t[s.no] === "").length;
    el.querySelector("#sayac").textContent = `${isaretli} işaretli · ${bosS} boş · ${d.sorular.length - isaretli - bosS} dokunulmadı`;
  };
  el.querySelectorAll(".opt[data-no]").forEach(b => b.onclick = () => {
    const no = b.dataset.no, o = b.dataset.o;
    if (t[no] === o) delete t[no]; else { if (o) isaretSay(`${d.id}:${no}`); t[no] = o; }
    el.querySelectorAll(`.opt[data-no="${no}"]`).forEach(x => x.setAttribute("aria-pressed", String(t[no] === x.dataset.o)));
    taslakYaz(oid, d.id, t); sayacYaz();
  });
  sayacYaz();
  el.querySelector("#gonder").onclick = async () => {
    const isaretli = d.sorular.filter(s => t[s.no]).length, bosS = d.sorular.length - isaretli;
    const ok = await onayla(`${isaretli} soru işaretli${bosS ? `, ${bosS} soru boş sayılacak` : ""}. Gönderdikten sonra değiştiremezsin. Gönderilsin mi?`, "Evet, gönder", "Vazgeç");
    if (!ok) return;
    const b = el.querySelector("#gonder"); b.disabled = true; b.textContent = "Gönderiliyor…";
    try {
      const cevaplar = Object.fromEntries(d.sorular.map(s => [String(s.no), t[s.no] || null]));
      await ctx.api.cevapKaydet({ deneme_id: d.id, ogrenci_id: oid, cevaplar, kaynak: "ogrenci", onayli: false });
      taslakSil(oid, d.id);
      toast("Cevapların gönderildi.");
      yonlen("deneme", { sonuc: d.id });
    } catch (e) { toast(e.message); b.disabled = false; b.textContent = "Gönder"; }
  };
}

// ---- Yayın denemelerim (dış denemeler): ders ders D/Y, canlı net, puan ve Türkiye sıralaması ----
const DF = { acik: false, duz: null, tur: null }; // form açık mı, düzenlenen kaydın id'si, seçili tür
const DIS_SON = "12h-dis-son"; // son girilen yayın ve tür (bu cihazda)
function disSon() { try { return JSON.parse(localStorage.getItem(DIS_SON)) || {}; } catch { return {}; } }
function disSonYaz(v) { try { localStorage.setItem(DIS_SON, JSON.stringify(v)); } catch { /* yer yok */ } }
const sayi = n => Number(n).toLocaleString("tr-TR");
const kisaAd = ad => ad.replace(/^(TYT|AYT) /, "");
const blokNet = r => (Number(r.d) || 0) - (Number(r.y) || 0) / 4;
const siraMetni = x => x.siralama ? `${sayi(x.siralama)}. sıra${x.katilimci ? " · " + ilkYuzde(x.siralama, x.katilimci) : ""}` : "";

function disTurleri(alan, duz) {
  const l = alan === "EA" ? ["tyt", "ayt-ea"] : alan === "SAY" ? ["tyt", "ayt-say"] : ["tyt", "ayt-say", "ayt-ea"];
  if (duz && !l.includes(duz.tur)) l.push(duz.tur);
  return l;
}

function disCiz(kap, ctx, liste) {
  const { ben, api } = ctx;
  const duz = DF.duz ? liste.find(x => x.id === DF.duz) : null;
  if (DF.duz && !duz) DF.duz = null;
  const formAcik = DF.acik || !!duz;
  kap.innerHTML = `<div class="bar"><h2>Yayın denemelerim</h2>${formAcik ? "" : `<button class="btn sm" id="disEkle">+ Yayın denemesi ekle</button>`}</div>
    ${formAcik ? disFormHtml(ben, duz, liste) : `<p class="small muted">Dışarıda çözdüğün yayın denemelerini (Türkiye geneli dahil) buraya yaz; netin ve sıralaman Durumum'da görünür.</p>`}
    ${liste.length ? `<div class="sonuclar">${liste.map(x => disSatirHtml(x, x.id === DF.duz)).join("")}</div>` : formAcik ? "" : bos("Henüz yayın denemesi eklemedin.")}`;
  const yeniden = async () => { try { liste = await api.disDenemeler({ ogrenci_id: ben.id }); } catch { /* eldeki liste */ } disCiz(kap, ctx, liste); };
  const ekle = kap.querySelector("#disEkle");
  if (ekle) ekle.onclick = () => { Object.assign(DF, { acik: true, duz: null, tur: null }); disCiz(kap, ctx, liste); kap.querySelector("input[name=yayin]")?.focus(); };
  kap.querySelectorAll("[data-dis-duz]").forEach(b => b.onclick = () => {
    const x = liste.find(y => y.id === b.dataset.disDuz); if (!x) return;
    Object.assign(DF, { acik: true, duz: x.id, tur: x.tur }); disCiz(kap, ctx, liste); kap.scrollIntoView({ block: "start" });
  });
  kap.querySelectorAll("[data-dis-sil]").forEach(b => b.onclick = async () => {
    const x = liste.find(y => y.id === b.dataset.disSil); if (!x) return;
    if (!await onayla(`${x.yayin} (${trTarih(x.tarih)}, ${disTurAdi(x.tur)}) silinsin mi? Geri alınamaz.`, "Evet, sil", "Vazgeç")) return;
    try { await api.disDenemeSil(x.id); if (DF.duz === x.id) Object.assign(DF, { acik: false, duz: null }); toast("Silindi."); await yeniden(); }
    catch (e) { toast(e.message); }
  });
  if (formAcik) disFormBagla(kap, ctx, duz, yeniden);
}

function disSatirHtml(x, duzenleniyor) {
  const bl = disBloklari(x.tur).filter(b => x.bloklar && x.bloklar[b.k]);
  const sira = siraMetni(x);
  return `<details class="sonuc yd-sonuc${duzenleniyor ? " duz" : ""}"><summary><span class="ad"><b>${esc(x.yayin)}</b><span class="small muted">${trTarih(x.tarih, true)} · ${esc(disTurAdi(x.tur))}</span>${sira ? `<span class="pill a">${esc(sira)}</span>` : ""}</span><span class="net">${f1(x.toplam_net)}<small> net</small></span></summary>
    ${bl.length ? `<div class="scroll"><table><thead><tr><th>Ders</th><th class="num">Doğru</th><th class="num">Yanlış</th><th class="num">Net</th></tr></thead><tbody>
      ${bl.map(b => { const r = x.bloklar[b.k]; return `<tr><td>${esc(kisaAd(b.ad))}</td><td class="num">${Number(r.d) || 0}</td><td class="num">${Number(r.y) || 0}</td><td class="num"><b>${f2(blokNet(r))}</b></td></tr>`; }).join("")}
      <tr><td><b>Toplam</b></td><td></td><td></td><td class="num"><b>${f2(x.toplam_net || 0)}</b></td></tr></tbody></table></div>` : ""}
    ${x.puan != null || x.siralama ? `<div class="kv">${x.puan != null ? `<span>Puan</span><span>${esc(sayi(x.puan))}</span>` : ""}${x.siralama ? `<span>Türkiye sıralaman</span><span>${esc(sayi(x.siralama))}${x.katilimci ? " / " + esc(sayi(x.katilimci)) : ""}</span>` : ""}${x.siralama && x.katilimci ? `<span>Yüzdelik</span><span>${esc(ilkYuzde(x.siralama, x.katilimci))}</span>` : ""}</div>` : ""}
    ${x.not ? `<p class="small muted">${simgeYazi("kalem")}${esc(x.not)}</p>` : ""}
    <div class="row-gap">${bl.length ? `<a class="btn sm" href="${adres("deneme", { karne: "y:" + x.id })}">Karne</a>` : ""}<button class="btn ghost sm" data-dis-duz="${esc(x.id)}">Düzenle</button><button class="btn ghost sm yd-sil" data-dis-sil="${esc(x.id)}">Sil</button></div>
  </details>`;
}

function disFormHtml(ben, duz, liste) {
  const son = disSon(), turler = disTurleri(ben.alan, duz);
  const tur = DF.tur && turler.includes(DF.tur) ? DF.tur : duz ? duz.tur : turler.includes(son.tur) ? son.tur : "tyt";
  DF.tur = tur;
  const yayinlar = [...new Set(liste.map(x => x.yayin).filter(Boolean))];
  const v = a => duz && duz[a] != null ? esc(duz[a]) : "";
  const ekAcik = duz && (duz.puan != null || duz.siralama || duz.katilimci);
  return `<form id="disForm" class="form-yigin yd-form" autocomplete="off" novalidate>
    ${duz ? `<p class="small"><b>Düzenliyorsun:</b> ${esc(duz.yayin)} · ${trTarih(duz.tarih)}</p>` : ""}
    <div class="chips yd-tur" role="group" aria-label="Deneme türü">${turler.map(t => `<button type="button" class="chip" data-tur="${t}" aria-pressed="${t === tur}">${esc(disTurAdi(t))}</button>`).join("")}</div>
    <div class="grid2 sik">
      <label class="f">Tarih<input name="tarih" type="date" max="${bugun()}" value="${duz ? esc(duz.tarih) : bugun()}" required></label>
      <label class="f">Yayın<input name="yayin" type="text" list="disYayinlar" maxlength="60" placeholder="Ör. 3D, Limit, Özdebir" enterkeyhint="next" value="${duz ? esc(duz.yayin) : esc(son.yayin || "")}" required></label>
    </div>
    <datalist id="disYayinlar">${yayinlar.map(y => `<option value="${esc(y)}"></option>`).join("")}</datalist>
    <div class="yd-bloklar" id="disBloklar">${disBlokSatirlari(tur, duz && duz.tur === tur ? duz.bloklar : null)}</div>
    <div class="yd-toplam" aria-live="polite"><span>Toplam</span><b id="disToplam">–</b><small>net</small></div>
    <details class="yd-ek"${ekAcik ? " open" : ""}><summary>Puan ve Türkiye sıralaması <span class="muted">(isteğe bağlı)</span></summary>
      <p class="small muted">Yayının sonuç sayfasında yazar.</p>
      <div class="grid3 sik">
        <label class="f">Puan<input name="puan" type="number" inputmode="decimal" min="0" max="600" step="any" enterkeyhint="next" value="${v("puan")}"></label>
        <label class="f">Sıralaman<input name="siralama" type="number" inputmode="numeric" min="1" step="1" enterkeyhint="next" value="${v("siralama")}"></label>
        <label class="f">Katılımcı<input name="katilimci" type="number" inputmode="numeric" min="1" step="1" enterkeyhint="next" value="${v("katilimci")}"></label>
      </div>
    </details>
    <label class="f">Not (isteğe bağlı)<input name="not" type="text" maxlength="140" placeholder="Ör. Süre yetmedi, fen boş kaldı" enterkeyhint="done" value="${v("not")}"></label>
    <p class="small yd-hata" id="disHata" role="alert"></p>
    <div class="row-gap"><button class="btn" type="submit">${duz ? "Değişikliği kaydet" : "Kaydet"}</button><button class="btn ghost" type="button" id="disVazgec">Vazgeç</button></div>
  </form>`;
}

function disBlokSatirlari(tur, deger) {
  const inp = (b, a, ad) => `<input name="${a}-${b.k}" type="number" inputmode="numeric" min="0" max="${b.soru}" step="1" enterkeyhint="next" aria-label="${esc(b.ad)} ${ad}" class="${a}" value="${deger && deger[b.k] && deger[b.k][a] != null ? esc(deger[b.k][a]) : ""}">`;
  return `<div class="yd-blok yd-bas small muted" aria-hidden="true"><span>Ders</span><span>Doğru</span><span>Yanlış</span><span>Net</span></div>`
    + disBloklari(tur).map(b => `<div class="yd-blok" data-blok="${b.k}"><span class="ad"><b>${esc(kisaAd(b.ad))}</b><small class="muted">${b.soru} soru</small></span>${inp(b, "d", "doğru")}${inp(b, "y", "yanlış")}<output class="net">–</output></div>`).join("");
}

// Formdaki blok değerleri: {bloklar, toplam, hatalar}. Hiç yazılmayan ders kaydedilmez.
function disOku(form, tur) {
  const bloklar = {}, hatalar = [];
  let toplam = 0;
  for (const b of disBloklari(tur)) {
    const di = form.elements["d-" + b.k], yi = form.elements["y-" + b.k], row = di.closest(".yd-blok");
    const bosMu = di.value === "" && yi.value === "";
    const d = Math.max(0, Math.floor(Number(di.value) || 0)), y = Math.max(0, Math.floor(Number(yi.value) || 0));
    const fazla = d + y > b.soru;
    row.classList.toggle("hata", fazla);
    const out = row.querySelector(".net");
    if (bosMu) { out.textContent = "–"; continue; }
    if (fazla) { out.textContent = "en çok " + b.soru; hatalar.push(`${kisaAd(b.ad)}: doğru + yanlış en çok ${b.soru} olabilir.`); continue; }
    bloklar[b.k] = { d, y };
    toplam += d - y / 4;
    out.textContent = f2(d - y / 4);
  }
  return { bloklar, toplam: Math.round(toplam * 100) / 100, hatalar };
}

function disFormBagla(kap, ctx, duz, yeniden) {
  const form = kap.querySelector("#disForm"), hata = kap.querySelector("#disHata");
  const guncelle = () => {
    const r = disOku(form, DF.tur);
    kap.querySelector("#disToplam").textContent = Object.keys(r.bloklar).length ? f2(r.toplam) : "–";
    hata.textContent = r.hatalar.join(" ");
    return r;
  };
  kap.querySelectorAll("[data-tur]").forEach(b => b.onclick = () => {
    if (b.dataset.tur === DF.tur) return;
    DF.tur = b.dataset.tur;
    kap.querySelectorAll("[data-tur]").forEach(x => x.setAttribute("aria-pressed", String(x.dataset.tur === DF.tur)));
    kap.querySelector("#disBloklar").innerHTML = disBlokSatirlari(DF.tur, duz && duz.tur === DF.tur ? duz.bloklar : null);
    guncelle();
  });
  form.addEventListener("input", e => { if (e.target.closest(".yd-blok")) guncelle(); });
  // Telefonda "ileri" tuşu formu göndermesin, bir sonraki kutuya geçsin
  form.addEventListener("keydown", e => {
    if (e.key !== "Enter" || e.target.tagName !== "INPUT" || e.target.name === "not") return;
    e.preventDefault();
    const l = [...form.querySelectorAll("input")].filter(x => x.offsetParent !== null);
    const i = l.indexOf(e.target); if (l[i + 1]) l[i + 1].focus();
  });
  kap.querySelector("#disVazgec").onclick = () => { Object.assign(DF, { acik: false, duz: null, tur: null }); yeniden(); };
  form.onsubmit = async e => {
    e.preventDefault();
    const r = guncelle(), F = form.elements;
    const yayin = F.yayin.value.trim(), tarih = F.tarih.value;
    const num = (x, tam) => { if (x.value === "") return null; const n = Number(x.value); return isFinite(n) && n >= 0 ? (tam ? Math.round(n) : n) : null; };
    const puan = num(F.puan), siralama = num(F.siralama, true), katilimci = num(F.katilimci, true);
    const sorun = !yayin ? "Yayının adını yaz." : !tarih ? "Tarihi seç." : tarih > bugun() ? "Tarih ileri bir gün olamaz."
      : r.hatalar.length ? r.hatalar.join(" ") : !Object.keys(r.bloklar).length ? "En az bir dersin doğru ve yanlışını yaz."
      : siralama && katilimci && siralama > katilimci ? "Sıralaman katılımcı sayısından büyük olamaz." : "";
    if (sorun) { hata.textContent = sorun; (!yayin ? F.yayin : form.querySelector(".yd-blok.hata input") || form.querySelector(".yd-blok input.d"))?.focus(); return; }
    const kayit = { tarih, yayin, tur: DF.tur, bloklar: r.bloklar, toplam_net: r.toplam, puan, siralama: siralama || null, katilimci: katilimci || null, not: F.not.value.trim() || null };
    if (duz) Object.assign(kayit, { id: duz.id, ogrenci_id: duz.ogrenci_id });
    const btn = form.querySelector("[type=submit]"); btn.disabled = true; btn.textContent = "Kaydediliyor…";
    try {
      await ctx.api.disDenemeKaydet(kayit);
      disSonYaz({ yayin, tur: DF.tur });
      toast(`${duz ? "Güncellendi" : "Kaydedildi"} ✓ ${f2(r.toplam)} net${siralama ? " · " + sayi(siralama) + ". sıra" : ""}`);
      Object.assign(DF, { acik: false, duz: null, tur: null });
      await yeniden();
    } catch (err) { hata.textContent = err.message; btn.disabled = false; btn.textContent = duz ? "Değişikliği kaydet" : "Kaydet"; }
  };
  guncelle();
}
