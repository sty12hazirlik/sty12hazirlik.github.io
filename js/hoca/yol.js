// Yol haritası: konuların hangi ayda işleneceği (konu_plan) ve öğrencilerin o konulardaki durumu.
// Hoca planı düzenler ve kaydeder; mesul (ctx.salt) yalnız görür.
import { esc, dersAdi, bugun, AYLAR, DERSLER } from "../core/util.js";
import { kazanimBasarisi, ESIK } from "../core/net.js";
import { bos, toast, pencere, $, $$ } from "../core/ui.js";
import { sinifVerisi, sayfaBaslik } from "./ortak.js";

const S = { ders: "", sekme: "" };

// ---- Ay yardımcıları ----
const iki = n => String(n).padStart(2, "0");
export const ayKodu = (y, m) => `${y}-${iki(m)}-01`; // m: 1–12
export const buAy = () => bugun().slice(0, 7) + "-01";
export const ayAdi = (a, kisa = false) => { if (!a) return "–"; const [y, m] = a.split("-").map(Number); const ad = AYLAR[m - 1]; return (kisa ? ad.slice(0, 3) : ad) + " " + y; };
function aylar(bas, bit) { // "YYYY-MM" dahil aralık
  const l = []; let [y, m] = bas.split("-").map(Number); const [by, bm] = bit.split("-").map(Number);
  while (y < by || (y === by && m <= bm)) { l.push(ayKodu(y, m)); m++; if (m > 12) { m = 1; y++; } }
  return l;
}
const AY_LISTE = aylar("2026-09", "2028-06");

// ---- Konu grupları (ders, sınıf, konu) ----
// AYT'de alana göre dersler; TYT konuları herkese.
export const AYT_DERS = { SAY: ["mat", "geo", "fiz", "kim", "bio"], EA: ["mat", "geo", "edb", "tar", "cog"] };
export const konuAnahtari = (ders, sinif, konu) => `${ders}|${sinif}|${konu}`;

export function konuGruplari(kazanimlar) {
  const m = new Map();
  for (const k of kazanimlar) {
    const a = konuAnahtari(k.ders, k.sinif, k.konu);
    let g = m.get(a);
    if (!g) m.set(a, g = { a, ders: k.ders, sinif: Number(k.sinif), konu: k.konu, sira: 1e9, ids: [], sinav: new Set() });
    g.ids.push(k.id); g.sinav.add(k.sinav);
    const sira = (k.sira ?? 1e5) + (k.ornek ? 1e6 : 0); // örnek kazanımlar (yerel deneme modu) sona
    if (sira < g.sira) g.sira = sira;
  }
  return [...m.values()].sort((x, y) => x.sinif - y.sinif || x.sira - y.sira);
}
// Konu bu alandaki öğrenci için YKS konusu mu?
export const konuIlgili = (g, alan) => g.sinav.has("TYT") || (g.sinav.has("AYT") && (AYT_DERS[alan] || []).includes(g.ders));

// Bir konudaki tüm kazanımların toplamı → {soru, dogru, oran, renk}
export function konuDurumu(g, km) {
  let soru = 0, dogru = 0;
  for (const id of g.ids) { const r = km[id]; if (r) { soru += r.soru; dogru += r.dogru; } }
  const oran = soru ? dogru / soru : null;
  const renk = soru < ESIK.enAzSoru ? "n" : oran >= ESIK.iyi ? "g" : oran >= ESIK.zayif ? "m" : "b";
  return { soru, dogru, oran, renk };
}
export const durumMetni = (d, gecmis) => d.renk === "n" ? (gecmis ? "izlenmedi" : "veri yok") : "%" + Math.round(d.oran * 100);

