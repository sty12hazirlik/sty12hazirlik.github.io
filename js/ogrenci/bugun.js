// Bugün: öğrencinin açılış ekranı (12h-v78).
//   Üstte lacivert başlık: "Bugün N işin kaldı", net ve hedef çubuğu, YKS'ye kalan gün.
//   Altında iş yolu: bitenler tikli, sıradaki iş büyük ve tek "Başla" düğmesiyle, sonrakiler numaralı; "ek" işler kapalı.
//   Asıl işler (sayıya girer): sabah paragraf testi → açık deneme/ödev → çıkmış sınav → anket → tekrar → deneme analizi →
//   haftanın kazanım görevi. "ek" işler (yarım kalan kendi testi, günlük rutin, defterde bekleyen) sayılmaz, en sona gelir.
//   Bilgi satırları (akşam etüdü, Pazar denemesi) iş yolunun altında. En altta Programım, Söz ve moral, rutin satırları.
// Ayrıntılı karne (hedef, ders grafikleri, kazanım haritası) Karnem'de; program ve söz kendi sekmelerinde.
// İnternet yoksa: telefondaki ödev listesinden kısa bir Bugün gösterilir (lib/cevrimdisi.js).
import { esc, f1, clamp, bugun, gunAdi, trTarih, dersAdi, haftaBasi } from "../core/util.js";
import { simge } from "../core/simge.js";
import { yksyeKalanGun, eskiProgram } from "../core/hedef.js";
import { sonucVerisi } from "../core/sonuclar.js";
import { tytHedef } from "../core/gelisim.js";
import { etutPlani, gununEtudu } from "../core/etut.js";
import { paragrafOdeviMi, odevGunu } from "../lib/paragraf.js";
import { agHatasi, listeOku, siraListesi, DURUM_METNI } from "../lib/cevrimdisi.js";
import { rutinDurumu } from "./rutin.js";
import { serbestMi } from "./kendin.js";
import { bekleyenAnketler } from "./anket.js";
import { denemeVerisi, kazanimSozlugu, kazanimAdi, haftaGorevleri, sayac, gunNo, gorevGunleri, gunPlani, sinifDuzeyi,
  bugunTekrar, analizBekleyen, analizDk, haftaDenemesi, denemeYokMetni, HAFTALIK_DENEME, yerelGun,
  haftaYapilanlar, gorevDurumu, gorevAdresi } from "./ortak.js";

export async function bugunEkrani(el, params, ctx) {
  const { api, ben: o } = ctx;
  let v;
  try {
    const bg = bugun();
    const [dv, defter, KZ, sinif, yapilan, odevler, odevSatir, saat, disHam, rutin, takvim, etut, sira, sozler, moral, anketler] = await Promise.all([
      denemeVerisi(api, o.id), api.defter({ ogrenci_id: o.id }), kazanimSozlugu(api), sinifDuzeyi(ctx, o),
      haftaYapilanlar(api, o.id), api.odevler(), api.odevOgrencileri({ ogrenci_id: o.id }),
      api.ayar("deneme_saati").catch(() => null), api.disDenemeler({ ogrenci_id: o.id }).catch(() => []),
      rutinDurumu(api, o.id).catch(() => null), api.ayar("deneme_takvimi").catch(() => null), etutPlani(api, o.alan),
      siraListesi(o.id),
      api.soz({ ogrenci_id: o.id, hafta: haftaBasi() }).catch(() => []), api.moral({ ogrenci_id: o.id, aralik: [bg, bg] }).catch(() => []),
      bekleyenAnketler(api, o),
    ]);
    if (ctx.gecerli && !ctx.gecerli()) return;
    const dis = [...(disHam || [])].filter(x => x && x.tarih).sort((a, b) => a.tarih < b.tarih ? -1 : a.tarih > b.tarih ? 1 : 0);
    const { kayitlar } = await sonucVerisi(api, { ogrenci_id: o.id, denemeler: dv.denemeler, cevaplar: dv.cevaplar, odevler, odevSatir, dis });
    v = { dv, defter, KZ, sinif, yapilan, odevler, odevSatir, saat, rutin, takvim, etut, kayitlar, sira, anketler,
      soz: (sozler || []).find(s => s.hafta === haftaBasi()) || null, moral: (moral || []).find(m => m.tarih === bg) || null };
  } catch (e) {
    if (!agHatasi(e)) throw e;
    return cevrimdisiBugun(el, ctx);
  }
  if (ctx.gecerli && !ctx.gecerli()) return;
  const L = isler(o, v);
  el.innerHTML = `${ustHtml(o, L, tytHedef(o, v.kayitlar || []))}${yolHtml(L)}${satirlarHtml(o, v)}<div id="bildirimKutu"></div>`;
  bildirimKartiKoy(el.querySelector("#bildirimKutu"), ctx);
}

