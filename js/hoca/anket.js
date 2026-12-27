// Konu anketi (hoca, 20 Aralık 2026: "ben böyle bir anket yaptım talebeye", kâğıtta "11. sınıf 2. yazılı konuları, bitti / bitmedi").
// Hoca anketi açar (Ödev ya da deneme ver → Konu anketi), öğrenci her konuyu "bitti" ya da "bitmedi" işaretler (ogrenci/anket.js),
// hoca sınıf sonucunu görür (Sonuçlar → Anketler). Sonuçtan: bitenler yol haritasında "işlendi" olur, bitenlerden ödev verilir.
// Veri: konu_anket, konu_anket_cevap (supabase/migrations/0033_konu_anketi.sql).
// Madde: {id: ilk kazanım id, ders, ad, kaz: [kazanım id'leri]}; cevap {madde.id: "bitti" | "bitmedi"}.
import { esc, dersAdi, trTarih, DERSLER } from "../core/util.js";
import { toast, pencere, bos, $, $$ } from "../core/ui.js";
import { adres, yonlen } from "../core/router.js";
import { sinifVerisi, sayfaBaslik, sinifOdeviAlir } from "./ortak.js";
import { konuAnahtari, buAy, ayAdi } from "./yol.js";
import { maddeOgrenciye } from "../ogrenci/anket.js";

// MEB 1. dönem 2. yazılı konu-soru dağılım tablosu (docs/maarif/yazili-kapsam-2026-27.md) ve hocanın kâğıt anketi.
// [ders, öğrencinin göreceği ad, kazanım kodları] ya da [ders, ad, {konu}] (bütün tema).
const HAZIR = {
  "d1y2": {
    ad: "1. dönem 2. yazılı konuları",
    maddeler: [
      ["bio", "Duyu reseptörleri", ["BİY.11.1.5"]], ["bio", "Hayvanlarda sinir sistemi", ["BİY.11.1.6"]],
      ["bio", "İnsanda sinir sistemi", ["BİY.11.1.7"]], ["bio", "Refleks olayı", ["BİY.11.1.8"]], ["bio", "İskelet, kas ve eklem", ["BİY.11.1.9"]],
      ["geo", "Dörtgenlerin özellikleri", ["MAT.11.2.1"]], ["geo", "Özel dörtgenler arasındaki ilişkiler", ["MAT.11.2.2"]],
      ["geo", "Çokgenlerin sınıflandırılması", ["MAT.11.2.3"]], ["geo", "Dışbükey çokgenlerin özellikleri", ["MAT.11.2.4"]],
      ["geo", "Çokgenlerle ilgili problemler", ["MAT.11.2.5"]], ["mat", "Trigonometrik fonksiyonlar ve nitel özellikleri", ["MAT.11.3.1"]],
      ["kim", "Tepkime şartları (çarpışma teorisi)", ["KİM.11.1.5"]], ["kim", "Tepkime hızının zamanla değişimi", ["KİM.11.1.6"]],
      ["kim", "Tepkime hızına etki eden faktörler", ["KİM.11.1.7"]], ["kim", "Hız denklemi", ["KİM.11.1.8"]],
      ["kim", "Tersinir tepkimeler", ["KİM.11.2.1"]], ["kim", "Kimyasal denge süreci", ["KİM.11.2.2"]], ["kim", "Denge sabiti", ["KİM.11.2.3"]],
      ["fiz", "Newton'ın hareket yasaları", ["FİZ.11.1.4", "FİZ.11.1.5"]], ["fiz", "Sürtünme kuvveti", ["FİZ.11.1.6", "FİZ.11.1.7"]],
      ["fiz", "Limit hız", ["FİZ.11.1.8"]], ["fiz", "Düzgün çembersel hareket", ["FİZ.11.1.9", "FİZ.11.1.10"]],
      ["fiz", "Elektriksel kuvvet ve elektriksel alan", ["FİZ.11.2.1", "FİZ.11.2.2"]],
      ["edb", "1. tema: Bir Diyeceğim Var!", { konu: "Bir Diyeceğim Var!" }], ["edb", "2. tema: Kültür Yolculuğu", { konu: "Kültür Yolculuğu" }],
      ["tar", "Osmanlı 1683–1789, Lale Devri, depremler", ["TAR.11.1.1", "TAR.11.1.2", "TAR.11.1.3"]], ["tar", "Sanayi Devrimi", ["TAR.11.1.4"]],
      ["tar", "Fransız İhtilali", ["TAR.11.2.1"]], ["tar", "1789–1908 siyasi, askerî, idari gelişmeler", ["TAR.11.2.2"]],
      ["cog", "Yerleşmelerin organizasyonu ve etki alanı", ["COĞ.11.4.1", "COĞ.11.4.2"]], ["cog", "Tarım ve gıda güvencesi", ["COĞ.11.5.1"]],
      ["cog", "Sürdürülebilir tarım", ["COĞ.11.5.2"]], ["cog", "Stratejik ve kritik madenler", ["COĞ.11.5.3"]],
    ],
  },
};
const DERS_SIRA = ["tr", "edb", "mat", "geo", "fiz", "kim", "bio", "tar", "cog", "fel", "din"];
const dersSira = d => { const i = DERS_SIRA.indexOf(d); return i < 0 ? 99 : i; };


