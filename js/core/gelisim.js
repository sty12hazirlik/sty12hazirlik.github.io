// Hedefe uzaklık ve konu gelişimi (hoca, 22 Aralık: "konularda deneme deneme gelişiyor mu yoksa geriye mi gidiyor";
// "proje sınıfındaki öğrenci TYT'ye hazırlanıyor, hedef alınıp hedefinden ne kadar uzak onu görmeliyiz"). 12h-v73.
import { BLOKLAR, hedefDersler } from "./hedef.js";
import { hedefNetleri } from "./sonuclar.js";
import { esc, trTarih, dersAdi } from "./util.js";
import { soruKazanimlari } from "./konuBasari.js";

const TYT = ["tyt-tr", "tyt-sos", "tyt-mat", "tyt-fen"];

// TYT hedefi ve şimdiki net (tek öğrencinin sonuç kayıtları, core/sonuclar.js).
// Şimdi: son 60 günün denemeleri, blok başına tam blok ölçeğinde (yarım deneme de 40 soruya çevrilir).
// Kalan yalnız ölçülen bloklarda sayılır; ölçülmeyen bloklar (ör. Fen, Sosyal) ayrıca söylenir.
// Gidiş: KTS dışı son kaydın türündeki son iki deneme (aynı tür: kâğıt/yayın TYT ya da uygulama denemesi).
export function tytHedef(o, kayitlar) {
  const hd = hedefDersler(o.hedef, o.alan);
  const { simdi } = hedefNetleri(kayitlar);
  const bl = TYT.map(k => ({ k, ad: BLOKLAR[k].ad.replace("TYT ", ""), soru: BLOKLAR[k].soru, hedef: hd[k] ?? null, simdi: simdi[k] ? simdi[k].net : null }));
  const hedefli = bl.filter(b => b.hedef != null);
  const olc = hedefli.filter(b => b.simdi != null);
  const top = (l, a) => l.reduce((t, b) => t + b[a], 0);
  const l = kayitlar.filter(k => k.tur !== "kts" && k.net != null).sort((a, b) => String(a.tarih).localeCompare(String(b.tarih)));
  const son = l[l.length - 1] || null;
  const ayni = son ? l.filter(k => k.tur === son.tur) : [];
  const onceki = ayni.length > 1 ? ayni[ayni.length - 2] : null;
  return {
    bloklar: bl,
    hedef: hedefli.length ? top(hedefli, "hedef") : null,   // TYT hedefi (girilen bütün bloklar)
    hedefOlc: top(olc, "hedef"), simdiOlc: top(olc, "simdi"),
    kalan: olc.reduce((t, b) => t + Math.max(0, b.hedef - b.simdi), 0),
    olcmeyen: hedefli.filter(b => b.simdi == null).map(b => b.ad),
    son, onceki, fark: son && onceki ? son.net - onceki.net : null,
  };
}

// Deneme deneme soru kalemleri: uygulamada açılan denemeler (odev.tur "deneme", KTS dahil değil) + kâğıt denemeler.
// → [{id, ad, tarih, kalem: [{ogrenci_id, kazanim_id, d}]}] (eskiden yeniye)
export function denemeKalemleri({ odevler = [], satirlar = [], soruKaz = {}, denemeler = [], cevaplar = [] }) {
  const m = new Map();
  const al = (id, ad, tarih) => m.get(id) || m.set(id, { id, ad, tarih, kalem: [] }).get(id);
  const om = new Map(odevler.filter(o => o.tur === "deneme" && !(o.plan && o.plan.tur === "kts")).map(o => [o.id, o]));
  for (const s of satirlar) {
    const o = om.get(s.odev_id); if (!o || !s.teslim || !s.anahtar) continue;
    const g = al(o.id, o.ad, o.son_tarih || o.baslangic || String(o.olusturma || "").slice(0, 10));
    for (const [id, dogru] of Object.entries(s.anahtar)) if (dogru) g.kalem.push({ ogrenci_id: s.ogrenci_id, kazanim_id: soruKaz[id] || null, d: s.cevaplar && s.cevaplar[id] === dogru ? 1 : 0 });
  }
  const dm = new Map(denemeler.map(d => [d.id, d]));
  for (const c of cevaplar) {
    const d = dm.get(c.deneme_id); if (!d || c.onayli === false) continue;
    const g = al(d.id, d.ad, d.tarih || "");
    for (const q of d.sorular || []) if (q.ans) g.kalem.push({ ogrenci_id: c.ogrenci_id, kazanim_id: q.kazanim_id || null, d: c.cevaplar && c.cevaplar[String(q.no)] === q.ans ? 1 : 0 });
  }
  return [...m.values()].filter(g => g.kalem.length).sort((a, b) => String(a.tarih).localeCompare(String(b.tarih)));
}

