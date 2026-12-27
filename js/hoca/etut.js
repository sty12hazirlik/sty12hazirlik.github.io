// Etüt planı (hoca / mesul): yazılıya kadar akşam etüdünde hangi gün hangi konu; her hafta için Cuma testi.
// Hoca düzenler: Sayısal ya da EA planı → haftaya dokun → 4 gün satırı (konu: kazanım listesinden ya da serbest yazı),
// tatil günleri, tekrar haftası. Kaydedince ayar "etut_plani" / "etut_plani_ea" yazılır (core/etut.js).
import { bugun, esc, gunEkle, trTarih, dersAdi, DERSLER, GUNLER, haftaBasi } from "../core/util.js";
import { etutPlani, gununEtudu, plandakiHafta, etutPlaniKaydet, varsayilanPlan } from "../core/etut.js";
import { $, $$, pencere, toast, onayla } from "../core/ui.js";
import { sayfaBaslik } from "./ortak.js";
import { cumaTestiPenceresi } from "./odev.js";

const S = { alan: "SAY" };
const KISA = ["Pzt", "Salı", "Çarş", "Perş", "Cuma"];
const DERS_SECENEK = ["mat", "geo", "fiz", "kim", "bio", "edb", "tar", "cog", "tr", "fel", "din"];
// Gün dersine göre kazanım listesi: matematik gününde geometri kazanımları da seçilebilir
const kazDersleri = d => d === "mat" ? ["mat", "geo"] : [d];
const kisaTarih = d => trTarih(d);
const kopya = x => JSON.parse(JSON.stringify(x));

