// Soru ekle: 1 fotoğraf → 2 kâğıdı bul + elle kırp + Tara → 3 ders / konu (+ isteğe bağlı alt kazanım),
// kaynak, doğru cevap → api.defterEkle(kayit, blob).
import { simgeYazi } from "../core/simge.js";
import { esc, DERSLER, dersAdi, SIKLAR, sirala } from "../core/util.js";
import { toast } from "../core/ui.js";
import { dosyaYukle, kagidiBul, tara, kirpmaAraci } from "../lib/tarama.js";

let F = null;
const yeniDurum = (ders = "mat") => ({ src: null, sel: null, oto: false, tarama: null, ders, konu: "", alt: "", ref: "", dogru: "", msg: "" });
const SINAV_AD = { TYT: "TYT", AYT: "AYT", OKUL: "Okul" };

export async function ekleEkrani(el, params, ctx) {
  if (!F) F = yeniDurum();
  const adim = F.tarama ? 3 : F.src ? 2 : 1;
  el.innerHTML = `<div class="panel">
    <div class="bar"><h2>Çözemediğim soruyu ekle</h2><div class="steps3"><span class="${adim === 1 ? "on" : ""}">1 Fotoğraf</span><span class="${adim === 2 ? "on" : ""}">2 Soruyu seç</span><span class="${adim === 3 ? "on" : ""}">3 Ders ve konu</span></div></div>
    ${F.msg ? `<div class="result"><span>${esc(F.msg)}</span><div class="row-gap"><a class="btn sm ghost" href="#/defter">Defterime git</a></div></div>` : ""}
    <div id="adim"></div>
    <p class="small muted">Fotoğraflar küçültülüp gri tonda saklanır. Sadece sen ve hocan görebilirsiniz.</p>
  </div>`;
  const kap = el.querySelector("#adim");
  if (adim === 1) adim1(kap, el, params, ctx);
  else if (adim === 2) adim2(kap, el, params, ctx);
  else await adim3(kap, el, params, ctx);
}

function adim1(kap, el, params, ctx) {
  kap.innerHTML = `<p class="small muted">Kitaptaki soruyu düz ve aydınlık bir yerde çek. Telefonda bu düğme kamerayı açar.</p>
    <div class="row-gap"><label class="btn filebtn">${simgeYazi("kamera")}Fotoğraf çek ya da seç<input type="file" id="ffile" accept="image/*" capture="environment"></label>
    ${ctx.api.arkaUc === "yerel" ? `<button class="btn ghost" id="fornek">Örnek fotoğrafla dene</button>` : ""}</div>`;
  const yukle = async kaynak => {
    F.src = kaynak; F.sel = kagidiBul(kaynak); F.oto = !!F.sel; F.msg = "";
    ekleEkrani(el, params, ctx);
  };
  kap.querySelector("#ffile").onchange = async e => {
    const file = e.target.files[0]; if (!file) return;
    kap.insertAdjacentHTML("beforeend", `<p class="small muted">Fotoğraf açılıyor…</p>`);
    try { await yukle(await dosyaYukle(file)); }
    catch (err) { toast(err.message || "Fotoğraf açılamadı. Başka bir fotoğraf dene."); ekleEkrani(el, params, ctx); }
  };
  const fo = kap.querySelector("#fornek"); if (fo) fo.onclick = () => yukle(ornekFoto());
}

