// API SÖZLEŞMESİ — ekranlar veriye yalnız buradan erişir (docs/SPEC.md 7. bölüm).
// Arka uç config.js'teki BACKEND ile seçilir; iki arka uç da aynı fonksiyonları dışa aktarır.
import { BACKEND } from "../config.js";

const B = BACKEND === "supabase" ? await import("./supabase.js") : await import("./yerel.js");

export const arkaUc = BACKEND;

// Kısa süreli okuma önbelleği (12h-v49). Bir sayfa açılırken aynı veri birkaç yerden istenir (ör. hoca Bugün'de
// bütün ödev teslimleri 3-4 kez); süre içinde tek istek gider, hepsi aynı cevabı alır. Her çağıran kendi
// kopyasını alır (biri değiştirse öteki etkilenmez). Herhangi bir yazma (aşağıdaki OKUMA listesinde olmayan,
// SESSIZ olmayan her fonksiyon) önbelleği tamamen boşaltır: kaydettiğin şey hemen görünür.
// Süreler saniye: sık değişenler kısa, kazanım listesi ve konu planı uzun.
const ONBELLEK_SN = {
  odevler: 15, odevOgrencileri: 15, kullanicilar: 15, denemeler: 15, cevaplar: 15, calisma: 15, disDenemeler: 15,
  soruIsaretleri: 30, kaldirilanSorular: 30, konuPlan: 300, kazanimlar: 1800, kullanim: 15,
};
// Veriyi değiştirmeyen fonksiyonlar (önbelleği boşaltmaz)
const OKUMA = new Set(["ben", "kullanicilar", "kazanimlar", "kazanim", "denemeler", "deneme", "denemeGorselleri", "cevaplar", "defter",
  "gorselUrl", "sorular", "soruBilgi", "soruHavuzu", "soruAnahtari", "odevler", "odev", "odevOgrencileri", "disDenemeler", "calisma", "konuPlan", "gunluk",
  "defterKontrol", "okulNotlari", "yaziliTakvim", "soz", "moral", "bildirimler", "videolar", "ayar", "soruBildirimleri",
  "soruIsaretleri", "kaldirilanSorular", "soruDuzeltmeleri", "pushDurumu", "serbestYasak", "kullanim", "hazirDenemeler", "serbestCalismalar", "konuAnketleri", "konuAnketCevaplari", "denemeOrtalamalari"]);
// Sık çağrılan, önbellekteki listeleri bozmayan küçük yazmalar (her saniye önbelleği boşaltmasınlar)
const SESSIZ = new Set(["kullanimEkle", "odevSureKaydet", "odevTaslakKaydet"]);
const _onb = new Map(); // "ad|argümanlar" → {bitis, soz}
const kopya = v => { try { return structuredClone(v); } catch { return v; } };
export const onbellekBosalt = () => _onb.clear();
const sar = ad => (...a) => {
  if (typeof B[ad] !== "function") throw new Error(`"${ad}" bu arka uçta henüz yok.`);
  const sn = ONBELLEK_SN[ad];
  if (sn) {
    const bos = a.every(x => x === undefined || (x && typeof x === "object" && !Array.isArray(x) && !Object.keys(x).length));
    const k = ad + "|" + (bos ? "" : JSON.stringify(a)), simdi = Date.now(), x = _onb.get(k);
    if (x && x.bitis > simdi) return x.soz.then(kopya);
    const soz = Promise.resolve().then(() => B[ad](...a));
    _onb.set(k, { bitis: simdi + sn * 1000, soz });
    soz.catch(() => { if (_onb.get(k)?.soz === soz) _onb.delete(k); }); // hata önbellekte kalmaz
    return soz.then(kopya);
  }
  if (!OKUMA.has(ad) && !SESSIZ.has(ad)) _onb.clear();
  return B[ad](...a);
};

