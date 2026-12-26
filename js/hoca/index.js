// Hoca ve eğitim mesulü ekranları [S5]. Mesul (ctx.salt) yalnız okuma ekranlarını görür.
import { sinifEkrani, ogrenciEkrani } from "./sinif.js";
import { bugunEkrani } from "./bugun.js";
import { denemelerEkrani, yukleEkrani, optikEkrani } from "./denemeler.js";
import { odevOptikEkrani } from "./odevOptik.js";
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
import { olusturEkrani, digerEkrani } from "./olustur.js";
import { konularEkrani } from "./konular.js";
import { tytEkrani } from "./tyt.js";
import { anketlerEkrani } from "./anket.js";
import { bos } from "../core/ui.js";

// Menü (hoca, 22 Aralık 2026, 12h-v79): Bu hafta · Öğrenciler · Sonuçlar · Konular · Diğer + turuncu "Ödev ya da deneme ver".
//   Bu hafta   : sıradaki iş, haftanın dört adımı, hedefe uzaklık, bugün ilgilenilecekler (hoca/bugun.js; yoklama ve defter kontrolü de orada)
//   Öğrenciler : öğrenci listesi · Haftalık · Veli raporu
//   Sonuçlar   : Denemeler (uygulama, kâğıt, KTS, yayın) · Ödevler · Anketler
//   Konular    : konu ve kazanım analizi · TYT hazırlık
//   Diğer      : az açılan sayfalar tek listede (hoca/olustur.js digerEkrani)
//   #/olustur  : cümleyle ödev ya da deneme verme (hoca/cumle.js), altında öteki yollar; menüde değil, üstteki turuncu düğmede
// bolum: aynı bölümün sayfaları üstte sekme olur (core/router.js); ilki bölümün başı ve menüde durur (ana).
// Diğer'in ve #/olustur'un açtığı sayfalar gizli (ust ile bağlı); router üstlerine "‹ Diğer" dönüş düğmesi koyar.
// Eski adresler (#/odev, #/zayif, #/odev-detay?id=, #/ogrenci?id=, #/denemeler, #/optik, #/deneme-yukle…) aynen çalışır.
const G = { bugun: "Bu hafta", sinif: "Öğrenciler", sonuc: "Sonuçlar", konular: "Konular", diger: "Diğer" };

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
  sayfa.bekleyen = n; // Diğer sayfasındaki satır bu sayıyı yazar
  // Menüde Diğer'in yanında küçük sayı (Bu hafta'da "Hatalı sorular" satırı da var)
  const ob = document.querySelector('nav.alt a.alt-ana[data-yol="araclar"] .ad');
  if (ob && !ob.querySelector(".pill")) ob.insertAdjacentHTML("beforeend", ` <span class="pill b">${n}</span>`);
}

