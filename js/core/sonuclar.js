// Bütün deneme sonuçları tek seride (karne, sınıf özeti, öğrenci detayı, veli raporu bunu kullanır).
// Üç kaynak aynı biçime getirilir:
//   kagit    : kâğıt deneme (deneme + deneme_cevap; hoca kapatınca onaylı)
//   uygulama : uygulamada çözülen deneme (odev.tur 'deneme' + odev_ogrenci teslimi); takvimden gelen = "Pazar denemesi"
//   yayin    : yayın / Türkiye geneli deneme (dis_deneme; öğrencinin girdiği blok D/Y)
// Kayıt: {id, kaynak, kaynakAd, ogrenci_id, tarih, ad, tur, sinav, soru, d, y, b, net,
//         bloklar {blok: {d, y, b, soru}}, dersler {ders: {d, y, b, net}}, deneme, cevap?, odev?, satir?, dis?}
// `deneme`: eski ekranlar için {id, ad, tarih, tur, sorular} (kâğıtta gerçek deneme, ötekilerde benzeri).
// Aynı deneme iki kaynakta varsa (ör. kâğıtta çözülüp yayının sonucu da girilmiş) bir kez sayılır; bkz. ikizleriAyikla.
import { DENEME_TURLERI, isoTarih, gunEkle, tarihten, esc, f1 } from "./util.js";
import { denemeSonucu } from "./net.js";
import { soruBilgileri, teslimSorulari, yerelGun } from "./etkinlik.js";
import { BLOKLAR, denemeSinavi, soruBloklari, kayitBlokNetleri, disDenemeBlokNetleri, birlesikBlokNetleri, disTurAdi } from "./hedef.js";

export const KAYNAKLAR = {
  kagit: { ad: "Kâğıt deneme", sekil: "daire" },
  uygulama: { ad: "Uygulamada", sekil: "elmas" },
  yayin: { ad: "Yayın denemesi", sekil: "kare" },
};
export const PAZAR_ADI = "Pazar denemesi";

// Deneme türleri: kâğıt türleri + uygulama içi türler. Yayın türleri ("tyt", "ayt-say", "ayt-ea") kâğıttakilerle aynı ölçekte.
export const SONUC_TURLERI = {
  ...DENEME_TURLERI,
  haftalik: { ad: PAZAR_ADI, hedefSoru: null },
  uygulama: { ad: "Uygulama denemesi", hedefSoru: null },
  kts: { ad: "Haftalık KTS", hedefSoru: null }, // 12h-v57: konu tarama; karnede kendi çizgisi, hedef netlerine girmez
};
export const sonucTurAdi = t => (SONUC_TURLERI[t] && SONUC_TURLERI[t].ad) || t || "–";

const gunu = s => !s ? "" : String(s).length > 10 ? yerelGun(s) : String(s);
const sinavOf = s => String(s || "").toUpperCase() === "TYT" ? "TYT" : "AYT"; // AYT ve OKUL (okul düzeyi, 11. sınıf) AYT bloklarına
const net = (d, y) => d - y / 4;
function dersTopla(sorular) {
  const out = {};
  for (const s of sorular) {
    if (!s.ans || !s.ders) continue;
    const r = out[s.ders] || (out[s.ders] = { d: 0, y: 0, b: 0 });
    if (!s.v) r.b++; else if (s.v === s.ans) r.d++; else r.y++;
  }
  for (const k in out) out[k].net = net(out[k].d, out[k].y);
  return out;
}

// ---- Kaynak kaynak kayıt ----
function kagitKaydi(d, c) {
  const sorular = d.sorular || [];
  const anahtarVar = sorular.some(s => s.ans);
  if (c.toplam_net == null && !anahtarVar) return null; // onaylanmamış, net yok
  const sinav = denemeSinavi(d.tur);
  const satir = sorular.map(s => ({ ders: s.ders, sinav, ans: s.ans, v: c.cevaplar ? c.cevaplar[String(s.no)] : null }));
  const r = anahtarVar ? denemeSonucu(d, c.cevaplar) : null;
  return {
    id: "k:" + d.id, kaynak: "kagit", kaynakAd: KAYNAKLAR.kagit.ad, ogrenci_id: c.ogrenci_id, tarih: d.tarih, ad: d.ad || sonucTurAdi(d.tur),
    tur: d.tur, sinav, soru: sorular.length, d: r ? r.d : null, y: r ? r.y : null, b: r ? r.b : null,
    net: c.toplam_net != null ? Number(c.toplam_net) : r.toplam_net,
    bloklar: anahtarVar ? soruBloklari(satir) : {}, dersler: anahtarVar ? dersTopla(satir) : {},
    deneme: d, cevap: c,
  };
}