// Oturum
export const giris = sar("giris");
export const cikis = sar("cikis");
export const ben = sar("ben");
// Kullanıcılar
export const kullanicilar = sar("kullanicilar");
export const kullaniciKaydet = sar("kullaniciKaydet");
export const hesapAc = sar("hesapAc");
export const sifreSifirla = sar("sifreSifirla");
export const kullaniciAdiDegistir = sar("kullaniciAdiDegistir"); // (id, yeni_ad)
export const hesapSil = sar("hesapSil");                     // (id) öğrenci ve bütün verisi silinir
// Kazanımlar
export const kazanimlar = sar("kazanimlar");
export const kazanim = sar("kazanim");
// Denemeler
export const denemeler = sar("denemeler");
export const deneme = sar("deneme");
export const denemeKaydet = sar("denemeKaydet");
export const denemeGorselYukle = sar("denemeGorselYukle");
export const denemeGorselleri = sar("denemeGorselleri"); // (deneme_id) → [{no, yol}]
export const denemeSil = sar("denemeSil");             // (deneme_id)  (yalnız hoca; cevaplar ve görseller de silinir)
export const denemeKapat = sar("denemeKapat");           // (deneme_id) → {onaylanan}; öğrenci cevaplarını onaylar
// Not: öğrenci, deneme "kapali" olana kadar cevap anahtarını göremez (sorular[].ans = null)
// ve gönderdiği cevap onaysız (onayli=false, net yok) kalır; hoca denemeyi kapatınca onaylanır.
export const cevaplar = sar("cevaplar");
export const cevapKaydet = sar("cevapKaydet");
// Soru defteri
export const defter = sar("defter");
export const defterEkle = sar("defterEkle");
export const defterGuncelle = sar("defterGuncelle");
export const defterSil = sar("defterSil");
export const gorselUrl = sar("gorselUrl");
// Soru bankası ve ödev
// Soru görseli bizde değil: sayfa_url resminde kutu {sol, ust, gen, yuk} (yüzde) dikdörtgeni (lib/soruGorsel.js).
export const sorular = sar("sorular");               // ({sinav?, ders?, konu?, kazanim_id?, idler?}) → [soru] (cevapsız)
export const soruBilgi = sar("soruBilgi");           // (idler) → [{id, ders, sinav, kazanim_id}]  hafif; resim bağlantısı yok
export const soruHavuzu = sar("soruHavuzu");         // (kazanim_idler) → test seçimi için hafif sorular (resim, kutu yok; bkz. lib/testOlustur.js)
export const soruAnahtari = sar("soruAnahtari");     // (idler) → {soru_id: "B"}  (yalnız hoca/mesul)
export const odevler = sar("odevler");               // () → [odev]  (öğrenci: yalnız kendine verilenler)
export const odev = sar("odev");                     // (id) → odev | null
export const odevKaydet = sar("odevKaydet");         // ({id?, ad, aciklama, soru_idler, son_tarih, durum, ogrenci_idler?}) → odev  (yalnız hoca)
export const odevSil = sar("odevSil");               // (id)  (yalnız hoca)
export const odevOgrenciCikar = sar("odevOgrenciCikar"); // (odev_id, ogrenci_id)  (yalnız hoca; teslim etmemişse)
export const soruKazanimKaydet = sar("soruKazanimKaydet"); // (soru_id, kazanim_id|null)  (yalnız hoca)
export const odevOgrencileri = sar("odevOgrencileri"); // ({odev_id?, ogrenci_id?}) → [{odev_id, ogrenci_id, cevaplar, anahtar, dogru, yanlis, bos, teslim}]
export const odevTeslimHoca = sar("odevTeslimHoca"); // (odev_id, ogrenci_id, cevaplar) → satır; hoca optikten girer, yeniden okutulabilir
export const odevTeslim = sar("odevTeslim");         // (odev_id, cevaplar {soru_id: "A"|null}) → satır (anahtar dahil); bir kez
export const odevDeftereEkle = sar("odevDeftereEkle"); // (odev_id, soru_id) → defter kaydı (kaynak 'odev', soru_id)
export const odevTaslakKaydet = sar("odevTaslakKaydet"); // (odev_id, {soru_id: "A"}) yarım testin işaretleri (teslim edilmemiş satır)
export const paragrafCevapAc = sar("paragrafCevapAc");   // () vakti (10:00) gelmiş gizli paragraf cevaplarını açar
export const odevSureKaydet = sar("odevSureKaydet"); // (odev_id, {soru_id: saniye})  (öğrenci, kendi satırı; birleştirerek yazar)
// odevOgrencileri satırlarında sureler: {soru_id: saniye} | null
// Dış (yayın / Türkiye geneli) denemeleri: cevap anahtarı yok; öğrenci ders ders D/Y ve yayının verdiği sıralamayı girer
export const disDenemeler = sar("disDenemeler");     // ({ogrenci_id?}) → [{id, ogrenci_id, tarih, yayin, tur 'tyt'|'ayt-say'|'ayt-ea', bloklar {blok: {d, y}}, toplam_net, puan, siralama, katilimci, not}]
export const disDenemeKaydet = sar("disDenemeKaydet"); // (kayıt) → kayıt  (öğrenci kendi adına; hoca da girebilir)
export const disDenemeSil = sar("disDenemeSil");     // (id)
// Konu anketi (0033): yazılı konuları okulda bitti mi?
export const denemeOrtalamalari = sar("denemeOrtalamalari"); // () → [{kaynak "uygulama"|"kagit", deneme_id, soru, n, dogru, bos}] (0034, 0035; öğrenci yalnız girdiği denemeler)
export const konuAnketleri = sar("konuAnketleri");           // () → [{id, ad, aciklama, maddeler [{id: kazanim_id, ders, ad}], alicilar [ogrenci_id], son_tarih, durum, olusturma}] (öğrenci yalnız kendisine açılanı görür)
export const konuAnketKaydet = sar("konuAnketKaydet");       // (anket) → anket  (yalnız hoca)
export const konuAnketSil = sar("konuAnketSil");             // (id)  (yalnız hoca; cevaplar da silinir)
export const konuAnketCevaplari = sar("konuAnketCevaplari"); // ({anket_id?, ogrenci_id?}) → [{anket_id, ogrenci_id, cevaplar {kazanim_id: "bitti"|"bitmedi"}, yazili, guncelleme}]
export const konuAnketCevapKaydet = sar("konuAnketCevapKaydet"); // ({anket_id, cevaplar, yazili}) → satır (öğrenci kendi adına, anket açıkken)
export const odevBasla = sar("odevBasla");           // (odev_id) → basla (deneme türü ödevde süre ilk açılışta başlar; yalnız öğrenci)
export const soruZorlukKaydet = sar("soruZorlukKaydet"); // (soru_id, 1|2|3|null)  (yalnız hoca)
// Not: odev.tur = 'odev' | 'deneme', odev.sure_dk (deneme süresi); soru.zorluk 1 kolay · 2 orta · 3 zor
// odev.baslangic: bu tarihten önce öğrenci göremez/teslim edemez; odev.plan: {bolumler:[{ad, dersler, sinif, adet}], zorluk:{1,2,3 yüzde}, grup}
// Teslimde yanlış ve boşlar kendiliğinden deftere düşer (kaynak 'odev', soru_id).
// Çalışma kaydı (öğrencinin kendi girdiği D/Y/B) ve konu planı (yol haritası)
export const calisma = sar("calisma");               // ({ogrenci_id?, aralik?}) → [{id, ogrenci_id, tarih, ders, kazanim_id, konu, kaynak, dogru, yanlis, bos, sure_dk}]
export const calismaKaydet = sar("calismaKaydet");   // (kayıt) → kayıt  (öğrenci kendi adına)
export const calismaSil = sar("calismaSil");         // (id)
export const konuPlan = sar("konuPlan");             // () → [{ders, sinif, konu, ay "YYYY-MM-01"}]
export const konuPlanKaydet = sar("konuPlanKaydet"); // ([{ders, sinif, konu, ay|null}])  (yalnız hoca; ay null → plandan çıkar)
// Günlük takip ve defter kontrolü
export const gunluk = sar("gunluk");
export const gunlukKaydet = sar("gunlukKaydet");
export const defterKontrol = sar("defterKontrol");
export const defterKontrolKaydet = sar("defterKontrolKaydet");
// Okul (OBP)
export const okulNotlari = sar("okulNotlari");
export const okulNotuKaydet = sar("okulNotuKaydet");
export const okulNotuSil = sar("okulNotuSil");
export const yaziliTakvim = sar("yaziliTakvim");
export const yaziliKaydet = sar("yaziliKaydet");
export const yaziliSil = sar("yaziliSil");
// Söz, moral, bildirim, video, ayar
export const soz = sar("soz");
export const sozKaydet = sar("sozKaydet");
export const moral = sar("moral");
export const moralKaydet = sar("moralKaydet");
export const bildirimler = sar("bildirimler");
export const bildirimGonder = sar("bildirimGonder");
export const bildirimSil = sar("bildirimSil");         // (id)  (yalnız hoca; düzenleme: bildirimGonder({id, ...}))
export const bildirimOkundu = sar("bildirimOkundu");
export const videolar = sar("videolar");
export const videoKaydet = sar("videoKaydet");
export const videoSil = sar("videoSil");
export const ayar = sar("ayar");
export const ayarKaydet = sar("ayarKaydet");
// Hatalı soru (migration 0017; lib/hatali.js öğrenci düğmesi, hoca/hatali.js hoca ekranı)
export const soruBildir = sar("soruBildir");               // ({soru_id, neden 'anahtar'|'eksik'|'resim'|'baska', not?}) → satır  (öğrenci; bir soru bir kez)
export const soruBildirimleri = sar("soruBildirimleri");   // ({durum?, soru_id?}) → [{id, soru_id, ogrenci_id, neden, not, durum, tarih}]  (öğrenci: yalnız kendi)
export const soruBildirimKapat = sar("soruBildirimKapat"); // (soru_id, 'duzeltildi'|'reddedildi') → kapanan satırlar  (yalnız hoca; bekleyenler)
export const soruAnahtarDuzelt = sar("soruAnahtarDuzelt"); // (soru_id, "C") → {soru_id, eski, yeni, teslim}  (yalnız hoca; geçmiş teslimler ve defter de düzelir)
export const soruKaldir = sar("soruKaldir");               // (soru_id, true|false) → {id, kaldirildi}  (yalnız hoca; soru silinmez, seçimlerden düşer)
export const soruDenetlendi = sar("soruDenetlendi");       // (soru_id)  (yalnız hoca; "sorun yok": otomatik şüpheliye bir daha girmez)
export const soruIsaretleri = sar("soruIsaretleri");       // () → [{id, kaldirildi, denetlendi}]  (yalnız işaretli sorular)
export const kaldirilanSorular = sar("kaldirilanSorular"); // () → [soru_id]  Soru seçen her yer bunu `haric`e katar.
export const soruDuzeltmeleri = sar("soruDuzeltmeleri");   // ({sonra?}) → [{id, soru_id, tur 'anahtar'|'kaldir'|'geri_al', eski, yeni, tarih}]  (yalnız hoca)
// Telefon bildirimi (Web Push) aboneliği — js/core/bildirim.js kullanır
export const pushKaydet = sar("pushKaydet");           // ({endpoint, p256dh, auth, cihaz})  bu cihaz → giriş yapan kişi
export const pushSil = sar("pushSil");                 // (endpoint)  bu cihazın aboneliğini sil
export const pushDurumu = sar("pushDurumu");           // () → [{kullanici_id, cihaz_sayisi, son_kullanim}]  (hoca/mesul)
// Kendin çalış: öğrencinin kendi açtığı test (odev, plan.tur = 'serbest'; migration 0018)
export const serbestYasak = sar("serbestYasak");             // (soru_idler) → bu öğrencinin alamayacağı soru id'leri (verilmiş, defterde, kaldırılmış, hocanın yayınlanmamış ödevinde)
export const serbestTestBaslat = sar("serbestTestBaslat");   // ({ad, soru_idler, sure_dk?, plan {ders, kazanimlar, zorluk}}) → odev id  (yalnız öğrenci)
export const kullanimEkle = sar("kullanimEkle");             // ({gun, aktif, acik, isaret, ekran}) öğrenci kendi süresini ekler (core/kullanim.js)
export const kullanim = sar("kullanim");                     // ({bas, son, ogrenci_id}) → [{ogrenci_id, gun, aktif_sn, acik_sn, isaret, ekran, son}]
export const cikmisDenemeBaslat = sar("cikmisDenemeBaslat"); // ({sinav 'TYT'|'AYT', yil}) → odev id  (yalnız 12. sınıf öğrencisi; migration 0021)
export const hazirDenemeler = sar("hazirDenemeler");           // () → [{id, kitap_kod, yayin, kitap, sira, ad, tur 'deneme'|'yaprak', ders, sinif, sure_dk, soru_idler, acik_uclu}]  (hoca/mesul; 12. sınıf öğrencisi 0023)
export const hazirDenemeBaslat = sar("hazirDenemeBaslat");     // (id) → odev id  (yalnız 12. sınıf öğrencisi; migration 0023)
export const hazirDenemePlanla = sar("hazirDenemePlanla");   // ({id, plan_tarih 'YYYY-AA-GG'|null}) hocanın planı: denemeyi vereceği hafta  (yalnız hoca)
export const serbestTestSil = sar("serbestTestSil");         // (odev_id)  teslim edilmemiş kendi testini siler
export const serbestCalismalar = sar("serbestCalismalar");   // ({ogrenci_id?}) → [{odev_id, ogrenci_id, ad, tarih, ders, kazanimlar, zorluk, soru, sure_dk, teslim, dogru, yanlis, bos}]
