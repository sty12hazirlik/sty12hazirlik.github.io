// Haftalık söz ve moral: bu haftanın sözü, günlük moral (1–5), rutin serisi ve bu haftaki etüt katılımı.
// Seri uygulamada tektir: günlük rutini tamamladığı ardışık günler (ogrenci/rutin.js seriHesapla).
// Hocanın yoklaması (günlük takip) seri değil, "etüt katılımı" olarak ayrı gösterilir.
import { esc, bugun, gunEkle, haftaBasi, trTarih, gunAdi, tarihten, sirala } from "../core/util.js";
import { toast, bos } from "../core/ui.js";
import { rutinDurumu } from "./rutin.js";

const YUZ = [null, ["😞", "Çok kötü"], ["😕", "Kötü"], ["😐", "İdare eder"], ["🙂", "İyi"], ["😄", "Çok iyi"]];

export async function moralEkrani(el, params, ctx) {
  const { api, ben } = ctx;
  const hafta = haftaBasi();
  const [sozler, moraller, gunluk, rutin] = await Promise.all([
    api.soz({ ogrenci_id: ben.id }), api.moral({ ogrenci_id: ben.id, aralik: [gunEkle(bugun(), -13), bugun()] }), api.gunluk({ ogrenci_id: ben.id, aralik: [hafta, bugun()] }),
    rutinDurumu(api, ben.id).catch(() => null),
  ]);
  if (!ctx.gecerli()) return;
  const yeniden = () => moralEkrani(el, params, ctx);
  const bu = sozler.find(s => s.hafta === hafta);
  const gecmis = sirala(sozler.filter(s => s.hafta < hafta), "hafta", true).slice(0, 6);
  const bugunMoral = moraller.find(m => m.tarih === bugun());
  const seri = rutin ? rutin.seri : 0;
  const son7 = Array.from({ length: 14 }, (_, i) => gunEkle(bugun(), i - 13));
  const mm = Object.fromEntries(moraller.map(m => [m.tarih, m]));
  const bu7 = gunluk.filter(g => g.tarih >= hafta);

  el.innerHTML = `
    <div class="panel"><div class="bar"><h2>Bu haftanın sözü</h2><span class="small muted">${trTarih(hafta)} haftası</span></div>
      ${bu && bu.hedef_metin ? `<div class="soz"><span class="tirnak">“</span>${esc(bu.hedef_metin)}</div>` : `<p class="small muted">Bu hafta kendine bir söz ver: küçük, ölçülebilir bir hedef. Örn. "Her akşam 15 AYT sorusu".</p>`}
      ${bu && bu.tutuldu != null ? `<p>${bu.tutuldu ? "Bu sözü tuttun ✓" : "Bu söz tutulamadı."}</p>` : `
      <form id="sozForm" class="row-gap"><input type="text" name="s" maxlength="120" placeholder="Bu haftaki sözüm…" value="${esc(bu ? bu.hedef_metin : "")}" aria-label="Bu haftaki sözüm" class="genis"><button class="btn sm">${bu && bu.hedef_metin ? "Güncelle" : "Söz ver"}</button></form>`}
      ${gecmis.length ? `<h3>Önceki haftalar</h3><div class="tasks">${gecmis.map(s => `<div class="task"><div class="t"><span>${esc(s.hedef_metin || "—")}</span><span class="small muted">${trTarih(s.hafta)} haftası</span></div><span class="pill ${s.tutuldu === true ? "g" : s.tutuldu === false ? "b" : "n"}">${s.tutuldu === true ? "Tuttu ✓" : s.tutuldu === false ? "Tutamadı" : "Bakılmadı"}</span></div>`).join("")}</div>` : ""}
    </div>
    <div class="panel"><h2>Bugün nasılsın?</h2>
      <div class="moral-sec" role="group" aria-label="Bugünkü moralim">${[1, 2, 3, 4, 5].map(p => `<button class="moral-btn" data-puan="${p}" aria-pressed="${bugunMoral && bugunMoral.puan === p}"><span class="e">${YUZ[p][0]}</span><span class="small">${YUZ[p][1]}</span></button>`).join("")}</div>
      <input type="text" id="moralNot" maxlength="140" placeholder="İstersen bir not yaz (sadece hocan görür)" value="${esc(bugunMoral ? bugunMoral.not || "" : "")}" aria-label="Moral notu" class="genis">
      <div><h3>Son 2 hafta</h3><div class="moral-serit">${son7.map(t => { const m = mm[t]; return `<span title="${gunAdi(t)} ${trTarih(t)}${m ? ": " + YUZ[m.puan][1] : ""}"><b>${m ? YUZ[m.puan][0] : "·"}</b><small>${tarihten(t).getDate()}</small></span>`; }).join("")}</div></div>
    </div>
    <div class="panel"><h2>Rutin serim</h2>
      <div class="seri"><span class="ates">🔥</span><span><b class="big">${seri}</b> gün üst üste</span></div>
      <p class="small muted">Günlük rutinini${rutin && rutin.kalemler.length ? " (" + rutin.kalemler.map(k => k.hedef + " " + esc(k.ad.toLocaleLowerCase("tr"))).join(", ") + ")" : ""} tamamladığın ardışık günler; uygulamadaki testler de sayılır. Hafta sonu ve bugün seriyi bozmaz.</p>
      <h3>Bu hafta etüt katılımın</h3>
      <p class="small muted">Hocanın yoklamasından.</p>
      ${bu7.length ? `<div class="kv">${bu7.map(g => `<span>${gunAdi(g.tarih)}</span><span>${[g.sabah && "sabah", g.ogle && "öğle", g.etut && "etüt"].filter(Boolean).join(" · ") || "—"}${g.soru_sayisi ? " · " + g.soru_sayisi + " soru" : ""}</span>`).join("")}</div>` : bos("Bu hafta henüz günlük takip girilmedi.")}
    </div>`;

  const sf = el.querySelector("#sozForm");
  if (sf) sf.onsubmit = async e => {
    e.preventDefault();
    const metin = sf.s.value.trim(); if (!metin) { toast("Önce sözünü yaz."); return; }
    try { await api.sozKaydet({ ogrenci_id: ben.id, hafta, hedef_metin: metin, tutuldu: null }); toast("Sözün kaydedildi. Kolay gelsin!"); yeniden(); }
    catch (err) { toast(err.message); }
  };
  el.querySelectorAll("[data-puan]").forEach(b => b.onclick = async () => {
    try { await api.moralKaydet({ ogrenci_id: ben.id, tarih: bugun(), puan: Number(b.dataset.puan), not: el.querySelector("#moralNot").value.trim() }); toast("Kaydedildi. Teşekkürler!"); yeniden(); }
    catch (err) { toast(err.message); }
  });
  el.querySelector("#moralNot").onchange = async e => {
    if (!bugunMoral) return; // önce yüz seçilsin
    try { await api.moralKaydet(Object.assign({}, bugunMoral, { not: e.target.value.trim() })); toast("Not kaydedildi."); } catch (err) { toast(err.message); }
  };
}
