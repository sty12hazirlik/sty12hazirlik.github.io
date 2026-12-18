// Bugün: öğrencinin açılış ekranı (Ö2, toparlama).
//   Başlık + tek ince şerit: günlük rutin (x/y ve son 7 günün noktaları), seri, "N yeni", "YKS'ye N gün".
//   "Şimdi yap" kartı: sıradaki en önemli iş (sırayla: sabah paragraf testi → açık deneme/ödev → kendi testi →
//   çıkmış sınav → tekrar → deneme analizi → haftanın kazanım görevi → günlük rutin → defterde bekleyen).
//   Altında kalanlar kısa liste; bitenler tikli ve gri olarak en altta. Bilgi satırları (akşam etüdü, Pazar
//   denemesi) "Şimdi yap" olmaz, listede kalır.
//   Altında Programım (bugünkü plan) ve Söz ve moral özet kartları, küçük "Netlerim" grafiği ve bildirim izni kartı.
// Ayrıntılı karne (hedef, ders grafikleri, kazanım haritası) Karnem'de; program ve söz kendi sekmelerinde.
// İnternet yoksa: telefondaki ödev listesinden kısa bir Bugün gösterilir (lib/cevrimdisi.js).
import { esc, f1, bugun, gunAdi, trTarih, dersAdi, haftaBasi } from "../core/util.js";
import { simge } from "../core/simge.js";
import { yksyeKalanGun, eskiProgram } from "../core/hedef.js";
import { sonucVerisi, sonucTurAdi, netGrafigi, grafikDegerleri, turEnCok } from "../core/sonuclar.js";
import { etutPlani, gununEtudu } from "../core/etut.js";
import { paragrafOdeviMi, odevGunu } from "../lib/paragraf.js";
import { agHatasi, listeOku, siraListesi, DURUM_METNI } from "../lib/cevrimdisi.js";
import { rutinDurumu } from "./rutin.js";
import { serbestMi } from "./kendin.js";
import { denemeVerisi, kazanimSozlugu, kazanimAdi, haftaGorevleri, sayac, gunNo, gorevGunleri, gunPlani, sinifDuzeyi,
  okunmamis, tekrarBekleyen, analizBekleyen, analizDk, haftaDenemesi, denemeYokMetni, HAFTALIK_DENEME, yerelGun,
  haftaYapilanlar, gorevDurumu, gorevAdresi, turHedefi } from "./ortak.js";

export async function bugunEkrani(el, params, ctx) {
  const { api, ben: o } = ctx;
  let v;
  try {
    const bg = bugun();
    const [dv, defter, KZ, sinif, okunmayan, yapilan, odevler, odevSatir, saat, disHam, rutin, takvim, etut, sira, sozler, moral] = await Promise.all([
      denemeVerisi(api, o.id), api.defter({ ogrenci_id: o.id }), kazanimSozlugu(api), sinifDuzeyi(ctx, o), okunmamis(api),
      haftaYapilanlar(api, o.id), api.odevler(), api.odevOgrencileri({ ogrenci_id: o.id }),
      api.ayar("deneme_saati").catch(() => null), api.disDenemeler({ ogrenci_id: o.id }).catch(() => []),
      rutinDurumu(api, o.id).catch(() => null), api.ayar("deneme_takvimi").catch(() => null), etutPlani(api, o.alan),
      siraListesi(o.id),
      api.soz({ ogrenci_id: o.id, hafta: haftaBasi() }).catch(() => []), api.moral({ ogrenci_id: o.id, aralik: [bg, bg] }).catch(() => []),
    ]);
    if (ctx.gecerli && !ctx.gecerli()) return;
    const dis = [...(disHam || [])].filter(x => x && x.tarih).sort((a, b) => a.tarih < b.tarih ? -1 : a.tarih > b.tarih ? 1 : 0);
    const { kayitlar } = await sonucVerisi(api, { ogrenci_id: o.id, denemeler: dv.denemeler, cevaplar: dv.cevaplar, odevler, odevSatir, dis });
    v = { dv, defter, KZ, sinif, okunmayan, yapilan, odevler, odevSatir, saat, rutin, takvim, etut, kayitlar, sira,
      soz: (sozler || []).find(s => s.hafta === haftaBasi()) || null, moral: (moral || []).find(m => m.tarih === bg) || null };
  } catch (e) {
    if (!agHatasi(e)) throw e;
    return cevrimdisiBugun(el, ctx);
  }
  if (ctx.gecerli && !ctx.gecerli()) return;
  const eski = eskiProgram(o);
  el.innerHTML = `${baslikHtml(o, v)}${islerHtml(isler(o, v))}
    <div class="bugun-ozetler${eski ? " tek" : ""}">${eski ? "" : programHtml(o, v)}${sozHtml(v)}</div>
    ${netlerHtml(o, v.kayitlar)}<div id="bildirimKutu"></div>`;
  bildirimKartiKoy(el.querySelector("#bildirimKutu"), ctx);
}

