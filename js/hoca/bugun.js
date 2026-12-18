// Bugün: hocanın açılış panosu (kendiliğinden yapılanlar, sizden bekleyenler, dikkat isteyen öğrenciler),
// günlük yoklama ve haftalık defter kontrolü (panodan bir dokunuşla açılan sekmeler).
import { hocaOdevleri } from "../lib/serbest.js";
import { esc, f1, bugun, gunEkle, haftaBasi, trTarih, gunAdi, dersAdi, ETUT, tarihten, sirala } from "../core/util.js";
import { kazanimDegisimi } from "../core/net.js";
import { toast, bos, pill, bolumSekmeleri, $, $$ } from "../core/ui.js";
import { simge } from "../core/simge.js";
import { adres, yonlen } from "../core/router.js";
import { sinifVerisi, sayfaBaslik, dikkatListesi, sonuclar, turAdi } from "./ortak.js";
import { yolGeride } from "./sinif.js";
import { testPenceresi } from "./odev.js";
import { paragrafTestiVer } from "./paragraf.js";
import { kullanimGunOzeti } from "./kullanim.js";
import { paragrafOdeviMi, odevGunu } from "../lib/paragraf.js";
import { otoAyar, sabahGunu, kisiselTaslakMi, kisiselOnayKaydi } from "../lib/zamanliSecim.js";
import { kotaKalemleri, gunKalemleri, seriHesapla } from "../ogrenci/rutin.js";
import { uygulamaKayitlari, gunSoruSayisi, yerelGun } from "../core/etkinlik.js";

const D = { sekme: "pano", tarih: bugun(), hafta: haftaBasi(), taslak: {}, kirli: false };

const GUN_NOTU = {
  1: "Öğleden sonra: Pazar denemesinin analizi + defter kontrolü",
  2: "Akşam etüdü: okul dersi", 3: "Akşam etüdü: okul dersi", 4: "Akşam etüdü: okul dersi",
  5: "Akşam: 4 dersin haftalık soru çözümü",
  6: "Cumartesi: takviye dersleri, sonra ev izni",
  0: "Pazar: evde deneme, herkes aynı saatte",
};
const haftaSonu = t => [0, 6].includes(tarihten(t).getDay());
const etutDersi = (alan, t) => {
  const i = (tarihten(t).getDay() + 6) % 7; if (i > 4) return null;
  const d = (ETUT[alan] || ETUT.SAY)[i];
  return d === "soru" ? "4 dersin soru çözümü" : dersAdi(d);
};

const SEKMELER = [["pano", "Bugün"], ["gunluk", "Yoklama"], ["kontrol", "Defter kontrolü"]];
// Router'dan (menüden, başka sayfadan dönüşte) her açılış varsayılan sekmeyle (Bugün) başlar; #/bugun?sekme=gunluk|kontrol
// eski adresleri o sekmeyi açar. Sayfa içindeki yeniden çizimler ciz() ile seçili sekmede kalır.
export async function bugunEkrani(el, params, ctx) {
  D.sekme = params.sekme && SEKMELER.some(([k]) => k === params.sekme) ? params.sekme : "pano";
  return ciz(el, ctx);
}
async function ciz(el, ctx) {
  if (ctx.salt) D.sekme = "pano";
  // Sayfa içi sekmeler: ortak bileşen (core/ui.js bolumSekmeleri), tıklama aşağıda data-sekme ile bağlanır
  const sekmeler = ctx.salt ? "" : bolumSekmeleri(SEKMELER.map(([k, ad]) => ({ k, ad })), D.sekme, { etiket: "Bugün sekmeleri" });
  if (D.sekme === "pano") await panoCiz(el, ctx, sekmeler);
  else if (D.sekme === "gunluk") await gunlukCiz(el, ctx, sekmeler);
  else await kontrolCiz(el, ctx, sekmeler);
  $$("[data-sekme]", el).forEach(b => b.onclick = () => sekmeyeGec(el, ctx, b.dataset.sekme));
}
function sekmeyeGec(el, ctx, sekme) {
  if (D.kirli && !confirm("Kaydedilmemiş değişiklikler var. Yine de geçilsin mi?")) return;
  if (D.kirli) delete D.taslak[D.tarih];
  D.kirli = false; D.sekme = sekme;
  // Adreste sekme varsa (eski bağlantı) adres yeni sekmeye göre değişir; yoksa yalnız yeniden çizilir
  if (location.hash.includes("sekme=")) yonlen("bugun", sekme === "pano" ? {} : { sekme }); else ciz(el, ctx);
}

