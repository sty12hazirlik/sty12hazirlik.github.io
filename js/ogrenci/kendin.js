// Kendin çalış: öğrenci hocanın ödevi dışında kendine test açar. Ders → konu → zorluk → soru sayısı → (süre) → Başla.
// Test lib/testOlustur.js ile seçilir. Daha önce verilmiş/defterdeki, kaldırılmış ve hocanın yayınlanmamış
// ödev/denemelerindeki sorular sunucudan "alınamaz" listesiyle gelir (api.serbestYasak; sunucu açarken yeniden süzer).
// Test bir ödev satırıdır (plan.tur = "serbest"); çözme ekranı, süre, internetsiz çözüm, hatalı soru düğmesi,
// teslimde deftere düşme, rutin/Çalışmam sayımı ve kazanım analizi Ödevler'deki gibi işler.
import { simgeYazi } from "../core/simge.js";
import { esc, dersAdi, trTarih, bugun } from "../core/util.js";
import { toast, bos, pill, onayla } from "../core/ui.js";
import { yonlen, adres } from "../core/router.js";
import { kazanimBasarisi, ESIK } from "../core/net.js";
import { testOlustur, havuzGetir, SABLONLAR, OTO_SIRA, dersDagilimi } from "../lib/testOlustur.js";
import { paragrafKazanimi, PARAGRAF_AD } from "../lib/paragraf.js";
import { denemeVerisi, kazanimSozlugu, kazanimAdi } from "./ortak.js";
import { eskiProgram } from "../core/hedef.js";

// 12. sınıf (eski programla YKS 2027): bağlam temelli (Maarif tipi) sorular ve okul kazanımları gelmez;
// ÖSYM çıkmış soruları da gelmez, onlar "Çıkmış sınavlar"da tam deneme olarak çözülür.
const eskiUygun = s => !s.baglam && s.kaynak !== "osym-cikmis";

import { serbestMi } from "../lib/serbest.js";
export { serbestMi };
const ZORLUK = [["karisik", "Karışık"], ["kolay", "Kolay"], ["orta", "Orta"], ["zor", "Zor"]];
const ADET = [10, 20, 30];
const SURE = [[0, "Süresiz"], [15, "15 dk"], [30, "30 dk"], [45, "45 dk"]];
// Seçimler sayfa açık kaldıkça hatırlanır
const S = { ders: null, kaz: new Set(), zorluk: "karisik", adet: 20, sure: 0 };
// Deneme: kendin dersleri ve soru sayısını seçersin; her dersin sayısı ve konuları kendiliğinden (hocanın otomatik denemesi gibi)
const DN = { mod: "konu", sablon: "", dersler: [], toplam: 40, elle: null, kapsam: "islenen", sure: null };
const EN_COK = 160;

export async function kendinEkrani(el, params, ctx) {
  const { api, ben } = ctx;
  const [KZ, dv, gecmis, plan] = await Promise.all([kazanimSozlugu(api), denemeVerisi(api, ben.id).catch(() => null), api.serbestCalismalar({ ogrenci_id: ben.id }).catch(() => []), api.konuPlan().catch(() => [])]);
  if (!ctx.gecerli()) return;
  // Dersler: öğrencinin alanına göre (Sayısal: edebiyat/tarih/coğrafya AYT'si yok; EA: fen AYT'si yok); kazanımı olanlar
  const kazL = Object.values(KZ);
  const eski = eskiProgram(ben);
  const alanUygun = k => (!eski || k.sinav !== "OKUL") && (!k.alan || k.alan === "ortak" || !ben.alan || String(k.alan).split(/[,\s]+/).includes(ben.alan));
  const dersler = [...new Set(kazL.filter(alanUygun).map(k => k.ders))].filter(Boolean)
    .sort((a, b) => (DERS_SIRA[a] || 99) - (DERS_SIRA[b] || 99));
  if (!S.ders || !dersler.includes(S.ders)) S.ders = dersler[0] || null;
  const km = dv ? kazanimBasarisi(dv.denemeler, dv.cevaplar.filter(c => c.onayli), dv.ek) : {};
  // Yol haritası: bu aya kadar işlenen konular (ders|sınıf|konu)
  const ay = bugun().slice(0, 7) + "-01";
  const islenen = new Set(plan.filter(p => p.ay && p.ay <= ay).map(p => `${p.ders}|${Number(p.sinif)}|${p.konu}`));
  const ciz = () => cizEkran(el, ctx, { KZ, kazL, dersler, km, gecmis, alanUygun, islenen });
  ciz();
}
const DERS_SIRA = { tr: 1, mat: 2, geo: 3, fiz: 4, kim: 5, bio: 6, edb: 7, tar: 8, cog: 9, fel: 10, din: 11 };

