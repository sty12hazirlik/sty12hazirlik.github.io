// Service worker: uygulama dosyalarını önbelleğe alır, internet yokken de açılsın.
// Strateji: kendi dosyalarımız için "önce ağ, olmazsa önbellek" (güncellemeler hemen gelsin). Ağ 4 saniyede
// cevap vermezse (yurtta zayıf internet) telefondaki kopya açılır, ağdan gelen sonra önbelleği günceller.
// CDN kütüphaneleri ve fontlar için "önce önbellek". Veri istekleri (Supabase) önbelleğe alınmaz.
// Dosyalar sürümden bağımsız tek önbellekte ("12h-dosya") durur: yeni sürüm gelince eski dosyalar silinmez,
// yalnız ağdan yenisi gelince değişir. Böylece güncellemeden sonra internetsiz açılış bozulmaz.
const SURUM = "12h-v44";
const ONBELLEK = "12h-dosya";
const CEKIRDEK = ["./", "index.html", "css/app.css", "js/main.js", "js/config.js", "manifest.webmanifest", "icons/ikon-192.png", "icons/logo-isaret.png"];
const BEKLE_MS = 4000;

self.addEventListener("install", e => {
  e.waitUntil(caches.open(ONBELLEK).then(c => Promise.all(CEKIRDEK.map(u => fetch(u, { cache: "no-cache" }).then(y => y.ok && c.put(u, y)).catch(() => {}))))
    .then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  // Eski sürüm önbelleklerindeki dosyalar (ör. "12h-v27") yeni önbelleğe taşınır, sonra eskiler silinir
  e.waitUntil((async () => {
    const yeni = await caches.open(ONBELLEK);
    for (const ad of await caches.keys()) {
      if (ad === ONBELLEK) continue;
      try {
        const eski = await caches.open(ad);
        for (const istek of await eski.keys()) if (!(await yeni.match(istek))) { const y = await eski.match(istek); if (y) await yeni.put(istek, y); }
      } catch { /* taşınamadı */ }
      await caches.delete(ad);
    }
    await self.clients.claim();
  })());
});
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  if (u.hostname.endsWith("supabase.co")) return; // veri: her zaman ağ
  const cdn = /cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|fonts\.(googleapis|gstatic)\.com/.test(u.hostname);
  if (cdn) {
    e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(y => { const k = y.clone(); caches.open(ONBELLEK).then(c => c.put(e.request, k)); return y; })));
    return;
  }
  if (u.origin !== location.origin) return;
  const yedek = () => caches.match(e.request).then(r => r || (e.request.mode === "navigate" ? caches.match("index.html") : undefined));
  const agdan = fetch(e.request, { cache: "no-cache" }).then(y => { if (y.ok) { const k = y.clone(); caches.open(ONBELLEK).then(c => c.put(e.request, k)); } return y; });
  e.respondWith((async () => {
    const onb = await yedek();
    if (!onb) return agdan.catch(() => Response.error());
    // Ağ hızlıysa yenisi, 4 sn'de gelmezse ya da hata verirse telefondaki kopya
    return Promise.race([agdan.then(y => (y.ok ? y : onb)).catch(() => onb), new Promise(r => setTimeout(() => r(onb), BEKLE_MS))]);
  })());
});

// Telefon bildirimi (Web Push). Sunucu (supabase/functions/bildirim-gonder) şu JSON'u yollar:
//   { baslik, metin, adres: "#/odev" gibi, etiket }
// Bildirime dokununca uygulama açılır (açıksa öne gelir) ve `adres` sayfasına gider.
self.addEventListener("push", e => {
  let v = {};
  try { v = e.data ? e.data.json() : {}; } catch { v = { metin: e.data ? e.data.text() : "" }; }
  const adres = typeof v.adres === "string" && v.adres.startsWith("#/") ? v.adres : "#/";
  e.waitUntil(self.registration.showNotification(v.baslik || "STY 12 Hazırlık", {
    body: v.metin || "",
    icon: "icons/ikon-192.png",
    badge: "icons/ikon-192.png",
    tag: v.etiket || undefined,
    lang: "tr",
    data: { adres }
  }));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const hedef = new URL("./" + ((e.notification.data && e.notification.data.adres) || "#/"), self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async pencereler => {
    const kok = self.registration.scope;
    const p = pencereler.find(c => c.url.startsWith(kok));
    if (p) {
      // Açık uygulama sayfayı kendisi değiştirir (yeniden yüklenmez): js/core/bildirim.js dinler
      p.postMessage({ tur: "bildirim-git", adres: new URL(hedef).hash });
      return p.focus().catch(() => {});
    }
    return self.clients.openWindow(hedef);
  }));
});
