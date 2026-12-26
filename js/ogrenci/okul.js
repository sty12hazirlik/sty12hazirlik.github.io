// Okulum / OBP: ders ders yazılı ve performans notları (öğrenci kendi notunu girer), dönem ve yıl ortalaması,
// OBP tahmini ve YKS'ye katkısı, yaklaşan yazılılar (7 gün içi vurgulu), "notu düşen ders" uyarısı.
import { simgeYazi } from "../core/simge.js";
import { esc, f1, bugun, gunFarki, trTarih, gunAdi, dersAdi, OKUL_DERSLERI, sirala, tarihten } from "../core/util.js";
import { dersOrtalamalari, yilOrtalamasi, obp, obpKatkisi } from "../core/net.js";
import { pencere, onayla, toast, bos } from "../core/ui.js";
import { sinifDuzeyi } from "./ortak.js";
import { OBP_OGRENCIDE } from "../config.js"; // false: OBP tahmini, katkısı ve okul ortalaması hedefi gizli

const TUR_AD = { yazili: "Yazılı", performans: "Performans", proje: "Proje" };
const TUR_KISA = { yazili: "Yazılı", performans: "Perf.", proje: "Proje" };
const varsayilanDonem = () => { const a = tarihten(bugun()).getMonth(); return a >= 1 && a <= 6 ? 2 : 1; };
const notRengi = p => p == null ? "n" : p >= 85 ? "g" : p >= 70 ? "a" : p >= 50 ? "m" : "b";

