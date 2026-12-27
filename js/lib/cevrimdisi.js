// İnternetsiz çözüm (öğrenci). Yurtta internet kesilebiliyor; öğrenci açtığı ödevi/testi internetsiz de çözebilsin.
//
// 1) Paket: öğrenci bir ödevi açınca ödev kaydı, kendi satırı (odev_ogrenci), soruları ve gereken kazanım adları
//    IndexedDB'ye yazılır. Soru resimleri (imzalı URL, 12 saatte biter) blob olarak indirilir; anahtar URL'nin
//    sorgusuz hâlidir (imza değişse de aynı resim). Sonra açılışta resim cihazdan gösterilir (objectURL).
//    sw.js'e dokunulmaz; Supabase istekleri service worker'da önbelleğe alınmıyor, bu yüzden burada tutuyoruz.
// 2) Teslim sırası: teslim internet yüzünden gidemezse cevaplar ve süreler sıraya girer. İnternet gelince
//    (online olayı, sayfa görünür olunca, 30 sn'de bir) kendiliğinden odev_teslim çağrılır.
//    Sunucu teslim zamanını kendi saatiyle (now()) yazar; öğrencinin ilk teslim denemesinin zamanı ("ilk") burada
//    saklanır ve sonuç ekranında gösterilir. Sunucu ödevi kapatmışsa (durum ≠ açık) teslim reddedilir: kayıt
//    silinmez, "red" ile işaretlenir, öğrenciye "hocana söyle" denir (cevaplar telefonda kalır).
// 3) Deneme internetsiz başlatılırsa başlangıç cihaz saatiyle tutulur (yerelBasla); süre cihaz saatine göre işler.
//    İnternet gelince odev_basla da çağrılır (sunucunun "basla"sı biraz sonra olur; teslimde süre denetimi yok).
import { toast } from "../core/ui.js";
import { osymParca } from "./osymParca.js";
const resimler = s => [s && s.sayfa_url, (osymParca(s) || {}).sayfa_url].filter(Boolean); // sorunun sayfası ve varsa ortak parçasının sayfası

export const DURUM_METNI = "İnternet yok — cevapların telefonda saklanıyor, bağlanınca gönderilecek.";

// Ağ hatası mı (sunucunun "kapandı" gibi gerçek cevabından ayırmak için)?
export const agHatasi = e => !navigator.onLine
  || /failed to fetch|networkerror|network request failed|load failed|sunucuya ulaşılamadı|internet bağlantı/i.test(String((e && e.message) || e || ""));

// ---------------- IndexedDB ----------------
const DB_AD = "12h-cevrimdisi", DEPOLAR = ["paket", "resim", "sira", "liste"];
let _db = null;
function db() {
  if (_db) return _db;
  _db = new Promise((ok, red) => {
    if (!("indexedDB" in self)) return red(new Error("IndexedDB yok"));
    const r = indexedDB.open(DB_AD, 1);
    r.onupgradeneeded = () => { for (const d of DEPOLAR) if (!r.result.objectStoreNames.contains(d)) r.result.createObjectStore(d); };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => red(r.error);
  }).catch(e => { _db = null; throw e; });
  return _db;
}
async function islem(depo, mod, f) {
  const d = await db();
  return new Promise((ok, red) => {
    const t = d.transaction(depo, mod), s = t.objectStore(depo);
    let sonuc;
    const r = f(s);
    if (r) r.onsuccess = () => { sonuc = r.result; };
    t.oncomplete = () => ok(sonuc);
    t.onerror = t.onabort = () => red(t.error);
  });
}
const oku = (depo, k) => islem(depo, "readonly", s => s.get(k)).catch(() => undefined);
const yaz = (depo, k, v) => islem(depo, "readwrite", s => s.put(v, k)).catch(() => undefined);
const sil = (depo, k) => islem(depo, "readwrite", s => s.delete(k)).catch(() => undefined);
const hepsi = depo => islem(depo, "readonly", s => s.getAll()).catch(() => []);
const anahtarlar = depo => islem(depo, "readonly", s => s.getAllKeys()).catch(() => []);
const A = (oid, id) => `${oid}|${id}`;

// ---------------- Paket (ödev + satır + sorular) ----------------
// sorular: sayfa_url imzalı hâliyle saklanır; resim cihazdaysa açılışta objectURL ile değiştirilir.
export async function paketYaz(oid, o, satir, sorular, KZ = {}) {
  const kz = {};
  for (const s of sorular) if (s.kazanim_id && KZ[s.kazanim_id]) kz[s.kazanim_id] = KZ[s.kazanim_id];
  await yaz("paket", A(oid, o.id), { o, satir, sorular, kz, t: Date.now() });
}
export const paketOku = (oid, id) => oku("paket", A(oid, id));

