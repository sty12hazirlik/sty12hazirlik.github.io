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
import { odevlerimEkrani, sonucOdevleriEkrani, paketleriHazirla } from "./odev.js";
import { konularimEkrani } from "./konularim.js";
import { anketEkrani } from "./anket.js";
import { calismaEkrani } from "./calisma.js";
import { bugunEkrani } from "./bugun.js";
import { kendinEkrani } from "./kendin.js";
import { cikmisEkrani } from "./cikmis.js";
import { hazirEkrani } from "./hazir.js";
import { eskiProgram } from "../core/hedef.js";
import { okunmamis } from "./ortak.js";
import { cevrimdisiKur } from "../lib/cevrimdisi.js";
import { OBP_OGRENCIDE } from "../config.js";

// Hoca ekranı bir öğrencinin karnesini göstermek isterse: karneEkrani(el, {}, ctx, ogrenci)
export { karneEkrani };

// 3 bölüm (hoca, 22 Aralık 2026: "öğrenci ekranını uygula", 12h-v78):
//   Bugün   : günün işleri sırayla. İçinden: Programım, Söz ve moral, Bildirimler
//   Çalış   : ders seç, deneme çöz, yanlışların. İçinden: Ödevler, (12. sınıf: Çıkmış, Hazır), Defter, Soru ekle, Kitapçık, Çalışmam
//   Durumum : netler, hedef, en çok kazandıracak konular. İçinden: Denemeler, Ödev sonuçları, Konularım, Okulum
// Alt sayfaların üstünde bölüme dönen düğme çıkar (core/router.js bolumCubugu). Adresler (#/odev, #/karne…) aynen açılır.
const G = { bugun: "Bugün", calis: "Çalış", durum: "Durumum" };

export function sayfalar(ctx) {
  cevrimdisiKur(ctx); // internet gelince telefonda bekleyen teslimleri gönderir (lib/cevrimdisi.js)
  paketKur(ctx); // açık ödevler internet varken telefona iner (internetsiz çözmek için)
  const L = [
    { yol: "bugun", ad: "Bugün", ik: "ev", ana: true, bolum: "bugun", grup: G.bugun, acik: "Bugün yapacakların sırayla", ekran: bugunEkrani },
    { yol: "program", ad: "Programım", ik: "cizelge", bolum: "bugun", grup: G.bugun, acik: "Haftanın programı ve akşam etüdü", ekran: programEkrani },
    { yol: "moral", ad: "Söz ve moral", ik: "mesaj", bolum: "bugun", grup: G.bugun, acik: "Haftalık sözün ve bugün nasıl hissettiğin", adUstte: true, ekran: moralEkrani },
    { yol: "bildirim", ad: "Bildirimler", ik: "zil", bolum: "bugun", grup: G.bugun, acik: "Hocandan ve uygulamadan gelen bildirimler", rozet: c => okunmamis(c.api), ekran: bildirimEkrani },
    { yol: "kendin", ad: "Çalış", ik: "kalem", ana: true, bolum: "calis", grup: G.calis, acik: "Dersini ve konunu seç, test hazırlansın", ekran: kendinEkrani },
    { yol: "odev", ad: "Ödevler", ik: "kitap", bolum: "calis", grup: G.calis, acik: "Çözeceğin ödevler ve denemeler; internetsiz de çözülür", adUstte: true, ekran: odevlerimEkrani },
    { yol: "defter", ad: "Soru defterim", ik: "defter", bolum: "calis", grup: G.calis, acik: "Yanlışların ve çözemediğin sorular", ekran: defterEkrani },
    { yol: "ekle", ad: "Soru ekle", ik: "kamera", bolum: "calis", grup: G.calis, acik: "Çözemediğin sorunun fotoğrafını deftere ekle", adUstte: true, ekran: ekleEkrani },
    { yol: "kitapcik", ad: "Kitapçık", ik: "yazici", bolum: "calis", grup: G.calis, acik: "Defterindeki sorulardan yazdırılacak test yap", adUstte: true, ekran: kitapcikEkrani },
    { yol: "calisma", ad: "Çalışmam", ik: "liste", bolum: "calis", grup: G.calis, acik: "Kitaptan, kâğıttan çözdüklerini yaz", adUstte: true, ekran: calismaEkrani },
    { yol: "karne", ad: "Durumum", ik: "grafik", ana: true, bolum: "durum", grup: G.durum, acik: "Netlerin, hedefin ve sana net kazandıracak konular", ekran: karneEkrani },
    { yol: "konularim", ad: "Konularım", ik: "hedef", bolum: "durum", grup: G.durum, acik: "Hangi konuda geliştin, hangisinde eksiğin var", ekran: konularimEkrani },
    { yol: "deneme", ad: "Denemelerim", ik: "deneme", bolum: "durum", grup: G.durum, acik: "Deneme sonuçların, yayın denemelerin", adUstte: true, ekran: denemeEkrani },
    { yol: "odev-sonuc", ad: "Ödev sonuçlarım", ik: "kitap", bolum: "durum", grup: G.durum, acik: "Teslim ettiğin ödevler ve sonuçları", adUstte: true, ekran: sonucOdevleriEkrani },
    { yol: "okul", ad: OBP_OGRENCIDE ? "Okulum / OBP" : "Okulum", ik: "okul", bolum: "durum", grup: G.durum, acik: OBP_OGRENCIDE ? "Yazılı tarihleri, notların ve OBP tahminin" : "Yazılı tarihleri ve okul notların", ekran: okulEkrani },
    { yol: "anket", ad: "Konu anketi", ik: "liste", gizli: true, ust: "bugun", acik: "Okulda hangi konular bitti", ekran: anketEkrani },
  ];
  sonucKur(ctx); // hocanın "Sonuçları bildir"i: uygulama açılınca sonuç sayfası kendiliğinden açılır
  return eskiProgram(ctx.ben) ? eskiProgramSayfalari(L) : L;
}

