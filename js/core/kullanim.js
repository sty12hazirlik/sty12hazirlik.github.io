// Uygulama kullanımı (yalnız öğrenci): ekranda açık kalan süre, gerçekten kullanılan süre, işaretlenen cevap.
// 5 saniyede bir sayılır: sayfa öndeyse "açık"; son 60 saniyede dokunma/yazma/kaydırma varsa "aktif" de.
// Sayılar telefonda (localStorage) gün gün birikir, dakikada bir ve uygulama arka plana geçince gönderilir.
// Gönderilen kadarı düşülür; internet yoksa sonra gönderilir. Hoca tarafı: hoca/kullanim.js.
import { bugun } from "./util.js";

const ADIM = 5, BOSTA_SN = 60, ANAHTAR = "12h-kullanim-bekleyen";
let api = null, sonHareket = Date.now(), gidiyor = false;

const oku = () => { try { return JSON.parse(localStorage.getItem(ANAHTAR)) || {}; } catch { return {}; } };
const yaz = b => { try { localStorage.setItem(ANAHTAR, JSON.stringify(b)); } catch { /* yer yoksa sayma */ } };
const bosKayit = () => ({ aktif: 0, acik: 0, isaret: 0, ekran: {} });

function ekle(f) { const b = oku(), g = bugun(); f(b[g] || (b[g] = bosKayit())); yaz(b); }

// Şu anki sayfa: "#/odev?id=.." → "odev"
const ekranAdi = () => (location.hash.replace(/^#\/?/, "").split(/[?/]/)[0] || "bugun").slice(0, 30);

function tik() {
  if (document.hidden) return;
  const aktif = Date.now() - sonHareket < BOSTA_SN * 1000, e = ekranAdi();
  ekle(x => { x.acik += ADIM; if (aktif) { x.aktif += ADIM; x.ekran[e] = (x.ekran[e] || 0) + ADIM; } });
}

export async function kullanimGonder() {
  if (gidiyor || !api || !navigator.onLine) return;
  gidiyor = true;
  try {
    for (const [gun, x] of Object.entries(oku())) {
      const acik = Math.min(x.acik, 3600), aktif = Math.min(x.aktif, acik), isaret = Math.min(x.isaret, 500);
      if (!acik && !isaret) continue;
      await api.kullanimEkle({ gun, aktif, acik, isaret, ekran: x.ekran });
      // gönderilen kadarı düş (bu arada sayılanlar kalsın)
      const b = oku(), y = b[gun]; if (!y) continue;
      y.acik = Math.max(0, y.acik - acik); y.aktif = Math.max(0, y.aktif - aktif); y.isaret = Math.max(0, y.isaret - isaret);
      for (const [k, v] of Object.entries(x.ekran)) { y.ekran[k] = Math.max(0, (y.ekran[k] || 0) - v); if (!y.ekran[k]) delete y.ekran[k]; }
      if (!y.acik && !y.aktif && !y.isaret) delete b[gun];
      yaz(b);
    }
  } catch (e) { console.warn("Kullanım gönderilemedi", e); }
  finally { gidiyor = false; }
}

// Ödev/testte bir cevap işaretlenince çağrılır. anahtar: "ödev:soru" — aynı soru o gün bir kez sayılır
// (işareti kaldırıp yeniden işaretlemek ya da şık değiştirmek sayıyı artırmaz; 20 soruluk testte 21 görünmesin).
const GORULEN = "12h-isaret-gorulen";
export function isaretSay(anahtar) {
  if (!api) return;
  if (anahtar) {
    const g = bugun();
    let k; try { k = JSON.parse(localStorage.getItem(GORULEN)) || {}; } catch { k = {}; }
    if (k.g !== g) k = { g, a: [] };
    if (k.a.includes(anahtar)) return;
    k.a.push(anahtar);
    try { localStorage.setItem(GORULEN, JSON.stringify(k)); } catch { /* yer yok */ }
  }
  ekle(x => { x.isaret += 1; });
}

export function kullanimBasla(ctx) {
  if (!ctx || ctx.ben.rol !== "ogrenci" || api) return;
  api = ctx.api;
  const hareket = () => { sonHareket = Date.now(); };
  for (const t of ["pointerdown", "keydown", "touchstart", "wheel", "scroll", "input"]) addEventListener(t, hareket, { passive: true, capture: true });
  setInterval(tik, ADIM * 1000);
  setInterval(kullanimGonder, 60000);
  document.addEventListener("visibilitychange", () => { if (document.hidden) kullanimGonder(); else sonHareket = Date.now(); });
  addEventListener("online", kullanimGonder);
  kullanimGonder();
}