function adim2(kap, el, params, ctx) {
  kap.innerHTML = `<p class="small">${F.oto ? `<b>Kâğıdı otomatik bulduk.</b> Sadece soruyu almak istersen parmağınla ya da fareyle çerçeveyi yeniden çiz, sonra "Tara"ya bas.` : `Parmağınla ya da fareyle <b>sadece soruyu çerçeve içine al</b>, sonra "Tara"ya bas. Çerçeve çizmezsen fotoğrafın tamamı taranır.`}</p>
    <div id="kirp"></div>
    <div class="row-gap"><button class="btn" id="ftara">Tara</button><button class="btn ghost" id="ftum">Çerçeveyi kaldır</button><button class="btn ghost" id="fiptal">Başka fotoğraf</button></div>`;
  const arac = kirpmaAraci(kap.querySelector("#kirp"), F.src, F.sel);
  kap.querySelector("#ftum").onclick = () => arac.temizle();
  kap.querySelector("#fiptal").onclick = () => { F = yeniDurum(F.ders); ekleEkrani(el, params, ctx); };
  kap.querySelector("#ftara").onclick = async () => {
    const b = kap.querySelector("#ftara"); b.disabled = true; b.textContent = "Taranıyor…";
    try { F.sel = arac.secim(); F.tarama = await tara(F.src, F.sel); ekleEkrani(el, params, ctx); }
    catch (e) { toast("Taranamadı: " + e.message); b.disabled = false; b.textContent = "Tara"; }
  };
}

// Konu listesi: aynı sınav + sınıf + konu adı bir konudur; alt boş olan satır konunun kendisidir.
async function konular(api, ders, alan) {
  const l = (await api.kazanimlar({ ders })).filter(k => !k.alan || k.alan === "ortak" || k.alan === alan);
  const m = new Map();
  for (const k of sirala(l, k => (k.sinav === "TYT" ? 0 : k.sinav === "OKUL" ? 1 : 2) * 1e6 + (k.sinif || 0) * 1e4 + (k.sira || 0))) {
    const anahtar = `${k.sinav}|${k.sinif}|${k.konu}`;
    if (!m.has(anahtar)) m.set(anahtar, { anahtar, sinav: k.sinav, sinif: k.sinif, konu: k.konu, kendi: null, altlar: [] });
    const g = m.get(anahtar);
    if (k.alt) g.altlar.push(k); else if (!g.kendi) g.kendi = k;
  }
  return [...m.values()];
}

