// Telefon bildirimi (Web Push): izin kartı, iPhone "Ana Ekrana Ekle" rehberi, aç/kapa.
// Sunucu tarafı: supabase/migrations/0015-0016, supabase/functions/bildirim-gonder; sw.js "push".
//
// Ekranlar için sözleşme:
//   bildirimKarti(ctx)          → kart HTML'i; gerek yoksa "" (izin verilmiş, desteklenmiyor, kapatılmış)
//   bildirimKartiBagla(kok, ctx) → kartın düğmelerini bağlar (kart yoksa bir şey yapmaz)
// Öğrenci Bugün/Karne ekranı ve hoca panosu: el.innerHTML = `${bildirimKarti(ctx)}...`; bildirimKartiBagla(el, ctx);
//
// main.js açılışta bildirimBasla(ctx) çağırır (izin varsa aboneliği tazeler, bildirime dokununca sayfaya gider),
// çıkışta bildirimCikis(api) (bu telefon artık o kişiye bildirim almasın).
import { simgeYazi } from "./simge.js";
import { VAPID_ACIK } from "../config.js";
import { esc } from "./util.js";
import { toast } from "./ui.js";

// localStorage: hs-bildirim:<kullanıcı> = "acik" | "kapali" (kişinin seçimi); hs-bildirim-kart:<kullanıcı> = "kapat"
const DURUM = id => "hs-bildirim:" + id, KART = id => "hs-bildirim-kart:" + id;
const oku = k => { try { return localStorage.getItem(k); } catch { return null; } };
const yaz = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* gizli sekme */ } };

const yerelMi = ctx => ctx.api.arkaUc === "yerel";
// Yerel denemede iPhone görünümü: adrese &ios (ana ekranda değil) ya da &ios=ekli eklenir
const denemeIos = ctx => yerelMi(ctx) ? new URLSearchParams(location.search).get("ios") : null;

export function iphoneMu(ctx) {
  if (ctx && denemeIos(ctx) != null) return true;
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}
export function anaEkrandaMi(ctx) {
  if (ctx && denemeIos(ctx) != null) return denemeIos(ctx) === "ekli";
  return navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
}
function cihazAdi(ctx) { return iphoneMu(ctx) ? "iPhone" : /Android/i.test(navigator.userAgent) ? "Android" : "Bilgisayar"; }

/**
 * Bu cihazda bildirim durumu:
 *  "acik"      izin var ve kişi açtı
 *  "kapali"    açılabilir (izin sorulmadı ya da kişi kapattı)
 *  "ios-ekle"  iPhone, önce ana ekrana eklenmeli
 *  "engelli"   kişi izni reddetti (tarayıcı ayarından açılır)
 *  "desteksiz" bu tarayıcı/telefon bildirim almıyor (ör. iOS 16.4 öncesi) ya da sunucu hazır değil
 */
export function bildirimDurumu(ctx) {
  if (!ctx?.ben || ctx.ben.rol === "mesul") return "desteksiz";
  if (!yerelMi(ctx) && !VAPID_ACIK) return "desteksiz";
  if (!("serviceWorker" in navigator)) return "desteksiz";
  if (iphoneMu(ctx) && !anaEkrandaMi(ctx)) return "ios-ekle";
  if (!("Notification" in window) || (!yerelMi(ctx) && !("PushManager" in window))) return "desteksiz";
  if (Notification.permission === "denied") return "engelli";
  if (Notification.permission === "granted" && oku(DURUM(ctx.ben.id)) === "acik") return "acik";
  return "kapali";
}