function cizEkran(el, ctx, v) {
  const { KZ, kazL, dersler, km, gecmis } = v;
  const dersKaz = kazL.filter(k => k.ders === S.ders && v.alanUygun(k)).sort((a, b) => (a.sinav || "").localeCompare(b.sinav || "") || (a.sinif || 0) - (b.sinif || 0) || (a.sira || 0) - (b.sira || 0));
  // Sana önerilen: bu dersin zayıf kazanımları (en az 3 soru, %70 altı), en zayıf 3
  const oneri = dersKaz.filter(k => km[k.id] && km[k.id].soru >= ESIK.enAzSoru && km[k.id].oran < ESIK.iyi)
    .sort((a, b) => km[a.id].oran - km[b.id].oran).slice(0, 3);
  for (const id of [...S.kaz]) if (!KZ[id] || KZ[id].ders !== S.ders) S.kaz.delete(id);
  // Konu başlıkları: sınav/sınıf grubu
  const grupAd = k => k.sinav === "AYT" ? "AYT" : k.sinif ? `${k.sinif}. sınıf` : (k.sinav || "Konular");
  const gruplar = [];
  for (const k of dersKaz) { const g = grupAd(k); let x = gruplar.find(y => y.ad === g); if (!x) gruplar.push(x = { ad: g, l: [] }); x.l.push(k); }
  const acik = gecmis.filter(x => !x.teslim), biten = gecmis.filter(x => x.teslim).slice(0, 5);
  const chip = (ad, deger, secili, veri) => `<button type="button" class="chip" data-${veri}="${esc(deger)}" aria-pressed="${secili}">${esc(ad)}</button>`;
  const eski = eskiProgram(ctx.ben);
  el.innerHTML = `<div class="sayfa-baslik"><div class="row-gap">${eski ? "" : `<a class="btn ghost sm" href="${adres("odev")}">‹ Ödevler</a>`}<h1>Kendin çalış</h1></div></div>
    ${acik.length ? `<div class="panel"><h2>Yarım kalan testlerin</h2><div class="tasks">${acik.map(x => `<div class="task"><div class="t"><b>${esc(x.ad)}</b><span class="small muted">${x.soru} soru${x.sure_dk ? " · " + x.sure_dk + " dk" : ""} · ${esc(trTarih(x.tarih))}</span></div>
      <div class="row-gap"><button class="btn ghost sm" data-sil="${esc(x.odev_id)}">Vazgeç</button><a class="btn sm" href="${adres("odev", { id: x.odev_id })}">Devam et</a></div></div>`).join("")}</div></div>` : ""}
    <div class="chips" role="group" aria-label="Ne çözeceksin">${[["konu", "Konu testi"], ["deneme", "Deneme oluştur"]].map(([k, a]) => chip(a, k, DN.mod === k, "mod")).join("")}</div>
    ${DN.mod === "deneme" ? denemePaneli(ctx, v) : `<div class="panel kendin">
      <p class="small muted">Konunu seç, test hazırlansın. Çözdüğün soru tekrar gelmez, yanlışların deftere düşer.${eski ? ` Yeni model ve ÖSYM soruları burada yok; ÖSYM'yi <a href="${adres("cikmis")}">Çıkmış sınavlar</a>'da çöz.` : ""}</p>
      <h3>1. Ders</h3>
      <div class="chips" role="group" aria-label="Ders">${dersler.map(d => chip(dersAdi(d), d, d === S.ders, "ders")).join("")}</div>
      <h3>2. Konu <span class="small muted">${S.kaz.size ? `${S.kaz.size} konu seçili` : "bir ya da birkaç konu seç"}</span></h3>
      ${oneri.length ? `<button type="button" class="btn ghost sm" id="oneri">${simgeYazi("hedef")}Sana önerilen: zayıf konuların (${oneri.length})</button>
        <p class="small muted">${oneri.map(k => esc(kazanimAdi(k)) + ` <span class="muted">%${Math.round(km[k.id].oran * 100)}</span>`).join(" · ")}</p>` : ""}
      ${dersKaz.length ? gruplar.map(g => `<details${gruplar.length === 1 || g.l.some(k => S.kaz.has(k.id)) ? " open" : ""}><summary><b>${esc(g.ad)}</b> <span class="small muted">${g.l.filter(k => S.kaz.has(k.id)).length || ""}</span></summary>
        <div class="chips">${g.l.map(k => chip(kazanimAdi(k), k.id, S.kaz.has(k.id), "kaz")).join("")}</div></details>`).join("") : bos("Bu derste konu yok.")}
      <h3>3. Zorluk</h3>
      <div class="chips" role="group" aria-label="Zorluk">${ZORLUK.map(([k, a]) => chip(a, k, S.zorluk === k, "zor")).join("")}</div>
      <h3>4. Soru sayısı</h3>
      <div class="chips" role="group" aria-label="Soru sayısı">${ADET.map(n => chip(String(n), n, S.adet === n, "adet")).join("")}</div>
      <h3>5. Süre <span class="small muted">isteğe bağlı</span></h3>
      <div class="chips" role="group" aria-label="Süre">${SURE.map(([n, a]) => chip(a, n, S.sure === n, "sure")).join("")}</div>
      <div class="bar ust-12"><span class="small muted">${S.kaz.size ? `${S.adet} soru · ${ZORLUK.find(z => z[0] === S.zorluk)[1].toLocaleLowerCase("tr")}${S.sure ? " · " + S.sure + " dk" : ""}` : "Önce konu seç"}</span>
        <button class="btn" id="basla" ${S.kaz.size ? "" : "disabled"}>Başla</button></div>
    </div>`}
    ${biten.length ? `<div class="panel"><h2>Son çözdüklerin</h2><div class="tasks">${biten.map(x => `<a class="task" href="${adres("odev", { id: x.odev_id })}"><div class="t"><b>${esc(x.ad)}</b>
      <span class="small muted">${esc(trTarih(x.teslim))} · ${x.soru} soru</span><span class="small">${pill(`${x.dogru || 0} doğru · ${x.yanlis || 0} yanlış · ${x.bos || 0} boş`, (x.yanlis || 0) + (x.bos || 0) ? "a" : "g")}</span></div><span class="muted" aria-hidden="true">›</span></a>`).join("")}</div></div>` : ""}`;

  const yeniden = () => cizEkran(el, ctx, v);
  el.querySelectorAll("[data-mod]").forEach(b => b.onclick = () => { DN.mod = b.dataset.mod; yeniden(); });
  if (DN.mod === "deneme") { denemeOlaylari(el, ctx, v, yeniden); return; }
  el.querySelectorAll("[data-ders]").forEach(b => b.onclick = () => { if (S.ders !== b.dataset.ders) { S.ders = b.dataset.ders; S.kaz.clear(); } yeniden(); });
  el.querySelectorAll("[data-kaz]").forEach(b => b.onclick = () => {
    const id = b.dataset.kaz; if (S.kaz.has(id)) S.kaz.delete(id); else S.kaz.add(id);
    yeniden();
  });
  el.querySelector("#oneri")?.addEventListener("click", () => { S.kaz = new Set(oneri.map(k => k.id)); yeniden(); });
  el.querySelectorAll("[data-zor]").forEach(b => b.onclick = () => { S.zorluk = b.dataset.zor; yeniden(); });
  el.querySelectorAll("[data-adet]").forEach(b => b.onclick = () => { S.adet = +b.dataset.adet; yeniden(); });
  el.querySelectorAll("[data-sure]").forEach(b => b.onclick = () => { S.sure = +b.dataset.sure; yeniden(); });
  silOlaylari(el, ctx, v, yeniden);
  el.querySelector("#basla").onclick = e => basla(e.target, ctx, KZ);
}