export async function okulEkrani(el, params, ctx) {
  const { api, ben } = ctx;
  const [notlar, takvim, sinif] = await Promise.all([api.okulNotlari({ ogrenci_id: ben.id }), api.yaziliTakvim(), sinifDuzeyi(ctx)]);
  if (!ctx.gecerli()) return;
  const yeniden = () => okulEkrani(el, params, ctx);
  const dersler = [...new Set([...(OKUL_DERSLERI[ben.alan] || OKUL_DERSLERI.SAY), ...notlar.map(n => n.ders)])];
  const ort = dersOrtalamalari(notlar), yil = yilOrtalamasi(ort);
  const hedef = OBP_OGRENCIDE && ben.hedef && ben.hedef.obp ? Number(ben.hedef.obp) : null;

  // Uyarılar: son yazılı bir öncekinden 5+ puan düşük ya da ders ortalaması 50'nin altında
  const uyarilar = [];
  for (const d of dersler) {
    const y = sirala(notlar.filter(n => n.ders === d && n.tur === "yazili" && n.puan != null), n => n.donem * 100 + (n.sira || 0));
    if (y.length >= 2 && y[y.length - 1].puan <= y[y.length - 2].puan - 5) uyarilar.push(`<b>${esc(dersAdi(d))}</b>: son yazılın ${y[y.length - 2].puan} → ${y[y.length - 1].puan}. Bu dersin etüdüne biraz daha zaman ayır.`);
    const o = ort[d] && ort[d][varsayilanDonem()];
    if (o != null && o < 50) uyarilar.push(`<b>${esc(dersAdi(d))}</b>: dönem ortalaman ${f1(o)}. Geçme notunun altında; hocanla konuş.`);
  }

  const yaklasan = takvim.filter(y => (!y.sinif || Number(y.sinif) === sinif) && y.tarih >= bugun() && dersler.includes(y.ders));

  el.innerHTML = `
    <div class="panel"><div class="bar"><h2>${OBP_OGRENCIDE ? "Okulum ve OBP" : "Okulum"}</h2><button class="btn sm" id="notEkle">+ Not ekle</button></div>
      <div class="tiles">
        <div class="tile"><span class="k">Bu yılın ortalaması</span><span class="v">${f1(yil)}</span><span class="d flat">${hedef ? "hedef " + f1(hedef) : "100 üzerinden"}</span></div>
        ${OBP_OGRENCIDE ? `<div class="tile"><span class="k">OBP tahmini</span><span class="v">${f1(obp(yil))}</span><span class="d flat">500 üzerinden</span></div>
        <div class="tile"><span class="k">YKS'ye katkısı</span><span class="v">${f1(obpKatkisi(yil))}</span><span class="d flat">puan (OBP × 0,12)</span></div>
        <div class="tile"><span class="k">Hedefe göre</span><span class="v ${yil == null || !hedef ? "" : yil >= hedef ? "up" : "down"}">${yil == null || !hedef ? "–" : (yil >= hedef ? "+" : "") + f1(yil - hedef)}</span><span class="d flat">${yil == null || !hedef ? "not girilince" : yil >= hedef ? "hedefin üstünde" : "hedefin altında"}</span></div>` : ""}
      </div>
      ${OBP_OGRENCIDE ? `<p class="small muted">Tahmin, bu yılın ortalaması diploma notun olursa. OBP = diploma notu × 5; YKS'ye katkısı OBP × 0,12 (en çok 60).</p>` : ""}
    </div>
    ${uyarilar.length ? `<div class="panel uyari"><h2>Dikkat</h2>${uyarilar.map(u => `<p class="small">${simgeYazi("uyari")}${u}</p>`).join("")}</div>` : ""}
    <div class="panel"><h2>Yaklaşan yazılılar</h2>
      ${yaklasan.length ? `<div class="tasks">${yaklasan.map(y => { const g = gunFarki(bugun(), y.tarih), yakin = g <= 7; return `<div class="task ${yakin ? "yakin" : ""}"><div class="t"><b>${esc(dersAdi(y.ders))}${y.konu ? " · " + esc(y.konu) : ""}</b><span class="small muted">${gunAdi(y.tarih)}, ${trTarih(y.tarih)}</span></div><span class="pill ${yakin ? (g <= 2 ? "b" : "m") : "n"}">${g === 0 ? "bugün" : g === 1 ? "yarın" : g + " gün kaldı"}</span></div>`; }).join("")}</div>`
        : bos("Yaklaşan yazılı yok. Hocan takvime ekleyince burada görünür.")}
    </div>
    <div class="panel"><h2>Ders ders notlarım</h2>
      <p class="small muted">Notuna dokunarak düzeltebilir ya da silebilirsin.</p>
      <div class="okul-dersler">${dersler.map(d => dersKarti(d, notlar, ort[d] || {})).join("")}</div>
    </div>`;

  el.querySelector("#notEkle").onclick = () => notPenceresi(ctx, { ders: dersler[0] }, dersler, yeniden);
  el.querySelectorAll("[data-ekle]").forEach(b => b.onclick = () => notPenceresi(ctx, { ders: b.dataset.ekle, donem: Number(b.dataset.donem) }, dersler, yeniden));
  el.querySelectorAll("[data-not]").forEach(b => b.onclick = () => notPenceresi(ctx, notlar.find(n => n.id === b.dataset.not), dersler, yeniden));
}

function dersKarti(d, notlar, ort) {
  const l = notlar.filter(n => n.ders === d);
  const donem = p => {
    const n = sirala(l.filter(x => Number(x.donem) === p), x => (x.tur === "yazili" ? 0 : x.tur === "performans" ? 1 : 2) * 100 + (x.sira || 0));
    return `<div class="donem"><span class="small muted">${p}. dönem</span>
      <div class="notlar">${n.map(x => `<button class="not-cip ${notRengi(x.puan)}" data-not="${esc(x.id)}" aria-label="${esc(TUR_AD[x.tur] || x.tur)} ${x.sira || ""}: ${x.puan}"><small>${esc(TUR_KISA[x.tur] || x.tur)}${x.sira ? " " + x.sira : ""}</small><b>${x.puan ?? "–"}</b></button>`).join("")}
        <button class="not-cip ekle" data-ekle="${esc(d)}" data-donem="${p}" aria-label="${esc(dersAdi(d))} ${p}. dönem not ekle">+</button></div>
      <span class="ort">${ort[p] != null ? "ort. <b>" + f1(ort[p]) + "</b>" : ""}</span></div>`;
  };
  return `<div class="okul-ders"><div class="bar"><b>${esc(dersAdi(d))}</b>${ort[1] != null || ort[2] != null ? `<span class="small muted">yıl ort. <b>${f1(yilOrtalamasi({ x: ort }))}</b></span>` : `<span class="small muted">not yok</span>`}</div>${donem(1)}${donem(2)}</div>`;
}

function notPenceresi(ctx, n, dersler, bitti) {
  const yeni = !n.id;
  const v = Object.assign({ donem: varsayilanDonem(), tur: "yazili", sira: 1, puan: "", tarih: bugun() }, n);
  pencere(`<h2>${yeni ? "Not ekle" : "Notu düzelt"}</h2>
    <form id="notForm" class="form-yigin">
      <label class="f">Ders<select name="ders">${dersler.map(d => `<option value="${esc(d)}" ${v.ders === d ? "selected" : ""}>${esc(dersAdi(d))}</option>`).join("")}</select></label>
      <div class="grid3 sik">
        <label class="f">Dönem<select name="donem"><option value="1" ${Number(v.donem) === 1 ? "selected" : ""}>1. dönem</option><option value="2" ${Number(v.donem) === 2 ? "selected" : ""}>2. dönem</option></select></label>
        <label class="f">Tür<select name="tur">${Object.entries(TUR_AD).map(([k, a]) => `<option value="${k}" ${v.tur === k ? "selected" : ""}>${a}</option>`).join("")}</select></label>
        <label class="f">Kaçıncı<select name="sira">${[1, 2, 3, 4].map(s => `<option ${Number(v.sira) === s ? "selected" : ""}>${s}</option>`).join("")}</select></label>
      </div>
      <div class="grid2 sik">
        <label class="f">Puan (0–100)<input name="puan" type="number" inputmode="numeric" min="0" max="100" step="1" value="${esc(v.puan)}" required></label>
        <label class="f">Tarih<input name="tarih" type="date" value="${esc(v.tarih || "")}"></label>
      </div>
      <div class="row-gap arada">${yeni ? "<span></span>" : `<button type="button" class="btn ghost" id="notSil">Sil</button>`}
        <div class="row-gap"><button type="button" class="btn ghost" id="notVaz">Vazgeç</button><button class="btn" type="submit">Kaydet</button></div></div>
    </form>`, (p, kapat) => {
    const f = p.querySelector("#notForm");
    p.querySelector("#notVaz").onclick = kapat;
    f.onsubmit = async e => {
      e.preventDefault();
      const puan = Number(f.puan.value);
      if (f.puan.value === "" || isNaN(puan) || puan < 0 || puan > 100) { toast("Puan 0 ile 100 arasında olmalı."); return; }
      try {
        await ctx.api.okulNotuKaydet(Object.assign(yeni ? {} : { id: n.id }, { ogrenci_id: ctx.ben.id, ders: f.ders.value, donem: Number(f.donem.value), tur: f.tur.value, sira: Number(f.sira.value), puan, tarih: f.tarih.value || bugun() }));
        kapat(); toast("Not kaydedildi."); bitti();
      } catch (err) { toast(err.message); }
    };
    const s = p.querySelector("#notSil"); if (s) s.onclick = async () => {
      kapat();
      if (!await onayla("Bu not silinsin mi?", "Sil")) return;
      try { await ctx.api.okulNotuSil(n.id); toast("Not silindi."); bitti(); } catch (err) { toast(err.message); }
    };
  });
}
