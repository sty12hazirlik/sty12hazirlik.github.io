// Bu hafta (12h-v79): hocanın açılış sayfası. Üstte sıradaki iş ve tek düğmesi, haftanın dört adımı
// (deneme → sonuçlar → eksiklere ödev → yeni deneme), hedefe uzaklık, bugün ilgilenilecekler; altta kapalı
// "Kendiliğinden yapılanlar". Yoklama ve defter kontrolü alttaki düğmelerden açılan sekmeler.
import { hocaOdevleri } from "../lib/serbest.js";
import { esc, f1, bugun, gunEkle, haftaBasi, trTarih, gunAdi, dersAdi, ETUT, tarihten, sirala } from "../core/util.js";
import { kazanimDegisimi } from "../core/net.js";
import { toast, bos, pill, bolumSekmeleri, $, $$ } from "../core/ui.js";
import { simge } from "../core/simge.js";
import { adres, yonlen } from "../core/router.js";
import { sinifVerisi, sayfaBaslik, dikkatListesi, sonuclar, sinifOdeviAlir, gruplariGetir, grupUyeleri } from "./ortak.js";
import { tytHedef } from "../core/gelisim.js";
import { yolGeride } from "./sinif.js";
import { zayifOdevPenceresi } from "./odev.js";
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