function hazirMaddeler(anahtar, kazL) {
  const kodla = {}; for (const k of kazL) if (k.kod && k.alt) kodla[k.kod] = k;
  const l = [];
  for (const [ders, ad, ne] of HAZIR[anahtar].maddeler) {
    const kaz = Array.isArray(ne) ? ne.map(kd => kodla[kd]).filter(Boolean).map(k => k.id)
      : kazL.filter(k => k.ders === ders && Number(k.sinif) === 11 && k.konu === ne.konu && k.alt).map(k => k.id);
    if (kaz.length) l.push({ id: kaz[0], ders, ad, kaz });
  }
  return l;
}

const tabloYok = e => /konu_anket|PGRST205|42P01|does not exist|schema cache/i.test(String(e && (e.message || e.code || e)));
const TABLO_YOK_METNI = "Konu anketi için veritabanına iki tablo eklenmeli (supabase/migrations/0033_konu_anketi.sql). Supabase panelinde SQL'i bir kez çalıştırınca açılır.";

// ---------------------------------------------------------------------------------------------
// Anket açma penceresi (Ödev ya da deneme ver → Konu anketi)
// ---------------------------------------------------------------------------------------------
export async function konuAnketPenceresi(ctx) {
  const { api } = ctx;
  toast("Hazırlanıyor…", 1000);
  const [V, kazL] = await Promise.all([sinifVerisi(api), api.kazanimlar({})]);
  const ogr = V.ogrenciler.filter(o => o.aktif !== false && sinifOdeviAlir(o));
  if (!ogr.length) { toast("Öğrenci yok."); return; }
  const kaz = Object.fromEntries(kazL.map(k => [k.id, k]));
  const A = { ad: HAZIR.d1y2.ad, kalip: "d1y2", maddeler: hazirMaddeler("d1y2", kazL), kime: "hepsi", bildir: true, ekle: null };

  pencere("", (p, kapat) => {
    p.classList.add("tk-pencere");
    const alicilar = () => ogr.filter(o => A.kime === "hepsi" || o.alan === A.kime);
    const ciz = () => {
      const dersler = [...new Set(A.maddeler.map(m => m.ders))].sort((a, b) => dersSira(a) - dersSira(b));
      p.innerHTML = `<div class="bar"><h2>Konu anketi</h2><button class="btn ghost sm" data-v>Kapat</button></div>
        <p class="small muted">Öğrenci her konuya “okulda bitti” ya da “bitmedi” der. Sonuç Sonuçlar → Anketler'de; bitenler yol haritasına işlenir.</p>
        <section class="tp-adim"><h3>Hangi yazılı</h3>
          <div class="chips">${[["d1y2", "1. dönem 2. yazılı (MEB tablosu)"], ["", "Boş başla"]].map(([k, a]) => `<button type="button" class="chip" data-kalip="${k}" aria-pressed="${A.kalip === k}">${a}</button>`).join("")}</div>
          <label class="f">Anket adı<input id="kaAd" value="${esc(A.ad)}" maxlength="80"></label></section>
        <section class="tp-adim"><h3>Konular<span class="adim-ek small muted">${A.maddeler.length} konu</span></h3>
          ${dersler.length ? dersler.map(d => `<p class="small ara-baslik"><b>${esc(dersAdi(d))}</b></p><div class="tasks">${A.maddeler.filter(m => m.ders === d).map(m => `<div class="task"><div class="t"><b>${esc(m.ad)}</b></div><button type="button" class="btn ghost sm" data-cikar="${esc(m.id)}" aria-label="${esc(m.ad)} konusunu çıkar">Çıkar</button></div>`).join("")}</div>`).join("") : `<p class="small muted">Henüz konu yok. Aşağıdan ekleyin.</p>`}
          ${A.ekle ? ekleCiz() : `<button type="button" class="btn ghost sm" id="kaEkleAc">+ Konu ekle</button>`}</section>
        <section class="tp-adim"><h3>Kime<span class="adim-ek small muted">${alicilar().length} öğrenci</span></h3>
          <div class="chips">${[["hepsi", "Bütün sınıf"], ["SAY", "Sayısal"], ["EA", "Eşit Ağırlık"]].map(([k, a]) => `<button type="button" class="chip" data-kime="${k}" aria-pressed="${A.kime === k}">${a}</button>`).join("")}</div>
          <p class="small muted">Her öğrenci yalnız kendi alanının derslerini görür (Sayısal fen, Eşit Ağırlık edebiyat-tarih-coğrafya; matematik herkese).</p>
          <label class="row-gap small"><input type="checkbox" id="kaBildir" ${A.bildir ? "checked" : ""}> Öğrencilere bildirim gönder</label></section>
        <div class="row-gap sona yapiskan-alt"><button class="btn ghost" data-v>Vazgeç</button><button class="btn" id="kaAc">Anketi aç</button></div>`;
      $$("[data-v]", p).forEach(b => b.onclick = kapat);
      $("#kaAd", p).oninput = e => { A.ad = e.target.value; };
      $$("[data-kalip]", p).forEach(b => b.onclick = () => {
        A.kalip = b.dataset.kalip;
        A.maddeler = A.kalip ? hazirMaddeler(A.kalip, kazL) : [];
        if (A.kalip) A.ad = HAZIR[A.kalip].ad;
        ciz();
      });
      $$("[data-cikar]", p).forEach(b => b.onclick = () => { A.maddeler = A.maddeler.filter(m => m.id !== b.dataset.cikar); ciz(); });
      $$("[data-kime]", p).forEach(b => b.onclick = () => { A.kime = b.dataset.kime; ciz(); });
      $("#kaBildir", p).onchange = e => { A.bildir = e.target.checked; };
      const ea = $("#kaEkleAc", p); if (ea) ea.onclick = () => { A.ekle = { ders: "mat", sinif: 11 }; ciz(); };
      if (A.ekle) ekleBagla();
      $("#kaAc", p).onclick = async e => {
        const ad = A.ad.trim();
        if (!ad) { toast("Anket adı yazın."); return; }
        if (!A.maddeler.length) { toast("En az bir konu ekleyin."); return; }
        const al = alicilar();
        if (!al.length) { toast("Bu seçimde öğrenci yok."); return; }
        e.target.disabled = true;
        try {
          const a = await api.konuAnketKaydet({ ad, maddeler: A.maddeler, alicilar: al.map(o => o.id), durum: "acik" });
          if (A.bildir) {
            const b = { baslik: "Konu anketi: " + ad, metin: "Okulda hangi konular bitti? Bir dakikada işaretle.", adres: "#/anket?id=" + a.id };
            try {
              if (al.length === V.ogrenciler.length) await api.bildirimGonder({ ...b, alici_id: "*" });
              else for (const o of al) await api.bildirimGonder({ ...b, alici_id: o.id });
            } catch (err) { toast("Anket açıldı ama bildirim gönderilemedi: " + err.message); }
          }
          kapat(); toast(`Anket ${al.length} öğrenciye açıldı.`);
          yonlen("anketler", { id: a.id });
        } catch (err) { toast(tabloYok(err) ? TABLO_YOK_METNI : err.message, 6000); e.target.disabled = false; }
      };
    };
    // Konu ekleme: ders ve sınıf seç, kazanımları işaretle
    const ekleCiz = () => {
      const E = A.ekle, secili = new Set(A.maddeler.flatMap(m => m.kaz || [m.id]));
      const l = kazL.filter(k => k.ders === E.ders && Number(k.sinif) === E.sinif && k.alt).sort((a, b) => (a.sira ?? 0) - (b.sira ?? 0));
      const temalar = [...new Set(l.map(k => k.konu))];
      return `<div class="panel" style="margin-top:8px"><div class="filters">
          <label class="f">Ders<select id="kaDers">${Object.entries(DERSLER).map(([k, v]) => `<option value="${k}" ${k === E.ders ? "selected" : ""}>${esc(v.ad)}</option>`).join("")}</select></label>
          <label class="f">Sınıf<select id="kaSinif">${[9, 10, 11, 12].map(s => `<option ${s === E.sinif ? "selected" : ""}>${s}</option>`).join("")}</select></label></div>
        ${temalar.length ? temalar.map(t => `<p class="small ara-baslik"><b>${esc(t)}</b></p>${l.filter(k => k.konu === t).map(k => `<label class="row-gap small"><input type="checkbox" data-ekle="${esc(k.id)}" ${secili.has(k.id) ? "checked disabled" : ""}> ${esc(k.alt)}</label>`).join("")}`).join("") : `<p class="small muted">Bu ders ve sınıfta kazanım yok.</p>`}
        <div class="row-gap" style="margin-top:6px"><button type="button" class="btn ghost sm" id="kaEkleKapat">Bitti</button></div></div>`;
    };
    const ekleBagla = () => {
      $("#kaDers", p).onchange = e => { A.ekle.ders = e.target.value; ciz(); };
      $("#kaSinif", p).onchange = e => { A.ekle.sinif = Number(e.target.value); ciz(); };
      $$("[data-ekle]", p).forEach(c => c.onchange = () => {
        const k = kaz[c.dataset.ekle]; if (!k) return;
        if (c.checked) A.maddeler.push({ id: k.id, ders: k.ders, ad: k.alt, kaz: [k.id] });
        const y = p.scrollTop; ciz(); p.scrollTop = y;
      });
      $("#kaEkleKapat", p).onclick = () => { A.ekle = null; ciz(); };
    };
    ciz();
  });
}