// ---- İşler ----
// Her iş: { href, ik (simge adı), baslik, alt, eylem (Şimdi yap düğmesi), bitti, bilgi (Şimdi yap olmaz) }
const is_ = (href, ik, baslik, alt = "", ek = {}) => ({ href, ik, baslik, alt, eylem: "Aç", bitti: false, bilgi: false, ...ek });
const denemeDk = x => Math.max(1, Number(x.sure_dk) || 40);
const odevAdresi = x => "#/odev?id=" + encodeURIComponent(x.id);
const sonuc = s => `${s.dogru || 0} doğru · ${s.yanlis || 0} yanlış · ${s.bos || 0} boş`;
const TELEFONDA = "Teslim telefonda; internet gelince gidecek";

function isler(o, v) {
  const { odevler, odevSatir, sinif, saat, KZ, yapilan } = v;
  const bg = bugun(), sm = Object.fromEntries(odevSatir.map(s => [s.odev_id, s]));
  const siradaki = new Set((v.sira || []).filter(x => !x.red).map(x => x.odev_id));
  const benim = odevler.filter(x => sm[x.id]);
  const bugunTeslim = x => sm[x.id].teslim && yerelGun(sm[x.id].teslim) === bg;
  const acik = x => !sm[x.id].teslim && x.durum === "acik" && !(x.baslangic && x.baslangic > bg);
  const L = [];
  const eski = eskiProgram(o); // 12. sınıf: sınıfın Pazar denemesi ve etüt planı yok; kendi çalışır
  const turAd = x => (x.tur === "deneme" ? "Deneme: " : "Ödev: ") + x.ad;

  // 1) Sabah paragraf testi (bugünün testi)
  for (const x of benim.filter(x => paragrafOdeviMi(x) && odevGunu(x) === bg)) {
    const s = sm[x.id], n = (x.soru_idler || []).length;
    if (s.teslim) L.push(is_(odevAdresi(x), "okuma", "Sabah paragraf testi", sonuc(s), { bitti: true }));
    else if (siradaki.has(x.id)) L.push(is_(odevAdresi(x), "okuma", "Sabah paragraf testi", TELEFONDA, { bitti: true }));
    else if (x.durum === "acik") L.push(is_(odevAdresi(x), "okuma", "Sabah paragraf testi", `${n} soru`, { eylem: Object.keys(s.cevaplar || {}).length ? "Devam et" : "Başla" }));
  }

  // 2) Açık deneme ve ödevler (paragraf dışı); bugün teslim edilenler biter
  const digerleri = benim.filter(x => !paragrafOdeviMi(x) && !serbestMi(x));
  const bekleyen = digerleri.filter(acik).filter(x => !siradaki.has(x.id))
    .sort((a, b) => (a.tur === "deneme" ? 0 : 1) - (b.tur === "deneme" ? 0 : 1) || (a.son_tarih || "9999").localeCompare(b.son_tarih || "9999"));
  const acikDeneme = bekleyen.find(x => x.tur === "deneme");
  if (acikDeneme) {
    const x = acikDeneme, s = sm[x.id], dk = denemeDk(x);
    const doldu = s.basla && Date.parse(s.basla) + dk * 60000 <= Date.now();
    const alt = [`${(x.soru_idler || []).length} soru`, `${dk} dk`, s.basla && !doldu ? "süre işliyor" : doldu ? "süre doldu" : "", x.plan ? "" : x.ad].filter(Boolean).join(" · ");
    L.push(is_(odevAdresi(x), "saat", x.plan ? "Haftalık deneme" : "Deneme", alt, { eylem: doldu ? "Teslim et" : s.basla ? "Devam et" : "Başla" }));
  } else if (!eski) {
    const pazar = haftaDenemesi(v.takvim, bg);
    if (pazar && !pazar.atlandi) {
      const teslimli = odevler.some(x => x.tur === "deneme" && sm[x.id] && sm[x.id].teslim && (x.baslangic === pazar.tarih || yerelGun(sm[x.id].teslim) >= pazar.tarih));
      if (!teslimli) L.push(is_("#/odev", "saat", `${pazar.bugun ? "Bugün" : gunAdi(pazar.tarih)}: Haftalık deneme · ${HAFTALIK_DENEME.soru} soru · ${HAFTALIK_DENEME.dk} dk`,
        pazar.bugun ? "Hocan açınca Çöz'de “Başla” çıkacak" : `${trTarih(pazar.tarih)}${saat ? " · saat " + saat : ""} · o gün Çöz'de açılır`, { bilgi: true }));
    } else if (pazar && pazar.atlandi) L.push(is_("#/program", "takvim", denemeYokMetni(pazar), "Haftalık tekrar ve soru defteriyle devam", { bilgi: true }));
  }
  for (const x of bekleyen.filter(x => x !== acikDeneme).slice(0, 3)) {
    const gec = x.son_tarih && x.son_tarih < bg;
    const alt = [`${(x.soru_idler || []).length} soru`, x.son_tarih ? (gec ? "gecikti · " : "son gün ") + (x.son_tarih === bg ? "bugün" : trTarih(x.son_tarih)) : ""].filter(Boolean).join(" · ");
    const yarim = Object.keys(sm[x.id].cevaplar || {}).length;
    L.push(is_(odevAdresi(x), x.tur === "deneme" ? "saat" : "kitap", turAd(x), alt, { eylem: x.tur === "deneme" ? "Başla" : yarim ? "Devam et" : "Çöz" }));
  }
  const fazla = bekleyen.filter(x => x !== acikDeneme).length - 3;
  if (fazla > 0) L.push(is_("#/odev", "kitap", `${fazla} ödev daha`, "Hepsi Çöz → Ödevler'de", { bilgi: true }));
  for (const x of digerleri.filter(x => siradaki.has(x.id))) L.push(is_(odevAdresi(x), "kitap", turAd(x), TELEFONDA, { bitti: true }));
  for (const x of digerleri.filter(bugunTeslim)) L.push(is_(odevAdresi(x), "kitap", turAd(x), sonuc(sm[x.id]), { bitti: true }));

  // Kendin çalış: yarım kalan kendi testi ve bugün bitirdikleri
  const cikmisMi = x => !!(x.plan && x.plan.cikmis);
  const kendi = benim.filter(x => serbestMi(x) && !cikmisMi(x));
  for (const x of kendi.filter(acik).filter(x => !siradaki.has(x.id)).slice(0, 2)) L.push(is_(odevAdresi(x), "kalem", "Kendi testin", `${(x.soru_idler || []).length} soru · ${x.ad.replace(/^Kendin çalış · /, "")}`, { eylem: "Devam et" }));
  for (const x of kendi.filter(x => siradaki.has(x.id) || bugunTeslim(x))) L.push(is_(odevAdresi(x), "kalem", "Kendi testin", sm[x.id].teslim ? sonuc(sm[x.id]) : TELEFONDA, { bitti: true }));
  // Çıkmış sınav denemesi (12. sınıf): yarım kalan ya da bugün biten; yoksa sıradakini öner
  const cikmis = benim.filter(cikmisMi);
  for (const x of cikmis.filter(acik).filter(x => !siradaki.has(x.id))) {
    const s = sm[x.id], dk = denemeDk(x), doldu = s.basla && Date.parse(s.basla) + dk * 60000 <= Date.now();
    L.push(is_(odevAdresi(x), "hedef", x.ad, `${(x.soru_idler || []).length} soru · ${dk} dk${s.basla && !doldu ? " · süre işliyor" : doldu ? " · süre doldu" : ""}`, { eylem: doldu ? "Teslim et" : s.basla ? "Devam et" : "Başla" }));
  }
  for (const x of cikmis.filter(x => siradaki.has(x.id) || bugunTeslim(x))) L.push(is_(odevAdresi(x), "hedef", x.ad, sm[x.id].teslim ? `${f1((sm[x.id].dogru || 0) - (sm[x.id].yanlis || 0) / 4)} net · ${sonuc(sm[x.id])}` : TELEFONDA, { bitti: true }));
  if (eski && !cikmis.some(x => acik(x) || bugunTeslim(x))) L.push(is_("#/cikmis", "hedef", "Çıkmış sınav çöz", `${cikmis.filter(x => sm[x.id].teslim).length} sınav bitti · TYT 165 dk, AYT 180 dk`, { eylem: "Seç" }));

  // 3) Tekrar zamanı gelen sorular (3-10-30 gün)
  const tk = tekrarBekleyen(v.defter);
  if (tk.length) L.push(is_("#/defter?durum=tekrar", "tekrar", `Tekrar: ${tk.length} soru`, "Anladığın soruları bir kez daha çöz, unutma", { eylem: "Tekrar et" }));

  // 4) Deneme analizi
  const an = analizBekleyen(v.dv, v.defter, odevler, odevSatir);
  if (an) L.push(is_(an.href, "ara", `${gunAdi(an.tarih)} denemeni analiz et`, `${an.eksik} yanlış/boş soruya neden seç · ${analizDk(an.eksik)} dk`, { eylem: "Analiz et" }));

  // 5) Okul dönüşü: haftanın kazanım görevi (bugüne düşen ya da yapılmamış ilki)
  const zayif = haftaGorevleri(v.dv), gg = gorevGunleri(sinif), bugunku = zayif[gg.indexOf(gunNo())];
  const yapildi = x => x && !!gorevDurumu(o.id, x.id, yapilan, false);
  const gorev = bugunku || zayif.find(x => !yapildi(x));
  if (gorev) {
    const k = KZ[gorev.id];
    L.push(is_(gorevAdresi(k, gorev.id), "hedef", kazanimAdi(k), `${gorev === bugunku ? "Okul dönüşü" : "Bu haftanın görevi"} · ${dersAdi(k ? k.ders : "")} · 30 soru`, { bitti: yapildi(gorev), eylem: "Çalış" }));
  }

  // 6) Günlük rutin kalemleri (dokununca Çalışmam'da o konu açılır)
  for (const k of (v.rutin && v.rutin.kalemler) || []) {
    const q = new URLSearchParams({ konu: k.ad, ...(k.ders ? { ders: k.ders } : {}) });
    L.push(is_(`#/calisma?${q}`, "liste", `Günlük rutin: ${k.ad}`, `Bugün ${k.yapilan}/${k.hedef} soru`, { bitti: k.tamam, eylem: "Yaz" }));
  }

  // 7) Akşam etüdü konusu (hafta içi, bilgi) ya da hafta sonu planı
  const i = gunNo();
  if (eski) { /* sınıfın etüt programı 11. sınıfa göre; 12. sınıfta gösterilmez */ }
  else if (i < 5) {
    const planli = v.etut ? gununEtudu(v.etut, bg, i, o.alan) : null;
    const plan = gunPlani(i, { sinif, alan: o.alan, saat, planli });
    const et = plan.find(p => p[0] === "Akşam etüdü");
    if (et) L.push(is_("#/program", "ay", "Akşam etüdü", et[1], { bitti: new Date().getHours() >= 22, bilgi: true }));
  } else {
    const plan = gunPlani(i, { sinif, alan: o.alan, saat, pazar: haftaDenemesi(v.takvim, bg) });
    if (!acikDeneme) L.push(is_("#/program", "takvim", plan[0][0], plan[0][1], { bilgi: true }));
  }

  // Defterde bekleyenler (en sonda)
  const c = sayac(v.defter), dn = c.yeniden + c.cozemedim;
  if (dn) L.push(is_("#/defter?durum=acik", "defter", `Defterinde ${dn} soru bekliyor`, [c.yeniden ? `${c.yeniden} yeniden çöz` : "", c.cozemedim ? `${c.cozemedim} çözemedim` : ""].filter(Boolean).join(" · "), { eylem: "Deftere git" }));
  return L;
}