// bilgi: soru_id → {ders, sinav, kazanim_id} (core/etkinlik.js soruBilgileri önbelleği)
function uygulamaKaydi(o, s, bilgi) {
  const ids = (o.soru_idler && o.soru_idler.length ? o.soru_idler : Object.keys(s.anahtar || {}));
  // Soru soru sonuç ortak yardımcıdan (Çalışmam sayımı ve kazanım analizi de aynısını kullanır)
  const satir = teslimSorulari(s, bilgi, ids).map(q => ({ ...q, sinav: sinavOf(q.sinav) }));
  let d, y, b;
  if (satir.length) { d = satir.filter(x => x.sonuc === "d").length; y = satir.filter(x => x.sonuc === "y").length; b = satir.length - d - y; }
  else { d = Number(s.dogru) || 0; y = Number(s.yanlis) || 0; b = Number(s.bos) || 0; }
  const sinavlar = new Set(satir.filter(x => x.ders).map(x => x.sinav));
  const pazar = !!(o.plan && o.plan.takvim);
  // Çıkmış sınav denemesi (12. sınıf, 0021): kâğıt/yayın denemeleriyle aynı seride (tyt, ayt-ea, ayt-say)
  const ct = o.plan && DENEME_TURLERI[o.plan.cikmis_tur] ? o.plan.cikmis_tur : null;
  const kts = o.plan && o.plan.tur === "kts";
  const tur = ct || (kts ? "kts" : pazar ? "haftalik" : "uygulama");
  return {
    id: "u:" + o.id, kaynak: "uygulama", kaynakAd: ct ? "ÖSYM çıkmış sınav" : kts ? "Haftalık KTS" : pazar ? PAZAR_ADI : o.plan && o.plan.tur === "hazir" ? "Hazır deneme" : "Uygulama denemesi", ogrenci_id: s.ogrenci_id,
    tarih: gunu(s.teslim), ad: o.ad || (pazar ? PAZAR_ADI : "Uygulama denemesi"),
    tur, sinav: sinavlar.size === 1 ? [...sinavlar][0] : sinavlar.size ? "karma" : "TYT",
    soru: s.anahtar ? ids.filter(id => s.anahtar[id] !== null).length : ids.length, d, y, b, net: net(d, y), // iptal soru sayılmaz
    bloklar: soruBloklari(satir), dersler: dersTopla(satir),
    deneme: { id: "u:" + o.id, ad: o.ad, tarih: gunu(s.teslim), tur, sorular: ids.map((id, i) => ({ no: i + 1 })) },
    odev: o, satir: s,
  };
}

function yayinKaydi(x) {
  const bloklar = {};
  let d = 0, y = 0, soru = 0;
  for (const [k, r] of Object.entries(x.bloklar || {})) {
    if (!BLOKLAR[k] || !r || (r.d == null && r.y == null)) continue;
    const bd = Number(r.d) || 0, by = Number(r.y) || 0, bs = BLOKLAR[k].soru;
    bloklar[k] = { d: bd, y: by, b: Math.max(0, bs - bd - by), soru: bs };
    d += bd; y += by; soru += bs;
  }
  const toplam = x.toplam_net != null && x.toplam_net !== "" ? Number(x.toplam_net) : net(d, y);
  return {
    id: "y:" + x.id, kaynak: "yayin", kaynakAd: KAYNAKLAR.yayin.ad, ogrenci_id: x.ogrenci_id, tarih: x.tarih,
    ad: x.yayin ? `${x.yayin} · ${disTurAdi(x.tur)}` : "Yayın " + disTurAdi(x.tur),
    tur: x.tur, sinav: x.tur === "tyt" ? "TYT" : "AYT", soru: soru || null, d, y, b: soru ? soru - d - y : null, net: toplam,
    bloklar, dersler: {},
    deneme: { id: "y:" + x.id, ad: x.yayin || "Yayın denemesi", tarih: x.tarih, tur: x.tur, sorular: [] },
    dis: x, yayin: x.yayin, siralama: x.siralama, katilimci: x.katilimci, puan: x.puan,
  };
}