// ---------------------------------------------------------------------------------------------
// Sonuçlar → Anketler: liste ve bir anketin sınıf sonucu
// ---------------------------------------------------------------------------------------------
export async function anketlerEkrani(el, params, ctx) {
  const { api } = ctx;
  let anketler, cevaplar, V;
  try {
    [anketler, cevaplar, V] = await Promise.all([api.konuAnketleri(), api.konuAnketCevaplari({}), sinifVerisi(api)]);
  } catch (err) {
    if (!tabloYok(err)) throw err;
    el.innerHTML = sayfaBaslik("Konu anketleri") + `<div class="panel">${bos(TABLO_YOK_METNI)}</div>`;
    return;
  }
  if (ctx.gecerli && !ctx.gecerli()) return;
  const a = params.id && anketler.find(x => x.id === params.id);
  if (a) return anketDetay(el, ctx, a, cevaplar.filter(c => c.anket_id === a.id), V);
  const yeni = ctx.salt ? "" : `<button class="btn sm" id="kaYeni">+ Yeni anket</button>`;
  el.innerHTML = sayfaBaslik("Konu anketleri", yeni) + `<div class="panel">
    ${anketler.length ? `<div class="tasks">${anketler.map(x => {
      const n = cevaplar.filter(c => c.anket_id === x.id).length, top = (x.alicilar || []).length;
      return `<a class="task" href="${adres("anketler", { id: x.id })}"><div class="t"><b>${esc(x.ad)}</b><span class="small muted">${esc(trTarih((x.olusturma || "").slice(0, 10)))} · ${(x.maddeler || []).length} konu · ${n}/${top} öğrenci doldurdu</span></div><span class="pill ${x.durum === "acik" ? "g" : "m"}">${x.durum === "acik" ? "Açık" : "Kapalı"}</span></a>`;
    }).join("")}</div>` : bos("Henüz konu anketi yok. Öğrencilere “okulda hangi konular bitti?” diye sorun; sonuç yol haritasına işlenir.", { dugme: ctx.salt ? "" : "" })}
    <p class="small muted" style="margin-top:8px">Yeni anket: Ödev ya da deneme ver → Konu anketi.</p></div>`;
  const y = $("#kaYeni", el); if (y) y.onclick = () => konuAnketPenceresi(ctx).catch(err => toast(tabloYok(err) ? TABLO_YOK_METNI : err.message));
}