export function sayfalar(ctx) {
  // PDF aracı (kitapçık, optik form, veli raporu) açılıştan biraz sonra arka planda iner
  setTimeout(() => import("../lib/kitapcik.js").then(m => m.jspdfYukle()).catch(() => {}), 5000);
  const S = (bolum, x) => ({ bolum, grup: G[bolum], ...x });
  const gizli = (ust, x) => ({ gizli: true, ust, ...x });
  const sinif = [
    S("sinif", { yol: "sinif", ad: "Öğrenciler", sekme: "Öğrenciler", ik: "sinif", ana: true, acik: "Öğrenci kartları ve dikkat isteyen öğrenciler", ekran: sinifEkrani }),
    S("sinif", { yol: "haftalik", ad: "Haftalık değerlendirme", sekme: "Haftalık", ik: "cizelge", acik: "Her öğrencinin haftalık değerlendirmesi", ekran: haftalikEkrani }),
    S("sinif", { yol: "rapor", ad: "Veli raporu", sekme: "Veli raporu", ik: "belge", acik: "Aylık veli raporu", ekran: raporEkrani }),
  ];
  const sonuc = [
    S("sonuc", { yol: "denemeler", ad: "Sonuçlar", kisa: "Sonuçlar", sekme: "Denemeler", ik: "grafik", ana: true, acik: "Bütün denemelerin sonuçları: uygulama, kâğıt, KTS, yayın", ekran: denemelerEkrani }),
    S("sonuc", { yol: "odev", ad: "Ödevler", sekme: "Ödevler", ik: "kitap", acik: "Verilen ödevlerin sonuçları", ekran: odevEkrani }),
    S("sonuc", { yol: "anketler", ad: "Konu anketleri", sekme: "Anketler", ik: "liste", acik: "Okulda hangi konular bitti: öğrencilerin cevapları", ekran: anketlerEkrani }),
  ];
  const konular = S("konular", { yol: "konular", ad: "Konu ve kazanım", kisa: "Konular", sekme: "Konular", ik: "hedef", ana: true, acik: "Denemelerin ve ödevlerin konu ve kazanım analizi", ekran: konularEkrani });
  const tyt = S("konular", { yol: "tyt", ad: "TYT hazırlık", kisa: "TYT", sekme: "TYT hazırlık", ik: "hedef", acik: "TYT hazırlık grubu: ders ders hangi konuda TYT'de en çok soru kaçıyor", ekran: tytEkrani });
  const diger = S("diger", { yol: "araclar", ad: "Diğer", ik: "menu", ana: true, acik: "Etüt planı, yol haritası, okul notları, bildirim, hesaplar, ayarlar", ekran: (el, p, c) => digerEkrani(el, p, c, hatali) });
  const hatali = gizli("araclar", { yol: "hatali", ad: "Hatalı sorular", ik: "bayrak", ekran: hataliSayfasi });
  const ortakGizli = [
    gizli("sinif", { yol: "ogrenci", ad: "Öğrenci", ik: "kisi", ekran: ogrenciEkrani }),
    gizli("odev", { yol: "odev-detay", ad: "Ödev", ik: "kitap", ekran: odevDetayEkrani }),
    gizli("odev", { yol: "paragraf-rapor", ad: "Paragraf raporu", ik: "cizelge", ekran: paragrafRaporEkrani }),
    gizli("konular", { yol: "zayif", ad: "Konu ve kazanım", ik: "hedef", ekran: konularEkrani }),
    gizli("araclar", { yol: "yol", ad: "Yol haritası", ik: "harita", ekran: yolEkrani }),
    gizli("araclar", { yol: "etut", ad: "Etüt planı", ik: "pusula", ekran: etutEkrani }),
    gizli("araclar", { yol: "okul", ad: "Okul notları", ik: "okul", ekran: okulEkrani }),
  ];
  if (ctx.salt) {
    // Mesul (yalnız okur): ödev/deneme verme ve Bu hafta yok, Öğrenciler başta. Yazma sayfaları ( Kâğıt deneme, Bildirim, Hesaplar, Ayarlar…) yok.
    return [...sinif, ...sonuc, konular, tyt, diger, ...ortakGizli,
      gizli("araclar", { yol: "takvim", ad: "Deneme takvimi", ik: "takvim", ekran: takvimEkrani }),
      gizli("araclar", { yol: "hazir", ad: "Hazır denemeler", ik: "hazir", ekran: hazirEkrani })];
  }
  setTimeout(() => hataliRozeti(ctx, hatali).catch(() => {}), 0);
  return [
    S("bugun", { yol: "bugun", ad: "Bu hafta", ik: "tamam", ana: true, acik: "Sıradaki iş, hedefe uzaklık, yoklama, defter kontrolü", ekran: bugunEkrani }),
    ...sinif,
    ...sonuc, konular, tyt, diger, ...ortakGizli, hatali,
    { gizli: true, yol: "olustur", ad: "Ödev ya da deneme ver", ik: "arti", ekran: olusturEkrani },
    gizli("olustur", { yol: "hazir", ad: "Hazır denemeler", ik: "hazir", ekran: hazirEkrani }),
    gizli("olustur", { yol: "takvim", ad: "Deneme takvimi", ik: "takvim", ekran: takvimEkrani }),
    gizli("olustur", { yol: "deneme-yukle", ad: "Kendi kitapçığım", ik: "yukle", ekran: yukleEkrani }),
    gizli("olustur", { yol: "banka", ad: "Bankadan seç", ik: "ara", ekran: (el, p, c) => odevEkrani(el, { ...p, sekme: "banka" }, c) }),
    gizli("denemeler", { yol: "optik", ad: "Optik oku", ik: "kamera", ekran: optikEkrani }),
    gizli("odev", { yol: "odev-optik", ad: "Optik oku", ik: "kamera", ekran: odevOptikEkrani }),
    gizli("araclar", { yol: "videolar", ad: "Videolar", ik: "oynat", ekran: videolarEkrani }),
    gizli("araclar", { yol: "bildirim", ad: "Bildirim gönder", ik: "zil", ekran: bildirimEkrani }),
    gizli("araclar", { yol: "ogrenciler", ad: "Hesaplar ve gruplar", ik: "ogrenci", ekran: ogrencilerEkrani }),
    gizli("araclar", { yol: "ayarlar", ad: "Ayarlar", ik: "ayar", ekran: ayarlarEkrani }),
  ];
}
