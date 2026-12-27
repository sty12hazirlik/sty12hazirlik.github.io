// YEREL ARKA UÇ — her şey bu cihazda durur (localStorage + IndexedDB).
// Geliştirme, deneme ve Supabase hazır olana kadar kullanım içindir. api.js sözleşmesine uyar.
import { ornekVeri, ornekSoruGorseli, ORNEK_KAZANIM, soruBankasiVerisi } from "./ornek.js";
import { yeniId, bugun, gunEkle, SIKLAR } from "../core/util.js";
import { denemeSonucu } from "../core/net.js";

const ANAHTAR = "12h-yerel-db-v1", OTURUM = "12h-yerel-oturum";

// ---------- Depolama ----------
let DB = null;
function yukle() {
  if (DB) return DB;
  try { DB = JSON.parse(localStorage.getItem(ANAHTAR)); } catch { DB = null; }
  if (!DB) { DB = ornekVeri(); kaydet(); }
  if (!DB.soru) { Object.assign(DB, soruBankasiVerisi()); kaydet(); } // soru bankasından önceki yerel veritabanı
  if (!DB.calisma) { DB.calisma = []; DB.konu_plan = []; kaydet(); } // çalışma kaydı ve konu planından önceki yerel veritabanı
  if (!DB.dis_deneme) { DB.dis_deneme = []; kaydet(); } // dış denemelerden önceki yerel veritabanı
  if (!DB.konu_anket) { DB.konu_anket = []; DB.konu_anket_cevap = []; kaydet(); } // konu anketinden önceki yerel veritabanı (0033)
  if (!DB.kullanim) { DB.kullanim = []; kaydet(); } // uygulama kullanımından önceki yerel veritabanı
  if (!DB.hazir_deneme) { Object.assign(DB, hazirDenemeOrnegi(DB)); kaydet(); } // hazır denemelerden önceki yerel veritabanı (0022)
  return DB;
}
function kaydet() { try { localStorage.setItem(ANAHTAR, JSON.stringify(DB)); } catch (e) { console.warn("Yerel kayıt yapılamadı", e); } }
const kopya = v => v == null ? v : JSON.parse(JSON.stringify(v));

