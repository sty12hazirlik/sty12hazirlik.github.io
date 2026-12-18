// Hazır denemeler: yalnız 12. sınıf hesabı. Yayınevlerinin konu denemeleri ve yaprak testleri (hoca yükler, 0022),
// kitaptaki sırayla. Öğrenci istediğini kendisi açar (api.hazirDenemeBaslat, migration 0023): bir odev satırı olur
// (tur 'deneme', plan.tur 'serbest', plan.hazir = deneme id). Çözme, süre, teslim, deftere düşme Ödevler'deki gibi.
// 10. ve 11. sınıfa hazır denemeyi hoca verir; bu sayfa onlarda kapalı.
import { esc, f1, trTarih, dersAdi } from "../core/util.js";
import { toast, onayla, pill } from "../core/ui.js";
import { yonlen, adres } from "../core/router.js";
import { eskiProgram } from "../core/hedef.js";

const net = x => (Number(x.dogru) || 0) - (Number(x.yanlis) || 0) / 4;
const SECIM = "12h-hazir-secim";

export async function hazirEkrani(el, params, ctx) {
  const { api, ben } = ctx;
  if (!eskiProgram(ben)) { el.innerHTML = `<div class="panel"><p class="muted">Bu sayfa yalnız 12. sınıf hesabında açık.</p></div>`; return; }
  const [denemeler, liste] = await Promise.all([
    api.hazirDenemeler().catch(() => null),
    api.serbestCalismalar({ ogrenci_id: ben.id }).catch(() => []),
  ]);
  if (!ctx.gecerli()) return;
  if (!denemeler) { el.innerHTML = `<div class="sayfa-baslik"><h1>Hazır denemeler</h1></div><div class="panel"><p class="muted">Liste açılamadı. İnternetini kontrol et.</p></div>`; return; }
  const A = Object.fromEntries(liste.filter(x => x.hazir).map(x => [x.hazir, x]));
  const kitaplar = [];
  for (const d of denemeler) {
    let k = kitaplar.find(x => x.kod === d.kitap_kod);
    if (!k) kitaplar.push(k = { kod: d.kitap_kod, ad: `${d.yayin} · ${d.kitap}`, dersler: new Set(), l: [] });
    k.l.push(d); k.dersler.add(d.ders);
  }
  let secim = {}; try { secim = JSON.parse(sessionStorage.getItem(SECIM) || "{}"); } catch { /* yok */ }
  const yarim = liste.filter(x => x.hazir && !x.teslim);
  const biten = liste.filter(x => x.hazir && x.teslim);

  const satir = d => {
    const x = A[d.id], n = (d.soru_idler || []).length;
    const dugme = x && x.teslim ? `<a class="btn ghost sm" href="${adres("odev", { id: x.odev_id })}" title="${esc(trTarih(x.teslim))}">✓ ${f1(net(x))} net</a>`
      : x ? `<a class="btn sm" href="${adres("odev", { id: x.odev_id })}">Devam et</a>`
      : n ? `<button class="btn ghost sm" data-id="${esc(d.id)}">Başla</button>` : pill("Kâğıtta", "a");
    return `<tr><td>${d.sira}</td><td><b>${esc(d.ad)}</b><div class="small muted">${esc(dersAdi(d.ders))} · ${n} soru${d.sure_dk ? ` · ${d.sure_dk} dk` : ""}${d.aciklama ? ` · ${esc(d.aciklama)}` : ""}</div></td><td>${dugme}</td></tr>`;
  };
  const ciz = () => {
    const k = kitaplar.find(x => x.kod === secim.kitap) || kitaplar[0];
    el.innerHTML = `<div class="sayfa-baslik"><h1>Hazır denemeler</h1></div>
      <div class="result"><span class="big">${biten.length} deneme çözdün</span>
        ${yarim.length ? `<a class="btn" href="${adres("odev", { id: yarim[0].odev_id })}">Yarım kalan: ${esc(yarim[0].ad)} → Devam et</a>` : ""}
      </div>
      <div class="panel">
        <p class="small">Yayınevi denemeleri ve yaprak testleri, kitaptaki sırayla. Süre “Başla”yla başlar, bitince kendiliğinden teslim edilir.
          Yanlış ve boşların kazanımıyla soru defterine düşer.</p>
        ${kitaplar.length ? `<label class="small">Kitap <select id="hzKitap">${kitaplar.map(x => `<option value="${esc(x.kod)}"${x === k ? " selected" : ""}>${esc(x.ad)} (${x.l.length})</option>`).join("")}</select></label>` : `<p class="muted">Henüz hazır deneme yok.</p>`}
      </div>
      ${k ? `<div class="panel"><div class="bar"><h2>${esc(k.ad)}</h2><span class="pill">${[...k.dersler].map(dersAdi).map(esc).join(", ")}</span></div>
        <div class="scroll"><table><thead><tr><th>#</th><th>Deneme</th><th></th></tr></thead><tbody>${k.l.map(satir).join("")}</tbody></table></div></div>` : ""}`;
    const s = el.querySelector("#hzKitap");
    if (s) s.onchange = () => { secim.kitap = s.value; sessionStorage.setItem(SECIM, JSON.stringify(secim)); ciz(); };
    el.querySelectorAll("[data-id]").forEach(b => b.onclick = async () => {
      const d = denemeler.find(x => x.id === b.dataset.id); if (!d) return;
      if (!navigator.onLine) { toast("Denemeyi açmak için internet gerekir. Açtıktan sonra internetsiz çözebilirsin.", 4500); return; }
      if (!await onayla(`“${d.ad}” açılsın mı? ${(d.soru_idler || []).length} soru${d.sure_dk ? `, ${d.sure_dk} dakika` : ""}. Süre, “Başla”ya basınca başlar.`, "Aç", "Vazgeç")) return;
      b.disabled = true;
      try {
        const id = await api.hazirDenemeBaslat(d.id);
        if (ctx.gecerli()) yonlen("odev", { id: typeof id === "object" && id ? id.id || id : id });
      } catch (e) { toast(e.message || "Deneme açılamadı.", 4500); b.disabled = false; }
    });
  };
  ciz();
}