// ---- İşler ----
// Her iş: { href, ik (simge adı), baslik, alt, eylem (sıradaki işin düğmesi), bitti, bilgi (iş değil, haber), ek (vakit kalırsa) }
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
        pazar.bugun ? "Hocan açınca burada “Başla” çıkacak" : `${trTarih(pazar.tarih)}${saat ? " · saat " + saat : ""} · o gün burada açılır`, { bilgi: true }));
    } else if (pazar && pazar.atlandi) L.push(is_("#/program", "takvim", denemeYokMetni(pazar), "Haftalık tekrar ve soru defteriyle devam", { bilgi: true }));
  }
  for (const x of bekleyen.filter(x => x !== acikDeneme).slice(0, 3)) {
    const gec = x.son_tarih && x.son_tarih < bg;
    const alt = [`${(x.soru_idler || []).length} soru`, x.son_tarih ? (gec ? "gecikti · " : "son gün ") + (x.son_tarih === bg ? "bugün" : trTarih(x.son_tarih)) : ""].filter(Boolean).join(" · ");
    const yarim = Object.keys(sm[x.id].cevaplar || {}).length;
    L.push(is_(odevAdresi(x), x.tur === "deneme" ? "saat" : "kitap", turAd(x), alt, { eylem: x.tur === "deneme" ? "Başla" : yarim ? "Devam et" : "Çöz" }));
  }
  const fazla = bekleyen.filter(x => x !== acikDeneme).length - 3;
  if (fazla > 0) L.push(is_("#/odev", "kitap", `${fazla} ödev daha`, "Hepsi Ödevler'de", { bilgi: true }));
  for (const x of digerleri.filter(x => siradaki.has(x.id))) L.push(is_(odevAdresi(x), "kitap", turAd(x), TELEFONDA, { bitti: true }));
  for (const x of digerleri.filter(bugunTeslim)) L.push(is_(odevAdresi(x), "kitap", turAd(x), sonuc(sm[x.id]), { bitti: true }));

  // Kendin çalış: yarım kalan kendi testi ve bugün bitirdikleri
  const cikmisMi = x => !!(x.plan && x.plan.cikmis);
  const kendi = benim.filter(x => serbestMi(x) && !cikmisMi(x));
  for (const x of kendi.filter(acik).filter(x => !siradaki.has(x.id)).slice(0, 2)) L.push(is_(odevAdresi(x), "kalem", "Kendi testin", `${(x.soru_idler || []).length} soru · ${x.ad.replace(/^Kendin çalış · /, "")}`, { eylem: "Devam et", ek: true }));
  for (const x of kendi.filter(x => siradaki.has(x.id) || bugunTeslim(x))) L.push(is_(odevAdresi(x), "kalem", "Kendi testin", sm[x.id].teslim ? sonuc(sm[x.id]) : TELEFONDA, { bitti: true }));
  // Çıkmış sınav denemesi (12. sınıf): yarım kalan ya da bugün biten; yoksa sıradakini öner
  const cikmis = benim.filter(cikmisMi);
  for (const x of cikmis.filter(acik).filter(x => !siradaki.has(x.id))) {
    const s = sm[x.id], dk = denemeDk(x), doldu = s.basla && Date.parse(s.basla) + dk * 60000 <= Date.now();
    L.push(is_(odevAdresi(x), "hedef", x.ad, `${(x.soru_idler || []).length} soru · ${dk} dk${s.basla && !doldu ? " · süre işliyor" : doldu ? " · süre doldu" : ""}`, { eylem: doldu ? "Teslim et" : s.basla ? "Devam et" : "Başla" }));
  }
  for (const x of cikmis.filter(x => siradaki.has(x.id) || bugunTeslim(x))) L.push(is_(odevAdresi(x), "hedef", x.ad, sm[x.id].teslim ? `${f1((sm[x.id].dogru || 0) - (sm[x.id].yanlis || 0) / 4)} net · ${sonuc(sm[x.id])}` : TELEFONDA, { bitti: true }));
  if (eski && !cikmis.some(x => acik(x) || bugunTeslim(x))) L.push(is_("#/cikmis", "hedef", "Çıkmış sınav çöz", `${cikmis.filter(x => sm[x.id].teslim).length} sınav bitti · TYT 165 dk, AYT 180 dk`, { eylem: "Seç" }));

  // Hocanın konu anketi (okulda hangi konular bitti): bir dakikalık iş, doldurulana kadar
  for (const a of (v.anketler || []).slice(0, 2)) L.push(is_("#/anket?id=" + encodeURIComponent(a.id), "liste", "Konu anketi: " + a.ad, "Okulda hangi konular bitti? · 1 dk", { eylem: "Doldur" }));

  // 3) Tekrar zamanı gelen sorular (3-10-30 gün)
  const tk = bugunTekrar(v.defter);
  if (tk.liste.length) L.push(is_("#/defter?durum=tekrar", "tekrar", `Tekrar: ${tk.liste.length} soru`, "Anladığın soruları bir kez daha çöz, unutma", { eylem: "Tekrar et" }));
  else if (tk.biten) L.push(is_("#/defter?durum=tekrar", "tekrar", "Tekrar", `Bugünkü ${tk.biten} soru tamam`, { bitti: true }));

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
    L.push(is_(`#/calisma?${q}`, "liste", `Günlük rutin: ${k.ad}`, `Bugün ${k.yapilan}/${k.hedef} soru`, { bitti: k.tamam, eylem: "Yaz", ek: true }));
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
  if (dn) L.push(is_("#/defter", "defter", `Defterinde ${dn} soru bekliyor`, [c.yeniden ? `${c.yeniden} yeniden çöz` : "", c.cozemedim ? `${c.cozemedim} çözemedim` : ""].filter(Boolean).join(" · "), { eylem: "Deftere git", ek: true }));
  return L;
}