// Otomatik öneri: boş aylara okul sırasına göre yayar.
function yay(liste, aylarListe, plan, oneri) {
  const n = liste.length, M = aylarListe.length;
  liste.forEach((g, i) => { if (!plan(g.a)) oneri.push({ g, ay: aylarListe[Math.floor(i * M / n)] }); });
}
function otomatikOneri(gruplar, plan) {
  const oneri = [];
  const dersler = [...new Set(gruplar.map(g => g.ders))];
  for (const d of dersler) {
    const l = gruplar.filter(g => g.ders === d);
    yay(l.filter(g => g.sinif <= 10), aylar("2026-12", "2027-05"), plan, oneri);
    yay(l.filter(g => g.sinif === 11), aylar("2026-09", "2027-06"), plan, oneri);
    yay(l.filter(g => g.sinif >= 12), aylar("2027-09", "2028-03"), plan, oneri);
  }
  return oneri;
}

export async function yolEkrani(el, params, ctx) {
  const { api } = ctx;
  const [V, kaz, planSatir] = await Promise.all([sinifVerisi(api, ["denemeler", "cevaplar", "ek"]), api.kazanimlar(), api.konuPlan()]);
  if (!ctx.gecerli()) return;

  const alanlar = [...new Set(V.ogrenciler.map(o => o.alan).filter(a => AYT_DERS[a]))];
  if (!alanlar.length) alanlar.push("SAY", "EA");
  const tumGruplar = konuGruplari(kaz);
  const gruplar = tumGruplar.filter(g => alanlar.some(a => konuIlgili(g, a)));
  const gMap = Object.fromEntries(tumGruplar.map(g => [g.a, g]));
  const kayitli = Object.fromEntries(planSatir.map(p => [konuAnahtari(p.ders, Number(p.sinif), p.konu), p.ay]));
  const bekleyen = {}; // anahtar → ay | null (kaydedilmemiş değişiklik)
  const plan = a => a in bekleyen ? bekleyen[a] : kayitli[a] || null;

  const dersler = Object.keys(DERSLER).filter(d => gruplar.some(g => g.ders === d));
  if (!dersler.includes(S.ders)) S.ders = dersler[0] || "";
  const cur = buAy();

  // Öğrenci başına kazanım başarısı
  const cev = V.cevaplar.filter(c => c.onayli !== false);
  const km = Object.fromEntries(V.ogrenciler.map(o => [o.id, kazanimBasarisi(V.denemeler, cev.filter(c => c.ogrenci_id === o.id), (V.ek || []).filter(e => e.ogrenci_id === o.id))]));
  const ogrDurum = (g, o) => konuDurumu(g, km[o.id]);

  // Kaydedilmiş plandaki, ayı gelmiş konular
  const vadeli = Object.entries(kayitli).filter(([a, ay]) => ay && ay <= cur && gMap[a]).map(([a, ay]) => ({ g: gMap[a], ay }));
  const ilgiliOgr = g => V.ogrenciler.filter(o => konuIlgili(g, o.alan));
  const buAyKonular = vadeli.filter(x => x.ay === cur);
  const geride = vadeli.filter(x => x.ay < cur).map(x => ({ ...x, kalan: ilgiliOgr(x.g).filter(o => ["b", "n"].includes(ogrDurum(x.g, o).renk)) })).filter(x => x.kalan.length);
  const ogrGeride = {};
  for (const x of geride) for (const o of x.kalan) ogrGeride[o.id] = (ogrGeride[o.id] || 0) + 1;

  if (!S.sekme) S.sekme = vadeli.length ? "ilerleme" : "plan";

  const ciz = () => {
    const dGruplar = gruplar.filter(g => g.ders === S.ders);
    const degisen = Object.keys(bekleyen).length;
    const ozet = `<div class="panel"><div class="bar"><b>Bu ay (${esc(ayAdi(cur))}): ${buAyKonular.length} konu</b><span class="small muted">Plan: ${Object.values(kayitli).filter(Boolean).length} konu</span></div>
      <div class="small">Geride kalan: ${geride.length ? `<b>${geride.length} konu</b> (en az bir öğrencide kırmızı ya da izlenmedi)` : "yok"}</div>
      ${Object.keys(ogrGeride).length ? `<div class="row-gap">${V.ogrenciler.filter(o => ogrGeride[o.id]).map(o => `<span class="pill ${ogrGeride[o.id] >= 3 ? "b" : "m"}">${esc(o.ad)}: ${ogrGeride[o.id]}</span>`).join("")}</div>` : ""}
    </div>`;

    const dersChip = `<div class="chips" role="tablist" aria-label="Ders">${dersler.map(d => `<button class="chip" data-ders="${d}" aria-pressed="${d === S.ders}">${esc(dersAdi(d))}</button>`).join("")}</div>`;
    const sekmeChip = `<div class="chips" role="tablist">${[["ilerleme", "İlerleme"], ["plan", "Ay planı"]].map(([k, a]) => `<button class="chip" data-sekme="${k}" aria-pressed="${S.sekme === k}">${a}</button>`).join("")}</div>`;

    let govde;
    if (S.sekme === "plan") {
      const ayOpt = sec => `<option value="">Plan yok</option>` + [...new Set([...AY_LISTE, ...(sec && !AY_LISTE.includes(sec) ? [sec] : [])])].sort()
        .map(a => `<option value="${a}" ${a === sec ? "selected" : ""}>${esc(ayAdi(a))}${a < cur ? " ·geçti" : ""}</option>`).join("");
      const siniflar = [...new Set(dGruplar.map(g => g.sinif))];
      govde = dGruplar.length ? siniflar.map(s => `<div><h3 class="ara-baslik">${s}. sınıf <span class="small muted">${s <= 10 ? "TYT temeli" : s === 11 ? "okul sırası" : "son yıl"}</span></h3>
        ${dGruplar.filter(g => g.sinif === s).map(g => { const p = plan(g.a), deg = g.a in bekleyen;
          return `<div class="bar tek-satir cizgili">
            <span class="tasma-yok">${esc(g.konu)} <span class="small muted">· ${g.ids.length} kazanım · ${[...g.sinav].filter(x => x !== "OKUL").join("/")}</span>${deg ? ` <span class="pill a">değişti</span>` : ""}</span>
            <select data-konu="${esc(g.a)}" aria-label="${esc(g.konu)} ayı" ${ctx.salt ? "disabled" : ""} style="flex:none;max-width:150px">${ayOpt(p)}</select></div>`; }).join("")}</div>`).join("")
        : bos("Bu derste konu yok.");
      govde += `<p class="small muted">Nisan–Haziran 2028 genel tekrar ve deneme dönemi: bu aylara konu konmaz.</p>`;
    } else {
      const l = vadeli.filter(x => x.g.ders === S.ders).sort((a, b) => a.ay < b.ay ? 1 : a.ay > b.ay ? -1 : a.g.sinif - b.g.sinif || a.g.sira - b.g.sira);
      govde = `<div class="legend"><span class="kz g">%70+ tamam</span><span class="kz m">%50–70 yarım</span><span class="kz b">%50 altı</span><span class="kz n">3'ten az soru</span></div>` +
        (l.length ? l.map(x => { const gecmis = x.ay < cur, og = ilgiliOgr(x.g);
          return `<div class="dikey cizgili">
            <div class="bar"><span><b>${esc(x.g.konu)}</b> <span class="small muted">${x.g.sinif}. sınıf</span></span><span class="pill ${gecmis ? "n" : "a"}">${esc(ayAdi(x.ay, true))}${gecmis ? " · geçti" : " · bu ay"}</span></div>
            <div class="row-gap">${og.length ? og.map(o => { const d = ogrDurum(x.g, o);
              return `<span class="pill ${d.renk}" title="${d.soru} sorudan ${d.dogru} doğru" style="${d.renk === "n" && gecmis ? "border:1px dashed currentColor" : ""}">${esc(o.ad)} ${esc(durumMetni(d, gecmis))}</span>`; }).join("") : `<span class="small muted">Bu konu öğrencilerin alanında yok.</span>`}</div></div>`; }).join("")
          : bos("Bu derste ayı gelmiş konu yok. Ay planı sekmesinden konulara ay verin."));
    }

    const butonlar = ctx.salt ? "" : `<div class="row-gap"><button class="btn ghost sm" id="oto">Otomatik plan öner</button><button class="btn sm" id="kaydet" ${degisen ? "" : "disabled"}>Kaydet${degisen ? ` (${degisen})` : ""}</button></div>`;
    el.innerHTML = sayfaBaslik("Yol haritası", butonlar) + ozet + `<div class="panel">${dersChip}${sekmeChip}${govde}</div>`;

    $$("[data-ders]", el).forEach(b => b.onclick = () => { S.ders = b.dataset.ders; ciz(); });
    $$("[data-sekme]", el).forEach(b => b.onclick = () => { S.sekme = b.dataset.sekme; ciz(); });
    if (ctx.salt) return;
    $$("select[data-konu]", el).forEach(s => s.onchange = () => {
      const a = s.dataset.konu, v = s.value || null;
      if ((kayitli[a] || null) === v) delete bekleyen[a]; else bekleyen[a] = v;
      ciz();
    });
    $("#kaydet", el).onclick = async () => kaydet(Object.entries(bekleyen));
    $("#oto", el).onclick = () => {
      const oneri = otomatikOneri(gruplar, plan);
      if (!oneri.length) { toast("Boş ay kalmadı; bütün konuların ayı var."); return; }
      const dSay = {}; for (const x of oneri) dSay[x.g.ders] = (dSay[x.g.ders] || 0) + 1;
      const ayrinti = d => { const l = oneri.filter(x => x.g.ders === d); const byAy = {}; for (const x of l) (byAy[x.ay] = byAy[x.ay] || []).push(x.g);
        return Object.keys(byAy).sort().map(a => `<div class="small"><b>${esc(ayAdi(a, true))}</b>: ${byAy[a].map(g => esc(g.konu) + ` <span class="muted">(${g.sinif})</span>`).join(", ")}</div>`).join(""); };
      pencere(`<h2>Otomatik plan önerisi</h2>
        <p class="small">Yalnız ayı boş ${oneri.length} konu doldurulur: 9–10. sınıf Aralık–Mayıs, 11. sınıf Eylül–Haziran, 12. sınıf Eylül 2027–Mart 2028; Nisan–Haziran 2028 genel tekrar.</p>
        <div class="dikey kaydir">${Object.keys(dSay).map(d => `<details><summary>${esc(dersAdi(d))}: ${dSay[d]} konu</summary><div class="dikey sik">${ayrinti(d)}</div></details>`).join("")}</div>
        <div class="row-gap sona"><button class="btn ghost" data-h>Vazgeç</button><button class="btn" data-e>Öneriyi kaydet</button></div>`,
        (p, kapat) => {
          p.querySelector("[data-h]").onclick = kapat;
          p.querySelector("[data-e]").onclick = async () => { kapat(); await kaydet([...Object.entries(bekleyen), ...oneri.map(x => [x.g.a, x.ay])]); };
        });
    };
  };

  const kaydet = async (girdiler) => {
    const satirlar = girdiler.map(([a, ay]) => { const g = gMap[a]; return { ders: g.ders, sinif: g.sinif, konu: g.konu, ay: ay || null }; });
    if (!satirlar.length) return;
    try {
      await api.konuPlanKaydet(satirlar);
      toast(`Plan kaydedildi (${satirlar.length} konu).`);
      yolEkrani(el, params, ctx);
    } catch (e) { toast("Kaydedilemedi: " + e.message); }
  };

  ciz();
}
