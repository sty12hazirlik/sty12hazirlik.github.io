// Okul / OBP: yazılı takvimi, öğrenci not girişi, sınıf ders ortalamaları, OBP riski.
import { esc, f1, bugun, trTarih, gunAdi, dersAdi, sirala, OKUL_DERSLERI } from "../core/util.js";
import { dersOrtalamalari, yilOrtalamasi, obp } from "../core/net.js";
import { toast, onayla, pencere, bos, pill, $, $$ } from "../core/ui.js";
import { sinifVerisi, sayfaBaslik, ogrenciSecenekleri, secenekler } from "./ortak.js";

const S = { ogr: "" };
const TUR = { yazili: "Yazılı", performans: "Performans", proje: "Proje" };
const TUM_DERSLER = [...new Set([...OKUL_DERSLERI.SAY, ...OKUL_DERSLERI.EA, "tr", "fel", "din"])];
// Hedef OBP: 100'lük diploma notu ya da 500'lük OBP olarak girilmiş olabilir
const hedefNot = h => h && h.obp != null ? (h.obp > 100 ? h.obp / 5 : Number(h.obp)) : null;

export async function okulEkrani(el, params, ctx) {
  const { api, salt } = ctx;
  const [V, duzey] = await Promise.all([sinifVerisi(api, ["okul", "yazili"]), api.ayar("sinif_duzeyi")]);
  if (!ctx.gecerli()) return;
  const tekrar = () => okulEkrani(el, params, ctx);

  // --- Yazılı takvimi
  const gelecek = V.yazili.filter(y => y.tarih >= bugun()), gecmis = sirala(V.yazili.filter(y => y.tarih < bugun()), "tarih", true).slice(0, 5);
  const yaziliSatir = (y, eski) => `<div class="task${eski ? " eski" : ""}"><div class="t"><b>${esc(dersAdi(y.ders))}${y.konu ? " · " + esc(y.konu) : ""}</b><span class="small muted">${gunAdi(y.tarih)}, ${trTarih(y.tarih, true)}${y.sinif ? " · " + esc(y.sinif) + ". sınıf" : ""}</span></div>${salt ? "" : `<div class="row-gap"><button class="btn ghost sm" data-yduz="${esc(y.id)}">Düzenle</button><button class="btn ghost sm" data-ysil="${esc(y.id)}">Sil</button></div>`}</div>`;

  // --- Ortalamalar ve risk
  const ogrOrt = Object.fromEntries(V.ogrenciler.map(o => { const n = V.okul.filter(x => x.ogrenci_id === o.id); const ort = dersOrtalamalari(n); return [o.id, { ort, yil: yilOrtalamasi(ort) }]; }));
  const dersOrt = {};
  for (const o of V.ogrenciler) for (const [d, donem] of Object.entries(ogrOrt[o.id].ort)) {
    const v = Object.values(donem); const ort = v.reduce((a, b) => a + b, 0) / v.length;
    (dersOrt[d] = dersOrt[d] || []).push({ o, ort });
  }
  const dersSatirlari = sirala(Object.entries(dersOrt).map(([d, l]) => ({ d, ort: l.reduce((a, x) => a + x.ort, 0) / l.length, dusuk: sirala(l, "ort")[0], n: l.length })), "ort");
  const riskler = V.ogrenciler.map(o => {
    const { ort, yil } = ogrOrt[o.id], hedef = hedefNot(o.hedef), neden = [];
    const zayif = Object.entries(ort).filter(([, p]) => Object.values(p).some(v => v < 50)).map(([d]) => dersAdi(d));
    if (zayif.length) neden.push("50 altı: " + zayif.join(", "));
    if (yil != null && hedef != null && yil < hedef - 3) neden.push(`ortalama ${f1(yil)}, hedef ${f1(hedef)}`);
    return { o, yil, neden };
  }).filter(r => r.neden.length);

  // --- Öğrenci notları
  const sec = V.ogrenciler.find(o => o.id === S.ogr);
  let notPanel = "";
  if (sec) {
    const notlar = sirala(V.okul.filter(n => n.ogrenci_id === sec.id), n => n.ders + n.donem + n.tur + (n.sira || 0));
    const { ort, yil } = ogrOrt[sec.id];
    notPanel = `${notlar.length ? `<div class="scroll"><table><thead><tr><th>Ders</th><th>Dönem</th><th>Tür</th><th>Puan</th><th>Tarih</th>${salt ? "" : "<th></th>"}</tr></thead><tbody>${notlar.map(n => `<tr><td>${esc(dersAdi(n.ders))}</td><td class="num">${esc(n.donem)}</td><td>${esc(TUR[n.tur] || n.tur)} ${esc(n.sira || "")}</td><td class="num ${n.puan < 50 ? "down" : ""}"><b>${esc(n.puan)}</b></td><td class="small">${trTarih(n.tarih)}</td>${salt ? "" : `<td class="islem"><button class="btn ghost sm" data-nduz="${esc(n.id)}" aria-label="Notu düzenle">Düzenle</button> <button class="btn ghost sm" data-nsil="${esc(n.id)}" aria-label="Notu sil">Sil</button></td>`}</tr>`).join("")}</tbody></table></div>` : bos("Bu öğrencinin notu yok.")}
      <p class="small">Yıl ortalaması <b>${f1(yil)}</b> · OBP tahmini <b>${f1(obp(yil))}</b> / 500 ${Object.keys(ort).length ? "· " + Object.entries(ort).map(([d, p]) => `${esc(dersAdi(d))} ${Object.values(p).map(f1).join("/")}`).join(", ") : ""}</p>
      ${salt ? "" : `<form id="notForm" class="grid3 notform">
        <label class="f">Ders<select name="ders">${secenekler((OKUL_DERSLERI[sec.alan] || TUM_DERSLER).map(d => [d, dersAdi(d)]))}</select></label>
        <label class="f">Dönem<select name="donem"><option value="1">1. dönem</option><option value="2" ${new Date().getMonth() < 7 && new Date().getMonth() > 0 ? "selected" : ""}>2. dönem</option></select></label>
        <label class="f">Tür<select name="tur">${secenekler(Object.entries(TUR))}</select></label>
        <label class="f">Kaçıncı<input type="number" name="sira" min="1" max="5" value="1"></label>
        <label class="f">Puan<input type="number" name="puan" min="0" max="100" required></label>
        <label class="f">Tarih<input type="date" name="tarih" value="${bugun()}"></label>
        <div><button class="btn" type="submit">Notu ekle</button></div></form>`}`;
  }

  el.innerHTML = sayfaBaslik("Okul notları", salt ? pill("Yalnız görüntüleme", "n") : "") + `
    <div class="grid2">
      <div class="panel"><h2>Yazılı takvimi</h2>
        ${gelecek.length ? `<div class="tasks">${gelecek.map(y => yaziliSatir(y, false)).join("")}</div>` : bos("Yaklaşan yazılı yok.")}
        ${gecmis.length ? `<details><summary class="small">Geçmiş yazılılar</summary><div class="tasks ust-8">${gecmis.map(y => yaziliSatir(y, true)).join("")}</div></details>` : ""}
        ${salt ? "" : `<form id="yaziliForm" class="grid2">
          <label class="f">Ders<select name="ders">${secenekler(TUM_DERSLER.map(d => [d, dersAdi(d)]))}</select></label>
          <label class="f">Tarih<input type="date" name="tarih" value="${bugun()}" required></label>
          <label class="f">Konu<input type="text" name="konu" placeholder="Ör. Trigonometri" maxlength="80"></label>
          <label class="f">Sınıf<select name="sinif">${secenekler([[11, "11. sınıf"], [12, "12. sınıf"]], duzey || 11)}</select></label>
          <div><button class="btn" type="submit">Yazılı ekle</button></div></form>`}
      </div>
      <div class="panel"><h2>OBP riski</h2>
        ${riskler.length ? `<div class="tasks">${riskler.map(r => `<div class="task"><div class="t"><b>${esc(r.o.ad)}</b><span class="small down">${esc(r.neden.join(" · "))}</span></div><button class="btn ghost sm" data-ogr="${r.o.id}">Notları</button></div>`).join("")}</div>` : bos("Riskli öğrenci yok.")}
        <h3>Sınıf ders ortalamaları</h3>
        ${dersSatirlari.length ? `<div class="scroll"><table><thead><tr><th>Ders</th><th>Ortalama</th><th>En düşük</th></tr></thead><tbody>${dersSatirlari.map(s => `<tr><td>${esc(dersAdi(s.d))} <span class="small muted">(${s.n})</span></td><td class="num ${s.ort < 50 ? "down" : s.ort >= 70 ? "up" : ""}"><b>${f1(s.ort)}</b></td><td class="small">${esc(s.dusuk.o.ad)} · ${f1(s.dusuk.ort)}</td></tr>`).join("")}</tbody></table></div>` : bos("Henüz not girilmemiş.")}
      </div>
    </div>
    <div class="panel"><div class="bar"><h2>Öğrenci notları</h2><select id="ogrSec" aria-label="Öğrenci">${ogrenciSecenekleri(V.ogrenciler, S.ogr, "Öğrenci seçin")}</select></div>
      ${sec ? notPanel : `<p class="small muted">${salt ? "Notlarını görmek" : "Not girmek"} için öğrenci seçin.</p>`}</div>`;

  $("#ogrSec", el).onchange = e => { S.ogr = e.target.value; tekrar(); };
  $$("[data-ogr]", el).forEach(b => b.onclick = () => { S.ogr = b.dataset.ogr; tekrar().then(() => $("#ogrSec", el)?.scrollIntoView({ behavior: "smooth", block: "center" })); });
  if (salt) return;
  $$("[data-yduz]", el).forEach(b => b.onclick = () => {
    const y = V.yazili.find(x => x.id === b.dataset.yduz); if (!y) return;
    const dersler = TUM_DERSLER.includes(y.ders) ? TUM_DERSLER : [y.ders, ...TUM_DERSLER];
    pencere(`<h2>Yazılıyı düzenle</h2><form class="grid2" id="yd">
        <label class="f">Ders<select name="ders">${secenekler(dersler.map(d => [d, dersAdi(d)]), y.ders)}</select></label>
        <label class="f">Tarih<input type="date" name="tarih" value="${esc(y.tarih || "")}" required></label>
        <label class="f">Konu<input type="text" name="konu" value="${esc(y.konu || "")}" placeholder="Ör. Trigonometri" maxlength="80"></label>
        <label class="f">Sınıf<select name="sinif">${secenekler([[11, "11. sınıf"], [12, "12. sınıf"]], y.sinif || duzey || 11)}</select></label>
        <div class="row-gap sona tam-satir"><button class="btn ghost" type="button" data-v>Vazgeç</button><button class="btn" type="submit">Kaydet</button></div></form>`, (p, kapat) => {
      $("[data-v]", p).onclick = kapat;
      $("#yd", p).onsubmit = async e => {
        e.preventDefault(); const f = e.target;
        if (!f.tarih.value) { toast("Tarihi seçin."); return; }
        try { await api.yaziliKaydet({ ...y, ders: f.ders.value, tarih: f.tarih.value, konu: f.konu.value.trim(), sinif: Number(f.sinif.value) }); kapat(); toast("Yazılı güncellendi."); tekrar(); } catch (err) { toast(err.message); }
      };
    });
  });
  $$("[data-nduz]", el).forEach(b => b.onclick = () => {
    const n = V.okul.find(x => x.id === b.dataset.nduz); if (!n || !sec) return;
    const l = OKUL_DERSLERI[sec.alan] || TUM_DERSLER, dersler = l.includes(n.ders) ? l : [n.ders, ...l];
    pencere(`<h2>Notu düzenle · ${esc(sec.ad)}</h2><form class="grid2" id="nd">
        <label class="f">Ders<select name="ders">${secenekler(dersler.map(d => [d, dersAdi(d)]), n.ders)}</select></label>
        <label class="f">Dönem<select name="donem">${secenekler([[1, "1. dönem"], [2, "2. dönem"]], Number(n.donem) || 1)}</select></label>
        <label class="f">Tür<select name="tur">${secenekler(Object.entries(TUR), n.tur)}</select></label>
        <label class="f">Kaçıncı<input type="number" name="sira" min="1" max="5" value="${esc(n.sira || 1)}"></label>
        <label class="f">Puan<input type="number" name="puan" min="0" max="100" value="${esc(n.puan)}" required></label>
        <label class="f">Tarih<input type="date" name="tarih" value="${esc(n.tarih || "")}"></label>
        <div class="row-gap sona tam-satir"><button class="btn ghost" type="button" data-v>Vazgeç</button><button class="btn" type="submit">Kaydet</button></div></form>`, (p, kapat) => {
      $("[data-v]", p).onclick = kapat;
      $("#nd", p).onsubmit = async e => {
        e.preventDefault(); const f = e.target, puan = Number(f.puan.value);
        if (f.puan.value === "" || !(puan >= 0 && puan <= 100)) { toast("Puan 0–100 arası olmalı."); return; }
        try { await api.okulNotuKaydet({ ...n, ders: f.ders.value, donem: Number(f.donem.value), tur: f.tur.value, sira: Number(f.sira.value) || 1, puan, tarih: f.tarih.value || n.tarih || bugun() }); kapat(); toast("Not güncellendi."); tekrar(); } catch (err) { toast(err.message); }
      };
    });
  });
  $$("[data-ysil]", el).forEach(b => b.onclick = async () => { if (!await onayla("Bu yazılı takvimden silinsin mi? Öğrenciler artık bu yazılıyı görmez. Geri alınamaz.", "Sil")) return; try { await api.yaziliSil(b.dataset.ysil); toast("Silindi."); tekrar(); } catch (err) { toast(err.message); } });
  $$("[data-nsil]", el).forEach(b => b.onclick = async () => { if (!await onayla("Bu not silinsin mi? Öğrencinin ortalaması ve OBP tahmini bu not olmadan hesaplanır. Geri alınamaz.", "Sil")) return; try { await api.okulNotuSil(b.dataset.nsil); toast("Not silindi."); tekrar(); } catch (err) { toast(err.message); } });
  $("#yaziliForm", el).onsubmit = async e => {
    e.preventDefault(); const f = e.target;
    try { await api.yaziliKaydet({ ders: f.ders.value, tarih: f.tarih.value, konu: f.konu.value.trim(), sinif: Number(f.sinif.value) }); toast("Yazılı eklendi."); tekrar(); } catch (err) { toast(err.message); }
  };
  const nf = $("#notForm", el);
  if (nf) nf.onsubmit = async e => {
    e.preventDefault(); const f = e.target, puan = Number(f.puan.value);
    if (!(puan >= 0 && puan <= 100) || f.puan.value === "") { toast("Puan 0–100 arası olmalı."); return; }
    try { await api.okulNotuKaydet({ ogrenci_id: sec.id, ders: f.ders.value, donem: Number(f.donem.value), tur: f.tur.value, sira: Number(f.sira.value) || 1, puan, tarih: f.tarih.value || bugun() }); toast("Not eklendi."); tekrar(); } catch (err) { toast(err.message); }
  };
}