// ---- Aynı denemenin iki kez sayılmaması ----
// 1) Açık bağ: odev.plan.deneme_id / dis.deneme_id bir kâğıt denemeyi gösteriyorsa o kayıt düşer.
// 2) Aynı öğrenci, kâğıt deneme ile yayın denemesi: aynı tür (tyt / ayt-say / ayt-ea) ve tarihleri en çok 1 gün farklı →
//    kâğıt kalır (soru soru veri var), yayının sıralaması/puanı kâğıt kaydına eklenir.
// 3) Aynı öğrenci, kâğıt deneme ile uygulama denemesi: aynı gün ve aynı soru sayısı → kâğıt kalır.
export function ikizleriAyikla(kayitlar) {
  const kagit = kayitlar.filter(k => k.kaynak === "kagit");
  const kagitId = new Set(kagit.map(k => k.ogrenci_id + "|" + k.deneme.id));
  const yakin = (a, b) => !!a && !!b && (a === b || gunEkle(a, 1) === b || gunEkle(b, 1) === a);
  const dusen = new Set();
  for (const k of kayitlar) {
    if (k.kaynak === "kagit") continue;
    const bag = k.kaynak === "uygulama" ? k.odev.plan && k.odev.plan.deneme_id : k.dis.deneme_id;
    let es = bag && kagitId.has(k.ogrenci_id + "|" + bag) ? kagit.find(x => x.ogrenci_id === k.ogrenci_id && x.deneme.id === bag) : null;
    if (!es && k.kaynak === "yayin") es = kagit.find(x => x.ogrenci_id === k.ogrenci_id && x.tur === k.tur && yakin(x.tarih, k.tarih));
    if (!es && k.kaynak === "uygulama") es = kagit.find(x => x.ogrenci_id === k.ogrenci_id && x.tarih === k.tarih && x.soru === k.soru);
    if (!es) continue;
    dusen.add(k);
    (es.ikizler || (es.ikizler = [])).push(k.kaynak);
    if (k.kaynak === "yayin") Object.assign(es, { dis: k.dis, yayin: k.yayin, siralama: k.siralama, katilimci: k.katilimci, puan: k.puan });
  }
  return kayitlar.filter(k => !dusen.has(k));
}

// Bütün kaynaklardan kayıtlar (tarih sırasıyla, eskiden yeniye).
// V: {denemeler, cevaplar, odevler, odevSatir, sorular (Map ya da nesne: soru_id → {ders, sinav}), dis}; eksik olan kaynak atlanır.
export function sonucKayitlari(V, { ogrenci_id = null } = {}) {
  const kim = x => !ogrenci_id || x.ogrenci_id === ogrenci_id;
  const dm = Object.fromEntries((V.denemeler || []).map(d => [d.id, d]));
  const l = [];
  for (const c of V.cevaplar || []) {
    const d = dm[c.deneme_id];
    if (!d || !kim(c) || c.onayli === false || d.durum === "taslak") continue;
    const k = kagitKaydi(d, c); if (k) l.push(k);
  }
  const om = Object.fromEntries((V.odevler || []).filter(o => o.tur === "deneme").map(o => [o.id, o]));
  const bilgi = V.sorular instanceof Map ? V.sorular : new Map(Object.entries(V.sorular || {}));
  for (const s of V.odevSatir || []) if (s.teslim && om[s.odev_id] && kim(s)) l.push(uygulamaKaydi(om[s.odev_id], s, bilgi));
  for (const x of V.dis || []) if (x && x.tarih && kim(x)) l.push(yayinKaydi(x));
  return ikizleriAyikla(l).sort((a, b) => (a.tarih || "").localeCompare(b.tarih || "") || a.id.localeCompare(b.id));
}

// ---- Veri yükleme ----
// Eksik kaynakları getirir ve kayıtları kurar. Elinde olanı ver (ör. hoca ekranı denemeleri zaten okumuştur).
// Dönüş: {kayitlar, denemeler, cevaplar, odevler, odevSatir, dis}
export async function sonucVerisi(api, { ogrenci_id = null, denemeler, cevaplar, odevler, odevSatir, dis } = {}) {
  const f = ogrenci_id ? { ogrenci_id } : {};
  [denemeler, cevaplar, odevler, odevSatir, dis] = await Promise.all([
    denemeler || api.denemeler(),
    cevaplar || api.cevaplar(f),
    odevler || api.odevler().catch(() => []),
    odevSatir || api.odevOgrencileri(f).catch(() => []),
    dis || (api.disDenemeler ? api.disDenemeler(f).catch(() => []) : []),
  ]);
  const dOdev = new Set(odevler.filter(o => o.tur === "deneme").map(o => o.id));
  const om = Object.fromEntries(odevler.map(o => [o.id, o]));
  const idler = odevSatir.filter(s => s.teslim && dOdev.has(s.odev_id))
    .flatMap(s => (om[s.odev_id].soru_idler && om[s.odev_id].soru_idler.length) ? om[s.odev_id].soru_idler : Object.keys(s.anahtar || {}));
  const sorular = await soruBilgileri(api, idler); // ortak önbellek (core/etkinlik.js)
  const kayitlar = sonucKayitlari({ denemeler, cevaplar, odevler, odevSatir, sorular, dis }, { ogrenci_id });
  return { kayitlar, denemeler, cevaplar, odevler, odevSatir, dis };
}

