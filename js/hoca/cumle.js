// Ödev ya da deneme ver (12h-v79, hocanın seçtiği tasarım): hazır bir cümle gelir, değişecek yere dokunulur.
//   "Proje grubuna Pazar günü TYT denemesi verilsin. Fen olmasın. Sorular işlenen konulardan gelsin, kâğıtta optik formla çözülsün."
// Cümle yalnız seçimdir; soru seçme, önizleme ve verme hoca/odev.js testPenceresi'ndedir (on.hazir + on.onizle).
// Adres: #/olustur?tur=odev|deneme&ogr=<öğrenci id>&ders=<ders>
import { hocaOdevleri } from "../lib/serbest.js";
import { esc, bugun, gunEkle, trTarih, gunAdi, dersAdi, DERSLER } from "../core/util.js";
import { kazanimBasarisi, ESIK } from "../core/net.js";
import { toast, $, $$ } from "../core/ui.js";
import { SABLONLAR, dersDagilimi, kalipSuresi } from "../lib/testOlustur.js";
import { otoAyar } from "../lib/zamanliSecim.js";
import { sinifVerisi, gruplariGetir, sinifOdeviAlir, ogrenciSinifEtiketi } from "./ortak.js";
import { konuGruplari, konuAnahtari, buAy } from "./yol.js";
import { testPenceresi, aliciSec, sonrakiPazar } from "./odev.js";

const TURLER = [["tyt", "TYT denemesi"], ["yarim", "yarım TYT denemesi"], ["ayt-say", "AYT Sayısal denemesi"], ["ayt-ea", "AYT Eşit Ağırlık denemesi"], ["odev", "ödev"]];
const COZUM = [["optik", "kâğıtta optik formla", "Kitapçığı ve optik formu basarsınız, formları telefonla okutursunuz."],
  ["kagit", "kâğıtta, cevaplar telefondan girilerek", "Kitapçığı basarsınız, öğrenci şıklarını telefondan işaretler."],
  ["telefon", "telefonda süreli", "Öğrenci soruları telefonda görür, süre telefonda işler."]];
const ZOR = [["kolay", "kolay"], ["orta", "orta"], ["zor", "zor"], ["karisik", "karışık"]];
const KAPSAM = [["islenen", "işlenen konulardan"], ["tum", "bütün konulardan"]];

let C = null; // seçimler; sayfadan çıkıp dönünce kalır
const yeniC = (tur = "tyt") => ({ tur, kime: "", sinifK: "11", ogr: new Set(), zaman: tur === "odev" ? "bugun" : "pazar", tarih: "", cikan: new Set(), kapsam: "islenen", konu: "", cozum: "optik", dersler: ["mat"], adet: 20, zorluk: "karisik", son: "", acik: "" });

const ve = l => l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + " ve " + l[l.length - 1];
// "Emre" → "Emre'ye", "Burak" → "Burak'a"
function yonelme(ad) {
  const s = ad.toLocaleLowerCase("tr"), u = [...s].filter(h => "aıoueiöü".includes(h)).pop() || "e", unlu = "aıoueiöü".includes(s.slice(-1));
  return `${ad}'${unlu ? "y" : ""}${"aıou".includes(u) ? "a" : "e"}`;
}