function silOlaylari(el, ctx, v, yeniden) {
  el.querySelectorAll("[data-sil]").forEach(b => b.onclick = async () => {
    if (!await onayla("Bu test silinsin mi? İşaretlerin de silinir.", "Evet, sil", "Vazgeç")) return;
    try { await ctx.api.serbestTestSil(b.dataset.sil); v.gecmis = v.gecmis.filter(x => x.odev_id !== b.dataset.sil); toast("Test silindi."); yeniden(); }
    catch (e) { toast(e.message); }
  });
}

async function basla(b, ctx, KZ) {
  const { api } = ctx;
  if (!navigator.onLine) { toast("Test hazırlamak için internet gerekir. Hazırlanan testi sonra internetsiz çözebilirsin.", 4500); return; }
  b.disabled = true; b.textContent = "Hazırlanıyor…";
  try {
    const kazanimlar = [...S.kaz].map(id => KZ[id]).filter(Boolean);
    const havuz = (await havuzGetir(api, kazanimlar)).filter(s => !eskiProgram(ctx.ben) || eskiUygun(s));
    const yasak = new Set(havuz.length ? await api.serbestYasak(havuz.map(s => s.id)) : []);
    const t = await testOlustur(api, { kazanimlar, zorluk: S.zorluk, adet: S.adet, haric: yasak, havuz });
    if (!t.sorular.length) { toast("Bu konularda sana uygun yeni soru kalmadı. Başka konu seç.", 4500); b.disabled = false; b.textContent = "Başla"; return; }
    const paragraf = kazanimlar.some(paragrafKazanimi);
    const konu = kazanimlar.length === 1 ? kazanimAdi(kazanimlar[0]) : `${kazanimlar.length} konu`;
    const ad = `Kendin çalış · ${paragraf ? PARAGRAF_AD : dersAdi(S.ders)} · ${konu}`;
    const id = await api.serbestTestBaslat({ ad, soru_idler: t.sorular.map(s => s.id), sure_dk: S.sure || null,
      plan: { ders: S.ders, kazanimlar: kazanimlar.map(k => k.id), zorluk: S.zorluk } });
    if (t.eksik > 0) toast(`${t.sorular.length} yeni soru bulundu; test ${t.sorular.length} soruluk.`, 4000);
    if (ctx.gecerli()) yonlen("odev", { id: typeof id === "object" && id ? id.id || id : id });
  } catch (e) {
    toast(e.message || "Test hazırlanamadı.", 4500);
    b.disabled = false; b.textContent = "Başla";
  }
}