// ---- Çizim ----
const yapilacak = L => L.filter(x => !x.bitti && !x.bilgi && !x.ek);

// Lacivert başlık: bugün kaç iş kaldı, net ve hedef
function ustHtml(o, L, t) {
  const n = yapilacak(L).length, biten = L.some(x => x.bitti && !x.bilgi);
  const bas = n ? `Bugün ${n} işin ${biten ? "kaldı" : "var"}` : biten ? "Bugünkü işlerin bitti" : "Bugün için yeni iş yok";
  const olcen = t && t.hedefOlc ? t.bloklar.filter(b => b.hedef != null && b.simdi != null).map(b => b.ad).join(" ve ") : "";
  const net = t && t.hedefOlc ? `<a class="ust-net" href="#/karne"><span class="ust-sayi"><b>${f1(t.simdiOlc)} net</b><span>${t.olcmeyen.length ? esc(olcen) + " " : ""}hedefin ${f1(t.hedefOlc)}</span></span>
      <span class="ust-cubuk" aria-hidden="true"><i style="width:${Math.round(clamp(t.simdiOlc / t.hedefOlc, 0, 1) * 100)}%"></i></span></a>`
    : t && t.son ? `<a class="ust-net" href="#/karne"><span class="ust-sayi"><b>${f1(t.son.net)} net</b><span>son denemen</span></span></a>` : "";
  return `<header class="bugun-ust"><span>${esc(gunAdi(bugun()))}, ${esc(trTarih(bugun()))} · YKS'ye ${yksyeKalanGun(new Date(), o)} gün</span><h1>${bas}</h1>${net}</header>`;
}

