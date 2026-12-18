// Uygulamada çözülenler: teslim edilmiş ödev, deneme ve sabah paragraf testleri, "Çalışmam" kaydı biçiminde.
// Böylece günlük rutin, Çalışmam özetleri ve hocanın günlük soru sayısı bunları kendiliğinden sayar;
// öğrenci uygulamada çözdüğünü Çalışmam'a ikinci kez yazmaz. Bu satırlar veritabanına yazılmaz, her seferinde
// odev_ogrenci satırlarından hesaplanır (çift sayım yok, migration yok).
// Satır: {id, ogrenci_id, tarih, ders, konu, kaynak, dogru, yanlis, bos, uygulama: true, tur, odev_id}
import { isoTarih } from "./util.js";
import { paragrafOdeviMi } from "../lib/paragraf.js";

export const yerelGun = ts => isoTarih(new Date(ts)); // zaman damgasını Türkiye saatine göre güne çevir (UTC değil)

// soru_id → {ders, sinav, kazanim_id}; oturum boyunca önbellek (core/analiz.js ve core/sonuclar.js de kullanır)
const SORU = new Map();
export async function soruBilgileri(api, idler) {
  const eksik = [...new Set(idler)].filter(id => id && !SORU.has(id));
  if (eksik.length) {
    let l = null;
    try { l = await api.sorular({ idler: eksik }); } catch { /* ağ hatası: önbelleğe yazma, sonra yeniden dener */ }
    if (l) {
      for (const q of l) SORU.set(q.id, { ders: q.ders || null, sinav: q.sinav || null, kazanim_id: q.kazanim_id || null });
      for (const id of eksik) if (!SORU.has(id)) SORU.set(id, { ders: null, sinav: null, kazanim_id: null });
    }
  }
  return SORU;
}

// Bir teslim satırının (odev_ogrenci) soruları tek tek — üç kullanıcısı da bunu kullanır:
// bu dosya (ders ders soru sayısı), core/analiz.js (kazanım başarısı), core/sonuclar.js (deneme neti, blok netleri).
// Anahtarı olmayan soru alınmaz (teslimdeki sayımla aynı). idler verilirse o sırayla (ör. odev.soru_idler).
// bilgi: soruBilgileri() önbelleği. Dönüş: [{id, ders, sinav, kazanim_id, ans, v, sonuc: "d"|"y"|"b"}]
export function teslimSorulari(s, bilgi = SORU, idler = null) {
  const a = (s && s.anahtar) || {}, c = (s && s.cevaplar) || {};
  return (idler && idler.length ? idler : Object.keys(a)).filter(id => a[id]).map(id => {
    const b = bilgi.get(id) || {}, v = c[id] || null;
    return { id, ders: b.ders || null, sinav: b.sinav || null, kazanim_id: b.kazanim_id || null, ans: a[id], v, sonuc: !v ? "b" : v === a[id] ? "d" : "y" };
  });
}

// Uygulamada çözülenlerin Çalışmam biçimindeki satırları. Ödev birden çok dersten soru içeriyorsa ders ders bölünür.
// ogrenci_id verilmezse (hoca) bütün öğrenciler. bas: bu günden (dahil) önceki teslimler alınmaz.
// odevSatirlari / odevler elde varsa verilir, yeniden indirilmez.
export async function uygulamaKayitlari(api, { ogrenci_id = null, bas = null, odevSatirlari = null, odevler = null } = {}) {
  const [satirlar, odevL] = await Promise.all([
    odevSatirlari || api.odevOgrencileri(ogrenci_id ? { ogrenci_id } : {}).catch(() => []),
    odevler || api.odevler().catch(() => []),
  ]);
  const om = new Map(odevL.map(o => [o.id, o]));
  const teslimli = satirlar.filter(s => s.teslim && (!ogrenci_id || s.ogrenci_id === ogrenci_id) && (!bas || yerelGun(s.teslim) >= bas));
  const idler = [];
  for (const s of teslimli) if (s.anahtar && !paragrafOdeviMi(om.get(s.odev_id))) idler.push(...Object.keys(s.anahtar));
  const bilgi = idler.length ? await soruBilgileri(api, idler) : SORU;
  const cikti = [];
  for (const s of teslimli) {
    const o = om.get(s.odev_id) || {};
    const paragraf = paragrafOdeviMi(o);
    const tur = paragraf ? "paragraf" : o.tur === "deneme" ? "deneme" : "odev";
    const ortak = { ogrenci_id: s.ogrenci_id, tarih: yerelGun(s.teslim), konu: paragraf ? "Paragraf" : (o.ad || "Ödev"), kaynak: "Uygulama", kazanim_id: null, sure_dk: null, uygulama: true, tur, odev_id: s.odev_id };
    // Ders ders böl (soru bankasındaki dersine göre); anahtarı olmayan soru sayılmaz (teslimdeki sayımla aynı)
    const dersler = new Map();
    for (const q of teslimSorulari(s, bilgi)) {
      const d = paragraf ? "tr" : q.ders;
      const t = dersler.get(d) || { dogru: 0, yanlis: 0, bos: 0 };
      t[{ d: "dogru", y: "yanlis", b: "bos" }[q.sonuc]]++;
      dersler.set(d, t);
    }
    const toplam = (Number(s.dogru) || 0) + (Number(s.yanlis) || 0) + (Number(s.bos) || 0);
    const bolunmus = [...dersler.values()].reduce((a, t) => a + t.dogru + t.yanlis + t.bos, 0);
    if (dersler.size && bolunmus === toplam) {
      for (const [ders, t] of dersler) cikti.push({ ...ortak, id: `u-${s.odev_id}-${s.ogrenci_id}-${ders || "x"}`, ders, ...t });
    } else if (toplam) {
      cikti.push({ ...ortak, id: `u-${s.odev_id}-${s.ogrenci_id}`, ders: paragraf ? "tr" : null, dogru: Number(s.dogru) || 0, yanlis: Number(s.yanlis) || 0, bos: Number(s.bos) || 0 });
    }
  }
  return cikti;
}

export const soruSayisi = c => (Number(c.dogru) || 0) + (Number(c.yanlis) || 0) + (Number(c.bos) || 0);

// Bir öğrencinin bir gündeki toplam sorusu (Çalışmam + uygulama satırları birlikte verilir)
export const gunSoruSayisi = (kayitlar, ogrenci_id, gun) =>
  kayitlar.filter(c => c.ogrenci_id === ogrenci_id && c.tarih === gun).reduce((t, c) => t + soruSayisi(c), 0);
