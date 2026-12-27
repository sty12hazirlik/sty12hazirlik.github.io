// Ortak arayüz parçaları. Ekranlar HTML'i şablon dizgesiyle kurar; kullanıcıdan gelen
// her metin esc() ile kaçırılır.
import { esc, f1 } from "./util.js";
import { simge } from "./simge.js";

export const $ = (s, kok = document) => kok.querySelector(s);
export const $$ = (s, kok = document) => [...kok.querySelectorAll(s)];

let toastZamani;
// Kısa bildirim. tur: "" (nötr) | "hata" | "tamam". Hata mesajları uzun süre ekranda kalır.
export function toast(metin, sure = 2600, tur = "") {
  if (typeof sure === "string") { tur = sure; sure = 2600; }
  let t = $(".toast");
  if (!t) { t = document.createElement("div"); t.className = "toast"; t.setAttribute("role", "status"); t.setAttribute("aria-live", "polite"); document.body.appendChild(t); }
  t.textContent = sadeHata(metin); t.hidden = false;
  t.className = "toast" + (tur ? " " + tur : "");
  clearTimeout(toastZamani); toastZamani = setTimeout(() => { t.hidden = true; }, tur === "hata" ? Math.max(sure, 4500) : sure);
}
// Teknik hata metnini sade Türkçeye çevirir (öğrenciye kod gösterilmez)
export function sadeHata(m) {
  const s = String((m && m.message) || m || "");
  if (/failed to fetch|networkerror|network request failed|load failed/i.test(s)) return "İnternet bağlantısı yok gibi. Bağlantıyı kontrol edip yeniden dene.";
  if (/jwt|token|401|not authorized|permission denied|row-level security/i.test(s)) return "Bu işlem için yetki yok ya da oturum süresi doldu. Çıkıp yeniden giriş yap.";
  if (/timeout|timed out/i.test(s)) return "Sunucu geç cevap verdi. Biraz sonra yeniden dene.";
  return s;
}

// Alttan açılan pencere. icerik: HTML dizgesi; kur(el, kapat) bağlamaları yapar; kapaninca() kapanınca çağrılır.
// Açılınca odak pencereye geçer, Esc kapatır, kapanınca odak açan düğmeye döner.
const ODAKLANIR = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
let pencereSayac = 0;
export function pencere(icerik, kur, kapaninca) {
  const onceki = document.activeElement;
  const perde = document.createElement("div");
  perde.className = "perde";
  const baslikId = "pb" + (++pencereSayac);
  perde.innerHTML = `<div class="pencere" role="dialog" aria-modal="true" tabindex="-1">${icerik}</div>`;
  const kutu = perde.firstElementChild;
  let acik = true;
  const tus = e => {
    if (e.key === "Escape" && perde === [...document.querySelectorAll(".perde")].pop()) { e.stopPropagation(); kapat(); }
    // Tab tuşu pencerenin dışına çıkmasın
    if (e.key === "Tab") {
      const el = [...kutu.querySelectorAll(ODAKLANIR)].filter(x => x.offsetParent !== null);
      if (!el.length) return;
      const ilk = el[0], son = el[el.length - 1];
      if (e.shiftKey && document.activeElement === ilk) { e.preventDefault(); son.focus(); }
      else if (!e.shiftKey && document.activeElement === son) { e.preventDefault(); ilk.focus(); }
    }
  };
  const kapat = () => {
    if (!acik) return; acik = false;
    perde.remove(); document.removeEventListener("keydown", tus);
    if (kapaninca) kapaninca();
    if (onceki && onceki.isConnected && typeof onceki.focus === "function") onceki.focus({ preventScroll: true });
  };
  perde.addEventListener("click", e => { if (e.target === perde) kapat(); });
  document.addEventListener("keydown", tus);
  document.body.appendChild(perde);
  if (kur) kur(kutu, kapat);
  const h = kutu.querySelector("h1, h2, h3");
  if (h) { h.id = h.id || baslikId; kutu.setAttribute("aria-labelledby", h.id); }
  // İlk alan bir giriş kutusuysa ona, değilse pencerenin kendisine odaklan
  const ilkGiris = kutu.querySelector("input:not([type=hidden]):not([disabled]), select, textarea");
  (ilkGiris && window.matchMedia("(pointer: fine)").matches ? ilkGiris : kutu).focus({ preventScroll: true });
  return kapat;
}

// Yazı boyutu: "normal" | "buyuk" | "cok". Bu cihazda saklanır; CSS: :root[data-yazi]
export function yaziBoyutu(yeni) {
  if (yeni) { try { localStorage.setItem("yazi", yeni); } catch {} }
  let v = "normal"; try { v = localStorage.getItem("yazi") || "normal"; } catch {}
  if (v === "normal") delete document.documentElement.dataset.yazi; else document.documentElement.dataset.yazi = v;
  return v;
}
yaziBoyutu();