export async function etutEkrani(el, params, ctx) {
  if (params.alan === "EA" || params.alan === "SAY") S.alan = params.alan;
  const plan = kopya(await etutPlani(ctx.api, S.alan));
  if (!ctx.gecerli()) return;
  const t = bugun(), salt = ctx.salt, hf = plandakiHafta(plan, t);
  const yeniden = () => etutEkrani(el, {}, ctx);
  const kaydet = async (p, mesaj = "Plan kaydedildi.") => {
    try { await etutPlaniKaydet(ctx.api, S.alan, p); toast(mesaj, "tamam"); yeniden(); return true; }
    catch (e) { toast(e.message || e, "hata"); return false; }
  };

  const haftaKart = (h, no) => {
    const pzt = gunEkle(plan.baslangic, no * 7), simdi = hf && hf.no === no, gecti = t > gunEkle(pzt, 6);
    const satirlar = [0, 1, 2, 3, 4].map(i => {
      const e = gununEtudu(plan, gunEkle(pzt, i), i, plan.alan);
      const ne = !e ? `<span class="muted">—</span>` : e.tatil ? `<span class="muted">Tatil</span>` : e.cuma ? `<span class="muted">${esc(e.metin)}</span>`
        : `<b>${esc(dersAdi(e.ders))}</b> · ${e.konu ? esc(e.konu) : `<span class="muted">konu yok</span>`}${e.kesin ? ` <span class="pill g">kesin çıkar</span>` : ""}`;
      return `<div class="etut-satir"><span class="etut-gun">${KISA[i]}</span><span>${ne}</span></div>`;
    }).join("");
    const durum = h.tekrarHaftasi ? `<span class="durum bilgi">Tekrar haftası</span>` : (h.tatil || []).length ? `<span class="durum orta">${h.tatil.length} gün tatil</span>` : "";
    return `<div class="etut-hafta${simdi ? " simdi" : ""}${gecti ? " gecti" : ""}">
      <div class="bar"><b>${no + 1}. hafta <span class="muted small">${kisaTarih(pzt)} – ${kisaTarih(gunEkle(pzt, 4))}</span></b>
        <span class="row-gap">${simdi ? `<span class="pill a">bu hafta</span>` : ""}${durum}</span></div>
      ${satirlar}
      ${salt ? "" : `<div class="row-gap ust-8"><button class="btn ghost sm" data-duzenle="${no}">Düzenle</button>${h.tekrarHaftasi ? "" : `<button class="btn sade sm" data-cuma="${no}">Cuma testini hazırla</button>`}</div>`}
    </div>`;
  };

  el.innerHTML = sayfaBaslik("Etüt planı") + `
    <div class="gun-sec" role="group" aria-label="Plan">
      ${[["SAY", "Sayısal"], ["EA", "Eşit Ağırlık"]].map(([k, a]) => `<button type="button" data-alan="${k}" aria-pressed="${S.alan === k}">${a}</button>`).join("")}
    </div>
    <div class="panel">
      <div class="bar"><h2>${esc(plan.ad)}</h2>${salt ? "" : `<button class="btn ghost sm" id="planAyar">Plan bilgileri</button>`}</div>
      <p class="small muted">Başlangıç <b>${trTarih(plan.baslangic, true)}</b> · ${plan.haftalar.length} hafta · yazılılar <b>${trTarih(plan.yazili, true)}</b>'tan itibaren</p>
      <p class="small">Günler: ${plan.gunler.map((d, i) => `${KISA[i]} <b>${esc(dersAdi(d))}</b>`).join(" · ")} · Cuma karışık test</p>
      ${plan.alan === "SAY" ? `<p class="small muted">Pazartesi matematik etüdü Eşit Ağırlık öğrencilerine de görünür.</p>` : ""}
    </div>
    <div class="etut-plan">${plan.haftalar.map(haftaKart).join("")}</div>
    ${salt ? "" : `<div class="eylemler arada"><button class="btn sade" id="varsayilan">Başlangıç planına dön</button><button class="btn ghost" id="haftaEkle">Hafta ekle</button></div>`}
    <p class="small muted">Haftaya dokunup her günün konusunu seçin ya da yazın. Öğrenci planı Programım'da görür; Cuma testi bu konulardan hazırlanır.</p>`;

  $$("[data-alan]", el).forEach(b => b.onclick = () => { S.alan = b.dataset.alan; yeniden(); });
  $$("[data-cuma]", el).forEach(b => b.onclick = async () => {
    b.disabled = true;
    try { await cumaTestiPenceresi(ctx, plan, Number(b.dataset.cuma)); } finally { b.disabled = false; }
  });
  if (salt) return;
  $$("[data-duzenle]", el).forEach(b => b.onclick = () => haftaDuzenle(ctx, plan, Number(b.dataset.duzenle), kaydet));
  $("#planAyar", el).onclick = () => planBilgileri(plan, kaydet);
  $("#haftaEkle", el).onclick = async () => {
    const p = kopya(plan), bosHafta = { tatil: [] };
    for (const d of p.gunler) bosHafta[d] = { konu: "" };
    p.haftalar.push(bosHafta);
    haftaDuzenleSonra = p.haftalar.length - 1;
    if (!await kaydet(p, `${p.haftalar.length}. hafta eklendi.`)) haftaDuzenleSonra = null;
  };
  $("#varsayilan", el).onclick = async () => {
    if (!await onayla("Plan başlangıçtaki hâline dönsün mü? Yaptığınız değişiklikler silinir.", "Evet, dön")) return;
    kaydet(varsayilanPlan(S.alan), "Başlangıç planı yüklendi.");
  };
  // Yeni eklenen haftanın düzenleyicisi kendiliğinden açılır
  if (haftaDuzenleSonra != null) { const no = haftaDuzenleSonra; haftaDuzenleSonra = null; if (plan.haftalar[no]) haftaDuzenle(ctx, plan, no, kaydet); }
}
let haftaDuzenleSonra = null;

