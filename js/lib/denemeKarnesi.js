// Deneme karnesi (12h-v82; hoca, 26 Aralık: "öğrenciler deneme yaptıktan sonra deneme analizi karnesi olması lazım,
// hem pdfli hem sistemde"; "her denemede sınıfın başarı listesini ben göreyim, pdf olarak da indirebileyim").
// Burada hesap ve ekran (HTML) var; PDF sayfaları lib/karnePdf.js'te çizilir. Aynı hesap üç yerde kullanılır:
// öğrencinin deneme sonucu, hocanın öğrenci karnesi PDF'i ve sınıfın başarı listesi (hoca/basari.js).
import { esc, f1, trTarih, dersAdi, NEDENLER } from "../core/util.js";
import { BLOKLAR, blokAnahtari, hedefDersler } from "../core/hedef.js";
import { turHedefi } from "../ogrenci/ortak.js";
import { teslimSorulari } from "../core/etkinlik.js";
import { testGruplari } from "./kitapcik.js";
import { herYilListesi } from "./tytOran.js";
import { adres } from "../core/router.js";

export const f2 = x => (Math.round(x * 100) / 100).toLocaleString("tr-TR", { maximumFractionDigits: 2 });
const EN_AZ_KISI = 3; // daha az kişinin ortalaması gösterilmez (kimin neti olduğu anlaşılmasın)
const blokAdi = k => BLOKLAR[k].ad.replace(/^(TYT|AYT) /, "");