export function onayla(soru, evet = "Evet", hayir = "Vazgeç") {
  return new Promise(res => {
    pencere(`<p>${esc(soru)}</p><div class="row-gap sona"><button class="btn ghost" data-h>${esc(hayir)}</button><button class="btn" data-e>${esc(evet)}</button></div>`,
      (el, kapat) => { el.querySelector("[data-h]").onclick = () => { kapat(); res(false); }; el.querySelector("[data-e]").onclick = () => { kapat(); res(true); }; });
  });
}

// Yükleniyor iskeleti (ekran okuyucuya metin, göze gri satırlar). Router her sayfa açılışında #view'e
// sayfa biçimli iskeleti koyar (yukleniyor("", { sayfa: true })); ekranlar bir panelin içini yüklerken
// yukleniyor() kullanır. İskelet kısa bir gecikmeyle belirir: hızlı açılan sayfada yanıp sönmez.
const iskeletKutu = (satir = 3) => `<div class="iskelet" aria-hidden="true"><i class="b"></i>${"<i></i>".repeat(Math.max(0, satir - 2))}<i class="k"></i></div>`;
export const yukleniyor = (metin = "Yükleniyor…", { sayfa = false } = {}) => `<div class="yukleniyor${sayfa ? " sayfa" : ""}" role="status" aria-live="polite"><span class="yazi-gizli">${esc(metin || "Yükleniyor…")}</span>
  ${sayfa ? `<div class="iskelet-baslik" aria-hidden="true"><i></i></div>${iskeletKutu(3)}${iskeletKutu(4)}${iskeletKutu(3)}` : iskeletKutu(3) + iskeletKutu(4)}</div>`;

// Boş durum: tek tip kutu. Metin kısa olmalı: ilk cümle durumu söyler, varsa ikinci cümle ne yapılacağını.
//   bos("Henüz ödev yok.")
//   bos("Henüz ödev yok. Ödev ver'e basın.")          → ilk cümle koyu, ikincisi altında gri
//   bos("Henüz ödev yok.", { dugme: `<a class="btn" href="#/odev">Ödev hazırla</a>`, simge: "kitap" })
// baslik verilirse metin olduğu gibi altına yazılır (eski kullanım).
export const bos = (metin, { baslik = "", dugme = "", simge: sm = "" } = {}) => {
  let ust = baslik, alt = String(metin || "");
  if (!ust) { const m = alt.match(/^(.+?[.!?…])\s+(\S[\s\S]*)$/); if (m) { ust = m[1]; alt = m[2]; } else { ust = alt; alt = ""; } }
  return `<div class="empty bos">${sm ? `<span class="bos-simge">${simge(sm)}</span>` : ""}<b>${esc(ust)}</b>${alt ? `<span>${esc(alt)}</span>` : ""}${dugme}</div>`;
};

// Bölüm sekmeleri: bir bölümün (ya da bir sayfanın) içinde üstte kısa sekmeler. Tek görünüm, iki kullanım:
//  1) Sayfalar arası (bağlantı): her sekmede href → <nav> içinde <a aria-current="page">. Router, "bolum"
//     taşıyan sayfalar için bunu kendisi #bolumSekme alanına çizer (core/router.js başındaki not).
//  2) Sayfa içi (düğme): href yok → role="tablist" içinde <button role="tab" data-sekme="k" aria-selected>.
//     Tıklamayı ekran bağlar: $$("[data-sekme]", el).forEach(b => b.onclick = () => …b.dataset.sekme…)
//     Örnek: hoca/bugun.js (Bugün / Yoklama / Defter kontrolü).
//   sekmeler: [{ k, ad, href?, rozet? }] · secili: k · { etiket }: ekran okuyucu adı
export function bolumSekmeleri(sekmeler, secili, { etiket = "Sekmeler" } = {}) {
  const rz = x => x.rozet ? ` <span class="rozet">${esc(String(x.rozet))}</span>` : "";
  if (sekmeler.some(x => x.href)) {
    return `<nav class="bolum-sekmeleri" aria-label="${esc(etiket)}">${sekmeler.map(x => `<a href="${esc(x.href)}" data-bolum-sekme="${esc(x.k)}"${x.k === secili ? ' aria-current="page"' : ""}>${esc(x.ad)}${rz(x)}</a>`).join("")}</nav>`;
  }
  return `<div class="bolum-sekmeleri" role="tablist" aria-label="${esc(etiket)}">${sekmeler.map(x => `<button type="button" role="tab" data-sekme="${esc(x.k)}" aria-selected="${x.k === secili}">${esc(x.ad)}${rz(x)}</button>`).join("")}</div>`;
}
export const pill = (metin, renk = "a") => `<span class="pill ${renk}">${esc(metin)}</span>`;
export const kutucuk = (k, v, d = "", dSinif = "") => `<div class="tile"><span class="k">${esc(k)}</span><span class="v">${v}</span>${d ? `<span class="d ${dSinif}">${d}</span>` : ""}</div>`;

