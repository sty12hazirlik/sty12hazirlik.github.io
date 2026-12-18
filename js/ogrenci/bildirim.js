// Bildirimler: hocanın duyuruları; dokununca okundu olur.
import { esc, trTarih } from "../core/util.js";
import { toast, bos } from "../core/ui.js";
import { bildirimAyari, bildirimAyariBagla } from "../core/bildirim.js";

export async function bildirimEkrani(el, params, ctx) {
  const { api } = ctx;
  const liste = await api.bildirimler();
  if (!ctx.gecerli()) return;
  const okunmayan = liste.filter(b => !b.okundu);
  el.innerHTML = `<div class="panel"><div class="bar"><h2>Bildirimler</h2>${okunmayan.length ? `<button class="btn ghost sm" id="hepsi">Hepsini okundu yap</button>` : ""}</div>
    ${bildirimAyari(ctx)}
    ${liste.length ? `<div class="bildirimler">${liste.map(b => `<button class="bildirim ${b.okundu ? "" : "yeni"}" data-id="${esc(b.id)}" aria-label="${esc(b.baslik)}${b.okundu ? "" : ", okunmadı"}">
      <span class="bar"><b>${b.okundu ? "" : "● "}${esc(b.baslik)}</b><span class="small muted">${trTarih(b.tarih)}</span></span>
      <span class="small">${esc(b.metin)}</span></button>`).join("")}</div>` : bos("Henüz bildirim yok.")}
  </div>`;
  bildirimAyariBagla(el, ctx);
  el.querySelectorAll(".bildirim.yeni").forEach(b => b.onclick = async () => {
    try { await api.bildirimOkundu(b.dataset.id); b.classList.remove("yeni"); const ad = b.querySelector("b"); ad.textContent = ad.textContent.replace(/^● /, ""); }
    catch (e) { toast(e.message); }
  });
  const h = el.querySelector("#hepsi"); if (h) h.onclick = async () => {
    try { for (const b of okunmayan) await api.bildirimOkundu(b.id); toast("Hepsi okundu."); bildirimEkrani(el, params, ctx); } catch (e) { toast(e.message); }
  };
}