// Kaydın (core/sonuclar.js) soruları: [{key, no, ders, kazanim_id, ans, v, r: "d"|"y"|"b", g: ders grubu}]
// Anahtarı olmayan (iptal) soru alınmaz. Yayın denemesinde soru yok → [].
// Gruplar: KTS'de bölüm adı, öbürlerinde TYT/AYT bloğu; tek blokluk denemede (ör. yalnız Fen) ders ders.
export function karneSorulari(k, bilgi) {
  let l = [];
  if (k.kaynak === "kagit") {
    const c = (k.cevap && k.cevap.cevaplar) || {};
    l = (k.deneme.sorular || []).filter(q => q.ans).map(q => {
      const v = c[String(q.no)] || null;
      return { key: String(q.no), no: q.no, ders: q.ders, sinav: k.sinav, kazanim_id: q.kazanim_id || null, ans: q.ans, v, r: !v ? "b" : v === q.ans ? "d" : "y" };
    });
  } else if (k.kaynak === "uygulama") {
    const no = new Map(); // kitapçıktaki numara (her testte 1'den başlayabilir)
    for (const g of testGruplari(k.odev)) g.ids.forEach((id, i) => no.set(id, g.ilkNo + i));
    l = teslimSorulari(k.satir, bilgi, k.odev.soru_idler).map((q, i) => ({ key: q.id, no: no.get(q.id) || i + 1, ders: q.ders, sinav: String(q.sinav || "").toUpperCase() === "TYT" ? "TYT" : "AYT", kazanim_id: q.kazanim_id, ans: q.ans, v: q.v, r: q.sonuc }));
  }
  // Bankada "AYT" etiketli soru TYT denemesine girebiliyor (ör. coğrafya); Türkçe bölümü olan deneme TYT'dir, ayrı "Coğrafya-1" satırı çıkmasın (12h-v90)
  if (k.kaynak === "uygulama" && l.some(q => q.ders === "tr" && q.sinav === "TYT")) for (const q of l) if (blokAnahtari("TYT", q.ders)) q.sinav = "TYT";
  const plan = k.odev && k.odev.plan, bolum = plan && plan.tur === "kts" ? new Map((plan.bolumler || []).flatMap(b => (b.soru_idler || []).map(id => [id, b.ad || b.test]))) : null;
  for (const q of l) { const b = blokAnahtari(q.sinav, q.ders); q.g = (bolum && bolum.get(q.key)) || (b ? blokAdi(b) : q.ders ? dersAdi(q.ders) : "Diğer"); }
  if (!bolum && new Set(l.map(q => q.g)).size === 1) for (const q of l) q.g = q.ders ? dersAdi(q.ders) : "Diğer";
  return l;
}
// Ders ders: [{ad, soru, d, y, b, net}]
export function dersNetleri(k, sorular) {
  const m = new Map(), al = ad => m.get(ad) || m.set(ad, { ad, soru: 0, d: 0, y: 0, b: 0, net: 0 }).get(ad);
  if (sorular.length) for (const q of sorular) { const r = al(q.g); r.soru++; r[q.r]++; }
  else for (const [b, r] of Object.entries(k.bloklar || {})) if (BLOKLAR[b]) Object.assign(al(blokAdi(b)), { soru: r.soru, d: r.d, y: r.y, b: r.b });
  for (const r of m.values()) r.net = r.d - r.y / 4;
  return [...m.values()];
}
// Denemeye giren herkesin soru başına toplamı → Map(key → {n, dogru, bos}); hoca tarafında kayıtlardan
export function grupToplami(kayitlar, bilgi) {
  const m = new Map();
  for (const k of kayitlar) for (const q of karneSorulari(k, bilgi)) {
    const r = m.get(q.key) || m.set(q.key, { n: 0, dogru: 0, bos: 0 }).get(q.key);
    r.n++; if (q.r === "d") r.dogru++; else if (q.r === "b") r.bos++;
  }
  return m;
}
// Öğrenci tarafında sunucudan (deneme_ortalamalari; "bos" sütunu 0035 ile geldi, yoksa ortalama gösterilmez)
export function grupSunucudan(ort, k) {
  const id = k.kaynak === "uygulama" ? k.odev.id : k.deneme.id, m = new Map();
  for (const r of ort || []) if (r.kaynak === k.kaynak && r.deneme_id === id && r.bos != null) m.set(String(r.soru), { n: r.n, dogru: r.dogru, bos: r.bos });
  return m;
}
function grupNetleri(sorular, grup) {
  if (!grup || !grup.size || !sorular.length) return null;
  const ders = {}; let net = 0, n = Infinity;
  for (const q of sorular) {
    const r = grup.get(q.key); if (!r || !r.n) return null;
    const x = (r.dogru - (r.n - r.dogru - r.bos) / 4) / r.n;
    ders[q.g] = (ders[q.g] || 0) + x; net += x; n = Math.min(n, r.n);
  }
  return n >= EN_AZ_KISI ? { net, ders, n } : null;
}
// Karşılaştırma yalnız aynı tür ve yakın uzunluktaki (±%10) denemeyle: 40 soruluk denemenin neti 120'likle kıyaslanmaz
const yakin = (a, b) => !!a && !!b && Math.abs(a - b) <= Math.max(a, b) * 0.1;
export function benzerler(k, kayitlar) {
  const l = kayitlar.filter(x => x.ogrenci_id === k.ogrenci_id && x.id !== k.id && x.net != null && x.tur === k.tur && yakin(x.soru, k.soru) && (x.tarih || "") <= (k.tarih || ""));
  return [...l, k].slice(-6); // eskiden yeniye; son eleman bu deneme
}
// TYT denemesi mi: bankadaki bazı TYT soruları AYT etiketli olduğundan deneme "karma" görünebilir; Türkçe bölümü yalnız TYT'de var
const tytMi = k => k.sinav === "TYT" || (k.sinav === "karma" && !!(k.bloklar || {})["tyt-tr"]);
const TYT_BLOK = { "ayt-mat": "tyt-mat", "ayt-fiz": "tyt-fen", "ayt-kim": "tyt-fen", "ayt-bio": "tyt-fen", "ayt-edb": "tyt-tr", "ayt-tar": "tyt-sos", "ayt-cog": "tyt-sos" };
// Hedef: aynı türün hedefi, yoksa blok hedefleri denemenin soru sayısına oranlanır
function denemeHedefi(k, o) {
  if (k.tur === "kts") return null;
  const t = turHedefi(k.tur, o.hedef); if (t != null) return t;
  const hd = hedefDersler(o.hedef, o.alan), b = Object.entries(k.bloklar || {}).map(([x, r]) => [tytMi(k) ? TYT_BLOK[x] || x : x, r]);
  if (!b.length || b.some(([x]) => hd[x] == null)) return null;
  return Math.round(b.reduce((s, [x, r]) => s + hd[x] * r.soru / BLOKLAR[x].soru, 0));
}

