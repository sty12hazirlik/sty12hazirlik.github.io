// TYT hazırlık (hoca, 21 Aralık: "11. sınıfların TYT konu eksiklerini görebileceğim bir sayfa… çok fazla kazanım
// çıkıyor"; "müfredat eski, güncele göre uyarla"; 12h-v72: "herkeste görünmemeli… proje grup olsun"; "ders ders konuların
// öncelikleri olmalı, açıklamalar net olmalı").
// Kimler: yalnız TYT hazırlık grubu (Diğer → Hesaplar ve gruplar; adında "proje" geçen grup, yoksa ilk grup).
// Sıklık canlı: ÖSYM çıkmış TYT soruları (kaynak osym-cikmis, kaldırılanlar hariç) Maarif kazanımına göre yıl yıl.
//   Gelme = soru gelen yıl / yıl sayısı · Yılda = soru / yıl sayısı · Kayıp = Yılda × (1 − başarı)
// Listeye yalnız çoğu yıl gelen konular girer (9 yılın en az 7'si). Etiket: Önce (kayıp ≥ 1) · Sonra (0,5–1) · Tamam sayılır.
// Öğrenci başarısı core/konuBasari.js sonucKalemleri (ödev + deneme). Pazar planı: bütün derslerden en çok kaybettiren 3 konu.
import { esc, dersAdi } from "../core/util.js";
import { $, $$, bos } from "../core/ui.js";
import { adres } from "../core/router.js";
import { hocaOdevleri } from "../lib/serbest.js";
import { sonucKalemleri, soruKazanimlari } from "../core/konuBasari.js";
import { basariRengi } from "../core/net.js";
import { sinifVerisi, sayfaBaslik, ogrenciSecenekleri, secenekler, gruplariGetir, grupUyeleri } from "./ortak.js";

const DERS_GRUP = [["tr", "Türkçe", ["tr"]], ["mat", "Matematik", ["mat"]], ["geo", "Geometri", ["geo"]], ["fen", "Fen", ["fiz", "kim", "bio"]], ["sos", "Sosyal", ["tar", "cog", "fel", "din"]]];
const S = { grup: "", ogr: "", sekme: "mat", acik: new Set() };
const EN_AZ = 5;        // bundan az cevaplı konu "ölçülmedi" sayılır
const COGU_YIL = 0.75;  // listeye girme: 9 yılın en az 7'si
let ONB = null;

async function veri(api) {
  if (ONB && Date.now() - ONB.t < 120000) return ONB.veri;
  const [V, odevler, satirlar, kaz, tyt, kaldirilan, gruplar] = await Promise.all([sinifVerisi(api, ["denemeler", "cevaplar"]), api.odevler().then(hocaOdevleri),
    api.odevOgrencileri({}), api.kazanimlar({}), api.sorular({ sinav: "TYT", kaynak: "osym-cikmis" }), api.kaldirilanSorular(), gruplariGetir(api)]);
  const soruKaz = await soruKazanimlari(api, satirlar);
  const KZ = Object.fromEntries(kaz.map(k => [k.id, k]));
  const v = { V, odevler, satirlar, soruKaz, KZ, gruplar, siklik: siklikHesapla(tyt, new Set(kaldirilan), KZ) };
  ONB = { t: Date.now(), veri: v };
  return v;
}

// → {yillar, konu: Map("ders|konu" → {ad, ders, n, yil:Set, kaz:Set}), kaz: Map(kazanim_id → {n, yil:Set})}
export function siklikHesapla(sorular, kaldirilan, KZ) {
  const s = sorular.filter(x => x.kaynak === "osym-cikmis" && x.yil && !kaldirilan.has(x.id) && KZ[x.kazanim_id]);
  const yillar = [...new Set(s.map(x => Number(x.yil)))].sort();
  const konu = new Map(), kaz = new Map();
  for (const x of s) {
    const k = KZ[x.kazanim_id], a = `${k.ders}|${k.konu}`;
    const g = konu.get(a) || { ad: k.konu, ders: k.ders, n: 0, yil: new Set(), kaz: new Set() };
    konu.set(a, g); g.n++; g.yil.add(Number(x.yil)); g.kaz.add(x.kazanim_id);
    const z = kaz.get(x.kazanim_id) || { n: 0, yil: new Set() };
    kaz.set(x.kazanim_id, z); z.n++; z.yil.add(Number(x.yil));
  }
  return { yillar, konu, kaz };
}