// ---- Seriler ve hesaplar ----
// Türe göre seriler: {tur: [kayıt]} (eskiden yeniye). Aynı türdeki kâğıt ve yayın denemeleri tek seride.
export function turSerileri(kayitlar, ogrenci_id = null) {
  const out = {};
  for (const k of kayitlar) if (!ogrenci_id || k.ogrenci_id === ogrenci_id) (out[k.tur] || (out[k.tur] = [])).push(k);
  return out;
}

// Blok netleri (hedef merdiveni): kâğıt + uygulama denemeleri soru soru, yayın denemeleri blok D/Y'den; birleşik.
export function sonucBlokNetleri(kayitlar, { gun = 60, bugun = new Date() } = {}) {
  kayitlar = kayitlar.filter(k => k.tur !== "kts"); // KTS birkaç konuluk; ders netini düşük gösterir, hedefe sayılmaz
  const ic = kayitBlokNetleri(kayitlar.filter(k => k.kaynak !== "yayin"), { gun, bugun });
  const dis = disDenemeBlokNetleri(kayitlar.filter(k => k.kaynak === "yayin").map(k => k.dis), { gun, bugun });
  // Kâğıtla birleşen yayın denemesinin blokları kâğıttan zaten sayıldı
  return birlesikBlokNetleri(ic, dis);
}

// Hedef merdiveni için şimdiki ve başlangıç netleri (tek öğrencinin kayıtları).
// Şimdi: son 60 gün. Başlangıç: öğrencinin ilk denemesinden sonraki 60 gün.
export function hedefNetleri(kayitlar) {
  const simdi = sonucBlokNetleri(kayitlar, { gun: 60 });
  const ilk = kayitlar.map(k => k.tarih).filter(Boolean).sort()[0];
  if (!ilk) return { simdi, bas: {}, ilk: null };
  const sinir = gunEkle(ilk, 60);
  const bas = sonucBlokNetleri(kayitlar.filter(k => k.tarih <= sinir), { gun: 100000 });
  return { simdi, bas, ilk };
}

// Grafikte kaynak işareti (SVG): daire kâğıt, elmas uygulama, kare yayın
export function kaynakIsareti(kaynak, x, y, renk, ic = "") {
  const sekil = (KAYNAKLAR[kaynak] || KAYNAKLAR.kagit).sekil;
  if (sekil === "kare") return `<rect x="${x - 5}" y="${y - 5}" width="10" height="10" rx="2" fill="${renk}" tabindex="0">${ic}</rect>`;
  if (sekil === "elmas") return `<path d="M${x} ${y - 6.5}L${x + 6.5} ${y}L${x} ${y + 6.5}L${x - 6.5} ${y}Z" fill="${renk}" tabindex="0">${ic}</path>`;
  return `<circle cx="${x}" cy="${y}" r="4.5" fill="${renk}" tabindex="0">${ic}</circle>`;
}
// Lejant için küçük HTML işaret
export function kaynakSimgesi(kaynak, renk = "currentColor") {
  const sekil = (KAYNAKLAR[kaynak] || KAYNAKLAR.kagit).sekil;
  const st = sekil === "kare" ? "border-radius:2px" : sekil === "elmas" ? "transform:rotate(45deg) scale(.85);border-radius:1px" : "border-radius:50%";
  return `<span aria-hidden="true" style="display:inline-block;width:10px;height:10px;${st};background:${renk}"></span>`;
}
// Kaydın kısa kaynak etiketi: "Pazar denemesi", "Kâğıt deneme", "Yayın denemesi"
export const kaynakEtiketi = k => k.kaynak === "uygulama" ? k.kaynakAd : (KAYNAKLAR[k.kaynak] || {}).ad || "";