const SEKMELER = [["pano", "Bu hafta"], ["gunluk", "Yoklama"], ["kontrol", "Defter kontrolü"]];
// Router'dan (menüden, başka sayfadan dönüşte) her açılış varsayılan sekmeyle (Bu hafta) başlar; #/bugun?sekme=gunluk|kontrol
// eski adresleri o sekmeyi açar. Sayfa içindeki yeniden çizimler ciz() ile seçili sekmede kalır.
export async function bugunEkrani(el, params, ctx) {
  D.sekme = params.sekme && SEKMELER.some(([k]) => k === params.sekme) ? params.sekme : "pano";
  return ciz(el, ctx);
}
async function ciz(el, ctx) {
  if (ctx.salt) D.sekme = "pano";
  // Sayfa içi sekmeler: ortak bileşen (core/ui.js bolumSekmeleri), tıklama aşağıda data-sekme ile bağlanır
  const sekmeler = ctx.salt ? "" : bolumSekmeleri(SEKMELER.map(([k, ad]) => ({ k, ad })), D.sekme, { etiket: "Bu hafta sekmeleri" });
  if (D.sekme === "pano") await panoCiz(el, ctx);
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
const farkYaz = f => f == null ? "" : f > 0.05 ? ` <span class="up">▲ ${f1(f)}</span>` : f < -0.05 ? ` <span class="down">▼ ${f1(-f)}</span>` : ` <span class="flat">▬</span>`;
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

// ---- Haftanın akışı: son deneme, sonuçları, eksiklere ödev, yeni deneme ----
// Son deneme: son 13 günün en yenisi (uygulamada açılan ya da kâğıt; KTS, kişiye özel ve çıkmış sınav sayılmaz).
// Pazar takvimi Sayısal ve Eşit Ağırlık'a ayrı deneme açar; aynı günün takvim denemeleri tek deneme sayılır.
const gecKey = d => "12h-hafta-gec-" + d.id;
function haftaAkisi(V, odevler, odevSatir, t) {
  const say = {}; for (const s of odevSatir) (say[s.odev_id] = say[s.odev_id] || []).push(s);
  const l = [];
  for (const o of odevler) {
    if (o.tur !== "deneme" || o.durum === "taslak" || (o.plan && (o.plan.tur === "kts" || o.plan.cikmis_tur)) || (say[o.id] || []).length < 2) continue;
    const gun = o.baslangic || yerelGun(o.olusturma), tk = !!(o.plan && o.plan.takvim);
    const es = tk && l.find(x => x.takvim && x.gun === gun);
    if (es) { es.odevler.push(o); continue; }
    l.push({ id: o.id, gun, ad: o.ad, takvim: tk, odevler: [o] });
  }
  for (const d of V.denemeler) if (d.durum !== "taslak" && d.tarih) l.push({ id: d.id, gun: d.tarih, ad: d.ad, kagit: d });
  l.sort((a, b) => a.gun.localeCompare(b.gun));
  const son = [...l].reverse().find(d => d.gun <= t && d.gun >= gunEkle(t, -13)) || null, yeni = l.find(d => d.gun > t) || null;
  if (son) {
    const etkin = new Set(V.ogrenciler.map(o => o.id));
    if (son.kagit) {
      const d = son.kagit, giren = new Set(V.cevaplar.filter(c => c.deneme_id === d.id).map(c => c.ogrenci_id));
      const alan = V.ogrenciler.filter(o => sinifOdeviAlir(o) && (d.tur === "ayt-say" ? o.alan === "SAY" : d.tur === "ayt-ea" ? o.alan === "EA" : true));
      son.toplam = d.durum === "kapali" ? giren.size : alan.length; son.gelen = d.durum === "kapali" ? giren.size : alan.filter(o => giren.has(o.id)).length;
      son.optik = d.yontem !== "ogrenci"; son.git = adres("optik", { id: d.id }); son.bitti = d.durum === "kapali";
    } else {
      const st = son.odevler.flatMap(o => (say[o.id] || []).filter(s => etkin.has(s.ogrenci_id)));
      const eksikOdev = son.odevler.find(o => (say[o.id] || []).some(s => etkin.has(s.ogrenci_id) && !s.teslim)) || son.odevler[0];
      const p = eksikOdev.plan || {};
      son.toplam = st.length; son.gelen = st.filter(s => s.teslim).length;
      son.optik = p.cozum === "optik"; son.git = son.optik ? adres("odev-optik", { id: eksikOdev.id }) : adres("odev-detay", { id: eksikOdev.id });
      son.bitti = eksikOdev.durum === "kapali" || (!son.optik && !!eksikOdev.son_tarih && eksikOdev.son_tarih < t);
    }
    son.eksik = son.toplam - son.gelen;
    if (!son.eksik || localStorage.getItem(gecKey(son))) son.bitti = true;
  }
  return { son, yeni };
}
const gunBaslik = g => `${trTarih(g)} ${gunAdi(g)}`;

async function panoCiz(el, ctx) {
  const { api } = ctx;
  const t = bugun(), pzt = new Date().getDay() === 1;
  // Aşağıda lazım olacaklar şimdiden yola çıkar; api önbelleği aynı isteği ikinci kez göndermez (12h-v80)
  for (const f of [() => api.konuPlan(), () => api.kazanimlar(), () => api.kullanim({ bas: t, son: t })]) f().catch(() => {});
  const [V, odevler, odevSatir, gunluk, sabahAyar, hm, bm, gruplar] = await Promise.all([
    sinifVerisi(api, ["denemeler", "cevaplar", "defterSade", "okul", "yazili", "calisma", "gunluk", "moral", "ek", "sonuclar"]),
    api.odevler().then(hocaOdevleri).catch(() => []), api.odevOgrencileri({}).catch(() => []), api.gunluk({ tarih: t }).catch(() => []),
    api.ayar("sabah_paragraf").catch(() => null), hataliModul(), bildirimModul(), gruplariGetir(api),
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

  // ---- Bugün ilgilenin: her satırda kısa neden ve tek iş ----
  const ilgi = [];
  const ilgiSatir = (baslik, metin, is) => `<div class="ilgi"><span><b>${baslik}</b> <span class="muted small">${metin}</span></span>${is}</div>`;
  const taslaklar = odevler.filter(kisiselTaslakMi);
  const taslakKisi = new Set(taslaklar.flatMap(o => (o.plan && o.plan.ogrenci_idler) || odevSatir.filter(s => s.odev_id === o.id).map(s => s.ogrenci_id))).size;
  if (!haftaSonu(t) && V.ogrenciler.length) {
    const kayitli = gunluk.filter(g => V.ogrenciler.some(o => o.id === g.ogrenci_id));
    if (kayitli.length >= V.ogrenciler.length) {
      const gelmeyen = kayitli.filter(g => !(g.sabah && g.ogle && g.etut)).map(g => ad[g.ogrenci_id]).filter(Boolean);
      durum.unshift(durumSatir("tamam", "Yoklama", gelmeyen.length ? `Kaydedildi · eksik: ${gelmeyen.map(esc).join(", ")}` : "Kaydedildi · herkes geldi", `<button class="btn ghost sm" data-git="gunluk">Düzelt</button>`));
    } else ilgi.push(ilgiSatir("Yoklama", "bugün alınmadı", `<button class="ilgi-is" id="yoklamaOnay">Herkes geldi, onayla ›</button><button class="ilgi-is ikincil" data-git="gunluk">Gelmeyen var</button>`));
  }

  // ---- Haftanın dört adımı ve sıradaki iş ----
  const { son: sonD, yeni: yeniD } = haftaAkisi(V, odevler, odevSatir, t);
  // Tamam sayılması için denemeden sonra verilen ödevler öğrencilerin en az yarısına ulaşmalı (tek kişiye verilen ödev yetmez)
  const sonrakiOdev = new Set(sonD ? odevler.filter(o => o.tur !== "deneme" && o.durum !== "taslak" && !paragrafOdeviMi(o) && gunOf(o) >= sonD.gun).map(o => o.id) : []);
  const odevAlan = new Set(odevSatir.filter(s => sonrakiOdev.has(s.odev_id)).map(s => s.ogrenci_id)).size;
  const eksikOdevi = !!sonD && odevAlan > 0 && odevAlan >= sonD.toplam / 2;
  const bitti = [!!sonD, !!(sonD && sonD.bitti), !!(sonD && sonD.bitti && eksikOdevi), !!yeniD];
  let simdi = sonD ? bitti.indexOf(false) : yeniD ? -1 : 0;
  const is = simdi === 0 ? { b: "deneme verin", a: "Cümle hazır gelir: kime, ne zaman, hangi dersler. Beğenmediğiniz yere dokunup değiştirirsiniz.", d: `<a class="btn buyuk-btn" href="${adres("olustur", { tur: "deneme" })}">Deneme ver</a>` }
    : simdi === 1 ? {
      b: sonD.optik ? `${sonD.eksik} kişinin optiği okunacak` : `${sonD.eksik} öğrencinin cevabı bekleniyor`,
      a: sonD.optik ? "Okununca netler ve yanlış konular kendiliğinden çıkar." : "Öğrenciler cevaplarını telefondan gönderir. Kimin göndermediğini açıp görebilirsiniz.",
      d: `<a class="btn buyuk-btn" href="${sonD.git}">${sonD.optik ? "Optikleri oku" : "Kim eksik, bak"}</a><button type="button" class="ilgi-is ikincil" id="kalanGec">Kalanlar girmedi, geç</button>` }
    : simdi === 2 ? (taslaklar.length
      ? { b: "kişisel ödevleri onaylayın", a: `${taslaklar.length} ödev ${taslakKisi} öğrenci için hazır. Onaylayınca öğrencilere gider.`, d: `<button type="button" class="btn buyuk-btn" id="taslakOnay">Onayla ve gönder</button><a class="ilgi-is ikincil" href="${adres("odev-detay", { id: taslaklar[0].id })}">Önce bak</a>` }
      : { b: "eksik konulardan ödev verin", a: "Sonuçlar tamam. Her öğrenciye kendi en zayıf konularından ayrı ödev hazırlanır.", d: `<button type="button" class="btn buyuk-btn" id="eksikOdev">Ödevleri hazırla</button>` })
    : simdi === 3 ? { b: "yeni denemeyi verin", a: "Sonuçlar ve ödevler tamam. Sıradaki deneme için cümle hazır.", d: `<a class="btn buyuk-btn" href="${adres("olustur", { tur: "deneme" })}">Deneme ver</a>` }
    : null;
  if (taslaklar.length && simdi !== 2) ilgi.push(ilgiSatir("Kişisel ödevler", `${taslaklar.length} ödev onayınızı bekliyor`, `<button class="ilgi-is" id="taslakOnay">Onayla ve gönder ›</button><a class="ilgi-is ikincil" href="${adres("odev-detay", { id: taslaklar[0].id })}">Bak</a>`));
  if (hataliN) ilgi.push(ilgiSatir("Hatalı sorular", `${hataliN} soru bakılmayı bekliyor`, `<a class="ilgi-is" href="${adres("hatali")}">Bak ›</a>`));
  let bildirimHtml = "";
  if (bm && bm.bildirimKarti) { try { bildirimHtml = bm.bildirimKarti(ctx) || ""; } catch (err) { console.warn(err); } }

  // Dikkat isteyen öğrenciler: en öndeki dördü, tek nedenle; hepsi Öğrenciler sayfasında
  const dikkat = dikkatListesi(V, { odevler, odevSatir, yolGeride: yg }).filter(x => x.dikkat), DIKKAT = 4;
  for (const x of dikkat.slice(0, DIKKAT)) {
    const n = x.nedenler[0] ? x.nedenler[0].metin : "", kart = adres("ogrenci", { id: x.o.id });
    const ders = /Matematik/.test(n) ? "mat" : /Türkçe/.test(n) ? "tr" : "";
    ilgi.push(ilgiSatir(`<a href="${kart}">${esc(x.o.ad)}</a>`, esc(n),
      /çalışma kaydı|Ödev gecikti|ödev gecikti|girilmedi|girmedi|Moral/i.test(n) ? `<a class="ilgi-is" href="${adres("bildirim", { ogr: x.o.id })}">Hatırlat ›</a>`
        : /Hedefin gerisinde|Yol haritası|düşüş|Okul/.test(n) ? `<a class="ilgi-is" href="${adres("olustur", { tur: "odev", ogr: x.o.id, ...(ders ? { ders } : {}) })}">${ders ? dersAdi(ders) + " ödevi ver" : "Ödev ver"} ›</a>`
        : `<a class="ilgi-is" href="${kart}">Kartını aç ›</a>`));
  }

  // ---- Hedefe kim ne kadar uzak: TYT hazırlık grubu (yoksa 11. sınıf); hesap Öğrenciler sayfasıyla aynı (core/gelisim.js) ----
  const grup = gruplar.find(g => /proje/i.test(g.ad)) || gruplar[0] || null;
  const uzakOgr = grup ? grupUyeleri(grup, V.ogrenciler) : V.ogrenciler.filter(o => Number(o.sinif) === 11);
  const SK = sonuclar(V);
  const uzak = uzakOgr.map(o => ({ o, h: tytHedef(o, SK.filter(k => k.ogrenci_id === o.id)) }));
  const olculen = uzak.filter(x => x.h.hedefOlc).sort((a, b) => b.h.kalan - a.h.kalan), kalanlar = uzak.filter(x => !x.h.hedefOlc);
  const enAz = Math.max(0, Math.min(...olculen.map(x => x.h.simdiOlc)) - 6), enCok = Math.max(...olculen.map(x => Math.max(x.h.hedefOlc, x.h.simdiOlc))) + 3;
  const yer = n => Math.round((n - enAz) / (enCok - enAz) * 1000) / 10;
  const uzakSatir = ({ o, h }) => {
    const p = yer(h.simdiOlc), q = yer(h.hedefOlc);
    return `<a class="uzak-satir" href="${adres("ogrenci", { id: o.id, sekme: "deneme" })}"><b class="uzak-ad">${esc(o.ad)}</b>
      <span class="uzak-cizgi" aria-hidden="true">${q > p ? `<i style="left:${p}%;right:${Math.round((100 - q) * 10) / 10}%"></i>` : ""}<u class="hedef" style="left:${q}%"></u><u style="left:${p}%"></u></span>
      <span class="uzak-sayi"><b>${f1(h.simdiOlc)}</b> <span class="muted small">${h.simdiOlc >= h.hedefOlc ? "hedefte" : `${f1(h.kalan)} kaldı`}</span></span></a>`;
  };
  const olcmeyen = [...new Set(olculen.flatMap(x => x.h.olcmeyen))];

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
  const hSon = gunEkle(hb, 6), aralik = hb.slice(5, 7) === hSon.slice(5, 7) ? `${Number(hb.slice(8))}–${trTarih(hSon)}` : `${trTarih(hb)} – ${trTarih(hSon)}`;
  const adimlar = [["Deneme verildi", sonD ? `${sonD.takvim ? "Pazar denemesi" : esc(sonD.ad)}${sonD.ad.includes(trTarih(sonD.gun)) && !sonD.takvim ? "" : ", " + gunBaslik(sonD.gun)}` : "Son iki haftada deneme yok"],
    ["Sonuçlar", sonD ? `${sonD.gelen} / ${sonD.toplam} öğrenci` : "Denemeden sonra"],
    ["Eksiklere ödev", bitti[2] ? "Verildi" : "Herkese kendi eksiğinden"],
    ["Yeni deneme", yeniD ? gunBaslik(yeniD.gun) : "Henüz verilmedi"]];
  el.innerHTML = `<section class="panel hafta-ust"><p class="small muted">${gunAdi(t)}, ${trTarih(t)} · bu hafta ${aralik}</p>
      <div class="sira"><div><h1>${is ? `Sıradaki işiniz: ${is.b}` : "Bu haftanın işleri tamam"}</h1><p class="muted">${is ? is.a : `Yeni deneme ${gunBaslik(yeniD.gun)} günü açılıyor: ${esc(yeniD.ad)}.`}</p></div>${is ? `<div class="sira-is">${is.d}</div>` : ""}</div>
      <ol class="hafta-yol">${adimlar.map(([a, b], i) => `<li class="${bitti[i] ? "tamam" : i === simdi ? "simdi" : ""}"${i === simdi ? ' aria-current="step"' : ""}><b>${a}</b><span class="small muted">${b}</span></li>`).join("")}</ol></section>
    ${bildirimHtml}
    <div class="hafta-iki"><section class="panel"><div class="bar"><h2>Hedefe kim ne kadar uzak?</h2><span class="small muted">TYT neti</span></div>
        ${olculen.length ? `<div class="uzak-cizgiler">${olculen.map(uzakSatir).join("")}</div>
        <p class="small muted"><span class="nokta"></span> şimdiki net <span class="nokta hedef"></span> hedef. İsme dokununca öğrencinin kartı açılır.${olcmeyen.length ? ` ${esc(olcmeyen.join(", "))} bazılarında henüz ölçülmedi; yalnız ölçülen dersler sayılır.` : ""}</p>`
        : bos(uzakOgr.length ? "Hedef ve deneme sonucu olan öğrenci yok. Hedefleri Öğrenciler sayfasından girin." : "Henüz öğrenci yok.")}
        ${kalanlar.length && olculen.length ? `<p class="small muted">Hedefi ya da denemesi olmayan: ${kalanlar.map(x => esc(x.o.ad)).join(", ")}</p>` : ""}</section>
      <section class="panel"><h2>Bugün ilgilenin</h2>${ilgi.length ? `<div class="ilgi-liste">${ilgi.join("")}</div>` : `<p class="muted">Bugün bekleyen bir şey yok.</p>`}
        ${dikkat.length > DIKKAT ? `<p class="small"><a href="${adres("sinif")}">Dikkat isteyen ${dikkat.length} öğrencinin hepsi ›</a></p>` : ""}</section></div>
    <div class="row-gap hafta-alt"><button type="button" class="btn ghost" data-git="gunluk">Yoklama</button><button type="button" class="btn ghost" data-git="kontrol">Defter kontrolü</button></div>
    <details class="panel"${pzt ? " open" : ""}><summary><b>Kendiliğinden yapılanlar</b> <span class="small muted">sabah paragrafı, bu haftaki testler, son deneme, uygulamada süre</span></summary>
      <div class="durum-liste">${durum.join("")}</div>
      ${ozetHtml}
      <p class="small muted ust-8">${sabahAyarMetni} · <a href="${adres("ayarlar")}">Ayarlar</a></p></details>`;

  const tekrar = () => { if (ctx.gecerli()) ciz(el, ctx); };
  if (bm && bm.bildirimKartiBagla && bildirimHtml) { try { bm.bildirimKartiBagla(el, ctx); } catch (err) { console.warn(err); } }
  $$("[data-git]", el).forEach(b => b.onclick = () => sekmeyeGec(el, ctx, b.dataset.git));
  const kg = $("#kalanGec", el); if (kg) kg.onclick = () => { localStorage.setItem(gecKey(sonD), "1"); tekrar(); };
  const eo = $("#eksikOdev", el); if (eo) eo.onclick = () => zayifOdevPenceresi(ctx, tekrar);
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
  el.innerHTML = sayfaBaslik("Bu hafta") + sekmeler + `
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
  el.innerHTML = sayfaBaslik("Bu hafta") + sekmeler + `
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