// ---- Çizim ----
const ok = `<span class="bugun-ok" aria-hidden="true">${simge("ok")}</span>`;
const satirHtml = x => `<a class="bugun-satir${x.bitti ? " bitti" : ""}" href="${esc(x.href)}"${x.bitti ? ` aria-label="${esc(x.baslik)}: bitti"` : ""}>
  <span class="ik" aria-hidden="true">${simge(x.bitti ? "tamam" : x.ik)}</span><span class="t"><b>${esc(x.baslik)}</b>${x.alt ? `<span class="small muted">${esc(x.alt)}</span>` : ""}</span>${ok}</a>`;

const KISA = 5; // "Sırada" listesinde açık görünen iş sayısı; fazlası "N iş daha" altında
function islerHtml(L) {
  const simdi = L.find(x => !x.bitti && !x.bilgi);
  const kalan = L.filter(x => !x.bitti && x !== simdi), biten = L.filter(x => x.bitti);
  const ust = simdi
    ? `<section class="panel simdi-kart" aria-labelledby="simdiBas"><span class="simdi-etiket" id="simdiBas">Şimdi yap</span>
        <a class="simdi-is" href="${esc(simdi.href)}"><span class="simdi-ik" aria-hidden="true">${simge(simdi.ik)}</span>
          <span class="t"><b>${esc(simdi.baslik)}</b>${simdi.alt ? `<span>${esc(simdi.alt)}</span>` : ""}</span></a>
        <a class="btn simdi-dugme" href="${esc(simdi.href)}">${esc(simdi.eylem)}</a></section>`
    : `<section class="panel simdi-kart bitti-kart"><span class="simdi-ik" aria-hidden="true">${simge("tamam")}</span>
        <span class="t"><b>${biten.length ? "Bugünlük her şey tamam" : "Bugün için yeni bir iş yok"}</b><span>${biten.length ? "Dinlenmeyi de unutma." : "Soru defterine göz at ya da kendine bir test hazırla."}</span></span></section>`;
  const liste = kalan.length || biten.length ? `<section class="panel bugun-kalan">
      ${kalan.length ? `<h2 class="ara-baslik">Sırada</h2><div class="bugun-liste">${kalan.slice(0, KISA).map(satirHtml).join("")}</div>
        ${kalan.length > KISA ? `<details class="bugun-daha"><summary>${kalan.length - KISA} iş daha</summary><div class="bugun-liste">${kalan.slice(KISA).map(satirHtml).join("")}</div></details>` : ""}` : ""}
      ${biten.length ? `<h2 class="ara-baslik">Bitti · ${biten.length}</h2><div class="bugun-liste">${biten.map(satirHtml).join("")}</div>` : ""}
      <a class="bugun-kendin" href="#/kendin">${simge("arti")}<span>Kendin çalış: konunu seç, test hazırlansın</span></a>
    </section>` : `<a class="bugun-kendin tek" href="#/kendin">${simge("arti")}<span>Kendin çalış: konunu seç, test hazırlansın</span></a>`;
  return ust + liste;
}

