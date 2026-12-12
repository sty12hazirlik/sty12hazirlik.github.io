// Öğrenci ekranları [S4]. Router sözleşmesi: docs/EKRAN-REHBERI.md
// Veriye yalnız ctx.api üzerinden erişilir.
import { karneEkrani } from "./karne.js";
import { denemeEkrani } from "./deneme.js";
import { defterEkrani } from "./defter.js";
import { ekleEkrani } from "./ekle.js";
import { kitapcikEkrani } from "./kitapcik.js";
import { programEkrani } from "./program.js";
import { okulEkrani } from "./okul.js";
import { moralEkrani } from "./moral.js";
import { bildirimEkrani } from "./bildirim.js";
import { odevlerimEkrani, paketleriHazirla } from "./odev.js";
import { calismaEkrani } from "./calisma.js";
import { bugunEkrani } from "./bugun.js";
import { kendinEkrani } from "./kendin.js";
import { cikmisEkrani } from "./cikmis.js";
import { hazirEkrani } from "./hazir.js";
import { eskiProgram } from "../core/hedef.js";
import { cevrimdisiKur } from "../lib/cevrimdisi.js";
import { OBP_OGRENCIDE } from "../config.js";

// Hoca ekranı bir öğrencinin karnesini göstermek isterse: karneEkrani(el, {}, ctx, ogrenci)
export { karneEkrani };

// Ö1 (toparlama): 4 bölüm, her bölümün içinde üstte kısa sekmeler (router: bolum / sekme / ana; core/router.js başı).
//   Bugün  : Bugün · Programım · Söz ve moral
//   Çöz    : Ödevler · Kendin çalış          (12. sınıf: Çıkmış sınavlar · Testlerim · Hazır denemeler · Kendin çalış)
//   Defter : Soru defterim · Soru ekle · Kitapçık
//   Ben    : Karnem · Deneme · Çalışmam · Okulum · Bildirimler
// Alt çubukta her bölümün başı (ana: true, kisa = bölüm adı). Adresler (yol) değişmedi: #/odev, #/odev?id=…, #/defter,
// #/karne, #/deneme?odev=…, #/bildirim, #/cikmis, #/hazir, #/kendin, #/program, #/moral … aynen açılır.
// grup: geniş ekranda soldaki menünün başlığı (bölüm adı) · acik: menüde ve Rehber'de görünen açıklama.
const G = { bugun: "Bugün", coz: "Çöz", defter: "Defter", ben: "Ben" };