// ---- Plan bilgileri: ad, başlangıç Pazartesi'si, yazılı tarihi, günlerin dersleri ----
function planBilgileri(plan, kaydet) {
  const p = kopya(plan);
  pencere(`<h2>Plan bilgileri</h2>
    <label class="f">Plan adı<input type="text" id="pAd" maxlength="80" value="${esc(p.ad)}"></label>
    <div class="izgara-2">
      <label class="f">İlk hafta (Pazartesi)<input type="date" id="pBas" value="${esc(p.baslangic)}"></label>
      <label class="f">Yazılıların ilk günü<input type="date" id="pYaz" value="${esc(p.yazili)}"></label>
    </div>
    <h3>Günlerin dersi</h3>
    <div class="izgara-2">${p.gunler.map((d, i) => `<label class="f">${GUNLER[i]}<select data-gun="${i}">${DERS_SECENEK.map(k => `<option value="${k}"${k === d ? " selected" : ""}>${esc(dersAdi(k))}</option>`).join("")}</select></label>`).join("")}</div>
    <p class="small muted">Günün dersini değiştirirseniz o günün konuları boşalır. Cuma her zaman karışık testtir.</p>
    <div class="eylemler"><button class="btn ghost" data-vazgec>Vazgeç</button><button class="btn" data-kaydet>Kaydet</button></div>`, (k, kapat) => {
    k.querySelector("[data-vazgec]").onclick = kapat;
    k.querySelector("[data-kaydet]").onclick = async () => {
      const secim = $$("[data-gun]", k).map(s => s.value);
      if (new Set(secim).size !== secim.length) { toast("Aynı ders iki güne konamaz.", "hata"); return; }
      p.ad = $("#pAd", k).value.trim() || p.ad;
      const bas = $("#pBas", k).value, yaz = $("#pYaz", k).value;
      if (bas) p.baslangic = haftaBasi(bas);
      if (yaz) p.yazili = yaz;
      // Ders değişimi: yeri değişen dersin konuları onunla gider; yeni gelen dersin konuları boş başlar
      const eski = p.gunler;
      p.haftalar = p.haftalar.map(h => {
        const y = { ...h }; for (const d of eski) delete y[d];
        for (const d of secim) y[d] = h[d] || { konu: h.tekrarHaftasi && h[eski[0]] ? h[eski[0]].konu || "" : "" };
        return y;
      });
      p.gunler = secim;
      if (await kaydet(p)) kapat();
    };
  });
}