// ---------------------------------------------------------------------------
// Kart
// ---------------------------------------------------------------------------
const PAYLAS_IKON = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="satir-ici"><path d="M12 3v12"/><path d="M8 7l4-4 4 4"/><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1"/></svg>`;
const EKLE_IKON = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" class="satir-ici"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M12 8v8M8 12h8"/></svg>`;

/** iPhone için "Ana Ekrana Ekle" adımları (kartta ve Bildirimler sayfasında). */
export function iphoneRehberi() {
  return `<ol class="small sade-liste">
    <li>Safari'nin altındaki <b>Paylaş</b> düğmesine dokun ${PAYLAS_IKON}</li>
    <li>Listeyi kaydır, <b>Ana Ekrana Ekle</b> ${EKLE_IKON} seç, sonra <b>Ekle</b>.</li>
    <li>Ana ekrandaki <b>STY 12 Hazırlık</b> simgesinden uygulamayı aç, bildirimleri oradan aç.</li>
  </ol>`;
}

const ogrenciMetni = "Ödev, deneme ve sabah testi telefonuna gelsin.";
const hocaMetni = "Hatalı soru bildirimi ve sınıftan haberler telefonuna gelsin.";
const mesulMetni = "Haftalık özet, veli raporları ve sınıftan haberler telefonuna gelsin.";

export function bildirimKarti(ctx) {
  const d = bildirimDurumu(ctx);
  if (d !== "kapali" && d !== "ios-ekle") return "";
  if (oku(KART(ctx.ben.id)) === "kapat" || oku(DURUM(ctx.ben.id)) === "kapali") return "";
  const metin = ctx.ben.rol === "hoca" ? hocaMetni : ctx.ben.rol === "mesul" ? mesulMetni : ogrenciMetni;
  return `<section class="kart vurgu" id="bildirimKarti" aria-label="Telefon bildirimleri">
    <div class="kart-baslik"><h3>${simgeYazi("zil")}Bildirimleri aç</h3></div>
    <p class="small">${esc(metin)} Gece 22.30'dan sonra gelmez.</p>
    ${d === "ios-ekle" ? `<p class="small">iPhone'da önce uygulamayı ana ekrana ekle:</p>${iphoneRehberi()}` : ""}
    <div class="eylemler">
      <button type="button" class="btn ghost sm" data-bildirim="sonra">Şimdi değil</button>
      ${d === "ios-ekle" ? "" : `<button type="button" class="btn sm" data-bildirim="ac">Bildirimleri aç</button>`}
    </div>
  </section>`;
}

export function bildirimKartiBagla(kok, ctx) {
  const kart = kok?.querySelector("#bildirimKarti");
  if (!kart) return;
  kart.querySelector('[data-bildirim="sonra"]').onclick = () => {
    yaz(KART(ctx.ben.id), "kapat");
    kart.remove();
    toast("İstersen Bildirimler sayfasından açabilirsin.");
  };
  const ac = kart.querySelector('[data-bildirim="ac"]');
  if (ac) ac.onclick = async () => {
    ac.disabled = true;
    const sonuc = await bildirimAc(ctx);
    if (sonuc === "acik") { kart.remove(); toast("Bildirimler açık."); }
    else { ac.disabled = false; if (sonuc === "engelli") { kart.remove(); toast("İzin verilmedi. Telefon ayarlarından açabilirsin.", 4000); } }
  };
}

// ---------------------------------------------------------------------------
// Aç / kapa
// ---------------------------------------------------------------------------
function anahtarBaytlari(b64) {
  const t = b64.replace(/-/g, "+").replace(/_/g, "/");
  const h = atob(t + "=".repeat((4 - t.length % 4) % 4));
  return Uint8Array.from(h, c => c.charCodeAt(0));
}
function ayniAnahtar(abonelik, bayt) {
  const k = abonelik.options?.applicationServerKey;
  if (!k) return true; // bilinmiyor: dokunma
  const a = new Uint8Array(k);
  return a.length === bayt.length && a.every((x, i) => x === bayt[i]);
}

// Bu cihazın aboneliğini al (yoksa aç) ve sunucuya yaz. Yerel modda gerçek abonelik yok.
async function abonelikTazele(ctx) {
  if (yerelMi(ctx)) {
    await ctx.api.pushKaydet({ endpoint: "https://yerel.invalid/" + ctx.ben.id, p256dh: "yerel", auth: "yerel", cihaz: cihazAdi(ctx) });
    return;
  }
  const kayit = await navigator.serviceWorker.ready;
  const anahtar = anahtarBaytlari(VAPID_ACIK);
  let ab = await kayit.pushManager.getSubscription();
  if (ab && !ayniAnahtar(ab, anahtar)) { await ab.unsubscribe().catch(() => {}); ab = null; }
  if (!ab) ab = await kayit.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: anahtar });
  const j = ab.toJSON();
  await ctx.api.pushKaydet({ endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, cihaz: cihazAdi(ctx) });
}

/** İzin ister (kullanıcı dokunuşunda çağrılmalı) ve aboneliği açar. Sonuç: bildirimDurumu değerlerinden biri. */
export async function bildirimAc(ctx) {
  const d = bildirimDurumu(ctx);
  if (d === "acik" || d === "desteksiz" || d === "ios-ekle" || d === "engelli") return d;
  let izin = Notification.permission;
  // iPhone izni yalnız dokunuşun hemen ardından sorar: önce başka await olmasın
  if (izin !== "granted") izin = await Notification.requestPermission();
  if (izin !== "granted") return izin === "denied" ? "engelli" : "kapali";
  try {
    await abonelikTazele(ctx);
    yaz(DURUM(ctx.ben.id), "acik");
    return "acik";
  } catch (e) {
    console.warn("Bildirim açılamadı", e);
    toast("Bildirim açılamadı. İnternet bağlantını kontrol edip tekrar dene.", 4000);
    return "kapali";
  }
}

/** Bu cihazda bildirimleri kapatır (sunucudaki aboneliği siler). */
export async function bildirimKapat(ctx) {
  yaz(DURUM(ctx.ben.id), "kapali");
  try {
    if (yerelMi(ctx)) return await ctx.api.pushSil("https://yerel.invalid/" + ctx.ben.id);
    const kayit = await navigator.serviceWorker.getRegistration();
    const ab = await kayit?.pushManager.getSubscription();
    if (ab) { await ctx.api.pushSil(ab.endpoint); await ab.unsubscribe().catch(() => {}); }
  } catch (e) { console.warn("Bildirim kapatılamadı", e); throw new Error("Bildirim kapatılamadı. Tekrar dene."); }
}

/** Bildirimler sayfası için durum satırı + aç/kapa anahtarı. */
export function bildirimAyari(ctx) {
  const d = bildirimDurumu(ctx);
  if (d === "desteksiz") {
    if (ctx.ben?.rol === "mesul" || (!yerelMi(ctx) && !VAPID_ACIK)) return "";
    return `<div class="ayar-satir"><span class="small muted">Bu telefon bildirim alamıyor. iPhone'da iOS 16.4 ve üstü gerekir.</span></div>`;
  }
  if (d === "ios-ekle") return `<div class="ayar-satir dikey"><span><b>Telefon bildirimleri kapalı</b></span><span class="small">iPhone'da önce uygulamayı ana ekrana ekle:</span>${iphoneRehberi()}</div>`;
  if (d === "engelli") return `<div class="ayar-satir"><span><b>Telefon bildirimleri kapalı</b><br><span class="small muted">İzin verilmemiş. Telefonun Ayarlar → Bildirimler bölümünden bu uygulamaya izin ver.</span></span></div>`;
  return `<div class="ayar-satir"><span><b>Telefon bildirimleri</b><br><span class="small muted" id="bildirimDurumYazi">${d === "acik" ? "Açık · gece 22.30–07.00 arası gelmez" : "Kapalı"}</span></span>
    <label class="anahtar"><input type="checkbox" id="bildirimAnahtar" ${d === "acik" ? "checked" : ""} aria-label="Telefon bildirimleri"><span class="kol"></span></label></div>`;
}