// Madde sonuçları: her madde için bitti / bitmedi sayısı (yalnız alanı bu dersi kapsayan alıcılar)
function maddeSonuclari(a, cevaplar, ogrMap) {
  return (a.maddeler || []).map(m => {
    let bitti = 0, bitmedi = 0; const bitmeyenler = [];
    for (const c of cevaplar) {
      const o = ogrMap[c.ogrenci_id]; if (o && !maddeOgrenciye(m, o)) continue;
      const v = (c.cevaplar || {})[m.id];
      if (v === "bitti") bitti++;
      else if (v === "bitmedi") { bitmedi++; if (o) bitmeyenler.push(o.ad); }
    }
    return { m, bitti, bitmedi, bitmeyenler, biten: bitti > bitmedi };
  });
}

async function anketDetay(el, ctx, a, cevaplar, V) {
  const { api } = ctx;
  const ogrMap = Object.fromEntries(V.ogrenciler.map(o => [o.id, o]));
  const alici = (a.alicilar || []).map(id => ogrMap[id]).filter(Boolean);
  const dolduran = new Set(cevaplar.map(c => c.ogrenci_id));
  const eksik = alici.filter(o => !dolduran.has(o.id));
  const S = maddeSonuclari(a, cevaplar, ogrMap);
  const bitmeyen = S.filter(x => x.bitmedi > 0).sort((x, y) => y.bitmedi / (y.bitti + y.bitmedi) - x.bitmedi / (x.bitti + x.bitmedi) || y.bitmedi - x.bitmedi);
  const biten = S.filter(x => x.bitmedi === 0 && x.bitti > 0);
  const cevapsiz = S.filter(x => !x.bitti && !x.bitmedi);
  const satir = x => { const t = x.bitti + x.bitmedi, o = t ? x.bitmedi / t : 0;
    return `<div class="task"><div class="t"><b>${esc(x.m.ad)}</b><span class="small muted">${esc(dersAdi(x.m.ders))} · ${x.bitmedi}/${t} öğrencide bitmedi${x.bitmeyenler.length && x.bitmeyenler.length <= 4 ? " · " + esc(x.bitmeyenler.join(", ")) : ""}</span>
      <div class="ka-bar" aria-hidden="true"><i style="width:${Math.round(o * 100)}%;background:${o >= 0.5 ? "var(--bad)" : "var(--warm)"}"></i></div></div></div>`; };
  const salt = ctx.salt;
  el.innerHTML = sayfaBaslik(a.ad, `<a class="btn ghost sm" href="${adres("anketler")}">‹ Anketler</a>`) + `
    <div class="panel"><div class="bar"><h2>${cevaplar.length}/${alici.length} öğrenci doldurdu</h2><span class="pill ${a.durum === "acik" ? "g" : "m"}">${a.durum === "acik" ? "Açık" : "Kapalı"}</span></div>
      ${eksik.length ? `<p class="small muted">Doldurmayanlar: ${esc(eksik.map(o => o.ad).join(", "))}</p>` : `<p class="small muted">Herkes doldurdu.</p>`}
      ${salt ? "" : `<div class="row-gap" style="margin-top:6px">
        <button class="btn sm" id="kaYol" ${biten.length + bitmeyen.filter(x => x.biten).length ? "" : "disabled"}>Bitenleri yol haritasına işle</button>
        <button class="btn ghost sm" id="kaOdev" ${S.some(x => x.biten) ? "" : "disabled"}>Bitenlerden ödev ver</button>
        <button class="btn ghost sm" id="kaDurum">${a.durum === "acik" ? "Anketi kapat" : "Yeniden aç"}</button>
        <button class="btn ghost sm" id="kaSil">Sil</button></div>`}</div>
    <div class="panel"><div class="bar"><h2>Okulda bitmeyenler</h2><span class="small muted">${bitmeyen.length} konu</span></div>
      ${bitmeyen.length ? `<div class="tasks">${bitmeyen.map(satir).join("")}</div>` : bos(cevaplar.length ? "Bütün konular bitmiş." : "Henüz cevap yok.")}</div>
    <div class="panel"><div class="bar"><h2>Herkesin bitti dediği</h2><span class="small muted">${biten.length} konu</span></div>
      ${biten.length ? `<p class="small">${biten.map(x => `${esc(x.m.ad)} <span class="muted">(${esc(dersAdi(x.m.ders))})</span>`).join(" · ")}</p>` : bos("Yok.")}
      ${cevapsiz.length ? `<p class="small muted" style="margin-top:6px">Cevapsız: ${esc(cevapsiz.map(x => x.m.ad).join(", "))}</p>` : ""}</div>
    ${cevaplar.length ? `<details class="panel"><summary><b>Öğrenci öğrenci</b></summary><div class="tasks" style="margin-top:6px">${cevaplar.map(c => { const o = ogrMap[c.ogrenci_id];
      const bm = (a.maddeler || []).filter(m => (c.cevaplar || {})[m.id] === "bitmedi").map(m => m.ad);
      return `<div class="task"><div class="t"><b>${esc(o ? o.ad : "?")}</b><span class="small muted">${bm.length ? "Bitmedi: " + esc(bm.join(", ")) : "Hepsi bitti"}</span></div></div>`; }).join("")}</div></details>` : ""}`;
  if (salt) return;
  const yeniden = () => anketlerEkrani(el, { id: a.id }, ctx);
  $("#kaDurum", el).onclick = async () => { try { await api.konuAnketKaydet({ id: a.id, durum: a.durum === "acik" ? "kapali" : "acik" }); toast(a.durum === "acik" ? "Anket kapandı." : "Anket yeniden açıldı."); yeniden(); } catch (err) { toast(err.message); } };
  $("#kaSil", el).onclick = () => pencere(`<h2>Anketi sil</h2><p>“${esc(a.ad)}” ve ${cevaplar.length} öğrencinin cevabı silinecek. Geri alınamaz.</p><div class="row-gap sona"><button class="btn ghost" data-v>Vazgeç</button><button class="btn" id="evet">Sil</button></div>`, (p, kapat) => {
    $$("[data-v]", p).forEach(b => b.onclick = kapat);
    $("#evet", p).onclick = async () => { try { await api.konuAnketSil(a.id); kapat(); toast("Anket silindi."); yonlen("anketler"); } catch (err) { toast(err.message); } };
  });
  $("#kaOdev", el).onclick = async () => {
    const ids = [...new Set(S.filter(x => x.biten).flatMap(x => x.m.kaz || [x.m.id]))];
    const { testPenceresi } = await import("./odev.js");
    testPenceresi(ctx, { tur: "odev", secili: ids });
  };
  $("#kaYol", el).onclick = () => yolHaritasinaIsle(ctx, S.filter(x => x.biten), yeniden);
}

