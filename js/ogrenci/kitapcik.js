// Kitapçık: tekrar zamanı gelenler (önerilen) / bu hafta / son 2 hafta (çözemedim) / aylık tekrar (anladım, sorular cevapsız; anahtar en sonda).
// lib/kitapcik.js ile önizleme + PDF indir + "Öğretmene soruldu olarak işaretle".
import { esc, bugun, gunEkle, dersAdi, trTarih } from "../core/util.js";
import { toast, bos } from "../core/ui.js";
import { sayfalariCiz, onizlemeler, pdfYap, indir, jspdfYukle } from "../lib/kitapcik.js";
import { kazanimSozlugu, kazanimAdi, tekrarHazir } from "./ortak.js";

const TIPLER = {
  tekrar: { ad: "Tekrar zamanı gelenler", aciklama: "\"Anladım\" dediğin ve 3, 10 ya da 30 günü dolan sorular, üzerinde cevap yok. Çöz, sonucu defterde işaretle.", suz: x => tekrarHazir(x), tekrar: true },
  hafta: { ad: "Bu haftanın soruları", aciklama: "Öğretmene sormak için: son 7 günde çözemediğin sorular.", suz: x => x.durum === "cozemedim" && x.olusturma.slice(0, 10) >= gunEkle(bugun(), -7) },
  iki: { ad: "Son 2 haftanın soruları", aciklama: "Öğretmen o hafta gelmediyse: son 14 günde çözemediğin sorular.", suz: x => x.durum === "cozemedim" && x.olusturma.slice(0, 10) >= gunEkle(bugun(), -14) },
  ay: { ad: "Aylık tekrar kitapçığı", aciklama: "Pekiştirme: \"anladım\" dediğin bütün sorular, üzerinde cevap yok.", suz: x => x.durum === "anladim", tekrar: true },
};
let K = null; // {tip, items, sayfalar, onizleme, isaretlendi, hazirlaniyor}