// Başlık ve ince şerit: rutin (x/y + son 7 gün), seri, yeni bildirim, YKS'ye kalan gün
function baslikHtml(o, v) {
  const rd = v.rutin;
  const parca = [];
  if (rd && rd.kalemler && rd.kalemler.length) {
    const biten = rd.kalemler.filter(k => k.tamam).length, top = rd.kalemler.length, son7 = rd.son7 || [], gun = son7.filter(g => g.var).length;
    parca.push(`<a class="serit-oge" href="#/moral" title="Günlük rutin: son 7 günün ${gun} gününde bitti">Rutin <b class="rutin-sayi">${biten}/${top}</b>
      <span class="rutin-noktalar" role="img" aria-label="Son 7 günün ${gun} gününde rutini bitirdin">${son7.map((g, i) =>
        `<span class="rn${g.var ? " var" : ""}${i === son7.length - 1 ? " bugun" : ""}" title="${esc(gunAdi(g.tarih))} ${esc(trTarih(g.tarih))}: ${g.var ? "rutin tamam" : "rutin eksik"}"></span>`).join("")}</span></a>`);
    if (rd.seri >= 1) parca.push(`<span class="serit-oge" title="Günlük rutini bitirdiğin ardışık günler">${simge("yukselis")} <b>${rd.seri}</b> gün seri</span>`);
  }
  if (v.okunmayan) parca.push(`<a class="serit-oge yeni" href="#/bildirim">${simge("zil")} <b>${v.okunmayan}</b> yeni</a>`);
  parca.push(`<span class="serit-oge yks-cip">YKS'ye <b>${yksyeKalanGun(new Date(), o)}</b> gün</span>`);
  return `<div class="sayfa-baslik bugun-baslik"><h1>Merhaba ${esc(o.ad)}</h1><div class="bugun-serit">${parca.join("")}</div></div>`;
}

