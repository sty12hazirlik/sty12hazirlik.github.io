// Çıkmış sınavlar: yalnız 12. sınıf hesabı (eski programla YKS 2027). ÖSYM'nin 2018–2026 sınavları yıl yıl,
// tam ve süreli deneme olarak çözülür: TYT (165 dk) ve öğrencinin alanının AYT'si (180 dk).
// Deneme sunucuda açılır (api.cikmisDenemeBaslat, migration 0021); bir odev satırıdır (tur 'deneme', plan.tur 'serbest',
// plan.cikmis 'TYT-2024'). Çözme, süre, teslim, deftere düşme, deneme analizi ve karne serisi Ödevler'deki gibi işler.
import { esc, f1, trTarih } from "../core/util.js";
import { toast, onayla, pill } from "../core/ui.js";
import { yonlen, adres } from "../core/router.js";
import { yksyeKalanGun, eskiProgram } from "../core/hedef.js";

export const CIKMIS_YILLAR = [2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026];
const net = x => (Number(x.dogru) || 0) - (Number(x.yanlis) || 0) / 4;

export async function cikmisEkrani(el, params, ctx) {
  const { api, ben } = ctx;
  if (!eskiProgram(ben)) { el.innerHTML = `<div class="panel"><p class="muted">Bu sayfa yalnız 12. sınıf hesabında açık.</p></div>`; return; }
  const liste = await api.serbestCalismalar({ ogrenci_id: ben.id }).catch(() => []);
  if (!ctx.gecerli()) return;
  const C = Object.fromEntries(liste.filter(x => x.cikmis).map(x => [x.cikmis, x]));
  const aytAd = ben.alan === "EA" ? "AYT (EA)" : ben.alan === "SAY" ? "AYT (SAY)" : "AYT";
  const biten = Object.values(C).filter(x => x.teslim);
  const sinavlar = ben.alan ? ["TYT", "AYT"] : ["TYT"];
  const toplam = CIKMIS_YILLAR.length * sinavlar.length;
  // Sıradaki öneri: yarım kalan varsa o; yoksa eskiden yeniye ilk çözülmemiş (TYT ve AYT dönüşümlü)
  const yarim = Object.values(C).find(x => !x.teslim);
  let sira = null;
  if (!yarim) for (const y of CIKMIS_YILLAR) { const s = sinavlar.find(s => !C[`${s}-${y}`]); if (s) { sira = { sinav: s, yil: y }; break; } }
  const son = s => biten.filter(x => x.cikmis.startsWith(s + "-")).sort((a, b) => (a.teslim < b.teslim ? 1 : -1))[0];
  const sonT = son("TYT"), sonA = son("AYT");

  const hucre = (s, y) => {
    const x = C[`${s}-${y}`];
    if (x && x.teslim) return `<a class="btn ghost sm" href="${adres("odev", { id: x.odev_id })}" title="${esc(trTarih(x.teslim))}">✓ ${f1(net(x))} net</a>`;
    if (x) return `<a class="btn sm" href="${adres("odev", { id: x.odev_id })}">Devam et</a>`;
    return `<button class="btn ghost sm" data-sinav="${s}" data-yil="${y}">Başla</button>`;
  };
  el.innerHTML = `<div class="sayfa-baslik"><h1>Çıkmış sınavlar</h1></div>
    <div class="result"><span class="small">YKS 2027'ye <b>${yksyeKalanGun(new Date(), ben)} gün</b></span>
      <span class="big">${biten.length}/${toplam} sınav</span>
      <span class="small">${sonT ? `Son TYT: <b>${f1(net(sonT))} net</b>` : "Henüz TYT çözmedin"}${ben.alan ? ` · ${sonA ? `Son ${esc(aytAd)}: <b>${f1(net(sonA))} net</b>` : `Henüz ${esc(aytAd)} çözmedin`}` : ""}</span>
      ${yarim ? `<a class="btn" href="${adres("odev", { id: yarim.odev_id })}">Yarım kalan: ${esc(yarim.ad)} → Devam et</a>`
        : sira ? `<button class="btn" data-sinav="${sira.sinav}" data-yil="${sira.yil}">Sıradaki: ÖSYM ${sira.yil} ${sira.sinav === "TYT" ? "TYT" : esc(aytAd)} → Başla</button>` : pill("Hepsini çözdün", "g")}
    </div>
    <div class="panel">
      <p class="small">ÖSYM'nin gerçek sınavları, gerçek süresiyle: <b>TYT 165 dakika</b>, <b>${esc(aytAd)} 180 dakika</b>. Süre “Başla”yla başlar, bitince kendiliğinden teslim edilir.</p>
      <p class="small muted">Yanlışların deftere, netin Durumum'a düşer. Eskiden yeniye çöz; 2025 ve 2026'yı Mayıs–Haziran'a sakla.
        TYT'de Felsefe 10 soru (5'i Din yerine seçmeli; ikisini de çöz).${ben.alan ? " AYT matematikte integral soruları bankada yok; o yüzden 40'tan biraz az." : ""}</p>
      <div class="scroll"><table><thead><tr><th>Yıl</th>${sinavlar.map(s => `<th>${s === "TYT" ? "TYT" : esc(aytAd)}</th>`).join("")}</tr></thead>
        <tbody>${CIKMIS_YILLAR.map(y => `<tr><td><b>${y}</b></td>${sinavlar.map(s => `<td>${hucre(s, y)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
      ${ben.alan ? "" : `<p class="small muted">AYT için alanın girilmemiş; hocana söyle.</p>`}
    </div>`;

  el.querySelectorAll("[data-sinav]").forEach(b => b.onclick = async () => {
    const sinav = b.dataset.sinav, yil = Number(b.dataset.yil);
    const ad = `ÖSYM ${yil} ${sinav === "TYT" ? "TYT" : aytAd}`;
    if (!navigator.onLine) { toast("Denemeyi açmak için internet gerekir. Açtıktan sonra internetsiz çözebilirsin.", 4500); return; }
    if (!await onayla(`${ad} açılsın mı? ${sinav === "TYT" ? "165" : "180"} dakika. Süre, “Başla”ya basınca başlar.`, "Aç", "Vazgeç")) return;
    b.disabled = true;
    try {
      const id = await api.cikmisDenemeBaslat({ sinav, yil });
      if (ctx.gecerli()) yonlen("odev", { id: typeof id === "object" && id ? id.id || id : id });
    } catch (e) { toast(e.message || "Deneme açılamadı.", 4500); b.disabled = false; }
  });
}