// ======================= Pano =======================
const GUN_KISA = ["Paz", "Pzt", "Sal", "Çar", "Per", "Cum", "Cmt"];
// [1,2,3,4,5,6] → "Pzt–Cmt"; dağınıksa "Pzt, Çar, Cum"
function gunlerMetni(g) {
  const l = [...new Set((g || []).map(Number).map(x => x % 7))].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
  if (!l.length) return "gün seçilmedi";
  const sira = l.map(x => (x + 6) % 7);
  const ardisik = sira.every((x, i) => !i || x === sira[i - 1] + 1);
  return ardisik && l.length > 2 ? `${GUN_KISA[l[0]]}–${GUN_KISA[l[l.length - 1]]}` : l.map(x => GUN_KISA[x]).join(", ");
}
const netYaz = x => x == null ? "–" : f1(x);
const farkYaz = f => f == null ? "" : f > 0.05 ? ` <span class="up">▲ ${f1(f)}</span>` : f < -0.05 ? ` <span class="down">▼ ${f1(-f)}</span>` : ` <span class="flat">▬</span>`;
const satir = (baslik, metin, sag = "") => `<div class="task"><div class="t"><b>${baslik}</b><span class="small muted">${metin}</span></div>${sag ? `<div class="row-gap">${sag}</div>` : ""}</div>`;
// Kendiliğinden yapılanlar: tek satırlık durum (simge · ad · durum · isteğe bağlı düğme). ayrinti: altında katlanır ayrıntı.
const durumSatir = (sm, baslik, metin, sag = "", ayrinti = "") => `<div class="durum-satir"><span class="durum-simge" aria-hidden="true">${simge(sm)}</span>
  <div class="durum-metin"><b>${baslik}</b> <span class="small">${metin}</span>${ayrinti ? `<details class="durum-ayrinti"><summary class="small">Ayrıntı</summary>${ayrinti}</details>` : ""}</div>${sag ? `<div class="row-gap durum-is">${sag}</div>` : ""}</div>`;

// Başka oturumların modülleri: dosya henüz yoksa sessizce atlanır
const hataliModul = () => import("./hatali.js").catch(() => null);
const bildirimModul = () => import("../core/bildirim.js").catch(() => null);

// Sınıf ortalaması: aynı denemenin kayıtları (deneme.id) bir arada
function denemeOzetleri(kayitlar) {
  const m = new Map();
  for (const k of kayitlar) {
    if (k.kaynak === "yayin" || k.net == null) continue;
    const a = k.deneme && k.deneme.id; if (!a) continue;
    let x = m.get(a); if (!x) m.set(a, x = { id: a, ad: k.ad, tur: k.tur, tarih: k.tarih, netler: [] });
    x.netler.push(k.net); if ((k.tarih || "") > (x.tarih || "")) x.tarih = k.tarih;
  }
  const l = sirala([...m.values()], "tarih");
  for (const x of l) x.ort = x.netler.reduce((a, b) => a + b, 0) / x.netler.length;
  return l; // eskiden yeniye
}

