// Hatalı soru bildirimi (öğrenci): soru çözerken küçük "Hata var" düğmesi → kısa seçenekler.
// Kullanım (soru çözme ekranı):
//   html += hataliDugmesi(soru);          // her sorunun altına
//   hataliBagla(kokEl, ctx);              // çizdikten sonra; ctx = {api, ben}
// Bir öğrenci bir soruyu bir kez bildirir; bildirilmiş sorunun düğmesi "Bildirildi" olur.
// Hoca tarafı: ../hoca/hatali.js. Tablo: soru_bildirim (migration 0017).
import { esc } from "../core/util.js";
import { pencere, toast } from "../core/ui.js";

export const HATA_NEDENLERI = {
  anahtar: "Cevap anahtarı yanlış",
  eksik: "Soru/şık eksik veya kesik",
  resim: "Resim okunmuyor",
  baska: "Başka",
};

// Öğrencinin daha önce bildirdiği sorular (oturum boyunca bir kez okunur)
let _bildirdiklerim = null;
function bildirdiklerim(api) {
  if (!_bildirdiklerim) {
    _bildirdiklerim = api.soruBildirimleri()
      .then(l => new Set(l.map(b => b.soru_id)))
      .catch(() => { _bildirdiklerim = null; return new Set(); });
  }
  return _bildirdiklerim;
}

const dugmeIc = bildirildi => bildirildi ? "✓ Bildirildi" : "⚑ Hata var";

// Küçük düğme (HTML). soru: {id} ya da soru_id
export function hataliDugmesi(soru) {
  const id = soru && typeof soru === "object" ? soru.id : soru;
  if (!id) return "";
  return `<button type="button" class="chip" data-hatali="${esc(id)}" aria-label="Bu soruda hata var: hocana bildir" title="Bu soruda hata var">${dugmeIc(false)}</button>`;
}

// kok içindeki [data-hatali] düğmelerini bağlar. Yalnız öğrencide çalışır (hoca/mesulde düğmeler gizlenir).
export function hataliBagla(kok, ctx) {
  const { api, ben } = ctx || {};
  const dugmeler = [...kok.querySelectorAll("[data-hatali]")];
  if (!dugmeler.length) return;
  if (!api || !api.soruBildir || (ben && ben.rol !== "ogrenci")) { dugmeler.forEach(b => { b.hidden = true; }); return; }
  const isaretle = b => { b.textContent = dugmeIc(true); b.disabled = true; b.setAttribute("aria-pressed", "true"); };
  bildirdiklerim(api).then(set => dugmeler.forEach(b => { if (set.has(b.dataset.hatali)) isaretle(b); }));
  dugmeler.forEach(b => {
    b.onclick = e => { e.preventDefault(); e.stopPropagation(); if (!b.disabled) bildirPenceresi(b.dataset.hatali, api, () => isaretle(b)); };
  });
}

function bildirPenceresi(soru_id, api, bitti) {
  pencere(`<h3>Bu soruda ne sorun var?</h3>
    <div class="chips" role="group" aria-label="Sorun">${Object.entries(HATA_NEDENLERI).map(([k, ad]) =>
      `<button type="button" class="chip" data-neden="${k}" aria-pressed="false">${esc(ad)}</button>`).join("")}</div>
    <label class="f ust-12">Kısa not (isteğe bağlı)
      <textarea maxlength="300" rows="2" style="min-height:56px" placeholder="Örn: doğru cevap bence C"></textarea></label>
    <div class="row-gap sona ust-12">
      <button type="button" class="btn ghost" data-vazgec>Vazgeç</button>
      <button type="button" class="btn" data-gonder disabled>Gönder</button></div>`,
  (el, kapat) => {
    let neden = null;
    const gonder = el.querySelector("[data-gonder]");
    el.querySelectorAll("[data-neden]").forEach(c => c.onclick = () => {
      neden = c.dataset.neden;
      el.querySelectorAll("[data-neden]").forEach(x => x.setAttribute("aria-pressed", String(x === c)));
      gonder.disabled = false;
    });
    el.querySelector("[data-vazgec]").onclick = kapat;
    gonder.onclick = async () => {
      if (!neden) return;
      gonder.disabled = true;
      try {
        await api.soruBildir({ soru_id, neden, not: el.querySelector("textarea").value.trim() || null });
        (await bildirdiklerim(api)).add(soru_id);
        kapat(); bitti(); toast("Teşekkürler, hocana iletildi.");
      } catch (e) {
        if (/zaten/i.test(e.message || "")) { (await bildirdiklerim(api)).add(soru_id); kapat(); bitti(); toast("Bu soruyu zaten bildirmiştin."); return; }
        gonder.disabled = false; toast(e.message || "Gönderilemedi.");
      }
    };
  });
}