export function bildirimAyariBagla(kok, ctx) {
  const a = kok?.querySelector("#bildirimAnahtar");
  if (!a) return;
  const yazi = kok.querySelector("#bildirimDurumYazi");
  a.onchange = async () => {
    a.disabled = true;
    try {
      if (a.checked) {
        const s = await bildirimAc(ctx);
        a.checked = s === "acik";
        if (s === "engelli") toast("İzin verilmedi. Telefon ayarlarından açabilirsin.", 4000);
      } else {
        await bildirimKapat(ctx);
      }
    } catch (e) { toast(e.message); a.checked = !a.checked; }
    a.disabled = false;
    if (yazi) yazi.textContent = a.checked ? "Açık · gece 22.30–07.00 arası gelmez" : "Kapalı";
  };
}

// ---------------------------------------------------------------------------
// Açılış ve çıkış (main.js)
// ---------------------------------------------------------------------------
let dinleniyor = false;
export function bildirimBasla(ctx) {
  if (!dinleniyor && "serviceWorker" in navigator) {
    dinleniyor = true;
    // sw.js notificationclick: açık uygulamaya "şu sayfaya git" der
    navigator.serviceWorker.addEventListener("message", e => {
      if (e.data?.tur === "bildirim-git" && typeof e.data.adres === "string" && e.data.adres.startsWith("#/")) location.hash = e.data.adres;
    });
  }
  // İzin önceden verilmişse (aynı telefonda yeni giriş, abonelik yenilenmiş) sessizce tazele
  if (bildirimDurumu(ctx) === "kapali" && Notification.permission === "granted" && oku(DURUM(ctx.ben.id)) !== "kapali") {
    abonelikTazele(ctx).then(() => yaz(DURUM(ctx.ben.id), "acik")).catch(e => console.warn("Bildirim aboneliği tazelenemedi", e));
  } else if (bildirimDurumu(ctx) === "acik") {
    abonelikTazele(ctx).catch(e => console.warn("Bildirim aboneliği tazelenemedi", e));
  }
}

/** Çıkışta: bu telefon artık bu kişiye bildirim almasın (izin ve tarayıcı aboneliği kalır). */
export async function bildirimCikis(api) {
  try {
    if (api.arkaUc === "yerel") return;
    const kayit = await navigator.serviceWorker?.getRegistration();
    const ab = await kayit?.pushManager?.getSubscription();
    if (ab) await api.pushSil(ab.endpoint);
  } catch { /* çıkışı engellemesin */ }
}
