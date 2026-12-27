// Sabah paragraf testi: ortak (hoca + öğrenci) kısım. Ödev tablolarına yeni kolon eklemeden çalışır:
// test, `odev.plan = {tur: "paragraf", gun: "YYYY-MM-DD"}` ile (yedek: adı "Sabah paragraf" ile başlayan ödev) tanınır.
// Burada: kazanım listesi, soru seçimi, sonuç analizi (kazanım %, gün gün net, soru süresi) ve panel HTML'i.
import { esc, f1, trTarih, sirala } from "../core/util.js";
import { basariRengi } from "../core/net.js";
import { cizgiGrafik, cubuklar, bos } from "../core/ui.js";

// Saf kısımlar (kazanım listesi, ödev tanıma, ortak metin grupları, soru seçimi) sunucuyla ortak: ./zamanliSecim.js
import { PARAGRAF_AD, paragrafKazanimId, paragrafOdeviMi, odevGunu } from "./zamanliSecim.js";
export { PARAGRAF_AD, PARAGRAF_ADET, paragrafKazanimi, paragrafKazanimId, paragrafOdeviMi, odevGunu, ortakGruplar, paragrafSec, paragrafOdevi } from "./zamanliSecim.js";
// Soru etiketi: Türkçe paragraf kazanımındaki sorular "Türkçe – Paragraf" görünür
export const soruDersAdi = (s, dersAdi) => s && s.ders === "tr" && paragrafKazanimId(s.kazanim_id) ? PARAGRAF_AD : dersAdi(s && s.ders);

// ---------------------------------------------------------------------------
// Analiz
// odevler: paragraf ödevleri; satirlar: odev_ogrenci satırları; sm: {soru_id: soru}; ogrenciId: null = bütün sınıf
const netDe = (d, y) => (d || 0) - (y || 0) / 4;
const ort = l => l.length ? l.reduce((a, b) => a + b, 0) / l.length : null;
// Bir teslimde soru başına ortalama süre (sn)
function sureOzet(satir, odev) {
  const ids = new Set(odev.soru_idler || []);
  const l = Object.entries(satir.sureler || {}).filter(([id, sn]) => ids.has(id) && Number(sn) > 0);
  const top = l.reduce((t, [, sn]) => t + Number(sn), 0);
  return { top, say: l.length, ort: l.length ? top / l.length : null };
}
export function paragrafAnalizi(odevler, satirlar, sm, ogrenciId = null) {
  const om = Object.fromEntries(odevler.map(o => [o.id, o]));
  const teslim = satirlar.filter(s => s.teslim && om[s.odev_id]);
  const gunler = new Map();
  for (const s of teslim) {
    const o = om[s.odev_id], g = odevGunu(o), sn = sureOzet(s, o);
    if (!gunler.has(g)) gunler.set(g, { sinif: [], ben: null });
    const kayit = { net: netDe(s.dogru, s.yanlis), sn: sn.ort };
    gunler.get(g).sinif.push(kayit);
    if (ogrenciId && s.ogrenci_id === ogrenciId) gunler.get(g).ben = kayit;
  }
  const secili = ogrenciId ? teslim.filter(s => s.ogrenci_id === ogrenciId) : teslim;
  const kazanim = {}; let topSn = 0, nSn = 0, topDogru = 0, topSoru = 0;
  for (const s of secili) {
    const o = om[s.odev_id], sn = sureOzet(s, o);
    topSn += sn.top; nSn += sn.say; topDogru += s.dogru || 0; topSoru += (s.dogru || 0) + (s.yanlis || 0) + (s.bos || 0);
    for (const id of o.soru_idler || []) {
      const dogru = s.anahtar && s.anahtar[id], k = sm[id] && sm[id].kazanim_id; if (!dogru || !k) continue;
      const x = kazanim[k] || (kazanim[k] = { soru: 0, dogru: 0 });
      x.soru++; if (s.cevaplar && s.cevaplar[id] === dogru) x.dogru++;
    }
  }
  for (const k in kazanim) kazanim[k].oran = kazanim[k].dogru / kazanim[k].soru;
  const liste = [...gunler.entries()].sort((a, b) => a[0] < b[0] ? -1 : 1).map(([gun, g]) => ({
    gun, n: g.sinif.length, sinifNet: ort(g.sinif.map(x => x.net)), benNet: g.ben ? g.ben.net : null,
    sinifSn: ort(g.sinif.filter(x => x.sn != null).map(x => x.sn)), benSn: g.ben ? g.ben.sn : null,
  }));
  return { gunler: liste, kazanim, ortSn: nSn ? topSn / nSn : null, dogruOran: topSoru ? topDogru / topSoru : null, testSay: secili.length };
}

