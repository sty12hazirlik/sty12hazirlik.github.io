// Haftalık deneme takvimi: Haziran 2027'ye kadar her Pazar bir süreli deneme (ödev, tur 'deneme').
// Sayısal ve Eşit Ağırlık için ayrı şablon; 11. sınıf bölümleri yalnız okulda işlenmiş konulardan
// (yol haritası: konu_plan ayı ≤ o Pazar). Yazılı haftaları ve tatiller atlanır. Bir gruba daha önce
// verilmiş soru tekrar verilmez; havuz bitince grubun eski yanlışlarından doldurulur.
// Mesul (ctx.salt) yalnız listeyi görür.
import { simgeYazi } from "../core/simge.js";
import { hocaOdevleri } from "../lib/serbest.js";
import { esc, trTarih, dersAdi, bugun, gunEkle, haftaBasi, tarihten } from "../core/util.js";
import { toast, pencere, onayla, bos, pill, yukleniyor, $, $$ } from "../core/ui.js";
import { adres } from "../core/router.js";
import { soruKirp, soruBuyutBagla } from "../lib/soruGorsel.js";
import { sayfaBaslik, sinifOdeviAlir } from "./ortak.js";
import { konuAnahtari } from "./yol.js";
import { testPenceresi } from "./odev.js";

const AYAR_ANAHTAR = "deneme_takvimi_ayar"; // hocanın ayarları
const TAKVIM_ANAHTAR = "deneme_takvimi";     // öğrenci tarafı için: [{tarih, durum, neden, gruplar}]
const GRUPLAR = ["SAY", "EA"];
const GRUP_AD = { SAY: "Sayısal", EA: "Eşit Ağırlık" };
const ZORLUK = { 1: "Kolay", 2: "Orta", 3: "Zor" };
const ZSIRA = { 1: [2, 3], 2: [1, 3], 3: [2, 1] }; // bir zorlukta soru yetmezse bakılacak sıra
const PAY = { mat: 3, geo: 1 };                    // matematik bölümlerinde ~¾ matematik, ¼ geometri
const ONERILEN_HAFTA = 4;