// ---- Bir haftanın düzenleyicisi: tekrar haftası, tatil günleri, 4 gün satırı ----
async function haftaDuzenle(ctx, plan, no, kaydet) {
  const p = kopya(plan), h = p.haftalar[no], pzt = gunEkle(p.baslangic, no * 7);
  h.tatil = h.tatil || [];
  for (const d of p.gunler) h[d] = h[d] || { konu: "" };
  // Kazanım listeleri (planın sınıfı; yoksa 11)
  const sinif = p.sinif || 11;
  const tum = await ctx.api.kazanimlar({ sinif }).catch(() => []);
  const kazL = p.gunler.map(d => tum.filter(k => kazDersleri(d).includes(k.ders)).sort((a, b) => (a.sira || 0) - (b.sira || 0)));
  const kazAd = k => k.alt || k.konu || k.id;
  const gunSatiri = (d, i) => {
    const g = h[d], secili = new Set(g.kaz || []), liste = kazL[i];
    const konular = [...new Set(liste.map(k => k.konu))];
    return `<div class="etut-duz-gun" data-ders="${d}">
      <div class="bar"><span class="gun-ad">${GUNLER[i]} · ${esc(dersAdi(d))}</span>
        <span class="row-gap">${(h.tatil || []).includes(i) ? `<span class="durum orta">tatil</span>` : ""}</span></div>
      <label class="f">Konu<input type="text" data-konu maxlength="160" value="${esc(g.konu || "")}" placeholder="Kazanım seçin ya da konuyu yazın"></label>
      ${liste.length ? `<details${secili.size ? " open" : ""}><summary class="small">Kazanımlar <span class="muted" data-say>${secili.size ? `(${secili.size} seçili)` : "(Cuma testi bunlardan hazırlanır)"}</span></summary>
        <div class="kaz-sec ust-8">${konular.map(kn => `<span class="small muted tam-genis">${esc(kn)}</span>`
          + liste.filter(k => k.konu === kn).map(k => `<button type="button" class="chip" data-kaz="${esc(k.id)}" aria-pressed="${secili.has(k.id)}">${esc(kazAd(k))}</button>`).join("")).join("")}</div></details>`
        : `<p class="small muted">Bu ders için kazanım listesi yok; konuyu yazmanız yeterli.</p>`}
      <div class="row-gap">
        <button type="button" class="chip" data-bayrak="kesin" aria-pressed="${!!g.kesin}">Kesin çıkar</button>
        <button type="button" class="chip" data-bayrak="tekrar" aria-pressed="${!!g.tekrar}">Tekrar</button>
      </div>
    </div>`;
  };
  pencere(`<h2>${no + 1}. hafta · ${kisaTarih(pzt)} – ${kisaTarih(gunEkle(pzt, 4))}</h2>
    <div class="ayar-satir"><label class="anahtar"><input type="checkbox" id="tekrarH"${h.tekrarHaftasi ? " checked" : ""}><span class="kol" aria-hidden="true"></span> Tekrar haftası (yazılı tekrarı)</label></div>
    <div class="ayar-satir sarar"><span class="small muted">Tatil günleri</span>
      <div class="gun-sec" role="group" aria-label="Tatil günleri">${KISA.map((g, i) => `<button type="button" data-tatil="${i}" aria-pressed="${h.tatil.includes(i)}">${g}</button>`).join("")}</div></div>
    <div id="gunSatirlari">${p.gunler.map(gunSatiri).join("")}</div>
    <div class="eylemler arada">
      ${p.haftalar.length > 1 ? `<button class="btn tehlike sm" data-sil>Haftayı sil</button>` : "<span></span>"}
      <span class="row-gap"><button class="btn ghost" data-vazgec>Vazgeç</button><button class="btn" data-kaydet>Kaydet</button></span>
    </div>`, (k, kapat) => {
    k.querySelector("[data-vazgec]").onclick = kapat;
    $$("[data-tatil]", k).forEach(b => b.onclick = () => b.setAttribute("aria-pressed", String(b.getAttribute("aria-pressed") !== "true")));
    $$("[data-bayrak]", k).forEach(b => b.onclick = () => b.setAttribute("aria-pressed", String(b.getAttribute("aria-pressed") !== "true")));
    $$(".etut-duz-gun", k).forEach((sat, i) => {
      const konu = $("[data-konu]", sat);
      let elle = !!konu.value.trim(); // hoca kendisi yazdıysa kazanım seçimi konuyu ezmesin
      konu.oninput = () => { elle = !!konu.value.trim(); };
      $$("[data-kaz]", sat).forEach(b => b.onclick = () => {
        b.setAttribute("aria-pressed", String(b.getAttribute("aria-pressed") !== "true"));
        const sec = $$('[data-kaz][aria-pressed="true"]', sat);
        $("[data-say]", sat).textContent = sec.length ? `(${sec.length} seçili)` : "(Cuma testi bunlardan hazırlanır)";
        if (!elle) konu.value = sec.map(x => x.textContent.trim()).join(", ").slice(0, 160);
      });
    });
    const sil = k.querySelector("[data-sil]");
    if (sil) sil.onclick = async () => {
      if (!await onayla(`${no + 1}. hafta silinsin mi? Sonraki haftalar bir hafta öne kayar.`, "Sil")) return;
      p.haftalar.splice(no, 1);
      if (await kaydet(p, "Hafta silindi.")) kapat();
    };
    k.querySelector("[data-kaydet]").onclick = async () => {
      h.tekrarHaftasi = $("#tekrarH", k).checked || undefined;
      if (!h.tekrarHaftasi) delete h.tekrarHaftasi;
      h.tatil = $$('[data-tatil][aria-pressed="true"]', k).map(b => Number(b.dataset.tatil));
      $$(".etut-duz-gun", k).forEach(sat => {
        const d = sat.dataset.ders, kaz = $$('[data-kaz][aria-pressed="true"]', sat).map(b => b.dataset.kaz);
        const g = { konu: $("[data-konu]", sat).value.trim() };
        if (kaz.length) g.kaz = kaz;
        if ($('[data-bayrak="kesin"]', sat).getAttribute("aria-pressed") === "true") g.kesin = true;
        if ($('[data-bayrak="tekrar"]', sat).getAttribute("aria-pressed") === "true") g.tekrar = true;
        h[d] = g;
      });
      const b = k.querySelector("[data-kaydet]"); b.disabled = true;
      if (await kaydet(p, `${no + 1}. hafta kaydedildi.`)) kapat(); else b.disabled = false;
    };
  });
}