// Konu gelişimi: öğrencinin girdiği her denemede konu başına doğru oranı ve aynı denemeye giren herkesin oranı.
// Deneme zor geldiyse herkes düşer; bu yüzden yön, öğrencinin grup ortalamasına göre farkının değişimidir:
//   değişim = (son denemede öğrenci − grup) − (ilk denemede öğrenci − grup)
//   ▲ gelişiyor: +10 puan ve üstü · ▼ geri gidiyor: −10 ve altı · ● yerinde. Konu, denemede en az `enAz` soruyla sayılır.
// → [{a, ders, ad, nokta: [{tarih, ad, o, g, n}], degisim, yon}] (önce geri gidenler)
export function konuGelisimi(ogrenci_id, dk, KZ, { enAz = 3, esik = 0.1 } = {}) {
  const konu = new Map();
  for (const g of dk) {
    if (!g.kalem.some(x => x.ogrenci_id === ogrenci_id)) continue;
    const t = new Map();
    for (const x of g.kalem) {
      const k = KZ[x.kazanim_id]; if (!k) continue;
      const a = `${k.ders}|${k.konu}`;
      const r = t.get(a) || t.set(a, { on: 0, od: 0, gn: 0, gd: 0 }).get(a);
      // grup: false → yalnız öğrencinin kendi satırı (ortalama ayrıca, sunucudan toplam olarak gelir: n kişi, d doğru)
      if (x.grup !== false) { r.gn += x.n || 1; r.gd += x.d; }
      if (x.ogrenci_id === ogrenci_id) { r.on++; r.od += x.d; }
    }
    for (const [a, r] of t) {
      if (r.on < enAz) continue;
      const k = konu.get(a) || konu.set(a, { a, ders: a.split("|")[0], ad: a.slice(a.indexOf("|") + 1), nokta: [] }).get(a);
      k.nokta.push({ tarih: g.tarih, ad: g.ad, o: r.od / r.on, g: r.gd / r.gn, n: r.on });
    }
  }
  return [...konu.values()].map(k => {
    const ilk = k.nokta[0], son = k.nokta[k.nokta.length - 1];
    const degisim = k.nokta.length > 1 ? (son.o - son.g) - (ilk.o - ilk.g) : null;
    return { ...k, degisim, yon: degisim == null ? "az" : degisim >= esik ? "up" : degisim <= -esik ? "down" : "flat" };
  }).sort((p, q) => (p.degisim ?? 99) - (q.degisim ?? 99));
}

export const YON = { up: ["▲ gelişiyor", "up"], down: ["▼ geri gidiyor", "down"], flat: ["● yerinde", "muted"], az: ["tek deneme", "muted"] };

// Öğrenci tarafı (12h-v74): öğrenci başkalarının cevabını okuyamaz. Kendi satırları + sunucunun soru başına toplamları
// (api.denemeOrtalamalari, 0034) → denemeKalemleri ile aynı biçim; konuGelisimi'ne verilir.
// ort: [{kaynak, deneme_id, soru, n, dogru}] · satirlar/cevaplar: yalnız bu öğrencinin
export function ogrenciDenemeKalemleri(ogrenci_id, { odevler = [], satirlar = [], soruKaz = {}, denemeler = [], cevaplar = [], ort = [] }) {
  const om = new Map(), d = new Map(denemeler.map(x => [x.id, x]));
  for (const r of ort) om.set(`${r.kaynak}|${r.deneme_id}|${r.soru}`, r);
  const kendi = denemeKalemleri({ odevler, satirlar: satirlar.filter(s => s.ogrenci_id === ogrenci_id), soruKaz, denemeler, cevaplar: cevaplar.filter(c => c.ogrenci_id === ogrenci_id && c.onayli) });
  const uyg = new Set(odevler.map(o => o.id));
  for (const g of kendi) {
    const kaynak = uyg.has(g.id) ? "uygulama" : "kagit";
    for (const x of g.kalem) x.grup = false;
    const dn = d.get(g.id);
    const kaz = kaynak === "kagit" ? Object.fromEntries(((dn && dn.sorular) || []).map(q => [String(q.no), q.kazanim_id])) : soruKaz;
    for (const r of ort) if (r.deneme_id === g.id && r.kaynak === kaynak && r.n) g.kalem.push({ ogrenci_id: null, kazanim_id: kaz[r.soru] || null, d: r.dogru, n: r.n });
  }
  return kendi;
}