// Ödev listesi (internetsiz açılışta Ödevler ve Bugün için)
export const listeYaz = (oid, odevler, satirlar) => yaz("liste", oid, { odevler, satirlar, t: Date.now() });
export const listeOku = oid => oku("liste", oid);

// ---------------- Resimler ----------------
const resimAnahtari = url => { try { const u = new URL(url, location.href); return u.origin + u.pathname; } catch { return null; } };
const NESNE = new Map(); // resim anahtarı → objectURL (oturum boyunca)
const INIYOR = new Map();

async function resimAl(url) {
  const k = resimAnahtari(url);
  if (!k || url.startsWith("blob:") || url.startsWith("data:")) return false;
  if (INIYOR.has(k)) return INIYOR.get(k);
  const is = (async () => {
    if (await oku("resim", k)) return true;
    try {
      const y = await fetch(url, { mode: "cors", credentials: "omit", referrerPolicy: "no-referrer" });
      if (!y.ok) return false;
      const b = await y.blob();
      if (!b.size || !/^image\//.test(b.type || "image/")) return false;
      await yaz("resim", k, { b, t: Date.now() });
      return true;
    } catch { return false; } // CORS izni olmayan ya da ağ yok: resim yalnız internetle görünür
  })().finally(() => INIYOR.delete(k));
  INIYOR.set(k, is);
  return is;
}

// Soruların resimlerini cihaza al (arka planda çağrılabilir). Dönüş: {hepsi, inen}
export async function resimleriIndir(sorular) {
  const urller = [...new Set(sorular.flatMap(resimler))];
  let inen = 0;
  for (let i = 0; i < urller.length; i += 4) { // aynı anda en çok 4
    const r = await Promise.all(urller.slice(i, i + 4).map(resimAl));
    inen += r.filter(Boolean).length;
  }
  return { hepsi: urller.length, inen };
}

async function cihazda(url) {
  const k = url ? resimAnahtari(url) : null; if (!k) return null;
  let u = NESNE.get(k);
  if (!u) { const r = await oku("resim", k); if (r && r.b) { u = URL.createObjectURL(r.b); NESNE.set(k, u); } }
  return u || null;
}
// Cihazda olan resimler için sayfa_url'yi objectURL ile değiştir (kopya döner)
export async function resimleriYerlestir(sorular) {
  const cikti = [];
  for (const s of sorular) {
    const p = osymParca(s), u = await cihazda(s && s.sayfa_url), pu = p && await cihazda(p.sayfa_url);
    cikti.push(u || pu ? { ...s, ...(u ? { sayfa_url: u } : {}), ...(pu ? { parca_url: pu } : {}) } : s);
  }
  return cikti;
}

// ---------------- Deneme: internetsiz başlangıç ----------------
const BASLA = (oid, id) => `12h-odev-basla|${oid}|${id}`;
export const yerelBasla = (oid, id) => { try { return localStorage.getItem(BASLA(oid, id)); } catch { return null; } };
export function yerelBaslaYaz(oid, id, iso = new Date().toISOString()) { try { localStorage.setItem(BASLA(oid, id), iso); } catch { /* yer yok */ } return iso; }
const yerelBaslaSil = (oid, id) => { try { localStorage.removeItem(BASLA(oid, id)); } catch { /* yok */ } };

// ---------------- İlk teslim denemesinin zamanı ----------------
const ILK = (oid, id) => `12h-odev-ilk-teslim|${oid}|${id}`;
export const ilkTeslim = (oid, id) => { try { return localStorage.getItem(ILK(oid, id)); } catch { return null; } };

// ---------------- Teslim sırası ----------------
// kayıt: {oid, odev_id, ad, cevaplar, sureler, ilk (ISO, cihaz saati), deneme (sayı), red (sunucu reddi metni)}
export async function siraya(oid, o, cevaplar, sureler = {}) {
  const eski = await oku("sira", A(oid, o.id));
  const ilk = (eski && eski.ilk) || new Date().toISOString();
  try { if (!ilkTeslim(oid, o.id)) localStorage.setItem(ILK(oid, o.id), ilk); } catch { /* yer yok */ }
  await yaz("sira", A(oid, o.id), { oid, odev_id: o.id, ad: o.ad, cevaplar, sureler, ilk, deneme: (eski && eski.deneme) || 0, red: null });
  sinyal({ oid });
}
export const siradaki = (oid, id) => oku("sira", A(oid, id));
export const siraListesi = async oid => (await hepsi("sira")).filter(x => x && x.oid === oid);
export async function siradanCikar(oid, id) { await sil("sira", A(oid, id)); sinyal({ oid }); }

// İlk teslim denemesini kaydet (internet olsa da: sonuç ekranında gerçek teslim anı görünsün)
export function teslimDenendi(oid, id) { try { if (!ilkTeslim(oid, id)) localStorage.setItem(ILK(oid, id), new Date().toISOString()); } catch { /* yer yok */ } }

const sinyal = (detay = {}) => { try { window.dispatchEvent(new CustomEvent("12h-sira", { detail: detay })); } catch { /* eski tarayıcı */ } };

let _gonderiliyor = null;
// Sıradakileri gönder. Dönüş: [{odev_id, ad, durum: "gitti"|"red"|"bekliyor"}]
export function siraGonder(api, oid) {
  if (_gonderiliyor) return _gonderiliyor;
  _gonderiliyor = (async () => {
    const sonuc = [];
    if (!navigator.onLine) return sonuc;
    for (const x of await siraListesi(oid)) {
      if (x.red) { sonuc.push({ ...x, durum: "red" }); continue; }
      try {
        const b = yerelBasla(oid, x.odev_id);
        if (b) { try { await api.odevBasla(x.odev_id); } catch { /* başlangıç olmasa da teslim geçer */ } }
        await api.odevTeslim(x.odev_id, x.cevaplar);
        if (x.sureler && Object.keys(x.sureler).length) { try { await api.odevSureKaydet(x.odev_id, x.sureler); } catch { /* odev.js yeniden dener */ } }
        await sil("sira", A(oid, x.odev_id)); yerelBaslaSil(oid, x.odev_id);
        sonuc.push({ ...x, durum: "gitti" });
      } catch (e) {
        if (agHatasi(e) || /oturum/i.test(e.message || "")) { await yaz("sira", A(oid, x.odev_id), { ...x, deneme: (x.deneme || 0) + 1 }); sonuc.push({ ...x, durum: "bekliyor" }); break; }
        if (/zaten teslim/i.test(e.message || "")) { await sil("sira", A(oid, x.odev_id)); sonuc.push({ ...x, durum: "gitti" }); continue; }
        await yaz("sira", A(oid, x.odev_id), { ...x, red: e.message || "Teslim alınmadı." });
        sonuc.push({ ...x, durum: "red" });
      }
    }
    const gitti = sonuc.filter(x => x.durum === "gitti");
    if (gitti.length) {
      toast(gitti.length === 1 ? `İnternet geldi: “${gitti[0].ad}” teslim edildi ✓` : `İnternet geldi: ${gitti.length} teslim gönderildi ✓`, 4000);
      sinyal({ oid, gitti: gitti.map(x => x.odev_id) });
    }
    return sonuc;
  })().finally(() => { _gonderiliyor = null; });
  return _gonderiliyor;
}

// Öğrenci girişinde bir kez: internet gelince ve sayfa görünür olunca sırayı gönder; eski paketleri temizle
let _kuruldu = false;
export function cevrimdisiKur(ctx) {
  if (_kuruldu || !ctx || !ctx.ben || ctx.ben.rol !== "ogrenci") return;
  _kuruldu = true;
  const g = () => { if (navigator.onLine) siraGonder(ctx.api, ctx.ben.id).catch(() => {}); };
  addEventListener("online", g);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") g(); });
  setInterval(g, 30000);
  setTimeout(g, 1500);
  setTimeout(() => temizle(ctx.ben.id).catch(() => {}), 5000);
}

// 21 günden eski paketler ve hiçbir pakette kullanılmayan resimler silinir (telefon dolmasın)
async function temizle(oid) {
  const sinir = Date.now() - 21 * 864e5, kullanilan = new Set();
  for (const k of await anahtarlar("paket")) {
    const p = await oku("paket", k);
    if (!p || p.t < sinir) { await sil("paket", k); continue; }
    for (const s of p.sorular || []) for (const x of resimler(s)) { const r = resimAnahtari(x); if (r) kullanilan.add(r); }
  }
  for (const k of await anahtarlar("resim")) if (!kullanilan.has(k)) await sil("resim", k);
  void oid;
}
