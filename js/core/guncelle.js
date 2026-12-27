// Uygulama güncellemesi (12h-v55). Uygulama telefondaki kopyadan açılır (sw.js); yeni sürüm arka planda iner.
// - Uygulamaya her dönüşte (görünür olunca) ve yarım saatte bir yeni sürüm var mı diye bakılır. iPhone'da ana ekran
//   uygulaması kapatılmadan arka plana alınınca yeniden açılmış sayılmaz; eskiden bu yüzden güncelleme gecikiyordu.
// - Yeni sürüm kurulup devreye girince: uygulama o an arka plandaysa dönüşte kendiliğinden yenilenir; öndeyse altta
//   "Yeni sürüm hazır · Yenile" bandı çıkar (çözülen testin işaretleri telefonda saklı, yenilemek bir şey kaybettirmez).
// - Rehber → "Uygulama sürümü": telefondaki ve yayındaki sürüm, "Güncelle" düğmesi.
let KAYIT = null, YENILENECEK = false;

export function guncellemeyiKur() {
  if (!("serviceWorker" in navigator) || location.protocol === "file:") return;
  const ilkKurulum = !navigator.serviceWorker.controller;
  navigator.serviceWorker.register("./sw.js").then(r => {
    KAYIT = r;
    const bak = () => r.update().catch(() => {});
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState !== "visible") return;
      if (YENILENECEK) { location.reload(); return; }
      bak();
    });
    setInterval(bak, 30 * 60 * 1000);
  }).catch(e => console.warn("Service worker kaydedilemedi", e));
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (ilkKurulum || YENILENECEK) return; // ilk açılışta yenilemeye gerek yok
    YENILENECEK = true;
    if (document.visibilityState === "visible") bantGoster();
  });
}

function bantGoster() {
  if (document.getElementById("guncelBant")) return;
  const b = document.createElement("div");
  b.id = "guncelBant"; b.className = "guncel-bant"; b.setAttribute("role", "status");
  b.innerHTML = `<span>Uygulamanın yeni sürümü hazır.</span><button class="btn sm" type="button">Yenile</button>`;
  b.querySelector("button").onclick = () => location.reload();
  document.body.appendChild(b);
}

// Telefondaki sürüm (çalışan service worker'a sorulur) ve yayındaki sürüm (sw.js ağdan okunur)
export async function surumBilgisi() {
  const telefon = await new Promise(res => {
    const c = navigator.serviceWorker && navigator.serviceWorker.controller;
    if (!c) return res(null);
    const k = new MessageChannel(), t = setTimeout(() => res(null), 2000);
    k.port1.onmessage = e => { clearTimeout(t); res((e.data && e.data.surum) || null); };
    c.postMessage({ tip: "surum" }, [k.port2]);
  });
  let yayin = null;
  try { const m = /const SURUM = "([^"]+)"/.exec(await (await fetch("sw.js?r=" + Date.now(), { cache: "no-store" })).text()); yayin = m ? m[1] : null; } catch { /* internet yok */ }
  return { telefon, yayin };
}

// "Güncelle": yeni sürümü indirmeyi dener, olursa yeniler. durum(metin) ile ilerleme yazılır.
export async function simdiGuncelle(durum = () => {}) {
  if (!("serviceWorker" in navigator)) { location.reload(); return; }
  const r = KAYIT || await navigator.serviceWorker.getRegistration();
  if (!r) { location.reload(); return; }
  durum("Yeni sürüm indiriliyor…");
  const degisti = new Promise(res => navigator.serviceWorker.addEventListener("controllerchange", () => res(true), { once: true }));
  try { await r.update(); } catch { durum("İnternete bağlanılamadı. Biraz sonra yeniden deneyin."); return; }
  const sonuc = await Promise.race([degisti, new Promise(res => setTimeout(() => res(false), 60000))]);
  if (sonuc) { location.reload(); return; }
  durum("Yeni sürüm henüz inmedi. İnternet iyiyken yeniden deneyin.");
}
