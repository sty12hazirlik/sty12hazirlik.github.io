// "Kendin çalış" (öğrencinin kendi açtığı testler) — hoca ekranları için özet.
// Veri: api.serbestCalismalar({ogrenci_id}) (migration 0018). Hoca öğrenci detayında:
//   const l = await api.serbestCalismalar({ ogrenci_id }).catch(() => []);
//   html += serbestOzetHtml(l, KZ);      // KZ: {kazanim_id: kazanım} (adlar için; yoksa ders adı yazılır)
// Hoca ödev listelerinde serbest testler görünmesin: odevler.filter(o => !serbestMi(o)).
import { esc, dersAdi, trTarih } from "../core/util.js";

export const serbestMi = o => !!(o && o.plan && o.plan.tur === "serbest");

const kazAd = k => !k ? "" : k.alt ? `${k.konu} · ${k.alt}` : k.konu;

// Son 30 günün özeti + son 8 test. liste: serbestCalismalar() sonucu (en yeni önce)
export function serbestOzetHtml(liste = [], KZ = {}, { gun = 30 } = {}) {
  const sinir = new Date(Date.now() - gun * 864e5).toISOString();
  const son = liste.filter(x => x.teslim && x.teslim >= sinir);
  const baslik = `<div class="bar"><h2>Kendi çözdükleri</h2><span class="small muted">son ${gun} gün</span></div>`;
  if (!son.length) return `<div class="panel">${baslik}<p class="small muted">Bu dönemde kendi açtığı test yok.</p></div>`;
  const t = son.reduce((a, x) => ({ d: a.d + (x.dogru || 0), y: a.y + (x.yanlis || 0), b: a.b + (x.bos || 0) }), { d: 0, y: 0, b: 0 });
  const top = t.d + t.y + t.b;
  const dersler = {};
  for (const x of son) { const k = x.cikmis ? "deneme" : x.ders || "diger"; dersler[k] = (dersler[k] || 0) + (x.dogru || 0) + (x.yanlis || 0) + (x.bos || 0); }
  const satir = x => {
    const konu = (x.kazanimlar || []).map(id => kazAd(KZ[id])).filter(Boolean);
    const n = (x.dogru || 0) + (x.yanlis || 0) + (x.bos || 0);
    if (x.cikmis) return `<tr><td>${esc(trTarih(x.teslim || x.tarih))}</td><td>${esc(x.ad)}</td><td class="num">${x.teslim ? `${x.dogru || 0}/${n}` : "yarım"}</td></tr>`;
    return `<tr><td>${esc(trTarih(x.teslim || x.tarih))}</td><td>${esc(dersAdi(x.ders))}${konu.length ? `<br><span class="small muted">${esc(konu.slice(0, 2).join(", "))}${konu.length > 2 ? ` +${konu.length - 2}` : ""}</span>` : ""}</td>
      <td class="num">${x.teslim ? `${x.dogru || 0}/${n}` : "yarım"}</td></tr>`;
  };
  return `<div class="panel">${baslik}
    <p><b>${son.length} test</b>, <b>${top} soru</b> · %${top ? Math.round(t.d / top * 100) : 0} doğru
      <span class="small muted">(${Object.entries(dersler).sort((a, b) => b[1] - a[1]).map(([d, n]) => `${esc(d === "deneme" ? "Çıkmış sınav" : dersAdi(d))} ${n}`).join(" · ")})</span></p>
    <div class="scroll"><table><thead><tr><th>Tarih</th><th>Ders / konu</th><th class="num">Doğru</th></tr></thead>
      <tbody>${liste.slice(0, 8).map(satir).join("")}</tbody></table></div>
  </div>`;
}

// Hoca listeleri için: öğrencinin kendi açtığı testleri çıkar
export const hocaOdevleri = (l = []) => l.filter(o => !serbestMi(o));

// Çıkmış sınav denemeleri (12. sınıf, migration 0021): yıl yıl TYT ve AYT neti. liste: serbestCalismalar() sonucu.
export function cikmisOzetHtml(liste = []) {
  const l = liste.filter(x => x.cikmis);
  const net = x => (x.dogru || 0) - (x.yanlis || 0) / 4;
  const baslik = `<div class="bar"><h2>Çıkmış sınavları</h2><span class="small muted">ÖSYM 2018–2026 · ${l.filter(x => x.teslim).length} bitti</span></div>`;
  if (!l.length) return `<div class="panel">${baslik}<p class="small muted">Henüz çıkmış sınav açmadı.</p></div>`;
  const sira = [...l].sort((a, b) => (a.tarih < b.tarih ? 1 : -1));
  return `<div class="panel">${baslik}<div class="scroll"><table><thead><tr><th>Tarih</th><th>Sınav</th><th class="num">D / Y / B</th><th class="num">Net</th></tr></thead>
    <tbody>${sira.map(x => `<tr><td>${esc(trTarih(x.teslim || x.tarih))}</td><td>${esc(x.ad)}</td>
      <td class="num">${x.teslim ? `${x.dogru || 0} / ${x.yanlis || 0} / ${x.bos || 0}` : "–"}</td><td class="num">${x.teslim ? `<b>${net(x).toFixed(2).replace(".", ",")}</b>` : "yarım"}</td></tr>`).join("")}</tbody></table></div></div>`;
}