export function sayfalar(ctx) {
  cevrimdisiKur(ctx); // internet gelince telefonda bekleyen teslimleri gönderir (lib/cevrimdisi.js)
  paketKur(ctx); // açık ödevler internet varken telefona iner (internetsiz çözmek için)
  const L = [
    { yol: "bugun", ad: "Bugün", ik: "ev", ana: true, bolum: "bugun", sekme: "Bugün", grup: G.bugun, acik: "Bugün yapacakların sırayla", ekran: bugunEkrani },
    { yol: "program", ad: "Programım", ik: "cizelge", bolum: "bugun", grup: G.bugun, acik: "Haftanın programı ve akşam etüdü", ekran: programEkrani },
    { yol: "moral", ad: "Söz ve moral", ik: "mesaj", bolum: "bugun", grup: G.bugun, acik: "Haftalık sözün ve bugün nasıl hissettiğin", ekran: moralEkrani },
    { yol: "odev", ad: "Ödevler", kisa: G.coz, ik: "kitap", ana: true, bolum: "coz", sekme: "Ödevler", grup: G.coz, acik: "Ödevler, testler ve denemeler; internetsiz de çözülür", ekran: odevlerimEkrani },
    { yol: "kendin", ad: "Kendin çalış", ik: "kalem", bolum: "coz", grup: G.coz, acik: "Kendine test ya da deneme hazırla", ekran: kendinEkrani },
    { yol: "defter", ad: "Soru defterim", kisa: G.defter, ik: "defter", ana: true, bolum: "defter", sekme: "Soru defterim", grup: G.defter, acik: "Yanlışların ve çözemediğin sorular", ekran: defterEkrani },
    { yol: "ekle", ad: "Soru ekle", ik: "kamera", bolum: "defter", grup: G.defter, acik: "Çözemediğin sorunun fotoğrafını deftere ekle", ekran: ekleEkrani },
    { yol: "kitapcik", ad: "Kitapçık", ik: "yazici", bolum: "defter", grup: G.defter, acik: "Defterindeki sorulardan yazdırılacak test yap", ekran: kitapcikEkrani },
    { yol: "karne", ad: "Karnem", kisa: G.ben, ik: "grafik", ana: true, bolum: "ben", sekme: "Karnem", grup: G.ben, acik: "Netlerin, hedefin ve konuların", ekran: karneEkrani },
    { yol: "deneme", ad: "Deneme gir", ik: "deneme", bolum: "ben", sekme: "Deneme", grup: G.ben, acik: "Kâğıtta ya da yayında çözdüğün denemeyi gir, analiz et", ekran: denemeEkrani },
    { yol: "calisma", ad: "Çalışmam", ik: "liste", bolum: "ben", grup: G.ben, acik: "Kitaptan, kâğıttan çözdüklerini yaz", ekran: calismaEkrani },
    { yol: "okul", ad: OBP_OGRENCIDE ? "Okulum / OBP" : "Okulum", ik: "okul", bolum: "ben", sekme: "Okulum", grup: G.ben, acik: OBP_OGRENCIDE ? "Yazılı tarihleri, notların ve OBP tahminin" : "Yazılı tarihleri ve okul notların", ekran: okulEkrani },
    { yol: "bildirim", ad: "Bildirimler", ik: "zil", bolum: "ben", grup: G.ben, acik: "Hocandan ve uygulamadan gelen bildirimler", ekran: bildirimEkrani },
  ];
  return eskiProgram(ctx.ben) ? eskiProgramSayfalari(L) : L;
}

// 12. sınıf (eski programla YKS 2027): ödev yok, kendi çalışır. Çöz bölümünün başı "Çıkmış sınavlar"; ardından
// Testlerim (Ödevler sayfası: açtığı testlerin çözüldüğü yer), Hazır denemeler, Kendin çalış.
// Sınıfın etüt programı (11. sınıf) gizli: Programım sayfası yok.
function eskiProgramSayfalari(L) {
  const s = yol => L.find(x => x.yol === yol);
  Object.assign(s("odev"), { ana: false, ad: "Testlerim", kisa: undefined, sekme: "Testlerim", acik: "Açtığın testler ve denemeler; internetsiz de çözülür" });
  const cikmis = { yol: "cikmis", ad: "Çıkmış sınavlar", kisa: G.coz, sekme: "Çıkmış", ik: "hedef", ana: true, bolum: "coz", grup: G.coz, acik: "ÖSYM 2018–2026 TYT ve AYT, gerçek süresiyle deneme", ekran: cikmisEkrani };
  const hazir = { yol: "hazir", ad: "Hazır denemeler", sekme: "Hazır", ik: "hazir", bolum: "coz", grup: G.coz, acik: "Yayınevlerinin konu denemeleri ve yaprak testleri", ekran: hazirEkrani };
  const coz = [cikmis, s("odev"), hazir, s("kendin")];
  const i = L.indexOf(s("odev"));
  return [...L.slice(0, i).filter(x => x.yol !== "program"), ...coz, ...L.slice(i).filter(x => !coz.includes(x))];
}

// Açık ödevleri telefona indir: açılışta, internet gelince, uygulamaya dönünce (odev.js paketleriHazirla)
let _paketKuruldu = false;
function paketKur(ctx) {
  if (_paketKuruldu || !ctx.ben || ctx.ben.rol !== "ogrenci") return;
  _paketKuruldu = true;
  setTimeout(() => paketleriHazirla(ctx, true), 4000);
  addEventListener("online", () => setTimeout(() => paketleriHazirla(ctx, true), 2000));
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") paketleriHazirla(ctx); });
}
