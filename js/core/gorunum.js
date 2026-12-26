// Hedef merkezli görünüm (hoca, 22 Aralık: "öğrenci ve hoca tarafını da böyle yap"). 12h-v75.
// Hedef halkası (hocanın öğrenci sayfası), net çizgisi (öğrenci Durumum). Lacivert kutuların rengi: app.css .lacivert.
import { esc, f1, trTarih } from "./util.js";

// Hedef halkası: ortada şimdiki net, çevresi hedefin yüzdesi
export function halka(simdi, hedef) {
  const oran = hedef ? Math.max(0, Math.min(1, simdi / hedef)) : 0, cevre = 2 * Math.PI * 32;
  return `<svg class="halka" viewBox="0 0 78 78" role="img" aria-label="Şimdi ${f1(simdi)} net, hedef ${f1(hedef)}: yüzde ${Math.round(oran * 100)}">
    <circle cx="39" cy="39" r="32" class="halka-yol"/><circle cx="39" cy="39" r="32" class="halka-dolu" stroke-dasharray="${(cevre * oran).toFixed(1)} ${cevre.toFixed(1)}" transform="rotate(-90 39 39)"/>
    <text x="39" y="45" text-anchor="middle">${f1(simdi)}</text></svg>`;
}

// Durumum (öğrenci, 12h-v78): aynı türden son 4 denemenin çizgisi ve kesikli hedef çizgisi. kayitlar: eskiden yeniye
export function netYolu(kayitlar, hedef) {
  const l = kayitlar.filter(k => k.net != null).slice(-4); if (!l.length) return "";
  const d = l.map(k => k.net), ust = Math.max(...d, hedef ?? -99), alt = Math.min(...d), X = i => l.length === 1 ? 160 : 28 + i * (264 / (l.length - 1));
  const Y = n => 104 - (n - alt) / Math.max(1, ust - alt) * 74;
  return `<svg class="net-yolu" viewBox="0 0 320 146" role="img" aria-label="${esc(l.map(k => `${trTarih(k.tarih)}: ${f1(k.net)} net`).join(", "))}${hedef != null ? `; hedef ${f1(hedef)}` : ""}">
    ${hedef != null ? `<line x1="14" x2="306" y1="${Y(hedef).toFixed(1)}" y2="${Y(hedef).toFixed(1)}"/><text class="hd" x="14" y="${(Y(hedef) - 7).toFixed(1)}">hedefin ${f1(hedef)}</text>` : ""}
    <polyline points="${l.map((k, i) => `${X(i).toFixed(1)},${Y(k.net).toFixed(1)}`).join(" ")}"/>
    ${l.map((k, i) => { const y = Y(k.net), son = i === l.length - 1, asagi = (hedef != null && y - Y(hedef) < 26) || (i > 0 && Y(l[i - 1].net) < y - 12 && !(i < l.length - 1 && Y(l[i + 1].net) > y)); return `<circle cx="${X(i).toFixed(1)}" cy="${y.toFixed(1)}" r="${son ? 6.5 : 4.5}"/><text class="net${son ? " son" : ""}" x="${X(i).toFixed(1)}" y="${(asagi ? y + 21 : y - 11).toFixed(1)}" text-anchor="middle">${f1(k.net)}</text><text x="${X(i).toFixed(1)}" y="142" text-anchor="middle">${esc(trTarih(k.tarih))}</text>`; }).join("")}</svg>`;
}