// Karnenin bütün verisi. k: bu denemenin kaydı · kayitlar: öğrencinin bütün kayıtları · grup: grupToplami/grupSunucudan
// neden: ogrenci/ortak.js denemeAnalizi/odevAnalizi sonucu · km: kazanimBasarisi (bütün deneme + ödevler)
// tytGrup: öğrencinin TYT hazırlık (Proje) grubunun adı, değilse null ("her yıl çıkan konular" yalnız orada)
export function karneKur({ k, kayitlar, o, KZ, bilgi, grup = null, neden = null, km = {}, tytGrup = null, sinif = 11 }) {
  const sorular = karneSorulari(k, bilgi), dersler = dersNetleri(k, sorular), G = grupNetleri(sorular, grup);
  const seri = benzerler(k, kayitlar), onceki = seri.length > 1 ? seri[seri.length - 2] : null;
  const oDers = onceki ? new Map(dersNetleri(onceki, karneSorulari(onceki, bilgi)).map(r => [r.ad, r])) : new Map();
  for (const r of dersler) { const p = oDers.get(r.ad); r.fark = p && yakin(p.soru, r.soru) ? r.net - p.net : null; r.grup = G ? G.ders[r.ad] : null; }
  const hedef = denemeHedefi(k, o);
  // Konular: kayıp net = yanlış 1,25 · boş 1. Asıl eksik: konunun en çok kaybettiren kazanımı
  const m = new Map();
  for (const q of sorular) {
    const z = KZ[q.kazanim_id]; if (!z) continue;
    const a = `${z.ders}|${z.konu}`, x = m.get(a) || m.set(a, { a, ders: z.ders, ad: z.konu, soru: 0, d: 0, y: 0, b: 0, kayip: 0, alt: new Map() }).get(a);
    const kay = q.r === "y" ? 1.25 : q.r === "b" ? 1 : 0;
    x.soru++; x[q.r]++; x.kayip += kay; if (kay && z.alt) x.alt.set(z.alt, (x.alt.get(z.alt) || 0) + kay);
  }
  const konular = [...m.values()].map(x => ({ ...x, asil: ([...x.alt].sort((p, q) => q[1] - p[1])[0] || [""])[0] })).sort((p, q) => q.kayip - p.kayip || q.soru - p.soru);
  const kayipli = konular.filter(x => x.kayip);
  const hy = tytGrup && sinif < 12 && tytMi(k) && k.tur !== "kts" ? herYilListesi(km, KZ, sinif) : null;
  const gruplar = new Map(); for (const q of sorular) (gruplar.get(q.g) || gruplar.set(q.g, []).get(q.g)).push({ ...q, konu: KZ[q.kazanim_id] ? KZ[q.kazanim_id].alt || KZ[q.kazanim_id].konu : "Konu belirtilmedi" });
  return {
    id: k.id, kaynak: k.kaynak, ad: k.ad, tarih: k.tarih, soru: k.soru || sorular.length, ogrenci: o, sinif, tytGrup,
    net: k.net, d: k.d, y: k.y, b: k.b, fark: onceki ? k.net - onceki.net : null, hedef, grup: G,
    dersler, seri: seri.map(x => ({ tarih: x.tarih, net: x.net })),
    neden: { l: Object.entries(NEDENLER).map(([x, ad]) => ({ k: x, ad, soru: neden && neden.neden[x] ? neden.neden[x].soru : 0 })).filter(x => x.soru).sort((p, q) => q.soru - p.soru), eksik: neden ? neden.eksik : 0 },
    konular: kayipli, yapilacak: kayipli.slice(0, 3), tam: konular.filter(x => !x.kayip && x.soru > 1),
    heryil: hy && hy.ilk.length ? hy : null, tamTyt: (k.soru || 0) >= 110,
    sorular: [...gruplar].map(([ad, l]) => ({ ad, l, net: dersler.find(r => r.ad === ad).net })),
  };
}
// "68 → 80 net" yalnız tam (120 soruluk) TYT'de; kısa denemede yalnız "+12 net"
export const kazancBasligi = K => K.tamTyt ? `${f1(K.net)} → ${Math.round(K.net + K.heryil.artis)} net` : `+${Math.round(K.heryil.artis) || f1(K.heryil.artis)} net`;
export const heryilDurum = x => x.ileri ? `${x.ileri}. sınıf konusu` : x.olculdu ? `başarın %${Math.round(x.oran * 100)}` : "10 soru çöz, ölçelim";
export const oneri = x => x.a === "tr|Paragraf" ? "Her sabah 10 paragraf; yanlışını aynı gün oku" : `${x.asil && x.asil.toLocaleLowerCase("tr") !== x.ad.toLocaleLowerCase("tr") ? `Önce: ${x.asil}. ` : ""}Özeti oku, 20 soru çöz`;