// Sonuç bildirimi (hoca/odev.js sonucBildir): okunmamış "Deneme sonucun:" / "Ödev sonucun:" bildirimi varsa
// öğrenci uygulamayı açınca (ya da uygulamaya dönünce) sonuç sayfası kendiliğinden açılır; bildirim okundu olur.
// Yalnız Bugün sayfasındayken yönlendirir (test çözerken araya girmez). Bildirime dokunarak geldiyse yalnız okundu yapar.
const SONUC_BASLIK = /^(Deneme|Ödev) sonucun: /;
let _sonucKuruldu = false, _sonucBakiyor = false;
function sonucKur(ctx) {
  if (_sonucKuruldu || !ctx.ben || ctx.ben.rol !== "ogrenci") return;
  _sonucKuruldu = true;
  setTimeout(() => sonucAc(ctx), 1500);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") sonucAc(ctx); });
}
async function sonucAc(ctx) {
  if (_sonucBakiyor) return; _sonucBakiyor = true;
  try {
    const l = (await ctx.api.bildirimler()).filter(b => !b.okundu && b.adres && SONUC_BASLIK.test(b.baslik || ""))
      .sort((a, b) => (a.tarih < b.tarih ? 1 : -1));
    if (!l.length) return;
    const h = location.hash || "#/";
    const bugunde = h === "#/" || h === "#" || h.startsWith("#/bugun");
    const burada = l.find(b => b.adres === h);
    for (const b of l) await ctx.api.bildirimOkundu(b.id).catch(() => {});
    if (!burada && bugunde) location.hash = l[0].adres;
  } catch { /* internet yoksa sonra */ } finally { _sonucBakiyor = false; }
}

// 12. sınıf (eski programla YKS 2027): ödev yok, kendi çalışır. Çalış bölümüne "Çıkmış sınavlar" ve "Hazır denemeler"
// eklenir; Ödevler sayfası "Testlerim" olur. Sınıfın etüt programı (11. sınıf) gizli: Programım sayfası yok.
function eskiProgramSayfalari(L) {
  const od = L.find(x => x.yol === "odev"), i = L.indexOf(od);
  Object.assign(od, { ad: "Testlerim", acik: "Açtığın testler ve denemeler; internetsiz de çözülür" });
  const cikmis = { yol: "cikmis", ad: "Çıkmış sınavlar", ik: "hedef", bolum: "calis", grup: G.calis, acik: "ÖSYM 2018–2026 TYT ve AYT, gerçek süresiyle deneme", ekran: cikmisEkrani };
  const hazir = { yol: "hazir", ad: "Hazır denemeler", ik: "hazir", bolum: "calis", grup: G.calis, acik: "Yayınevlerinin konu denemeleri ve yaprak testleri", ekran: hazirEkrani };
  return [...L.slice(0, i), cikmis, od, hazir, ...L.slice(i + 1)].filter(x => x.yol !== "program");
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