// Hata yakalayan ekran sarmalayıcısı: sade mesaj + "Yeniden dene"; teknik ayrıntı kapalı kutuda
export async function guvenli(el, is) {
  try { await is(); }
  catch (e) {
    console.error(e);
    const ham = String((e && e.message) || e || ""), sade = sadeHata(ham);
    el.innerHTML = `<div class="panel hata-kutu" role="alert"><h2>Sayfa açılamadı</h2>
      <p class="muted">${esc(sade === ham ? "Bir sorun çıktı. Sayfayı yeniden açmayı dene; düzelmezse hocana haber ver." : sade)}</p>
      <div><button class="btn" type="button" onclick="location.reload()">Yeniden dene</button></div>
      ${sade === ham && ham ? `<details><summary>Ayrıntı</summary>${esc(ham)}</details>` : ""}</div>`;
  }
}

// Grafik renkleri (açık tema): sırayla seriler için. Durum renkleri (yeşil/sarı/kırmızı) seri rengi olarak kullanılmaz.
export const GRAFIK_RENKLERI = ["#2563a6", "#c2620f", "#0f8a8a", "#7a4fb5", "#5a6575"];

// Basit çizgi grafiği (SVG). seriler: [{ad, renk, degerler:[{x:etiket, y}]}], hedef: sayı (kesikli çizgi)
export function cizgiGrafik(seriler, { yuk = 180, hedef = null, enCok = null } = {}) {
  const W = 600, H = yuk, P = { l: 32, r: 12, t: 12, b: 26 };
  const etiketler = seriler[0] ? seriler[0].degerler.map(v => v.x) : [];
  const n = Math.max(1, etiketler.length - 1);
  const tum = seriler.flatMap(s => s.degerler.map(v => v.y)).filter(v => v != null);
  const ymax = enCok != null ? enCok : Math.max(10, hedef || 0, ...tum) * 1.1;
  const X = i => P.l + (W - P.l - P.r) * i / n, Y = v => P.t + (H - P.t - P.b) * (1 - v / ymax);
  let g = "";
  for (let k = 0; k <= 4; k++) { const v = ymax * k / 4; g += `<line x1="${P.l}" x2="${W - P.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${P.l - 6}" y="${Y(v) + 4}" text-anchor="end">${Math.round(v)}</text>`; }
  if (hedef != null) g += `<line x1="${P.l}" x2="${W - P.r}" y1="${Y(hedef)}" y2="${Y(hedef)}" stroke="var(--warm)" stroke-dasharray="5 5" stroke-width="1.5"/><text x="${W - P.r}" y="${Y(hedef) - 5}" text-anchor="end" style="fill:var(--warm)">hedef ${f1(hedef)}</text>`;
  const adim = Math.ceil(etiketler.length / 8);
  etiketler.forEach((e, i) => { if (i % adim === 0 || i === etiketler.length - 1) g += `<text x="${X(i)}" y="${H - 8}" text-anchor="middle">${esc(e)}</text>`; });
  for (const s of seriler) {
    const pts = s.degerler.map((v, i) => v.y == null ? null : `${X(i)},${Y(v.y)}`).filter(Boolean);
    g += `<polyline fill="none" stroke="${s.renk}" stroke-width="2.5" stroke-linejoin="round" points="${pts.join(" ")}"/>`;
    s.degerler.forEach((v, i) => { if (v.y != null) g += `<circle cx="${X(i)}" cy="${Y(v.y)}" r="4" fill="${s.renk}" stroke="var(--paper)" stroke-width="1.5"><title>${esc(s.ad)} · ${esc(v.x)}: ${f1(v.y)}</title></circle>`; });
  }
  const lej = seriler.length > 1 ? `<div class="legend">${seriler.map(s => `<span><span class="lej-cizgi" style="background:${s.renk}"></span> ${esc(s.ad)}</span>`).join("")}</div>` : "";
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(seriler.map(s => s.ad).join(", "))} grafiği">${g}</svg>${lej}`;
}

// Yatay çubuk: [{ad, deger (0..1), metin}]
export const cubuklar = satirlar => satirlar.map(s => `<div class="hbar"><span>${esc(s.ad)}</span><div class="track"><div class="fill" style="width:${Math.round(Math.max(0, Math.min(1, s.deger)) * 100)}%;background:${s.renk || "var(--accent)"}"></div></div><span class="num">${esc(s.metin)}</span></div>`).join("");