// Programım özeti: bugünkü plan (Programım sekmesinin özeti; 12. sınıfta yok)
function programHtml(o, v) {
  const i = gunNo(), bg = bugun();
  const planli = i < 5 && v.etut ? gununEtudu(v.etut, bg, i, o.alan) : null;
  const plan = gunPlani(i, { sinif: v.sinif, alan: o.alan, saat: v.saat, planli, pazar: haftaDenemesi(v.takvim, bg) });
  return `<section class="panel bugun-ozet"><div class="bar"><h2>${simge("cizelge")} Bugünkü programın</h2><a class="btn ghost sm" href="#/program">Programım</a></div>
    <div class="kv">${plan.map(([k, d]) => `<span>${esc(k)}</span><span>${esc(String(d))}</span>`).join("")}</div></section>`;
}

// Söz ve moral özeti: bu haftanın sözü ve bugünkü moral
const MORAL_AD = [null, "Çok kötü", "Kötü", "İdare eder", "İyi", "Çok iyi"];
function sozHtml(v) {
  const s = v.soz, m = v.moral;
  const soz = s && s.hedef_metin ? `<p class="bugun-soz">“${esc(s.hedef_metin)}”${s.tutuldu === true ? ` <span class="pill g">Tuttun</span>` : s.tutuldu === false ? ` <span class="pill b">Tutulamadı</span>` : ""}</p>`
    : `<p class="small muted">Bu hafta henüz söz vermedin. Küçük, ölçülebilir bir hedef yaz.</p>`;
  const moral = m && MORAL_AD[m.puan] ? `<p class="small">Bugün: <b>${esc(MORAL_AD[m.puan])}</b></p>` : `<p class="small muted">Bugün nasıl olduğunu henüz yazmadın.</p>`;
  return `<section class="panel bugun-ozet"><div class="bar"><h2>${simge("mesaj")} Sözün ve moralin</h2><a class="btn ghost sm" href="#/moral">${s && s.hedef_metin && m ? "Aç" : "Yaz"}</a></div>${soz}${moral}</section>`;
}