const bolum = (ad, dersler, sinif, adet, kapsam) => ({ ad, dersler, sinif, adet, kapsam });
const sablonlar = () => ({
  SAY: [bolum("TYT Matematik", ["mat", "geo"], [9, 10], 20, false), bolum("11. sınıf Matematik", ["mat", "geo"], [11], 20, true),
    bolum("Fizik", ["fiz"], [11], 10, true), bolum("Kimya", ["kim"], [11], 10, true), bolum("Biyoloji", ["bio"], [11], 10, true)],
  EA: [bolum("TYT Matematik", ["mat", "geo"], [9, 10], 20, false), bolum("11. sınıf Matematik", ["mat", "geo"], [11], 20, true),
    bolum("Edebiyat", ["edb"], [11], 10, true), bolum("Tarih", ["tar"], [11], 10, true), bolum("Coğrafya", ["cog"], [11], 10, true)],
});
// Bugün ya da sonraki ilk Pazar
const pazar = s => gunEkle(s, (7 - tarihten(s).getDay()) % 7);
const varsayilanAyar = () => ({
  bas: pazar(bugun()), bit: "2027-06-13", sure: 100, zorluk: { 1: 30, 2: 50, 3: 20 }, planYoksaHepsi: false,
  sablon: sablonlar(),
  tatiller: [{ ad: "Yarıyıl tatili", bas: "2027-01-25", bit: "2027-02-07", kontrol: true }],
  kapali: [], zorla: [],
});
const karistir = l => { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const zorOf = s => [1, 2, 3].includes(Number(s.zorluk)) ? Number(s.zorluk) : 2; // girilmemiş → orta
const tarihAraligi = (a, b) => a === b ? trTarih(a, true) : `${trTarih(a)} – ${trTarih(b, true)}`;
const odevAdi = (t, g) => `Haftalık deneme · ${trTarih(t)} · ${g}`;

// Oturum boyunca kalan durum (sayfadan çıkıp dönünce seçim kaybolmasın)
const S = { ayar: null, kayitli: false, secim: {}, kullanilan: new Set(), uyarilar: [] };
const SORU = new Map(); // ders → [soru]
let KAZ = null;

// ---------- Ayarlar ----------
function ayarBirlestir(k) {
  const v = varsayilanAyar();
  if (!k || typeof k !== "object") return v;
  const a = { ...v, ...k, zorluk: { ...v.zorluk, ...(k.zorluk || {}) } };
  a.sablon = { SAY: Array.isArray(k.sablon?.SAY) ? k.sablon.SAY : v.sablon.SAY, EA: Array.isArray(k.sablon?.EA) ? k.sablon.EA : v.sablon.EA };
  a.tatiller = Array.isArray(k.tatiller) ? k.tatiller : v.tatiller;
  a.kapali = Array.isArray(k.kapali) ? k.kapali : [];
  a.zorla = Array.isArray(k.zorla) ? k.zorla : [];
  if (a.bas < pazar(bugun())) a.bas = pazar(bugun()); // geçmiş Pazarlar planlanmaz
  return a;
}

// ---------- Veri ----------
async function veriYukle(api) {
  const [ayar, ogr, kaz, plan, yazili, odevler, satirlar] = await Promise.all([
    api.ayar(AYAR_ANAHTAR).catch(() => null), api.kullanicilar({ rol: "ogrenci" }), KAZ ? null : api.kazanimlar({}),
    api.konuPlan().catch(() => []), api.yaziliTakvim().catch(() => []), api.odevler().then(hocaOdevleri), api.odevOgrencileri({}),
  ]);
  if (kaz) KAZ = Object.fromEntries(kaz.map(k => [k.id, k]));
  if (!S.ayar) { S.ayar = ayarBirlestir(ayar); S.kayitli = !!ayar; }
  const ogrenciler = ogr.filter(o => o.aktif !== false);
  const alanOf = Object.fromEntries(ogr.map(o => [o.id, o.alan]));
  const gruplar = GRUPLAR.filter(g => ogrenciler.some(o => o.alan === g));
  const siniflar = new Set(ogrenciler.map(o => Number(o.sinif)).filter(Boolean));
  const planMap = Object.fromEntries(plan.filter(p => p.ay).map(p => [konuAnahtari(p.ders, Number(p.sinif), p.konu), p.ay]));
  // Gruba verilmiş sorular ve grubun yanlışları (en çok yanlış yapılan önce)
  const odevMap = Object.fromEntries(odevler.map(o => [o.id, o]));
  const verilen = { SAY: new Set(), EA: new Set() }, yanlis = { SAY: new Map(), EA: new Map() };
  for (const r of satirlar) {
    const g = alanOf[r.ogrenci_id], o = odevMap[r.odev_id];
    if (!verilen[g] || !o) continue;
    for (const id of o.soru_idler || []) verilen[g].add(id);
    if (r.anahtar && r.cevaplar) for (const id in r.anahtar) {
      const c = r.cevaplar[id];
      if (c && r.anahtar[id] && c !== r.anahtar[id]) yanlis[g].set(id, (yanlis[g].get(id) || 0) + 1);
    }
  }
  // Takvimden verilmiş denemeler: "tarih|grup" → {odev, basladi}
  const yayinda = {}, takvimde = { SAY: new Set(), EA: new Set() }; // takvimde: dizide verilmiş sorular (eski yanlış olsa da tekrar verilmez)
  for (const o of odevler) {
    if (!o.plan || !o.plan.takvim || !o.baslangic) continue;
    for (const id of o.soru_idler || []) takvimde[o.plan.grup]?.add(id);
    const st = satirlar.filter(r => r.odev_id === o.id);
    yayinda[o.baslangic + "|" + o.plan.grup] = { odev: o, basladi: st.some(r => r.basla || r.teslim), ogrenci: st.length };
  }
  return { ogrenciler, gruplar, siniflar, planMap, yazili, verilen, yanlis, yayinda, takvimde, planVar: plan.some(p => p.ay && Number(p.sinif) === 11) };
}

// ---------- Takvim satırları ----------
function satirlar(V) {
  const A = S.ayar, l = [];
  const tarihler = new Set();
  for (let t = pazar(A.bas); t <= A.bit; t = gunEkle(t, 7)) tarihler.add(t);
  for (const k in V.yayinda) { const t = k.split("|")[0]; if (t >= gunEkle(bugun(), -7)) tarihler.add(t); } // yayındakiler (geçen haftaki dahil)
  let hafta = 0;
  for (const t of [...tarihler].sort()) {
    const pzt = haftaBasi(t);
    const yz = V.yazili.filter(y => y.tarih >= pzt && y.tarih <= t && (!y.sinif || !V.siniflar.size || V.siniflar.has(Number(y.sinif))));
    const tatil = A.tatiller.find(x => x.bas <= t && t <= x.bit);
    const oto = yz.length ? `Yazılı haftası: ${[...new Set(yz.map(y => dersAdi(y.ders)))].join(", ")}` : tatil ? `Tatil: ${tatil.ad || "tatil"}` : null;
    const yay = Object.fromEntries(GRUPLAR.filter(g => V.yayinda[t + "|" + g]).map(g => [g, V.yayinda[t + "|" + g]]));
    const elle = A.kapali.includes(t), zorla = A.zorla.includes(t);
    let durum, neden = null;
    const yaySay = Object.keys(yay).length;
    if (yaySay && V.gruplar.every(g => yay[g])) durum = "yayinda";
    else if (yaySay) durum = "plan"; // bir grup yayında, diğeri değil (ör. silindi): eksik grup seçilebilir
    else if (elle) { durum = "atlandi"; neden = "Elle kapatıldı"; }
    else if (oto && !zorla) { durum = "atlandi"; neden = oto; }
    else durum = "plan";
    if (durum !== "atlandi") hafta++;
    l.push({ tarih: t, durum, neden, oto, zorla, yay, hafta: durum === "atlandi" ? null : hafta, gecmis: t < bugun() });
  }
  return l;
}

async function takvimKaydet(api, V) {
  const l = satirlar(V).map(r => ({ tarih: r.tarih, durum: Object.keys(r.yay).length ? "yayinda" : r.durum, neden: r.neden || (r.durum === "plan" && r.oto ? r.oto + " (yine de yapılacak)" : null), gruplar: r.durum === "plan" ? V.gruplar : Object.keys(r.yay) }));
  await api.ayarKaydet(TAKVIM_ANAHTAR, l);
}

// ---------- Soru seçimi ----------
async function sorulariYukle(api) {
  const dersler = [...new Set(GRUPLAR.flatMap(g => S.ayar.sablon[g].flatMap(b => b.dersler)))].filter(d => !SORU.has(d));
  const l = await Promise.all(dersler.map(d => api.sorular({ ders: d })));
  dersler.forEach((d, i) => SORU.set(d, l[i]));
}
const soruBul = id => { for (const l of SORU.values()) { const s = l.find(x => x.id === id); if (s) return s; } return null; };

function zorHedef(adet) {
  const z = S.ayar.zorluk, top = (Number(z[1]) || 0) + (Number(z[2]) || 0) + (Number(z[3]) || 0) || 100;
  const n1 = Math.round(adet * (Number(z[1]) || 0) / top), n3 = Math.round(adet * (Number(z[3]) || 0) / top);
  return { 1: n1, 2: Math.max(0, adet - n1 - n3), 3: n3 };
}
// Havuzdan zorluk hedefine göre seç; bir zorlukta yetmezse komşusundan
function zorSec(havuz, hedef) {
  const kova = { 1: [], 2: [], 3: [] };
  for (const s of karistir(havuz)) kova[zorOf(s)].push(s);
  const al = { 1: kova[1].splice(0, hedef[1]), 2: kova[2].splice(0, hedef[2]), 3: kova[3].splice(0, hedef[3]) };
  for (const z of [1, 2, 3]) for (const y of ZSIRA[z]) while (al[z].length < hedef[z] && kova[y].length) al[z].push(kova[y].shift());
  return [...al[1], ...al[2], ...al[3]];
}
// Ders payları (en büyük kalan yöntemi), sonra yetmeyen dersin açığı diğerlerine
function dersPaylari(b, mevcut) {
  const w = b.dersler.map(d => PAY[d] || 1), top = w.reduce((a, x) => a + x, 0);
  const ham = w.map(x => b.adet * x / top), q = ham.map(Math.floor);
  let kalan = b.adet - q.reduce((a, x) => a + x, 0);
  ham.map((x, i) => [x - Math.floor(x), i]).sort((a, c) => c[0] - a[0]).forEach(([, i]) => { if (kalan > 0) { q[i]++; kalan--; } });
  let fazla = 0;
  b.dersler.forEach((d, i) => { const m = mevcut[d] || 0; if (q[i] > m) { fazla += q[i] - m; q[i] = m; } });
  b.dersler.forEach((d, i) => { const ek = Math.min(fazla, (mevcut[d] || 0) - q[i]); if (ek > 0) { q[i] += ek; fazla -= ek; } });
  return Object.fromEntries(b.dersler.map((d, i) => [d, q[i]]));
}

function bolumUygun(b, t, V) {
  return s => {
    const k = KAZ[s.kazanim_id];
    if (!k || !b.sinif.includes(Number(k.sinif))) return false;
    if (!b.kapsam) return true;
    const ay = V.planMap[konuAnahtari(k.ders, Number(k.sinif), k.konu)];
    return ay ? ay <= t : !!S.ayar.planYoksaHepsi;
  };
}
const birlesim = (gruplar, f) => { const s = new Set(); for (const g of gruplar) for (const x of f(g)) s.add(x); return s; };

function bolumSec(b, t, gruplar, V) {
  const uygun = bolumUygun(b, t, V);
  const verilen = birlesim(gruplar, g => V.verilen[g]);
  const yanlisSay = new Map();
  for (const g of gruplar) for (const [id, n] of V.yanlis[g]) yanlisSay.set(id, (yanlisSay.get(id) || 0) + n);
  const havuz = {}, yeni = {}, mevcut = {};
  for (const d of b.dersler) {
    havuz[d] = (SORU.get(d) || []).filter(uygun);
    yeni[d] = havuz[d].filter(s => !verilen.has(s.id) && !S.kullanilan.has(s.id));
    mevcut[d] = yeni[d].length;
  }
  const q = dersPaylari(b, mevcut);
  const secilen = [];
  for (const d of b.dersler) secilen.push(...zorSec(yeni[d], zorHedef(q[d])));
  let eski = 0;
  const acik = b.adet - secilen.length;
  if (acik > 0) {
    // Havuz bitti: grubun eski yanlışlarından (en çok yanlış yapılan önce, aynı bölüm koşullarıyla)
    const ids = new Set(secilen.map(s => s.id));
    const eh = b.dersler.flatMap(d => havuz[d]).filter(s => yanlisSay.has(s.id) && !S.kullanilan.has(s.id) && !ids.has(s.id) && !gruplar.some(g => V.takvimde[g].has(s.id)))
      .sort((a, c) => yanlisSay.get(c.id) - yanlisSay.get(a.id));
    const H = zorHedef(b.adet), r = { 1: 0, 2: 0, 3: 0 };
    for (const z of [1, 2, 3]) r[z] = Math.max(0, H[z] - secilen.filter(s => zorOf(s) === z).length);
    let fark = acik - (r[1] + r[2] + r[3]); r[2] = Math.max(0, r[2] + fark);
    const ek = zorSec(eh.slice(0, Math.max(acik * 3, acik)), r).slice(0, acik);
    eski = ek.length; secilen.push(...ek);
  }
  const sira = s => b.dersler.indexOf(s.ders) * 10 + zorOf(s);
  secilen.sort((a, c) => sira(a) - sira(c));
  for (const s of secilen) S.kullanilan.add(s.id);
  const havuzBoyu = b.dersler.reduce((a, d) => a + havuz[d].length, 0);
  return { ad: b.ad, dersler: b.dersler, sinif: b.sinif, adet: b.adet, kapsam: b.kapsam, ids: secilen.map(s => s.id), eski, eksik: b.adet - secilen.length, havuzBoyu, gruplar };
}

const bolumAnahtari = b => JSON.stringify([b.dersler, b.sinif, b.adet, !!b.kapsam]);
// Bir tarihin seçimi: aynı tanımlı bölüm (ör. iki gruptaki matematik) iki grupta ortak sorulardır
function tarihSec(r, V) {
  const gruplar = V.gruplar.filter(g => !r.yay[g]);
  if (!gruplar.length) return;
  const ortak = {};
  for (const g of gruplar) for (const b of S.ayar.sablon[g]) { const a = bolumAnahtari(b); ortak[a] = (ortak[a] || []).concat(g); }
  const hazir = {}, sec = {};
  for (const g of gruplar) {
    sec[g] = { bolumler: S.ayar.sablon[g].filter(b => b.adet > 0).map(b => {
      const a = bolumAnahtari(b);
      return hazir[a] || (hazir[a] = bolumSec(b, r.tarih, ortak[a], V));
    }) };
  }
  S.secim[r.tarih] = sec;
}
function tarihBirak(t) {
  const sec = S.secim[t]; if (!sec) return;
  for (const g in sec) for (const b of sec[g].bolumler) for (const id of b.ids) S.kullanilan.delete(id);
  delete S.secim[t];
}
function hepsiniSec(V) {
  S.secim = {}; S.kullanilan = new Set();
  for (const r of satirlar(V)) if (r.durum === "plan" && !r.gecmis) tarihSec(r, V);
}

// Dizi boyunca uyarılar: "Biyoloji: 12. haftadan (21 Mart) sonra eski yanlışlardan dolduruluyor"
function diziUyarilari(V) {
  const m = new Map();
  for (const r of satirlar(V)) {
    const sec = S.secim[r.tarih]; if (!sec || r.durum !== "plan") continue;
    const gorulen = new Set();
    for (const g in sec) for (const b of sec[g].bolumler) {
      if (gorulen.has(b)) continue; gorulen.add(b);
      const ad = `${b.ad} (${b.gruplar.join(", ")})`;
      const tur = b.havuzBoyu === 0 ? "bos" : b.eksik ? "eksik" : b.eski ? "eski" : null;
      if (!tur) continue;
      const k = ad + "|" + tur;
      if (!m.has(k)) m.set(k, { ad, tur, ilk: r, son: r, hafta: 0, enCok: 0, kapsam: b.kapsam });
      const x = m.get(k); x.son = r; x.hafta++; x.enCok = Math.max(x.enCok, tur === "eski" ? b.eski : b.eksik);
    }
  }
  return [...m.values()].map(x => {
    const ilk = `${x.ilk.hafta}. haftadan (${trTarih(x.ilk.tarih)})`;
    if (x.tur === "eski") return { renk: "m", metin: `${x.ad}: ${ilk} sonra eski yanlışlardan dolduruluyor (bir denemede en çok ${x.enCok} soru).` };
    if (x.tur === "eksik") return { renk: "b", metin: `${x.ad}: ${ilk} itibaren soru yetmiyor; ${x.hafta} haftada eksik (en çok ${x.enCok} soru).` };
    return { renk: "b", metin: `${x.ad}: ${x.hafta} haftada hiç soru yok${x.kapsam ? " (işlenmiş konuda bankada soru yok ya da yol haritasında ay verilmemiş)" : " (bankada bu sınıf için soru yok)"}. İlk: ${trTarih(x.ilk.tarih)}.` };
  });
}

// ---------- Özet ----------
const soruSayisi = t => { const sec = S.secim[t]; return sec ? Object.values(sec).reduce((a, x) => a + x.bolumler.reduce((b, y) => b + y.ids.length, 0), 0) : 0; };
function grupOzeti(sec) {
  const ids = sec.bolumler.flatMap(b => b.ids), hedef = sec.bolumler.reduce((a, b) => a + b.adet, 0);
  const z = { 1: 0, 2: 0, 3: 0 };
  for (const id of ids) { const s = soruBul(id); if (s) z[zorOf(s)]++; }
  const eski = sec.bolumler.reduce((a, b) => a + b.eski, 0);
  return `<div class="small"><b>${ids.length}/${hedef} soru</b> <span class="muted">· K ${z[1]} · O ${z[2]} · Z ${z[3]}</span>
    ${eski ? pill(`${eski} eski yanlış`, "m") : ""}${ids.length < hedef ? " " + pill(`${hedef - ids.length} eksik`, "b") : ""}</div>
    <div class="tk-bolumler small muted">${sec.bolumler.map(b => `<span class="${b.ids.length < b.adet ? "down" : ""}">${esc(b.ad)} ${b.ids.length}${b.ids.length < b.adet ? "/" + b.adet : ""}</span>`).join(" · ")}</div>`;
}

// ---------- Ekran ----------
export async function takvimEkrani(el, params, ctx) {
  const { api } = ctx;
  el.innerHTML = yukleniyor();
  let V = await veriYukle(api);
  if (!ctx.gecerli()) return;
  if (ctx.salt) return saltCiz(el, V, ctx);

  const yeniden = async () => { V = await veriYukle(api); ciz(); };

  const ciz = () => {
    const A = S.ayar, rows = satirlar(V);
    const say = d => rows.filter(r => r.durum === d).length;
    const secili = rows.filter(r => r.durum === "plan" && soruSayisi(r.tarih));
    const yayinlanacak = rows.filter(r => r.durum === "plan" && !r.gecmis);
    const uyari = Object.keys(S.secim).length ? diziUyarilari(V) : [];
    const zt = (Number(A.zorluk[1]) || 0) + (Number(A.zorluk[2]) || 0) + (Number(A.zorluk[3]) || 0);

    const sablonHtml = g => {
      const l = A.sablon[g], top = l.reduce((a, b) => a + (Number(b.adet) || 0), 0);
      return `<div class="tk-sablon"><b>${GRUP_AD[g]} (${g})</b>${V.gruplar.includes(g) ? "" : ` <span class="small muted">· bu alanda öğrenci yok</span>`}
        ${l.map((b, i) => `<label class="tk-bolum"><span>${esc(b.ad)} <span class="small muted">${b.dersler.map(dersAdi).join(" + ")} · ${b.sinif.join("–")}. sınıf${b.kapsam ? " · işlenen konular" : ""}</span></span>
          <input type="number" inputmode="numeric" min="0" max="40" data-adet="${g}|${i}" value="${Number(b.adet) || 0}" aria-label="${esc(b.ad)} soru sayısı"></label>`).join("")}
        <div class="small">Toplam <b>${top}</b> soru</div></div>`;
    };

    const ayarHtml = `<details class="panel tk-ayar" ${S.kayitli ? "" : "open"}><summary><b>Ayarlar</b> <span class="small muted">${trTarih(A.bas)} – ${trTarih(A.bit, true)} · ${A.sure} dk · %${A.zorluk[1]} kolay / %${A.zorluk[2]} orta / %${A.zorluk[3]} zor</span></summary>
      <div class="filters">
        <label class="f">İlk Pazar<input type="date" id="tbas" min="${pazar(bugun())}" value="${A.bas}"></label>
        <label class="f">Son Pazar<input type="date" id="tbit" value="${A.bit}"></label>
        <label class="f">Süre (dakika)<input type="number" id="tsure" min="10" max="300" step="5" value="${A.sure}"></label>
      </div>
      <div class="filters">${[1, 2, 3].map(z => `<label class="f">%${ZORLUK[z]}<input type="number" inputmode="numeric" min="0" max="100" data-zor="${z}" value="${A.zorluk[z]}"></label>`).join("")}
        <span class="small ${zt === 100 ? "muted" : "down"}" id="tzt">Toplam %${zt}${zt === 100 ? "" : " — 100 olmalı"}</span></div>
      <p class="small muted">Zorluk her bölüme ayrı uygulanır; soru yetmezse yandaki zorluktan alınır, zorluğu girilmemiş soru “orta” sayılır.</p>
      <div class="tk-sablonlar">${GRUPLAR.map(sablonHtml).join("")}</div>
      <p class="small muted">Matematikte yaklaşık ¾ matematik, ¼ geometri. “İşlenen konular”: yol haritasında ayı gelmiş konular.</p>
      <label class="row-gap small"><input type="checkbox" id="tplanyok" ${A.planYoksaHepsi ? "checked" : ""}> Yol haritasında ayı olmayan 11. sınıf konularını da kullan (plan yoksa hepsini kullan)</label>
      ${V.planVar ? "" : `<p class="small down">Yol haritasında 11. sınıf konularına henüz ay verilmemiş; 11. sınıf bölümleri boş kalır. <a href="${adres("yol")}">Yol haritası</a> → “Otomatik plan öner” ya da yukarıdaki kutuyu işaretleyin.</p>`}
      <div class="tk-tatil"><b>Tatil haftaları</b> <span class="small muted">Pazarı bu aralığa düşen deneme yapılmaz.</span>
        ${A.tatiller.length ? A.tatiller.map((x, i) => `<div class="bar tk-tatil-satir"><span>${esc(x.ad || "Tatil")} · ${esc(tarihAraligi(x.bas, x.bit))} ${x.kontrol ? pill("tarihleri kontrol edin", "m") : ""}</span>
          <span class="row-gap">${x.kontrol ? `<button class="btn ghost sm" data-tdogru="${i}">Doğru</button>` : ""}<button class="btn ghost sm" data-tsil="${i}">Sil</button></span></div>`).join("") : `<p class="small muted">Tatil yok.</p>`}
        <div class="filters"><label class="f">Ad<input type="text" id="ttad" maxlength="40" placeholder="Ör. Bayram"></label>
          <label class="f">Başlangıç<input type="date" id="ttbas"></label><label class="f">Bitiş<input type="date" id="ttbit"></label>
          <button class="btn ghost sm" id="ttekle">+ Tatil ekle</button></div></div>
      <div class="row-gap sona"><button class="btn" id="tolustur">Takvimi oluştur</button></div>
    </details>`;

    const satirHtml = r => {
      const sec = S.secim[r.tarih];
      const durumPill = r.durum === "yayinda" ? pill("Yayında", "g") : r.durum === "atlandi" ? pill("Atlanıyor", "n") : r.gecmis ? pill("Geçti", "n")
        : Object.keys(r.yay).length && !sec ? pill("Kısmen yayında", "m") : !sec ? pill("Yapılacak", "a") : soruSayisi(r.tarih) ? pill("Sorular seçildi", "a") : pill("Soru bulunamadı", "b");
      const gruplar = r.durum === "atlandi" || (r.durum === "plan" && !sec && !Object.keys(r.yay).length) ? "" : V.gruplar.map(g => {
        const y = r.yay[g];
        if (y) return `<div class="tk-grup"><div class="bar"><b>${g}</b><span class="row-gap">
            <a class="btn ghost sm" href="${adres("odev-detay", { id: y.odev.id })}">Aç ›</a>
            ${y.basladi ? pill("Başladı", "a") : `<button class="btn ghost sm" data-ysil="${esc(y.odev.id)}">Sil</button>`}</span></div>
          <div class="small muted">${(y.odev.soru_idler || []).length} soru · ${y.ogrenci} öğrenci · ${Number(y.odev.sure_dk) || A.sure} dk</div></div>`;
        if (r.durum !== "plan") return "";
        if (!sec || !sec[g]) return `<div class="tk-grup"><b>${g}</b> <span class="small muted">Sorular seçilmedi.</span></div>`;
        return `<div class="tk-grup"><div class="bar"><b>${g}</b><button class="btn ghost sm" data-onizle="${r.tarih}|${g}">Önizle</button></div>${grupOzeti(sec[g])}</div>`;
      }).join("");
      const islem = r.durum === "yayinda" || r.gecmis ? "" : r.durum === "atlandi"
        ? `<button class="btn ghost sm" data-ac="${r.tarih}">Yine de yap</button>`
        : `<button class="btn sm" data-ksec="${r.tarih}" title="Konuları ve zorluğu kendiniz seçin">Konu ve zorluk seç</button>${sec ? `<button class="btn ghost sm" data-sec="${r.tarih}">Yeniden seç</button>` : `<button class="btn ghost sm" data-sec="${r.tarih}">Otomatik seç</button>`}${Object.keys(r.yay).length ? "" : `<button class="btn ghost sm" data-kapat="${r.tarih}">Atla</button>`}`;
      return `<div class="tk-satir tk-${r.durum}">
        <div class="tk-tarih"><b>${esc(trTarih(r.tarih))}</b><span class="small muted">${r.hafta ? r.hafta + ". hafta" : "Pazar"}</span></div>
        <div class="tk-orta"><div class="row-gap">${durumPill}${r.neden ? ` <span class="small muted">${esc(r.neden)}</span>` : ""}${r.durum === "plan" && r.oto ? ` <span class="small muted">${esc(r.oto)} — yine de yapılacak</span>` : ""}</div>
          ${gruplar ? `<div class="tk-gruplar">${gruplar}</div>` : ""}</div>
        <div class="tk-islem row-gap">${islem}</div></div>`;
    };

    const liste = !S.kayitli ? `<div class="panel">${bos("Ayarları kontrol edip “Takvimi oluştur”a basın.")}</div>` : `<div class="panel">
      <div class="bar"><h2>Pazarlar</h2><span class="small muted">${say("plan")} yapılacak · ${say("yayinda")} yayında · ${say("atlandi")} atlanıyor</span></div>
      <p class="small muted">Deneme Pazar açılır, son teslim Pazartesi. Yalnız sonraki ${ONERILEN_HAFTA} haftayı yayınlayın; ötekiler güncel yol haritasıyla seçilir.</p>
      <div class="row-gap">
        <button class="btn ${secili.length ? "ghost" : ""}" id="thepsi" ${yayinlanacak.length ? "" : "disabled"}>${secili.length ? "Soruları yeniden seç" : "Soruları seç"}</button>
        <button class="btn" id="tyay4" ${secili.length ? "" : "disabled"}>Sonraki ${ONERILEN_HAFTA} haftayı yayınla</button>
        <button class="btn ghost" id="tyayhepsi" ${secili.length ? "" : "disabled"}>Hepsini yayınla (${secili.length})</button>
      </div>
      ${uyari.length ? `<div class="tk-uyarilar">${uyari.map(u => `<p class="small ${u.renk === "b" ? "down" : ""}">${simgeYazi("uyari")}${esc(u.metin)}</p>`).join("")}</div>` : ""}
      ${V.gruplar.length ? "" : `<p class="small down">Sayısal ya da Eşit Ağırlık alanında aktif öğrenci yok.</p>`}
      <div class="tk-liste">${rows.map(satirHtml).join("") || bos("Bu aralıkta Pazar yok.")}</div></div>`;

    el.innerHTML = sayfaBaslik("Deneme takvimi") + `<div class="panel"><p class="small">Her Pazar SAY ve EA'ya ayrı ${A.sure} dakikalık deneme. Verilmiş soru tekrar gelmez; soru biterse eski yanlışlardan doldurulur.</p></div>` + ayarHtml + liste;
    bagla();
  };

  const ayarKaydet = async () => { await api.ayarKaydet(AYAR_ANAHTAR, S.ayar); S.kayitli = true; };
  const sessizKaydet = () => Promise.all([ayarKaydet(), takvimKaydet(api, V)]).catch(err => toast("Kaydedilemedi: " + err.message));

  const bagla = () => {
    const A = S.ayar;
    $("#tbas", el).onchange = e => { if (e.target.value) A.bas = pazar(e.target.value); };
    $("#tbit", el).onchange = e => { if (e.target.value) A.bit = e.target.value; };
    $("#tsure", el).onchange = e => { A.sure = Math.max(10, Math.min(300, parseInt(e.target.value, 10) || 100)); };
    $$("[data-zor]", el).forEach(i => i.oninput = () => {
      A.zorluk[i.dataset.zor] = Math.max(0, Math.min(100, parseInt(i.value, 10) || 0));
      const zt = A.zorluk[1] + A.zorluk[2] + A.zorluk[3], s = $("#tzt", el);
      s.textContent = `Toplam %${zt}${zt === 100 ? "" : " — 100 olmalı"}`; s.className = `small ${zt === 100 ? "muted" : "down"}`;
    });
    $$("[data-adet]", el).forEach(i => i.onchange = () => { const [g, k] = i.dataset.adet.split("|"); A.sablon[g][+k].adet = Math.max(0, Math.min(40, parseInt(i.value, 10) || 0)); ciz(); $(".tk-ayar", el).open = true; });
    $("#tplanyok", el).onchange = e => { A.planYoksaHepsi = e.target.checked; };
    $$("[data-tsil]", el).forEach(b => b.onclick = () => { A.tatiller.splice(+b.dataset.tsil, 1); ciz(); $(".tk-ayar", el).open = true; });
    $$("[data-tdogru]", el).forEach(b => b.onclick = () => { A.tatiller[+b.dataset.tdogru].kontrol = false; ciz(); $(".tk-ayar", el).open = true; });
    $("#ttekle", el).onclick = () => {
      const bas = $("#ttbas", el).value, bit = $("#ttbit", el).value || bas;
      if (!bas) { toast("Tatilin başlangıç tarihini seçin."); return; }
      if (bit < bas) { toast("Bitiş, başlangıçtan önce olamaz."); return; }
      A.tatiller.push({ ad: $("#ttad", el).value.trim() || "Tatil", bas, bit, kontrol: false });
      A.tatiller.sort((a, b) => a.bas < b.bas ? -1 : 1); ciz(); $(".tk-ayar", el).open = true;
    };
    $("#tolustur", el).onclick = async e => {
      const zt = A.zorluk[1] + A.zorluk[2] + A.zorluk[3];
      if (zt !== 100) { toast("Zorluk yüzdelerinin toplamı 100 olmalı."); return; }
      if (A.bit < A.bas) { toast("Son Pazar, ilk Pazardan önce olamaz."); return; }
      if (Object.keys(S.secim).length && !await onayla("Seçilmiş sorular silinip takvim yeniden kurulsun mu? (Yayındaki denemeler değişmez.)", "Yeniden kur")) return;
      e.target.disabled = true;
      S.secim = {}; S.kullanilan = new Set();
      try { await ayarKaydet(); await takvimKaydet(api, V); toast("Takvim kaydedildi."); } catch (err) { toast("Kaydedilemedi: " + err.message); }
      ciz();
    };

    $$("[data-kapat]", el).forEach(b => b.onclick = () => {
      const t = b.dataset.kapat;
      A.zorla = A.zorla.filter(x => x !== t);
      const r = satirlar(V).find(x => x.tarih === t);
      if (!r || !r.oto) A.kapali = [...new Set([...A.kapali, t])]; // yazılı/tatil değilse elle kapat
      tarihBirak(t); ciz(); sessizKaydet();
    });
    $$("[data-ac]", el).forEach(b => b.onclick = () => {
      const t = b.dataset.ac;
      A.kapali = A.kapali.filter(x => x !== t);
      const r = satirlar(V).find(x => x.tarih === t);
      if (r && r.oto) A.zorla = [...new Set([...A.zorla, t])];
      ciz(); sessizKaydet();
    });
    $$("[data-sec]", el).forEach(b => b.onclick = async () => {
      b.disabled = true; b.textContent = "Seçiliyor…";
      try {
        await sorulariYukle(api);
        const r = satirlar(V).find(x => x.tarih === b.dataset.sec);
        tarihBirak(r.tarih); tarihSec(r, V); ciz();
      } catch (err) { toast(err.message); b.disabled = false; }
    });
    $$("[data-ksec]", el).forEach(b => b.onclick = () => {
      const r = satirlar(V).find(x => x.tarih === b.dataset.ksec); if (!r) return;
      const eksik = V.gruplar.filter(g => !r.yay[g]);
      testPenceresi(ctx, { tur: "deneme", takvim: r.tarih, grup: eksik.length === 1 ? eksik[0] : undefined, sure: S.ayar.sure, sonra: () => { tarihBirak(r.tarih); yeniden().then(() => takvimKaydet(api, V)).catch(() => {}); } });
    });
    const th = $("#thepsi", el);
    if (th) th.onclick = async () => {
      if (Object.keys(S.secim).length && !await onayla("Bütün haftaların soruları yeniden seçilsin mi? Şimdiki seçim ve değişiklikler silinir.", "Yeniden seç")) return;
      th.disabled = true; th.textContent = "Sorular seçiliyor…";
      try { await sorulariYukle(api); hepsiniSec(V); ciz(); }
      catch (err) { toast(err.message); th.disabled = false; }
    };
    $$("[data-onizle]", el).forEach(b => b.onclick = () => { const [t, g] = b.dataset.onizle.split("|"); onizle(ctx, t, g, V, ciz); });
    const y4 = $("#tyay4", el); if (y4) y4.onclick = () => yayinla(ONERILEN_HAFTA, y4);
    const yh = $("#tyayhepsi", el); if (yh) yh.onclick = () => yayinla(Infinity, yh);
    $$("[data-ysil]", el).forEach(b => b.onclick = async () => {
      const id = b.dataset.ysil;
      const st = await api.odevOgrencileri({ odev_id: id });
      if (st.some(r => r.basla || r.teslim)) { toast("Çözmeye başlayan var; bu deneme silinemez."); await yeniden(); return; }
      if (!await onayla("Bu deneme silinsin mi? O Pazar yeniden “Yapılacak” olur; isterseniz yeni sorular seçebilirsiniz.", "Sil")) return;
      try { await api.odevSil(id); await yeniden(); await takvimKaydet(api, V); toast("Deneme silindi."); }
      catch (err) { toast(err.message); }
    });
  };

  const yayinla = async (n, btn) => {
    const rows = satirlar(V).filter(r => r.durum === "plan" && !r.gecmis);
    const hedef = rows.slice(0, n === Infinity ? rows.length : n).filter(r => soruSayisi(r.tarih));
    const bosta = rows.slice(0, n === Infinity ? rows.length : n).filter(r => !soruSayisi(r.tarih));
    if (!hedef.length) { toast("Önce soruları seçin."); return; }
    const odevSay = hedef.reduce((a, r) => a + Object.values(S.secim[r.tarih]).filter(s => s.bolumler.some(b => b.ids.length)).length, 0);
    if (!await onayla(`${hedef.length} Pazar için ${odevSay} deneme oluşturulsun mu? (${trTarih(hedef[0].tarih)}${hedef.length > 1 ? " – " + trTarih(hedef[hedef.length - 1].tarih) : ""})${bosta.length ? ` Sorusu olmayan ${bosta.length} Pazar şimdilik boş kalır.` : ""} Öğrenciler her denemeyi ancak o Pazar görür.`, "Yayınla")) return;
    btn.disabled = true; btn.textContent = "Yayınlanıyor…";
    let tamam = 0;
    try {
      for (const r of hedef) {
        for (const g of Object.keys(S.secim[r.tarih])) {
          const sec = S.secim[r.tarih][g], ids = sec.bolumler.flatMap(b => b.ids);
          const ogr = V.ogrenciler.filter(o => o.alan === g && sinifOdeviAlir(o)).map(o => o.id);
          if (!ids.length || !ogr.length || V.yayinda[r.tarih + "|" + g]) continue;
          await api.odevKaydet({
            ad: odevAdi(r.tarih, g),
            aciklama: `Haftalık deneme: ${ids.length} soru, ${S.ayar.sure} dakika. Pazar günü aç; “Başla”ya basınca süre başlar. En geç Pazartesi teslim et.`,
            soru_idler: ids, son_tarih: gunEkle(r.tarih, 1), durum: "acik", tur: "deneme", sure_dk: S.ayar.sure, baslangic: r.tarih,
            plan: { grup: g, takvim: true, zorluk: { ...S.ayar.zorluk }, bolumler: sec.bolumler.map(b => ({ ad: b.ad, dersler: b.dersler, sinif: b.sinif, adet: b.adet, soru_idler: b.ids })) },
            ogrenci_idler: ogr,
          });
          tamam++;
        }
        delete S.secim[r.tarih]; // sorular artık "verilen" sayılır; kullanilan'da da kalır
      }
      toast(`${tamam} deneme yayınlandı.`);
    } catch (err) { toast("Yayınlanamadı: " + err.message); }
    await yeniden();
    await takvimKaydet(api, V).catch(() => {});
  };

  ciz();
}

// ---------- Önizleme ve soru değiştirme ----------
function onizle(ctx, t, g, V, sonra) {
  const sec = S.secim[t] && S.secim[t][g]; if (!sec) return;
  const ciz = (p, kapat) => {
    const hepsi = sec.bolumler.flatMap(b => b.ids.map(soruBul)).filter(Boolean);
    p.innerHTML = `<div class="bar"><h2>${esc(odevAdi(t, g))}</h2><button class="btn ghost sm" data-kapat>Kapat</button></div>
      ${grupOzeti(sec)}
      ${sec.bolumler.map((b, bi) => `<div class="tk-onizle-bolum"><h3>${esc(b.ad)} <span class="small muted">${b.ids.length}/${b.adet}${b.gruplar.length > 1 ? " · iki grupta ortak" : ""}</span></h3>
        ${b.eski ? `<p class="small muted">${b.eski} soru eski yanlışlardan (yeni soru yetmedi).</p>` : ""}${b.eksik ? `<p class="small down">${b.eksik} soru eksik: uygun soru kalmadı.</p>` : ""}
        <div class="tk-sorular">${b.ids.map((id, i) => { const s = soruBul(id); if (!s) return ""; const k = KAZ[s.kazanim_id];
          return `<div class="tk-soru"><div class="small"><b>${i + 1}.</b> ${esc(dersAdi(s.ders))} · ${k ? `${k.sinif}. sınıf · ${esc(k.konu)}` : esc(s.konu || "")} · <span class="zor-pill z${zorOf(s)}">${ZORLUK[zorOf(s)]}</span>${b.gruplar.some(x => V.verilen[x].has(id)) ? " " + pill("eski yanlış", "m") : ""}</div>
            ${soruKirp(s)}<button class="btn ghost sm" data-degis="${bi}|${esc(id)}">Değiştir</button></div>`; }).join("") || bos("Bu bölümde soru yok.")}</div></div>`).join("")}`;
    $("[data-kapat]", p).onclick = kapat;
    soruBuyutBagla(p, hepsi);
    $$("[data-degis]", p).forEach(b => b.onclick = () => {
      const [bi, id] = [+b.dataset.degis.split("|")[0], b.dataset.degis.slice(b.dataset.degis.indexOf("|") + 1)];
      if (degistir(sec.bolumler[bi], t, id, V)) { const y = p.scrollTop; ciz(p, kapat); p.scrollTop = y; sonra(); toast("Soru değiştirildi."); }
      else toast("Yerine konacak uygun soru kalmadı.");
    });
  };
  pencere("", (p, kapat) => { p.classList.add("tk-pencere"); ciz(p, kapat); });
}

function degistir(b, t, id, V) {
  const eski = soruBul(id); if (!eski) return false;
  const uygun = bolumUygun(b, t, V), verilen = birlesim(b.gruplar, g => V.verilen[g]);
  const yanlis = birlesim(b.gruplar, g => V.yanlis[g].keys());
  const aday = karistir((SORU.get(eski.ders) || []).filter(s => uygun(s) && !S.kullanilan.has(s.id) && s.id !== id));
  const sirala2 = l => [...l.filter(s => zorOf(s) === zorOf(eski)), ...l.filter(s => zorOf(s) !== zorOf(eski))];
  const yeni = sirala2(aday.filter(s => !verilen.has(s.id)))[0] || sirala2(aday.filter(s => yanlis.has(s.id) && !b.gruplar.some(g => V.takvimde[g].has(s.id))))[0];
  if (!yeni) return false;
  const i = b.ids.indexOf(id); if (i < 0) return false;
  b.ids[i] = yeni.id; S.kullanilan.delete(id); S.kullanilan.add(yeni.id);
  if (verilen.has(id) && !verilen.has(yeni.id)) b.eski--;
  else if (!verilen.has(id) && verilen.has(yeni.id)) b.eski++;
  return true;
}

// ---------- Mesul: yalnız liste ----------
function saltCiz(el, V) {
  const rows = satirlar(V).filter(r => r.durum !== "plan" || !r.gecmis);
  el.innerHTML = sayfaBaslik("Deneme takvimi") + `<div class="panel">
    <p class="small muted">Her Pazar SAY ve EA'ya ayrı ${S.ayar.sure} dakikalık deneme; yazılı haftaları ve tatiller atlanır.</p>
    <div class="tk-liste">${rows.map(r => `<div class="tk-satir tk-${r.durum}">
      <div class="tk-tarih"><b>${esc(trTarih(r.tarih))}</b><span class="small muted">${r.hafta ? r.hafta + ". hafta" : "Pazar"}</span></div>
      <div class="tk-orta"><div class="row-gap">${r.durum === "yayinda" ? pill("Yayında", "g") : r.durum === "atlandi" ? pill("Atlanıyor", "n") : Object.keys(r.yay).length ? pill("Kısmen yayında", "m") : pill("Planlandı", "a")}${r.neden ? ` <span class="small muted">${esc(r.neden)}</span>` : ""}</div>
        ${Object.keys(r.yay).length ? `<div class="tk-gruplar">${Object.entries(r.yay).map(([g, y]) => `<div class="tk-grup"><div class="bar"><b>${g}</b><a class="btn ghost sm" href="${adres("odev-detay", { id: y.odev.id })}">Aç ›</a></div><div class="small muted">${(y.odev.soru_idler || []).length} soru · ${y.ogrenci} öğrenci</div></div>`).join("")}</div>` : ""}</div>
      <div class="tk-islem"></div></div>`).join("") || bos(S.kayitli ? "Takvimde Pazar yok." : "Hoca henüz deneme takvimi oluşturmadı.")}</div></div>`;
}