async function panoCiz(el, ctx, sekmeler) {
  const { api } = ctx;
  const t = bugun(), pzt = new Date().getDay() === 1;
  const [V, odevler, odevSatir, gunluk, sabahAyar, hm, bm] = await Promise.all([
    sinifVerisi(api, ["denemeler", "cevaplar", "defter", "okul", "yazili", "calisma", "gunluk", "moral", "ek", "sonuclar"]),
    api.odevler().then(hocaOdevleri).catch(() => []), api.odevOgrencileri({}).catch(() => []), api.gunluk({ tarih: t }).catch(() => []),
    api.ayar("sabah_paragraf").catch(() => null), hataliModul(), bildirimModul(),
  ]);
  if (!ctx.gecerli()) return;
  // Üçü birbirini beklemeden aynı anda (12h-v49)
  const [yg, kullanim, hataliN] = await Promise.all([
    yolGeride(api, V).catch(() => ({})),
    kullanimGunOzeti(api, V.ogrenciler, t, odevSatir).catch(e => { console.warn(e); return null; }),
    hm && hm.hataliSayisi ? hm.hataliSayisi(api).catch(() => null) : null,
  ]);
  if (!ctx.gecerli()) return;
  const ad = Object.fromEntries(V.ogrenciler.map(o => [o.id, o.ad]));
  const om = Object.fromEntries(odevler.map(o => [o.id, o]));

  // ---- Kendiliğinden yapılanlar: tek satırlık durumlar (H2) ----
  const sabah = otoAyar("sabah_paragraf", sabahAyar);
  const sabahBugun = sabahGunu(sabah, t).ver;
  const parTest = odevler.filter(o => paragrafOdeviMi(o) && odevGunu(o) === t);
  const durum = [];
  if (parTest.length) {
    const st = odevSatir.filter(s => parTest.some(o => o.id === s.odev_id));
    const tes = st.filter(s => s.teslim);
    const ort = tes.length ? tes.reduce((a, s) => a + (Number(s.dogru) || 0) - (Number(s.yanlis) || 0) / 4, 0) / tes.length : null;
    // Çözmeyen: testi alan ama hiçbirini teslim etmeyen öğrenci (bildirim sayfasındaki hatırlatma listesiyle aynı sayım)
    const alan = new Set(st.map(s => s.ogrenci_id)), cozen = new Set(tes.map(s => s.ogrenci_id));
    const cozmeyen = [...alan].filter(id => !cozen.has(id)).length;
    durum.push(durumSatir("tamam", "Sabah paragraf", `Verildi · ${cozen.size}/${alan.size} çözdü${ort != null ? ` · ortalama ${f1(ort)} net` : ""}${cozmeyen ? ` · <span class="down">çözmeyen ${cozmeyen} kişi</span> · <a href="${adres("bildirim")}">Hatırlat</a>` : ""}`,
      `<a class="btn ghost sm" href="${adres("paragraf-rapor", { gun: t })}">Rapor</a>`));
  } else {
    const saat = sabah.saat || "07:00";
    const bekliyor = sabahBugun && new Date().toTimeString().slice(0, 5) < saat;
    durum.push(durumSatir(bekliyor ? "saat" : "okuma", "Sabah paragraf", bekliyor ? `Bugün ${esc(saat)}'de kendiliğinden verilecek.` : sabahBugun ? "Bugün henüz verilmedi." : "Bugün sabah testi yok.",
      ctx.salt || bekliyor ? "" : `<button class="btn ghost sm" id="sabahVer">Şimdi ver</button>`));
  }
  const hb = haftaBasi(t);
  const gunOf = o => o.olusturma ? yerelGun(o.olusturma) : "";
  const verilenHafta = odevler.filter(o => !paragrafOdeviMi(o) && gunOf(o) >= hb && o.durum !== "taslak");
  const otoHafta = verilenHafta.filter(o => o.plan && o.plan.oto);
  durum.push(durumSatir("kitap", "Bu hafta testler", verilenHafta.length ? `${verilenHafta.length} test${otoHafta.length ? ` (${otoHafta.length} tanesi kendiliğinden)` : ""}: ${verilenHafta.slice(0, 3).map(o => esc(o.ad)).join(", ")}${verilenHafta.length > 3 ? "…" : ""}` : "Bu hafta henüz test verilmedi.",
    `<a class="btn ghost sm" href="${adres("odev")}">Hepsi</a>`));
  const dOz = denemeOzetleri(sonuclar(V));
  const son = dOz[dOz.length - 1], onceki = son ? [...dOz].reverse().find(x => x !== son && x.tur === son.tur) : null;
  durum.push(son ? durumSatir("grafik", "Son deneme", `${esc(son.ad)} · ${trTarih(son.tarih)} · sınıf ortalaması <b>${f1(son.ort)}</b> net${farkYaz(onceki ? son.ort - onceki.ort : null)} · ${son.netler.length} öğrenci`,
    `<a class="btn ghost sm" href="${adres("denemeler")}">Sonuçlar</a>`) : durumSatir("grafik", "Son deneme", "Henüz deneme sonucu yok."));
  if (kullanim) durum.push(durumSatir("saat", "Uygulamada süre", kullanim.metin, "", kullanim.ayrinti));

  // ---- Sizden bekleyenler ----
  const bek = [];
  const hs = haftaSonu(t);
  if (!ctx.salt && !hs && V.ogrenciler.length) {
    const kayitli = gunluk.filter(g => V.ogrenciler.some(o => o.id === g.ogrenci_id));
    if (kayitli.length >= V.ogrenciler.length) {
      const gelmeyen = kayitli.filter(g => !(g.sabah && g.ogle && g.etut)).map(g => ad[g.ogrenci_id]).filter(Boolean);
      durum.unshift(durumSatir("tamam", "Yoklama", gelmeyen.length ? `Kaydedildi · eksik: ${gelmeyen.map(esc).join(", ")}` : "Kaydedildi · herkes geldi", `<button class="btn ghost sm" data-git="gunluk">Düzelt</button>`));
    } else bek.push(satir("Yoklama", "Herkes geldi sayılır. Gelmeyen yoksa onaylayın.", `<button class="btn sm" id="yoklamaOnay">Onayla</button><button class="btn ghost sm" data-git="gunluk">Gelmeyen var</button>`));
  }
  const taslaklar = odevler.filter(kisiselTaslakMi);
  if (taslaklar.length && !ctx.salt) {
    const kisi = new Set(taslaklar.flatMap(o => (o.plan && o.plan.ogrenci_idler) || odevSatir.filter(s => s.odev_id === o.id).map(s => s.ogrenci_id)));
    bek.push(satir("Haftalık kişisel ödevler hazır", `${taslaklar.length} ödev · ${kisi.size} öğrenci · bakıp onaylayın`,
      `<button class="btn sm" id="taslakOnay">Onayla ve gönder</button><a class="btn ghost sm" href="${adres("odev-detay", { id: taslaklar[0].id })}">Bak</a>`));
  }
  if (hataliN) bek.push(satir("Hatalı bildirilen sorular", `${hataliN} soru bakılmayı bekliyor`, `<a class="btn sm" href="${adres("hatali")}">Bak</a>`));
  let bildirimHtml = "";
  if (bm && bm.bildirimKarti) { try { bildirimHtml = bm.bildirimKarti(ctx) || ""; } catch (err) { console.warn(err); } }

  // Dikkat isteyen öğrenciler: her biri tek eylemle "sizden bekleyenler" listesinde
  const dikkat = dikkatListesi(V, { odevler, odevSatir, yolGeride: yg }).filter(x => x.dikkat);
  const eylem = x => {
    const n = x.nedenler[0] ? x.nedenler[0].metin : "";
    if (ctx.salt) return `<a class="btn ghost sm" href="${adres("ogrenci", { id: x.o.id })}">Aç</a>`;
    if (/çalışma kaydı|Ödev gecikti|ödev gecikti|girilmedi|girmedi|Moral/.test(n)) return `<a class="btn ghost sm" href="${adres("bildirim", { ogr: x.o.id })}">Hatırlat</a>`;
    if (/Hedefin gerisinde|Yol haritası|düşüş|Okul/.test(n)) return `<button class="btn ghost sm" data-odev="${esc(x.o.id)}">Ödev ver</button>`;
    return `<a class="btn ghost sm" href="${adres("ogrenci", { id: x.o.id })}">Aç</a>`;
  };
  const dikkatHtml = dikkat.map(x => `<div class="task"><div class="t"><a href="${adres("ogrenci", { id: x.o.id })}"><b>${esc(x.o.ad)}</b></a><span class="small muted">${x.nedenler.slice(0, 2).map(n => esc(n.metin)).join(" · ")}</span></div>${eylem(x)}</div>`).join("");

  // ---- Pazartesi: geçen haftanın özeti (durum listesinin sonunda) ----
  let ozetHtml = "";
  if (pzt) {
    const gbas = gunEkle(hb, -7), gbit = gunEkle(hb, -1);
    const hafta = dOz.filter(x => x.tarih >= gbas && x.tarih <= gbit);
    const kd = kazanimDegisimi(V.denemeler, V.cevaplar.filter(c => c.onayli !== false), V.ek || [], { gun: 7 });
    const kazM = Object.fromEntries((await api.kazanimlar({}).catch(() => [])).map(k => [k.id, k]));
    if (!ctx.gecerli()) return;
    const dusen = sirala(Object.entries(kd).filter(([k, r]) => r.fark != null && r.fark < -0.15 && kazM[k]), ([, r]) => r.fark).slice(0, 4);
    const yapmayan = new Map();
    for (const s of odevSatir) {
      const o = om[s.odev_id]; if (!o || s.teslim || !o.son_tarih || o.son_tarih < gbas || o.son_tarih > gbit || paragrafOdeviMi(o)) continue;
      yapmayan.set(s.ogrenci_id, (yapmayan.get(s.ogrenci_id) || 0) + 1);
    }
    ozetHtml = `<h3 class="ara-baslik">Geçen hafta <span class="small muted">${trTarih(gbas)} – ${trTarih(gbit)}</span></h3>
      <div class="durum-liste">
        ${durumSatir("grafik", "Sınıf netleri", hafta.length ? hafta.map(x => `${esc(x.ad)}: <b>${f1(x.ort)}</b>`).join(" · ") : "Geçen hafta deneme yok.")}
        ${durumSatir("yukselis", "Düşen kazanımlar", dusen.length ? dusen.map(([k, r]) => `${esc(kazM[k].alt || kazM[k].konu)} (%${Math.round(r.once.oran * 100)} → %${Math.round(r.son.oran * 100)})`).join(" · ") : "Belirgin düşüş yok.")}
        ${durumSatir("kitap", "Ödevini yapmayan", yapmayan.size ? [...yapmayan].map(([id, n]) => `${esc(ad[id] || "?")}${n > 1 ? ` (${n})` : ""}`).join(", ") : "Herkes ödevini yaptı.")}
      </div>`;
  }

  const sabahAyarMetni = `Sabah testi: ${gunlerMetni(sabah.gunler)} ${esc(sabah.saat)} · ${sabah.acik ? "açık" : "kapalı"}`;
  const bekSay = bek.length + dikkat.length;
  const bekPanel = bek.length || bildirimHtml || dikkat.length ? `<div class="panel bekleyen-panel"><div class="bar"><h2>Sizden bekleyenler</h2><span class="small muted">${bekSay ? bekSay + " iş" : ""}</span></div>
      ${bek.length ? `<div class="tasks">${bek.join("")}</div>` : ""}${bildirimHtml}
      ${dikkat.length ? `<h3 class="ara-baslik">Dikkat isteyen öğrenciler <span class="small muted">${dikkat.length} öğrenci</span></h3><div class="tasks">${dikkatHtml}</div>` : ""}</div>` : "";
  el.innerHTML = sayfaBaslik("Bugün", `<span class="small muted">${gunAdi(t)} · ${trTarih(t, true)}</span>`) + sekmeler + bekPanel + `
    <div class="panel"><div class="bar"><h2>Kendiliğinden yapılanlar</h2>${bekPanel ? "" : `<span class="small up">Sizden bekleyen iş yok</span>`}</div>
      <div class="durum-liste">${durum.join("")}</div>
      ${ozetHtml}
      <p class="small muted ust-8">${sabahAyarMetni}${ctx.salt ? "" : ` · <a href="${adres("ayarlar")}">Ayarlar</a>`}</p></div>`;

  const tekrar = () => { if (ctx.gecerli()) ciz(el, ctx); };
  if (bm && bm.bildirimKartiBagla && bildirimHtml) { try { bm.bildirimKartiBagla(el, ctx); } catch (err) { console.warn(err); } }
  $$("[data-git]", el).forEach(b => b.onclick = () => sekmeyeGec(el, ctx, b.dataset.git));
  $$("[data-odev]", el).forEach(b => b.onclick = () => testPenceresi(ctx, { tur: "odev", ogrenci: b.dataset.odev, sonra: tekrar }));
  const sv = $("#sabahVer", el); if (sv) sv.onclick = async () => { sv.disabled = true; await paragrafTestiVer(ctx, tekrar); sv.disabled = false; };
  const yo = $("#yoklamaOnay", el); if (yo) yo.onclick = async () => {
    yo.disabled = true;
    try {
      const R = await rutinVerisi(api, t);
      for (const o of V.ogrenciler) {
        const k = gunluk.find(g => g.ogrenci_id === o.id);
        if (k) continue;
        const n = R ? gunSoruSayisi(R.kayitlar, o.id, t) : null;
        await api.gunlukKaydet({ ogrenci_id: o.id, tarih: t, sabah: true, ogle: true, etut: true, soru_sayisi: n || null, ayt_soru: false, not: "" });
      }
      delete D.taslak[t]; toast("Yoklama kaydedildi: herkes geldi."); tekrar();
    } catch (err) { toast(err.message); yo.disabled = false; }
  };
  const to = $("#taslakOnay", el); if (to) to.onclick = async () => {
    to.disabled = true; let n = 0;
    try {
      for (const o of taslaklar) {
        await api.odevKaydet(kisiselOnayKaydi(o)); n++;
        const kimler = (o.plan && o.plan.ogrenci_idler) || odevSatir.filter(x => x.odev_id === o.id).map(x => x.ogrenci_id);
        for (const s of kimler.map(ogrenci_id => ({ ogrenci_id })))
          await api.bildirimGonder({ alici_id: s.ogrenci_id, baslik: "Sana özel haftalık ödev", metin: `${(o.soru_idler || []).length} soruluk ödev${o.son_tarih ? `, son gün ${trTarih(o.son_tarih)}` : ""}. “Ödevler” sayfasından çöz.` }).catch(() => {});
      }
      toast(`${n} kişisel ödev gönderildi.`); tekrar();
    } catch (err) { toast((n ? `${n} ödev gönderildi, sonra hata: ` : "") + err.message, 4000); to.disabled = false; }
  };
}

