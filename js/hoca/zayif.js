// Zayıf kazanımlar: sınıf geneli kazanım tablosu, öğrenciye göre süzme.
import { esc, dersAdi, sirala } from "../core/util.js";
import { kazanimBasarisi, kazanimDegisimi, degisimMetni, basariRengi, ESIK } from "../core/net.js";
import { bos, pill, $, $$ } from "../core/ui.js";
import { sinifVerisi, sayfaBaslik, ogrenciSecenekleri, secenekler } from "./ortak.js";

const S = { ogr: "", ders: "", hepsi: false, sira: "zayif" };
const SIRALAR = [["zayif", "En zayıf"], ["gelisen", "En çok gelişen"], ["gerileyen", "En çok gerileyen"]];
const RENK = { g: "var(--good)", m: "var(--mid)", b: "var(--bad)", n: "var(--muted)" };

export async function zayifEkrani(el, params, ctx) {
  const { api } = ctx;
  const [V, kaz] = await Promise.all([sinifVerisi(api, ["denemeler", "cevaplar", "defter", "ek"]), api.kazanimlar({})]);
  if (!ctx.gecerli()) return;
  const kazMap = Object.fromEntries(kaz.map(k => [k.id, k]));
  const ogrIds = S.ogr ? [S.ogr] : V.ogrenciler.map(o => o.id);
  const cev = V.cevaplar.filter(c => ogrIds.includes(c.ogrenci_id) && c.onayli !== false);
  const ekler = (V.ek || []).filter(e => ogrIds.includes(e.ogrenci_id));
  const genel = kazanimBasarisi(V.denemeler, cev, ekler);
  const degisim = kazanimDegisimi(V.denemeler, cev, ekler, { gun: 42 });
  // Öğrenci başına: kaç öğrencide eksik (<%50, en az 3 soru)
  const ogrBazli = Object.fromEntries(ogrIds.map(id => [id, kazanimBasarisi(V.denemeler, cev.filter(c => c.ogrenci_id === id), ekler.filter(e => e.ogrenci_id === id))]));
  // Fotoğrafla sorulan (çözülememiş/sorulmuş foto soruları)
  const foto = {};
  for (const f of V.defter) if (f.kaynak === "foto" && f.kazanim_id && ogrIds.includes(f.ogrenci_id)) foto[f.kazanim_id] = (foto[f.kazanim_id] || 0) + 1;
  const idler = [...new Set([...Object.keys(genel), ...Object.keys(foto)])];
  let satirlar = idler.map(id => {
    const r = genel[id] || { soru: 0, dogru: 0, oran: null };
    const eksik = ogrIds.filter(o => { const x = ogrBazli[o][id]; return x && x.soru >= ESIK.enAzSoru && x.oran < ESIK.zayif; }).length;
    const dg = degisim[id] || null;
    return { id, k: kazMap[id], r, eksik, foto: foto[id] || 0, renk: basariRengi(r), dg, fark: dg ? dg.fark : null };
  });
  const dersler = [...new Set(satirlar.map(s => s.k ? s.k.ders : null).filter(Boolean))];
  if (S.ders) satirlar = satirlar.filter(s => s.k && s.k.ders === S.ders);
  if (S.sira === "zayif") satirlar = sirala(satirlar, s => s.r.oran == null ? 2 : s.r.oran);
  else {
    const y = S.sira === "gelisen" ? -1 : 1; // değişimi ölçülemeyenler sonda
    satirlar = sirala(satirlar, s => s.fark == null ? 9 : y * s.fark);
  }
  const olculen = satirlar.filter(s => s.fark != null).length;
  const gorunen = S.hepsi ? satirlar : satirlar.slice(0, 25);
  const ad = s => s.k ? s.k.konu + (s.k.alt ? " · " + s.k.alt : "") : s.id;
  const tek = S.ogr ? V.ogrenciler.find(o => o.id === S.ogr) : null;

  el.innerHTML = sayfaBaslik("Kazanımlar") + `
    <div class="panel">
      <div class="filters">
        <label class="f">Öğrenci<select id="ogr">${ogrenciSecenekleri(V.ogrenciler, S.ogr, "Tüm sınıf")}</select></label>
        <label class="f">Ders<select id="ders"><option value="">Tüm dersler</option>${secenekler(dersler.map(d => [d, dersAdi(d)]), S.ders)}</select></label>
        <label class="f">Sırala<select id="sira">${secenekler(SIRALAR, S.sira)}</select></label>
      </div>
      <p class="small">${tek ? esc(tek.ad) + " için" : V.ogrenciler.length + " öğrencinin"} bütün denemeleri. ${S.sira === "zayif" ? "En zayıflar başta; Cumartesi takviyesinde anlatılabilir." : `Listenin başında en çok ${S.sira === "gelisen" ? "gelişen" : "gerileyen"} kazanımlar var. Değişim: son 6 hafta ile öncesi; ${olculen} kazanımda ölçüldü.`}</p>
      <div class="legend"><span class="kz g">%75+ oturdu</span><span class="kz m">%50–75 yarım</span><span class="kz b">%50 altı eksik</span><span class="kz n">3'ten az soru</span></div>
      ${gorunen.length ? `<div class="scroll"><table class="zayif"><thead><tr><th>Kazanım</th><th class="ders-sut">Ders</th><th>Doğru</th>${S.ogr ? "" : `<th title="Bu kazanımda %50 altında kalan öğrenci">Eksik öğrenci</th>`}<th title="Öğrencilerin fotoğrafla deftere eklediği soru">Fotoğraf­la sorulan</th></tr></thead><tbody>
        ${gorunen.map(s => { const p = s.r.oran == null ? null : Math.round(s.r.oran * 100); return `<tr><td>${esc(ad(s))}<span class="ders-alt small muted"><br>${esc(s.k ? dersAdi(s.k.ders) : "")}</span></td><td class="ders-sut">${esc(s.k ? dersAdi(s.k.ders) : "–")}</td>
          <td><div class="oran"><div class="track"><div class="fill" style="width:${p ?? 0}%;background:${RENK[s.renk]}"></div></div><span class="kz ${s.renk}" title="${s.r.soru} sorudan ${s.r.dogru} doğru">${p == null ? "–" : "%" + p}</span></div><span class="small muted">${s.r.dogru}/${s.r.soru} soru</span>${degisimMetni(s.dg) ? `<span class="degisim ${s.fark > 0.05 ? "up" : s.fark < -0.05 ? "down" : "flat"}" title="Son 6 hafta ile öncesi">${esc(degisimMetni(s.dg))}</span>` : ""}</td>${S.ogr ? "" : `<td class="num">${s.eksik} / ${ogrIds.length}</td>`}<td class="num">${s.foto || "–"}</td></tr>`; }).join("")}
      </tbody></table></div>` : bos("Henüz kazanım verisi yok. Deneme sonuçları geldikçe dolar.")}
      ${satirlar.length > 25 ? `<div><button class="btn ghost sm" id="hepsi">${S.hepsi ? "İlk 25'i göster" : `Hepsini göster (${satirlar.length})`}</button></div>` : ""}
    </div>`;
  $("#ogr", el).onchange = e => { S.ogr = e.target.value; zayifEkrani(el, params, ctx); };
  $("#ders", el).onchange = e => { S.ders = e.target.value; zayifEkrani(el, params, ctx); };
  $("#sira", el).onchange = e => { S.sira = e.target.value; zayifEkrani(el, params, ctx); };
  const h = $("#hepsi", el); if (h) h.onclick = () => { S.hepsi = !S.hepsi; zayifEkrani(el, params, ctx); };
}
