// Hoca ve eğitim mesulü ekranları [S5]. Mesul (ctx.salt) yalnız okuma ekranlarını görür.
import { sinifEkrani, ogrenciEkrani } from "./sinif.js";
import { bugunEkrani } from "./bugun.js";
import { denemelerEkrani, yukleEkrani, optikEkrani } from "./denemeler.js";
import { odevOptikEkrani } from "./odevOptik.js";
import { zayifEkrani } from "./zayif.js";
import { okulEkrani } from "./okul.js";
import { ogrencilerEkrani } from "./ogrenciler.js";
import { bildirimEkrani, videolarEkrani, ayarlarEkrani } from "./diger.js";
import { raporEkrani } from "./rapor.js";
import { odevEkrani, odevDetayEkrani } from "./odev.js";
import { yolEkrani } from "./yol.js";
import { haftalikEkrani } from "./haftalik.js";
import { takvimEkrani } from "./takvim.js";
import { etutEkrani } from "./etut.js";
import { hazirEkrani } from "./hazir.js";
import { paragrafRaporEkrani } from "./paragrafRapor.js";
import { bos } from "../core/ui.js";

// Menü 5 bölüm (toparlama H1): Bugün · Sınıf · Ödev ve test · Denemeler · Daha.
// bolum: aynı bölümün sayfaları üstte sekme olur (core/router.js); ilki bölümün başı ve alt çubukta durur (ana).
// grup: "Daha" penceresinde, Rehber'de ve bilgisayardaki yan menüde başlık (bölüm adıyla aynı).
// sekme: bölüm sekmesindeki kısa ad · kisa: alt çubuktaki ad · acik: menüde ve Rehber'de tek satırlık açıklama.
// "Daha" bölümünün sayfaları (yol haritası, etüt planı, okul notları…) birbirinden bağımsız araçlar olduğu için
// sekmesiz; alt çubuktaki "Daha" düğmesinden açılır. Gizli sayfalar (öğrenci, ödev ayrıntısı) ust ile bölüme bağlı.
// Eski adresler (#/odev, #/odev-detay?id=, #/ogrenci?id=, #/bildirim, #/denemeler, #/optik, #/deneme-yukle…) aynen çalışır.
const G = { bugun: "Bugün", sinif: "Sınıf", odev: "Ödev ve test", deneme: "Denemeler", daha: "Daha" };

// "Hatalı sorular" ekranı başka oturumda yazılıyor (hoca/hatali.js); dosya yoksa sade bir boş ekran gösterilir.
const hataliModul = () => import("./hatali.js").catch(() => null);
async function hataliSayfasi(el, params, ctx) {
  const m = await hataliModul();
  if (m && m.hataliEkrani) return m.hataliEkrani(el, params, ctx);
  el.innerHTML = `<div class="sayfa-baslik"><h1>Hatalı sorular</h1></div><div class="panel">${bos("Öğrencilerin hatalı bildirdiği soru yok.")}</div>`;
}
// Menüdeki rozet: bekleyen hatalı soru sayısı (menü çizildikten sonra eklenir)
async function hataliRozeti(ctx, sayfa) {
  const m = await hataliModul();
  if (!m || !m.hataliSayisi) return;
  const n = await m.hataliSayisi(ctx.api).catch(() => 0);
  if (!n) return;
  sayfa.ad = `Hatalı sorular (${n})`; // "Daha" penceresi ve Rehber bu adı kullanır
  sayfa.sekme = `Hatalı (${n})`; // "Ödev ve test" bölüm sekmesi (router her sayfa açılışında yeniden çizer)
  document.querySelectorAll('nav.alt a[data-yol="hatali"] .ad').forEach(s => { s.innerHTML = `Hatalı sorular <span class="pill b">${n}</span>`; });
  document.querySelectorAll('[data-bolum-sekme="hatali"]').forEach(s => { s.textContent = sayfa.sekme; });
  // Alt çubukta "Ödev ve test" bölümünün başında küçük sayı (hatalı sorular bu bölümde)
  const ob = document.querySelector('nav.alt a.alt-ana[data-yol="odev"] .ad');
  if (ob && !ob.querySelector(".pill")) ob.insertAdjacentHTML("beforeend", ` <span class="pill b">${n}</span>`);
}

