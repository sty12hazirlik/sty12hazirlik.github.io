// Ödev ya da deneme ver (#/olustur, üstteki turuncu düğme): yeni bir şey vermenin tek kapısı. Üstte hazır cümle
// (hoca/cumle.js), altında öteki yollar: hazır deneme, KTS, kendi kitapçığı, bankadan seçme, takvim, PDF, optik form.
// Diğer (#/araclar): az açılan sayfaların hepsi tek listede, kısa açıklamayla.
import { esc } from "../core/util.js";
import { toast, $, $$ } from "../core/ui.js";
import { adres } from "../core/router.js";
import { ikon } from "../core/simge.js";
import { sayfaBaslik } from "./ortak.js";
import { cumleCiz } from "./cumle.js";

const kart = (x) => `<a href="${x.href || "#"}"${x.is ? ` data-is="${x.is}"` : ""}><span class="ik" aria-hidden="true">${ikon(x.ik)}</span><span><b>${esc(x.ad)}${x.sayi ? ` <span class="pill b">${x.sayi}</span>` : ""}</b><small>${esc(x.acik)}</small></span></a>`;
const grup = (baslik, l) => `<section class="sayfa-grup"><h3>${esc(baslik)}</h3><div class="sayfa-liste">${l.map(kart).join("")}</div></section>`;

export async function olusturEkrani(el, params, ctx) {
  el.innerHTML = sayfaBaslik("Ödev ya da deneme ver") + `<div id="cumleKap"><div class="panel cumle"><p class="muted">Hazırlanıyor…</p></div></div>
  <div class="panel olustur">
    <h2>Başka yollar</h2>
    ${grup("Öğrencilere ver", [
      { href: adres("hazir"), ik: "hazir", ad: "Hazır deneme", acik: "Yayınevinin denemesi ya da yaprak testi, kitaptaki hâliyle" },
      { href: adres("banka"), ik: "ara", ad: "Bankadan elle seç", acik: "Soruları tek tek görerek seçin" },
      { href: adres("deneme-yukle", { yeni: 1 }), ik: "yukle", ad: "Kendi kitapçığım", acik: "Elinizdeki kâğıt denemenin cevap anahtarını girin" },
      { is: "kts", ik: "cizelge", ad: "Haftalık KTS", acik: "Haftanın konuları ve sabah paragraflarından" },
      { is: "zayif", ik: "hedef", ad: "Herkese kendi eksiğinden", acik: "Her öğrencinin en zayıf konularından ayrı ödev" },
      { is: "karma", ik: "defter", ad: "Kişiye özel tekrar", acik: "Kendi yanlışlarından ve zayıf konularından karışık" },
      { is: "paragraf", ik: "okuma", ad: "Sabah paragrafını şimdi ver", acik: "20 paragraf sorusu, bütün sınıfa" },
      { is: "anket", ik: "liste", ad: "Konu anketi", acik: "Öğrencilere sorun: okulda hangi konular bitti?" },
    ])}
    ${grup("Plan ve kâğıt", [
      { href: adres("takvim"), ik: "takvim", ad: "Deneme takvimi", acik: "Yıl boyu Pazar denemeleri" },
      { is: "pdf", ik: "yazici", ad: "Test PDF'i", acik: "Kimseye verilmez; sorular ve son sayfada cevap anahtarı" },
      { is: "optik", ik: "kamera", ad: "Boş optik form", acik: "Adlı ya da adsız optik form PDF'i" },
    ])}
  </div>`;
  $$("[data-is]", el).forEach(a => a.onclick = async e => {
    e.preventDefault();
    const is = a.dataset.is;
    try {
      if (is === "optik") {
        const [{ bosFormPenceresi }, denemeler, ogr] = await Promise.all([import("./denemeler.js"), ctx.api.denemeler(), ctx.api.kullanicilar({ rol: "ogrenci" })]);
        return bosFormPenceresi(denemeler, ogr.filter(o => o.aktif !== false));
      }
      if (is === "anket") return (await import("./anket.js")).konuAnketPenceresi(ctx);
      if (is === "paragraf") return (await import("./paragraf.js")).paragrafTestiVer(ctx);
      const m = await import("./odev.js");
      if (is === "zayif") return m.zayifOdevPenceresi(ctx);
      if (is === "karma") return m.karmaOdevPenceresi(ctx);
      m.testPenceresi(ctx, is === "pdf" ? { tur: "odev", pdf: true } : { tur: is });
    } catch (err) { toast(err.message); }
  });
  await cumleCiz($("#cumleKap", el), params, ctx);
}

// Diğer: menüde yeri olmayan bütün sayfalar. Mesul (ctx.salt) yalnız okuma sayfalarını görür. hatali: rozet sayısını taşıyan sayfa
export async function digerEkrani(el, params, ctx, hatali = {}) {
  const s = (yol, ik, ad, acik, sayi = 0) => ({ href: adres(yol), ik, ad, acik, sayi });
  const etut = s("etut", "pusula", "Etüt planı", "Akşam etüdü ve Cuma testleri"), yol = s("yol", "harita", "Yol haritası", "Konuların hangi ay işleneceği"),
    okul = s("okul", "okul", "Okul notları", "Yazılı takvimi ve okul notları"), takvim = s("takvim", "takvim", "Deneme takvimi", "Yıl boyu Pazar denemeleri");
  el.innerHTML = sayfaBaslik("Diğer") + `<div class="panel">${ctx.salt
    ? grup("Sayfalar", [etut, yol, okul, takvim, s("hazir", "hazir", "Hazır denemeler", "Yayınevinin denemeleri")])
    : grup("Plan ve ders", [etut, yol, okul, s("videolar", "oynat", "Videolar", "Konulara anlatım videosu bağla"), takvim])
      + grup("Öğrenciler", [s("bildirim", "zil", "Bildirim gönder", "Bütün sınıfa ya da bir öğrenciye"), s("ogrenciler", "ogrenci", "Hesaplar ve gruplar", "Hesap aç, şifre sıfırla, hedefler, gruplar"),
        s("hatali", "bayrak", "Hatalı sorular", "Öğrencilerin hatalı bildirdiği sorular", hatali.bekleyen || 0)])
      + grup("Uygulama", [s("ayarlar", "ayar", "Ayarlar", "Sabah testi, otomatik işler, sınıf"), s("rehber", "yardim", "Rehber", "Nasıl kullanılır, yazı boyutu, çıkış")])}</div>`;
}