const yuzde = x => `%${Math.round(x * 100)}`;
const ondalik = x => x.toFixed(1).replace(".", ",");
const etiket = k => k >= 1 ? ["Önce", "b"] : k >= 0.5 ? ["Sonra", "m"] : ["Tamam sayılır", "n"];
const kzHucre = r => `<span class="kz ${basariRengi({ soru: r.n, oran: r.d / r.n })}" title="${r.n} cevaptan ${r.d} doğru">${yuzde(r.d / r.n)}</span>`;

export async function tytEkrani(el, params, ctx) {
  const { api } = ctx;
  if (params.ogrenci) S.ogr = params.ogrenci;
  const { V, odevler, satirlar, soruKaz, KZ, gruplar, siklik } = await veri(api);
  if (!ctx.gecerli()) return;
  if (!gruplar.some(g => g.id === S.grup)) S.grup = (gruplar.find(g => /proje/i.test(g.ad)) || gruplar[0] || {}).id || "";
  const grup = gruplar.find(g => g.id === S.grup);
  if (!grup) {
    el.innerHTML = sayfaBaslik("TYT hazırlık") + `<div class="panel">${bos("Önce TYT hazırlık grubunu kurun: Diğer → Hesaplar ve gruplar → Yeni grup.")}<a class="btn" href="${adres("ogrenciler")}">Hesaplar ve gruplar</a></div>`;
    return;
  }
  const ogrenciler = grupUyeleri(grup, V.ogrenciler);
  if (S.ogr && !ogrenciler.some(o => o.id === S.ogr)) S.ogr = "";
  const kimler = S.ogr ? ogrenciler.filter(o => o.id === S.ogr) : ogrenciler;
  const Y = siklik.yillar.length || 1;

  // Sonuçlar: konu ve kazanım başına toplam, konu başına öğrenci öğrenci (zayıf sayısı için)
  const yeni = () => ({ n: 0, d: 0 });
  const al = (m, k) => m.get(k) || m.set(k, yeni()).get(k);
  const sonuc = new Map();
  for (const o of kimler) for (const x of sonucKalemleri({ odevler, satirlar, soruKaz, denemeler: V.denemeler, cevaplar: V.cevaplar, ogrenci: o.id })) {
    const k = KZ[x.kazanim_id]; if (!k) continue;
    const a = `${k.ders}|${k.konu}`; if (!siklik.konu.has(a)) continue;
    const g = sonuc.get(a) || { r: yeni(), kaz: new Map(), ogr: new Map() }; sonuc.set(a, g);
    for (const r of [g.r, al(g.kaz, x.kazanim_id), al(g.ogr, o.id)]) { r.n++; r.d += x.d; }
  }
  const konular = [...siklik.konu.entries()].map(([a, f]) => {
    const g = sonuc.get(a), p = f.yil.size / Y, ort = f.n / Y, olc = !!g && g.r.n >= EN_AZ;
    const o = olc ? g.r.d / g.r.n : null;
    // Asıl eksik: TYT'de yılda en az yarım soru gelen kazanımlardan başarısı en düşük olan (en az 3 cevap, %60 altı)
    const asil = olc ? [...f.kaz].map(id => ({ id, z: siklik.kaz.get(id), r: g.kaz.get(id) })).filter(x => x.r && x.r.n >= 3 && x.z.n / Y >= 0.5 && x.r.d / x.r.n < 0.6)
      .sort((p, q) => p.r.d / p.r.n - q.r.d / q.r.n)[0] : null;
    const zayif = g ? [...g.ogr.values()].filter(r => r.n >= 3 && r.d / r.n < 0.5).length : 0;
    return { a, f, g, p, ort, olc, o, kayip: olc ? ort * (1 - o) : null, asil, zayif };
  }).filter(s => s.p >= COGU_YIL);
  const dersin = d => konular.filter(s => d[2].includes(s.f.ders));
  const olculen = l => l.filter(s => s.olc).sort((p, q) => q.kayip - p.kayip || q.ort - p.ort);
  const toplam = l => l.reduce((t, s) => t + s.kayip, 0);
  if (!DERS_GRUP.some(d => d[0] === S.sekme)) S.sekme = "mat";
  const dg = DERS_GRUP.find(d => d[0] === S.sekme);
  const buDers = dersin(dg), olc = olculen(buDers), olcmeyen = buDers.filter(s => !s.olc).sort((p, q) => q.ort - p.ort);
  const ilk3 = olculen(konular).slice(0, 3);
  const tek = S.ogr ? kimler[0] : null;
  const cokDers = dg[2].length > 1;

  const kazSatirlari = s => [...s.f.kaz].map(id => ({ k: KZ[id], z: siklik.kaz.get(id), r: s.g && s.g.kaz.get(id) })).sort((p, q) => q.z.n - p.z.n)
    .map(x => `<tr class="kazanim"><td></td><td><span class="small">${esc(x.k.alt || "Genel")}</span></td><td class="num small">${ondalik(x.z.n / Y)}</td><td class="num">${x.r ? kzHucre(x.r) : `<span class="small muted">–</span>`}</td><td></td></tr>`).join("");
  const satir = (s, i) => {
    const [et, renk] = etiket(s.kayip);
    return `<tr class="konu tyt-konu" data-ac="${esc(s.a)}" title="Kazanımları görmek için basın">
      <td class="tyt-sira">${i + 1}</td>
      <td><b>${esc(s.f.ad)}</b>${cokDers ? ` <span class="small muted">${esc(dersAdi(s.f.ders))}</span>` : ""} <span class="pill ${renk}">${et}</span>
        ${s.asil ? `<div class="small muted">Asıl eksik: ${esc(KZ[s.asil.id].alt || "")} (${yuzde(s.asil.r.d / s.asil.r.n)})</div>` : ""}
        ${!tek && s.zayif ? `<div class="small muted">${s.zayif} öğrenci %50'nin altında</div>` : ""}</td>
      <td class="num">${ondalik(s.ort)}</td><td class="num">${kzHucre(s.g.r)}</td><td class="num"><b>${ondalik(s.kayip)}</b></td></tr>
      ${S.acik.has(s.a) ? kazSatirlari(s) : ""}`;
  };

  el.innerHTML = sayfaBaslik("TYT hazırlık", `<span class="small muted">${esc(grup.ad)} · ${ogrenciler.length} öğrenci</span>`) + `
    <div class="panel">
      <div class="filters">
        ${gruplar.length > 1 ? `<label class="f">Grup<select id="tGrup">${secenekler(gruplar.map(g => [g.id, g.ad]), S.grup)}</select></label>` : ""}
        <label class="f">Öğrenci<select id="tOgr">${ogrenciSecenekleri(ogrenciler, S.ogr, "Bütün grup")}</select></label>
      </div>
      <p class="small muted">Yalnız bu gruptaki öğrenciler sayılır. Gruba öğrenci eklemek için: <a href="${adres("ogrenciler")}">Diğer → Hesaplar ve gruplar</a>.</p>
      <div class="tyt-acik">
        <div><b>Listede ne var</b>Son ${Y} TYT'nin en az ${Math.ceil(Y * COGU_YIL)}'sinde soru çıkan konular.</div>
        <div><b>Yılda</b>Bir TYT'de bu konudan ortalama kaç soru var.</div>
        <div><b>Kayıp</b>${tek ? "Bu öğrenci" : "Grup"} bu başarıyla TYT'de bu konudan kaç soru kaçırır.</div>
      </div>
      <div class="tyt-dersler">${DERS_GRUP.map(d => { const l = olculen(dersin(d)); return `<button type="button" class="tyt-ders${d[0] === S.sekme ? " on" : ""}" data-sekme="${d[0]}" aria-pressed="${d[0] === S.sekme}"><span>${d[1]}</span><b>${l.length ? ondalik(toplam(l)) : "–"}</b><span>${l.length ? "soru kayıp" : "ölçülmedi"}</span></button>`; }).join("")}</div>
    </div>
    <div class="panel">
      <div class="bar"><h2>${dg[1]} · öncelik sırası</h2><span class="small muted">${olc.length ? `yılda ${ondalik(toplam(olc))} soru kayıp` : ""}</span></div>
      ${olc.length ? `<div class="scroll"><table class="konu-basari tyt-tablo"><thead><tr><th></th><th>Konu</th><th class="num">Yılda</th><th class="num">Başarı</th><th class="num">Kayıp</th></tr></thead><tbody>
        ${olc.map(satir).join("")}</tbody></table></div>
        <p class="small muted"><b>Önce</b>: yılda 1 soru ve üstü kaçıyor · <b>Sonra</b>: 0,5–1 · <b>Tamam sayılır</b>: 0,5'ten az. Konuya basınca kazanımları açılır.</p>`
        : `<p class="muted">Bu derste henüz yeterli sonuç yok.</p>`}
      ${olcmeyen.length ? `<h3 class="tyt-alt">Henüz ölçülmedi</h3>
        <ol class="tyt-plan">${olcmeyen.map(s => `<li>${esc(s.f.ad)}${cokDers ? ` <span class="small muted">${esc(dersAdi(s.f.ders))}</span>` : ""} <span class="small muted">· yılda ${ondalik(s.ort)} soru${s.g ? ` · ${s.g.r.n} cevap var, ${EN_AZ} gerekli` : ""}</span></li>`).join("")}</ol>
        <p class="small muted">Bu konulardan deneme ya da ödev sonucu geldikçe başarı ve kayıp dolar. Sıra, TYT'de yılda gelen soruya göre.</p>` : ""}
    </div>
    ${ilk3.length ? `<div class="panel">
      <div class="bar"><h2>Pazar planı</h2><span class="small muted">bütün derslerden en çok kaybettiren 3 konu</span></div>
      <ol class="tyt-plan">${ilk3.map(s => `<li><b>${esc(s.f.ad)}</b> <span class="small muted">${esc(dersAdi(s.f.ders))} · başarı ${yuzde(s.o)} · kayıp ${ondalik(s.kayip)} soru</span></li>`).join("")}</ol>
      ${ctx.salt ? "" : `<button type="button" class="btn" id="tOdev">Bu 3 konudan Pazar ödevi hazırla</button>`}
      <p class="small muted">Plan yalnız Pazar. Diğer günler gerekirse ayrıca açılır. Ödev ${tek ? esc(tek.ad) + "'e" : `${esc(grup.ad)} grubuna`} gider.</p>
    </div>` : ""}`;

  const yeniden = () => tytEkrani(el, {}, ctx);
  const gs = $("#tGrup", el); if (gs) gs.onchange = e => { S.grup = e.target.value; S.ogr = ""; yeniden(); };
  $("#tOgr", el).onchange = e => { S.ogr = e.target.value; yeniden(); };
  $$("[data-sekme]", el).forEach(b => b.onclick = () => { S.sekme = b.dataset.sekme; yeniden(); });
  $$("[data-ac]", el).forEach(t => t.onclick = () => { const a = t.dataset.ac; S.acik.has(a) ? S.acik.delete(a) : S.acik.add(a); yeniden(); });
  const od = $("#tOdev", el);
  if (od) od.onclick = async () => {
    // Her konudan TYT'de soru gelmiş ve başarısı %70'in altında (ya da ölçülmemiş) kazanımlar
    const ids = ilk3.flatMap(s => [...s.f.kaz].filter(id => { const r = s.g.kaz.get(id); return !r || r.d / r.n < 0.7; }));
    const { testPenceresi } = await import("./odev.js");
    testPenceresi(ctx, { tur: "odev", secili: ids.length ? ids : ilk3.flatMap(s => [...s.f.kaz]), ...(tek ? { ogrenci: tek.id } : { grup: "g:" + grup.id }) });
  };
}