// ---------- Deneme oluştur ----------
// Öğrencinin kalıpları: TYT ve kendi alanının AYT'si (alan yoksa ikisi de)
const kaliplar = ben => ["tyt", ...(ben.alan === "SAY" ? ["ayt-say"] : ben.alan === "EA" ? ["ayt-ea"] : ["ayt-say", "ayt-ea"])];
const dnDagilim = v => {
  const ds = OTO_SIRA.filter(d => DN.dersler.includes(d) && v.dersler.includes(d));
  if (DN.elle) return Object.fromEntries(ds.map(d => [d, Math.max(0, Number(DN.elle[d]) || 0)]));
  return dersDagilimi(ds, DN.toplam, DN.sablon);
};
// Bir dersin konuları: işlenenler (yoksa bütün konular) ya da bütün konular; kendi sınıfına kadar
function dnKonular(ctx, v, d) {
  const sinif = Number(ctx.ben.sinif) || 12;
  const l = v.kazL.filter(k => k.ders === d && v.alanUygun(k) && (!k.sinif || Number(k.sinif) <= sinif));
  const isl = l.filter(k => v.islenen.has(`${k.ders}|${Number(k.sinif)}|${k.konu}`));
  const islenenYok = DN.kapsam === "islenen" && !isl.length && l.length > 0;
  return { l: DN.kapsam === "islenen" && isl.length ? isl : l, islenenYok };
}
// Önerilen süre: kalıpta soru başına kalıbın süresi; serbestte soru başına 1,5 dk (5'e yuvarlı)
const onerilenSure = (top) => {
  const s = SABLONLAR[DN.sablon], n = Object.values(s ? s.d : {}).reduce((a, b) => a + b, 0);
  const dk = s && n ? s.sure * top / n : top * 1.5;
  return Math.max(10, Math.min(300, Math.round(dk / 5) * 5));
};

