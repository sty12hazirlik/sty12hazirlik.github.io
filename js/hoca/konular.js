// Konular: denemelerin ve ödevlerin konu ve kazanım analizi tek sayfada (hoca, 20 Aralık: "her ikisinin kazanım ve
// konu analizleri bir olması lazım"). Hesap core/konuBasari.js sonucKalemleri: ödev teslimleri + uygulamada açılan
// denemeler (KTS dahil) + kâğıt denemeler. Üstten kaynak (hepsi / denemeler / ödevler), öğrenci ve ders seçilir.
import { esc, dersAdi } from "../core/util.js";
import { $, $$ } from "../core/ui.js";
import { hocaOdevleri } from "../lib/serbest.js";
import { sonucKalemleri, soruKazanimlari, konuBasari, konuListesi } from "../core/konuBasari.js";
import { sinifVerisi, sayfaBaslik, ogrenciSecenekleri, secenekler } from "./ortak.js";

const S = { kaynak: "hepsi", ogr: "", ders: "", hepsi: false };
const KAYNAKLAR = [["hepsi", "Hepsi"], ["deneme", "Denemeler"], ["odev", "Ödevler"]];
let ONB = null; // {t, veri}: aynı oturumda süzgeç değişince yeniden okunmaz (2 dakika)

async function veri(api) {
  if (ONB && Date.now() - ONB.t < 120000) return ONB.veri;
  const [V, odevler, satirlar, kaz] = await Promise.all([sinifVerisi(api, ["denemeler", "cevaplar"]), api.odevler().then(hocaOdevleri), api.odevOgrencileri({}), api.kazanimlar({})]);
  const soruKaz = await soruKazanimlari(api, satirlar);
  const v = { V, odevler, satirlar, soruKaz, KZ: Object.fromEntries(kaz.map(k => [k.id, k])) };
  ONB = { t: Date.now(), veri: v };
  return v;
}

export async function konularEkrani(el, params, ctx) {
  const { api } = ctx;
  if (params.ogrenci) { S.ogr = params.ogrenci; }
  const { V, odevler, satirlar, soruKaz, KZ } = await veri(api);
  if (!ctx.gecerli()) return;
  const kalem = sonucKalemleri({ odevler, satirlar, soruKaz, denemeler: V.denemeler, cevaplar: V.cevaplar, kaynak: S.kaynak, ogrenci: S.ogr || null });
  const dersler = [...new Set(kalem.map(x => KZ[x.kazanim_id] && KZ[x.kazanim_id].ders).filter(Boolean))];
  if (S.ders && !dersler.includes(S.ders)) S.ders = "";
  const secili = S.ders ? kalem.filter(x => KZ[x.kazanim_id] && KZ[x.kazanim_id].ders === S.ders) : kalem;
  const gruplar = konuBasari(secili, KZ);
  const tek = S.ogr ? V.ogrenciler.find(o => o.id === S.ogr) : null;
  const say = t => kalem.filter(x => x.tur === t).length;
  el.innerHTML = sayfaBaslik("Konu ve kazanım") + `
    <div class="chips" role="group" aria-label="Hangi sonuçlar">${KAYNAKLAR.map(([k, a]) => `<button type="button" class="chip" data-kaynak="${k}" aria-pressed="${S.kaynak === k}">${a}</button>`).join("")}</div>
    <div class="panel">
      <div class="filters">
        <label class="f">Öğrenci<select id="kOgr">${ogrenciSecenekleri(V.ogrenciler, S.ogr, "Bütün sınıf")}</select></label>
        <label class="f">Ders<select id="kDers"><option value="">Bütün dersler</option>${secenekler(dersler.map(d => [d, dersAdi(d)]), S.ders)}</select></label>
      </div>
      <p class="small muted">${tek ? esc(tek.ad) + " için" : "Bütün sınıf"} · ${S.kaynak === "odev" ? "ödevler" : S.kaynak === "deneme" ? "denemeler (uygulama, kâğıt, KTS)" : "ödevler ve denemeler"} · ${secili.length} cevap${S.kaynak === "hepsi" ? ` (deneme ${say("deneme")}, ödev ${say("odev")})` : ""}. En zayıf konu en üstte; kazanımlar altında. Yeşil %70 ve üstü, kırmızı %50'nin altı.</p>
      ${konuListesi(gruplar, { hepsi: S.hepsi, dersGoster: !S.ders })}
    </div>`;
  const yeniden = () => konularEkrani(el, {}, ctx);
  $$("[data-kaynak]", el).forEach(b => b.onclick = () => { S.kaynak = b.dataset.kaynak; yeniden(); });
  $("#kOgr", el).onchange = e => { S.ogr = e.target.value; yeniden(); };
  $("#kDers", el).onchange = e => { S.ders = e.target.value; yeniden(); };
  const h = $("[data-konu-hepsi]", el); if (h) h.onclick = () => { S.hepsi = !S.hepsi; yeniden(); };
}