// ---- Ekran ----
export const farkHtml = x => x == null ? "" : x > 0.005 ? `<span class="up">▲ +${f2(x)}</span>` : x < -0.005 ? `<span class="down">▼ −${f2(-x)}</span>` : `<span class="muted">aynı</span>`;
const calis = (a, ad, adet = 20) => `<a class="btn" href="${adres("kendin", { konu: a, adet })}" aria-label="Çalış: ${esc(ad)}">Çalış</a>`;
// soruSoru: sonuç sayfasında sorular resimli listeleniyorsa kapatılır · analiz: nedenleri işaretleme adresi · ek: üst kutuya eklenecek satır
export function karneHtml(K, { soruSoru = true, analiz = "", ek = "" } = {}) {
  const yuzde = (a, b) => Math.max(0, Math.min(100, a / b * 100)).toFixed(1);
  const hy = K.heryil, hySatir = (x, i) => `<div class="net-satir"><span class="t"><b>${i + 1}. ${esc(x.ad)}</b><span class="small muted">${esc(dersAdi(x.ders))} · yılda ${f1(x.yil)} soru · <span class="nowrap">başarın %${Math.round(x.oran * 100)}</span></span></span><b class="up nowrap">+${f1(x.kazanc)} net</b>${calis(x.a, x.ad)}</div>`;
  return `<section class="panel karne-ust"><div class="bar"><h2>Deneme karnen</h2><button type="button" class="btn ghost sm" data-karne-pdf>PDF indir</button></div>
      <div class="karne-net"><b>${f2(K.net)}</b> <span>net</span> ${K.fark != null ? `<span class="small nowrap">${farkHtml(K.fark)} <span class="muted">geçen denemeye göre</span></span>` : ""}</div>
      <p>${K.d} doğru · ${K.y} yanlış · ${K.b} boş</p>
      ${K.grup || K.hedef != null ? `<p class="small muted">${[K.grup ? `Grup ortalaması ${f2(K.grup.net)}` : "", K.hedef != null ? (K.net < K.hedef ? `Hedefin ${f1(K.hedef)}, ${f2(K.hedef - K.net)} net kaldı` : `Hedefin ${f1(K.hedef)}, geçtin`) : ""].filter(Boolean).join(" · ")}</p>` : ""}${ek}</section>
    ${K.dersler.length ? `<section class="panel"><h2>Ders ders</h2><div class="karne-dersler">${K.dersler.map(r => `<div><div class="bar"><b>${esc(r.ad)}</b><span><b>${f2(r.net)}</b> <span class="small muted">/ ${r.soru}</span> <span class="small">${farkHtml(r.fark)}</span></span></div>
      <span class="karne-cubuk" aria-hidden="true"><i style="width:${yuzde(r.net, r.soru)}%"></i>${r.grup != null ? `<u style="left:${yuzde(r.grup, r.soru)}%"></u>` : ""}</span><span class="small muted">${r.d} doğru · ${r.y} yanlış · ${r.b} boş${r.grup != null ? ` · grup ${f2(r.grup)}` : ""}</span></div>`).join("")}</div>${K.grup ? `<p class="small muted">Koyu çizgi: grup ortalaması.</p>` : ""}</section>` : ""}
    ${K.yapilacak.length ? `<section class="panel"><div><h2>Bu hafta bunları çalış</h2><p class="small muted">Bu denemede en çok net kaybettiğin konular.</p></div><div>${K.yapilacak.map(x => `<div class="net-satir"><span class="t"><b>${esc(x.ad)}</b><span class="small muted">${esc(dersAdi(x.ders))} · ${x.y} yanlış, ${x.b} boş · <span class="nowrap">${f2(x.kayip)} net kayıp</span></span>${x.asil && x.asil !== x.ad ? `<span class="small">Önce: ${esc(x.asil)}</span>` : ""}</span>${calis(x.a, x.ad)}</div>`).join("")}</div></section>` : ""}
    ${hy ? `<section class="panel"><div class="karne-kazanc"><b>${kazancBasligi(K)}</b><span>Her yıl çıkan ${hy.ilk.length} konuda kaçırdığın soruların yarısını düzeltirsen${K.tamTyt ? "" : " 120 soruluk TYT'de"} yaklaşık +${Math.round(hy.artis) || f1(hy.artis)} net.</span><span class="small">Bu konular 2018'den beri her yıl TYT'de çıktı. Sayı tahmindir.</span></div>
      <h2>Önce bunları çalış</h2><div>${hy.ilk.slice(0, 5).map(hySatir).join("")}</div>${hy.ilk.length > 5 ? `<details class="daha-ac"><summary>${hy.ilk.length - 5} konu daha</summary><div>${hy.ilk.slice(5).map((x, i) => hySatir(x, i + 5)).join("")}</div></details>` : ""}</section>` : ""}
    ${K.neden.l.length || (analiz && K.neden.eksik) ? `<section class="panel"><h2>Neden kaçırdın?</h2>${K.neden.l.length ? `<ul class="karne-neden">${K.neden.l.map(x => `<li><span>${esc(x.ad)}</span><b>${x.soru} soru</b></li>`).join("")}</ul>` : ""}
      ${analiz && K.neden.eksik ? `<p class="small muted">${K.neden.eksik} sorunun nedeni işaretlenmedi.</p><a class="btn ghost sm" href="${esc(analiz)}">Nedenleri işaretle</a>` : ""}</section>` : ""}
    ${soruSoru && K.sorular.length ? `<details class="panel"><summary><h2>Soru soru</h2></summary>${K.sorular.map(g => `<h3>${esc(g.ad)} · ${f2(g.net)} net</h3><div class="scroll"><table class="karne-soru"><thead><tr><th>No</th><th>Konu</th><th>Sen</th><th>Doğru</th></tr></thead><tbody>${g.l.map(q => `<tr class="${q.r}"><td>${q.no}</td><td>${esc(q.konu)}</td><td>${q.v ? esc(q.v) : "boş"}</td><td><b>${esc(q.ans)}</b></td></tr>`).join("")}</tbody></table></div>`).join("")}</details>` : ""}`;
}