export function sayfalar(ctx) {
  // PDF aracı (kitapçık, optik form, veli raporu) açılıştan biraz sonra arka planda iner
  setTimeout(() => import("../lib/kitapcik.js").then(m => m.jspdfYukle()).catch(() => {}), 5000);
  // Ortak parçalar: bölüm ve menü bilgisi bir kez yazılır, hoca ve mesul listesi aynı bölüm düzenini kullanır.
  const S = (bolum, x) => ({ bolum, grup: G[bolum], ...x });
  if (ctx.salt) {
    // Mesul (yalnız okur): aynı bölüm düzeni, yazma sayfaları (Bugün, Kâğıt deneme, Optik, Bildirim gönder, Öğrenciler, Ayarlar…) yok.
    return [
      S("sinif", { yol: "sinif", ad: "Sınıf", sekme: "Öğrenciler", ik: "sinif", ana: true, acik: "Sınıfın özeti ve bu hafta dikkat isteyen öğrenciler", ekran: sinifEkrani }),
      S("sinif", { yol: "haftalik", ad: "Haftalık değerlendirme", sekme: "Haftalık", ik: "cizelge", acik: "Her öğrencinin haftalık değerlendirmesi", ekran: haftalikEkrani }),
      S("sinif", { yol: "rapor", ad: "Veli raporu", sekme: "Veli raporu", ik: "belge", acik: "Aylık veli raporu", ekran: raporEkrani }),
      S("odev", { yol: "odev", ad: "Ödevler", kisa: "Ödev", sekme: "Ödevler", ik: "kitap", ana: true, acik: "Verilen ödevler ve sonuçları", ekran: odevEkrani }),
      S("odev", { yol: "hazir", ad: "Hazır denemeler", sekme: "Hazır", ik: "hazir", acik: "Yayınevinin denemeleri ve yaprak testleri", ekran: hazirEkrani }),
      S("odev", { yol: "zayif", ad: "Kazanımlar", sekme: "Kazanımlar", ik: "hedef", acik: "Sınıfın en zayıf kazanımları", ekran: zayifEkrani }),
      S("deneme", { yol: "takvim", ad: "Deneme takvimi", kisa: "Denemeler", sekme: "Takvim", ik: "takvim", ana: true, acik: "Pazar denemelerinin yıl boyu planı", ekran: takvimEkrani }),
      { yol: "yol", ad: "Yol haritası", ik: "harita", grup: G.daha, acik: "Konuların hangi ay işleneceği ve ilerleme", ekran: yolEkrani },
      { yol: "etut", ad: "Etüt planı", ik: "pusula", grup: G.daha, acik: "Akşam etüdünde hangi gün hangi konu", ekran: etutEkrani },
      { yol: "okul", ad: "Okul notları", ik: "okul", grup: G.daha, acik: "Yazılı takvimi ve okul notları", ekran: okulEkrani },
      { yol: "ogrenci", ad: "Öğrenci", ik: "kisi", gizli: true, ust: "sinif", ekran: ogrenciEkrani },
      { yol: "odev-detay", ad: "Ödev", ik: "kitap", gizli: true, ust: "odev", ekran: odevDetayEkrani },
      { yol: "paragraf-rapor", ad: "Paragraf raporu", ik: "cizelge", gizli: true, ust: "odev", ekran: paragrafRaporEkrani },
    ];
  }
  const hatali = S("odev", { yol: "hatali", ad: "Hatalı sorular", sekme: "Hatalı", ik: "bayrak", acik: "Öğrencilerin hatalı bildirdiği sorular", ekran: hataliSayfasi });
  setTimeout(() => hataliRozeti(ctx, hatali).catch(() => {}), 0);
  return [
    // Bugün: pano, yoklama, defter kontrolü (sayfa içi sekmeler, hoca/bugun.js)
    S("bugun", { yol: "bugun", ad: "Bugün", ik: "tamam", ana: true, acik: "Sizden bekleyenler, kendiliğinden yapılanlar, yoklama, defter kontrolü", ekran: bugunEkrani }),
    // Sınıf
    S("sinif", { yol: "sinif", ad: "Sınıf", sekme: "Öğrenciler", ik: "sinif", ana: true, acik: "Öğrenci kartları ve dikkat isteyen öğrenciler", ekran: sinifEkrani }),
    S("sinif", { yol: "haftalik", ad: "Haftalık değerlendirme", sekme: "Haftalık", ik: "cizelge", acik: "Her öğrencinin haftalık değerlendirmesi", ekran: haftalikEkrani }),
    S("sinif", { yol: "rapor", ad: "Veli raporu", sekme: "Veli raporu", ik: "belge", acik: "Aylık veli raporu", ekran: raporEkrani }),
    // Ödev ve test: Ödev ver / Süreli deneme / Haftalık KTS aynı pencerede; sabah paragrafı grafiği Ödevler sayfasında
    S("odev", { yol: "odev", ad: "Ödevler", kisa: "Ödev", sekme: "Ödevler", ik: "kitap", ana: true, acik: "Ödev, Haftalık KTS ve sabah paragrafı; verilen ödevler", ekran: odevEkrani }),
    S("odev", { yol: "hazir", ad: "Hazır denemeler", sekme: "Hazır", ik: "hazir", acik: "Yayınevinin denemeleri ve yaprak testleri, kitaptaki hâliyle", ekran: hazirEkrani }),
    S("odev", { yol: "zayif", ad: "Kazanımlar", sekme: "Kazanımlar", ik: "hedef", acik: "Sınıfın en zayıf kazanımları", ekran: zayifEkrani }),
    hatali,
    // Denemeler
    S("deneme", { yol: "denemeler", ad: "Sonuçlar", kisa: "Denemeler", sekme: "Sonuçlar", ik: "grafik", ana: true, acik: "Uygulamada ve kâğıtta açılan denemeler, sonuçlar, yayın denemeleri", ekran: denemelerEkrani }),
    S("deneme", { yol: "takvim", ad: "Deneme takvimi", sekme: "Takvim", ik: "takvim", acik: "Pazar denemeleri", ekran: takvimEkrani }),
    S("deneme", { yol: "deneme-yukle", ad: "Kâğıt deneme", sekme: "Kâğıt deneme", ik: "yukle", acik: "Kâğıtta yapılan denemeyi aç, cevap anahtarını gir", ekran: yukleEkrani }),
    S("deneme", { yol: "optik", ad: "Optik oku", sekme: "Optik", ik: "kamera", acik: "Optik formu telefonla okut", ekran: optikEkrani }),
    // Daha: birbirinden bağımsız araçlar (sekmesiz, "Daha" düğmesinden)
    { yol: "yol", ad: "Yol haritası", ik: "harita", grup: G.daha, acik: "Konuların hangi ay işleneceği", ekran: yolEkrani },
    { yol: "etut", ad: "Etüt planı", ik: "pusula", grup: G.daha, acik: "Akşam etüdü ve Cuma testleri", ekran: etutEkrani },
    { yol: "okul", ad: "Okul notları", ik: "okul", grup: G.daha, acik: "Yazılı takvimi ve okul notları", ekran: okulEkrani },
    { yol: "videolar", ad: "Videolar", ik: "oynat", grup: G.daha, acik: "Konulara anlatım videosu bağla", ekran: videolarEkrani },
    { yol: "bildirim", ad: "Bildirim gönder", ik: "zil", grup: G.daha, acik: "Bütün sınıfa ya da bir öğrenciye", ekran: bildirimEkrani },
    { yol: "ogrenciler", ad: "Öğrenciler", ik: "ogrenci", grup: G.daha, acik: "Hesap aç, şifre sıfırla, hedefler", ekran: ogrencilerEkrani },
    { yol: "odev-optik", ad: "Optik oku", ik: "kamera", gizli: true, ust: "odev", ekran: odevOptikEkrani },
    { yol: "paragraf-rapor", ad: "Paragraf raporu", ik: "cizelge", gizli: true, ust: "odev", ekran: paragrafRaporEkrani },
    { yol: "ayarlar", ad: "Ayarlar", ik: "ayar", grup: G.daha, acik: "Sabah testi, otomatik işler, sınıf", ekran: ayarlarEkrani },
    { yol: "ogrenci", ad: "Öğrenci", ik: "kisi", gizli: true, ust: "sinif", ekran: ogrenciEkrani },
    { yol: "odev-detay", ad: "Ödev", ik: "kitap", gizli: true, ust: "odev", ekran: odevDetayEkrani },
  ];
}
