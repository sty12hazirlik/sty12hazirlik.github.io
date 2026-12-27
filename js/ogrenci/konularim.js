// Konularım: öğrencinin bütün sonuçlarından (ödevler, uygulamada ve kâğıtta çözdüğü denemeler) konu ve kazanım
// başarısı tek tabloda; en zayıf konu en üstte. Hesap hocanın Konular sayfasıyla aynı (core/konuBasari.js).
import { esc, dersAdi, NEDENLER } from "../core/util.js";
import { $, $$, cubuklar, bos } from "../core/ui.js";
import { sonucKalemleri, soruKazanimlari, konuBasari, konuListesi } from "../core/konuBasari.js";
import { kazanimSozlugu, denemeVerisi } from "./ortak.js";
import { ogrenciGelisimi, gelisimPaneli } from "../core/gelisim.js";

const secenekler = (l, s) => l.map(([v, a]) => `<option value="${esc(v)}" ${v === s ? "selected" : ""}>${esc(a)}</option>`).join("");
const S = { kaynak: "hepsi", ders: "", hepsi: false };
const KAYNAKLAR = [["hepsi", "Hepsi"], ["deneme", "Denemeler"], ["odev", "Ödevler"]];

export async function konularimEkrani(el, params, ctx) {
  const { api, ben } = ctx;
  const [odevler, satirlar, dv, KZ, defter] = await Promise.all([api.odevler(), api.odevOgrencileri({ ogrenci_id: ben.id }), denemeVerisi(api, ben.id), kazanimSozlugu(api), api.defter({ ogrenci_id: ben.id }).catch(() => [])]);
  const soruKaz = await soruKazanimlari(api, satirlar);
  // Konularda gelişim: ortalamalar sunucudan (0034); alınamazsa kutular çıkmaz
  const kg = await ogrenciGelisimi(api, ben, { odevler, satirlar, denemeler: dv.denemeler, cevaplar: dv.cevaplar, KZ });
  if (!ctx.gecerli()) return;
  const gelisim = kg ? gelisimPaneli(kg, { sen: true }) : "";
  // Yanlışlarımın nedenleri (Karnem'den taşındı): soru defterinde seçilen "Neden?"
  const ned = Object.fromEntries(Object.keys(NEDENLER).map(n => [n, 0]));
  for (const f of defter) if (f.neden && ned[f.neden] != null) ned[f.neden]++;
  const nmax = Math.max(1, ...Object.values(ned)), nToplam = Object.values(ned).reduce((a, b) => a + b, 0);
  const nedenPanel = `<div class="panel"><h2>Yanlışlarımın nedenleri</h2>
    ${nToplam ? cubuklar(Object.entries(NEDENLER).map(([k, ad]) => ({ ad, deger: ned[k] / nmax, metin: String(ned[k]), renk: k === "bilgi" ? "var(--bad)" : k === "yorum" ? "var(--warm)" : "var(--accent)" })))
      + `<p class="small muted">Soru defterinde her soruya "Neden?" seçtikçe bu çubuklar dolar.</p>` : bos("Henüz neden seçilmemiş. Soru defterinde yanlışlarına neden seç.")}</div>`;
  const ciz = () => {
    const kalem = sonucKalemleri({ odevler, satirlar, soruKaz, denemeler: dv.denemeler, cevaplar: dv.cevaplar, kaynak: S.kaynak, ogrenci: ben.id });
    const dersler = [...new Set(kalem.map(x => KZ[x.kazanim_id] && KZ[x.kazanim_id].ders).filter(Boolean))];
    if (S.ders && !dersler.includes(S.ders)) S.ders = "";
    const secili = S.ders ? kalem.filter(x => KZ[x.kazanim_id] && KZ[x.kazanim_id].ders === S.ders) : kalem;
    el.innerHTML = `<div class="sayfa-baslik"><h1>Konularım</h1></div>
      ${gelisim}
      <h2 class="bolum-bas">Bütün konular</h2>
      <div class="chips" role="group" aria-label="Hangi sonuçlar">${KAYNAKLAR.map(([k, a]) => `<button type="button" class="chip" data-kaynak="${k}" aria-pressed="${S.kaynak === k}">${a}</button>`).join("")}</div>
      <div class="panel">
        ${dersler.length > 1 ? `<div class="filters"><label class="f">Ders<select id="kDers"><option value="">Bütün dersler</option>${secenekler(dersler.map(d => [d, dersAdi(d)]), S.ders)}</select></label></div>` : ""}
        <p class="small muted">${esc(S.kaynak === "odev" ? "Ödevlerinden" : S.kaynak === "deneme" ? "Denemelerinden" : "Ödevlerinden ve denemelerinden")} ${secili.length} cevap. En zayıf konun en üstte; altında kazanımları. Yeşil %70 ve üstü, kırmızı %50'nin altı.</p>
        ${konuListesi(konuBasari(secili, KZ), { hepsi: S.hepsi, dersGoster: !S.ders })}
      </div>
      ${nedenPanel}`;
    $$("[data-kaynak]", el).forEach(b => b.onclick = () => { S.kaynak = b.dataset.kaynak; ciz(); });
    const d = $("#kDers", el); if (d) d.onchange = e => { S.ders = e.target.value; ciz(); };
    const h = $("[data-konu-hepsi]", el); if (h) h.onclick = () => { S.hepsi = !S.hepsi; ciz(); };
  };
  ciz();
}