// Günlük rutin için sınıfın verisi: tek seferde (öğrenci başına değil); kısa süre önbellekte
// tutulur ki işaretleme sonrası yeniden çizimler tekrar indirmesin.
let RUTIN = null;
async function rutinVerisi(api, t) {
  if (RUTIN && RUTIN.t === t && Date.now() - RUTIN.zaman < 120000) return RUTIN.veri;
  try {
    const [kalemler, calisma, uyg] = await Promise.all([
      kotaKalemleri(api), api.calisma({ aralik: [gunEkle(t, -60), t] }), uygulamaKayitlari(api, { bas: gunEkle(t, -60) }).catch(() => []),
    ]);
    // Çalışmam + uygulamada çözülenler (o güne kadar)
    const veri = { kalemler, kayitlar: [...calisma, ...uyg.filter(c => c.tarih <= t)] };
    RUTIN = { t, zaman: Date.now(), veri };
    return veri;
  } catch { return null; }
}

async function gunlukCiz(el, ctx, sekmeler) {
  const { api } = ctx;
  const [V, kayitlar, R] = await Promise.all([sinifVerisi(api), api.gunluk({ tarih: D.tarih }), rutinVerisi(api, D.tarih)]);
  if (!ctx.gecerli()) return;
  const t = D.tarih, hs = haftaSonu(t), gun = tarihten(t).getDay();
  // Öğrencinin o günkü rutin ilerlemesi ve rutin serisi (Çalışmam + uygulamada çözdükleri)
  const rutinHtml = o => {
    if (!R || !R.kalemler.length) return "";
    const kay = R.kayitlar.filter(c => c.ogrenci_id === o.id);
    const seri = seriHesapla(R.kalemler, kay, t);
    const parca = gunKalemleri(R.kalemler, kay, t).map(k =>
      `<span class="kota-ogr-k${k.tamam ? " tamam" : k.yapilan ? "" : " yok"}">${esc(k.ad)} ${k.yapilan}/${k.hedef}${k.tamam ? " ✓" : ""}</span>`);
    return `<div class="kota-ogr small">${parca.join("")}<span class="kota-ogr-seri${seri.seri ? "" : " yok"}" title="Rutini üst üste tamamladığı gün">🔥 ${seri.seri}</span></div>`;
  };
  // Öğrencinin o günkü soru sayısı kayıtlarından (Çalışmam + uygulamada çözdükleri); veri yoksa null
  const otoSoru = o => R ? gunSoruSayisi(R.kayitlar, o.id, t) : null;
  // Yoklama varsayılanı: hafta içi ve ileri olmayan günde herkes geldi; hoca yalnız gelmeyeni işaretler
  const varsayilanGeldi = !hs && t <= bugun();
  if (!D.taslak[t]) {
    D.taslak[t] = {};
    for (const o of V.ogrenciler) {
      const k = kayitlar.find(g => g.ogrenci_id === o.id);
      D.taslak[t][o.id] = k ? { ...k } : { ogrenci_id: o.id, tarih: t, sabah: varsayilanGeldi, ogle: varsayilanGeldi, etut: varsayilanGeldi, soru_sayisi: null, ayt_soru: false, not: "", _yeni: true };
    }
  }
  const tas = D.taslak[t];
  // Soru sayısı boşsa ya da kayıtlardan gelmişse (hoca elle değiştirmediyse) güncel sayıyla doldur
  for (const o of V.ogrenciler) {
    const r = tas[o.id], n = otoSoru(o);
    if (!r || n == null) continue;
    if (r.soru_sayisi == null || r._oto) { r.soru_sayisi = n || null; r._oto = true; }
  }
  const tog = (o, k, ad) => `<button class="chip" data-o="${o.id}" data-k="${k}" aria-pressed="${!!tas[o.id][k]}">${tas[o.id][k] ? "✓ " : ""}${esc(ad)}</button>`;
  const satirlar = V.ogrenciler.map(o => {
    const r = tas[o.id] || (tas[o.id] = { ogrenci_id: o.id, tarih: t, sabah: varsayilanGeldi, ogle: varsayilanGeldi, etut: varsayilanGeldi, soru_sayisi: null, ayt_soru: false, not: "", _yeni: true });
    const et = etutDersi(o.alan, t), n = otoSoru(o);
    const kaynakNotu = n == null ? "" : r._oto ? (n ? `<span class="small muted">kayıtlarından</span>` : "")
      : n !== (r.soru_sayisi ?? 0) ? `<button type="button" class="btn ghost sm" data-oto="${o.id}" title="Öğrencinin kayıtlarındaki sayıyı yaz">Kayıtlarından: ${n}</button>` : "";
    return `<div class="task dikey">
      <div class="bar"><b>${esc(o.ad)} ${pill(o.alan || "–", "a")}</b>${r._yeni ? pill("girilmedi", "n") : pill("kayıtlı", "g")}</div>
      ${rutinHtml(o)}
      <div class="chips">${hs ? "" : tog(o, "sabah", "Sabah 45 dk") + tog(o, "ogle", "Öğle 45 dk") + tog(o, "etut", "Etüt" + (et ? " · " + et : ""))}${tog(o, "ayt_soru", "AYT sorusu")}</div>
      <div class="row-gap"><label class="f yatay">Soru sayısı <input type="number" min="0" max="500" inputmode="numeric" data-o="${o.id}" data-f="soru_sayisi" value="${r.soru_sayisi ?? ""}" style="width:80px"></label>${kaynakNotu}
        <input type="text" data-o="${o.id}" data-f="not" value="${esc(r.not || "")}" placeholder="Not (takıldığı yer, izin…)" aria-label="${esc(o.ad)} not" maxlength="200" style="flex:1 1 160px"></div></div>`;
  }).join("");
  el.innerHTML = sayfaBaslik("Bugün") + sekmeler + `
    <div class="panel">
      <div class="bar"><div class="row-gap"><button class="btn ghost sm" id="onceki" aria-label="Önceki gün">‹</button><input type="date" id="tarih" value="${t}" aria-label="Tarih"><button class="btn ghost sm" id="sonraki" aria-label="Sonraki gün">›</button></div>
        <h2>${gunAdi(t)} · ${trTarih(t)}</h2></div>
      <div class="note">${esc(GUN_NOTU[gun])}</div>
      <div class="row-gap"><button class="btn ghost sm" id="hepsi">${hs ? "Herkese AYT sorusu ✓" : "Herkes geldi (sabah, öğle, etüt ✓)"}</button><span class="small muted" id="durum"></span></div>
      ${V.ogrenciler.length ? `<div class="tasks">${satirlar}</div>` : bos("Öğrenci yok.")}
      <p class="small muted">${hs ? "" : "Herkes geldi sayılır; yalnız gelmeyenin işaretini kaldırın. "}Soru sayısı öğrencinin kayıtlarından gelir, düzeltebilirsiniz. "Günü kaydet"e basınca kaydedilir.</p>
      <div><button class="btn" id="kaydet">Günü kaydet</button></div>
    </div>`;
  const durum = () => { const d = $("#durum", el); if (d) { d.textContent = D.kirli ? "Kaydedilmedi" : ""; d.style.color = "var(--warm)"; } };
  const tekrar = () => ciz(el, ctx);
  const gec = yeni => { if (D.kirli && !confirm("Kaydedilmemiş değişiklikler var. Yine de geçilsin mi?")) return; if (D.kirli) delete D.taslak[D.tarih]; D.kirli = false; D.tarih = yeni; tekrar(); };
  $("#onceki", el).onclick = () => gec(gunEkle(t, -1));
  $("#sonraki", el).onclick = () => gec(gunEkle(t, 1));
  $("#tarih", el).onchange = e => { if (e.target.value) gec(e.target.value); };
  $$("button[data-k]", el).forEach(b => b.onclick = () => { const r = tas[b.dataset.o]; r[b.dataset.k] = !r[b.dataset.k]; b.setAttribute("aria-pressed", String(r[b.dataset.k])); b.textContent = (r[b.dataset.k] ? "✓ " : "") + b.textContent.replace(/^✓ /, ""); D.kirli = true; durum(); });
  $$("input[data-o]", el).forEach(i => i.oninput = () => { const r = tas[i.dataset.o]; if (i.dataset.f === "not") r.not = i.value.slice(0, 200); else { r.soru_sayisi = i.value === "" ? null : Math.max(0, Math.round(Number(i.value))); r._oto = false; } D.kirli = true; durum(); });
  $$("[data-oto]", el).forEach(b => b.onclick = () => { const r = tas[b.dataset.oto]; r._oto = true; r.soru_sayisi = null; D.kirli = true; tekrar().then(durum); });
  $("#hepsi", el).onclick = () => { for (const o of V.ogrenciler) { const r = tas[o.id]; if (hs) r.ayt_soru = true; else { r.sabah = r.ogle = r.etut = true; } } D.kirli = true; tekrar().then(durum); };
  $("#kaydet", el).onclick = async e => {
    e.target.disabled = true;
    try {
      for (const o of V.ogrenciler) { const { _yeni, _oto, ...g } = tas[o.id]; await api.gunlukKaydet(g); }
      D.kirli = false; delete D.taslak[t]; toast("Gün kaydedildi."); tekrar();
    } catch (err) { toast(err.message); e.target.disabled = false; }
  };
}

