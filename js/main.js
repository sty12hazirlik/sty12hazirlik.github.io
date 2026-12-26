// Açılış: oturum kontrolü → giriş ekranı ya da role göre sayfalar.
// Rol modülü sözleşmesi:  export function sayfalar(ctx) → [{yol, ad, ik, ana, ekran(el, params, ctx)}]
//   ctx = { ben (giriş yapan kullanıcı), api, salt (mesul ise true: yazma düğmeleri gizlenir), cikis() }
import * as api from "./data/api.js";
import { kur } from "./core/router.js";
import { esc } from "./core/util.js";
import { UYGULAMA_ADI } from "./config.js";
import { simge } from "./core/simge.js";
import { guncellemeyiKur } from "./core/guncelle.js";

const kok = document.getElementById("uygulama");

async function basla() {
  let ben = null;
  try { ben = await api.ben(); } catch (e) { console.warn(e); ben = null; }
  if (!ben) return girisEkrani();
  kabuk(ben);
  if (ben._cevrimdisi) cevrimdisiUyari();
  const modul = ben.rol === "ogrenci" ? "./ogrenci/index.js" : "./hoca/index.js";
  // Yeni sürüm tam açılışta devreye girerse dosyalar yarıda kalabilir: bir kez daha denenir, olmazsa sayfa yenilenir
  let sayfalar;
  try { sayfalar = (await import(modul).catch(async e => { console.warn(e); await new Promise(r => setTimeout(r, 700)); return import(modul); })).sayfalar; }
  catch (e) { console.warn(e); return window.acilisHatasi?.(); }
  const ctx = { ben, api, salt: ben.rol === "mesul", cikis };
  kur(sayfalar(ctx), ctx);
  import("./core/bildirim.js").then(m => m.bildirimBasla(ctx)).catch(e => console.warn(e)); // telefon bildirimi
  if (ben.rol === "ogrenci") import("./core/kullanim.js").then(m => m.kullanimBasla(ctx)).catch(e => console.warn(e)); // uygulamada geçen süre
}

function kabuk(ben) {
  const rolAdi = { hoca: "Hoca", ogrenci: ben.alan === "EA" ? "Eşit Ağırlık" : ben.alan === "SAY" ? "Sayısal" : `${ben.sinif || ""}. sınıf`, mesul: "Eğitim mesulü" }[ben.rol];
  // Hoca ve mesulde menü üst çubuğun içinde (telefonda CSS ile altta); turuncu düğme yalnız hocada (12h-v79)
  const hocaMi = ben.rol !== "ogrenci", menu = `<nav class="alt" id="altnav" aria-label="Sayfalar"></nav>`;
  kok.innerHTML = `
    <a class="icerige-gec" href="#view">İçeriğe geç</a>
    <header class="top"><div class="in">
      <a class="brand" href="#/" aria-label="STY 12 Hazırlık, ana sayfa">STY <span>12 Hazırlık</span></a>${hocaMi ? menu : ""}
      ${ben.rol === "hoca" ? `<a class="ver-btn" href="#/olustur" aria-label="Ödev ya da deneme ver"><span aria-hidden="true">+</span> <span class="uzun">Ödev ya da deneme ver</span><span class="kisa">Ödev / deneme ver</span></a>` : ""}<div class="who"><span>${esc(ben.ad)} · ${esc(rolAdi)}</span>${ben.rol === "ogrenci" ? `<a class="ust-btn ust-zil" href="#/bildirim" aria-label="Bildirimler" title="Bildirimler"><span class="ik" aria-hidden="true">${simge("zil")}</span><span class="rozet" data-rozet="bildirim" hidden></span></a>` : ""}<a class="ust-btn" href="#/rehber" aria-label="Rehber: bütün sayfalar, yardım ve yazı boyutu" title="Bütün sayfalar, yardım ve yazı boyutu"><span class="ik" aria-hidden="true">${simge("yardim")}</span><span class="yazi">Rehber</span></a><button type="button" class="ust-btn ust-cikis" id="cikisBtn">Çıkış</button></div>
    </div></header>
    ${api.arkaUc === "yerel" ? `<div class="banner"><div class="in small">Yerel deneme modu: veriler yalnız bu cihazda ve örnektir.</div></div>` : ""}
    <div id="cevrimdisi" class="cevrimdisi" hidden>İnternet yok. Bağlantı gelince kaydedilenler gönderilir.</div>
    <div class="govde">${hocaMi ? "" : menu}
    <div class="in"><div id="bolumSekme" class="bolum-sekme-alani" hidden></div><main id="view" tabindex="-1"></main></div></div>`;
  // Hoca ve mesul düzeni: lacivert üst çubukta yatay menü (css/hoca.css)
  document.body.classList.toggle("genis", ben.rol !== "ogrenci");
  const ust = () => document.documentElement.style.setProperty("--ust", (document.querySelector(".top")?.offsetHeight || 56) + "px");
  ust(); addEventListener("resize", ust);
  document.getElementById("cikisBtn").onclick = cikis;
  // "İçeriğe geç" bağlantısı adresi bozmasın (hash yönlendirmesi kullanılıyor)
  kok.querySelector(".icerige-gec").onclick = e => { e.preventDefault(); document.getElementById("view").focus(); };
  const cd = () => { document.getElementById("cevrimdisi").hidden = navigator.onLine; };
  addEventListener("online", cd); addEventListener("offline", cd); cd();
}