// Netlerim: en son çözülen deneme türünün son 8 denemesi (kâğıt, Pazar, yayın birlikte)
function netlerHtml(o, kayitlar) {
  const son = kayitlar[kayitlar.length - 1];
  if (!son) return `<div class="panel bugun-netler"><div class="bar"><h2>Netlerim</h2><a class="btn ghost sm" href="#/karne">Karnem</a></div><p class="small muted">İlk denemenden sonra netlerin burada görünecek.</p></div>`;
  const pts = kayitlar.filter(k => k.tur === son.tur).slice(-8);
  const hedef = turHedefi(son.tur, o.hedef);
  const onceki = pts.length > 1 ? pts[pts.length - 2] : null, fark = onceki ? son.net - onceki.net : null;
  const fs = fark == null ? "" : fark > 0.05 ? `<span class="up">▲ ${f1(fark)}</span>` : fark < -0.05 ? `<span class="down">▼ ${f1(-fark)}</span>` : `<span class="muted">aynı</span>`;
  return `<div class="panel bugun-netler">
    <div class="bar"><h2>Netlerim · ${esc(sonucTurAdi(son.tur))}</h2><a class="btn ghost sm" href="#/karne">Karnem</a></div>
    <p class="small">Son deneme <b>${f1(son.net)} net</b> ${fs}${hedef != null ? ` · hedefin ${f1(hedef)}` : ""}</p>
    ${pts.length > 1 ? netGrafigi([{ ad: sonucTurAdi(son.tur) + " neti", renk: "var(--accent)", degerler: grafikDegerleri(pts) }], { hedef, enCok: turEnCok(son.tur, pts), yuk: 140 }) : ""}
  </div>`;
}