const KONTROL = [{ k: "yd", ad: "Yanlış defteri", detay: "Pazar denemesinin yanlışları deftere yazıldı mı" }, { k: "ak", ad: "AYT konu defteri", detay: "Haftanın okul konuları özetlendi mi" }];
const DEGER = { tam: ["Tam", "g"], eksik: ["Eksik", "m"], yok: ["Yok", "b"] };

async function kontrolCiz(el, ctx, sekmeler) {
  const { api } = ctx;
  const [V, kayit] = await Promise.all([sinifVerisi(api), api.defterKontrol({ hafta: D.hafta })]);
  if (!ctx.gecerli()) return;
  const w = D.hafta;
  const satir = o => {
    const r = kayit.find(k => k.ogrenci_id === o.id) || {};
    return `<div class="task dikey"><b>${esc(o.ad)} ${pill(o.alan || "–", "a")}</b>
      ${KONTROL.map(it => `<div class="bar"><span class="small">${it.ad}</span><div class="chips" role="group" aria-label="${esc(o.ad)} ${it.ad}">${Object.entries(DEGER).map(([v, [a]]) => `<button class="chip" data-o="${o.id}" data-i="${it.k}" data-v="${v}" aria-pressed="${r[it.k] === v}">${a}</button>`).join("")}</div></div>`).join("")}</div>`;
  };
  const say = (k, v) => kayit.filter(x => x[k] === v).length;
  el.innerHTML = sayfaBaslik("Bugün") + sekmeler + `
    <div class="panel">
      <div class="bar"><div class="row-gap kontrol-gezinti"><button class="btn ghost sm" id="onceki" aria-label="Önceki hafta">‹</button><h2>${trTarih(gunEkle(w, -1))} denemesinin haftası</h2><button class="btn ghost sm" id="sonraki" aria-label="Sonraki hafta">›</button></div>
        <span class="small muted">Kontrol: ${trTarih(w, true)} Pazartesi</span></div>
      <p class="small muted">Pazartesi iki deftere bakıp işaretleyin; her dokunuş hemen kaydedilir.</p>
      <div class="row-gap small">${KONTROL.map(it => `<span>${it.ad}: ${pill(say(it.k, "tam") + " tam", "g")} ${pill(say(it.k, "eksik") + " eksik", "m")} ${pill(say(it.k, "yok") + " yok", "b")}</span>`).join("")}</div>
      ${V.ogrenciler.length ? `<div class="tasks">${V.ogrenciler.map(satir).join("")}</div>` : bos("Öğrenci yok.")}
    </div>`;
  const tekrar = () => ciz(el, ctx);
  $("#onceki", el).onclick = () => { D.hafta = gunEkle(w, -7); tekrar(); };
  $("#sonraki", el).onclick = () => { D.hafta = gunEkle(w, 7); tekrar(); };
  $$("button[data-v]", el).forEach(b => b.onclick = async () => {
    const o = b.dataset.o, i = b.dataset.i, v = b.dataset.v;
    const r = Object.assign({ ogrenci_id: o, hafta: w, yd: null, ak: null }, kayit.find(k => k.ogrenci_id === o) || {});
    r[i] = r[i] === v ? null : v;
    try { await api.defterKontrolKaydet({ ogrenci_id: o, hafta: w, yd: r.yd, ak: r.ak }); toast("Kaydedildi"); tekrar(); }
    catch (err) { toast(err.message); }
  });
}