export async function cumleCiz(kap, params, ctx) {
  const { api } = ctx;
  const [V, kazL, plan, odevler, denemeler, gruplar, takvimOto] = await Promise.all([sinifVerisi(api), api.kazanimlar({}), api.konuPlan().catch(() => []),
    api.odevler().then(hocaOdevleri).catch(() => []), api.denemeler().catch(() => []), gruplariGetir(api), api.ayar("takvim_oto").catch(() => null)]);
  if (!ctx.gecerli()) return;
  const siniflar = [...new Set(V.ogrenciler.filter(sinifOdeviAlir).map(o => Number(o.sinif)).filter(Boolean))].sort((a, b) => a - b);
  const proje = gruplar.find(g => /proje/i.test(g.ad)) || gruplar[0] || null;
  if (params.tur || params.ogr || !C) {
    C = yeniC(params.tur === "odev" ? "odev" : "tyt");
    if (params.ders && DERSLER[params.ders]) C.dersler = [params.ders];
    if (params.ogr && V.ogrenciler.some(o => o.id === params.ogr)) { C.kime = "sec"; C.ogr = new Set([params.ogr]); }
  }
  if (!C.kime || (C.kime.startsWith("g:") && !gruplar.some(g => "g:" + g.id === C.kime))) C.kime = proje ? "g:" + proje.id : "hepsi";
  if (!siniflar.includes(Number(C.sinifK))) C.sinifK = siniflar.length ? String(siniflar.includes(11) ? 11 : siniflar[0]) : "hepsi";

  const kaz = Object.fromEntries(kazL.map(k => [k.id, k]));
  const ustSinif = Math.max(11, ...siniflar);
  const ay = buAy(), planMap = Object.fromEntries(plan.filter(p => p.ay).map(p => [konuAnahtari(p.ders, Number(p.sinif), p.konu), p.ay]));
  const konular = konuGruplari(kazL.filter(k => DERSLER[k.ders])).filter(g => g.sinif <= ustSinif);
  const islendi = g => !!planMap[g.a] && planMap[g.a] <= ay;

  const deneme = () => C.tur !== "odev";
  const sablon = () => C.tur === "yarim" ? "tyt" : C.tur;
  const testler = () => SABLONLAR[sablon()].testler;
  const alicilar = () => aliciSec({ kime: C.kime, sinifK: C.sinifK, ogr: C.ogr }, V.ogrenciler, gruplar);
  const gun = () => C.zaman === "bugun" ? bugun() : C.zaman === "pazar" ? sonrakiPazar() : C.tarih;
  // Ders → soru sayısı: kalıbın ÖSYM sayıları; çıkarılan testler düşer, yarımda ikiye bölünür
  const dagilim = () => {
    if (!deneme()) return dersDagilimi(C.dersler, C.adet, "");
    const s = SABLONLAR[sablon()], ds = testler().filter((_, i) => !C.cikan.has(i)).flatMap(x => x[1]);
    const tam = ds.reduce((a, d) => a + s.d[d], 0);
    return ds.length ? dersDagilimi(ds, C.tur === "yarim" ? Math.round(tam / 2) : tam, sablon()) : {};
  };

  // ---- Cümlenin parçaları ----
  const kimeAd = () => {
    if (C.kime === "SAY") return "Sayısal öğrencilerine";
    if (C.kime === "EA") return "Eşit Ağırlık öğrencilerine";
    if (C.kime === "sec") { const l = V.ogrenciler.filter(o => C.ogr.has(o.id)); return !l.length ? "Seçeceğim öğrencilere" : l.length === 1 ? yonelme(l[0].ad) : `${l.length} öğrenciye`; }
    if (C.kime.startsWith("g:")) { const g = gruplar.find(x => "g:" + x.id === C.kime); return /proje/i.test(g.ad) ? "Proje grubuna" : `“${g.ad}” grubuna`; }
    return C.sinifK === "hepsi" ? "Bütün sınıfa" : `${C.sinifK}. sınıfa`;
  };
  const zamanAd = () => C.zaman === "bugun" ? "bugün" : C.zaman === "pazar" ? "Pazar günü" : C.tarih ? `${trTarih(C.tarih)} ${gunAdi(C.tarih)} günü` : "seçeceğim gün";
  const testAd = () => {
    const l = testler(), cik = l.filter((_, i) => C.cikan.has(i)).map(x => x[2]), kal = l.filter((_, i) => !C.cikan.has(i)).map(x => x[2]);
    return !cik.length ? "Bütün dersler olsun." : !kal.length ? "Ders seçin." : kal.length === 1 ? `Yalnız ${kal[0]} olsun.` : `${ve(cik)} olmasın.`;
  };
  const konuG = () => konular.find(g => g.a === C.konu);
  const kapsamAd = () => C.kapsam === "zayif" ? "zayıf oldukları konulardan" : C.kapsam === "konu" ? (konuG() ? `“${konuG().konu}” konusundan` : "seçeceğim konudan") : KAPSAM.find(x => x[0] === C.kapsam)[1];
  const sonAd = () => C.son ? `Son gün ${trTarih(C.son)}.` : "Son gün olmasın.";
  const bosluk = (k, metin) => `<button type="button" class="cumle-yer" data-yer="${k}" aria-expanded="${C.acik === k}">${esc(metin)}</button>`;
  const cumle = () => deneme()
    ? `${bosluk("kime", kimeAd())} ${bosluk("zaman", zamanAd())} ${bosluk("tur", TURLER.find(x => x[0] === C.tur)[1])} verilsin. ${bosluk("testler", testAd())} Sorular ${bosluk("kapsam", kapsamAd())} gelsin, ${bosluk("cozum", COZUM.find(x => x[0] === C.cozum)[1])} çözülsün.`
    : `${bosluk("kime", kimeAd())} ${bosluk("zaman", zamanAd())} ${bosluk("dersler", C.dersler.length ? C.dersler.length > 3 ? `${C.dersler.length} dersten` : ve(C.dersler.map(dersAdi)) : "ders seçin")} ${bosluk("tur", C.tur === "odev" ? "ödevi" : "")} verilsin. ${bosluk("adet", `${C.adet} soru`)} olsun, ${bosluk("kapsam", kapsamAd())} gelsin, zorluğu ${bosluk("zorluk", ZOR.find(x => x[0] === C.zorluk)[1])} olsun. ${bosluk("son", sonAd())}`;

  // ---- Dokununca açılan kutu ----
  const sec = (alan, l, secili) => `<div class="cumle-secenek">${l.map(([k, a, acik]) => `<button type="button" class="chip" data-sec="${alan}" data-deger="${esc(k)}" aria-pressed="${k === secili}"${acik ? ` title="${esc(acik)}"` : ""}>${esc(a)}</button>`).join("")}</div>`;
  const kutu = () => {
    const k = C.acik;
    if (k === "kime") return `<p>Kime verilsin?</p>${sec("kime", [...gruplar.map(g => ["g:" + g.id, /proje/i.test(g.ad) ? "Proje grubu" : g.ad]), ...siniflar.map(s => ["s:" + s, `${s}. sınıf`]), ...(siniflar.length > 1 ? [["s:hepsi", "Bütün sınıf"]] : []), ["SAY", "Sayısal"], ["EA", "Eşit Ağırlık"], ["sec", "Öğrenci seç"]], C.kime === "hepsi" ? "s:" + C.sinifK : C.kime)}
      ${C.kime === "sec" ? `<div class="ogr-sec">${V.ogrenciler.map(o => `<label class="row-gap"><input type="checkbox" data-cogr="${esc(o.id)}" ${C.ogr.has(o.id) ? "checked" : ""}> ${esc(o.ad)} <span class="muted small">(${ogrenciSinifEtiketi(o)})</span></label>`).join("")}</div>` : ""}`;
    if (k === "zaman") return `<p>Ne zaman açılsın?</p>${sec("zaman", [["bugun", "Bugün"], ["pazar", `Pazar günü (${trTarih(sonrakiPazar())})`], ["tarih", "Başka gün"]], C.zaman)}
      ${C.zaman === "tarih" ? `<label class="f dar-alan">Gün<input type="date" id="cTarih" min="${gunEkle(bugun(), 1)}" value="${esc(C.tarih)}"></label>` : ""}`;
    if (k === "tur") return `<p>Ne verilsin?</p>${sec("tur", TURLER.map(([a, b]) => [a, b[0].toLocaleUpperCase("tr") + b.slice(1)]), C.tur)}`;
    if (k === "testler") { const dg = dagilim(); return `<p>Çıkarmak ya da eklemek için dokunun.</p><div class="cumle-secenek">${testler().map(([, ds, ad], i) => {
      const var_ = !C.cikan.has(i), n = ds.reduce((a, d) => a + (dg[d] || 0), 0);
      return `<button type="button" class="chip" data-test="${i}" aria-pressed="${var_}">${var_ ? "✓ " : ""}${esc(ad)}${var_ ? ` ${n}` : ""}</button>`; }).join("")}</div>`; }
    if (k === "dersler") return `<p>Hangi ders? Birden çok seçilebilir.</p><div class="cumle-secenek">${Object.entries(DERSLER).map(([d, v]) => `<button type="button" class="chip" data-cders="${d}" aria-pressed="${C.dersler.includes(d)}">${C.dersler.includes(d) ? "✓ " : ""}${esc(v.ad)}</button>`).join("")}</div>`;
    if (k === "adet") return `<p>Kaç soru?</p>${sec("adet", [10, 15, 20, 30, 40].map(n => [String(n), String(n)]), String(C.adet))}<label class="f dar-alan">Başka sayı<input type="number" id="cAdet" min="1" max="120" inputmode="numeric" value="${C.adet}"></label>`;
    if (k === "zorluk") return `<p>Zorluk</p>${sec("zorluk", ZOR.map(([a, b]) => [a, b[0].toLocaleUpperCase("tr") + b.slice(1)]), C.zorluk)}`;
    if (k === "cozum") return `<p>Nasıl çözülsün?</p>${sec("cozum", COZUM.map(([a, b]) => [a, b[0].toLocaleUpperCase("tr") + b.slice(1)]), C.cozum)}<p class="small">${esc(COZUM.find(x => x[0] === C.cozum)[2])}</p>`;
    if (k === "son") return `<p>Son teslim günü</p><div class="cumle-secenek"><button type="button" class="chip" data-son="" aria-pressed="${!C.son}">Olmasın</button></div><label class="f dar-alan">Gün<input type="date" id="cSon" min="${gun() || bugun()}" value="${esc(C.son)}"></label>`;
    if (k === "kapsam") {
      const l = konular.filter(g => C.dersler.includes(g.ders));
      return `<p>Sorular hangi konulardan gelsin?</p>${sec("kapsam", [["islenen", "İşlenen konular"], ["tum", "Bütün konular"], ...(deneme() ? [] : [["zayif", "Zayıf oldukları konular"], ["konu", "Tek konu"]])], C.kapsam)}
      ${C.kapsam === "konu" && !deneme() ? `<label class="f">Konu<select id="cKonu"><option value="">Seçin</option>${C.dersler.map(d => `<optgroup label="${esc(dersAdi(d))}">${l.filter(g => g.ders === d).map(g => `<option value="${esc(g.a)}" ${g.a === C.konu ? "selected" : ""}>${g.sinif}. sınıf · ${esc(g.konu)}${islendi(g) ? " · işlendi" : ""}</option>`).join("")}</optgroup>`).join("")}</select></label>` : ""}
      ${C.kapsam === "islenen" ? `<p class="small">İşlenenler yol haritasından bilinir. Yol haritasında işlenen konusu olmayan derste bütün konulara bakılır.</p>` : ""}`;
    }
    return "";
  };

  // Seçilen gün için uyarı: o gün başka deneme varsa ya da takvim kendiliğinden verecekse
  const uyari = () => {
    if (!deneme()) return "";
    const g = gun(); if (!g) return "";
    const v = odevler.find(o => o.tur === "deneme" && o.durum !== "taslak" && o.baslangic === g) || denemeler.find(d => d.durum !== "taslak" && d.tarih === g);
    if (v) return `${trTarih(g)} için zaten bir deneme var: ${v.ad}.`;
    if (C.zaman === "pazar" && otoAyar("takvim_oto", takvimOto).acik) return "Pazar denemesi takvimi açık: aynı Pazar için kendiliğinden ikinci bir deneme gelebilir (Diğer → Ayarlar).";
    return "";
  };

  // ---- Pencereye giden seçimler ----
  const hazirla = async () => {
    const dg = dagilim(), top = Object.values(dg).reduce((a, b) => a + b, 0);
    const ortak = { kime: C.kime, sinifK: C.sinifK, ogr: new Set(C.ogr), zaman: C.zaman === "bugun" ? "simdi" : "tarih", tarih: C.zaman === "bugun" ? "" : gun(), takvim: false, tumSinif: false, elle: null, elleK: null };
    if (deneme()) return { ...ortak, tur: "deneme", oto: true, kalipli: true, sablon: sablon(), dersler: Object.keys(dg), adet: top, sure: kalipSuresi(sablon(), top), kapsam: C.kapsam, cozum: C.cozum, zorluk: "karisik", son: "" };
    const o = { ...ortak, tur: "odev", oto: true, kalipli: false, sablon: "", dersler: [...C.dersler], adet: C.adet, kapsam: "islenen", zorluk: C.zorluk, son: C.son };
    if (C.kapsam === "tum") o.kapsam = "tum";
    if (C.kapsam === "konu") {
      if (!konuG()) throw new Error("Konuyu seçin.");
      Object.assign(o, { oto: false, dersler: [konuG().ders], secili: new Set(konuG().ids) });
    }
    if (C.kapsam === "zayif") {
      const W = await sinifVerisi(api, ["denemeler", "cevaplar", "ek"]), ids = new Set(alicilar().map(x => x.id));
      const kb = kazanimBasarisi(W.denemeler, W.cevaplar.filter(c => c.onayli !== false && ids.has(c.ogrenci_id)), W.ek.filter(x => ids.has(x.ogrenci_id)));
      const z = Object.entries(kb).filter(([k, r]) => r.soru >= ESIK.enAzSoru && r.oran < ESIK.iyi && kaz[k] && C.dersler.includes(kaz[k].ders)).map(([k]) => k);
      if (!z.length) throw new Error("Bu derste zayıf konu bulunamadı (yeterli sonuç yok). “İşlenen konular”ı seçin.");
      Object.assign(o, { oto: false, dersler: [...new Set(z.map(k => kaz[k].ders))], secili: new Set(z) });
    }
    return o;
  };

  const ciz = () => {
    const dg = dagilim(), top = Object.values(dg).reduce((a, b) => a + b, 0), n = alicilar().length, u = uyari(), tr = deneme() && sablon() === "tyt" && dg.tr;
    kap.innerHTML = `<div class="panel cumle">
      <p class="muted">Cümle hazır gelir. Değiştirmek istediğiniz yere dokunun.</p>
      <p class="cumle-metin">${cumle()}</p>
      ${C.acik && kutu() ? `<div class="cumle-kutu" role="group">${kutu()}</div>` : ""}
      ${u ? `<p class="cumle-uyari" role="status">${esc(u)}</p>` : ""}
      <div class="cumle-alt"><div><b>${top} soru${deneme() ? ` · ${kalipSuresi(sablon(), top)} dakika` : ""} · ${n} öğrenci</b>
        <span class="muted">${tr ? `Türkçe ${dg.tr} sorunun yaklaşık ${Math.round(dg.tr * 25 / 40)} tanesi paragraf; konular ÖSYM oranında.` : "Sorular bankadan seçilir, daha önce verilenler gelmez."}</span></div>
        <div class="cumle-is"><button type="button" class="btn ghost" id="cAyrinti">Ayrıntılı ayar</button><button type="button" class="btn buyuk-btn" id="cGor">Soruları gör</button></div></div>
      <p class="small muted">Önce sorular açılır; siz onaylamadan kimseye bir şey gitmez.</p></div>`;
    $$("[data-yer]", kap).forEach(b => b.onclick = () => { const y = b.dataset.yer; C.acik = C.acik === y ? "" : y; ciz(); const x = $(`[data-yer="${y}"]`, kap); if (x) x.focus({ preventScroll: true }); });
    $$("[data-sec]", kap).forEach(b => b.onclick = () => {
      const a = b.dataset.sec, d = b.dataset.deger;
      if (a === "kime") { if (d.startsWith("s:")) { C.kime = "hepsi"; C.sinifK = d.slice(2); } else C.kime = d; }
      else if (a === "adet") C.adet = Number(d);
      else if (a === "tur") {
        const once = deneme(); C.tur = d; C.cikan = new Set();
        if (once !== deneme()) { C.zaman = deneme() ? "pazar" : "bugun"; if (deneme() && !["islenen", "tum"].includes(C.kapsam)) C.kapsam = "islenen"; }
      } else C[a] = d;
      ciz(); const x = $(`[data-sec="${a}"][data-deger="${CSS.escape(d)}"]`, kap); if (x) x.focus({ preventScroll: true });
    });
    $$("[data-test]", kap).forEach(b => b.onclick = () => { const i = +b.dataset.test; C.cikan.has(i) ? C.cikan.delete(i) : C.cikan.add(i); ciz(); });
    $$("[data-cders]", kap).forEach(b => b.onclick = () => { const d = b.dataset.cders; C.dersler = C.dersler.includes(d) ? C.dersler.filter(x => x !== d) : [...C.dersler, d]; if (konuG() && !C.dersler.includes(konuG().ders)) C.konu = ""; ciz(); });
    $$("[data-cogr]", kap).forEach(c => c.onchange = () => { c.checked ? C.ogr.add(c.dataset.cogr) : C.ogr.delete(c.dataset.cogr); const y = $(".ogr-sec", kap).scrollTop; ciz(); $(".ogr-sec", kap).scrollTop = y; });
    const bagla = (id, f) => { const i = $(id, kap); if (i) i.onchange = () => { f(i.value); ciz(); }; };
    bagla("#cTarih", v => { C.tarih = v; }); bagla("#cSon", v => { C.son = v; }); bagla("#cKonu", v => { C.konu = v; });
    bagla("#cAdet", v => { C.adet = Math.max(1, Math.min(120, parseInt(v, 10) || 20)); });
    const sb = $("[data-son]", kap); if (sb) sb.onclick = () => { C.son = ""; ciz(); };
    const git = onizle => async () => {
      if (!top) { toast("Ders seçin."); return; }
      if (onizle && !n) { toast("En az bir öğrenci seçin."); return; }
      if (C.zaman === "tarih" && !C.tarih) { C.acik = "zaman"; ciz(); toast("Günü seçin."); return; }
      const bt = [$("#cGor", kap), $("#cAyrinti", kap)]; bt.forEach(b => { b.disabled = true; });
      try { const hazir = await hazirla(); await testPenceresi(ctx, { tur: hazir.tur, hazir, onizle }); } catch (err) { toast(err.message, 4000); }
      bt.forEach(b => { b.disabled = false; });
    };
    $("#cGor", kap).onclick = git(true);
    $("#cAyrinti", kap).onclick = git(false);
  };
  ciz();
}