// İş yolu: bitenler → sıradaki (büyük, düğmeli) → sonraki asıl işler; "ek" işler kapalı durur (başlıktaki sayı asıl işlerdir)
function yolHtml(L) {
  const biten = L.filter(x => x.bitti && !x.bilgi), asil = yapilacak(L), ek = L.filter(x => !x.bitti && !x.bilgi && x.ek), bilgi = L.filter(x => x.bilgi && !x.bitti);
  const sira = [...asil, ...ek], simdi = sira[0];
  const no = x => biten.length + sira.indexOf(x) + 1;
  const bittiSatir = x => `<li class="yol-is bitti"><a href="${esc(x.href)}"><span class="yol-no" aria-hidden="true">✓</span><span class="t"><b>${esc(x.baslik)}</b><span>${esc(x.alt || "Bitti")}</span></span></a></li>`;
  const satir = x => `<li class="yol-is"><a href="${esc(x.href)}"><span class="yol-no" aria-hidden="true">${no(x)}</span><span class="t"><b>${esc(x.baslik)}</b>${x.alt ? `<span>${esc(x.alt)}</span>` : ""}</span></a></li>`;
  const buyuk = x => `<li class="yol-is simdi"><a href="${esc(x.href)}" tabindex="-1"><span class="yol-no" aria-hidden="true">${no(x)}</span><span class="t"><b>${esc(x.baslik)}</b>${x.alt ? `<span>${esc(x.alt)}</span>` : ""}</span></a>
      <a class="btn" href="${esc(x.href)}" aria-label="${esc(x.eylem)}: ${esc(x.baslik)}">${esc(x.eylem)}</a></li>`;
  const kalan = ek.filter(x => x !== simdi);
  const bitenHtml = biten.length > 2 ? `<details class="yol-daha bitenler"><summary>${biten.length} iş bitti</summary><ol class="yol">${biten.map(bittiSatir).join("")}</ol></details>` : "";
  return `<section class="yol-kutu" aria-label="Bugünkü işler">${bitenHtml}
    ${biten.length || simdi ? `<ol class="yol">${bitenHtml ? "" : biten.map(bittiSatir).join("")}${simdi && !asil.length && biten.length ? `<li class="yol-ara">Vaktin varsa</li>` : ""}${simdi ? buyuk(simdi) : ""}${asil.slice(1).map(satir).join("")}</ol>` : `<p class="muted">Kendin çalışmak istersen <a href="#/kendin">Çalış</a>'tan konunu seç.</p>`}
    ${kalan.length ? `<details class="yol-daha"><summary>Vaktin varsa ${kalan.length} iş daha</summary><ol class="yol">${kalan.map(satir).join("")}</ol></details>` : ""}
    ${bilgi.length ? `<div class="yol-bilgi">${bilgi.map(x => `<a href="${esc(x.href)}">${simge(x.ik)}<span><b>${esc(x.baslik)}</b>${x.alt ? `<br>${esc(x.alt)}` : ""}</span></a>`).join("")}</div>` : ""}</section>`;
}

// En altta kısa satırlar: günlük rutin, söz ve moral, program
const MORAL_AD = [null, "çok kötü", "kötü", "idare eder", "iyi", "çok iyi"];
const gitSatir = (href, ad, sag) => `<a class="liste-git" href="${href}"><span>${esc(ad)}</span><span class="small muted">${esc(sag)}</span><span class="muted" aria-hidden="true">›</span></a>`;
function satirlarHtml(o, v) {
  const rd = v.rutin, k = (rd && rd.kalemler) || [], s = v.soz, m = v.moral && MORAL_AD[v.moral.puan];
  return `<div class="panel git-liste">
    ${k.length ? gitSatir("#/moral", "Günlük rutin", `${k.filter(x => x.tamam).length}/${k.length}${rd.seri >= 1 ? ` · ${rd.seri} gün üst üste` : ""}`) : ""}
    ${gitSatir("#/moral", "Söz ve moral", [s && s.hedef_metin ? (s.tutuldu === true ? "sözünü tuttun" : s.tutuldu === false ? "söz tutulamadı" : "söz verdin") : "bu hafta söz yok", m ? "bugün " + m : "moralini yaz"].join(" · "))}
    ${eskiProgram(o) ? "" : gitSatir("#/program", "Programım", "haftanın planı")}</div>`;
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
  el.innerHTML = `${ustHtml(o, l, null)}
    <div class="cevrimdisi-durum" role="status">İnternet yok. Daha önce açtığın ödevleri çözebilirsin; ${esc(DURUM_METNI.split("— ")[1] || "")}</div>
    ${l.length ? yolHtml(l) : `<div class="panel"><p>İnternet gelince bugünkü işlerin burada görünecek.</p></div>`}`;
}