// Neden bu yön? Öğrencinin kendi oranı ile yön aynı şeyi söylemiyorsa (ör. %67 → %67 ama ▼) sebebi yazılır.
function yonSebebi(k) {
  const ilk = k.nokta[0], son = k.nokta[k.nokta.length - 1], c = son.o - ilk.o;
  if (k.yon === "down" && c > -0.05) return "ortalama yükseldi";
  if (k.yon === "up" && c < 0.05) return "ortalama düştü";
  return "";
}
const yz = x => "%" + Math.round(x * 100);
const konuKutusu = k => {
  const ilk = k.nokta[0], son = k.nokta[k.nokta.length - 1], sebep = yonSebebi(k), iyi = k.yon === "up";
  return `<div class="konu-kutu ${iyi ? "iyi" : "kotu"}"><b>${esc(k.ad)}</b><span class="oran">${yz(son.o)} <span aria-label="${iyi ? "gelişti" : "geriledi"}">${iyi ? "▲" : "▼"}</span></span><span>önce ${yz(ilk.o)}${sebep ? ` · ${sebep}` : ""}</span></div>`;
};
const kutuGrubu = (l, ilk) => `<div class="konu-kutular">${l.slice(0, ilk).map(konuKutusu).join("")}</div>${l.length > ilk ? `<details class="daha-ac"><summary>${l.length - ilk} konu daha</summary><div class="konu-kutular">${l.slice(ilk).map(konuKutusu).join("")}</div></details>` : ""}`;

// Konularda gelişim: gerileyen ve gelişen konular renkli kutularda (12h-v75; hoca öğrenci kartı, öğrencinin
// Sonuçlarım ve Konularım sayfaları). sen: öğrenciye hitap · ozet: üstte sayılar · ayrinti: deneme deneme döküm
export function gelisimPaneli(kg, { sen = false, ozet = true, ayrinti = true, ilk = 4 } = {}) {
  if (!kg.length) return "";
  const cok = kg.filter(k => k.nokta.length > 1), tek = kg.length - cok.length;
  const al = y => cok.filter(k => k.yon === y), dus = al("down"), art = al("up").reverse(), yer = al("flat");
  if (!cok.length) return `<div class="panel"><h2>Konularda gelişim</h2><p class="muted">Bir konunun gelişimi için en az iki denemede o konudan soru ${sen ? "çözmüş olman" : "çözmüş olması"} gerekir.</p></div>`;
  const satir = k => `<li><b>${esc(k.ad)}</b> <span class="small muted">${esc(dersAdi(k.ders))} · ${YON[k.yon][0]}</span><span class="small">${k.nokta.map(n => `${esc(trTarih(n.tarih))} <b>${yz(n.o)}</b> <span class="muted">(ort. ${yz(n.g)})</span>`).join(" → ")}</span></li>`;
  return `<section class="gelisim" aria-label="Konularda gelişim">
    ${ozet ? `<div class="lacivert uc-sayi"><div><b>${art.length}</b><span>gelişti</span></div><div><b>${yer.length}</b><span>yerinde</span></div><div><b>${dus.length}</b><span>geriledi</span></div></div>` : ""}
    ${dus.length ? `<h2>${sen ? "Önce bu konulara bak" : "Gerileyen konular"}</h2>${kutuGrubu(dus, ilk)}` : ""}
    ${art.length ? `<h2>${sen ? "Gelişen konuların" : "Gelişen konular"}</h2>${kutuGrubu(art, ilk)}` : ""}
    ${!dus.length && !art.length ? `<p class="muted">Bütün konular yerinde: belirgin bir artış ya da düşüş yok.</p>` : ""}
    ${ayrinti ? `<details class="panel"><summary><h2>Deneme deneme</h2></summary><ul class="gel-liste">${cok.map(satir).join("")}</ul>
      <p class="small muted">Deneme zor geldiyse herkes düşer. Bu yüzden ▲ ve ▼, ${sen ? "senin" : "öğrencinin"} o denemeye girenlerin ortalamasına göre farkının ilk denemeden son denemeye değişimidir: 10 puan ve üstü sayılır. Denemede en az 3 sorusu olan konular alınır.${tek ? ` ${tek} konu şimdilik yalnız bir denemede var.` : ""}</p></details>` : ""}</section>`;
}

// Öğrencinin kendi konu gelişimi (Sonuçlarım, Konularım). Ortalamalar sunucudan (0034); alınamazsa null.
export async function ogrenciGelisimi(api, ben, { odevler, satirlar, denemeler, cevaplar, KZ }) {
  try {
    const [ort, soruKaz] = await Promise.all([api.denemeOrtalamalari(), soruKazanimlari(api, satirlar)]);
    return konuGelisimi(ben.id, ogrenciDenemeKalemleri(ben.id, { odevler, satirlar, soruKaz, denemeler, cevaplar, ort }), KZ);
  } catch (e) { console.warn(e); return null; }
}
