// Öğrencinin deneme karnesi (12h-v82): veriyi toplar, ekrana koyar, "PDF indir"i bağlar.
// Hesap ve görünüm lib/denemeKarnesi.js; PDF sayfaları lib/karnePdf.js (yalnız düğmeye basınca iner).
import { sonucVerisi, sonucKayitlari } from "../core/sonuclar.js";
import { soruBilgileri } from "../core/etkinlik.js";
import { kazanimBasarisi } from "../core/net.js";
import { toast } from "../core/ui.js";
import { adres } from "../core/router.js";
import { jspdfYukle, indir } from "../lib/kitapcik.js";
import { karneKur, karneHtml, grupSunucudan } from "../lib/denemeKarnesi.js";
import { denemeVerisi, kazanimSozlugu, sinifDuzeyi, tytGrubu, denemeAnalizi, odevAnalizi } from "./ortak.js";

// id: kaydın kimliği ("u:<ödev>", "k:<deneme>", "y:<yayın denemesi>"; core/sonuclar.js) → karne verisi | null
export async function ogrenciKarnesi(ctx, id) {
  const { api, ben } = ctx;
  const [dv, defter, KZ, sinif, grup, ort, odevler, odevSatir] = await Promise.all([
    denemeVerisi(api, ben.id), api.defter({ ogrenci_id: ben.id }).catch(() => []), kazanimSozlugu(api), sinifDuzeyi(ctx), tytGrubu(api),
    id.startsWith("y:") ? [] : api.denemeOrtalamalari().catch(() => []), api.odevler().catch(() => []), api.odevOgrencileri({ ogrenci_id: ben.id }).catch(() => []),
  ]);
  const { kayitlar } = await sonucVerisi(api, { ogrenci_id: ben.id, denemeler: dv.denemeler, cevaplar: dv.cevaplar, odevler, odevSatir });
  const bilgi = await soruBilgileri(api, []);
  // Aynı denemenin ikizi (ör. kâğıdı da girilmiş) seriden düşmüş olabilir: karnesi yine açılsın
  const k = kayitlar.find(x => x.id === id) || sonucKayitlari({ odevler, odevSatir, sorular: bilgi }, { ogrenci_id: ben.id }).find(x => x.id === id);
  if (!k || k.net == null || k.b == null) return null;
  const neden = k.kaynak === "uygulama" ? odevAnalizi(defter, k.odev, k.satir) : k.kaynak === "kagit" ? denemeAnalizi(defter, k.deneme.id, k.cevap.cevaplar) : null;
  return karneKur({ k, kayitlar, o: ben, KZ, bilgi, grup: grupSunucudan(ort, k), neden, sinif,
    km: kazanimBasarisi(dv.denemeler, dv.cevaplar.filter(c => c.onayli), dv.ek), tytGrup: grup && (grup.ogrenci_idler || []).includes(ben.id) ? grup.ad || "Proje" : null });
}

// Karneyi kaba çizer. Dönüş: çizildi mi (false: o denemenin karnesi yok; çağıran eski görünümünü bırakır)
export async function karneKoy(kap, ctx, id, { soruSoru = true, ek = "" } = {}) {
  const K = await ogrenciKarnesi(ctx, id);
  if (!K || !ctx.gecerli()) return false;
  const analiz = K.kaynak === "yayin" ? "" : adres("deneme", K.kaynak === "uygulama" ? { odev: id.slice(2) } : { analiz: id.slice(2) });
  kap.innerHTML = karneHtml(K, { soruSoru, analiz, ek });
  jspdfYukle().catch(() => {}); // telefonda paylaş menüsü dokunuştan hemen sonra açılabilsin
  kap.querySelector("[data-karne-pdf]").onclick = async e => {
    const b = e.currentTarget; b.disabled = true; b.textContent = "Hazırlanıyor…";
    try { const { karneSayfalari, akitPdf, dosyaAdi } = await import("../lib/karnePdf.js"); await indir(akitPdf(karneSayfalari(K)), dosyaAdi("deneme-karnesi", K.ogrenci.ad, K.tarih)); }
    catch (err) { toast("PDF hazırlanamadı: " + (err.message || err), 5000); }
    b.disabled = false; b.textContent = "PDF indir";
  };
  return true;
}
