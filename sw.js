// Service worker: uygulama dosyalarını telefonda saklar; uygulama hızlı ve internetsiz açılır.
// Strateji (12h-v49):
//  - Yayında araclar/yayinla.sh bütün uygulama dosyalarının listesini dosyalar.json'a yazar. Yeni sürüm kurulurken
//    (install) listedeki her dosya bu sürümün önbelleğine ("12h-s-<SURUM>") birlikte alınır; biri bile inmezse kurulum
//    olmaz, eski sürüm çalışmaya devam eder. Böylece telefondaki dosyalar hep aynı sürümden olur (karışık sürüm yok).
//  - Kendi dosyalarımız önce bu sürüm önbelleğinden gelir (ağ beklenmez). Yeni sürüm yayınlanınca telefon onu arka
//    planda indirir; uygulama bir sonraki açılışta yeni sürümle açılır.
//  - 12h-v55: dosyalar.json her dosyanın özetini (md5) de taşır. Kurulumda özeti önceki sürümle aynı dosyalar telefondaki
//    eski kopyadan alınır, yalnız değişenler indirilir (çoğu güncellemede birkaç dosya). Her dosya 3 kez denenir,
//    6'şar aynı anda. Eskiden 80'den çok dosyanın hepsi tek seferde inmeliydi; zayıf internette biri bile inmezse
//    kurulum olmuyor, telefon eski sürümde kalıyordu.
//  - Listede olmayan ya da liste yokken (yerel geliştirme): eskisi gibi "önce ağ, 4 sn'de gelmezse telefondaki kopya"
//    ("12h-dosya" önbelleği).
//  - CDN kütüphaneleri ve fontlar için "önce önbellek". Veri istekleri (Supabase) önbelleğe alınmaz.
const SURUM = "12h-v58";
const ONBELLEK = "12h-dosya";
const SURUM_ONB = "12h-s-" + SURUM;
const CEKIRDEK = ["./", "index.html", "css/app.css", "js/main.js", "js/config.js", "manifest.webmanifest", "icons/ikon-192.png", "icons/logo-isaret.png"];
const BEKLE_MS = 4000;
const OZET_YOL = "__ozet.json"; // sürüm önbelleğinde: o sürümün dosya özetleri
const bekle = ms => new Promise(r => setTimeout(r, ms));
const isaretYol = u => OZET_YOL + "?y=" + encodeURIComponent(u); // yarıda kalan kurulumda inen dosyanın özeti
// Sayfa sorarsa sürümü söyle (Rehber → Uygulama sürümü)
self.addEventListener("message", e => { if (e.data && e.data.tip === "surum" && e.ports && e.ports[0]) e.ports[0].postMessage({ surum: SURUM }); });

self.addEventListener("install", e => {
  e.waitUntil((async () => {
    let liste = null;
    for (let i = 0; i < 3 && !liste; i++) {
      try { const y = await fetch("dosyalar.json", { cache: "no-store" }); if (y.ok) liste = await y.json(); } catch { /* yerel geliştirme: liste yok */ }
      if (!liste && i < 2) await bekle(1500);
    }
    // Biçim: {yol: özet} (12h-v55) ya da eski ["yol", …]
    const ozet = Array.isArray(liste) ? Object.fromEntries(liste.map(u => [u, ""])) : liste && typeof liste === "object" ? liste : null;
    if (ozet && Object.keys(ozet).length) {
      const c = await caches.open(SURUM_ONB);
      // Önceki sürümün tam kopyası ve özetleri
      let eski = null, eskiOzet = {};
      for (const ad of await caches.keys()) {
        if (!ad.startsWith("12h-s-") || ad === SURUM_ONB) continue;
        const ec = await caches.open(ad), r = await ec.match(OZET_YOL);
        if (r) { try { eskiOzet = await r.json(); eski = ec; } catch { /* bozuk */ } }
      }
      const indir = [];
      for (const u of Object.keys(ozet)) {
        if (eski && ozet[u] && eskiOzet[u] === ozet[u]) { const r = await eski.match(u); if (r) { await c.put(u, r); continue; } }
        const im = ozet[u] ? await c.match(isaretYol(u)) : null; // yarıda kalan kurulumda zaten inmiş
        if (im && (await im.text()) === ozet[u] && await c.match(u)) continue;
        indir.push(u);
      }
      const al = async u => {
        for (let i = 0; i < 3; i++) {
          try {
            const y = await fetch(new Request(u, { cache: "no-cache" }));
            if (y.ok) { await c.put(u, y); if (ozet[u]) await c.put(isaretYol(u), new Response(ozet[u])); return; }
          } catch { /* ağ */ }
          await bekle(1000 * (i + 1));
        }
        throw new Error("İnmedi: " + u); // kurulum olmaz, eski sürüm sürer; tarayıcı sonra yeniden dener
      };
      for (let i = 0; i < indir.length; i += 6) await Promise.all(indir.slice(i, i + 6).map(al));
      await c.put(OZET_YOL, new Response(JSON.stringify(ozet), { headers: { "content-type": "application/json" } }));
    } else {
      const c = await caches.open(ONBELLEK);
      await Promise.all(CEKIRDEK.map(u => fetch(u, { cache: "no-cache" }).then(y => y.ok && c.put(u, y)).catch(() => {})));
    }
    await self.skipWaiting();
  })());
});
self.addEventListener("activate", e => {
  // Eski sürüm önbelleklerindeki dosyalar (ör. "12h-v27") yeni önbelleğe taşınır, sonra eskiler silinir
  e.waitUntil((async () => {
    const yeni = await caches.open(ONBELLEK);
    for (const ad of await caches.keys()) {
      if (ad === ONBELLEK || ad === SURUM_ONB) continue;
      if (ad.startsWith("12h-s-")) { await caches.delete(ad); continue; } // eski sürümün tam kopyası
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
  if (u.pathname.endsWith("/sw.js") || u.pathname.endsWith("/dosyalar.json")) return;
  e.respondWith((async () => {
    // Bu sürümün tam kopyasında varsa ağ beklenmez
    const tam = await caches.open(SURUM_ONB);
    const hazir = e.request.mode === "navigate"
      ? (await tam.match(e.request, { ignoreSearch: true })) || (await tam.match("index.html")) || (await tam.match("./"))
      : await tam.match(e.request);
    return hazir || agOnce(e.request);
  })());
});
function agOnce(istek) {
  const yedek = () => caches.match(istek).then(r => r || (istek.mode === "navigate" ? caches.match("index.html") : undefined));
  const agdan = fetch(istek, { cache: "no-cache" }).then(y => { if (y.ok) { const k = y.clone(); caches.open(ONBELLEK).then(c => c.put(istek, k)); } return y; });
  return (async () => {
    const onb = await yedek();
    if (!onb) return agdan.catch(() => Response.error());
    // Ağ hızlıysa yenisi, 4 sn'de gelmezse ya da hata verirse telefondaki kopya
    return Promise.race([agdan.then(y => (y.ok ? y : onb)).catch(() => onb), new Promise(r => setTimeout(() => r(onb), BEKLE_MS))]);
  })();
}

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