// Görseller IndexedDB'de (localStorage küçük kalsın)
let idb;
function gorselDb() {
  if (idb) return idb;
  idb = new Promise((res, rej) => { const r = indexedDB.open("12h-gorsel", 1); r.onupgradeneeded = () => r.result.createObjectStore("g"); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  return idb;
}
async function gorselYaz(yol, blob) { const d = await gorselDb(); return new Promise((res, rej) => { const t = d.transaction("g", "readwrite"); t.objectStore("g").put(blob, yol); t.oncomplete = () => res(yol); t.onerror = () => rej(t.error); }); }
async function gorselOku(yol) { const d = await gorselDb(); return new Promise((res, rej) => { const t = d.transaction("g"); const r = t.objectStore("g").get(yol); r.onsuccess = () => res(r.result || null); r.onerror = () => rej(r.error); }); }

// Yerel verileri sıfırla (deneme için) — api'de yok, test sayfaları kullanabilir
export function sifirla() { localStorage.removeItem(ANAHTAR); localStorage.removeItem(OTURUM); DB = null; }

// ---------- Yetki ----------
function benK() { const id = localStorage.getItem(OTURUM); return id ? yukle().kullanici.find(k => k.id === id && k.aktif) : null; }
function girisli() { const k = benK(); if (!k) throw new Error("Oturum kapalı. Lütfen yeniden giriş yapın."); return k; }
function hocaMi() { const k = girisli(); if (k.rol !== "hoca") throw new Error("Bu işlem için hoca yetkisi gerekir."); return k; }
function yazabilir() { const k = girisli(); if (k.rol === "mesul") throw new Error("Eğitim mesulü hesabı yalnız görüntüleyebilir."); return k; }
// Öğrenci yalnız kendi kaydına; hoca/mesul herkese
function kimin(ogrenci_id) { const k = girisli(); if (k.rol === "ogrenci") return k.id; return ogrenci_id; }
function kendiMi(ogrenci_id) { const k = yazabilir(); if (k.rol === "ogrenci" && ogrenci_id !== k.id) throw new Error("Başka öğrencinin kaydını değiştiremezsiniz."); return k; }
const disariVer = k => { if (!k) return k; const { sifre, ...r } = k; return kopya(r); };
const bekle = () => new Promise(r => setTimeout(r, 0));

// ---------- Oturum ----------
export async function giris(kullanici_adi, sifre) {
  await bekle();
  const ad = String(kullanici_adi || "").trim().toLocaleLowerCase("tr");
  const k = yukle().kullanici.find(x => x.kullanici_adi === ad && x.aktif);
  if (!k || k.sifre !== String(sifre)) throw new Error("Kullanıcı adı ya da şifre yanlış.");
  localStorage.setItem(OTURUM, k.id);
  return disariVer(k);
}
export async function cikis() { localStorage.removeItem(OTURUM); }
export async function ben() { return disariVer(benK()); }

// ---------- Kullanıcılar ----------
export async function kullanicilar({ rol } = {}) {
  const b = girisli();
  let l = yukle().kullanici.filter(k => k.aktif !== false || b.rol === "hoca");
  if (b.rol === "ogrenci") l = l.filter(k => k.id === b.id);
  if (rol) l = l.filter(k => k.rol === rol);
  return l.map(disariVer);
}
export async function kullaniciKaydet(k) {
  const b = yazabilir();
  if (b.rol !== "hoca" && k.id !== b.id) throw new Error("Yetkiniz yok.");
  const l = yukle().kullanici, i = l.findIndex(x => x.id === k.id);
  if (i < 0) throw new Error("Kullanıcı bulunamadı.");
  const izinli = b.rol === "hoca" ? k : { hedef: k.hedef }; // öğrenci yalnız hedefini değiştirir
  const { sifre, rol, ...r } = izinli;
  l[i] = Object.assign(l[i], r, b.rol === "hoca" && rol ? { rol } : {});
  kaydet(); return disariVer(l[i]);
}
export async function hesapAc({ ad, kullanici_adi, sifre, rol = "ogrenci", alan = null, sinif = 11, veli_onay = false }) {
  hocaMi();
  const ka = String(kullanici_adi || "").trim().toLocaleLowerCase("tr");
  if (!/^[a-z0-9._-]{3,30}$/.test(ka)) throw new Error("Kullanıcı adı 3–30 harf olmalı; yalnız a-z, rakam, nokta, tire.");
  if (!/^\d{6}$/.test(String(sifre))) throw new Error("Şifre 6 haneli rakam olmalı.");
  if (yukle().kullanici.some(k => k.kullanici_adi === ka)) throw new Error("Bu kullanıcı adı alınmış.");
  const k = { id: yeniId("u-"), rol, ad, kullanici_adi: ka, sifre: String(sifre), alan, sinif, hedef: null, aktif: true, veli_onay };
  yukle().kullanici.push(k); kaydet(); return disariVer(k);
}
export async function sifreSifirla(id, yeniSifre) {
  hocaMi();
  if (!/^\d{6}$/.test(String(yeniSifre))) throw new Error("Şifre 6 haneli rakam olmalı.");
  const k = yukle().kullanici.find(x => x.id === id); if (!k) throw new Error("Kullanıcı bulunamadı.");
  k.sifre = String(yeniSifre); kaydet();
}
export async function kullaniciAdiDegistir(id, kullanici_adi) {
  hocaMi();
  const ka = String(kullanici_adi || "").trim().toLocaleLowerCase("tr");
  if (!/^[a-z0-9._-]{3,30}$/.test(ka)) throw new Error("Kullanıcı adı 3–30 harf olmalı; yalnız a-z, rakam, nokta, tire.");
  const l = yukle().kullanici, k = l.find(x => x.id === id); if (!k) throw new Error("Kullanıcı bulunamadı.");
  if (l.some(x => x.id !== id && x.kullanici_adi === ka)) throw new Error("Bu kullanıcı adı alınmış.");
  k.kullanici_adi = ka; kaydet(); return disariVer(k);
}
export async function hesapSil(id) {
  const b = hocaMi();
  const D = yukle(), k = D.kullanici.find(x => x.id === id);
  if (!k) throw new Error("Kullanıcı bulunamadı.");
  if (id === b?.id || k.rol === "hoca") throw new Error("Hoca hesabı buradan silinmez.");
  // sunucudaki cascade gibi: bu kişiye ait bütün satırlar gider
  for (const [ad, l] of Object.entries(D)) {
    if (!Array.isArray(l)) continue;
    D[ad] = ad === "kullanici" ? l.filter(x => x.id !== id) : l.filter(x => !(x && (x.ogrenci_id === id || x.kullanici_id === id || x.alici_id === id)));
  }
  kaydet();
}

// ---------- Kazanımlar (app/data/kazanim/*.json + örnek liste) ----------
let KAZ = null;
async function kazYukle() {
  if (KAZ) return KAZ;
  let liste = [];
  try {
    const idx = await (await fetch(new URL("../../data/kazanim/index.json", import.meta.url))).json();
    for (const d of idx) { try { liste.push(...await (await fetch(new URL("../../data/kazanim/" + d.dosya, import.meta.url))).json()); } catch { /* eksik dosya */ } }
  } catch { /* liste henüz yok */ }
  KAZ = [...liste, ...ORNEK_KAZANIM];
  return KAZ;
}
export async function kazanimlar({ ders, sinav, sinif } = {}) {
  let l = await kazYukle();
  if (ders) l = l.filter(k => k.ders === ders);
  if (sinav) l = l.filter(k => k.sinav === sinav);
  if (sinif) l = l.filter(k => k.sinif === sinif);
  return kopya(l);
}
export async function kazanim(id) { return kopya((await kazYukle()).find(k => k.id === id) || null); }

// ---------- Denemeler ----------
// Öğrenci, deneme kapanana kadar cevap anahtarını göremez (evde kopyaya karşı)
const anahtarGizle = (d, b) => {
  const k = kopya(d);
  if (b.rol === "ogrenci" && k.durum !== "kapali") k.sorular = (k.sorular || []).map(s => Object.assign(s, { ans: null }));
  return k;
};
export async function denemeler({ durum } = {}) {
  const b = girisli();
  let l = yukle().deneme;
  if (b.rol === "ogrenci") l = l.filter(d => d.durum !== "taslak");
  if (durum) l = l.filter(d => Array.isArray(durum) ? durum.includes(d.durum) : d.durum === durum);
  return [...l].sort((a, c) => a.tarih < c.tarih ? -1 : 1).map(d => anahtarGizle(d, b));
}
export async function deneme(id) {
  const b = girisli(); const d = yukle().deneme.find(x => x.id === id);
  if (!d || (b.rol === "ogrenci" && d.durum === "taslak")) return null;
  return anahtarGizle(d, b);
}
export async function denemeGorselleri(deneme_id) {
  girisli();
  return kopya(yukle().deneme_gorsel.filter(g => g.deneme_id === deneme_id).sort((a, b) => a.no - b.no).map(({ no, yol }) => ({ no, yol })));
}
export async function denemeKapat(deneme_id) {
  hocaMi();
  const D = yukle(), dn = D.deneme.find(d => d.id === deneme_id);
  if (!dn) throw new Error("Deneme bulunamadı.");
  if (!(dn.sorular || []).some(s => s.ans)) throw new Error("Cevap anahtarı girilmemiş; deneme kapatılamaz.");
  dn.durum = "kapali";
  const bekleyen = D.deneme_cevap.filter(c => c.deneme_id === deneme_id && !c.onayli);
  for (const c of bekleyen) {
    c.onayli = true;
    const s = denemeSonucu(dn, c.cevaplar);
    defteriDoldur(dn, c.ogrenci_id, [...s.yanlis, ...s.bos]);
  }
  kaydet();
  return { onaylanan: bekleyen.length };
}
export async function denemeSil(id) {
  hocaMi(); const D = yukle();
  D.deneme = D.deneme.filter(x => x.id !== id);
  D.deneme_cevap = D.deneme_cevap.filter(x => x.deneme_id !== id);
  D.deneme_gorsel = D.deneme_gorsel.filter(x => x.deneme_id !== id);
  for (const f of D.defter) if (f.deneme_id === id) f.deneme_id = null;
  kaydet();
}
export async function denemeKaydet(d) {
  hocaMi();
  const l = yukle().deneme;
  if (!d.id) d = Object.assign({ id: yeniId("d-"), durum: "taslak", sorular: [], yontem: "ogrenci", sinif: yukle().ayar.sinif_duzeyi || 11 }, d);
  const i = l.findIndex(x => x.id === d.id);
  if (i < 0) l.push(kopya(d)); else l[i] = Object.assign(l[i], kopya(d));
  kaydet(); return kopya(l.find(x => x.id === d.id));
}
export async function denemeGorselYukle(deneme_id, no, blob) {
  hocaMi();
  const yol = `deneme/${deneme_id}/${no}.jpg`;
  await gorselYaz(yol, blob);
  const g = yukle().deneme_gorsel; const i = g.findIndex(x => x.deneme_id === deneme_id && x.no === no);
  if (i < 0) g.push({ deneme_id, no, yol }); else g[i].yol = yol;
  // Daha önce açılmış defter kayıtlarına da görseli bağla
  for (const f of yukle().defter) if (f.deneme_id === deneme_id && f.no === no) f.gorsel_yol = yol;
  kaydet(); return yol;
}

// ---------- Cevaplar ----------
export async function cevaplar({ deneme_id, ogrenci_id } = {}) {
  const oid = kimin(ogrenci_id);
  let l = yukle().deneme_cevap;
  if (deneme_id) l = l.filter(c => c.deneme_id === deneme_id);
  if (oid) l = l.filter(c => c.ogrenci_id === oid);
  const dm = Object.fromEntries(yukle().deneme.map(d => [d.id, d]));
  const ogr = girisli().rol === "ogrenci";
  return l.map(c => {
    // Öğrenci, onaylanmamış cevabının netini göremez (anahtar henüz gizli)
    const s = dm[c.deneme_id] && (c.onayli || !ogr) ? denemeSonucu(dm[c.deneme_id], c.cevaplar) : null;
    return Object.assign(kopya(c), s ? { net: s.dersler, toplam_net: s.toplam_net } : { net: null, toplam_net: null });
  });
}
export async function cevapKaydet(c) {
  const b = kendiMi(c.ogrenci_id);
  const dn = yukle().deneme.find(d => d.id === c.deneme_id);
  if (!dn) throw new Error("Deneme bulunamadı.");
  if (b.rol === "ogrenci") {
    if (dn.durum !== "acik") throw new Error("Bu deneme cevap almaya kapalı.");
    if (dn.yontem === "kamera") throw new Error("Bu denemenin optiği hoca tarafından okutulacak.");
  }
  const l = yukle().deneme_cevap, i = l.findIndex(x => x.deneme_id === c.deneme_id && x.ogrenci_id === c.ogrenci_id);
  if (i >= 0 && l[i].onayli && b.rol === "ogrenci") throw new Error("Cevapların gönderildi; değiştirmek için hocana söyle.");
  if (i >= 0 && b.rol === "ogrenci") throw new Error("Cevapların zaten gönderildi.");
  // Öğrencinin gönderdiği cevap onaysızdır; hoca denemeyi kapatınca (denemeKapat) onaylanır.
  const onayli = b.rol === "hoca" ? c.onayli !== false : false;
  const kayit = { deneme_id: c.deneme_id, ogrenci_id: c.ogrenci_id, cevaplar: kopya(c.cevaplar || {}), kaynak: c.kaynak || (b.rol === "hoca" ? "kamera" : "ogrenci"), onayli, zaman: new Date().toISOString() };
  if (i < 0) l.push(kayit); else l[i] = kayit;
  const s = denemeSonucu(dn, kayit.cevaplar);
  if (kayit.onayli) defteriDoldur(dn, kayit.ogrenci_id, [...s.yanlis, ...s.bos]);
  kaydet();
  return Object.assign(kopya(kayit), onayli ? { net: s.dersler, toplam_net: s.toplam_net } : { net: null, toplam_net: null });
}
function defteriDoldur(dn, ogrenci_id, numaralar) {
  const D = yukle();
  const gm = Object.fromEntries(D.deneme_gorsel.filter(g => g.deneme_id === dn.id).map(g => [g.no, g.yol]));
  const simdi = new Date().toISOString();
  for (const no of numaralar) {
    if (D.defter.some(f => f.ogrenci_id === ogrenci_id && f.deneme_id === dn.id && f.no === no)) continue;
    const s = dn.sorular.find(x => x.no === no);
    D.defter.push({ id: yeniId("f-"), ogrenci_id, kaynak: "deneme", deneme_id: dn.id, no, ders: s.ders, kazanim_id: s.kazanim_id, durum: "yeniden", neden: null,
      dogru: s.ans, gorsel_yol: gm[no] || (dn.ornek ? `ornek:${s.kazanim_id}:${no}` : null), not: "", olusturma: simdi, guncelleme: simdi, soruldu_tarih: null, anladim_tarih: null, tekrar_tarih: null, tekrar_adim: 0 });
  }
}

// ---------- Soru defteri ----------
export async function defter({ ogrenci_id, durum, ders, kaynak } = {}) {
  const oid = kimin(ogrenci_id);
  let l = yukle().defter;
  if (oid) l = l.filter(f => f.ogrenci_id === oid);
  if (durum) l = l.filter(f => Array.isArray(durum) ? durum.includes(f.durum) : f.durum === durum);
  if (ders) l = l.filter(f => f.ders === ders);
  if (kaynak) l = l.filter(f => f.kaynak === kaynak);
  return kopya([...l].sort((a, b) => a.olusturma < b.olusturma ? 1 : -1));
}
export async function defterEkle(kayit, blob) {
  const b = yazabilir();
  const oid = b.rol === "ogrenci" ? b.id : kayit.ogrenci_id;
  if (!oid) throw new Error("Öğrenci belirtilmedi.");
  const simdi = new Date().toISOString(), id = yeniId("f-");
  const f = Object.assign({ kaynak: "foto", deneme_id: null, no: null, durum: "cozemedim", neden: null, dogru: null, gorsel_yol: null, not: "", soruldu_tarih: null, anladim_tarih: null }, kopya(kayit), { id, ogrenci_id: oid, olusturma: simdi, guncelleme: simdi });
  if (blob) f.gorsel_yol = await gorselYaz(`foto/${oid}/${id}.jpg`, blob);
  yukle().defter.push(f); kaydet(); return kopya(f);
}
export async function defterGuncelle(id, alanlar) {
  const f = yukle().defter.find(x => x.id === id); if (!f) throw new Error("Kayıt bulunamadı.");
  kendiMi(f.ogrenci_id);
  const { id: _, ogrenci_id, ...r } = alanlar;
  if (r.durum === "soruldu" && f.durum !== "soruldu") r.soruldu_tarih = bugun();
  if (r.durum === "anladim" && f.durum !== "anladim") r.anladim_tarih = bugun();
  Object.assign(f, r, { guncelleme: new Date().toISOString() }); kaydet(); return kopya(f);
}
export async function defterSil(id) {
  const D = yukle(), f = D.defter.find(x => x.id === id); if (!f) return;
  kendiMi(f.ogrenci_id);
  D.defter = D.defter.filter(x => x.id !== id); kaydet();
}
const urlOnbellek = new Map();
export async function gorselUrl(yol) {
  if (!yol) return null;
  if (urlOnbellek.has(yol)) return urlOnbellek.get(yol);
  let url = null;
  if (yol.startsWith("ornek:")) {
    const [, kid, etiket] = yol.split(":");
    const k = (await kazYukle()).find(x => x.id === kid);
    url = ornekSoruGorseli(k ? k.konu : "Konu", etiket);
  } else {
    const b = await gorselOku(yol); if (b) url = URL.createObjectURL(b);
  }
  if (url) urlOnbellek.set(yol, url);
  return url;
}

// ---------- Çalışma kaydı ve konu planı ----------
export async function calisma({ ogrenci_id, aralik } = {}) {
  return ogrenciSuz("calisma", ogrenci_id, c => aralikta(c.tarih, aralik))
    .sort((a, b) => a.tarih < b.tarih ? 1 : a.tarih > b.tarih ? -1 : (a.olusturma < b.olusturma ? 1 : -1));
}
export async function calismaKaydet(c) {
  const b = yazabilir();
  const k = Object.assign({}, c, { ogrenci_id: b.rol === "ogrenci" ? b.id : c.ogrenci_id });
  kendiMi(k.ogrenci_id);
  for (const a of ["dogru", "yanlis", "bos"]) k[a] = Math.max(0, Number(k[a]) || 0);
  if (!(k.dogru + k.yanlis + k.bos)) throw new Error("En az bir soru gir.");
  if (!k.id) Object.assign(k, { id: yeniId("c-"), olusturma: new Date().toISOString() });
  k.tarih ||= bugun();
  return upsert("calisma", k, (x, y) => x.id === y.id);
}
export async function calismaSil(id) {
  const D = yukle(), c = D.calisma.find(x => x.id === id); if (!c) return;
  kendiMi(c.ogrenci_id); D.calisma = D.calisma.filter(x => x.id !== id); kaydet();
}
export async function konuPlan() { girisli(); return kopya([...yukle().konu_plan].sort((a, b) => a.ay < b.ay ? -1 : 1)); }
export async function konuPlanKaydet(satirlar) {
  hocaMi(); const D = yukle();
  for (const s of satirlar) {
    D.konu_plan = D.konu_plan.filter(x => !(x.ders === s.ders && x.sinif === s.sinif && x.konu === s.konu));
    if (s.ay) D.konu_plan.push({ ders: s.ders, sinif: s.sinif, konu: s.konu, ay: s.ay });
  }
  kaydet();
}

// ---------- Soru bankası ve ödev ----------
// Anahtar ayrı (soru_anahtar: {soru_id: "B"}); öğrenci yalnız teslimden sonra, kendi satırındaki
// `anahtar` kopyasından görür (Supabase'deki odev_teslim rpc'si ile aynı davranış).
const soruSirasi = (a, b) => (a.kitap || "").localeCompare(b.kitap || "", "tr") || (a.sira || 0) - (b.sira || 0) || (a.id < b.id ? -1 : 1);
export async function sorular({ sinav, ders, konu, kazanim_id, kazanim_idler, idler, kaynak } = {}) {
  const b = girisli(), D = yukle();
  let l = D.soru;
  if (idler) {
    const k = new Set(idler); l = l.filter(s => k.has(s.id));
    // Hazır deneme sorusunu öğrenci yalnız kendisine verilmiş (açılmış) ödevde görür (sunucuda 0022 RLS)
    if (b.rol === "ogrenci") {
      const gorur = new Set(D.odev.filter(o => o.durum !== "taslak" && odevimMi(b, o.id)).flatMap(o => o.soru_idler || []));
      l = l.filter(s => s.kaynak !== "hazir-deneme" || gorur.has(s.id));
    }
  } else l = l.filter(s => s.kaynak !== "hazir-deneme"); // havuza karışmaz
  if (sinav) l = l.filter(s => s.sinav === sinav);
  if (kaynak) l = l.filter(s => s.kaynak === kaynak);
  if (ders) l = l.filter(s => s.ders === ders);
  if (konu) l = l.filter(s => s.konu === konu);
  if (kazanim_id) l = l.filter(s => s.kazanim_id === kazanim_id);
  if (kazanim_idler) { const k = new Set(kazanim_idler); l = l.filter(s => k.has(s.kazanim_id)); }
  return kopya([...l].sort(soruSirasi));
}
export async function soruBilgi(idler) {
  return (await sorular({ idler })).map(({ id, ders, sinav, kazanim_id }) => ({ id, ders, sinav, kazanim_id }));
}
export async function soruHavuzu(kazanim_idler) {
  return (await sorular({ kazanim_idler })).map(({ id, kaynak, sinav, ders, konu, kitap, sira, kazanim_id, zorluk, baglam }) => ({ id, kaynak, sinav, ders, konu, kitap, sira, kazanim_id, zorluk, baglam }));
}
// Hazır denemeler (sunucuda 0022 hazir_deneme tablosu; yalnız hoca/mesul)
export async function hazirDenemeler() {
  const b = girisli(); if (b.rol === "ogrenci" && Number(b.sinif) !== 12) throw new Error("Hazır denemeleri yalnız hoca görür.");
  return kopya([...(yukle().hazir_deneme || [])].sort((x, y) => x.yayin.localeCompare(y.yayin, "tr") || x.kitap_kod.localeCompare(y.kitap_kod) || x.sira - y.sira));
}
export async function hazirDenemePlanla({ id, plan_tarih }) {
  hocaMi(); const h = (yukle().hazir_deneme || []).find(x => x.id === id);
  if (!h) throw new Error("Deneme bulunamadı.");
  h.plan_tarih = plan_tarih || null; kaydet(); return { id, plan_tarih: h.plan_tarih };
}
// Yerel örnek: örnek bankanın sorularının kopyaları (kaynak 'hazir-deneme'), iki kitap
function hazirDenemeOrnegi(D) {
  const temel = (D.soru || []).filter(s => s.ders === "mat" && s.kaynak !== "hazir-deneme").slice(0, 8);
  if (!temel.length) return { hazir_deneme: [] };
  const soru = [], hazir = [];
  const kitaplar = [
    { kod: "sarmalkonuden11", yayin: "Bilgi Sarmal", kitap: "Bilgi Sarmal 11 Matematik Konu Denemeleri", tur: "deneme", ders: "mat", sure: 40, ad: n => ["Temel Kavramlar Konu Tarama", "Sayı Basamakları Konu Tarama", "Bölme ve Bölünebilme Konu Tarama"][n - 1], adet: 3, n: 6 },
    { kod: "ozdebir11mat", yayin: "Özdebir", kitap: "Özdebir 11 Matematik Yaprak Test", tur: "yaprak", ders: "mat", sure: 20, ad: n => `Test ${n} · İstatistiksel Araştırma Sorusu`, adet: 2, n: 4 },
  ];
  for (const k of kitaplar) for (let t = 1; t <= k.adet; t++) {
    const idler = [];
    for (let i = 0; i < k.n; i++) {
      const o = temel[(t * k.n + i) % temel.length], id = `${k.kod}-${t}-${i + 1}`;
      soru.push({ ...o, id, kaynak: "hazir-deneme", kitap: k.kitap, konu: k.ad(t), sira: t * 100 + i + 1, sinav: "AYT" });
      D.soru_anahtar[id] = D.soru_anahtar[o.id] || "A";
      idler.push(id);
    }
    hazir.push({ id: `${k.kod}-${t}`, kitap_kod: k.kod, yayin: k.yayin, kitap: k.kitap, sira: t, ad: k.ad(t), tur: k.tur, ders: k.ders, sinif: 11, sure_dk: k.sure, soru_idler: idler, acik_uclu: 0, aciklama: null });
  }
  return { soru: [...D.soru, ...soru], soru_anahtar: D.soru_anahtar, hazir_deneme: hazir };
}
export async function soruAnahtari(idler = []) {
  const b = girisli(); if (b.rol === "ogrenci") throw new Error("Cevap anahtarını yalnız hoca görür.");
  const a = yukle().soru_anahtar;
  return Object.fromEntries(idler.filter(id => a[id]).map(id => [id, a[id]]));
}
const acildiMi = id => { const o = yukle().odev.find(x => x.id === id); return !o || !o.baslangic || o.baslangic <= bugun(); };
// Önceden hazırlanan sabah paragraf testi (sunucuda 0024) 3 gün önceden okunur (telefona iner), günü gelmeden teslim alınmaz
const okunurMu = id => { const o = yukle().odev.find(x => x.id === id); return acildiMi(id) || !!(o && o.plan && o.plan.tur === "paragraf" && o.baslangic <= gunEkle(bugun(), 3)); };
const odevimMi = (b, id) => b.rol !== "ogrenci" || (yukle().odev_ogrenci.some(x => x.odev_id === id && x.ogrenci_id === b.id) && okunurMu(id));
export async function odevler() {
  const b = girisli();
  return kopya(yukle().odev.filter(o => odevimMi(b, o.id)).sort((a, c) => a.olusturma < c.olusturma ? 1 : -1));
}
export async function odev(id) {
  const b = girisli(); const o = yukle().odev.find(x => x.id === id);
  return o && odevimMi(b, id) ? kopya(o) : null;
}
export async function odevKaydet(o) {
  hocaMi();
  const D = yukle(), simdi = new Date().toISOString();
  const { ogrenci_idler, ...alan } = kopya(o);
  if (alan.soru_idler) alan.soru_idler = [...new Set(alan.soru_idler)];
  let k = alan.id ? D.odev.find(x => x.id === alan.id) : null;
  if (alan.id && !k) throw new Error("Ödev bulunamadı.");
  if (!k) {
    if (!alan.ad || !(alan.soru_idler || []).length) throw new Error("Ödevin adı ve en az bir sorusu olmalı.");
    k = { id: yeniId("o-"), aciklama: null, son_tarih: null, durum: "acik", olusturma: simdi };
    D.odev.push(k);
  }
  Object.assign(k, alan, { id: k.id, guncelleme: simdi });
  for (const ogrenci_id of ogrenci_idler || []) {
    if (!D.odev_ogrenci.some(x => x.odev_id === k.id && x.ogrenci_id === ogrenci_id)) D.odev_ogrenci.push({ odev_id: k.id, ogrenci_id, cevaplar: {}, anahtar: null, dogru: null, yanlis: null, bos: null, teslim: null });
  }
  kaydet(); return kopya(k);
}
export async function odevOgrenciCikar(odev_id, ogrenci_id) {
  hocaMi(); const D = yukle(), s = D.odev_ogrenci.find(x => x.odev_id === odev_id && x.ogrenci_id === ogrenci_id);
  if (s && s.teslim) throw new Error("Bu öğrenci ödevi teslim etti; çıkarılamaz.");
  D.odev_ogrenci = D.odev_ogrenci.filter(x => x !== s); kaydet();
}
export async function soruKazanimKaydet(id, kazanim_id) {
  hocaMi(); const s = yukle().soru.find(x => x.id === id); if (!s) throw new Error("Soru bulunamadı.");
  s.kazanim_id = kazanim_id || null; kaydet(); return { id, kazanim_id: s.kazanim_id };
}
export async function odevSil(id) {
  hocaMi(); const D = yukle();
  D.odev = D.odev.filter(x => x.id !== id); D.odev_ogrenci = D.odev_ogrenci.filter(x => x.odev_id !== id); kaydet();
}
export async function odevOgrencileri({ odev_id, ogrenci_id } = {}) {
  const oid = kimin(ogrenci_id);
  return kopya(yukle().odev_ogrenci.filter(x => (!odev_id || x.odev_id === odev_id) && (!oid || x.ogrenci_id === oid)));
}
export async function odevTeslim(odev_id, cevaplar) {
  const b = girisli(); if (b.rol !== "ogrenci") throw new Error("Ödevi yalnız öğrenci teslim eder.");
  const D = yukle(), o = D.odev.find(x => x.id === odev_id);
  if (!o) throw new Error("Ödev bulunamadı.");
  const s = D.odev_ogrenci.find(x => x.odev_id === odev_id && x.ogrenci_id === b.id);
  if (!s) throw new Error("Bu ödev sana verilmemiş.");
  if (s.teslim) throw new Error("Bu ödev zaten teslim edildi.");
  if (o.durum !== "acik") throw new Error("Bu ödev kapatıldı; teslim alınmıyor.");
  if (o.baslangic && o.baslangic > bugun()) throw new Error("Bu deneme henüz açılmadı.");
  return teslimYaz(D, o, s, b.id, cevaplar);
}
// Hoca, optik formdan okunan cevapları öğrenci adına yazar (sunucuda odev_teslim_hoca, migration 0027)
export async function odevTeslimHoca(odev_id, ogrenci_id, cevaplar) {
  const b = girisli(); if (b.rol !== "hoca") throw new Error("Yalnız hoca girer.");
  const D = yukle(), o = D.odev.find(x => x.id === odev_id);
  if (!o) throw new Error("Ödev bulunamadı.");
  const s = D.odev_ogrenci.find(x => x.odev_id === odev_id && x.ogrenci_id === ogrenci_id);
  if (!s) throw new Error("Bu deneme bu öğrenciye verilmemiş.");
  return teslimYaz(D, o, s, ogrenci_id, cevaplar);
}
function teslimYaz(D, o, s, ogrId, cevaplar) {
  const b = { id: ogrId };
  const sm = Object.fromEntries(D.soru.map(x => [x.id, x]));
  const c = {}, a = {}; let d = 0, y = 0, bs = 0;
  const iptal = new Set((o.plan && o.plan.iptal) || []); // iptal edilen soru sayılmaz (sunucuda 0030)
  for (const id of o.soru_idler) {
    let v = String((cevaplar || {})[id] || "").trim().toUpperCase() || null;
    if (v && (!SIKLAR.includes(v) || SIKLAR.indexOf(v) >= ((sm[id] && sm[id].secenek) || 5))) v = null;
    const dogru = iptal.has(id) ? null : D.soru_anahtar[id] || null;
    c[id] = v; a[id] = dogru;
    if (!dogru) continue; else if (!v) bs++; else if (v === dogru) d++; else y++;
  }
  Object.assign(s, { cevaplar: c, anahtar: a, dogru: d, yanlis: y, bos: bs, teslim: new Date().toISOString() });
  // yanlış ve boşlar kendiliğinden deftere (sunucudaki odev_teslim ile aynı)
  const simdi = new Date().toISOString();
  for (const id of o.soru_idler) {
    if (!a[id] || c[id] === a[id] || D.defter.some(f => f.ogrenci_id === b.id && f.soru_id === id)) continue;
    const q = sm[id] || {};
    D.defter.push({ id: yeniId("f-"), ogrenci_id: b.id, kaynak: "odev", soru_id: id, deneme_id: null, no: null, ders: q.ders || null, kazanim_id: q.kazanim_id || null,
      durum: "yeniden", neden: null, dogru: a[id], gorsel_yol: null, not: "", olusturma: simdi, guncelleme: simdi, soruldu_tarih: null, anladim_tarih: null, tekrar_tarih: null, tekrar_adim: 0 });
  }
  kaydet(); return kopya(s);
}
export async function odevTaslakKaydet(odev_id, cevaplar) {
  const b = girisli(); if (b.rol !== "ogrenci") throw new Error("Yalnız öğrenci kaydeder.");
  const D = yukle(), o = D.odev.find(x => x.id === odev_id), s = D.odev_ogrenci.find(x => x.odev_id === odev_id && x.ogrenci_id === b.id);
  if (!o || !s || s.teslim) return;
  s.cevaplar = Object.fromEntries(o.soru_idler.filter(id => SIKLAR.includes((cevaplar || {})[id])).map(id => [id, cevaplar[id]]));
  s.guncelleme = new Date().toISOString(); kaydet();
}
export async function paragrafCevapAc() { return 0; } // yerelde cevaplar teslimde açılır
export async function odevSureKaydet(odev_id, sureler) {
  const b = girisli(); if (b.rol !== "ogrenci") throw new Error("Yalnız öğrenci kaydeder.");
  const s = yukle().odev_ogrenci.find(x => x.odev_id === odev_id && x.ogrenci_id === b.id);
  if (!s) return; s.sureler = Object.assign({}, s.sureler || {}, sureler || {}); kaydet();
}
export async function disDenemeler({ ogrenci_id } = {}) {
  return ogrenciSuz("dis_deneme", ogrenci_id).sort((a, b) => a.tarih < b.tarih ? 1 : -1);
}
export async function disDenemeKaydet(d) {
  const b = yazabilir();
  const k = Object.assign({}, d, { ogrenci_id: b.rol === "ogrenci" ? b.id : d.ogrenci_id });
  kendiMi(k.ogrenci_id);
  if (!k.yayin || !k.tur) throw new Error("Yayın ve tür gerekli.");
  if (!k.id) Object.assign(k, { id: yeniId("x-"), olusturma: new Date().toISOString() });
  k.tarih ||= bugun();
  return upsert("dis_deneme", k, (x, y) => x.id === y.id);
}
// Konu anketi (0033)
export async function konuAnketleri() {
  const b = girisli();
  return kopya(yukle().konu_anket.filter(a => b.rol !== "ogrenci" || (a.alicilar || []).includes(b.id)))
    .sort((a, b) => a.olusturma < b.olusturma ? 1 : -1);
}
export async function konuAnketKaydet(a) {
  hocaMi();
  const k = Object.assign({ maddeler: [], alicilar: [], durum: "acik" }, a);
  if (!k.ad) throw new Error("Anket adı gerekli.");
  if (!k.id) Object.assign(k, { id: yeniId("ka-"), olusturma: new Date().toISOString() });
  return upsert("konu_anket", k, (x, y) => x.id === y.id);
}
export async function konuAnketSil(id) {
  hocaMi(); const D = yukle();
  D.konu_anket = D.konu_anket.filter(a => a.id !== id); D.konu_anket_cevap = D.konu_anket_cevap.filter(c => c.anket_id !== id); kaydet();
}
export async function konuAnketCevaplari({ anket_id, ogrenci_id } = {}) {
  return ogrenciSuz("konu_anket_cevap", ogrenci_id, c => !anket_id || c.anket_id === anket_id);
}
export async function konuAnketCevapKaydet(c) {
  const b = yazabilir();
  const k = Object.assign({}, c, { ogrenci_id: b.rol === "ogrenci" ? b.id : c.ogrenci_id });
  kendiMi(k.ogrenci_id);
  const a = yukle().konu_anket.find(x => x.id === k.anket_id);
  if (!a || (b.rol === "ogrenci" && (a.durum !== "acik" || !(a.alicilar || []).includes(b.id)))) throw new Error("Bu anket artık açık değil.");
  k.guncelleme = new Date().toISOString();
  return upsert("konu_anket_cevap", k, (x, y) => x.anket_id === y.anket_id && x.ogrenci_id === y.ogrenci_id);
}
export async function disDenemeSil(id) {
  const D = yukle(), x = D.dis_deneme.find(y => y.id === id); if (!x) return;
  kendiMi(x.ogrenci_id); D.dis_deneme = D.dis_deneme.filter(y => y.id !== id); kaydet();
}
export async function odevBasla(odev_id) {
  const b = girisli(); if (b.rol !== "ogrenci") throw new Error("Yalnız öğrenci başlatır.");
  const s = yukle().odev_ogrenci.find(x => x.odev_id === odev_id && x.ogrenci_id === b.id);
  if (!s) throw new Error("Bu ödev sana verilmemiş.");
  if (!s.basla) { s.basla = new Date().toISOString(); kaydet(); }
  return s.basla;
}
export async function soruZorlukKaydet(id, zorluk) {
  hocaMi(); const s = yukle().soru.find(x => x.id === id); if (!s) throw new Error("Soru bulunamadı.");
  s.zorluk = zorluk || null; kaydet(); return { id, zorluk: s.zorluk };
}
export async function odevDeftereEkle(odev_id, soru_id) {
  const b = girisli(); if (b.rol !== "ogrenci") throw new Error("Deftere yalnız öğrenci ekler.");
  const D = yukle(), s = D.odev_ogrenci.find(x => x.odev_id === odev_id && x.ogrenci_id === b.id);
  if (!s || !s.teslim) throw new Error("Önce ödevi teslim et.");
  if (!s.anahtar || !(soru_id in s.anahtar)) throw new Error("Bu soru bu ödevde yok.");
  if (s.anahtar[soru_id] && s.cevaplar[soru_id] === s.anahtar[soru_id]) throw new Error("Bu soruyu doğru çözdün.");
  const var_ = D.defter.find(f => f.ogrenci_id === b.id && f.soru_id === soru_id);
  if (var_) return kopya(var_);
  const q = D.soru.find(x => x.id === soru_id) || {}, simdi = new Date().toISOString();
  const f = { id: yeniId("f-"), ogrenci_id: b.id, kaynak: "odev", deneme_id: null, no: null, soru_id, ders: q.ders || null, kazanim_id: q.kazanim_id || null, durum: "yeniden", neden: null,
    dogru: s.anahtar[soru_id], gorsel_yol: null, not: "", olusturma: simdi, guncelleme: simdi, soruldu_tarih: null, anladim_tarih: null };
  D.defter.push(f); kaydet(); return kopya(f);
}

// ---------- Basit koleksiyon yardımcıları ----------
function ogrenciSuz(tablo, ogrenci_id, ek = () => true) { const oid = kimin(ogrenci_id); return kopya(yukle()[tablo].filter(x => (!oid || x.ogrenci_id === oid) && ek(x))); }
function upsert(tablo, kayit, esit) {
  const l = yukle()[tablo], i = l.findIndex(x => esit(x, kayit));
  if (i < 0) l.push(kopya(kayit)); else l[i] = Object.assign(l[i], kopya(kayit));
  kaydet(); return kopya(i < 0 ? l[l.length - 1] : l[i]);
}
const aralikta = (t, a) => !a || ((!a[0] || t >= a[0]) && (!a[1] || t <= a[1]));

// ---------- Günlük takip, defter kontrolü ----------
export async function gunluk({ ogrenci_id, tarih, aralik } = {}) { return ogrenciSuz("gunluk", ogrenci_id, g => (!tarih || g.tarih === tarih) && aralikta(g.tarih, aralik)); }
export async function gunlukKaydet(g) { const b = yazabilir(); if (b.rol === "ogrenci") throw new Error("Günlük takibi hoca girer."); return upsert("gunluk", g, (x, y) => x.ogrenci_id === y.ogrenci_id && x.tarih === y.tarih); }
export async function defterKontrol({ hafta } = {}) { return ogrenciSuz("defter_kontrol", null, k => !hafta || k.hafta === hafta); }
export async function defterKontrolKaydet(k) { hocaMi(); return upsert("defter_kontrol", k, (x, y) => x.ogrenci_id === y.ogrenci_id && x.hafta === y.hafta); }

// ---------- Okul (OBP) ----------
export async function okulNotlari({ ogrenci_id } = {}) { return ogrenciSuz("okul_not", ogrenci_id); }
export async function okulNotuKaydet(n) { kendiMi(n.ogrenci_id); if (!n.id) n = Object.assign({}, n, { id: yeniId("n-") }); return upsert("okul_not", n, (x, y) => x.id === y.id); }
export async function okulNotuSil(id) { const D = yukle(), n = D.okul_not.find(x => x.id === id); if (!n) return; kendiMi(n.ogrenci_id); D.okul_not = D.okul_not.filter(x => x.id !== id); kaydet(); }
export async function yaziliTakvim() { girisli(); return kopya([...yukle().yazili_takvim].sort((a, b) => a.tarih < b.tarih ? -1 : 1)); }
export async function yaziliKaydet(y) { hocaMi(); if (!y.id) y = Object.assign({}, y, { id: yeniId("y-") }); return upsert("yazili_takvim", y, (a, b) => a.id === b.id); }
export async function yaziliSil(id) { hocaMi(); const D = yukle(); D.yazili_takvim = D.yazili_takvim.filter(x => x.id !== id); kaydet(); }

// ---------- Söz, moral ----------
export async function soz({ ogrenci_id, hafta } = {}) { return ogrenciSuz("soz", ogrenci_id, s => !hafta || s.hafta === hafta); }
export async function sozKaydet(s) { kendiMi(s.ogrenci_id); return upsert("soz", s, (x, y) => x.ogrenci_id === y.ogrenci_id && x.hafta === y.hafta); }
export async function moral({ ogrenci_id, aralik } = {}) { return ogrenciSuz("moral", ogrenci_id, m => aralikta(m.tarih, aralik)); }
export async function moralKaydet(m) { kendiMi(m.ogrenci_id); return upsert("moral", m, (x, y) => x.ogrenci_id === y.ogrenci_id && x.tarih === y.tarih); }

// ---------- Bildirimler ----------
export async function bildirimler() {
  const b = girisli();
  return kopya(yukle().bildirim.filter(x => b.rol !== "ogrenci" || x.alici_id === "*" || x.alici_id === b.id).sort((a, c) => a.tarih < c.tarih ? 1 : -1))
    .map(x => Object.assign(x, { okundu: x.okundu_ids.includes(b.id) }));
}
export async function bildirimGonder(x) { hocaMi(); const v = x.id && yukle().bildirim.find(b => b.id === x.id); if (v) { Object.assign(v, kopya(x)); kaydet(); return kopya(v); } const k = Object.assign({ id: yeniId("b-"), alici_id: "*", tarih: new Date().toISOString(), okundu_ids: [] }, x); yukle().bildirim.push(k); kaydet(); return kopya(k); }
export async function bildirimSil(id) { hocaMi(); const D = yukle(); D.bildirim = D.bildirim.filter(x => x.id !== id); kaydet(); }
export async function bildirimOkundu(id) { const b = girisli(); const x = yukle().bildirim.find(y => y.id === id); if (x && !x.okundu_ids.includes(b.id)) { x.okundu_ids.push(b.id); kaydet(); } }

// ---------- Videolar ----------
export async function videolar({ ders, kazanim_id } = {}) { girisli(); return kopya(yukle().video.filter(v => (!ders || v.ders === ders) && (!kazanim_id || v.kazanim_id === kazanim_id))); }
export async function videoKaydet(v) { hocaMi(); if (!v.id) v = Object.assign({}, v, { id: yeniId("v-") }); return upsert("video", v, (a, b) => a.id === b.id); }
export async function videoSil(id) { hocaMi(); const D = yukle(); D.video = D.video.filter(x => x.id !== id); kaydet(); }

// ---------- Ayarlar ----------
export async function ayar(anahtar) { const b = girisli(); if (b.rol === "ogrenci" && String(anahtar).startsWith("haftalik:")) return null; return kopya(yukle().ayar[anahtar] ?? null); }
export async function ayarKaydet(anahtar, deger) { hocaMi(); yukle().ayar[anahtar] = kopya(deger); kaydet(); return deger; }

// ---------- Hatalı soru (Supabase migration 0017 ile aynı davranış) ----------
function hataliTablolar() { const D = yukle(); if (!D.soru_bildirim) { D.soru_bildirim = []; D.soru_duzeltme = []; } return D; }
export async function soruBildir({ soru_id, neden, not = null }) {
  const b = girisli(); if (b.rol !== "ogrenci") throw new Error("Soruyu yalnız öğrenci bildirir.");
  const D = hataliTablolar();
  if (!D.soru.some(s => s.id === soru_id)) throw new Error("Soru bulunamadı.");
  if (!["anahtar", "eksik", "resim", "baska"].includes(neden)) throw new Error("Geçersiz neden.");
  if (D.soru_bildirim.some(x => x.soru_id === soru_id && x.ogrenci_id === b.id)) throw new Error("Bu soruyu zaten bildirdin.");
  const k = { id: yeniId("sb-"), soru_id, ogrenci_id: b.id, neden, not: not ? String(not).slice(0, 300) : null, durum: "bekliyor", tarih: new Date().toISOString() };
  D.soru_bildirim.push(k); kaydet(); return kopya(k);
}
export async function soruBildirimleri({ durum, soru_id } = {}) {
  const b = girisli(), D = hataliTablolar();
  return kopya(D.soru_bildirim.filter(x => (b.rol !== "ogrenci" || x.ogrenci_id === b.id) && (!durum || x.durum === durum) && (!soru_id || x.soru_id === soru_id))
    .sort((a, c) => a.tarih < c.tarih ? 1 : -1));
}
export async function soruBildirimKapat(soru_id, durum) {
  hocaMi(); const D = hataliTablolar();
  const l = D.soru_bildirim.filter(x => x.soru_id === soru_id && x.durum === "bekliyor");
  l.forEach(x => { x.durum = durum; }); kaydet(); return kopya(l);
}
export async function soruAnahtarDuzelt(soru_id, cevap) {
  hocaMi(); const D = hataliTablolar(), s = D.soru.find(x => x.id === soru_id);
  if (!s) throw new Error("Soru bulunamadı.");
  const yeni = String(cevap || "").trim().toUpperCase();
  if (!SIKLAR.includes(yeni) || SIKLAR.indexOf(yeni) >= (s.secenek || 5)) throw new Error("Geçersiz şık.");
  const eski = D.soru_anahtar[soru_id] || null, simdi = new Date().toISOString();
  D.soru_anahtar[soru_id] = yeni; s.denetlendi = simdi;
  D.soru_duzeltme.push({ id: D.soru_duzeltme.length + 1, soru_id, tur: "anahtar", eski, yeni, tarih: simdi });
  let n = 0;
  for (const r of D.odev_ogrenci) {
    if (!r.teslim || !r.anahtar || !(soru_id in r.anahtar)) continue;
    const ro = D.odev.find(x => x.id === r.odev_id);
    if (ro && ro.plan && (ro.plan.iptal || []).includes(soru_id)) continue; // iptal soru: anahtarı boş kalır
    r.anahtar[soru_id] = yeni; n++;
    let d = 0, y = 0, bs = 0;
    for (const [id, a] of Object.entries(r.anahtar)) { if (!a) continue; const v = r.cevaplar[id]; if (!v) bs++; else if (v === a) d++; else y++; }
    Object.assign(r, { dogru: d, yanlis: y, bos: bs });
    const f = D.defter.find(x => x.ogrenci_id === r.ogrenci_id && x.soru_id === soru_id);
    if (r.cevaplar[soru_id] === yeni) {
      if (f && f.kaynak === "odev" && f.durum === "yeniden" && !f.not && !f.neden) D.defter = D.defter.filter(x => x !== f);
    } else if (!f) {
      D.defter.push({ id: yeniId("f-"), ogrenci_id: r.ogrenci_id, kaynak: "odev", soru_id, deneme_id: null, no: null, ders: s.ders || null, kazanim_id: s.kazanim_id || null,
        durum: "yeniden", neden: null, dogru: yeni, gorsel_yol: null, not: "", olusturma: simdi, guncelleme: simdi, soruldu_tarih: null, anladim_tarih: null, tekrar_tarih: null, tekrar_adim: 0 });
    }
  }
  D.defter.forEach(f => { if (f.soru_id === soru_id && f.kaynak === "odev") f.dogru = yeni; });
  kaydet(); return { soru_id, eski, yeni, teslim: n };
}
export async function soruKaldir(soru_id, kaldir = true) {
  hocaMi(); const D = hataliTablolar(), s = D.soru.find(x => x.id === soru_id);
  if (!s) throw new Error("Soru bulunamadı.");
  const simdi = new Date().toISOString();
  if (!!s.kaldirildi !== !!kaldir) D.soru_duzeltme.push({ id: D.soru_duzeltme.length + 1, soru_id, tur: kaldir ? "kaldir" : "geri_al", eski: null, yeni: null, tarih: simdi });
  s.kaldirildi = !!kaldir; s.denetlendi = simdi; kaydet();
  return { id: soru_id, kaldirildi: s.kaldirildi, denetlendi: simdi };
}
export async function soruDenetlendi(soru_id) {
  hocaMi(); const s = yukle().soru.find(x => x.id === soru_id); if (!s) throw new Error("Soru bulunamadı.");
  s.denetlendi = new Date().toISOString(); kaydet(); return { id: soru_id, denetlendi: s.denetlendi };
}
export async function soruIsaretleri({ idler } = {}) {
  girisli(); return yukle().soru.filter(s => (!idler || idler.includes(s.id)) && (s.kaldirildi || s.denetlendi)).map(s => ({ id: s.id, kaldirildi: !!s.kaldirildi, denetlendi: s.denetlendi || null }));
}
export async function kaldirilanSorular() { girisli(); return yukle().soru.filter(s => s.kaldirildi).map(s => s.id); }
export async function soruDuzeltmeleri({ sonra } = {}) { hocaMi(); return kopya(hataliTablolar().soru_duzeltme.filter(x => !sonra || x.tarih > sonra)); }

// ---------- Telefon bildirimi (Web Push) aboneliği ----------
function pushListe() { const D = yukle(); if (!D.push_abonelik) D.push_abonelik = []; return D.push_abonelik; }
export async function pushKaydet(a) { const b = girisli(); const L = pushListe().filter(x => x.endpoint !== a.endpoint); L.push({ kullanici_id: b.id, endpoint: a.endpoint, p256dh: a.p256dh, auth: a.auth, cihaz: a.cihaz || null, son_kullanim: new Date().toISOString() }); yukle().push_abonelik = L; kaydet(); }
export async function pushSil(endpoint) { const b = girisli(); yukle().push_abonelik = pushListe().filter(x => !(x.endpoint === endpoint && x.kullanici_id === b.id)); kaydet(); }
export async function pushDurumu() { const b = girisli(); if (b.rol === "ogrenci") return []; const m = new Map(); for (const x of pushListe()) { const v = m.get(x.kullanici_id) || { kullanici_id: x.kullanici_id, cihaz_sayisi: 0, son_kullanim: x.son_kullanim }; v.cihaz_sayisi++; if (x.son_kullanim > v.son_kullanim) v.son_kullanim = x.son_kullanim; m.set(x.kullanici_id, v); } return [...m.values()]; }

// ---------- Kendin çalış (sunucuda migration 0018: serbest_yasak, serbest_test_baslat, serbest_test_sil) ----------
function serbestYasakIc(oid, adaylar) {
  const D = yukle(), bg = bugun(), sm = new Map(D.soru.map(s => [s.id, s]));
  const kilitli = new Set(D.odev.filter(o => !(o.plan && o.plan.tur === "serbest") && (o.durum === "taslak" || (o.baslangic && o.baslangic > bg))).flatMap(o => o.soru_idler || []));
  const benim = new Set(D.odev_ogrenci.filter(x => x.ogrenci_id === oid).map(x => x.odev_id));
  const verilen = new Set(D.odev.filter(o => benim.has(o.id)).flatMap(o => o.soru_idler || []));
  const defterde = new Set(D.defter.filter(f => f.ogrenci_id === oid && f.soru_id).map(f => f.soru_id));
  return [...new Set(adaylar)].filter(id => !sm.has(id) || sm.get(id).kaldirildi || kilitli.has(id) || verilen.has(id) || defterde.has(id));
}
export async function serbestYasak(adaylar = []) {
  const b = girisli(); if (b.rol !== "ogrenci") throw new Error("Yalnız öğrenci kullanır.");
  return serbestYasakIc(b.id, adaylar);
}
export async function serbestTestBaslat({ ad, soru_idler, sure_dk = null, plan = {} }) {
  const b = girisli(); if (b.rol !== "ogrenci") throw new Error("Yalnız öğrenci kendi testini açar.");
  if (!soru_idler || !soru_idler.length) throw new Error("Soru seçilmedi.");
  if (soru_idler.length > 160) throw new Error("Bir testte en çok 160 soru olur.");
  if (sure_dk != null && (sure_dk < 1 || sure_dk > 300)) throw new Error("Süre 1–300 dakika olmalı.");
  const D = yukle(), bg = bugun();
  const yasak = new Set(serbestYasakIc(b.id, soru_idler));
  const idler = [...new Set(soru_idler)].filter(id => !yasak.has(id));
  if (!idler.length) throw new Error("Bu konularda sana uygun yeni soru kalmadı.");
  const simdi = new Date().toISOString(), id = yeniId("o-");
  D.odev.push({ id, ad: String(ad || "Kendin çalış").trim().slice(0, 120), aciklama: null, soru_idler: idler, son_tarih: null, durum: "acik", tur: "odev",
    sure_dk: sure_dk || null, baslangic: null, plan: { ...(plan || {}), tur: "serbest", ogrenci_id: b.id, gun: bg }, olusturma: simdi, guncelleme: simdi });
  D.odev_ogrenci.push({ odev_id: id, ogrenci_id: b.id, cevaplar: {}, anahtar: null, dogru: null, yanlis: null, bos: null, teslim: null });
  kaydet(); return id;
}
// Uygulama kullanımı (sunucudaki kullanim_ekle gibi)
export async function kullanimEkle({ gun, aktif, acik, isaret = 0, ekran = {} }) {
  const b = girisli(); if (b.rol !== "ogrenci") return;
  const D = yukle(), g = gun || bugun(), sinir = (v, m) => Math.max(0, Math.min(m, Number(v) || 0));
  let k = D.kullanim.find(x => x.ogrenci_id === b.id && x.gun === g);
  if (!k) D.kullanim.push(k = { ogrenci_id: b.id, gun: g, aktif_sn: 0, acik_sn: 0, isaret: 0, ekran: {}, son: null });
  const ac = sinir(acik, 3600);
  k.acik_sn = Math.min(86400, k.acik_sn + ac); k.aktif_sn = Math.min(k.acik_sn, k.aktif_sn + Math.min(ac, sinir(aktif, 3600)));
  k.isaret += sinir(isaret, 500);
  for (const [e, v] of Object.entries(ekran || {})) k.ekran[e] = (k.ekran[e] || 0) + sinir(v, 3600);
  k.son = new Date().toISOString(); kaydet();
}
export async function kullanim({ bas, son, ogrenci_id } = {}) {
  const oid = kimin(ogrenci_id);
  return kopya(yukle().kullanim.filter(x => (!oid || x.ogrenci_id === oid) && (!bas || x.gun >= bas) && (!son || x.gun <= son))
    .sort((a, c) => a.gun < c.gun ? -1 : a.gun > c.gun ? 1 : 0));
}
// Çıkmış sınav denemesi (sunucuda 0021 cikmis_deneme_baslat)
const CIKMIS_SIRA = ["tr", "edb", "tar", "cog", "fel", "din", "mat", "geo", "fiz", "kim", "bio"];
const CIKMIS_BOLUM = { tr: "Türkçe", edb: "Edebiyat", tar: "Tarih", cog: "Coğrafya", fel: "Felsefe", din: "Din Kültürü", mat: "Matematik", geo: "Matematik", fiz: "Fizik", kim: "Kimya", bio: "Biyoloji" };
export async function cikmisDenemeBaslat({ sinav, yil }) {
  const b = girisli(); if (b.rol !== "ogrenci") throw new Error("Yalnız öğrenci kullanır.");
  if (Number(b.sinif) !== 12) throw new Error("Çıkmış sınav denemesi yalnız 12. sınıf hesabında açık.");
  if (!["TYT", "AYT"].includes(sinav) || !yil) throw new Error("Sınav ya da yıl geçersiz.");
  if (sinav === "AYT" && !b.alan) throw new Error("Alanın (SAY/EA) girilmemiş; hocana söyle.");
  const D = yukle(), anahtar = `${sinav}-${yil}`;
  const sm = new Set(D.odev_ogrenci.filter(s => s.ogrenci_id === b.id).map(s => s.odev_id));
  const var_ = D.odev.find(o => sm.has(o.id) && o.plan && o.plan.tur === "serbest" && o.plan.cikmis === anahtar);
  if (var_) return var_.id;
  const dersler = sinav === "TYT" ? ["tr", "tar", "cog", "fel", "din", "mat", "geo", "fiz", "kim", "bio"] : b.alan === "EA" ? ["edb", "tar", "cog", "mat", "geo"] : ["mat", "geo", "fiz", "kim", "bio"];
  const sorular = D.soru.filter(s => s.kaynak === "osym-cikmis" && s.sinav === sinav && Number(s.yil) === Number(yil) && dersler.includes(s.ders) && !s.kaldirildi)
    .sort((x, y) => CIKMIS_SIRA.indexOf(x.ders) - CIKMIS_SIRA.indexOf(y.ders) || (x.sira || 0) - (y.sira || 0) || (x.id < y.id ? -1 : 1));
  if (!sorular.length) throw new Error("Bu yılın soruları bankada yok.");
  const bolumler = [];
  for (const s of sorular) { const ad = CIKMIS_BOLUM[s.ders]; let x = bolumler.find(y => y.ad === ad); if (!x) bolumler.push(x = { ad, soru_idler: [] }); x.soru_idler.push(s.id); }
  const simdi = new Date().toISOString(), id = yeniId("o-");
  const tur = sinav === "TYT" ? "tyt" : b.alan === "EA" ? "ayt-ea" : "ayt-say";
  D.odev.push({ id, ad: `ÖSYM ${yil} ${sinav === "TYT" ? "TYT" : `AYT (${b.alan})`}`, aciklama: null, soru_idler: sorular.map(s => s.id), son_tarih: null, durum: "acik", tur: "deneme",
    sure_dk: sinav === "TYT" ? 165 : 180, baslangic: null, plan: { tur: "serbest", ogrenci_id: b.id, gun: bugun(), cikmis: anahtar, cikmis_tur: tur, bolumler }, olusturma: simdi, guncelleme: simdi });
  D.odev_ogrenci.push({ odev_id: id, ogrenci_id: b.id, cevaplar: {}, anahtar: null, dogru: null, yanlis: null, bos: null, teslim: null });
  kaydet(); return id;
}
// Hazır deneme (sunucuda 0023 hazir_deneme_baslat)
export async function hazirDenemeBaslat(id) {
  const b = girisli(); if (b.rol !== "ogrenci" || Number(b.sinif) !== 12) throw new Error("Hazır denemeleri kendin açmak yalnız 12. sınıf hesabında açık.");
  const D = yukle(), h = (D.hazir_deneme || []).find(x => x.id === id);
  if (!h) throw new Error("Deneme bulunamadı.");
  if (!(h.soru_idler || []).length) throw new Error("Bu denemenin telefonda çözülecek sorusu yok.");
  const sm = new Set(D.odev_ogrenci.filter(s => s.ogrenci_id === b.id).map(s => s.odev_id));
  const var_ = D.odev.find(o => sm.has(o.id) && o.plan && o.plan.tur === "serbest" && o.plan.hazir === id);
  if (var_) return var_.id;
  const simdi = new Date().toISOString(), oid = yeniId("o-"), n = h.soru_idler.length;
  D.odev.push({ id: oid, ad: `${h.ad} · ${h.yayin}`.slice(0, 100), aciklama: h.aciklama || null, soru_idler: [...h.soru_idler], son_tarih: null, durum: "acik", tur: "deneme",
    sure_dk: h.sure_dk || Math.max(10, Math.ceil(n * 1.5)), baslangic: null, plan: { tur: "serbest", ogrenci_id: b.id, gun: bugun(), hazir: h.id, kitap_kod: h.kitap_kod, sira: h.sira, ders: h.ders }, olusturma: simdi, guncelleme: simdi });
  D.odev_ogrenci.push({ odev_id: oid, ogrenci_id: b.id, cevaplar: {}, anahtar: null, dogru: null, yanlis: null, bos: null, teslim: null });
  kaydet(); return oid;
}
export async function serbestTestSil(odev_id) {
  const b = girisli(), D = yukle(), o = D.odev.find(x => x.id === odev_id);
  const s = D.odev_ogrenci.find(x => x.odev_id === odev_id && x.ogrenci_id === b.id);
  if (b.rol !== "ogrenci" || !o || !s || s.teslim || !o.plan || o.plan.tur !== "serbest" || o.plan.ogrenci_id !== b.id) throw new Error("Bu test silinemez.");
  D.odev = D.odev.filter(x => x.id !== odev_id); D.odev_ogrenci = D.odev_ogrenci.filter(x => x.odev_id !== odev_id); kaydet();
}
export async function serbestCalismalar({ ogrenci_id } = {}) {
  const oid = kimin(ogrenci_id), D = yukle();
  const sm = new Map(D.odev_ogrenci.map(s => [s.odev_id, s]));
  return kopya(D.odev.filter(o => o.plan && o.plan.tur === "serbest" && (!oid || o.plan.ogrenci_id === oid) && sm.has(o.id))
    .sort((a, c) => a.olusturma < c.olusturma ? 1 : -1).map(o => {
      const s = sm.get(o.id), p = o.plan || {};
      return { odev_id: o.id, ogrenci_id: s.ogrenci_id, ad: o.ad, tarih: o.olusturma, ders: p.ders || null, kazanimlar: p.kazanimlar || [], zorluk: p.zorluk || null,
        soru: (o.soru_idler || []).length, sure_dk: o.sure_dk || null, teslim: s.teslim, dogru: s.dogru, yanlis: s.yanlis, bos: s.bos,
        cikmis: p.cikmis || null, cikmis_tur: p.cikmis_tur || null, hazir: p.hazir || null };
    }));
}

// Deneme soru ortalamaları (sunucuda 0034 deneme_ortalamalari): öğrenci yalnız kendi girdiği denemeleri alır
export async function denemeOrtalamalari() {
  const b = girisli(), D = yukle(), okur = b.rol !== "ogrenci", out = [];
  for (const o of D.odev.filter(x => x.tur === "deneme" && !(x.plan && x.plan.tur === "kts"))) {
    const l = D.odev_ogrenci.filter(s => s.odev_id === o.id && s.teslim && s.anahtar);
    if (!okur && !l.some(s => s.ogrenci_id === b.id)) continue;
    const m = {};
    for (const s of l) for (const [id, dg] of Object.entries(s.anahtar)) if (dg) { const r = m[id] || (m[id] = { n: 0, dogru: 0, bos: 0 }); r.n++; if ((s.cevaplar || {})[id] === dg) r.dogru++; else if (!(s.cevaplar || {})[id]) r.bos++; }
    for (const [soru, r] of Object.entries(m)) out.push({ kaynak: "uygulama", deneme_id: o.id, soru, ...r });
  }
  for (const d of D.deneme.filter(x => x.durum === "kapali")) {
    const l = D.deneme_cevap.filter(c => c.deneme_id === d.id && c.onayli);
    if (!okur && !l.some(c => c.ogrenci_id === b.id)) continue;
    for (const q of d.sorular || []) {
      if (!q.ans) continue;
      out.push({ kaynak: "kagit", deneme_id: d.id, soru: String(q.no), n: l.length, dogru: l.filter(c => (c.cevaplar || {})[String(q.no)] === q.ans).length, bos: l.filter(c => !(c.cevaplar || {})[String(q.no)]).length });
    }
  }
  return out;
}