function denemePaneli(ctx, v) {
  const chip = (ad, deger, secili, veri) => `<button type="button" class="chip" data-${veri}="${esc(deger)}" aria-pressed="${secili}">${esc(ad)}</button>`;
  const dg = dnDagilim(v), ds = Object.keys(dg), top = Object.values(dg).reduce((a, b) => a + b, 0);
  const oner = onerilenSure(top || DN.toplam), sure = DN.sure == null ? oner : DN.sure;
  return `<div class="panel kendin">
    <p class="small muted">Dersleri ve soru sayısını seç; her dersten kaç soru geleceği ve konular kendiliğinden ayarlanır. Çözdüğün soru tekrar gelmez, yanlışların deftere düşer.</p>
    <h3>1. Kalıp</h3>
    <div class="chips" role="group" aria-label="Kalıp">${[...kaliplar(ctx.ben).map(k => [k, SABLONLAR[k].ad]), ["", "Serbest"]].map(([k, a]) => chip(a, k, DN.sablon === k, "kalip")).join("")}</div>
    <h3>2. Dersler</h3>
    <div class="chips" role="group" aria-label="Dersler">${v.dersler.map(d => chip(dersAdi(d), d, DN.dersler.includes(d), "dders")).join("")}</div>
    <h3>3. Soru sayısı <span class="small muted">en çok ${EN_COK}</span></h3>
    <div class="row-gap"><div class="chips" role="group" aria-label="Toplam soru">${[20, 40, 80, 120].map(n => chip(String(n), n, !DN.elle && DN.toplam === n, "dtop")).join("")}</div>
      <input type="number" id="dTop" class="tp-adet" min="1" max="${EN_COK}" inputmode="numeric" value="${top || DN.toplam}" aria-label="Toplam soru"></div>
    ${ds.length ? `<div class="tasks">${ds.map(d => { const k = dnKonular(ctx, v, d); return `<div class="task"><div class="t"><b>${esc(dersAdi(d))}</b><span class="small muted">${k.islenenYok ? "işlenen konu yok, bütün konulardan" : DN.kapsam === "islenen" ? "işlenen konulardan" : "bütün konulardan"}</span></div>
      <input type="number" class="tp-adet" min="0" max="80" inputmode="numeric" data-dsay="${d}" value="${dg[d]}" aria-label="${esc(dersAdi(d))} soru sayısı"></div>`; }).join("")}</div>
      <p class="small muted">Sayıları istersen değiştir.</p>` : `<p class="small muted">Ders seç.</p>`}
    <h3>4. Konular</h3>
    <div class="chips" role="group" aria-label="Konular">${[["islenen", "İşlenen konulardan"], ["tum", "Bütün konulardan"]].map(([k, a]) => chip(a, k, DN.kapsam === k, "kapsam")).join("")}</div>
    <h3>5. Zorluk</h3>
    <div class="chips" role="group" aria-label="Zorluk">${ZORLUK.map(([k, a]) => chip(a, k, S.zorluk === k, "zor")).join("")}</div>
    <h3>6. Süre</h3>
    <div class="row-gap"><div class="chips" role="group" aria-label="Süre">${chip("Süresiz", 0, sure === 0, "dsure")}${chip(`${oner} dk (önerilen)`, oner, sure === oner && DN.sure == null, "dsure")}</div>
      <input type="number" id="dSure" class="tp-adet" min="0" max="300" step="5" inputmode="numeric" value="${sure}" aria-label="Süre (dakika)"></div>
    <div class="bar ust-12"><span class="small muted">${top ? `${top} soru · ${ds.length} ders${sure ? " · " + sure + " dk" : ""}` : "Önce ders seç"}</span>
      <button class="btn" id="dBasla" ${top ? "" : "disabled"}>Denemeyi başlat</button></div>
  </div>`;
}