// ---- Sınıfın başarı listesi (yalnız hoca ve mesul) ----
// kayitlar: bu denemenin kayıtları · tum: bütün kayıtlar (geçen denemeyle fark) → net sırasıyla; eşit net aynı sırayı alır
export function basariListesi(kayitlar, tum, om, bilgi) {
  const satir = kayitlar.filter(k => k.net != null && om[k.ogrenci_id]).map(k => {
    const s = benzerler(k, tum), ders = dersNetleri(k, karneSorulari(k, bilgi));
    return { k, o: om[k.ogrenci_id], net: k.net, d: k.d, y: k.y, b: k.b, ders: Object.fromEntries(ders.map(r => [r.ad, r])), fark: s.length > 1 ? k.net - s[s.length - 2].net : null, adlar: ders.map(r => r.ad) };
  }).sort((a, b) => b.net - a.net || (b.d || 0) - (a.d || 0) || a.o.ad.localeCompare(b.o.ad, "tr"));
  satir.forEach((r, i) => { r.sira = i && Math.abs(satir[i - 1].net - r.net) < 0.001 ? satir[i - 1].sira : i + 1; });
  const dersler = [...new Set(satir.flatMap(r => r.adlar))];
  const ort = f => { const l = satir.map(f).filter(x => x != null); return l.length ? l.reduce((a, b) => a + b, 0) / l.length : null; };
  return { satir, dersler, ort: { net: ort(r => r.net), d: ort(r => r.d), y: ort(r => r.y), b: ort(r => r.b), ders: Object.fromEntries(dersler.map(a => [a, ort(r => r.ders[a] ? r.ders[a].net : null)])) } };
}
export const karneBaslikAlti = K => `${trTarih(K.tarih, true)}${K.soru ? ` · ${K.soru} soru` : ""}`;