// İnternetsiz açıldı: üstte kısa uyarı; internet gelince kullanıcı bilgisi sessizce tazelenir
function cevrimdisiUyari() {
  const u = document.createElement("div");
  u.className = "cevrimdisi-durum"; u.setAttribute("role", "status");
  u.textContent = "İnternet yok. Telefondaki ödevlerle devam ediyorsun; cevapların saklanıyor, bağlanınca gönderilir.";
  const v = document.getElementById("view"); if (v && v.parentNode) v.parentNode.insertBefore(u, v);
  const kaldir = () => { api.ben().then(k => { if (k && !k._cevrimdisi) { u.remove(); removeEventListener("online", kaldir); } }).catch(() => {}); };
  addEventListener("online", kaldir);
}

async function cikis() { window.onhashchange = null; await import("./core/bildirim.js").then(m => m.bildirimCikis(api)).catch(() => {}); await api.cikis(); history.replaceState(null, "", location.pathname); location.reload(); }

function girisEkrani() {
  kok.innerHTML = `<div class="giris"><form id="girisForm" autocomplete="on">
    <img class="giris-logo" src="icons/logo-dikey.png" alt="Sarıyer Talebe Yurdu" width="180" height="150">
    <div class="brand">STY <span>12 Hazırlık</span></div>
    <label class="f">Kullanıcı adı<input name="k" autocomplete="username" autocapitalize="none" spellcheck="false" required></label>
    <label class="f">Şifre<input name="s" type="password" autocomplete="current-password" autocapitalize="none" spellcheck="false" required></label>
    <div class="hata" id="hata" role="alert"></div>
    <button class="btn" type="submit">Giriş yap</button>
    <p class="ipucu">${api.arkaUc === "yerel" ? "Yerel deneme: hoca / ahmet / mesul — şifre 123456" : "Şifreni unuttuysan hocana söyle."}</p>
  </form></div>`;
  const f = document.getElementById("girisForm");
  f.onsubmit = async e => {
    e.preventDefault();
    const b = f.querySelector("button"); b.disabled = true; document.getElementById("hata").textContent = "";
    try { await api.giris(f.k.value, f.s.value); location.hash = ""; await basla(); }
    catch (err) { document.getElementById("hata").textContent = err.message; b.disabled = false; }
  };
}

guncellemeyiKur(); // service worker, uygulamaya dönünce güncelleme, "Yeni sürüm hazır" bandı (core/guncelle.js)
document.title = UYGULAMA_ADI;
basla();
