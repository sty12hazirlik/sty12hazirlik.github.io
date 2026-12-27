// Konu anketi, öğrenci tarafı: hocanın sorduğu konular okulda bitti mi? (hoca/anket.js, migration 0033)
// Her konu için iki düğme: "Bitti" / "Bitmedi". Öğrenci yalnız kendi alanının derslerini görür. Anket açıkken değiştirebilir.
import { esc, dersAdi, trTarih } from "../core/util.js";
import { toast, bos, $, $$ } from "../core/ui.js";

// Öğrencinin alanı bu dersi kapsıyor mu (SAY: fen, EA: edebiyat-tarih-coğrafya; matematik ve diğer dersler herkese). hoca/yol.js AYT_DERS ile aynı.
const AYT_DERS = { SAY: ["mat", "geo", "fiz", "kim", "bio"], EA: ["mat", "geo", "edb", "tar", "cog"] };
export const maddeOgrenciye = (m, o) => {
  const say = AYT_DERS.SAY.includes(m.ders), ea = AYT_DERS.EA.includes(m.ders);
  if (!say && !ea) return true;
  if (!o || !AYT_DERS[o.alan]) return true;
  return AYT_DERS[o.alan].includes(m.ders);
};

const DERS_SIRA = ["tr", "edb", "mat", "geo", "fiz", "kim", "bio", "tar", "cog", "fel", "din"];
const dersSira = d => { const i = DERS_SIRA.indexOf(d); return i < 0 ? 99 : i; };

// Bugün ekranı için: açık ve doldurulmamış anketler (tablo yoksa boş liste)
export async function bekleyenAnketler(api, o) {
  try {
    const [l, c] = await Promise.all([api.konuAnketleri(), api.konuAnketCevaplari({ ogrenci_id: o.id })]);
    const dolu = new Set(c.map(x => x.anket_id));
    return l.filter(a => a.durum === "acik" && !dolu.has(a.id));
  } catch { return []; }
}

export async function anketEkrani(el, params, ctx) {
  const { api, ben: o } = ctx;
  let anketler, cevaplar;
  try { [anketler, cevaplar] = await Promise.all([api.konuAnketleri(), api.konuAnketCevaplari({ ogrenci_id: o.id })]); }
  catch { el.innerHTML = `<div class="sayfa-baslik"><h1>Konu anketi</h1></div><div class="panel">${bos("Anket şu an açılamıyor.")}</div>`; return; }
  if (ctx.gecerli && !ctx.gecerli()) return;
  const a = anketler.find(x => x.id === params.id) || anketler.find(x => x.durum === "acik" && !cevaplar.some(c => c.anket_id === x.id)) || anketler[0];
  if (!a) { el.innerHTML = `<div class="sayfa-baslik"><h1>Konu anketi</h1></div><div class="panel">${bos("Hocanın açtığı bir anket yok.")}</div>`; return; }
  const eski = cevaplar.find(c => c.anket_id === a.id);
  const C = { ...((eski && eski.cevaplar) || {}) };
  let yazili = (eski && eski.yazili) || "";
  const maddeler = (a.maddeler || []).filter(m => maddeOgrenciye(m, o));
  const dersler = [...new Set(maddeler.map(m => m.ders))].sort((x, y) => dersSira(x) - dersSira(y));
  const acik = a.durum === "acik";
  const digerleri = anketler.filter(x => x.id !== a.id);

  const ciz = () => {
    const isaretli = maddeler.filter(m => C[m.id]).length;
    el.innerHTML = `<div class="sayfa-baslik"><h1>${esc(a.ad)}</h1></div>
      <div class="panel"><p class="small">Okulda hangi konular <b>bitti</b>? Her konuya bir kez dokun. Hocan buna göre ödev verecek.</p>
        ${eski ? `<p class="small muted">Gönderdin${eski.guncelleme ? " · " + esc(trTarih(eski.guncelleme.slice(0, 10))) : ""}.${acik ? " Değiştirip yeniden gönderebilirsin." : ""}</p>` : ""}
        ${acik ? "" : `<p class="small muted">Anket kapandı; yalnız görebilirsin.</p>`}</div>
      ${dersler.map(d => `<div class="panel"><h2>${esc(dersAdi(d))}</h2><div class="tasks">${maddeler.filter(m => m.ders === d).map(m => `
        <div class="task ka-madde"><div class="t"><b>${esc(m.ad)}</b></div>
          <div class="chips" role="group" aria-label="${esc(m.ad)}">
            <button type="button" class="chip ka-bitti" data-m="${esc(m.id)}" data-c="bitti" aria-pressed="${C[m.id] === "bitti"}" ${acik ? "" : "disabled"}>Bitti</button>
            <button type="button" class="chip ka-bitmedi" data-m="${esc(m.id)}" data-c="bitmedi" aria-pressed="${C[m.id] === "bitmedi"}" ${acik ? "" : "disabled"}>Bitmedi</button></div></div>`).join("")}</div></div>`).join("")}
      ${acik ? `<div class="panel"><label class="f">Okulda bu yazılının tarihi (biliyorsan)<input type="date" id="kaYazili" value="${esc(yazili)}"></label>
        <div class="row-gap sona yapiskan-alt"><span class="small muted">${isaretli}/${maddeler.length} konu</span><button class="btn" id="kaGonder">${eski ? "Yeniden gönder" : "Gönder"}</button></div></div>` : ""}
      ${digerleri.length ? `<p class="small muted">Diğer anketler: ${digerleri.map(x => `<a href="#/anket?id=${encodeURIComponent(x.id)}">${esc(x.ad)}</a>`).join(" · ")}</p>` : ""}`;
    $$("[data-m]", el).forEach(b => b.onclick = () => {
      C[b.dataset.m] = b.dataset.c;
      const kardes = $$(`[data-m="${CSS.escape(b.dataset.m)}"]`, el);
      kardes.forEach(x => x.setAttribute("aria-pressed", String(x === b)));
      const say = el.querySelector(".yapiskan-alt .small"); if (say) say.textContent = `${maddeler.filter(m => C[m.id]).length}/${maddeler.length} konu`;
    });
    const yz = $("#kaYazili", el); if (yz) yz.onchange = e => { yazili = e.target.value; };
    const g = $("#kaGonder", el); if (g) g.onclick = async () => {
      const bos_ = maddeler.filter(m => !C[m.id]);
      if (bos_.length) { toast(`${bos_.length} konu işaretlenmedi: ${bos_[0].ad}${bos_.length > 1 ? "…" : ""}`); const ilk = el.querySelector(`[data-m="${CSS.escape(bos_[0].id)}"]`); if (ilk) ilk.scrollIntoView({ block: "center" }); return; }
      g.disabled = true;
      try {
        const cev = Object.fromEntries(maddeler.map(m => [m.id, C[m.id]]));
        await api.konuAnketCevapKaydet({ anket_id: a.id, ogrenci_id: o.id, cevaplar: cev, yazili: yazili || null });
        toast("Gönderildi. Teşekkürler!");
        location.hash = "#/bugun";
      } catch (err) { toast(err.message); g.disabled = false; }
    };
  };
  ciz();
}