export async function kitapcikEkrani(el, params, ctx) {
  jspdfYukle().catch(() => {}); // PDF aracı şimdiden insin (indir düğmesi bekletmesin)
  const { api, ben } = ctx;
  const [defter, KZ, denemeler] = await Promise.all([api.defter({ ogrenci_id: ben.id }), kazanimSozlugu(api), api.denemeler()]);
  if (!ctx.gecerli()) return;
  const dm = Object.fromEntries(denemeler.map(d => [d.id, d]));
  if (K && K.oid !== ben.id) K = null;
  // Önerilen: tekrar zamanı gelen varsa o; yoksa çözemediklerin (bu hafta)
  const varsayilan = defter.some(TIPLER.tekrar.suz) ? "tekrar" : defter.some(TIPLER.hafta.suz) ? "hafta" : null;

  el.innerHTML = `<div class="panel">
    <h2>Kitapçık çıkar</h2>
    <p class="small muted">Defterindeki sorulardan yazdırılacak kitapçık: iki sütun soru, sonda cevap sayfası.</p>
    <div class="grid2 kitap-tipler">${Object.entries(TIPLER).map(([k, t]) => { const n = defter.filter(t.suz).length, oner = k === varsayilan; return `<div class="task kitap-tip${oner ? " onerilen" : ""}"><div class="t"><b>${t.ad}${oner ? ` <span class="pill g">Önerilen</span>` : ""}</b><span class="small muted">${t.aciklama}</span><span class="small"><b>${n}</b> soru</span></div><button class="btn sm${oner ? "" : " ghost"}" data-kit="${k}" ${n ? "" : "disabled"}>Kitapçığı hazırla</button></div>`; }).join("")}</div>
    <div id="kitap"></div>
  </div>`;

  const ciz = () => {
    const kap = el.querySelector("#kitap");
    if (!K) { kap.innerHTML = ""; return; }
    if (K.hazirlaniyor) { kap.innerHTML = bos("Kitapçık hazırlanıyor…"); return; }
    const t = TIPLER[K.tip], bekleyen = K.items.filter(x => x.durum === "cozemedim").length;
    kap.innerHTML = `<div class="bar"><h3>${esc(t.ad)} · ${K.items.length} soru · ${K.sayfalar.length} sayfa</h3><button class="btn" id="kindir">PDF olarak indir</button></div>
      <div class="pages">${K.onizleme.map((p, i) => `<img src="${p}" alt="Kitapçık sayfa ${i + 1}">`).join("")}</div>
      ${!t.tekrar ? (bekleyen ? `<div class="note"><b>Bu kitapçığı öğretmene götürecek misin?</b> İşaretlersen içindeki ${bekleyen} soru "Öğretmene soruldu" olur. <button class="btn sm" id="ksor">Öğretmene soruldu olarak işaretle</button></div>`
        : `<p class="small up">Bu kitapçıktaki sorular "Öğretmene soruldu" olarak işaretli. Anladıklarına defterden yeşil tık koy.</p>`)
        : `<div class="note">Kitapçığı çözdükten sonra <b>Soru defterim → Bugün tekrar</b> süzgecinde her soru için "Doğru çözdüm ✓" ya da "Yine yapamadım" de. <a href="#/defter?durum=tekrar">Deftere git</a></div>`}`;
    kap.querySelector("#kindir").onclick = async () => {
      try { await indir(pdfYap(K.sayfalar), `kitapcik-${K.tip}-${bugun()}.pdf`); toast("Kitapçık indirildi."); }
      catch (e) { toast(e.message || "PDF indirilemedi."); }
    };
    const ks = kap.querySelector("#ksor"); if (ks) ks.onclick = async () => {
      ks.disabled = true;
      try {
        let n = 0;
        for (const x of K.items) if (x.durum === "cozemedim") { Object.assign(x, await api.defterGuncelle(x.id, { durum: "soruldu" })); n++; }
        toast(`${n} soru "Öğretmene soruldu" olarak işaretlendi.`);
        kitapcikEkrani(el, params, ctx);
      } catch (e) { toast(e.message); ks.disabled = false; }
    };
  };

  el.querySelectorAll("[data-kit]").forEach(b => b.onclick = async () => {
    const tip = b.dataset.kit, items = defter.filter(TIPLER[tip].suz).sort((a, c) => (a.ders || "").localeCompare(c.ders || "") || (a.olusturma < c.olusturma ? -1 : 1));
    K = { oid: ben.id, tip, items, hazirlaniyor: true }; ciz();
    try {
      const sorular = await Promise.all(items.map(async x => {
        const d = x.deneme_id ? dm[x.deneme_id] : null, kz = KZ[x.kazanim_id];
        const kaynak = x.kaynak === "foto" ? (x.not || "fotoğraf") : x.kaynak === "odev" ? "Ödev sorusu" : (d ? d.ad : "Deneme") + " · soru " + x.no;
        return {
          gorsel: x.gorsel_yol ? await api.gorselUrl(x.gorsel_yol).catch(() => null) : null,
          ust: dersAdi(x.ders) + " · " + kazanimAdi(kz),
          yedek: kaynak + " (kâğıt kitapçıktan)",
          cevapSatiri: kaynak + "  —  doğru cevap: " + (x.dogru || "bilinmiyor"),
        };
      }));
      const sayfalar = await sayfalariCiz(sorular, { baslik: TIPLER[tip].ad, sagUst: ben.ad + " · " + trTarih(bugun()), cevapBasligi: TIPLER[tip].tekrar ? "Cevap anahtarı (çözdükten sonra bak)" : "Kaynaklar ve cevaplar (öğretmen için)" });
      Object.assign(K, { hazirlaniyor: false, sayfalar, onizleme: onizlemeler(sayfalar) });
    } catch (e) { K = null; toast("Kitapçık hazırlanamadı: " + e.message); }
    if (ctx.gecerli()) ciz();
  });
  ciz();
}