// Bildirim izni kartı (bildirim oturumunun modülü). Modül yoksa ya da hata verirse kart çıkmaz.
async function bildirimKartiKoy(kutu, ctx) {
  if (!kutu) return;
  try {
    const M = await import("../core/bildirim.js");
    if (!kutu.isConnected || typeof M.bildirimKarti !== "function") return;
    const html = await M.bildirimKarti(ctx);
    if (!html || !kutu.isConnected) return;
    kutu.innerHTML = html;
    if (typeof M.bildirimKartiBagla === "function") M.bildirimKartiBagla(kutu, ctx);
  } catch { /* bildirim modülü henüz yok */ }
}

// ---- İnternet yokken: telefondaki ödev listesinden kısa Bugün ----
async function cevrimdisiBugun(el, ctx) {
  const o = ctx.ben, bg = bugun();
  const [L, sira] = await Promise.all([listeOku(o.id), siraListesi(o.id)]);
  if (ctx.gecerli && !ctx.gecerli()) return;
  const siradaki = new Set(sira.filter(x => !x.red).map(x => x.odev_id));
  let l = [];
  if (L) {
    const sm = Object.fromEntries(L.satirlar.map(s => [s.odev_id, s]));
    const benim = L.odevler.filter(x => sm[x.id] && x.durum === "acik" && !(x.baslangic && x.baslangic > bg));
    l = benim.filter(x => !sm[x.id].teslim).map(x => {
      const ad = paragrafOdeviMi(x) ? "Sabah paragraf testi" : x.ad, ik = paragrafOdeviMi(x) ? "okuma" : x.tur === "deneme" ? "saat" : "kitap";
      return siradaki.has(x.id) ? is_(odevAdresi(x), ik, ad, TELEFONDA, { bitti: true })
        : is_(odevAdresi(x), ik, ad, `${(x.soru_idler || []).length} soru · daha önce açtıysan internetsiz çözebilirsin`, { eylem: "Çöz" });
    });
  }
  el.innerHTML = `<div class="sayfa-baslik bugun-baslik"><h1>Merhaba ${esc(o.ad)}</h1><div class="bugun-serit"><span class="serit-oge yks-cip">YKS'ye <b>${yksyeKalanGun(new Date(), o)}</b> gün</span></div></div>
    <div class="cevrimdisi-durum" role="status">İnternet yok. Daha önce açtığın ödevleri çözebilirsin; ${esc(DURUM_METNI.split("— ")[1] || "")}</div>
    ${l.length ? islerHtml(l) : `<section class="panel simdi-kart bitti-kart"><span class="simdi-ik" aria-hidden="true">${simge("uyari")}</span><span class="t"><b>İnternet gelince bugünkü işlerin burada görünecek</b></span></section>`}`;
}