// ---- Net grafiği (SVG) ----
// x ekseni tarih (serilerin tarihleri birleşik); her nokta kendi kaynağının şekliyle ve ipucuyla.
// seriler: [{ad, renk, degerler: [{t: "YYYY-MM-DD", y, ipucu, kaynak}]}]
const kisaTarih = s => { const d = tarihten(s); return d.getDate() + "." + String(d.getMonth() + 1).padStart(2, "0"); };
export function netGrafigi(seriler, { yuk = 200, hedef = null, enCok = null } = {}) {
  const W = 600, H = yuk, P = { l: 32, r: 12, t: 12, b: 26 };
  const tarihler = [...new Set(seriler.flatMap(s => s.degerler.map(v => v.t)))].sort();
  const ix = Object.fromEntries(tarihler.map((t, i) => [t, i]));
  const n = Math.max(1, tarihler.length - 1);
  const tum = seriler.flatMap(s => s.degerler.map(v => v.y)).filter(v => v != null);
  const ymax = enCok != null ? Math.max(enCok, ...tum) : Math.max(10, hedef || 0, ...tum) * 1.1;
  const X = t => tarihler.length > 1 ? P.l + (W - P.l - P.r) * ix[t] / n : (P.l + W - P.r) / 2, Y = v => P.t + (H - P.t - P.b) * (1 - v / ymax);
  let g = "";
  for (let k = 0; k <= 4; k++) { const v = ymax * k / 4; g += `<line x1="${P.l}" x2="${W - P.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${P.l - 6}" y="${Y(v) + 4}" text-anchor="end">${Math.round(v)}</text>`; }
  if (hedef != null) g += `<line x1="${P.l}" x2="${W - P.r}" y1="${Y(hedef)}" y2="${Y(hedef)}" stroke="var(--warm)" stroke-dasharray="6 5" stroke-width="1.5"/><text x="${W - P.r}" y="${Y(hedef) - 5}" text-anchor="end" style="fill:var(--warm)">hedef ${f1(hedef)}</text>`;
  const adim = Math.ceil(tarihler.length / 8);
  tarihler.forEach((t, i) => { if (i % adim === 0 || i === tarihler.length - 1) g += `<text x="${X(t)}" y="${H - 8}" text-anchor="middle">${esc(kisaTarih(t))}</text>`; });
  const kaynaklar = new Set();
  for (const s of seriler) {
    const d = [...s.degerler].filter(v => v.y != null).sort((a, b) => ix[a.t] - ix[b.t]);
    if (d.length > 1) g += `<polyline fill="none" stroke="${s.renk}" stroke-width="2.5" stroke-linejoin="round" points="${d.map(v => `${X(v.t)},${Y(v.y)}`).join(" ")}"/>`;
    for (const v of d) {
      const kaynak = v.kaynak || s.kaynak || "kagit"; kaynaklar.add(kaynak);
      g += kaynakIsareti(kaynak, X(v.t), Y(v.y), s.renk, `<title>${esc(v.ipucu || `${s.ad} · ${kisaTarih(v.t)}: ${f1(v.y)}`)}</title>`);
    }
  }
  const parca = [];
  if (seriler.length > 1) parca.push(...seriler.map(s => `<span><span style="display:inline-block;width:14px;height:3px;vertical-align:middle;background:${s.renk}"></span> ${esc(s.ad)}</span>`));
  if (kaynaklar.size > 1 || [...kaynaklar].some(k => k !== "kagit")) parca.push(...[...kaynaklar].map(k => `<span>${kaynakSimgesi(k, "var(--muted)")} ${esc(KAYNAK_LEJANT[k] || KAYNAKLAR[k].ad)}</span>`));
  const lej = parca.length ? `<div class="legend">${parca.join("")}</div>` : "";
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(seriler.map(s => s.ad).join(", "))} grafiği">${g}</svg>${lej}`;
}
const KAYNAK_LEJANT = { kagit: "Kâğıt", uygulama: "Uygulamada (Pazar)", yayin: "Yayın" };

// Bir tür serisinden grafik değerleri: [{t, y, ipucu, kaynak}]
export const grafikDegerleri = seri => seri.filter(k => k.tarih && k.net != null).map(k => ({
  t: k.tarih, y: Math.round(k.net * 100) / 100, kaynak: k.kaynak,
  ipucu: `${kaynakEtiketi(k)} · ${k.ad} · ${kisaTarih(k.tarih)}: ${f1(k.net)} net${k.siralama ? ` · Türkiye ${Number(k.siralama).toLocaleString("tr-TR")}. sıra` : ""}`,
}));
// Grafiğin üst sınırı: türün soru sayısı (bilinmiyorsa serideki en büyük soru sayısı)
export const turEnCok = (tur, seri = []) => (SONUC_TURLERI[tur] && SONUC_TURLERI[tur].hedefSoru) || Math.max(10, ...seri.map(k => Number(k.soru) || 0));
