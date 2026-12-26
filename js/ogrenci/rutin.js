// Günlük rutin: her gün çözülmesi gereken sabit kalemler (ör. 20 paragraf, 20 problem) ve rutin serisi.
// Hoca kalemleri ayardan değiştirebilir: ayar "rutin_kota".
// Sayım iki kaynaktan birlikte yapılır: öğrencinin "Çalışmam" kayıtları (uygulama dışı çalışma) ve
// uygulamada çözülüp teslim edilenler (paragraf testi, ödev, deneme; bkz. core/etkinlik.js).
// Kayıt bir kaleme, konu metni kalemin adını içeriyorsa ve dersi tutuyorsa sayılır.
//
// Seri (uygulamadaki TEK seri): günlük rutinin bütün kalemlerini tamamladığı ardışık günler.
// Hafta sonu tamamlanmadıysa seriyi bozmaz (tamamlandıysa sayılır); bugün henüz bitmediyse de bozmaz.
import { bugun, gunEkle, tarihten } from "../core/util.js";
import { uygulamaKayitlari, soruSayisi } from "../core/etkinlik.js";

export const VARSAYILAN_KOTA = [
  { id: "paragraf", ad: "Paragraf", ders: "tr", hedef: 20 },
  { id: "problem", ad: "Problem", ders: "mat", hedef: 20 },
];

const kucuk = s => String(s || "").toLocaleLowerCase("tr");

export async function kotaKalemleri(api) {
  try {
    const a = await api.ayar("rutin_kota");
    if (Array.isArray(a) && a.length) return a.filter(k => k && k.ad && k.hedef > 0);
  } catch { /* ayar yoksa varsayılan */ }
  return VARSAYILAN_KOTA;
}

// Bir çalışma kaydı hangi kaleme sayılır? (konu metninde kalemin adı geçiyorsa; ders de tutmalı)
export function kalemeAitMi(kalem, c) {
  if (kalem.ders && c.ders && kalem.ders !== c.ders && !(kalem.ders === "mat" && c.ders === "geo")) return false;
  return kucuk(c.konu).includes(kucuk(kalem.ad));
}

// Bir günün kalem ilerlemesi. kayitlar: tek öğrencinin Çalışmam + uygulama satırları.
export function gunKalemleri(kalemler, kayitlar, gun) {
  const gunku = kayitlar.filter(c => c.tarih === gun);
  return kalemler.map(k => {
    const ilgili = gunku.filter(c => kalemeAitMi(k, c));
    const yapilan = ilgili.reduce((t, c) => t + soruSayisi(c), 0);
    const uygulamadan = ilgili.filter(c => c.uygulama).reduce((t, c) => t + soruSayisi(c), 0);
    return { ...k, yapilan, uygulamadan, tamam: yapilan >= k.hedef };
  });
}

const haftaSonu = t => [0, 6].includes(tarihten(t).getDay());

// Rutin serisi. kayitlar: tek öğrencinin Çalışmam + uygulama satırları.
// Dönüş: {seri, bugunVar (bugün rutin tamam mı), gunler: Set(rutinin tamamlandığı günler)}
export function seriHesapla(kalemler, kayitlar, bugunT = bugun()) {
  const gunler = new Set();
  if (!kalemler.length) return { seri: 0, bugunVar: false, gunler };
  for (const t of new Set(kayitlar.map(c => c.tarih))) {
    if (t && t <= bugunT && gunKalemleri(kalemler, kayitlar, t).every(k => k.tamam)) gunler.add(t);
  }
  let n = 0, g = bugunT;
  for (let i = 0; i < 120; i++, g = gunEkle(g, -1)) {
    if (gunler.has(g)) { n++; continue; }
    if (i === 0 || haftaSonu(g)) continue; // bugün daha bitmedi / hafta sonu: bozmaz
    break;
  }
  return { seri: n, bugunVar: gunler.has(bugunT), gunler };
}

// Öğrencinin bugünkü rutin durumu.
// Dönüş: {kalemler: [{id, ad, ders, hedef, yapilan, uygulamadan, tamam}], seri, bugunVar, son7: [{tarih, var}], kayitlar}
export async function rutinDurumu(api, ogrenci_id) {
  const bas = gunEkle(bugun(), -60);
  const [kalemler, calismalar, uyg] = await Promise.all([
    kotaKalemleri(api),
    api.calisma({ ogrenci_id, aralik: [bas, null] }).catch(() => []),
    uygulamaKayitlari(api, { ogrenci_id, bas }).catch(() => []),
  ]);
  const kayitlar = [...calismalar, ...uyg];
  const k = gunKalemleri(kalemler, kayitlar, bugun());
  const s = seriHesapla(kalemler, kayitlar);
  const son7 = [];
  for (let i = 6; i >= 0; i--) { const t = gunEkle(bugun(), -i); son7.push({ tarih: t, var: s.gunler.has(t) }); }
  return { kalemler: k, seri: s.seri, bugunVar: s.bugunVar, son7, kayitlar };
}