const kisaGun = g => { const t = trTarih(g).split(" "); return t[0] + " " + (t[1] || "").slice(0, 3); };
const RENK = { g: "var(--good)", m: "var(--mid)", b: "var(--bad)", n: "var(--muted)" };

// Panel: ogrenci (ad) verilmişse onun çizgisi + sınıf ortalaması; verilmemişse yalnız sınıf.
// kaz: kazanım sözlüğü {id: {konu, alt}}; ek: başlık satırına konacak HTML (ör. öğrenci seçici)
export function paragrafPaneli(A, kaz, { ogrenci = null, ek = "", sinifYok = false } = {}) {
  const baslik = `<div class="bar"><h2>Sabah paragraf · ${PARAGRAF_AD}</h2>${ek}</div>`;
  if (!A.gunler.length) return `<div class="panel paragraf-panel">${baslik}${bos("Henüz teslim edilmiş paragraf testi yok. Teslimler gelince grafik çıkar.")}</div>`;
  const seri = (ben, sinif) => [
    ...(ogrenci ? [{ ad: ogrenci, renk: "var(--accent)", degerler: A.gunler.map(g => ({ x: kisaGun(g.gun), y: g[ben] })) }] : []),
    ...(sinifYok ? [] : [{ ad: "Sınıf ortalaması", renk: "var(--warm)", degerler: A.gunler.map(g => ({ x: kisaGun(g.gun), y: g[sinif] })) }]),
  ];
  const kazSatir = sirala(Object.entries(A.kazanim), ([, r]) => r.oran).map(([k, r]) => ({
    ad: (kaz[k] ? (kaz[k].alt || kaz[k].konu) : k) + ` (${r.dogru}/${r.soru})`, deger: r.oran, metin: `%${Math.round(r.oran * 100)}`, renk: RENK[basariRengi(r)],
  }));
  const sonNet = [...A.gunler].reverse().map(g => ogrenci ? g.benNet : g.sinifNet).find(v => v != null);
  const sureVar = A.gunler.some(g => g.sinifSn != null || g.benSn != null);
  return `<div class="panel paragraf-panel">${baslik}
    <div class="tiles">
      <div class="tile"><span class="k">Teslim edilen test</span><span class="v">${A.testSay}</span><span class="d flat">${ogrenci ? "benim" : "bütün sınıf"}</span></div>
      <div class="tile"><span class="k">Doğru oranı</span><span class="v">${A.dogruOran == null ? "–" : "%" + Math.round(A.dogruOran * 100)}</span><span class="d flat">${ogrenci ? "benim" : "sınıf"}</span></div>
      <div class="tile"><span class="k">Son net</span><span class="v">${sonNet == null ? "–" : f1(sonNet)}</span><span class="d flat">doğru − yanlış/4</span></div>
      <div class="tile"><span class="k">Soru başına süre</span><span class="v">${A.ortSn == null ? "–" : Math.round(A.ortSn) + " sn"}</span><span class="d flat">ortalama</span></div>
    </div>
    <h3 class="small">Gün gün net</h3>
    ${cizgiGrafik(seri("benNet", "sinifNet"), { yuk: 180, enCok: 20 })}
    ${sureVar ? `<h3 class="small">Soru başına ortalama süre (sn)</h3>${cizgiGrafik(seri("benSn", "sinifSn"), { yuk: 150 })}` : ""}
    <h3 class="small">Kazanım başına doğru yüzdesi <span class="muted">(en zayıf başta)</span></h3>
    ${kazSatir.length ? cubuklar(kazSatir) : bos("Kazanım bilgisi için soruların kazanımı gerekir.")}
  </div>`;
}

// Veriyi çek: paragraf ödevleri + teslim satırları + soru kazanımları. ogrenciId: yalnız o öğrencinin satırları (öğrenci tarafı)
export async function paragrafVerisi(api, ogrenciId = null) {
  const [odevlerHam, satirlar, kazL] = await Promise.all([
    api.odevler(), api.odevOgrencileri(ogrenciId ? { ogrenci_id: ogrenciId } : {}), api.kazanimlar({ ders: "tr" }),
  ]);
  const odevler = odevlerHam.filter(paragrafOdeviMi);
  const kimler = new Set(odevler.map(o => o.id));
  const sat = satirlar.filter(s => kimler.has(s.odev_id));
  const idler = [...new Set(sat.filter(s => s.teslim).flatMap(s => odevler.find(o => o.id === s.odev_id).soru_idler || []))];
  const sm = Object.fromEntries((idler.length ? await api.sorular({ idler }) : []).map(s => [s.id, s]));
  return { odevler, satirlar: sat, sm, kaz: Object.fromEntries(kazL.map(k => [k.id, k])) };
}