// Bitenlerin temaları yol haritasında bu aya (ya da daha önce) işlenmiş olsun. Ayı ileride ya da boş olan temalar bu aya çekilir.
async function yolHaritasinaIsle(ctx, bitenler, sonra) {
  const { api } = ctx;
  const [kazL, plan] = await Promise.all([api.kazanimlar({}), api.konuPlan().catch(() => [])]);
  const kaz = Object.fromEntries(kazL.map(k => [k.id, k]));
  const P = Object.fromEntries(plan.filter(p => p.ay).map(p => [konuAnahtari(p.ders, Number(p.sinif), p.konu), p.ay]));
  const ay = buAy(), temalar = new Map();
  for (const x of bitenler) for (const id of x.m.kaz || [x.m.id]) {
    const k = kaz[id]; if (!k) continue;
    const a = konuAnahtari(k.ders, Number(k.sinif), k.konu);
    if (!temalar.has(a)) temalar.set(a, { ders: k.ders, sinif: Number(k.sinif), konu: k.konu, ay: P[a] || null, konular: new Set() });
    temalar.get(a).konular.add(x.m.ad);
  }
  const l = [...temalar.values()].sort((a, b) => dersSira(a.ders) - dersSira(b.ders));
  const degisecek = l.filter(t => !t.ay || t.ay > ay), tamam = l.filter(t => t.ay && t.ay <= ay);
  pencere(`<h2>Yol haritasına işle</h2>
    <p class="small muted">Okulda biten konuların temaları ${esc(ayAdi(ay))} ya da öncesinde “işlendi” görünür. Ödev penceresindeki “İşlenen konular”, Kendin çalış ve program bunu kullanır. Öğrencilerin çoğunun “bitti” dediği konular sayılır; yol haritası tema tema tutulduğu için temanın bir konusu bitmişse tema işlendi olur.</p>
    ${degisecek.length ? `<p class="small ara-baslik"><b>Değişecek (${degisecek.length})</b></p><div class="tasks">${degisecek.map(t => `<div class="task"><div class="t"><b>${esc(dersAdi(t.ders))} ${t.sinif} · ${esc(t.konu)}</b><span class="small muted">${t.ay ? esc(ayAdi(t.ay)) : "ay yok"} → ${esc(ayAdi(ay))} · ${esc([...t.konular].join(", "))}</span></div></div>`).join("")}</div>` : `<p>Değişecek tema yok; hepsi zaten işlendi görünüyor.</p>`}
    ${tamam.length ? `<p class="small muted" style="margin-top:6px">Zaten işlendi: ${esc(tamam.map(t => `${dersAdi(t.ders)} · ${t.konu} (${ayAdi(t.ay, true)})`).join(", "))}</p>` : ""}
    <div class="row-gap sona"><button class="btn ghost" data-v>Vazgeç</button>${degisecek.length ? `<button class="btn" id="evet">${degisecek.length} temayı işle</button>` : ""}</div>`, (p, kapat) => {
    $$("[data-v]", p).forEach(b => b.onclick = kapat);
    const ev = $("#evet", p); if (ev) ev.onclick = async () => {
      ev.disabled = true;
      try { await api.konuPlanKaydet(degisecek.map(t => ({ ders: t.ders, sinif: t.sinif, konu: t.konu, ay }))); kapat(); toast(`${degisecek.length} tema yol haritasına işlendi.`); if (sonra) sonra(); }
      catch (err) { toast(err.message); ev.disabled = false; }
    };
  });
}