async function adim3(kap, el, params, ctx) {
  const { api, ben } = ctx;
  const liste = await konular(api, F.ders, ben.alan);
  if (!ctx.gecerli()) return;
  if (!liste.some(g => g.anahtar === F.konu)) { F.konu = liste[0] ? liste[0].anahtar : ""; F.alt = ""; }
  const g = liste.find(x => x.anahtar === F.konu);
  const gruplar = {};
  for (const x of liste) { const ad = `${SINAV_AD[x.sinav] || x.sinav}${x.sinif ? " · " + x.sinif + ". sınıf" : ""}`; (gruplar[ad] = gruplar[ad] || []).push(x); }
  kap.innerHTML = `<div class="grid2"><div><p class="small muted alt-8">Taranmış hâli (${Math.round(F.tarama.blob.size / 1024)} KB)</p><img class="taranmis" src="${F.tarama.url}" alt="Taranmış soru"></div>
    <div class="form-yigin">
      <label class="f">Ders<select id="fders2">${Object.keys(DERSLER).map(d => `<option value="${d}" ${F.ders === d ? "selected" : ""}>${esc(dersAdi(d))}</option>`).join("")}</select></label>
      <label class="f">Konu${liste.length ? `<select id="fkonu">${Object.entries(gruplar).map(([ad, l]) => `<optgroup label="${esc(ad)}">${l.map(x => `<option value="${esc(x.anahtar)}" ${x.anahtar === F.konu ? "selected" : ""}>${esc(x.konu)}</option>`).join("")}</optgroup>`).join("")}</select>` : `<span class="small muted ince">Bu ders için konu listesi henüz yok; soru konusuz eklenir.</span>`}</label>
      ${g && g.altlar.length ? `<label class="f">Alt kazanım (isteğe bağlı)<select id="falt"><option value="">Seçmeden geç</option>${g.altlar.map(a => `<option value="${esc(a.id)}" ${F.alt === a.id ? "selected" : ""}>${esc(a.alt)}</option>`).join("")}</select></label>` : ""}
      <label class="f">Kaynak (isteğe bağlı)<input type="text" id="fref" value="${esc(F.ref)}" placeholder="Örn. soru bankası, s. 45" maxlength="80"></label>
      <label class="f">Doğru cevap (biliyorsan)<select id="fdogru"><option value="">Bilmiyorum</option>${SIKLAR.map(o => `<option ${F.dogru === o ? "selected" : ""}>${o}</option>`).join("")}</select></label>
      <div class="row-gap"><button class="btn" id="fkaydet">Defterime ekle</button><button class="btn ghost" id="fyeniden">Yeniden kırp</button></div>
    </div></div>`;
  kap.querySelector("#fders2").onchange = e => { F.ders = e.target.value; F.konu = ""; F.alt = ""; adim3(kap, el, params, ctx); };
  const fk = kap.querySelector("#fkonu"); if (fk) fk.onchange = e => { F.konu = e.target.value; F.alt = ""; adim3(kap, el, params, ctx); };
  const fa = kap.querySelector("#falt"); if (fa) fa.onchange = e => { F.alt = e.target.value; };
  kap.querySelector("#fref").oninput = e => { F.ref = e.target.value; };
  kap.querySelector("#fdogru").onchange = e => { F.dogru = e.target.value; };
  kap.querySelector("#fyeniden").onclick = () => { URL.revokeObjectURL(F.tarama.url); F.tarama = null; ekleEkrani(el, params, ctx); };
  kap.querySelector("#fkaydet").onclick = async () => {
    const b = kap.querySelector("#fkaydet"); b.disabled = true; b.textContent = "Ekleniyor…";
    const kazanim_id = F.alt || (g ? (g.kendi || g.altlar[0] || {}).id : null) || null;
    try {
      await api.defterEkle({ kaynak: "foto", ders: F.ders, kazanim_id, dogru: F.dogru || null, not: F.ref.trim(), durum: "cozemedim" }, F.tarama.blob);
      const konuAd = g ? g.konu : dersAdi(F.ders);
      URL.revokeObjectURL(F.tarama.url);
      F = Object.assign(yeniDurum(F.ders), { konu: F.konu, msg: `Soru defterine eklendi (${konuAd}). Bu haftanın kitapçığına girecek.` });
      ekleEkrani(el, params, ctx);
      window.scrollTo(0, 0);
    } catch (e) { toast(e.message); b.disabled = false; b.textContent = "Defterime ekle"; }
  };
}

// Yerel deneme modu için örnek "fotoğraf": koyu masa üstünde beyaz kâğıt ve uydurma bir soru
function ornekFoto() {
  const c = document.createElement("canvas"); c.width = 1000; c.height = 1300;
  const x = c.getContext("2d");
  const g = x.createLinearGradient(0, 0, 1000, 1300); g.addColorStop(0, "#5a4632"); g.addColorStop(1, "#3b2d20");
  x.fillStyle = g; x.fillRect(0, 0, 1000, 1300);
  x.fillStyle = "#f4f1ea"; x.fillRect(120, 160, 760, 980);
  x.fillStyle = "#222"; x.font = "600 34px Arial, sans-serif"; x.fillText("12.", 170, 250);
  x.font = "30px Arial, sans-serif";
  ["Bir sayının 3 katının 5 fazlası,", "aynı sayının 2 katının 17 fazlasına", "eşittir. Bu sayı kaçtır?"].forEach((t, i) => x.fillText(t, 230, 250 + i * 46));
  ["A) 8", "B) 10", "C) 12", "D) 14", "E) 16"].forEach((t, i) => x.fillText(t, 230, 460 + i * 52));
  x.fillStyle = "#999"; x.font = "22px Arial, sans-serif"; x.fillText("Örnek fotoğraf (yerel deneme)", 230, 1080);
  return c;
}