function denemeOlaylari(el, ctx, v, yeniden) {
  const q = s => el.querySelectorAll(s);
  q("[data-kalip]").forEach(b => b.onclick = () => {
    DN.sablon = b.dataset.kalip; DN.elle = null; DN.sure = null;
    const s = SABLONLAR[DN.sablon];
    if (s) { DN.dersler = Object.keys(s.d).filter(d => v.dersler.includes(d)); DN.toplam = Object.values(s.d).reduce((a, x) => a + x, 0); }
    yeniden();
  });
  q("[data-dders]").forEach(b => b.onclick = () => {
    const d = b.dataset.dders; DN.dersler = DN.dersler.includes(d) ? DN.dersler.filter(x => x !== d) : [...DN.dersler, d]; DN.elle = null; yeniden();
  });
  q("[data-dtop]").forEach(b => b.onclick = () => { DN.toplam = +b.dataset.dtop; DN.elle = null; yeniden(); });
  const tp = el.querySelector("#dTop"); if (tp) tp.onchange = () => { DN.toplam = Math.max(1, Math.min(EN_COK, parseInt(tp.value, 10) || 40)); DN.elle = null; yeniden(); };
  q("[data-dsay]").forEach(i => i.onchange = () => {
    const dg = dnDagilim(v); dg[i.dataset.dsay] = Math.max(0, Math.min(80, parseInt(i.value, 10) || 0));
    const top = Object.values(dg).reduce((a, x) => a + x, 0);
    if (top > EN_COK) { toast(`Bir denemede en çok ${EN_COK} soru olur.`); yeniden(); return; }
    DN.elle = dg; DN.toplam = Math.max(1, top); yeniden();
  });
  q("[data-kapsam]").forEach(b => b.onclick = () => { DN.kapsam = b.dataset.kapsam; yeniden(); });
  q("[data-zor]").forEach(b => b.onclick = () => { S.zorluk = b.dataset.zor; yeniden(); });
  q("[data-dsure]").forEach(b => b.onclick = () => { DN.sure = +b.dataset.dsure === 0 ? 0 : null; yeniden(); });
  const su = el.querySelector("#dSure"); if (su) su.onchange = () => { DN.sure = Math.max(0, Math.min(300, parseInt(su.value, 10) || 0)); yeniden(); };
  silOlaylari(el, ctx, v, yeniden);
  const bt = el.querySelector("#dBasla"); if (bt) bt.onclick = () => denemeBaslat(bt, ctx, v);
}

async function denemeBaslat(b, ctx, v) {
  const { api } = ctx;
  if (!navigator.onLine) { toast("Deneme hazırlamak için internet gerekir. Hazırlanan denemeyi sonra internetsiz çözebilirsin.", 4500); return; }
  const dg = dnDagilim(v), ds = OTO_SIRA.filter(d => dg[d] > 0);
  const top = ds.reduce((a, d) => a + dg[d], 0);
  if (!top) { toast("Ders ve soru sayısı seç."); return; }
  if (top > EN_COK) { toast(`Bir denemede en çok ${EN_COK} soru olur.`); return; }
  b.disabled = true; b.textContent = "Hazırlanıyor…";
  try {
    const eski = eskiProgram(ctx.ben), secilen = [], bolumler = [], eksik = [];
    for (const d of ds) {
      const kazanimlar = dnKonular(ctx, v, d).l;
      if (!kazanimlar.length) { eksik.push(`${dersAdi(d)} 0/${dg[d]}`); continue; }
      const havuz = (await havuzGetir(api, kazanimlar)).filter(s => !eski || eskiUygun(s));
      const yasak = new Set(havuz.length ? await api.serbestYasak(havuz.map(s => s.id)) : []);
      for (const s of secilen) yasak.add(s.id);
      const t = await testOlustur(api, { kazanimlar, zorluk: S.zorluk, adet: dg[d], haric: yasak, havuz });
      if (t.sorular.length) { secilen.push(...t.sorular); bolumler.push({ ad: dersAdi(d), soru_idler: t.sorular.map(s => s.id), adet: t.sorular.length }); }
      if (t.sorular.length < dg[d]) eksik.push(`${dersAdi(d)} ${t.sorular.length}/${dg[d]}`);
    }
    if (!secilen.length) { toast("Bu derslerde sana uygun yeni soru kalmadı. Başka ders seç.", 4500); b.disabled = false; b.textContent = "Denemeyi başlat"; return; }
    const sure = DN.sure == null ? onerilenSure(secilen.length) : DN.sure;
    const kalip = SABLONLAR[DN.sablon];
    const ad = `Kendi denemem · ${kalip ? kalip.ad : ds.map(d => dersAdi(d)).join(" + ").slice(0, 60)} · ${trTarih(bugun())}`;
    const id = await api.serbestTestBaslat({ ad, soru_idler: secilen.map(s => s.id), sure_dk: sure || null,
      plan: { deneme: true, oto: { sablon: DN.sablon || null, kapsam: DN.kapsam }, dersler: ds, zorluk: S.zorluk, ...(bolumler.length > 1 ? { bolumler } : {}) } });
    if (eksik.length) toast(`Bankada yetmeyen dersler: ${eksik.join(", ")}. Deneme ${secilen.length} soruluk.`, 5000);
    if (ctx.gecerli()) yonlen("odev", { id: typeof id === "object" && id ? id.id || id : id });
  } catch (e) {
    toast(e.message || "Deneme hazırlanamadı.", 4500);
    b.disabled = false; b.textContent = "Denemeyi başlat";
  }
}
